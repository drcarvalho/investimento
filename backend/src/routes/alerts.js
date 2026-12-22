const express = require('express');
const router = express.Router();
const { resolveUserId } = require('../utils/user');
const db = require('../models/db');
const alertsService = require('../services/alerts');
const billing = require('../services/billing');

// GET /api/alerts — Alertas do usuário
router.get('/', async (req, res) => {
  try {
    const alerts = await alertsService.listAlerts(resolveUserId(req));
    res.json({ alerts });
  } catch (err) {
    console.error('Error listing alerts:', err.message);
    res.status(500).json({ error: 'Falha ao carregar alertas' });
  }
});

// POST /api/alerts — Criar alerta (respeita o limite do plano)
router.post('/', async (req, res) => {
  try {
    const validation = alertsService.validateAlertInput(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const userId = resolveUserId(req);

    const check = await billing.checkLimit(userId, 'alerts');
    if (!check.allowed) {
      return res.status(402).json(billing.planLimitBody(check, 'alertas'));
    }

    const now = new Date().toISOString();
    const result = await db.runAsync(
      `INSERT INTO user_alerts (user_id, symbol, type, threshold, active, created_at, last_triggered_at)
       VALUES (?, ?, ?, ?, 1, ?, NULL)`,
      [userId, validation.symbol, validation.type, validation.threshold, now]
    );
    res.status(201).json({
      alert: {
        id: result.lastID,
        symbol: validation.symbol,
        type: validation.type,
        threshold: validation.threshold,
        active: true,
        created_at: now,
        last_triggered_at: null,
      },
    });
  } catch (err) {
    console.error('Error creating alert:', err.message);
    res.status(500).json({ error: 'Falha ao criar alerta' });
  }
});

// GET /api/alerts/history — Auditoria de disparos
router.get('/history', async (req, res) => {
  try {
    const rows = await db.allAsync(
      `SELECT id, alert_id, symbol, type, threshold, observed_value, message, delivered, created_at
       FROM alert_events WHERE user_id = ? ORDER BY id DESC LIMIT 100`,
      [resolveUserId(req)]
    );
    res.json({
      events: rows.map((r) => ({
        id: r.id,
        alert_id: r.alert_id,
        symbol: r.symbol,
        type: r.type,
        threshold: Number(r.threshold),
        observed_value: r.observed_value != null ? Number(r.observed_value) : null,
        message: r.message,
        delivered: Boolean(Number(r.delivered)),
        created_at: r.created_at,
      })),
    });
  } catch (err) {
    console.error('Error listing alert history:', err.message);
    res.status(500).json({ error: 'Falha ao carregar histórico de alertas' });
  }
});

// POST /api/alerts/evaluate — Avalia os alertas ativos com dados já no banco
router.post('/evaluate', async (req, res) => {
  try {
    const result = await alertsService.evaluateAlertsForUser(resolveUserId(req));
    res.json(result);
  } catch (err) {
    console.error('Error evaluating alerts:', err.message);
    res.status(500).json({ error: 'Falha ao avaliar alertas' });
  }
});

// PATCH /api/alerts/:id — Ativar/pausar ou ajustar threshold
router.patch('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'ID de alerta inválido' });
    }
    const userId = resolveUserId(req);
    const existing = await db.getAsync(
      'SELECT id, symbol, type, threshold, active, created_at, last_triggered_at FROM user_alerts WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    if (!existing) return res.status(404).json({ error: 'Alerta não encontrado' });

    let { active, threshold } = alertsService.serializeAlert(existing);
    if ('active' in (req.body || {})) {
      if (typeof req.body.active !== 'boolean') {
        return res.status(400).json({ error: 'Campo "active" deve ser true ou false' });
      }
      active = req.body.active;
    }
    if ('threshold' in (req.body || {})) {
      const validation = alertsService.validateThreshold(existing.type, req.body.threshold);
      if (validation.error) return res.status(400).json({ error: validation.error });
      threshold = validation.threshold;
    }

    // Reativar consome o limite de alertas ativos do plano (como criar).
    if (active && !Number(existing.active)) {
      const check = await billing.checkLimit(userId, 'alerts');
      if (!check.allowed) {
        return res.status(402).json(billing.planLimitBody(check, 'alertas'));
      }
    }

    await db.runAsync('UPDATE user_alerts SET active = ?, threshold = ? WHERE id = ? AND user_id = ?', [
      active ? 1 : 0,
      threshold,
      id,
      userId,
    ]);
    const updated = await db.getAsync(
      'SELECT id, symbol, type, threshold, active, created_at, last_triggered_at FROM user_alerts WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    res.json({ alert: alertsService.serializeAlert(updated) });
  } catch (err) {
    console.error('Error updating alert:', err.message);
    res.status(500).json({ error: 'Falha ao atualizar alerta' });
  }
});

// DELETE /api/alerts/:id
router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'ID de alerta inválido' });
    }
    const result = await db.runAsync('DELETE FROM user_alerts WHERE id = ? AND user_id = ?', [
      id,
      resolveUserId(req),
    ]);
    if (result.changes === 0) return res.status(404).json({ error: 'Alerta não encontrado' });
    res.json({ deleted: true, id });
  } catch (err) {
    console.error('Error deleting alert:', err.message);
    res.status(500).json({ error: 'Falha ao remover alerta' });
  }
});

module.exports = router;
