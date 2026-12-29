/* The interface for the labs. Each lab's logic lives in its own module, has tests in labs/tests,
   and knows nothing about the page; this file only draws it. Text from a visitor is always written
   with textContent, never as HTML. */
import { extract, SAMPLES } from './extract.js';
import { validate, compile, run } from './plan.js';
import { LinkService, LIMITS } from './links.js';
import { draft, readBack, asPrinted, FORMAT } from './grade.js';
import { wilson, separated, problemsNeeded } from './stats.js';
import { CATEGORIES, METRICS, TABLES, check, compare } from './counts.js';
import { busy, wait, weeklyGrowth } from './queue.js';
import { LABELS, LETTER, RECORD, changes, count, fill, parts, plain } from './editor.js';
import { TRIP, answer, clock as busClock, inTwenty, twenty } from './leave.js';

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined));
  return e;
};
const button = (text, onclick, props = {}) => h('button', { type: 'button', class: 'lab-btn', onclick, ...props }, text);
const press = (group, on) => group.forEach(b => b.setAttribute('aria-pressed', String(b === on)));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const labs = {
  /* ---------- a letter editor: linked values, basic formatting, and what changed ---------- */
  editor(body) {
    let record = { ...RECORD }, showing = false;
    const original = fill(LETTER, RECORD);
    const page = h('div', { class: 'ed-page', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Letter', spellcheck: 'false' });
    const diff = h('div', { class: 'ed-page', role: 'region', 'aria-label': 'Letter with changes marked', tabindex: '0', hidden: true });
    const sum = h('p', { class: 'lab-sum', role: 'status' });
    const chip = p => h('span', { class: 'ed-link', contenteditable: 'false', 'data-key': p.key }, p.text);
    const load = () => page.replaceChildren(...LETTER.map(line => h('p', {}, parts(line, record).map(p => p.key ? chip(p) : p.text))));
    const text = () => (page.children.length ? [...page.childNodes].map(n => n.textContent) : [page.textContent]).join('\n').replaceAll('\u00a0', ' ');
    const update = () => {
      const list = changes(original, text()), n = count(list);
      sum.textContent = n ? `${plural(n, 'change')} since the letter was created` : 'No changes yet. Edit the letter, or change a value above it.';
      if (showing) diff.replaceChildren(...list.map(p => p.kind === 'same' ? p.text : h(p.kind === 'cut' ? 'del' : 'ins', {}, p.text)));
    };
    const format = (name, label, glyph) => button(glyph, () => { page.focus(); document.execCommand(name); update(); }, { class: 'lab-btn ed-tool', 'aria-label': label, title: label, onmousedown: e => e.preventDefault() });
    const tools = [format('bold', 'Bold', h('b', {}, 'B')), format('italic', 'Italic', h('i', {}, 'I')), format('underline', 'Underline', h('u', {}, 'U')), format('undo', 'Undo typing', '↶')];
    const toggle = button('Show changes', () => {
      showing = !showing;
      toggle.setAttribute('aria-pressed', String(showing));
      tools.forEach(t => { t.disabled = showing; });
      page.hidden = showing; diff.hidden = !showing;
      update();
    }, { 'aria-pressed': 'false' });
    const fields = Object.entries(LABELS).map(([key, label]) => h('label', { class: 'ed-field' }, h('span', {}, label),
      h('input', { type: 'text', value: RECORD[key], maxlength: 30, autocomplete: 'off', spellcheck: 'false', oninput: e => {
        record[key] = e.currentTarget.value || '____';
        page.querySelectorAll(`[data-key="${key}"]`).forEach(c => { c.textContent = record[key]; });
        update();
      } })));
    const reset = button('Reset', () => {
      record = { ...RECORD };
      fields.forEach((f, i) => { f.querySelector('input').value = Object.values(RECORD)[i]; });
      if (showing) toggle.click();
      load(); update();
    });
    page.addEventListener('input', update);
    page.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, plain(e.clipboardData.getData('text/plain'))); });
    page.addEventListener('drop', e => e.preventDefault());
    body.replaceChildren(
      h('div', { class: 'ed-fields', role: 'group', 'aria-label': 'Values from the client file' }, fields),
      h('div', { class: 'ed-bar', role: 'group', 'aria-label': 'Editor tools' }, tools, h('span', { class: 'ed-gap' }), toggle, reset),
      page, diff, sum);
    load(); update();
  },

  /* ---------- edit an invoice; every value is cited, flagged or left empty ---------- */
  extract(body) {
    const doc = h('div', { class: 'lab-doc' }), out = h('ul', { class: 'lab-fields' }), sum = h('p', { class: 'lab-sum', role: 'status' });
    let inputs = [], base = 'northfield';
    const light = (lines, on) => lines.forEach(i => inputs[i].parentNode.classList.toggle('lit', on));

    const update = () => {
      const { fields } = extract(inputs.map(i => i.value));
      inputs.forEach(i => i.parentNode.classList.remove('cited', 'lit', 'doubt'));
      out.replaceChildren(...fields.map(f => {
        f.lines.forEach(i => inputs[i].parentNode.classList.add(f.status === 'ok' ? 'cited' : 'doubt'));
        const at = f.lines.length ? button(`line ${f.lines.map(i => i + 1).join(', ')}`, () => inputs[f.lines[0]].focus(), { class: 'lab-cite', 'aria-label': `${f.label}: go to line ${f.lines[0] + 1}` }) : null;
        return h('li', { class: `fld ${f.status}`, onpointerenter: () => light(f.lines, true), onpointerleave: () => light(f.lines, false) },
          h('span', { class: 'k' }, f.label),
          h('span', { class: 'v' }, f.value ?? 'left for a person'), at,
          f.why ? h('span', { class: 'w' }, f.why) : null);
      }));
      const n = s => fields.filter(f => f.status === s).length;
      sum.textContent = `${n('ok')} filled with a source · ${n('flag')} flagged to check · ${n('hold')} left for a person · 0 guessed`;
    };
    const load = (name, change) => {
      base = name;
      const lines = [...SAMPLES[name]];
      if (change) lines[change[0]] = change[1](lines[change[0]]);
      inputs = lines.map((text, i) => h('input', { type: 'text', value: text, 'aria-label': `Document line ${i + 1}`, spellcheck: 'false', autocomplete: 'off', maxlength: 60, oninput: () => { press(tries, null); update(); } }));
      doc.replaceChildren(...inputs.map((el, i) => h('label', { class: 'lab-line' }, h('span', { 'aria-hidden': 'true' }, String(i + 1)), el)));
      update();
    };
    const pick = (text, name, change) => button(text, e => { press(tries, e.currentTarget); load(name ?? base, change); }, { 'aria-pressed': 'false' });
    const tries = [
      pick('Northfield Supply', 'northfield'),
      pick('Another supplier', 'harbour'),
      pick('Delete the tax rate', null, [2, () => '']),
      pick('Amounts disagree', null, [7, t => t.replace('4,125', '4,215')]),
      pick('Smudge a digit', null, [1, t => t.replace('125.00', '12S.00')]),
      pick('Unknown supplier', 'northfield', [0, () => 'LAKESIDE GOODS: invoice']),
    ];
    body.replaceChildren(
      h('div', { class: 'lab-tries', role: 'group', 'aria-label': 'Try a change' }, tries),
      h('div', { class: 'lab-two' },
        h('div', {}, h('p', { class: 'lab-h' }, 'An invoice and its order · type in any line'), doc),
        h('div', {}, h('p', { class: 'lab-h' }, 'What gets filled in'), out)),
      sum);
    press(tries, tries[0]);
    load('northfield');
  },

  /* ---------- you are the model: whatever it returns, only an allowed plan becomes SQL ---------- */
  plan(body) {
    const j = o => JSON.stringify(o, null, 1).replace(/\n\s*/g, ' ');
    const answers = [
      ['An honest plan', j({ measure: 'orders', by: 'month', since: '2026-01-01' })],
      ['A filtered one', j({ measure: 'revenue', by: 'region', where: { status: 'shipped' } })],
      ['A table it can’t have', j({ measure: 'customer_email', by: 'customer_name' })],
      ['SQL hidden in a value', j({ measure: 'orders', by: 'month', where: { author: "x' OR '1'='1" } })],
      ['SQL as an extra key', j({ measure: 'orders', sql: 'DROP TABLE orders' })],
      ['A trillion rows', j({ measure: 'orders', by: 'month', limit: 1e12 })],
      ['Chatter, not JSON', 'Sure! Here’s your query: SELECT * FROM customers'],
    ];
    const box = h('textarea', { rows: 4, spellcheck: 'false', 'aria-label': 'What the model returned', maxlength: 400, oninput: () => { press(tries, null); update(); } });
    const list = h('ol', { class: 'lab-checks' }), result = h('div', { class: 'lab-result' }), sum = h('p', { class: 'lab-sum', role: 'status' });
    const update = () => {
      const r = validate(box.value);
      list.replaceChildren(...r.checks.map(c => h('li', { class: c.ok ? 'ok' : 'no' }, `${c.ok ? '✓' : '✕'} ${c.label}${c.why ? `: ${c.why}` : ''}`)));
      if (!r.ok) {
        result.replaceChildren(h('p', { class: 'lab-refused' }, h('b', {}, 'Refused.'), ' No SQL was written and the database was never asked.'));
        sum.textContent = 'Refused before any SQL existed.';
        return;
      }
      const { sql, params } = compile(r.plan), rows = run(r.plan);
      const top = Math.max(1, ...rows.map(x => x.total));
      result.replaceChildren(
        h('pre', { class: 'lab-sql', tabindex: '0', 'aria-label': 'Compiled SQL' }, h('code', {}, sql)),
        h('p', { class: 'lab-params' }, 'bound: ', params.map(p => h('code', {}, JSON.stringify(p)))),
        rows.length
          ? h('ul', { class: 'lab-bars' }, rows.map(x => h('li', { style: { '--v': x.total / top } }, h('span', {}, x.label), h('i', { 'aria-hidden': 'true' }), h('b', {}, r.plan.measure === 'revenue' ? `$${x.total.toLocaleString('en-CA')}` : String(x.total)))))
          : h('p', { class: 'lab-refused' }, h('b', {}, '0 rows.'), ' The attack was compared, as plain text, with an author’s name. Nobody is called that.'));
      sum.textContent = `Allowed. ${plural(params.length, 'value')} bound, ${plural(rows.length, 'row')} returned.`;
    };
    const tries = answers.map(([name, text]) => button(name, e => { press(tries, e.currentTarget); box.value = text; update(); }, { 'aria-pressed': 'false' }));
    body.replaceChildren(
      h('div', { class: 'lab-tries', role: 'group', 'aria-label': 'What the model returns' }, tries),
      h('div', { class: 'lab-two' },
        h('div', {}, h('p', { class: 'lab-h' }, 'What the model returned · edit it'), box, h('p', { class: 'lab-h' }, 'Checks, in order'), list),
        h('div', {}, h('p', { class: 'lab-h' }, 'What the code did'), result)),
      sum);
    tries[0].click();
  },

  /* ---------- a shared link, driven by its owner, a guest or someone guessing ---------- */
  links(body) {
    const DAY = 86_400_000;
    let skew = 0, token = null, old = null;
    const api = new LinkService({ now: () => Date.now() + skew });
    const log = h('ol', { class: 'lab-log', 'aria-live': 'polite', 'aria-label': 'Server log', tabindex: '0' }), state = h('dl', { class: 'lab-state' });
    const short = t => (t ? `${t.slice(0, 6)}…` : '…');
    const line = (who, req, status, note) => {
      log.append(h('li', {}, h('span', { class: 'who' }, who), h('code', {}, req),
        status ? h('b', { class: status < 300 ? 'ok' : 'no' }, String(status)) : null, h('span', { class: 'note' }, note)));
      while (log.children.length > 40) log.firstChild.remove();
      log.scrollTop = log.scrollHeight;
    };
    const draw = () => {
      const l = api.link, days = Math.ceil((l.expires - Date.now() - skew) / DAY);
      state.replaceChildren(...[
        ['Kept', `sha256 ${l.hash.slice(0, 12)}…`],
        ['Expires', days > 0 ? `in ${plural(days, 'day')}` : 'expired'],
        ['Comments', String(api.comments)],
      ].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
      stale.disabled = !old;
    };
    const path = (a, t) => (a === 'open' ? `GET /d/${short(t)}` : `POST /d/${short(t)}/comments`);
    const send = async (action, { who = 'guest', with: t = token } = {}) => {
      const r = await api.request(action, t);
      line(who, path(action, t), r.status, r.note);
      draw();
    };
    const share = async () => {
      old = token;
      const r = await api.share();
      token = r.token;
      line('owner', 'POST /links', r.status, r.note);
      draw();
    };
    const burst = async () => {
      const got = await Promise.all(Array.from({ length: 25 }, () => api.request('open', token)));
      const refused = got.filter(r => r.status === 429).length;
      line('someone', `${path('open', token)} ×25`, refused ? 429 : got[0].status, `${25 - refused} answered, ${refused} refused by the rate limit`);
      draw();
    };
    const jump = days => { skew += days * DAY; line('clock', `+${days} days`, null, 'time passes'); draw(); };
    const stale = button('Open the old link', () => send('open', { with: old }));
    const group = (name, ...b) => h('div', { class: 'lab-group', role: 'group', 'aria-label': name }, h('p', { class: 'lab-h' }, name), h('div', { class: 'lab-tries' }, b));
    body.replaceChildren(h('div', { class: 'lab-two' },
      h('div', {},
        group('As the owner', button('Replace the link', share), button('Wait 7 days', () => jump(7))),
        group('As the guest', button('Open the link', () => send('open')), button('Leave a comment', () => send('comment')), stale),
        group('As someone guessing', button('Guess a link', () => send('open', { who: 'someone', with: 'a'.repeat(32) })), button('Send 25 requests', burst))),
      h('div', {}, h('p', { class: 'lab-h' }, 'What the server keeps'), state, h('p', { class: 'lab-h' }, 'Server log'), log)),
    h('p', { class: 'lab-sum' }, `Limits a minute: ${Object.entries(LIMITS).map(([k, v]) => `${k} ${v}`).join(' · ')}.`));
    share().then(() => send('open'));
  },

  /* ---------- the same draft, graded two ways ---------- */
  grade(body) {
    let fixed = false;
    const letter = h('p', { class: 'lab-letter' }), scores = h('div', { class: 'lab-scores', role: 'status' });
    const update = () => {
      const d = draft(fixed);
      letter.replaceChildren(...d.flatMap(x => {
        const right = asPrinted(x);
        return [x.before, h('mark', { class: right ? 'ok' : 'no' }, x.printed), right ? null : h('span', { class: 'lab-should' }, x.kind === 'address' ? ' should be a three-line block' : ` should read ${FORMAT[x.kind](x.value)}`), x.after];
      }).filter(Boolean));
      const score = (name, how, n) => h('div', { class: n === 3 ? 'ok' : 'no' }, h('b', {}, `${n} / 3`), h('span', {}, name), h('small', {}, how));
      scores.replaceChildren(
        score('Reads the values back', 'parses each value, compares it with the record', d.filter(readBack).length),
        score('Looks at the page', 'compares the words with what should be there', d.filter(asPrinted).length));
      toggle.textContent = fixed ? 'Show the first draft' : 'Repair it with formatting rules';
    };
    const toggle = button('', () => { fixed = !fixed; update(); });
    body.replaceChildren(h('div', { class: 'lab-two' }, h('div', {}, h('p', { class: 'lab-h' }, 'A drafted letter'), letter, toggle), h('div', {}, h('p', { class: 'lab-h' }, 'Two ways to grade it'), scores)));
    update();
  },

  /* ---------- how many problems before two scores really differ ---------- */
  /* ---------- a model's table of counts: change a cell and see which check notices ---------- */
  counts(body) {
    let table = structuredClone(TABLES[0][1]);
    const list = h('ol', { class: 'lab-checks' }), versus = h('ol', { class: 'lab-checks' }), sum = h('p', { class: 'lab-sum', role: 'status' });
    const cells = {};
    const update = () => {
      const r = check(table);
      list.replaceChildren(...r.checks.map(c => h('li', { class: c.ok ? 'ok' : 'no' }, `${c.ok ? '✓' : '✕'} ${c.label}${c.ok ? '' : `: ${c.why}`}`)));
      const gaps = compare(table), far = gaps.filter(g => g.gap > 1);
      versus.replaceChildren(...(r.ok
        ? gaps.map(g => h('li', { class: g.gap > 1 ? 'no' : 'ok' }, `${g.gap > 1 ? '✕' : '✓'} ${g.category}: model ${g.model}, person ${g.person}`))
        : [h('li', {}, 'Not compared until the table is repaired.')]));
      sum.textContent = !r.ok ? 'Flagged. The table contradicts itself.'
        : far.length ? 'The sums pass, but the table is wrong. Only the person’s scores show it.' : 'Accepted. The table adds up and is within one point of the person.';
    };
    const input = (row, i) => cells[`${row}${i}`] = h('input', { type: 'number', inputmode: 'numeric', step: 1, 'aria-label': `${row}, ${METRICS[i]}`, oninput: e => {
      const v = e.currentTarget.value;
      table[row][i] = v === '' ? null : Number(v);
      press(picks, null); update();
    } });
    const load = t => { table = structuredClone(t); for (const [row, vals] of Object.entries(table)) vals.forEach((v, i) => { cells[`${row}${i}`].value = v ?? ''; }); update(); };
    const picks = TABLES.map(([name, t]) => button(name, e => { press(picks, e.currentTarget); load(t); }, { 'aria-pressed': 'false' }));
    body.replaceChildren(
      h('div', { class: 'lab-tries', role: 'group', 'aria-label': 'What the model returns' }, picks),
      h('div', { class: 'lab-two' },
        h('div', {}, h('p', { class: 'lab-h' }, 'What the model returned · edit it'),
          h('table', { class: 'lab-counts' },
            h('thead', {}, h('tr', {}, h('td', {}), METRICS.map((m, i) => h('th', { scope: 'col' }, h('abbr', { title: m }, ['pos.', 'neg.', 'neut.', 'net'][i]))))),
            h('tbody', {}, [...CATEGORIES, 'TOTAL'].map(row => h('tr', {}, h('th', { scope: 'row' }, row === 'TOTAL' ? 'Total' : row), METRICS.map((_, i) => h('td', {}, input(row, i)))))))),
        h('div', {}, h('p', { class: 'lab-h' }, 'Does it add up?'), list, h('p', { class: 'lab-h' }, 'Does a person agree, within one point?'), versus)),
      sum);
    picks[0].click();
  },

  interval(body) {
    const MODELS = [['DeepSeek R1', 70], ['Claude 3.7 Sonnet', 50], ['GPT-4o', 47], ['Llama 3.2', 34]];
    const STEPS = [20, 50, 100, 200, 400, 800, 1600, 3200];
    let ref = 2;
    const rows = h('ul', { class: 'lab-ci' }), sum = h('p', { class: 'lab-sum', role: 'status' }), out = h('output', {});
    const slider = h('input', { type: 'range', min: 0, max: STEPS.length - 1, step: 1, value: 2, id: 'ci-n', oninput: () => update() });
    const pct = x => `${(100 * x).toFixed(1)}%`;
    const update = () => {
      const n = STEPS[Number(slider.value)], p0 = MODELS[ref][1] / 100;
      out.textContent = `${n.toLocaleString('en-CA')} problems${n === 100 ? ' (as in the paper)' : ''}`;
      slider.setAttribute('aria-valuetext', out.textContent);
      const alike = [];
      rows.replaceChildren(...MODELS.map(([name, k], i) => {
        const p = k / 100, w = wilson(p * n, n), apart = i !== ref && separated(p * n, n, p0 * n, n);
        if (i !== ref && !apart) alike.push(name);
        const verdict = i === ref ? 'compared with' : apart ? '✓ different' : `? can’t tell yet · needs ${problemsNeeded(Math.max(p, p0), Math.min(p, p0)).toLocaleString('en-CA')} problems`;
        return h('li', { class: i === ref ? 'ref' : apart ? 'apart' : 'alike' },
          h('span', { class: 'm' }, name),
          h('span', { class: 'track', title: `${name}: ${k}%, 95% interval ${pct(w.lo)} to ${pct(w.hi)}` }, h('i', { style: { '--lo': w.lo, '--hi': w.hi } }), h('b', { style: { '--p': p } })),
          h('span', { class: 'n' }, `${k}%`, h('small', {}, `${(100 * w.lo).toFixed(0)}–${(100 * w.hi).toFixed(0)}`)),
          h('span', { class: 'verdict' }, verdict));
      }));
      sum.textContent = alike.length
        ? `On ${n} problems, the gap between ${MODELS[ref][0]} and ${alike.join(' or ')} could still be luck.`
        : `On ${n} problems, ${MODELS[ref][0]} is clearly different from the other three.`;
    };
    const picks = MODELS.map(([name], i) => button(name, e => { ref = i; press(picks, e.currentTarget); update(); }, { 'aria-pressed': String(i === ref) }));
    body.replaceChildren(
      h('p', { class: 'lab-h' }, 'Compare every model with'),
      h('div', { class: 'lab-tries', role: 'group', 'aria-label': 'Compare every model with' }, picks),
      h('label', { class: 'lab-slider', for: 'ci-n' }, h('span', {}, 'If the test had '), out), slider,
      rows, h('p', { class: 'lab-axis', 'aria-hidden': 'true' }, ['0', '25', '50', '75', '100%'].map(t => h('span', {}, t))), sum);
    update();
  },

  /* ---------- when to leave for a bus: the app's own sums on a made-up trip ---------- */
  leave(body) {
    const ns = 'http://www.w3.org/2000/svg', W = 420, H = 132, FLOOR = 104;
    const v = (tag, props, text) => { const e = document.createElementNS(ns, tag); for (const [k, x] of Object.entries(props)) e.setAttribute(k, x); if (text) e.textContent = text; return e; };
    const sureOut = h('output', {}), byOut = h('output', {}), card = h('div', { class: 'bus-card', role: 'status' }), dots = h('div', { class: 'lab-curve' }), key = h('p', { class: 'lab-sum' });
    const range = (id, min, max, value) => h('input', { type: 'range', id, min, max, step: 1, value, oninput: () => update() });
    const sure = range('bus-sure', 10, 19, 19), by = range('bus-by', 45, 60, 50), buses = twenty();
    const px = t => 14 + (W - 28) * (t + 540) / 960;   // from 9 minutes before the predicted time to 7 after
    const update = () => {
      const want = Number(sure.value), end = Number(by.value) * 60, a = answer(end, want / 20), at = a.leave + TRIP.walk - TRIP.bus;
      sureOut.textContent = `${want} in 20`; byOut.textContent = busClock(end);
      sure.setAttribute('aria-valuetext', sureOut.textContent); by.setAttribute('aria-valuetext', byOut.textContent);
      card.className = `bus-card ${a.sure ? 'ok' : 'hold'}`;
      card.replaceChildren(h('span', {}, a.sure ? 'Leave by' : 'Not certain. Leave by'), h('b', {}, busClock(a.leave)),
        h('span', {}, `${inTwenty(a.odds)} in 20 chance you’re there by ${busClock(end)}`));
      const svg = v('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }), piles = {};
      svg.append(v('line', { class: 'g', x1: 0, x2: W, y1: FLOOR, y2: FLOOR }));
      const x = px(at);
      let missed = 0;
      for (const t of buses) { const m = Math.round(t / 60), n = piles[m] = (piles[m] ?? 0) + 1, gone = t < at; missed += gone;
        svg.append(v('circle', { class: gone ? 'bus gone' : 'bus', cx: gone ? Math.min(px(m * 60), x - 8) : Math.max(px(m * 60), x + 8), cy: FLOOR + 3 - n * 14, r: 5 })); }
      svg.append(v('line', { class: 'you', x1: x, x2: x, y1: 8, y2: FLOOR }), v('text', { class: 'you', x: x + (x > W - 150 ? -6 : 6), y: 18, 'text-anchor': x > W - 150 ? 'end' : 'start' }, `you’re there ${busClock(TRIP.bus + at)}`));
      for (const m of [-6, 0, 6]) svg.append(v('text', { x: px(m * 60), y: FLOOR + 20, 'text-anchor': 'middle' }, busClock(TRIP.bus + m * 60)));
      dots.replaceChildren(svg);
      key.textContent = `Each dot is one of 20 likely times for this bus. ${missed ? `Hollow: ${plural(missed, 'bus', 'buses')} you’d miss.` : 'You’d catch all 20.'}`;
    };
    body.replaceChildren(h('div', { class: 'lab-two' },
      h('div', {},
        h('p', { class: 'lab-h' }, `It’s ${busClock(0)}. The stop is an 8-minute walk. The city says the bus comes at ${busClock(TRIP.bus)} and gets in at ${busClock(TRIP.arrive)}.`),
        h('label', { class: 'lab-slider', for: 'bus-sure' }, h('span', {}, 'How sure do you want to be? '), sureOut), sure,
        h('label', { class: 'lab-slider', for: 'bus-by' }, h('span', {}, 'Be there by '), byOut), by),
      h('div', {}, card, dots, key)));
    update();
  },

  /* ---------- how long a change waits as one reviewer fills up ---------- */
  queue(body) {
    const W = 600, H = 190, L = 44, B = 26, TOP = 16;   // hours shown on the axis: two working days
    const ns = 'http://www.w3.org/2000/svg';
    const v = (tag, props, text) => { const e = document.createElementNS(ns, tag); for (const [k, x] of Object.entries(props)) e.setAttribute(k, x); if (text) e.textContent = text; return e; };
    const made = h('output', {}), can = h('output', {}), chart = h('div', { class: 'lab-curve' }), cells = h('div', { class: 'lab-scores lab-three' }), sum = h('p', { class: 'lab-sum', role: 'status' });
    const range = (id, min, max, value) => h('input', { type: 'range', id, min, max, step: 1, value, oninput: () => update() });
    const a = range('qu-made', 1, 24, 6), c = range('qu-can', 4, 20, 12);
    const clock = t => (t === Infinity ? 'never' : t < 1 ? `${Math.round(60 * t)} min` : `${t.toFixed(1).replace('.0', '')} h`);
    const cell = (big, name, small, ok) => h('div', { class: ok ? 'ok' : 'no' }, h('b', {}, big), h('span', {}, name), h('small', {}, small));
    const update = () => {
      const x = Number(a.value), cap = Number(c.value), t = wait(x, cap), u = busy(x, cap);
      made.textContent = `${plural(x, 'change')} a day`; can.textContent = `${cap} a day`;
      const px = n => L + (W - L - 12) * n / 24, py = hrs => (H - B) - (H - B - 12) * Math.min(hrs, TOP) / TOP;
      const pts = []; for (let n = 0; n <= cap && wait(n, cap) <= TOP; n += 0.1) pts.push(`${px(n).toFixed(1)},${py(wait(n, cap)).toFixed(1)}`);
      const svg = v('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
      for (const hrs of [0, 8, 16]) svg.append(v('line', { class: 'g', x1: L, x2: W - 12, y1: py(hrs), y2: py(hrs) }), v('text', { x: L - 8, y: py(hrs) + 4, 'text-anchor': 'end' }, hrs ? `${hrs / 8} d` : '0'));
      for (const n of [0, 6, 12, 18, 24]) svg.append(v('text', { x: px(n), y: H - 8, 'text-anchor': 'middle' }, String(n)));
      svg.append(v('rect', { class: 'over', x: px(cap), y: py(TOP), width: W - 12 - px(cap), height: py(0) - py(TOP) }), v('polyline', { class: 'c', points: pts.join(' ') }),
        v('circle', { class: t === Infinity ? 'dot no' : 'dot', cx: px(x), cy: py(t), r: 6 }));
      chart.replaceChildren(svg);
      cells.replaceChildren(
        cell(`${Math.round(100 * u)}%`, 'of the day spent reviewing', u > 1 ? 'more than there is' : 'before anything else', u < 0.8),
        cell(clock(t), 'from ready to reviewed', t === Infinity ? 'the queue never settles' : 'average, in working hours', t < 8),
        cell(`+${weeklyGrowth(x, cap)}`, 'more waiting each week', weeklyGrowth(x, cap) ? 'and growing' : 'the queue is stable', !weeklyGrowth(x, cap)));
      sum.textContent = u >= 1 ? 'The work no longer fits. Something gives: the queue, the evening, or the care taken over each one.'
        : u >= 0.8 ? 'Nearly full. One more change a day now costs far more waiting than the last one did.' : 'Room to think. A surprise can arrive without wrecking the day.';
    };
    body.replaceChildren(
      h('label', { class: 'lab-slider', for: 'qu-made' }, h('span', {}, 'You and your tools produce '), made), a,
      h('label', { class: 'lab-slider', for: 'qu-can' }, h('span', {}, 'You can review properly '), can), c,
      h('p', { class: 'lab-h' }, 'Average wait for a review, by changes a day'), chart, cells, sum);
    update();
  },
};

for (const fig of document.querySelectorAll('[data-lab]')) {
  try { labs[fig.dataset.lab](fig.querySelector('.lab-body')); fig.classList.add('ready'); }
  catch (e) { console.error(e); }   // the written summary in the HTML stays in place
}

/* ---------- résumé lens: mark the lines that answer one question ---------- */
const lens = document.querySelector('[data-lens]');
if (lens) {
  const items = [...document.querySelectorAll('[data-tags]')], note = lens.querySelector('[role=status]'), picks = [...lens.querySelectorAll('button')];
  lens.hidden = false;
  picks.forEach(b => b.addEventListener('click', () => {
    const tag = b.dataset.tag;
    press(picks, b);
    document.documentElement.classList.toggle('lensed', Boolean(tag));
    let n = 0;
    items.forEach(i => { const on = Boolean(tag) && i.dataset.tags.split(' ').includes(tag); i.classList.toggle('match', on); n += on; });
    note.textContent = tag ? `${plural(n, 'line')} marked below` : '';
  }));
}
