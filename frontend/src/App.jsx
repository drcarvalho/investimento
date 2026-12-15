import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import CommandPalette from './components/CommandPalette';
import TickerTape from './components/TickerTape';
import {
  TrendingUpIcon,
  FilterIcon,
  ScaleIcon,
  SearchIcon,
  SunIcon,
  MoonIcon,
  StarIcon,
  BuildingIcon,
  ShieldCheckIcon,
  WalletIcon,
  MenuIcon,
  XIcon,
  BookOpenIcon,
  CalendarIcon,
} from './components/Icons';
import { ToastContainer, showToast } from './components/Toast';
import AuthModal from './components/AuthModal';
import { useAuth } from './hooks/useAuth';
import { useWatchlist } from './hooks/useWatchlist';

const Home = lazy(() => import('./pages/Home'));
const Screener = lazy(() => import('./pages/Screener'));
const Assets = lazy(() => import('./pages/Assets'));
const StockDetail = lazy(() => import('./pages/StockDetail'));
const Compare = lazy(() => import('./pages/Compare'));
const Intelligence = lazy(() => import('./pages/Intelligence'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const Studies = lazy(() => import('./pages/Studies'));
const Search = lazy(() => import('./pages/Search'));
const Sobre = lazy(() => import('./pages/Sobre'));
const DividendAgenda = lazy(() => import('./pages/DividendAgenda'));
const Recomendacoes = lazy(() => import('./pages/Recomendacoes'));
const Projecoes = lazy(() => import('./pages/Projecoes'));

const PRIMARY_NAV_ITEMS = [
  { path: '/', label: 'Mercado', icon: <TrendingUpIcon size={16} /> },
  { path: '/acoes', label: 'Ações', icon: <FilterIcon size={16} /> },
  { path: '/ativos', label: 'FIIs/ETFs', icon: <BuildingIcon size={16} /> },
  { path: '/inteligencia', label: 'Inteligência', icon: <ShieldCheckIcon size={16} /> },
  { path: '/carteira', label: 'Carteira', icon: <WalletIcon size={16} /> },
  { path: '/comparar', label: 'Comparar', icon: <ScaleIcon size={16} /> },
];

const MORE_NAV_ITEMS = [
  { path: '/agenda-dividendos', label: 'Agenda de Dividendos', desc: 'Pagamentos e JCP recentes na B3', icon: <CalendarIcon size={15} /> },
  { path: '/recomendacoes', label: 'Destaques Diários', desc: 'Seleção quantitativa e histórico', icon: <TrendingUpIcon size={15} /> },
  { path: '/projecoes', label: 'Projeções', desc: 'Cenários de preço em 3M, 6M e 1A', icon: <TrendingUpIcon size={15} /> },
  { path: '/estudos', label: 'Caderno de Teses', desc: 'Anotações e listas salvas', icon: <BookOpenIcon size={15} /> },
  { path: '/sobre', label: 'Metodologia', desc: 'Critérios de cálculo e fontes', icon: <ShieldCheckIcon size={15} /> },
];

const MOBILE_SECONDARY_ITEMS = [
  { path: '/ativos', label: 'FIIs e ETFs', desc: 'Fundos imobiliários e índices', icon: <BuildingIcon size={16} /> },
  { path: '/comparar', label: 'Comparar Ativos', desc: 'Lado a lado até 5 empresas', icon: <ScaleIcon size={16} /> },
  { path: '/agenda-dividendos', label: 'Agenda de Dividendos', desc: 'Pagamentos e JCP na B3', icon: <CalendarIcon size={16} /> },
  { path: '/recomendacoes', label: 'Destaques Diários', desc: 'Seleção quantitativa Top 10', icon: <TrendingUpIcon size={16} /> },
  { path: '/projecoes', label: 'Projeções', desc: 'Cenários 3M, 6M e 1A', icon: <TrendingUpIcon size={16} /> },
  { path: '/estudos', label: 'Caderno de Teses', desc: 'Anotações e listas salvas', icon: <BookOpenIcon size={16} /> },
  { path: '/sobre', label: 'Metodologia', desc: 'Fórmulas, critérios e fontes', icon: <ShieldCheckIcon size={16} /> },
];

function getPageTitle(pathname) {
  if (pathname === '/') return 'Mercado';
  if (pathname === '/acoes') return 'Screening de Ações';
  if (pathname === '/ativos') return 'FIIs e ETFs';
  if (pathname === '/comparar') return 'Comparar Ativos';
  if (pathname === '/inteligencia') return 'Inteligência Quantitativa';
  if (pathname === '/recomendacoes') return 'Recomendações de Estudo';
  if (pathname === '/projecoes') return 'Projeções de Preço (3M/6M/1A)';
  if (pathname === '/carteira') return 'Minha Carteira';
  if (pathname === '/estudos') return 'Meus Estudos';
  if (pathname === '/buscar') return 'Buscar Ativos';
  if (pathname === '/agenda-dividendos') return 'Agenda de Dividendos';
  if (pathname === '/sobre') return 'Guia do Investidor';
  if (pathname.startsWith('/acoes/')) {
    const sym = decodeURIComponent(pathname.slice('/acoes/'.length).split('/')[0] || '').toUpperCase();
    return sym ? `${sym} — Análise` : 'Análise do Ativo';
  }
  return 'Página não encontrada';
}

function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="card" style={{ padding: '3rem 1.75rem', textAlign: 'center', maxWidth: 560, margin: '2rem auto' }}>
      <span className="page-eyebrow">Erro 404</span>
      <h1 style={{ margin: '0.25rem 0 0.5rem', fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
        Página não encontrada
      </h1>
      <p style={{ margin: '0 0 1.4rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
        Este endereço não existe ou foi alterado. Volte ao painel principal ou busque um ativo.
      </p>
      <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          Ir para o Mercado
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/buscar')}>
          Buscar Ativo
        </button>
      </div>
    </div>
  );
}

function RouteFallback() {
  return (
    <div className="route-skeleton" aria-busy="true" aria-label="Carregando página">
      <div className="skeleton" style={{ height: 40, width: '42%', maxWidth: 320, borderRadius: 10 }} />
      <div className="route-skeleton-grid">
        <div className="skeleton" style={{ height: 104, borderRadius: 12 }} />
        <div className="skeleton" style={{ height: 104, borderRadius: 12 }} />
        <div className="skeleton" style={{ height: 104, borderRadius: 12 }} />
      </div>
      <div className="skeleton" style={{ height: 260, width: '100%', borderRadius: 14 }} />
    </div>
  );
}

function ScrollToTopButton() {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      className="scroll-top-btn"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m18 15-6-6-6 6" />
      </svg>
    </button>
  );
}

const MOBILE_NAV_ITEMS = [
  { path: '/', label: 'Mercado', icon: <TrendingUpIcon size={17} /> },
  { path: '/acoes', label: 'Ações', icon: <FilterIcon size={17} /> },
  { path: '/inteligencia', label: 'Quant', icon: <ShieldCheckIcon size={17} /> },
  { path: '/carteira', label: 'Carteira', icon: <WalletIcon size={17} /> },
];

function Navbar({ theme, toggleTheme, onOpenPalette, auth, onOpenAuth }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { watchlist } = useWatchlist();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const moreRef = React.useRef(null);

  const isMoreActive = MORE_NAV_ITEMS.some((item) => location.pathname.startsWith(item.path));
  const isMobileMoreActive = MOBILE_SECONDARY_ITEMS.some((item) => location.pathname.startsWith(item.path));

  React.useEffect(() => {
    setMoreOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  React.useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  React.useEffect(() => {
    if (!moreOpen) return undefined;
    const onPointerDown = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', minWidth: 0 }}>
            <Link to="/" className="nav-brand">
              <span className="nav-brand-badge">
                <TrendingUpIcon size={17} />
              </span>
              <span>
                Investimento <span style={{ color: 'var(--brand)' }}>Flash</span>
              </span>
            </Link>

            <nav className="nav-links desktop-nav-links" aria-label="Navegação principal">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active =
                  item.path === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`nav-link ${active ? 'active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <div className="nav-more-wrap" ref={moreRef}>
                <button
                  type="button"
                  className={`nav-link nav-more-btn ${isMoreActive || moreOpen ? 'active' : ''}`}
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                >
                  <span>Mais</span>
                  <span className={`nav-caret ${moreOpen ? 'open' : ''}`} aria-hidden="true">▾</span>
                </button>
                {moreOpen && (
                  <div className="nav-dropdown" role="menu">
                    {MORE_NAV_ITEMS.map((item) => {
                      const active = location.pathname.startsWith(item.path);
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          role="menuitem"
                          className={`nav-dropdown-item ${active ? 'active' : ''}`}
                          aria-current={active ? 'page' : undefined}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <span className="mobile-sheet-icon" style={{ width: 28, height: 28 }}>{item.icon}</span>
                            <span>
                              <span className="nav-dropdown-title" style={{ display: 'block' }}>{item.label}</span>
                              <span className="nav-dropdown-desc" style={{ display: 'block' }}>{item.desc}</span>
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>
          </div>

          <div className="nav-actions">
            <button
              type="button"
              className="nav-cmd-trigger"
              onClick={onOpenPalette}
              aria-label="Abrir busca rápida (Ctrl+K)"
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <SearchIcon size={14} />
                <span className="nav-cmd-full-label">Buscar ativo...</span>
                <span className="nav-cmd-short-label">Buscar</span>
              </span>
              <span className="cmd-kbd">{typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘ K' : 'Ctrl K'}</span>
            </button>

            {watchlist.length > 0 && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => navigate(`/comparar?tickers=${watchlist.slice(0, 4).join(',')}`)}
                title={`Comparar seus ${watchlist.length} favoritos`}
                aria-label={`Comparar seus ${watchlist.length} favoritos`}
              >
                <span style={{ color: 'var(--gold)', display: 'flex' }}>
                  <StarIcon size={14} filled />
                </span>
                <span className="num">{watchlist.length}</span>
              </button>
            )}
            {auth?.multiUserEnabled && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }}
                onClick={onOpenAuth}
              >
                {auth.authenticated ? (auth.user?.email?.split('@')[0] || 'Conta') : 'Entrar'}
              </button>
            )}

            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
              aria-label="Alternar tema"
              aria-pressed={theme === 'dark'}
            >
              {theme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            </button>
          </div>
        </div>
      </header>

      <nav className="mobile-bottom-nav" aria-label="Navegação mobile">
        {MOBILE_NAV_ITEMS.map((item) => {
          const active =
            item.path === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`mobile-nav-item ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`mobile-nav-item mobile-nav-action ${mobileMenuOpen || isMobileMoreActive ? 'active' : ''}`}
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-label="Abrir mais seções e ferramentas"
        >
          <MenuIcon size={17} />
          <span>Mais</span>
        </button>
      </nav>

      {mobileMenuOpen && (
        <div
          className="mobile-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Todas as seções do Investimento Flash"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="mobile-sheet">
            <div className="mobile-sheet-handle" aria-hidden="true" />
            <div className="mobile-sheet-header">
              <div>
                <div className="page-eyebrow" style={{ marginBottom: 0 }}>Navegação completa</div>
                <strong style={{ fontSize: '0.98rem', color: 'var(--text-primary)' }}>Explorar Investimento Flash</strong>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
              >
                <XIcon size={16} />
              </button>
            </div>
            <div className="mobile-sheet-quick-row">
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: '100%', justifyContent: 'center', fontSize: '0.8rem' }}
                onClick={toggleTheme}
              >
                {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
                <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}</span>
              </button>
              {watchlist.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'center', fontSize: '0.8rem' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate(`/comparar?tickers=${watchlist.slice(0, 4).join(',')}`);
                  }}
                >
                  <span style={{ color: 'var(--gold)', display: 'inline-flex' }}>
                    <StarIcon size={14} filled />
                  </span>
                  <span>Favoritos ({watchlist.length})</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'center', fontSize: '0.8rem' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/buscar');
                  }}
                >
                  <SearchIcon size={14} />
                  <span>Busca Global</span>
                </button>
              )}
            </div>
            <div className="mobile-sheet-grid">
              {MOBILE_SECONDARY_ITEMS.map((item) => {
                const active = location.pathname.startsWith(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`mobile-sheet-item ${active ? 'active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="mobile-sheet-icon">{item.icon}</span>
                    <span style={{ minWidth: 0 }}>
                      <span className="mobile-sheet-title">{item.label}</span>
                      <span className="mobile-sheet-desc">{item.desc}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
            <div className="mobile-sheet-footer">
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPalette();
                }}
              >
                <SearchIcon size={15} /> Buscar ativo por ticker ou nome
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AppShell({ theme, toggleTheme }) {
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [authOpen, setAuthOpen] = React.useState(false);
  const auth = useAuth();
  const location = useLocation();
  const pageTitle = getPageTitle(location.pathname);
  const hasMountedRef = React.useRef(false);

  React.useEffect(() => {
    document.title = `${pageTitle} | Investimento Flash`;
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    const frame = window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active.tagName === 'A' || active.tagName === 'BUTTON') {
        document.getElementById('main-content')?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, pageTitle]);

  React.useEffect(() => {
    const onAuthRequired = (e) => {
      if (auth?.multiUserEnabled) {
        setAuthOpen(true);
        showToast(e?.detail?.message || 'Entre na sua conta para continuar.', 'info');
      }
    };
    window.addEventListener('auth-required', onAuthRequired);
    return () => window.removeEventListener('auth-required', onAuthRequired);
  }, [auth?.multiUserEnabled]);

  React.useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (
        e.key === '/' &&
        !paletteOpen &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen]);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Pular para o conteúdo principal
      </a>
      <Navbar
        theme={theme}
        toggleTheme={toggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
        auth={auth}
        onOpenAuth={() => setAuthOpen(true)}
      />
      <TickerTape />
      <main id="main-content" className="app-main" tabIndex={-1}>
        <p className="sr-only" role="status" aria-live="polite">{pageTitle}</p>
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/acoes" element={<Screener />} />
              <Route path="/ativos" element={<Assets />} />
              <Route path="/acoes/:symbol" element={<StockDetail />} />
              <Route path="/comparar" element={<Compare />} />
              <Route path="/inteligencia" element={<Intelligence />} />
              <Route path="/recomendacoes" element={<Recomendacoes />} />
              <Route path="/projecoes" element={<Projecoes />} />
              <Route path="/carteira" element={<Portfolio />} />
              <Route path="/estudos" element={<Studies />} />
              <Route path="/buscar" element={<Search />} />
              <Route path="/agenda-dividendos" element={<DividendAgenda />} />
              <Route path="/sobre" element={<Sobre />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <footer className="app-footer">
        <div className="footer-inner footer-grid">
          <div className="footer-col">
            <div className="footer-brand">Investimento Flash</div>
            <p className="footer-copy">
              Portal independente de cotações, indicadores fundamentalistas, ranking quantitativo e acompanhamento patrimonial da B3.
            </p>
          </div>
          <div className="footer-col">
            <div className="footer-heading">Explorar</div>
            <div className="footer-links-grid">
              <Link to="/acoes" className="footer-link">Filtro de Ações</Link>
              <Link to="/ativos" className="footer-link">FIIs e ETFs</Link>
              <Link to="/inteligencia" className="footer-link">Ranking Quantitativo</Link>
              <Link to="/comparar" className="footer-link">Comparador</Link>
              <Link to="/carteira" className="footer-link">Minha Carteira</Link>
              <Link to="/sobre" className="footer-link">Metodologia</Link>
            </div>
          </div>
          <div className="footer-col">
            <div className="footer-heading">Fontes &amp; Transparência</div>
            <p className="footer-copy">
              Dados públicos oficiais do Banco Central (SGS), CVM (DFP, ITR, IPE, FIIs) e brapi.dev. Conteúdo estritamente informativo — não constitui recomendação de investimento.
            </p>
          </div>
        </div>
      </footer>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        theme={theme}
        toggleTheme={toggleTheme}
      />
      <ScrollToTopButton />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} auth={auth} />
      <ToastContainer />
    </div>
  );
}

function App() {
  const [theme, setTheme] = React.useState(() => {
    try {
      const saved = localStorage.getItem('investanalytics_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#10100e' : '#f7f5ef');
    try {
      localStorage.setItem('investanalytics_theme', theme);
    } catch {}
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return (
    <Router>
      <AppShell theme={theme} toggleTheme={toggleTheme} />
    </Router>
  );
}

export default App;
