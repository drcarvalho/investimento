import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SearchIcon, StarIcon, RefreshIcon, XIcon, ScaleIcon } from '../components/Icons';
import StockLogo from '../components/StockLogo';
import PageHeader from '../components/ui/PageHeader';
import { ErrorBanner } from '../components/ui/StateBlocks';
import { useWatchlist } from '../hooks/useWatchlist';
import { apiFetch } from '../api';
import { fmtNum, fmtVol } from '../utils/format';

const fmt = fmtNum;

function Assets({ embedded = false }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { watchlist, isStarred, toggle } = useWatchlist();

  const initialTab = ['fii', 'etf'].includes(searchParams.get('type')) ? searchParams.get('type') : 'fii';
  const [assetType, setAssetType] = React.useState(initialTab);
  const [query, setQuery] = React.useState('');
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [sortKey, setSortKey] = React.useState('volume');
  const [sortDir, setSortDir] = React.useState('desc');

  const loadAssets = React.useCallback((type) => {
    setLoading(true);
    setError(null);
    apiFetch(`/api/assets?type=${type}`)
      .then((d) => {
        setItems(d.assets || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  React.useEffect(() => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set('type', assetType);
        return params;
      },
      { replace: true }
    );
    loadAssets(assetType);
  }, [assetType, loadAssets, setSearchParams]);

  const handleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'symbol' ? 'asc' : 'desc');
    }
  };

  const filtered = React.useMemo(() => {
    const q = query.trim().toUpperCase();
    return items
      .filter((i) => !q || i.symbol.includes(q) || (i.name || '').toUpperCase().includes(q))
      .sort((a, b) => {
        const va = a[sortKey] ?? (sortDir === 'asc' ? Infinity : -Infinity);
        const vb = b[sortKey] ?? (sortDir === 'asc' ? Infinity : -Infinity);
        if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
        return sortDir === 'asc' ? va - vb : vb - va;
      });
  }, [items, query, sortKey, sortDir]);

  const arrow = (k) => (sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');
  const upCount = items.filter((i) => (i.change ?? 0) > 0).length;
  const discountedFiis = items.filter((i) => i.pvp != null && i.pvp > 0 && i.pvp < 1).length;
  const highDyFiis = items.filter((i) => i.dy != null && i.dy >= 9).length;

  return (
    <div>
      <PageHeader embedded={embedded}
        title="FIIs e ETFs"
        subtitle="P/VP e DY oficiais da CVM; cotações podem ter atraso."
        actions={(
          <>
            {watchlist.length >= 2 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate(`/comparar?tickers=${watchlist.slice(0, 4).join(',')}`)}
              >
                <ScaleIcon size={14} /> Comparar
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => loadAssets(assetType)}>
              <RefreshIcon size={14} /> Atualizar
            </button>
          </>
        )}
      />

      {/* KPI Summary Strip */}
      {!loading && items.length > 0 && (
        <div className="kpi-grid-responsive">
          <div className="kpi-card">
            <span className="kpi-card-label">{assetType === 'fii' ? 'FIIs Listados' : 'ETFs Listados'}</span>
            <strong className="kpi-card-value">{items.length}</strong>
          </div>
          <div className="kpi-card">
            <span className="kpi-card-label">Em alta hoje</span>
            <strong className="kpi-card-value" style={{ color: 'var(--positive)' }}>{upCount}</strong>
          </div>
          {assetType === 'fii' && (
            <>
              <div className="kpi-card">
                <span className="kpi-card-label">P/VP abaixo de 1</span>
                <strong className="kpi-card-value" style={{ color: 'var(--brand-text)' }}>{discountedFiis}</strong>
              </div>
              <div className="kpi-card">
                <span className="kpi-card-label">DY ≥ 9%</span>
                <strong className="kpi-card-value" style={{ color: 'var(--positive)' }}>{highDyFiis}</strong>
              </div>
            </>
          )}
        </div>
      )}

      {/* Unified Tabs + Inline Search Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border-subtle)', marginBottom: '1.15rem', paddingBottom: '0.25rem' }}>
        <div className="tabs-bar" style={{ borderBottom: 'none', marginBottom: 0 }}>
          <button
            type="button"
            className={`tab-btn ${assetType === 'fii' ? 'active' : ''}`}
            onClick={() => setAssetType('fii')}
          >
            FIIs
          </button>
          <button
            type="button"
            className={`tab-btn ${assetType === 'etf' ? 'active' : ''}`}
            onClick={() => setAssetType('etf')}
          >
            ETFs
          </button>
        </div>

        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
          <span style={styles.searchIcon}><SearchIcon size={15} /></span>
          <input
            type="search"
            inputMode="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={assetType === 'fii' ? 'Buscar FII (MXRF11...)' : 'Buscar ETF (BOVA11...)'}
            aria-label={assetType === 'fii' ? 'Filtrar FII' : 'Filtrar ETF'}
            className="field-input"
            style={{ paddingLeft: '2.35rem', paddingRight: query ? '2.1rem' : '0.78rem' }}
          />
          {query && (
            <button
              type="button"
              className="home-search-clear"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              title="Limpar busca"
            >
              <XIcon size={14} />
            </button>
          )}
        </div>
      </div>

      <ErrorBanner
        message={error ? `Erro ao carregar ativos: ${error}` : null}
        onRetry={() => loadAssets(assetType)}
      />

      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={styles.meta}>
          <span>Exibindo <strong className="num">{filtered.length}</strong> {assetType === 'fii' ? 'FIIs' : 'ETFs'} na B3</span>
        </div>

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 42 }} />)}
          </div>
        ) : (
          <>
          <div className="mobile-cards-list">
            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                  <span>Nenhum ativo encontrado para “{query}”.</span>
                  {query && (
                    <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setQuery('')}>
                      Limpar busca
                    </button>
                  )}
                </div>
              </div>
            ) : (
              filtered.map((item) => {
                const isPos = (item.change ?? 0) >= 0;
                const starred = isStarred(item.symbol);
                return (
                  <div
                    key={`m-${item.symbol}`}
                    className="mobile-asset-card is-clickable"
                    onClick={() => navigate(`/acoes/${item.symbol}`)}
                  >
                    <div className="mobile-asset-top">
                      <div className="mobile-asset-id">
                        <button
                          type="button"
                          className={`star-btn ${starred ? 'starred' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(item.symbol);
                          }}
                          aria-label={starred ? `Remover ${item.symbol} dos favoritos` : `Favoritar ${item.symbol}`}
                          aria-pressed={starred}
                        >
                          <StarIcon size={15} filled={starred} />
                        </button>
                        <StockLogo src={item.logo} symbol={item.symbol} size={30} radius={7} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span className="mono" style={{ fontWeight: 700, fontSize: '0.92rem' }}>{item.symbol}</span>
                            <span className="pill pill-brand" style={{ fontSize: '0.62rem', padding: '0.08rem 0.42rem' }}>
                              {item.assetType.toUpperCase()}
                            </span>
                          </div>
                          <div className="mobile-asset-name">{item.name}</div>
                        </div>
                      </div>
                      <div className="mobile-asset-price">
                        <div className="num" style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                          {item.price != null ? `R$ ${fmt(item.price)}` : '—'}
                        </div>
                        <div
                          className="num"
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: item.change == null ? 'var(--text-subtle)' : isPos ? 'var(--positive)' : 'var(--negative)',
                          }}
                        >
                          {item.change != null ? (
                            <>
                              <span aria-hidden="true">{isPos ? '▲ +' : '▼ '}</span>
                              {fmt(item.change, 2, '%')}
                            </>
                          ) : (
                            '—'
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mobile-asset-metrics cols-3">
                      <div className="mobile-metric-cell">
                        <span className="mobile-metric-label">DY (12m)</span>
                        <span className="mobile-metric-val" style={{ color: item.dy != null ? 'var(--positive)' : 'var(--text-subtle)' }}>
                          {fmt(item.dy, 2, '%')}
                        </span>
                      </div>
                      <div className="mobile-metric-cell">
                        <span className="mobile-metric-label">P/VP</span>
                        <span className="mobile-metric-val">{fmt(item.pvp)}</span>
                      </div>
                      <div className="mobile-metric-cell">
                        <span className="mobile-metric-label">Volume</span>
                        <span className="mobile-metric-val">{fmtVol(item.volume)}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  {[
                    ['symbol', 'Ativo', 'sticky-col'], ['price', 'Cotação', ''], ['change', 'Var. Dia', ''], ['volume', 'Volume', ''],
                  ].map(([key, label, className]) => (
                    <th key={key} className={className} style={{ textAlign: key === 'symbol' ? 'left' : 'right' }}>
                      <button type="button" className="sortable-col" style={{ justifyContent: key === 'symbol' ? 'flex-start' : 'flex-end' }} onClick={() => handleSort(key)} aria-label={`Ordenar por ${label}`}>
                        {label}{arrow(key)}
                      </button>
                    </th>
                  ))}
                  <th style={{ textAlign: 'right' }}>DY (12m)</th>
                  <th style={{ textAlign: 'right' }}>P/VP</th>
                  <th style={{ textAlign: 'center' }}>Classe</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                        <span>Nenhum ativo encontrado para “{query}”.</span>
                        {query && (
                          <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setQuery('')}>
                            Limpar busca
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                filtered.map((item) => {
                  const isPos = (item.change ?? 0) >= 0;
                  const starred = isStarred(item.symbol);
                  return (
                    <tr key={item.symbol} style={{ cursor: 'pointer' }} onClick={() => navigate(`/acoes/${item.symbol}`)}>
                      <td className="sticky-col">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <button
                            type="button"
                            className={`star-btn ${starred ? 'starred' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(item.symbol);
                            }}
                            title={starred ? 'Remover favorito' : 'Favoritar'}
                            aria-label={starred ? `Remover ${item.symbol} dos favoritos` : `Favoritar ${item.symbol}`}
                            aria-pressed={starred}
                          >
                            <StarIcon size={14} filled={starred} />
                          </button>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                            <StockLogo src={item.logo} symbol={item.symbol} size={30} radius={7} />
                            <div style={{ minWidth: 0 }}>
                              <Link
                                to={`/acoes/${item.symbol}`}
                                className="ticker-link"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {item.symbol}
                              </Link>
                              <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>
                                {item.name}
                              </div>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {item.price != null ? `R$ ${fmt(item.price)}` : '—'}
                      </td>
                      <td
                        className="num"
                        style={{
                          textAlign: 'right',
                          fontWeight: 700,
                          color: item.change == null ? 'var(--text-subtle)' : isPos ? 'var(--positive)' : 'var(--negative)',
                        }}
                      >
                        {item.change != null ? (
                          <>
                            <span aria-hidden="true">{isPos ? '▲ +' : '▼ '}</span>
                            {fmt(item.change, 2, '%')}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>{fmtVol(item.volume)}</td>
                      <td className="num" style={{ textAlign: 'right', color: item.dy != null ? 'var(--positive)' : 'var(--text-subtle)' }}>
                        {fmt(item.dy, 2, '%')}
                      </td>
                      <td className="num" style={{ textAlign: 'right', color: item.pvp != null ? 'var(--text-primary)' : 'var(--text-subtle)' }}>
                        {fmt(item.pvp)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="pill pill-brand">{item.assetType.toUpperCase()}</span>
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
    </div>
  );
}

const styles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.75rem' },
  title: { margin: '0 0 0.25rem 0', fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' },
  subtitle: { margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' },
  searchIcon: { position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-subtle)', display: 'flex', pointerEvents: 'none' },
  meta: { padding: '0.85rem 1.1rem', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.84rem', color: 'var(--text-secondary)' },
  kpiRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem', marginBottom: '1.1rem' },
  kpiCard: { padding: '0.9rem 1.1rem', display: 'flex', flexDirection: 'column', gap: '0.18rem' },
  kpiLabel: { fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' },
  kpiVal: { fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)' },
};

export default Assets;

