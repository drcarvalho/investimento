const express = require('express');
const router = express.Router();
const db = require('../models/db');
const telegram = require('../services/telegram');
const billing = require('../services/billing');
const alertsService = require('../services/alerts');

function resolveUserId(req) {
  return req.user?.id ? String(req.user.id) : 'default';
}

function safeParseChecklist(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadProfile(userId) {
  const row = await db
    .getAsync('SELECT profile, goal, updated_at FROM user_profiles WHERE user_id = ?', [userId])
    .catch(() => null);
  return {
    profile: row?.profile || '',
    goal: row?.goal || '',
    updated_at: row?.updated_at || null,
  };
}

// GET /api/account/profile
router.get('/profile', async (req, res) => {
  try {
    const { profile, goal } = await loadProfile(resolveUserId(req));
    res.json({ profile, goal });
  } catch (err) {
    console.error('Error loading profile:', err.message);
    res.status(500).json({ error: 'Falha ao carregar perfil' });
  }
});

// PUT /api/account/profile — perfil de investidor e objetivo declarados
router.put('/profile', async (req, res) => {
  try {
    const { profile, goal } = req.body || {};
    if (profile !== undefined && typeof profile !== 'string') {
      return res.status(400).json({ error: 'Campo "profile" deve ser texto' });
    }
    if (goal !== undefined && typeof goal !== 'string') {
      return res.status(400).json({ error: 'Campo "goal" deve ser texto' });
    }
    const userId = resolveUserId(req);
    const current = await loadProfile(userId);
    const next = {
      profile: profile !== undefined ? profile.trim().slice(0, 200) : current.profile,
      goal: goal !== undefined ? goal.trim().slice(0, 500) : current.goal,
    };
    await db.runAsync(
      `INSERT INTO user_profiles (user_id, profile, goal, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         profile = excluded.profile,
         goal = excluded.goal,
         updated_at = excluded.updated_at`,
      [userId, next.profile, next.goal, new Date().toISOString()]
    );
    res.json(next);
  } catch (err) {
    console.error('Error saving profile:', err.message);
    res.status(500).json({ error: 'Falha ao salvar perfil' });
  }
});

// GET /api/account/export — portabilidade (LGPD): todos os dados do usuário,
// sem segredos nem códigos de vínculo.
router.get('/export', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const [investments, notes, watchlists, alerts, profile, subscription, botLink] =
      await Promise.all([
        db.allAsync(
          'SELECT id, symbol, quantity, avg_price, current_price FROM investments WHERE user_id = ? ORDER BY symbol ASC',
          [userId]
        ),
        db.allAsync(
          'SELECT symbol, thesis, risks, target_price, checklist, updated_at FROM stock_notes WHERE user_id = ? ORDER BY symbol ASC',
          [userId]
        ),
        db.allAsync(
          'SELECT id, name, created_at FROM watchlists WHERE user_id = ? ORDER BY id ASC',
          [userId]
        ),
        alertsService.listAlerts(userId),
        loadProfile(userId),
        billing.getSubscription(userId),
        telegram.getLink(userId),
      ]);

    const listIds = watchlists.map((l) => l.id);
    const items = listIds.length
      ? await db.allAsync(
          `SELECT watchlist_id, symbol, added_at FROM watchlist_items WHERE watchlist_id IN (${listIds.map(() => '?').join(',')}) ORDER BY added_at ASC`,
          listIds
        )
      : [];
    const itemsByList = new Map();
    for (const item of items) {
      if (!itemsByList.has(item.watchlist_id)) itemsByList.set(item.watchlist_id, []);
      itemsByList.get(item.watchlist_id).push({ symbol: item.symbol, added_at: item.added_at });
    }

    res.json({
      exportedAt: new Date().toISOString(),
      investments,
      notes: notes.map((n) => ({ ...n, checklist: safeParseChecklist(n.checklist) })),
      watchlists: watchlists.map((l) => ({ ...l, items: itemsByList.get(l.id) || [] })),
      alerts,
      profile: { profile: profile.profile, goal: profile.goal },
      subscription: {
        plan: subscription.plan,
        status: subscription.status,
        provider: subscription.provider,
        updated_at: subscription.updated_at,
      },
      botPreferences: botLink?.preferences || { ...telegram.DEFAULT_PREFERENCES },
      bot: {
        linked: Boolean(botLink?.chatId),
        preferences: botLink?.preferences || { ...telegram.DEFAULT_PREFERENCES },
      },
    });
  } catch (err) {
    console.error('Error exporting account data:', err.message);
    res.status(500).json({ error: 'Falha ao exportar dados da conta' });
  }
});

// DELETE /api/account/data — apaga os dados do usuário atual (LGPD).
// Exige confirmação explícita { confirm: 'APAGAR' }.
router.delete('/data', async (req, res) => {
  try {
    if (req.body?.confirm !== 'APAGAR') {
      return res.status(400).json({
        error: 'Confirmação necessária: envie { "confirm": "APAGAR" } para apagar seus dados.',
      });
    }
    const userId = resolveUserId(req);

    const deletions = [
      ['watchlistItems', 'DELETE FROM watchlist_items WHERE watchlist_id IN (SELECT id FROM watchlists WHERE user_id = ?)'],
      ['watchlists', 'DELETE FROM watchlists WHERE user_id = ?'],
      ['investments', 'DELETE FROM investments WHERE user_id = ?'],
      ['notes', 'DELETE FROM stock_notes WHERE user_id = ?'],
      ['alertEvents', 'DELETE FROM alert_events WHERE user_id = ?'],
      ['alerts', 'DELETE FROM user_alerts WHERE user_id = ?'],
      ['telegramLinks', 'DELETE FROM telegram_links WHERE user_id = ?'],
      ['telegramLinkCodes', 'DELETE FROM telegram_link_codes WHERE user_id = ?'],
      ['profile', 'DELETE FROM user_profiles WHERE user_id = ?'],
      ['subscription', 'DELETE FROM user_subscriptions WHERE user_id = ?'],
      ['portfolioSnapshots', 'DELETE FROM portfolio_snapshots WHERE user_id = ?'],
      ['portfolioTransactions', 'DELETE FROM portfolio_transactions WHERE user_id = ?'],
    ];

    const deleted = {};
    for (const [key, sql] of deletions) {
      const result = await db.runAsync(sql, [userId]).catch(() => ({ changes: 0 }));
      deleted[key] = result.changes || 0;
    }
    res.json({ ok: true, deleted });
  } catch (err) {
    console.error('Error deleting account data:', err.message);
    res.status(500).json({ error: 'Falha ao apagar dados da conta' });
  }
});

module.exports = router;
