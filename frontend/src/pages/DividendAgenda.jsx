import React from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import StockLogo from '../components/StockLogo';
import { formatDateBr, fmtNum } from '../utils/format';
import { CalendarIcon } from '../components/Icons';

export default function DividendAgenda() {
  const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [events, setEvents] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);

  const loadAgenda = React.useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch(`/api/dividends/calendar?type=${encodeURIComponent(typeFilter)}`)
      .then((res) => {
        setEvents(res?.events || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [typeFilter]);

  React.useEffect(() => {
    loadAgenda();
  }, [loadAgenda]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.1rem' }}>
        <div>
          <span className="page-eyebrow">Proventos da B3</span>
          <h1 style={{ margin: '0 0 0.25rem 0' }}>Agenda de Dividendos &amp; JCP</h1>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Pagamentos recentes e programados de ações e fundos imobiliários sincronizados da B3.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {[
            { key: 'all', label: 'Todos' },
            { key: 'stock', label: 'Ações' },
            { key: 'fii', label: 'FIIs' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              className={`pf-pill ${typeFilter === f.key ? 'active' : ''}`}
              onClick={() => setTypeFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>Não foi possível carregar a agenda de dividendos: {error}</span>
          <button type="button" className="btn btn-primary" onClick={loadAgenda}>Tentar novamente</button>
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 42 }} />)}
          </div>
        ) : events.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">
              <CalendarIcon size={20} />
            </span>
            <h2 className="empty-state-title">Nenhum provento sincronizado</h2>
            <p className="empty-state-desc">
              Nenhum pagamento de provento encontrado para este filtro no momento. Abra a aba <strong>Dividendos</strong> de qualquer ativo para consultar o histórico individual.
            </p>
          </div>
        ) : (
          <>
          <div className="mobile-cards-list">
            {events.map((ev, idx) => (
              <div
                key={`m-${ev.symbol}-${ev.payDate}-${idx}`}
                className="mobile-asset-card is-clickable"
                onClick={() => navigate(`/acoes/${ev.symbol}`)}
              >
                <div className="mobile-asset-top">
                  <div className="mobile-asset-id">
                    <StockLogo src={ev.logo} symbol={ev.symbol} size={30} radius={7} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span className="mono" style={{ fontWeight: 700, fontSize: '0.92rem' }}>{ev.symbol}</span>
                        <span className="pill pill-neutral" style={{ fontSize: '0.64rem', padding: '0.08rem 0.42rem' }}>
                          {ev.eventType}
                        </span>
                      </div>
                      <div className="mobile-asset-name">{ev.name}</div>
                    </div>
                  </div>
                  <div className="mobile-asset-price">
                    <div className="num" style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--positive)' }}>
                      R$ {fmtNum(ev.amount, 4)}
                    </div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {formatDateBr(ev.payDate)}
                    </div>
                  </div>
                </div>
                {ev.yieldOnPay != null && (
                  <div className="mobile-asset-footer" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    <span>Yield no evento</span>
                    <strong className="num" style={{ color: 'var(--text-primary)' }}>{fmtNum(ev.yieldOnPay, 2, '%')}</strong>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
            <table className="data-table compact" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th className="sticky-col">Ativo</th>
                  <th>Tipo</th>
                  <th>Data Pagamento</th>
                  <th style={{ textAlign: 'right' }}>Valor / Cota</th>
                  <th style={{ textAlign: 'right' }}>Yield no Evento</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev, idx) => (
                  <tr key={`${ev.symbol}-${ev.payDate}-${idx}`} style={{ cursor: 'pointer' }} onClick={() => navigate(`/acoes/${ev.symbol}`)}>
                    <td className="sticky-col">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <StockLogo src={ev.logo} symbol={ev.symbol} size={26} radius={6} />
                        <div>
                          <div className="mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>{ev.symbol}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{ev.name}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="pill pill-neutral" style={{ fontSize: '0.68rem' }}>{ev.eventType}</span>
                    </td>
                    <td className="mono" style={{ fontSize: '0.8rem' }}>{formatDateBr(ev.payDate)}</td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--positive)' }}>
                      R$ {fmtNum(ev.amount, 4)}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {ev.yieldOnPay != null ? `${fmtNum(ev.yieldOnPay, 2, '%')}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
