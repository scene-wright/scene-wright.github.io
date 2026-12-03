/* SceneWright project page: shared helpers (DOM, compare slider, lightbox, one tab control, visibility). No motion. */
(function () {
  'use strict';
  const SW = (window.SW = window.SW || {});
  const doc = document;

  SW.$ = (sel, root = doc) => root.querySelector(sel);
  SW.$$ = (sel, root = doc) => Array.from(root.querySelectorAll(sel));
  SW.clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const setStyle = (el, v) => {
    for (const [p, val] of Object.entries(v)) {
      if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val;
    }
  };
  /* h('div', {class: 'x', onclick: fn, style: {'--w': .5}}, 'text', child): strings become text nodes. */
  SW.h = function h(tag, attrs, ...kids) {
    const el = doc.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') setStyle(el, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : doc.createTextNode(String(kid)));
    return el;
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  SW.s = function s(tag, attrs, ...kids) {
    const el = doc.createElementNS(SVGNS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : doc.createTextNode(String(kid)));
    return el;
  };
  SW.icon = (id, cls) => SW.s('svg', { class: cls || null, 'aria-hidden': 'true' }, SW.s('use', { href: '#' + id }));
  SW.fmt = (v, d = 3) => (v == null || Number.isNaN(v) ? '' : Number(v).toFixed(d));

  /* E1, Ē1, E_m, J as DOM: italic letter, roman subscript, overbar for means over T1 and T2. */
  SW.mathLabel = function (base, sub, bar) {
    return SW.h('span', { class: 'mlabel' }, SW.h('var', null, bar ? base + '̄' : base), sub ? SW.h('sub', null, sub) : null);
  };

  /* -------------------------------------------------- compare slider: ground truth (left) vs submission (right) */
  SW.compare = function (opts) {
    const { a, b, labelA = 'Ground truth', labelB = 'Submission', start = 50, altA = '', altB = '', lazy = true } = opts;
    const root = SW.h('div', { class: 'compare', style: { '--pos': start + '%' } });
    const handle = SW.h('button', { class: 'cmp-handle', type: 'button', role: 'slider', 'aria-label': `Divider between ${labelA} (left) and ${labelB} (right)`, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': start });
    handle.append(SW.s('svg', { viewBox: '0 0 18 18', 'aria-hidden': 'true' },
      SW.s('path', { d: 'M7 4.5 2.5 9 7 13.5M11 4.5 15.5 9 11 13.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
    root.append(
      SW.h('img', { class: 'cmp-a', src: a, alt: altA, decoding: 'async', draggable: 'false', loading: lazy ? 'lazy' : null }),
      SW.h('img', { class: 'cmp-b', src: b, alt: altB, decoding: 'async', draggable: 'false', loading: lazy ? 'lazy' : null }),
      SW.h('span', { class: 'cmp-line', 'aria-hidden': 'true' }), handle,
      SW.h('span', { class: 'cmp-tag a' }, labelA), SW.h('span', { class: 'cmp-tag b' }, labelB));
    let pos = start, dragging = false;
    const set = p => { pos = SW.clamp(p, 0, 100); root.style.setProperty('--pos', pos + '%'); handle.setAttribute('aria-valuenow', Math.round(pos)); };
    const fromEvent = e => { const r = root.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
    root.addEventListener('pointerdown', e => { dragging = true; root.setPointerCapture(e.pointerId); fromEvent(e); });
    root.addEventListener('pointermove', e => { if (dragging) fromEvent(e); });
    const stop = () => { dragging = false; };
    root.addEventListener('pointerup', stop); root.addEventListener('pointercancel', stop);
    handle.addEventListener('keydown', e => {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { set(pos - step); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { set(pos + step); e.preventDefault(); }
      else if (e.key === 'Home') { set(0); e.preventDefault(); }
      else if (e.key === 'End') { set(100); e.preventDefault(); }
    });
    return root;
  };
  /* A box that keeps an aspect ratio and fits its container (container query units). */
  SW.fit = (ar, ...kids) => SW.h('div', { class: 'fit', style: { '--ar': ar } }, ...kids);

  /* -------------------------------------------------- lightbox: a submission against the ground truth */
  const lb = { items: [], i: 0, ret: null, x0: null };
  SW.lightbox = {
    open(items, i, opener) {
      const box = SW.$('.lightbox');
      lb.items = items; lb.i = i; lb.ret = opener || doc.activeElement;
      box.hidden = false;
      doc.body.classList.add('is-locked');
      this.render();
      SW.$('.lightbox-close', box).focus();
    },
    render() {
      const box = SW.$('.lightbox');
      const it = lb.items[lb.i];
      const body = SW.$('.lightbox-body', box);
      if (it.compare) {
        const f = SW.fit(it.ar || 4 / 3, SW.compare(Object.assign({ lazy: false }, it.compare)));
        if (it.maxW) f.style.setProperty('--mw', it.maxW + 'px');
        body.replaceChildren(f);
      } else if (it.video) {   // a looping clip (the results gallery's orbits)
        const v = SW.h('video', { src: it.video, poster: it.poster || null, muted: true, loop: true, playsinline: true, autoplay: true, controls: true });
        v.muted = true; body.replaceChildren(v); v.play().catch(() => {});
      } else body.replaceChildren(SW.h('img', { src: it.src, alt: it.alt || '', style: it.maxW ? { maxWidth: `min(100%, ${it.maxW}px)` } : null }));
      SW.$('.lightbox-caption', box).textContent = it.caption || '';
      const many = lb.items.length > 1;
      SW.$$('.lightbox-nav', box).forEach(b => { b.hidden = !many; });
      this.fit();
    },
    // Shrink the viewer to its content, so the caption sits right under the image instead of at the screen's foot.
    fit() {
      const box = SW.$('.lightbox'), body = SW.$('.lightbox-body', box), it = lb.items[lb.i];
      if (box.hidden || !it) return;
      if (matchMedia('(max-width: 680px)').matches) { body.style.height = ''; return; }
      const cap = SW.$('.lightbox-caption', box);
      const maxH = Math.min(innerHeight * 0.92, 1000) - 24 - 12 - cap.offsetHeight, availW = body.clientWidth;
      const ar = it.ar || 4 / 3;
      const h = Math.min(maxH, Math.min(availW, it.maxW || Infinity) / ar);
      body.style.height = Math.max(120, Math.round(h)) + 'px';
    },
    step(d) { lb.i = (lb.i + d + lb.items.length) % lb.items.length; this.render(); },
    close() {
      const box = SW.$('.lightbox');
      box.hidden = true;
      doc.body.classList.remove('is-locked');
      SW.$('.lightbox-body', box).replaceChildren();
      if (lb.ret && lb.ret.focus) lb.ret.focus({ preventScroll: true });
    },
  };
  doc.addEventListener('click', e => {
    const box = SW.$('.lightbox');
    if (!box || box.hidden) return;
    if (e.target.closest('[data-close]')) SW.lightbox.close();
    const nav = e.target.closest('.lightbox-nav');
    if (nav) SW.lightbox.step(+nav.dataset.step);
  });
  doc.addEventListener('keydown', e => {
    const box = SW.$('.lightbox');
    if (!box || box.hidden) return;
    if (e.key === 'Escape') SW.lightbox.close();
    else if (e.key === 'ArrowRight' && !e.target.closest('.compare')) SW.lightbox.step(1);
    else if (e.key === 'ArrowLeft' && !e.target.closest('.compare')) SW.lightbox.step(-1);
    else if (e.key === 'Tab') {
      const f = SW.$$('button:not([hidden]), [href], [tabindex]:not([tabindex="-1"])', box).filter(x => x.offsetParent);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && doc.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && doc.activeElement === last) { first.focus(); e.preventDefault(); }
    }
  });
  window.addEventListener('resize', () => SW.lightbox.fit());
  doc.addEventListener('touchstart', e => { if (!SW.$('.lightbox').hidden && !e.target.closest('.compare')) lb.x0 = e.touches[0].clientX; }, { passive: true });
  doc.addEventListener('touchend', e => {
    if (lb.x0 == null || SW.$('.lightbox').hidden) return;
    const dx = e.changedTouches[0].clientX - lb.x0; lb.x0 = null;
    if (Math.abs(dx) > 50 && lb.items.length > 1) SW.lightbox.step(dx < 0 ? 1 : -1);
  }, { passive: true });

  /* -------------------------------------------------- one radio group (the page has a single switch) */
  SW.radios = function (root, onChange) {
    const btns = SW.$$('button', root);
    const select = (btn, focus) => {
      btns.forEach(b => { const on = b === btn; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      if (focus) btn.focus();
      onChange(btn.dataset.value, btn);
    };
    btns.forEach(b => {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      b.addEventListener('click', () => select(b));
      b.addEventListener('keydown', e => {
        const i = btns.indexOf(b);
        let j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % btns.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + btns.length) % btns.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = btns.length - 1;
        if (j != null) { e.preventDefault(); select(btns[j], true); }
      });
    });
  };

  /* -------------------------------------------------- visibility: build heavy parts only near the viewport */
  SW.onVisible = function (el, cb, margin = '400px') {
    if (!('IntersectionObserver' in window)) { cb(); return; }
    const io = new IntersectionObserver(entries => {
      if (entries.some(en => en.isIntersecting)) { io.disconnect(); cb(); }
    }, { rootMargin: margin });
    io.observe(el);
  };

  /* Render a chart at its real content width (text stays at its true size). */
  SW.responsive = function (el, render) {
    let w = 0, raf = 0;
    const inner = () => { const cs = getComputedStyle(el); return Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); };
    const run = () => { const nw = inner(); if (nw > 0 && nw !== w) { w = nw; render(nw); } };
    const onResize = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); };
    if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(el); else window.addEventListener('resize', onResize);
    run();
  };

  /* Project links from window.SW_LINKS. A button whose link is empty shows as "coming soon" (not clickable);
     one marked data-optional stays hidden instead. In-page links (#...) open in place, others in a new tab. */
  SW.applyLinks = function () {
    const L = window.SW_LINKS || {};
    SW.$$('[data-link]').forEach(a => {
      const url = (L[a.dataset.link] || '').trim();
      a.classList.remove('is-soon'); a.removeAttribute('aria-disabled'); a.removeAttribute('title');
      if (url) {
        a.href = url; a.hidden = false;
        if (!url.startsWith('#')) { a.target = '_blank'; a.rel = 'noopener'; }
      } else if (a.hasAttribute('data-optional')) {
        a.hidden = true;
      } else {
        a.removeAttribute('href'); a.hidden = false;
        a.classList.add('is-soon'); a.setAttribute('aria-disabled', 'true'); a.title = 'Coming soon';
      }
    });
  };
})();
