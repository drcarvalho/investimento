import React from 'react';
import { apiFetch } from '../api';
import { fmtNum, formatDateBr } from '../utils/format';

export default function PortfolioEvolutionChart({ refreshKey, displayBrl }) {
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [mode, setMode] = React.useState('value'); // 'value' | 'pct'
  const [hoverIdx, setHoverIdx] = React.useState(null);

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

  const W = 740;
  const H = 196;
  const PAD_L = 66;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 28;
  const PLOT_W = W - PAD_L - PAD_R;
  const PLOT_H = H - PAD_T - PAD_B;

  const isPct = mode === 'pct';
  const allVals = isPct
    ? series.flatMap((s) => (s.selicCumPct != null ? [s.relPct, s.selicCumPct, 0] : [s.relPct, 0]))
    : series.flatMap((s) => [s.totalValue, s.totalCost]).filter((v) => Number.isFinite(v));

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const pad = Math.max((rawMax - rawMin) * 0.1, isPct ? 0.5 : rawMax * 0.04 || 1);
  const minVal = rawMin - pad;
  const maxVal = rawMax + pad;
  const range = Math.max(maxVal - minVal, 0.01);

  const toX = (idx) =>
    series.length === 1
      ? PAD_L + PLOT_W / 2
      : PAD_L + (idx / (series.length - 1)) * PLOT_W;
  const toY = (val) => PAD_T + PLOT_H - ((val - minVal) / range) * PLOT_H;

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
      ? `${toX(0).toFixed(1)},${PAD_T + PLOT_H} ${primaryPts} ${toX(series.length - 1).toFixed(1)},${PAD_T + PLOT_H}`
      : '';

  const latestPoint = series[series.length - 1];
  const isLatestNeg = isPct
    ? latestPoint.relPct < 0
    : (latest.totalValue ?? 0) < (latest.totalCost ?? 0);
  const lineStroke = isLatestNeg ? 'var(--negative-bright)' : 'var(--positive-bright)';
  const activePoint = hoverIdx != null && series[hoverIdx] ? series[hoverIdx] : null;
  const activeX = hoverIdx != null ? toX(hoverIdx) : null;
  const activeY = activePoint ? toY(isPct ? activePoint.relPct : activePoint.totalValue) : null;
  const fmtPctSigned = (v) => `${v >= 0 ? '+' : ''}${fmtNum(v, 2, '%')}`;
  const fmtAxisVal = (v) => {
    if (isPct) return `${v >= 0 ? '+' : ''}${fmtNum(v, 1, '%')}`;
    if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',')}M`;
    if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1).replace('.', ',')}k`;
    return `${Math.round(v)}`;
  };
  const yTicks = [maxVal, minVal + range * 0.66, minVal + range * 0.33, minVal];

  const updatePointer = (clientX, target) => {
    if (series.length < 2) return;
    const rect = target.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const ratio = Math.min(1, Math.max(0, (relX - PAD_L) / PLOT_W));
    setHoverIdx(Math.round(ratio * (series.length - 1)));
  };

  const handleKeyDown = (e) => {
    if (series.length < 2) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((i) => (i == null ? 0 : Math.min(series.length - 1, i + 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((i) => (i == null ? series.length - 1 : Math.max(0, i - 1)));
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
    }
  };

  const tipLeftPct = activeX != null ? (activeX / W) * 100 : 0;
  const tipPlaceLeft = tipLeftPct > 62;
  const alphaVsSelic =
    isPct && latestPoint.selicCumPct != null
      ? latestPoint.relPct - latestPoint.selicCumPct
      : null;

  return (
    <div className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <h2 className="section-title" style={{ fontSize: '0.98rem', margin: 0 }}>
            Evolução Patrimonial ({snapshots.length} {snapshots.length === 1 ? 'registro' : 'registros'})
          </h2>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
            {isPct
              ? `Variação acumulada da carteira vs. Selic pro-rata (${formatDateBr(first.date)} – ${formatDateBr(latest.date)}).`
              : `Patrimônio atualizado vs. custo investido (${formatDateBr(first.date)} – ${formatDateBr(latest.date)}).`}
          </div>
        </div>
        <div className="segmented-tabs" role="group" aria-label="Modo de visualização patrimonial">
          <button
            type="button"
            className={`segmented-tab ${mode === 'value' ? 'active' : ''}`}
            onClick={() => setMode('value')}
          >
            Patrimônio (R$)
          </button>
          <button
            type="button"
            className={`segmented-tab ${mode === 'pct' ? 'active' : ''}`}
            onClick={() => setMode('pct')}
          >
            Rentab. (%) vs. Selic
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.95rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.76rem', marginBottom: '0.65rem' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
          <span style={{ width: 12, height: 3, borderRadius: 2, background: lineStroke, display: 'inline-block' }} />
          {isPct ? 'Carteira:' : 'Patrimônio:'}{' '}
          <strong className="num">
            {isPct ? fmtPctSigned(latestPoint.relPct) : displayBrl(latest.totalValue)}
          </strong>
        </span>
        {hasSecondary && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}>
            <span style={{ width: 12, height: 2, borderTop: '2px dashed var(--text-subtle)', display: 'inline-block' }} />
            {isPct ? 'Selic período:' : 'Custo:'}{' '}
            <strong className="num">
              {isPct ? fmtPctSigned(latestPoint.selicCumPct ?? 0) : displayBrl(latest.totalCost)}
            </strong>
          </span>
        )}
        {alphaVsSelic != null && (
          <span className={`pill num ${alphaVsSelic >= 0 ? 'pill-pos' : 'pill-warn'}`} style={{ fontSize: '0.69rem' }}>
            Alpha: {alphaVsSelic >= 0 ? '+' : ''}{fmtNum(alphaVsSelic, 2, ' p.p.')}
          </span>
        )}
        {selicAnnual != null && !isPct && (
          <span className="pill pill-neutral num" style={{ fontSize: '0.69rem' }}>
            Ref. Selic: {fmtNum(selicAnnual, 2, '% a.a.')}
          </span>
        )}
      </div>

      <div
        className="chart-stage"
        style={{ outline: 'none' }}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onBlur={() => setHoverIdx(null)}
      >
        {activePoint && (
          <div
            className="chart-tooltip-float"
            style={
              tipPlaceLeft
                ? { right: `calc(${100 - tipLeftPct}% + 12px)` }
                : { left: `calc(${tipLeftPct}% + 12px)` }
            }
            aria-hidden="true"
          >
            <div className="chart-tooltip-date">{formatDateBr(activePoint.date)}</div>
            <div className="chart-tooltip-row">
              <span style={{ opacity: 0.8 }}>{isPct ? 'Carteira' : 'Patrimônio'}</span>
              <strong className="mono" style={{ color: lineStroke }}>
                {isPct ? fmtPctSigned(activePoint.relPct) : displayBrl(activePoint.totalValue)}
              </strong>
            </div>
            {hasSecondary && (
              <div className="chart-tooltip-row">
                <span style={{ opacity: 0.8 }}>{isPct ? 'Selic' : 'Custo'}</span>
                <span className="mono">
                  {isPct ? fmtPctSigned(activePoint.selicCumPct ?? 0) : displayBrl(activePoint.totalCost)}
                </span>
              </div>
            )}
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block', cursor: series.length > 1 ? 'crosshair' : 'default', touchAction: 'pan-y' }}
          role="img"
          aria-label={isPct ? 'Gráfico de rentabilidade acumulada da carteira versus Selic' : 'Gráfico de evolução patrimonial da carteira'}
          onMouseMove={(e) => updatePointer(e.clientX, e.currentTarget)}
          onMouseLeave={() => setHoverIdx(null)}
          onTouchStart={(e) => { if (e.touches[0]) updatePointer(e.touches[0].clientX, e.currentTarget); }}
          onTouchMove={(e) => { if (e.touches[0]) updatePointer(e.touches[0].clientX, e.currentTarget); }}
        >
          <defs>
            <linearGradient id="pf-evo-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineStroke} stopOpacity="0.24" />
              <stop offset="100%" stopColor={lineStroke} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((val, idx) => {
            const y = toY(val);
            return (
              <g key={idx}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={W - PAD_R}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeDasharray={idx === yTicks.length - 1 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--text-subtle)"
                  fontFamily="var(--font-mono)"
                >
                  {fmtAxisVal(val)}
                </text>
              </g>
            );
          })}

          {series.length > 1 && (
            <>
              <text x={PAD_L} y={H - 6} fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                {formatDateBr(first.date)}
              </text>
              {series.length >= 4 && (
                <text x={toX(Math.floor(series.length / 2))} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                  {formatDateBr(series[Math.floor(series.length / 2)].date)}
                </text>
              )}
              <text x={W - PAD_R} y={H - 6} textAnchor="end" fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                {formatDateBr(latest.date)}
              </text>
              <polygon points={areaPts} fill="url(#pf-evo-grad)" />
              {hasSecondary && (
                <polyline points={secondaryPts} fill="none" stroke="var(--text-subtle)" strokeWidth="1.5" strokeDasharray="4 4" />
              )}
              <polyline points={primaryPts} fill="none" stroke={lineStroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}

          {series.length === 1 && (
            <circle cx={toX(0)} cy={toY(isPct ? latestPoint.relPct : latest.totalValue)} r="5" fill={lineStroke} />
          )}

          {activePoint && activeX != null && activeY != null && (
            <g style={{ pointerEvents: 'none' }}>
              <line x1={activeX} x2={activeX} y1={PAD_T} y2={PAD_T + PLOT_H} stroke="var(--text-subtle)" strokeDasharray="3 3" opacity="0.7" />
              <circle cx={activeX} cy={activeY} r="8" fill={lineStroke} opacity="0.22" />
              <circle cx={activeX} cy={activeY} r="4" fill={lineStroke} stroke="var(--bg-surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
