import { test } from 'node:test';
import assert from 'node:assert/strict';
import { busy, wait, weeklyGrowth, simulate } from '../queue.js';

test('the figures quoted in the essay', () => {
  assert.equal(wait(6, 12) * 60, 80);       // minutes
  assert.equal(wait(9, 12) * 60, 160);
  assert.equal(wait(11, 12), 8);            // hours: a full working day
  assert.equal(wait(11, 12) / wait(6, 12), 6);
  assert.equal(weeklyGrowth(14, 12), 10);
});

test('at or past capacity the queue never settles', () => {
  assert.equal(wait(12, 12), Infinity);
  assert.equal(wait(20, 12), Infinity);
  assert.ok(busy(20, 12) > 1);
});

test('a simulated reviewer waits as long as the formula says', () => {
  for (const perDay of [3, 6, 9]) {
    const ratio = simulate(perDay, 12) / wait(perDay, 12);
    assert.ok(Math.abs(ratio - 1) < 0.05, `${perDay} a day: ratio ${ratio}`);
  }
});
