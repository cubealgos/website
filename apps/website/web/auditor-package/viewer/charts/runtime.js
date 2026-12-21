// SPDX-License-Identifier: Apache-2.0
// The chart module's drawing side: formats, scales, the card around every chart, its legend toggles, tooltip,
// time-range brush, keyboard focus over the marks, data-table fallback and the drill-down event. Own SVG code; every
// text from a package is set as text, never as markup.
(function (C) {
  'use strict';

  // ------------------------------------------------------------------ formats (German)

  const eurFmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  const eurInt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 });
  const numFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 6 });
  const intFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  const pctFmt = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 });
  C.fmt = {
    eur: function (c) { return eurFmt.format(c / 100); },
    eurAxis: function (c) { return eurInt.format(c / 100); },
    eurSigned: function (c) { return (c > 0 ? '+' : '') + eurFmt.format(c / 100); },
    num: function (n) { return numFmt.format(n); },
    int: function (n) { return intFmt.format(n); },
    pct: function (f) { return pctFmt.format(f); },
    date: function (d) { return d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : ''; },
  };

  // ------------------------------------------------------------------ DOM

  const SVGNS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, kids) {
    const e = document.createElement(tag);
    set(e, attrs);
    add(e, kids);
    return e;
  }
  function s(tag, attrs, kids) {
    const e = document.createElementNS(SVGNS, tag);
    set(e, attrs);
    add(e, kids);
    return e;
  }
  function set(e, attrs) {
    if (!attrs) return;
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
  }
  function add(e, kids) {
    if (kids == null) return;
    if (Array.isArray(kids)) kids.forEach(function (k) { add(e, k); });
    else e.appendChild(typeof kids === 'string' ? document.createTextNode(kids) : kids);
  }
  C.el = el; C.s = s;

  // ------------------------------------------------------------------ scales

  function linear(d0, d1, r0, r1) {
    const f = function (v) { return d1 === d0 ? (r0 + r1) / 2 : r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
    f.domain = [d0, d1];
    return f;
  }
  // Round tick steps (1, 2, 2.5, 5 x 10^n) covering [lo, hi], including zero.
  function ticks(lo, hi, count) {
    lo = Math.min(lo, 0); hi = Math.max(hi, 0);
    if (lo === hi) hi = lo + 1;
    const raw = (hi - lo) / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).find(function (v) { return v >= raw; });
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    const out = [];
    for (let v = a; v <= b + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }
  C.linear = linear; C.ticks = ticks;
  const ms = function (d) { return Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))); };
  const iso = function (t) { return new Date(t).toISOString().slice(0, 10); };
  C.ms = ms; C.iso = iso;

  // A bar from y0 to y1 (pixels) with a 4px rounded data end, square at the baseline.
  function barPath(x, y0, y1, w, round) {
    const top = Math.min(y0, y1), bot = Math.max(y0, y1), h = bot - top;
    const r = round ? Math.min(4, w / 2, h) : 0;
    if (!r) return 'M' + x + ',' + top + 'h' + w + 'v' + h + 'h' + (-w) + 'Z';
    if (y1 <= y0) { // grows upwards: round the top
      return 'M' + x + ',' + bot + 'V' + (top + r) + 'Q' + x + ',' + top + ' ' + (x + r) + ',' + top +
        'H' + (x + w - r) + 'Q' + (x + w) + ',' + top + ' ' + (x + w) + ',' + (top + r) + 'V' + bot + 'Z';
    }
    return 'M' + x + ',' + top + 'V' + (bot - r) + 'Q' + x + ',' + bot + ' ' + (x + r) + ',' + bot +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + bot + ' ' + (x + w) + ',' + (bot - r) + 'V' + top + 'Z';
  }
  C.barPath = barPath;

  // ------------------------------------------------------------------ registry and mounting

  const DEFS = new Map();
  C.define = function (def) { DEFS.set(def.id, def); };
  C.list = function () {
    return Array.from(DEFS.values()).map(function (d) { return { id: d.id, title: d.title }; });
  };

  let uid = 0;

  // Mount chart `id` for `books` into `host`. Returns a controller.
  C.mount = function (host, id, books, opts) {
    const def = DEFS.get(id);
    if (!def) throw new Error('unknown chart ' + id);
    opts = opts || {};
    const n = ++uid;
    const state = {
      id: id, hidden: new Set(def.hiddenByDefault || []), mode: def.modes ? def.modes[0].id : null,
      range: opts.range || null, view: 'chart', focus: 0, userRange: !!opts.range,
    };
    const full = books.years.length ? { from: books.years[0] + '-01-01', to: books.years[books.years.length - 1] + '-12-31' } : null;

    const titleId = 'apc-t' + n, descId = 'apc-d' + n;
    // Embedded in an application card (opts.embedded): the host card carries the visible title, so the chart's own
    // title stays only for assistive technology and the card drops its own frame.
    const card = el('section', { class: 'apc-card' + (opts.embedded ? ' apc-embedded' : ''), 'data-chart': id, 'aria-labelledby': titleId });
    const head = el('header', { class: 'apc-head' });
    const titles = el('div', { class: 'apc-titles' }, [
      el(opts.headingLevel ? 'h' + opts.headingLevel : 'h3', { class: 'apc-title' + (opts.embedded ? ' apc-vh' : ''), id: titleId, text: def.title }),
      el('p', { class: 'apc-sub', id: descId }),
    ]);
    const tools = el('div', { class: 'apc-tools' });
    head.append(titles, tools);
    const legend = el('div', { class: 'apc-legend', role: 'group', 'aria-label': 'Reihen ein- und ausblenden' });
    const body = el('div', { class: 'apc-body' });
    const tip = el('div', { class: 'apc-tip', role: 'tooltip', hidden: true });
    const live = el('p', { class: 'apc-live', 'aria-live': 'polite' });
    const brushBox = el('div', { class: 'apc-brush' });
    const tableBox = el('div', { class: 'apc-table', hidden: true, tabindex: '-1' });
    const foot = el('p', { class: 'apc-foot' });
    card.append(head, legend, body, brushBox, tableBox, foot, live);
    host.replaceChildren(card);

    // Mode switch and the chart/table toggle.
    let modeButtons = [];
    if (def.modes) {
      const seg = el('div', { class: 'apc-seg', role: 'group', 'aria-label': def.modesLabel || 'Ansicht' });
      modeButtons = def.modes.map(function (m) {
        return el('button', { type: 'button', class: 'apc-seg-btn', 'data-mode': m.id, text: m.label,
          onclick: function () { state.mode = m.id; state.hidden = new Set(def.hiddenByDefault || []); render(); } });
      });
      seg.append.apply(seg, modeButtons);
      tools.append(seg);
    }
    const tableBtn = el('button', { type: 'button', class: 'apc-btn apc-table-btn', 'aria-pressed': 'false',
      'aria-controls': 'apc-tb' + n, text: 'Tabelle',
      onclick: function () { state.view = state.view === 'table' ? 'chart' : 'table'; render(); if (state.view === 'table') tableBox.focus(); } });
    tableBox.id = 'apc-tb' + n;
    tools.append(tableBtn);

    let marks = [];
    let data = null;
    let width = 0;

    function emit(name, detail) {
      card.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, detail: detail }));
    }

    function drill(d) {
      if (!d) return;
      const entries = d.entries || [];
      const detail = Object.assign({ chart: id, books: books, entries: entries, postings: books.postingsOf(entries) }, d);
      emit('apcharts:drill', detail);
      if (opts.onDrill) opts.onDrill(detail);
    }

    function currentRange() {
      if (state.range) return state.range;
      if (def.time && full && !state.userRange && width && width < 560 && books.years.length > 1) {
        const y = books.years[books.years.length - 1];
        return { from: y + '-01-01', to: y + '-12-31' };
      }
      return full;
    }

    // ---------------------------------------------------------------- tooltip

    function showTip(m, x, y) {
      tip.replaceChildren.apply(tip, [el('p', { class: 'apc-tip-title', text: m.tip.title }),
        el('table', null, el('tbody', null, (m.tip.rows || []).map(function (r) {
          return el('tr', { class: r.strong ? 'apc-strong' : (r.dim ? 'apc-dim' : null) }, [
            el('td', null, [r.cls ? el('span', { class: 'apc-sw ' + r.cls, 'aria-hidden': 'true' }) : null, r.label]),
            el('td', { class: 'apc-num', text: r.value }),
          ]);
        }))),
        m.tip.note ? el('p', { class: 'apc-tip-note', text: m.tip.note }) : null,
        m.drill && m.drill.entries && m.drill.entries.length ? el('p', { class: 'apc-tip-hint',
          text: m.drill.entries.length + (m.drill.entries.length === 1 ? ' Buchung' : ' Buchungen') + ' · Klick oder Enter zeigt sie' }) : null]
        .filter(Boolean));
      tip.hidden = false;
      const bw = body.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = x + 14, top = y - th - 10;
      if (left + tw > bw) left = Math.max(0, x - tw - 14);
      if (top < 0) top = Math.min(y + 14, Math.max(0, body.clientHeight - th));
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }
    function hideTip() { tip.hidden = true; }

    function focusMark(i, keyboard) {
      if (!marks.length) return;
      i = Math.max(0, Math.min(marks.length - 1, i));
      marks.forEach(function (m, j) { m.node.setAttribute('tabindex', j === i ? '0' : '-1'); });
      state.focus = i;
      if (keyboard) marks[i].node.focus();
    }

    function register(node, m) {
      m.node = node;
      const i = marks.length;
      marks.push(m);
      node.setAttribute('tabindex', '-1');
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', m.label);
      node.classList.add('apc-mark');
      if (!(m.drill && m.drill.entries && m.drill.entries.length) && !(m.drill && m.drill.results)) node.setAttribute('aria-disabled', 'true');
      node.addEventListener('pointerenter', function (ev) { highlight(m, true); placeTip(m, ev); });
      node.addEventListener('pointermove', function (ev) { placeTip(m, ev); });
      node.addEventListener('pointerleave', function () { highlight(m, false); hideTip(); });
      node.addEventListener('click', function () { focusMark(i); drill(m.drill); });
      node.addEventListener('focus', function () {
        state.focus = i;
        highlight(m, true);
        const b = node.getBBox ? node.getBBox() : { x: 0, y: 0, width: 0, height: 0 };
        const anchor = m.anchor || { x: b.x + b.width / 2, y: b.y };
        showTip(m, anchor.x, anchor.y);
      });
      node.addEventListener('blur', function () { highlight(m, false); hideTip(); });
      return node;
    }

    function placeTip(m, ev) {
      const r = body.getBoundingClientRect();
      showTip(m, ev.clientX - r.left, ev.clientY - r.top);
    }

    function highlight(m, on) {
      (m.highlight || [m.node]).forEach(function (nd) { nd.classList.toggle('apc-hot', on); });
      if (m.onHot) m.onHot(on);
    }

    function onKey(ev) {
      const m = marks[state.focus];
      if (!m) return;
      let next = null;
      const grid = m.grid;
      if (ev.key === 'ArrowRight') next = grid ? findGrid(grid.r, grid.c, 0, 1) : state.focus + 1;
      else if (ev.key === 'ArrowLeft') next = grid ? findGrid(grid.r, grid.c, 0, -1) : state.focus - 1;
      else if (ev.key === 'ArrowDown') next = grid ? findGrid(grid.r, grid.c, 1, 0) : state.focus + 1;
      else if (ev.key === 'ArrowUp') next = grid ? findGrid(grid.r, grid.c, -1, 0) : state.focus - 1;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = marks.length - 1;
      else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); drill(m.drill); return; }
      else if (ev.key === 'Escape') { hideTip(); return; }
      if (next == null || next < 0 || next >= marks.length) return;
      ev.preventDefault();
      focusMark(next, true);
    }
    // The next cell from (r, c) in direction (dr, dc), skipping empty cells (a rule without a result that year).
    function findGrid(r, c, dr, dc) {
      for (let k = 1; k <= marks.length; k++) {
        const rr = r + dr * k, cc = c + dc * k;
        const i = marks.findIndex(function (m) { return m.grid && m.grid.r === rr && m.grid.c === cc; });
        if (i >= 0) return i;
        if (!marks.some(function (m) { return m.grid && (dr ? (dr > 0 ? m.grid.r > rr : m.grid.r < rr) : (dc > 0 ? m.grid.c > cc : m.grid.c < cc)); })) return null;
      }
      return null;
    }

    // ---------------------------------------------------------------- legend

    function renderLegend(items) {
      legend.replaceChildren();
      legend.hidden = !items || !items.length;
      if (!items) return;
      items.forEach(function (it) {
        const on = !state.hidden.has(it.id);
        if (it.static) {
          legend.append(el('span', { class: 'apc-key apc-key-static' }, [
            el('span', { class: 'apc-sw ' + it.cls, 'aria-hidden': 'true' }), it.label]));
          return;
        }
        legend.append(el('button', { type: 'button', class: 'apc-key', 'aria-pressed': String(on), 'data-series': it.id,
          onclick: function () {
            if (state.hidden.has(it.id)) state.hidden.delete(it.id);
            else {
              const visible = items.filter(function (x) { return !x.static && !state.hidden.has(x.id); });
              if (visible.length <= 1) { live.textContent = 'Mindestens eine Reihe bleibt sichtbar.'; return; }
              state.hidden.add(it.id);
            }
            live.textContent = it.label + (state.hidden.has(it.id) ? ' ausgeblendet' : ' eingeblendet');
            render();
          } }, [el('span', { class: 'apc-sw ' + it.cls, 'aria-hidden': 'true' }), it.label]));
      });
    }

    // ---------------------------------------------------------------- brush

    function renderBrush() {
      brushBox.replaceChildren();
      if (!def.time || !full || !def.overview || state.view === 'table' || opts.brush === false) { brushBox.hidden = true; return; }
      brushBox.hidden = false;
      const W = width, H = 44, pad = 0;
      const t0 = ms(full.from), t1 = ms(full.to) + 86400000;
      const x = linear(t0, t1, pad, W - pad);
      const pts = def.overview(books);
      const ys = pts.map(function (p) { return p.v; });
      const lo = Math.min(0, Math.min.apply(null, ys.length ? ys : [0])), hi = Math.max(0, Math.max.apply(null, ys.length ? ys : [1]));
      const y = linear(lo, hi === lo ? lo + 1 : hi, H - 6, 6);
      const svg = s('svg', { class: 'apc-brush-svg', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'false',
        role: 'group', 'aria-label': 'Zeitraum wählen' });
      // Year separators and labels.
      books.years.forEach(function (yr, i) {
        const xs = x(ms(yr + '-01-01'));
        if (i) svg.append(s('line', { class: 'apc-grid', x1: xs, x2: xs, y1: 0, y2: H }));
        svg.append(s('text', { class: 'apc-brush-year', x: xs + 6, y: 14, text: String(yr) }));
      });
      if (pts.length) {
        let dPath = '';
        pts.forEach(function (p, i) { dPath += (i ? 'L' : 'M') + x(p.t).toFixed(1) + ',' + y(p.v).toFixed(1); });
        svg.append(s('path', { class: 'apc-brush-line', d: dPath }));
      }
      const r = currentRange();
      let a = x(ms(r.from)), b = x(ms(r.to) + 86400000);
      const win = s('rect', { class: 'apc-brush-win', x: a, y: 1, width: Math.max(2, b - a), height: H - 2, rx: 2,
        tabindex: '0', role: 'slider', 'aria-label': 'Zeitraum verschieben', 'aria-valuetext': rangeText(r) });
      const hl = s('rect', { class: 'apc-brush-handle', x: a - 5, y: 8, width: 10, height: H - 16, rx: 2, tabindex: '0',
        role: 'slider', 'aria-label': 'Beginn des Zeitraums', 'aria-valuetext': C.fmt.date(r.from) });
      const hr = s('rect', { class: 'apc-brush-handle', x: b - 5, y: 8, width: 10, height: H - 16, rx: 2, tabindex: '0',
        role: 'slider', 'aria-label': 'Ende des Zeitraums', 'aria-valuetext': C.fmt.date(r.to) });
      const shadeL = s('rect', { class: 'apc-brush-shade', x: 0, y: 0, width: Math.max(0, a), height: H });
      const shadeR = s('rect', { class: 'apc-brush-shade', x: b, y: 0, width: Math.max(0, W - b), height: H });
      svg.append(shadeL, shadeR, win, hl, hr);
      // Months, the unit the brush snaps to.
      const months = books.months;
      const mStart = months.map(function (k) { return ms(k + '-01'); });
      const snap = function (px) {
        const t = x.domain[0] + (px - pad) / (W - 2 * pad) * (x.domain[1] - x.domain[0]);
        let best = 0;
        mStart.forEach(function (v, i) { if (Math.abs(v - t) < Math.abs(mStart[best] - t)) best = i; });
        if (Math.abs(t1 - t) < Math.abs(mStart[best] - t)) return months.length;
        return best;
      };
      const idx = function (d) { return months.indexOf(d.slice(0, 7)); };
      let i0 = idx(r.from), i1 = idx(r.to) + 1;
      const apply = function (j0, j1, final) {
        j0 = Math.max(0, Math.min(months.length - 1, j0));
        j1 = Math.max(j0 + 1, Math.min(months.length, j1));
        i0 = j0; i1 = j1;
        const nr = { from: months[j0] + '-01', to: C.monthEnd(months[j1 - 1]) };
        a = x(ms(nr.from)); b = x(ms(nr.to) + 86400000);
        win.setAttribute('x', a); win.setAttribute('width', Math.max(2, b - a));
        hl.setAttribute('x', a - 5); hr.setAttribute('x', b - 5);
        shadeL.setAttribute('width', Math.max(0, a)); shadeR.setAttribute('x', b); shadeR.setAttribute('width', Math.max(0, W - b));
        win.setAttribute('aria-valuetext', rangeText(nr));
        hl.setAttribute('aria-valuetext', C.fmt.date(nr.from)); hr.setAttribute('aria-valuetext', C.fmt.date(nr.to));
        if (final) setRange(nr, true);
      };
      const drag = function (node, mode) {
        node.addEventListener('pointerdown', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          node.setPointerCapture(ev.pointerId);
          const box = svg.getBoundingClientRect();
          const startX = ev.clientX - box.left, s0 = i0, s1 = i1;
          const move = function (e) {
            const px = e.clientX - box.left;
            if (mode === 'l') apply(Math.min(snap(px), i1 - 1), i1);
            else if (mode === 'r') apply(i0, Math.max(snap(px), i0 + 1));
            else {
              const span = s1 - s0, shift = snap(px) - snap(startX);
              const j0 = Math.max(0, Math.min(months.length - span, s0 + shift));
              apply(j0, j0 + span);
            }
          };
          const up = function () {
            node.removeEventListener('pointermove', move);
            node.removeEventListener('pointerup', up);
            node.removeEventListener('pointercancel', up);
            apply(i0, i1, true);
          };
          node.addEventListener('pointermove', move);
          node.addEventListener('pointerup', up);
          node.addEventListener('pointercancel', up);
        });
      };
      drag(hl, 'l'); drag(hr, 'r'); drag(win, 'm');
      // A drag on the free track draws a new selection.
      svg.addEventListener('pointerdown', function (ev) {
        if (ev.target !== svg && !ev.target.classList.contains('apc-brush-shade') && ev.target.tagName !== 'path') return;
        const box = svg.getBoundingClientRect();
        const start = snap(ev.clientX - box.left);
        svg.setPointerCapture(ev.pointerId);
        const move = function (e) {
          const cur = snap(e.clientX - box.left);
          apply(Math.min(start, cur), Math.max(start, cur) + (cur === start ? 1 : 0));
        };
        const up = function () {
          svg.removeEventListener('pointermove', move);
          svg.removeEventListener('pointerup', up);
          apply(i0, i1, true);
        };
        svg.addEventListener('pointermove', move);
        svg.addEventListener('pointerup', up);
        move(ev);
      });
      const keys = function (node, mode) {
        node.addEventListener('keydown', function (ev) {
          const d = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0;
          const big = ev.key === 'PageUp' ? 12 : ev.key === 'PageDown' ? -12 : 0;
          const step = d || big;
          if (ev.key === 'Home' || ev.key === 'End') {
            ev.preventDefault();
            if (mode === 'l') apply(ev.key === 'Home' ? 0 : i1 - 1, i1, true);
            else if (mode === 'r') apply(i0, ev.key === 'Home' ? i0 + 1 : months.length, true);
            else { const span = i1 - i0; apply(ev.key === 'Home' ? 0 : months.length - span, ev.key === 'Home' ? span : months.length, true); }
            refocus(mode);
            return;
          }
          if (!step) return;
          ev.preventDefault();
          if (mode === 'l') apply(Math.min(i0 + step, i1 - 1), i1, true);
          else if (mode === 'r') apply(i0, Math.max(i1 + step, i0 + 1), true);
          else { const span = i1 - i0; const j0 = Math.max(0, Math.min(months.length - span, i0 + step)); apply(j0, j0 + span, true); }
          refocus(mode);
        });
      };
      keys(hl, 'l'); keys(hr, 'r'); keys(win, 'm');
      const reset = el('button', { type: 'button', class: 'apc-btn apc-brush-reset', text: 'Gesamter Zeitraum',
        disabled: (r.from === full.from && r.to === full.to) ? true : null,
        onclick: function () { setRange(null, true); } });
      brushBox.append(el('div', { class: 'apc-brush-row' }, [
        el('span', { class: 'apc-brush-label', text: rangeText(r) }), reset]), svg);
    }
    function refocus(mode) {
      const sel = mode === 'l' ? '.apc-brush-handle' : mode === 'r' ? '.apc-brush-handle:last-of-type' : '.apc-brush-win';
      const nodes = brushBox.querySelectorAll(sel);
      const node = mode === 'l' ? nodes[0] : nodes[nodes.length - 1];
      if (node) node.focus();
    }

    function rangeText(r) { return C.fmt.date(r.from) + ' – ' + C.fmt.date(r.to); }

    function setRange(r, fromUser) {
      if (r && full && r.from <= full.from && r.to >= full.to) r = null;
      state.range = r;
      state.userRange = true;
      render();
      if (fromUser) emit('apcharts:range', { chart: id, range: r || full });
    }

    // ---------------------------------------------------------------- render

    function render() {
      width = Math.max(260, Math.floor(body.clientWidth || host.clientWidth || 640));
      const range = currentRange();
      marks = [];
      hideTip();
      modeButtons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)); });
      tableBtn.setAttribute('aria-pressed', String(state.view === 'table'));
      card.classList.toggle('apc-narrow', width < 560);
      let empty = null;
      try {
        data = def.compute(books, { range: range, mode: state.mode, hidden: state.hidden, full: full, width: width });
        empty = def.empty ? def.empty(data, books, state) : null;
      } catch (err) {
        data = null;
        return showState('error', 'Dieses Diagramm lässt sich aus den Büchern nicht berechnen.', err.message);
      }
      card.querySelector('.apc-sub').textContent = def.subtitle ? def.subtitle(data, books, { range: range, mode: state.mode }) : '';
      foot.textContent = def.sources ? 'Berechnet aus ' + def.sources(books, state) : '';
      renderLegend(def.legend ? def.legend(data, books, state) : null);
      if (empty) return showState('empty', empty);
      card.classList.remove('apc-is-empty', 'apc-is-error');
      const chartView = state.view !== 'table';
      body.hidden = !chartView;
      tableBox.hidden = chartView;
      if (chartView) {
        const height = (typeof def.height === 'function' ? def.height(data, width) : def.height) || (width < 560 ? 240 : 280);
        const svg = s('svg', { class: 'apc-svg', width: width, height: height, viewBox: '0 0 ' + width + ' ' + height,
          role: 'group', 'aria-roledescription': 'Diagramm', 'aria-labelledby': titleId, 'aria-describedby': descId });
        svg.addEventListener('keydown', onKey);
        def.draw({ svg: svg, width: width, height: height, data: data, books: books, state: state, range: range,
          mark: register, narrow: width < 560 });
        body.replaceChildren(svg, tip);
        focusMark(Math.min(state.focus, marks.length - 1));
      } else {
        const t = def.table(data, books, state);
        tableBox.replaceChildren(el('div', { class: 'apc-table-wrap' }, el('table', null, [
          el('caption', { text: t.caption || def.title }),
          el('thead', null, el('tr', null, t.head.map(function (hd, i) {
            return el('th', { scope: 'col', class: t.num && t.num[i] ? 'apc-num' : null, text: hd });
          }))),
          el('tbody', null, t.rows.map(function (row) {
            return el('tr', null, row.map(function (c, i) {
              return el(i === 0 ? 'th' : 'td', { scope: i === 0 ? 'row' : null, class: t.num && t.num[i] ? 'apc-num' : null, text: c });
            }));
          })),
        ])));
      }
      renderBrush();
    }

    function showState(kind, message, detail) {
      card.classList.toggle('apc-is-empty', kind === 'empty');
      card.classList.toggle('apc-is-error', kind === 'error');
      body.hidden = false;
      tableBox.hidden = true;
      brushBox.hidden = true;
      body.replaceChildren(el('div', { class: 'apc-state apc-state-' + kind, role: kind === 'error' ? 'alert' : null }, [
        el('span', { class: 'apc-state-icon', 'aria-hidden': 'true', text: kind === 'error' ? '!' : '∅' }),
        el('p', { class: 'apc-state-text', text: message }),
        detail ? el('p', { class: 'apc-state-detail', text: detail }) : null,
      ]));
    }

    let ro = null;
    let lastW = 0;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(function () {
        const w = Math.floor(body.clientWidth || host.clientWidth);
        if (w && Math.abs(w - lastW) > 1) { lastW = w; render(); }
      });
      ro.observe(host);
    }
    render();
    lastW = width;

    return {
      el: card,
      id: id,
      setRange: function (r) { setRange(r && r.from ? r : null, false); },
      getRange: function () { return currentRange(); },
      setMode: function (m) { state.mode = m; render(); },
      setView: function (v) { state.view = v; render(); },
      redraw: render,
      destroy: function () { if (ro) ro.disconnect(); host.replaceChildren(); },
    };
  };

  // A loading, empty or error state in the card style, for the app to show before books are ready.
  C.state = function (host, kind, title, message) {
    host.replaceChildren(el('section', { class: 'apc-card apc-is-' + kind, 'aria-busy': kind === 'loading' ? 'true' : null }, [
      el('header', { class: 'apc-head' }, el('div', { class: 'apc-titles' }, el('h3', { class: 'apc-title', text: title || '' }))),
      el('div', { class: 'apc-body' }, kind === 'loading'
        ? el('div', { class: 'apc-skeleton', role: 'status' }, [el('span', { class: 'apc-vh', text: message || 'Wird berechnet …' }),
          el('span'), el('span'), el('span'), el('span'), el('span'), el('span'), el('span')])
        : el('div', { class: 'apc-state apc-state-' + kind, role: kind === 'error' ? 'alert' : null }, [
          el('span', { class: 'apc-state-icon', 'aria-hidden': 'true', text: kind === 'error' ? '!' : '∅' }),
          el('p', { class: 'apc-state-text', text: message || '' })])),
    ]));
  };
})(window.APCharts = window.APCharts || {});
