/* motion.js: each demo plays the mechanism its project describes, once, when it scrolls into view,
   then settles. No dependencies, no loops, no tracking. Replay buttons restart a demo.
   prefers-reduced-motion: every demo shows its final frame and nothing moves. */
(() => {
  'use strict';
  window.__motion = true;
  document.documentElement.classList.add('js');

  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const NS = 'http://www.w3.org/2000/svg';
  const MONO = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim() || 'ui-monospace, Menlo, monospace';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const abortErr = () => new DOMException('aborted', 'AbortError');
  const sleep = (ms, sig) => new Promise((res, rej) => {
    if (sig && sig.aborted) return rej(abortErr());
    const t = setTimeout(res, ms);
    if (sig) sig.addEventListener('abort', () => { clearTimeout(t); rej(abortErr()); }, { once: true });
  });
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const linear = t => t;
  const tween = (ms, fn, sig, ease = easeOut) => new Promise((res, rej) => {
    const t0 = performance.now();
    const step = now => {
      if (sig && sig.aborted) return rej(abortErr());
      const p = Math.min(1, (now - t0) / ms);
      fn(ease(p), p);
      if (p < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  const quiet = p => p.catch(e => { if (e.name !== 'AbortError') throw e; });
  const typeIn = async (el, text, sig, per = 18) => {
    for (let i = 1; i <= text.length; i++) { el.textContent = text.slice(0, i); await sleep(per, sig); }
  };
  const mk = (tag, attrs = {}) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };

  /* ---------- scroll reveal ---------- */
  const rv = $$('.rv');
  if (!RM.matches && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -6% 0px' });
    rv.forEach(el => io.observe(el));
  } else rv.forEach(el => el.classList.add('in'));

  /* ---------- harness: play once on view, replay on click ---------- */
  function demo(el, d) {
    if (!el) return;
    const btn = $('.replay', el);
    let ctrl = null, started = false;
    const quietReset = () => {
      el.classList.add('instant');
      d.reset();
      void el.offsetWidth;
      el.classList.remove('instant');
    };
    const run = async () => {
      if (ctrl) ctrl.abort();
      ctrl = new AbortController();
      const sig = ctrl.signal;
      quietReset();
      await frame();
      try { await d.play(sig); }
      catch (e) { if (e.name !== 'AbortError') { console.error(e); d.final(); } }
    };
    if (RM.matches) { d.final(); if (btn) btn.hidden = true; return; }
    el.classList.add('armed');
    quietReset();
    if (btn) btn.addEventListener('click', () => { started = true; run(); });
    const io = new IntersectionObserver(es => {
      if (!started && es.some(e => e.isIntersecting)) { started = true; io.disconnect(); run(); }
    }, { threshold: 0.3 });
    io.observe(el);
  }

  /* ---------- 1. hero: extraction with provenance ---------- */
  (() => {
    const fig = $('#scene');
    if (!fig) return;
    const stage = $('.stage', fig), doc = $('.doc', fig), body = $('.doc-body', fig);
    const scan = $('.scan', fig), svg = $('.threads', fig);
    const lines = $$('.ln.src', fig), fields = $$('.fld', fig);
    fields.forEach(f => { f.dataset.val = $('.v', f).textContent; });
    const field = k => fields.find(f => f.dataset.k === k);
    const holdField = fields.find(f => f.hasAttribute('data-hold'));
    let links = [];

    const box = el => {
      const a = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
      return { l: a.left - s.left, r: a.right - s.left, t: a.top - s.top, b: a.bottom - s.top, cy: (a.top + a.bottom) / 2 - s.top };
    };
    const geo = L => {
      if (L.kind === 'hold') {
        const f = box(L.from), d = box(doc);
        const x1 = f.l, y1 = f.cy, x2 = d.r + Math.min(14, (f.l - d.r) * 0.35), y2 = Math.min(d.b - 20, y1);
        const k = Math.max(24, (x1 - x2) * 0.5);
        return { d: `M${x1},${y1} C${x1 - k},${y1} ${x2 + k},${y2} ${x2},${y2}`, x1, y1, x2, y2 };
      }
      const a = box(L.from), b = box(L.to);
      const x1 = a.r + 5, y1 = a.cy, x2 = b.l, y2 = b.cy;
      const k = Math.max(24, (x2 - x1) * 0.5);
      return { d: `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}`, x1, y1, x2, y2 };
    };
    const place = L => {
      const g = geo(L);
      L.p.setAttribute('d', g.d);
      L.s.setAttribute('cx', g.x1); L.s.setAttribute('cy', g.y1);
      L.e.setAttribute('cx', g.x2); L.e.setAttribute('cy', g.y2);
    };
    const link = (from, to, kind, pre) => {
      const g = mk('g', { class: `thr ${kind}${pre ? ' pre' : ''}` });
      const p = mk('path', { pathLength: 1 });
      const s = mk('circle', { r: kind === 'hold' ? 2.5 : 2.6, class: 's' });
      const e = mk('circle', { r: kind === 'hold' ? 4 : 2.6, class: 'e' });
      g.append(p, s, e);
      svg.append(g);
      const L = { from, to, kind, g, p, s, e };
      links.push(L);
      place(L);
      return L;
    };
    if ('ResizeObserver' in window) new ResizeObserver(() => links.forEach(place)).observe(stage);

    const clear = () => {
      links.forEach(L => L.g.remove());
      links = [];
      lines.forEach(l => l.classList.remove('hit'));
      fields.forEach(f => { f.classList.remove('ok', 'hold', 'search', 'pulse'); $('.v', f).textContent = ''; });
    };

    demo(fig, {
      reset: clear,
      final() {
        clear();
        lines.forEach(l => {
          l.classList.add('hit');
          const f = field(l.dataset.k);
          f.classList.add('ok');
          $('.v', f).textContent = f.dataset.val;
          link(l, f, 'ok').g.classList.add('end');
        });
        holdField.classList.add('hold');
        $('.v', holdField).textContent = holdField.dataset.val;
        link(holdField, doc, 'hold').g.classList.add('end', 'dash');
      },
      async play(sig) {
        await sleep(350, sig);
        const T = 2600;
        const h = body.offsetHeight;
        scan.style.top = `${body.offsetTop - 44}px`;
        const sweep = scan.animate([
          { transform: 'translateY(0)', opacity: 0 },
          { opacity: 1, offset: 0.06 },
          { opacity: 1, offset: 0.94 },
          { transform: `translateY(${h}px)`, opacity: 0 }
        ], { duration: T, easing: 'linear' });
        sig.addEventListener('abort', () => sweep.cancel(), { once: true });

        const hits = lines.map(async line => {
          const lr = line.getBoundingClientRect(), br = body.getBoundingClientRect();
          const at = (lr.top + lr.height / 2 - br.top) / br.height;
          await sleep(T * at, sig);
          line.classList.add('hit');
          const f = field(line.dataset.k);
          const L = link(line, f, 'ok', true);
          await frame();
          L.g.classList.remove('pre');
          await sleep(440, sig);
          L.g.classList.add('end');
          await typeIn($('.v', f), f.dataset.val, sig, 17);
          f.classList.add('ok');
        });

        const hold = (async () => {
          await sleep(T + 250, sig);
          holdField.classList.add('search');
          const L = link(holdField, doc, 'hold', true);
          await frame();
          L.g.classList.remove('pre');
          await sleep(640, sig);
          L.g.classList.add('end', 'dash');
          holdField.classList.remove('search');
          holdField.classList.add('hold');
          await typeIn($('.v', holdField), holdField.dataset.val, sig, 14);
          holdField.classList.add('pulse');
        })();

        await Promise.all([...hits, hold]);
      }
    });
  })();

  /* ---------- 2. analytics pipeline ---------- */
  (() => {
    const fig = $('#pipe');
    if (!fig) return;
    const nodes = $$('.node', fig), plan = $('.plan', fig);
    const cap = $('.lane.cap', fig), fall = $('.lane.fall', fig);
    const good = plan.textContent, bad = '{"measure": "deals", "by": "not_a_field"}';
    const clear = () => {
      nodes.forEach(n => n.classList.remove('on', 'done', 'no'));
      cap.classList.remove('on'); fall.classList.remove('on');
      fig.classList.remove('alt');
      plan.textContent = good;
    };
    demo(fig, {
      reset: clear,
      final() {
        clear();
        nodes.forEach(n => n.classList.add('on', 'done'));
        cap.classList.add('on'); fall.classList.add('on');
      },
      async play(sig) {
        for (let i = 0; i < nodes.length; i++) {
          nodes[i].classList.add('on');
          if (i === 1) cap.classList.add('on');
          if (i === nodes.length - 1) break;
          await sleep(460, sig);
          nodes[i].classList.add('done');
          await sleep(300, sig);
        }
        await sleep(1300, sig);
        /* second question: the plan names a field that isn't on the allowlist */
        fig.classList.add('alt');
        nodes[1].classList.remove('done');
        nodes[2].classList.remove('done');
        await typeIn(plan, bad, sig, 14);
        nodes[1].classList.add('done');
        await sleep(320, sig);
        nodes[2].classList.add('no');
        await sleep(380, sig);
        fall.classList.add('on');
        await sleep(2200, sig);
        /* settle: the normal path, with the fallback marked */
        fig.classList.remove('alt');
        nodes[2].classList.remove('no');
        nodes[2].classList.add('done');
        plan.textContent = good;
      }
    });
  })();

  /* ---------- 3. template bars: the score that was thrown out ---------- */
  (() => {
    const fig = $('#tmpl');
    if (!fig) return;
    const bars = $$('.bar', fig);
    const nums = bars.map(b => $('.n b', b));
    const clear = () => {
      bars.forEach(b => b.classList.remove('go', 'struck', 'void', 'win'));
      nums.forEach(n => { n.textContent = '0'; });
    };
    demo(fig, {
      reset: clear,
      final() {
        clear();
        bars.forEach(b => b.classList.add('go'));
        nums.forEach(n => { n.textContent = n.dataset.n; });
        bars[1].classList.add('win');
        bars[2].classList.add('struck', 'void');
      },
      async play(sig) {
        for (let i = 0; i < bars.length; i++) {
          bars[i].classList.add('go');
          const n = nums[i], to = +n.dataset.n;
          quiet(tween(800, p => { n.textContent = String(Math.round(to * p)); }, sig));
          await sleep(480, sig);
        }
        await sleep(1300, sig);
        bars[2].classList.add('struck');
        await sleep(460, sig);
        bars[2].classList.add('void');
        await sleep(260, sig);
        bars[1].classList.add('win');
      }
    });
  })();

  /* ---------- 4. ICSE slope chart, drawn at the container's real width ---------- */
  (() => {
    const fig = $('#icse');
    if (!fig) return;
    const host = $('.slope', fig);
    const data = JSON.parse(host.dataset.series);
    let drawn = data.map(() => true);
    let groups = [];

    const render = () => {
      const W = Math.max(280, host.clientWidth - 32);
      const narrow = W < 520, fs = narrow ? 11 : 12;
      const H = narrow ? 236 : 252, top = 30, bot = 44;
      const labW = narrow ? 122 : 172, gx = 30;
      const x0 = gx + (narrow ? 22 : 40), x1 = W - labW - 10;
      const y = v => top + (100 - v) / 100 * (H - top - bot);
      const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
      [0, 25, 50, 75, 100].forEach(v => {
        svg.append(mk('line', { class: 'gl', x1: gx, x2: x1, y1: y(v), y2: y(v) }));
        const t = mk('text', { class: 'ax', x: gx - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': fs - 1 });
        t.textContent = v === 100 ? '100%' : String(v);
        svg.append(t);
      });
      const axl = (txt, x, anchor) => {
        const t = mk('text', { class: 'ax', x, y: H - 14, 'text-anchor': anchor, 'font-size': fs });
        t.textContent = txt; svg.append(t);
      };
      axl(narrow ? 'known' : 'well-known', x0 - 6, 'start');
      axl(narrow ? 'after cutoff' : 'released after cutoff', x1 + 6, 'end');
      /* right-hand labels: nudge apart so none collide */
      const order = data.map((d, i) => ({ i, y: y(d.b) })).sort((a, b) => a.y - b.y);
      const gap = fs + 6;
      for (let k = 1; k < order.length; k++) if (order[k].y - order[k - 1].y < gap) order[k].y = order[k - 1].y + gap;
      const ly = []; order.forEach(o => { ly[o.i] = o.y; });
      groups = data.map((d, i) => {
        const g = mk('g', { class: `s${drawn[i] ? ' drawn' : ''}` });
        const t = mk('title'); t.textContent = `${d.m}: ${d.a}% of well-known problems, ${d.b}% after cutoff`;
        const ln = mk('path', { class: 'sl', d: `M${x0},${y(d.a)} L${x1},${y(d.b)}`, pathLength: 1 });
        const hit = mk('path', { class: 'hit', d: `M${x0},${y(d.a)} L${x1},${y(d.b)}` });
        const c0 = mk('circle', { class: 'dot', cx: x0, cy: y(d.a), r: 3.5 });
        const c1 = mk('circle', { class: 'dot', cx: x1, cy: y(d.b), r: 3.5 });
        const lab = mk('text', { class: 'lab', x: x1 + 10, y: ly[i] + fs * 0.36, 'font-size': fs });
        const nm = mk('tspan'); nm.textContent = narrow ? d.m.replace('Claude 3.7 Sonnet', 'Claude 3.7') : d.m;
        const val = mk('tspan', { dx: 6 }); val.textContent = `${d.b}%`;
        lab.append(nm, val);
        g.append(t, ln, c0, c1, lab, hit);
        g.addEventListener('pointerenter', () => { host.classList.add('hl'); g.classList.add('cur'); });
        g.addEventListener('pointerleave', () => { host.classList.remove('hl'); g.classList.remove('cur'); });
        svg.append(g);
        return g;
      });
      const note = mk('text', { class: 'ax', x: x0, y: top - 14, 'text-anchor': 'start', 'font-size': fs - 1 });
      note.textContent = '97.5–100%';
      svg.append(note);
      host.replaceChildren(svg);
    };
    render();
    /* the table is open for readers without the script; with the chart drawn it stays one click away */
    const tbl = $('details.data', fig); if (tbl) tbl.open = false;
    if ('ResizeObserver' in window) {
      let w = host.clientWidth;
      new ResizeObserver(() => { if (host.clientWidth !== w) { w = host.clientWidth; render(); } }).observe(host);
    }
    const setAll = v => { drawn = data.map(() => v); groups.forEach(g => g.classList.toggle('drawn', v)); };

    demo(fig, {
      reset() { host.classList.add('armed'); setAll(false); },
      final() { setAll(true); },
      async play(sig) {
        for (let i = 0; i < groups.length; i++) {
          drawn[i] = true;
          groups[i].classList.add('drawn');
          await sleep(170, sig);
        }
      }
    });
  })();

  /* ---------- 5. room scan: points → objects → the chair moves on its own ---------- */
  (() => {
    const fig = $('#room');
    if (!fig) return;
    const cv = $('canvas', fig), ctx = cv.getContext('2d');
    const race = $('.race', fig), rows = $$('.race li:not(.x)', fig);

    /* seeded points so every visit sees the same room */
    let seed = 20261207;
    const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const U = (a, b) => a + (b - a) * rnd();
    const P = [];
    const add = (n, o, f) => { for (let i = 0; i < n; i++) { const [x, y, z] = f(); P.push({ x, y, z, o }); } };
    /* structure on a jittered grid, the way a depth sensor samples flat surfaces */
    const grid = (nu, nv, f) => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const [x, y, z] = f((i + 0.5 + U(-.3, .3)) / nu, (j + 0.5 + U(-.3, .3)) / nv); P.push({ x, y, z, o: 0 }); } };
    grid(44, 33, (u, v) => [u * 4, 0, v * 3]);                // floor
    grid(44, 22, (u, v) => [u * 4, v * 2.3, 0]);              // back wall
    grid(33, 22, (u, v) => [0, v * 2.3, u * 3]);              // left wall
    add(300, 1, () => [U(2.0, 3.2), 0.74, U(1.0, 1.8)]);      // table top
    [[2.06, 1.06], [3.14, 1.06], [2.06, 1.74], [3.14, 1.74]].forEach(([cx, cz]) => add(18, 1, () => [cx + U(-.03, .03), U(0, .74), cz + U(-.03, .03)]));
    add(100, 2, () => [U(1.1, 1.55), 0.46, U(1.15, 1.6)]);    // chair seat
    add(90, 2, () => [1.1 + U(-.02, .02), U(0.46, 1.0), U(1.15, 1.6)]); // chair back
    [[1.13, 1.18], [1.52, 1.18], [1.13, 1.57], [1.52, 1.57]].forEach(([cx, cz]) => add(10, 2, () => [cx + U(-.02, .02), U(0, .46), cz + U(-.02, .02)]));
    add(170, 3, () => [U(3.3, 3.95), U(0, 1.1), 0.55]);       // cabinet front
    add(80, 3, () => [U(3.3, 3.95), 1.1, U(0.02, 0.55)]);     // cabinet top
    add(70, 3, () => [3.3, U(0, 1.1), U(0.02, 0.55)]);        // cabinet side
    const labels = [
      { o: 1, x: 2.6, y: 1.0, z: 1.4, t: 'table' },
      { o: 2, x: 1.32, y: 1.22, z: 1.38, t: 'chair' },
      { o: 3, x: 3.62, y: 1.36, z: 0.3, t: 'cabinet' }
    ];

    const S = { scan: 1, seg: 1, move: 1, yaw: -0.5 };
    const BASE_YAW = -0.5;
    let col = {};
    const readColors = () => {
      const cs = getComputedStyle(fig);
      const v = n => cs.getPropertyValue(n).trim();
      col = { muted: v('--muted'), text: v('--text'), bg: v('--surface'), accent: v('--accent'), hold: v('--hold'), o: [v('--muted'), v('--pub-fg'), v('--accent'), v('--review-fg')] };
    };
    readColors();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); draw(); });
    /* labels use the page's mono face: redraw once the web font has arrived */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw());

    const C = { x: 2.0, y: 0.8, z: 1.5 }, PITCH = 0.42, D = 7.2;
    const MOVE = { x: -0.62, z: 0.42, lift: 0.16 };
    const raw = (x, y, z, yaw) => {
      const dx = x - C.x, dy = y - C.y, dz = z - C.z;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
      const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy;
      const y2 = dy * cp - z1 * sp, z2 = dy * sp + z1 * cp;
      const depth = D - z2;
      return { u: x1 / depth, v: y2 / depth, d: depth };
    };
    /* fit the room (and the chair's end position) to the canvas at the resting angle */
    let fit = { f: 1, uc: 0, vc: 0 };
    const fitCamera = () => {
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      const take = (x, y, z) => { const r = raw(x, y, z, BASE_YAW); u0 = Math.min(u0, r.u); u1 = Math.max(u1, r.u); v0 = Math.min(v0, r.v); v1 = Math.max(v1, r.v); };
      P.forEach(p => { take(p.x, p.y, p.z); if (p.o === 2) take(p.x + MOVE.x, p.y + MOVE.lift, p.z + MOVE.z); });
      take(3.62, 1.5, 0.3);
      const padX = Math.max(16, W * 0.04), padTop = 24, padBot = 10;
      const f = Math.min((W - 2 * padX) / (u1 - u0), (H - padTop - padBot) / (v1 - v0));
      fit = { f, uc: (u0 + u1) / 2, vc: (v0 + v1) / 2, oy: (padTop - padBot) / 2 };
    };
    const proj = (x, y, z) => {
      const r = raw(x, y, z, S.yaw);
      return { x: W / 2 + fit.f * (r.u - fit.uc), y: H / 2 + fit.oy - fit.f * (r.v - fit.vc), d: r.d };
    };
    let W = 0, H = 0, dpr = 1;
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      fitCamera();
      draw();
    };
    const chairOff = () => {
      const e = easeIO(S.move);
      return { x: MOVE.x * e, y: MOVE.lift * Math.sin(Math.PI * e), z: MOVE.z * e };
    };
    const hexA = (c, a) => {
      if (c.startsWith('#') && c.length === 7) return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${a})`;
      return c;
    };

    function draw() {
      if (!W) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const off = chairOff();
      const sweepX = S.scan * 4.3 - 0.15;
      /* footprint the chair left behind */
      if (S.move > 0.02) {
        ctx.save();
        ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.strokeStyle = hexA(col.accent, 0.7 * Math.min(1, S.move * 2));
        ctx.beginPath();
        [[1.1, 1.15], [1.55, 1.15], [1.55, 1.6], [1.1, 1.6]].forEach(([x, z], i) => { const p = proj(x, 0, z); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
        ctx.closePath(); ctx.stroke(); ctx.restore();
      }
      for (let pass = 0; pass < 2; pass++) {
        for (const p of P) {
          if ((p.o === 0) !== (pass === 0)) continue;
          if (p.x > sweepX) continue;
          let { x, y, z } = p;
          if (p.o === 2) { x += off.x; y += off.y; z += off.z; }
          const q = proj(x, y, z);
          const near = Math.max(0, 1 - (sweepX - p.x) / 0.35);
          const s = Math.max(1.1, (W < 480 ? 1.7 : 2.2) * (D / q.d));
          const rx = q.x - s / 2, ry = q.y - s / 2;
          if (p.o === 0) {
            ctx.fillStyle = hexA(col.muted, 0.5 + 0.45 * near);
            ctx.fillRect(rx, ry, s, s);
            continue;
          }
          if (S.seg < 1) {
            ctx.globalAlpha = 1 - S.seg;
            ctx.fillStyle = hexA(col.muted, 0.62 + 0.38 * near);
            ctx.fillRect(rx, ry, s, s);
          }
          if (S.seg > 0) {
            ctx.globalAlpha = S.seg;
            ctx.fillStyle = col.o[p.o];
            ctx.fillRect(rx, ry, s, s);
          }
          ctx.globalAlpha = 1;
        }
      }
      /* the scanning plane */
      if (S.scan > 0 && S.scan < 1) {
        ctx.strokeStyle = hexA(col.accent, 0.85); ctx.lineWidth = 1.5;
        ctx.beginPath();
        const a = proj(sweepX, 0, 3), b = proj(sweepX, 0, 0), c = proj(sweepX, 2.3, 0);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      }
      /* labels */
      if (S.seg > 0) {
        ctx.font = `500 ${W < 480 ? 11 : 12}px ${MONO}`;
        ctx.textBaseline = 'middle';
        labels.forEach(L => {
          let { x, y, z } = L;
          if (L.o === 2) { x += off.x; y += off.y; z += off.z; }
          const q = proj(x, y, z);
          const txt = L.o === 2 && S.move > 0.98 ? 'chair · moved' : L.t;
          ctx.globalAlpha = S.seg;
          ctx.fillStyle = col.o[L.o];
          ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, Math.PI * 2); ctx.fill();
          const left = L.o === 2;
          ctx.textAlign = left ? 'right' : 'left';
          const tx = left ? q.x - 8 : q.x + 8;
          ctx.lineWidth = 4; ctx.strokeStyle = col.bg; ctx.strokeText(txt, tx, q.y);
          ctx.fillStyle = col.text; ctx.fillText(txt, tx, q.y);
          ctx.textAlign = 'left';
          ctx.globalAlpha = 1;
        });
      }
    }

    /* drag to turn the room */
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw: S.yaw }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      S.yaw = Math.max(BASE_YAW - 0.9, Math.min(BASE_YAW + 0.9, drag.yaw + (e.clientX - drag.x) * 0.006));
      draw();
    });
    const end = () => { drag = null; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    if ('ResizeObserver' in window) new ResizeObserver(size).observe(cv); else size();

    const setRace = done => {
      if (!race) return; /* the timing race is optional: hidden while the thesis is under double-blind review */
      race.classList.remove('go', 'won');
      rows.forEach(r => { const n = $('.n', r); n.textContent = done ? `${n.dataset.s} s` : '0.00 s'; });
      if (done) race.classList.add('go', 'won');
    };

    demo(fig, {
      reset() { S.scan = 0; S.seg = 0; S.move = 0; S.yaw = BASE_YAW; setRace(false); draw(); },
      final() { S.scan = 1; S.seg = 1; S.move = 1; S.yaw = BASE_YAW; setRace(true); draw(); },
      async play(sig) {
        if (race) race.classList.add('go');
        const timers = rows.map(r => {
          const n = $('.n', r), s = +n.dataset.s;
          return tween(s * 1000, p => { n.textContent = `${(s * p).toFixed(2)} s`; }, sig, linear);
        });
        const scene = (async () => {
          await tween(2000, p => { S.scan = p; draw(); }, sig, linear);
          await tween(700, p => { S.seg = p; draw(); }, sig);
          await sleep(350, sig);
          await tween(1400, p => { S.move = p; draw(); }, sig, linear);
        })();
        await Promise.all([scene, ...timers]);
        if (race) race.classList.add('won');
      }
    });
  })();

  /* ---------- 6. races at real speed: a wait is easier to feel than to read ---------- */
  $$('.timerace').forEach(fig => {
    const list = $('.race', fig), nums = $$('.n[data-s]', fig), endless = $('[data-epoch]', fig);
    const last = nums.map(n => n.textContent), lastEndless = endless && endless.textContent;
    const show = (n, t) => { n.textContent = `${t.toFixed(1)} s`; };
    demo(fig, {
      reset() { list.classList.remove('go', 'won'); nums.forEach(n => show(n, 0)); if (endless) endless.textContent = '0.00%'; },
      final() { nums.forEach((n, i) => { n.textContent = last[i]; }); if (endless) endless.textContent = lastEndless; list.classList.add('go', 'won'); },
      async play(sig) {
        list.classList.add('go');
        await Promise.all([
          ...nums.map(n => tween(+n.dataset.s * 1000, (_, p) => show(n, n.dataset.s * p), sig, linear)),
          /* the simulated quantum epoch takes 86 minutes: show how far it gets, then stop */
          endless && tween(+endless.dataset.watch * 1000, (_, p) => { endless.textContent = `${(100 * p * endless.dataset.watch / endless.dataset.epoch).toFixed(2)}%`; }, sig, linear)
        ]);
        list.classList.add('won');
      }
    });
  });
})();
