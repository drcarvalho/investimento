import React from 'react';
import { setStoredAuthToken } from '../hooks/useAuth';
import { showToast } from './Toast';

export default function AuthModal({ open, onClose, auth }) {
  const [tokenInput, setTokenInput] = React.useState('');

  if (!open) return null;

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
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        zIndex: 120,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: '100%', maxWidth: 420, padding: '1.4rem' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="auth-modal-title" style={{ margin: '0 0 0.4rem 0', fontSize: '1.15rem' }}>
          {auth.authenticated ? 'Conta Conectada' : 'Acessar sua Conta'}
        </h2>
        {auth.authenticated ? (
          <div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Conectado como <strong className="mono">{auth.user?.email || auth.user?.id}</strong>.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Fechar
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSignOut}>
                Sair
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveToken} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
              Cole o token JWT de sessão (Supabase / Neon Auth) para isolar sua carteira e teses.
            </p>
            <input
              type="password"
              className="field-input mono"
              placeholder="eyJhbGciOiJIUzI1NiIs..."
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              required
            />
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Conectar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
