// SPDX-License-Identifier: Apache-2.0
// The books explorer: the journal with filters, sorting and search; a booking with its lines, voucher, invoice, bank
// line, wallet movements and the checks that name it; an account's ledger with its running balance; and the chart of
// accounts with each account's year. Everything is read from the package's books (AP.loadBooks).
(function (AP) {
  'use strict';
  const h = AP.h;
  const S = function () { return AP.state; };
  const PAGE = 150;
  const KIND = { opening: 'Eröffnung', booking: 'Buchung', closing: 'Abschluss' };

  function noBooks(area, title) {
    const b = S().books;
    return { area: area, crumbs: [[title]], title: title, node: AP.page({ title: title,
      body: AP.empty('Keine lesbaren Bücher', (b && b.reason ? b.reason + ' ' : '') +
        'Prüfergebnisse, Dokumente und Notebooks des Pakets sind weiter verfügbar.',
      AP.button('Zu den Dateien', { href: '#/integrity', kind: 'primary' })) }) };
  }
  const ok = function () { return S().books && S().books.ok; };

  // Entries a failed check names (directly or through their voucher), with the findings that name them.
  AP.flagged = function () {
    const st = S();
    if (st._flagged && st._flagged.pkg === st.pkg) return st._flagged.map;
    const map = new Map();
    const add = function (id, f) { const l = map.get(id) || []; if (!l.includes(f)) l.push(f); map.set(id, l); };
    st.findings.forEach(function (f) {
      const text = [f.statement].concat(f.evidence.map(function (e) { return e.text + ' ' + (e.path || ''); })).join(' ');
      const refs = AP.references(st.books, text);
      refs.entries.forEach(function (id) { add(id, f); });
      if (refs.vouchers.length) {
        st.books.entries.forEach(function (e) { if (e.voucher && refs.vouchers.includes(e.voucher.toUpperCase())) add(e.id, f); });
      }
    });
    st._flagged = { pkg: st.pkg, map: map };
    return map;
  };
  const failsOf = function (id) { return (AP.flagged().get(id) || []).filter(function (f) { return f.verdict === 'FAIL'; }); };

  function accountsText(e) {
    const deb = [], cred = [];
    e.postings.forEach(function (p) {
      const list = p.amount >= 0 ? deb : cred;
      if (!list.includes(p.account)) list.push(p.account);
    });
    return h('span', { class: 'mono acc-flow' }, deb.join(' · '), h('span', { class: 'acc-an', text: ' an ' }), cred.join(' · '));
  }

  // ------------------------------------------------------------------ the journal

  function journalFilters(q) {
    const y = q.get('year') || String(S().year);
    return { year: y, q: q.get('q') || '', kind: q.get('kind') || '', accounts: q.get('accounts') || '', from: q.get('from') || '',
      to: q.get('to') || '', entries: q.get('entries') || '', label: q.get('label') || '', flagged: q.get('flagged') || '',
      sort: q.get('sort') || 'date' };
  }

  function journalRows(fl) {
    const b = S().books;
    const needle = fl.q.trim().toLowerCase();
    const accs = fl.accounts ? fl.accounts.split(',') : null;
    const ids = fl.entries ? fl.entries.split(',') : null;
    const flagged = AP.flagged();
    const out = [];
    b.entries.forEach(function (e) {
      if (fl.year !== 'all' && String(e.year) !== fl.year) return;
      if (fl.kind && e.kind !== fl.kind) return;
      if (ids && !ids.includes(e.id)) return;
      if (fl.from && e.date < fl.from) return;
      if (fl.to && e.date > fl.to) return;
      if (fl.flagged && !failsOf(e.id).length && e.sum === 0) return;
      let onAcc = null;
      if (accs) {
        const ps = e.postings.filter(function (p) { return accs.includes(p.account); });
        if (!ps.length) return;
        onAcc = ps.reduce(function (s, p) { return s + p.amount; }, 0);
      }
      if (needle) {
        const amounts = e.postings.map(function (p) { return AP.eur(Math.abs(p.amount)) + ' ' + (Math.abs(p.amount) / 100).toFixed(2); }).join(' ');
        const hay = (e.id + ' ' + e.voucher + ' ' + e.text + ' ' + e.accounts.join(' ') + ' ' + amounts + ' ' +
          e.accounts.map(function (a) { return b.accounts.get(a) || ''; }).join(' ')).toLowerCase();
        if (hay.indexOf(needle) < 0) return;
      }
      out.push({ e: e, amount: onAcc === null ? e.debit : onAcc, flags: failsOf(e.id).length + (e.sum !== 0 && !flagged.has(e.id) ? 1 : 0) });
    });
    return out;
  }

  AP.views.journal = function (r) {
    if (!ok()) return noBooks('books', 'Buchungen');
    const b = S().books;
    const fl = journalFilters(r.q);
    if (fl.year !== 'all' && b.years.includes(+fl.year) && +fl.year !== S().year) AP.setYear(+fl.year);
    let limit = PAGE;
    const box = h('div', { class: 'journal-box' });
    const summary = h('p', { class: 'inbox-count', role: 'status', 'aria-live': 'polite' });

    const cols = [
      { key: 'date', label: 'Datum', sort: function (x) { return x.e.date + x.e.id; }, cell: function (x) { return h('span', { class: 'nowrap', text: AP.date(x.e.date) }); } },
      { key: 'entry', label: 'Buchung', sort: function (x) { return x.e.id; }, cell: function (x) { return AP.entryLink(x.e.id); } },
      { key: 'voucher', label: 'Beleg', sort: function (x) { return x.e.voucher; }, cell: function (x) { return x.e.voucher ? AP.voucherLink(x.e.voucher) : h('span', { class: 'muted', text: '–' }); } },
      { key: 'text', label: 'Buchungstext', cls: 'cell-text', sort: function (x) { return x.e.text.toLowerCase(); }, cell: function (x) {
        return [h('span', { class: 'kind kind-' + x.e.kind, text: KIND[x.e.kind] || x.e.kind }), ' ', AP.mark(x.e.text, fl.q)];
      } },
      { key: 'accounts', label: 'Soll an Haben', cell: function (x) { return accountsText(x.e); } },
      { key: 'amount', label: fl.accounts ? 'Auf den Konten' : 'Betrag', num: true, sort: function (x) { return x.amount; }, cell: function (x) { return AP.amount(x.amount); } },
      { key: 'flags', label: 'Befund', sort: function (x) { return -x.flags; }, cell: function (x) {
        if (!x.flags) return '';
        return h('a', { href: '#/books/entry/' + encodeURIComponent(x.e.id), class: 'flag', title: 'Eine Prüfung nennt diese Buchung' }, x.flags === 1 ? '1 Befund' : x.flags + ' Befunde');
      } },
    ];

    function paint() {
      const rows = journalRows(fl);
      const total = rows.reduce(function (s, x) { return s + x.amount; }, 0);
      summary.textContent = rows.length + (rows.length === 1 ? ' Buchung' : ' Buchungen') + ' · Summe ' + AP.eur(total) + '\u00a0€';
      if (!rows.length) {
        box.replaceChildren(AP.empty('Keine Buchungen gefunden', 'Mit diesen Filtern zeigt das Journal nichts.',
          AP.button('Filter zurücksetzen', { onclick: function () { location.hash = '#/books'; } })));
        return;
      }
      box.replaceChildren(h('div', { class: 'journal-wrap' }, AP.table(cols, rows, { sort: fl.sort, id: 'journal-table', cls: 'journal', limit: limit, caption: 'Journal',
        onSort: function (s) { fl.sort = s; sync(); paint(); },
        rowAttrs: function (x) { return { class: (x.flags ? 'row-flag' : '') + (x.e.kind !== 'booking' ? ' row-' + x.e.kind : ''), 'data-entry': x.e.id }; } }),
      rows.length > limit ? h('div', { class: 'more' }, AP.button('Weitere ' + Math.min(PAGE, rows.length - limit) + ' von ' + (rows.length - limit) + ' anzeigen',
        { onclick: function () { limit += PAGE; paint(); } })) : null));
    }
    function sync() {
      AP.setQuery({ year: fl.year === String(S().year) ? '' : fl.year, q: fl.q, kind: fl.kind, accounts: fl.accounts, from: fl.from,
        to: fl.to, entries: fl.entries, label: fl.label, flagged: fl.flagged, sort: fl.sort === 'date' ? '' : fl.sort });
    }
    const set = function (k) { return function (v) { fl[k] = v; limit = PAGE; sync(); paint(); }; };

    const accountOpts = [['', 'Alle Konten']].concat(Array.from(b.accounts.keys()).sort().map(function (a) {
      return [a, a + ' ' + b.accounts.get(a)];
    }));
    const chips = [];
    if (fl.label || fl.entries || fl.from || fl.to || (fl.accounts && fl.accounts.includes(','))) {
      chips.push(h('div', { class: 'selection' }, AP.icon('filter'),
        h('span', null, 'Auswahl: ', h('strong', { text: fl.label || [fl.from && 'ab ' + AP.date(fl.from), fl.to && 'bis ' + AP.date(fl.to),
          fl.entries && fl.entries.split(',').length + ' Buchungen', fl.accounts && fl.accounts.split(',').length + ' Konten'].filter(Boolean).join(', ') })),
        AP.button('Auswahl aufheben', { cls: 'btn-sm', icon: 'close', onclick: function () { location.hash = '#/books'; } })));
    }
    const node = AP.page({
      wide: true,
      title: 'Buchungen',
      sub: 'Das Journal ' + (fl.year === 'all' ? b.years.join(' und ') : fl.year) + ' aus books/journal-*.csv, eine Zeile je Buchung.',
      actions: [AP.button('Kontenübersicht', { href: '#/accounts', icon: 'bank' })],
      body: [chips,
        h('div', { class: 'toolbar' },
          AP.searchField('Text, Buchung, Beleg, Konto oder Betrag', fl.q, set('q'), { id: 'journal-search' }),
          AP.select('Jahr', [['all', 'Alle Jahre']].concat(b.years.map(function (y) { return [String(y), String(y)]; })), fl.year, function (v) {
            if (v !== 'all') AP.setYear(+v);
            set('year')(v);
          }),
          AP.select('Art', [['', 'Alle'], ['opening', 'Eröffnung'], ['booking', 'Buchung'], ['closing', 'Abschluss']], fl.kind, set('kind')),
          fl.accounts.includes(',') ? null : AP.select('Konto', accountOpts, fl.accounts, set('accounts')),
          h('label', { class: 'check-field' }, h('input', { type: 'checkbox', checked: !!fl.flagged, onchange: function (e) { set('flagged')(e.target.checked ? '1' : ''); } }),
            h('span', { text: 'Nur mit Befund' }))),
        summary, box],
    });
    paint();
    return { area: 'books', crumbs: [['Buchungen']], title: 'Buchungen', node: node };
  };

  // ------------------------------------------------------------------ one booking

  AP.views.entry = function (id) {
    if (!ok()) return noBooks('books', 'Buchung');
    const b = S().books;
    const e = b.entries.get(id);
    if (!e) return AP.views.notFound('Die Buchung ' + id);
    const sameYear = Array.from(b.entries.values()).filter(function (x) { return x.year === e.year; });
    const i = sameYear.indexOf(e);
    const prev = sameYear[i - 1], next = sameYear[i + 1];
    const debit = e.postings.reduce(function (s, p) { return s + Math.max(0, p.amount); }, 0);
    const credit = e.postings.reduce(function (s, p) { return s + Math.max(0, -p.amount); }, 0);
    const named = (AP.flagged().get(e.id) || []);
    const invoice = e.voucher ? b.invoices.get(e.voucher) : null;
    const bank = b.bank.filter(function (x) { return x.entry === e.id; });
    const transfers = b.transfers.filter(function (t) { return t.entry === e.id; });

    const lines = h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table', id: 'entry-lines' },
      h('caption', { class: 'sr-only', text: 'Buchungszeilen' }),
      h('thead', null, h('tr', null, ['Konto', 'Bezeichnung', 'Soll', 'Haben', 'Steuer', 'Zeile'].map(function (t, k) {
        return h('th', { scope: 'col', class: k === 2 || k === 3 || k === 5 ? 'num' : null, text: t });
      }))),
      h('tbody', null, e.postings.map(function (p) {
        return h('tr', null, h('td', null, AP.accountLink(p.account)), h('td', { text: b.accounts.get(p.account) || '' }),
          h('td', { class: 'num' }, p.amount > 0 ? AP.amount(p.amount) : ''), h('td', { class: 'num' }, p.amount < 0 ? AP.amount(-p.amount) : ''),
          h('td', { class: 'mono', text: p.tax || '' }), h('td', { class: 'num mono muted', text: String(p.line) }));
      })),
      h('tfoot', null, h('tr', null, h('th', { scope: 'row', colspan: '2', text: 'Summe' }), h('td', { class: 'num' }, AP.amount(debit)),
        h('td', { class: 'num' }, AP.amount(credit)), h('td', { colspan: '2', class: e.sum ? 'flag-cell' : 'muted' },
          e.sum ? 'Differenz ' + AP.eur(e.sum) : 'ausgeglichen')))));

    const voucherCard = AP.card('Beleg', voucherPreview(e.voucher, e), { meta: e.voucher || null,
      action: e.voucherPath ? AP.button('Öffnen', { href: '#/vouchers/' + encodeURIComponent(e.voucher.toUpperCase()), cls: 'btn-sm' }) : null });

    const checks = named.length ? h('ul', { class: 'finding-list' }, named.map(function (f) {
      return h('li', null, h('a', { href: '#/findings/' + f.idx + '?verdict=ALL', class: 'finding-row' },
        AP.verdictBadge(f.verdict), h('span', { class: 'finding-main' }, h('span', { class: 'finding-title', text: f.title + (f.year ? ' ' + f.year : '') }),
          h('span', { class: 'finding-text' }, AP.hashText(f.statement, true))), AP.icon('chevron', 'row-chevron')));
    })) : AP.empty('Keine Prüfung nennt diese Buchung', 'Die Prüfungen des Jahres ' + e.year + ' haben an ihr nichts beanstandet.');

    const node = AP.page({
      eyebrow: (KIND[e.kind] || e.kind) + ' · ' + AP.date(e.date),
      title: 'Buchung ' + e.id,
      sub: e.text,
      actions: [prev ? AP.button('', { href: '#/books/entry/' + prev.id, icon: 'back', aria: 'Vorherige Buchung ' + prev.id, title: prev.id }) : null,
        next ? AP.button('', { href: '#/books/entry/' + next.id, icon: 'chevron', aria: 'Nächste Buchung ' + next.id, title: next.id }) : null],
      body: [
        e.sum ? h('div', { class: 'alert', role: 'note' }, AP.icon('findings'), h('span', null, 'Diese Buchung ist nicht ausgeglichen: Soll und Haben unterscheiden sich um ',
          h('strong', { text: AP.eur(Math.abs(e.sum)) + '\u00a0€' }), '.')) : null,
        AP.card('Buchungszeilen', lines, { flush: true, meta: e.postings.length + ' Zeilen · books/journal-' + e.year + '.csv' }),
        h('div', { class: 'split' }, voucherCard,
          h('div', { class: 'stack' },
            AP.card('Prüfungen zu dieser Buchung', checks, { meta: named.length ? String(named.length) : null }),
            invoice ? AP.card(invoice.direction === 'out' ? 'Ausgangsrechnung' : 'Eingangsrechnung', AP.facts([
              ['Geschäftspartner', invoice.counterparty], ['Datum', AP.date(invoice.date)], ['Leistung', invoice.item],
              ['Netto', AP.amount(invoice.net, { unit: true })], ['Umsatzsteuer', invoice.reverseCharge ? 'Steuerschuldnerschaft des Empfängers (§ 13b UStG)' : AP.amount(invoice.vat, { unit: true })],
              ['Brutto', AP.amount(invoice.gross, { unit: true })], ['Fällig', AP.date(invoice.due)]])) : null,
            bank.length ? AP.card('Bankumsatz', bank.map(function (x) {
              return AP.facts([['Datum', AP.date(x.date)], ['Gegenpartei', x.counterparty], ['Verwendungszweck', x.purpose],
                ['Betrag', AP.amount(x.amount, { unit: true })], ['Kontostand danach', AP.amount(x.balance, { unit: true })]]);
            }), { meta: 'books/bank-' + e.year + '.csv' }) : null,
            transfers.length ? AP.card('Wallet-Bewegungen', h('ul', { class: 'evidence-list' }, transfers.map(function (t) {
              const label = function (a) { const w = b.wallets.get(a.toLowerCase()); return w ? w.label : AP.shortHash(a); };
              return h('li', null, AP.date(t.date), ' · ', h('strong', { text: t.amount + ' ' + t.asset }), ' · ', label(t.from), ' → ', label(t.to),
                h('br'), h('span', { class: 'mono' }, AP.hashText(t.tx)));
            })), { meta: 'chain/transfers.csv' }) : null)),
      ],
    });
    return { area: 'books', crumbs: [['Buchungen', '#/books'], [String(e.year), '#/books?year=' + e.year], [e.id]], title: 'Buchung ' + e.id, node: node };
  };

  // A voucher's content (text files inline), its integrity, or the note that it is missing.
  function voucherPreview(id, e) {
    if (!id) return AP.empty(e && e.kind === 'opening' ? 'Kein Beleg nötig' : 'Kein Beleg genannt',
      e && e.kind === 'opening' ? 'Die Eröffnungsbuchung übernimmt die Schlussbestände des Vorjahres.' : 'Diese Buchung nennt keinen Beleg.');
    const b = S().books;
    const path = b.voucherFiles.get(id.toLowerCase());
    if (!path) return h('div', { class: 'alert' }, AP.icon('findings'), h('span', null, 'Der Beleg ', h('strong', { class: 'mono', text: id }),
      ' liegt nicht im Paket.'));
    return AP.voucherBody(path);
  }
  // `o.download === false` where the page already offers the download (the voucher page's own action).
  AP.voucherBody = function (path, o) {
    const f = S().pkg.files.get(path);
    const listed = AP.voucherSums().get(path.split('/').pop().toLowerCase());
    const intact = listed ? listed === f.entry.sha256 : null;
    return h('div', { class: 'voucher' },
      AP.extOf(path) === '.txt' ? h('pre', { class: 'voucher-text', text: new TextDecoder().decode(f.data) }) : AP.renderFile(path, f, { pkg: S().pkg }),
      h('p', { class: 'voucher-meta' },
        intact === true ? h('span', { class: 'ok-text' }, AP.icon('check'), ' passt zu SHA256SUMS') :
          intact === false ? h('span', { class: 'flag', text: 'weicht von SHA256SUMS ab' }) : h('span', { class: 'muted', text: 'nicht in SHA256SUMS' }),
        h('span', { class: 'mono muted' }, 'SHA-256 ', AP.hashButton(f.entry.sha256)),
        o && o.download === false ? null : AP.downloadButton(path, 'Herunterladen')));
  };
  // vouchers/SHA256SUMS of the package: file name (lower case) -> digest.
  AP.voucherSums = function () {
    const st = S();
    if (st._sums && st._sums.pkg === st.pkg) return st._sums.map;
    const map = new Map();
    st.pkg.files.forEach(function (f, p) {
      if (!/^vouchers\/(\d{4}\/)?sha256sums$/i.test(p)) return;
      new TextDecoder().decode(f.data).split(/\r?\n/).forEach(function (line) {
        const m = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
        if (m) map.set(m[2].toLowerCase(), m[1].toLowerCase());
      });
    });
    st._sums = { pkg: st.pkg, map: map };
    return map;
  };

  // ------------------------------------------------------------------ one account

  AP.views.account = function (acc, r) {
    if (!ok()) return noBooks('accounts', 'Konto');
    const b = S().books;
    if (!b.accounts.has(acc)) return AP.views.notFound('Das Konto ' + acc);
    const y = S().year;
    const rows = AP.ledger(b, acc, y);
    const f = b.byYear[y];
    const opening = f.opening.get(acc) || 0;
    const deb = rows.reduce(function (s, x) { return s + (x.p.kind !== 'opening' && x.p.amount > 0 ? x.p.amount : 0); }, 0);
    const cred = rows.reduce(function (s, x) { return s + (x.p.kind !== 'opening' && x.p.amount < 0 ? -x.p.amount : 0); }, 0);
    const closing = f.balances.get(acc) || 0;
    const pl = AP.isPL(acc);
    let q = r.q.get('q') || '';
    const box = h('div');
    function paint() {
      const needle = q.trim().toLowerCase();
      const shown = needle ? rows.filter(function (x) { return (x.p.entry + ' ' + x.p.text + ' ' + x.p.voucher).toLowerCase().indexOf(needle) >= 0; }) : rows;
      if (!rows.length) { box.replaceChildren(AP.empty('Keine Bewegung ' + y, 'Auf diesem Konto ist ' + y + ' nichts gebucht.')); return; }
      if (!shown.length) { box.replaceChildren(AP.empty('Keine Zeile passt', 'Die Suche findet auf diesem Konto nichts.')); return; }
      box.replaceChildren(AP.table([
        { label: 'Datum', cell: function (x) { return h('span', { class: 'nowrap', text: AP.date(x.p.date) }); } },
        { label: 'Buchung', cell: function (x) { return AP.entryLink(x.p.entry); } },
        { label: 'Beleg', cell: function (x) { return x.p.voucher ? AP.voucherLink(x.p.voucher) : h('span', { class: 'muted', text: '–' }); } },
        { label: 'Text', cls: 'cell-text', cell: function (x) { return AP.mark(x.p.text, q); } },
        { label: 'Gegenkonto', cell: function (x) {
          const others = b.entries.get(x.p.entry).accounts.filter(function (a) { return a !== acc; });
          return h('span', { class: 'mono' }, others.slice(0, 3).map(function (a, k) { return [k ? ' · ' : '', AP.accountLink(a)]; }), others.length > 3 ? ' …' : '');
        } },
        { label: 'Soll', num: true, cell: function (x) { return x.p.amount > 0 ? AP.amount(x.p.amount) : ''; } },
        { label: 'Haben', num: true, cell: function (x) { return x.p.amount < 0 ? AP.amount(-x.p.amount) : ''; } },
        { label: 'Saldo', num: true, cell: function (x) { return h('strong', null, AP.amount(x.balance)); } },
      ], shown, { id: 'ledger-table', cls: 'ledger', caption: 'Kontoblatt ' + acc + ' ' + y,
        rowAttrs: function (x) { return { class: x.p.kind !== 'booking' ? 'row-' + x.p.kind : null }; } }));
    }
    paint();
    const node = AP.page({
      eyebrow: AP.accountClass(acc) + ' · ' + y,
      title: [h('span', { class: 'mono', text: acc }), ' ', b.accounts.get(acc)],
      sub: 'Kontoblatt mit laufendem Saldo; Soll positiv, Haben negativ.',
      actions: [AP.button('Im Journal', { href: '#/books?accounts=' + acc, icon: 'books' })],
      body: [
        h('div', { class: 'kpis kpis-4' },
          kpiSmall(pl ? 'Vortrag' : 'Eröffnung', AP.eur(opening)), kpiSmall('Soll', AP.eur(deb)), kpiSmall('Haben', AP.eur(cred)),
          kpiSmall(pl ? 'Saldo ' + y : 'Bestand 31.12.' + y, AP.eur(closing), 'kpi-accent')),
        h('div', { class: 'toolbar' }, AP.searchField('In diesem Konto suchen', q, function (v) { q = v; AP.setQuery({ q: v }); paint(); })),
        box],
    });
    return { area: 'accounts', crumbs: [['Konten', '#/accounts'], [acc + ' ' + b.accounts.get(acc)]], title: 'Konto ' + acc, node: node };
  };
  function kpiSmall(label, value, cls) {
    return h('div', { class: 'kpi kpi-small' + (cls ? ' ' + cls : '') }, h('p', { class: 'kpi-label', text: label }),
      h('p', { class: 'kpi-value' }, value, h('span', { class: 'kpi-unit', text: '€' })));
  }

  // ------------------------------------------------------------------ the chart of accounts

  AP.views.accounts = function (r) {
    if (!ok()) return noBooks('accounts', 'Konten');
    const b = S().books;
    const y = S().year;
    const f = b.byYear[y];
    let sort = r.q.get('sort') || 'account';
    let cur = r.q.get('class') || '';
    const rows = [];
    b.accounts.forEach(function (name, acc) {
      const ps = b.postings.filter(function (p) { return p.year === y && p.account === acc; });
      if (!ps.length) return;
      const deb = ps.reduce(function (s, p) { return s + (p.kind !== 'opening' && p.amount > 0 ? p.amount : 0); }, 0);
      const cred = ps.reduce(function (s, p) { return s + (p.kind !== 'opening' && p.amount < 0 ? -p.amount : 0); }, 0);
      rows.push({ acc: acc, name: name, cls: AP.accountClass(acc), opening: f.opening.get(acc) || 0, deb: deb, cred: cred,
        balance: f.balances.get(acc) || 0, n: ps.length });
    });
    const classes = Array.from(new Set(rows.map(function (x) { return x.cls; })));
    const filter = function (x, want) {
      if (!want) return true;
      if (want === 'revenue') return +x.acc >= 8000 && +x.acc < 9000;
      if (want === 'expense') return AP.isPL(x.acc) && !(+x.acc >= 8000) && x.balance >= 0;
      if (want === 'balance') return +x.acc < 2000;
      if (want === 'pl') return AP.isPL(x.acc);
      return x.cls === want;
    };
    const box = h('div');
    const cols = [
      { key: 'account', label: 'Konto', sort: function (x) { return x.acc; }, cell: function (x) { return AP.accountLink(x.acc); } },
      { key: 'name', label: 'Bezeichnung', cls: 'cell-text', sort: function (x) { return x.name; }, cell: function (x) { return h('a', { href: '#/books/account/' + x.acc, text: x.name }); } },
      { key: 'cls', label: 'Bereich', sort: function (x) { return x.cls; }, cell: function (x) { return h('span', { class: 'muted', text: x.cls }); } },
      { key: 'opening', label: 'Eröffnung', num: true, sort: function (x) { return x.opening; }, cell: function (x) { return x.opening ? AP.amount(x.opening) : ''; } },
      { key: 'deb', label: 'Soll', num: true, sort: function (x) { return x.deb; }, cell: function (x) { return AP.amount(x.deb); } },
      { key: 'cred', label: 'Haben', num: true, sort: function (x) { return x.cred; }, cell: function (x) { return AP.amount(x.cred); } },
      { key: 'balance', label: 'Saldo', num: true, sort: function (x) { return x.balance; }, cell: function (x) { return h('strong', null, AP.amount(x.balance)); } },
      { key: 'n', label: 'Zeilen', num: true, sort: function (x) { return x.n; }, cell: function (x) { return String(x.n); } },
    ];
    function paint() {
      const shown = rows.filter(function (x) { return filter(x, cur); });
      box.replaceChildren(shown.length ? AP.table(cols, shown, { sort: sort, id: 'accounts-table', caption: 'Konten ' + y,
        onSort: function (s) { sort = s; AP.setQuery({ class: cur, sort: s === 'account' ? '' : s }); paint(); } })
        : AP.empty('Keine Konten in diesem Bereich', 'In ' + y + ' ist auf keinem Konto dieses Bereichs gebucht.'));
    }
    paint();
    const node = AP.page({
      wide: true,
      title: 'Konten',
      sub: rows.length + ' bebuchte Konten ' + y + ' (SKR03) · Jahresergebnis ' + AP.eur(f.result) + '\u00a0€',
      body: [h('div', { class: 'toolbar' }, AP.select('Bereich', [['', 'Alle'], ['balance', 'Bilanzkonten'], ['pl', 'Erfolgskonten'], ['revenue', 'Erlöse'],
        ['expense', 'Aufwendungen']].concat(classes.map(function (c) { return [c, c]; })), cur, function (v) {
        cur = v; AP.setQuery({ class: v, sort: sort === 'account' ? '' : sort }); paint();
      })), box],
    });
    return { area: 'accounts', crumbs: [['Konten']], title: 'Konten', node: node };
  };
})(window.AP = window.AP || {});
