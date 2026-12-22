/* receipts.js: each headline number opens how it was measured and what it doesn't show.
   Without this script every receipt is simply visible, one after another. */
(() => {
  'use strict';
  const root = document.getElementById('receipts');
  if (!root) return;
  const btns = Array.from(root.querySelectorAll('button.num'));
  const panel = b => document.getElementById(b.getAttribute('aria-controls'));
  const show = (b, open) => {
    btns.forEach(x => {
      const on = x === b && open;
      x.setAttribute('aria-expanded', String(on));
      panel(x).hidden = !on;
    });
  };
  btns.forEach(b => b.addEventListener('click', () => show(b, b.getAttribute('aria-expanded') !== 'true')));
  root.classList.add('ready');
  show(btns[0], true);
})();
