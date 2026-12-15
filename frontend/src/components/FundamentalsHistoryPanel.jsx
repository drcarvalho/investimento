import React from 'react';
import { apiFetch } from '../api';
import { fmtMoney, fmtNum } from '../utils/format';

const METRICS = [
  { key: 'netIncome', label: 'Lucro Líquido', fmt: (v) => fmtMoney(v) },
  { key: 'revenue', label: 'Receita Líquida', fmt: (v) => fmtMoney(v) },
  { key: 'roe', label: 'ROE (%)', fmt: (v) => fmtNum(v, 1, '%') },
  { key: 'netMargin', label: 'Margem Líq. (%)', fmt: (v) => fmtNum(v, 1, '%') },
];

export default function FundamentalsHistoryPanel({ symbol }) {
  const [history, setHistory] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [metric, setMetric] = React.useState('netIncome');

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch(`/api/assets/${encodeURIComponent(symbol)}/fundamentals-history`)
      .then((res) => {
        if (!active) return;
        setHistory(res?.history || []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setHistory([]);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol]);

  if (loading) {
    return <div className="skeleton" style={{ height: 180, marginBottom: '1.5rem' }} />;
  }

  if (history.length === 0) {
    return null;
  }

  const activeMeta = METRICS.find((m) => m.key === metric) || METRICS[0];
  const values = history.map((h) => h[metric]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const maxAbs = Math.max(...values.map((v) => Math.abs(v)), 1);

  return (
    <section className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <h2 className="section-title" style={{ margin: 0, fontSize: '1.02rem' }}>
            Evolução Histórica de Balanços (CVM DFP)
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Série anual oficial ({history[0]?.year}–{history[history.length - 1]?.year}) de {symbol}.
          </p>
        </div>
        <div className="segmented-tabs" role="group" aria-label="Selecionar indicador contábil">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              className={`segmented-tab ${metric === m.key ? 'active' : ''}`}
              onClick={() => setMetric(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${history.length}, minmax(56px, 1fr))`, gap: '0.75rem', alignItems: 'end', height: 150, paddingTop: '0.5rem', minWidth: history.length > 4 ? history.length * 64 : undefined }}>
        {history.map((row) => {
          const val = row[metric];
          const isNum = typeof val === 'number' && Number.isFinite(val);
          const isNeg = isNum && val < 0;
          const pct = isNum ? Math.max(10, Math.round((Math.abs(val) / maxAbs) * 100)) : 4;
          return (
            <div key={row.year} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', height: '100%', justifyContent: 'flex-end' }}>
              <span className="num" style={{ fontSize: '0.7rem', fontWeight: 700, color: isNeg ? 'var(--negative)' : 'var(--text-primary)' }}>
                {isNum ? activeMeta.fmt(val) : '—'}
              </span>
              <div
                style={{
                  width: '100%',
                  maxWidth: 44,
                  height: `${pct}%`,
                  background: isNeg ? 'var(--negative-bright)' : 'var(--positive-bright)',
                  borderRadius: '6px 6px 0 0',
                  opacity: isNum ? 0.9 : 0.2,
                  transition: 'height 0.25s ease, opacity 0.15s ease',
                }}
              />
              <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{row.year}</span>
            </div>
          );
        })}
      </div>
      </div>
    </section>
  );
}
