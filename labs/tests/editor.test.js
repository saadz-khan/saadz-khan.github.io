import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LETTER, RECORD, PASTE_LIMIT, changes, count, fill, parts, plain } from '../editor.js';

const side = (list, drop) => list.filter(p => p.kind !== drop).map(p => p.text).join('');

test('one change to the record reaches every place that uses it', () => {
  const next = fill(LETTER, { ...RECORD, date: 'June 8, 2027' });
  assert.equal(next.split('June 8, 2027').length - 1, 2);
  assert.ok(!next.includes(RECORD.date));
  assert.equal(count(changes(fill(LETTER, RECORD), next)), 2);
});

test('an unknown field stays visible instead of vanishing', () => {
  assert.deepEqual(parts('Dear {nobody}', RECORD).map(p => p.text), ['Dear ', '{nobody}']);
});

test('no edit, no changes', () => assert.equal(count(changes('a b c', 'a b c')), 0));

test('5,000 random edits: the comparison always rebuilds both versions', () => {
  let seed = 7;
  const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, pool = ['the', 'buyer', '\n', '$4,125.00', 'June', 'June', ' ', '<b>', 'é'];
  const start = fill(LETTER, RECORD).split(' ');
  for (let k = 0; k < 5000; k++) {
    const w = [...start];
    for (let e = rnd(6); e >= 0; e--) w.splice(rnd(w.length + 1), rnd(3), ...Array.from({ length: rnd(3) }, () => pool[rnd(pool.length)]));
    const before = start.join(' '), after = w.join(' '), list = changes(before, after);
    assert.equal(side(list, 'new'), before);
    assert.equal(side(list, 'cut'), after);
  }
});

test('pasted text is plain, bounded and keeps its lines', () => {
  assert.equal(plain('one\r\ntwo\u0000'), 'one\ntwo ');
  assert.equal(plain('x'.repeat(9000)).length, PASTE_LIMIT);
});
