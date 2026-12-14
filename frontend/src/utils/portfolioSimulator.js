/**
 * Pure portfolio simulation helpers grounded on the projection engine's asset scenarios
 * combined with an optional fixed-income (CDI/Selic) allocation.
 */

export const PORTFOLIO_PRESETS = [
  {
    id: '1y_balanced',
    label: 'Foco 1 Ano (60% RF / 40% Top 4)',
    description: 'Maior proteção de capital para metas de curto prazo.',
    rfWeight: 0.60,
    topCount: 4,
    defaultHorizonMonths: 12,
  },
  {
    id: '3y_aggressive',
    label: 'Foco 3 Anos (30% RF / 70% Top 7)',
    description: 'Equilíbrio arrojado com caixa para rebalancear quedas.',
    rfWeight: 0.30,
    topCount: 7,
    defaultHorizonMonths: 36,
  },
  {
    id: '100_equities',
    label: '100% Top 5 Ações do Motor',
    description: 'Exposição máxima às 5 melhores ações sem Renda Fixa.',
    rfWeight: 0.0,
    topCount: 5,
    defaultHorizonMonths: 36,
  },
];

export const HORIZON_OPTIONS = [
  { months: 3, label: '3 meses' },
  { months: 6, label: '6 meses' },
  { months: 12, label: '1 ano' },
  { months: 36, label: '3 anos' },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getAssetScenarioReturn(asset, months, scenarioKey) {
  const scenarios = asset?.projections?.scenarios;
  if (!Array.isArray(scenarios) || scenarios.length === 0) return 0;

  if (months <= 12) {
    const match = scenarios.find((s) => s.months === months) || scenarios[scenarios.length - 1];
    return (match?.[scenarioKey]?.returnPct ?? 0) / 100;
  }

  // For >1Y (e.g. 36 months), compound the 1Y rate with realistic annual bounds
  // so single-year fair-value reversions are not compounded unrealistically 3x in a row.
  const oneYear = scenarios.find((s) => s.months === 12) || scenarios[scenarios.length - 1];
  const r1y = (oneYear?.[scenarioKey]?.returnPct ?? 0) / 100;
  const boundedAnnual = clamp(r1y, -0.25, 0.30);
  const years = months / 12;
  return Math.pow(1 + boundedAnnual, years) - 1;
}

/**
 * Simulates a portfolio allocation across Bear, Base, and Bull scenarios.
 */
export function simulatePortfolio({
  capital = 10000,
  rfWeight = 0.30,
  selicAnnualPct = 12,
  months = 12,
  assets = [],
  topCount = 5,
}) {
  const safeCapital = Number.isFinite(Number(capital)) && Number(capital) > 0 ? Number(capital) : 0;
  const safeRfWeight = clamp(Number(rfWeight) || 0, 0, 1);
  const safeSelic = Math.max(0, Number(selicAnnualPct) || 0) / 100;
  const safeMonths = Math.max(1, Number(months) || 12);
  const years = safeMonths / 12;

  const eligibleAssets = (assets || [])
    .filter((a) => Array.isArray(a?.projections?.scenarios) && a.projections.scenarios.length > 0)
    .slice(0, Math.max(1, topCount));

  const effectiveRfWeight = eligibleAssets.length === 0 ? 1 : safeRfWeight;
  const eqWeight = 1 - effectiveRfWeight;

  const rfPrincipal = safeCapital * effectiveRfWeight;
  const eqPrincipal = safeCapital * eqWeight;
  const perAssetPrincipal = eligibleAssets.length > 0 ? eqPrincipal / eligibleAssets.length : 0;

  const rfReturnPct = Math.pow(1 + safeSelic, years) - 1;
  const rfFinal = rfPrincipal * (1 + rfReturnPct);

  const scenarios = {};
  for (const key of ['bear', 'base', 'bull']) {
    let eqFinal = 0;
    for (const asset of eligibleAssets) {
      const r = getAssetScenarioReturn(asset, safeMonths, key);
      eqFinal += perAssetPrincipal * (1 + r);
    }
    const totalFinal = Number((rfFinal + eqFinal).toFixed(2));
    const gain = Number((totalFinal - safeCapital).toFixed(2));
    const returnPct = safeCapital > 0 ? Number(((gain / safeCapital) * 100).toFixed(2)) : 0;
    scenarios[key] = {
      finalValue: totalFinal,
      gain,
      returnPct,
    };
  }

  return {
    capital: safeCapital,
    months: safeMonths,
    rfPrincipal: Number(rfPrincipal.toFixed(2)),
    rfWeightPct: Number((effectiveRfWeight * 100).toFixed(0)),
    rfFinal: Number(rfFinal.toFixed(2)),
    eqPrincipal: Number(eqPrincipal.toFixed(2)),
    eqWeightPct: Number((eqWeight * 100).toFixed(0)),
    allocations: eligibleAssets.map((a) => ({
      symbol: a.symbol,
      name: a.name,
      score: a.score,
      amount: Number(perAssetPrincipal.toFixed(2)),
    })),
    scenarios,
  };
}
