import React from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtBrl, fmtPct } from '../utils/format';
import { RefreshIcon, ScaleIcon, StarIcon, WalletIcon } from '../components/Icons';
import PriceChart from '../components/PriceChart';
import StockLogo from '../components/StockLogo';
import HomeMacroStrip from '../components/HomeMacroStrip';
import PageHeader from '../components/ui/PageHeader';
import DataFreshness from '../components/DataFreshness';
import { ErrorBanner, EmptyState } from '../components/ui/StateBlocks';
import { useWatchlist } from '../hooks/useWatchlist';
import { apiFetch } from '../api';
import { getB3SessionStatus } from '../utils/marketHours';

/**
 * Hoje: resumo do dia em 10 segundos — faixa macro, seus ativos,
 * altas/baixas e um único gráfico. O resto vive em Explorar/Inteligência.
 */
function Home() {
  const navigate = useNavigate();
  const { watchlist, isStarred, toggle } = useWatchlist();

  const [market, setMarket] = React.useState(null);
  const [macro, setMacro] = React.useState([]);
  const [rankings, setRankings] = React.useState(null);
  const [allStocks, setAllStocks] = React.useState([]);
  const [portfolioSymbols, setPortfolioSymbols] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [spotlightSymbol, setSpotlightSymbol] = React.useState('PETR4');
  const sessionStatus = getB3SessionStatus();

  const fetchAll = React.useCallback((manual = false) => {
    if (manual) setRefreshing(true);
    setError(null);
    const opts = manual ? { bypassCache: true } : {};
    Promise.all([
      apiFetch('/api/market', opts),
      apiFetch('/api/rankings', opts).catch(() => null),
      apiFetch('/api/indicators', opts).catch(() => ({ stocks: [] })),
      apiFetch('/api/macro', opts).catch(() => ({ indicators: [] })),
      apiFetch('/api/investments/summary', { ...opts, skipAuthPrompt: true }).catch(() => null),
    ])
      .then(([marketData, rankingsData, indData, macroData, portfolioData]) => {
        setMarket(marketData);
        setRankings(rankingsData);
        setAllStocks(indData?.stocks || []);
        setMacro(macroData?.indicators || []);
        setPortfolioSymbols((portfolioData?.positions || []).map((p) => p.symbol).filter(Boolean));
        setLoading(false);
        setRefreshing(false);
      })
      .catch(() => {
        setError('Não foi possível atualizar os dados do mercado agora. Tente novamente em instantes.');
        setLoading(false);
        setRefreshing(false);
      });
  }, []);

  React.useEffect(() => {
    fetchAll();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchAll(false);
    }, 60000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  const stockBySymbol = React.useMemo(
    () => Object.fromEntries(allStocks.map((s) => [s.symbol, s])),
    [allStocks]
  );

  const mySymbols = React.useMemo(
    () => [...new Set([...portfolioSymbols, ...watchlist])].slice(0, 12),
    [portfolioSymbols, watchlist]
  );

  React.useEffect(() => {
    if (mySymbols.length > 0 && spotlightSymbol === 'PETR4' && !mySymbols.includes('PETR4')) {
      setSpotlightSymbol(mySymbols[0]);
    }
    // Só ajusta o gráfico inicial para o primeiro ativo do usuário.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mySymbols.length > 0]);

  const totalStocks = market?.summary?.totalStocks || 1;
  const upPct = market ? Math.round((market.summary.stocksUp / totalStocks) * 100) : 50;
  const downPct = market ? Math.round((market.summary.stocksDown / totalStocks) * 100) : 50;
  const sentiment =
    upPct >= 58
      ? { label: 'Comprador', cls: 'pill-pos' }
      : downPct >= 58
        ? { label: 'Vendedor', cls: 'pill-neg' }
        : { label: 'Neutro', cls: 'pill-neutral' };

  const macroMap = Object.fromEntries(macro.map((m) => [m.key, m]));
  const orderedMacro = [macroMap.ptax_usd, macroMap.selic, macroMap.ipca_12m, macroMap.ipca_mensal].filter(Boolean);

  const spotlightMeta = stockBySymbol[spotlightSymbol] || null;
  const chartTickers = [...new Set([...mySymbols.slice(0, 4), 'PETR4', 'VALE3', 'ITUB4'])].slice(0, 4);

  const renderMoverList = (items, positive) => {
    if (loading) {
      return (
        <div style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton" style={{ height: 40 }} />
          ))}
        </div>
      );
    }
    if (!items || items.length === 0) {
      return (
        <div style={{ padding: '1.4rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Sem dados disponíveis no momento.
        </div>
      );
    }
    return items.slice(0, 5).map((item) => (
      <div
        key={item.symbol}
        role="button"
        tabIndex={0}
        className="ranking-row"
        style={{ padding: '0.6rem 0.95rem' }}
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
          <div className="mono" style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
            {item.symbol}
          </div>
          <div style={styles.sub}>{item.name}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div
            className="num"
            style={{ fontWeight: 700, fontSize: '0.84rem', color: positive ? 'var(--positive)' : 'var(--negative)' }}
          >
            {item.value}
          </div>
          {typeof item.price === 'number' && (
            <div className="num" style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
              {fmtBrl(item.price)}
            </div>
          )}
        </div>
      </div>
    ));
  };

  return (
    <div>
      <PageHeader
        eyebrow="B3 · Seu dia em 10 segundos"
        title="Hoje"
        subtitle="Como está o mercado e como estão os seus ativos — sem ruído."
        badge={
          <span className={`editorial-live-tag ${sessionStatus.open ? 'is-open' : 'is-closed'}`} title={sessionStatus.detail}>
            <span className={sessionStatus.open ? 'live-dot' : 'closed-dot'} style={{ width: 6, height: 6 }} />
            {sessionStatus.label}
          </span>
        }
        meta={
          <DataFreshness
            source="B3 · Banco Central"
            delayLabel="cotações podem ter atraso"
            updatedAt={market?.updatedAt || market?.asOf || null}
          />
        }
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fetchAll(true)}
            disabled={refreshing}
            aria-label="Atualizar dados de hoje"
          >
            <RefreshIcon size={14} />
            <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => fetchAll(true)} />

      <HomeMacroStrip
        market={market}
        loading={loading}
        sentiment={sentiment}
        upPct={upPct}
        downPct={downPct}
        orderedMacro={orderedMacro}
      />

      <section className="card" style={{ overflow: 'hidden', marginBottom: '1.25rem' }} aria-label="Seus ativos hoje">
        <div style={styles.sideHeader}>
          <h2 style={styles.sideTitle}>Seus ativos hoje</h2>
          {mySymbols.length >= 2 && (
            <button
              type="button"
              style={styles.sideLink}
              onClick={() => navigate(`/comparar?tickers=${mySymbols.slice(0, 4).join(',')}`)}
            >
              <ScaleIcon size={12} /> Comparar
            </button>
          )}
        </div>
        {loading ? (
          <div style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 42 }} />
            ))}
          </div>
        ) : mySymbols.length === 0 ? (
          <EmptyState
            title="Sua tela Hoje ainda está vazia"
            description="Favorite ativos com a estrela ou importe sua carteira para acompanhar aqui, todo dia, só o que é seu."
            action={
              <div style={{ display: 'flex', gap: '0.55rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/explorar')}>
                  Explorar ativos
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate('/carteira?tab=movimentacoes')}
                >
                  <WalletIcon size={14} /> Importar carteira
                </button>
              </div>
            }
          />
        ) : (
          mySymbols.map((sym) => {
            const info = stockBySymbol[sym];
            const inPortfolio = portfolioSymbols.includes(sym);
            return (
              <div
                key={sym}
                role="button"
                tabIndex={0}
                className="ranking-row"
                style={{ padding: '0.62rem 0.95rem' }}
                onClick={() => navigate(`/acoes/${sym}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/acoes/${sym}`);
                  }
                }}
              >
                <StockLogo src={info?.logo} symbol={sym} size={30} radius={8} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                    {sym}
                    {inPortfolio && (
                      <span className="pill pill-brand" style={{ marginLeft: '0.45rem', fontSize: '0.64rem' }}>
                        na carteira
                      </span>
                    )}
                  </div>
                  <div style={styles.sub}>{info?.name || ''}</div>
                </div>
                <div style={{ textAlign: 'right', marginRight: '0.4rem' }}>
                  <div className="num" style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                    {typeof info?.price === 'number' ? fmtBrl(info.price) : '—'}
                  </div>
                  {typeof info?.change === 'number' && (
                    <div
                      className="num"
                      style={{ fontSize: '0.74rem', fontWeight: 700, color: info.change >= 0 ? 'var(--positive)' : 'var(--negative)' }}
                    >
                      {fmtPct(info.change, 2, { signed: true })} hoje
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-pressed={isStarred(sym)}
                  aria-label={isStarred(sym) ? `Remover ${sym} dos favoritos` : `Favoritar ${sym}`}
                  title={isStarred(sym) ? 'Remover dos favoritos' : 'Favoritar'}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(sym);
                  }}
                  style={{ color: isStarred(sym) ? 'var(--gold)' : 'var(--text-subtle)' }}
                >
                  <StarIcon size={15} filled={isStarred(sym)} />
                </button>
              </div>
            );
          })
        )}
      </section>

      <div className="ds-bento-hero">
        <section className="spotlight-card" style={{ marginBottom: 0 }} aria-label="Gráfico em destaque">
          <div className="spotlight-topbar">
            <div className="spotlight-tickers" role="group" aria-label="Selecionar ativo para o gráfico">
              {chartTickers.map((sym) => {
                const chg = stockBySymbol[sym]?.change;
                return (
                  <button
                    key={sym}
                    type="button"
                    className={`spotlight-ticker-btn ${spotlightSymbol === sym ? 'active' : ''}`}
                    onClick={() => setSpotlightSymbol(sym)}
                    aria-pressed={spotlightSymbol === sym}
                  >
                    <span className="mono">{sym}</span>
                    {typeof chg === 'number' && (
                      <span className="num" style={{ fontSize: '0.72rem', color: chg >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                        {fmtPct(chg, 1, { signed: true })}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/acoes/${spotlightSymbol}`)}>
              Ficha de {spotlightSymbol} →
            </button>
          </div>
          {spotlightMeta?.name && (
            <div style={{ padding: '0.7rem 1.05rem 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>{spotlightMeta.name}</strong>
              {typeof spotlightMeta.price === 'number' && (
                <span className="num"> · {fmtBrl(spotlightMeta.price)}</span>
              )}
            </div>
          )}
          <div style={{ padding: '0.7rem 1.05rem 0.85rem' }}>
            <PriceChart symbol={spotlightSymbol} compact embedded defaultRange="3mo" />
          </div>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card" style={{ overflow: 'hidden' }} aria-label="Maiores altas do dia">
            <div style={styles.sideHeader}>
              <h2 style={styles.sideTitle}>Altas do dia</h2>
              <button type="button" style={styles.sideLink} onClick={() => navigate('/explorar?tab=acoes')}>
                Explorar →
              </button>
            </div>
            {renderMoverList(rankings?.maioresAltas, true)}
          </section>
          <section className="card" style={{ overflow: 'hidden' }} aria-label="Maiores baixas do dia">
            <div style={styles.sideHeader}>
              <h2 style={styles.sideTitle}>Baixas do dia</h2>
            </div>
            {renderMoverList(rankings?.maioresBaixas, false)}
          </section>
        </div>
      </div>
    </div>
  );
}

const styles = {
  sub: {
    fontSize: '0.74rem',
    color: 'var(--text-muted)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 220,
  },
  sideHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    padding: '0.82rem 1rem',
    borderBottom: '1px solid var(--border-subtle)',
    background: 'var(--bg-surface-subtle)',
    flexWrap: 'wrap',
  },
  sideTitle: { margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' },
  sideLink: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--brand-text)',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    padding: 0,
  },
};

export default Home;
