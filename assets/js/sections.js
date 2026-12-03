/* SceneWright project page: sections. Static except two things: picking a scene in Scenes, and ground truth vs submission. */
(function () {
  'use strict';
  const SW = window.SW, D = window.SW_DATA;
  const { $, $$, h, s } = SW;
  const MODEL = Object.fromEntries(D.models.map(m => [m.key, m]));
  const DPR = window.devicePixelRatio || 1;
  /* scene types: name, one line, and the scene shown large at first (the bottom-left thumbnail, scene 001, for every type) */
  const TYPES = [
    { t: 'S1', name: 'Straight street', first: 1, desc: 'A straight street, lined by buildings on both sides.' },
    { t: 'S2', name: 'L-shaped corner', first: 1, desc: 'Two streets meet at a right angle around a corner building.' },
    { t: 'S3', name: 'Crossroads', first: 1, desc: 'Two streets cross, with a corner building in each quadrant.' },
    { t: 'S4', name: 'Organic scene', first: 1, desc: 'Curved streets, oblique junctions, squares, and waterfronts, with buildings not aligned to a common grid.' },
    { t: 'S5', name: 'Natural scene', first: 1, desc: '' },   // no line for S5 (2026-12-02); its row keeps its height so the grid does not jump
  ];
  const TYPE_NAME = Object.fromEntries(TYPES.map(x => [x.t, x.name]));

  /* ================================================================ top bar: underline the section in view */
  function initNav() {
    const links = $$('.topbar-links a'), bar = $('.topbar'), strip = $('.topbar-links');
    const secs = $$('main > section[data-nav]');
    let active = null;
    const update = () => {
      const probe = bar.offsetHeight + window.innerHeight * 0.25;
      let key = null;
      for (const sec of secs) { const r = sec.getBoundingClientRect(); if (r.top <= probe && r.bottom > probe) key = sec.dataset.nav; }
      if (key === active) return;
      active = key;
      links.forEach(a => { const on = a.dataset.nav === key; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      const a = links.find(l => l.dataset.nav === key);   // on a narrow screen, keep the current link in the strip's view
      if (a && strip.scrollWidth > strip.clientWidth) {
        if (a.offsetLeft < strip.scrollLeft || a.offsetLeft + a.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = a.offsetLeft - 12;
      }
    };
    let raf = 0;
    window.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ================================================================ film: plays on request, with sound */
  function initFilm() {
    const player = $('.film-player'), video = $('.film-video', player), play = $('.film-play', player);
    const big = window.innerWidth >= 1280 && DPR >= 1.5;
    video.poster = window.innerWidth * DPR < 1200 ? video.dataset.posterSm : video.dataset.posterLg;
    play.addEventListener('click', () => {
      if (!video.getAttribute('src')) video.src = big ? video.dataset.srcLg : video.dataset.srcSm;
      video.controls = true;
      player.classList.add('has-started');
      const p = video.play(); if (p && p.catch) p.catch(() => {});
      video.focus({ preventScroll: true });
    });
    video.addEventListener('play', () => player.classList.add('is-playing'));
  }

  /* ================================================================ scenes: one L-shaped group per type */
  function initScenes() {
    const root = $('[data-type-groups]');
    const id = (t, n) => `${t}_${String(n).padStart(3, '0')}`;
    const full = sid => `assets/img/gallery/oblique/${sid}.webp`;
    const thumb = sid => `assets/img/gallery/oblique/thumb/${sid}.webp`;
    // one group per type, shown one at a time by the S1-S5 selector; the scene ids stay for screen readers only
    const groups = TYPES.map((T, gi) => {
      const alt = sid => `${sid}, a ${T.name.toLowerCase()} scene, high oblique view.`;
      const first = id(T.t, T.first);
      const big = h('img', { src: full(first), alt: alt(first), width: 640, height: 608, decoding: 'async', loading: gi ? 'lazy' : null });
      const thumbs = [];
      for (let n = 1; n <= 10; n++) {
        const sid = id(T.t, n);
        const b = h('button', { class: 'lthumb', type: 'button', 'aria-pressed': String(n === T.first), 'aria-label': `Show ${sid} large` },
          h('img', { src: thumb(sid), alt: '', width: 280, height: 266, loading: 'lazy', decoding: 'async' }));
        b.addEventListener('click', () => {
          big.src = full(sid); big.alt = alt(sid);
          thumbs.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        });
        thumbs.push(b);
      }
      return h('section', { class: 'type-group', 'data-type': T.t, 'aria-label': `${T.t} ${T.name}`, hidden: gi > 0 },
        h('div', { class: 'lgrid' }, h('figure', { class: 'lgrid-main' }, big), ...thumbs));
    });
    root.append(...groups);
    SW.radios($('[data-control="scene-type"]'), v => {
      for (const g of groups) {
        const on = g.dataset.type === v;
        g.hidden = !on;
        if (on) { g.classList.remove('is-in'); void g.offsetWidth; g.classList.add('is-in'); }   // fade the new group in
      }
    });
  }

  /* ================================================================ camera map (static drawing on the map view) */
  function makeRig(svg, mapSrc) {
    const R = D.rig, E = 152, k = 1000 / (2 * E);
    const cx0 = (R.extent[0] + R.extent[1]) / 2, cy0 = (R.extent[2] + R.extent[3]) / 2;
    const X = x => (x - cx0 + E) * k, Y = y => (cy0 - y + E) * k;
    const mx = X(R.extent[0]), my = Y(R.extent[3]), mw = (R.extent[1] - R.extent[0]) * k, mh = (R.extent[3] - R.extent[2]) * k;
    svg.setAttribute('viewBox', '0 0 1000 1000');
    const layer = s('g'), camsG = s('g'), scaleG = s('g');
    svg.replaceChildren(s('image', { href: mapSrc, x: mx, y: my, width: mw, height: mh, preserveAspectRatio: 'none' }),
      s('rect', { class: 'map-frame', x: mx, y: my, width: mw, height: mh, rx: 6 }), layer, camsG, scaleG);
    let cams = [], kindOf = () => '', u = 1;
    // one screen pixel in viewBox units; the square drawing is fitted (meet) into its box, which may be 4:3
    // markers keep their screen size on a large map and shrink (to 62 % at most) on a small one, so a small map stays readable
    const unit = () => { const sz = Math.min(svg.clientWidth, svg.clientHeight || svg.clientWidth); return sz ? (1000 / sz) * SW.clamp(sz / 380, 0.62, 1) : 2; };
    const drawCams = () => {
      camsG.replaceChildren();
      const groups = {};
      for (const c of cams) {
        let dx = c.x - cx0, dy = c.y - cy0;
        const limM = E - (16 * u) / k, m = Math.max(Math.abs(dx), Math.abs(dy));   // cameras beyond the canvas sit on its edge
        if (m > limM) { dx *= limM / m; dy *= limM / m; }
        const px = X(cx0 + dx), py = Y(cy0 + dy);
        let mark;
        if (c.kind === 'top') {   // view 1 looks straight down: a dashed ring instead of a view cone
          mark = s('circle', { class: 'cam-ring', cx: px, cy: py, r: 15 * u, 'stroke-width': 1.4 * u, 'stroke-dasharray': `${3 * u} ${2.5 * u}` });
        } else {
          const len = (c.kind === 'oblique' ? 40 : 33) * u, hf = (c.hfov / 2) * Math.PI / 180, yaw = c.yaw * Math.PI / 180;
          const p1 = [px + len * Math.cos(yaw - hf), py - len * Math.sin(yaw - hf)], p2 = [px + len * Math.cos(yaw + hf), py - len * Math.sin(yaw + hf)];
          mark = s('path', { class: 'cam-cone', d: `M ${px} ${py} L ${p1[0]} ${p1[1]} A ${len} ${len} 0 0 0 ${p2[0]} ${p2[1]} Z`, 'stroke-width': u });
        }
        const g = s('g', { class: 'cam ' + kindOf(c), 'data-label': c.label }, mark,
          s('circle', { class: 'cam-dot', cx: px, cy: py, r: 8.5 * u, 'stroke-width': 1.6 * u }),
          s('text', { class: 'cam-label', x: px, y: py + 0.5 * u, 'font-size': 10 * u }, c.label));
        camsG.append(g);
        groups[c.label] = g;
      }
      if (api.onDraw) api.onDraw(groups);   // the markers are rebuilt on every resize: let the caller re-attach its handlers
    };
    const drawScale = () => {
      scaleG.replaceChildren(s('line', { class: 'scale-line', x1: mx + 10 * u, x2: mx + 10 * u + 50 * k, y1: my + mh + 16 * u, y2: my + mh + 16 * u, 'stroke-width': 2 * u }),
        s('text', { class: 'scale-text', x: mx + 16 * u + 50 * k, y: my + mh + 20 * u, 'font-size': 12 * u }, '50 m'));
    };
    const api = {
      X, Y, layer, onScale: null, onDraw: null, unit: () => u,
      cams(list, kinds) { cams = list; kindOf = kinds; redraw(); },
    };
    const redraw = () => { u = unit(); drawScale(); drawCams(); if (api.onScale) api.onScale(u); };
    if ('ResizeObserver' in window) new ResizeObserver(() => redraw()).observe(svg);
    redraw();
    return api;
  }
  // the map view on a transparent ground (re-rendered for the page; the agents receive it on the gray ground)
  const mapFor = svg => (svg.clientWidth * DPR > 900 ? 'assets/img/tasks/S3_006_view1-cut-1600.webp' : 'assets/img/tasks/S3_006_view1-cut-640.webp');

  /* ================================================================ two tasks, side by side */
  function initTasks() {
    const sec = $('#tasks'), R = D.rig;
    // T1: the cameras of views 1-9 on the map (left; view 1 looks straight down from above the site centre) and the selected
    // view, large (right). Views 1-9 take turns every 3 s while the section is on screen; a selection (1-9) holds for 10 s,
    // then the round goes on from it. The selected camera is blue.
    const svg1 = $('[data-rig="t1"]', sec);
    const rig1 = makeRig(svg1, mapFor(svg1));
    const v1 = { label: '1', kind: 'top', x: R.extent ? (R.extent[0] + R.extent[1]) / 2 : 0, y: R.extent ? (R.extent[2] + R.extent[3]) / 2 : 0 };
    const CAP = { 1: 'View 1, map view', 2: 'View 2, high oblique', 3: 'View 3, high oblique', 4: 'View 4, high oblique', 5: 'View 5, high oblique',
      6: 'View 6, low', 7: 'View 7, low', 8: 'View 8, low', 9: 'View 9, low' };
    const LONG = i => (i === 1 ? 'View 1: map view of the whole site, from straight above.'
      : i <= 5 ? `View ${i}: high oblique view from a corner of the site.` : `View ${i}: low view along one arm of the crossroads.`);
    const big = i => `assets/img/tasks/S3_006_view${i}${i <= 5 ? '-cut' : ''}-1600.webp`;   // views 1-5 on a transparent ground
    const nextOf = i => (i >= 9 ? 1 : i + 1);   // the round: 1, 2, ..., 9, 1
    const stage = $('[data-t1-stage]', sec), layers = $$('.stage-img', stage), num = $('.stage-num', stage), cap1 = $('[data-t1-caption]', sec);
    let cur = 0, front = 0, ticket = 0, onScreen = false, timer = 0;
    let marks = {};
    const paint = () => { for (const [k, g] of Object.entries(marks)) { const on = +k === cur; g.classList.toggle('is-on', on); g.setAttribute('aria-pressed', String(on)); } };
    const step = () => { if (onScreen && !document.hidden) show(nextOf(cur)); schedule(3000); };
    const schedule = ms => { clearTimeout(timer); if (!SW.reduced) timer = setTimeout(step, ms); };
    rig1.onDraw = groups => {
      marks = groups;
      for (const [k, g] of Object.entries(groups)) {
        g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0'); g.setAttribute('aria-label', `Show ${CAP[k].toLowerCase()}`);
        const pick = () => { show(+k); schedule(10000); };   // hold the chosen view for 10 s
        g.addEventListener('click', pick);
        g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        g.addEventListener('pointerenter', () => { new Image().src = big(+k); });
      }
      paint();
    };
    rig1.cams([v1, ...R.t1], c => (c.kind === 'low' ? 'is-ring' : 'is-disk'));
    const show = async i => {
      if (i === cur) return;
      cur = i; const mine = ++ticket;
      paint();
      cap1.textContent = LONG(i);
      const next = layers[1 - front];
      next.src = big(i); next.alt = CAP[i];
      try { await next.decode(); } catch (e) { /* show it anyway */ }
      if (mine !== ticket) return;   // a later selection took over while this one loaded
      next.classList.add('is-on'); layers[front].classList.remove('is-on'); front = 1 - front;
      num.textContent = String(i); num.dataset.kind = i === 1 ? 'map' : i <= 5 ? 'oblique' : 'low'; num.hidden = false;
      new Image().src = big(nextOf(i));   // the next one in the round
    };
    show(1);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { onScreen = es.some(e => e.isIntersecting); }, { threshold: 0.25 }).observe(stage);
    else onScreen = true;
    schedule(3000);
    // T2: the drone's whole flight. While the video plays or is scrubbed, a dot follows the frame on screen:
    // the video shows every 10th frame of the flight at 20 fps, one path point per video frame.
    const svg2 = $('[data-rig="t2"]', sec);
    const rig2 = makeRig(svg2, mapFor(svg2));
    const P = R.flight.path, xy = p => `${rig2.X(p[0]).toFixed(1)},${rig2.Y(p[1]).toFixed(1)}`;
    const line = s('polyline', { class: 'flight', points: P.map(xy).join(' ') });
    const done = s('polyline', { class: 'flight-done', points: '' });
    const start = s('circle', { class: 'flight-start', cx: rig2.X(P[0][0]), cy: rig2.Y(P[0][1]) });
    const label = s('text', { class: 'flight-label', x: rig2.X(P[0][0]), y: rig2.Y(P[0][1]) }, 'start');
    const drone = s('circle', { class: 'drone-dot', visibility: 'hidden' });
    rig2.layer.append(line, done, start, label, drone);
    rig2.onScale = u => {
      line.setAttribute('stroke-width', 2.6 * u); done.setAttribute('stroke-width', 3.4 * u);
      start.setAttribute('r', 6.5 * u); start.setAttribute('stroke-width', 2 * u);
      label.setAttribute('font-size', 13 * u); label.setAttribute('stroke-width', 3 * u);
      label.setAttribute('dx', 13 * u); label.setAttribute('dy', 4 * u);
      drone.setAttribute('r', 7.5 * u); drone.setAttribute('stroke-width', 2.2 * u);
    };
    rig2.onScale(rig2.unit());
    const video = $('.survey-video', sec), fig2 = svg2.closest('.rig');
    let shown = -1, raf = 0;
    const setFrame = () => {
      const i = SW.clamp(Math.floor(video.currentTime * 20), 0, P.length - 1);
      if (i === shown) return;
      shown = i;
      done.setAttribute('points', P.slice(0, i + 1).map(xy).join(' '));
      drone.setAttribute('cx', rig2.X(P[i][0])); drone.setAttribute('cy', rig2.Y(P[i][1]));
      drone.setAttribute('visibility', 'visible');
      fig2.classList.add('is-flying');
    };
    const loop = () => { setFrame(); if (!video.paused && !video.ended) raf = requestAnimationFrame(loop); };
    video.addEventListener('play', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); });
    ['timeupdate', 'seeked', 'loadeddata'].forEach(ev => video.addEventListener(ev, setFrame));
  }

  /* ================================================================ four scores: each with its ground truth vs submission */
  function initScores() {
    const sec = $('#scores');
    // as under E3's map, the legends sit under the figures, where they cover nothing: which side is which, then the classes
    const sides = () => h('div', { class: 'score-legend is-below' }, h('span', null, h('i', { class: 'side-a' }), 'Ground truth'), h('span', null, h('i', { class: 'side-b' }), 'Submission'));
    const classes = () => h('div', { class: 'score-legend is-below' },
      h('span', null, h('i', { style: { background: '#c0bbae' } }), 'Ground'), h('span', null, h('i', { style: { background: '#52607d' } }), 'Building'), h('span', null, h('i', { style: { background: '#3d9a4c' } }), 'Object'));
    const build = () => {
      $('[data-score="e1"]', sec).append(SW.fit(1500 / 1289, SW.compare({ a: 'assets/img/eval/top-reference.webp', b: 'assets/img/eval/top-submission.webp', altA: 'Ground truth: visible surface from the top, colored by class', altB: 'A submission: visible surface from the top' })));
      $('[data-score="e1"]', sec).after(sides(), classes());
      $('[data-score="e2"]', sec).append(SW.fit(1700 / 1118, SW.compare({ a: 'assets/img/eval/oblique-reference.webp', b: 'assets/img/eval/oblique-submission.webp', altA: 'Ground truth: oblique view of the visible surface', altB: 'A submission: the same view of its visible surface' })));
      $('[data-score="e2"]', sec).after(sides(), classes());
      // E3: the paper's own picture of geometric error (Figure 1): where the submitted surface is missing, extra or matched
      $('[data-score="e3"]', sec).append(h('img', { class: 'score-img', src: 'assets/img/eval/e3-errors.webp', width: 463, height: 181, loading: 'lazy', decoding: 'async',
        alt: 'A submitted scene colored by its geometric error: blue where its surface is missing, red where it is extra, gray where it matches the ground truth.' }));
      $('[data-score="e3"]', sec).after(h('div', { class: 'score-legend is-below' },
        h('span', null, h('i', { style: { background: '#3c7cd7' } }), 'Missing'), h('span', null, h('i', { style: { background: '#d1485b' } }), 'Extra'),
        h('span', null, h('i', { style: { background: '#bfbfbf' } }), 'Matched')));
      $('[data-score="e4"]', sec).append(SW.fit(768 / 576, SW.compare({ a: 'assets/img/eval/render-nv2-reference.webp', b: 'assets/img/eval/render-nv2-submission.webp', altA: 'Ground truth rendered from an eye-level evaluation camera', altB: 'A submission rendered from the same camera' })));
      $('[data-score="e4"]', sec).after(sides());
    };
    SW.onVisible(sec, build, '600px');
    // the brace under the four cards that gathers them into Overall J: drawn to the measured width so its curls keep their shape
    const brace = $('.score-brace', sec), bsvg = $('.brace-svg', sec);
    SW.responsive(brace, W => {
      const Hh = 30, r = Math.min(14, W / 8), mid = W / 2, y = Hh / 2;
      bsvg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      bsvg.replaceChildren(s('path', { d: `M 1 1 Q 1 ${y} ${1 + r} ${y} L ${mid - r} ${y} Q ${mid} ${y} ${mid} ${Hh - 1} Q ${mid} ${y} ${mid + r} ${y} L ${W - 1 - r} ${y} Q ${W - 1} ${y} ${W - 1} 1` }));
    });
  }

  /* ================================================================ what the agents built: T1 · by images, vendor CLI */
  function initResults() {
    // 12-02: the ground truth and each submission (T1, vendor CLI) as a 20 s orbit, the same camera path for all, ordered by Overall.
    // The small loops load and play only while on screen (posters otherwise, and always under reduced motion); a click opens the large one.
    const sec = $('#results'), grid = $('.subs-grid', sec);
    const cfgs = D.configs.filter(c => c.harness === 'vendor').sort((a, b) => b.overall - a.overall || b.overall4 - a.overall4);
    const V = (type, key, size) => `assets/video/gallery/${type}-${key}-${size}.mp4`, P = (type, key) => `assets/video/gallery/${type}-${key}.webp`;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = !still && 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
      const v = e.target;
      if (e.isIntersecting) { if (!v.getAttribute('src')) v.src = v.dataset.src; v.play().catch(() => {}); } else if (!v.paused) v.pause();
    }), { rootMargin: '150px' }) : null;
    const clip = (type, key) => {
      const v = h('video', { class: 's-vid', poster: P(type, key), muted: true, loop: true, playsinline: true, preload: 'none', 'aria-hidden': 'true', 'data-src': V(type, key, 'sm') });
      v.muted = true; if (io) io.observe(v);
      return v;
    };
    const render = type => {
      if (io) $$('.s-vid', grid).forEach(v => { io.unobserve(v); v.pause(); v.removeAttribute('src'); v.load(); });
      const scene = `${type} ${TYPE_NAME[type]}`, orbit = '20 s orbit, the same for every model.';
      const all = [{ key: 'gt', name: 'Ground truth', meta: [scene] },
        ...cfgs.map(c => ({ key: c.model, name: MODEL[c.model].name, meta: [c.harnessName], c }))];
      const items = all.map(a => ({ ar: 4 / 3, maxW: 960, video: V(type, a.key, 'lg'), poster: P(type, a.key),
        caption: a.c ? `${scene} · T1 · by images · ${a.name}, ${a.c.harnessName} · ${orbit}` : `${scene} · ground truth · ${orbit}` }));
      grid.replaceChildren(...all.map((a, i) => {
        const b = h('button', { class: 's-tile' + (a.c ? '' : ' is-gt'), type: 'button',
            'aria-label': a.c ? `Play the orbit of the submission of ${a.name} under ${a.c.harnessName}, larger` : 'Play the orbit of the ground truth, larger' },
          h('div', { class: 's-img' }, clip(type, a.key)),
          h('div', { class: 's-cap' }, h('span', { class: 's-name' }, a.name), h('span', { class: 's-meta' }, ...a.meta.map(m => h('span', null, m)))));
        b.addEventListener('click', () => SW.lightbox.open(items, i, b));
        return b;
      }));
    };
    SW.radios($('[data-control="subs-type"]', sec), render);
    render('S1');
  }

  /* ================================================================ findings: six static charts */
  function initFindings() {
    for (const el of $$('#findings [data-chart]')) SW.onVisible(el, () => SW.charts[el.dataset.chart](el), '600px');
    SW.onVisible($('[data-skill-bars]'), () => SW.charts.skillBars($('[data-skill-bars]')), '600px');
    SW.onVisible($('[data-skill-curves]'), () => SW.charts.skillCurves($('[data-skill-curves]')), '600px');
  }

  /* ================================================================ findings: one at a time;
     the arrow buttons, the dots, the arrow keys and a swipe switch them, and both ends wrap around. Hidden findings stay
     laid out (absolutely, at full width), so their charts are drawn at the right width. Without JS the six simply stack. */
  function initFindingCarousel() {
    const items = $$('#findings .finding'), n = items.length;
    if (n < 2) return;
    let cur = 0;
    const go = i => {
      cur = (i + n) % n;
      items.forEach((el, k) => { const on = k === cur; el.classList.toggle('is-active', on); el.inert = !on; el.setAttribute('aria-hidden', on ? 'false' : 'true'); });
      dots.forEach((d, k) => d.setAttribute('aria-current', k === cur ? 'true' : 'false'));
    };
    const btn = (cls, icon, label, step) => h('button', { class: 'fc-btn ' + cls, type: 'button', 'aria-label': label, onclick: () => go(cur + step) }, SW.icon(icon));
    const dots = items.map((_, i) => h('button', { class: 'fc-dot', type: 'button', 'aria-label': `Finding ${i + 1} of ${n}`, onclick: () => go(i) }));
    const track = h('div', { class: 'fc-track' });
    const box = h('div', { class: 'fc', role: 'region', 'aria-roledescription': 'carousel', 'aria-label': 'Findings' });
    items[0].before(box);
    track.append(...items);
    box.append(h('div', { class: 'fc-ctl' }, btn('fc-prev', 'i-left', 'Previous finding', -1), h('div', { class: 'fc-dots' }, ...dots), btn('fc-next', 'i-right', 'Next finding', 1)), track);
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(cur + (e.key === 'ArrowRight' ? 1 : -1)); }
    });
    let x0 = null, y0 = 0;   // swipe (touch and pen); vertical drags still scroll the page (touch-action: pan-y)
    track.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { x0 = e.clientX; y0 = e.clientY; } });
    track.addEventListener('pointerup', e => {
      if (x0 == null) return;
      const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(cur + (dx < 0 ? 1 : -1));
    });
    track.addEventListener('pointercancel', () => { x0 = null; });
    go(0);
  }

  /* ================================================================ skills */
  function initSkills() {
    // the section's four parts take turns every 8 s while it is on screen (paused under the pointer or keyboard focus);
    // a part picked from the tabs holds for 10 s, then the round goes on from it
    const tabs = $$('[data-sk-tabs] button'), stage = $('[data-sk-stage]'), slides = $$('.sk-slide', stage);
    let cur = -1, timer = 0, onScreen = false, held = false;
    const go = i => {
      cur = i;
      tabs.forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
      slides.forEach((sl, k) => { const on = k === i; sl.classList.toggle('is-on', on); sl.inert = !on; sl.setAttribute('aria-hidden', String(!on)); });
    };
    const schedule = ms => { clearTimeout(timer); if (!SW.reduced) timer = setTimeout(step, ms); };
    const step = () => { if (onScreen && !held && !document.hidden) go((cur + 1) % slides.length); schedule(8000); };
    tabs.forEach((b, k) => {
      b.addEventListener('click', () => { go(k); schedule(10000); });
      b.addEventListener('keydown', e => {
        const j = e.key === 'ArrowRight' ? (k + 1) % tabs.length : e.key === 'ArrowLeft' ? (k - 1 + tabs.length) % tabs.length : null;
        if (j != null) { e.preventDefault(); go(j); tabs[j].focus(); schedule(10000); }
      });
    });
    stage.addEventListener('pointerenter', () => { held = true; }); stage.addEventListener('pointerleave', () => { held = false; });
    stage.addEventListener('focusin', () => { held = true; }); stage.addEventListener('focusout', () => { held = false; });
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { onScreen = es.some(e => e.isIntersecting); }, { threshold: 0.3 }).observe(stage);
    else onScreen = true;
    go(0);
    schedule(8000);
    SW.charts.behaviorTable($('[data-behaviors]'));
  }

  /* ================================================================ citation */
  function initCite() {
    const btn = $('.citation-copy'), status = $('.citation-status'), code = $('#citation-text');
    let timer = 0;
    btn.addEventListener('click', async () => {
      const text = code.textContent;
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
        const r = document.createRange(); r.selectNodeContents(code);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
        sel.removeAllRanges();
      }
      // on success the button says so; the message is only for screen readers. A failure stays visible: then the reader copies by hand
      status.textContent = ok ? 'Copied to the clipboard.' : 'Select the text above to copy it.';
      status.classList.toggle('sr-only', ok);
      btn.replaceChildren(SW.icon(ok ? 'i-check' : 'i-copy'), h('span', null, ok ? 'Copied' : 'Copy'));
      clearTimeout(timer);
      timer = setTimeout(() => { btn.replaceChildren(SW.icon('i-copy'), h('span', null, 'Copy')); status.textContent = ''; }, 2400);
    });
  }

  function init() {
    const run = (name, fn) => { try { fn(); } catch (e) { console.error('[SceneWright] ' + name, e); } };
    run('links', SW.applyLinks);
    run('nav', initNav);
    run('leaderboard', () => SW.charts.leaderboard($('#leaderboard')));
    run('film', initFilm);
    run('scenes', initScenes);
    run('tasks', initTasks);
    run('scores', initScores);
    run('results', initResults);
    run('skills', initSkills);
    run('cite', initCite);
    run('findings-carousel', initFindingCarousel);
    // charts measure their labels, so draw them once the serif has loaded
    const charts = () => run('findings', initFindings);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(charts); else charts();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
