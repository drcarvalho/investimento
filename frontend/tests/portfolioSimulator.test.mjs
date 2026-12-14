import test from 'node:test';
import assert from 'node:assert/strict';
import { simulatePortfolio } from '../src/utils/portfolioSimulator.js';

const SAMPLE_ASSETS = [
  {
    symbol: 'PETR4',
    name: 'Petrobras PN',
    score: 91.5,
    projections: {
      scenarios: [
        { months: 3, bear: { returnPct: -7.2 }, base: { returnPct: 18.0 }, bull: { returnPct: 32.0 } },
        { months: 6, bear: { returnPct: -9.1 }, base: { returnPct: 38.0 }, bull: { returnPct: 68.0 } },
        { months: 12, bear: { returnPct: -10.8 }, base: { returnPct: 75.3 }, bull: { returnPct: 120.0 } },
      ],
    },
  },
  {
    symbol: 'BBAS3',
    name: 'Banco do Brasil ON',
    score: 88.5,
    projections: {
      scenarios: [
        { months: 3, bear: { returnPct: -7.9 }, base: { returnPct: 12.0 }, bull: { returnPct: 22.0 } },
        { months: 6, bear: { returnPct: -10.6 }, base: { returnPct: 25.0 }, bull: { returnPct: 45.0 } },
        { months: 12, bear: { returnPct: -13.8 }, base: { returnPct: 48.9 }, bull: { returnPct: 82.4 } },
      ],
    },
  },
];

test('simulatePortfolio splits capital accurately between fixed income and top equities', () => {
  const res = simulatePortfolio({
    capital: 10000,
    rfWeight: 0.6,
    selicAnnualPct: 12,
    months: 12,
    assets: SAMPLE_ASSETS,
    topCount: 2,
  });

  assert.equal(res.rfPrincipal, 6000);
  assert.equal(res.eqPrincipal, 4000);
  assert.equal(res.allocations.length, 2);
  assert.equal(res.allocations[0].amount, 2000);
  assert.ok(res.scenarios.bull.finalValue >= res.scenarios.base.finalValue);
  assert.ok(res.scenarios.base.finalValue >= res.scenarios.bear.finalValue);
  // RF gains 720 while equities drop ~12.3% (-492) -> net ~10228
  assert.ok(res.scenarios.bear.finalValue > 10000 && res.scenarios.bear.finalValue < 10400);
});

test('simulatePortfolio bounds 3-year equity compounding and falls back to 100% RF when assets empty', () => {
  const threeYear = simulatePortfolio({
    capital: 10000,
    rfWeight: 0.3,
    selicAnnualPct: 12,
    months: 36,
    assets: SAMPLE_ASSETS,
    topCount: 2,
  });
  assert.ok(threeYear.scenarios.bull.finalValue < 25000);
  assert.ok(threeYear.scenarios.bear.finalValue < threeYear.scenarios.base.finalValue);

  const rfOnly = simulatePortfolio({
    capital: 10000,
    rfWeight: 0.3,
    selicAnnualPct: 12,
    months: 12,
    assets: [],
  });
  assert.equal(rfOnly.rfWeightPct, 100);
  assert.equal(rfOnly.scenarios.base.finalValue, 11200);
});
