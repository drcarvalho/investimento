import React from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import AlertForm, { alertTypeLabel, isPlanLimitError } from '../components/AlertForm';
import { ErrorBanner, EmptyState, LoadingRows } from '../components/ui/StateBlocks';
import { showToast } from '../components/Toast';

function fmtThreshold(alert) {
  if (alert.threshold == null) return '';
  const v = Number(alert.threshold);
  if (!Number.isFinite(v)) return String(alert.threshold);
  if (alert.type === 'price_above' || alert.type === 'price_below') {
    return `R$ ${v.toFixed(2).replace('.', ',')}`;
  }
  if (alert.type === 'change_pct') return `${v.toFixed(2).replace('.', ',')}%`;
  return `${v} pts`;
}

function fmtDateTime(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString('pt-BR');
}

function formatHourInput(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `${String(value).padStart(2, '0')}:00`;
  }
  if (typeof value === 'string') {
    const m = value.trim().match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (m) return `${String(m[1]).padStart(2, '0')}:${m[2] || '00'}`;
  }
  return '';
}

function formatPrefsForUi(rawPrefs) {
  if (!rawPrefs) return null;
  return {
    ...rawPrefs,
    sendHour: formatHourInput(rawPrefs.sendHour),
    quietStart: formatHourInput(rawPrefs.quietStart),
    quietEnd: formatHourInput(rawPrefs.quietEnd),
  };
}

export default function AlertsBot() {
  const [alerts, setAlerts] = React.useState([]);
  const [events, setEvents] = React.useState([]);
  const [bot, setBot] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [planLimit, setPlanLimit] = React.useState(false);
  const [linkCode, setLinkCode] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [evaluating, setEvaluating] = React.useState(false);
  const [prefs, setPrefs] = React.useState(null);

  const load = React.useCallback(() => {
    setLoading(true);
    setError(null);
    setPlanLimit(false);
    Promise.allSettled([
      apiFetch('/api/alerts'),
      apiFetch('/api/alerts/history'),
      apiFetch('/api/bot/status'),
    ]).then(([alertsRes, historyRes, botRes]) => {
      const failures = [];
      if (alertsRes.status === 'fulfilled') setAlerts(alertsRes.value?.alerts || []);
      else failures.push(alertsRes.reason);
      if (historyRes.status === 'fulfilled') setEvents(historyRes.value?.events || []);
      if (botRes.status === 'fulfilled') {
        setBot(botRes.value);
        setPrefs(formatPrefsForUi(botRes.value?.preferences || null));
      } else failures.push(botRes.reason);
      if (failures.length > 0) {
        if (failures.some(isPlanLimitError)) setPlanLimit(true);
        setError(
          failures[0]?.message ||
            'Alertas indisponíveis agora. O resto segue funcionando.'
        );
      }
      setLoading(false);
    });
  }, []);

  React.useEffect(load, [load]);

  const toggleAlert = async (alert) => {
    try {
      const res = await apiFetch(`/api/alerts/${alert.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !alert.active }),
      });
      const updated = res?.alert || { ...alert, active: !alert.active };
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? updated : a)));
    } catch (err) {
      showToast(err.message || 'Não foi possível atualizar o alerta.', 'error');
    }
  };

  const editThreshold = async (alert) => {
    const raw = window.prompt(
      `Novo valor para o alerta de ${alert.symbol} (${alertTypeLabel(alert.type)}):`,
      alert.threshold ?? ''
    );
    if (raw == null) return;
    const value = Number(String(raw).replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      showToast('Informe um valor positivo.', 'error');
      return;
    }
    try {
      const res = await apiFetch(`/api/alerts/${alert.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threshold: value }),
      });
      const updated = res?.alert || { ...alert, threshold: value };
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? updated : a)));
      showToast('Alerta atualizado.', 'success');
    } catch (err) {
      showToast(err.message || 'Não foi possível atualizar o alerta.', 'error');
    }
  };

  const deleteAlert = async (alert) => {
    if (!window.confirm(`Excluir o alerta de ${alert.symbol}?`)) return;
    try {
      await apiFetch(`/api/alerts/${alert.id}`, { method: 'DELETE' });
      setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
      showToast('Alerta excluído.', 'info');
    } catch (err) {
      showToast(err.message || 'Não foi possível excluir o alerta.', 'error');
    }
  };

  const generateCode = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/bot/link-code', { method: 'POST' });
      setLinkCode(res);
    } catch (err) {
      if (isPlanLimitError(err)) setPlanLimit(true);
      showToast(err.message || 'Não foi possível gerar o código agora.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async (next) => {
    setPrefs(next);
    try {
      const payload = { ...next };
      if (typeof payload.sendHour === 'string' && payload.sendHour) {
        payload.sendHour = Number(payload.sendHour.slice(0, 2));
      }
      for (const qk of ['quietStart', 'quietEnd']) {
        if (payload[qk] === '') payload[qk] = null;
      }
      const res = await apiFetch('/api/bot/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res?.preferences) setPrefs(formatPrefsForUi(res.preferences));
      showToast('Preferências do bot salvas.', 'success');
    } catch (err) {
      showToast(err.message || 'Não foi possível salvar as preferências.', 'error');
      load();
    }
  };

  const evaluateNow = async () => {
    setEvaluating(true);
    try {
      const res = await apiFetch('/api/alerts/evaluate', { method: 'POST' });
      const count = res?.triggered?.length || 0;
      showToast(
        count > 0
          ? `${count} alerta(s) disparado(s) e salvo(s) no histórico.`
          : `Avaliados ${res?.evaluated ?? 0} alerta(s): nenhum atingido agora.`,
        count > 0 ? 'success' : 'info'
      );
      load();
    } catch (err) {
      showToast(err.message || 'Não foi possível avaliar os alertas agora.', 'error');
    } finally {
      setEvaluating(false);
    }
  };

  const unlink = async () => {
    if (!window.confirm('Desvincular o Telegram? Você para de receber avisos.')) return;
    setBusy(true);
    try {
      await apiFetch('/api/bot/link', { method: 'DELETE' });
      setLinkCode(null);
      showToast('Telegram desvinculado.', 'info');
      load();
    } catch (err) {
      showToast(err.message || 'Não foi possível desvincular agora.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const optOut = () => {
    if (!prefs) return;
    savePrefs({ ...prefs, alerts: false, dailySummary: false, dividends: false });
  };

  if (loading) return <LoadingRows rows={5} height={52} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <ErrorBanner message={error} onRetry={load} />
      {planLimit && (
        <div className="card" style={{ padding: '1rem 1.2rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }} role="status">
          Limite do plano atingido.{' '}
          <Link to="/planos">Conheça o plano Pro</Link> para ampliar os limites.
        </div>
      )}

      <section className="card" style={{ padding: '1.15rem 1.25rem' }} aria-label="Meus alertas">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
          <h2 className="section-title" style={{ margin: 0 }}>Meus alertas</h2>
          {alerts.some((a) => a.active) && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={evaluateNow} disabled={evaluating}>
              {evaluating ? 'Verificando...' : 'Verificar agora'}
            </button>
          )}
        </div>
        <p style={descStyle}>
          Preço, variação, dividendos e score.
        </p>
        <AlertForm onCreated={load} />
        <div style={{ marginTop: '1rem' }}>
          {alerts.length === 0 ? (
            <EmptyState
              title="Nenhum alerta ainda"
              description="Crie acima ou na ficha de um ativo."
            />
          ) : (
            alerts.map((alert) => (
              <div key={alert.id} className="ranking-row" style={{ padding: '0.65rem 0.4rem', flexWrap: 'wrap' }}>
                <strong className="mono" style={{ minWidth: 64 }}>{alert.symbol}</strong>
                <span style={{ flex: 1, fontSize: '0.85rem', color: 'var(--text-secondary)', minWidth: 180 }}>
                  {alertTypeLabel(alert.type)} {fmtThreshold(alert)}
                  {alert.last_triggered_at && (
                    <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
                      Último disparo: {fmtDateTime(alert.last_triggered_at)}
                    </span>
                  )}
                </span>
                <span className={`pill ${alert.active ? 'pill-pos' : 'pill-neutral'}`}>
                  {alert.active ? 'Ativo' : 'Pausado'}
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleAlert(alert)}>
                  {alert.active ? 'Desativar' : 'Ativar'}
                </button>
                {alert.threshold != null && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => editThreshold(alert)}>
                    Editar
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => deleteAlert(alert)}>
                  Excluir
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="card" style={{ padding: '1.15rem 1.25rem' }} aria-label="Bot no Telegram">
        <h2 className="section-title" style={{ marginTop: 0 }}>Bot no Telegram</h2>
        {bot && bot.telegramConfigured === false ? (
          <p style={descStyle} role="status">
            Telegram não configurado neste servidor: vínculo e envios indisponíveis. Seus alertas e o histórico seguem salvos.
          </p>
        ) : bot?.linked ? (
          <>
            <p style={descStyle}>
              Telegram vinculado{bot.botUsername ? ` (@${bot.botUsername})` : ''}. Escolha o que receber.
            </p>
            {prefs && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                {[
                  ['alerts', 'Alertas'],
                  ['dailySummary', 'Resumo do dia'],
                  ['dividends', 'Dividendos da carteira'],
                ].map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', gap: '0.55rem', alignItems: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[key])}
                      onChange={(e) => savePrefs({ ...prefs, [key]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
                <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
                  <label style={fieldLabel}>
                    Horário do resumo
                    <input
                      type="time"
                      className="field-input"
                      value={prefs.sendHour || ''}
                      onChange={(e) => setPrefs({ ...prefs, sendHour: e.target.value })}
                      onBlur={() => savePrefs(prefs)}
                    />
                  </label>
                  <label style={fieldLabel}>
                    Silêncio a partir de
                    <input
                      type="time"
                      className="field-input"
                      value={prefs.quietStart || ''}
                      onChange={(e) => setPrefs({ ...prefs, quietStart: e.target.value })}
                      onBlur={() => savePrefs(prefs)}
                    />
                  </label>
                  <label style={fieldLabel}>
                    Silêncio até
                    <input
                      type="time"
                      className="field-input"
                      value={prefs.quietEnd || ''}
                      onChange={(e) => setPrefs({ ...prefs, quietEnd: e.target.value })}
                      onBlur={() => savePrefs(prefs)}
                    />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={optOut}>
                    Parar mensagens (opt-out)
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={unlink} disabled={busy}>
                    Desvincular Telegram
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <p style={descStyle}>
              Receba alertas, dividendos e o resumo do dia{bot?.botUsername ? ` pelo @${bot.botUsername}` : ''}.
            </p>
            {linkCode ? (
              <div role="status" style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <p style={{ margin: '0 0 0.4rem' }}>
                  Código: <strong className="mono" style={{ fontSize: '1.1rem' }}>{linkCode.code}</strong>
                  {linkCode.expiresAt && <> (válido até {fmtDateTime(linkCode.expiresAt)})</>}
                </p>
                <p style={{ margin: 0 }}>
                  {linkCode.instructions ||
                    `Abra o Telegram, fale com ${bot?.botUsername ? `@${bot.botUsername}` : 'o bot'} e envie o código acima.`}
                </p>
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: '0.6rem' }} onClick={load}>
                  Já vinculei
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={generateCode} disabled={busy || !bot}>
                {busy ? 'Gerando código...' : 'Gerar código'}
              </button>
            )}
            {!bot && (
              <p style={descStyle}>Não foi possível consultar o bot agora.</p>
            )}
          </>
        )}
      </section>

      <section className="card" style={{ padding: '1.15rem 1.25rem' }} aria-label="Histórico de alertas">
        <h2 className="section-title" style={{ marginTop: 0 }}>Histórico de disparos</h2>
        {events.length === 0 ? (
          <EmptyState
            title="Nenhum disparo ainda"
            description="Disparos aparecem aqui e no Telegram, se vinculado."
          />
        ) : (
          events.slice(0, 30).map((ev, i) => (
            <div key={ev.id ?? i} className="ranking-row" style={{ padding: '0.55rem 0.4rem', flexWrap: 'wrap' }}>
              <strong className="mono" style={{ minWidth: 64 }}>{ev.symbol || '—'}</strong>
              <span style={{ flex: 1, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                {ev.message || alertTypeLabel(ev.type)}
              </span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-subtle)' }}>
                {fmtDateTime(ev.triggered_at || ev.created_at) || ''}
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

const descStyle = { fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55, margin: '0 0 0.9rem' };
const fieldLabel = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.25rem',
  fontSize: '0.74rem',
  fontWeight: 700,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};
