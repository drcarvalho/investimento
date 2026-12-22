const express = require('express');
const router = express.Router();
const db = require('../models/db');
const { parsePortfolioCsv, normalizeImportRows } = require('../services/importCsv');

function resolveUserId(req) {
  return req.user?.id ? String(req.user.id) : 'default';
}

// POST /api/import/portfolio/preview — interpreta o CSV sem gravar nada
router.post('/portfolio/preview', async (req, res) => {
  try {
    const csv = req.body?.csv;
    if (typeof csv !== 'string' || !csv.trim()) {
      return res.status(400).json({ error: 'Envie o conteúdo do CSV no campo "csv".' });
    }
    res.json(parsePortfolioCsv(csv));
  } catch (err) {
    console.error('Error previewing portfolio import:', err.message);
    res.status(500).json({ error: 'Falha ao interpretar o CSV' });
  }
});

// POST /api/import/portfolio/confirm — grava as linhas confirmadas em
// investments, sem duplicar posição idêntica (symbol+quantity+avg_price).
router.post('/portfolio/confirm', async (req, res) => {
  try {
    if (!Array.isArray(req.body?.rows)) {
      return res.status(400).json({ error: 'Envie as linhas confirmadas no campo "rows".' });
    }
    const userId = resolveUserId(req);
    const { valid, invalid } = normalizeImportRows(req.body.rows);

    const existing = await db.allAsync(
      'SELECT symbol, quantity, avg_price FROM investments WHERE user_id = ?',
      [userId]
    );
    const seen = new Set(
      existing.map(
        (r) => `${String(r.symbol).toUpperCase()}|${Number(r.quantity)}|${Number(r.avg_price).toFixed(4)}`
      )
    );

    let imported = 0;
    let skipped = invalid;
    for (const row of valid) {
      const key = `${row.symbol}|${row.quantity}|${row.avgPrice.toFixed(4)}`;
      if (seen.has(key)) {
        skipped += 1;
        continue;
      }
      await db.runAsync(
        'INSERT INTO investments (user_id, symbol, quantity, avg_price, current_price) VALUES (?, ?, ?, ?, NULL)',
        [userId, row.symbol, row.quantity, row.avgPrice]
      );
      seen.add(key);
      imported += 1;
    }
    res.json({ imported, skipped });
  } catch (err) {
    console.error('Error confirming portfolio import:', err.message);
    res.status(500).json({ error: 'Falha ao importar carteira' });
  }
});

module.exports = router;
