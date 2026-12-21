// SPDX-License-Identifier: Apache-2.0
// Auswertungen: every chart of the chart module on the opened package, in the application's cards, with a period
// switch, the time-range brush under each time chart, and linked ranges (a brushed range steers the other charts).
// A click on a mark opens the bookings behind it in the journal, a check cell the findings of that rule and year.
(function (AP) {
  'use strict';
  const h = AP.h;
  const S = function () { return AP.state; };

  const LAYOUT = [
    { id: 'pnl', wide: true, title: 'Erträge und Aufwand je Monat' },
    { id: 'result', title: 'Ergebnis je Monat und kumuliert' },
    { id: 'cash', title: 'Kasse und Bank' },
    { id: 'crypto', title: 'Kryptobestand je Asset' },
    { id: 'vat', title: 'Umsatzsteuer je Voranmeldungszeitraum' },
    { id: 'counterparties', title: 'Größte Geschäftspartner' },
    { id: 'coverage', title: 'Belegabdeckung der Buchungen' },
    { id: 'yoy', wide: true, title: 'Jahr gegen Jahr' },
    { id: 'checks', wide: true, title: 'Prüfergebnisse je Regel und Jahr' },
  ];

  let linked = true;
  let controllers = [];
  AP.cleanups = AP.cleanups || [];
  AP.cleanups.push(function () {
    controllers.forEach(function (c) { try { c.destroy(); } catch (e) { /* the next page shows regardless */ } });
    controllers = [];
  });

  function rangeOf(p, years) {
    return p === 'all' ? { from: years[0] + '-01-01', to: years[years.length - 1] + '-12-31' } : { from: p + '-01-01', to: p + '-12-31' };
  }

  AP.views.analytics = function (r) {
    const st = S();
    const years = st.pkg.manifest.years.slice().sort();
    const crumbs = [['Auswertungen']];
    const head = {
      eyebrow: 'Geschäftsjahre ' + years.join(' und '),
      title: 'Auswertungen',
      sub: 'Berechnet in diesem Browser aus Journal, Kontoauszügen, Rechnungen, Chain-Nachweis und Prüfergebnissen des Pakets. ' +
        'Ein Klick auf einen Balken oder Punkt zeigt die Buchungen dahinter.',
    };
    let books = null, error = null;
    if (!AP.charts || !AP.charts.available()) error = 'Das Diagrammmodul ist nicht geladen.';
    else {
      try { books = AP.charts.booksOf(st.pkg); } catch (e) { error = e.message || String(e); }
    }
    if (error) {
      return { area: 'analytics', crumbs: crumbs, title: 'Auswertungen', node: AP.page(Object.assign(head, {
        body: AP.card('Auswertungen', AP.empty('Die Bücher lassen sich nicht auswerten', h('span', { class: 'mono', text: error }),
          AP.button('Zum Journal', { href: '#/books', kind: 'primary' }))) })) };
    }

    const asked = r.q.get('range');
    let preset = asked === 'all' || years.indexOf(+asked) >= 0 ? asked
      : window.innerWidth < 640 ? String(years[years.length - 1]) : 'all';

    const presetBox = h('div', { class: 'seg', role: 'group', 'aria-label': 'Zeitraum' });
    function paintPresets() {
      presetBox.replaceChildren.apply(presetBox, ['all'].concat(years.map(String)).map(function (p) {
        return h('button', { type: 'button', class: 'seg-btn', 'data-preset': p, 'aria-pressed': String(p === preset),
          onclick: function () { apply(p); } }, p === 'all' ? 'Gesamter Zeitraum' : p);
      }));
    }
    function apply(p) {
      preset = p;
      paintPresets();
      if (p) {
        const rg = rangeOf(p, years);
        controllers.forEach(function (c) { c.setRange(rg); });
        AP.setQuery({ range: p === 'all' ? '' : p });
      }
    }
    paintPresets();
    const link = h('input', { type: 'checkbox', id: 'link-ranges', checked: linked,
      onchange: function (e) { linked = e.target.checked; } });

    const hosts = LAYOUT.map(function (l) {
      const body = h('div', { class: 'chart-body', 'data-chart': l.id });
      const card = AP.card(l.title, body, { cls: 'chart-card' + (l.wide ? ' chart-wide' : '') });
      return { l: l, body: body, card: card };
    });
    const grid = h('div', { class: 'chart-grid analytics-grid' }, hosts.map(function (x) { return x.card; }));

    grid.addEventListener('apcharts:range', function (ev) {
      const rg = ev.detail.range;
      if (linked) controllers.forEach(function (c) { if (c.id !== ev.detail.chart) c.setRange(rg); });
      const all = rangeOf('all', years);
      const match = years.find(function (y) { return rg.from === y + '-01-01' && rg.to === y + '-12-31'; });
      preset = rg.from === all.from && rg.to === all.to ? 'all' : match ? String(match) : null;
      paintPresets();
    });

    const node = AP.page(Object.assign(head, {
      body: [
        h('div', { class: 'toolbar analytics-toolbar' },
          h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Zeitraum' }), presetBox),
          h('label', { class: 'check-field', for: 'link-ranges' }, link, h('span', { text: 'Zeiträume der Diagramme koppeln' }))),
        grid,
      ],
    }));

    return { area: 'analytics', crumbs: crumbs, title: 'Auswertungen', node: node, after: function () {
      const rg = rangeOf(preset, years);
      hosts.forEach(function (x) {
        try {
          controllers.push(AP.charts.mount(x.body, x.l.id, { pkg: st.pkg, books: st.books, findings: st.findings, range: rg, headingLevel: 3 }));
        } catch (e) {
          x.body.replaceChildren(AP.empty('Diese Auswertung ließ sich nicht berechnen', h('span', { class: 'mono', text: e.message || String(e) })));
        }
      });
    } };
  };
})(window.AP = window.AP || {});
