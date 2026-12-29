/* The checks on a table of counts returned by a language model, rewritten in JavaScript from the
   R function check_count_invariants() in the transcript-coding harness. Every row here is made up.
   They catch a table that contradicts itself. They can't catch one that is wrong but adds up:
   for that, compare() needs a person's scores. */
export const CATEGORIES = ['Product', 'Market', 'Partners', 'Entrepreneur'];
export const METRICS = ['positive', 'negative', 'neutral', 'net'];
const NET = 3;

/* one row per category, then the total: [positive, negative, neutral, net] */
export const CLEAN = { Product: [2, 1, 3, 1], Market: [4, 1, 0, 3], Partners: [1, 1, 2, 0], Entrepreneur: [3, 2, 1, 1], TOTAL: [10, 5, 6, 5] };
export const KEY = { Product: 1, Market: 3, Partners: 0, Entrepreneur: 1 };
const change = rows => ({ ...CLEAN, ...rows });
export const TABLES = [
  ['A clean table', CLEAN],
  ['Bad subtraction', change({ Product: [2, 1, 3, 9], TOTAL: [10, 5, 6, 13] })],
  ['Bad total', change({ TOTAL: [12, 5, 6, 7] })],
  ['A blank cell', change({ Partners: [1, null, 2, 0] })],
  ['Wrong, but adds up', change({ Market: [1, 4, 0, -3], TOTAL: [7, 8, 6, -1] })],
];

export function check(table) {
  const all = CATEGORIES.flatMap(c => table[c]), full = all.every(Number.isInteger);
  const badNet = CATEGORIES.filter(c => table[c].every(Number.isInteger) && table[c][0] - table[c][1] !== table[c][NET]);
  const sums = METRICS.map((_, i) => CATEGORIES.reduce((s, c) => s + table[c][i], 0));
  const off = METRICS.filter((_, i) => sums[i] !== table.TOTAL[i]);
  const negative = CATEGORIES.filter(c => table[c].slice(0, NET).some(v => v !== null && v < 0));
  const checks = [
    { label: 'Every cell is a whole number', ok: full, why: `look at ${CATEGORIES.filter(c => !table[c].every(Number.isInteger)).join(', ')}` },
    { label: 'No count is below zero', ok: negative.length === 0, why: `look at ${negative.join(', ')}` },
    { label: 'Net = positive − negative', ok: full && badNet.length === 0, why: full ? `look at ${badNet.join(', ')}` : 'can’t be worked out' },
    { label: 'The total row adds up', ok: full && off.length === 0, why: full ? off.map(m => `${m} should be ${sums[METRICS.indexOf(m)]}`).join(', ') : 'can’t be worked out' },
  ];
  return { ok: checks.every(c => c.ok), checks };
}

/* how far each net score is from the person's */
export const compare = (table, key = KEY) => CATEGORIES.map(c => ({ category: c, model: table[c][NET], person: key[c], gap: Math.abs(table[c][NET] - key[c]) }));
