import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES, CLEAN, TABLES, check, compare } from '../counts.js';

const named = Object.fromEntries(TABLES);
const failed = t => check(t).checks.filter(c => !c.ok).map(c => c.label);

test('the good and bad tables from the R harness’s own regression test', () => {
  assert.equal(check(CLEAN).ok, true);
  assert.deepEqual(failed(named['Bad subtraction']), ['Net = positive − negative']);
});

test('each broken table is caught by the check that should catch it', () => {
  assert.deepEqual(failed(named['Bad total']), ['The total row adds up']);
  assert.ok(failed(named['A blank cell']).includes('Every cell is a whole number'));
  assert.ok(failed({ ...CLEAN, Market: [-4, 1, 0, -5] }).includes('No count is below zero'));
});

test('any single changed cell is caught', () => {
  for (const row of [...CATEGORIES, 'TOTAL']) for (let i = 0; i < 4; i++) {
    const t = structuredClone(CLEAN); t[row][i] += 1;
    assert.equal(check(t).ok, false, `${row} ${i}`);
  }
});

test('a wrong table that adds up passes the sums and fails against a person', () => {
  const t = named['Wrong, but adds up'];
  assert.equal(check(t).ok, true);
  assert.equal(Math.max(...compare(t).map(c => c.gap)), 6);
  assert.ok(compare(CLEAN).every(c => c.gap === 0));
});

test('what the research page says about the three runs follows from its own table', () => {
  const html = readFileSync(new URL('../../research/index.html', import.meta.url), 'utf8');
  const table = /<table id="pilot-scores">[\s\S]*?<\/table>/.exec(html)[0];
  const rows = Object.fromEntries([...table.matchAll(/<tr><th scope="row">(\w+)<\/th>((?:<td>-?\d+<\/td>)+)<\/tr>/g)]
    .map(m => [m[1], [...m[2].matchAll(/-?\d+/g)].map(Number)]));
  assert.deepEqual(Object.keys(rows), CATEGORIES);
  assert.deepEqual(rows.Market.slice(0, 2), [1, 4]);
  for (const r of Object.values(rows)) assert.ok(!(Math.min(...r) < 0 && Math.max(...r) > 0));
  const cells = /<div class="cells codes"[\s\S]*?<\/div>/.exec(html)[0];
  assert.equal(cells.match(/<i[ >]/g).length, 47);
  assert.equal(cells.match(/<i class="no">/g).length, 4);
});
