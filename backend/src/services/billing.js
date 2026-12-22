const db = require('../models/db');

// Planos e limites (entitlements). Free é o padrão; Pro só é concedido por
// webhook de pagamento verificado ou pelo modo demo explicitamente ligado
// (BILLING_DEMO_MODE=true) — nunca por uma chamada comum de checkout.
const PLAN_LIMITS = {
  free: { alerts: 3, favorites: 10, lists: 1 },
  pro: { alerts: 50, favorites: 200, lists: 20 },
};

function isDemoMode(env = process.env) {
  return String(env.BILLING_DEMO_MODE || '').trim().toLowerCase() === 'true';
}

function getPaymentConfig(env = process.env) {
  const provider = String(env.PAYMENT_PROVIDER || '').trim() || null;
  const checkoutUrl = String(env.PAYMENT_CHECKOUT_URL || '').trim() || null;
  return {
    provider,
    checkoutUrl,
    // Só consideramos pagamento configurado quando existe uma URL de checkout
    // real para onde redirecionar o usuário.
    paymentConfigured: Boolean(checkoutUrl),
    demoMode: isDemoMode(env),
  };
}

async function getSubscription(userId) {
  const row = await db
    .getAsync(
      'SELECT user_id, plan, status, provider, updated_at FROM user_subscriptions WHERE user_id = ?',
      [userId]
    )
    .catch(() => null);
  if (!row) {
    return { plan: 'free', status: 'active', provider: null, updated_at: null };
  }
  const active = ['active', 'trialing'].includes(String(row.status || 'active').toLowerCase());
  return {
    plan: row.plan === 'pro' && active ? 'pro' : 'free',
    status: row.status || 'active',
    provider: row.provider || null,
    updated_at: row.updated_at || null,
  };
}

async function setSubscription(userId, { plan, status = 'active', provider = null }) {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO user_subscriptions (user_id, plan, status, provider, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       plan = excluded.plan,
       status = excluded.status,
       provider = excluded.provider,
       updated_at = excluded.updated_at`,
    [userId, plan, status, provider, now]
  );
  return getSubscription(userId);
}

async function countRows(sql, params) {
  const row = await db.getAsync(sql, params).catch(() => null);
  return Number(row?.total || 0);
}

// Uso atual do usuário nos recursos limitados pelo plano.
// - alerts: alertas ativos (pausados não consomem o limite; reativar confere)
// - lists: total de listas (a lista principal conta como a 1 do Free)
// - favorites: itens da lista principal (primeira lista do usuário)
async function getUsage(userId) {
  const [alerts, lists, principal] = await Promise.all([
    countRows('SELECT COUNT(*) AS total FROM user_alerts WHERE user_id = ? AND active = 1', [userId]),
    countRows('SELECT COUNT(*) AS total FROM watchlists WHERE user_id = ?', [userId]),
    db
      .getAsync('SELECT id FROM watchlists WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId])
      .catch(() => null),
  ]);
  const favorites = principal
    ? await countRows('SELECT COUNT(*) AS total FROM watchlist_items WHERE watchlist_id = ?', [
        principal.id,
      ])
    : 0;
  return { alerts, favorites, lists };
}

async function getEntitlements(userId) {
  const [subscription, usage] = await Promise.all([getSubscription(userId), getUsage(userId)]);
  const config = getPaymentConfig();
  return {
    plan: subscription.plan,
    limits: { ...PLAN_LIMITS[subscription.plan] },
    usage,
    paymentConfigured: config.paymentConfigured,
    demoMode: config.demoMode,
  };
}

// Verifica se o usuário pode criar mais um item do recurso ('alerts' |
// 'favorites' | 'lists'). Retorna o contexto para a rota responder 402.
async function checkLimit(userId, resource) {
  const entitlements = await getEntitlements(userId);
  const limit = entitlements.limits[resource];
  const usage = entitlements.usage[resource];
  return {
    allowed: usage < limit,
    plan: entitlements.plan,
    limit,
    usage,
    resource,
  };
}

function planLimitBody(check, resourceLabel) {
  return {
    error: `Limite do plano ${check.plan === 'pro' ? 'Pro' : 'Free'} atingido para ${resourceLabel} (${check.usage}/${check.limit}). Faça upgrade para continuar.`,
    code: 'plan_limit',
    plan: check.plan,
    limit: check.limit,
    usage: check.usage,
    resource: check.resource,
  };
}

module.exports = {
  PLAN_LIMITS,
  isDemoMode,
  getPaymentConfig,
  getSubscription,
  setSubscription,
  getUsage,
  getEntitlements,
  checkLimit,
  planLimitBody,
};
