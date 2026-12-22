const crypto = require('crypto');
const db = require('../models/db');

// Serviço do bot Telegram. Sem TELEGRAM_BOT_TOKEN o serviço opera em modo
// degradado honesto: nada é enviado, `delivered` volta false e o chamador
// recebe o texto que seria enviado (reply), sem fingir entrega.

const DEFAULT_PREFERENCES = {
  alerts: true,
  dailySummary: false,
  dividends: true,
  quietStart: null,
  quietEnd: null,
  sendHour: 8,
};

const LINK_CODE_TTL_MS = 15 * 60 * 1000;

function getBotToken(env = process.env) {
  return String(env.TELEGRAM_BOT_TOKEN || '').trim() || null;
}

function getBotUsername(env = process.env) {
  const raw = String(env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '');
  return raw || null;
}

function isTelegramConfigured(env = process.env) {
  return Boolean(getBotToken(env));
}

function normalizeHour(value, { allowNull = false } = {}) {
  if (value === null || value === undefined || value === '') {
    return allowNull ? null : undefined;
  }
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23) {
    return value;
  }
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (match) {
      const hour = Number(match[1]);
      const minute = match[2] ? Number(match[2]) : 0;
      if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
        // Preserva "HH:MM" quando o cliente manda nesse formato.
        return match[2] ? `${String(hour).padStart(2, '0')}:${match[2]}` : hour;
      }
    }
  }
  return undefined;
}

// Mescla preferências recebidas sobre a base, validando tipos. Retorna
// { preferences } ou { error }.
function normalizePreferences(input, base = DEFAULT_PREFERENCES) {
  if (input === undefined || input === null) return { preferences: { ...base } };
  if (typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Preferências inválidas' };
  }
  const preferences = { ...base };
  for (const key of ['alerts', 'dailySummary', 'dividends']) {
    if (key in input) {
      if (typeof input[key] !== 'boolean') {
        return { error: `Preferência "${key}" deve ser true ou false` };
      }
      preferences[key] = input[key];
    }
  }
  for (const key of ['quietStart', 'quietEnd']) {
    if (key in input) {
      const value = normalizeHour(input[key], { allowNull: true });
      if (value === undefined) {
        return { error: `Preferência "${key}" deve ser uma hora (0-23 ou "HH:MM") ou null` };
      }
      preferences[key] = value;
    }
  }
  if ('sendHour' in input) {
    const value = normalizeHour(input.sendHour);
    if (value === undefined || value === null) {
      return { error: 'Preferência "sendHour" deve ser uma hora (0-23 ou "HH:MM")' };
    }
    preferences.sendHour = typeof value === 'string' ? Number(value.slice(0, 2)) : value;
  }
  return { preferences };
}

function parsePreferences(raw) {
  let parsed = {};
  if (raw && typeof raw === 'object') {
    parsed = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  const { preferences } = normalizePreferences(parsed, DEFAULT_PREFERENCES);
  return preferences || { ...DEFAULT_PREFERENCES };
}

function hourValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  const match = String(value).match(/^(\d{1,2})/);
  return match ? Number(match[1]) : null;
}

// Horário de silêncio: janela [quietStart, quietEnd) em horas locais do
// servidor, podendo cruzar a meia-noite (ex.: 22 -> 7).
function isQuietHour(preferences, date = new Date()) {
  const start = hourValue(preferences?.quietStart);
  const end = hourValue(preferences?.quietEnd);
  if (start === null || end === null || start === end) return false;
  const hour = date.getHours();
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

async function getLink(userId) {
  const row = await db
    .getAsync(
      'SELECT user_id, chat_id, preferences, linked_at FROM telegram_links WHERE user_id = ?',
      [userId]
    )
    .catch(() => null);
  if (!row) return null;
  return {
    userId: row.user_id,
    chatId: row.chat_id || null,
    preferences: parsePreferences(row.preferences),
    linkedAt: row.linked_at || null,
  };
}

async function getLinkByChatId(chatId) {
  const row = await db
    .getAsync(
      'SELECT user_id, chat_id, preferences, linked_at FROM telegram_links WHERE chat_id = ?',
      [String(chatId)]
    )
    .catch(() => null);
  if (!row) return null;
  return {
    userId: row.user_id,
    chatId: row.chat_id || null,
    preferences: parsePreferences(row.preferences),
    linkedAt: row.linked_at || null,
  };
}

// Persiste preferências mesmo antes do vínculo (chat_id fica NULL até o
// /start CODIGO), para a tela de configurações funcionar em qualquer ordem.
async function savePreferences(userId, preferences) {
  await db.runAsync(
    `INSERT INTO telegram_links (user_id, chat_id, preferences, linked_at)
     VALUES (?, NULL, ?, NULL)
     ON CONFLICT(user_id) DO UPDATE SET preferences = excluded.preferences`,
    [userId, JSON.stringify(preferences)]
  );
  return preferences;
}

async function unlinkUser(userId) {
  const result = await db.runAsync(
    'UPDATE telegram_links SET chat_id = NULL, linked_at = NULL WHERE user_id = ? AND chat_id IS NOT NULL',
    [userId]
  );
  return result.changes > 0;
}

async function unlinkChat(chatId) {
  const result = await db.runAsync(
    'UPDATE telegram_links SET chat_id = NULL, linked_at = NULL WHERE chat_id = ?',
    [String(chatId)]
  );
  return result.changes > 0;
}

function hashLinkCode(code) {
  return crypto.createHash('sha256').update(String(code).trim().toUpperCase()).digest('hex');
}

function generateLinkCode() {
  // Sem caracteres ambíguos (0/O, 1/I/L) para digitar no Telegram.
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += alphabet[crypto.randomInt(alphabet.length)];
  }
  return code;
}

async function createLinkCode(userId, now = new Date()) {
  const code = generateLinkCode();
  const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);
  await db.runAsync(
    'INSERT INTO telegram_link_codes (code_hash, user_id, expires_at, used_at, created_at) VALUES (?, ?, ?, NULL, ?)',
    [hashLinkCode(code), userId, expiresAt.toISOString(), now.toISOString()]
  );
  return { code, expiresAt: expiresAt.toISOString() };
}

// Consome o código (uso único, com expiração) e vincula o chat ao usuário.
async function consumeLinkCode(code, chatId, now = new Date()) {
  const codeHash = hashLinkCode(code || '');
  const row = await db
    .getAsync(
      'SELECT code_hash, user_id, expires_at, used_at FROM telegram_link_codes WHERE code_hash = ?',
      [codeHash]
    )
    .catch(() => null);
  if (!row) return { ok: false, error: 'Código não encontrado. Gere um novo código no portal.' };
  if (row.used_at) return { ok: false, error: 'Este código já foi usado. Gere um novo código no portal.' };
  if (!row.expires_at || new Date(row.expires_at).getTime() <= now.getTime()) {
    return { ok: false, error: 'Este código expirou. Gere um novo código no portal.' };
  }
  const marked = await db.runAsync(
    'UPDATE telegram_link_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL',
    [now.toISOString(), codeHash]
  );
  if (marked.changes === 0) {
    return { ok: false, error: 'Este código já foi usado. Gere um novo código no portal.' };
  }
  // Um chat pertence a uma conta por vez: vincular transfere o chat e
  // desvincula qualquer outra conta que o usava (comandos nunca ambíguos).
  await db.runAsync(
    'UPDATE telegram_links SET chat_id = NULL, linked_at = NULL WHERE chat_id = ? AND user_id <> ?',
    [String(chatId), row.user_id]
  );
  // Um chat pertence a uma conta por vez: vincular transfere o chat e
  // desvincula qualquer outra conta que o usava (comandos nunca ambíguos).
  await db.runAsync(
    'UPDATE telegram_links SET chat_id = NULL, linked_at = NULL WHERE chat_id = ? AND user_id <> ?',
    [String(chatId), row.user_id]
  );
  await db.runAsync(
    `INSERT INTO telegram_links (user_id, chat_id, preferences, linked_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       chat_id = excluded.chat_id,
       linked_at = excluded.linked_at`,
    [row.user_id, String(chatId), JSON.stringify(DEFAULT_PREFERENCES), now.toISOString()]
  );
  return { ok: true, userId: row.user_id };
}

// Envia mensagem via Bot API. Sem token ou em falha de rede, retorna
// delivered:false com o motivo — nunca lança nem finge entrega.
async function sendTelegramMessage(chatId, text) {
  const token = getBotToken();
  if (!token) return { delivered: false, reason: 'telegram_not_configured' };
  if (chatId === null || chatId === undefined || chatId === '') {
    return { delivered: false, reason: 'chat_not_linked' };
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { delivered: false, reason: `telegram_http_${response.status}` };
    const body = await response.json().catch(() => null);
    return body?.ok
      ? { delivered: true }
      : { delivered: false, reason: 'telegram_rejected' };
  } catch {
    return { delivered: false, reason: 'telegram_network_error' };
  }
}

// Notifica o usuário respeitando vínculo, preferência do tipo de mensagem e
// horário de silêncio. kind: 'alerts' | 'dividends' | 'dailySummary'.
async function notifyUser(userId, text, kind = 'alerts', now = new Date()) {
  const link = await getLink(userId);
  if (!link?.chatId) return { delivered: false, reason: 'chat_not_linked' };
  if (link.preferences[kind] === false) return { delivered: false, reason: 'preference_disabled' };
  if (isQuietHour(link.preferences, now)) return { delivered: false, reason: 'quiet_hours' };
  return sendTelegramMessage(link.chatId, text);
}

module.exports = {
  DEFAULT_PREFERENCES,
  LINK_CODE_TTL_MS,
  getBotToken,
  getBotUsername,
  isTelegramConfigured,
  normalizePreferences,
  parsePreferences,
  isQuietHour,
  getLink,
  getLinkByChatId,
  savePreferences,
  unlinkUser,
  unlinkChat,
  hashLinkCode,
  generateLinkCode,
  createLinkCode,
  consumeLinkCode,
  sendTelegramMessage,
  notifyUser,
};
