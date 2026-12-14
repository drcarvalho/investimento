const express = require('express');
const router = express.Router();
const db = require('../models/db');
const staticIndicators = require('../data/indicators-static.json');
const { getFullStockList, getFundsList } = require('../services/brapi');
const { normalizeTicker } = require('../utils/validation');
const { withTimeout } = require('../utils/async');

const ETF_SYMBOLS = new Set([
  'BOVA11', 'BOVV11', 'BOVB11', 'SMAL11', 'IVVB11', 'SPXI11', 'NASD11', 'GOLD11',
  'HASH11', 'DIVO11', 'XFIX11', 'IMAB11', 'IRFM11', 'TECK11', 'EURP11', 'XINA11',
  'ACWI11', 'QBTC11', 'ETHE11', 'DEFI11', 'FIND11', 'MATB11', 'PIBB11', 'BRAX11',
  'ECOO11', 'ISUS11', 'USTK11', 'WRLD11', 'CHIP11', 'NDIV11', 'SPYI11',
]);

function resolveAssetType(sym, dbAsset, liveItem) {
  if (dbAsset?.asset_type) return String(dbAsset.asset_type).toLowerCase();
  if (liveItem?.type) {
    const t = String(liveItem.type).toLowerCase();
    if (t === 'fund' || t === 'fii') return 'fii';
    if (t === 'etf') return 'etf';
  }
  if (ETF_SYMBOLS.has(sym)) return 'etf';
  if (sym.endsWith('11')) return 'fii';
  return 'stock';
}

function resolveUserId(req) {
  return req.user?.id ? String(req.user.id) : 'default';
}

function validatePositionFields(body) {
  const quantity = Number(body?.quantity);
  const avgPrice = Number(body?.avg_price);

  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e8 || !Number.isInteger(quantity)) {
    return { error: 'Quantidade deve ser um número inteiro positivo (máx. 100.000.000).' };
  }
  if (!Number.isFinite(avgPrice) || avgPrice <= 0 || avgPrice > 1e7) {
    return { error: 'Preço médio deve ser um número positivo válido.' };
  }
  return {
    quantity,
    avgPrice: Number(avgPrice.toFixed(4)),
  };
}

async function enrichPositions(rows) {
  if (!rows || rows.length === 0) {
    return {
      positions: [],
      summary: {
        assetCount: 0,
        totalCost: 0,
        totalValue: 0,
        totalProfitLoss: 0,
        totalProfitLossPct: null,
        estimatedAnnualDividends: 0,
        estimatedMonthlyDividends: 0,
      },
      bySector: [],
      byClass: [],
    };
  }

  const symbols = [...new Set(rows.map((r) => String(r.symbol).toUpperCase()))];
  const placeholders = symbols.map(() => '?').join(',');

  const [assetRows, fundRows] = await Promise.all([
    db.allAsync(
      `SELECT symbol, name, asset_type, sector, logo, price, change_pct FROM assets WHERE symbol IN (${placeholders})`,
      symbols
    ),
    db.allAsync(
      `SELECT symbol, dy FROM fundamentals WHERE symbol IN (${placeholders})`,
      symbols
    ),
  ]);

  const assetMap = new Map(assetRows.map((a) => [a.symbol.toUpperCase(), a]));
  const fundMap = new Map(fundRows.map((f) => [f.symbol.toUpperCase(), f]));

  // Best-effort live market quotes with strict timeout (never blocks if offline)
  const liveMap = new Map();
  try {
    const [stocks, funds] = await Promise.all([
      withTimeout(getFullStockList(150), 5000, []),
      withTimeout(getFundsList('all', 100), 5000, []),
    ]);
    for (const s of stocks) {
      if (s?.stock) liveMap.set(s.stock.toUpperCase(), { price: s.close, change: s.change, name: s.name, sector: s.sector, logo: s.logo, type: s.type });
    }
    for (const f of funds) {
      if (f?.symbol) liveMap.set(f.symbol.toUpperCase(), { price: f.price, change: f.change, name: f.name, sector: f.sector, logo: f.logo, type: f.assetType });
    }
  } catch {}

  let totalCost = 0;
  let totalValue = 0;
  let valuedCost = 0;
  let estimatedAnnualDividends = 0;
  const sectorTotals = new Map();
  const classTotals = new Map();

  const positions = rows.map((r) => {
    const sym = String(r.symbol).toUpperCase();
    const live = liveMap.get(sym);
    const asset = assetMap.get(sym);
    const fund = fundMap.get(sym);
    const st = staticIndicators[sym] || {};

    const currentPrice =
      (typeof live?.price === 'number' && live.price > 0 ? live.price : null) ??
      (typeof asset?.price === 'number' && asset.price > 0 ? asset.price : null) ??
      (typeof r.current_price === 'number' && r.current_price > 0 ? r.current_price : null) ??
      (typeof st.price === 'number' && st.price > 0 ? st.price : null);

    const dy =
      (typeof fund?.dy === 'number' && fund.dy >= 0 ? fund.dy : null) ??
      (typeof st.valuation?.dividendYield === 'number' ? st.valuation.dividendYield : null);

    const cost = Number((r.quantity * r.avg_price).toFixed(2));
    const currentValue = currentPrice != null ? Number((r.quantity * currentPrice).toFixed(2)) : null;
    const profitLoss = currentValue != null ? Number((currentValue - cost).toFixed(2)) : null;
    const profitLossPct =
      profitLoss != null && cost > 0 ? Number(((profitLoss / cost) * 100).toFixed(2)) : null;

    const estAnnualDiv =
      currentValue != null && dy != null && dy > 0
        ? Number(((currentValue * dy) / 100).toFixed(2))
        : null;

    const assetType = resolveAssetType(sym, asset, live);
    const sector = asset?.sector || live?.sector || st.sector || (assetType === 'etf' ? 'ETFs de Índice' : assetType === 'fii' ? 'Fundos Imobiliários' : 'Outros');

    totalCost += cost;
    const basisValue = currentValue != null ? currentValue : cost;
    if (currentValue != null) {
      totalValue += currentValue;
      valuedCost += cost;
    }
    sectorTotals.set(sector, (sectorTotals.get(sector) || 0) + basisValue);
    classTotals.set(assetType, (classTotals.get(assetType) || 0) + basisValue);
    if (estAnnualDiv != null) {
      estimatedAnnualDividends += estAnnualDiv;
    }

    return {
      id: r.id,
      symbol: sym,
      name: asset?.name || live?.name || st.name || sym,
      asset_type: assetType,
      sector,
      logo: asset?.logo || live?.logo || `https://icons.brapi.dev/icons/${sym}.svg`,
      quantity: r.quantity,
      avg_price: r.avg_price,
      current_price: currentPrice,
      day_change: live?.change ?? asset?.change_pct ?? null,
      dy,
      total_cost: cost,
      current_value: currentValue,
      profit_loss: profitLoss,
      profit_loss_pct: profitLossPct,
      estimated_annual_dividend: estAnnualDiv,
    };
  });

  const totalSectorBasis = [...sectorTotals.values()].reduce((acc, v) => acc + v, 0) || 1;
  const bySector = [...sectorTotals.entries()]
    .map(([sector, value]) => ({
      sector,
      value: Number(value.toFixed(2)),
      pct: Number(((value / totalSectorBasis) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.value - a.value);

  const CLASS_LABELS = { stock: 'Ações', fii: 'FIIs', etf: 'ETFs' };
  const byClass = [...classTotals.entries()]
    .map(([assetType, value]) => ({
      assetType,
      label: CLASS_LABELS[assetType] || assetType.toUpperCase(),
      value: Number(value.toFixed(2)),
      pct: Number(((value / totalSectorBasis) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.value - a.value);

  const totalProfitLoss = valuedCost > 0 ? Number((totalValue - valuedCost).toFixed(2)) : null;
  const totalProfitLossPct =
    totalProfitLoss != null && valuedCost > 0
      ? Number(((totalProfitLoss / valuedCost) * 100).toFixed(2))
      : null;

  return {
    positions,
    summary: {
      assetCount: positions.length,
      totalCost: Number(totalCost.toFixed(2)),
      totalValue: valuedCost > 0 ? Number(totalValue.toFixed(2)) : null,
      totalProfitLoss,
      totalProfitLossPct,
      estimatedAnnualDividends: Number(estimatedAnnualDividends.toFixed(2)),
      estimatedMonthlyDividends: Number((estimatedAnnualDividends / 12).toFixed(2)),
    },
    bySector,
    byClass,
  };
}

// GET /api/investments — Backward-compatible list of positions enriched with live prices
router.get('/', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const rows = await db.allAsync(
      'SELECT id, symbol, quantity, avg_price, current_price FROM investments WHERE user_id = ? ORDER BY symbol ASC',
      [userId]
    );
    const { positions } = await enrichPositions(rows);
    res.json(positions);
  } catch (err) {
    console.error('DB error listing investments:', err.message);
    res.status(500).json({ error: 'Falha ao carregar carteira' });
  }
});

// GET /api/investments/summary — Consolidated portfolio metrics, positions, and sector allocation
router.get('/summary', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const rows = await db.allAsync(
      'SELECT id, symbol, quantity, avg_price, current_price FROM investments WHERE user_id = ? ORDER BY symbol ASC',
      [userId]
    );
    const enriched = await enrichPositions(rows);
    const nowIso = new Date().toISOString();

    // Best-effort daily equity snapshot for historical evolution chart
    if (enriched.summary.totalValue > 0) {
      const today = nowIso.slice(0, 10);
      withTimeout(
        db.runAsync(
          `INSERT INTO portfolio_snapshots (user_id, snap_date, total_cost, total_value, profit_loss_pct, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, snap_date) DO UPDATE SET
             total_cost = excluded.total_cost,
             total_value = excluded.total_value,
             profit_loss_pct = excluded.profit_loss_pct,
             updated_at = excluded.updated_at`,
          [
            userId,
            today,
            enriched.summary.totalCost,
            enriched.summary.totalValue,
            enriched.summary.totalProfitLossPct,
            nowIso,
          ]
        ),
        2000,
        null
      ).catch(() => {});
    }

    res.json({
      ...enriched,
      updatedAt: nowIso,
    });
  } catch (err) {
    console.error('DB error loading portfolio summary:', err.message);
    res.status(500).json({ error: 'Falha ao calcular resumo da carteira' });
  }
});

// GET /api/investments/history — Historical portfolio snapshots for equity curve chart
router.get('/history', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const [rows, selicRow] = await Promise.all([
      withTimeout(
        db.allAsync(
          `SELECT snap_date, total_cost, total_value, profit_loss_pct
           FROM portfolio_snapshots
           WHERE user_id = ?
           ORDER BY snap_date ASC
           LIMIT 90`,
          [userId]
        ),
        3000,
        []
      ),
      withTimeout(
        db.getAsync("SELECT value FROM macro_indicators WHERE key = 'selic'"),
        2000,
        null
      ),
    ]);

    res.json({
      count: rows.length,
      selicAnnualPct: selicRow && Number.isFinite(Number(selicRow.value)) ? Number(selicRow.value) : null,
      snapshots: rows.map((r) => ({
        date: r.snap_date,
        totalCost: Number(r.total_cost) || 0,
        totalValue: Number(r.total_value) || 0,
        profitLossPct: r.profit_loss_pct != null ? Number(r.profit_loss_pct) : null,
      })),
    });
  } catch (err) {
    console.error('DB error loading portfolio history:', err.message);
    res.status(500).json({ error: 'Falha ao carregar histórico patrimonial' });
  }
});

// GET /api/investments/transactions — List portfolio buy/sell/dividend movement log
router.get('/transactions', async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const rows = await withTimeout(
      db.allAsync(
        `SELECT id, symbol, tx_type, quantity, price, total_amount, realized_pnl, tx_date, notes, created_at
         FROM portfolio_transactions
         WHERE user_id = ?
         ORDER BY tx_date DESC, id DESC
         LIMIT 100`,
        [userId]
      ),
      3000,
      []
    );
    res.json({ count: rows.length, transactions: rows });
  } catch (err) {
    console.error('Error listing portfolio transactions:', err.message);
    res.status(500).json({ error: 'Falha ao carregar histórico de movimentações' });
  }
});

// POST /api/investments/transactions — Record BUY, SELL or DIVIDEND and keep consolidated position synced
router.post('/transactions', async (req, res) => {
  try {
    const symbol = normalizeTicker(req.body?.symbol);
    if (!symbol) {
      return res.status(400).json({ error: 'Ticker inválido (ex: PETR4, ITUB4, MXRF11).' });
    }
    const txType = String(req.body?.tx_type || '').trim().toUpperCase();
    if (!['BUY', 'SELL', 'DIVIDEND'].includes(txType)) {
      return res.status(400).json({ error: 'Tipo de movimentação inválido (use BUY, SELL ou DIVIDEND).' });
    }
    const validated = validatePositionFields({
      quantity: txType === 'DIVIDEND' ? (req.body?.quantity || 1) : req.body?.quantity,
      avg_price: req.body?.price,
    });
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }

    const rawDate = typeof req.body?.tx_date === 'string' ? req.body.tx_date.trim() : '';
    const txDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 200) : '';
    const userId = resolveUserId(req);
    const nowIso = new Date().toISOString();
    const totalAmount = Number((validated.quantity * validated.avgPrice).toFixed(2));
    let realizedPnl = null;

    if (txType === 'BUY') {
      const existing = await db.getAsync(
        'SELECT id, quantity, avg_price FROM investments WHERE user_id = ? AND UPPER(symbol) = ? ORDER BY id ASC LIMIT 1',
        [userId, symbol]
      );
      if (existing) {
        const newQty = existing.quantity + validated.quantity;
        const newAvg = Number(
          ((existing.quantity * existing.avg_price + validated.quantity * validated.avgPrice) / newQty).toFixed(4)
        );
        await db.runAsync('UPDATE investments SET quantity = ?, avg_price = ? WHERE id = ? AND user_id = ?', [
          newQty,
          newAvg,
          existing.id,
          userId,
        ]);
      } else {
        await db.runAsync(
          'INSERT INTO investments (user_id, symbol, quantity, avg_price, current_price) VALUES (?, ?, ?, ?, NULL)',
          [userId, symbol, validated.quantity, validated.avgPrice]
        );
      }
    } else if (txType === 'SELL') {
      const existing = await db.getAsync(
        'SELECT id, quantity, avg_price FROM investments WHERE user_id = ? AND UPPER(symbol) = ? ORDER BY id ASC LIMIT 1',
        [userId, symbol]
      );
      if (!existing) {
        return res.status(400).json({ error: `Você não possui posição de ${symbol} para registrar venda.` });
      }
      if (validated.quantity > existing.quantity) {
        return res.status(400).json({
          error: `Quantidade vendida (${validated.quantity}) excede a posição atual (${existing.quantity}) em ${symbol}.`,
        });
      }
      realizedPnl = Number(((validated.avgPrice - existing.avg_price) * validated.quantity).toFixed(2));
      const remainingQty = existing.quantity - validated.quantity;
      if (remainingQty === 0) {
        await db.runAsync('DELETE FROM investments WHERE id = ? AND user_id = ?', [existing.id, userId]);
      } else {
        await db.runAsync('UPDATE investments SET quantity = ? WHERE id = ? AND user_id = ?', [
          remainingQty,
          existing.id,
          userId,
        ]);
      }
    }

    const txInsert = await db.runAsync(
      `INSERT INTO portfolio_transactions (user_id, symbol, tx_type, quantity, price, total_amount, realized_pnl, tx_date, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, symbol, txType, validated.quantity, validated.avgPrice, totalAmount, realizedPnl, txDate, notes, nowIso]
    );

    res.status(201).json({
      id: txInsert.lastID,
      symbol,
      tx_type: txType,
      quantity: validated.quantity,
      price: validated.avgPrice,
      total_amount: totalAmount,
      realized_pnl: realizedPnl,
      tx_date: txDate,
      notes,
    });
  } catch (err) {
    console.error('Error recording portfolio transaction:', err.message);
    res.status(500).json({ error: 'Falha ao registrar movimentação na carteira' });
  }
});

// POST /api/investments — Add a position (consolidates weighted average price if symbol already exists)
router.post('/', async (req, res) => {
  try {
    const symbol = normalizeTicker(req.body?.symbol);
    if (!symbol) {
      return res.status(400).json({ error: 'Ticker inválido (ex: PETR4, ITUB4, MXRF11).' });
    }
    const validated = validatePositionFields(req.body);
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }

    const userId = resolveUserId(req);
    const consolidate = req.body?.consolidate !== false;
    const existing = consolidate
      ? await db.getAsync(
          'SELECT id, symbol, quantity, avg_price FROM investments WHERE user_id = ? AND UPPER(symbol) = ? ORDER BY id ASC LIMIT 1',
          [userId, symbol]
        )
      : null;

    if (existing) {
      const newQty = existing.quantity + validated.quantity;
      const newAvg = Number(
        (
          (existing.quantity * existing.avg_price + validated.quantity * validated.avgPrice) /
          newQty
        ).toFixed(4)
      );
      await db.runAsync('UPDATE investments SET quantity = ?, avg_price = ? WHERE id = ? AND user_id = ?', [
        newQty,
        newAvg,
        existing.id,
        userId,
      ]);
      return res.status(200).json({
        id: existing.id,
        symbol,
        quantity: newQty,
        avg_price: newAvg,
        consolidated: true,
      });
    }

    const result = await db.runAsync(
      'INSERT INTO investments (user_id, symbol, quantity, avg_price, current_price) VALUES (?, ?, ?, ?, NULL)',
      [userId, symbol, validated.quantity, validated.avgPrice]
    );
    res.status(201).json({
      id: result.lastID,
      symbol,
      quantity: validated.quantity,
      avg_price: validated.avgPrice,
      consolidated: false,
    });
  } catch (err) {
    console.error('Error saving investment:', err.message);
    res.status(500).json({ error: 'Falha ao adicionar ativo à carteira' });
  }
});

// PUT /api/investments/:id — Update exact quantity and average price of a position
router.put('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de posição inválido.' });
    }
    const validated = validatePositionFields(req.body);
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }

    const userId = resolveUserId(req);
    const result = await db.runAsync(
      'UPDATE investments SET quantity = ?, avg_price = ? WHERE id = ? AND user_id = ?',
      [validated.quantity, validated.avgPrice, id, userId]
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Posição não encontrada.' });
    }
    res.json({ id, quantity: validated.quantity, avg_price: validated.avgPrice });
  } catch (err) {
    console.error('Error updating investment:', err.message);
    res.status(500).json({ error: 'Falha ao atualizar posição' });
  }
});

// DELETE /api/investments/:id — Remove position from portfolio
router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de posição inválido.' });
    }
    const userId = resolveUserId(req);
    const result = await db.runAsync('DELETE FROM investments WHERE id = ? AND user_id = ?', [id, userId]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Posição não encontrada.' });
    }
    res.json({ deleted: true, id });
  } catch (err) {
    console.error('Error deleting investment:', err.message);
    res.status(500).json({ error: 'Falha ao remover posição' });
  }
});

module.exports = router;
