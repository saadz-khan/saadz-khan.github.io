/* Two ways to grade a drafted letter, on three made-up values. Written for this site.
   readBack  parses each value out of the draft and compares it with the record
   asPrinted compares the words on the page with the words that should be there
   The first can't see a value that is right but printed wrongly. */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const CASE = [
  { key: 'address', kind: 'address', value: ['Sample Books Ltd.', '12 Example Street', 'Calgary, Alberta'], before: '', after: '\n\n' },
  { key: 'date', kind: 'date', value: '2026-06-01', before: 'Thank you for your order of ', after: '. ' },
  { key: 'amount', kind: 'money', value: 4125, before: 'Your total is ', after: '.' },
];

/* what the first drafts printed: the raw values */
export const RAW = { address: 'Sample Books Ltd. 12 Example Street Calgary, Alberta', date: '2026-06-01', amount: '4125.0' };

/* the repair: one formatting rule per kind of value */
export const FORMAT = {
  money: v => `$${v.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  date: v => { const [y, m, d] = v.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; },
  address: v => v.join('\n'),
};

const PARSE = {
  money: s => Number(s.replace(/[$,\s]/g, '')),
  date: s => {
    const m = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(s);
    return m ? `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : s;
  },
  address: s => s.replace(/\s+/g, ' '),
};

export const draft = repaired => CASE.map(c => ({ ...c, printed: repaired ? FORMAT[c.kind](c.value) : RAW[c.key] }));
export const readBack = d => PARSE[d.kind](d.printed) === (d.kind === 'address' ? d.value.join(' ') : d.value);
export const asPrinted = d => d.printed === FORMAT[d.kind](d.value);
