import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChartIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
  RefreshIcon,
  WalletIcon,
  XIcon,
} from '../components/Icons';
import StockLogo from '../components/StockLogo';
import PageHeader from '../components/ui/PageHeader';
import { ErrorBanner } from '../components/ui/StateBlocks';
import CsvImportPanel from '../components/CsvImportPanel';
import DataFreshness from '../components/DataFreshness';
import PortfolioDividendCalendar from '../components/PortfolioDividendCalendar';
import PortfolioRebalancePanel from '../components/PortfolioRebalancePanel';
import PortfolioEvolutionChart from '../components/PortfolioEvolutionChart';
import { showToast } from '../components/Toast';
import { apiFetch } from '../api';
import { escapeCsvCell, sanitizeTicker } from '../utils/security';
import { fmtBrl, fmtPct } from '../utils/format';

const SECTOR_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-4)', 'var(--chart-3)', 'var(--text-subtle)', 'var(--negative)', 'var(--chart-5)'];

function SectorDonut({ sectors = [], hoveredSector, onHoverSector }) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;
  const activeSector = sectors.find((s) => s.sector === hoveredSector);

  return (
    <div style={{ position: 'relative', width: 152, height: 152, flexShrink: 0 }}>
      <svg width="152" height="152" viewBox="0 0 152 152" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx="76" cy="76" r={radius} fill="none" stroke="var(--border-subtle)" strokeWidth="18" />
        {sectors.map((s, idx) => {
          const pct = Math.max(0, Math.min(100, s.pct));
          const dashLen = (pct / 100) * circumference;
          const dashOffset = -(cumulativePct / 100) * circumference;
          cumulativePct += pct;
          const isHovered = hoveredSector === s.sector;
          const dimmed = hoveredSector && !isHovered;
          return (
            <circle
              key={s.sector}
              cx="76"
              cy="76"
              r={radius}
              fill="none"
              stroke={SECTOR_COLORS[idx % SECTOR_COLORS.length]}
              strokeWidth={isHovered ? '22' : '18'}
              strokeDasharray={`${Math.max(0, dashLen - 1.5)} ${circumference}`}
              strokeDashoffset={dashOffset}
              opacity={dimmed ? 0.35 : 1}
              style={{ cursor: 'pointer', transition: 'opacity 0.15s ease, stroke-width 0.15s ease' }}
              onMouseEnter={() => onHoverSector?.(s.sector)}
              onMouseLeave={() => onHoverSector?.(null)}
            />
          );
        })}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          pointerEvents: 'none',
          padding: '0 16px',
        }}
      >
        {activeSector ? (
          <>
            <span className="num" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
              {activeSector.pct.toFixed(1).replace('.', ',')}%
            </span>
            <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
              {activeSector.sector}
            </span>
          </>
        ) : (
          <>
            <span className="num" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
              {sectors.length}
            </span>
            <span style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {sectors.length === 1 ? 'Setor' : 'Setores'}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function Portfolio({ embedded = false, section = 'resumo', onSectionChange = null }) {
  const navigate = useNavigate();
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);

  // Add form state (supports BUY, SELL, DIVIDEND)
  const [txType, setTxType] = React.useState('BUY');
  const [symbol, setSymbol] = React.useState('');
  const [quantity, setQuantity] = React.useState('');
  const [avgPrice, setAvgPrice] = React.useState('');
  const [txDate, setTxDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = React.useState(false);
  const [transactions, setTransactions] = React.useState([]);
  const [historyOpen, setHistoryOpen] = React.useState(false);

  // Inline edit & safe delete confirmation state
  const [editingId, setEditingId] = React.useState(null);
  const [editQty, setEditQty] = React.useState('');
  const [editAvg, setEditAvg] = React.useState('');
  const [confirmDeleteId, setConfirmDeleteId] = React.useState(null);

  // UX controls: privacy mode, search, type filter & sorting
  const [hideValues, setHideValues] = React.useState(() => {
    try {
      return localStorage.getItem('investanalytics_hide_values') === '1';
    } catch {
      return false;
    }
  });
  const [searchTerm, setSearchTerm] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('value_desc');
  const [selicRate, setSelicRate] = React.useState(null);
  const [importOpen, setImportOpen] = React.useState(false);
  const [rebalanceOpen, setRebalanceOpen] = React.useState(false);
  const [txFormOpen, setTxFormOpen] = React.useState(false);
  const [toolsOpen, setToolsOpen] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState([]);
  const [acOpen, setAcOpen] = React.useState(false);
  const [selectedQuote, setSelectedQuote] = React.useState(null);
  const [hoveredSector, setHoveredSector] = React.useState(null);
  // Mini-resumo flutuante (mobile): visível só quando a faixa de KPIs sai
  // da tela. IntersectionObserver + classe, sem listener de scroll.
  const [miniVisible, setMiniVisible] = React.useState(false);
  const kpiRef = React.useRef(null);
  React.useEffect(() => {
    if (section === 'movimentacoes') {
      setHistoryOpen(true);
      const isMobile = window.matchMedia('(max-width: 768px)').matches;
      if (!isMobile) setTxFormOpen(true);
    }
  }, [section]);
  const goMovimentacoes = (open) => {
    if (onSectionChange && section !== 'movimentacoes') onSectionChange('movimentacoes');
    open();
  };
  const openMovPanel = (setter, isOpen) => {
    if (section !== 'movimentacoes') {
      if (onSectionChange) onSectionChange('movimentacoes');
      setter(true);
    } else {
      setter(!isOpen);
    }
  };
  const qtyInputRef = React.useRef(null);
  const toolsRef = React.useRef(null);
  const acRef = React.useRef(null);

  React.useEffect(() => {
    const onPointerDown = (e) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target)) setToolsOpen(false);
      if (acRef.current && !acRef.current.contains(e.target)) setAcOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setToolsOpen(false);
        setAcOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  React.useEffect(() => {
    const q = symbol.trim();
    if (!acOpen || q.length < 2) {
      setSuggestions([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiFetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((res) => setSuggestions((res?.results || []).slice(0, 6)))
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [symbol, acOpen]);

  const pickTickerSuggestion = React.useCallback((sym, price) => {
    setSymbol(sym);
    setAcOpen(false);
    setSuggestions([]);
    if (typeof price === 'number' && price > 0) {
      setSelectedQuote({ symbol: sym, price });
      setAvgPrice((prev) => (prev ? prev : price.toFixed(2)));
    } else {
      setSelectedQuote(null);
    }
    setTimeout(() => qtyInputRef.current?.focus(), 20);
  }, []);

  const prefillQuickTicker = React.useCallback((sym) => {
    setSymbol(sym);
    setAcOpen(false);
    apiFetch(`/api/search?q=${encodeURIComponent(sym)}`)
      .then((res) => {
        const hit = (res?.results || []).find((r) => r.symbol === sym);
        if (hit?.price) {
          setSelectedQuote({ symbol: sym, price: hit.price });
          setAvgPrice((prev) => (prev ? prev : hit.price.toFixed(2)));
        }
      })
      .catch(() => {});
    qtyInputRef.current?.focus();
  }, []);

  const toggleHideValues = () => {
    setHideValues((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('investanalytics_hide_values', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const displayBrl = (v) => (hideValues ? 'R$ •••••' : fmtBrl(v));
  const previewTotal = React.useMemo(() => {
    const q = txType === 'DIVIDEND' ? (Number(quantity) || 1) : Number(quantity);
    const p = Number(avgPrice);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p > 0) {
      return q * p;
    }
    return null;
  }, [txType, quantity, avgPrice]);

  const loadPortfolio = React.useCallback((manual = false) => {
    setLoading(true);
    setError(null);
    const opts = manual ? { bypassCache: true } : {};
    Promise.all([
      apiFetch('/api/investments/summary', opts),
      apiFetch('/api/investments/transactions', opts).catch(() => ({ transactions: [] })),
    ])
      .then(([res, txRes]) => {
        setData(res);
        setTransactions(txRes?.transactions || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  React.useEffect(() => {
    loadPortfolio();
    apiFetch('/api/macro')
      .then((m) => {
        const selicItem = (m?.indicators || []).find((i) => i.key === 'selic');
        if (selicItem && Number.isFinite(Number(selicItem.value))) {
          setSelicRate(Number(selicItem.value));
        }
      })
      .catch(() => {});
  }, [loadPortfolio]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const cleanSym = sanitizeTicker(symbol);
    const qtyNum = txType === 'DIVIDEND' ? (parseInt(quantity, 10) || 1) : parseInt(quantity, 10);
    const priceNum = parseFloat(String(avgPrice).replace(',', '.'));

    if (!cleanSym) {
      showToast('Ticker inválido (ex.: PETR4).', 'error');
      return;
    }
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      showToast('Quantidade deve ser inteira e positiva.', 'error');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      showToast('Valor inválido.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await apiFetch('/api/investments/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: cleanSym,
          tx_type: txType,
          quantity: qtyNum,
          price: priceNum,
          tx_date: txDate,
        }),
      });
      setSymbol('');
      setQuantity('');
      setAvgPrice('');
      setSelectedQuote(null);
      setAcOpen(false);
      if (txType === 'SELL') {
        const pnlMsg =
          saved.realized_pnl != null
            ? ` Resultado realizado: ${saved.realized_pnl >= 0 ? '+' : ''}${fmtBrl(saved.realized_pnl)}.`
            : '';
        showToast(`Venda de ${cleanSym} registrada.${pnlMsg}`, 'success');
      } else if (txType === 'DIVIDEND') {
        showToast(`Provento de ${cleanSym} (${fmtBrl(saved.total_amount)}) registrado.`, 'success');
      } else {
        showToast(`Compra de ${cleanSym} registrada.`, 'success');
      }
      loadPortfolio(true);
    } catch (err) {
      showToast(err.message || 'Não foi possível registrar a movimentação.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (pos) => {
    setEditingId(pos.id);
    setEditQty(String(pos.quantity));
    setEditAvg(String(pos.avg_price));
  };

  const saveEdit = async (id, sym) => {
    const qtyNum = parseInt(editQty, 10);
    const priceNum = parseFloat(String(editAvg).replace(',', '.'));
    if (!Number.isInteger(qtyNum) || qtyNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
      showToast('Quantidade ou preço médio inválido.', 'error');
      return;
    }
    try {
      await apiFetch(`/api/investments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: qtyNum, avg_price: priceNum }),
      });
      setEditingId(null);
      showToast(`Posição de ${sym} atualizada.`, 'success');
      loadPortfolio();
    } catch (err) {
      showToast(err.message || 'Falha ao atualizar posição.', 'error');
    }
  };

  const handleDelete = async (id, sym) => {
    try {
      await apiFetch(`/api/investments/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      showToast(`${sym} removido da carteira.`, 'info');
      loadPortfolio();
    } catch (err) {
      showToast(err.message || 'Falha ao remover posição.', 'error');
    }
  };

  const positions = React.useMemo(() => data?.positions || [], [data?.positions]);
  const summary = data?.summary || {};
  const bySector = data?.bySector || [];
  const byClass = data?.byClass || [];

  const classCounts = React.useMemo(() => {
    const counts = { stock: 0, fii: 0, etf: 0 };
    for (const p of positions) {
      if (p.asset_type === 'fii') counts.fii += 1;
      else if (p.asset_type === 'etf') counts.etf += 1;
      else counts.stock += 1;
    }
    return counts;
  }, [positions]);

  const filteredPositions = React.useMemo(() => {
    return [...positions]
      .filter((p) => {
        if (typeFilter === 'stock' && p.asset_type !== 'stock') return false;
        if (typeFilter === 'fii' && p.asset_type !== 'fii') return false;
        if (typeFilter === 'etf' && p.asset_type !== 'etf') return false;
        if (searchTerm.trim()) {
          const q = searchTerm.trim().toLowerCase();
          return (
            String(p.symbol || '').toLowerCase().includes(q) ||
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.sector || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'profit_desc') return (b.profit_loss_pct ?? -Infinity) - (a.profit_loss_pct ?? -Infinity);
        if (sortBy === 'symbol_asc') return String(a.symbol).localeCompare(String(b.symbol));
        return (b.current_value ?? b.total_cost ?? 0) - (a.current_value ?? a.total_cost ?? 0);
      });
  }, [positions, typeFilter, searchTerm, sortBy]);

  const exportCsv = () => {
    if (positions.length === 0) return;
    const headers = ['Ticker', 'Empresa', 'Setor', 'Quantidade', 'PrecoMedio', 'CotacaoAtual', 'TotalInvestido', 'PatrimonioAtual', 'ResultadoR$', 'Resultado%', 'DY%', 'DivAnualEst'];
    const rows = positions.map((p) =>
      [
        p.symbol,
        p.name,
        p.sector,
        p.quantity,
        p.avg_price,
        p.current_price ?? '',
        p.total_cost,
        p.current_value ?? '',
        p.profit_loss ?? '',
        p.profit_loss_pct ?? '',
        p.dy ?? '',
        p.estimated_annual_dividend ?? '',
      ].map(escapeCsvCell)
    );
    const csv = [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minha-carteira-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`CSV exportado (${positions.length} ativos).`, 'success');
  };

  const profitPositive = (summary.totalProfitLoss ?? 0) >= 0;

  React.useEffect(() => {
    const el = kpiRef.current;
    if (!el || section === 'movimentacoes' || loading || positions.length === 0) {
      setMiniVisible(false);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setMiniVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { rootMargin: '-70px 0px 0px 0px', threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [section, loading, positions.length]);

  return (
    <div className="md-portfolio">
      <PageHeader embedded={embedded}
        title="Carteira"
        subtitle="Posições, resultado e dividendos estimados."
        actions={(
          <div className="md-pf-actions" style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn ${section === 'movimentacoes' && txFormOpen ? 'btn-secondary' : 'btn-primary'} btn-sm no-print`}
              onClick={() => openMovPanel(setTxFormOpen, txFormOpen)}
              aria-expanded={section === 'movimentacoes' && (txFormOpen || (!loading && positions.length === 0))}
            >
              {section === 'movimentacoes' && txFormOpen ? 'Fechar' : '+ Lançamento'}
            </button>
            {positions.length > 0 && (
              <button
                type="button"
                className={`btn ${section === 'movimentacoes' && rebalanceOpen ? 'btn-primary' : 'btn-secondary'} btn-sm no-print`}
                onClick={() => openMovPanel(setRebalanceOpen, rebalanceOpen)}
                aria-expanded={section === 'movimentacoes' && rebalanceOpen}
              >
                {section === 'movimentacoes' && rebalanceOpen ? 'Fechar aporte/IRPF' : 'Aporte/IRPF'}
              </button>
            )}
            <div className="pf-tools-wrap no-print" ref={toolsRef}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setToolsOpen((v) => !v)}
                aria-expanded={toolsOpen}
                aria-haspopup="menu"
              >
                Ferramentas ▾
              </button>
              {toolsOpen && (
                <div className="pf-tools-menu" role="menu">
                  {positions.length >= 2 && (
                    <button
                      type="button"
                      role="menuitem"
                      className="pf-tools-item"
                      onClick={() => {
                        setToolsOpen(false);
                        navigate(`/comparar?tickers=${positions.slice(0, 5).map((p) => p.symbol).join(',')}`);
                      }}
                    >
                      <span>Comparar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="pf-tools-item"
                    onClick={() => {
                      openMovPanel(setImportOpen, importOpen);
                      setToolsOpen(false);
                    }}
                  >
                    <span>{section === 'movimentacoes' && importOpen ? 'Fechar importação' : 'Importar CSV'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="pf-tools-item"
                    disabled={positions.length === 0}
                    onClick={() => {
                      exportCsv();
                      setToolsOpen(false);
                    }}
                  >
                    <span>Exportar CSV</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="pf-tools-item"
                    disabled={positions.length === 0}
                    onClick={() => {
                      setToolsOpen(false);
                      window.print();
                    }}
                  >
                    <span>Imprimir/PDF</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-btn no-print"
              onClick={toggleHideValues}
              aria-pressed={hideValues}
              aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {hideValues ? <EyeIcon size={15} /> : <EyeOffIcon size={15} />}
            </button>
            <button
              type="button"
              className="icon-btn no-print"
              onClick={() => loadPortfolio(true)}
              aria-label="Atualizar"
              title="Atualizar"
            >
              <RefreshIcon size={15} />
            </button>
          </div>
        )}
      />

      <ErrorBanner
        message={error ? `Não foi possível carregar: ${error}` : null}
        onRetry={() => loadPortfolio(true)}
      />
      <div className="md-pf-freshness" style={{ marginBottom: '0.8rem' }}>
        <DataFreshness source="Suas posições · cotações B3" delayLabel="cotações podem ter atraso" updatedAt={data?.updatedAt || null} />
      </div>

      {/* Resumo primeiro: patrimônio, resultado e dividendos do mês */}
      {section !== 'movimentacoes' && (
      <div className="kpi-grid-responsive md-pf-kpis" ref={kpiRef}>
        <div className="kpi-card">
          <span className="kpi-card-label">Patrimônio</span>
          <strong className="kpi-card-value">
            {loading ? '—' : displayBrl(summary.totalValue ?? summary.totalCost)}
          </strong>
          <span className="kpi-card-sub">
            {summary.assetCount || 0} {(summary.assetCount || 0) === 1 ? 'ativo' : 'ativos'}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card-label">Investido</span>
          <strong className="kpi-card-value">
            {loading ? '—' : displayBrl(summary.totalCost)}
          </strong>
        </div>

        <div className="kpi-card">
          <span className="kpi-card-label">Resultado</span>
          <strong
            className="kpi-card-value"
            style={{
              color:
                summary.totalProfitLoss == null
                  ? 'var(--text-primary)'
                  : profitPositive
                  ? 'var(--positive)'
                  : 'var(--negative)',
            }}
          >
            {loading ? '—' : displayBrl(summary.totalProfitLoss)}
          </strong>
          <span
            className="kpi-card-sub num"
            style={{
              fontWeight: 700,
              color:
                summary.totalProfitLossPct == null
                  ? 'var(--text-subtle)'
                  : profitPositive
                  ? 'var(--positive)'
                  : 'var(--negative)',
            }}
          >
            {summary.totalProfitLossPct != null ? fmtPct(summary.totalProfitLossPct) : '—'}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card-label">Dividendos/mês (est.)</span>
          <strong className="kpi-card-value" style={{ color: 'var(--positive)' }}>
            {loading ? '—' : displayBrl(summary.estimatedMonthlyDividends)}
          </strong>
          <span className="kpi-card-sub">
            ~{displayBrl(summary.estimatedAnnualDividends)}/ano (DY 12m)
          </span>
        </div>
      </div>

      )}

      {/* Mini-resumo flutuante (só mobile; duplicata visual da faixa de
          KPIs quando ela sai da tela — por isso aria-hidden) */}
      {section !== 'movimentacoes' && !loading && positions.length > 0 && (
        <div className={`md-pf-mini ${miniVisible ? 'is-visible' : ''}`} aria-hidden="true">
          <span>
            Patrimônio{' '}
            <strong className="num">{displayBrl(summary.totalValue ?? summary.totalCost)}</strong>
          </span>
          {summary.totalProfitLossPct != null && (
            <span className={`md-pf-mini-pct num ${profitPositive ? 'is-pos' : 'is-neg'}`}>
              {profitPositive ? '▲ ' : '▼ '}
              {fmtPct(summary.totalProfitLossPct)}
            </span>
          )}
          {summary.estimatedMonthlyDividends != null && (
            <span className="md-pf-mini-div">
              Div/mês (est.){' '}
              <strong className="num">{displayBrl(summary.estimatedMonthlyDividends)}</strong>
            </span>
          )}
        </div>
      )}

      {/* CSV B3 / Spreadsheet Batch Import */}
      {section === 'movimentacoes' && importOpen && (
        <>
          <CsvImportPanel onImported={loadPortfolio} />
        </>
      )}

      {/* Smart Rebalance & IRPF Helper */}
      {section === 'movimentacoes' && rebalanceOpen && positions.length > 0 && (
        <PortfolioRebalancePanel positions={positions} summary={summary} />
      )}

      {/* Add Position / Transaction Form (collapsed on desktop when positions exist; 1-click toggle) */}
      {section === 'movimentacoes' && (txFormOpen || (!loading && positions.length === 0)) && (
      <form onSubmit={handleAdd} className="card md-pf-form" style={styles.formCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          <div>
            <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              Novo lançamento
            </strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {txType === 'BUY'
                ? 'Preço médio recalculado se já estiver na carteira.'
                : txType === 'SELL'
                ? 'Reduz a quantidade e calcula o resultado.'
                : 'Entra no histórico, sem mudar a quantidade.'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div className="segmented-tabs" role="group" aria-label="Tipo de movimentação">
              {[
                { key: 'BUY', label: 'Compra' },
                { key: 'SELL', label: 'Venda' },
                { key: 'DIVIDEND', label: 'Provento' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`segmented-tab ${txType === opt.key ? 'active' : ''}`}
                  onClick={() => setTxType(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {previewTotal != null && (
              <span className="pf-preview-chip num">
                Total: <strong>{fmtBrl(previewTotal)}</strong>
              </span>
            )}
          </div>
        </div>
        <div style={styles.formGrid}>
          <div style={styles.field} className="pf-autocomplete-wrap" ref={acRef}>
            <label htmlFor="pf-symbol" style={styles.label}>Ativo</label>
            <input
              id="pf-symbol"
              type="text"
              autoComplete="off"
              value={symbol}
              onFocus={() => setAcOpen(true)}
              onChange={(e) => {
                setSymbol(e.target.value.toUpperCase());
                setSelectedQuote(null);
                setAcOpen(true);
              }}
              placeholder="PETR4, MXRF11..."
              className="field-input mono"
              required
            />
            {acOpen && suggestions.length > 0 && (
              <div className="pf-autocomplete-menu" role="listbox" aria-label="Sugestões">
                {suggestions.map((item) => (
                  <button
                    key={item.symbol}
                    type="button"
                    role="option"
                    className="pf-autocomplete-item"
                    onClick={() => pickTickerSuggestion(item.symbol, item.price)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                      <StockLogo src={item.logo} symbol={item.symbol} size={22} radius={5} />
                      <span style={{ minWidth: 0 }}>
                        <strong className="mono">{item.symbol}</strong>
                        <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 145 }}>
                          {item.name}
                        </span>
                      </span>
                    </span>
                    {typeof item.price === 'number' && (
                      <span className="num" style={{ fontWeight: 700, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {fmtBrl(item.price)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div style={styles.field}>
            <label htmlFor="pf-qty" style={styles.label}>
              {txType === 'DIVIDEND' ? 'Cotas (opcional)' : 'Quantidade'}
            </label>
            <input
              ref={qtyInputRef}
              id="pf-qty"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder={txType === 'DIVIDEND' ? '1' : 'Ex: 100'}
              className="field-input mono"
              required={txType !== 'DIVIDEND'}
            />
          </div>
          <div style={styles.field}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
              <label htmlFor="pf-avg" style={styles.label}>
                {txType === 'DIVIDEND' ? 'Valor recebido (R$)' : txType === 'SELL' ? 'Preço de venda (R$)' : 'Preço médio (R$)'}
              </label>
              {selectedQuote?.price && txType !== 'DIVIDEND' && (
                <button
                  type="button"
                  onClick={() => setAvgPrice(selectedQuote.price.toFixed(2))}
                  style={{ border: 'none', background: 'transparent', color: 'var(--brand-text)', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  title="Usar cotação atual"
                >
                  Atual: {fmtBrl(selectedQuote.price)}
                </button>
              )}
            </div>
            <input
              id="pf-avg"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={avgPrice}
              onChange={(e) => setAvgPrice(e.target.value)}
              placeholder="Ex: 34.50"
              className="field-input mono"
              required
            />
          </div>
          <div style={styles.field}>
            <label htmlFor="pf-date" style={styles.label}>Data</label>
            <input
              id="pf-date"
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="field-input mono"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%', justifyContent: 'center' }}>
              <CheckCircleIcon size={15} />
              {submitting ? 'Salvando...' : txType === 'SELL' ? 'Registrar venda' : txType === 'DIVIDEND' ? 'Registrar provento' : 'Registrar compra'}
            </button>
          </div>
        </div>
      </form>
      )}

      {/* Sector & Class Allocation (Donut + Horizontal Bars) */}
      {section === 'resumo' && !loading && bySector.length > 0 && (
        <div className="card md-pf-alloc" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
            <h2 className="section-title" style={{ fontSize: '0.96rem', margin: 0 }}>
              <span style={{ color: 'var(--text-muted)', display: 'flex' }}><BarChartIcon size={16} /></span>
              Alocação
            </h2>
            {byClass.length > 0 && (
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {byClass.map((cls) => (
                  <span key={cls.assetType} className="pill pill-brand num" style={{ fontSize: '0.72rem' }}>
                    {cls.label}: {cls.pct.toFixed(1).replace('.', ',')}%
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="portfolio-alloc-grid">
            <SectorDonut sectors={bySector} hoveredSector={hoveredSector} onHoverSector={setHoveredSector} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {bySector.map((s, idx) => {
                const color = SECTOR_COLORS[idx % SECTOR_COLORS.length];
                const isHovered = hoveredSector === s.sector;
                const dimmed = hoveredSector && !isHovered;
                return (
                  <div
                    key={s.sector}
                    style={{ opacity: dimmed ? 0.45 : 1, transition: 'opacity 0.15s ease', cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredSector(s.sector)}
                    onMouseLeave={() => setHoveredSector(null)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4, gap: '0.5rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, color: isHovered ? 'var(--text-primary)' : 'var(--text-secondary)', minWidth: 0 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.sector}</span>
                      </span>
                      <span className="num" style={{ color: 'var(--text-primary)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {displayBrl(s.value)} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({s.pct.toFixed(1).replace('.', ',')}%)</span>
                      </span>
                    </div>
                    <div style={{ height: 6, background: 'var(--border-subtle)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(2, s.pct)}%`, height: '100%', background: color, borderRadius: 999 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Historical Portfolio Equity Curve */}
      {section === 'resumo' && !loading && positions.length > 0 && (
        <div className="md-pf-wide">
          <PortfolioEvolutionChart refreshKey={data?.updatedAt || positions.length} displayBrl={displayBrl} />
        </div>
      )}

      {/* Monthly Estimated Dividends Calendar & Selic Benchmark */}
      {section === 'dividendos' && !loading && positions.length > 0 && (
        <div className="md-pf-wide">
          <PortfolioDividendCalendar
            positions={positions}
            summary={summary}
            selicRate={selicRate}
            displayBrl={displayBrl}
          />
        </div>
      )}

      {section === 'dividendos' && !loading && positions.length === 0 && (
        <div className="card empty-state">
          <h2 className="empty-state-title">Sem posições</h2>
          <p className="empty-state-desc">
            Adicione ou importe posições em Movimentações.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => goMovimentacoes(() => setImportOpen(true))}>
            Importar carteira
          </button>
        </div>
      )}

      {/* Positions Table */}
      <div className="card md-pf-positions" style={{ overflow: 'hidden', display: section === 'resumo' ? undefined : 'none' }}>
        {loading ? (
          <div style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}
          </div>
        ) : positions.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">
              <WalletIcon size={20} />
            </span>
            <h2 className="empty-state-title">Carteira vazia</h2>
            <p className="empty-state-desc">
              Registre aportes em Movimentações ou importe um CSV.
            </p>
            <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '0.25rem' }}>
              {['PETR4', 'ITUB4', 'VALE3', 'MXRF11', 'BOVA11'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className="chip-btn mono"
                  onClick={() => goMovimentacoes(() => { setTxFormOpen(true); prefillQuickTicker(sym); })}
                >
                  + {sym}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="pf-table-toolbar">
              <div className="pf-filter-pills" role="group" aria-label="Filtrar por tipo de ativo">
                {[
                  { id: 'all', label: `Todos (${positions.length})` },
                  { id: 'stock', label: `Ações (${classCounts.stock})` },
                  { id: 'fii', label: `FIIs (${classCounts.fii})` },
                  { id: 'etf', label: `ETFs (${classCounts.etf})` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`pf-pill ${typeFilter === opt.id ? 'active' : ''}`}
                    onClick={() => setTypeFilter(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="pf-toolbar-controls">
                <input
                  type="search"
                  inputMode="search"
                  className="field-input"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar ticker ou setor"
                  aria-label="Buscar posições"
                  style={{ flex: '1 1 170px', minWidth: 140, height: 38, fontSize: '0.8rem' }}
                />
                <select
                  className="field-input"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Ordenar posições"
                  style={{ flex: '1 1 145px', height: 38, fontSize: '0.8rem', minWidth: 140 }}
                >
                  <option value="value_desc">Maior valor</option>
                  <option value="profit_desc">Maior retorno</option>
                  <option value="symbol_asc">Ticker (A–Z)</option>
                </select>
              </div>
            </div>

          <div className="mobile-cards-list">
            {filteredPositions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '1.8rem 1rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                  <span>Nada com esses filtros.</span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: '0.78rem' }}
                    onClick={() => {
                      setTypeFilter('all');
                      setSearchTerm('');
                    }}
                  >
                    Limpar filtros
                  </button>
                </div>
              </div>
            ) : (
              filteredPositions.map((p) => {
                const isEditing = editingId === p.id;
                const isGain = (p.profit_loss ?? 0) >= 0;
                return (
                  <div key={`m-${p.id}`} className="mobile-asset-card">
                    <div className="mobile-asset-top">
                      <div className="mobile-asset-id">
                        <StockLogo src={p.logo} symbol={p.symbol} size={34} radius={8} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <Link to={`/acoes/${p.symbol}`} className="ticker-link" style={{ fontSize: '0.95rem' }}>
                            {p.symbol}
                          </Link>
                          <div className="mobile-asset-name">{p.sector}</div>
                        </div>
                      </div>
                      <div className="mobile-asset-price">
                        <div className="num" style={{ fontWeight: 800, fontSize: '0.95rem' }}>
                          {displayBrl(p.current_value)}
                        </div>
                        {p.profit_loss != null && (
                          <div className="num" style={{ fontSize: '0.74rem', fontWeight: 700, color: isGain ? 'var(--positive)' : 'var(--negative)' }}>
                            {displayBrl(p.profit_loss)} ({hideValues ? '••' : fmtPct(p.profit_loss_pct)})
                          </div>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.55rem', padding: '0.55rem', background: 'var(--bg-surface-subtle)', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
                        <div style={styles.field}>
                          <label style={styles.label} htmlFor={`m-qty-${p.id}`}>Quantidade</label>
                          <input
                            id={`m-qty-${p.id}`}
                            type="number"
                            inputMode="numeric"
                            min="1"
                            step="1"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                            className="field-input mono"
                          />
                        </div>
                        <div style={styles.field}>
                          <label style={styles.label} htmlFor={`m-avg-${p.id}`}>Preço Médio</label>
                          <input
                            id={`m-avg-${p.id}`}
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            step="0.01"
                            value={editAvg}
                            onChange={(e) => setEditAvg(e.target.value)}
                            className="field-input mono"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="mobile-asset-metrics">
                        <div className="mobile-metric-cell">
                          <span className="mobile-metric-label">Qtd.</span>
                          <span className="mobile-metric-val">{hideValues ? '••••' : p.quantity.toLocaleString('pt-BR')}</span>
                        </div>
                        <div className="mobile-metric-cell">
                          <span className="mobile-metric-label">P. Médio</span>
                          <span className="mobile-metric-val">{displayBrl(p.avg_price)}</span>
                        </div>
                        <div className="mobile-metric-cell">
                          <span className="mobile-metric-label">Cotação</span>
                          <span className="mobile-metric-val">{displayBrl(p.current_price)}</span>
                        </div>
                        <div className="mobile-metric-cell">
                          <span className="mobile-metric-label">Div. Ano</span>
                          <span className="mobile-metric-val" style={{ color: p.estimated_annual_dividend ? 'var(--positive)' : 'var(--text-subtle)' }}>
                            {displayBrl(p.estimated_annual_dividend)}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="mobile-asset-footer">
                      <span className="num" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        Investido: <strong>{displayBrl(p.total_cost)}</strong>
                      </span>
                      <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                        {isEditing ? (
                          <>
                            <button type="button" className="btn btn-emerald" style={{ padding: '0.3rem 0.7rem', fontSize: '0.76rem' }} onClick={() => saveEdit(p.id, p.symbol)}>
                              Salvar
                            </button>
                            <button type="button" className="btn btn-ghost" style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setEditingId(null)}>
                              Cancelar
                            </button>
                          </>
                        ) : confirmDeleteId === p.id ? (
                          <>
                            <button type="button" className="btn btn-danger-soft" style={{ padding: '0.3rem 0.7rem', fontSize: '0.76rem' }} onClick={() => handleDelete(p.id, p.symbol)}>
                              Confirmar exclusão
                            </button>
                            <button type="button" className="btn btn-ghost" style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setConfirmDeleteId(null)}>
                              Não
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: '0.3rem 0.7rem', fontSize: '0.76rem' }}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                startEdit(p);
                              }}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem', color: 'var(--negative)' }}
                              onClick={() => setConfirmDeleteId(p.id)}
                              aria-label={`Remover ${p.symbol} da carteira`}
                            >
                              Remover
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: '880px' }}>
              <thead>
                <tr>
                  <th className="sticky-col" style={{ minWidth: 195 }}>Ativo</th>
                  <th style={{ textAlign: 'right' }}>Qtd.</th>
                  <th style={{ textAlign: 'right' }}>Preço Médio</th>
                  <th style={{ textAlign: 'right' }}>Cotação</th>
                  <th style={{ textAlign: 'right' }}>Investido</th>
                  <th style={{ textAlign: 'right' }}>Atual</th>
                  <th style={{ textAlign: 'right' }}>Resultado</th>
                  <th style={{ textAlign: 'right' }}>Div./ano (est.)</th>
                  <th style={{ textAlign: 'center', width: 120 }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredPositions.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '1.8rem', color: 'var(--text-muted)' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                        <span>Nada com esses filtros.</span>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ fontSize: '0.78rem' }}
                          onClick={() => {
                            setTypeFilter('all');
                            setSearchTerm('');
                          }}
                        >
                          Limpar filtros
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredPositions.map((p) => {
                  const isEditing = editingId === p.id;
                  const isGain = (p.profit_loss ?? 0) >= 0;
                  return (
                    <tr key={p.id}>
                      <td className="sticky-col">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <StockLogo src={p.logo} symbol={p.symbol} size={32} radius={8} />
                          <div style={{ minWidth: 0 }}>
                            <Link to={`/acoes/${p.symbol}`} className="ticker-link">
                              {p.symbol}
                            </Link>
                            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 130 }}>
                              {p.sector}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {isEditing ? (
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveEdit(p.id, p.symbol);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            aria-label={`Editar quantidade de ${p.symbol}`}
                            className="field-input mono"
                            style={{ width: 82, padding: '0.28rem 0.45rem', textAlign: 'right' }}
                          />
                        ) : (
                          hideValues ? '••••' : p.quantity.toLocaleString('pt-BR')
                        )}
                      </td>

                      <td className="num" style={{ textAlign: 'right' }}>
                        {isEditing ? (
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={editAvg}
                            onChange={(e) => setEditAvg(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveEdit(p.id, p.symbol);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            aria-label={`Editar preço médio de ${p.symbol}`}
                            className="field-input mono"
                            style={{ width: 92, padding: '0.28rem 0.45rem', textAlign: 'right' }}
                          />
                        ) : (
                          displayBrl(p.avg_price)
                        )}
                      </td>

                      <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {displayBrl(p.current_price)}
                      </td>

                      <td className="num" style={{ textAlign: 'right' }}>{displayBrl(p.total_cost)}</td>

                      <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {displayBrl(p.current_value)}
                      </td>

                      <td className="num" style={{ textAlign: 'right' }}>
                        {p.profit_loss != null ? (
                          <div>
                            <div style={{ fontWeight: 700, color: isGain ? 'var(--positive)' : 'var(--negative)' }}>
                              {displayBrl(p.profit_loss)}
                            </div>
                            <div style={{ fontSize: '0.71rem', fontWeight: 700, color: isGain ? 'var(--positive)' : 'var(--negative)' }}>
                              {hideValues ? '••••' : fmtPct(p.profit_loss_pct)}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-subtle)' }}>—</span>
                        )}
                      </td>

                      <td className="num" style={{ textAlign: 'right', color: p.estimated_annual_dividend ? 'var(--positive)' : 'var(--text-subtle)', fontWeight: 600 }}>
                        {displayBrl(p.estimated_annual_dividend)}
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-emerald"
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem' }}
                                onClick={() => saveEdit(p.id, p.symbol)}
                              >
                                Salvar
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem' }}
                                onClick={() => setEditingId(null)}
                              >
                                Cancelar
                              </button>
                            </>
                          ) : confirmDeleteId === p.id ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-danger-soft"
                                style={{ padding: '0.25rem 0.52rem', fontSize: '0.72rem' }}
                                onClick={() => handleDelete(p.id, p.symbol)}
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem' }}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Não
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem' }}
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  startEdit(p);
                                }}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                style={{ background: 'none', border: 'none', color: 'var(--text-subtle)', cursor: 'pointer', display: 'flex', padding: '0.25rem' }}
                                title={`Remover ${p.symbol}`}
                                aria-label={`Remover ${p.symbol} da carteira`}
                              >
                                <XIcon size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Transaction History Log (BUY / SELL / DIVIDEND) */}
      {section === 'movimentacoes' && !loading && positions.length > 0 && transactions.length === 0 && !txFormOpen && !importOpen && !rebalanceOpen && (
        <div className="card empty-state no-print" style={{ marginTop: '0.5rem' }}>
          <h2 className="empty-state-title">Nenhuma movimentação registrada</h2>
          <p className="empty-state-desc">
            Registre uma compra, venda ou provento, ou importe posições via CSV.
          </p>
          <div style={{ display: 'flex', gap: '0.55rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setTxFormOpen(true)}>
              + Novo lançamento
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setImportOpen(true)}>
              Importar CSV
            </button>
          </div>
        </div>
      )}
      {section === 'movimentacoes' && transactions.length > 0 && (
        <div className="card no-print md-pf-history" style={{ marginTop: '1.15rem', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1.1rem', borderBottom: historyOpen ? '1px solid var(--border-subtle)' : 'none' }}>
            <div>
              <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                Histórico ({transactions.length})
              </strong>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ fontSize: '0.76rem', padding: '0.32rem 0.7rem' }}
              onClick={() => setHistoryOpen((v) => !v)}
              aria-expanded={historyOpen}
            >
              {historyOpen ? 'Ocultar' : 'Ver'}
            </button>
          </div>
          {historyOpen && (
            <>
            <div className="mobile-cards-list">
              {transactions.slice(0, 30).map((tx) => (
                <div key={`m-tx-${tx.id}`} className="mobile-asset-card">
                  <div className="mobile-asset-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <strong className="mono" style={{ fontSize: '0.9rem' }}>{tx.symbol}</strong>
                      <span
                        className={`pill ${
                          tx.tx_type === 'BUY' ? 'pill-brand' : tx.tx_type === 'SELL' ? 'pill-warn' : 'pill-pos'
                        }`}
                        style={{ fontSize: '0.66rem' }}
                      >
                        {tx.tx_type === 'BUY' ? 'Compra' : tx.tx_type === 'SELL' ? 'Venda' : 'Provento'}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>{tx.tx_date}</span>
                  </div>
                  <div className="mobile-asset-metrics cols-3">
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">Qtd.</span>
                      <span className="mobile-metric-val">{hideValues ? '••••' : tx.quantity}</span>
                    </div>
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">Unit.</span>
                      <span className="mobile-metric-val">{displayBrl(tx.price)}</span>
                    </div>
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">Total</span>
                      <span className="mobile-metric-val">{displayBrl(tx.total_amount)}</span>
                    </div>
                  </div>
                  {tx.realized_pnl != null && (
                    <div className="mobile-asset-footer" style={{ fontSize: '0.74rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Resultado realizado</span>
                      <strong className="num" style={{ color: tx.realized_pnl >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                        {displayBrl(tx.realized_pnl)}
                      </strong>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
              <table className="data-table compact" style={{ minWidth: 640 }}>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Tipo</th>
                    <th>Ativo</th>
                    <th style={{ textAlign: 'right' }}>Qtd.</th>
                    <th style={{ textAlign: 'right' }}>Unit.</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th style={{ textAlign: 'right' }}>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(0, 30).map((tx) => (
                    <tr key={tx.id}>
                      <td className="mono" style={{ fontSize: '0.78rem' }}>{tx.tx_date}</td>
                      <td>
                        <span
                          className={`pill ${
                            tx.tx_type === 'BUY'
                              ? 'pill-brand'
                              : tx.tx_type === 'SELL'
                              ? 'pill-warn'
                              : 'pill-pos'
                          }`}
                          style={{ fontSize: '0.67rem' }}
                        >
                          {tx.tx_type === 'BUY' ? 'Compra' : tx.tx_type === 'SELL' ? 'Venda' : 'Provento'}
                        </span>
                      </td>
                      <td><strong className="mono">{tx.symbol}</strong></td>
                      <td className="num" style={{ textAlign: 'right' }}>{hideValues ? '••••' : tx.quantity}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{displayBrl(tx.price)}</td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{displayBrl(tx.total_amount)}</td>
                      <td
                        className="num"
                        style={{
                          textAlign: 'right',
                          fontWeight: 700,
                          color:
                            tx.realized_pnl == null
                              ? 'var(--text-subtle)'
                              : tx.realized_pnl >= 0
                              ? 'var(--positive)'
                              : 'var(--negative)',
                        }}
                      >
                        {tx.realized_pnl != null ? displayBrl(tx.realized_pnl) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      )}

      <p className="md-pf-disclaimer" style={{ marginTop: '0.9rem', fontSize: '0.75rem', color: 'var(--text-subtle)', textAlign: 'center' }}>
        Dividendos estimados pelo DY de 12 meses — sem garantia de pagamento. Educacional, sem recomendação.
      </p>
    </div>
  );
}

const styles = {
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '1rem',
    marginBottom: '1.15rem',
  },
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
  subtitle: { margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '0.85rem',
    marginBottom: '1.25rem',
  },
  kpiCard: {
    padding: '0.95rem 1.1rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.2rem',
  },
  kpiLabel: {
    fontSize: '0.68rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--text-muted)',
  },
  kpiValue: { fontSize: '1.38rem', fontWeight: 800, color: 'var(--text-primary)' },
  kpiSub: { fontSize: '0.73rem', color: 'var(--text-subtle)' },
  formCard: { padding: '1.15rem 1.25rem', marginBottom: '1.25rem' },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
    gap: '0.85rem',
  },
  field: { display: 'flex', flexDirection: 'column', gap: '0.3rem' },
  label: {
    fontSize: '0.7rem',
    fontWeight: 700,
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
};

export default Portfolio;

