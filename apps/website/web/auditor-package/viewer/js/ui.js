// SPDX-License-Identifier: Apache-2.0
// cubealgos.de patch (apps/website/auditor_package/logbuch-no-storage.patch): the site stores nothing on the
// visitor's device (decision 9, § 25 TDDDG). `noStorageOnCubealgosDe` is undeclared on purpose: every access
// throws inside its try, so theme and review status last for this page view only.
// Building blocks of the application's pages: icons, page headers, cards, empty states, sortable tables, badges,
// links into the books, and the findings model (severity, local review status). DOM only through AP.h.
(function (AP) {
  'use strict';
  const h = AP.h;
  const SVG = 'http://www.w3.org/2000/svg';
  AP.views = AP.views || {};

  // ------------------------------------------------------------------ icons (own line icons, 16 px, currentColor)

  const ICONS = {
    overview: 'M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z',
    findings: 'M12 3l9 16H3zM12 10v4M12 17v.5',
    books: 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3zM4 17a3 3 0 0 1 3-3h11M8 8h6',
    vouchers: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
    documents: 'M4 5h16v14H4zM4 9h16M9 9v10',
    notebooks: 'M5 4h14v16H5zM9 4v16M12 8h4M12 12h4',
    integrity: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8.5 12l2.5 2.5L16 9.5',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20',
    open: 'M4 7h6l2 2h8v10H4zM12 16v-5M9.5 13.5L12 11l2.5 2.5',
    menu: 'M4 7h16M4 12h16M4 17h16',
    close: 'M6 6l12 12M18 6L6 18',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
    system: 'M4 5h16v11H4zM9 20h6M12 16v4',
    download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14',
    copy: 'M9 9h10v11H9zM5 15V4h10',
    chevron: 'M9 6l6 6-6 6',
    back: 'M15 6l-6 6 6 6',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    filter: 'M4 5h16l-6 7v6l-4 2v-8z',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    chain: 'M7 7h4v4H7zM13 13h4v4h-4zM11 9h4v4',
    law: 'M12 4v16M6 20h12M5 8h14M7 8l-3 6a3 3 0 0 0 6 0zM17 8l-3 6a3 3 0 0 0 6 0z',
    bank: 'M3 10l9-6 9 6M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18',
    file: 'M6 3h9l4 4v14H6zM15 3v4h4',
    analytics: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  };
  AP.icon = function (name, cls) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', ICONS[name] || ICONS.file);
    svg.appendChild(p);
    return svg;
  };

  // ------------------------------------------------------------------ page parts

  // A page: {crumbs: [[label, href]...], title, sub, actions, body: [...]}
  AP.page = function (o) {
    return h('div', { class: 'page' + (o.wide ? ' page-wide' : '') },
      h('header', { class: 'page-head' },
        h('div', { class: 'page-title' },
          o.eyebrow ? h('p', { class: 'eyebrow', text: o.eyebrow }) : null,
          h('h1', { class: o.titleClass || null }, o.title),
          o.sub ? h('p', { class: 'page-sub' }, o.sub) : null,
          AP.fictitious && AP.fictitious() ? h('p', { class: 'fictitious', text: AP.FICTITIOUS }) : null),
        o.actions ? h('div', { class: 'page-actions' }, o.actions) : null),
      o.body);
  };

  AP.card = function (title, body, o) {
    o = o || {};
    return h('section', { class: 'card' + (o.cls ? ' ' + o.cls : ''), 'aria-label': typeof title === 'string' ? title : null },
      title ? h('header', { class: 'card-head' }, h('h2', { class: 'card-title' }, title),
        o.meta ? h('span', { class: 'card-meta' }, o.meta) : null,
        o.action || null) : null,
      h('div', { class: 'card-body' + (o.flush ? ' flush' : '') }, body));
  };

  AP.empty = function (title, text, action) {
    return h('div', { class: 'empty', role: 'status' },
      h('p', { class: 'empty-title', text: title }),
      text ? h('p', { class: 'empty-text' }, text) : null,
      action || null);
  };

  AP.button = function (label, o) {
    o = o || {};
    return h(o.href ? 'a' : 'button', {
      type: o.href ? null : 'button', href: o.href || null, class: 'btn ' + (o.kind ? 'btn-' + o.kind : 'btn-quiet') +
        (o.cls ? ' ' + o.cls : ''), onclick: o.onclick || null, download: o.download || null,
      'aria-label': o.aria || null, title: o.title || null, 'aria-pressed': o.pressed === undefined ? null : String(o.pressed),
    }, o.icon ? AP.icon(o.icon) : null, label ? h('span', { text: label }) : null);
  };

  AP.downloadButton = function (path, label) {
    const f = AP.state.pkg.files.get(path);
    return AP.button(label || 'Herunterladen', { icon: 'download', href: AP.blobUrl(f.data, 'application/octet-stream'),
      download: path.split('/').pop() });
  };

  AP.facts = function (pairs, cls) {
    return h('dl', { class: 'facts' + (cls ? ' ' + cls : '') }, pairs.filter(function (p) { return p && p[1] !== undefined && p[1] !== null && p[1] !== ''; })
      .map(function (p) { return [h('dt', { text: p[0] }), h('dd', { class: p[2] || null }, p[1])]; }));
  };

  AP.amount = function (c, o) {
    o = o || {};
    return h('span', { class: 'amt' + (c < 0 ? ' neg' : '') + (o.cls ? ' ' + o.cls : ''), text: AP.eur(c) + (o.unit ? '\u00a0€' : '') });
  };

  // ------------------------------------------------------------------ tables

  // cols: [{label, key, num, sort: row => value, cell: row => node|string, cls}]; o: {sort: 'key' | '-key', onSort,
  // rowAttrs: row => attrs, limit, id, caption}
  AP.table = function (cols, rows, o) {
    o = o || {};
    const sort = o.sort || '';
    const desc = sort.startsWith('-');
    const sk = sort.replace(/^-/, '');
    let shown = rows;
    const col = cols.find(function (c) { return c.key === sk; });
    if (col && col.sort) {
      shown = rows.slice().sort(function (a, b) {
        const x = col.sort(a), y = col.sort(b);
        const r = x < y ? -1 : x > y ? 1 : 0;
        return desc ? -r : r;
      });
    }
    const limit = o.limit || shown.length;
    const head = h('tr', null, cols.map(function (c) {
      const active = c.key === sk;
      const label = c.sort && o.onSort ? h('button', { type: 'button', class: 'th-sort', onclick: function () {
        o.onSort(active && !desc ? '-' + c.key : c.key);
      } }, c.label, h('span', { class: 'sort-mark', 'aria-hidden': 'true', text: active ? (desc ? '↓' : '↑') : '' })) : c.label;
      return h('th', { class: (c.num ? 'num ' : '') + (c.cls || ''), scope: 'col',
        'aria-sort': active ? (desc ? 'descending' : 'ascending') : null }, label);
    }));
    const body = h('tbody', null, shown.slice(0, limit).map(function (r) {
      const attrs = o.rowAttrs ? o.rowAttrs(r) : {};
      return h('tr', attrs, cols.map(function (c) {
        const v = c.cell ? c.cell(r) : r[c.key];
        return h('td', { class: (c.num ? 'num ' : '') + (c.cls || ''), 'data-label': c.label || null }, v);
      }));
    }));
    return h('div', { class: 'table-wrap' + (o.wrapCls ? ' ' + o.wrapCls : '') },
      h('table', { class: 'grid-table' + (o.cls ? ' ' + o.cls : ''), id: o.id || null },
        o.caption ? h('caption', { class: 'sr-only', text: o.caption }) : null,
        h('thead', null, head), body));
  };

  // ------------------------------------------------------------------ links into the package and the books

  AP.entryLink = function (id, label) {
    return h('a', { href: '#/books/entry/' + encodeURIComponent(id), class: 'mono ref', text: label || id });
  };
  AP.voucherLink = function (id) {
    const books = AP.state.books;
    const path = books && books.ok ? books.voucherFiles.get(id.toLowerCase()) : null;
    return path ? h('a', { href: '#/vouchers/' + encodeURIComponent(id), class: 'mono ref', text: id })
      : h('span', { class: 'mono ref missing', title: 'Nicht im Paket', text: id });
  };
  AP.accountLink = function (acc, withName) {
    const books = AP.state.books;
    const name = books && books.ok ? books.accounts.get(acc) : '';
    return h('a', { href: '#/books/account/' + encodeURIComponent(acc), class: 'ref acc' },
      h('span', { class: 'mono', text: acc }), withName && name ? h('span', { class: 'acc-name', text: ' ' + name }) : null);
  };
  AP.pathLink = function (path) {
    const pkg = AP.state.pkg;
    if (!pkg.files.has(path)) return h('span', { class: 'mono muted', text: path + ' (nicht im Paket)' });
    return h('a', { href: AP.hrefFor(path), class: 'mono ref path', text: path });
  };
  // The page that shows a package file best.
  AP.hrefFor = function (path) {
    const pkg = AP.state.pkg;
    const s = pkg.manifest.sections.find(function (x) { return x.notebook === path; });
    if (s) return '#/section/' + s.id;
    if (path.startsWith('documents/')) return '#/documents/' + path;
    const m = /^vouchers\/(?:\d{4}\/)?([^/]+)\.txt$/.exec(path);
    if (m && AP.state.books && AP.state.books.ok) return '#/vouchers/' + m[1].toUpperCase();
    return '#/file/' + path;
  };

  // ------------------------------------------------------------------ findings: severity and review status

  const CRITICAL = ['docgen.build', 'ledger.balanced-entries', 'ledger.year-transition', 'vouchers.hash',
    'books.trial-balance', 'books.balanced', 'books.opening'];
  AP.SEVERITY = { kritisch: 'Kritisch', hoch: 'Hoch', mittel: 'Mittel', hinweis: 'Hinweis', ok: 'Bestanden' };
  AP.STATUS = { offen: 'Offen', pruefung: 'In Prüfung', erledigt: 'Erledigt', akzeptiert: 'Akzeptiert' };
  AP.RULE_TITLES = {
    'books.trial-balance': 'Summen- und Saldenliste', 'docgen.build': 'Erstellung des Jahresabschlusses',
    'ledger.balanced-entries': 'Ausgleich der Buchungen', 'ledger.vouchers-present': 'Belege zu den Buchungen',
    'ledger.vat-amounts': 'Umsatzsteuer der Rechnungen', 'ledger.chain-explained': 'Buchung der Wallet-Bewegungen',
    'ledger.year-transition': 'Jahresübergang', 'vouchers.hash': 'Belegprüfsummen',
    'books.balanced': 'Ausgleich der Bücher', 'books.opening': 'Eröffnungsbilanz', 'books.voucher-present': 'Belege zu den Buchungen',
    'chain.explained': 'Buchung der Wallet-Bewegungen',
    'key-figures.tie-out': 'Abstimmung der Kennzahlen', 'dictionary.complete': 'Vollständigkeit des Datenwörterbuchs',
    'law.a01': 'Aufbewahrung der Belege', 'law.a02': 'Frist der Steuererklärungen', 'law.a03': 'Verzinsung',
    'law.e01': 'Geringwertige Wirtschaftsgüter', 'law.e02': 'Verlustabzug', 'law.g01': 'Gewerbesteuer',
    'law.h01': 'Vollständigkeit', 'law.h02': 'Niederstwertprinzip', 'law.h03': 'Größenklasse',
    'law.h04': 'Restlaufzeiten', 'law.h05': 'Offenlegung', 'law.k01': 'Nicht abziehbare Steuern',
    'law.k02': 'Körperschaftsteuer', 'law.k03': 'Steuerliches Einlagekonto', 'law.m01': 'Gesetzliche Rücklage der UG',
    'law.m02': 'Kapitalerhaltung', 'law.s01': 'Solidaritätszuschlag', 'law.u01': 'Steuersatz und Steuerbetrag',
    'law.u02': 'Steuerschuldnerschaft (§ 13b)', 'law.u03': 'Umsatzsteuer-Voranmeldungen', 'law.u04': 'Kleinunternehmer',
  };
  AP.ruleTitle = function (rule) {
    if (AP.RULE_TITLES[rule]) return AP.RULE_TITLES[rule];
    const tail = rule.split('.').pop().replace(/-/g, ' ');
    return tail.charAt(0).toUpperCase() + tail.slice(1);
  };
  AP.ruleFamily = function (rule) {
    const head = rule.split('.')[0];
    return { law: 'Rechtsprüfung', ledger: 'Buchführung', books: 'Buchführung', docgen: 'Abschluss', vouchers: 'Belege',
      'key-figures': 'Abschluss', dictionary: 'Datenexport', chain: 'Chain' }[head] || 'Weitere';
  };

  AP.findingsOf = function (results) {
    return results.map(function (r, i) {
      let severity = 'ok';
      if (r.verdict === 'FAIL') severity = CRITICAL.includes(r.rule) ? 'kritisch' : r.rule.startsWith('law.') ? 'hoch' : 'mittel';
      else if (r.verdict === 'N-A') severity = 'hinweis';
      return Object.assign({}, r, { idx: i, key: r.rule + '|' + (r.year === null ? '' : r.year) + '|' + i,
        severity: severity, title: AP.ruleTitle(r.rule), family: AP.ruleFamily(r.rule) });
    });
  };

  // The review status of a finding lives only in this browser (browser storage, per package hash); it never leaves it.
  AP.statusOf = function (f) {
    if (f.verdict !== 'FAIL') return null;
    return (AP.state.triage && AP.state.triage[f.key]) || 'offen';
  };
  AP.setStatus = function (f, status) {
    AP.state.triage[f.key] = status;
    try { noStorageOnCubealgosDe.setItem('ap.triage.' + AP.state.pkgHash, JSON.stringify(AP.state.triage)); } catch (e) { /* private mode */ }
    document.dispatchEvent(new CustomEvent('ap:triage'));
  };
  AP.isOpen = function (f) { const s = AP.statusOf(f); return s === 'offen' || s === 'pruefung'; };

  AP.verdictBadge = function (v) {
    const label = { PASS: 'Bestanden', FAIL: 'Beanstandet', 'N-A': 'Nicht anwendbar' }[v] || v;
    return h('span', { class: 'verdict verdict-' + v.toLowerCase(), 'data-verdict': v, text: label });
  };
  AP.severityBadge = function (s) {
    return h('span', { class: 'sev sev-' + s }, h('span', { class: 'sev-dot', 'aria-hidden': 'true' }), AP.SEVERITY[s]);
  };
  AP.statusBadge = function (s) {
    return s ? h('span', { class: 'status-tag status-' + s, text: AP.STATUS[s] }) : h('span', { class: 'muted', text: '–' });
  };

  // ------------------------------------------------------------------ segmented control and select

  AP.segmented = function (label, options, value, onchange) {
    return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(function (o) {
      return h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(o[0] === value), 'data-value': o[0],
        onclick: function () { onchange(o[0]); } }, o[1], o[2] !== undefined ? h('span', { class: 'count', text: String(o[2]) }) : null);
    }));
  };
  AP.select = function (label, options, value, onchange, o) {
    o = o || {};
    const id = 'sel-' + label.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + Math.random().toString(36).slice(2, 7);
    return h('label', { class: 'field' + (o.cls ? ' ' + o.cls : ''), for: id },
      h('span', { class: 'field-label', text: label }),
      h('select', { id: id, onchange: function (e) { onchange(e.target.value); } }, options.map(function (opt) {
        return h('option', { value: opt[0], selected: String(opt[0]) === String(value) }, opt[1]);
      })));
  };
  AP.searchField = function (placeholder, value, oninput, o) {
    o = o || {};
    const input = h('input', { type: 'search', class: 'search-input', placeholder: placeholder, value: value || '',
      'aria-label': placeholder, autocomplete: 'off', spellcheck: 'false', id: o.id || null });
    input.addEventListener('input', function () { oninput(input.value); });
    return h('div', { class: 'search-field' + (o.cls ? ' ' + o.cls : '') }, AP.icon('search'), input);
  };

  // Text with the matched part marked, for search results.
  AP.mark = function (text, q) {
    const s = String(text);
    if (!q) return document.createTextNode(s);
    const i = s.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return document.createTextNode(s);
    return h('span', null, s.slice(0, i), h('mark', { text: s.slice(i, i + q.length) }), s.slice(i + q.length));
  };

  AP.copyButton = function (text, label) {
    const b = AP.button(label || 'Kopieren', { icon: 'copy', cls: 'btn-sm' });
    b.addEventListener('click', function () {
      const done = function () { b.querySelector('span').textContent = 'Kopiert'; setTimeout(function () { b.querySelector('span').textContent = label || 'Kopieren'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { AP.toast('Kopieren nicht erlaubt: bitte markieren und kopieren.'); });
      else AP.toast('Kopieren nicht verfügbar: bitte markieren und kopieren.');
    });
    return b;
  };

  AP.toast = function (msg) {
    const box = document.getElementById('toasts');
    if (!box) return;
    const t = h('div', { class: 'toast', role: 'status', text: msg });
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 3600);
  };
})(window.AP = window.AP || {});
