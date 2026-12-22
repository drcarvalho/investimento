import React from 'react';
import { apiFetch } from '../api';
import PageHeader from '../components/ui/PageHeader';
import { ErrorBanner, LoadingRows } from '../components/ui/StateBlocks';
import { showToast } from '../components/Toast';

const LIMIT_LABELS = { alerts: 'Alertas', favorites: 'Favoritos', lists: 'Listas' };

function limitText(value) {
  if (value == null) return '—';
  if (value < 0 || value === Infinity) return 'Ilimitado';
  return String(value);
}

export default function Planos() {
  const [status, setStatus] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [checkoutMsg, setCheckoutMsg] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [confirmText, setConfirmText] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  const load = React.useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch('/api/billing/status')
      .then((res) => setStatus(res))
      .catch((err) =>
        setError(err.message || 'Não foi possível consultar seu plano agora.')
      )
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const handleCheckout = async () => {
    setBusy(true);
    setCheckoutMsg(null);
    try {
      const res = await apiFetch('/api/billing/checkout', { method: 'POST' });
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      setCheckoutMsg(
        res?.message ||
          'O pagamento ainda não está ativo neste ambiente (modo demonstração). Nenhuma cobrança foi feita.'
      );
    } catch (err) {
      setCheckoutMsg(err.message || 'Não foi possível iniciar o checkout agora.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await apiFetch('/api/account/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `investimento-flash-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Seus dados foram exportados em JSON.', 'success');
    } catch (err) {
      showToast(err.message || 'Não foi possível exportar seus dados agora.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (confirmText !== 'APAGAR') return;
    setDeleting(true);
    try {
      await apiFetch('/api/account/data', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'APAGAR' }),
      });
      setConfirmText('');
      showToast('Seus dados foram apagados.', 'info');
      load();
    } catch (err) {
      showToast(err.message || 'Não foi possível apagar seus dados agora.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const isPro = status?.plan === 'pro';
  const demo = status && (status.paymentConfigured === false || status.demoMode);

  return (
    <div>
      <PageHeader
        eyebrow="Planos e conta"
        title="Planos"
        subtitle="Comece grátis. O Pro amplia alertas, favoritos, listas e os avisos do bot — sem promessa de rentabilidade: é ferramenta de estudo e acompanhamento."
      />
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingRows rows={3} height={90} />
      ) : (
        <>
          {demo && (
            <div className="card disclaimer-banner disclaimer-banner-warn" role="status" style={{ marginBottom: '1.15rem' }}>
              <strong>Modo demonstração:</strong> o pagamento ainda não está configurado
              neste ambiente. Você pode conhecer os planos, mas nenhuma cobrança será feita.
            </div>
          )}

          <div className="cards-grid-responsive" style={{ marginBottom: '1.25rem' }}>
            <section className="card" style={{ padding: '1.25rem 1.35rem' }} aria-label="Plano Free">
              <span className="page-eyebrow">Free</span>
              <h2 style={planTitle}>Para estudar e acompanhar</h2>
              <ul style={listStyle}>
                <li>Hoje, Explorar, Inteligência e Carteira completos</li>
                <li>Ranking quantitativo e agenda de dividendos</li>
                <li>Alertas, favoritos e listas dentro dos limites do plano</li>
              </ul>
              {!isPro && status && <span className="pill pill-brand">Seu plano atual</span>}
            </section>

            <section className="card" style={{ padding: '1.25rem 1.35rem', borderTop: '3px solid var(--brand)' }} aria-label="Plano Pro">
              <span className="page-eyebrow">Pro</span>
              <h2 style={planTitle}>Para quem acompanha todo dia</h2>
              <ul style={listStyle}>
                <li>Mais alertas pessoais e avisos no Telegram</li>
                <li>Mais favoritos e listas de estudo</li>
                <li>Resumo do dia e dividendos da carteira no bot</li>
              </ul>
              {isPro ? (
                <span className="pill pill-pos">Seu plano atual</span>
              ) : (
                <button type="button" className="btn btn-primary" onClick={handleCheckout} disabled={busy}>
                  {busy ? 'Abrindo checkout...' : 'Assinar o Pro'}
                </button>
              )}
              {checkoutMsg && (
                <p role="status" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {checkoutMsg}
                </p>
              )}
            </section>
          </div>

          {status && (
            <section className="card" style={{ padding: '1.15rem 1.25rem', marginBottom: '1.25rem' }} aria-label="Uso do plano">
              <h2 className="section-title" style={{ marginTop: 0 }}>
                Seu uso — plano {isPro ? 'Pro' : 'Free'}
              </h2>
              <div style={{ display: 'flex', gap: '1.4rem', flexWrap: 'wrap' }}>
                {Object.keys(LIMIT_LABELS).map((key) => (
                  <div key={key}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      {LIMIT_LABELS[key]}
                    </div>
                    <div className="num" style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {status.usage?.[key] ?? 0} / {limitText(status.limits?.[key])}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card" style={{ padding: '1.15rem 1.25rem' }} aria-label="Conta e privacidade (LGPD)">
            <h2 className="section-title" style={{ marginTop: 0 }}>Conta e seus dados (LGPD)</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              Você pode baixar uma cópia dos seus dados (carteira, listas, teses, alertas e
              preferências) ou apagar tudo. Apagar é definitivo e não pode ser desfeito.
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExport} disabled={exporting}>
                {exporting ? 'Exportando...' : 'Exportar meus dados (JSON)'}
              </button>
            </div>
            <div style={{ marginTop: '1.1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <label htmlFor="delete-confirm" style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                Para apagar seus dados, digite <strong className="mono">APAGAR</strong> e confirme:
              </label>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <input
                  id="delete-confirm"
                  className="field-input mono"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="APAGAR"
                  aria-label="Digite APAGAR para confirmar a exclusão dos dados"
                  style={{ maxWidth: 180 }}
                />
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={handleDelete}
                  disabled={confirmText !== 'APAGAR' || deleting}
                >
                  {deleting ? 'Apagando...' : 'Apagar meus dados'}
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

const planTitle = { margin: '0.2rem 0 0.7rem', fontSize: '1.12rem', fontWeight: 800, color: 'var(--text-primary)' };
const listStyle = { margin: '0 0 1rem', paddingLeft: '1.15rem', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.7 };
