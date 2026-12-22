import React from 'react';

export function ErrorBanner({ message, onRetry, retryLabel = 'Tentar novamente' }) {
  if (!message) return null;
  return (
    <div className="error-banner" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon = null, title, description, action = null }) {
  return (
    <div className="empty-state">
      {icon && (
        <span className="empty-state-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      {title && <h2 className="empty-state-title">{title}</h2>}
      {description && <p className="empty-state-desc">{description}</p>}
      {action && <div style={{ marginTop: '0.25rem' }}>{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 5, height = 40 }) {
  return (
    <div
      style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}
      role="status"
      aria-busy="true"
      aria-label="Carregando conteúdo"
    >
      <span className="sr-only">Carregando conteúdo…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" style={{ height, width: '100%' }} aria-hidden="true" />
      ))}
    </div>
  );
}
