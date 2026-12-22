const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { validateJwtClaims, verifySupabaseJwt } = require('../src/middleware/auth');

const nowSec = () => Math.floor(Date.now() / 1000);

function hs256Token(payload, secret) {
  const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const head = b64u({ alg: 'HS256', typ: 'JWT' });
  const body = b64u(payload);
  const sig = crypto.createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

function withEnv(vars, fn) {
  const previous = {};
  for (const [key, value] of Object.entries(vars)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('JWT claims require a valid, unexpired exp', () => {
  assert.equal(validateJwtClaims({ sub: 'u1' }), null, 'missing exp must be rejected');
  assert.equal(validateJwtClaims({ sub: 'u1', exp: 'tomorrow' }), null);
  assert.equal(validateJwtClaims({ sub: 'u1', exp: nowSec() - 3600 }), null, 'expired');
  assert.equal(validateJwtClaims({ exp: nowSec() + 3600 }), null, 'missing sub');
  assert.equal(validateJwtClaims(null), null);

  const user = validateJwtClaims({ sub: 'u1', email: 'a@example.com', exp: nowSec() + 3600 });
  assert.equal(user.id, 'u1');
  assert.equal(user.email, 'a@example.com');
});

test('JWT claims reject future nbf/iat beyond clock tolerance', () => {
  const base = { sub: 'u1', exp: nowSec() + 3600 };
  assert.equal(validateJwtClaims({ ...base, nbf: nowSec() + 3600 }), null);
  assert.equal(validateJwtClaims({ ...base, iat: nowSec() + 3600 }), null);
  assert.ok(validateJwtClaims({ ...base, nbf: nowSec() - 60, iat: nowSec() - 60 }));
});

test('JWT iss/aud are enforced only when configured via env', () => {
  const payload = {
    sub: 'u1',
    exp: nowSec() + 3600,
    iss: 'https://example.supabase.co/auth/v1',
    aud: 'authenticated',
  };

  withEnv({ AUTH_JWT_ISSUER: undefined, AUTH_JWT_AUDIENCE: undefined }, () => {
    assert.ok(validateJwtClaims(payload));
    assert.ok(validateJwtClaims({ sub: 'u1', exp: nowSec() + 3600 }));
  });

  withEnv(
    { AUTH_JWT_ISSUER: 'https://example.supabase.co/auth/v1', AUTH_JWT_AUDIENCE: 'authenticated' },
    () => {
      assert.ok(validateJwtClaims(payload));
      assert.equal(validateJwtClaims({ ...payload, iss: 'https://evil.example' }), null);
      assert.equal(validateJwtClaims({ ...payload, aud: 'anon' }), null);
      assert.equal(validateJwtClaims({ sub: 'u1', exp: nowSec() + 3600 }), null);
      // aud as an array (RFC 7519) is accepted when it intersects the allowlist
      assert.ok(validateJwtClaims({ ...payload, aud: ['other', 'authenticated'] }));
    }
  );
});

test('verifySupabaseJwt rejects a correctly signed token without exp', () => {
  const secret = 'test-secret-for-auth-claims';
  const noExp = hs256Token({ sub: 'u1', role: 'authenticated' }, secret);
  assert.equal(verifySupabaseJwt(noExp, secret), null);

  const valid = hs256Token({ sub: 'u1', exp: nowSec() + 3600 }, secret);
  assert.equal(verifySupabaseJwt(valid, secret).id, 'u1');
});
