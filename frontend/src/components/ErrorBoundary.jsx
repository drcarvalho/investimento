import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('UI ErrorBoundary caught:', error, info?.componentStack);
    const webhook = import.meta.env.VITE_ERROR_WEBHOOK_URL;
    if (webhook && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      try {
        const payload = JSON.stringify({
          app: 'investimento-flash',
          url: window.location.href,
          message: String(error?.message || error),
          stack: String(info?.componentStack || '').slice(0, 1000),
          ts: new Date().toISOString(),
        });
        navigator.sendBeacon(webhook, new Blob([payload], { type: 'application/json' }));
      } catch {}
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card" role="alert" style={{ maxWidth: 520, margin: '3rem auto', padding: '2.2rem 1.8rem', textAlign: 'center' }}>
          <span className="page-eyebrow">Falha inesperada</span>
          <h1 style={{ margin: '0.15rem 0 0.5rem 0', fontSize: '1.4rem', color: 'var(--text-primary)' }}>
            Algo deu errado nesta tela
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '0 0 1.35rem', lineHeight: 1.55 }}>
            Ocorreu um erro inesperado ao renderizar os dados. Você pode recarregar a página ou voltar ao painel principal.
          </p>
          <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.href = '/';
              }}
            >
              Voltar ao Mercado
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => window.location.reload()}>
              Recarregar
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
