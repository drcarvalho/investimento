import React from 'react';
import { apiFetch } from '../api';
import { formatDateBr } from '../utils/format';

export default function PortfolioEvolutionChart({ refreshKey, displayBrl }) {
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch('/api/investments/history')
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const snapshots = data?.snapshots || [];
  if (loading || snapshots.length === 0) return null;

  const latest = snapshots[snapshots.length - 1];
  const first = snapshots[0];
  const selic = data?.selicAnnualPct;

  // Build SVG polyline points (cost vs total value)
  const W = 680;
  const H = 148;
  const PAD_X = 14;
  const PAD_Y = 16;

  const allVals = snapshots.flatMap((s) => [s.totalValue, s.totalCost]).filter((v) => Number.isFinite(v));
  const minVal = Math.min(...allVals) * 0.96;
  const maxVal = Math.max(...allVals) * 1.04;
  const range = Math.max(maxVal - minVal, 1);

  const toX = (idx) =>
    snapshots.length === 1
      ? W / 2
      : PAD_X + (idx / (snapshots.length - 1)) * (W - PAD_X * 2);
  const toY = (val) => H - PAD_Y - ((val - minVal) / range) * (H - PAD_Y * 2);

  const valPts = snapshots.map((s, i) => `${toX(i).toFixed(1)},${toY(s.totalValue).toFixed(1)}`).join(' ');
  const costPts = snapshots.map((s, i) => `${toX(i).toFixed(1)},${toY(s.totalCost).toFixed(1)}`).join(' ');
  const areaPts =
    snapshots.length > 1
      ? `${toX(0).toFixed(1)},${H - PAD_Y} ${valPts} ${toX(snapshots.length - 1).toFixed(1)},${H - PAD_Y}`
      : '';

  return (
    <div className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <h2 className="section-title" style={{ fontSize: '0.96rem', margin: 0 }}>
            Evolução Patrimonial ({snapshots.length} {snapshots.length === 1 ? 'registro' : 'registros'})
          </h2>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
            Patrimônio atualizado vs. custo investido ({formatDateBr(first.date)} – {formatDateBr(latest.date)}).
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.74rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
            <span style={{ width: 10, height: 3, background: 'var(--brand)', display: 'inline-block' }} />
            Patrimônio: <strong className="num">{displayBrl(latest.totalValue)}</strong>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}>
            <span style={{ width: 10, height: 2, borderTop: '2px dashed var(--text-subtle)', display: 'inline-block' }} />
            Custo: <strong className="num">{displayBrl(latest.totalCost)}</strong>
          </span>
          {selic != null && (
            <span className="pill pill-neutral num" style={{ fontSize: '0.7rem' }}>
              Ref. Selic: {selic.toFixed(2).replace('.', ',')}% a.a.
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 150, display: 'block', overflow: 'visible' }}
        role="img"
        aria-label="Gráfico de evolução patrimonial da carteira"
      >
        <line x1={PAD_X} y1={H - PAD_Y} x2={W - PAD_X} y2={H - PAD_Y} stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1={PAD_X} y1={PAD_Y} x2={W - PAD_X} y2={PAD_Y} stroke="var(--border-subtle)" strokeDasharray="3 3" strokeWidth="1" />

        {snapshots.length > 1 ? (
          <>
            <polygon points={areaPts} fill="var(--brand)" opacity="0.1" />
            <polyline points={costPts} fill="none" stroke="var(--text-subtle)" strokeWidth="1.5" strokeDasharray="4 4" />
            <polyline points={valPts} fill="none" stroke="var(--brand)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <circle cx={toX(0)} cy={toY(latest.totalValue)} r="5" fill="var(--brand)" />
        )}
      </svg>
    </div>
  );
}
