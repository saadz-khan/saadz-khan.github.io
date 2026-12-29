/* walk.js: step-by-step pictures. Plays through once when scrolled into view, then stops on the most useful step.
   Any step can be picked at any time, which ends the playing; the last button pauses or plays again.
   With reduced motion nothing plays by itself. Without this script the finished picture and every sentence show. */
(() => {
  'use strict';
  const DWELL = 4200, still = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('[data-walk]').forEach(fig => {
    const stage = fig.querySelector('.w-stage'), list = fig.querySelector('.w-steps'), items = [...list.children];
    const rest = Number(fig.dataset.rest);
    let timer = 0, at = rest;
    const play = document.createElement('button');
    play.type = 'button'; play.className = 'w-play';

    const show = n => {
      at = n; stage.dataset.step = n;
      items.forEach((li, i) => {
        li.classList.toggle('on', i + 1 === n);
        li.firstElementChild.toggleAttribute('aria-current', i + 1 === n);
        if (i + 1 === n) li.firstElementChild.setAttribute('aria-current', 'step');
      });
    };
    const stop = () => {
      clearTimeout(timer); timer = 0;
      fig.classList.remove('playing');
      play.setAttribute('aria-label', 'Play the steps');
    };
    const next = () => {
      timer = setTimeout(() => {
        if (at < items.length) { show(at + 1); next(); } else { stop(); show(rest); }
      }, DWELL);
    };
    const start = () => {
      show(1); fig.classList.add('playing');
      play.setAttribute('aria-label', 'Pause');
      next();
    };
    items.forEach((li, i) => li.firstElementChild.addEventListener('click', () => { stop(); show(i + 1); }));
    play.addEventListener('click', () => (timer ? stop() : start()));
    fig.append(play);
    fig.classList.add('ready');
    stop(); show(rest);
    if (still.matches) return;
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { io.disconnect(); if (!timer && at === rest) start(); }
    }, { threshold: 0.6 });
    io.observe(fig);
  });
})();
