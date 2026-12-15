import React from 'react';
import { fmtMacroVal, fmtPct } from '../utils/format';

export default function HomeMacroStrip({ market, loading, sentiment, upPct, downPct, orderedMacro }) {
  const ptax = orderedMacro.find((m) => m.key === 'ptax_usd');
  const selic = orderedMacro.find((m) => m.key === 'selic');
  const ipca12 = orderedMacro.find((m) => m.key === 'ipca_12m');
  const ipcaMes = orderedMacro.find((m) => m.key === 'ipca_mensal');

  const ibovChg = market?.ibovespa?.change;
  const ifix = market?.ifix;
  const ifixChg = ifix?.change;

  return (
    <section aria-label="Resumo do mercado e indicadores macroeconômicos" className="portal-summary-strip">
      {/* 1. IBOVESPA / B3 Top 50 */}
      <div className="portal-summary-cell" title={market?.ibovespa?.isProxy ? 'Variação ponderada das 50 principais ações da B3 por valor de mercado' : 'Índice Ibovespa (B3)'}>
        <div style={styles.cellTop}>
          <span style={styles.cellLabel}>
            {market?.ibovespa?.isProxy ? 'Ibovespa (Top 50)' : market?.ibovespa?.name || 'Ibovespa'}
          </span>
          {!loading && market?.summary ? (
            <span className={`pill ${sentiment.cls}`} style={{ fontSize: '0.61rem', padding: '0.08rem 0.42rem' }}>
              {sentiment.label}
            </span>
          ) : (
            <span style={styles.sourceTag}>B3</span>
          )}
        </div>
        {loading ? (
          <div className="skeleton" style={{ height: 24, width: '60%', marginTop: 4 }} />
        ) : (
          <>
            <div
              className="num"
              style={{
                ...styles.cellVal,
                color:
                  ibovChg == null
                    ? 'var(--text-primary)'
                    : ibovChg >= 0
                    ? 'var(--positive)'
                    : 'var(--negative)',
              }}
            >
              {ibovChg != null
                ? `${ibovChg >= 0 ? '▲ ' : '▼ '}${fmtPct(ibovChg, 2, { signed: true })}`
                : '—'}
            </div>
            {market?.summary && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: 3 }}>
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

      {/* 2. IFIX / FIIs Líquidos */}
      <div className="portal-summary-cell" title={ifix?.isProxy ? 'Média dos principais FIIs líquidos listados na B3' : 'Índice de Fundos Imobiliários (IFIX)'}>
        <div style={styles.cellTop}>
          <span style={styles.cellLabel}>{ifix?.isProxy ? 'IFIX (FIIs B3)' : ifix?.name || 'IFIX'}</span>
          <span style={styles.sourceTag}>FIIs</span>
        </div>
        {loading ? (
          <div className="skeleton" style={{ height: 24, width: '55%', marginTop: 4 }} />
        ) : (
          <>
            <div
              className="num"
              style={{
                ...styles.cellVal,
                color:
                  ifixChg == null
                    ? 'var(--text-primary)'
                    : ifixChg >= 0
                    ? 'var(--positive)'
                    : 'var(--negative)',
              }}
            >
              {ifixChg != null
                ? `${ifixChg >= 0 ? '▲ ' : '▼ '}${fmtPct(ifixChg, 2, { signed: true })}`
                : '—'}
            </div>
            <div className="mono" style={styles.cellMeta}>
              {ifix?.totalCount > 0 ? `${ifix.upCount}↑ ${ifix.downCount}↓ · ${ifix.totalCount} fundos` : 'Fundos imobiliários'}
            </div>
          </>
        )}
      </div>

      {/* 3. Dólar PTAX */}
      <div
        className="portal-summary-cell"
        title={ptax ? `Fonte oficial: Banco Central (SGS) · Ref. ${ptax.ref_date}` : 'Dólar PTAX (Banco Central)'}
      >
        <div style={styles.cellTop}>
          <span style={styles.cellLabel}>{ptax?.name || 'Dólar PTAX'}</span>
          <span style={styles.sourceTag}>BCB</span>
        </div>
        {loading && !ptax ? (
          <div className="skeleton" style={{ height: 24, width: '62%', marginTop: 4 }} />
        ) : (
          <>
            <div className="num" style={styles.cellVal}>
              {ptax ? fmtMacroVal(ptax) : '—'}
            </div>
            <div className="mono" style={styles.cellMeta}>
              {ptax?.ref_date ? `Ref. ${ptax.ref_date}` : 'Indisponível'}
            </div>
          </>
        )}
      </div>

      {/* 4. Meta Selic */}
      <div
        className="portal-summary-cell"
        title={selic ? `Fonte oficial: Banco Central (SGS) · Ref. ${selic.ref_date}` : 'Meta Selic (Banco Central)'}
      >
        <div style={styles.cellTop}>
          <span style={styles.cellLabel}>{selic?.name || 'Meta Selic'}</span>
          <span style={styles.sourceTag}>BCB</span>
        </div>
        {loading && !selic ? (
          <div className="skeleton" style={{ height: 24, width: '58%', marginTop: 4 }} />
        ) : (
          <>
            <div className="num" style={styles.cellVal}>
              {selic ? fmtMacroVal(selic) : '—'}
            </div>
            <div className="mono" style={styles.cellMeta}>
              {selic?.ref_date ? `Ref. ${selic.ref_date}` : 'Indisponível'}
            </div>
          </>
        )}
      </div>

      {/* 5. IPCA (12m + Mensal) */}
      <div
        className="portal-summary-cell"
        title={ipca12 ? `Fonte oficial: Banco Central (SGS) · Ref. ${ipca12.ref_date}` : 'IPCA (Banco Central)'}
      >
        <div style={styles.cellTop}>
          <span style={styles.cellLabel}>IPCA (12m)</span>
          <span style={styles.sourceTag}>BCB</span>
        </div>
        {loading && !ipca12 ? (
          <div className="skeleton" style={{ height: 24, width: '55%', marginTop: 4 }} />
        ) : (
          <>
            <div className="num" style={styles.cellVal}>
              {ipca12 ? fmtMacroVal(ipca12) : '—'}
            </div>
            <div className="mono" style={styles.cellMeta}>
              {ipcaMes
                ? `Mês: ${fmtMacroVal(ipcaMes)} · ${ipca12?.ref_date || ipcaMes.ref_date}`
                : ipca12?.ref_date
                ? `Ref. ${ipca12.ref_date}`
                : 'Indisponível'}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

const styles = {
  cellTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginBottom: 2 },
  cellLabel: { fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' },
  sourceTag: { fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-subtle)', padding: '0.08rem 0.36rem', borderRadius: 4, background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' },
  cellVal: { fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.2 },
  cellMeta: { fontSize: '0.68rem', color: 'var(--text-subtle)', marginTop: 2 },
  miniBreadth: { flex: 1, height: 5, borderRadius: 999, overflow: 'hidden', display: 'flex', background: 'var(--border-subtle)', maxWidth: 80 },
};
