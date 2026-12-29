/* A small letter editor's logic, written for this site on a made-up letter. No page code in here.
   fill      puts the record's values into a letter, keeping track of which words came from the record
   changes   compares two versions word by word (longest common subsequence)
   plain     reduces pasted text to plain, bounded text */

export const RECORD = { buyer: 'Maya Example', date: 'June 1, 2027', amount: '$4,125.00' };
export const LABELS = { buyer: 'Client', date: 'Closing date', amount: 'Amount due' };
export const LETTER = [
  'Dear {buyer},',
  'Your purchase closes on {date}. Please bring {amount} to our office two days before.',
  'If anything changes before {date}, we will call you.',
];
export const PASTE_LIMIT = 2000;

/* one paragraph as a list of parts: {text} typed by a person, {key, text} linked to the record */
export const parts = (line, record) => line.split(/(\{\w+\})/).filter(Boolean).map(p => {
  const key = /^\{(\w+)\}$/.exec(p)?.[1];
  return key && key in record ? { key, text: record[key] } : { text: p };
});
export const fill = (letter, record) => letter.map(line => parts(line, record).map(p => p.text).join('')).join('\n');

const words = text => text.match(/\n|[^\S\n]+|\S+/g) ?? [];

export function changes(before, after) {
  const a = words(before), b = words(after);
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out = [], add = (kind, text) => { const last = out.at(-1); if (last?.kind === kind) last.text += text; else out.push({ kind, text }); };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { add('same', a[i]); i++; j++; }
    else if (i < a.length && (j === b.length || best[i + 1][j] >= best[i][j + 1])) add('cut', a[i++]);
    else add('new', b[j++]);
  }
  return out;
}
/* how many separate places changed: a cut and a new part side by side are one change */
export const count = list => list.filter((p, k) => p.kind !== 'same' && (k === 0 || list[k - 1].kind === 'same')).length;

export const plain = text => String(text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, PASTE_LIMIT);
