import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draft, readBack, asPrinted } from '../grade.js';
import { wilson, difference, separated, problemsNeeded } from '../stats.js';

test('reading values back passes drafts that are printed wrongly', () => {
  const raw = draft(false);
  assert.equal(raw.filter(readBack).length, 3);
  assert.equal(raw.filter(asPrinted).length, 0);
  const fixed = draft(true);
  assert.ok(fixed.every(readBack) && fixed.every(asPrinted));
});

test('Wilson intervals match the published table', () => {
  const table = { 70: [60.4, 78.1], 50: [40.4, 59.6], 47: [37.5, 56.7], 34: [25.5, 43.7] };
  for (const [k, [lo, hi]] of Object.entries(table)) {
    const w = wilson(Number(k), 100);
    assert.equal((100 * w.lo).toFixed(1), lo.toFixed(1));
    assert.equal((100 * w.hi).toFixed(1), hi.toFixed(1));
  }
});

test('Newcombe’s worked example: 56/70 against 48/80', () => {
  const { lo, hi } = difference(56, 70, 48, 80);
  assert.equal(lo.toFixed(4), '0.0524');
  assert.equal(hi.toFixed(4), '0.3339');
});

test('problemsNeeded is the first n that separates two rates', () => {
  const n = problemsNeeded(0.5, 0.34);
  assert.ok(separated(0.5 * n, n, 0.34 * n, n));
  assert.ok(!separated(0.5 * (n - 1), n - 1, 0.34 * (n - 1), n - 1));
  assert.equal(problemsNeeded(0.5, 0.5), Infinity);
});
