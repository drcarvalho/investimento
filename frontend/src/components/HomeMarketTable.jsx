import { Link, useNavigate } from 'react-router-dom';
import MarketHeatmap from './MarketHeatmap';
import SectorPerformance from './SectorPerformance';
import ViabilityBadge from './ViabilityBadge';
import StockLogo from './StockLogo';
import { StarIcon, BarChartIcon } from './Icons';
import { fmtNum, fmtVol } from '../utils/format';

export default function HomeMarketTable({
  marketTabs,
  quickFilters,
  marketTab,
  setMarketTab,
  loading,
  allStocks,
  visibleStocks,
  totalMatchingCount,
  tableQuery,
  setTableQuery,
  spotlightSymbol,
  stockFilter,
  setStockFilter,
  tableDensity,
  setTableDensity,
  sortCol,
  handleSort,
  sortArrow,
  isStarred,
  toggle,
  setSpotlightSymbol,
  fetchAll,
  fiis,
  fiisLoaded,
  fiisError,
  setFiisLoaded,
  etfs,
  etfsLoaded,
  etfsError,
  setEtfsLoaded,
  market,
}) {
  const navigate = useNavigate();
  const MARKET_TABS = marketTabs;
  const QUICK_FILTERS = quickFilters;

  // Tabbed Market Quotes, Fundamentals, Sectors & Heatmap
  return (
          <section className="card" style={{ overflow: 'hidden' }} aria-label="Cotações e fundamentos da B3">
            <div style={styles.mainCardHeader}>
              <div
                className="tabs-bar"
                role="tablist"
                aria-label="Classes de ativos e visões da B3"
                style={{ marginBottom: 0, borderBottom: 'none' }}
                onKeyDown={(e) => {
                  const idx = MARKET_TABS.findIndex((t) => t.key === marketTab);
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setMarketTab(MARKET_TABS[(idx + 1) % MARKET_TABS.length].key);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setMarketTab(MARKET_TABS[(idx - 1 + MARKET_TABS.length) % MARKET_TABS.length].key);
                  }
                }}
              >
                {MARKET_TABS.map((t) => (
                  <button
                    key={t.key}
                    id={`portal-tab-${t.key}`}
                    type="button"
                    role="tab"
                    aria-selected={marketTab === t.key}
                    aria-controls={`portal-panel-${t.key}`}
                    tabIndex={marketTab === t.key ? 0 : -1}
                    className={`tab-btn ${marketTab === t.key ? 'active' : ''}`}
                    style={{ padding: '0.76rem 0.9rem', fontSize: '0.83rem' }}
                    onClick={() => setMarketTab(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm desktop-only-inline"
                style={{ marginRight: '0.9rem' }}
                onClick={() => navigate(marketTab === 'fiis' || marketTab === 'etfs' ? '/explorar?tab=fiis' : '/explorar?tab=acoes')}
              >
                {marketTab === 'fiis'
                  ? 'Todos os FIIs →'
                  : marketTab === 'etfs'
                  ? 'Todos os ETFs →'
                  : 'Screening completo →'}
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 38 }} />
                ))}
              </div>
            ) : marketTab === 'acoes' ? (
              <div id="portal-panel-acoes" role="tabpanel" aria-labelledby="portal-tab-acoes">
                {/* Oceans14 / UOL Quick Filter Bar */}
                <div className="portal-filter-bar">
                  <div className="mobile-hscroll" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', maxWidth: '100%' }}>
                    {QUICK_FILTERS.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className={`chip-btn ${stockFilter === f.key ? 'active' : ''}`}
                        style={{ padding: '0.24rem 0.6rem', fontSize: '0.73rem' }}
                        onClick={() => setStockFilter(f.key)}
                        aria-pressed={stockFilter === f.key}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-subtle)' }}>
                      {visibleStocks.length} de {totalMatchingCount ?? visibleStocks.length}
                    </span>
                    <div className="segmented-tabs desktop-only-inline" role="group" aria-label="Densidade da tabela">
                      <button
                        type="button"
                        className={`segmented-tab ${tableDensity === 'compact' ? 'active' : ''}`}
                        onClick={() => {
                          setTableDensity('compact');
                          try { localStorage.setItem('investanalytics_density', 'compact'); } catch {}
                        }}
                      >
                        Compacta
                      </button>
                      <button
                        type="button"
                        className={`segmented-tab ${tableDensity === 'comfortable' ? 'active' : ''}`}
                        onClick={() => {
                          setTableDensity('comfortable');
                          try { localStorage.setItem('investanalytics_density', 'comfortable'); } catch {}
                        }}
                      >
                        Confortável
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mobile-cards-list">
                  {visibleStocks.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '1.8rem 1rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      {allStocks.length === 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                          <span>Não foi possível carregar as ações no momento.</span>
                          <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => fetchAll(true)}>
                            Tentar novamente
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                          <span>Nenhuma ação atende aos filtros selecionados.</span>
                          {(stockFilter !== 'all' || tableQuery) && (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ fontSize: '0.78rem' }}
                              onClick={() => {
                                setStockFilter('all');
                                setTableQuery?.('');
                              }}
                            >
                              Limpar filtros
                            </button>
                          )}
                          {tableQuery && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ fontSize: '0.78rem' }}
                              onClick={() => navigate('/explorar?tab=acoes')}
                            >
                              Buscar “{tableQuery}” na B3 →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    visibleStocks.map((s) => {
                      const isPos = (s.change ?? 0) >= 0;
                      const starred = isStarred(s.symbol);
                      const isSpotlight = s.symbol === spotlightSymbol;
                      return (
                        <div
                          key={`m-${s.symbol}`}
                          className={`mobile-asset-card is-clickable ${isSpotlight ? 'row-spotlight' : ''}`}
                          onClick={() => navigate(`/acoes/${s.symbol}`)}
                        >
                          <div className="mobile-asset-top">
                            <div className="mobile-asset-id">
                              <button
                                type="button"
                                className={`star-btn ${starred ? 'starred' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggle(s.symbol);
                                }}
                                aria-label={starred ? `Remover ${s.symbol} dos favoritos` : `Favoritar ${s.symbol}`}
                                aria-pressed={starred}
                              >
                                <StarIcon size={15} filled={starred} />
                              </button>
                              <StockLogo src={s.logo} symbol={s.symbol} size={30} radius={7} />
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                  <span className="mono" style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                                    {s.symbol}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSpotlightSymbol(s.symbol);
                                    }}
                                    aria-label={`Ver gráfico de ${s.symbol} no destaque`}
                                    aria-pressed={isSpotlight}
                                    style={{
                                      ...styles.miniChartBtn,
                                      minWidth: 28,
                                      minHeight: 26,
                                      ...(isSpotlight
                                        ? { background: 'var(--brand)', borderColor: 'var(--brand)', color: 'var(--brand-ink)' }
                                        : null),
                                    }}
                                  >
                                    <BarChartIcon size={13} />
                                  </button>
                                </div>
                                <div className="mobile-asset-name">{s.name}</div>
                              </div>
                            </div>
                            <div className="mobile-asset-price">
                              <div className="num" style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                                {s.price != null ? `R$ ${fmtNum(s.price)}` : '—'}
                              </div>
                              <div
                                className="num"
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  color: s.change == null ? 'var(--text-subtle)' : isPos ? 'var(--positive)' : 'var(--negative)',
                                }}
                              >
                                {s.change != null ? `${isPos ? '+' : ''}${fmtNum(s.change, 2, '%')}` : '—'}
                              </div>
                            </div>
                          </div>

                          <div className="mobile-asset-metrics">
                            <div className="mobile-metric-cell">
                              <span className="mobile-metric-label">P/L</span>
                              <span className="mobile-metric-val">{fmtNum(s.valuation?.pl)}</span>
                            </div>
                            <div className="mobile-metric-cell">
                              <span className="mobile-metric-label">P/VP</span>
                              <span className="mobile-metric-val">{fmtNum(s.valuation?.pvp)}</span>
                            </div>
                            <div className="mobile-metric-cell">
                              <span className="mobile-metric-label">DY</span>
                              <span
                                className="mobile-metric-val"
                                style={{ color: (s.valuation?.dividendYield ?? 0) >= 6 ? 'var(--positive)' : 'var(--text-primary)' }}
                              >
                                {fmtNum(s.valuation?.dividendYield, 2, '%')}
                              </span>
                            </div>
                            <div className="mobile-metric-cell">
                              <span className="mobile-metric-label">ROE</span>
                              <span
                                className="mobile-metric-val"
                                style={{ color: (s.rentabilidade?.roe ?? 0) >= 15 ? 'var(--positive)' : 'var(--text-primary)' }}
                              >
                                {fmtNum(s.rentabilidade?.roe, 1, '%')}
                              </span>
                            </div>
                          </div>

                          <div className="mobile-asset-footer">
                            <ViabilityBadge viability={s.viability} />
                            {s.fairValue?.grahamUpside != null && (
                              <span
                                className={`pill num ${s.fairValue.grahamUpside >= 0 ? 'pill-pos' : 'pill-neg'}`}
                                style={{ fontSize: '0.68rem', padding: '0.14rem 0.45rem' }}
                              >
                                Graham {s.fairValue.grahamUpside >= 0 ? '+' : ''}
                                {fmtNum(s.fairValue.grahamUpside, 0, '%')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
                  <table className={`data-table ${tableDensity}`} style={{ minWidth: '760px' }}>
                    <thead>
                      <tr>
                        <th className="sticky-col" style={{ minWidth: 185 }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'symbol' ? 'active' : ''}`} onClick={() => handleSort('symbol')}>
                            Ativo {sortArrow('symbol')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'price' ? 'active' : ''}`} onClick={() => handleSort('price')}>
                            Cotação {sortArrow('price')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'change' ? 'active' : ''}`} onClick={() => handleSort('change')}>
                            Dia {sortArrow('change')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'pl' ? 'active' : ''}`} onClick={() => handleSort('pl')}>
                            P/L {sortArrow('pl')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'pvp' ? 'active' : ''}`} onClick={() => handleSort('pvp')}>
                            P/VP {sortArrow('pvp')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'dy' ? 'active' : ''}`} onClick={() => handleSort('dy')}>
                            DY {sortArrow('dy')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'roe' ? 'active' : ''}`} onClick={() => handleSort('roe')}>
                            ROE {sortArrow('roe')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className={`sort-th-btn ${sortCol === 'graham' ? 'active' : ''}`}
                            onClick={() => handleSort('graham')}
                            title="Margem de segurança estimada pela fórmula de Benjamin Graham"
                          >
                            Graham {sortArrow('graham')}
                          </button>
                        </th>
                        <th style={{ textAlign: 'center' }}>
                          <button type="button" className={`sort-th-btn ${sortCol === 'score' ? 'active' : ''}`} onClick={() => handleSort('score')}>
                            Saúde {sortArrow('score')}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleStocks.length === 0 ? (
                        <tr>
                          <td colSpan={9} style={{ textAlign: 'center', padding: '1.8rem', color: 'var(--text-muted)' }}>
                            {allStocks.length === 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                                <span>Não foi possível carregar a tabela de ações no momento.</span>
                                <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => fetchAll(true)}>
                                  Tentar novamente
                                </button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                                <span>Nenhuma ação atende aos filtros selecionados.</span>
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                                  {(stockFilter !== 'all' || tableQuery) && (
                                    <button
                                      type="button"
                                      className="btn btn-ghost"
                                      style={{ fontSize: '0.78rem' }}
                                      onClick={() => {
                                        setStockFilter('all');
                                        setTableQuery?.('');
                                      }}
                                    >
                                      Limpar filtros
                                    </button>
                                  )}
                                  {tableQuery && (
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      style={{ fontSize: '0.78rem' }}
                                      onClick={() => navigate('/explorar?tab=acoes')}
                                    >
                                      Buscar “{tableQuery}” na B3 →
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : (
                        visibleStocks.map((s) => {
                          const isPos = (s.change ?? 0) >= 0;
                          const starred = isStarred(s.symbol);
                          const gUp = s.fairValue?.grahamUpside;
                          const isSpotlight = s.symbol === spotlightSymbol;
                          return (
                            <tr
                              key={s.symbol}
                              className={isSpotlight ? 'row-spotlight' : undefined}
                              style={{ cursor: 'pointer' }}
                              onClick={() => navigate(`/acoes/${s.symbol}`)}
                            >
                              <td className="sticky-col">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                  <button
                                    type="button"
                                    className={`star-btn ${starred ? 'starred' : ''}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggle(s.symbol);
                                    }}
                                    title={starred ? 'Remover favorito' : 'Favoritar'}
                                    aria-label={starred ? `Remover ${s.symbol} dos favoritos` : `Favoritar ${s.symbol}`}
                                    aria-pressed={starred}
                                  >
                                    <StarIcon size={13} filled={starred} />
                                  </button>
                                  <StockLogo src={s.logo} symbol={s.symbol} size={26} radius={6} />
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                      <Link
                                        to={`/acoes/${s.symbol}`}
                                        className="ticker-link"
                                        style={{ fontSize: '0.83rem' }}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {s.symbol}
                                      </Link>
                                      {s.livePrice === false && (
                                        <span
                                          className="mono"
                                          title="Cotação/indicador de referência (base estática). Atualize quando a B3 estiver disponível."
                                          style={{
                                            fontSize: '0.58rem',
                                            fontWeight: 700,
                                            color: 'var(--warning)',
                                            background: 'var(--warning-soft)',
                                            padding: '0.04rem 0.28rem',
                                            borderRadius: 3,
                                          }}
                                        >
                                          REF
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSpotlightSymbol(s.symbol);
                                        }}
                                        title={`Ver gráfico de ${s.symbol} acima`}
                                        aria-label={`Ver gráfico de ${s.symbol} no destaque`}
                                        aria-pressed={isSpotlight}
                                        style={{
                                          ...styles.miniChartBtn,
                                          ...(isSpotlight
                                            ? {
                                                background: 'var(--brand)',
                                                borderColor: 'var(--brand)',
                                                color: 'var(--brand-ink)',
                                              }
                                            : null),
                                        }}
                                      >
                                        <BarChartIcon size={12} />
                                      </button>
                                    </div>
                                    <div style={styles.tableSub}>{s.name}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                                {s.price != null ? `R$ ${fmtNum(s.price)}` : '—'}
                              </td>
                              <td
                                className="num"
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  color: s.change == null ? 'var(--text-subtle)' : isPos ? 'var(--positive)' : 'var(--negative)',
                                }}
                              >
                                {s.change != null ? `${isPos ? '+' : ''}${fmtNum(s.change, 2, '%')}` : '—'}
                              </td>
                              <td className="num" style={{ textAlign: 'right' }}>{fmtNum(s.valuation?.pl)}</td>
                              <td className="num" style={{ textAlign: 'right' }}>{fmtNum(s.valuation?.pvp)}</td>
                              <td
                                className="num"
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 600,
                                  color: (s.valuation?.dividendYield ?? 0) >= 6 ? 'var(--positive)' : 'var(--text-primary)',
                                }}
                              >
                                {fmtNum(s.valuation?.dividendYield, 2, '%')}
                              </td>
                              <td
                                className="num"
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 600,
                                  color: (s.rentabilidade?.roe ?? 0) >= 15 ? 'var(--positive)' : 'var(--text-primary)',
                                }}
                              >
                                {fmtNum(s.rentabilidade?.roe, 1, '%')}
                              </td>
                              <td className="num" style={{ textAlign: 'right' }}>
                                {gUp != null ? (
                                  <span
                                    className={`pill num ${gUp >= 0 ? 'pill-pos' : 'pill-neg'}`}
                                    style={{ fontSize: '0.69rem', padding: '0.12rem 0.44rem' }}
                                    title={`Preço Justo Graham: R$ ${fmtNum(s.fairValue.grahamPrice)}`}
                                  >
                                    {gUp >= 0 ? '+' : ''}
                                    {fmtNum(gUp, 0, '%')}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <ViabilityBadge viability={s.viability} />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {allStocks.length > 0 && (
                  <div className="table-footer-bar">
                    <span>
                      Mostrando <strong className="num">{visibleStocks.length}</strong> de{' '}
                      <strong className="num">{totalMatchingCount ?? allStocks.length}</strong> empresas filtradas
                      {allStocks.length > visibleStocks.length ? ' (principais por capitalização/ranking)' : ''}.
                    </span>
                    <Link to="/explorar?tab=acoes" className="footer-link">
                      Explorar todas no Screening completo →
                    </Link>
                  </div>
                )}
              </div>
            ) : marketTab === 'fiis' ? (
              <div id="portal-panel-fiis" role="tabpanel" aria-labelledby="portal-tab-fiis">
                <div className="mobile-cards-list">
                  {fiis.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      {!fiisLoaded ? (
                        'Carregando fundos imobiliários...'
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                          <span>{fiisError ? 'Falha temporária ao carregar FIIs.' : 'Nenhum FII disponível no momento.'}</span>
                          <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setFiisLoaded(false)}>
                            Tentar novamente
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {fiis.map((f) => {
                        const isPos = (f.change ?? 0) >= 0;
                        return (
                          <div
                            key={`mfii-${f.symbol}`}
                            className="mobile-asset-card is-clickable"
                            onClick={() => navigate(`/acoes/${f.symbol}`)}
                          >
                            <div className="mobile-asset-top">
                              <div className="mobile-asset-id">
                                <StockLogo src={f.logo} symbol={f.symbol} size={30} radius={7} />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                    {f.symbol}
                                  </div>
                                  <div className="mobile-asset-name">{f.sector || f.name}</div>
                                </div>
                              </div>
                              <div className="mobile-asset-price">
                                <div className="num" style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                  {f.price != null ? `R$ ${fmtNum(f.price)}` : '—'}
                                </div>
                                <div className="num" style={{ fontSize: '0.74rem', fontWeight: 700, color: isPos ? 'var(--positive)' : 'var(--negative)' }}>
                                  {f.change != null ? `${isPos ? '+' : ''}${fmtNum(f.change, 2, '%')}` : '—'}
                                </div>
                              </div>
                            </div>
                            <div className="mobile-asset-metrics cols-2">
                              <div className="mobile-metric-cell">
                                <span className="mobile-metric-label">P/VP (CVM)</span>
                                <span className="mobile-metric-val" style={{ color: f.pvp != null && f.pvp < 1 ? 'var(--positive)' : 'var(--text-primary)' }}>
                                  {fmtNum(f.pvp)}
                                </span>
                              </div>
                              <div className="mobile-metric-cell">
                                <span className="mobile-metric-label">DY Anual.</span>
                                <span className="mobile-metric-val" style={{ color: (f.dy ?? 0) >= 9 ? 'var(--positive)' : 'var(--text-primary)' }}>
                                  {fmtNum(f.dy, 2, '%')}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div className="table-footer-bar">
                        <Link to="/explorar?tab=fiis&type=fii" className="footer-link">
                          Explorar todos os FIIs →
                        </Link>
                      </div>
                    </>
                  )}
                </div>
                <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
                <table className="data-table compact" style={{ minWidth: '580px' }}>
                  <thead>
                    <tr>
                      <th className="sticky-col" style={{ minWidth: 190 }}>Fundo Imobiliário</th>
                      <th style={{ textAlign: 'right' }}>Cotação</th>
                      <th style={{ textAlign: 'right' }}>Dia</th>
                      <th style={{ textAlign: 'right' }}>P/VP (CVM)</th>
                      <th style={{ textAlign: 'right' }}>DY Anual.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fiis.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          {!fiisLoaded ? (
                            'Carregando fundos imobiliários...'
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                              <span>{fiisError ? 'Falha temporária ao carregar FIIs.' : 'Nenhum FII disponível no momento.'}</span>
                              <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setFiisLoaded(false)}>
                                Tentar novamente
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ) : (
                      fiis.map((f) => {
                        const isPos = (f.change ?? 0) >= 0;
                        return (
                          <tr key={f.symbol} style={{ cursor: 'pointer' }} onClick={() => navigate(`/acoes/${f.symbol}`)}>
                            <td className="sticky-col">
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                                <StockLogo src={f.logo} symbol={f.symbol} size={28} radius={7} />
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{f.symbol}</div>
                                  <div style={styles.tableSub}>{f.sector || f.name}</div>
                                </div>
                              </div>
                            </td>
                            <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                              {f.price != null ? `R$ ${fmtNum(f.price)}` : '—'}
                            </td>
                            <td
                              className="num"
                              style={{
                                textAlign: 'right',
                                fontWeight: 700,
                                color: isPos ? 'var(--positive)' : 'var(--negative)',
                              }}
                            >
                              {f.change != null ? `${isPos ? '+' : ''}${fmtNum(f.change, 2, '%')}` : '—'}
                            </td>
                            <td
                              className="num"
                              style={{
                                textAlign: 'right',
                                fontWeight: 600,
                                color: f.pvp != null && f.pvp < 1 ? 'var(--positive)' : 'var(--text-primary)',
                              }}
                            >
                              {fmtNum(f.pvp)}
                            </td>
                            <td
                              className="num"
                              style={{
                                textAlign: 'right',
                                fontWeight: 700,
                                color: (f.dy ?? 0) >= 9 ? 'var(--positive)' : 'var(--text-primary)',
                              }}
                            >
                              {fmtNum(f.dy, 2, '%')}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>
                {fiis.length > 0 && (
                  <div className="table-footer-bar desktop-only-inline" style={{ display: 'flex' }}>
                    <span>Mostrando os <strong className="num">{fiis.length}</strong> principais FIIs por liquidez.</span>
                    <Link to="/explorar?tab=fiis&type=fii" className="footer-link">
                      Explorar todos os FIIs →
                    </Link>
                  </div>
                )}
              </div>
            ) : marketTab === 'etfs' ? (
              <div id="portal-panel-etfs" role="tabpanel" aria-labelledby="portal-tab-etfs">
                <div className="mobile-cards-list">
                  {etfs.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      {!etfsLoaded ? (
                        'Carregando ETFs...'
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                          <span>{etfsError ? 'Falha temporária ao carregar ETFs.' : 'Nenhum ETF disponível no momento.'}</span>
                          <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setEtfsLoaded(false)}>
                            Tentar novamente
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {etfs.map((etf) => {
                        const isPos = (etf.change ?? 0) >= 0;
                        return (
                          <div
                            key={`metf-${etf.symbol}`}
                            className="mobile-asset-card is-clickable"
                            onClick={() => navigate(`/acoes/${etf.symbol}`)}
                          >
                            <div className="mobile-asset-top">
                              <div className="mobile-asset-id">
                                <StockLogo src={etf.logo} symbol={etf.symbol} size={30} radius={7} />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                    {etf.symbol}
                                  </div>
                                  <div className="mobile-asset-name">{etf.name}</div>
                                </div>
                              </div>
                              <div className="mobile-asset-price">
                                <div className="num" style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                  {etf.price != null ? `R$ ${fmtNum(etf.price)}` : '—'}
                                </div>
                                <div className="num" style={{ fontSize: '0.74rem', fontWeight: 700, color: isPos ? 'var(--positive)' : 'var(--negative)' }}>
                                  {etf.change != null ? `${isPos ? '+' : ''}${fmtNum(etf.change, 2, '%')}` : '—'}
                                </div>
                              </div>
                            </div>
                            <div className="mobile-asset-footer" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              <span>Volume no pregão</span>
                              <strong className="num" style={{ color: 'var(--text-secondary)' }}>{fmtVol(etf.volume)}</strong>
                            </div>
                          </div>
                        );
                      })}
                      <div className="table-footer-bar">
                        <Link to="/explorar?tab=fiis&type=etf" className="footer-link">
                          Explorar todos os ETFs →
                        </Link>
                      </div>
                    </>
                  )}
                </div>
                <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
                <table className="data-table compact" style={{ minWidth: '520px' }}>
                  <thead>
                    <tr>
                      <th className="sticky-col" style={{ minWidth: 200 }}>ETF</th>
                      <th style={{ textAlign: 'right' }}>Cotação</th>
                      <th style={{ textAlign: 'right' }}>Dia</th>
                      <th style={{ textAlign: 'right' }}>Volume</th>
                    </tr>
                  </thead>
                  <tbody>
                    {etfs.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          {!etfsLoaded ? (
                            'Carregando ETFs...'
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                              <span>{etfsError ? 'Falha temporária ao carregar ETFs.' : 'Nenhum ETF disponível no momento.'}</span>
                              <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setEtfsLoaded(false)}>
                                Tentar novamente
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ) : (
                      etfs.map((etf) => {
                        const isPos = (etf.change ?? 0) >= 0;
                        return (
                          <tr key={etf.symbol} style={{ cursor: 'pointer' }} onClick={() => navigate(`/acoes/${etf.symbol}`)}>
                            <td className="sticky-col">
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                                <StockLogo src={etf.logo} symbol={etf.symbol} size={28} radius={7} />
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{etf.symbol}</div>
                                  <div style={styles.tableSub}>{etf.name}</div>
                                </div>
                              </div>
                            </td>
                            <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                              {etf.price != null ? `R$ ${fmtNum(etf.price)}` : '—'}
                            </td>
                            <td
                              className="num"
                              style={{
                                textAlign: 'right',
                                fontWeight: 700,
                                color: isPos ? 'var(--positive)' : 'var(--negative)',
                              }}
                            >
                              {etf.change != null ? `${isPos ? '+' : ''}${fmtNum(etf.change, 2, '%')}` : '—'}
                            </td>
                            <td className="num" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                              {fmtVol(etf.volume)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>
                {etfs.length > 0 && (
                  <div className="table-footer-bar desktop-only-inline" style={{ display: 'flex' }}>
                    <span>Mostrando os <strong className="num">{etfs.length}</strong> principais ETFs da B3.</span>
                    <Link to="/explorar?tab=fiis&type=etf" className="footer-link">
                      Explorar todos os ETFs →
                    </Link>
                  </div>
                )}
              </div>
            ) : marketTab === 'setores' ? (
              <div id="portal-panel-setores" role="tabpanel" aria-labelledby="portal-tab-setores">
                <SectorPerformance sectors={market?.sectors || []} />
              </div>
            ) : (
              <div id="portal-panel-mapa" role="tabpanel" aria-labelledby="portal-tab-mapa" style={{ padding: '0.75rem' }}>
                <MarketHeatmap items={market?.heatmap || []} />
              </div>
            )}
          </section>
  );
}

const styles = {
  mainCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.5rem',
    borderBottom: '1px solid var(--border-subtle)',
  },
  tableSub: {
    fontSize: '0.7rem',
    color: 'var(--text-muted)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: 165,
  },
  miniChartBtn: {
    background: 'var(--bg-surface-subtle)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 4,
    padding: '0.18rem 0.34rem',
    minWidth: 24,
    minHeight: 22,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--text-muted)',
  },
};
