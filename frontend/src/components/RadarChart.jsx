import React from 'react';

const PALETTE = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-5)'];

const AXES = [
  {
    key: 'valuation',
    label: 'Valuation',
    score: (s) => {
      const pl = s.valuation?.pl;
      if (!pl || pl <= 0) return 15;
      if (pl <= 6) return 100;
      if (pl <= 12) return 82;
      if (pl <= 20) return 60;
      if (pl <= 30) return 40;
      return 22;
    },
  },
  {
    key: 'dividendos',
    label: 'Dividendos',
    score: (s) => {
      const dy = s.valuation?.dividendYield ?? 0;
      return Math.min(100, Math.max(10, Math.round((dy / 12) * 100)));
    },
  },
  {
    key: 'roe',
    label: 'Rentabilidade',
    score: (s) => {
      const roe = s.rentabilidade?.roe ?? 0;
      if (roe <= 0) return 10;
      return Math.min(100, Math.round((roe / 28) * 100));
    },
  },
  {
    key: 'margem',
    label: 'Margem Líq.',
    score: (s) => {
      const ml = s.rentabilidade?.margemLiquida ?? 0;
      if (ml <= 0) return 10;
      return Math.min(100, Math.round((ml / 30) * 100));
    },
  },
  {
    key: 'saude',
    label: 'Saúde Fin.',
    score: (s) => {
      const d = s.endividamento?.dividaLiquidaEbitda;
      if (d == null) return 75;
      if (d <= 0) return 100;
      if (d <= 1.5) return 85;
      if (d <= 2.5) return 68;
      if (d <= 3.5) return 45;
      return 20;
    },
  },
];

function RadarChart({ stocks = [] }) {
  const [focusSymbol, setFocusSymbol] = React.useState(null);
  if (!stocks || stocks.length === 0) return null;

  const size = 328;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 108;
  const levels = [25, 50, 75, 100];

  const angleFor = (idx) => (Math.PI * 2 * idx) / AXES.length - Math.PI / 2;

  const pointAt = (idx, pct) => {
    const a = angleFor(idx);
    const r = (pct / 100) * maxR;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };

  return (
    <div className="card" style={styles.wrap}>
      <div style={{ flex: '1 1 280px' }}>
        <h3 style={styles.title}>Radar Fundamentalista (5 Pilares)</h3>
        <p style={styles.desc}>
          Visualização normalizada (0–100) comparando Valuation, Dividendos, Rentabilidade (ROE), Margem Líquida e Saúde Financeira. Selecione ou passe o mouse sobre um ticker para destacar.
        </p>

        <div style={styles.legend}>
          {stocks.map((s, idx) => {
            const active = focusSymbol === s.symbol;
            const dimmed = focusSymbol && !active;
            return (
              <button
                key={s.symbol}
                type="button"
                onMouseEnter={() => setFocusSymbol(s.symbol)}
                onMouseLeave={() => setFocusSymbol(null)}
                onFocus={() => setFocusSymbol(s.symbol)}
                onBlur={() => setFocusSymbol(null)}
                onClick={() => setFocusSymbol((prev) => (prev === s.symbol ? null : s.symbol))}
                style={{
                  ...styles.legendItem,
                  opacity: dimmed ? 0.45 : 1,
                  borderColor: active ? PALETTE[idx % PALETTE.length] : 'var(--border-subtle)',
                  background: active ? 'var(--bg-surface-elevated)' : 'var(--bg-surface-subtle)',
                }}
              >
                <span style={{ ...styles.swatch, background: PALETTE[idx % PALETTE.length] }} />
                <strong className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  {s.symbol}
                </strong>
                <span className="num" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  {s.viability?.score ?? '—'} pts
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        style={{ width: '100%', maxWidth: 318, height: 'auto', flexShrink: 0 }}
        role="img"
        aria-label="Gráfico radar comparativo em 5 pilares"
      >
        {/* Concentric pentagons */}
        {levels.map((lv) => {
          const pts = AXES.map((_, i) => pointAt(i, lv).join(',')).join(' ');
          return (
            <polygon
              key={lv}
              points={pts}
              fill={lv === 100 ? 'var(--bg-surface-subtle)' : 'none'}
              fillOpacity={lv === 100 ? 0.35 : 0}
              stroke="var(--chart-grid)"
              strokeDasharray={lv < 100 ? '2 3' : undefined}
              strokeWidth="1"
            />
          );
        })}

        {/* Axis spokes & labels */}
        {AXES.map((ax, i) => {
          const [x2, y2] = pointAt(i, 100);
          const [lx, ly] = pointAt(i, 123);
          return (
            <g key={ax.key}>
              <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="var(--chart-grid)" strokeWidth="1" />
              <text
                x={lx}
                y={ly + 3}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--text-secondary)"
              >
                {ax.label}
              </text>
            </g>
          );
        })}

        {/* Stock polygons */}
        {stocks.map((s, sIdx) => {
          const color = PALETTE[sIdx % PALETTE.length];
          const pts = AXES.map((ax, i) => pointAt(i, ax.score(s)).join(',')).join(' ');
          const active = focusSymbol === s.symbol;
          const dimmed = focusSymbol && !active;
          return (
            <g key={s.symbol} style={{ transition: 'opacity 0.16s ease' }} opacity={dimmed ? 0.16 : 1}>
              <polygon
                points={pts}
                fill={color}
                fillOpacity={active ? '0.26' : '0.13'}
                stroke={color}
                strokeWidth={active ? '2.6' : '2'}
              />
              {AXES.map((ax, i) => {
                const [px, py] = pointAt(i, ax.score(s));
                return (
                  <circle
                    key={ax.key}
                    cx={px}
                    cy={py}
                    r={active ? '4.5' : '3.2'}
                    fill={color}
                    stroke="var(--bg-surface)"
                    strokeWidth="1.2"
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const styles = {
  wrap: {
    padding: '1.25rem 1.4rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '1.5rem',
    marginBottom: '1.25rem',
  },
  title: {
    margin: '0 0 0.35rem 0',
    fontSize: '1.02rem',
    fontWeight: 700,
    color: 'var(--text-primary)',
  },
  desc: {
    margin: '0 0 1rem 0',
    fontSize: '0.84rem',
    color: 'var(--text-muted)',
    lineHeight: 1.5,
    maxWidth: '430px',
  },
  legend: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.5rem',
  },
  legendItem: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.35rem 0.68rem',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--border-subtle)',
    cursor: 'pointer',
    transition: 'opacity 0.15s ease, border-color 0.15s ease, background-color 0.15s ease',
  },
  swatch: {
    width: '10px',
    height: '10px',
    borderRadius: '3px',
    display: 'inline-block',
  },
};

export default RadarChart;
