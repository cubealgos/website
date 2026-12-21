// SPDX-License-Identifier: Apache-2.0
// The charts: each one computes its series from the books (data.js) and draws them with the runtime (runtime.js).
(function (C) {
  'use strict';
  const s = C.s, el = C.el, f = C.fmt;

  // ------------------------------------------------------------------ shared drawing

  // The plot area with a value axis: gridlines and labels for `ticks`, the zero line stronger.
  function valueFrame(ctx, lo, hi, opt) {
    opt = opt || {};
    const tk = C.ticks(lo, hi, ctx.narrow ? 4 : 5);
    const fmt = opt.fmt || f.eurAxis;
    const labels = tk.map(fmt);
    const left = Math.min(110, 10 + Math.max.apply(null, labels.map(function (l) { return l.length; })) * 6.4);
    const top = opt.top || 12, bottom = opt.bottom || 26, right = opt.right || 8;
    const x0 = left, x1 = ctx.width - right, y0 = ctx.height - bottom, y1 = top;
    const y = C.linear(tk[0], tk[tk.length - 1], y0, y1);
    const g = s('g', { class: 'apc-axis', 'aria-hidden': 'true' });
    tk.forEach(function (v, i) {
      g.append(s('line', { class: v === 0 ? 'apc-zero' : 'apc-grid', x1: x0, x2: x1, y1: y(v), y2: y(v) }));
      g.append(s('text', { class: 'apc-tick', x: x0 - 8, y: y(v) + 4, 'text-anchor': 'end', text: labels[i] }));
    });
    ctx.svg.append(g);
    return { x0: x0, x1: x1, y0: y0, y1: y1, y: y };
  }

  // Month labels under band slots; on narrow plots only every n-th, the year at January.
  function monthAxis(ctx, fr, months, band) {
    const g = s('g', { class: 'apc-axis', 'aria-hidden': 'true' });
    // A three-letter month at 11 px needs about 28 px: thin out rather than run labels together.
    const every = band >= 28 ? 1 : band >= 14 ? 2 : band >= 9.5 ? 3 : 6;
    months.forEach(function (k, i) {
      const m = Number(k.slice(5, 7));
      const cx = fr.x0 + band * (i + 0.5);
      if ((m - 1) % every === 0) {
        g.append(s('text', { class: 'apc-tick', x: cx, y: fr.y0 + 15, 'text-anchor': 'middle', text: C.MONTHS[m - 1] }));
      }
      if (m === 1 && i > 0) g.append(s('line', { class: 'apc-year-rule', x1: fr.x0 + band * i, x2: fr.x0 + band * i, y1: fr.y1, y2: fr.y0 + 20 }));
      if (m === 1 || i === 0) g.append(s('text', { class: 'apc-tick apc-tick-year', x: fr.x0 + band * i + 2, y: fr.y1 + 10, text: k.slice(0, 4) }));
    });
    ctx.svg.append(g);
  }

  // Date axis for daily series: a label at the first of selected months.
  function dateAxis(ctx, fr, x, from, to) {
    const g = s('g', { class: 'apc-axis', 'aria-hidden': 'true' });
    const months = [];
    let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
    while (y * 100 + m <= Number(to.slice(0, 4)) * 100 + Number(to.slice(5, 7))) {
      months.push(y + '-' + String(m).padStart(2, '0'));
      m++; if (m > 12) { m = 1; y++; }
    }
    const band = (fr.x1 - fr.x0) / Math.max(1, months.length);
    const every = band < 18 ? (band < 9 ? 6 : 3) : band < 30 ? 2 : 1;
    months.forEach(function (k, i) {
      const xm = x(C.ms(k + '-01'));
      const mm = Number(k.slice(5, 7));
      if (mm === 1 && i > 0) g.append(s('line', { class: 'apc-year-rule', x1: xm, x2: xm, y1: fr.y1, y2: fr.y0 + 20 }));
      if ((mm - 1) % every === 0 && xm >= fr.x0 - 1) {
        g.append(s('line', { class: 'apc-tickmark', x1: xm, x2: xm, y1: fr.y0, y2: fr.y0 + 4 }));
        g.append(s('text', { class: 'apc-tick', x: xm + 2, y: fr.y0 + 15, text: C.MONTHS[mm - 1] }));
      }
      if (mm === 1 || i === 0) g.append(s('text', { class: 'apc-tick apc-tick-year', x: Math.max(fr.x0, xm) + 2, y: fr.y1 + 10, text: k.slice(0, 4) }));
    });
    ctx.svg.append(g);
  }

  function inRange(key, r) {
    // A month key or a date against a range of dates.
    const a = key.length === 7 ? key + '-01' : key;
    const b = key.length === 7 ? C.monthEnd(key) : key;
    return b >= r.from && a <= r.to;
  }

  function rangeLabel(r) { return f.date(r.from) + ' – ' + f.date(r.to); }
  const plural = function (n, one, many) { return f.int(n) + ' ' + (n === 1 ? one : many); };
  function journalFiles(b) { return b.years.map(function (y) { return 'journal-' + y + '.csv'; }).join(', '); }

  // A check's own words read like the rest of the charts: "47.215,00 EUR" becomes "47.215,00 €".
  const prose = function (t) { return String(t).replace(/(\d) EUR\b/g, '$1\u00a0€'); };

  const COST_CLS = { staff: 'apc-s2', subcontract: 'apc-s3', rent: 'apc-s4', advice: 'apc-s5', tax: 'apc-s6', other: 'apc-other' };

  // The month slots of a range, and the band width of one.
  function monthSlots(books, range) { return books.months.filter(function (k) { return inRange(k, range); }); }

  // ------------------------------------------------------------------ 1 income and cost per month

  C.define({
    id: 'pnl', title: 'Erträge und Aufwand je Monat', time: true,
    overview: function (b) { return b.pnlMonthly().map(function (r) { return { t: C.ms(r.key + '-15'), v: r.income - r.cost }; }); },
    compute: function (b, st) {
      const rows = b.pnlMonthly().filter(function (r) { return inRange(r.key, st.range); });
      return { rows: rows, range: st.range };
    },
    subtitle: function (d) {
      const inc = d.rows.reduce(function (a, r) { return a + r.income; }, 0);
      const cost = d.rows.reduce(function (a, r) { return a + r.cost; }, 0);
      return 'Erträge ' + f.eur(inc) + ' · Aufwand ' + f.eur(cost) + ' · ' + rangeLabel(d.range);
    },
    sources: function (b) { return journalFiles(b) + ' (Erfolgskonten ab 2000, ohne Ergebnisverwendung)'; },
    legend: function () {
      return [{ id: 'income', label: 'Erträge', cls: 'apc-s1' }].concat(C.COST_CATEGORIES.map(function (c) {
        return { id: c.id, label: c.label, cls: COST_CLS[c.id] };
      }));
    },
    empty: function (d) { return d.rows.every(function (r) { return !r.income && !r.cost; }) ? 'Im gewählten Zeitraum ist nichts auf Erfolgskonten gebucht.' : null; },
    draw: function (ctx) {
      const d = ctx.data, hid = ctx.state.hidden, b = ctx.books;
      const cats = C.COST_CATEGORIES.filter(function (c) { return !hid.has(c.id); });
      const costOf = function (r) { return cats.reduce(function (a, c) { return a + Math.max(0, r[c.id]); }, 0); };
      const negOf = function (r) { return cats.reduce(function (a, c) { return a + Math.min(0, r[c.id]); }, 0); };
      const showInc = !hid.has('income');
      let hi = 0, lo = 0;
      d.rows.forEach(function (r) { hi = Math.max(hi, showInc ? r.income : 0, costOf(r)); lo = Math.min(lo, showInc ? r.income : 0, negOf(r)); });
      const fr = valueFrame(ctx, lo, hi);
      const band = (fr.x1 - fr.x0) / d.rows.length;
      const bw = Math.max(2, Math.min(24, (band - 6) / 2));
      monthAxis(ctx, fr, d.rows.map(function (r) { return r.key; }), band);
      const g = s('g', { class: 'apc-marks' });
      d.rows.forEach(function (r, i) {
        const cx = fr.x0 + band * (i + 0.5);
        const tipRows = function (focus) {
          const rows = [{ label: 'Erträge', value: f.eur(r.income), cls: 'apc-s1', strong: focus === 'income' }];
          C.COST_CATEGORIES.forEach(function (c) {
            if (r[c.id]) rows.push({ label: c.label, value: f.eur(r[c.id]), cls: COST_CLS[c.id], strong: focus === c.id, dim: hid.has(c.id) });
          });
          rows.push({ label: 'Aufwand gesamt', value: f.eur(r.cost) });
          rows.push({ label: 'Ergebnis', value: f.eurSigned(r.result), strong: true });
          return rows;
        };
        const month = C.monthLabel(r.key);
        const from = r.key + '-01', to = C.monthEnd(r.key);
        if (showInc && r.income) {
          const p = s('path', { class: 'apc-bar apc-s1', d: C.barPath(cx - bw - 1, fr.y(0), fr.y(r.income), bw, true) });
          g.append(p);
          const entries = b.entriesOf(b.select({ from: from, to: to, accounts: function (a) { return C.isPnl(a) && C.isIncome(a); } }));
          ctx.mark(p, { label: month + ', Erträge ' + f.eur(r.income), tip: { title: month, rows: tipRows('income') },
            drill: { title: 'Erträge ' + month, label: month, from: from, to: to, entries: entries } });
        }
        let up = 0, down = 0;
        const segs = cats.filter(function (c) { return r[c.id]; });
        const tops = segs.filter(function (c) { return r[c.id] > 0; });
        segs.forEach(function (c) {
          const v = r[c.id];
          let a0, a1;
          if (v > 0) { a0 = up; a1 = up + v; up = a1; } else { a0 = down; a1 = down + v; down = a1; }
          const yA = fr.y(a0), yB = fr.y(a1);
          const isTop = v > 0 && c === tops[tops.length - 1];
          // A 2px surface gap between stacked segments.
          const gap = a0 === 0 ? 0 : 1;
          const p = s('path', { class: 'apc-bar ' + COST_CLS[c.id],
            d: C.barPath(cx + 1, v > 0 ? yA - gap : yA + gap, yB, bw, isTop || v < 0) });
          g.append(p);
          const entries = b.entriesOf(b.select({ from: from, to: to, accounts: function (a) { return C.isPnl(a) && !C.isIncome(a) && b.costCategory(a) === c.id; } }));
          ctx.mark(p, { label: month + ', ' + c.label + ' ' + f.eur(v), tip: { title: month, rows: tipRows(c.id) },
            drill: { title: c.label + ' ' + month, label: month, from: from, to: to, entries: entries } });
        });
      });
      ctx.svg.append(g);
    },
    table: function (d) {
      return {
        head: ['Monat', 'Erträge'].concat(C.COST_CATEGORIES.map(function (c) { return c.label; })).concat(['Aufwand', 'Ergebnis']),
        num: [false, true, true, true, true, true, true, true, true],
        rows: d.rows.map(function (r) {
          return [C.monthLabel(r.key), f.eur(r.income)].concat(C.COST_CATEGORIES.map(function (c) { return f.eur(r[c.id]); }))
            .concat([f.eur(r.cost), f.eur(r.result)]);
        }),
      };
    },
  });

  // ------------------------------------------------------------------ 2 result per month and cumulative

  C.define({
    id: 'result', title: 'Ergebnis je Monat und kumuliert', time: true,
    overview: function (b) { return b.pnlMonthly().map(function (r) { return { t: C.ms(r.key + '-15'), v: r.cumulative }; }); },
    compute: function (b, st) {
      return { rows: b.pnlMonthly().filter(function (r) { return inRange(r.key, st.range); }), range: st.range, byYear: b.resultByYear() };
    },
    subtitle: function (d, b) {
      // Only the years the chosen range touches (the overview shows one year, the analytics page may show both).
      const shown = b.years.filter(function (y) { return d.rows.some(function (r) { return r.key.slice(0, 4) === String(y); }); });
      return (shown.length ? shown : b.years).map(function (y) { return y + ': ' + f.eurSigned(d.byYear[y]); }).join(' · ') + ' (Jahresergebnis)';
    },
    sources: function (b) { return journalFiles(b) + '; kumuliert je Geschäftsjahr, Abschlussbuchungen am 31.12.'; },
    legend: function () {
      return [{ id: 'month', label: 'Monatsergebnis (Gewinn · Verlust)', cls: 'apc-s1 apc-sw-split' },
        { id: 'cum', label: 'Kumuliert im Geschäftsjahr', cls: 'apc-s3 apc-sw-line' }];
    },
    draw: function (ctx) {
      const d = ctx.data, hid = ctx.state.hidden, b = ctx.books;
      let hi = 0, lo = 0;
      d.rows.forEach(function (r) {
        if (!hid.has('month')) { hi = Math.max(hi, r.result); lo = Math.min(lo, r.result); }
        if (!hid.has('cum')) { hi = Math.max(hi, r.cumulative); lo = Math.min(lo, r.cumulative); }
      });
      const fr = valueFrame(ctx, lo, hi);
      const band = (fr.x1 - fr.x0) / d.rows.length;
      const bw = Math.max(2, Math.min(24, band - 6));
      monthAxis(ctx, fr, d.rows.map(function (r) { return r.key; }), band);
      const g = s('g', { class: 'apc-marks' });
      if (!hid.has('month')) {
        d.rows.forEach(function (r, i) {
          if (!r.result) return;
          const cx = fr.x0 + band * (i + 0.5);
          g.append(s('path', { class: 'apc-bar ' + (r.result >= 0 ? 'apc-s1' : 'apc-neg'), d: C.barPath(cx - bw / 2, fr.y(0), fr.y(r.result), bw, true) }));
        });
      }
      const dots = [];
      if (!hid.has('cum')) {
        let path = '', prevYear = null;
        d.rows.forEach(function (r, i) {
          const cx = fr.x0 + band * (i + 0.5);
          const yr = r.key.slice(0, 4);
          path += (yr !== prevYear ? 'M' : 'L') + cx.toFixed(1) + ',' + fr.y(r.cumulative).toFixed(1);
          prevYear = yr;
        });
        g.append(s('path', { class: 'apc-line apc-s3', d: path }));
        d.rows.forEach(function (r, i) {
          const dot = s('circle', { class: 'apc-dot apc-s3', cx: fr.x0 + band * (i + 0.5), cy: fr.y(r.cumulative), r: 4 });
          dots.push(dot);
          g.append(dot);
        });
      }
      ctx.svg.append(g);
      // One hover column per month: the crosshair target.
      const hits = s('g', { class: 'apc-hits' });
      d.rows.forEach(function (r, i) {
        const month = C.monthLabel(r.key);
        const from = r.key + '-01', to = C.monthEnd(r.key);
        const col = s('rect', { class: 'apc-hit', x: fr.x0 + band * i, y: fr.y1, width: band, height: fr.y0 - fr.y1 });
        const guide = s('line', { class: 'apc-crosshair', x1: fr.x0 + band * (i + 0.5), x2: fr.x0 + band * (i + 0.5), y1: fr.y1, y2: fr.y0 });
        hits.append(guide, col);
        const entries = b.entriesOf(b.select({ from: from, to: to, accounts: C.isPnl, kinds: ['booking', 'closing'] }));
        ctx.mark(col, {
          label: month + ': Monatsergebnis ' + f.eurSigned(r.result) + ', kumuliert ' + f.eurSigned(r.cumulative),
          anchor: { x: fr.x0 + band * (i + 0.5), y: fr.y(Math.max(r.result, r.cumulative, 0)) },
          tip: { title: month, rows: [
            { label: 'Erträge', value: f.eur(r.income) }, { label: 'Aufwand', value: f.eur(r.cost) },
            { label: r.result >= 0 ? 'Monatsgewinn' : 'Monatsverlust', value: f.eurSigned(r.result), cls: r.result >= 0 ? 'apc-s1' : 'apc-neg', strong: true },
            { label: 'Kumuliert ' + r.key.slice(0, 4), value: f.eurSigned(r.cumulative), cls: 'apc-s3' }] },
          highlight: [guide].concat(dots[i] ? [dots[i]] : []),
          drill: { title: 'Erfolgsbuchungen ' + month, label: month, from: from, to: to, entries: entries },
        });
      });
      ctx.svg.append(hits);
    },
    table: function (d) {
      return { head: ['Monat', 'Erträge', 'Aufwand', 'Monatsergebnis', 'Kumuliert'], num: [false, true, true, true, true],
        rows: d.rows.map(function (r) { return [C.monthLabel(r.key), f.eur(r.income), f.eur(r.cost), f.eur(r.result), f.eur(r.cumulative)]; }) };
    },
  });

  // ------------------------------------------------------------------ 3 cash and bank over time

  const SERIES = ['apc-s1', 'apc-s2', 'apc-s3', 'apc-s4', 'apc-s5', 'apc-s6'];

  // Step series over a date range: the value before the range start carries in.
  function stepPoints(points, r) {
    let before = null;
    const inside = [];
    points.forEach(function (p) {
      if (p.date < r.from) before = p;
      else if (p.date <= r.to) inside.push(p);
    });
    return { before: before, inside: inside };
  }

  C.define({
    id: 'cash', title: 'Kasse und Bank', time: true,
    overview: function (b) {
      const ser = b.cashSeries();
      return ser.length ? ser[0].points.map(function (p) { return { t: C.ms(p.date), v: p.value }; }) : [];
    },
    compute: function (b, st) { return { series: b.cashSeries(), range: st.range }; },
    subtitle: function (d) {
      return d.series.map(function (sr) {
        const p = stepPoints(sr.points, d.range);
        const last = p.inside.length ? p.inside[p.inside.length - 1] : p.before;
        return sr.label + ' am ' + f.date(last ? last.date : d.range.to) + ': ' + f.eur(last ? last.value : 0);
      }).join(' · ');
    },
    sources: function (b) { return journalFiles(b) + ' (Konten 1000–1299); Buchungstexte aus den Kontoauszügen'; },
    legend: function (d) {
      return d.series.length > 1 ? d.series.map(function (sr, i) { return { id: sr.id, label: sr.id + ' ' + sr.label, cls: SERIES[i % 5] }; }) : null;
    },
    empty: function (d) { return d.series.length ? null : 'Diese Bücher führen kein Bank- oder Kassenkonto.'; },
    draw: function (ctx) {
      const d = ctx.data, r = ctx.range, hid = ctx.state.hidden, b = ctx.books;
      const vis = d.series.map(function (sr, i) { return { sr: sr, cls: SERIES[i % 5], p: stepPoints(sr.points, r) }; })
        .filter(function (v) { return !hid.has(v.sr.id); });
      let lo = 0, hi = 0;
      vis.forEach(function (v) {
        v.p.inside.concat(v.p.before ? [v.p.before] : []).forEach(function (p) { lo = Math.min(lo, p.value); hi = Math.max(hi, p.value); });
      });
      const fr = valueFrame(ctx, lo, hi);
      const t0 = C.ms(r.from), t1 = C.ms(r.to) + 86400000;
      const x = C.linear(t0, t1, fr.x0, fr.x1);
      dateAxis(ctx, fr, x, r.from, r.to);
      const g = s('g', { class: 'apc-marks' });
      const allDates = new Set();
      vis.forEach(function (v) {
        let path = '', area = '';
        let cur = v.p.before ? v.p.before.value : null;
        let px = fr.x0;
        if (cur != null) { path = 'M' + px + ',' + fr.y(cur); area = 'M' + px + ',' + fr.y(0) + 'L' + px + ',' + fr.y(cur); }
        v.p.inside.forEach(function (p) {
          const xx = x(C.ms(p.date));
          if (cur == null) { path += 'M' + xx + ',' + fr.y(p.value); area += 'M' + xx + ',' + fr.y(0) + 'L' + xx + ',' + fr.y(p.value); }
          else { path += 'L' + xx + ',' + fr.y(cur) + 'L' + xx + ',' + fr.y(p.value); area += 'L' + xx + ',' + fr.y(cur) + 'L' + xx + ',' + fr.y(p.value); }
          cur = p.value;
          allDates.add(p.date);
        });
        if (cur != null) {
          const end = Math.min(fr.x1, x(Math.min(t1, C.ms(b.years[b.years.length - 1] + '-12-31') + 86400000)));
          path += 'L' + end + ',' + fr.y(cur);
          area += 'L' + end + ',' + fr.y(cur) + 'L' + end + ',' + fr.y(0) + 'Z';
          g.append(s('path', { class: 'apc-area ' + v.cls, d: area }));
          g.append(s('path', { class: 'apc-line ' + v.cls, d: path }));
        }
      });
      ctx.svg.append(g);
      // Hover targets: one column per day that moves a balance, reaching halfway to its neighbours.
      const dates = Array.from(allDates).sort();
      const xs = dates.map(function (dt) { return x(C.ms(dt)); });
      const hits = s('g', { class: 'apc-hits' });
      const bankByEntry = new Map();
      b.bank.forEach(function (l) { bankByEntry.set(l.entry, l); });
      dates.forEach(function (dt, i) {
        const a = i ? (xs[i - 1] + xs[i]) / 2 : fr.x0;
        const z = i < dates.length - 1 ? (xs[i] + xs[i + 1]) / 2 : fr.x1;
        const rows = [];
        const entries = [];
        const dots = [];
        let topY = fr.y0;
        vis.forEach(function (v) {
          const pt = v.sr.points.filter(function (p) { return p.date <= dt; }).pop();
          if (!pt) return;
          rows.push({ label: v.sr.label, value: f.eur(pt.value), cls: v.cls, strong: true });
          const dot = s('circle', { class: 'apc-dot apc-focus-dot ' + v.cls, cx: xs[i], cy: fr.y(pt.value), r: 4 });
          dots.push(dot);
          g.append(dot);
          topY = Math.min(topY, fr.y(pt.value));
          if (pt.date === dt) pt.entries.forEach(function (e) { entries.push(e); });
        });
        entries.forEach(function (e) {
          const line = bankByEntry.get(e);
          const amt = b.postingsOf([e]).filter(function (p) { return p.account >= '1000' && p.account <= '1299'; })
            .reduce(function (acc, p) { return acc + p.amount; }, 0);
          if (rows.length < 8) rows.push({ label: line ? line.counterparty + (line.purpose ? ' · ' + line.purpose : '') : (b.byEntry.get(e) || [{}])[0].text || e, value: f.eurSigned(amt), dim: true });
        });
        const guide = s('line', { class: 'apc-crosshair', x1: xs[i], x2: xs[i], y1: fr.y1, y2: fr.y0 });
        const col = s('rect', { class: 'apc-hit', x: a, y: fr.y1, width: Math.max(1, z - a), height: fr.y0 - fr.y1 });
        hits.append(guide, col);
        ctx.mark(col, {
          label: f.date(dt) + ': ' + rows.filter(function (rw) { return rw.strong; }).map(function (rw) { return rw.label + ' ' + rw.value; }).join(', '),
          anchor: { x: xs[i], y: topY },
          tip: { title: f.date(dt), rows: rows, note: entries.length > 6 ? 'und weitere Buchungen' : null },
          highlight: [guide].concat(dots),
          drill: { title: 'Bewegungen am ' + f.date(dt), label: f.date(dt), from: dt, to: dt, entries: entries },
        });
      });
      ctx.svg.append(hits);
    },
    table: function (d, b) {
      const rows = [];
      d.series.forEach(function (sr) {
        stepPoints(sr.points, d.range).inside.forEach(function (p) {
          rows.push([f.date(p.date), sr.id + ' ' + sr.label, f.eur(p.value), p.entries.join(', ')]);
        });
      });
      return { head: ['Datum', 'Konto', 'Bestand', 'Buchungen'], num: [false, false, true, false], rows: rows };
    },
  });

  // ------------------------------------------------------------------ 4 crypto holdings

  C.define({
    id: 'crypto', title: 'Kryptobestand je Asset', time: true,
    modes: [{ id: 'value', label: 'Wert' }, { id: 'qty', label: 'Menge' }], modesLabel: 'Kennzahl',
    overview: function (b) {
      const pts = new Map();
      b.cryptoSeries().forEach(function (a) { a.value.forEach(function (v) { pts.set(v.date, (pts.get(v.date) || 0) + v.value); }); });
      return Array.from(pts.entries()).sort().map(function (e) { return { t: C.ms(e[0]), v: e[1] }; });
    },
    compute: function (b, st) { return { assets: b.cryptoSeries(), range: st.range, mode: st.mode }; },
    subtitle: function (d) {
      if (d.mode === 'qty') return 'Menge in den eigenen Wallets laut Chain-Nachweis, je Asset auf eigener Skala';
      return 'Marktwert (Menge × Kurs) an jedem Kursdatum; gestrichelt der Buchwert laut Journal';
    },
    sources: function (b) {
      return 'chain/transfers.csv, chain/wallets.csv, chain/prices.csv und den Asset-Konten ' +
        Object.keys(b.assets).map(function (a) { return b.assets[a] + ' (' + a + ')'; }).join(', ');
    },
    legend: function (d) {
      const items = d.assets.map(function (a, i) { return { id: a.id, label: a.id, cls: SERIES[i % 5] }; });
      if (d.mode !== 'qty') items.push({ id: 'book', label: 'Buchwert', cls: 'apc-sw-dash' });
      return items;
    },
    empty: function (d) { return d.assets.length ? null : 'Diese Bücher haben keine Kryptoseite.'; },
    height: function (d, w) { return d.mode === 'qty' ? Math.max(1, d.assets.length) * (w < 560 ? 130 : 150) + 30 : (w < 560 ? 240 : 280); },
    draw: function (ctx) {
      const d = ctx.data, r = ctx.range, hid = ctx.state.hidden, b = ctx.books;
      const vis = d.assets.map(function (a, i) { return { a: a, cls: SERIES[i % 5] }; }).filter(function (v) { return !hid.has(v.a.id); });
      const t0 = C.ms(r.from), t1 = C.ms(r.to) + 86400000;
      const g = s('g', { class: 'apc-marks' });
      const hits = s('g', { class: 'apc-hits' });
      if (d.mode === 'qty') {
        // Small multiples: one panel per asset, each on its own scale (quantities of different assets do not add).
        const panelH = (ctx.height - 30) / Math.max(1, vis.length);
        vis.forEach(function (v, pi) {
          const sub = { svg: ctx.svg, width: ctx.width, height: panelH, narrow: ctx.narrow };
          const p = stepPoints(v.a.qty, r);
          const vals = p.inside.map(function (q) { return q.value; }).concat(p.before ? [p.before.value] : [0]);
          const off = pi * panelH;
          const tk = C.ticks(Math.min.apply(null, vals), Math.max.apply(null, vals), 3);
          const labels = tk.map(function (t) { return f.num(t); });
          const left = Math.min(110, 10 + Math.max.apply(null, labels.map(function (l) { return l.length; }).concat([5])) * 6.4);
          const fr = { x0: left, x1: ctx.width - 8, y0: off + panelH - 24, y1: off + 26 };
          fr.y = C.linear(tk[0], tk[tk.length - 1], fr.y0, fr.y1);
          const ax = s('g', { class: 'apc-axis', 'aria-hidden': 'true' });
          ax.append(s('text', { class: 'apc-panel-title', x: fr.x0, y: off + 14, text: v.a.id + ' (Menge)' }));
          tk.forEach(function (t, i) {
            ax.append(s('line', { class: t === 0 ? 'apc-zero' : 'apc-grid', x1: fr.x0, x2: fr.x1, y1: fr.y(t), y2: fr.y(t) }));
            ax.append(s('text', { class: 'apc-tick', x: fr.x0 - 8, y: fr.y(t) + 4, 'text-anchor': 'end', text: labels[i] }));
          });
          ctx.svg.append(ax);
          const x = C.linear(t0, t1, fr.x0, fr.x1);
          dateAxis(sub, fr, x, r.from, r.to);
          let path = '', cur = p.before ? p.before.value : 0;
          path = 'M' + fr.x0 + ',' + fr.y(cur);
          p.inside.forEach(function (q) { const xx = x(C.ms(q.date)); path += 'L' + xx + ',' + fr.y(cur) + 'L' + xx + ',' + fr.y(q.value); cur = q.value; });
          path += 'L' + fr.x1 + ',' + fr.y(cur);
          g.append(s('path', { class: 'apc-line ' + v.cls, d: path }));
          p.inside.forEach(function (q) {
            const xx = x(C.ms(q.date));
            const unexplained = q.moves.some(function (m) { return !m.entry; });
            const dot = s('circle', { class: 'apc-dot ' + v.cls + (unexplained ? ' apc-flag' : ''), cx: xx, cy: fr.y(q.value), r: unexplained ? 6 : 4 });
            g.append(dot);
            const hit = s('circle', { class: 'apc-hit', cx: xx, cy: fr.y(q.value), r: 12 });
            hits.append(hit);
            const entries = q.moves.map(function (m) { return m.entry; }).filter(Boolean);
            ctx.mark(hit, {
              label: v.a.id + ' am ' + f.date(q.date) + ': Bestand ' + f.num(q.value) + (unexplained ? ', eine Bewegung ohne Buchung' : ''),
              anchor: { x: xx, y: fr.y(q.value) }, highlight: [dot],
              tip: { title: v.a.id + ' · ' + f.date(q.date), rows: [{ label: 'Bestand danach', value: f.num(q.value), cls: v.cls, strong: true }]
                .concat(q.moves.map(function (m) { return { label: (m.delta > 0 ? 'Zugang' : 'Abgang') + (m.entry ? ' · Buchung ' + m.entry : ' · ohne Buchung'), value: (m.delta > 0 ? '+' : '') + f.num(m.delta), dim: !!m.entry }; })),
                note: unexplained ? 'Keine Journalbuchung erklärt diese Bewegung.' : null },
              drill: { title: v.a.id + ' am ' + f.date(q.date), label: f.date(q.date), from: q.date, to: q.date, entries: entries,
                transfers: q.moves.map(function (m) { return { tx: m.tx, delta: m.delta, entry: m.entry || null }; }) },
            });
          });
        });
        ctx.svg.append(g, hits);
        return;
      }
      // Value: market value per asset at its price dates, book value as a dashed step line.
      let lo = 0, hi = 0;
      vis.forEach(function (v) {
        v.a.value.forEach(function (p) { if (inRange(p.date, r)) { hi = Math.max(hi, p.value); lo = Math.min(lo, p.value); } });
        if (!hid.has('book')) v.a.book.forEach(function (p) { if (inRange(p.date, r)) hi = Math.max(hi, p.value); });
      });
      const fr = valueFrame(ctx, lo, hi);
      const x = C.linear(t0, t1, fr.x0, fr.x1);
      dateAxis(ctx, fr, x, r.from, r.to);
      vis.forEach(function (v) {
        if (!hid.has('book') && v.a.book.length) {
          const p = stepPoints(v.a.book, r);
          let cur = p.before ? p.before.value : null, path = cur != null ? 'M' + fr.x0 + ',' + fr.y(cur) : '';
          p.inside.forEach(function (q) {
            const xx = x(C.ms(q.date));
            path += cur == null ? 'M' + xx + ',' + fr.y(q.value) : 'L' + xx + ',' + fr.y(cur) + 'L' + xx + ',' + fr.y(q.value);
            cur = q.value;
          });
          if (cur != null) { path += 'L' + fr.x1 + ',' + fr.y(cur); g.append(s('path', { class: 'apc-line apc-dash ' + v.cls, d: path })); }
        }
        const pts = v.a.value.filter(function (p) { return inRange(p.date, r); });
        if (pts.length) {
          g.append(s('path', { class: 'apc-line ' + v.cls, d: pts.map(function (p, i) { return (i ? 'L' : 'M') + x(C.ms(p.date)) + ',' + fr.y(p.value); }).join('') }));
        }
        pts.forEach(function (p, i) {
          const xx = x(C.ms(p.date)), yy = fr.y(p.value);
          const dot = s('circle', { class: 'apc-dot ' + v.cls, cx: xx, cy: yy, r: 4 });
          g.append(dot);
          const hit = s('circle', { class: 'apc-hit', cx: xx, cy: yy, r: 12 });
          hits.append(hit);
          const prev = v.a.value.filter(function (q) { return q.date < p.date; }).pop();
          const entries = v.a.account ? b.entriesOf(b.select({ from: prev ? C.iso(C.ms(prev.date) + 86400000) : b.years[0] + '-01-01', to: p.date,
            accounts: function (a) { return a === v.a.account; } })) : [];
          const delta = p.value - p.book;
          ctx.mark(hit, {
            label: v.a.id + ' am ' + f.date(p.date) + ': Marktwert ' + f.eur(p.value) + ', Buchwert ' + f.eur(p.book),
            anchor: { x: xx, y: yy }, highlight: [dot],
            tip: { title: v.a.id + ' · ' + f.date(p.date), rows: [
              { label: 'Menge', value: f.num(p.qty) }, { label: 'Kurs', value: f.eur(Math.round(p.price * 100)) },
              { label: 'Marktwert', value: f.eur(p.value), cls: v.cls, strong: true },
              { label: 'Buchwert (' + v.a.account + ')', value: f.eur(p.book), cls: 'apc-sw-dash' },
              { label: 'Stille Reserve / Last', value: f.eurSigned(delta), dim: true }] },
            drill: { title: v.a.id + ': Buchungen bis ' + f.date(p.date), label: f.date(p.date), from: prev ? prev.date : null, to: p.date, entries: entries },
          });
        });
      });
      ctx.svg.append(g, hits);
    },
    table: function (d) {
      if (d.mode === 'qty') {
        const rows = [];
        d.assets.forEach(function (a) { stepPoints(a.qty, d.range).inside.forEach(function (q) {
          rows.push([f.date(q.date), a.id, f.num(q.value), q.moves.map(function (m) { return m.entry || 'ohne Buchung'; }).join(', ')]);
        }); });
        return { head: ['Datum', 'Asset', 'Bestand', 'Buchungen'], num: [false, false, true, false], rows: rows };
      }
      const rows = [];
      d.assets.forEach(function (a) { a.value.filter(function (p) { return inRange(p.date, d.range); }).forEach(function (p) {
        rows.push([f.date(p.date), a.id, f.num(p.qty), f.eur(Math.round(p.price * 100)), f.eur(p.value), f.eur(p.book)]);
      }); });
      return { head: ['Datum', 'Asset', 'Menge', 'Kurs', 'Marktwert', 'Buchwert'], num: [false, false, true, true, true, true], rows: rows };
    },
  });

  // ------------------------------------------------------------------ 5 VAT per return period

  C.define({
    id: 'vat', title: 'Umsatzsteuer je Voranmeldungszeitraum', time: true,
    overview: function (b) { return b.vatPeriods().map(function (p) { return { t: C.ms(p.from) + 40 * 86400000, v: p.due }; }); },
    compute: function (b, st) { return { periods: b.vatPeriods().filter(function (p) { return p.to >= st.range.from && p.from <= st.range.to; }), range: st.range }; },
    subtitle: function (d) {
      const off = d.periods.filter(function (p) { return p.diff; });
      const due = d.periods.reduce(function (a, p) { return a + p.due; }, 0);
      return 'Zahllast laut Buchungen ' + f.eur(due) + (off.length ? ' · ' + plural(off.length, 'Zeitraum weicht', 'Zeiträume weichen') + ' von der Anmeldung ab' : ' · alle Anmeldungen stimmen');
    },
    sources: function (b) { return journalFiles(b) + ' (Steuerschlüssel USt19, VSt19, RC-USt19, RC-VSt19) und filings.csv'; },
    legend: function () {
      return [{ id: 'due', label: 'Zahllast laut Buchungen', cls: 'apc-s1' }, { id: 'filed', label: 'Angemeldet', cls: 'apc-sw-tick' },
        { id: 'diff', label: 'Abweichung', cls: 'apc-sw-flag', static: true }];
    },
    empty: function (d) { return d.periods.length ? null : 'Kein Voranmeldungszeitraum im gewählten Zeitraum.'; },
    draw: function (ctx) {
      const d = ctx.data, hid = ctx.state.hidden, b = ctx.books;
      let lo = 0, hi = 0;
      d.periods.forEach(function (p) {
        if (!hid.has('due')) { lo = Math.min(lo, p.due); hi = Math.max(hi, p.due); }
        if (!hid.has('filed') && p.filed != null) { lo = Math.min(lo, p.filed); hi = Math.max(hi, p.filed); }
      });
      const fr = valueFrame(ctx, lo, hi);
      const band = (fr.x1 - fr.x0) / d.periods.length;
      const bw = Math.max(4, Math.min(24, band - 8));
      const ax = s('g', { class: 'apc-axis', 'aria-hidden': 'true' });
      d.periods.forEach(function (p, i) {
        ax.append(s('text', { class: 'apc-tick', x: fr.x0 + band * (i + 0.5), y: fr.y0 + 15, 'text-anchor': 'middle',
          text: band < 46 ? p.label.split(' ')[0] : p.label }));
        if (i && p.key.slice(0, 4) !== d.periods[i - 1].key.slice(0, 4)) {
          ax.append(s('line', { class: 'apc-year-rule', x1: fr.x0 + band * i, x2: fr.x0 + band * i, y1: fr.y1, y2: fr.y0 + 20 }));
        }
        if (!i || p.key.slice(0, 4) !== d.periods[i - 1].key.slice(0, 4)) ax.append(s('text', { class: 'apc-tick apc-tick-year', x: fr.x0 + band * i + 2, y: fr.y1 + 10, text: p.key.slice(0, 4) }));
      });
      ctx.svg.append(ax);
      const g = s('g', { class: 'apc-marks' });
      d.periods.forEach(function (p, i) {
        const cx = fr.x0 + band * (i + 0.5);
        const parts = [];
        if (!hid.has('due') && p.due) {
          const bar = s('path', { class: 'apc-bar apc-s1' + (p.diff ? ' apc-flag' : ''), d: C.barPath(cx - bw / 2, fr.y(0), fr.y(p.due), bw, true) });
          g.append(bar); parts.push(bar);
        }
        if (!hid.has('filed') && p.filed != null) {
          const tick = s('line', { class: 'apc-filed', x1: cx - bw / 2 - 5, x2: cx + bw / 2 + 5, y1: fr.y(p.filed), y2: fr.y(p.filed) });
          g.append(tick); parts.push(tick);
        }
        const hit = s('rect', { class: 'apc-hit', x: fr.x0 + band * i, y: fr.y1, width: band, height: fr.y0 - fr.y1 });
        const rows = [
          { label: 'Umsatzsteuer', value: f.eur(p.output) }, { label: 'Vorsteuer', value: f.eur(-p.input) },
          { label: p.due >= 0 ? 'Zahllast' : 'Erstattung', value: f.eur(p.due), cls: 'apc-s1', strong: true },
          { label: 'Angemeldet' + (p.filedDate ? ' am ' + f.date(p.filedDate) : ''), value: p.filed == null ? 'keine Anmeldung' : f.eur(p.filed), cls: 'apc-sw-tick' },
        ];
        if (p.diff) rows.push({ label: 'Abweichung', value: f.eurSigned(p.diff), strong: true });
        ctx.svg.append(hit);
        ctx.mark(hit, {
          label: p.label + ': Zahllast laut Buchungen ' + f.eur(p.due) + ', angemeldet ' + (p.filed == null ? 'nichts' : f.eur(p.filed)) + (p.diff ? ', Abweichung ' + f.eurSigned(p.diff) : ''),
          anchor: { x: cx, y: fr.y(Math.max(p.due, p.filed || 0, 0)) }, highlight: parts,
          tip: { title: p.label, rows: rows, note: p.diff ? 'Die Anmeldung weicht von den gebuchten Steuerbeträgen ab.' : null },
          drill: { title: 'Steuerbuchungen ' + p.label, label: p.label, from: p.from, to: p.to, entries: p.entries },
        });
      });
      ctx.svg.insertBefore(g, ctx.svg.querySelector('.apc-hit'));
    },
    table: function (d) {
      return { head: ['Zeitraum', 'Umsatzsteuer', 'Vorsteuer', 'Zahllast', 'Angemeldet', 'Abweichung'], num: [false, true, true, true, true, true],
        rows: d.periods.map(function (p) { return [p.label, f.eur(p.output), f.eur(p.input), f.eur(p.due), p.filed == null ? '–' : f.eur(p.filed), p.diff == null ? '–' : f.eur(p.diff)]; }) };
    },
  });

  // ------------------------------------------------------------------ 6 top counterparties

  C.define({
    id: 'counterparties', title: 'Größte Geschäftspartner',
    modes: [{ id: 'out', label: 'Kunden' }, { id: 'in', label: 'Lieferanten' }], modesLabel: 'Richtung',
    compute: function (b, st) {
      const list = b.counterparties(st.mode, st.range.from, st.range.to, st.width < 560 ? 5 : 7);
      return { list: list, range: st.range, mode: st.mode, total: list.reduce(function (a, g) { return a + g.net; }, 0) };
    },
    subtitle: function (d) {
      return (d.mode === 'out' ? 'Ausgangsrechnungen' : 'Eingangsrechnungen') + ', netto ' + f.eur(d.total) + ' · ' + rangeLabel(d.range);
    },
    sources: function () { return 'books/invoices.csv (Nettobeträge nach Rechnungsdatum)'; },
    empty: function (d) { return d.list.length ? null : 'Keine ' + (d.mode === 'out' ? 'Ausgangs' : 'Eingangs') + 'rechnungen im gewählten Zeitraum.'; },
    height: function (d) { return 16 + d.list.length * 44; },
    draw: function (ctx) {
      const d = ctx.data, b = ctx.books;
      const max = Math.max.apply(null, d.list.map(function (g) { return g.net; }).concat([1]));
      const x0 = 0, x1 = ctx.width - (ctx.narrow ? 92 : 120);
      const x = C.linear(0, max, x0, x1);
      const cls = d.mode === 'out' ? 'apc-s1' : 'apc-s2';
      const g = s('g', { class: 'apc-marks' });
      d.list.forEach(function (c, i) {
        const top = 8 + i * 44;
        g.append(s('text', { class: 'apc-label', x: 0, y: top + 12, text: c.label }));
        const w = Math.max(2, x(c.net) - x0);
        const bar = s('path', { class: 'apc-bar ' + (c.other ? 'apc-other' : cls), d: hbar(x0, top + 19, w, 14) });
        g.append(bar);
        g.append(s('text', { class: 'apc-value', x: x0 + w + 8, y: top + 31, text: f.eurAxis(c.net) }));
        const hit = s('rect', { class: 'apc-hit', x: 0, y: top, width: ctx.width, height: 40 });
        g.append(hit);
        ctx.mark(hit, {
          label: c.label + ': ' + plural(c.count, 'Rechnung', 'Rechnungen') + ', netto ' + f.eur(c.net) + ', brutto ' + f.eur(c.gross),
          anchor: { x: x0 + w, y: top + 18 }, highlight: [bar],
          tip: { title: c.label, rows: [
            { label: 'Rechnungen', value: f.int(c.count) }, { label: 'Netto', value: f.eur(c.net), cls: c.other ? 'apc-other' : cls, strong: true },
            { label: 'Brutto', value: f.eur(c.gross) }, { label: 'Anteil', value: f.pct(d.total ? c.net / d.total : 0) }] },
          drill: { title: c.label, label: c.label, from: d.range.from, to: d.range.to, entries: b.entriesForVouchers(c.vouchers), vouchers: c.vouchers },
        });
      });
      ctx.svg.append(g);
    },
    table: function (d) {
      return { head: ['Geschäftspartner', 'Rechnungen', 'Netto', 'Brutto', 'Anteil'], num: [false, true, true, true, true],
        rows: d.list.map(function (c) { return [c.label, f.int(c.count), f.eur(c.net), f.eur(c.gross), f.pct(d.total ? c.net / d.total : 0)]; }) };
    },
  });

  function hbar(x, y, w, h) {
    const r = Math.min(4, w / 2, h / 2);
    return 'M' + x + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) +
      'V' + (y + h - r) + 'Q' + (x + w) + ',' + (y + h) + ' ' + (x + w - r) + ',' + (y + h) + 'H' + x + 'Z';
  }

  // ------------------------------------------------------------------ 7 voucher coverage

  const COVER = [
    { id: 'present', label: 'Beleg im Paket', cls: 'apc-s1' },
    { id: 'missing', label: 'Beleg fehlt', cls: 'apc-warn' },
    { id: 'none', label: 'Kein Beleg genannt', cls: 'apc-s3' },
  ];

  C.define({
    id: 'coverage', title: 'Belegabdeckung der Buchungen', time: true,
    overview: function (b) { return b.voucherCoverage().map(function (r) { return { t: C.ms(r.key + '-15'), v: r.present.length + r.missing.length + r.none.length }; }); },
    compute: function (b, st) {
      const rows = b.voucherCoverage().filter(function (r) { return inRange(r.key, st.range); });
      const sum = function (k) { return rows.reduce(function (a, r) { return a + r[k].length; }, 0); };
      return { rows: rows, range: st.range, present: sum('present'), missing: sum('missing'), none: sum('none') };
    },
    subtitle: function (d) {
      const total = d.present + d.missing + d.none;
      if (!total) return 'Keine Buchungen im gewählten Zeitraum';
      return f.pct(d.present / total) + ' von ' + plural(total, 'Buchung', 'Buchungen') + ' belegt' +
        (d.missing ? ' · ' + plural(d.missing, 'Beleg fehlt', 'Belege fehlen') : '') + (d.none ? ' · ' + plural(d.none, 'Buchung', 'Buchungen') + ' ohne Beleg' : '');
    },
    sources: function (b) { return journalFiles(b) + ' (Laufende und Abschlussbuchungen) gegen vouchers/ im Paket'; },
    legend: function () { return COVER.map(function (c) { return { id: c.id, label: c.label, cls: c.cls }; }); },
    empty: function (d) { return d.present + d.missing + d.none ? null : 'Im gewählten Zeitraum gibt es keine Buchungen.'; },
    draw: function (ctx) {
      const d = ctx.data, hid = ctx.state.hidden;
      const cats = COVER.filter(function (c) { return !hid.has(c.id); });
      const hi = Math.max.apply(null, d.rows.map(function (r) { return cats.reduce(function (a, c) { return a + r[c.id].length; }, 0); }).concat([1]));
      const fr = valueFrame(ctx, 0, hi, { fmt: function (v) { return f.int(v); } });
      const band = (fr.x1 - fr.x0) / d.rows.length;
      const bw = Math.max(2, Math.min(24, band - 6));
      monthAxis(ctx, fr, d.rows.map(function (r) { return r.key; }), band);
      const g = s('g', { class: 'apc-marks' });
      d.rows.forEach(function (r, i) {
        const cx = fr.x0 + band * (i + 0.5);
        const month = C.monthLabel(r.key);
        const segs = cats.filter(function (c) { return r[c.id].length; });
        let acc = 0;
        segs.forEach(function (c, j) {
          const n = r[c.id].length;
          const p = s('path', { class: 'apc-bar ' + c.cls, d: C.barPath(cx - bw / 2, fr.y(acc) - (acc ? 1 : 0), fr.y(acc + n), bw, j === segs.length - 1) });
          acc += n;
          g.append(p);
          ctx.mark(p, {
            label: month + ', ' + c.label + ': ' + plural(n, 'Buchung', 'Buchungen'),
            tip: { title: month, rows: COVER.map(function (cc) { return { label: cc.label, value: f.int(r[cc.id].length), cls: cc.cls, strong: cc.id === c.id }; }) },
            drill: { title: c.label + ' · ' + month, label: month, from: r.key + '-01', to: C.monthEnd(r.key), entries: r[c.id] },
          });
        });
      });
      ctx.svg.append(g);
    },
    table: function (d) {
      return { head: ['Monat', 'Beleg im Paket', 'Beleg fehlt', 'Kein Beleg genannt', 'Fehlende Belege'], num: [false, true, true, true, false],
        rows: d.rows.map(function (r) { return [C.monthLabel(r.key), f.int(r.present.length), f.int(r.missing.length), f.int(r.none.length), r.missing.concat(r.none).join(', ') || '–']; }) };
    },
  });

  // ------------------------------------------------------------------ 8 check results per rule and year (heatmap)

  const VERDICT = { PASS: { cls: 'apc-pass', sym: '✓', label: 'Bestanden' }, FAIL: { cls: 'apc-fail', sym: '✕', label: 'Befund' }, 'N-A': { cls: 'apc-na', sym: '–', label: 'Nicht anwendbar' } };

  C.define({
    id: 'checks', title: 'Prüfergebnisse je Regel und Jahr',
    modes: [{ id: 'all', label: 'Alle Regeln' }, { id: 'fail', label: 'Nur Befunde' }], modesLabel: 'Regeln',
    compute: function (b, st) {
      const m = b.checkMatrix();
      let rules = m.rules;
      if (st.mode === 'fail') rules = rules.filter(function (r) { return m.columns.some(function (c) { const x = m.cell(r, c); return x && x.verdict === 'FAIL'; }); });
      rules = rules.filter(function (r) {
        return m.columns.some(function (c) { const x = m.cell(r, c); return x && !st.hidden.has(x.verdict); });
      });
      const counts = { PASS: 0, FAIL: 0, 'N-A': 0 };
      b.results.forEach(function (r) { counts[r.verdict]++; });
      return { m: m, rules: rules, counts: counts, mode: st.mode };
    },
    subtitle: function (d) {
      return plural(d.counts.PASS, 'bestanden', 'bestanden') + ' · ' + plural(d.counts.FAIL, 'Befund', 'Befunde') + ' · ' + f.int(d.counts['N-A']) + ' nicht anwendbar';
    },
    sources: function () { return 'checks/results.json'; },
    legend: function () { return ['PASS', 'FAIL', 'N-A'].map(function (v) { return { id: v, label: VERDICT[v].label, cls: 'apc-sw-cell ' + VERDICT[v].cls }; }); },
    empty: function (d) { return d.rules.length ? null : (d.mode === 'fail' ? 'Keine Befunde: jede Regel ist bestanden oder nicht anwendbar.' : 'Keine Prüfergebnisse im Paket.'); },
    height: function (d) { return 34 + d.rules.length * 26; },
    draw: function (ctx) {
      const d = ctx.data, b = ctx.books, hid = ctx.state.hidden;
      const cols = d.m.columns;
      // A rule's row label: its name from the host (C.ruleLabel, the app's German rule titles), else its id.
      const name = function (r) { return C.ruleLabel ? C.ruleLabel(r) : r; };
      const mono = !C.ruleLabel;
      const longest = Math.max.apply(null, d.rules.map(function (r) { return name(r).length; }));
      const perChar = mono ? 7.4 : 6.6;
      const labelW = ctx.narrow ? Math.min(ctx.width * 0.5, longest * (mono ? 6.3 : 6) + 8) : Math.min(260, longest * perChar + 12);
      const cw = Math.min(200, (ctx.width - labelW) / cols.length);
      const g = s('g', { class: 'apc-marks' });
      cols.forEach(function (c, j) {
        g.append(s('text', { class: 'apc-tick apc-col-head', x: labelW + cw * (j + 0.5), y: 18, 'text-anchor': 'middle', text: c === null ? (ctx.narrow ? 'übergr.' : 'jahresübergreifend') : String(c) }));
      });
      d.rules.forEach(function (rule, i) {
        const y = 30 + i * 26;
        const full = name(rule);
        const fits = Math.floor((labelW - 8) / (ctx.narrow ? (mono ? 6.3 : 6) : perChar));
        const text = full.length > fits ? full.slice(0, Math.max(1, fits - 1)).trimEnd() + '…' : full;
        const lab = s('text', { class: 'apc-label' + (mono ? ' apc-mono' : '') + (ctx.narrow ? (mono ? ' apc-mono-sm' : ' apc-label-sm') : ''), x: 0, y: y + 16, text: text });
        if (text !== full) lab.append(s('title', { text: full }));
        g.append(lab);
        cols.forEach(function (c, j) {
          const cell = d.m.cell(rule, c);
          const x = labelW + cw * j + 2;
          if (!cell || hid.has(cell.verdict)) {
            g.append(s('rect', { class: 'apc-cell apc-none', x: x, y: y + 2, width: cw - 4, height: 22, rx: 2 }));
            return;
          }
          const v = VERDICT[cell.verdict];
          const rect = s('rect', { class: 'apc-cell ' + v.cls, x: x, y: y + 2, width: cw - 4, height: 22, rx: 2 });
          const sym = s('text', { class: 'apc-cell-sym ' + v.cls, x: x + (cw - 4) / 2, y: y + 17, 'text-anchor': 'middle', text: v.sym });
          g.append(rect, sym);
          const first = cell.results[0];
          ctx.mark(rect, {
            label: full + ', ' + (c === null ? 'jahresübergreifend' : c) + ': ' + v.label + '. ' + prose(first.statement),
            anchor: { x: x + cw / 2, y: y }, grid: { r: i, c: j }, highlight: [rect, sym],
            tip: { title: full + ' · ' + (c === null ? 'jahresübergreifend' : c), rows: [{ label: v.label, value: first.norm || '', cls: 'apc-sw-cell ' + v.cls, strong: true }],
              note: cell.results.map(function (r) { return prose(r.statement); }).join(' ') },
            drill: { title: full + ' · ' + (c === null ? 'jahresübergreifend' : c), label: full, kind: 'checks', rule: rule, year: c,
              results: cell.results, entries: b.entriesInResults(cell.results) },
          });
        });
      });
      ctx.svg.append(g);
    },
    table: function (d) {
      const cols = d.m.columns;
      return { head: ['Regel'].concat(cols.map(function (c) { return c === null ? 'jahresübergreifend' : String(c); })), num: [],
        rows: d.rules.map(function (r) { return [C.ruleLabel ? C.ruleLabel(r) : r].concat(cols.map(function (c) { const x = d.m.cell(r, c); return x ? VERDICT[x.verdict].sym + ' ' + VERDICT[x.verdict].label : '–'; })); }) };
    },
  });

  // ------------------------------------------------------------------ 9 year against year

  const METRIC = { income: 'Erträge', cost: 'Aufwand', result: 'Ergebnis' };

  C.define({
    id: 'yoy', title: 'Jahr gegen Jahr',
    modes: [{ id: 'income', label: 'Erträge' }, { id: 'cost', label: 'Aufwand' }, { id: 'result', label: 'Ergebnis' }], modesLabel: 'Kennzahl',
    compute: function (b, st) { return { years: b.yearOverYear(), mode: st.mode }; },
    subtitle: function (d) {
      const totals = d.years.map(function (y) { return { y: y.year, v: y.months[11][d.mode] }; });
      let txt = METRIC[d.mode] + ' kumuliert über das Geschäftsjahr: ' + totals.map(function (t) { return t.y + ' ' + f.eur(t.v); }).join(' · ');
      if (totals.length > 1) {
        const a = totals[totals.length - 2].v, z = totals[totals.length - 1].v;
        if (a) txt += ' (' + (z - a >= 0 ? '+' : '') + f.pct((z - a) / Math.abs(a)) + ')';
      }
      return txt;
    },
    sources: function (b) { return journalFiles(b); },
    legend: function (d) {
      return d.years.slice().reverse().map(function (y, i) { return { id: String(y.year), label: String(y.year), cls: SERIES[i % 5] }; });
    },
    draw: function (ctx) {
      const d = ctx.data, hid = ctx.state.hidden, k = d.mode;
      const ys = d.years.slice().reverse().map(function (y, i) { return { y: y, cls: SERIES[i % 5] }; }).filter(function (v) { return !hid.has(String(v.y.year)); });
      let lo = 0, hi = 0;
      ys.forEach(function (v) { v.y.months.forEach(function (m) { lo = Math.min(lo, m[k]); hi = Math.max(hi, m[k]); }); });
      const fr = valueFrame(ctx, lo, hi, { right: ctx.narrow ? 44 : 52 });
      const band = (fr.x1 - fr.x0) / 12;
      const ax = s('g', { class: 'apc-axis', 'aria-hidden': 'true' });
      C.MONTHS.forEach(function (m, i) {
        ax.append(s('text', { class: 'apc-tick', x: fr.x0 + band * (i + 0.5), y: fr.y0 + 15, 'text-anchor': 'middle', text: band < 24 ? m.slice(0, 1) : m }));
      });
      ctx.svg.append(ax);
      const g = s('g', { class: 'apc-marks' });
      const dots = [];
      ys.forEach(function (v) {
        g.append(s('path', { class: 'apc-line ' + v.cls, d: v.y.months.map(function (m, i) { return (i ? 'L' : 'M') + (fr.x0 + band * (i + 0.5)) + ',' + fr.y(m[k]); }).join('') }));
        const last = v.y.months[11];
        g.append(s('text', { class: 'apc-end-label', x: fr.x0 + band * 11.5 + 8, y: fr.y(last[k]) + 4, text: String(v.y.year) }));
        dots.push(v.y.months.map(function (m, i) {
          const dot = s('circle', { class: 'apc-dot apc-focus-dot ' + v.cls, cx: fr.x0 + band * (i + 0.5), cy: fr.y(m[k]), r: 4 });
          g.append(dot);
          return dot;
        }));
      });
      ctx.svg.append(g);
      const hits = s('g', { class: 'apc-hits' });
      const b = ctx.books;
      C.MONTHS.forEach(function (mn, i) {
        const guide = s('line', { class: 'apc-crosshair', x1: fr.x0 + band * (i + 0.5), x2: fr.x0 + band * (i + 0.5), y1: fr.y1, y2: fr.y0 });
        const col = s('rect', { class: 'apc-hit', x: fr.x0 + band * i, y: fr.y1, width: band, height: fr.y0 - fr.y1 });
        hits.append(guide, col);
        const rows = ys.map(function (v) {
          const m = v.y.months[i];
          return { label: v.y.year + ' bis Ende ' + mn, value: f.eur(m[k]), cls: v.cls, strong: true };
        });
        if (ys.length > 1) rows.push({ label: 'Differenz', value: f.eurSigned(ys[0].y.months[i][k] - ys[1].y.months[i][k]) });
        const entries = [];
        ys.forEach(function (v) {
          const key = v.y.months[i].key;
          b.entriesOf(b.select({ from: key + '-01', to: C.monthEnd(key), kinds: ['booking', 'closing'],
            accounts: k === 'income' ? function (a) { return C.isPnl(a) && C.isIncome(a); } : k === 'cost' ? function (a) { return C.isPnl(a) && !C.isIncome(a); } : C.isPnl }))
            .forEach(function (e) { entries.push(e); });
        });
        ctx.mark(col, {
          label: mn + ': ' + rows.map(function (r) { return r.label + ' ' + r.value; }).join(', '),
          anchor: { x: fr.x0 + band * (i + 0.5), y: Math.min.apply(null, ys.map(function (v) { return fr.y(v.y.months[i][k]); }).concat([fr.y0])) },
          tip: { title: METRIC[k] + ' kumuliert · ' + mn, rows: rows }, highlight: [guide].concat(dots.map(function (row) { return row[i]; })),
          drill: { title: METRIC[k] + ' im ' + mn + ' (' + ys.map(function (v) { return v.y.year; }).join(', ') + ')', label: mn, entries: entries },
        });
      });
      ctx.svg.append(hits);
    },
    table: function (d) {
      const k = d.mode;
      return { head: ['Monat'].concat(d.years.map(function (y) { return METRIC[k] + ' ' + y.year + ' kumuliert'; })), num: [false].concat(d.years.map(function () { return true; })),
        rows: C.MONTHS.map(function (m, i) { return [m].concat(d.years.map(function (y) { return f.eur(y.months[i][k]); })); }) };
    },
  });

  // ------------------------------------------------------------------ key figures (tiles, not a chart)

  // Tiles of one year's key figures with the change against the year before.
  C.mountKeyFigures = function (host, books, year) {
    year = year || books.years[books.years.length - 1];
    const k = books.keyFigures(year);
    const prev = books.years.indexOf(year) > 0 ? books.keyFigures(year - 1) : null;
    const delta = function (a, z) {
      if (!prev) return null;
      const dlt = z - a;
      return el('span', { class: 'apc-kpi-delta', text: (dlt >= 0 ? '▲ ' : '▼ ') + f.eurSigned(dlt) + ' zu ' + (year - 1) });
    };
    const tile = function (label, value, extra, cls) {
      return el('div', { class: 'apc-kpi' + (cls ? ' ' + cls : '') }, [el('p', { class: 'apc-kpi-label', text: label }),
        el('p', { class: 'apc-kpi-value', text: value }), extra]);
    };
    host.replaceChildren(el('div', { class: 'apc-kpis', role: 'group', 'aria-label': 'Kennzahlen ' + year }, [
      tile('Erträge ' + year, f.eur(k.income), delta(prev && prev.income, k.income)),
      tile('Aufwand ' + year, f.eur(k.cost), delta(prev && prev.cost, k.cost)),
      tile(k.result >= 0 ? 'Jahresüberschuss' : 'Jahresfehlbetrag', f.eur(k.result), delta(prev && prev.result, k.result)),
      tile('Bank am 31.12.', f.eur(k.cash), delta(prev && prev.cash, k.cash)),
      tile('Belegabdeckung', k.coverage == null ? '–' : f.pct(k.coverage), el('span', { class: 'apc-kpi-delta', text: plural(k.entries, 'Buchung', 'Buchungen') })),
      tile('Befunde', f.int(k.fails), el('span', { class: 'apc-kpi-delta', text: 'von ' + plural(k.checks, 'Prüfung', 'Prüfungen') }), k.fails ? 'apc-kpi-fail' : null),
    ]));
    return k;
  };
})(window.APCharts = window.APCharts || {});
