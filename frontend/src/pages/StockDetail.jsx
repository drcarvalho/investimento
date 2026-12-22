import React from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import IndicatorCard from '../components/IndicatorCard';
import { getViabilityColor } from '../components/ViabilityBadge';
import ViabilityBadge from '../components/ViabilityBadge';
import PriceChart from '../components/PriceChart';
import DividendsPanel from '../components/DividendsPanel';
import CorporateEventsPanel from '../components/CorporateEventsPanel';
import FundamentalsHistoryPanel from '../components/FundamentalsHistoryPanel';
import StockValuationPanel from '../components/StockValuationPanel';
import { DividendSimulator, StudyNotes } from '../components/StudyTools';
import { showToast } from '../components/Toast';
import {
  ArrowLeftIcon,
  ScaleIcon,
  FilterIcon,
  StarIcon,
  CalculatorIcon,
  TrendingUpIcon,
  BuildingIcon,
  BarChartIcon,
  CheckCircleIcon,
  ExternalLinkIcon,
  BookOpenIcon,
  PrinterIcon,
  WalletIcon,
  InfoIcon,
  TargetIcon,
  ChevronRightIcon,
} from '../components/Icons';
import { useWatchlist } from '../hooks/useWatchlist';
import { recordRecentStock } from '../hooks/useRecentStocks';
import { apiFetch } from '../api';
import { safeHttpUrl } from '../utils/security';
import { fmtNum, fmtMoney, fmtVol } from '../utils/format';
import StockLogo from '../components/StockLogo';
import AlertForm from '../components/AlertForm';
import DataFreshness from '../components/DataFreshness';

// Memoizados: abrir expansível/sheet ou arrastar a alça não deve
// re-renderizar o gráfico (SVG grande) nem os painéis que buscam dados.
const MemoPriceChart = React.memo(PriceChart);
const MemoDividendsPanel = React.memo(DividendsPanel);
const MemoCorporateEventsPanel = React.memo(CorporateEventsPanel);
const MemoFundamentalsHistoryPanel = React.memo(FundamentalsHistoryPanel);

/**
 * Seção secundária expansível no mobile (fundamentos, saúde/preço justo,
 * sobre a empresa, balanços...). No desktop o botão some via CSS e o corpo
 * fica sempre visível — nenhuma informação é removida, só recolhida no
 * celular até o toque. Ver .md-expand em styles/mobile-detail.css.
 */
function MobileExpand({ title, defaultOpen = false, className = '', children }) {
  const [open, setOpen] = React.useState(defaultOpen);
  const bodyId = React.useId();
  return (
    <div className={`md-expand ${open ? 'is-open' : ''} ${className}`.trim()}>
      <button
        type="button"
        className="md-expand-btn"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{title}</span>
        <span className="md-expand-chevron" aria-hidden="true">
          <ChevronRightIcon size={18} />
        </span>
      </button>
      <div id={bodyId} className="md-expand-body">
        {children}
      </div>
    </div>
  );
}

/**
 * Painel de ação (alerta / adicionar à carteira).
 * Desktop: card inline como sempre. Mobile (<=768px, via CSS): bottom
 * sheet acima da barra de ações, com alça arrastável por Pointer Events —
 * arrastar p/ baixo fecha (snap), p/ cima expande, soltar no meio volta.
 * O arraste mexe só numa CSS var via ref: nenhum re-render por movimento.
 */
function InlineSheet({ open, onClose, label, children }) {
  const sheetRef = React.useRef(null);
  const dragRef = React.useRef(null);
  const suppressClickRef = React.useRef(false);
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    if (!open) return undefined;
    setExpanded(false);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    // No mobile o sheet é modal: foco entra nele e volta ao botão ao fechar.
    let prevFocus = null;
    if (window.matchMedia('(max-width: 768px)').matches) {
      prevFocus = document.activeElement;
      const first = sheetRef.current?.querySelector(
        'input, select, textarea, button:not(.md-sheet-handle)'
      );
      first?.focus({ preventScroll: true });
    }
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (prevFocus && document.contains(prevFocus)) {
        prevFocus.focus({ preventScroll: true });
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const setDragY = (y) => {
    sheetRef.current?.style.setProperty('--md-sheet-y', `${y}px`);
  };
  const snapBack = () => {
    const el = sheetRef.current;
    if (!el) return;
    el.classList.add('is-snapping');
    setDragY(0);
    window.setTimeout(() => el.classList.remove('is-snapping'), 220);
  };

  return (
    <>
      <div className="md-sheet-backdrop" aria-hidden="true" onClick={onClose} />
      <div
        ref={sheetRef}
        className={`md-sheet ${expanded ? 'is-expanded' : ''}`}
        role="group"
        aria-label={label}
      >
        <button
          type="button"
          className="md-sheet-handle"
          aria-label={`Fechar ${label}`}
          onClick={() => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            onClose();
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            dragRef.current = { startY: e.clientY, dy: 0 };
            sheetRef.current?.classList.remove('is-snapping');
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const drag = dragRef.current;
            if (!drag) return;
            drag.dy = Math.max(-72, Math.min(320, e.clientY - drag.startY));
            setDragY(drag.dy);
          }}
          onPointerUp={() => {
            const drag = dragRef.current;
            dragRef.current = null;
            if (!drag) return;
            suppressClickRef.current = Math.abs(drag.dy) > 6;
            if (drag.dy > 90) {
              setDragY(0);
              onClose();
            } else {
              if (drag.dy < -56) setExpanded(true);
              snapBack();
            }
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            snapBack();
          }}
        >
          <span className="md-sheet-grip" aria-hidden="true" />
        </button>
        {children}
      </div>
    </>
  );
}

function FinancialBars({ fin }) {
  const perfItems = [
    { label: 'Receita Total', value: fin.totalRevenue, color: 'var(--brand-text)' },
    { label: 'EBITDA', value: fin.ebitda, color: 'var(--info)' },
    { label: 'Fluxo de Caixa Livre', value: fin.freeCashflow, color: 'var(--positive-bright)' },
  ].filter((x) => typeof x.value === 'number' && x.value !== 0);

  const debtItems = [
    { label: 'Caixa Total', value: fin.totalCash, color: 'var(--positive-bright)' },
    { label: 'Dívida Total', value: fin.totalDebt, color: 'var(--negative-bright)' },
  ].filter((x) => typeof x.value === 'number' && x.value !== 0);

  const maxPerf = Math.max(...perfItems.map((i) => Math.abs(i.value)), 1);
  const maxDebt = Math.max(...debtItems.map((i) => Math.abs(i.value)), 1);

  return (
    <div className="two-col-responsive">
      {perfItems.length > 0 && (
        <div className="card" style={{ padding: '1.15rem 1.25rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.85rem' }}>
            Resultado (12m)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {perfItems.map((item) => (
              <div key={item.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{item.label}</span>
                  <strong className="num">{fmtMoney(item.value)}</strong>
                </div>
                <div style={{ height: 9, background: 'var(--border-subtle)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(4, (Math.abs(item.value) / maxPerf) * 100)}%`, height: '100%', background: item.color, borderRadius: 999 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {debtItems.length > 0 && (
        <div className="card" style={{ padding: '1.15rem 1.25rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.85rem' }}>
            Caixa vs. Dívida Bruta
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {debtItems.map((item) => (
              <div key={item.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{item.label}</span>
                  <strong className="num">{fmtMoney(item.value)}</strong>
                </div>
                <div style={{ height: 9, background: 'var(--border-subtle)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(4, (Math.abs(item.value) / maxDebt) * 100)}%`, height: '100%', background: item.color, borderRadius: 999 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const VALID_TABS = ['resumo', 'indicadores', 'dividendos', 'simulador', 'eventos', 'tese'];

function StockDetail() {
  const { symbol } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isStarred, toggle } = useWatchlist();
  const [stock, setStock] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const initialTab = VALID_TABS.includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'resumo';
  const [activeTab, setActiveTab] = React.useState(initialTab);
  const [quickPortfolioOpen, setQuickPortfolioOpen] = React.useState(false);
  const [alertOpen, setAlertOpen] = React.useState(false);
  const [quickQty, setQuickQty] = React.useState('100');
  const [quickPrice, setQuickPrice] = React.useState('');
  const [savingPortfolio, setSavingPortfolio] = React.useState(false);
  const [loadingCompare, setLoadingCompare] = React.useState(false);

  const handleTabChange = React.useCallback((nextTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'resumo') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: nextTab }, { replace: true });
    }
  }, [setSearchParams]);

  React.useEffect(() => {
    const paramTab = searchParams.get('tab');
    const resolved = VALID_TABS.includes(paramTab) ? paramTab : 'resumo';
    setActiveTab((prev) => (prev === resolved ? prev : resolved));
  }, [searchParams]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setQuickPortfolioOpen(false);
    setAlertOpen(false);
    apiFetch(`/api/indicators/${encodeURIComponent(symbol)}`, { signal: controller.signal })
      .then((json) => {
        setStock(json);
        setQuickPrice(typeof json.price === 'number' ? json.price.toFixed(2) : '');
        recordRecentStock(json.symbol);
        if (json?.symbol) {
          const priceStr = typeof json.price === 'number' ? ` · R$ ${fmtNum(json.price)}` : '';
          const chgStr = typeof json.change === 'number'
            ? ` (${json.change >= 0 ? '+' : ''}${fmtNum(json.change)}%)`
            : '';
          document.title = `${json.symbol}${priceStr}${chgStr} | Investimento Flash`;
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [symbol]);

  const toggleAlert = React.useCallback(() => {
    setAlertOpen((v) => !v);
    setQuickPortfolioOpen(false);
  }, []);
  const toggleQuickPortfolio = React.useCallback(() => {
    setQuickPortfolioOpen((v) => !v);
    setAlertOpen(false);
  }, []);
  const closeAlert = React.useCallback(() => setAlertOpen(false), []);
  const closeQuickPortfolio = React.useCallback(() => setQuickPortfolioOpen(false), []);

  const handleShare = async () => {
    if (!stock?.symbol) return;
    const shareUrl = window.location.href;
    const shareTitle = `${stock.symbol} — ${stock.name || 'Análise B3'} | Investimento Flash`;
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Link de ${stock.symbol} copiado para a área de transferência.`, 'success');
    } catch {
      showToast('Não foi possível copiar o link.', 'error');
    }
  };

  const handleSmartCompare = async () => {
    if (!stock?.symbol) return;
    setLoadingCompare(true);
    try {
      const res = await apiFetch(`/api/intelligence/sector-peers/${encodeURIComponent(stock.symbol)}`);
      const peerSymbols = (res.peers || [])
        .map((p) => p.symbol)
        .filter((s) => s && s !== stock.symbol)
        .slice(0, 3);
      if (peerSymbols.length > 0) {
        navigate(`/comparar?tickers=${[stock.symbol, ...peerSymbols].join(',')}`);
        return;
      }
    } catch {}
    finally {
      setLoadingCompare(false);
    }
    const fallback = ['PETR4', 'VALE3', 'ITUB4'].filter((s) => s !== stock.symbol).slice(0, 2);
    navigate(`/comparar?tickers=${[stock.symbol, ...fallback].join(',')}`);
  };

  const handleQuickAddPortfolio = async (e) => {
    e.preventDefault();
    const qtyNum = parseInt(quickQty, 10);
    const priceNum = parseFloat(String(quickPrice).replace(',', '.'));
    if (!Number.isInteger(qtyNum) || qtyNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
      showToast('Quantidade inteira e preço positivo.', 'error');
      return;
    }
    setSavingPortfolio(true);
    try {
      const saved = await apiFetch('/api/investments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: stock.symbol,
          quantity: qtyNum,
          avg_price: priceNum,
          consolidate: true,
        }),
      });
      setQuickPortfolioOpen(false);
      showToast(
        saved.consolidated
          ? `${stock.symbol} consolidado (preço médio R$ ${Number(saved.avg_price).toFixed(2).replace('.', ',')}).`
          : `${stock.symbol} na carteira.`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Não foi possível salvar.', 'error');
    } finally {
      setSavingPortfolio(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.5rem' }}>
          <div className="skeleton" style={{ height: 54, width: '50%', marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 22, width: '30%' }} />
        </div>
        <div className="skeleton" style={{ height: 240, width: '100%', borderRadius: 12 }} />
      </div>
    );
  }

  if (error || !stock) {
    return (
      <div className="card" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
        <h2 style={{ margin: '0 0 0.5rem 0' }}>{error || 'Ativo não encontrado'}</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          Confira o ticker ou explore os ativos.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <button type="button" onClick={() => navigate('/explorar?tab=acoes')} className="btn btn-primary">
            <FilterIcon size={15} /> Explorar
          </button>
          <button type="button" onClick={() => navigate('/')} className="btn btn-ghost">
            Hoje
          </button>
        </div>
      </div>
    );
  }

  const starred = isStarred(stock.symbol);
  const isPos = (stock.change ?? 0) >= 0;
  const v = stock.valuation || {};
  const r = stock.rentabilidade || {};
  const e = stock.endividamento || {};
  const fv = stock.fairValue || {};
  const viab = stock.viability || {};
  const viabDotColor = getViabilityColor(viab.status);
  const fin = stock.financials || {};
  const prof = stock.profile || {};

  const range52 =
    stock.fiftyTwoWeekHigh && stock.fiftyTwoWeekLow
      ? stock.fiftyTwoWeekHigh - stock.fiftyTwoWeekLow
      : 0;
  const pos52 =
    range52 > 0
      ? Math.min(100, Math.max(0, ((stock.price - stock.fiftyTwoWeekLow) / range52) * 100))
      : null;

  const tabs = [
    { key: 'resumo', label: 'Resumo', icon: <TrendingUpIcon size={15} /> },
    { key: 'indicadores', label: 'Indicadores', icon: <BarChartIcon size={15} /> },
    { key: 'dividendos', label: 'Dividendos', icon: <CheckCircleIcon size={15} /> },
    { key: 'simulador', label: 'Simulador', icon: <CalculatorIcon size={15} /> },
    { key: 'eventos', label: 'Comunicados', icon: <InfoIcon size={15} /> },
    { key: 'tese', label: 'Tese', icon: <BookOpenIcon size={15} /> },
  ];

  return (
    <div className="md-stock">
      {/* Top Action Bar + Contextual Breadcrumb. No mobile as 4 ações
          primárias saem daqui p/ a barra fixa do polegar (fim do arquivo);
          Voltar, compartilhar e imprimir ficam no topo. */}
      <div className="md-stock-topbar" style={styles.topBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => navigate(-1)} className="btn btn-ghost" style={{ padding: '0.4rem 0.78rem', fontSize: '0.8rem' }}>
            <ArrowLeftIcon size={14} /> Voltar
          </button>
        </div>

        <div className="stock-actions-bar" style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm md-top-primary"
            onClick={() => toggle(stock.symbol)}
            aria-pressed={starred}
            style={starred ? { borderColor: 'var(--gold)', color: 'var(--gold)' } : undefined}
          >
            <StarIcon size={14} filled={starred} />
            {starred ? 'Favoritado' : 'Favoritar'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm md-top-primary"
            onClick={toggleAlert}
            aria-expanded={alertOpen}
          >
            Alerta
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm md-top-primary"
            onClick={toggleQuickPortfolio}
            aria-expanded={quickPortfolioOpen}
          >
            <WalletIcon size={14} /> Carteira
          </button>
          <button
            type="button"
            className="icon-btn no-print"
            onClick={handleShare}
            aria-label="Compartilhar"
            title="Compartilhar"
          >
            <ExternalLinkIcon size={14} />
          </button>
          <button
            type="button"
            className="icon-btn no-print"
            onClick={() => window.print()}
            aria-label="Imprimir/PDF"
            title="Imprimir/PDF"
          >
            <PrinterIcon size={14} />
          </button>
          <button
            type="button"
            onClick={handleSmartCompare}
            disabled={loadingCompare}
            className="btn btn-primary btn-sm md-top-primary"
          >
            <ScaleIcon size={14} /> {loadingCompare ? 'Buscando...' : 'Comparar'}
          </button>
        </div>
      </div>

      <InlineSheet open={alertOpen} onClose={closeAlert} label={`alerta para ${stock.symbol}`}>
        <div className="card" style={{ padding: '1rem 1.2rem', marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.7rem' }}>
            Alerta para {stock.symbol}
          </div>
          <AlertForm symbol={stock.symbol} onCreated={closeAlert} onCancel={closeAlert} />
        </div>
      </InlineSheet>

      {/* Inline Quick Add to Portfolio Drawer (Zero Context Switching) */}
      <InlineSheet
        open={quickPortfolioOpen}
        onClose={closeQuickPortfolio}
        label={`adicionar ${stock.symbol} à carteira`}
      >
        <form
          onSubmit={handleQuickAddPortfolio}
          className="card"
          style={{
            padding: '1rem 1.2rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.85rem',
          }}
        >
          <div style={{ flex: '1 1 200px' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Adicionar {stock.symbol} à carteira
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Preço médio recalculado se já estiver na carteira.
            </div>
            {Number(quickQty) > 0 && Number(quickPrice) > 0 && (
              <div style={{ marginTop: '0.4rem' }}>
                <span className="pf-preview-chip num">
                  Total: <strong>R$ {fmtNum(Number(quickQty) * Number(quickPrice))}</strong>
                </span>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', width: 110 }}>
              <label htmlFor="quick-qty" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Quantidade
              </label>
              <input
                id="quick-qty"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={quickQty}
                onChange={(e) => setQuickQty(e.target.value)}
                className="field-input mono"
                required
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', width: 130 }}>
              <label htmlFor="quick-price" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Preço médio (R$)
              </label>
              <input
                id="quick-price"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={quickPrice}
                onChange={(e) => setQuickPrice(e.target.value)}
                className="field-input mono"
                required
              />
            </div>
            <button type="submit" className="btn btn-emerald" disabled={savingPortfolio}>
              <CheckCircleIcon size={14} /> {savingPortfolio ? 'Salvando...' : 'Registrar'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={closeQuickPortfolio}>
              Cancelar
            </button>
          </div>
        </form>
      </InlineSheet>

      {/* Hero Stock Header */}
      <div className="card md-stock-head" style={styles.headerCard}>
        <div className="md-stock-id" style={styles.headerLeft}>
          <span className="md-stock-logo">
            <StockLogo src={stock.logo} symbol={stock.symbol} size={62} radius={14} />
          </span>
          <div>
            <div style={styles.tickerRow}>
              <h1 className="md-stock-symbol" style={styles.symbolTitle}>{stock.symbol}</h1>
                            <ViabilityBadge viability={viab} showScore />
              <DataFreshness
                source={stock.source || 'Base fundamentalista CVM'}
                delayLabel={stock.source ? 'cotação pode ter atraso' : null}
                updatedAt={stock.updatedAt || stock.asOf || null}
              />
            </div>
            <div className="md-stock-name" style={styles.companyName} title={stock.name}>{stock.name}</div>
            <div className="md-stock-sector" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              {[stock.sector, stock.subsector, prof.listingSegment].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>

        <div className="stock-header-right md-stock-priceblock">
          <div style={styles.priceLabel}>Cotação</div>
          <div className="price-row-flex" style={styles.priceRow}>
            <span className="num md-stock-bigprice" style={styles.bigPrice}>
              {stock.price != null ? `R$ ${stock.price.toFixed(2).replace('.', ',')}` : '—'}
            </span>
            {stock.change != null && (
              <span
                className={`pill num ${isPos ? 'pill-pos' : 'pill-neg'}`}
                style={{ fontSize: '0.88rem', padding: '0.32rem 0.7rem' }}
                aria-label={`Variação do dia: ${isPos ? 'alta' : 'baixa'} de ${Math.abs(stock.change).toFixed(2).replace('.', ',')}%`}
              >
                {isPos ? '▲ +' : '▼ '}{stock.change.toFixed(2).replace('.', ',')}%
              </span>
            )}
          </div>
          {stock.marketCap && (
            <div className="md-stock-mktcap" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
              Valor de mercado: <strong className="num" style={{ color: 'var(--text-primary)' }}>{fmtMoney(stock.marketCap)}</strong>
            </div>
          )}
          {pos52 != null && (
            <div className="md-range52" style={{ marginTop: '0.55rem', minWidth: 190 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', color: 'var(--text-subtle)', marginBottom: 3 }} className="mono">
                <span>52s: R$ {fmtNum(stock.fiftyTwoWeekLow)}</span>
                <span>R$ {fmtNum(stock.fiftyTwoWeekHigh)}</span>
              </div>
              <div style={{ position: 'relative', height: 5, background: 'var(--border-subtle)', borderRadius: 999 }}>
                <div style={{ width: `${pos52}%`, height: '100%', background: 'var(--brand)', borderRadius: 999 }} />
                <span
                  style={{
                    position: 'absolute',
                    left: `calc(${pos52}% - 4px)`,
                    top: -1.5,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: 'var(--positive-bright)',
                    border: '1.5px solid var(--bg-surface)',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Organized Tabs with Keyboard Arrow Support */}
      <div
        className="tabs-bar"
        role="tablist"
        aria-label={`Seções de análise de ${stock.symbol}`}
        onKeyDown={(e) => {
          const idx = tabs.findIndex((t) => t.key === activeTab);
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            handleTabChange(tabs[(idx + 1) % tabs.length].key);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handleTabChange(tabs[(idx - 1 + tabs.length) % tabs.length].key);
          }
        }}
      >
        {tabs.map((t) => (
          <button
            type="button"
            key={t.key}
            id={`tab-${t.key}`}
            role="tab"
            aria-selected={activeTab === t.key}
            aria-controls={`panel-${t.key}`}
            tabIndex={activeTab === t.key ? 0 : -1}
            className={`tab-btn ${activeTab === t.key ? 'active' : ''}`}
            onClick={() => handleTabChange(t.key)}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: Visão Geral & Gráfico */}
      {activeTab === 'resumo' && (
        <div id="panel-resumo" role="tabpanel" aria-labelledby="tab-resumo" className="tab-panel-animate md-resumo" style={{ display: 'flex', flexDirection: 'column', gap: '1.4rem' }}>
          {/* Interactive Historical Price Chart (full-bleed no mobile) */}
          <div className="md-chart-wrap">
            <MemoPriceChart symbol={stock.symbol} />
          </div>

          {/* Quick Key Metrics Strip */}
          <div className="cards-grid-responsive">
            <IndicatorCard
              title="P/L"
              value={fmtNum(v.pl)}
              subtitle="Preço / Lucro"
              highlight={v.pl > 0 && v.pl <= 12 ? 'positive' : v.pl < 0 ? 'negative' : undefined}
              tooltip="Anos de lucro que pagam o preço."
            />
            <IndicatorCard
              title="P/VP"
              value={fmtNum(v.pvp)}
              subtitle="Preço / Valor Patrimonial"
              highlight={v.pvp > 0 && v.pvp <= 1.2 ? 'positive' : undefined}
              tooltip="Preço vs. patrimônio por ação."
            />
            <IndicatorCard
              title="Dividend Yield"
              value={fmtNum(v.dividendYield, 2, '%')}
              subtitle="Proventos (12m)"
              highlight={v.dividendYield >= 6 ? 'positive' : undefined}
              tooltip="Proventos de 12 meses sobre o preço."
            />
            <IndicatorCard
              title="ROE"
              value={fmtNum(r.roe, 2, '%')}
              subtitle="Retorno s/ Patrimônio"
              highlight={r.roe >= 15 ? 'positive' : r.roe < 0 ? 'negative' : undefined}
              tooltip="Lucro sobre o capital dos acionistas."
            />
            <IndicatorCard
              title="Margem Líquida"
              value={fmtNum(r.margemLiquida, 2, '%')}
              subtitle="Lucro / Receita"
              tooltip="Lucro líquido por R$ 100 de receita."
            />
            <IndicatorCard
              title="Dív. Líq. / EBITDA"
              value={fmtNum(e.dividaLiquidaEbitda)}
              subtitle="Alavancagem"
              highlight={e.dividaLiquidaEbitda != null ? (e.dividaLiquidaEbitda <= 2 ? 'positive' : e.dividaLiquidaEbitda > 3.5 ? 'negative' : undefined) : undefined}
              tooltip="Anos de EBITDA para pagar a dívida líquida."
            />
          </div>

          {/* Viability + Fair Value (expansível no mobile) */}
          <MobileExpand title="Saúde e preço justo">
            <StockValuationPanel
              viab={viab}
              viabDotColor={viabDotColor}
              fv={fv}
              currentPrice={stock.price}
            />
          </MobileExpand>

          {/* Company Profile */}
          {prof.summary && (
            <MobileExpand title="Sobre a empresa" className="md-expand--profile">
            <section className="card" style={{ padding: '1.4rem' }}>
              <h2 className="section-title" style={{ marginBottom: '0.85rem' }}>
                <BuildingIcon size={18} /> Sobre {stock.name}
              </h2>
              <p style={styles.summaryText}>{prof.summary}</p>
              <div style={styles.profileMeta}>
                {prof.cnpj && <span><strong>CNPJ:</strong> <span className="mono">{prof.cnpj}</span></span>}
                {prof.employees && <span><strong>Funcionários:</strong> <span className="num">{prof.employees.toLocaleString('pt-BR')}</span></span>}
                {safeHttpUrl(prof.website) && (
                  <a
                    href={safeHttpUrl(prof.website)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--brand-text)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.3rem', textDecoration: 'none' }}
                  >
                    Site/RI <ExternalLinkIcon size={13} />
                  </a>
                )}
              </div>
            </section>
            </MobileExpand>
          )}
        </div>
      )}

      {/* TAB 2: Indicadores Completos (seções expansíveis no mobile;
          dividendos/simulador/comunicados/tese já são abas recolhidas) */}
      {activeTab === 'indicadores' && (
        <div id="panel-indicadores" role="tabpanel" aria-labelledby="tab-indicadores" className="tab-panel-animate">
          <MobileExpand title="Valuation" className="md-expand--flat" defaultOpen>
          <section style={styles.section}>
            <div className="section-heading">
              <h2 className="section-title">
                <span style={{ color: 'var(--brand-text)', display: 'flex' }}><BarChartIcon size={18} /></span>
                Valuation
              </h2>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Toque em (i) para entender
              </span>
            </div>
            <div className="cards-grid-responsive">
              <IndicatorCard title="P/L" value={fmtNum(v.pl)} subtitle="Preço / Lucro" color="var(--brand)" highlight={v.pl > 0 && v.pl <= 12 ? 'positive' : v.pl < 0 ? 'negative' : undefined} tooltip="Indica em quantos anos você recuperaria o valor investido com o lucro atual da empresa." />
              <IndicatorCard title="P/VP" value={fmtNum(v.pvp)} subtitle="Preço / Valor Patrimonial" color="var(--brand)" highlight={v.pvp > 0 && v.pvp <= 1.2 ? 'positive' : undefined} tooltip="Compara o preço de mercado com o patrimônio líquido contábil por ação." />
              <IndicatorCard title="Dividend Yield" value={fmtNum(v.dividendYield, 2, '%')} subtitle="Proventos (12m)" color="var(--positive-bright)" highlight={v.dividendYield >= 6 ? 'positive' : undefined} tooltip="Percentual pago em dividendos e JCP nos últimos 12 meses." />
              <IndicatorCard title="EV / EBITDA" value={fmtNum(v.evEbitda)} subtitle="Valor da Firma / EBITDA" color="var(--brand)" tooltip="Quantos anos de geração operacional de caixa pagariam o valor total da empresa incluindo dívidas." />
              <IndicatorCard title="LPA" value={v.lpa != null ? `R$ ${fmtNum(v.lpa)}` : '—'} subtitle="Lucro por Ação" color="var(--info)" tooltip="Lucro líquido dividido pela quantidade de ações." />
              <IndicatorCard title="VPA" value={v.vpa != null ? `R$ ${fmtNum(v.vpa)}` : '—'} subtitle="Patrimônio/ação" color="var(--info)" tooltip="Patrimônio líquido dividido pelo número de ações." />
            </div>
          </section>
          </MobileExpand>

          <MobileExpand title="Rentabilidade" className="md-expand--flat">
          <section style={styles.section}>
            <div className="section-heading">
              <h2 className="section-title">
                <span style={{ color: 'var(--positive)', display: 'flex' }}><TrendingUpIcon size={18} /></span>
                Rentabilidade
              </h2>
            </div>
            <div className="cards-grid-responsive">
              <IndicatorCard title="ROE" value={fmtNum(r.roe, 2, '%')} subtitle="Retorno s/ Patrimônio" color="var(--positive-bright)" highlight={r.roe >= 15 ? 'positive' : r.roe < 0 ? 'negative' : undefined} tooltip="Eficiência da empresa em gerar lucro com capital próprio." />
              <IndicatorCard title="ROA" value={fmtNum(r.roa, 2, '%')} subtitle="Retorno sobre Ativos" color="var(--positive-bright)" tooltip="Retorno gerado sobre o total de ativos da companhia." />
              <IndicatorCard title="ROIC" value={fmtNum(r.roic, 2, '%')} subtitle="Retorno s/ capital" color="var(--positive-bright)" tooltip="Retorno operacional sobre todo o capital alocado no negócio." />
              <IndicatorCard title="Margem Líquida" value={fmtNum(r.margemLiquida, 2, '%')} subtitle="Lucro/receita" color="var(--positive-bright)" highlight={r.margemLiquida >= 15 ? 'positive' : r.margemLiquida < 0 ? 'negative' : undefined} tooltip="Percentual da receita que vira lucro líquido." />
              <IndicatorCard title="Margem EBITDA" value={fmtNum(r.margemEbitda, 2, '%')} subtitle="EBITDA / Receita" color="var(--positive-bright)" tooltip="Percentual da receita convertido em geração operacional de caixa." />
              {r.margemBruta != null && (
                <IndicatorCard title="Margem Bruta" value={fmtNum(r.margemBruta, 2, '%')} subtitle="Lucro Bruto / Receita" color="var(--positive-bright)" tooltip="Poder de precificação descontando custos diretos." />
              )}
            </div>
          </section>
          </MobileExpand>

          <MobileExpand title="Dívida e negociação" className="md-expand--flat">
          <section style={styles.section}>
            <div className="section-heading">
              <h2 className="section-title">
                <span style={{ color: 'var(--warning)', display: 'flex' }}><BuildingIcon size={18} /></span>
                Dívida e negociação
              </h2>
            </div>
            <div className="cards-grid-responsive">
              <IndicatorCard title="Dív. Líquida (R$)" value={fmtMoney(e.dividaLiquida)} subtitle="Dívida Bruta − Caixa" color="var(--warning)" tooltip="Saldo real de dívida após descontar o caixa disponível. Negativo indica caixa líquido." />
              <IndicatorCard title="Dív. Líquida / EBITDA" value={fmtNum(e.dividaLiquidaEbitda)} subtitle={e.dividaLiquidaEbitda != null && e.dividaLiquidaEbitda < 0 ? 'Caixa líquido' : 'Alavancagem'} color="var(--warning)" highlight={e.dividaLiquidaEbitda != null ? (e.dividaLiquidaEbitda <= 2 ? 'positive' : e.dividaLiquidaEbitda > 3.5 ? 'negative' : undefined) : undefined} tooltip="Abaixo de 2,5x é saudável; negativo indica mais caixa que dívida." />
              <IndicatorCard title="Dív. Líquida / PL" value={fmtNum(e.dividaLiquidaPl)} subtitle="Sobre o PL" color="var(--warning)" tooltip="Proporção da dívida líquida sobre o patrimônio líquido." />
              <IndicatorCard title="Cresc. Receita" value={stock.crescimento?.receita != null ? `${stock.crescimento.receita >= 0 ? '+' : ''}${fmtNum(stock.crescimento.receita, 1, '%')}` : '—'} subtitle="Reportado" color="var(--text-muted)" highlight={stock.crescimento?.receita > 0 ? 'positive' : stock.crescimento?.receita < 0 ? 'negative' : undefined} tooltip="Receita líquida reportada." />
              <IndicatorCard title="Cresc. Lucro" value={stock.crescimento?.lucro != null ? `${stock.crescimento.lucro >= 0 ? '+' : ''}${fmtNum(stock.crescimento.lucro, 1, '%')}` : '—'} subtitle="Reportado" color="var(--text-muted)" highlight={stock.crescimento?.lucro > 0 ? 'positive' : stock.crescimento?.lucro < 0 ? 'negative' : undefined} tooltip="Crescimento do lucro líquido reportado." />
              {e.liquidezCorrente != null && (
                <IndicatorCard title="Liquidez Corrente" value={fmtNum(e.liquidezCorrente)} subtitle="Curto prazo (AC / PC)" color="var(--warning)" tooltip="Acima de 1,0: folga no curto prazo." />
              )}
              <IndicatorCard title="Volume" value={fmtVol(stock.volume)} subtitle="No pregão" color="var(--text-muted)" />
              <IndicatorCard title="Mín./máx. do dia" value={stock.dayLow && stock.dayHigh ? `R$ ${fmtNum(stock.dayLow)} – ${fmtNum(stock.dayHigh)}` : '—'} subtitle="Hoje" color="var(--text-muted)" />
              <IndicatorCard title="52 semanas" value={stock.fiftyTwoWeekLow && stock.fiftyTwoWeekHigh ? `R$ ${fmtNum(stock.fiftyTwoWeekLow)} – ${fmtNum(stock.fiftyTwoWeekHigh)}` : '—'} subtitle={pos52 != null ? `${Math.round(pos52)}% da faixa` : 'Mín./máx. do ano'} color="var(--text-muted)" />
            </div>
          </section>
          </MobileExpand>

          <MobileExpand title="Balanços (CVM)">
            <MemoFundamentalsHistoryPanel symbol={stock.symbol} />
          </MobileExpand>

          {(fin.totalRevenue || fin.ebitda || fin.freeCashflow) && (
            <MobileExpand title="Demonstrativos (12 meses)" className="md-expand--flat">
            <section style={styles.section}>
              <div className="section-heading">
                <h2 className="section-title">Demonstrativos (12 meses)</h2>
              </div>
              <FinancialBars fin={fin} />
            </section>
            </MobileExpand>
          )}
        </div>
      )}

      {/* TAB 3: Dividendos Reais */}
      {activeTab === 'dividendos' && (
        <div id="panel-dividendos" role="tabpanel" aria-labelledby="tab-dividendos" className="tab-panel-animate">
          <MemoDividendsPanel symbol={stock.symbol} />
        </div>
      )}

      {/* TAB 4: Simulador de Dividendos & Aportes */}
      {activeTab === 'simulador' && (
        <div id="panel-simulador" role="tabpanel" aria-labelledby="tab-simulador" className="tab-panel-animate">
          <DividendSimulator
            symbol={stock.symbol}
            price={stock.price}
            dividendYield={v.dividendYield}
          />
        </div>
      )}

      {/* TAB 4B: Comunicados Oficiais CVM */}
      {activeTab === 'eventos' && (
        <div id="panel-eventos" role="tabpanel" aria-labelledby="tab-eventos" className="tab-panel-animate">
          <MemoCorporateEventsPanel symbol={stock.symbol} />
        </div>
      )}

      {/* TAB 5: Caderno de Tese */}
      {activeTab === 'tese' && (
        <div id="panel-tese" role="tabpanel" aria-labelledby="tab-tese" className="tab-panel-animate">
          <StudyNotes symbol={stock.symbol} currentPrice={stock.price} />
        </div>
      )}

      <p className="md-stock-disclaimer">
        Conteúdo educacional — não é recomendação de investimento. Fonte e
        horário da cotação no topo da ficha.
      </p>

      {/* Barra de ações primárias fixa no polegar (só mobile, acima da
          navegação inferior). No desktop as mesmas ações ficam no topo. */}
      <nav className="md-action-bar" aria-label="Ações do ativo">
        <button
          type="button"
          className={`md-action-btn ${starred ? 'is-fav' : ''}`}
          onClick={() => toggle(stock.symbol)}
          aria-pressed={starred}
        >
          <StarIcon size={20} filled={starred} />
          <span>{starred ? 'Favoritado' : 'Favoritar'}</span>
        </button>
        <button
          type="button"
          className={`md-action-btn ${alertOpen ? 'is-active' : ''}`}
          onClick={toggleAlert}
          aria-expanded={alertOpen}
          aria-label={alertOpen ? 'Fechar alerta' : 'Criar alerta'}
        >
          <TargetIcon size={20} />
          <span>Alerta</span>
        </button>
        <button
          type="button"
          className={`md-action-btn ${quickPortfolioOpen ? 'is-active' : ''}`}
          onClick={toggleQuickPortfolio}
          aria-expanded={quickPortfolioOpen}
          aria-label={quickPortfolioOpen ? 'Fechar carteira' : 'Adicionar à carteira'}
        >
          <WalletIcon size={20} />
          <span>Carteira</span>
        </button>
        <button
          type="button"
          className="md-action-btn is-primary"
          onClick={handleSmartCompare}
          disabled={loadingCompare}
          aria-label="Comparar com pares do setor"
        >
          <ScaleIcon size={20} />
          <span>{loadingCompare ? 'Buscando' : 'Comparar'}</span>
        </button>
      </nav>
    </div>
  );
}

const styles = {
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '1rem',
    flexWrap: 'wrap',
    gap: '0.6rem',
    position: 'sticky',
    top: 'var(--header-height, 60px)',
    zIndex: 40,
    background: 'var(--bg-nav)',
    backdropFilter: 'blur(12px)',
    padding: '0.55rem 0.7rem',
    borderRadius: 12,
    border: '1px solid var(--border-subtle)',
  },
  headerCard: {
    padding: '1.5rem',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '1.25rem',
    marginBottom: '1.1rem',
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '1.05rem' },
  tickerRow: { display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' },
  symbolTitle: { margin: 0, fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.025em', color: 'var(--text-primary)' },
  companyName: { fontSize: '0.94rem', color: 'var(--text-secondary)', marginTop: '0.2rem' },
  sectorRow: { display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.5rem' },
  headerRight: { textAlign: 'right' },
  priceLabel: { fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' },
  priceRow: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.15rem' },
  bigPrice: { fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.03em' },
  twoColGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1.15rem' },
  panelHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' },
  reasonsList: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: 1, minWidth: '200px' },
  reasonItem: { display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', color: 'var(--text-secondary)' },
  fairGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' },
  fairBox: { background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.95rem' },
  miniTrack: { height: '6px', background: 'var(--border-subtle)', borderRadius: '4px', overflow: 'hidden' },
  section: { marginBottom: '1.75rem' },
  cardsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '0.9rem' },
  summaryText: { fontSize: '0.88rem', lineHeight: 1.7, color: 'var(--text-secondary)', whiteSpace: 'pre-line', margin: '0 0 1rem 0' },
  profileMeta: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '1.25rem',
    fontSize: '0.82rem',
    color: 'var(--text-muted)',
    borderTop: '1px solid var(--border-subtle)',
    paddingTop: '0.85rem',
  },
};

export default StockDetail;
