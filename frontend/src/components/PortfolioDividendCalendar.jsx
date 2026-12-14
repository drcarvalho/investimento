import React from 'react';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export default function PortfolioDividendCalendar({ positions, summary, selicRate, displayBrl }) {
  const [selectedMonth, setSelectedMonth] = React.useState(null);

  const monthly = React.useMemo(() => {
    const arr = new Array(12).fill(0);
    for (const p of positions) {
      const annual = p.estimated_annual_dividend || 0;
      if (annual <= 0) continue;
      if (p.asset_type === 'fii') {
        for (let m = 0; m < 12; m += 1) arr[m] += annual / 12;
      } else {
        for (const m of [2, 5, 8, 11]) arr[m] += annual / 4;
      }
    }
    return arr;
  }, [positions]);

  const maxVal = Math.max(...monthly, 1);
  const activeIdx = selectedMonth ?? new Date().getMonth();

  return (
    <div className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <h2 className="section-title" style={{ fontSize: '0.96rem', margin: 0 }}>
            Calendário Estimado de Proventos &amp; Benchmark Selic
          </h2>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
            FIIs distribuídos mensalmente; ações estimadas em ciclos trimestrais (base DY 12m). Toque ou passe o mouse em um mês.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="pill pill-brand num" style={{ fontSize: '0.74rem' }}>
            {MONTHS[activeIdx]}: {displayBrl(monthly[activeIdx])}
          </span>
          {selicRate != null && (
            <>
              <span className="pill pill-neutral num" style={{ fontSize: '0.74rem' }}>
                Selic (BCB): {selicRate.toFixed(2).replace('.', ',')}% a.a.
              </span>
              {summary.totalProfitLossPct != null && (
                <span
                  className={`pill num ${summary.totalProfitLossPct >= selicRate ? 'pill-pos' : 'pill-warn'}`}
                  style={{ fontSize: '0.74rem' }}
                >
                  Carteira vs. Selic: {summary.totalProfitLossPct >= selicRate ? '+' : ''}
                  {(summary.totalProfitLossPct - selicRate).toFixed(2).replace('.', ',')} p.p.
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="pf-monthly-bars" role="group" aria-label="Projeção mensal de dividendos">
        {MONTHS.map((label, idx) => {
          const val = monthly[idx];
          const pctH = val > 0 ? Math.max(10, Math.round((val / maxVal) * 100)) : 4;
          const isActive = activeIdx === idx;
          return (
            <button
              key={label}
              type="button"
              className={`pf-month-col ${isActive ? 'active' : ''}`}
              style={{ border: 'none', background: 'transparent', padding: 0 }}
              onClick={() => setSelectedMonth(idx)}
              onMouseEnter={() => setSelectedMonth(idx)}
              title={`${label}: ${displayBrl(val)}`}
              aria-label={`${label}: ${displayBrl(val)}`}
              aria-pressed={isActive}
            >
              <div className="pf-month-bar" style={{ height: `${pctH}%`, opacity: val > 0 ? 0.88 : 0.2 }} />
              <span className="pf-month-label">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
