import React from 'react';
import { useNavigate } from 'react-router-dom';
import PriceChart from '../components/PriceChart';
import CurrencyConverter from '../components/CurrencyConverter';
import StockLogo from '../components/StockLogo';
import {
  RefreshIcon,
  ScaleIcon,
  StarIcon,
  ShieldCheckIcon,
  SearchIcon,
  XIcon,
  WalletIcon,
} from '../components/Icons';
import { useWatchlist } from '../hooks/useWatchlist';
import { useRecentStocks } from '../hooks/useRecentStocks';
import { apiFetch } from '../api';
import { fmtNum } from '../utils/format';
import { sanitizeTicker } from '../utils/security';
import HomeMacroStrip from '../components/HomeMacroStrip';
import HomeMarketTable from '../components/HomeMarketTable';
import { getB3SessionStatus } from '../utils/marketHours';

const MARKET_TABS = [
  { key: 'acoes', label: 'Ações B3' },
  { key: 'fiis', label: 'FIIs' },
  { key: 'etfs', label: 'ETFs' },
  { key: 'setores', label: 'Setores B3' },
  { key: 'mapa', label: 'Mapa de Calor' },
];

const MOVER_TABS = [
  { key: 'altas', label: 'Altas' },
  { key: 'baixas', label: 'Baixas' },
  { key: 'volume', label: 'Vol' },
  { key: 'dy', label: 'DY' },
];

const QUICK_FILTERS = [
  { key: 'all', label: 'Todas' },
  { key: 'dy', label: 'DY ≥ 6%' },
  { key: 'pl', label: 'P/L ≤ 12' },
  { key: 'roe', label: 'ROE ≥ 15%' },
  { key: 'azulim', label: 'Atrativas' },
];

const SPOTLIGHT_DEFAULT_TICKERS = ['PETR4', 'VALE3', 'ITUB4', 'MGLU3'];

function getStockSortVal(s, key) {
  switch (key) {
    case 'symbol':
      return s.symbol || '';
    case 'price':
      return s.price ?? -Infinity;
    case 'change':
      return s.change ?? -Infinity;
    case 'pl':
      return s.valuation?.pl > 0 ? s.valuation.pl : Infinity;
    case 'pvp':
      return s.valuation?.pvp ?? Infinity;
    case 'dy':
      return s.valuation?.dividendYield ?? -Infinity;
    case 'roe':
      return s.rentabilidade?.roe ?? -Infinity;
    case 'graham':
      return s.fairValue?.grahamUpside ?? -Infinity;
    case 'score':
      return s.viability?.score ?? -Infinity;
    default:
      return s.marketCap ?? -Infinity;
  }
}

function Home() {
  const navigate = useNavigate();
  const { watchlist, isStarred, toggle } = useWatchlist();
  const recentStocks = useRecentStocks();

  const [market, setMarket] = React.useState(null);
  const [macro, setMacro] = React.useState([]);
  const [rankings, setRankings] = React.useState(null);
  const [allStocks, setAllStocks] = React.useState([]);
  const [fiis, setFiis] = React.useState([]);
  const [etfs, setEtfs] = React.useState([]);
  const [quantTop, setQuantTop] = React.useState([]);

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [fiisLoaded, setFiisLoaded] = React.useState(false);
  const [etfsLoaded, setEtfsLoaded] = React.useState(false);
  const [fiisError, setFiisError] = React.useState(false);
  const [etfsError, setEtfsError] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [lastUpdate, setLastUpdate] = React.useState(null);

  const [spotlightSymbol, setSpotlightSymbol] = React.useState('PETR4');
  const [marketTab, setMarketTab] = React.useState('acoes');
  const [moverTab, setMoverTab] = React.useState('altas');
  const [stockFilter, setStockFilter] = React.useState('all');
  const [tableQuery, setTableQuery] = React.useState('');
  const [sortCol, setSortCol] = React.useState('default');
  const [sortDir, setSortDir] = React.useState('desc');
  const spotlightRef = React.useRef(null);
  const [tableDensity, setTableDensity] = React.useState(() => {
    try {
      return localStorage.getItem('investanalytics_density') === 'comfortable' ? 'comfortable' : 'compact';
    } catch {
      return 'compact';
    }
  });
  const sessionStatus = React.useMemo(() => getB3SessionStatus(), [lastUpdate]);


  const fetchAll = React.useCallback((manual = false) => {
    if (manual) {
      setRefreshing(true);
      setFiisLoaded(false);
      setEtfsLoaded(false);
      setFiisError(false);
      setEtfsError(false);
    }
    setError(null);

    const opts = manual ? { bypassCache: true } : {};

    Promise.all([
      apiFetch('/api/market', opts),
      apiFetch('/api/rankings', opts),
      apiFetch('/api/indicators', opts).catch(() => ({ stocks: [] })),
      apiFetch('/api/macro', opts).catch(() => ({ indicators: [] })),
      apiFetch('/api/intelligence/rankings', opts).catch(() => ({ rankings: [] })),
    ])
      .then(([marketData, rankingsData, indData, macroData, quantData]) => {
        setMarket(marketData);
        setRankings(rankingsData);
        setAllStocks(indData?.stocks || []);
        setMacro(macroData?.indicators || []);
        setQuantTop((quantData?.rankings || []).slice(0, 4));
        setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
        setLoading(false);
        setRefreshing(false);
      })
      .catch((err) => {
        console.error('Erro ao carregar portal:', err);
        setError('Não foi possível atualizar os dados do mercado agora. Tente novamente em instantes.');
        setLoading(false);
        setRefreshing(false);
      });
  }, []);

  React.useEffect(() => {
    let lastFetchedAt = Date.now();
    fetchAll();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      lastFetchedAt = Date.now();
      fetchAll(false);
    }, 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchedAt >= 60000) {
        lastFetchedAt = Date.now();
        fetchAll(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchAll]);

  // Lazy load FIIs / ETFs when user selects those tabs (with retry support on failure)
  React.useEffect(() => {
    if (marketTab === 'fiis' && !fiisLoaded) {
      setFiisError(false);
      apiFetch('/api/assets?type=fii')
        .then((res) => {
          setFiis((res.assets || []).slice(0, 15));
          setFiisLoaded(true);
        })
        .catch(() => {
          setFiisError(true);
          setFiisLoaded(true);
        });
    } else if (marketTab === 'etfs' && !etfsLoaded) {
      setEtfsError(false);
      apiFetch('/api/assets?type=etf')
        .then((res) => {
          setEtfs((res.assets || []).slice(0, 15));
          setEtfsLoaded(true);
        })
        .catch(() => {
          setEtfsError(true);
          setEtfsLoaded(true);
        });
    }
  }, [marketTab, fiisLoaded, etfsLoaded]);

  const handleSort = (col) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'pl' || col === 'pvp' || col === 'symbol' ? 'asc' : 'desc');
    }
  };

  const sortArrow = (col) => (sortCol === col ? (sortDir === 'asc' ? '↑' : '↓') : '');

  const totalStocks = market?.summary?.totalStocks || 1;
  const upPct = market ? Math.round((market.summary.stocksUp / totalStocks) * 100) : 50;
  const downPct = market ? Math.round((market.summary.stocksDown / totalStocks) * 100) : 50;
  const sentiment =
    upPct >= 58 ? { label: 'Comprador', cls: 'pill-pos' } : downPct >= 58 ? { label: 'Vendedor', cls: 'pill-neg' } : { label: 'Neutro', cls: 'pill-neutral' };

  const macroMap = Object.fromEntries(macro.map((m) => [m.key, m]));
  const orderedMacro = [
    macroMap.ptax_usd,
    macroMap.selic,
    macroMap.ipca_12m,
    macroMap.ipca_mensal,
  ].filter(Boolean);

  // Stock lookup map for Spotlight header & DY leaderboard
  const stockBySymbol = React.useMemo(
    () => Object.fromEntries(allStocks.map((s) => [s.symbol, s])),
    [allStocks]
  );

  const spotlightMeta =
    stockBySymbol[spotlightSymbol] ||
    (market?.heatmap || []).find((h) => h.symbol === spotlightSymbol) ||
    null;

  const spotlightTickers = SPOTLIGHT_DEFAULT_TICKERS.includes(spotlightSymbol)
    ? SPOTLIGHT_DEFAULT_TICKERS
    : [spotlightSymbol, ...SPOTLIGHT_DEFAULT_TICKERS.slice(0, 3)];

  // Filtered + sorted stocks for main table
  const filteredStocks = React.useMemo(() => {
    let list = [...allStocks];
    if (tableQuery.trim()) {
      const q = tableQuery.trim().toUpperCase();
      list = list.filter(
        (s) =>
          String(s.symbol || '').toUpperCase().includes(q) ||
          String(s.name || '').toUpperCase().includes(q) ||
          String(s.sector || '').toUpperCase().includes(q)
      );
    }
    if (stockFilter === 'dy') list = list.filter((s) => (s.valuation?.dividendYield ?? 0) >= 6);
    else if (stockFilter === 'pl') list = list.filter((s) => s.valuation?.pl > 0 && s.valuation.pl <= 12);
    else if (stockFilter === 'roe') list = list.filter((s) => (s.rentabilidade?.roe ?? 0) >= 15);
    else if (stockFilter === 'azulim') list = list.filter((s) => s.viability?.status === 'azulim');

    if (sortCol !== 'default') {
      list.sort((a, b) => {
        const va = getStockSortVal(a, sortCol);
        const vb = getStockSortVal(b, sortCol);
        if (typeof va === 'string' && typeof vb === 'string') {
          return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
        }
        return sortDir === 'asc' ? va - vb : vb - va;
      });
    }
    return list;
  }, [allStocks, tableQuery, stockFilter, sortCol, sortDir]);

  const visibleStocks = React.useMemo(() => filteredStocks.slice(0, 15), [filteredStocks]);

  const handleSelectSpotlight = React.useCallback((sym) => {
    setSpotlightSymbol(sym);
    spotlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);

  const handleQuickSearchSubmit = (e) => {
    e.preventDefault();
    const q = tableQuery.trim();
    if (!q) return;
    if (filteredStocks.length === 1) {
      navigate(`/acoes/${filteredStocks[0].symbol}`);
      return;
    }
    const direct = sanitizeTicker(q);
    if (direct && stockBySymbol[direct]) {
      navigate(`/acoes/${direct}`);
      return;
    }
    navigate(`/buscar?q=${encodeURIComponent(q)}`);
  };

  // Top Dividend Yield movers derived from real fundamentals
  const topDyMovers = React.useMemo(
    () =>
      [...allStocks]
        .filter((s) => typeof s.valuation?.dividendYield === 'number' && s.valuation.dividendYield > 0)
        .sort((a, b) => b.valuation.dividendYield - a.valuation.dividendYield)
        .slice(0, 6)
        .map((s) => ({
          symbol: s.symbol,
          name: s.name,
          logo: s.logo,
          price: s.price,
          value: `${fmtNum(s.valuation.dividendYield, 2, '%')}`,
        })),
    [allStocks]
  );

  const activeMovers =
    moverTab === 'altas'
      ? (rankings?.maioresAltas || []).slice(0, 6)
      : moverTab === 'baixas'
      ? (rankings?.maioresBaixas || []).slice(0, 6)
      : moverTab === 'volume'
      ? (rankings?.maioresVolumes || []).slice(0, 6)
      : topDyMovers;

  return (
    <div>
      {/* Editorial Minimalist Header */}
      <div className="portal-topbar editorial-topbar">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h1 style={styles.pageTitle}>Mercado Brasileiro</h1>
            <span
              className={`editorial-live-tag ${sessionStatus.open ? 'is-open' : 'is-closed'}`}
              title={sessionStatus.detail}
            >
              <span
                className={sessionStatus.open ? 'live-dot' : 'closed-dot'}
                style={{ width: 6, height: 6 }}
              />
              {sessionStatus.label}
            </span>
            {lastUpdate && (
              <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                Atualizado às {lastUpdate}
              </span>
            )}
          </div>
          <p style={styles.pageSub}>
            Cotações, curva macro e balanços oficiais da B3 em um só painel.
          </p>
        </div>

        <div className="home-topbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', gap: '0.4rem' }}
            onClick={() => navigate('/carteira')}
          >
            <WalletIcon size={14} />
            <span>Minha Carteira</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', gap: '0.4rem' }}
            onClick={() => fetchAll(true)}
            disabled={refreshing}
            title={lastUpdate ? `Última atualização às ${lastUpdate}` : 'Atualizar cotações'}
            aria-label="Atualizar cotações do mercado"
          >
            <RefreshIcon size={14} />
            <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
          </button>
        </div>
      </div>

      {/* Inline Quick Search & Popular Tickers Strip */}
      <form className="home-search-strip" onSubmit={handleQuickSearchSubmit} role="search" aria-label="Filtrar tabela ou abrir ativo da B3">
        <div className="home-search-box">
          <span className="home-search-icon" aria-hidden="true">
            <SearchIcon size={15} />
          </span>
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={tableQuery}
            onChange={(e) => setTableQuery(e.target.value)}
            placeholder="Filtrar ou abrir ativo (ex: PETR4, Itaú, Bancos...)"
            aria-label="Filtrar ações ou buscar ativo por ticker"
            className="home-search-input"
          />
          {tableQuery && (
            <button
              type="button"
              className="home-search-clear"
              onClick={() => setTableQuery('')}
              aria-label="Limpar busca"
              title="Limpar busca"
            >
              <XIcon size={14} />
            </button>
          )}
        </div>
        <div className="home-quick-tickers mobile-hscroll">
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-subtle)', marginRight: '0.15rem' }}>
            Populares:
          </span>
          {['PETR4', 'VALE3', 'ITUB4', 'WEGE3', 'MXRF11'].map((sym) => (
            <button
              key={sym}
              type="button"
              className="chip-btn mono"
              style={{ padding: '0.2rem 0.54rem', fontSize: '0.72rem' }}
              onClick={() => navigate(`/acoes/${sym}`)}
            >
              {sym}
            </button>
          ))}
        </div>
      </form>

      {/* ADVFN-style Recently Viewed Quotes Strip */}
      {recentStocks.length > 0 && (
        <div className="recent-strip mobile-hscroll" aria-label="Ativos vistos recentemente">
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-subtle)' }}>
            Vistos recentemente:
          </span>
          {recentStocks.map((sym) => {
            const info = stockBySymbol[sym];
            const chg = info?.change;
            return (
              <button
                key={sym}
                type="button"
                className="chip-btn mono"
                style={{ padding: '0.22rem 0.56rem', fontSize: '0.72rem', gap: '0.35rem' }}
                onClick={() => navigate(`/acoes/${sym}`)}
              >
                <span style={{ fontWeight: 700 }}>{sym}</span>
                {typeof chg === 'number' && (
                  <span style={{ color: chg >= 0 ? 'var(--positive)' : 'var(--negative)', fontWeight: 700 }}>
                    {chg >= 0 ? '+' : ''}
                    {chg.toFixed(1).replace('.', ',')}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-primary" onClick={() => fetchAll(true)}>
            Tentar novamente
          </button>
        </div>
      )}

      {/* Market & Macro Summary Strip */}
      <HomeMacroStrip
        market={market}
        loading={loading}
        sentiment={sentiment}
        upPct={upPct}
        downPct={downPct}
        orderedMacro={orderedMacro}
      />

      {/* Main 2-Column Financial Portal Grid */}
      <div className="portal-grid">
        {/* LEFT COLUMN: TradingView Spotlight Chart + Oceans14/UOL/ADVFN Tabbed Market Table */}
        <div style={{ minWidth: 0 }}>
          {/* TradingView-style Interactive Market Spotlight Chart */}
          <section ref={spotlightRef} className="spotlight-card" aria-label="Gráfico interativo em destaque">
            <div className="spotlight-topbar">
              <div className="spotlight-tickers" role="group" aria-label="Selecionar ativo para o gráfico">
                {spotlightTickers.map((sym) => {
                  const s = stockBySymbol[sym];
                  const chg = s?.change;
                  const active = spotlightSymbol === sym;
                  return (
                    <button
                      key={sym}
                      type="button"
                      className={`spotlight-ticker-btn ${active ? 'active' : ''}`}
                      onClick={() => setSpotlightSymbol(sym)}
                      aria-pressed={active}
                    >
                      <span className="mono">{sym}</span>
                      {typeof chg === 'number' && (
                        <span
                          className="num"
                          style={{
                            fontSize: '0.7rem',
                            color: chg >= 0 ? 'var(--positive)' : 'var(--negative)',
                          }}
                        >
                          {chg >= 0 ? '+' : ''}
                          {chg.toFixed(1).replace('.', ',')}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                {spotlightMeta?.price != null && (
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
                    <span className="num" style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-primary)' }}>
                      R$ {fmtNum(spotlightMeta.price)}
                    </span>
                    {spotlightMeta.fairValue?.grahamPrice != null && (
                      <span
                        className={`pill num ${
                          (spotlightMeta.fairValue.grahamUpside ?? 0) >= 0 ? 'pill-pos' : 'pill-neg'
                        }`}
                        style={{ fontSize: '0.66rem', padding: '0.12rem 0.45rem' }}
                        title="Preço Justo pela fórmula de Benjamin Graham (√22,5 × LPA × VPA)"
                      >
                        Graham R$ {fmtNum(spotlightMeta.fairValue.grahamPrice)}
                      </span>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.3rem 0.68rem', fontSize: '0.75rem' }}
                  onClick={() => navigate(`/acoes/${spotlightSymbol}`)}
                >
                  Análise {spotlightSymbol} →
                </button>
              </div>
            </div>

            <div style={{ padding: '0.85rem 1.05rem 0.75rem' }}>
              <PriceChart symbol={spotlightSymbol} compact embedded defaultRange="3mo" />
            </div>
          </section>

          {/* Tabbed Market Quotes, Fundamentals, Sectors & Heatmap */}
          <HomeMarketTable
            marketTabs={MARKET_TABS}
            quickFilters={QUICK_FILTERS}
            marketTab={marketTab}
            setMarketTab={setMarketTab}
            loading={loading}
            allStocks={allStocks}
            visibleStocks={visibleStocks}
            totalMatchingCount={filteredStocks.length}
            tableQuery={tableQuery}
            setTableQuery={setTableQuery}
            spotlightSymbol={spotlightSymbol}
            stockFilter={stockFilter}
            setStockFilter={setStockFilter}
            tableDensity={tableDensity}
            setTableDensity={setTableDensity}
            sortCol={sortCol}
            handleSort={handleSort}
            sortArrow={sortArrow}
            isStarred={isStarred}
            toggle={toggle}
            setSpotlightSymbol={handleSelectSpotlight}
            fetchAll={fetchAll}
            fiis={fiis}
            fiisLoaded={fiisLoaded}
            fiisError={fiisError}
            setFiisLoaded={setFiisLoaded}
            etfs={etfs}
            etfsLoaded={etfsLoaded}
            etfsError={etfsError}
            setEtfsLoaded={setEtfsLoaded}
            market={market}
          />
        </div>

        {/* RIGHT SIDEBAR: Movimentação B3 + Conversor Dólar PTAX + Radar Quantitativo + Favoritos */}
        <aside className="portal-sidebar" aria-label="Destaques, câmbio e radar do pregão">
          {/* Movers Widget (ADVFN style — Altas / Baixas / Volume / Top DY) */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={styles.sideHeader}>
              <h2 style={styles.sideTitle}>Movimentação B3</h2>
              <div className="segmented-tabs" role="tablist" aria-label="Tipo de movimentação">
                {MOVER_TABS.map((mt) => (
                  <button
                    key={mt.key}
                    type="button"
                    role="tab"
                    aria-selected={moverTab === mt.key}
                    className={`segmented-tab ${moverTab === mt.key ? 'active' : ''}`}
                    onClick={() => setMoverTab(mt.key)}
                  >
                    {mt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              {loading ? (
                <div style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 34 }} />)}
                </div>
              ) : activeMovers.length === 0 ? (
                <div style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Sem dados disponíveis
                </div>
              ) : (
                activeMovers.map((item) => {
                  const valColor =
                    moverTab === 'altas' || moverTab === 'dy'
                      ? 'var(--positive)'
                      : moverTab === 'baixas'
                      ? 'var(--negative)'
                      : 'var(--text-primary)';
                  return (
                    <div
                      key={`${moverTab}-${item.symbol}`}
                      role="button"
                      tabIndex={0}
                      className="ranking-row"
                      style={{ padding: '0.56rem 0.95rem' }}
                      onClick={() => navigate(`/acoes/${item.symbol}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/acoes/${item.symbol}`);
                        }
                      }}
                    >
                      <StockLogo src={item.logo} symbol={item.symbol} size={28} radius={7} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                          {item.symbol}
                        </div>
                        <div style={styles.tableSub}>{item.name}</div>
                      </div>
                      <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div className="num" style={{ fontWeight: 700, fontSize: '0.82rem', color: valColor }}>
                          {item.value}
                        </div>
                        {typeof item.price === 'number' && (
                          <div className="num" style={{ fontSize: '0.69rem', color: 'var(--text-subtle)' }}>
                            R$ {item.price.toFixed(2).replace('.', ',')}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Live USD <-> BRL PTAX Currency Converter (UOL Economia Cotações) */}
          <CurrencyConverter ptax={macroMap.ptax_usd} />

          {/* Quant Radar Widget */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={styles.sideHeader}>
              <h2 style={{ ...styles.sideTitle, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ color: 'var(--brand)', display: 'flex' }}><ShieldCheckIcon size={15} /></span>
                Radar Quantitativo
              </h2>
              <button
                type="button"
                onClick={() => navigate('/inteligencia')}
                style={styles.sideLink}
              >
                Ver todos →
              </button>
            </div>
            <div>
              {quantTop.length === 0 ? (
                <div style={{ padding: '1.1rem', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {loading ? 'Carregando oportunidades...' : 'Sem dados quantitativos disponíveis.'}
                </div>
              ) : (
                quantTop.map((q) => (
                  <div
                    key={q.symbol}
                    role="button"
                    tabIndex={0}
                    className="ranking-row"
                    style={{ padding: '0.6rem 0.95rem' }}
                    onClick={() => navigate(`/acoes/${q.symbol}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/acoes/${q.symbol}`);
                      }
                    }}
                  >
                    <StockLogo src={q.logo} symbol={q.symbol} size={28} radius={7} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                        {q.symbol}
                      </div>
                      <div style={styles.tableSub}>{q.sector}</div>
                    </div>
                    <span className="pill pill-pos num" style={{ fontSize: '0.72rem', padding: '0.18rem 0.52rem' }}>
                      {Math.round(q.score)}/100
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Personal Watchlist Mini Card (only if user has favorites) */}
          {watchlist.length > 0 && (
            <div className="card" style={{ padding: '0.9rem 1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  <span style={{ color: '#f59e0b', display: 'flex' }}><StarIcon size={13} filled /></span>
                  Seus Favoritos
                </span>
                {watchlist.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => navigate(`/comparar?tickers=${watchlist.slice(0, 4).join(',')}`)}
                    style={styles.sideLink}
                  >
                    <ScaleIcon size={12} /> Comparar
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }}>
                {watchlist.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    className="chip-btn mono"
                    style={{ padding: '0.26rem 0.62rem', fontSize: '0.75rem' }}
                    onClick={() => navigate(`/acoes/${sym}`)}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

const styles = {
  pageTitle: {
    margin: 0,
    fontSize: 'clamp(1.25rem, 2.2vw, 1.55rem)',
    fontWeight: 800,
    letterSpacing: '-0.03em',
    color: 'var(--text-primary)',
    lineHeight: 1.2,
  },
  pageSub: {
    margin: '0.22rem 0 0',
    fontSize: '0.82rem',
    color: 'var(--text-muted)',
  },
  searchIcon: {
    paddingLeft: '0.65rem',
    color: 'var(--text-subtle)',
    display: 'flex',
    pointerEvents: 'none',
  },
  searchInput: {
    flex: 1,
    padding: '0.45rem 0.6rem',
    border: 'none',
    background: 'transparent',
    color: 'var(--text-primary)',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.85rem',
    outline: 'none',
    minWidth: 0,
  },
  miniName: {
    fontSize: '0.72rem',
    color: 'var(--text-muted)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 190,
  },
  cellTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.35rem',
  },
  cellLabel: {
    fontSize: '0.7rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--text-muted)',
  },
  sourceTag: {
    fontSize: '0.62rem',
    fontWeight: 700,
    color: 'var(--text-subtle)',
    background: 'var(--bg-surface-subtle)',
    border: '1px solid var(--border-subtle)',
    padding: '0.05rem 0.36rem',
    borderRadius: 4,
  },
  cellVal: {
    fontSize: '1.12rem',
    fontWeight: 800,
    color: 'var(--text-primary)',
    letterSpacing: '-0.02em',
  },
  cellMeta: {
    fontSize: '0.67rem',
    color: 'var(--text-subtle)',
  },
  miniBreadth: {
    flex: 1,
    maxWidth: 92,
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
    display: 'flex',
    background: 'var(--border-subtle)',
  },
  mainCardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    flexWrap: 'wrap',
    borderBottom: '1px solid var(--border-subtle)',
    paddingLeft: '0.35rem',
  },
  tableSub: {
    fontSize: '0.7rem',
    color: 'var(--text-muted)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 155,
  },
  miniChartBtn: {
    appearance: 'none',
    border: '1px solid var(--border-subtle)',
    background: 'var(--bg-surface-subtle)',
    color: 'var(--text-subtle)',
    borderRadius: 5,
    padding: '0.12rem 0.24rem',
    display: 'inline-flex',
    alignItems: 'center',
    cursor: 'pointer',
  },
  sideHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    padding: '0.78rem 0.95rem',
    borderBottom: '1px solid var(--border-subtle)',
    flexWrap: 'wrap',
  },
  sideTitle: {
    margin: 0,
    fontSize: '0.88rem',
    fontWeight: 700,
    color: 'var(--text-primary)',
  },
  sideLink: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--brand)',
    fontSize: '0.74rem',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    padding: 0,
  },
};

export default Home;
