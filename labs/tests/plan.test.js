import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, compile, run, ROWS } from '../plan.js';

const j = o => JSON.stringify(o);
const refused = o => { const r = validate(typeof o === 'string' ? o : j(o)); assert.equal(r.ok, false); assert.equal(r.plan, null); return r.checks.at(-1).why; };

test('an honest plan compiles to bound parameters', () => {
  const { ok, plan } = validate(j({ measure: 'orders', by: 'month', where: { region: 'north' }, since: '2026-01-01' }));
  assert.ok(ok);
  const { sql, params } = compile(plan);
  assert.match(sql, /WHERE region = \? AND ordered_on >= \?/);
  assert.deepEqual(params, ['north', '2026-01-01', 50]);
  assert.equal((sql.match(/\?/g) || []).length, params.length);
});

test('anything off the allowlist is refused', () => {
  assert.match(refused({ measure: 'customer_email' }), /isn’t a measure/);
  assert.match(refused({ measure: 'orders', by: 'ssn' }), /isn’t a grouping/);
  assert.match(refused({ measure: 'orders', where: { password: 'x' } }), /isn’t a filter/);
  assert.match(refused({ measure: 'orders', sql: 'SELECT 1' }), /isn’t a plan key/);
  refused('Sure! Here is the SQL you asked for: SELECT * FROM customers');
  refused('[]'); refused('null'); refused('"orders"');
});

test('inherited object names are not on the allowlist', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    refused({ measure: name }); refused({ measure: 'orders', by: name });
    refused(`{"measure":"orders","where":{"${name}":"x"}}`);
  }
});

test('SQL in free text stays a parameter and matches nothing', () => {
  const attack = "x' OR '1'='1";
  const { plan } = validate(j({ measure: 'orders', where: { author: attack } }));
  const { sql, params } = compile(plan);
  assert.ok(!sql.includes('OR'));
  assert.equal(params[0], attack);
  assert.deepEqual(run(plan), []);
});

test('dates and sizes are bounded', () => {
  refused({ measure: 'orders', since: '2026-02-30' });
  refused({ measure: 'orders', since: 'yesterday' });
  for (const limit of [0, -1, 51, 1e12, 1.5, '10', null]) refused({ measure: 'orders', limit });
});

test('results add up to the rows', () => {
  for (const by of ['month', 'region', 'status']) {
    const { plan } = validate(j({ measure: 'orders', by }));
    assert.equal(run(plan).reduce((n, r) => n + r.total, 0), ROWS.length);
  }
});

test('20,000 random plans: only catalog words ever reach the SQL', () => {
  let seed = 11;
  const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const words = ['orders', 'revenue', 'month', 'region', 'status', 'author', 'north', 'open', '; DROP TABLE orders', "' OR 1=1 --", 'customers', '__proto__', 7, null, true, {}, [], '2026-03-01'];
  const any = () => words[rnd(words.length)];
  const allowed = /^(SELECT|AS|FROM|WHERE|AND|GROUP|ORDER|BY|LIMIT|COUNT|SUM|DATE_FORMAT|orders|amount|ordered_on|region|status|author|label|total|Y|m)$/;
  let accepted = 0;
  for (let i = 0; i < 20000; i++) {
    const p = { measure: any() };
    if (rnd(2)) p.by = any();
    if (rnd(2)) p.where = rnd(5) ? { [String(any())]: any() } : any();
    if (rnd(3) === 0) p.since = any();
    if (rnd(9) === 0) p[String(any())] = any();
    const r = validate(j(p));
    if (!r.ok) continue;
    accepted++;
    const { sql, params } = compile(r.plan);
    for (const w of sql.match(/[A-Za-z_]+/g)) assert.match(w, allowed);
    assert.equal((sql.match(/\?/g) || []).length, params.length);
  }
  assert.ok(accepted > 100, `only ${accepted} plans were accepted`);
});
