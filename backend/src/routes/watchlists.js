const express = require('express');
const router = express.Router();
const { resolveUserId } = require('../utils/user');
const db = require('../models/db');
const { normalizeTicker } = require('../utils/validation');
const billing = require('../services/billing');

// GET /api/watchlists — List all watchlists with their tickers
router.get('/', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    let lists = await db.allAsync(
      'SELECT id, name, created_at FROM watchlists WHERE user_id = ? ORDER BY id ASC',
      [userId]
    );
    if (lists.length === 0) {
      const now = new Date().toISOString();
      const created = await db.runAsync(
        'INSERT INTO watchlists (user_id, name, created_at) VALUES (?, ?, ?)',
        [userId, 'Minha Lista Principal', now]
      ).catch(() => null);
      if (created?.lastID) {
        lists = [{ id: created.lastID, name: 'Minha Lista Principal', created_at: now }];
      }
    }
    const listIds = lists.map((l) => l.id);
    const items = listIds.length > 0
      ? await db.allAsync(
          `SELECT watchlist_id, symbol, added_at FROM watchlist_items WHERE watchlist_id IN (${listIds.map(() => '?').join(',')}) ORDER BY added_at DESC`,
          listIds
        )
      : [];

    const byList = new Map();
    for (const item of items) {
      if (!byList.has(item.watchlist_id)) byList.set(item.watchlist_id, []);
      byList.get(item.watchlist_id).push(item.symbol);
    }

    res.json(
      lists.map((l, idx) => ({
        ...l,
        isDefault: idx === 0,
        symbols: byList.get(l.id) || [],
      }))
    );
  } catch (err) {
    console.error('Error fetching watchlists:', err.message);
    res.status(500).json({ error: 'Falha ao carregar listas de acompanhamento' });
  }
});

// Limites de listas e de favoritos (lista principal) vêm do plano
// (Free: 1 lista/10 favoritos; Pro: 20 listas/200 favoritos).
// Listas secundárias mantêm um teto técnico por lista.
const MAX_ITEMS_PER_LIST = 100;

// POST /api/watchlists — Create a new custom watchlist
router.post('/', async (req, res) => {
  try {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (rawName.length < 2 || rawName.length > 60) {
      return res.status(400).json({ error: 'Nome da lista deve ter entre 2 e 60 caracteres' });
    }
    const userId = resolveUserId(req);
    const check = await billing.checkLimit(userId, 'lists');
    if (!check.allowed) {
      return res.status(402).json(billing.planLimitBody(check, 'listas'));
    }
    const now = new Date().toISOString();
    const result = await db.runAsync(
      'INSERT INTO watchlists (user_id, name, created_at) VALUES (?, ?, ?)',
      [userId, rawName, now]
    );
    res.status(201).json({ id: result.lastID, name: rawName, created_at: now, symbols: [] });
  } catch (err) {
    if (err.code === '23505' || (err.message && /UNIQUE|duplicate key/i.test(err.message))) {
      return res.status(409).json({ error: 'Já existe uma lista com esse nome' });
    }
    res.status(500).json({ error: 'Falha ao criar lista' });
  }
});

// DELETE /api/watchlists/:id — Delete a custom watchlist (protects user's primary/default list)
router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'ID de lista inválido' });
    }
    const userId = resolveUserId(req);
    const firstList = await db.getAsync(
      'SELECT id FROM watchlists WHERE user_id = ? ORDER BY id ASC LIMIT 1',
      [userId]
    );
    if (firstList && Number(firstList.id) === id) {
      return res.status(400).json({ error: 'A lista principal não pode ser removida' });
    }
    const result = await db.runAsync('DELETE FROM watchlists WHERE id = ? AND user_id = ?', [id, userId]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Lista não encontrada' });
    }
    res.json({ deleted: id });
  } catch {
    res.status(500).json({ error: 'Falha ao remover lista' });
  }
});

// POST /api/watchlists/:id/items — Add ticker to watchlist
router.post('/:id/items', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const symbol = normalizeTicker(req.body?.symbol);
    if (!Number.isInteger(id) || id < 1 || !symbol) {
      return res.status(400).json({ error: 'Lista ou ticker inválido' });
    }
    const userId = resolveUserId(req);
    const list = await db.getAsync('SELECT id FROM watchlists WHERE id = ? AND user_id = ?', [id, userId]);
    if (!list) return res.status(404).json({ error: 'Lista não encontrada' });

    const principal = await db.getAsync(
      'SELECT id FROM watchlists WHERE user_id = ? ORDER BY id ASC LIMIT 1',
      [userId]
    );
    const isPrincipal = principal && Number(principal.id) === id;
    if (isPrincipal) {
      // Favoritos = itens da lista principal, limitados pelo plano.
      // Re-adicionar um ticker já presente é idempotente e não consome limite.
      const alreadyThere = await db.getAsync(
        'SELECT symbol FROM watchlist_items WHERE watchlist_id = ? AND symbol = ?',
        [id, symbol]
      );
      if (!alreadyThere) {
        const check = await billing.checkLimit(userId, 'favorites');
        if (!check.allowed) {
          return res.status(402).json(billing.planLimitBody(check, 'favoritos'));
        }
      }
    } else {
      // Re-adicionar ticker já presente é idempotente, mesmo no teto da lista.
      const alreadyThere = await db.getAsync(
        'SELECT symbol FROM watchlist_items WHERE watchlist_id = ? AND symbol = ?',
        [id, symbol]
      );
      const itemCount = alreadyThere
        ? { total: 0 }
        : await db.getAsync(
            'SELECT COUNT(*) AS total FROM watchlist_items WHERE watchlist_id = ?',
            [id]
          );
      if (Number(itemCount?.total || 0) >= MAX_ITEMS_PER_LIST) {
        return res.status(400).json({ error: `Limite máximo de ${MAX_ITEMS_PER_LIST} ativos por lista atingido.` });
      }
    }

    await db.runAsync(
      `INSERT INTO watchlist_items (watchlist_id, symbol, added_at)
       VALUES (?, ?, ?)
       ON CONFLICT (watchlist_id, symbol) DO NOTHING`,
      [id, symbol, new Date().toISOString()]
    );
    res.status(201).json({ watchlist_id: id, symbol });
  } catch {
    res.status(500).json({ error: 'Falha ao adicionar ativo na lista' });
  }
});

// DELETE /api/watchlists/:id/items/:symbol — Remove ticker from watchlist
router.delete('/:id/items/:symbol', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const symbol = normalizeTicker(req.params.symbol);
    if (!Number.isInteger(id) || id < 1 || !symbol) {
      return res.status(400).json({ error: 'Lista ou ticker inválido' });
    }
    const userId = resolveUserId(req);
    const list = await db.getAsync('SELECT id FROM watchlists WHERE id = ? AND user_id = ?', [id, userId]);
    if (!list) return res.status(404).json({ error: 'Lista não encontrada' });
    await db.runAsync(
      'DELETE FROM watchlist_items WHERE watchlist_id = ? AND symbol = ?',
      [id, symbol]
    );
    res.json({ watchlist_id: id, removed: symbol });
  } catch {
    res.status(500).json({ error: 'Falha ao remover ativo da lista' });
  }
});

module.exports = router;

