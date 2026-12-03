/* SceneWright project page: leaderboard table and static charts. All values come from window.SW_DATA (tools/build_data.py). */
(function () {
  'use strict';
  const SW = window.SW, D = window.SW_DATA;
  const { h, s, fmt } = SW;
  const C = (SW.charts = {});
  const MODEL = Object.fromEntries(D.models.map(m => [m.key, m]));
  const lin = (d0, d1, r0, r1) => v => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
  const logs = (d0, d1, r0, r1) => v => r0 + ((Math.log10(v) - Math.log10(d0)) / (Math.log10(d1) - Math.log10(d0))) * (r1 - r0);
  const SCORE = { e1: 'Layout', e2: 'Semantic composition', e3: 'Geometric fidelity', e4: 'Visual fidelity' };
  const SHORT = { e1: 'Layout', e2: 'Composition', e3: 'Geometry', e4: 'Visual' };
  const FONT = '13px "SW Serif", Georgia, serif';

  /* ---------------------------------------------------------------- shared chart pieces */
  function xAxis(g, x, ticks, y0, y1, label, fmtT = v => v) {
    for (const t of ticks) {
      g.append(s('line', { class: 'grid-h', x1: x(t), x2: x(t), y1: y0, y2: y1 }));
      g.append(s('text', { class: 'ax-label', x: x(t), y: y1 + 18, 'text-anchor': 'middle' }, fmtT(t)));
    }
    if (label) g.append(s('text', { class: 'ax-title', x: (x(ticks[0]) + x(ticks[ticks.length - 1])) / 2, y: y1 + 38, 'text-anchor': 'middle' }, label));
  }
  function yAxis(g, y, ticks, x0, x1, fmtT = v => v) {
    for (const t of ticks) {
      g.append(s('line', { class: 'grid-h', x1: x0, x2: x1, y1: y(t), y2: y(t) }));
      g.append(s('text', { class: 'ax-label', x: x0 - 8, y: y(t) + 4, 'text-anchor': 'end' }, fmtT(t)));
    }
  }
  const svgRoot = (w, hgt, label) => s('svg', { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, role: 'img', 'aria-label': label });
  /* svg text with an italic letter and a subscript, e.g. Ē1 */
  const mtext = (attrs, base, sub, bar, tail) => {
    const t = s('text', attrs);
    t.append(s('tspan', { 'font-style': 'italic', 'font-size': '1.1em' }, bar ? base + '̄' : base));
    if (sub) t.append(s('tspan', { 'font-size': '.72em', dy: '.3em' }, sub), s('tspan', { dy: '-.3em' }, ''));
    if (tail) t.append(s('tspan', null, tail));
    return t;
  };
  const legendHarness = (...extra) => h('div', { class: 'chart-legend' },
    h('span', null, h('i', { class: 'key vendor' }), 'Vendor CLI'), h('span', null, h('i', { class: 'key opencode' }), 'OpenCode'), ...extra);
  /* the chart card: title, plot, legend, caption */
  const frame = (el, title, legend, caption) => {
    const plot = h('div', { class: 'chart' });
    el.replaceChildren(h('p', { class: 'chart-title' }, ...[].concat(title)), plot, legend || '', caption ? h('p', { class: 'chart-cap' }, caption) : '');
    return plot;
  };

  /* ================================================================ leaderboard: one compact static table, shaded like Table 1 of the paper */
  C.leaderboard = function (root) {
    const table = SW.$('[data-lb]', root);
    const r3 = v => v.toFixed(3);
    const KEYS = ['e1', 'e2', 'e3', 'e4'], NAMES = ['Layout', 'Semantic', 'Geometry', 'Visual'];
    // the one switch: Overall (tiers, as in the paper) or one task (ranked by that task's score)
    const MODES = {
      overall: { score: c => c.overall, part: (c, k) => c.bar[k], bar: 'Overall', val: ['Overall ', 'J', null], group: 'Mean over T1 and T2', mean: true },
      t1: { score: c => c.t1.em, part: (c, k) => c.t1[k], bar: 'T1 · by images', val: ['T1 ', 'E', 'm'], group: 'T1 · by images', mean: false },
      t2: { score: c => c.t2.em, part: (c, k) => c.t2[k], bar: 'T2 · by video', val: ['T2 ', 'E', 'm'], group: 'T2 · by video', mean: false },
    };
    // the paper's heat color #3B7FB3, mixed with white from 4% (lowest in the column) to 46% (highest)
    const HEAT = [0x3b, 0x7f, 0xb3];
    const render = mode => {
      const M = MODES[mode];
      // header
      SW.$('[data-lb-h=bar]', table).replaceChildren(M.bar + ' ', h('span', { class: 'h-sub' }, '· shares of ', SW.mathLabel('E', '1', M.mean), '–', SW.mathLabel('E', '4', M.mean)));
      SW.$('[data-lb-h=val]', table).replaceChildren(h('span', { class: 'm-only' }, M.val[0]), SW.mathLabel(M.val[1], M.val[2]));
      SW.$('[data-lb-h=group]', table).textContent = M.group;
      SW.$$('[data-lb-h=e]', table).forEach((th, j) => th.replaceChildren(h('i', { class: 'sw s' + (j + 1) }), SW.mathLabel('E', String(j + 1), M.mean), h('small', null, NAMES[j])));
      // shading, best and second best, per column
      const COLS = { j: M.score }; KEYS.forEach(k => { COLS[k] = c => M.part(c, k); });
      const stat = {};
      for (const [k, f] of Object.entries(COLS)) {
        const vs = D.configs.map(f);
        const distinct = [...new Set(vs.map(r3))].sort((a, b) => b - a);
        stat[k] = { min: Math.min(...vs), max: Math.max(...vs), best: distinct[0], second: distinct[1] };
      }
      const shade = (k, v) => {
        const t = (4 + 42 * (v - stat[k].min) / (stat[k].max - stat[k].min)) / 100;
        return `rgb(${HEAT.map(c => Math.round(255 + (c - 255) * t)).join(', ')})`;
      };
      const num = (k, c, cls = '') => {
        const v = COLS[k](c), mark = r3(v) === stat[k].best ? ' is-best' : r3(v) === stat[k].second ? ' is-second' : '';
        return h('td', { class: 'c-num' + cls + mark, style: { background: shade(k, v) } }, fmt(v));
      };
      // ranks 1-22 without ties: equal 3-decimal scores fall back on Overall, then on its 4-decimal value (as on the arXiv cover)
      const byScore = (a, b) => M.score(b) - M.score(a) || b.overall - a.overall || b.overall4 - a.overall4;
      const rank = new Map([...D.configs].sort(byScore).map((c, i) => [c.id, i + 1]));
      const max = Math.max(...D.configs.map(M.score));
      const row = (c, tierCell) => {
        const m = MODEL[c.model];
        return h('tr', null, tierCell,
          h('td', { class: 'c-rank' }, String(rank.get(c.id))),
          h('th', { class: 'c-cfg', scope: 'row' },
            h('img', { class: 'lb-logo', src: 'assets/logos/' + m.logo, alt: '', width: 18, height: 18 }),
            h('span', { class: 'lb-name' }, m.name), h('span', { class: 'lb-harness' }, c.harnessName)),
          h('td', { class: 'c-bar', 'aria-hidden': 'true' }, h('span', { class: 'lb-bar' },
            ...KEYS.map((k, j) => h('i', { class: 's' + (j + 1), style: { '--w': (M.part(c, k) / 4 / max).toFixed(5) } })))),
          num('j', c, ' c-j'), ...KEYS.map(k => num(k, c, ' c-e')));
      };
      SW.$$('tbody', table).forEach(b => b.remove());
      table.classList.toggle('is-flat', mode !== 'overall');
      if (mode === 'overall') {   // the tiers group the configurations by Overall
        for (const t of [...new Set(D.configs.map(c => c.tier))].sort((a, b) => a - b)) {
          const list = D.configs.filter(c => c.tier === t).sort(byScore);
          table.append(h('tbody', null, ...list.map((c, i) => row(c, i === 0 ? h('th', { class: 'c-tier', rowspan: list.length, scope: 'rowgroup' }, String(t)) : null))));
        }
      } else {
        table.append(h('tbody', null, ...[...D.configs].sort(byScore).map(c => row(c, null))));
      }
    };
    SW.radios(SW.$('[data-control="lb-score"]', root), render);
    render('overall');
  };

  /* ================================================================ findings charts (static: no hover, no switches) */
  /* The findings are shown one at a time, so the six plots share one height; the two with a caption line give it back. */
  const FIND_H = 260, FIND_H_CAP = 212;
  C.tiers = function (el) {
    const plot = frame(el, 'Overall J of the 22 configurations, by tier', legendHarness());
    SW.responsive(plot, W => {
      const L = 62, R = 16, T = 6, Hh = FIND_H, rowH = (Hh - T - 44) / 4;
      const svg = svgRoot(W, Hh, 'Overall score of the 22 configurations, grouped by tier');
      const x = lin(0.25, 0.7, L, W - R);
      const g = s('g'); svg.append(g);
      for (let t = 1; t <= 4; t++) {
        const y0 = T + (t - 1) * rowH;
        g.append(s('rect', { class: 'tier-band', x: L, y: y0 + 3, width: W - L - R, height: rowH - 6, rx: 3 }));
        g.append(s('text', { class: 'tier-name', x: 0, y: y0 + rowH / 2 + 4 }, 'Tier ' + t));
      }
      xAxis(g, x, [0.3, 0.4, 0.5, 0.6, 0.7], T, T + 4 * rowH, 'Overall J', v => v.toFixed(1));
      for (const c of D.configs) {
        const cy = T + (c.tier - 1) * rowH + rowH / 2 + (c.harness === 'vendor' ? -7 : 7);
        g.append(s('circle', { class: 'pt ' + c.harness, cx: x(c.overall), cy, r: 5.5 }));
      }
      plot.replaceChildren(svg);
    });
  };

  C.harness = function (el) {
    const plot = frame(el, 'Overall J of each model under its two harnesses', legendHarness());
    SW.responsive(plot, W => {
      const ctx = document.createElement('canvas').getContext('2d'); ctx.font = FONT;
      const L = Math.ceil(Math.max(...D.models.map(m => ctx.measureText(m.name).width))) + 18, R = 58, T = 4, rowH = (FIND_H - T - 44) / D.models.length;
      const models = D.models.map(m => {
        const v = D.configs.find(c => c.model === m.key && c.harness === 'vendor');
        const o = D.configs.find(c => c.model === m.key && c.harness === 'opencode');
        return { m, v, o, mean: (v.overall + o.overall) / 2, d: v.overall - o.overall };
      }).sort((a, b) => b.mean - a.mean);
      const Hh = T + models.length * rowH + 44;
      const svg = svgRoot(W, Hh, 'Overall score of each model under its vendor CLI and under OpenCode');
      const x = lin(0.25, 0.7, L, W - R);
      const g = s('g'); svg.append(g);
      xAxis(g, x, [0.3, 0.4, 0.5, 0.6, 0.7], T, T + models.length * rowH, 'Overall J', v => v.toFixed(1));
      const maxD = Math.max(...models.map(r => Math.abs(r.d)));
      models.forEach((r, i) => {
        const y = T + i * rowH + rowH / 2;
        g.append(s('text', { class: 'ax-label ink', x: L - 10, y: y + 4, 'text-anchor': 'end' }, r.m.name));
        g.append(s('line', { class: 'pair-line', x1: x(r.v.overall), x2: x(r.o.overall), y1: y, y2: y }));
        for (const c of [r.v, r.o]) g.append(s('circle', { class: 'pt ' + c.harness, cx: x(c.overall), cy: y, r: 5 }));
        if (Math.abs(r.d) === maxD) g.append(s('text', { class: 'range-val', x: Math.max(x(r.v.overall), x(r.o.overall)) + 10, y: y + 4 }, 'Δ ' + fmt(Math.abs(r.d))));
      });
      plot.replaceChildren(svg);
    });
  };

  C.structure = function (el) {
    const plot = frame(el, 'Spread of the four scores across the 22 configurations', legendHarness());
    SW.responsive(plot, W => {
      const narrow = W < 460;
      const keys = ['e1', 'e2', 'e3', 'e4'];
      const L = narrow ? 52 : 140, R = 54, T = 18, rowH = (FIND_H - T - 44) / keys.length;
      const Hh = T + keys.length * rowH + 44;
      const svg = svgRoot(W, Hh, 'Spread of the four scores across the 22 configurations');
      const x = lin(0.1, 0.8, L, W - R);
      const g = s('g'); svg.append(g);
      xAxis(g, x, [0.2, 0.4, 0.6, 0.8], T, T + keys.length * rowH, 'Score, mean over T1 and T2', v => v.toFixed(1));
      g.append(s('text', { class: 'ax-title', x: W - R + 10, y: T - 4 }, 'range'));
      keys.forEach((k, i) => {
        const y = T + i * rowH + rowH / 2;
        const vs = D.configs.map(c => c.bar[k]);
        const lo = Math.min(...vs), hi = Math.max(...vs);
        g.append(mtext({ class: 'ax-label ink', x: L - 12, y: y + 4, 'text-anchor': 'end' }, 'E', k[1], true, narrow ? '' : ' ' + SHORT[k]));
        g.append(s('line', { class: 'range-bar', x1: x(lo), x2: x(hi), y1: y, y2: y }));
        for (const c of D.configs) g.append(s('circle', { class: 'pt ' + c.harness, cx: x(c.bar[k]), cy: y + (c.harness === 'vendor' ? -4 : 4), r: 4 }));
        g.append(s('text', { class: 'range-val', x: W - R + 10, y: y + 4 }, (Math.round((hi - lo) * 100) / 100).toFixed(2)));
      });
      plot.replaceChildren(svg);
    });
  };

  C.dense = function (el) {
    const plot = frame(el, [SW.mathLabel('E', 'm'), ' of each configuration, T2 · by video against T1 · by images'], legendHarness(),
      'T1 and T2 also differ in viewpoints and resolution, so this is not a controlled test of the number of views.');
    SW.responsive(plot, W => {
      // the full width of the card, not a square: the two axes keep the same range, so the diagonal still marks T2 = T1
      const Hh = FIND_H_CAP, L = 46, R = 58, T = 24, B = 46;   // the y title sits above the plot, the diagonal's name beside its top end
      const svg = svgRoot(W, Hh, 'Mean score on the video task against the image task for each configuration');
      const x = lin(0.25, 0.7, L, W - R), y = lin(0.25, 0.7, Hh - B, T);
      const g = s('g'); svg.append(g);
      xAxis(g, x, [0.3, 0.4, 0.5, 0.6, 0.7], T, Hh - B, null, v => v.toFixed(1));
      g.append(mtext({ class: 'ax-title', x: (x(0.25) + x(0.7)) / 2, y: Hh - B + 38, 'text-anchor': 'middle' }, 'E', 'm', false, ', T1 · by images'));
      yAxis(g, y, [0.3, 0.4, 0.5, 0.6, 0.7], x(0.25), x(0.7), v => v.toFixed(1));
      g.append(mtext({ class: 'ax-title', x: 6, y: T - 12 }, 'E', 'm', false, ', T2 · by video'));
      g.append(s('line', { class: 'diag', x1: x(0.25), y1: y(0.25), x2: x(0.7), y2: y(0.7) }));
      g.append(s('text', { class: 'ax-label', x: x(0.7) + 6, y: y(0.7) + 4 }, 'T2 = T1'));
      for (const c of D.configs) g.append(s('circle', { class: 'pt ' + c.harness, cx: x(c.t1.em), cy: y(c.t2.em), r: 5 }));
      plot.replaceChildren(svg);
    });
  };

  /* Score against median tokens per run, with the Pareto frontier (fewer tokens, higher score). */
  function pareto(points, xk) {
    const sorted = [...points].sort((a, b) => a[xk] - b[xk] || b.overall - a.overall);
    const out = []; let bestV = -1;
    for (const p of sorted) if (p.overall > bestV) { out.push(p); bestV = p.overall; }
    return out;
  }
  C.cost = function (el) {
    const legend = legendHarness(h('span', null, h('i', { class: 'key frontier' }), 'Pareto frontier'), h('span', null, h('i', { class: 'key pair' }), 'Same model, two harnesses'));
    const plot = frame(el, 'Overall J against the median tokens of a run', legend);
    SW.responsive(plot, W => {
      const xk = 'medTokensM';
      const fp = pareto(D.configs, xk);
      const L = 44, R = 18, T = 16, B = 48, Hh = FIND_H;
      const svg = svgRoot(W, Hh, 'Overall score against median tokens per run');
      const x = logs(0.3, 50, L, W - R), y = lin(0.25, 0.7, Hh - B, T);
      const g = s('g'); svg.append(g);
      xAxis(g, x, [0.5, 1, 2, 5, 10, 20, 50], T, Hh - B, 'Median tokens per run (millions, log scale)', v => String(v));
      yAxis(g, y, [0.3, 0.4, 0.5, 0.6, 0.7], L, W - R, v => v.toFixed(1));
      g.append(s('text', { class: 'ax-title', x: L, y: T - 4 }, 'Overall J'));
      let d = `M ${x(fp[0][xk])} ${y(fp[0].overall)}`;
      for (let i = 1; i < fp.length; i++) d += ` H ${x(fp[i][xk])} V ${y(fp[i].overall)}`;
      d += ` H ${W - R}`;
      g.append(s('path', { class: 'frontier-area', d: d + ` V ${Hh - B} H ${x(fp[0][xk])} Z` }));
      g.append(s('path', { class: 'frontier', d }));
      for (const m of D.models) {
        const [a, b] = D.configs.filter(c => c.model === m.key);
        g.append(s('line', { class: 'pair-line', x1: x(a[xk]), y1: y(a.overall), x2: x(b[xk]), y2: y(b.overall) }));
      }
      const front = new Set(fp.map(c => c.id));
      for (const c of D.configs) g.append(s('circle', { class: 'pt ' + c.harness, cx: x(c[xk]), cy: y(c.overall), r: front.has(c.id) ? 6.5 : 5 }));
      // name each frontier model once, placed so labels never overlap each other or the dots
      const boxes = D.configs.map(c => ({ x0: x(c[xk]) - 6, x1: x(c[xk]) + 6, y0: y(c.overall) - 6, y1: y(c.overall) + 6 }));
      const ctx = document.createElement('canvas').getContext('2d'); ctx.font = '600 ' + FONT;
      const named = new Set();
      for (const c of fp) {
        if (named.has(c.model)) continue; named.add(c.model);
        const txt = MODEL[c.model].name, tw = ctx.measureText(txt).width, px = x(c[xk]), py = y(c.overall);
        const cands = [[10, -10, 'start'], [-10, -10, 'end'], [10, 18, 'start'], [-10, 18, 'end'], [0, -16, 'middle'], [0, 24, 'middle']];
        let bestC = null;
        for (const cd of cands) {
          const x0 = cd[2] === 'start' ? px + cd[0] : cd[2] === 'end' ? px + cd[0] - tw : px - tw / 2;
          const b = { x0, x1: x0 + tw, y0: py + cd[1] - 11, y1: py + cd[1] + 3 };
          const pen = Math.max(0, L - b.x0) + Math.max(0, b.x1 - (W - 4)) + Math.max(0, T - b.y0) +
            boxes.reduce((a, o) => a + Math.max(0, Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)) * Math.max(0, Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0)), 0);
          if (!bestC || pen < bestC.pen) bestC = { pen, cd, b };
          if (pen === 0) break;
        }
        boxes.push(bestC.b);
        g.append(s('text', { class: 'pt-label', x: px + bestC.cd[0], y: py + bestC.cd[1], 'text-anchor': bestC.cd[2] }, txt));
      }
      plot.replaceChildren(svg);
    });
  };

  /* Score in hand over the hour: one small panel per model, both harnesses in each. */
  C.hour = function (el) {
    const order = D.trajectory.order;
    const legend = legendHarness(h('span', null, h('i', { class: 'key band', style: { background: 'rgba(14, 42, 71, .14)' } }), 'Middle half of the 10 runs'));
    const plot = frame(el, 'Overall J of the latest submission over the 60 minutes of a run', legend,
      'Mean of 10 runs: the first scene of each type, in T1 and T2; the leaderboard averages all 100 runs. Some agents stop early.');
    const stepPath = (pts, x, y) => { let d = `M ${x(pts[0][0])} ${y(pts[0][1])}`; for (let i = 1; i < pts.length; i++) d += ` H ${x(pts[i][0])} V ${y(pts[i][1])}`; return d + ` H ${x(60)}`; };
    const bandPath = (pts, x, y) => {
      let up = `M ${x(pts[0][0])} ${y(pts[0][3])}`;
      for (let i = 1; i < pts.length; i++) up += ` H ${x(pts[i][0])} V ${y(pts[i][3])}`;
      up += ` H ${x(60)} V ${y(pts[pts.length - 1][2])}`;
      for (let i = pts.length - 1; i >= 1; i--) up += ` H ${x(pts[i][0])} V ${y(pts[i - 1][2])}`;
      return up + ` H ${x(pts[0][0])} Z`;
    };
    SW.responsive(plot, W => {
      const cols = W >= 860 ? 5 : W >= 480 ? 3 : 2, rows = Math.ceil(order.length / cols);
      const gapX = 16, gapY = 18, pw = (W - (cols - 1) * gapX) / cols;
      const titleH = 22, axisH = 24, budget = FIND_H_CAP;
      const plotH = Math.round(SW.clamp((budget - (rows - 1) * gapY) / rows - titleH - axisH, 64, 166)), ph = titleH + plotH + axisH;
      const Hh = rows * ph + (rows - 1) * gapY;
      const svg = svgRoot(W, Hh, 'Overall score in hand over the 60 minutes, one panel per model');
      const defs = s('defs'); svg.append(defs);
      order.forEach((k, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x0 = col * (pw + gapX), y0 = row * (ph + gapY);
        const L = 30, R = 6, top = y0 + titleH, bot = top + plotH;
        const x = lin(0, 60, x0 + L, x0 + pw - R), y = lin(0, 0.7, bot, top);
        const g = s('g'); svg.append(g);
        g.append(s('text', { class: 'panel-title', x: x0 + L, y: y0 + 14 }, MODEL[k].name));
        for (const t of [0, 0.2, 0.4, 0.6]) {
          g.append(s('line', { class: 'grid-h', x1: x(0), x2: x(60), y1: y(t), y2: y(t) }));
          g.append(s('text', { class: 'ax-label', x: x0 + L - 6, y: y(t) + 4, 'text-anchor': 'end' }, t.toFixed(1)));
        }
        for (const t of [0, 30, 60]) g.append(s('text', { class: 'ax-label', x: x(t), y: bot + 17, 'text-anchor': t === 0 ? 'start' : t === 60 ? 'end' : 'middle' }, t === 60 ? '60 min' : String(t)));
        const id = 'hour-clip-' + i;
        defs.append(s('clipPath', { id }, s('rect', { x: x(0), y: top - 2, width: x(60) - x(0), height: plotH + 4 })));
        const cg = s('g', { 'clip-path': `url(#${id})` }); g.append(cg);
        for (const hn of ['opencode', 'vendor']) cg.append(s('path', { class: 'band ' + hn, d: bandPath(D.trajectory.curves[`${k}-${hn}`], x, y) }));
        for (const hn of ['opencode', 'vendor']) cg.append(s('path', { class: 'curve ' + hn, d: stepPath(D.trajectory.curves[`${k}-${hn}`], x, y) }));
      });
      plot.replaceChildren(svg);
    });
  };

  /* ================================================================ skills (Table 2, Figures 9 and 10 of the paper) */
  // Table 2: behaviors of tier 1 and tier 4 agents, grouped by the skill that targets them
  C.behaviorTable = function (table) {
    const DEC = { 'Views opened': 1, 'Pixel analysis': 0, 'Video frames used': 2, 'Reference-view checks': 1, 'Premature material edits': 0,
      'Building offset': 1, 'Scale error': 0, 'Buildings located': 0 };   // as printed in the paper
    SW.$$('tbody', table).forEach(b => b.remove());
    for (const gr of D.behaviors) {
      table.append(h('tbody', null,
        h('tr', { class: 'grp' }, h('th', { colspan: 3, scope: 'colgroup' }, h('b', { class: 'grp-badge' }, gr.skill), gr.title)),
        ...gr.rows.map(r => {
          const d = DEC[r.label] != null ? DEC[r.label] : 1;
          return h('tr', null, h('th', { scope: 'row' }, r.label, r.unit ? h('span', { class: 'beh-unit' }, ` (${r.unit})`) : null),
            h('td', null, r.tier1.toFixed(d)), h('td', null, r.tier4.toFixed(d)));
        })));
    }
  };

  const SKM = [   // the hues of the paper's Figures 9 and 10 (#90B4CF/#337BAC, #78C3C4/#4FB1B2), light and dark spread further apart
    { key: 'sol', light: '#A3C2DA', dark: '#3074A8' },        // light:dark contrast 2.7 (paper 2.1)
    { key: 'deepseek', light: '#A3D8D6', dark: '#389A9B' },   // 2.1 (paper 1.3)
  ];

  // Figure 9: mean scores without and with the skills, one panel per model, relative gain above each pair
  C.skillBars = function (el) {
    const sw = (a, b) => h('span', { class: 'sw-pair' }, h('i', { style: { background: a } }), h('i', { style: { background: b } }));
    const legend = h('div', { class: 'chart-legend' },
      h('span', null, sw(SKM[0].light, SKM[1].light), 'w/o skills'), h('span', null, sw(SKM[0].dark, SKM[1].dark), 'w/ skills'));
    const plot = frame(el, 'Mean scores under OpenCode on all 100 tasks', legend,
      'Numbers above the bars: relative gain from the skills. The shaded group is Overall J.');
    const KEYS = [['em', 'm'], ['e1', '1'], ['e2', '2'], ['e3', '3'], ['e4', '4']];
    SW.responsive(plot, W => {
      const stack = W < 520, cols = stack ? 1 : 2, gapX = Math.round(SW.clamp(W * 0.065, 24, 76));   // the gap between panels a and b
      const pw = (W - (cols - 1) * gapX) / cols, ph = 228, gapY = 20;
      const Hh = (stack ? 2 : 1) * ph + (stack ? gapY : 0);
      const svg = svgRoot(W, Hh, 'Mean scores of GPT-6 Sol and DeepSeek-V4.1-Flash under OpenCode, without and with the skills');
      SKM.forEach((m, i) => {
        const x0 = stack ? 0 : i * (pw + gapX), y0 = stack ? i * (ph + gapY) : 0;
        const L = 34, R = 4, T = 24, B = 54, top = y0 + T, bot = y0 + ph - B;
        const y = lin(0, 0.7, bot, top), gw = (pw - L - R) / KEYS.length, bw = Math.min(28, gw * 0.3);
        const g = s('g'); svg.append(g);
        g.append(s('rect', { x: x0 + L, y: top, width: gw, height: bot - top, fill: '#D5E8F1', 'fill-opacity': .45 }));   // the mean group
        for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) {
          g.append(s('line', { class: 'grid-h', x1: x0 + L, x2: x0 + pw - R, y1: y(t), y2: y(t) }));
          g.append(s('text', { class: 'ax-label', x: x0 + L - 6, y: y(t) + 4, 'text-anchor': 'end' }, t.toFixed(1)));
        }
        const Bm = D.skills.bars[m.key];
        KEYS.forEach(([k, sub], j) => {
          const cx = x0 + L + gw * (j + 0.5), v0 = Bm[k].without, v1 = Bm[k].with_;
          g.append(s('rect', { x: cx - bw - 1, y: y(v0), width: bw, height: bot - y(v0), fill: m.light }));
          g.append(s('rect', { x: cx + 1, y: y(v1), width: bw, height: bot - y(v1), fill: m.dark }));
          g.append(s('text', { class: 'gain' + (k === 'em' ? ' is-mean' : ''), x: cx, y: y(Math.max(v0, v1)) - 6, 'text-anchor': 'middle' }, '+' + Bm[k].gain.toFixed(1) + '%'));
          g.append(mtext({ class: 'ax-label ink', x: cx, y: bot + 18, 'text-anchor': 'middle' }, 'E', sub, true));
        });
        g.append(s('line', { x1: x0 + L, x2: x0 + pw - R, y1: bot, y2: bot, stroke: '#8D97A5', 'stroke-width': 1 }));
        const cap = s('text', { class: 'panel-title', x: x0 + L + (pw - L - R) / 2, y: y0 + ph - 12, 'text-anchor': 'middle' });
        cap.append(s('tspan', { 'font-weight': 800 }, 'abcd'[i] + '  '), s('tspan', null, MODEL[m.key].name),
          s('tspan', { 'font-weight': 400, fill: '#4f6884' }, `   Overall ${fmt(Bm.em.without)} → ${fmt(Bm.em.with_)}`));
        g.append(cap);
      });
      plot.replaceChildren(svg);
    });
  };

  // Figure 10: score in hand with and without the skills (mean of 10 runs), the gain shaded between the two curves
  C.skillCurves = function (el) {
    const legend = h('div', { class: 'chart-legend' },
      ...SKM.map(m => h('span', null, h('i', { class: 'key', style: { background: m.dark } }), MODEL[m.key].name)),
      h('span', null, h('i', { class: 'key line' , style: { background: '#3a4a5c' } }), 'w/ skills'),
      h('span', null, h('i', { class: 'key dash' }), 'w/o skills'),
      h('span', null, h('i', { class: 'key band', style: { background: 'rgba(51, 123, 172, .18)' } }), 'Gain from the skills'));
    const plot = frame(el, 'Overall J of the latest submission over the hour', legend);
    const step = (pts, x, y) => { let d = `M ${x(pts[0][0])} ${y(pts[0][1])}`; for (let i = 1; i < pts.length; i++) d += ` H ${x(pts[i][0])} V ${y(pts[i][1])}`; return d; };
    const between = (a, b, x, y) => {   // area between two step curves sampled at the same minutes
      let d = `M ${x(a[0][0])} ${y(a[0][1])}`;
      for (let i = 1; i < a.length; i++) d += ` H ${x(a[i][0])} V ${y(a[i][1])}`;
      d += ` V ${y(b[b.length - 1][1])}`;
      for (let i = b.length - 1; i >= 1; i--) d += ` H ${x(b[i - 1][0])} V ${y(b[i - 1][1])}`;
      return d + ' Z';
    };
    SW.responsive(plot, W => {
      const L = 40, R = 12, T = 10, B = 44, Hh = Math.round(SW.clamp(W * 0.5, 300, 380));   // narrower and taller (the card is at most 760 px wide)
      const svg = svgRoot(W, Hh, 'Overall score in hand over 60 minutes, with and without the skills');
      const x = lin(0, 60, L, W - R), y = lin(0, 0.5, Hh - B, T);
      const g = s('g'); svg.append(g);
      xAxis(g, x, [0, 20, 40, 60], T, Hh - B, 'Time (min)');
      yAxis(g, y, [0, 0.1, 0.2, 0.3, 0.4, 0.5], L, W - R, v => v.toFixed(1));
      g.append(s('text', { class: 'ax-title', x: L, y: T + 12, dx: 6 }, 'Overall J'));
      for (const m of SKM) {
        const a = D.skills.curves[`${m.key}-skills`], b = D.skills.curves[`${m.key}-base`];
        g.append(s('path', { d: between(a, b, x, y), fill: m.dark, 'fill-opacity': .16, stroke: 'none' }));
      }
      for (const m of SKM) {
        const a = D.skills.curves[`${m.key}-skills`], b = D.skills.curves[`${m.key}-base`];
        g.append(s('path', { d: step(b, x, y), fill: 'none', stroke: m.dark, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }));
        g.append(s('path', { d: step(a, x, y), fill: 'none', stroke: m.dark, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
      }
      plot.replaceChildren(svg);
    });
  };
})();
