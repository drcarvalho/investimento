import React from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { sanitizeTicker } from '../utils/security';
import { showToast } from './Toast';

export const ALERT_TYPES = [
  { key: 'price_above', label: 'Preço acima de (R$)', needsThreshold: true, placeholder: 'Ex: 45,00' },
  { key: 'price_below', label: 'Preço abaixo de (R$)', needsThreshold: true, placeholder: 'Ex: 30,00' },
  { key: 'change_pct', label: 'Variação no dia de (%)', needsThreshold: true, placeholder: 'Ex: 5' },
  { key: 'dividend', label: 'Novo dividendo/JCP anunciado', needsThreshold: false },
  { key: 'score_drop', label: 'Queda do score quantitativo (pontos)', needsThreshold: true, placeholder: 'Ex: 10' },
];

export function alertTypeLabel(type) {
  return ALERT_TYPES.find((t) => t.key === type)?.label || type;
}

export function isPlanLimitError(err) {
  return err?.status === 402 || err?.status === 403;
}

/** Formulário enxuto de criação de alerta (ficha do ativo e aba Alertas). */
export default function AlertForm({ symbol: fixedSymbol, onCreated, onCancel }) {
  const [symbol, setSymbol] = React.useState(fixedSymbol || '');
  const [type, setType] = React.useState('price_above');
  const [threshold, setThreshold] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [planLimit, setPlanLimit] = React.useState(false);

  const typeDef = ALERT_TYPES.find((t) => t.key === type);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const sym = sanitizeTicker(fixedSymbol || symbol);
    if (!sym) {
      setError('Informe um ticker válido da B3 (ex.: PETR4).');
      return;
    }
    let thresholdValue = null;
    if (typeDef.needsThreshold) {
      thresholdValue = Number(String(threshold).replace(',', '.'));
      if (!Number.isFinite(thresholdValue) || thresholdValue <= 0) {
        setError('Informe um valor positivo para o alerta.');
        return;
      }
    }
    setSaving(true);
    setError(null);
    setPlanLimit(false);
    try {
      const res = await apiFetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: sym, type, threshold: thresholdValue }),
      });
      showToast(`Alerta criado para ${sym}.`, 'success');
      setThreshold('');
      if (!fixedSymbol) setSymbol('');
      onCreated?.(res?.alert || res);
    } catch (err) {
      if (isPlanLimitError(err)) {
        setPlanLimit(true);
        setError(err.message || 'Você atingiu o limite de alertas do seu plano.');
      } else {
        setError(err.message || 'Não foi possível criar o alerta agora. Tente novamente.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-label="Criar alerta">
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {!fixedSymbol && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: '1 1 110px' }}>
            <label htmlFor="alert-symbol" style={labelStyle}>Ativo</label>
            <input
              id="alert-symbol"
              className="field-input mono"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder="PETR4"
              required
            />
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: '2 1 200px' }}>
          <label htmlFor="alert-type" style={labelStyle}>Tipo de alerta</label>
          <select
            id="alert-type"
            className="field-input"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {ALERT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
        </div>
        {typeDef.needsThreshold && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: '1 1 110px' }}>
            <label htmlFor="alert-threshold" style={labelStyle}>Valor</label>
            <input
              id="alert-threshold"
              className="field-input mono"
              inputMode="decimal"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder={typeDef.placeholder}
              required
            />
          </div>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
          {saving ? 'Criando...' : 'Criar alerta'}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
      {error && (
        <p role="alert" style={{ margin: '0.6rem 0 0', fontSize: '0.8rem', color: 'var(--negative)' }}>
          {error}{' '}
          {planLimit && <Link to="/planos">Ver planos</Link>}
        </p>
      )}
      <p style={{ margin: '0.5rem 0 0', fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
        Alertas são avisos informativos com base em dados que podem ter atraso — não são
        recomendação de compra ou venda.
      </p>
    </form>
  );
}

const labelStyle = {
  fontSize: '0.7rem',
  fontWeight: 700,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};
