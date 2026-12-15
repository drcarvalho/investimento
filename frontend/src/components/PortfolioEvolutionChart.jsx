import React from 'react';
import { apiFetch } from '../api';
import { formatDateBr } from '../utils/format';

export default function PortfolioEvolutionChart({ refreshKey, displayBrl }) {
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [mode, setMode] = React.useState('value'); // 'value' | 'pct'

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
  const latest = snapshots[snapshots.length - 1] || null;
  const first = snapshots[0] || null;
  const selicAnnual = data?.selicAnnualPct;

  const series = React.useMemo(() => {
    if (!first || snapshots.length === 0) return [];
    const startMs = new Date(first.date).getTime();
    const firstRet =
      first.profitLossPct != null
        ? first.profitLossPct
        : first.totalCost > 0
          ? ((first.totalValue - first.totalCost) / first.totalCost) * 100
          : 0;
    const annualRate = selicAnnual != null ? selicAnnual / 100 : null;

    return snapshots.map((s) => {
      const curRet =
        s.profitLossPct != null
          ? s.profitLossPct
          : s.totalCost > 0
            ? ((s.totalValue - s.totalCost) / s.totalCost) * 100
            : 0;
      const elapsedDays = Math.max(0, (new Date(s.date).getTime() - startMs) / (1000 * 60 * 60 * 24));
      const selicCumPct =
        annualRate != null ? (Math.pow(1 + annualRate, elapsedDays / 365) - 1) * 100 : null;
      return {
        ...s,
        relPct: Number((curRet - firstRet).toFixed(2)),
        selicCumPct: selicCumPct != null ? Number(selicCumPct.toFixed(2)) : null,
      };
    });
  }, [snapshots, first, selicAnnual]);

  if (loading || snapshots.length === 0 || series.length === 0) return null;

  const W = 680;
  const H = 148;
  const PAD_X = 14;
  const PAD_Y = 16;

  const isPct = mode === 'pct';
  const allVals = isPct
    ? series.flatMap((s) => (s.selicCumPct != null ? [s.relPct, s.selicCumPct, 0] : [s.relPct, 0]))
    : series.flatMap((s) => [s.totalValue, s.totalCost]).filter((v) => Number.isFinite(v));

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const pad = Math.max((rawMax - rawMin) * 0.08, isPct ? 0.5 : rawMax * 0.04 || 1);
  const minVal = rawMin - pad;
  const maxVal = rawMax + pad;
  const range = Math.max(maxVal - minVal, 0.01);

  const toX = (idx) =>
    series.length === 1
      ? W / 2
      : PAD_X + (idx / (series.length - 1)) * (W - PAD_X * 2);
  const toY = (val) => H - PAD_Y - ((val - minVal) / range) * (H - PAD_Y * 2);

  const primaryPts = series
    .map((s, i) => `${toX(i).toFixed(1)},${toY(isPct ? s.relPct : s.totalValue).toFixed(1)}`)
    .join(' ');
  const hasSecondary = isPct ? selicAnnual != null : true;
  const secondaryPts = hasSecondary
    ? series
        .map((s, i) => `${toX(i).toFixed(1)},${toY(isPct ? (s.selicCumPct ?? 0) : s.totalCost).toFixed(1)}`)
        .join(' ')
    : '';
  const areaPts =
    series.length > 1
      ? `${toX(0).toFixed(1)},${H - PAD_Y} ${primaryPts} ${toX(series.length - 1).toFixed(1)},${H - PAD_Y}`
      : '';

  const latestPoint = series[series.length - 1];
  const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')}%`;

  return (
    <div className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <h2 className="section-title" style={{ fontSize: '0.96rem', margin: 0 }}>
            Evolução Patrimonial ({snapshots.length} {snapshots.length === 1 ? 'registro' : 'registros'})
          </h2>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
            {isPct
              ? `Variação acumulada da carteira vs. Selic pro-rata (${formatDateBr(first.date)} – ${formatDateBr(latest.date)}).`
              : `Patrimônio atualizado vs. custo investido (${formatDateBr(first.date)} – ${formatDateBr(latest.date)}).`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`chip-btn ${mode === 'value' ? 'active' : ''}`}
            style={{ padding: '0.2rem 0.55rem', fontSize: '0.7rem' }}
            onClick={() => setMode('value')}
          >
            Patrimônio (R$)
          </button>
          <button
            type="button"
            className={`chip-btn ${mode === 'pct' ? 'active' : ''}`}
            style={{ padding: '0.2rem 0.55rem', fontSize: '0.7rem' }}
            onClick={() => setMode('pct')}
          >
            Rentab. (%) vs. Selic
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.74rem', marginBottom: '0.5rem' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
          <span style={{ width: 10, height: 3, background: 'var(--brand)', display: 'inline-block' }} />
          {isPct ? 'Carteira:' : 'Patrimônio:'}{' '}
          <strong className="num">
            {isPct ? fmtPct(latestPoint.relPct) : displayBrl(latest.totalValue)}
          </strong>
        </span>
        {hasSecondary && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}>
            <span style={{ width: 10, height: 2, borderTop: '2px dashed var(--text-subtle)', display: 'inline-block' }} />
            {isPct ? 'Selic período:' : 'Custo:'}{' '}
            <strong className="num">
              {isPct ? fmtPct(latestPoint.selicCumPct ?? 0) : displayBrl(latest.totalCost)}
            </strong>
          </span>
        )}
        {selicAnnual != null && !isPct && (
          <span className="pill pill-neutral num" style={{ fontSize: '0.7rem' }}>
            Ref. Selic: {selicAnnual.toFixed(2).replace('.', ',')}% a.a.
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 150, display: 'block', overflow: 'visible' }}
        role="img"
        aria-label={isPct ? 'Gráfico de rentabilidade acumulada da carteira versus Selic' : 'Gráfico de evolução patrimonial da carteira'}
      >
        <line x1={PAD_X} y1={H - PAD_Y} x2={W - PAD_X} y2={H - PAD_Y} stroke="var(--border-subtle)" strokeWidth="1" />
        <line x1={PAD_X} y1={PAD_Y} x2={W - PAD_X} y2={PAD_Y} stroke="var(--border-subtle)" strokeDasharray="3 3" strokeWidth="1" />

        {series.length > 1 ? (
          <>
            <polygon points={areaPts} fill="var(--brand)" opacity="0.1" />
            {hasSecondary && (
              <polyline points={secondaryPts} fill="none" stroke="var(--text-subtle)" strokeWidth="1.5" strokeDasharray="4 4" />
            )}
            <polyline points={primaryPts} fill="none" stroke="var(--brand)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <circle cx={toX(0)} cy={toY(isPct ? latestPoint.relPct : latest.totalValue)} r="5" fill="var(--brand)" />
        )}
      </svg>
    </div>
  );
}
