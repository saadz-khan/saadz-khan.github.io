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
