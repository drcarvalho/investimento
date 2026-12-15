import React from 'react';
import { setStoredAuthToken } from '../hooks/useAuth';
import { showToast } from './Toast';
import { XIcon } from './Icons';

export default function AuthModal({ open, onClose, auth }) {
  const [tokenInput, setTokenInput] = React.useState('');
  const [showAdvanced, setShowAdvanced] = React.useState(false);

  const authBaseUrl = (
    import.meta.env.VITE_NEON_AUTH_URL ||
    import.meta.env.VITE_SUPABASE_URL ||
    ''
  ).trim().replace(/\/+$/, '');

  // Capture OAuth / Magic Link callback token automatically if returned in URL hash
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash || '';
    if (hash.includes('access_token=')) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const accessToken = params.get('access_token');
      if (accessToken) {
        setStoredAuthToken(accessToken);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        showToast('Login realizado com sucesso!', 'success');
      }
    }
  }, []);

  React.useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleOAuthLogin = (provider) => {
    if (!authBaseUrl) return;
    const redirectTo = encodeURIComponent(window.location.origin);
    window.location.href = `${authBaseUrl}/auth/v1/authorize?provider=${provider}&redirect_to=${redirectTo}`;
  };

  const handleSaveToken = (e) => {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    setStoredAuthToken(cleaned);
    setTokenInput('');
    showToast('Sessão autenticada com sucesso.', 'success');
    onClose();
  };

  const handleSignOut = () => {
    auth.signOut();
    showToast('Sessão encerrada.', 'info');
    onClose();
  };

  return (
    <div
      className="auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="card auth-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.55rem' }}>
          <div>
            <span className="page-eyebrow" style={{ marginBottom: '0.15rem' }}>Conta &amp; Sincronização</span>
            <h2 id="auth-modal-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {auth.authenticated ? 'Conta Conectada' : 'Entrar no Investimento Flash'}
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Fechar janela de autenticação"
            style={{ padding: '0.32rem' }}
          >
            <XIcon size={15} />
          </button>
        </div>

        {auth.authenticated ? (
          <div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Conectado como <strong className="mono">{auth.user?.email || auth.user?.id}</strong>.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={onClose}>Fechar</button>
              <button type="button" className="btn btn-primary" onClick={handleSignOut}>Sair</button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
              Salve sua carteira, favoritos e teses de estudo com segurança.
            </p>

            {authBaseUrl && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => handleOAuthLogin('google')}
                >
                  Continuar com Google
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => handleOAuthLogin('github')}
                >
                  Continuar com GitHub
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn btn-ghost"
              style={{ fontSize: '0.75rem', justifyContent: 'center' }}
              onClick={() => setShowAdvanced((v) => !v)}
            >
              {showAdvanced ? 'Ocultar acesso via Token JWT' : 'Acessar com Token JWT (avançado)'}
            </button>

            {showAdvanced && (
              <form onSubmit={handleSaveToken} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <input
                  type="password"
                  className="field-input mono"
                  placeholder="eyJhbGciOiJIUzI1NiIs..."
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  required
                />
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Conectar</button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
