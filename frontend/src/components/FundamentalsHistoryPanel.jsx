import React from 'react';
import { apiFetch } from '../api';
import { fmtMoney, fmtNum } from '../utils/format';

const METRICS = [
  { key: 'netIncome', label: 'Lucro Líquido', fmt: (v) => fmtMoney(v), shortFmt: (v) => fmtMoney(v).replace('R$ ', '') },
  { key: 'revenue', label: 'Receita Líquida', fmt: (v) => fmtMoney(v), shortFmt: (v) => fmtMoney(v).replace('R$ ', '') },
  { key: 'roe', label: 'ROE (%)', fmt: (v) => fmtNum(v, 1, '%'), shortFmt: (v) => fmtNum(v, 1, '%') },
  { key: 'netMargin', label: 'Margem Líq. (%)', fmt: (v) => fmtNum(v, 1, '%'), shortFmt: (v) => fmtNum(v, 1, '%') },
];

export default function FundamentalsHistoryPanel({ symbol }) {
  const [history, setHistory] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [metric, setMetric] = React.useState('netIncome');
  const [hoverIdx, setHoverIdx] = React.useState(null);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setHoverIdx(null);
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
    return <div className="skeleton" style={{ height: 210, marginBottom: '1.5rem' }} />;
  }

  if (history.length === 0) {
    return null;
  }

  const activeMeta = METRICS.find((m) => m.key === metric) || METRICS[0];
  const values = history.map((h) => h[metric]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const rawMax = values.length ? Math.max(0, ...values) : 1;
  const rawMin = values.length ? Math.min(0, ...values) : 0;
  const span = rawMax - rawMin || 1;

  const W = 720;
  const H = 196;
  const padL = 62;
  const padR = 16;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toY = (val) => padT + plotH - ((val - rawMin) / span) * plotH;
  const zeroY = toY(0);
  const slotW = plotW / Math.max(history.length, 1);
  const barW = Math.min(46, Math.max(16, slotW * 0.56));
  const activeRow = hoverIdx != null && history[hoverIdx] ? history[hoverIdx] : null;
  const prevRow = hoverIdx != null && hoverIdx > 0 ? history[hoverIdx - 1] : null;
  const yoy =
    activeRow && prevRow && typeof activeRow[metric] === 'number' && typeof prevRow[metric] === 'number' && prevRow[metric] !== 0
      ? ((activeRow[metric] - prevRow[metric]) / Math.abs(prevRow[metric])) * 100
      : null;

  return (
    <section className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <h2 className="section-title" style={{ margin: 0, fontSize: '1.02rem' }}>
            Evolução Histórica de Balanços (CVM DFP)
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Série anual oficial ({history[0]?.year}–{history[history.length - 1]?.year}) de {symbol}.
            {activeRow && typeof activeRow[metric] === 'number' && (
              <strong className="num" style={{ color: 'var(--text-primary)', marginLeft: 8 }}>
                {activeRow.year}: {activeMeta.fmt(activeRow[metric])}
                {yoy != null && (
                  <span style={{ color: yoy >= 0 ? 'var(--positive)' : 'var(--negative)', marginLeft: 5 }}>
                    ({yoy >= 0 ? '+' : ''}{fmtNum(yoy, 1, '%')} YoY)
                  </span>
                )}
              </strong>
            )}
          </p>
        </div>
        <div className="segmented-tabs" role="group" aria-label="Selecionar indicador contábil">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              className={`segmented-tab ${metric === m.key ? 'active' : ''}`}
              onClick={() => { setMetric(m.key); setHoverIdx(null); }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label={`Evolução anual de ${activeMeta.label} de ${symbol}`}
      >
        {[rawMax, rawMin < 0 ? 0 : rawMax * 0.5, rawMin].map((val, idx) => {
          const y = toY(val);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke={val === 0 ? 'var(--border-strong)' : 'var(--chart-grid)'}
                strokeDasharray={val === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="9.5"
                fill="var(--text-subtle)"
                fontFamily="var(--font-mono)"
              >
                {activeMeta.shortFmt(val)}
              </text>
            </g>
          );
        })}

        {history.map((row, idx) => {
          const val = row[metric];
          const isNum = typeof val === 'number' && Number.isFinite(val);
          const isNeg = isNum && val < 0;
          const valY = isNum ? toY(val) : zeroY;
          const barTop = isNeg ? zeroY : valY;
          const barH = isNum ? Math.max(4, Math.abs(valY - zeroY)) : 3;
          const cx = padL + slotW * idx + slotW / 2;
          const isHovered = hoverIdx === idx;
          const dimmed = hoverIdx != null && !isHovered;
          const fillColor = isNeg ? 'var(--negative-bright)' : 'var(--positive-bright)';
          return (
            <g
              key={row.year}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect x={cx - slotW / 2} y={padT} width={slotW} height={plotH + 20} fill="transparent" />
              <rect
                x={cx - barW / 2}
                y={barTop}
                width={barW}
                height={barH}
                rx="5"
                fill={fillColor}
                opacity={!isNum ? 0.2 : dimmed ? 0.4 : 0.92}
              />
              <text
                x={cx}
                y={isNeg ? Math.min(H - 22, barTop + barH + 12) : Math.max(12, barTop - 6)}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill={isNeg ? 'var(--negative)' : 'var(--text-secondary)'}
                fontFamily="var(--font-mono)"
              >
                {isNum ? activeMeta.shortFmt(val) : '—'}
              </text>
              <text
                x={cx}
                y={H - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                fontFamily="var(--font-mono)"
              >
                {row.year}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}
