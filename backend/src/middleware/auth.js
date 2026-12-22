const crypto = require('crypto');

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
let jwksCache = { url: '', keys: [], fetchedAt: 0 };

function base64UrlDecode(segment) {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function base64UrlToBuffer(segment) {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function base64UrlSignHmacSha256(input, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(input)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function envClaimAllowlist(name) {
  return String(process.env[name] || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

// Claims are validated strictly: `exp` is mandatory (a token without expiry
// must never authenticate), `nbf`/`iat` must be sane when present, and
// `iss`/`aud` are enforced whenever AUTH_JWT_ISSUER / AUTH_JWT_AUDIENCE are
// configured (comma-separated allowlists; `aud` may be a string or an array).
function validateJwtClaims(payload) {
  if (!payload || typeof payload !== 'object' || !payload.sub) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const toleranceRaw = Number(process.env.AUTH_JWT_CLOCK_TOLERANCE_SEC);
  const tolerance =
    Number.isFinite(toleranceRaw) && toleranceRaw >= 0 && toleranceRaw <= 300 ? toleranceRaw : 30;

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null;
  if (payload.exp < nowSec - tolerance) return null;
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf)) return null;
    if (payload.nbf > nowSec + tolerance) return null;
  }
  if (payload.iat !== undefined) {
    if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat)) return null;
    if (payload.iat > nowSec + tolerance) return null;
  }

  const issuers = envClaimAllowlist('AUTH_JWT_ISSUER');
  if (issuers.length > 0 && !issuers.includes(String(payload.iss || ''))) return null;

  const audiences = envClaimAllowlist('AUTH_JWT_AUDIENCE');
  if (audiences.length > 0) {
    const tokenAudiences = Array.isArray(payload.aud)
      ? payload.aud.map(String)
      : payload.aud
        ? [String(payload.aud)]
        : [];
    if (!tokenAudiences.some((aud) => audiences.includes(aud))) return null;
  }

  return {
    id: String(payload.sub),
    email: payload.email || null,
    role: payload.role || 'authenticated',
  };
}

// Zero-dependency HS256 JWT verification compatible with Supabase Auth access tokens
function verifySupabaseJwt(token, secret) {
  if (typeof token !== 'string' || typeof secret !== 'string' || !token || !secret) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signature] = parts;
  try {
    const header = JSON.parse(base64UrlDecode(headerB64));
    if (header.alg !== 'HS256') return null;

    const expectedSig = base64UrlSignHmacSha256(`${headerB64}.${payloadB64}`, secret);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64));
    return validateJwtClaims(payload);
  } catch {
    return null;
  }
}

// Zero-dependency asymmetric JWT verification (RS256 / ES256 / EdDSA) using a JWK object
function verifyJwtWithJwk(token, jwk) {
  if (typeof token !== 'string' || !jwk || typeof jwk !== 'object') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  try {
    const header = JSON.parse(base64UrlDecode(headerB64));
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = base64UrlToBuffer(signatureB64);
    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });

    let valid = false;
    if (header.alg === 'RS256') {
      valid = crypto.verify('sha256', signingInput, publicKey, signature);
    } else if (header.alg === 'ES256') {
      valid = crypto.verify('sha256', signingInput, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature);
    } else if (header.alg === 'EdDSA') {
      valid = crypto.verify(null, signingInput, publicKey, signature);
    } else {
      return null;
    }

    if (!valid) return null;
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    return validateJwtClaims(payload);
  } catch {
    return null;
  }
}

function resolveJwksUrl() {
  const explicit = (process.env.AUTH_JWKS_URL || process.env.NEON_AUTH_JWKS_URL || '').trim();
  if (explicit) return explicit;
  const neonBase = (process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL || '').trim().replace(/\/+$/, '');
  if (neonBase) return `${neonBase}/.well-known/jwks.json`;
  return '';
}

async function getJwksKeys(jwksUrl) {
  const now = Date.now();
  if (jwksCache.url === jwksUrl && jwksCache.keys.length > 0 && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keys;
  }
  try {
    const res = await fetch(jwksUrl, {
      signal: AbortSignal.timeout(3000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return jwksCache.url === jwksUrl ? jwksCache.keys : [];
    const json = await res.json();
    const keys = Array.isArray(json?.keys) ? json.keys : [];
    if (keys.length > 0) {
      jwksCache = { url: jwksUrl, keys, fetchedAt: now };
    }
    return keys;
  } catch {
    return jwksCache.url === jwksUrl ? jwksCache.keys : [];
  }
}

async function verifyAccessToken(token) {
  const secret = (process.env.SUPABASE_JWT_SECRET || '').trim();
  if (secret) {
    const hsUser = verifySupabaseJwt(token, secret);
    if (hsUser) return hsUser;
  }

  const jwksUrl = resolveJwksUrl();
  if (!jwksUrl) return null;

  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(base64UrlDecode(parts[0]));
    if (!['RS256', 'ES256', 'EdDSA'].includes(header.alg)) return null;

    const keys = await getJwksKeys(jwksUrl);
    const candidates = header.kid ? keys.filter((k) => k.kid === header.kid) : keys;
    for (const jwk of candidates) {
      const user = verifyJwtWithJwk(token, jwk);
      if (user) return user;
    }
  } catch {
    return null;
  }
  return null;
}

function getAuthStatus() {
  const jwtSecret = (process.env.SUPABASE_JWT_SECRET || '').trim();
  const jwksUrl = resolveJwksUrl();
  const multiUserEnabled = Boolean(jwtSecret || jwksUrl);
  const requireAuth = String(process.env.REQUIRE_USER_AUTH || '').toLowerCase() === 'true';
  return {
    multiUserEnabled,
    enforced: Boolean(multiUserEnabled && requireAuth),
    provider: jwksUrl && !jwtSecret ? 'neon-jwks' : 'supabase',
    jwksEnabled: Boolean(jwksUrl),
  };
}

async function attachOptionalUser(req, res, next) {
  const status = getAuthStatus();
  if (!status.multiUserEnabled) return next();

  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = await verifyAccessToken(token);
    if (user) {
      req.user = user;
    }
  }
  return next();
}

function requireAuthIfEnabled(req, res, next) {
  const status = getAuthStatus();
  if (!status.enforced) return next();
  if (!req.user) {
    return res.status(401).json({ error: 'Autenticação obrigatória para acessar este recurso.' });
  }
  return next();
}

module.exports = {
  validateJwtClaims,
  verifySupabaseJwt,
  verifyJwtWithJwk,
  verifyAccessToken,
  resolveJwksUrl,
  attachOptionalUser,
  requireAuthIfEnabled,
  getAuthStatus,
};
