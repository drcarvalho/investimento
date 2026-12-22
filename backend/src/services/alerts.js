const db = require('../models/db');
const { normalizeTicker } = require('../utils/validation');
const telegram = require('./telegram');

// Motor de alertas definidos pelo próprio usuário (critérios dele, sem
// recomendação personalizada de compra/venda nem promessa de rentabilidade).
// - price_above / price_below: one-shot, desativa ao disparar.
// - demais tipos: cooldown de 24h via last_triggered_at.
// Todo disparo grava alert_events (auditoria) com delivered honesto.

const ALERT_TYPES = ['price_above', 'price_below', 'change_pct', 'dividend', 'score_drop'];
const PRICE_TYPES = new Set(['price_above', 'price_below']);
const COOLDOWN_MS = 24 * 60 * 60 * 1000;

function validateThreshold(type, rawThreshold) {
  const threshold = Number(rawThreshold);
  if (!Number.isFinite(threshold)) {
    return { error: 'Valor do alerta deve ser um número válido' };
  }
  switch (type) {
    case 'price_above':
    case 'price_below':
      if (threshold <= 0 || threshold > 1e7) {
        return { error: 'Preço do alerta deve ser positivo (máx. 10.000.000)' };
      }
      break;
    case 'change_pct':
      if (threshold <= 0 || threshold > 1000) {
        return { error: 'Variação do alerta deve ser um percentual positivo (ex.: 5 para 5%)' };
      }
      break;
    case 'dividend':
      if (threshold < 0 || threshold > 1e6) {
        return { error: 'Valor mínimo do provento deve ser maior ou igual a zero' };
      }
      break;
    case 'score_drop':
      if (threshold < 0 || threshold > 100) {
        return { error: 'Score mínimo deve estar entre 0 e 100' };
      }
      break;
    default:
      return { error: 'Tipo de alerta inválido' };
  }
  return { threshold: Number(threshold.toFixed(4)) };
}

function validateAlertInput(body) {
  const symbol = normalizeTicker(body?.symbol);
  if (!symbol) return { error: 'Ticker inválido (ex: PETR4, ITUB4, MXRF11).' };
  const type = typeof body?.type === 'string' ? body.type.trim() : '';
  if (!ALERT_TYPES.includes(type)) {
    return { error: `Tipo de alerta inválido. Use um de: ${ALERT_TYPES.join(', ')}` };
  }
  const { threshold, error } = validateThreshold(type, body?.threshold);
  if (error) return { error };
  return { symbol, type, threshold };
}

function formatNumber(value) {
  return Number(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function buildMessage(alert, observedValue, snapshot) {
  const { symbol, type, threshold } = alert;
  const disclaimer = 'Critério definido por você; conteúdo educacional, sem recomendação de compra ou venda.';
  switch (type) {
    case 'price_above':
      return `Alerta ${symbol}: preço atual de R$ ${formatNumber(observedValue)} atingiu seu limite de R$ ${formatNumber(threshold)} (acima). ${disclaimer}`;
    case 'price_below':
      return `Alerta ${symbol}: preço atual de R$ ${formatNumber(observedValue)} atingiu seu limite de R$ ${formatNumber(threshold)} (abaixo). ${disclaimer}`;
    case 'change_pct':
      return `Alerta ${symbol}: variação do dia de ${formatNumber(observedValue)}% atingiu seu critério de ${formatNumber(threshold)}%. ${disclaimer}`;
    case 'dividend': {
      const when = snapshot?.recentDividend?.payDate
        ? ` com pagamento em ${snapshot.recentDividend.payDate}`
        : '';
      return `Alerta ${symbol}: provento recente de R$ ${formatNumber(observedValue)} por cota/ação${when} atingiu seu critério. ${disclaimer}`;
    }
    case 'score_drop':
      return `Alerta ${symbol}: score quantitativo atual de ${formatNumber(observedValue)} ficou abaixo do seu critério de ${formatNumber(threshold)}. ${disclaimer}`;
    default:
      return `Alerta ${symbol} disparado. ${disclaimer}`;
  }
}

// Decisão pura (testável sem banco): dado o alerta e um snapshot de dados já
// existentes, decide se dispara agora.
// snapshot: { price, changePct, score, recentDividend: { amount, payDate } | null }
function decideAlert(alert, snapshot = {}, now = new Date()) {
  const oneShot = PRICE_TYPES.has(alert.type);
  const base = { triggered: false, oneShot, observedValue: null, message: null, reason: null };

  if (!alert.active) return { ...base, reason: 'inactive' };

  if (!oneShot && alert.last_triggered_at) {
    const last = new Date(alert.last_triggered_at).getTime();
    if (Number.isFinite(last) && now.getTime() - last < COOLDOWN_MS) {
      return { ...base, reason: 'cooldown' };
    }
  }

  const threshold = Number(alert.threshold);
  let observedValue;
  let triggered;

  switch (alert.type) {
    case 'price_above':
      observedValue = snapshot.price ?? null;
      triggered = observedValue !== null && observedValue >= threshold;
      break;
    case 'price_below':
      observedValue = snapshot.price ?? null;
      triggered = observedValue !== null && observedValue <= threshold;
      break;
    case 'change_pct':
      observedValue = snapshot.changePct ?? null;
      triggered = observedValue !== null && Math.abs(observedValue) >= threshold;
      break;
    case 'dividend':
      observedValue = snapshot.recentDividend?.amount ?? null;
      triggered = observedValue !== null && observedValue >= threshold;
      break;
    case 'score_drop':
      observedValue = snapshot.score ?? null;
      triggered = observedValue !== null && observedValue < threshold;
      break;
    default:
      return { ...base, reason: 'unknown_type' };
  }

  if (observedValue === null || !Number.isFinite(Number(observedValue))) {
    return { ...base, reason: 'no_data' };
  }
  observedValue = Number(observedValue);
  if (!triggered) return { ...base, observedValue, reason: 'condition_not_met' };

  return {
    triggered: true,
    oneShot,
    observedValue,
    message: buildMessage(alert, observedValue, snapshot),
    reason: 'triggered',
  };
}

function serializeAlert(row) {
  return {
    id: row.id,
    symbol: row.symbol,
    type: row.type,
    threshold: Number(row.threshold),
    active: Boolean(Number(row.active)),
    created_at: row.created_at || null,
    last_triggered_at: row.last_triggered_at || null,
  };
}

async function listAlerts(userId) {
  const rows = await db.allAsync(
    `SELECT id, symbol, type, threshold, active, created_at, last_triggered_at
     FROM user_alerts WHERE user_id = ? ORDER BY id ASC`,
    [userId]
  );
  return rows.map(serializeAlert);
}

// Snapshot a partir dos dados já persistidos (assets, quant_rankings,
// dividends). Dividendo "recente": pagamento nos últimos 30 dias e posterior
// ao último disparo, para não redisparar o mesmo provento após o cooldown.
async function loadSnapshot(alert, now) {
  const [asset, ranking, dividend] = await Promise.all([
    db
      .getAsync('SELECT price, change_pct FROM assets WHERE symbol = ?', [alert.symbol])
      .catch(() => null),
    db
      .getAsync('SELECT score FROM quant_rankings WHERE symbol = ?', [alert.symbol])
      .catch(() => null),
    db
      .getAsync(
        'SELECT amount, pay_date, type FROM dividends WHERE symbol = ? ORDER BY pay_date DESC LIMIT 1',
        [alert.symbol]
      )
      .catch(() => null),
  ]);

  let recentDividend = null;
  if (dividend?.pay_date) {
    const payTime = new Date(`${dividend.pay_date}T00:00:00Z`).getTime();
    const ageMs = now.getTime() - payTime;
    const afterLastTrigger =
      !alert.last_triggered_at ||
      String(dividend.pay_date) > String(alert.last_triggered_at).slice(0, 10);
    if (Number.isFinite(payTime) && ageMs >= -COOLDOWN_MS && ageMs <= 30 * COOLDOWN_MS && afterLastTrigger) {
      recentDividend = {
        amount: Number(dividend.amount),
        payDate: dividend.pay_date,
        type: dividend.type || null,
      };
    }
  }

  return {
    price: asset?.price != null ? Number(asset.price) : null,
    changePct: asset?.change_pct != null ? Number(asset.change_pct) : null,
    score: ranking?.score != null ? Number(ranking.score) : null,
    recentDividend,
  };
}

// Avalia os alertas ativos do usuário, persiste disparos em alert_events e
// tenta notificar via Telegram (delivered registrado honestamente).
async function evaluateAlertsForUser(userId, now = new Date()) {
  const rows = await db.allAsync(
    `SELECT id, symbol, type, threshold, active, created_at, last_triggered_at
     FROM user_alerts WHERE user_id = ? AND active = 1 ORDER BY id ASC`,
    [userId]
  );
  const triggered = [];

  for (const row of rows) {
    const alert = serializeAlert(row);
    const snapshot = await loadSnapshot(alert, now);
    const decision = decideAlert(alert, snapshot, now);
    if (!decision.triggered) continue;

    const kind = alert.type === 'dividend' ? 'dividends' : 'alerts';
    const delivery = await telegram.notifyUser(userId, decision.message, kind, now);
    const delivered = delivery.delivered ? 1 : 0;
    const nowIso = now.toISOString();

    const event = await db.runAsync(
      `INSERT INTO alert_events
         (alert_id, user_id, symbol, type, threshold, observed_value, message, delivered, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        alert.id,
        userId,
        alert.symbol,
        alert.type,
        alert.threshold,
        decision.observedValue,
        decision.message,
        delivered,
        nowIso,
      ]
    );

    await db.runAsync(
      'UPDATE user_alerts SET last_triggered_at = ?, active = ? WHERE id = ? AND user_id = ?',
      [nowIso, decision.oneShot ? 0 : 1, alert.id, userId]
    );

    triggered.push({
      alertId: alert.id,
      symbol: alert.symbol,
      type: alert.type,
      threshold: alert.threshold,
      observedValue: decision.observedValue,
      message: decision.message,
      delivered: Boolean(delivered),
      eventId: event.lastID ?? null,
      created_at: nowIso,
    });
  }

  return { evaluated: rows.length, triggered };
}

module.exports = {
  ALERT_TYPES,
  PRICE_TYPES,
  COOLDOWN_MS,
  validateThreshold,
  validateAlertInput,
  decideAlert,
  serializeAlert,
  listAlerts,
  evaluateAlertsForUser,
};
