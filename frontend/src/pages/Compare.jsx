import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TrophyIcon, XIcon, TrendingUpIcon, BuildingIcon, PrinterIcon } from '../components/Icons';
import ViabilityBadge from '../components/ViabilityBadge';
import RadarChart from '../components/RadarChart';
import StockLogo from '../components/StockLogo';
import PageHeader from '../components/ui/PageHeader';
import { showToast } from '../components/Toast';
import { apiFetch } from '../api';
import { sanitizeTicker } from '../utils/security';
import { fmtNum, fmtMoney, formatChartAxisDate, formatChartFullDate } from '../utils/format';

const LINE_COLORS = ['var(--chart-1)', 'var(--chart-4)', 'var(--chart-3)', 'var(--chart-5)', 'var(--negative)'];
const COMPARE_RANGES = [
  { key: '1d', label: '1D' },
  { key: '5d', label: '5D' },
  { key: '1mo', label: '1M' },
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1y', label: '1A' },
  { key: '5y', label: '5A' },
];

const fmt = fmtNum;

const METRICS = [
  { group: 'Mercado', label: 'Cotação Atual', get: (s) => s.price, format: (v) => (v != null ? `R$ ${fmt(v)}` : '—'), best: null },
  { group: 'Mercado', label: 'Variação Dia', get: (s) => s.change, format: (v) => (v != null ? `${v >= 0 ? '+' : ''}${fmt(v, 2, '%')}` : '—'), best: 'max' },
  { group: 'Valuation', label: 'P/L (menor positivo)', get: (s) => (s.valuation?.pl > 0 ? s.valuation.pl : null), format: (v) => fmt(v), best: 'min' },
  { group: 'Valuation', label: 'P/VP (menor positivo)', get: (s) => (s.valuation?.pvp > 0 ? s.valuation.pvp : null), format: (v) => fmt(v), best: 'min' },
  { group: 'Valuation', label: 'Dividend Yield (12m)', get: (s) => s.valuation?.dividendYield, format: (v) => fmt(v, 2, '%'), best: 'max' },
  { group: 'Valuation', label: 'EV / EBITDA', get: (s) => (s.valuation?.evEbitda > 0 ? s.valuation.evEbitda : null), format: (v) => fmt(v), best: 'min' },
  { group: 'Rentabilidade', label: 'ROE', get: (s) => s.rentabilidade?.roe, format: (v) => fmt(v, 2, '%'), best: 'max' },
  { group: 'Rentabilidade', label: 'ROIC', get: (s) => s.rentabilidade?.roic, format: (v) => fmt(v, 2, '%'), best: 'max' },
  { group: 'Rentabilidade', label: 'Margem Líquida', get: (s) => s.rentabilidade?.margemLiquida, format: (v) => fmt(v, 2, '%'), best: 'max' },
  { group: 'Crescimento', label: 'Crescimento de Receita', get: (s) => s.crescimento?.receita, format: (v) => (v != null ? `${v >= 0 ? '+' : ''}${fmt(v, 1, '%')}` : '—'), best: 'max' },
  { group: 'Crescimento', label: 'Crescimento de Lucro', get: (s) => s.crescimento?.lucro, format: (v) => (v != null ? `${v >= 0 ? '+' : ''}${fmt(v, 1, '%')}` : '—'), best: 'max' },
  { group: 'Endividamento', label: 'Dívida Líquida (R$)', get: (s) => s.endividamento?.dividaLiquida, format: (v) => fmtMoney(v), best: 'min' },
  { group: 'Endividamento', label: 'Dív. Líquida / EBITDA', get: (s) => s.endividamento?.dividaLiquidaEbitda, format: (v) => fmt(v), best: 'min' },
  { group: 'Preço Justo', label: 'Valor Intrínseco (Graham)', get: (s) => s.fairValue?.grahamPrice, format: (v) => (v != null ? `R$ ${fmt(v)}` : '—'), best: null },
  { group: 'Preço Justo', label: 'Margem Graham (%)', get: (s) => s.fairValue?.grahamUpside, format: (v) => (v != null ? `${v >= 0 ? '+' : ''}${fmt(v, 1, '%')}` : '—'), best: 'max' },
  { group: 'Saúde', label: 'Score Fundamentalista', get: (s) => s.viability?.score, format: (v) => (v != null ? `${v}/100` : '—'), best: 'max' },
];

function formatDateBr(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function MultiHistoryChart({ tickers }) {
  const [range, setRange] = React.useState('3mo');
  const [series, setSeries] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [hoverIdx, setHoverIdx] = React.useState(null);
  const [focusSym, setFocusSym] = React.useState(null);

  React.useEffect(() => {
    if (tickers.length === 0) return;
    const controller = new AbortController();
    setLoading(true);
    setHoverIdx(null);
    Promise.all(
      tickers.map((t) =>
        apiFetch(`/api/indicators/${encodeURIComponent(t)}/history?range=${range}`, { signal: controller.signal })
          .catch(() => ({ symbol: t, points: [], source: 'unavailable' }))
      )
    ).then((res) => {
      if (controller.signal.aborted) return;
      setSeries(res.filter((s) => s.points && s.points.length > 1));
      setLoading(false);
    });
    return () => controller.abort();
  }, [tickers, range]);

  const W = 760;
  const H = 248;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const normalized = series.map((s, idx) => {
    const first = s.points[0].close || 1;
    const pts = s.points.map((p) => ({
      date: p.date,
      pct: ((p.close - first) / first) * 100,
    }));
    return {
      symbol: s.symbol,
      color: LINE_COLORS[idx % LINE_COLORS.length],
      pts,
      finalPct: pts[pts.length - 1].pct,
    };
  });

  const maxLen = normalized.reduce((m, s) => Math.max(m, s.pts.length), 0);
  const allPcts = normalized.flatMap((s) => s.pts.map((p) => p.pct));
  const rawMin = allPcts.length ? Math.min(0, ...allPcts) : -5;
  const rawMax = allPcts.length ? Math.max(0, ...allPcts) : 5;
  const rawSpan = rawMax - rawMin || 1;
  const minPct = rawMin - rawSpan * 0.08;
  const maxPct = rawMax + rawSpan * 0.08;
  const span = maxPct - minPct || 1;
  const zeroY = padT + plotH - ((0 - minPct) / span) * plotH;

  const updatePointer = (clientX, target) => {
    if (maxLen < 2) return;
    const rect = target.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const ratio = Math.min(1, Math.max(0, (relX - padL) / plotW));
    setHoverIdx(Math.round(ratio * (maxLen - 1)));
  };

  const handleKeyDown = (e) => {
    if (maxLen < 2) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((i) => (i == null ? 0 : Math.min(maxLen - 1, i + 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((i) => (i == null ? maxLen - 1 : Math.max(0, i - 1)));
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
    }
  };

  const hoverX = hoverIdx != null && maxLen > 1 ? padL + (hoverIdx / (maxLen - 1)) * plotW : null;
  const tipLeftPct = hoverX != null ? (hoverX / W) * 100 : 0;
  const tipPlaceLeft = tipLeftPct > 62;
  const refSeries = normalized.find((s) => s.pts.length === maxLen) || normalized[0];
  const hoverDate = hoverIdx != null && refSeries?.pts[hoverIdx]?.date ? formatChartFullDate(refSeries.pts[hoverIdx].date, range) : '';

  return (
    <div className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: 'var(--brand)', display: 'flex' }}><TrendingUpIcon size={17} /></span>
            Evolução Histórica Comparada (Retorno % Acumulado)
          </h3>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
            Passe o mouse ou clique em um ticker da legenda para destacar sua curva de retorno.
          </div>
        </div>
        <div className="segmented-tabs" role="group" aria-label="Período da comparação">
          {COMPARE_RANGES.map((r) => (
            <button key={r.key} type="button" onClick={() => setRange(r.key)} className={`segmented-tab mono ${range === r.key ? 'active' : ''}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 220 }} />
      ) : normalized.length === 0 ? (
        <div style={{ padding: '1.75rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-strong)' }}>
          Nenhum dos ativos selecionados possui série histórica carregada para este período no momento.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            {normalized.map((s) => {
              const active = focusSym === s.symbol;
              const dimmed = focusSym && !active;
              return (
                <button
                  key={s.symbol}
                  type="button"
                  onMouseEnter={() => setFocusSym(s.symbol)}
                  onMouseLeave={() => setFocusSym(null)}
                  onClick={() => setFocusSym((prev) => (prev === s.symbol ? null : s.symbol))}
                  className="chip-btn"
                  style={{
                    padding: '0.28rem 0.65rem',
                    fontSize: '0.78rem',
                    opacity: dimmed ? 0.45 : 1,
                    borderColor: active ? s.color : 'var(--border-subtle)',
                    background: active ? 'var(--bg-surface-elevated)' : 'var(--bg-surface-subtle)',
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color }} />
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{s.symbol}</span>
                  <span className="num" style={{ fontWeight: 700, color: s.finalPct >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                    {s.finalPct >= 0 ? '+' : ''}{s.finalPct.toFixed(1).replace('.', ',')}%
                  </span>
                </button>
              );
            })}
          </div>
          <div
            className="chart-stage"
            style={{ outline: 'none' }}
            tabIndex={0}
            onKeyDown={handleKeyDown}
            onBlur={() => setHoverIdx(null)}
          >
            {hoverIdx != null && (
              <div
                className="chart-tooltip-float"
                style={
                  tipPlaceLeft
                    ? { right: `calc(${100 - tipLeftPct}% + 12px)` }
                    : { left: `calc(${tipLeftPct}% + 12px)` }
                }
                aria-hidden="true"
              >
                {hoverDate && <div className="chart-tooltip-date">{hoverDate}</div>}
                {[...normalized]
                  .map((s) => ({ s, pt: s.pts[Math.min(hoverIdx, s.pts.length - 1)] }))
                  .filter((x) => Boolean(x.pt))
                  .sort((a, b) => b.pt.pct - a.pt.pct)
                  .map(({ s, pt }) => (
                    <div key={s.symbol} className="chart-tooltip-row">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 7, height: 7, borderRadius: 2, background: s.color }} />
                        <span className="mono" style={{ fontWeight: 700 }}>{s.symbol}</span>
                      </span>
                      <strong className="mono" style={{ color: pt.pct >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                        {pt.pct >= 0 ? '+' : ''}{pt.pct.toFixed(2).replace('.', ',')}%
                      </strong>
                    </div>
                  ))}
              </div>
            )}
            <svg
              viewBox={`0 0 ${W} ${H}`}
              style={{ width: '100%', height: 'auto', display: 'block', cursor: 'crosshair', touchAction: 'pan-y' }}
              role="img"
              aria-label="Gráfico comparativo de retorno acumulado"
              onMouseMove={(e) => updatePointer(e.clientX, e.currentTarget)}
              onMouseLeave={() => setHoverIdx(null)}
              onTouchStart={(e) => { if (e.touches[0]) updatePointer(e.touches[0].clientX, e.currentTarget); }}
              onTouchMove={(e) => { if (e.touches[0]) updatePointer(e.touches[0].clientX, e.currentTarget); }}
            >
              {[rawMax, 0, rawMin].map((val, i) => {
                const y = padT + plotH - ((val - minPct) / span) * plotH;
                return (
                  <g key={i}>
                    <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--chart-grid)" strokeDasharray={val === 0 ? '5 4' : '3 3'} />
                    <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                      {val >= 0 ? '+' : ''}{val.toFixed(0)}%
                    </text>
                  </g>
                );
              })}
              <line x1={padL} x2={W - padR} y1={zeroY} y2={zeroY} stroke="var(--border-strong)" strokeWidth="1" opacity="0.65" />

              {refSeries?.pts.length > 1 && (
                <>
                  <text x={padL} y={H - 8} fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                    {formatChartAxisDate(refSeries.pts[0].date, range)}
                  </text>
                  {refSeries.pts.length >= 4 && (
                    <text x={padL + plotW * 0.5} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                      {formatChartAxisDate(refSeries.pts[Math.floor(refSeries.pts.length / 2)].date, range)}
                    </text>
                  )}
                  <text x={W - padR} y={H - 8} textAnchor="end" fontSize="10" fill="var(--text-subtle)" fontFamily="var(--font-mono)">
                    {formatChartAxisDate(refSeries.pts[refSeries.pts.length - 1].date, range)}
                  </text>
                </>
              )}

              {normalized.map((s) => {
                const active = focusSym === s.symbol;
                const dimmed = focusSym && !active;
                const path = s.pts
                  .map((p, idx) => {
                    const x = padL + (idx / Math.max(1, s.pts.length - 1)) * plotW;
                    const y = padT + plotH - ((p.pct - minPct) / span) * plotH;
                    return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ');
                return (
                  <path
                    key={s.symbol}
                    d={path}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={active ? '3' : '2.1'}
                    opacity={dimmed ? 0.25 : 1}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                );
              })}

              {hoverX != null && (
                <g style={{ pointerEvents: 'none' }}>
                  <line x1={hoverX} x2={hoverX} y1={padT} y2={padT + plotH} stroke="var(--text-subtle)" strokeDasharray="3 3" opacity="0.7" />
                  {normalized.map((s) => {
                    const idx = Math.min(hoverIdx, s.pts.length - 1);
                    const pt = s.pts[idx];
                    if (!pt) return null;
                    const cx = padL + (idx / Math.max(1, s.pts.length - 1)) * plotW;
                    const cy = padT + plotH - ((pt.pct - minPct) / span) * plotH;
                    return <circle key={`dot-${s.symbol}`} cx={cx} cy={cy} r="4.2" fill={s.color} stroke="var(--bg-surface)" strokeWidth="1.8" />;
                  })}
                </g>
              )}
            </svg>
          </div>
        </>
      )}
    </div>
  );
}

function buildInterpretation(stocks) {
  if (stocks.length < 2) return [];
  const notes = [];

  const withPl = stocks.filter((s) => s.valuation?.pl > 0).sort((a, b) => a.valuation.pl - b.valuation.pl);
  if (withPl.length >= 2) {
    notes.push(`Menor P/L positivo: ${withPl[0].symbol} (${fmt(withPl[0].valuation.pl)}x), indicando múltiplo de lucro mais descontado frente a ${withPl[withPl.length - 1].symbol} (${fmt(withPl[withPl.length - 1].valuation.pl)}x).`);
  }

  const withRoe = stocks.filter((s) => typeof s.rentabilidade?.roe === 'number').sort((a, b) => b.rentabilidade.roe - a.rentabilidade.roe);
  if (withRoe.length >= 2) {
    notes.push(`Maior rentabilidade sobre patrimônio (ROE): ${withRoe[0].symbol} (${fmt(withRoe[0].rentabilidade.roe, 1, '%')}).`);
  }

  const withDy = stocks.filter((s) => typeof s.valuation?.dividendYield === 'number').sort((a, b) => b.valuation.dividendYield - a.valuation.dividendYield);
  if (withDy.length >= 2 && withDy[0].valuation.dividendYield > 0) {
    notes.push(`Maior Dividend Yield (12m): ${withDy[0].symbol} (${fmt(withDy[0].valuation.dividendYield, 2, '%')}).`);
  }

  const withDebt = stocks.filter((s) => typeof s.endividamento?.dividaLiquidaEbitda === 'number').sort((a, b) => a.endividamento.dividaLiquidaEbitda - b.endividamento.dividaLiquidaEbitda);
  if (withDebt.length >= 2) {
    notes.push(`Menor alavancagem operacional (Dív. Líq./EBITDA): ${withDebt[0].symbol} (${fmt(withDebt[0].endividamento.dividaLiquidaEbitda)}x).`);
  }

  const withGrowth = stocks.filter((s) => typeof s.crescimento?.receita === 'number').sort((a, b) => b.crescimento.receita - a.crescimento.receita);
  if (withGrowth.length >= 2) {
    notes.push(`Maior crescimento de receita reportado: ${withGrowth[0].symbol} (${withGrowth[0].crescimento.receita >= 0 ? '+' : ''}${fmt(withGrowth[0].crescimento.receita, 1, '%')}).`);
  }

  return notes;
}

function Compare() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTickers = (searchParams.get('tickers') || 'PETR4,VALE3,ITUB4')
    .split(',')
    .map(sanitizeTicker)
    .filter(Boolean)
    .slice(0, 5);

  const [tickers, setTickers] = React.useState(initialTickers);
  const [available, setAvailable] = React.useState([]);
  const [newTicker, setNewTicker] = React.useState('');
  const [dataList, setDataList] = React.useState([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    apiFetch('/api/indicators')
      .then((j) => setAvailable((j.stocks || []).map((s) => s.symbol).sort()))
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    setSearchParams({ tickers: tickers.join(',') }, { replace: true });
    if (tickers.length === 0) {
      setDataList([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    Promise.all(
      tickers.map((t) =>
        apiFetch(`/api/indicators/${encodeURIComponent(t)}`, { signal: controller.signal }).catch(() => null)
      )
    ).then((results) => {
      if (controller.signal.aborted) return;
      setDataList(results.filter(Boolean));
      setLoading(false);
    });
    return () => controller.abort();
  }, [tickers, setSearchParams]);

  const addTicker = (e) => {
    e.preventDefault();
    const t = sanitizeTicker(newTicker);
    if (!t) {
      showToast('Ticker inválido (ex: BBAS3, WEGE3).', 'error');
      return;
    }
    if (tickers.includes(t) || tickers.length >= 5) return;
    setTickers([...tickers, t]);
    setNewTicker('');
  };

  const removeTicker = (t) => setTickers(tickers.filter((x) => x !== t));

  const loadSectorPeers = async () => {
    const anchor = tickers[0];
    if (!anchor) return;
    try {
      const res = await apiFetch(`/api/intelligence/sector-peers/${encodeURIComponent(anchor)}`);
      const peerSymbols = (res.peers || []).map((p) => p.symbol).slice(0, 4);
      if (peerSymbols.length === 0) {
        showToast(`Nenhum par do mesmo setor encontrado para ${anchor}.`, 'info');
        return;
      }
      setTickers([anchor, ...peerSymbols].slice(0, 5));
      showToast(`Comparando ${anchor} com pares do setor ${res.sector}!`, 'success');
    } catch {
      showToast('Não foi possível carregar pares do setor.', 'error');
    }
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => {
      showToast('Link da comparação copiado!', 'success');
    });
  };

  const interpretations = buildInterpretation(dataList);

  return (
    <div>
      <PageHeader
        eyebrow="Análise Comparativa"
        title="Comparador de Ativos"
        subtitle="Coloque até 5 ativos lado a lado para comparar múltiplos, rentabilidade, dívida e retorno histórico."
        actions={(
          <>
            {tickers[0] && (
              <button type="button" className="btn btn-primary btn-sm" onClick={loadSectorPeers}>
                <BuildingIcon size={14} /> Pares de {tickers[0]}
              </button>
            )}
            {tickers.length > 0 && (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={copyLink}>
                  Copiar link
                </button>
                <button type="button" className="icon-btn" onClick={() => window.print()} aria-label="Imprimir ou salvar PDF" title="Imprimir ou salvar PDF">
                  <PrinterIcon size={14} />
                </button>
              </>
            )}
          </>
        )}
      />

      {/* Selector Bar */}
      <div className="card" style={styles.selectorBar}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', flex: '1 1 280px' }}>
          <div style={styles.chipsWrap}>
            {tickers.map((t, idx) => {
              const chipColor = LINE_COLORS[idx % LINE_COLORS.length];
              return (
                <span
                  key={t}
                  className="pill pill-neutral mono"
                  style={{
                    padding: '0.3rem 0.65rem',
                    fontSize: '0.8rem',
                    gap: '0.4rem',
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: chipColor, display: 'inline-block', flexShrink: 0 }} aria-hidden="true" />
                  <span>{t}</span>
                  <button
                    type="button"
                    onClick={() => removeTicker(t)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: 0 }}
                    title={`Remover ${t}`}
                    aria-label={`Remover ${t} da comparação`}
                  >
                    <XIcon size={13} />
                  </button>
                </span>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-subtle)' }}>Duelos prontos:</span>
            {[
              { label: 'Bancos', list: ['ITUB4', 'BBAS3', 'BBDC4', 'SANB11'] },
              { label: 'Commodities', list: ['PETR4', 'VALE3', 'PRIO3', 'SUZB3'] },
              { label: 'Elétricas', list: ['ELET3', 'EGIE3', 'TAEE11', 'CPLE6'] },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="chip-btn"
                style={{ padding: '0.18rem 0.52rem', fontSize: '0.7rem' }}
                onClick={() => setTickers(preset.list)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {tickers.length < 5 && (
          <form onSubmit={addTicker} style={styles.addForm}>
            <select
              value=""
              aria-label="Selecionar ativo para adicionar à comparação"
              onChange={(e) => {
                const v = e.target.value;
                if (v && !tickers.includes(v)) setTickers([...tickers, v]);
              }}
              className="field-input"
              style={{ flex: '1 1 150px', minWidth: 145 }}
            >
              <option value="">+ Escolher ação...</option>
              {available
                .filter((sym) => !tickers.includes(sym))
                .map((sym) => (
                  <option key={sym} value={sym}>{sym}</option>
                ))}
            </select>
            <input
              type="text"
              value={newTicker}
              aria-label="Digitar ticker para adicionar à comparação"
              onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
              placeholder="Ou digite ticker..."
              className="field-input mono"
              style={{ flex: '1 1 130px', minWidth: 120 }}
            />
            <button type="submit" className="btn btn-primary">Adicionar</button>
          </form>
        )}
      </div>

      {/* Normalized Historical Evolution */}
      {!loading && tickers.length >= 1 && <MultiHistoryChart tickers={tickers} />}

      {/* Radar Fundamentalista */}
      {!loading && dataList.length >= 2 && <RadarChart stocks={dataList.slice(0, 4)} />}

      {/* Data-driven Interpretation */}
      {!loading && interpretations.length > 0 && (
        <div className="card" style={{ padding: '1.15rem 1.35rem', marginBottom: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Resumo Comparativo
          </h3>
          <p style={{ margin: '0 0 0.65rem 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Síntese automática calculada exclusivamente a partir dos indicadores disponíveis.
          </p>
          <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {interpretations.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Comparison Matrix */}
      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 38, width: '100%' }} />)}
          </div>
        ) : dataList.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Adicione ativos acima para começar a comparação.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: '700px' }}>
              <thead>
                <tr>
                  <th className="sticky-col compare-sticky-col" style={{ width: '220px' }}>Indicador</th>
                  {dataList.map((s) => (
                    <th key={s.symbol} style={{ textAlign: 'center', padding: '1rem 0.75rem' }}>
                      <Link
                        to={`/acoes/${s.symbol}`}
                        style={{ ...styles.stockHeaderCell, textDecoration: 'none' }}
                        title={`Abrir análise completa de ${s.symbol}`}
                      >
                        <StockLogo src={s.logo} symbol={s.symbol} size={38} radius={9} />
                        <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>{s.symbol}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500, textTransform: 'none' }}>{s.sector}</div>
                        <div style={{ marginTop: 4 }}>
                          <ViabilityBadge viability={s.viability} />
                        </div>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {METRICS.map((m) => {
                  const rawValues = dataList.map((s) => m.get(s));
                  const validNums = rawValues.filter((v) => typeof v === 'number' && !isNaN(v));
                  let bestVal = null;
                  if (m.best === 'max' && validNums.length > 1) bestVal = Math.max(...validNums);
                  if (m.best === 'min' && validNums.length > 1) bestVal = Math.min(...validNums);

                  return (
                    <tr key={m.label}>
                      <td className="sticky-col compare-sticky-col" style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                        <div style={{ fontSize: '0.64rem', textTransform: 'uppercase', color: 'var(--text-subtle)', fontWeight: 700 }}>
                          {m.group}
                        </div>
                        {m.label}
                      </td>
                      {dataList.map((s, idx) => {
                        const val = rawValues[idx];
                        const isBest = bestVal !== null && val === bestVal;
                        return (
                          <td
                            key={s.symbol}
                            className="num"
                            style={{
                              textAlign: 'center',
                              background: isBest ? 'var(--positive-soft)' : 'transparent',
                              color: val == null ? 'var(--text-subtle)' : isBest ? 'var(--positive)' : 'var(--text-primary)',
                              fontWeight: isBest ? 800 : 600,
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              {m.format(val)}
                              {isBest && <TrophyIcon size={13} />}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  title: {
    margin: '0 0 0.25rem 0',
    fontSize: '1.45rem',
    fontWeight: 800,
    color: 'var(--text-primary)',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    letterSpacing: '-0.02em',
  },
  subtitle: { margin: '0 0 1rem 0', fontSize: '0.88rem', color: 'var(--text-muted)' },
  selectorBar: {
    padding: '0.95rem 1.15rem',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.85rem',
    marginBottom: '1.25rem',
  },
  chipsWrap: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' },
  addForm: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' },
  stockHeaderCell: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', cursor: 'pointer' },
};

export default Compare;
