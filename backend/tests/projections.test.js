const test = require('node:test');
const assert = require('node:assert/strict');
const { calcGraham, calcBazin, buildProjections } = require('../src/utils/projections');
const staticIndicators = require('../src/data/indicators-static.json');

test('calcGraham and calcBazin compute fair values and guard invalid inputs', () => {
  assert.equal(calcGraham(0, 5, 1), null);
  assert.equal(calcGraham(10, -2, 1), null);
  assert.equal(calcBazin(10, 0), null);

  const graham = calcGraham(38.5, 4.2, 1.1);
  assert.ok(graham > 38.5);
  const bazin = calcBazin(38.5, 14.5);
  assert.ok(bazin > 38.5);
});

test('buildProjections applies systemic equity stress in Bear scenario even for low-debt stocks', () => {
  const petr = staticIndicators.PETR4;
  const proj = buildProjections(petr.price, null, petr);
  assert.ok(proj);
  assert.equal(proj.scenarios.length, 3);

  for (const s of proj.scenarios) {
    assert.ok(s.bear.returnPct < 0, `Expected negative Bear for PETR4 at ${s.horizon}, got ${s.bear.returnPct}%`);
    assert.ok(s.bull.returnPct >= s.base.returnPct);
    assert.ok(s.base.returnPct >= s.bear.returnPct);
  }
});

test('buildProjections penalizes high leverage and negative earnings in Bear scenario', () => {
  const mglu = staticIndicators.MGLU3;
  const proj = buildProjections(mglu.price, null, mglu);
  assert.ok(proj);
  const oneYear = proj.scenarios.find((s) => s.months === 12);
  assert.ok(oneYear.bear.returnPct <= -40, `Expected severe Bear haircut for MGLU3, got ${oneYear.bear.returnPct}%`);
});
