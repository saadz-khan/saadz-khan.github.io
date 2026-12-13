/* Let the model propose, never execute. A general technique on a made-up bookshop, written for this site.

   validate(text)  treats the model's answer as untrusted input; it lists every check and stops
                   at the first failure (fail closed)
   compile(plan)   builds SQL from this file's own identifiers; every value is a bound parameter
   run(plan)       answers the same query over synthetic rows, so the page can draw a chart */

export const CATALOG = {
  table: 'orders',
  measures: { orders: 'COUNT(*)', revenue: 'SUM(amount)' },
  groups: { month: "DATE_FORMAT(ordered_on, '%Y-%m')", region: 'region', status: 'status' },
  filters: {
    region: { column: 'region', oneOf: ['north', 'south', 'east', 'west'] },
    status: { column: 'status', oneOf: ['open', 'shipped'] },
    author: { column: 'author', maxLength: 40 },
  },
  keys: ['measure', 'by', 'where', 'since', 'limit'],
  maxRows: 50,
};

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};
const clip = v => { const s = String(v); return s.length > 34 ? `${s.slice(0, 33)}…` : s; };

export function validate(text) {
  const checks = [];
  const pass = label => checks.push({ ok: true, label });
  const refuse = (label, why) => { checks.push({ ok: false, label, why }); return { ok: false, checks, plan: null }; };

  let p;
  try { p = JSON.parse(text); } catch { return refuse('Is valid JSON', 'the answer isn’t JSON'); }
  if (!isObject(p)) return refuse('Is valid JSON', 'the answer isn’t a JSON object');
  pass('Is valid JSON');

  const extra = Object.keys(p).find(k => !CATALOG.keys.includes(k));
  if (extra !== undefined) return refuse('Only known keys', `“${clip(extra)}” isn’t a plan key`);
  pass('Only known keys');

  if (!own(CATALOG.measures, p.measure)) return refuse('Measure is allowed', `“${clip(p.measure)}” isn’t a measure`);
  if (p.by !== undefined && !own(CATALOG.groups, p.by)) return refuse('Grouping is allowed', `“${clip(p.by)}” isn’t a grouping`);
  pass('Measure and grouping are allowed');

  const where = p.where === undefined ? {} : p.where;
  if (!isObject(where)) return refuse('Filters are allowed', '“where” must be an object');
  for (const [k, v] of Object.entries(where)) {
    if (!own(CATALOG.filters, k)) return refuse('Filters are allowed', `“${clip(k)}” isn’t a filter`);
    const rule = CATALOG.filters[k];
    if (typeof v !== 'string') return refuse('Filters are allowed', `“${k}” must be text`);
    if (rule.oneOf && !rule.oneOf.includes(v)) return refuse('Filters are allowed', `“${clip(v)}” isn’t a ${k}`);
    if (rule.maxLength && v.length > rule.maxLength) return refuse('Filters are allowed', `“${k}” is too long`);
  }
  pass('Filters are allowed');

  if (p.since !== undefined && !isDate(p.since)) return refuse('Date and size are in range', `“${clip(p.since)}” isn’t a date`);
  const limit = p.limit === undefined ? CATALOG.maxRows : p.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > CATALOG.maxRows) {
    return refuse('Date and size are in range', `limit must be 1 to ${CATALOG.maxRows}`);
  }
  pass('Date and size are in range');
  return { ok: true, checks, plan: { measure: p.measure, by: p.by ?? null, where: { ...where }, since: p.since ?? null, limit } };
}

export function compile(plan) {
  const params = [], cond = [];
  for (const [k, v] of Object.entries(plan.where)) { cond.push(`${CATALOG.filters[k].column} = ?`); params.push(v); }
  if (plan.since) { cond.push('ordered_on >= ?'); params.push(plan.since); }
  params.push(plan.limit);
  const group = plan.by ? CATALOG.groups[plan.by] : null;
  const sql = [
    `SELECT ${group ? `${group} AS label, ` : ''}${CATALOG.measures[plan.measure]} AS total`,
    `FROM ${CATALOG.table}`,
    cond.length ? `WHERE ${cond.join(' AND ')}` : null,
    group ? 'GROUP BY label ORDER BY label' : null,
    'LIMIT ?',
  ].filter(Boolean).join('\n');
  return { sql, params };
}

/* 240 made-up orders, the same on every visit */
export const ROWS = (() => {
  let seed = 7;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  return Array.from({ length: 240 }, () => {
    const month = 1 + Math.floor(12 * Math.sqrt(rnd()));
    return {
      ordered_on: `2026-${String(Math.min(12, month)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`,
      region: pick(CATALOG.filters.region.oneOf), status: rnd() < 0.8 ? 'shipped' : 'open',
      author: pick(['Aster', 'Birch', 'Cedar']), amount: Math.round(12 + 60 * rnd()),
    };
  });
})();

export function run(plan, rows = ROWS) {
  const label = r => (plan.by === 'month' ? r.ordered_on.slice(0, 7) : plan.by ? r[plan.by] : 'all');
  const out = new Map();
  for (const r of rows) {
    if (Object.entries(plan.where).some(([k, v]) => r[k] !== v)) continue;
    if (plan.since && r.ordered_on < plan.since) continue;
    out.set(label(r), (out.get(label(r)) || 0) + (plan.measure === 'revenue' ? r.amount : 1));
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, plan.limit).map(([l, total]) => ({ label: l, total }));
}
