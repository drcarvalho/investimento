import React from 'react';
import { showToast } from './Toast';

function fmtBrl(val) {
  if (val == null || isNaN(val)) return '—';
  return Number(val).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function PortfolioRebalancePanel({ positions, summary }) {
  const [subTab, setSubTab] = React.useState('aporte');
  const [aporteAmount, setAporteAmount] = React.useState('1500');
  const [targets, setTargets] = React.useState(() => {
    const equal = positions.length > 0 ? Number((100 / positions.length).toFixed(1)) : 0;
    return Object.fromEntries(positions.map((p) => [p.symbol, equal]));
  });

  React.useEffect(() => {
    setTargets((prev) => {
      const next = { ...prev };
      const equal = positions.length > 0 ? Number((100 / positions.length).toFixed(1)) : 0;
      for (const p of positions) {
        if (next[p.symbol] === undefined) next[p.symbol] = equal;
      }
      return next;
    });
  }, [positions]);

  const totalTargetPct = Object.values(targets).reduce((acc, v) => acc + (Number(v) || 0), 0);

  const plan = React.useMemo(() => {
    const aporte = Math.max(0, Number(aporteAmount) || 0);
    const currentTotal = summary.totalValue || 0;
    const futureTotal = currentTotal + aporte;
    if (futureTotal <= 0 || positions.length === 0) return [];

    const deficits = positions.map((p) => {
      const tgtPct = Math.max(0, Number(targets[p.symbol]) || 0);
      const desiredVal = futureTotal * (tgtPct / 100);
      const curVal = p.current_value || 0;
      const deficit = Math.max(0, desiredVal - curVal);
      return { ...p, tgtPct, desiredVal, curVal, deficit };
    });

    const sumDeficits = deficits.reduce((acc, d) => acc + d.deficit, 0);
    return deficits
      .map((d) => {
        const suggestedMoney = sumDeficits > 0 ? (d.deficit / sumDeficits) * aporte : 0;
        const unitPrice = d.current_price || d.avg_price || 0;
        const suggestedQty = unitPrice > 0 ? Math.floor(suggestedMoney / unitPrice) : 0;
        const actualSpend = suggestedQty * unitPrice;
        return { ...d, suggestedMoney, suggestedQty, actualSpend, unitPrice };
      })
      .sort((a, b) => b.suggestedMoney - a.suggestedMoney);
  }, [positions, summary.totalValue, aporteAmount, targets]);

  const handleEqualize = () => {
    if (positions.length === 0) return;
    const eq = Number((100 / positions.length).toFixed(1));
    setTargets(Object.fromEntries(positions.map((p) => [p.symbol, eq])));
  };

  const handleCopyIrpf = async () => {
    const lines = positions.map((p) => {
      const code = p.asset_type === 'fii' ? 'Grupo 07 · Código 03 (FII)' : 'Grupo 03 · Código 01 (Ações)';
      const cost = (p.quantity * p.avg_price).toFixed(2).replace('.', ',');
      return `${p.symbol} | ${code} | ${p.quantity} cotas/ações ao preço médio de R$ ${Number(p.avg_price).toFixed(2).replace('.', ',')} | Custo total: R$ ${cost}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Resumo auxiliar de IRPF copiado para a área de transferência.', 'success');
    } catch {
      showToast('Não foi possível copiar o resumo.', 'error');
    }
  };

  return (
    <div className="card" style={{ padding: '1.25rem 1.35rem', marginBottom: '1.25rem', borderLeft: '3px solid var(--brand)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`pf-pill ${subTab === 'aporte' ? 'active' : ''}`}
            onClick={() => setSubTab('aporte')}
          >
            Aporte Inteligente (Rebalanceamento)
          </button>
          <button
            type="button"
            className={`pf-pill ${subTab === 'irpf' ? 'active' : ''}`}
            onClick={() => setSubTab('irpf')}
          >
            Resumo Auxiliar de IRPF
          </button>
        </div>

        {subTab === 'aporte' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label htmlFor="pf-aporte-val" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Valor do aporte (R$):
            </label>
            <input
              id="pf-aporte-val"
              type="number"
              inputMode="decimal"
              min="50"
              step="50"
              value={aporteAmount}
              onChange={(e) => setAporteAmount(e.target.value)}
              className="field-input mono"
              style={{ width: 120, padding: '0.32rem 0.5rem' }}
            />
            <button type="button" className="btn btn-ghost" style={{ fontSize: '0.74rem' }} onClick={handleEqualize}>
              Pesos Iguais
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost" style={{ fontSize: '0.76rem' }} onClick={handleCopyIrpf}>
            Copiar discriminação IRPF
          </button>
        )}
      </div>

      {subTab === 'aporte' ? (
        <div>
          <div style={{ fontSize: '0.74rem', color: Math.abs(totalTargetPct - 100) <= 1 ? 'var(--positive)' : 'var(--warning)', marginBottom: '0.6rem' }}>
            Soma das metas: <strong className="num">{totalTargetPct.toFixed(1).replace('.', ',')}%</strong> {Math.abs(totalTargetPct - 100) > 1 ? '(ajuste para somar ~100%)' : '✓'}
          </div>
          <div className="mobile-cards-list" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', marginBottom: '0.25rem' }}>
            {plan.map((item) => (
              <div key={`m-ap-${item.symbol}`} className="mobile-asset-card">
                <div className="mobile-asset-top">
                  <div>
                    <strong className="mono" style={{ fontSize: '0.92rem' }}>{item.symbol}</strong>
                    <div className="num" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      Atual: {fmtBrl(item.curVal)} · Cotação: {fmtBrl(item.unitPrice)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="num" style={{ fontWeight: 800, fontSize: '0.92rem', color: item.suggestedQty > 0 ? 'var(--positive)' : 'var(--text-subtle)' }}>
                      {item.suggestedQty > 0 ? `Comprar +${item.suggestedQty}` : 'Manter'}
                    </div>
                    <div className="num" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                      {item.actualSpend > 0 ? fmtBrl(item.actualSpend) : '—'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>Meta na carteira (%)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="1"
                    value={targets[item.symbol] ?? 0}
                    onChange={(e) => setTargets((prev) => ({ ...prev, [item.symbol]: Number(e.target.value) }))}
                    className="field-input mono"
                    style={{ width: 88, textAlign: 'right', padding: '0.3rem 0.5rem' }}
                    aria-label={`Meta percentual de ${item.symbol}`}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
          <table className="data-table compact" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>Ativo</th>
                <th style={{ textAlign: 'right' }}>Atual</th>
                <th style={{ textAlign: 'right' }}>Meta (%)</th>
                <th style={{ textAlign: 'right' }}>Cotação</th>
                <th style={{ textAlign: 'right' }}>Comprar (Qtd)</th>
                <th style={{ textAlign: 'right' }}>Valor Estimado</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((item) => (
                <tr key={item.symbol}>
                  <td><strong className="mono">{item.symbol}</strong></td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmtBrl(item.curVal)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={targets[item.symbol] ?? 0}
                      onChange={(e) => setTargets((prev) => ({ ...prev, [item.symbol]: Number(e.target.value) }))}
                      className="field-input mono"
                      style={{ width: 68, textAlign: 'right', padding: '0.2rem 0.4rem' }}
                    />
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmtBrl(item.unitPrice)}</td>
                  <td className="num" style={{ textAlign: 'right', fontWeight: 800, color: item.suggestedQty > 0 ? 'var(--positive)' : 'var(--text-subtle)' }}>
                    {item.suggestedQty > 0 ? `+${item.suggestedQty}` : '0'}
                  </td>
                  <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                    {item.actualSpend > 0 ? fmtBrl(item.actualSpend) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : (
        <div>
          <div className="mobile-cards-list" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
            {positions.map((p) => {
              const isFii = p.asset_type === 'fii';
              const cost = p.quantity * p.avg_price;
              return (
                <div key={`m-ir-${p.symbol}`} className="mobile-asset-card">
                  <div className="mobile-asset-top">
                    <div>
                      <strong className="mono" style={{ fontSize: '0.9rem' }}>{p.symbol}</strong>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {isFii ? 'Grupo 07 · Código 03 (FII)' : 'Grupo 03 · Código 01 (Ações)'}
                      </div>
                    </div>
                    <strong className="num" style={{ fontSize: '0.9rem' }}>{fmtBrl(cost)}</strong>
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }} className="num">
                    {p.quantity} un. × PM {fmtBrl(p.avg_price)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
          <table className="data-table compact" style={{ minWidth: 660 }}>
            <thead>
              <tr>
                <th>Ativo</th>
                <th>Grupo / Código IRPF</th>
                <th style={{ textAlign: 'right' }}>Qtd</th>
                <th style={{ textAlign: 'right' }}>Preço Médio</th>
                <th style={{ textAlign: 'right' }}>Custo de Aquisição</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => {
                const isFii = p.asset_type === 'fii';
                const cost = p.quantity * p.avg_price;
                return (
                  <tr key={p.symbol}>
                    <td><strong className="mono">{p.symbol}</strong></td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {isFii ? 'Grupo 07 · Código 03 (FII)' : 'Grupo 03 · Código 01 (Ações)'}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>{p.quantity}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{fmtBrl(p.avg_price)}</td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{fmtBrl(cost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.73rem', color: 'var(--text-subtle)' }}>
            Auxiliar informativo baseado nas posições registradas. Confira sempre com o Informe de Rendimentos oficial da sua corretora e da B3.
          </p>
        </div>
      )}
    </div>
  );
}
