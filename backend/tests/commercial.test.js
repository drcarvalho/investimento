const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

// Isolate SQLite test database and commercial env vars before importing app/db
const tmpDb = path.join(os.tmpdir(), `investimento-commercial-test-${Date.now()}.db`);
process.env.NODE_ENV = 'test';
process.env.DB_PATH = tmpDb;
process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
for (const key of [
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_BOT_USERNAME',
  'TELEGRAM_WEBHOOK_SECRET',
  'PAYMENT_PROVIDER',
  'PAYMENT_CHECKOUT_URL',
  'PAYMENT_WEBHOOK_SECRET',
  'BILLING_DEMO_MODE',
  'REQUIRE_USER_AUTH',
  'SUPABASE_JWT_SECRET',
  'WRITE_API_KEY',
  'READ_ONLY_MODE',
]) {
  delete process.env[key];
}

const { createApp } = require('../src/app');
const db = require('../src/models/db');
const { decideAlert } = require('../src/services/alerts');
const { parsePortfolioCsv, parseLocalizedNumber } = require('../src/services/importCsv');

let server;
let baseUrl;

// Fresh app per test resets the in-memory rate limiters; the DB is shared.
test.beforeEach(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test.after(async () => {
  await db.closeGracefully();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${tmpDb}${suffix}`);
    } catch {}
  }
});

async function req(method, urlPath, body, headers = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function telegramUpdate(chatId, text) {
  return { message: { chat: { id: chatId }, text } };
}

test('decideAlert: preço one-shot, cooldown de 24h, variação absoluta, score e sem dados', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const price = { symbol: 'PETR4', type: 'price_above', threshold: 35, active: true, last_triggered_at: null };
  const hit = decideAlert(price, { price: 40 }, now);
  assert.equal(hit.triggered, true);
  assert.equal(hit.oneShot, true);
  assert.equal(hit.observedValue, 40);
  assert.equal(decideAlert(price, { price: 30 }, now).triggered, false);
  assert.equal(decideAlert(price, {}, now).reason, 'no_data');
  assert.equal(decideAlert({ ...price, active: false }, { price: 40 }, now).reason, 'inactive');

  const change = { symbol: 'VALE3', type: 'change_pct', threshold: 5, active: true, last_triggered_at: null };
  assert.equal(decideAlert(change, { changePct: -7 }, now).triggered, true);
  assert.equal(decideAlert(change, { changePct: 3 }, now).triggered, false);
  const cooling = { ...change, last_triggered_at: '2026-12-22T06:00:00Z' };
  assert.equal(decideAlert(cooling, { changePct: -7 }, now).reason, 'cooldown');
  const cooled = { ...change, last_triggered_at: '2026-12-21T06:00:00Z' };
  assert.equal(decideAlert(cooled, { changePct: -7 }, now).triggered, true);

  const score = { symbol: 'ITUB4', type: 'score_drop', threshold: 50, active: true, last_triggered_at: null };
  assert.equal(decideAlert(score, { score: 30 }, now).triggered, true);
  assert.equal(decideAlert(score, { score: 80 }, now).triggered, false);

  const dividend = { symbol: 'MXRF11', type: 'dividend', threshold: 0.05, active: true, last_triggered_at: null };
  assert.equal(
    decideAlert(dividend, { recentDividend: { amount: 0.1, payDate: '2026-12-20' } }, now).triggered,
    true
  );
  assert.equal(decideAlert(dividend, { recentDividend: null }, now).reason, 'no_data');
});

test('Alertas: CRUD, validação e limite do plano Free (3) com 402 plan_limit', async () => {
  const invalidTicker = await req('POST', '/api/alerts', { symbol: '!!', type: 'price_above', threshold: 10 });
  assert.equal(invalidTicker.status, 400);
  const invalidType = await req('POST', '/api/alerts', { symbol: 'PETR4', type: 'compra', threshold: 10 });
  assert.equal(invalidType.status, 400);
  const invalidThreshold = await req('POST', '/api/alerts', { symbol: 'PETR4', type: 'price_above', threshold: -1 });
  assert.equal(invalidThreshold.status, 400);

  const a1 = await req('POST', '/api/alerts', { symbol: 'petr4', type: 'price_above', threshold: 35 });
  assert.equal(a1.status, 201);
  assert.equal(a1.data.alert.symbol, 'PETR4');
  assert.equal(a1.data.alert.active, true);
  assert.equal(a1.data.alert.last_triggered_at, null);

  const a2 = await req('POST', '/api/alerts', { symbol: 'VALE3', type: 'change_pct', threshold: 5 });
  assert.equal(a2.status, 201);
  const a3 = await req('POST', '/api/alerts', { symbol: 'ITUB4', type: 'score_drop', threshold: 50 });
  assert.equal(a3.status, 201);

  const overLimit = await req('POST', '/api/alerts', { symbol: 'MXRF11', type: 'dividend', threshold: 0 });
  assert.equal(overLimit.status, 402);
  assert.equal(overLimit.data.code, 'plan_limit');

  const patched = await req('PATCH', `/api/alerts/${a3.data.alert.id}`, { active: false, threshold: 60 });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.alert.active, false);
  assert.equal(patched.data.alert.threshold, 60);

  const badPatch = await req('PATCH', `/api/alerts/${a3.data.alert.id}`, { threshold: 500 });
  assert.equal(badPatch.status, 400);

  // Limite conta alertas ATIVOS: pausado libera vaga; reativar confere o limite
  const a4 = await req('POST', '/api/alerts', { symbol: 'MXRF11', type: 'dividend', threshold: 0 });
  assert.equal(a4.status, 201);
  const reactivateOverLimit = await req('PATCH', `/api/alerts/${a3.data.alert.id}`, { active: true });
  assert.equal(reactivateOverLimit.status, 402);
  assert.equal(reactivateOverLimit.data.code, 'plan_limit');
  assert.equal((await req('DELETE', `/api/alerts/${a4.data.alert.id}`)).status, 200);
  const missingPatch = await req('PATCH', '/api/alerts/999999', { active: true });
  assert.equal(missingPatch.status, 404);

  const removed = await req('DELETE', `/api/alerts/${a3.data.alert.id}`);
  assert.equal(removed.status, 200);

  const list = await req('GET', '/api/alerts');
  assert.equal(list.status, 200);
  assert.equal(list.data.alerts.length, 2);
  assert.deepEqual(
    Object.keys(list.data.alerts[0]).sort(),
    ['active', 'created_at', 'id', 'last_triggered_at', 'symbol', 'threshold', 'type']
  );
});

test('Motor de alertas: dispara com dados do banco, one-shot desativa, cooldown evita duplicado', async () => {
  // Pro para caber os 4 alertas deste cenário
  await db.runAsync(
    "INSERT INTO user_subscriptions (user_id, plan, status, provider, updated_at) VALUES ('default', 'pro', 'active', 'test', ?) ON CONFLICT(user_id) DO UPDATE SET plan = 'pro', status = 'active'",
    [new Date().toISOString()]
  );
  const today = new Date().toISOString().slice(0, 10);
  await db.runAsync(
    "INSERT INTO assets (symbol, price, change_pct) VALUES ('PETR4', 40, 6), ('VALE3', 60, -7) ON CONFLICT(symbol) DO UPDATE SET price = excluded.price, change_pct = excluded.change_pct"
  );
  await db.runAsync(
    "INSERT INTO quant_rankings (symbol, score, classification) VALUES ('ITUB4', 30, 'fraco') ON CONFLICT(symbol) DO UPDATE SET score = excluded.score"
  );
  await db.runAsync(
    "INSERT INTO dividends (symbol, pay_date, amount, type) VALUES ('MXRF11', ?, 0.1, 'RENDIMENTO') ON CONFLICT(symbol, pay_date, type) DO UPDATE SET amount = excluded.amount",
    [today]
  );
  await req('POST', '/api/alerts', { symbol: 'ITUB4', type: 'score_drop', threshold: 50 });
  await req('POST', '/api/alerts', { symbol: 'MXRF11', type: 'dividend', threshold: 0 });

  const first = await req('POST', '/api/alerts/evaluate', {});
  assert.equal(first.status, 200);
  assert.equal(first.data.evaluated, 4);
  assert.equal(first.data.triggered.length, 4);
  // Sem token do Telegram, nada é entregue nem fingido
  assert.ok(first.data.triggered.every((t) => t.delivered === false));

  const alerts = (await req('GET', '/api/alerts')).data.alerts;
  const priceAlert = alerts.find((a) => a.type === 'price_above');
  assert.equal(priceAlert.active, false); // one-shot
  assert.ok(priceAlert.last_triggered_at);

  const second = await req('POST', '/api/alerts/evaluate', {});
  assert.equal(second.data.evaluated, 3);
  assert.equal(second.data.triggered.length, 0); // cooldown de 24h

  // Passado o cooldown, o alerta de variação pode disparar de novo
  const past = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  await db.runAsync("UPDATE user_alerts SET last_triggered_at = ? WHERE type = 'change_pct'", [past]);
  const third = await req('POST', '/api/alerts/evaluate', {});
  assert.equal(third.data.triggered.length, 1);
  assert.equal(third.data.triggered[0].symbol, 'VALE3');

  const history = await req('GET', '/api/alerts/history');
  assert.equal(history.status, 200);
  assert.ok(history.data.events.length >= 5);
  assert.ok(history.data.events.every((e) => e.delivered === false && e.message));
});

test('Bot Telegram: código de uso único/expiração, comandos sem token e secret do webhook', async () => {
  const status = await req('GET', '/api/bot/status');
  assert.equal(status.status, 200);
  assert.equal(status.data.linked, false);
  assert.equal(status.data.telegramConfigured, false);
  assert.equal(status.data.botUsername, null);
  assert.equal(status.data.preferences.alerts, true);
  assert.equal(status.data.preferences.sendHour, 8);

  const linkCode = await req('POST', '/api/bot/link-code', {});
  assert.equal(linkCode.status, 201);
  assert.equal(linkCode.data.code.length, 8);
  assert.ok(linkCode.data.instructions.includes(`/start ${linkCode.data.code}`));
  assert.ok(new Date(linkCode.data.expiresAt).getTime() > Date.now());

  // Código guardado apenas como hash
  const stored = await db.allAsync('SELECT code_hash FROM telegram_link_codes');
  assert.ok(stored.length >= 1);
  assert.ok(!stored.some((r) => r.code_hash === linkCode.data.code));

  const linked = await req('POST', '/api/bot/webhook', telegramUpdate(111, `/start ${linkCode.data.code}`));
  assert.equal(linked.status, 200);
  assert.equal(linked.data.ok, true);
  assert.equal(linked.data.delivered, false); // sem token: modo degradado
  assert.ok(linked.data.reply.includes('vinculado com sucesso'));

  assert.equal((await req('GET', '/api/bot/status')).data.linked, true);

  const reuse = await req('POST', '/api/bot/webhook', telegramUpdate(222, `/start ${linkCode.data.code}`));
  assert.ok(reuse.data.reply.includes('já foi usado'));

  const expiring = await req('POST', '/api/bot/link-code', {});
  await db.runAsync(
    "UPDATE telegram_link_codes SET expires_at = ? WHERE used_at IS NULL",
    [new Date(Date.now() - 60_000).toISOString()]
  );
  const expired = await req('POST', '/api/bot/webhook', telegramUpdate(333, `/start ${expiring.data.code}`));
  assert.ok(expired.data.reply.includes('expirou'));

  const alertsReply = await req('POST', '/api/bot/webhook', telegramUpdate(111, '/alertas'));
  assert.ok(alertsReply.data.reply.includes('PETR4'));

  const emptyWallet = await req('POST', '/api/bot/webhook', telegramUpdate(111, '/carteira'));
  assert.ok(emptyWallet.data.reply.includes('vazia'));

  await db.runAsync(
    "INSERT INTO investments (user_id, symbol, quantity, avg_price) VALUES ('default', 'PETR4', 100, 30)"
  );
  const wallet = await req('POST', '/api/bot/webhook', telegramUpdate(111, '/carteira'));
  assert.ok(wallet.data.reply.includes('PETR4'));
  assert.ok(wallet.data.reply.includes('3.000,00')); // formato pt-BR

  const unlinkedChat = await req('POST', '/api/bot/webhook', telegramUpdate(999, '/alertas'));
  assert.ok(unlinkedChat.data.reply.includes('não está vinculado'));

  const prefs = await req('PUT', '/api/bot/preferences', {
    alerts: false,
    dailySummary: true,
    quietStart: 22,
    quietEnd: 7,
    sendHour: 9,
  });
  assert.equal(prefs.status, 200);
  assert.equal(prefs.data.preferences.alerts, false);
  assert.equal(prefs.data.preferences.quietStart, 22);
  const badPrefs = await req('PUT', '/api/bot/preferences', { sendHour: 99 });
  assert.equal(badPrefs.status, 400);

  process.env.TELEGRAM_WEBHOOK_SECRET = 'segredo-teste';
  try {
    const noSecret = await req('POST', '/api/bot/webhook', telegramUpdate(111, '/alertas'));
    assert.equal(noSecret.status, 401);
    const withSecret = await req('POST', '/api/bot/webhook', telegramUpdate(111, '/alertas'), {
      'x-telegram-bot-api-secret-token': 'segredo-teste',
    });
    assert.equal(withSecret.status, 200);
  } finally {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
  }

  const stop = await req('POST', '/api/bot/webhook', telegramUpdate(111, '/parar'));
  assert.ok(stop.data.reply.includes('desvinculado'));
  assert.equal((await req('GET', '/api/bot/status')).data.linked, false);

  const startHelp = await req('POST', '/api/bot/webhook', telegramUpdate(999, '/start'));
  assert.ok(startHelp.data.reply.includes('/start SEUCODIGO'));

  // Um chat pertence a uma conta por vez: vincular transfere e desvincula a outra
  await db.runAsync(
    "INSERT INTO telegram_links (user_id, chat_id, preferences, linked_at) VALUES ('outra-conta', '555', '{}', ?) ON CONFLICT(user_id) DO UPDATE SET chat_id = '555'",
    [new Date().toISOString()]
  );
  const transferCode = await req('POST', '/api/bot/link-code', {});
  const transferred = await req('POST', '/api/bot/webhook', telegramUpdate(555, `/start ${transferCode.data.code}`));
  assert.ok(transferred.data.reply.includes('vinculado com sucesso'));
  const otherLink = await db.getAsync("SELECT chat_id FROM telegram_links WHERE user_id = 'outra-conta'");
  assert.equal(otherLink.chat_id, null);
  assert.equal((await req('GET', '/api/bot/status')).data.linked, true);
  await req('POST', '/api/bot/webhook', telegramUpdate(555, '/parar'));
  assert.equal((await req('GET', '/api/bot/status')).data.linked, false);
});

test('Billing: entitlements, checkout demo honesto, webhook HMAC e limites de listas/favoritos', async () => {
  await db.runAsync("DELETE FROM user_subscriptions WHERE user_id = 'default'");

  const status = await req('GET', '/api/billing/status');
  assert.equal(status.status, 200);
  assert.equal(status.data.plan, 'free');
  assert.deepEqual(status.data.limits, { alerts: 3, favorites: 10, lists: 1 });
  assert.equal(status.data.usage.lists, 1); // lista principal
  assert.equal(status.data.paymentConfigured, false);
  assert.equal(status.data.demoMode, false);

  // Sem provedor: demonstração, sem ativar plano nem fingir cobrança
  const checkout = await req('POST', '/api/billing/checkout', { plan: 'pro' });
  assert.equal(checkout.status, 200);
  assert.equal(checkout.data.url, null);
  assert.equal(checkout.data.demo, true);
  assert.equal(checkout.data.activated, false);
  assert.equal((await req('GET', '/api/billing/status')).data.plan, 'free');

  // Demo explícito ativa localmente
  process.env.BILLING_DEMO_MODE = 'true';
  try {
    const demoCheckout = await req('POST', '/api/billing/checkout', { plan: 'pro' });
    assert.equal(demoCheckout.data.activated, true);
    const proStatus = await req('GET', '/api/billing/status');
    assert.equal(proStatus.data.plan, 'pro');
    assert.deepEqual(proStatus.data.limits, { alerts: 50, favorites: 200, lists: 20 });
    assert.equal(proStatus.data.demoMode, true);
  } finally {
    delete process.env.BILLING_DEMO_MODE;
  }
  await db.runAsync("DELETE FROM user_subscriptions WHERE user_id = 'default'");

  // Webhook sem segredo: recusa honesta
  const anonymous = await req('POST', '/api/billing/webhook', {
    type: 'subscription.activated',
    userId: 'default',
    plan: 'pro',
  });
  assert.equal(anonymous.status, 503);
  assert.equal((await req('GET', '/api/billing/status')).data.plan, 'free');

  // Webhook com HMAC válido ativa e cancela
  process.env.PAYMENT_WEBHOOK_SECRET = 'segredo-pagamento';
  try {
    const payload = JSON.stringify({ type: 'subscription.activated', userId: 'default', plan: 'pro' });
    const badSig = await fetch(`${baseUrl}/api/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-payment-signature': 'invalida' },
      body: payload,
    });
    assert.equal(badSig.status, 401);

    const signature = crypto.createHmac('sha256', 'segredo-pagamento').update(payload).digest('hex');
    const activated = await fetch(`${baseUrl}/api/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-payment-signature': signature },
      body: payload,
    });
    assert.equal(activated.status, 200);
    assert.equal((await req('GET', '/api/billing/status')).data.plan, 'pro');

    const cancelPayload = JSON.stringify({ type: 'subscription.canceled', userId: 'default', plan: 'pro' });
    const cancelSig = crypto.createHmac('sha256', 'segredo-pagamento').update(cancelPayload).digest('hex');
    const canceled = await fetch(`${baseUrl}/api/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-payment-signature': cancelSig },
      body: cancelPayload,
    });
    assert.equal(canceled.status, 200);
    assert.equal((await req('GET', '/api/billing/status')).data.plan, 'free');
  } finally {
    delete process.env.PAYMENT_WEBHOOK_SECRET;
  }

  // Checkout com provedor configurado substitui placeholders
  process.env.PAYMENT_PROVIDER = 'provedor-teste';
  process.env.PAYMENT_CHECKOUT_URL = 'https://pay.example/checkout?user={userId}&plan={plan}';
  try {
    const configured = await req('POST', '/api/billing/checkout', { plan: 'pro' });
    assert.equal(configured.data.demo, false);
    assert.equal(configured.data.url, 'https://pay.example/checkout?user=default&plan=pro');
    assert.equal((await req('GET', '/api/billing/status')).data.paymentConfigured, true);
  } finally {
    delete process.env.PAYMENT_PROVIDER;
    delete process.env.PAYMENT_CHECKOUT_URL;
  }

  // Limites de listas e favoritos no Free
  const extraList = await req('POST', '/api/watchlists', { name: 'Segunda lista' });
  assert.equal(extraList.status, 402);
  assert.equal(extraList.data.code, 'plan_limit');

  const lists = (await req('GET', '/api/watchlists')).data;
  const principalId = lists[0].id;
  const tickers = ['PETR4', 'VALE3', 'ITUB4', 'BBAS3', 'WEGE3', 'ABEV3', 'RENT3', 'SUZB3', 'GGBR4', 'JBSS3'];
  for (const symbol of tickers) {
    const added = await req('POST', `/api/watchlists/${principalId}/items`, { symbol });
    assert.equal(added.status, 201, symbol);
  }
  const eleventh = await req('POST', `/api/watchlists/${principalId}/items`, { symbol: 'MGLU3' });
  assert.equal(eleventh.status, 402);
  assert.equal(eleventh.data.code, 'plan_limit');
  const again = await req('POST', `/api/watchlists/${principalId}/items`, { symbol: 'PETR4' });
  assert.equal(again.status, 201); // idempotente, não consome limite
});

test('Importação CSV: parser pt-BR/B3/EN, preview e dedupe na confirmação', async () => {
  assert.equal(parseLocalizedNumber('1.234,56'), 1234.56);
  assert.equal(parseLocalizedNumber('R$ 38,50'), 38.5);
  assert.equal(parseLocalizedNumber('1,234.56'), 1234.56);
  assert.equal(parseLocalizedNumber('abc'), null);

  const ptBr = parsePortfolioCsv(
    [
      'Ativo;Quantidade;Preço Médio',
      'PETR4;100;38,50',
      'VALE3;1.000;62,10',
      'LINHA RUIM;abc;10,00',
      ';10;10,00',
    ].join('\n')
  );
  assert.deepEqual(ptBr.rows, [
    { symbol: 'PETR4', quantity: 100, avgPrice: 38.5 },
    { symbol: 'VALE3', quantity: 1000, avgPrice: 62.1 },
  ]);
  assert.equal(ptBr.summary.total, 4);
  assert.equal(ptBr.summary.valid, 2);
  assert.equal(ptBr.summary.invalid, 2);
  assert.equal(ptBr.errors.length, 2);

  const b3 = parsePortfolioCsv('Produto;Quantidade;Preço médio\nMXRF11 - MAXI RENDA FII;50;10,25');
  assert.deepEqual(b3.rows, [{ symbol: 'MXRF11', quantity: 50, avgPrice: 10.25 }]);

  const en = parsePortfolioCsv('symbol,quantity,avg price\nITUB4,200,32.5');
  assert.deepEqual(en.rows, [{ symbol: 'ITUB4', quantity: 200, avgPrice: 32.5 }]);

  const snake = parsePortfolioCsv('ativo;quantidade;preco_medio\nPETR4;100;34,50');
  assert.deepEqual(snake.rows, [{ symbol: 'PETR4', quantity: 100, avgPrice: 34.5 }]);

  const noPrice = parsePortfolioCsv('Ativo;Quantidade\nPETR4;100');
  assert.equal(noPrice.rows.length, 0);
  assert.equal(noPrice.summary.invalid, 1);
  assert.ok(noPrice.errors[0].message.includes('preço médio'));

  const preview = await req('POST', '/api/import/portfolio/preview', {
    csv: 'Ativo;Quantidade;Preço Médio\nPETR4;100;38,50\nVALE3;200;62,10',
  });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.summary.valid, 2);

  const confirm = await req('POST', '/api/import/portfolio/confirm', { rows: preview.data.rows });
  assert.equal(confirm.status, 200);
  assert.deepEqual(confirm.data, { imported: 2, skipped: 0 });

  const again = await req('POST', '/api/import/portfolio/confirm', { rows: preview.data.rows });
  assert.deepEqual(again.data, { imported: 0, skipped: 2 }); // sem duplicar posição igual

  const batch = await req('POST', '/api/import/portfolio/confirm', {
    rows: [
      { symbol: 'BBAS3', quantity: 10, avgPrice: 25 },
      { symbol: 'BBAS3', quantity: 10, avgPrice: 25 },
      { symbol: '!!', quantity: 10, avgPrice: 25 },
    ],
  });
  assert.deepEqual(batch.data, { imported: 1, skipped: 2 });
});

test('Conta/LGPD: perfil, exportação sem segredos e exclusão só dos dados do usuário', async () => {
  await db.runAsync(
    "INSERT INTO investments (user_id, symbol, quantity, avg_price) VALUES ('outro-usuario', 'VALE3', 5, 60)"
  );

  const saved = await req('PUT', '/api/account/profile', { profile: 'moderado', goal: 'renda mensal' });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data, { profile: 'moderado', goal: 'renda mensal' });
  const profile = await req('GET', '/api/account/profile');
  assert.deepEqual(profile.data, { profile: 'moderado', goal: 'renda mensal' });

  const exported = await req('GET', '/api/account/export');
  assert.equal(exported.status, 200);
  assert.ok(exported.data.investments.length >= 1);
  assert.ok(exported.data.alerts.length >= 1);
  assert.equal(exported.data.watchlists[0].items.length, 10);
  assert.equal(exported.data.profile.goal, 'renda mensal');
  assert.equal(exported.data.subscription.plan, 'free');
  assert.equal(exported.data.botPreferences.alerts, false);
  assert.ok(!JSON.stringify(exported.data).includes('code_hash'));

  const noConfirm = await req('DELETE', '/api/account/data', {});
  assert.equal(noConfirm.status, 400);

  const deleted = await req('DELETE', '/api/account/data', { confirm: 'APAGAR' });
  assert.equal(deleted.status, 200);
  assert.ok(deleted.data.deleted.investments >= 1);
  assert.ok(deleted.data.deleted.alerts >= 1);
  assert.equal(deleted.data.deleted.watchlists, 1);
  assert.equal(deleted.data.deleted.watchlistItems, 10);

  const after = await req('GET', '/api/account/export');
  assert.deepEqual(after.data.investments, []);
  assert.deepEqual(after.data.alerts, []);
  assert.deepEqual(after.data.watchlists, []);
  assert.deepEqual(after.data.profile, { profile: '', goal: '' });

  // Dados de outro usuário permanecem intactos
  const other = await db.getAsync(
    "SELECT COUNT(*) AS total FROM investments WHERE user_id = 'outro-usuario'"
  );
  assert.equal(Number(other.total), 1);
});
