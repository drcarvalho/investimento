/**
 * Pure fundamental projection calculations (Graham, Bazin, ROE, DY, and Bear/Base/Bull scenarios).
 */

const MARKET_STRESS_ANNUAL = 0.18; // 18% systemic equity market stress in Bear scenario (scaled by sqrt(t))

/**
 * Calculates Graham Intrinsic Value: VI = sqrt(22.5 * LPA * VPA).
 */
function calcGraham(price, pl, pvp) {
  if (!price || !pl || pl <= 0 || !pvp || pvp <= 0) return null;
  const lpa = price / pl;
  const vpa = price / pvp;
  const vi = Math.sqrt(22.5 * lpa * vpa);
  return Number(vi.toFixed(2));
}

/**
 * Calculates Bazin Price Ceiling: Preco Teto = (DY% / 100 * price) / 0.06.
 */
function calcBazin(price, dy) {
  if (!price || !dy || dy <= 0) return null;
  const annualDiv = (dy / 100) * price;
  return Number((annualDiv / 0.06).toFixed(2));
}

function getReversionFactor(months) {
  if (months <= 3) return 0.20;
  if (months <= 6) return 0.45;
  if (months <= 12) return 0.75;
  return 1.0;
}

/**
 * Builds 3-scenario projections for 3M / 6M / 1Y horizons.
 *
 * Scenarios:
 * - Bull (otimista): full positive reversion to fair value + organic growth + dividends
 * - Base (neutro):   partial reversion + organic growth + dividends
 * - Bear (pessimista): systemic equity market stress (18% * sqrt(t)) + leverage/loss risk
 *                      + downside overvaluation pressure + partial dividends
 */
function buildProjections(price, metrics, st) {
  if (!price || price <= 0) return null;

  const val = st?.valuation || {};
  const rent = st?.rentabilidade || {};
  const endiv = st?.endividamento || {};

  const pl = metrics?.pl ?? val.pl;
  const pvp = metrics?.pvp ?? val.pvp;
  const dy = metrics?.dy ?? val.dividendYield ?? 0;
  const roe = metrics?.roe ?? rent.roe ?? 0;
  const divEbitda = metrics?.dividaLiquidaEbitda ?? endiv.dividaLiquidaEbitda;

  const graham = calcGraham(price, pl, pvp);
  const bazin = calcBazin(price, dy);

  const grahamUpside = graham != null ? (graham - price) / price : null;
  const bazinUpside = bazin != null ? (bazin - price) / price : null;
  const fairTargets = [grahamUpside, bazinUpside].filter((v) => v !== null);
  const avgFairUpside =
    fairTargets.length > 0
      ? fairTargets.reduce((a, b) => a + b, 0) / fairTargets.length
      : 0;

  const annualGrowth =
    roe > 0 ? (roe / 100) * (1 - (dy > 0 ? Math.min(dy / roe, 0.8) : 0.3)) : 0;
  const annualDivReturn = dy / 100;

  const sectorLower = String(st?.sector || '').toLowerCase();
  const isFinancialSector = /financeir|banco|seguro|previd|intermedi/.test(sectorLower);
  let debtRisk = 0;
  if (!isFinancialSector && divEbitda != null) {
    if (divEbitda > 4) debtRisk = 0.15;
    else if (divEbitda > 3) debtRisk = 0.10;
    else if (divEbitda > 2.5) debtRisk = 0.05;
  }
  const earningsRisk = pl != null && pl < 0 ? 0.15 : 0;
  const totalRisk = debtRisk + earningsRisk;

  const horizons = [
    { label: '3 meses', months: 3 },
    { label: '6 meses', months: 6 },
    { label: '1 ano', months: 12 },
  ];

  const clamp = (v) => Math.max(-0.60, Math.min(1.20, v));

  const scenarios = horizons.map((h) => {
    const t = h.months / 12;
    const organicGrowth = Math.pow(1 + annualGrowth, t) - 1;
    const divIncome = annualDivReturn * t;
    const reversionReturn = avgFairUpside * getReversionFactor(h.months);

    const rawBull = Math.max(0, reversionReturn) + organicGrowth + divIncome + organicGrowth * 0.3;
    const rawBase = reversionReturn * 0.5 + organicGrowth + divIncome;
    const marketStress = MARKET_STRESS_ANNUAL * Math.sqrt(t);
    const overvaluationDrag = avgFairUpside < 0 ? Math.abs(reversionReturn) * 0.75 : 0;
    const rawBear = -marketStress - totalRisk * t - overvaluationDrag + divIncome * 0.5;

    const base = clamp(rawBase);
    const bull = Math.max(base, clamp(rawBull));
    const bear = Math.min(base, clamp(rawBear));

    return {
      horizon: h.label,
      months: h.months,
      bull: {
        returnPct: Number((bull * 100).toFixed(1)),
        price: Number((price * (1 + bull)).toFixed(2)),
      },
      base: {
        returnPct: Number((base * 100).toFixed(1)),
        price: Number((price * (1 + base)).toFixed(2)),
      },
      bear: {
        returnPct: Number((bear * 100).toFixed(1)),
        price: Number((price * (1 + bear)).toFixed(2)),
      },
    };
  });

  const methods = [];
  if (graham) methods.push(`Graham (VI = √(22,5 × LPA × VPA)) → R$ ${graham.toFixed(2)}`);
  if (bazin) methods.push(`Bazin (Preço Teto = Div. Anual ÷ 6%) → R$ ${bazin.toFixed(2)}`);
  if (roe > 0) {
    methods.push(
      `Crescimento orgânico via ROE de ${roe}% (retendo ${((1 - (dy > 0 ? Math.min(dy / roe, 0.8) : 0.3)) * 100).toFixed(0)}% dos lucros)`
    );
  }
  if (dy > 0) methods.push(`Dividendos projetados: ${dy}% a.a.`);
  methods.push(`Estresse sistêmico no cenário Bear: -${(MARKET_STRESS_ANNUAL * 100).toFixed(0)}% × √(t)`);
  if (totalRisk > 0) {
    methods.push(
      `Desconto adicional de risco: ${(totalRisk * 100).toFixed(0)}% a.a. (alavancagem${earningsRisk > 0 ? ' + prejuízo' : ''})`
    );
  }

  return {
    currentPrice: price,
    fairValue: {
      graham,
      bazin,
      avgUpside: Number((avgFairUpside * 100).toFixed(1)),
    },
    scenarios,
    methodology: methods,
  };
}

module.exports = {
  MARKET_STRESS_ANNUAL,
  calcGraham,
  calcBazin,
  buildProjections,
};
