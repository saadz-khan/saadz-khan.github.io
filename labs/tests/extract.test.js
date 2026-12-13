import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extract, SAMPLES, FIELDS } from '../extract.js';

const read = lines => Object.fromEntries(extract(lines).fields.map(f => [f.key, f]));
const edit = (name, i, text) => SAMPLES[name].map((l, n) => (n === i ? text : l));

test('two suppliers with different layouts give the same values', () => {
  const a = read(SAMPLES.northfield), b = read(SAMPLES.harbour);
  for (const { key } of FIELDS) assert.equal(a[key].value, b[key].value, key);
  assert.equal(a.total.value, '$4,125.00');
  assert.equal(a.tax.value, '5%');
  assert.equal(a.due.value, 'July 1, 2026');
});

test('every value is written on the line it cites', () => {
  for (const lines of Object.values(SAMPLES)) {
    for (const f of extract(lines).fields) if (f.value) assert.ok(lines[f.lines[0]].includes(f.value), f.key);
  }
});

test('a missing value is held, never guessed', () => {
  const f = read(edit('northfield', 2, ''));
  assert.deepEqual([f.tax.status, f.tax.value, f.tax.why], ['hold', null, 'not on the page']);
  assert.equal(read(SAMPLES.northfield).delivery.status, 'hold');
});

test('an unreadable value is held, and says where it looked', () => {
  const f = read(edit('northfield', 1, 'Total: $4,12O.00')); // letter O
  assert.deepEqual([f.total.status, f.total.value], ['hold', null]);
  assert.match(f.total.why, /line 2/);
});

test('documents that disagree are flagged, citing both lines', () => {
  const f = read(edit('northfield', 7, 'Order total: $4,215.00')).total;
  assert.equal(f.status, 'flag');
  assert.deepEqual(f.lines, [1, 7]);
});

test('the same label twice with different values is flagged', () => {
  const f = read([...SAMPLES.northfield, 'Tax rate: 13%']).tax;
  assert.equal(f.status, 'flag');
  assert.match(f.why, /line 9/);
});

test('implausible values are flagged', () => {
  assert.equal(read(edit('northfield', 2, 'Tax rate: 50%')).tax.status, 'flag');
  assert.equal(read(edit('northfield', 5, 'Due: May 1, 2026')).due.status, 'flag');
});

test('an unknown supplier is not read at all', () => {
  const r = extract(edit('northfield', 0, 'SOME OTHER SHOP'));
  assert.equal(r.supplier, null);
  assert.ok(r.fields.every(f => f.status === 'hold' && f.value === null));
});

test('random edits never produce a value that is not in the document', () => {
  let seed = 1;
  const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const alphabet = '0123456789.,$%: abcO';
  for (let k = 0; k < 5000; k++) {
    const lines = [...SAMPLES[k % 2 ? 'northfield' : 'harbour']];
    for (let e = 0; e < 1 + rnd(4); e++) {
      const i = 1 + rnd(lines.length - 1), at = rnd(lines[i].length + 1);
      lines[i] = lines[i].slice(0, at) + alphabet[rnd(alphabet.length)] + lines[i].slice(at + rnd(3));
    }
    for (const f of extract(lines).fields) {
      if (f.value === null) { assert.equal(f.status, 'hold'); continue; }
      const bare = f.value.replace(/[$%]/g, '');
      assert.ok(lines[f.lines[0]].includes(bare), `${f.value} is not on line ${f.lines[0] + 1}: ${lines[f.lines[0]]}`);
    }
  }
});
