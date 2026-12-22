import React from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { fmtBrl, fmtPct } from '../utils/format';

function PauseIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <rect x="2" y="1.5" width="2.8" height="9" rx="0.8" />
      <rect x="7.2" y="1.5" width="2.8" height="9" rx="0.8" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M2.5 1.8a.6.6 0 0 1 .9-.52l6.8 4.2a.6.6 0 0 1 0 1.04l-6.8 4.2a.6.6 0 0 1-.9-.52V1.8Z" />
    </svg>
  );
}

function TickerTape() {
  const navigate = useNavigate();
  const [items, setItems] = React.useState([]);
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiFetch('/api/market', { signal: controller.signal }).catch(() => null),
      apiFetch('/api/macro', { signal: controller.signal }).catch(() => null),
    ]).then(([market, macro]) => {
      if (controller.signal.aborted) return;
      const list = [];

      if (market?.ibovespa) {
        list.push({
          key: 'ibov',
          label: market.ibovespa.isProxy ? 'IBOV (TOP 50)' : market.ibovespa.name,
          price: null,
          change: market.ibovespa.change,
          to: '/explorar?tab=acoes',
        });
      }

      if (market?.ifix?.change != null) {
        list.push({
          key: 'ifix',
          label: market.ifix.isProxy ? 'IFIX (FIIs)' : market.ifix.name,
          price: null,
          change: market.ifix.change,
          to: '/explorar?tab=fiis&type=fii',
        });
      }

      for (const m of macro?.indicators || []) {
        if (m.key === 'ptax_usd' || m.key === 'selic') {
          list.push({
            key: `macro-${m.key}`,
            label: m.key === 'ptax_usd' ? 'DÓLAR PTAX' : 'SELIC',
            price:
              m.unit === 'R$'
                ? `R$ ${Number(m.value).toFixed(2).replace('.', ',')}`
                : `${Number(m.value).toFixed(2).replace('.', ',')}%`,
            change: null,
            to: null,
          });
        }
      }

      const stocks = (market?.heatmap || []).slice(0, 14);
      for (const s of stocks) {
        list.push({
          key: s.symbol,
          label: s.symbol,
          price: typeof s.price === 'number' ? fmtBrl(s.price) : null,
          change: typeof s.change === 'number' ? s.change : null,
          to: `/acoes/${s.symbol}`,
        });
      }

      setItems(list);
    });
    return () => controller.abort();
  }, []);

  if (items.length === 0) return null;

  const trackItems = [...items, ...items];

  return (
    <div className="ticker-tape" aria-label="Cotações da B3 (podem ter atraso)">
      <button
        type="button"
        className="ticker-control"
        onClick={() => setPaused((p) => !p)}
        title={paused ? 'Retomar carrossel de cotações' : 'Pausar carrossel de cotações'}
        aria-label={paused ? 'Retomar carrossel de cotações' : 'Pausar carrossel de cotações'}
        aria-pressed={paused}
      >
        <span className="live-dot" style={{ width: 6, height: 6, opacity: paused ? 0.35 : 1 }} />
        <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--text-secondary)' }}>
          {paused ? <PlayIcon /> : <PauseIcon />}
        </span>
      </button>

      <div className="ticker-viewport">
        <div className={`ticker-track ${paused ? 'is-paused' : ''}`}>
          {trackItems.map((it, idx) => {
            const isDuplicate = idx >= items.length;
            const isPos = (it.change ?? 0) >= 0;
            const Tag = it.to ? 'button' : 'span';
            return (
              <Tag
                key={`${it.key}-${idx}`}
                type={it.to ? 'button' : undefined}
                tabIndex={isDuplicate ? -1 : undefined}
                aria-hidden={isDuplicate ? 'true' : undefined}
                className={`ticker-item ${it.to ? 'ticker-clickable' : ''}`}
                onClick={it.to ? () => navigate(it.to) : undefined}
              >
                <span className="ticker-sym mono">{it.label}</span>
                {it.price && <span className="ticker-price num">{it.price}</span>}
                {it.change != null && (
                  <span className={`ticker-chg num ${isPos ? 'pos' : 'neg'}`}>
                    {isPos ? '▲ ' : '▼ '}
                    {fmtPct(it.change, 2, { signed: true })}
                  </span>
                )}
              </Tag>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default TickerTape;
