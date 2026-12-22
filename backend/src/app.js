const express = require('express');
const cors = require('cors');
const {
  securityHeaders,
  writeAccessGuard,
  getCorsOptions,
  createRateLimiter,
  timingSafeEqualStr,
  isLoopbackIp,
} = require('./middleware/security');
const { requestObservability, getRequestMetrics } = require('./middleware/observability');
const { attachOptionalUser, requireAuthIfEnabled, getAuthStatus } = require('./middleware/auth');
const { getCacheStats } = require('./services/brapi');
const { getBcbStats } = require('./services/bcb');
const db = require('./models/db');
const investmentsRouter = require('./routes/investments');
const rankingsRouter = require('./routes/rankings');
const indicatorsRouter = require('./routes/indicators');
const searchRouter = require('./routes/search');
const marketRouter = require('./routes/market');
const notesRouter = require('./routes/notes');
const assetsRouter = require('./routes/assets');
const watchlistsRouter = require('./routes/watchlists');
const intelligenceRouter = require('./routes/intelligence');
const alertsRouter = require('./routes/alerts');
const botRouter = require('./routes/bot');
const billingRouter = require('./routes/billing');
const accountRouter = require('./routes/account');
const importRouter = require('./routes/importPortfolio');
const { buildOpenApiSpec } = require('./docs/openapi');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
  }

  app.use(requestObservability);
  app.use(securityHeaders);
  app.use(cors(getCorsOptions()));
  app.use('/api', (req, res, next) => {
    // Keep private, write, auth, health and metrics endpoints strictly uncached.
    // Allow Vercel CDN / Edge caching on public read-only market & quantitative endpoints.
    if (req.method === 'GET') {
      const p = req.path || '';
      if (p === '/market' || p === '/rankings' || p === '/assets' || p.startsWith('/indicators')) {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
        return next();
      }
      if (p === '/macro' || p.startsWith('/intelligence/')) {
        res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
        return next();
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    return next();
  });
  // Importação CSV aceita payload maior (512kb) só nessa rota; o restante
  // mantém o limite enxuto de 32kb. O parser específico roda antes e o
  // global ignora corpos já interpretados.
  app.use('/api/import', express.json({ limit: '512kb' }));
  app.use(
    express.json({
      limit: '32kb',
      verify: (req, _res, buf) => {
        // Corpo bruto só para conferir o HMAC do webhook de pagamento.
        if ((req.originalUrl || '').split('?')[0] === '/api/billing/webhook') {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );

  const readLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 600 });
  const writeLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 40 });
  const engineRunLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 6 });

  app.use('/api', attachOptionalUser);
  app.use('/api', readLimiter);
  app.use('/api/intelligence/run', engineRunLimiter);
  // Webhooks externos (Telegram e provedor de pagamento) ficam fora do
  // writeAccessGuard/auth de usuário, mas têm validação própria
  // (secret do Telegram / HMAC do pagamento) e rate limit de escrita.
  app.post('/api/bot/webhook', writeLimiter, botRouter.webhookHandler);
  app.post('/api/billing/webhook', writeLimiter, billingRouter.webhookHandler);
  const personalPrefixes = [
    '/api/notes',
    '/api/watchlists',
    '/api/investments',
    '/api/alerts',
    '/api/bot',
    '/api/billing',
    '/api/account',
    '/api/import',
  ];
  for (const writePrefix of [...personalPrefixes, '/api/intelligence/run']) {
    app.use(writePrefix, (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return writeLimiter(req, res, next);
      }
      return next();
    });
  }
  for (const protectedRoute of personalPrefixes) {
    app.use(protectedRoute, requireAuthIfEnabled);
    app.use(protectedRoute, writeAccessGuard);
  }

  app.use('/api/investments', investmentsRouter);
  app.use('/api/rankings', rankingsRouter);
  app.use('/api/indicators', indicatorsRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/market', marketRouter);
  app.use('/api/notes', notesRouter);
  app.use('/api/watchlists', watchlistsRouter);
  app.use('/api/intelligence', intelligenceRouter);
  app.use('/api/alerts', alertsRouter);
  app.use('/api/bot', botRouter);
  app.use('/api/billing', billingRouter);
  app.use('/api/account', accountRouter);
  app.use('/api/import', importRouter);
  app.use('/api', assetsRouter); // /api/macro, /api/assets, /api/assets/:symbol/dividends

  app.get('/api/openapi.json', (req, res) => {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host');
    const serverUrl = host ? `${proto}://${host}` : '';
    res.json(buildOpenApiSpec(serverUrl));
  });

  app.get('/api/auth/status', (req, res) => {
    res.json({
      ...getAuthStatus(),
      authenticated: Boolean(req.user),
      user: req.user ? { id: req.user.id, email: req.user.email } : null,
    });
  });

  app.get('/api/health', async (req, res) => {
    try {
      const dbOk = await db.checkHealth();
      res.status(dbOk ? 200 : 503).json({
        status: dbOk ? 'ok' : 'degraded',
        db: dbOk ? 'connected' : 'error',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        db: 'error',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/api/metrics', (req, res) => {
    const expectedToken = (process.env.METRICS_TOKEN || '').trim();
    if (expectedToken) {
      const provided =
        req.headers['x-metrics-token'] ||
        (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '');
      if (!timingSafeEqualStr(provided, expectedToken)) {
        return res.status(401).json({ error: 'Token de métricas inválido ou ausente' });
      }
    } else if (process.env.NODE_ENV === 'production' && !isLoopbackIp(req.ip)) {
      return res.status(403).json({ error: 'Endpoint de métricas restrito em produção' });
    }

    res.json({
      http: getRequestMetrics(),
      brapiCache: getCacheStats(),
      bcb: getBcbStats(),
    });
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Rota não encontrada' });
  });

  app.use((err, req, res, _next) => {
    if (err && err.message === 'Origin not allowed by CORS') {
      return res.status(403).json({ error: 'Origem não permitida' });
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'JSON malformado no corpo da requisição' });
    }
    if (err && err.type === 'entity.too.large') {
      const limitKb = err.limit ? Math.round(err.limit / 1024) : 32;
      return res.status(413).json({ error: `Payload excede o limite permitido (${limitKb}KB)` });
    }
    console.error('Unhandled backend error:', err?.message || err);
    return res.status(500).json({ error: 'Erro interno no servidor' });
  });

  return app;
}

module.exports = { createApp };
