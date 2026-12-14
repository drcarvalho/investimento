// Zero-dependency L2 distributed cache adapter for Upstash Redis REST API (Vercel Free Tier friendly).
// Automatically becomes a silent no-op when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are unset.

function getUpstashConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

function isDistributedCacheEnabled() {
  return Boolean(getUpstashConfig());
}

async function distributedGet(key) {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(2500),
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json || json.result == null) return null;
    return JSON.parse(json.result);
  } catch {
    return null;
  }
}

async function distributedSet(key, data, ttlMs) {
  const cfg = getUpstashConfig();
  if (!cfg) return;
  const ttlSec = Math.max(10, Math.ceil((ttlMs || 60000) / 1000));
  try {
    await fetch(`${cfg.url}/set/${encodeURIComponent(key)}?EX=${ttlSec}`, {
      method: 'POST',
      signal: AbortSignal.timeout(2500),
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: JSON.stringify(data),
    });
  } catch {
    // Non-fatal: local L1 memory cache remains active
  }
}

async function distributedRateLimitCheck(bucketKey, max, windowMs) {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const ttlSec = Math.max(1, Math.ceil((windowMs || 60000) / 1000));
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      signal: AbortSignal.timeout(1500),
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', bucketKey],
        ['EXPIRE', bucketKey, ttlSec, 'NX'],
      ]),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const count = Number(json?.[0]?.result);
    if (!Number.isFinite(count) || count <= 0) return null;
    return { count, allowed: count <= max, remaining: Math.max(0, max - count) };
  } catch {
    return null;
  }
}

module.exports = {
  isDistributedCacheEnabled,
  distributedGet,
  distributedSet,
  distributedRateLimitCheck,
};
