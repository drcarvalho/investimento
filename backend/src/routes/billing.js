const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const billing = require('../services/billing');

function resolveUserId(req) {
  return req.user?.id ? String(req.user.id) : 'default';
}

// GET /api/billing/status — plano, limites e uso
router.get('/status', async (req, res) => {
  try {
    res.json(await billing.getEntitlements(resolveUserId(req)));
  } catch (err) {
    console.error('Error loading billing status:', err.message);
    res.status(500).json({ error: 'Falha ao carregar status do plano' });
  }
});

// POST /api/billing/checkout — abstração de provedor via env.
// - PAYMENT_CHECKOUT_URL configurada: devolve a URL com {userId}/{plan}
//   substituídos; a ativação só acontece depois, via webhook verificado.
// - Sem provedor: demonstração honesta, nenhuma cobrança nem ativação,
//   exceto se BILLING_DEMO_MODE=true (ativação local explicitamente demo).
router.post('/checkout', async (req, res) => {
  try {
    const plan = typeof req.body?.plan === 'string' ? req.body.plan.trim().toLowerCase() : 'pro';
    if (plan !== 'pro') {
      return res.status(400).json({ error: 'Plano inválido para checkout. Use "pro".' });
    }
    const userId = resolveUserId(req);
    const config = billing.getPaymentConfig();

    if (config.checkoutUrl) {
      const url = config.checkoutUrl
        .replaceAll('{userId}', encodeURIComponent(userId))
        .replaceAll('{plan}', encodeURIComponent(plan));
      return res.json({ url, demo: false, plan, provider: config.provider });
    }

    if (config.demoMode) {
      await billing.setSubscription(userId, { plan, status: 'active', provider: 'demo' });
      return res.json({
        url: null,
        demo: true,
        activated: true,
        plan,
        message:
          'Modo demonstração (BILLING_DEMO_MODE=true): plano Pro ativado localmente, sem nenhuma cobrança real.',
      });
    }

    return res.json({
      url: null,
      demo: true,
      activated: false,
      plan,
      message:
        'Pagamento ainda não configurado neste ambiente (demonstração): nenhuma cobrança foi feita e o plano não foi ativado.',
    });
  } catch (err) {
    console.error('Error creating checkout:', err.message);
    res.status(500).json({ error: 'Falha ao iniciar checkout' });
  }
});

function verifyHmacSignature(rawBody, providedHeader, secret) {
  if (!rawBody || !providedHeader) return false;
  const provided = String(providedHeader).trim().replace(/^sha256=/i, '').toLowerCase();
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const bufProvided = Buffer.from(provided);
  const bufExpected = Buffer.from(expected);
  return bufProvided.length === bufExpected.length && crypto.timingSafeEqual(bufProvided, bufExpected);
}

// POST /api/billing/webhook — chamado pelo provedor de pagamento (fora do
// writeAccessGuard). Exige HMAC-SHA256 hex do corpo bruto em
// x-payment-signature quando PAYMENT_WEBHOOK_SECRET está configurado.
// Sem segredo, recusa com 503 honesto (não aceita ativação anônima),
// exceto em BILLING_DEMO_MODE=true.
async function webhookHandler(req, res) {
  try {
    const secret = String(process.env.PAYMENT_WEBHOOK_SECRET || '').trim();
    const demoMode = billing.isDemoMode();
    if (secret) {
      if (!verifyHmacSignature(req.rawBody, req.headers['x-payment-signature'], secret)) {
        return res.status(401).json({ error: 'Assinatura do webhook inválida ou ausente' });
      }
    } else if (!demoMode) {
      return res.status(503).json({
        error:
          'Webhook de pagamento não configurado (PAYMENT_WEBHOOK_SECRET ausente); ativação recusada.',
      });
    }

    const { type, userId, plan } = req.body || {};
    if (type !== 'subscription.activated' && type !== 'subscription.canceled') {
      return res.json({ ok: true, ignored: true });
    }
    if (!userId || typeof userId !== 'string') {
      return res.status(400).json({ error: 'Evento sem userId válido' });
    }
    const provider = billing.getPaymentConfig().provider || (demoMode && !secret ? 'demo' : 'webhook');

    if (type === 'subscription.activated') {
      const targetPlan = plan === 'pro' ? 'pro' : null;
      if (!targetPlan) return res.status(400).json({ error: 'Evento sem plano válido' });
      const subscription = await billing.setSubscription(userId, {
        plan: targetPlan,
        status: 'active',
        provider,
      });
      return res.json({ ok: true, plan: subscription.plan, status: subscription.status });
    }

    const subscription = await billing.setSubscription(userId, {
      plan: 'free',
      status: 'canceled',
      provider,
    });
    return res.json({ ok: true, plan: subscription.plan, status: subscription.status });
  } catch (err) {
    console.error('Error handling billing webhook:', err.message);
    return res.status(500).json({ error: 'Falha ao processar webhook de pagamento' });
  }
}

module.exports = router;
module.exports.webhookHandler = webhookHandler;
module.exports.verifyHmacSignature = verifyHmacSignature;
