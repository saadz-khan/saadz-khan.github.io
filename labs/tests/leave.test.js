import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIP, answer, chance, clock, inTwenty, latest, twenty } from '../leave.js';

/* Produced by the app's own shared/plan.ts from the same curves: [deadline, chance wanted, latest arrival at the stop]. */
const APP = [
  [2580, 0.5, null], [2700, 0.5, 1693], [2700, 0.75, 1439], [2700, 0.9, null], [2820, 0.5, 1751], [2820, 0.75, 1634],
  [2820, 0.9, 1408], [2820, 0.95, null], [3000, 0.9, 1542], [3000, 0.95, 1427], [3240, 0.95, 1455], [3600, 0.5, 1776], [3600, 0.95, 1471],
];

test('gives the same answers as the app', () => {
  for (const [by, want, at] of APP) assert.equal(latest(by, want), at, `by ${by}, ${want}`);
  assert.ok(Math.abs(chance(0, 2820) - 0.9231785701357467) < 1e-12);
  assert.deepEqual(twenty().map(Math.round), [-380, -262, -204, -165, -136, -110, -89, -68, -49, -31, -16, -4, 11, 28, 47, 70, 98, 139, 201, 348]);
});

test('a promise is kept, and it is the latest moment that keeps it', () => {
  for (let by = 2640; by <= 3900; by += 60) for (let n = 10; n <= 19; n++) {
    const a = answer(by, n / 20);
    if (!a.sure) { assert.ok(a.odds < n / 20); continue; }
    assert.ok(a.odds >= n / 20);
    assert.ok(chance(a.leave + TRIP.walk + 2, by) < n / 20);
  }
});

test('being surer never means leaving later, and a later deadline never means leaving sooner', () => {
  for (let by = 2640; by <= 3900; by += 60) for (let n = 11; n <= 19; n++) {
    const a = answer(by, n / 20), easier = answer(by, (n - 1) / 20), later = answer(by + 60, n / 20);
    if (a.sure) assert.ok(easier.sure && easier.leave >= a.leave && later.sure && later.leave >= a.leave);
  }
});

test('odds round down and times read like a clock', () => {
  assert.equal(inTwenty(0.9499), 18);
  assert.equal(inTwenty(0.95), 19);
  assert.equal(clock(0), '5:16 pm');
  assert.equal(clock(TRIP.arrive), '6:00 pm');
});
