import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import CommandPalette from './components/CommandPalette';
import TickerTape from './components/TickerTape';
import {
  TrendingUpIcon,
  FilterIcon,
  SearchIcon,
  SunIcon,
  MoonIcon,
  StarIcon,
  ShieldCheckIcon,
  WalletIcon,
} from './components/Icons';
import { ToastContainer, showToast } from './components/Toast';
import AuthModal from './components/AuthModal';
import Onboarding from './components/Onboarding';
import { useAuth } from './hooks/useAuth';
import { useWatchlist } from './hooks/useWatchlist';

const Home = lazy(() => import('./pages/Home'));
const Explorar = lazy(() => import('./pages/Explorar'));
const InteligenciaHub = lazy(() => import('./pages/InteligenciaHub'));
const CarteiraHub = lazy(() => import('./pages/CarteiraHub'));
const StockDetail = lazy(() => import('./pages/StockDetail'));
const Compare = lazy(() => import('./pages/Compare'));
const Sobre = lazy(() => import('./pages/Sobre'));
const Planos = lazy(() => import('./pages/Planos'));
const Termos = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Termos })));
const Privacidade = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacidade })));

const PRIMARY_NAV_ITEMS = [
  { path: '/', label: 'Hoje', icon: <TrendingUpIcon size={20} /> },
  { path: '/explorar', label: 'Explorar', icon: <FilterIcon size={20} /> },
  { path: '/inteligencia', label: 'Inteligência', icon: <ShieldCheckIcon size={20} /> },
  { path: '/carteira', label: 'Carteira', icon: <WalletIcon size={20} /> },
];

function getPageTitle(pathname, search = '') {
  const tab = new URLSearchParams(search).get('tab');
  if (pathname === '/') return 'Hoje';
  if (pathname === '/explorar') {
    if (tab === 'fiis') return 'Explorar FIIs e ETFs';
    if (tab === 'dividendos') return 'Explorar Dividendos';
    return 'Explorar Ações';
  }
  if (pathname === '/inteligencia') {
    if (tab === 'destaques') return 'Inteligência — Destaques do dia';
    if (tab === 'cenarios') return 'Inteligência — Cenários';
    if (tab === 'alertas') return 'Inteligência — Alertas e bot';
    return 'Inteligência — Ranking';
  }
  if (pathname === '/carteira') {
    if (tab === 'dividendos') return 'Carteira — Dividendos';
    if (tab === 'listas') return 'Carteira — Listas e teses';
    if (tab === 'movimentacoes') return 'Carteira — Movimentações';
    return 'Carteira';
  }
  if (pathname === '/comparar') return 'Comparar';
  if (pathname === '/planos') return 'Planos';
  if (pathname === '/termos') return 'Termos de Uso';
  if (pathname === '/privacidade') return 'Política de Privacidade';
  if (pathname === '/sobre') return 'Metodologia e Fontes';
  if (pathname.startsWith('/acoes/')) {
    const sym = decodeURIComponent(pathname.slice('/acoes/'.length).split('/')[0] || '').toUpperCase();
    return sym ? `${sym}` : 'Ativo';
  }
  return 'Página não encontrada';
}

function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="card empty-state" style={{ maxWidth: 560, margin: '2rem auto' }}>
      <span className="page-eyebrow">Erro 404</span>
      <h1 className="empty-state-title" style={{ fontSize: '1.5rem' }}>
        Página não encontrada
      </h1>
      <p className="empty-state-desc" style={{ marginBottom: '0.6rem' }}>
        Este endereço não existe ou mudou.
      </p>
      <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          Ir para Hoje
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/explorar')}>
          Explorar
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
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        })
      }
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m18 15-6-6-6 6" />
      </svg>
    </button>
  );
}

const MOBILE_NAV_ITEMS = PRIMARY_NAV_ITEMS;

function Navbar({ theme, toggleTheme, onOpenPalette, auth, onOpenAuth }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { watchlist } = useWatchlist();

  const isActive = (item) =>
    item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', minWidth: 0 }}>
            <Link to="/" className="nav-brand" aria-label="Investimento Flash — Hoje">
              <span className="nav-brand-badge" aria-hidden="true">
                <TrendingUpIcon size={17} />
              </span>
              <span className="nav-brand-name">
                <span className="nav-brand-prefix">Investimento </span>
                <span className="nav-brand-accent">Flash</span>
              </span>
            </Link>

            <nav className="nav-links desktop-nav-links" aria-label="Navegação principal">
              {PRIMARY_NAV_ITEMS.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`nav-link ${isActive(item) ? 'active' : ''}`}
                  aria-current={isActive(item) ? 'page' : undefined}
                >
                  <span>{item.label}</span>
                </Link>
              ))}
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

            {watchlist.length >= 2 && (
              <button
                type="button"
                className="icon-btn nav-compare-action"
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
            <Link
              to="/planos"
              className="btn btn-ghost nav-secondary-action"
              style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }}
            >
              Planos
            </Link>
            {auth?.multiUserEnabled ? (
              <button
                type="button"
                className="btn btn-ghost nav-account-action"
                style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }}
                onClick={onOpenAuth}
              >
                {auth.authenticated ? (auth.user?.email?.split('@')[0] || 'Conta') : 'Entrar'}
              </button>
            ) : (
              <Link
                to="/planos"
                className="btn btn-ghost nav-account-action"
                style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }}
                aria-label="Conta e seus dados"
              >
                Conta
              </Link>
            )}

            <button
              type="button"
              className="icon-btn nav-theme-action"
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
        {MOBILE_NAV_ITEMS.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`mobile-nav-item ${isActive(item) ? 'active' : ''}`}
            aria-current={isActive(item) ? 'page' : undefined}
          >
            <span className="mobile-nav-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="mobile-nav-label">{item.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

function AppShell({ theme, toggleTheme }) {
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [authOpen, setAuthOpen] = React.useState(false);
  const auth = useAuth();
  const location = useLocation();
  const pageTitle = getPageTitle(location.pathname, location.search);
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
        showToast(e?.detail?.message || 'Entre para continuar.', 'info');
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
              <Route path="/explorar" element={<Explorar />} />
              <Route path="/inteligencia" element={<InteligenciaHub />} />
              <Route path="/carteira" element={<CarteiraHub />} />
              <Route path="/acoes/:symbol" element={<StockDetail />} />
              <Route path="/comparar" element={<Compare />} />
              <Route path="/planos" element={<Planos />} />
              <Route path="/termos" element={<Termos />} />
              <Route path="/privacidade" element={<Privacidade />} />
              <Route path="/sobre" element={<Sobre />} />
              <Route path="/acoes" element={<Navigate to="/explorar?tab=acoes" replace />} />
              <Route path="/ativos" element={<Navigate to="/explorar?tab=fiis" replace />} />
              <Route path="/agenda-dividendos" element={<Navigate to="/explorar?tab=dividendos" replace />} />
              <Route path="/recomendacoes" element={<Navigate to="/inteligencia?tab=destaques" replace />} />
              <Route path="/projecoes" element={<Navigate to="/inteligencia?tab=cenarios" replace />} />
              <Route path="/estudos" element={<Navigate to="/carteira?tab=listas" replace />} />
              <Route path="/buscar" element={<Navigate to="/explorar" replace />} />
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
              Cotações, indicadores e carteira da B3 para estudar.
            </p>
          </div>
          <div className="footer-col">
            <div className="footer-heading">Navegação</div>
            <div className="footer-links-grid">
              <Link to="/" className="footer-link">Hoje</Link>
              <Link to="/explorar" className="footer-link">Explorar</Link>
              <Link to="/inteligencia" className="footer-link">Inteligência</Link>
              <Link to="/carteira" className="footer-link">Carteira</Link>
              <Link to="/planos" className="footer-link">Planos</Link>
              <Link to="/sobre" className="footer-link">Metodologia e fontes</Link>
              <Link to="/termos" className="footer-link">Termos de Uso</Link>
              <Link to="/privacidade" className="footer-link">Privacidade</Link>
            </div>
          </div>
          <div className="footer-col">
            <div className="footer-heading">Fontes</div>
            <p className="footer-copy">
              Banco Central (SGS), CVM e brapi.dev. Conteúdo informativo — não é recomendação de investimento.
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
      <Onboarding />
      <ToastContainer />
    </div>
  );
}

function App() {
  const [theme, setTheme] = React.useState(() => {
    try {
      const saved = localStorage.getItem('investanalytics_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return 'dark';
    } catch {
      return 'dark';
    }
  });

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0A0F14' : '#F4F6F8');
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
