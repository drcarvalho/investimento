import React from 'react';
import { apiFetch } from '../api';
import { fmtNum, fmtVol, formatChartAxisDate, formatChartFullDate } from '../utils/format';

const RANGES = [
  { key: '1d', label: '1D' },
  { key: '5d', label: '5D' },
  { key: '1mo', label: '1M' },
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1y', label: '1A' },
  { key: '5y', label: '5A' },
];

function PriceChart({ symbol, compact = false, embedded = false, defaultRange = '3mo' }) {
  const [range, setRange] = React.useState(defaultRange);
  const [mode, setMode] = React.useState('area'); // 'area' | 'candles'
  const [showSma, setShowSma] = React.useState(false);
  const [history, setHistory] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [hoverIdx, setHoverIdx] = React.useState(null);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setHoverIdx(null);
    apiFetch(`/api/indicators/${encodeURIComponent(symbol)}/history?range=${range}`, {
      signal: controller.signal,
    })
      .then((data) => {
        setHistory(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setHistory(null);
        setLoading(false);
      });
    return () => controller.abort();
  }, [symbol, range]);

  const points = history?.points || [];
  const hasOhlc = points.some(
    (p) =>
      typeof p.open === 'number' &&
      typeof p.high === 'number' &&
      typeof p.low === 'number' &&
      p.high >= p.low &&
      p.open > 0
  );
  const activeMode = mode === 'candles' && hasOhlc ? 'candles' : 'area';

  const firstPrice = points[0]?.close ?? 0;
  const lastPrice = points[points.length - 1]?.close ?? 0;
  const periodChange = firstPrice > 0 ? ((lastPrice - firstPrice) / firstPrice) * 100 : 0;
  const isUp = periodChange >= 0;
  const strokeColor = isUp ? 'var(--positive-bright)' : 'var(--negative-bright)';

  const W = 760;
  const H = compact ? 236 : 300;
  const padL = 60;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const highs = points.map((p) => (activeMode === 'candles' && typeof p.high === 'number' ? p.high : p.close));
  const lows = points.map((p) => (activeMode === 'candles' && typeof p.low === 'number' ? p.low : p.close));
  const rawMin = lows.length ? Math.min(...lows) : 0;
  const rawMax = highs.length ? Math.max(...highs) : 1;
  const rawSpan = rawMax - rawMin || 1;
  const minP = Math.max(0, rawMin - rawSpan * 0.08);
  const maxP = rawMax + rawSpan * 0.08;
  const span = maxP - minP || 1;

  const volumes = points.map((p) => p.volume || 0);
  const maxVol = volumes.length ? Math.max(...volumes) : 0;
  const hasVolume = maxVol > 0;
  const volMaxH = compact ? 32 : 42;

  const toY = (val) => padT + plotH - ((val - minP) / span) * plotH;

  // 20-period Simple Moving Average on real closing prices
  const smaPeriod = Math.min(20, Math.max(5, Math.floor(points.length / 3)));
  const smaValues = points.map((_, i) => {
    if (i < smaPeriod - 1) return null;
    let sum = 0;
    for (let k = i - smaPeriod + 1; k <= i; k++) sum += points[k].close;
    return sum / smaPeriod;
  });

  const coords = points.map((p, i) => {
    const x = padL + (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW / 2);
    const y = toY(p.close);
    const openY = typeof p.open === 'number' ? toY(p.open) : y;
    const highY = typeof p.high === 'number' ? toY(p.high) : y;
    const lowY = typeof p.low === 'number' ? toY(p.low) : y;
    const smaY = smaValues[i] != null ? toY(smaValues[i]) : null;
    const volH = hasVolume ? ((p.volume || 0) / maxVol) * volMaxH : 0;
    return { x, y, openY, highY, lowY, smaY, smaVal: smaValues[i], volH, ...p };
  });

  const baselineY = firstPrice ? toY(firstPrice) : null;

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = coords.length
    ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : '';
  const smaPath = coords
    .filter((c) => c.smaY != null)
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.smaY.toFixed(1)}`)
    .join(' ');

  const activePoint = hoverIdx != null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const lastCoord = coords[coords.length - 1] || null;
  const activeDelta =
    activePoint && firstPrice > 0 ? ((activePoint.close - firstPrice) / firstPrice) * 100 : null;
  const yTicks = [maxP, minP + span * 0.75, minP + span * 0.5, minP + span * 0.25, minP];

  // Up to 5 evenly distributed X-axis ticks
  const xTickIndices = React.useMemo(() => {
    const n = coords.length;
    if (n <= 1) return [];
    if (n <= 4) return [0, n - 1];
    return [0, Math.floor((n - 1) * 0.25), Math.floor((n - 1) * 0.5), Math.floor((n - 1) * 0.75), n - 1];
  }, [coords.length]);

  const updatePointer = (clientX, target) => {
    if (coords.length < 2) return;
    const rect = target.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const ratio = Math.min(1, Math.max(0, (relX - padL) / plotW));
    const idx = Math.round(ratio * (coords.length - 1));
    setHoverIdx(idx);
  };

  const handleChartKeyDown = (e) => {
    if (coords.length < 2) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((i) => (i == null ? 0 : Math.min(coords.length - 1, i + 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((i) => (i == null ? coords.length - 1 : Math.max(0, i - 1)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHoverIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHoverIdx(coords.length - 1);
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
    }
  };

  const candleW = Math.max(2.5, Math.min(9.5, (plotW / Math.max(coords.length, 1)) * 0.62));
  const gradId = `grad-${symbol}-${range}-${compact ? 'c' : 'f'}`;

  const tipLeftPct = activePoint ? (activePoint.x / W) * 100 : 0;
  const tipPlaceLeft = tipLeftPct > 60;
  const rangeLabel = RANGES.find((r) => r.key === range)?.label || range;

  return (
    <div
      className={embedded ? undefined : 'card'}
      style={embedded ? undefined : { padding: compact ? '1.05rem 1.2rem' : '1.35rem 1.45rem' }}
    >
      <div style={styles.header}>
        <div style={{ minWidth: 0 }}>
          {!embedded && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <h3 style={styles.title}>Desempenho de Preço · {symbol}</h3>
              {history?.source && history.source !== 'unavailable' && (
                <span className="pill pill-neutral" style={{ fontSize: '0.65rem' }}>
                  {history.source === 'brapi-live' ? 'B3 tempo real' : 'Histórico B3'}
                </span>
              )}
            </div>
          )}
          {points.length > 1 && (
            <div style={{ ...styles.activeReadout, marginTop: embedded ? 0 : '0.45rem' }}>
              <span className={`pill num ${isUp ? 'pill-pos' : 'pill-neg'}`}>
                {isUp ? '▲ +' : '▼ '}
                {fmtNum(Math.abs(periodChange), 2, '%')} ({rangeLabel})
              </span>
              {activePoint ? (
                <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  {formatChartFullDate(activePoint.date, range)} · R$ {fmtNum(activePoint.close)}
                  {showSma && activePoint.smaVal != null && ` · MM${smaPeriod}: R$ ${fmtNum(activePoint.smaVal)}`}
                </span>
              ) : (
                <span className="num" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Mín: <strong style={{ color: 'var(--text-secondary)' }}>R$ {fmtNum(rawMin)}</strong>
                  {' · '}
                  Máx: <strong style={{ color: 'var(--text-secondary)' }}>R$ {fmtNum(rawMax)}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        <div style={styles.controlsWrap}>
          {hasOhlc && (
            <div className="segmented-tabs" role="group" aria-label="Estilo do gráfico">
              <button
                type="button"
                className={`segmented-tab ${activeMode === 'area' ? 'active' : ''}`}
                onClick={() => setMode('area')}
              >
                Área
              </button>
              <button
                type="button"
                className={`segmented-tab ${activeMode === 'candles' ? 'active' : ''}`}
                onClick={() => setMode('candles')}
              >
                Velas
              </button>
            </div>
          )}

          {points.length >= 10 && (
            <button
              type="button"
              className={`chip-btn mono ${showSma ? 'active' : ''}`}
              style={{ padding: '0.24rem 0.56rem', fontSize: '0.71rem' }}
              onClick={() => setShowSma((v) => !v)}
              title={`Exibir Média Móvel Simples de ${smaPeriod} períodos`}
              aria-pressed={showSma}
            >
              MM{smaPeriod}
            </button>
          )}

          <div className="segmented-tabs" role="group" aria-label="Período do gráfico">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`segmented-tab mono ${range === r.key ? 'active' : ''}`}
                aria-pressed={range === r.key}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: compact ? 210 : 265, width: '100%', marginTop: '0.75rem' }} />
      ) : coords.length < 2 ? (
        <div
          style={{
            padding: compact ? '1.6rem 1rem' : '2.4rem 1.25rem',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: '0.84rem',
            background: 'var(--bg-surface-subtle)',
            borderRadius: 'var(--radius-md)',
            marginTop: '0.75rem',
            border: '1px dashed var(--border-strong)',
          }}
        >
          {history?.message || 'Histórico real indisponível para este período no momento.'}
        </div>
      ) : (
        <div
          className="chart-stage"
          style={{ marginTop: '0.6rem', outline: 'none' }}
          tabIndex={0}
          role="img"
          aria-label={`Gráfico de preço de ${symbol} no período ${rangeLabel}. Use as setas esquerda e direita para inspecionar pontos.`}
          onKeyDown={handleChartKeyDown}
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
              <div className="chart-tooltip-date">{formatChartFullDate(activePoint.date, range)}</div>
              <div className="chart-tooltip-row">
                <strong className="mono" style={{ fontSize: '0.88rem' }}>
                  R$ {fmtNum(activePoint.close)}
                </strong>
                {activeDelta != null && (
                  <span
                    className="mono"
                    style={{
                      fontWeight: 700,
                      fontSize: '0.72rem',
                      color: activeDelta >= 0 ? 'var(--positive)' : 'var(--negative)',
                    }}
                  >
                    {activeDelta >= 0 ? '+' : ''}
                    {fmtNum(activeDelta, 2, '%')}
                  </span>
                )}
              </div>
              {typeof activePoint.open === 'number' && (
                <div className="chart-tooltip-grid">
                  <span>A: {fmtNum(activePoint.open)}</span>
                  <span>M: {fmtNum(activePoint.high)}</span>
                  <span>m: {fmtNum(activePoint.low)}</span>
                  <span>F: {fmtNum(activePoint.close)}</span>
                </div>
              )}
              {(activePoint.volume > 0 || (showSma && activePoint.smaVal != null)) && (
                <div
                  style={{
                    marginTop: '0.3rem',
                    paddingTop: '0.25rem',
                    borderTop: '1px solid rgba(148, 163, 184, 0.2)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.67rem',
                    opacity: 0.9,
                  }}
                >
                  {activePoint.volume > 0 && <span>Vol {fmtVol(activePoint.volume)}</span>}
                  {showSma && activePoint.smaVal != null && (
                    <span style={{ color: 'var(--gold)' }}>MM{smaPeriod} {fmtNum(activePoint.smaVal)}</span>
                  )}
                </div>
              )}
            </div>
          )}

          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: '100%', height: 'auto', display: 'block', cursor: 'crosshair', touchAction: 'pan-y' }}
            onMouseMove={(e) => updatePointer(e.clientX, e.currentTarget)}
            onMouseLeave={() => setHoverIdx(null)}
            onTouchStart={(e) => {
              if (e.touches[0]) updatePointer(e.touches[0].clientX, e.currentTarget);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) updatePointer(e.touches[0].clientX, e.currentTarget);
            }}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
                <stop offset="70%" stopColor={strokeColor} stopOpacity="0.05" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines & Y-axis labels */}
            {yTicks.map((val, idx) => {
              const y = padT + (idx / (yTicks.length - 1)) * plotH;
              return (
                <g key={idx}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--chart-grid)"
                    strokeDasharray={idx === yTicks.length - 1 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--text-subtle)"
                    fontFamily="var(--font-mono)"
                  >
                    {fmtNum(val)}
                  </text>
                </g>
              );
            })}

            {/* Starting price dashed baseline */}
            {baselineY != null && (
              <line
                x1={padL}
                x2={W - padR}
                y1={baselineY}
                y2={baselineY}
                stroke="var(--text-subtle)"
                strokeWidth="1"
                strokeDasharray="5 4"
                opacity="0.48"
              />
            )}

            {/* Volume Histogram Bars */}
            {hasVolume &&
              coords.map((c, idx) => {
                const barW = Math.max(2, Math.min(8, plotW / coords.length - 1.5));
                const barUp = typeof c.open === 'number' ? c.close >= c.open : isUp;
                const barColor =
                  activeMode === 'candles'
                    ? barUp
                      ? 'var(--positive-bright)'
                      : 'var(--negative-bright)'
                    : idx === hoverIdx
                    ? strokeColor
                    : 'var(--text-subtle)';
                return (
                  <rect
                    key={`vol-${idx}`}
                    x={c.x - barW / 2}
                    y={padT + plotH - c.volH}
                    width={barW}
                    height={c.volH}
                    rx="1.5"
                    fill={barColor}
                    opacity={idx === hoverIdx ? 0.62 : 0.16}
                  />
                );
              })}

            {/* Evenly distributed X-axis timestamps */}
            {xTickIndices.map((idx, pos) => {
              const c = coords[idx];
              if (!c) return null;
              return (
                <text
                  key={`${idx}-${pos}`}
                  x={c.x}
                  y={H - 8}
                  textAnchor={pos === 0 ? 'start' : pos === xTickIndices.length - 1 ? 'end' : 'middle'}
                  fontSize="10"
                  fill="var(--text-subtle)"
                  fontFamily="var(--font-mono)"
                >
                  {formatChartAxisDate(c.date, range)}
                </text>
              );
            })}

            {/* Series: Area/Line OR OHLC Candlesticks */}
            {activeMode === 'candles' ? (
              <g>
                {coords.map((c, idx) => {
                  const bullish = typeof c.open === 'number' ? c.close >= c.open : true;
                  const cColor = bullish ? 'var(--positive-bright)' : 'var(--negative-bright)';
                  const bodyTop = Math.min(c.openY, c.y);
                  const bodyH = Math.max(1.5, Math.abs(c.y - c.openY));
                  return (
                    <g key={`c-${idx}`}>
                      <line
                        x1={c.x}
                        x2={c.x}
                        y1={c.highY}
                        y2={c.lowY}
                        stroke={cColor}
                        strokeWidth="1.25"
                      />
                      <rect
                        x={c.x - candleW / 2}
                        y={bodyTop}
                        width={candleW}
                        height={bodyH}
                        rx="1.2"
                        fill={cColor}
                        opacity={idx === hoverIdx ? 1 : 0.9}
                      />
                    </g>
                  );
                })}
              </g>
            ) : (
              <>
                <path d={areaPath} fill={`url(#${gradId})`} />
                <path
                  d={linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {lastCoord && !activePoint && (
                  <g>
                    <circle cx={lastCoord.x} cy={lastCoord.y} r="7" fill={strokeColor} opacity="0.22" />
                    <circle
                      cx={lastCoord.x}
                      cy={lastCoord.y}
                      r="3.6"
                      fill={strokeColor}
                      stroke="var(--bg-surface)"
                      strokeWidth="1.8"
                    />
                  </g>
                )}
              </>
            )}

            {/* Moving Average Overlay */}
            {showSma && smaPath && (
              <path
                d={smaPath}
                fill="none"
                stroke="var(--gold)"
                strokeWidth="1.7"
                strokeDasharray="4 2.5"
                strokeLinejoin="round"
              />
            )}

            {/* Hover Crosshair + Y-axis Active Price Pill */}
            {activePoint && (
              <g style={{ pointerEvents: 'none' }}>
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={padT}
                  y2={padT + plotH}
                  stroke="var(--text-subtle)"
                  strokeDasharray="3 3"
                  opacity="0.78"
                />
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={activePoint.y}
                  y2={activePoint.y}
                  stroke="var(--text-subtle)"
                  strokeDasharray="3 3"
                  opacity="0.55"
                />
                <rect
                  x={2}
                  y={Math.min(padT + plotH - 16, Math.max(padT, activePoint.y - 9))}
                  width={padL - 6}
                  height={18}
                  rx="4"
                  fill="var(--bg-tooltip)"
                  stroke="var(--border-strong)"
                />
                <text
                  x={padL - 9}
                  y={Math.min(padT + plotH - 16, Math.max(padT, activePoint.y - 9)) + 12.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="var(--text-on-tooltip)"
                  fontFamily="var(--font-mono)"
                >
                  {fmtNum(activePoint.close)}
                </text>
                <circle cx={activePoint.x} cy={activePoint.y} r="9" fill={strokeColor} opacity="0.22" />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="4.5"
                  fill={strokeColor}
                  stroke="var(--bg-surface)"
                  strokeWidth="2"
                />
              </g>
            )}
          </svg>
        </div>
      )}
    </div>
  );
}

const styles = {
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.65rem',
  },
  title: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 700,
    color: 'var(--text-primary)',
  },
  activeReadout: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.55rem',
    flexWrap: 'wrap',
  },
  controlsWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.45rem',
    flexWrap: 'wrap',
  },
};

export default PriceChart;
