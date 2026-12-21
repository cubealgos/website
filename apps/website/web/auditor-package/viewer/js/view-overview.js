// SPDX-License-Identifier: Apache-2.0
// The overview: key figures of the chosen year from the books, the chart slots, open findings, company and package.
// Chart slots are filled by the chart module (viewer/charts/, issue 011) through AP.charts.mount when it is loaded
// (docs/viewer-app.md); until then each slot shows the same figures as a table, whose rows drill down the same way.
(function (AP) {
  'use strict';
  const h = AP.h;
  const S = function () { return AP.state; };

  // ------------------------------------------------------------------ chart slots

  const mounted = [];
  AP.cleanups = AP.cleanups || [];
  AP.cleanups.push(function () {
    while (mounted.length) {
      const m = mounted.pop();
      try { if (m && typeof m.destroy === 'function') m.destroy(); } catch (e) { /* a chart that fails to clean up */ }
    }
  });

  // A slot: a card with a title whose body the chart module fills, or the fallback table until it is there.
  AP.chartSlot = function (name, title, meta, fallback, o) {
    o = o || {};
    const body = h('div', { class: 'chart-body', 'data-chart': name });
    const card = AP.card(title, body, { cls: 'chart-card' + (o.wide ? ' chart-wide' : ''), meta: meta, action: o.action || null });
    card.dataset.slot = name;
    return { card: card, mount: function () {
      const ctx = Object.assign({ pkg: S().pkg, books: S().books, year: S().year, findings: S().findings,
        theme: document.documentElement.getAttribute('data-theme') || 'system', brush: false }, o.ctx || {});
      if (!o.table && AP.charts && typeof AP.charts.mount === 'function' && (!AP.charts.has || AP.charts.has(name))) {
        try {
          mounted.push(AP.charts.mount(body, name, ctx));
          body.dataset.mounted = 'chart';
          const meta = card.querySelector('.card-meta');
          if (meta) meta.remove();   // the chart's own subtitle names the period and the figures
          return;
        } catch (e) {
          body.replaceChildren();
          if (window.console) console.error(e);
        }
      }
      body.dataset.mounted = 'table';
      body.appendChild(fallback());
    } };
  };

  function drill(detail) {
    return function () { document.dispatchEvent(new CustomEvent('ap:drilldown', { detail: detail })); };
  }
  const monthRange = function (y, m) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return { from: y + '-' + mm + '-01', to: y + '-' + mm + '-' + String(last).padStart(2, '0') };
  };
  const bar = function (v, max, cls) {
    const w = max > 0 ? Math.max(0, Math.min(100, Math.round(100 * Math.abs(v) / max))) : 0;
    return h('span', { class: 'cell-bar ' + (cls || ''), 'aria-hidden': 'true' }, h('span', { style: 'width:' + w + '%' }));
  };
  const plAccounts = function (y) {
    return Array.from(S().books.byYear[y].balances.keys()).filter(AP.isPL);
  };

  function revenueTable(y) {
    const f = S().books.byYear[y];
    const max = Math.max.apply(null, f.monthly.map(function (m) { return Math.max(m.revenue, m.expenses); }).concat([1]));
    const rows = f.monthly.map(function (m) {
      const r = monthRange(y, m.month);
      return h('tr', { class: 'drill-row' },
        h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link-btn', onclick: drill({ year: y, from: r.from, to: r.to,
          accounts: plAccounts(y), label: 'Erlöse und Aufwand ' + AP.monthName[m.month - 1] + ' ' + y }) },
          AP.monthName[m.month - 1] + ' ' + y)),
        h('td', { class: 'num' }, AP.amount(m.revenue), bar(m.revenue, max, 'bar-rev')),
        h('td', { class: 'num' }, AP.amount(m.expenses), bar(m.expenses, max, 'bar-exp')),
        h('td', { class: 'num' }, AP.amount(m.revenue + m.income - m.expenses)));
    });
    return h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table compact chart-fallback' },
      h('caption', { class: 'sr-only', text: 'Erlöse, Aufwand und Ergebnis je Monat ' + y }),
      h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Monat' }), h('th', { class: 'num', scope: 'col', text: 'Erlöse' }),
        h('th', { class: 'num', scope: 'col', text: 'Aufwand' }), h('th', { class: 'num', scope: 'col', text: 'Ergebnis' }))),
      h('tbody', null, rows),
      h('tfoot', null, h('tr', null, h('th', { scope: 'row', text: 'Jahr' }), h('td', { class: 'num' }, AP.amount(f.revenue)),
        h('td', { class: 'num' }, AP.amount(f.expenses)), h('td', { class: 'num' }, AP.amount(f.result))))));
  }

  function resultTable(y) {
    const f = S().books.byYear[y];
    let cum = 0;
    return AP.table([
      { label: 'Monat', cell: function (m) { return AP.monthName[m.month - 1]; } },
      { label: 'Ergebnis', num: true, cell: function (m) { return AP.amount(m.revenue + m.income - m.expenses); } },
      { label: 'Kumuliert', num: true, cell: function (m) { cum += m.revenue + m.income - m.expenses; return AP.amount(cum); } },
    ], f.monthly, { cls: 'compact chart-fallback', caption: 'Ergebnis je Monat und kumuliert ' + y });
  }

  // Cash and bank at each month's end: the opening balance plus every posting up to that day.
  AP.cashByMonth = function (y) {
    const b = S().books;
    const out = [];
    let run = 0;
    const ps = b.postings.filter(function (p) { return p.year === y && +p.account >= 1000 && +p.account < 1300; })
      .sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : 0; });
    let i = 0;
    for (let m = 1; m <= 12; m++) {
      const end = monthRange(y, m).to;
      while (i < ps.length && ps[i].date <= end) run += ps[i++].amount;
      out.push({ month: m, balance: run });
    }
    return out;
  };

  function cashTable(y) {
    const rows = AP.cashByMonth(y);
    const max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.balance); }).concat([1]));
    return AP.table([
      { label: 'Monatsende', cell: function (r) { return AP.monthName[r.month - 1] + ' ' + y; } },
      { label: 'Kasse und Bank', num: true, cell: function (r) { return [AP.amount(r.balance), bar(r.balance, max, 'bar-cash')]; } },
    ], rows, { cls: 'compact chart-fallback', caption: 'Kasse und Bank am Monatsende ' + y });
  }

  AP.counterparties = function (y) {
    const map = new Map();
    S().books.invoices.forEach(function (inv) {
      if (!inv.date.startsWith(String(y))) return;
      const k = inv.direction + '|' + inv.counterparty;
      const e = map.get(k) || { name: inv.counterparty, direction: inv.direction, count: 0, net: 0, vouchers: [] };
      e.count++; e.net += inv.net; e.vouchers.push(inv.voucher);
      map.set(k, e);
    });
    return Array.from(map.values()).sort(function (a, b) { return b.net - a.net; });
  };

  function partnerTable(y) {
    const list = AP.counterparties(y).slice(0, 6);
    if (!list.length) return AP.empty('Keine Rechnungen ' + y, 'Die Bücher enthalten für dieses Jahr keine Rechnung.');
    const entriesOf = function (vouchers) {
      return Array.from(S().books.entries.values()).filter(function (e) { return vouchers.includes(e.voucher); })
        .map(function (e) { return e.id; });
    };
    return AP.table([
      { label: 'Geschäftspartner', cell: function (p) {
        return h('button', { type: 'button', class: 'link-btn', onclick: drill({ year: y, entries: entriesOf(p.vouchers),
          label: p.name + ' ' + y }) }, p.name);
      } },
      { label: 'Rolle', cell: function (p) { return p.direction === 'out' ? 'Kunde' : 'Lieferant'; } },
      { label: 'Rechnungen', num: true, cell: function (p) { return String(p.count); } },
      { label: 'Netto', num: true, cell: function (p) { return AP.amount(p.net); } },
    ], list, { cls: 'compact chart-fallback', caption: 'Größte Geschäftspartner ' + y });
  }

  function checksTable() {
    const fam = new Map();
    S().findings.forEach(function (f) {
      const e = fam.get(f.family) || { family: f.family, PASS: 0, FAIL: 0, 'N-A': 0 };
      e[f.verdict]++;
      fam.set(f.family, e);
    });
    return AP.table([
      { label: 'Bereich', cell: function (e) { return h('a', { href: '#/findings?verdict=ALL&family=' + encodeURIComponent(e.family), text: e.family }); } },
      { label: 'Bestanden', num: true, cell: function (e) { return String(e.PASS); } },
      { label: 'Beanstandet', num: true, cell: function (e) { return e.FAIL ? h('strong', { class: 'fail-num', text: String(e.FAIL) }) : '0'; } },
      { label: 'Nicht anwendbar', num: true, cell: function (e) { return String(e['N-A']); } },
    ], Array.from(fam.values()), { cls: 'compact chart-fallback', caption: 'Prüfergebnisse je Bereich' });
  }

  // ------------------------------------------------------------------ the page

  function kpi(label, value, o) {
    o = o || {};
    return h(o.href ? 'a' : 'div', { class: 'kpi' + (o.cls ? ' ' + o.cls : ''), href: o.href || null },
      h('p', { class: 'kpi-label' }, label),
      h('p', { class: 'kpi-value' }, value, o.unit ? h('span', { class: 'kpi-unit', text: o.unit }) : null),
      o.foot ? h('p', { class: 'kpi-foot' }, o.foot) : null);
  }
  function delta(cur, prev, y) {
    if (prev === undefined || prev === null) return null;
    const d = cur - prev;
    const sign = d > 0 ? '+' : d < 0 ? '−' : '±';
    return h('span', { class: 'delta' }, sign + AP.eurShort(Math.abs(d)) + '\u00a0€ gegenüber ' + (y - 1));
  }

  AP.views.overview = function () {
    const st = S();
    const m = st.pkg.manifest;
    const y = st.year;
    const books = st.books;
    const fails = st.findings.filter(function (f) { return f.verdict === 'FAIL'; });
    const open = st.findings.filter(AP.isOpen);
    const decided = m.checks.pass + m.checks.fail;

    const tiles = [];
    let slots = [];
    if (books && books.ok && books.byYear[y]) {
      const f = books.byYear[y];
      const p = books.byYear[y - 1];
      tiles.push(
        kpi('Umsatzerlöse', AP.eurShort(f.revenue), { unit: '€', foot: p ? delta(f.revenue, p.revenue, y) : 'erstes Geschäftsjahr', href: '#/accounts?class=revenue' }),
        kpi('Aufwendungen', AP.eurShort(f.expenses), { unit: '€', foot: p ? delta(f.expenses, p.expenses, y) : 'erstes Geschäftsjahr', href: '#/accounts?class=expense' }),
        kpi('Jahresergebnis', AP.eurShort(f.result), { unit: '€', cls: f.result < 0 ? 'kpi-neg' : 'kpi-accent',
          foot: f.result < 0 ? 'Fehlbetrag' : 'Überschuss' }),
        kpi('Eigenkapital', AP.eurShort(f.equity), { unit: '€', foot: p ? delta(f.equity, p.equity, y) : 'am 31.12.' + y }),
        kpi('Kasse und Bank', AP.eurShort(f.cash), { unit: '€', foot: f.crypto ? 'dazu Kryptowerte ' + AP.eurShort(f.crypto) + '\u00a0€' : 'am 31.12.' + y,
          href: '#/books/account/1200' }));
      slots = [
        AP.chartSlot('revenue-costs', 'Erträge und Aufwand je Monat', String(y), function () { return revenueTable(y); }, { wide: true }),
        AP.chartSlot('result', 'Ergebnis', 'je Monat und kumuliert', function () { return resultTable(y); }),
        AP.chartSlot('cash', 'Kasse und Bank', 'am Monatsende', function () { return cashTable(y); }),
        AP.chartSlot('counterparties', 'Größte Geschäftspartner', 'netto ' + y, function () { return partnerTable(y); }),
        AP.chartSlot('checks', 'Prüfergebnisse', 'je Bereich', checksTable, { table: true,
          action: AP.button('Alle Regeln', { href: '#/analytics', cls: 'btn-sm' }) }),
      ];
    } else {
      slots = [AP.chartSlot('checks', 'Prüfergebnisse', 'je Bereich', checksTable, { table: true })];
    }
    tiles.push(
      kpi('Offene Befunde', String(open.length), { cls: open.length ? 'kpi-alert' : '', href: '#/findings',
        foot: fails.length ? fails.length + ' beanstandet, ' + (fails.length - open.length) + ' erledigt' : 'keine Beanstandung' }),
      kpi('Prüfungen bestanden', String(m.checks.pass), { unit: 'von ' + decided, href: '#/findings?verdict=PASS',
        foot: m.checks.na + ' nicht anwendbar' }));

    const node = AP.page({
      eyebrow: 'Geschäftsjahr ' + y,
      title: AP.companyName(),
      sub: [h('span', { text: 'Bücher ' + m.years.join(', ') + ' · ' }),
        h('span', { class: 'verified' }, 'Alle ' + st.pkg.files.size + ' Dateien stimmen mit dem Manifest überein (SHA-256).')],
      actions: [AP.button('Befunde', { href: '#/findings', icon: 'findings' }), AP.button('Journal', { href: '#/books', icon: 'books', kind: 'primary' })],
      body: [
        h('div', { class: 'kpis', role: 'list' }, tiles.map(function (t) { t.setAttribute('role', 'listitem'); return t; })),
        books && !books.ok ? AP.card('Kennzahlen', AP.empty('Kennzahlen nicht verfügbar', books.reason +
          ' Prüfergebnisse, Dokumente und Notebooks sind vollständig verfügbar.')) : null,
        h('div', { class: 'chart-grid' }, slots.map(function (s) { return s.card; })),
        h('div', { class: 'split' },
          AP.card('Offene Befunde', open.length ? h('ul', { class: 'finding-list' }, open.slice()
            .sort(function (a, b) { return sevRank(a.severity) - sevRank(b.severity); }).slice(0, 6).map(function (f) {
              return h('li', null, h('a', { href: '#/findings/' + f.idx, class: 'finding-row' },
                AP.severityBadge(f.severity),
                h('span', { class: 'finding-main' }, h('span', { class: 'finding-title', text: f.title + (f.year ? ' ' + f.year : '') }),
                  h('span', { class: 'finding-text' }, AP.hashText(f.statement, true))),
                AP.icon('chevron', 'row-chevron')));
            })) : AP.empty('Keine offenen Befunde', fails.length ? 'Alle Beanstandungen sind als erledigt oder akzeptiert markiert.'
            : 'Keine Prüfung hat etwas beanstandet.'),
          { meta: open.length ? open.length + ' offen' : null, action: AP.button('Alle', { href: '#/findings', cls: 'btn-sm' }) }),
          AP.card('Gesellschaft', [AP.facts([
            ['Name', AP.shortName()], ['Rechtsform', m.company.legal_form], ['Sitz', m.company.seat],
            ['Anschrift', m.company.address], ['Register', [m.company.register_court, m.company.register_number].filter(Boolean).join(', ')],
            ['Steuernummer', m.company.tax_number, 'mono'], ['Finanzamt', m.company.tax_office],
            ['Geschäftsführung', (m.company.managing_directors || []).join(', ')],
          ]), AP.fictitious() ? h('p', { class: 'fictitious fictitious-card', text: AP.FICTITIOUS }) : null])),
      ],
    });
    return { area: 'overview', crumbs: [['Überblick']], title: 'Überblick', node: node,
      after: function () { slots.forEach(function (s) { s.mount(); }); } };
  };

  function sevRank(s) { return ['kritisch', 'hoch', 'mittel', 'hinweis', 'ok'].indexOf(s); }
  AP.sevRank = sevRank;
})(window.AP = window.AP || {});
