const express = require('express');
const router = express.Router();
const { resolveUserId } = require('../utils/user');
const db = require('../models/db');
const telegram = require('../services/telegram');
const alertsService = require('../services/alerts');
const { timingSafeEqualStr } = require('../middleware/security');

function linkInstructions(code) {
  const username = telegram.getBotUsername();
  const where = username
    ? `Abra o Telegram, converse com @${username}`
    : 'Abra o Telegram e converse com o bot do Investimento Flash';
  return `${where} e envie: /start ${code} (o código expira em 15 minutos e só pode ser usado uma vez).`;
}

// GET /api/bot/status
router.get('/status', async (req, res) => {
  try {
    const link = await telegram.getLink(resolveUserId(req));
    res.json({
      linked: Boolean(link?.chatId),
      telegramConfigured: telegram.isTelegramConfigured(),
      botUsername: telegram.getBotUsername(),
      preferences: link?.preferences || { ...telegram.DEFAULT_PREFERENCES },
    });
  } catch (err) {
    console.error('Error loading bot status:', err.message);
    res.status(500).json({ error: 'Falha ao carregar status do bot' });
  }
});

// POST /api/bot/link-code — Código de uso único (guardado apenas como hash)
router.post('/link-code', async (req, res) => {
  try {
    const { code, expiresAt } = await telegram.createLinkCode(resolveUserId(req));
    res.status(201).json({ code, expiresAt, instructions: linkInstructions(code) });
  } catch (err) {
    console.error('Error creating link code:', err.message);
    res.status(500).json({ error: 'Falha ao gerar código de vínculo' });
  }
});

// PUT /api/bot/preferences
router.put('/preferences', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const link = await telegram.getLink(userId);
    const base = link?.preferences || telegram.DEFAULT_PREFERENCES;
    const { preferences, error } = telegram.normalizePreferences(req.body, base);
    if (error) return res.status(400).json({ error });
    await telegram.savePreferences(userId, preferences);
    res.json({ preferences, linked: Boolean(link?.chatId) });
  } catch (err) {
    console.error('Error saving bot preferences:', err.message);
    res.status(500).json({ error: 'Falha ao salvar preferências do bot' });
  }
});

// DELETE /api/bot/link — Desvincula o chat (preferências são mantidas)
router.delete('/link', async (req, res) => {
  try {
    await telegram.unlinkUser(resolveUserId(req));
    res.json({ linked: false });
  } catch (err) {
    console.error('Error unlinking bot:', err.message);
    res.status(500).json({ error: 'Falha ao desvincular o Telegram' });
  }
});

const COMMANDS_HELP = [
  'Comandos disponíveis:',
  '/alertas — lista os alertas que você definiu',
  '/carteira — resumo das suas posições cadastradas',
  '/parar — desvincula este chat e interrompe as mensagens',
  'Conteúdo educacional, sem recomendação de compra ou venda.',
].join('\n');

const TYPE_LABELS = {
  price_above: 'preço acima de',
  price_below: 'preço abaixo de',
  change_pct: 'variação do dia de',
  dividend: 'provento a partir de',
  score_drop: 'score abaixo de',
};

function formatNumber(value) {
  return Number(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

async function handleCommand(chatId, rawText) {
  const text = String(rawText || '').trim();
  const [rawCommand, ...args] = text.split(/\s+/);
  const command = (rawCommand || '').split('@')[0].toLowerCase();

  if (command === '/start') {
    const code = args[0];
    if (!code) {
      const link = await telegram.getLinkByChatId(chatId);
      if (link) return `Este chat já está vinculado à sua conta.\n${COMMANDS_HELP}`;
      return [
        'Olá! Para vincular este chat à sua conta do Investimento Flash:',
        '1. Abra o portal e gere um código de vínculo na área do bot.',
        '2. Envie aqui: /start SEUCODIGO',
        'O código expira em 15 minutos e só pode ser usado uma vez.',
      ].join('\n');
    }
    const result = await telegram.consumeLinkCode(code, chatId);
    if (!result.ok) return result.error;
    return `Chat vinculado com sucesso à sua conta. Você receberá aqui os alertas que você mesmo definiu.\n${COMMANDS_HELP}`;
  }

  if (command === '/parar') {
    const removed = await telegram.unlinkChat(chatId);
    return removed
      ? 'Pronto: este chat foi desvinculado e você não receberá mais mensagens. Para voltar, gere um novo código no portal.'
      : 'Este chat não estava vinculado a nenhuma conta.';
  }

  if (command === '/alertas' || command === '/carteira') {
    const link = await telegram.getLinkByChatId(chatId);
    if (!link) {
      return 'Este chat ainda não está vinculado. Gere um código no portal e envie /start SEUCODIGO.';
    }
    if (command === '/alertas') {
      const alerts = await alertsService.listAlerts(link.userId);
      if (alerts.length === 0) {
        return 'Você ainda não definiu nenhum alerta. Crie alertas no portal com os seus próprios critérios.';
      }
      const lines = alerts.slice(0, 20).map((a) => {
        const status = a.active ? 'ativo' : 'pausado';
        return `• ${a.symbol}: ${TYPE_LABELS[a.type] || a.type} ${formatNumber(a.threshold)} (${status})`;
      });
      if (alerts.length > 20) lines.push(`… e mais ${alerts.length - 20} alerta(s) no portal.`);
      return ['Seus alertas:', ...lines].join('\n');
    }
    // /carteira — resumo real das posições cadastradas
    const positions = await db.allAsync(
      `SELECT i.symbol, i.quantity, i.avg_price, a.price AS current_price
       FROM investments i
       LEFT JOIN assets a ON a.symbol = i.symbol
       WHERE i.user_id = ?
       ORDER BY i.symbol ASC`,
      [link.userId]
    );
    if (positions.length === 0) {
      return 'Sua carteira está vazia no portal: nenhuma posição cadastrada ainda.';
    }
    // Totais sobre TODAS as posições; a lista exibida é limitada a 20.
    let totalCost = 0;
    let totalValue = 0;
    let valued = 0;
    for (const p of positions) {
      totalCost += Number(p.quantity) * Number(p.avg_price);
      if (p.current_price != null && Number(p.current_price) > 0) {
        totalValue += Number(p.quantity) * Number(p.current_price);
        valued += 1;
      }
    }
    const lines = positions.slice(0, 20).map((p) => {
      let suffix = '';
      if (p.current_price != null && Number(p.current_price) > 0) {
        const value = Number(p.quantity) * Number(p.current_price);
        suffix = ` · valor atual R$ ${formatNumber(value)}`;
      }
      return `• ${p.symbol}: ${p.quantity} × preço médio R$ ${formatNumber(p.avg_price)}${suffix}`;
    });
    if (positions.length > 20) lines.push(`… e mais ${positions.length - 20} posição(ões) no portal.`);
    const summary =
      valued > 0
        ? `\nCusto total cadastrado: R$ ${formatNumber(totalCost)} · valor atual das posições com cotação: R$ ${formatNumber(totalValue)}.`
        : `\nCusto total cadastrado: R$ ${formatNumber(totalCost)} (sem cotação atual disponível).`;
    return ['Resumo da sua carteira cadastrada:', ...lines, summary].join('\n');
  }

  return COMMANDS_HELP;
}

// POST /api/bot/webhook — chamado pelo Telegram (fora do writeAccessGuard).
// Se TELEGRAM_WEBHOOK_SECRET estiver configurado, exige o header secreto.
// Sem TELEGRAM_BOT_TOKEN, responde em modo degradado: { ok, delivered:false, reply }.
async function webhookHandler(req, res) {
  try {
    const secret = String(process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    if (secret) {
      const provided = req.headers['x-telegram-bot-api-secret-token'] || '';
      if (!timingSafeEqualStr(provided, secret)) {
        return res.status(401).json({ error: 'Webhook secret inválido ou ausente' });
      }
    }
    const message = req.body?.message || req.body?.edited_message || null;
    const chatId = message?.chat?.id;
    const text = message?.text;
    if (chatId === undefined || chatId === null || typeof text !== 'string') {
      return res.json({ ok: true, delivered: false, reply: null });
    }
    const reply = await handleCommand(chatId, text);
    const delivery = await telegram.sendTelegramMessage(chatId, reply);
    return res.json({ ok: true, delivered: delivery.delivered, reply });
  } catch (err) {
    console.error('Error handling telegram webhook:', err.message);
    return res.status(500).json({ error: 'Falha ao processar webhook do Telegram' });
  }
}

module.exports = router;
module.exports.webhookHandler = webhookHandler;
module.exports.handleCommand = handleCommand;
