/* nav.js: the site bar's two menus (Work, Writing) and its scroll hairline. Loaded on every page.
   CSS opens a menu on hover where the pointer can hover; this adds the rest:
   - the chevron button toggles its menu and keeps aria-expanded true to what is shown;
   - Escape closes an open menu (and a hover-opened one, until the pointer leaves), focus returns to its button;
   - a click or focus outside a menu closes it. */
(() => {
  const bar = document.querySelector('.top');
  if (!bar) return;
  const menus = [...bar.querySelectorAll('.dd')];

  const shut = (dd, refocus) => {
    const btn = dd.querySelector('.dd-btn');
    dd.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    if (refocus) btn.focus();
  };

  menus.forEach(dd => {
    const btn = dd.querySelector('.dd-btn');
    btn.addEventListener('click', () => {
      const open = !dd.classList.contains('open');
      menus.forEach(o => { if (o !== dd) shut(o); });
      dd.classList.toggle('open', open);
      dd.classList.remove('shut');
      btn.setAttribute('aria-expanded', String(open));
    });
    dd.addEventListener('focusout', e => { if (!dd.contains(e.relatedTarget)) shut(dd); });
    dd.addEventListener('mouseleave', () => dd.classList.remove('shut'));
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    menus.forEach(dd => {
      const inside = dd.contains(document.activeElement);
      if (dd.classList.contains('open')) shut(dd, inside);
      if (dd.matches(':hover')) dd.classList.add('shut');
    });
  });
  document.addEventListener('click', e => menus.forEach(dd => { if (!dd.contains(e.target)) shut(dd); }));

  const edge = () => bar.classList.toggle('stuck', window.scrollY > 4);
  window.addEventListener('scroll', edge, { passive: true });
  edge();
})();

/* Copy buttons (button.copy[data-copy]): shown only when the Clipboard API is there; on failure the text is selected instead. */
(() => {
  if (!navigator.clipboard) return;
  document.querySelectorAll('button.copy[data-copy]').forEach(btn => {
    const status = document.createElement('span');
    status.className = 'sr';
    status.setAttribute('role', 'status');
    btn.after(status);
    btn.setAttribute('aria-label', 'Copy email address');
    btn.hidden = false;
    let timer;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = 'Copied';
        btn.classList.add('done');
        status.textContent = 'Email address copied';
      } catch {
        const link = btn.previousElementSibling;
        if (link) window.getSelection().selectAllChildren(link);
        status.textContent = 'Address selected; press Command or Control and C to copy';
      }
      clearTimeout(timer);
      timer = setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('done'); status.textContent = ''; }, 2000);
    });
  });
})();

/* tables, code and diagrams that scroll sideways on a small screen: let the keyboard reach them */
(() => {
  'use strict';
  const boxes = document.querySelectorAll('.scrollx, .table-wrap, pre, details.data');
  if (!boxes.length || !('ResizeObserver' in window)) return;
  const mark = box => { if (box.scrollWidth > box.clientWidth + 1) box.tabIndex = 0; else box.removeAttribute('tabindex'); };
  const seen = new ResizeObserver(all => all.forEach(e => mark(e.target)));
  boxes.forEach(b => seen.observe(b));
})();

/* Tabs: several demos, one at a time. Without this script they are listed one after another. */
document.querySelectorAll('[data-tabs]').forEach(box => {
  const list = box.querySelector('.tablist'), tabs = [...list.children], panels = tabs.map(t => document.getElementById(t.dataset.panel));
  const pick = (i, focus) => {
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; panels[k].hidden = k !== i; });
    if (focus) tabs[i].focus();
  };
  list.hidden = false; list.setAttribute('role', 'tablist'); list.setAttribute('aria-label', 'Live demos');
  tabs.forEach((t, i) => {
    t.setAttribute('role', 'tab'); t.id = `t-${t.dataset.panel}`; t.setAttribute('aria-controls', t.dataset.panel);
    panels[i].setAttribute('role', 'tabpanel'); panels[i].setAttribute('aria-labelledby', t.id);
    t.addEventListener('click', () => pick(i));
    panels[i].addEventListener('pick', () => pick(i));
  });
  list.addEventListener('keydown', e => {
    const at = tabs.indexOf(document.activeElement), n = tabs.length;
    const to = { ArrowRight: (at + 1) % n, ArrowLeft: (at + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); pick(to, true); }
  });
  pick(0);
});

/* Expanders: a link to something inside a closed <details>, or to an entry that has one, opens it. Printing opens them all. */
(() => {
  const reveal = moved => {
    const id = decodeURIComponent(location.hash.slice(1)), to = id && document.getElementById(id);
    if (!to) return;
    const own = to.matches('.entry, .proj') ? to.querySelector('details.deep') : null;
    let closed = own && !own.open ? own : null;
    const panel = to.closest('.panel'); if (panel && panel.hidden) { panel.dispatchEvent(new CustomEvent('pick', { bubbles: true })); closed = panel; }
    const root = document.documentElement;
    root.classList.add('jump');   // open at full height at once, or the scroll lands short
    if (closed) closed.open = true;
    for (let d = to.closest('details'); d; d = d.parentElement.closest('details')) if (!d.open) { d.open = true; closed = d; }
    if (closed || moved) to.scrollIntoView();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('jump')));
  };
  window.addEventListener('hashchange', reveal);
  reveal();
  const all = [...document.querySelectorAll('details.deep, details.row')];
  let shut = [];
  window.addEventListener('beforeprint', () => { shut = all.filter(d => !d.open); shut.forEach(d => { d.open = true; }); });
  window.addEventListener('afterprint', () => shut.forEach(d => { d.open = false; }));
})();
