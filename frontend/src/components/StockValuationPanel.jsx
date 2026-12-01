import React from 'react';
import ViabilityBadge from './ViabilityBadge';
import { ShieldCheckIcon, CheckCircleIcon, CalculatorIcon } from './Icons';
import { fmtNum } from '../utils/format';

function RadialScore({ score, color }) {
  const val = score ?? 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (val / 100) * c;
  return (
    <div style={{ position: 'relative', width: 84, height: 84, flexShrink: 0 }}>
      <svg width="84" height="84" viewBox="0 0 84 84">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--border-subtle)" strokeWidth="7" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform="rotate(-90 42 42)"
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span className="num" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
          {score != null ? score : '—'}
        </span>
        <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 600 }}>/100</span>
      </div>
    </div>
  );
}

function FairPriceBox({ title, formula, fairPrice, currentPrice, upside }) {
  const isPos = (upside ?? 0) >= 0;
  return (
    <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '0.95rem' }}>
      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)' }}>{title}</div>
      <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-subtle)', marginBottom: '0.45rem' }}>{formula}</div>
      <div className="num" style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)' }}>
        {fairPrice != null ? `R$ ${fmtNum(fairPrice)}` : '—'}
      </div>
      {upside != null && currentPrice > 0 ? (
        <div className="num" style={{ fontSize: '0.76rem', fontWeight: 700, color: isPos ? 'var(--positive)' : 'var(--negative)', marginTop: 4 }}>
          {isPos ? 'Margem de +' : 'Ágio de '}
          {fmtNum(Math.abs(upside), 1, '%')} frente à cotação
        </div>
      ) : (
        <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: 4 }}>Dados insuficientes</div>
      )}
    </div>
  );
}

export default function StockValuationPanel({ viab, viabDotColor, fv, currentPrice }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1.15rem' }}>
      <div className="card" style={{ padding: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          <h2 className="section-title" style={{ fontSize: '0.98rem' }}>
            <span style={{ color: viabDotColor, display: 'flex' }}><ShieldCheckIcon size={18} /></span>
            Saúde Fundamentalista
          </h2>
          <ViabilityBadge viability={viab} />
        </div>

        {viab.reasons && viab.reasons.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            <RadialScore score={viab.score} color={viabDotColor} />
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: 1, minWidth: 200 }}>
              {viab.reasons.map((reason, i) => (
                <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  <span style={{ color: viabDotColor, display: 'flex', flexShrink: 0 }}>
                    <CheckCircleIcon size={14} />
                  </span>
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: 0 }}>
            Indicadores fundamentalistas completos indisponíveis para cálculo automático deste ativo.
          </p>
        )}
      </div>

      <div className="card" style={{ padding: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          <h2 className="section-title" style={{ fontSize: '0.98rem' }}>
            <span style={{ color: 'var(--brand)', display: 'flex' }}><CalculatorIcon size={18} /></span>
            Preço Justo (Graham &amp; Bazin)
          </h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
          <FairPriceBox
            title="Fórmula de Graham"
            formula="√(22,5 × LPA × VPA)"
            fairPrice={fv.grahamPrice}
            currentPrice={currentPrice}
            upside={fv.grahamUpside}
          />
          <FairPriceBox
            title="Preço Teto Bazin"
            formula="Dividendo Anual ÷ 6%"
            fairPrice={fv.bazinPrice}
            currentPrice={currentPrice}
            upside={fv.bazinUpside}
          />
        </div>
      </div>
    </div>
  );
}
