/* Cite it or leave it blank: reading an invoice so that every value can be checked.
   A general technique on made-up suppliers, written for this site.

   Input:  an array of text lines (an invoice, then the purchase order it answers).
   Output: one result per field, always one of
     ok    the value, with the line it came from
     flag  the value, with the reason a person should look at it
     hold  no value, with the reason it was left empty
   Nothing here can return a value that isn't on a line of the document. */

const MONEY = String.raw`\$\s?([\d,]+(?:\.\d{2})?)(?![\w.,]*[A-Za-z\d])`;
const RATE = String.raw`(\d+(?:\.\d+)?)\s?%`;
const DATE = String.raw`((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4})`;
const rx = (label, value) => new RegExp(label + value, 'i');

export const FIELDS = [
  { key: 'total', label: 'Invoice total' },
  { key: 'tax', label: 'Tax rate' },
  { key: 'deposit', label: 'Deposit paid' },
  { key: 'issued', label: 'Issue date' },
  { key: 'due', label: 'Payment due' },
  { key: 'delivery', label: 'Delivery date' },
];

/* Where each supplier's layout puts a value. `cue` finds a line that talks about the field even when
   its value can't be read, so "unreadable" and "missing" stay different answers. */
export const LAYOUTS = [
  {
    supplier: 'Northfield Supply',
    match: /northfield supply/i,
    rules: {
      total: { cue: /^\s*total:/i, value: rx('^\\s*total:\\s*', MONEY) },
      tax: { cue: /tax rate/i, value: rx('tax rate:\\s*', RATE) },
      deposit: { cue: /deposit/i, value: rx('deposit:\\s*', MONEY) },
      issued: { cue: /issued/i, value: rx('issued:\\s*', DATE) },
      due: { cue: /^\s*due:/i, value: rx('^\\s*due:\\s*', DATE) },
      delivery: { cue: /delivery/i, value: rx('delivery(?: date)?:\\s*', DATE) },
    },
    crossCheck: { total: rx('order total:\\s*', MONEY) },
  },
  {
    supplier: 'Harbour Paper',
    match: /harbour paper/i,
    rules: {
      total: { cue: /you owe/i, value: rx('you owe\\s*', MONEY) },
      tax: { cue: /tax at/i, value: rx('tax at\\s*', RATE) },
      deposit: { cue: /deposit of/i, value: rx('deposit of\\s*', MONEY) },
      issued: { cue: /dated/i, value: rx('dated\\s*', DATE) },
      due: { cue: /payable by/i, value: rx('payable by\\s*', DATE) },
      delivery: { cue: /delivered/i, value: rx('delivered(?: on)?\\s*', DATE) },
    },
    crossCheck: { total: rx('ordered for\\s*', MONEY) },
  },
];

export const SAMPLES = {
  northfield: [
    'NORTHFIELD SUPPLY: invoice',
    'Total: $4,125.00',
    'Tax rate: 5%',
    'Deposit: $500.00',
    'Issued: June 1, 2026',
    'Due: July 1, 2026',
    'PURCHASE ORDER',
    'Order total: $4,125.00',
  ],
  harbour: [
    'HARBOUR PAPER: your bill',
    'You owe $4,125.00,',
    'with tax at 5%, after',
    'a deposit of $500.00.',
    'Dated June 1, 2026 and',
    'payable by July 1, 2026.',
    'YOUR ORDER',
    'Ordered for $4,125.00',
  ],
};

const amount = s => Number(s.replace(/,/g, ''));
const PLAUSIBLE = {
  tax: v => Number(v) <= 25 ? null : 'outside the usual range for a tax rate',
  total: v => amount(v) > 0 ? null : 'an invoice for nothing',
};
const show = { total: v => `$${v}`, deposit: v => `$${v}`, tax: v => `${v}%` };
const hold = (f, why, lines = []) => ({ ...f, status: 'hold', value: null, lines, why });

function readField(f, lines, layout) {
  const rule = layout.rules[f.key];
  const hits = [], cues = [];
  lines.forEach((text, i) => {
    if (!rule.cue.test(text)) return;
    cues.push(i);
    const m = rule.value.exec(text);
    if (m) hits.push({ line: i, raw: m[1] });
  });
  if (!hits.length) {
    return cues.length ? hold(f, `line ${cues[0] + 1} mentions it, but no readable value`, cues)
      : hold(f, 'not on the page');
  }
  const { line, raw } = hits[0];
  const format = show[f.key] || (v => v);
  const found = { ...f, value: format(raw), lines: [line] };

  const rival = hits.find(h => h.raw !== raw);
  if (rival) return { ...found, status: 'flag', lines: [line, rival.line], why: `line ${rival.line + 1} gives ${format(rival.raw)}` };

  const other = layout.crossCheck[f.key];
  if (other) {
    const at = lines.findIndex(t => other.test(t));
    if (at >= 0) {
      const second = other.exec(lines[at])[1];
      if (amount(second) !== amount(raw)) {
        return { ...found, status: 'flag', lines: [line, at], why: `the purchase order says ${format(second)} on line ${at + 1}` };
      }
      found.lines.push(at);
    }
  }
  const odd = PLAUSIBLE[f.key] && PLAUSIBLE[f.key](raw);
  if (odd) return { ...found, status: 'flag', why: odd };
  return { ...found, status: 'ok', why: found.lines.length > 1 ? 'the purchase order agrees' : null };
}

export function extract(lines) {
  const layout = LAYOUTS.find(p => lines.some(t => p.match.test(t)));
  if (!layout) {
    return { supplier: null, fields: FIELDS.map(f => hold(f, 'supplier not recognised, so nothing is read')) };
  }
  const fields = FIELDS.map(f => readField(f, lines, layout));
  const issued = fields.find(f => f.key === 'issued'), due = fields.find(f => f.key === 'due');
  if (issued.value && due.status === 'ok' && Date.parse(due.value) <= Date.parse(issued.value)) {
    Object.assign(due, { status: 'flag', lines: [...due.lines, ...issued.lines], why: 'falls before the issue date' });
  }
  return { supplier: layout.supplier, fields };
}
