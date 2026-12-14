import test from 'node:test';
import assert from 'node:assert/strict';
import { getB3SessionStatus } from '../src/utils/marketHours.js';

test('getB3SessionStatus identifies B3 pre-open, regular, after-market, closed and weekend hours (BRT)', () => {
  // Monday 2026-10-05 in BRT (UTC-3)
  const preOpen = new Date('2026-10-05T12:50:00Z'); // 09:50 BRT
  assert.equal(getB3SessionStatus(preOpen).state, 'pre');
  assert.equal(getB3SessionStatus(preOpen).open, true);

  const regular = new Date('2026-10-05T15:30:00Z'); // 12:30 BRT
  assert.equal(getB3SessionStatus(regular).state, 'open');
  assert.equal(getB3SessionStatus(regular).open, true);

  const afterMarket = new Date('2026-10-05T20:15:00Z'); // 17:15 BRT
  assert.equal(getB3SessionStatus(afterMarket).state, 'after');
  assert.equal(getB3SessionStatus(afterMarket).open, true);

  const eveningClosed = new Date('2026-10-05T23:00:00Z'); // 20:00 BRT
  assert.equal(getB3SessionStatus(eveningClosed).state, 'closed');
  assert.equal(getB3SessionStatus(eveningClosed).open, false);

  const sunday = new Date('2026-10-04T15:00:00Z'); // Sunday 12:00 BRT
  assert.equal(getB3SessionStatus(sunday).state, 'closed');
  assert.equal(getB3SessionStatus(sunday).open, false);
});
