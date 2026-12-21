// SPDX-License-Identifier: Apache-2.0
// The bridge between the application and the chart module (viewer/charts/, docs/charts.md): it implements the slot
// contract of docs/viewer-app.md, AP.charts.mount(el, name, ctx), on top of APCharts.mount, and turns a chart's
// drill-down (apcharts:drill) into the application's own one (ap:drilldown: the journal with that selection), or, for
// the check heatmap, into the findings inbox filtered by rule and year. Charts are embedded in the application's
// cards: the card carries the title, the chart its figures, legend and controls.
(function (AP) {
  'use strict';

  // Slot names of the application -> chart ids of the module.
  const SLOT = { 'revenue-costs': 'pnl', result: 'result', cash: 'cash', counterparties: 'counterparties', checks: 'checks' };
  const idOf = function (name) { return SLOT[name] || name; };
  const C = function () { return window.APCharts; };
  // The heatmap names each rule by the application's German title, not its id.
  if (window.APCharts) window.APCharts.ruleLabel = function (rule) { return AP.ruleTitle(rule); };

  // The chart module's model of a package's books, read once per opened package.
  const cache = new WeakMap();
  function booksOf(pkg) {
    if (!cache.has(pkg)) {
      let v;
      try { v = { books: C().fromPackage(pkg) }; } catch (e) { v = { error: e }; }
      cache.set(pkg, v);
    }
    const v = cache.get(pkg);
    if (v.error) throw v.error;
    return v.books;
  }

  // The application's drill-down for a chart's detail.
  function forward(d) {
    if (d.kind === 'checks') {
      const q = new URLSearchParams();
      q.set('verdict', 'ALL');
      if (d.rule) q.set('rule', d.rule);
      if (d.year) q.set('year', String(d.year));
      location.hash = '#/findings?' + q.toString();
      return;
    }
    const entries = d.entries || [];
    if (!entries.length) return;
    const years = Array.from(new Set(entries.map(function (id) { return id.slice(0, 4); })));
    document.dispatchEvent(new CustomEvent('ap:drilldown', { detail: {
      year: years.length === 1 ? +years[0] : 'all', entries: entries, label: d.label || d.title || '' } }));
  }

  function range(o) {
    if (o.range === null) return null;
    if (o.range) return o.range;
    if (o.year) return { from: o.year + '-01-01', to: o.year + '-12-31' };
    return null;
  }

  AP.charts = {
    available: function () { return !!(C() && C().mount); },
    has: function (name) {
      return !!(C() && C().list().some(function (c) { return c.id === idOf(name); }));
    },
    list: function () { return C() ? C().list() : []; },
    booksOf: booksOf,
    // ctx: {pkg, books, year, findings, theme} (docs/viewer-app.md); extra: range, brush (false hides it).
    mount: function (el, name, ctx) {
      ctx = ctx || {};
      const books = booksOf(ctx.pkg);
      const ctrl = C().mount(el, idOf(name), books, {
        embedded: true, headingLevel: ctx.headingLevel || 3, range: range(ctx), brush: ctx.brush,
      });
      ctrl.el.addEventListener('apcharts:drill', function (e) { e.stopPropagation(); forward(e.detail || {}); });
      return ctrl;
    },
    state: function (el, kind, title, message) { return C().state(el, kind, title, message); },
  };
})(window.AP = window.AP || {});
