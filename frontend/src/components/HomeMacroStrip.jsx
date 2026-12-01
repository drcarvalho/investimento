import React from 'react';
import { fmtMacroVal } from '../utils/format';

export default function HomeMacroStrip({ market, loading, sentiment, upPct, downPct, orderedMacro }) {
  return (
    <section aria-label="Resumo do mercado e indicadores macroeconômicos" className="portal-summary-strip">
      <div className="portal-summary-cell">
        <div style={styles.cellTop}>
          <span style={styles.cellLabel}>
            {market?.ibovespa?.isProxy ? 'B3 Top 50' : market?.ibovespa?.name || 'B3 Top 50'}
          </span>
          {!loading && market?.summary ? (
            <span className={`pill ${sentiment.cls}`} style={{ fontSize: '0.62rem', padding: '0.08rem 0.4rem' }}>
              {sentiment.label}
            </span>
          ) : (
            <span style={styles.sourceTag}>B3</span>
          )}
        </div>
        {loading ? (
          <div className="skeleton" style={{ height: 22, width: '58%', marginTop: 4 }} />
        ) : (
          <>
            <div
              className="num"
              style={{
                ...styles.cellVal,
                color:
                  market?.ibovespa?.change == null
                    ? 'var(--text-primary)'
                    : market.ibovespa.change >= 0
                    ? 'var(--positive)'
                    : 'var(--negative)',
              }}
            >
              {market?.ibovespa?.change != null
                ? `${market.ibovespa.change >= 0 ? '▲ +' : '▼ '}${Math.abs(market.ibovespa.change).toFixed(2).replace('.', ',')}%`
                : '—'}
            </div>
            {market?.summary && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: 2 }}>
                <div style={styles.miniBreadth} aria-hidden="true">
                  <div style={{ width: `${upPct}%`, background: 'var(--positive-bright)', height: '100%' }} />
                  <div style={{ width: `${downPct}%`, background: 'var(--negative-bright)', height: '100%' }} />
                </div>
                <span className="mono" style={{ fontSize: '0.67rem', color: 'var(--text-subtle)' }}>
                  {market.summary.stocksUp}↑ {market.summary.stocksDown}↓
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {orderedMacro.length > 0
        ? orderedMacro.map((item) => (
            <div key={item.key} className="portal-summary-cell" title={`Fonte oficial: Banco Central (SGS) · Ref. ${item.ref_date}`}>
              <div style={styles.cellTop}>
                <span style={styles.cellLabel}>{item.name}</span>
                <span style={styles.sourceTag}>BCB</span>
              </div>
              <div className="num" style={styles.cellVal}>
                {fmtMacroVal(item)}
              </div>
              <div className="mono" style={styles.cellMeta}>
                Ref. {item.ref_date}
              </div>
            </div>
          ))
        : loading
        ? [1, 2, 3, 4].map((n) => (
            <div key={n} className="portal-summary-cell" aria-hidden="true">
              <div className="skeleton" style={{ height: 11, width: '55%', marginBottom: 8 }} />
              <div className="skeleton" style={{ height: 22, width: '48%' }} />
            </div>
          ))
        : ['Dólar PTAX', 'Meta Selic', 'IPCA 12m', 'IPCA Mensal'].map((label) => (
            <div key={label} className="portal-summary-cell">
              <div style={styles.cellTop}>
                <span style={styles.cellLabel}>{label}</span>
                <span style={styles.sourceTag}>BCB</span>
              </div>
              <div className="num" style={styles.cellVal}>—</div>
              <div className="mono" style={styles.cellMeta}>Indisponível</div>
            </div>
          ))}
    </section>
  );
}

const styles = {
  cellTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginBottom: 2 },
  cellLabel: { fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' },
  sourceTag: { fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-subtle)', padding: '0.08rem 0.35rem', borderRadius: 3, background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' },
  cellVal: { fontSize: '1.18rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.2 },
  cellMeta: { fontSize: '0.67rem', color: 'var(--text-subtle)', marginTop: 2 },
  miniBreadth: { flex: 1, height: 5, borderRadius: 999, overflow: 'hidden', display: 'flex', background: 'var(--border-subtle)', maxWidth: 80 },
};
