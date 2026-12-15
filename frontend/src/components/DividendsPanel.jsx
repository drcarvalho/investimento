import React from 'react';
import { apiFetch } from '../api';
import { BarChartIcon } from './Icons';
import { fmtNum, formatDateBr } from '../utils/format';

function humanDivSource(src) {
  if (!src) return 'Fonte oficial';
  if (src === 'brapi-live') return 'B3 / Brapi';
  if (src.startsWith('CVM')) return src;
  return src;
}

function DividendsPanel({ symbol }) {
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [typeFilter, setTypeFilter] = React.useState('all'); // 'all' | 'div' | 'jcp'
  const [hoverIdx, setHoverIdx] = React.useState(null);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setHoverIdx(null);
    apiFetch(`/api/assets/${encodeURIComponent(symbol)}/dividends`, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setData(null);
        setLoading(false);
      });
    return () => controller.abort();
  }, [symbol]);

  if (loading) {
    return (
      <div className="card" style={{ padding: '1.35rem' }}>
        <div className="skeleton" style={{ height: 210, width: '100%' }} />
      </div>
    );
  }

  const rows = data?.dividends || [];
  const byYear = data?.byYear || [];

  const filteredRows = rows.filter((r) => {
    const t = String(r.type || '').toUpperCase();
    if (typeFilter === 'jcp') return t.includes('JCP');
    if (typeFilter === 'div') return !t.includes('JCP');
    return true;
  });

  if (rows.length === 0) {
    return (
      <div className="card" style={{ padding: '2.25rem 1.5rem', textAlign: 'center' }}>
        <h3 style={{ margin: '0 0 0.45rem 0', fontSize: '1rem', color: 'var(--text-primary)' }}>
          Histórico de proventos ainda não disponível para {symbol}
        </h3>
        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: 520, marginInline: 'auto', lineHeight: 1.55 }}>
          Exibimos apenas pagamentos oficiais confirmados, sem estimativas artificiais. Atualmente, os proventos detalhados estão ativos no plano gratuito para <strong>PETR4, VALE3, ITUB4 e MGLU3</strong>.
        </p>
      </div>
    );
  }

  const maxYearTotal = Math.max(...byYear.map((y) => y.total), 0.01);
  const W = 720;
  const H = 205;
  const padL = 56;
  const padR = 16;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const yTicks = [maxYearTotal, maxYearTotal * 0.5, 0];
  const barSlot = plotW / Math.max(byYear.length, 1);
  const barW = Math.min(46, Math.max(16, barSlot * 0.55));
  const activeYear = hoverIdx != null && byYear[hoverIdx] ? byYear[hoverIdx] : null;
  const prevYear = hoverIdx != null && hoverIdx > 0 ? byYear[hoverIdx - 1] : null;
  const yoyPct =
    activeYear && prevYear && prevYear.total > 0
      ? ((activeYear.total - prevYear.total) / prevYear.total) * 100
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Summary + Annual SVG Bar Chart */}
      <div className="card" style={{ padding: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
              <span style={{ color: 'var(--positive)', display: 'flex' }}><BarChartIcon size={18} /></span>
              Proventos Pagos por Ano ({symbol})
            </h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
              Soma anual por ação baseada em pagamentos oficiais registrados.
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {activeYear && (
              <span className="pill pill-neutral num" style={{ fontSize: '0.75rem' }}>
                {activeYear.year}: R$ {fmtNum(activeYear.total)}/ação
                {yoyPct != null && (
                  <span style={{ color: yoyPct >= 0 ? 'var(--positive)' : 'var(--negative)', marginLeft: 4 }}>
                    ({yoyPct >= 0 ? '+' : ''}{fmtNum(yoyPct, 1, '%')})
                  </span>
                )}
              </span>
            )}
            {data.total12m != null && (
              <span className="pill pill-pos num" style={{ fontSize: '0.8rem', padding: '0.28rem 0.7rem' }}>
                Últimos 12m: R$ {fmtNum(data.total12m)} / ação
              </span>
            )}
          </div>
        </div>

        {byYear.length > 0 && (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: '100%', height: 'auto', display: 'block' }}
            role="img"
            aria-label={`Gráfico de dividendos pagos por ano de ${symbol}`}
          >
            <defs>
              <linearGradient id={`div-bar-${symbol}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--positive-bright)" stopOpacity="0.95" />
                <stop offset="100%" stopColor="var(--positive-bright)" stopOpacity="0.55" />
              </linearGradient>
            </defs>
            {yTicks.map((val, idx) => {
              const y = padT + plotH - (val / maxYearTotal) * plotH;
              return (
                <g key={idx}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--chart-grid)"
                    strokeDasharray={val === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--text-subtle)"
                    fontFamily="var(--font-mono)"
                  >
                    R$ {fmtNum(val)}
                  </text>
                </g>
              );
            })}

            {byYear.map((item, idx) => {
              const barH = Math.max(4, (item.total / maxYearTotal) * plotH);
              const cx = padL + barSlot * idx + barSlot / 2;
              const x = cx - barW / 2;
              const y = padT + plotH - barH;
              const isHovered = hoverIdx === idx;
              const dimmed = hoverIdx != null && !isHovered;
              return (
                <g
                  key={item.year}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  <rect x={cx - barSlot / 2} y={padT} width={barSlot} height={plotH + 20} fill="transparent" />
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx="5"
                    fill={`url(#div-bar-${symbol})`}
                    opacity={dimmed ? 0.4 : 1}
                    stroke={isHovered ? 'var(--positive)' : 'none'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={cx}
                    y={Math.max(12, y - 6)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={isHovered ? 'var(--positive)' : 'var(--text-secondary)'}
                    fontFamily="var(--font-mono)"
                  >
                    {fmtNum(item.total)}
                  </text>
                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontFamily="var(--font-mono)"
                  >
                    {item.year}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Table of payments */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <span className="card-header-title">
            Histórico Detalhado de Proventos ({filteredRows.length} registros)
          </span>
          <div className="segmented-tabs" role="group" aria-label="Filtrar tipo de provento">
            {[
              { key: 'all', label: 'Todos' },
              { key: 'div', label: 'Dividendos' },
              { key: 'jcp', label: 'JCP' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                className={`segmented-tab ${typeFilter === t.key ? 'active' : ''}`}
                onClick={() => setTypeFilter(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: 360 }}>
          <table className="data-table compact">
            <thead>
              <tr>
                <th>Data de Pagamento</th>
                <th>Tipo</th>
                <th style={{ textAlign: 'right' }}>Valor por Ação</th>
                <th>Fonte</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r, idx) => (
                <tr key={`${r.pay_date}-${r.type}-${idx}`}>
                  <td className="mono">{formatDateBr(r.pay_date)}</td>
                  <td>
                    <span className={`pill ${String(r.type || '').includes('JCP') ? 'pill-brand' : 'pill-pos'}`}>
                      {r.type}
                    </span>
                  </td>
                  <td className="num" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--positive)' }}>
                    R$ {Number(r.amount).toFixed(4).replace('.', ',')}
                  </td>
                  <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{humanDivSource(r.source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default DividendsPanel;
