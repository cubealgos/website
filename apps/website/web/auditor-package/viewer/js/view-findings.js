// SPDX-License-Identifier: Apache-2.0
// The findings inbox: every check result, filtered by verdict, severity, rule, area, year and review status, and a
// finding's detail with its evidence chain: the check, its evidence, the bookings, vouchers and wallet movements it
// names, and the stored law text. Review status is local to this browser (AP.setStatus).
(function (AP) {
  'use strict';
  const h = AP.h;
  const S = function () { return AP.state; };

  const CHECK_DE = {
    'books.trial-balance': 'Die Summen- und Saldenliste gleicht je Konto den Summen des Journals.',
    'docgen.build': 'Jahresabschluss, ELSTER- und E-Bilanz-Bögen lassen sich aus Saldenliste und Steuerwerten erstellen; jede Prüfung bei der Erstellung besteht.',
    'ledger.balanced-entries': 'Jede Buchung summiert sich über ihre Zeilen auf null: Soll gleich Haben.',
    'ledger.vouchers-present': 'Jede Buchung und Abschlussbuchung nennt einen Beleg, der im Paket liegt und zu seiner Prüfsumme passt.',
    'ledger.vat-amounts': 'Jede Rechnung weist 19 % aus, und ihre Buchung bucht genau die Steuer der Rechnung.',
    'ledger.chain-explained': 'Jede Bewegung in eine oder aus einer eigenen Wallet ist gebucht oder liegt zwischen eigenen Wallets.',
    'ledger.year-transition': 'Die Eröffnungsbilanz eines Jahres gleicht dem Abschluss des Vorjahres auf den Cent.',
    'vouchers.hash': 'Jeder Beleg passt zu seiner Prüfsumme in SHA256SUMS.',
    'key-figures.tie-out': 'Umsatzerlöse und Jahresergebnis der Kennzahlen gleichen dem Jahresabschluss auf den Cent.',
    'dictionary.complete': 'Das Datenwörterbuch beschreibt jede Datei des Pakets und jede Spalte der Bücher.',
  };
  const LAWS = ['AO', 'HGB', 'UStG', 'EStG', 'KStG', 'GmbHG', 'GewStG', 'SolZG', 'EGAO', 'EGHGB'];

  // ------------------------------------------------------------------ filters

  function filtersFrom(q) {
    return { verdict: q.get('verdict') || 'FAIL', sev: q.get('sev') || '', rule: q.get('rule') || '', family: q.get('family') || '',
      year: q.get('year') || '', status: q.get('status') || '', q: q.get('q') || '' };
  }
  function apply(fl) {
    const needle = fl.q.trim().toLowerCase();
    return S().findings.filter(function (f) {
      if (fl.verdict !== 'ALL' && f.verdict !== fl.verdict) return false;
      if (fl.sev && f.severity !== fl.sev) return false;
      if (fl.rule && f.rule !== fl.rule) return false;
      if (fl.family && f.family !== fl.family) return false;
      if (fl.year && String(f.year) !== fl.year) return false;
      if (fl.status && AP.statusOf(f) !== fl.status) return false;
      if (needle && (f.statement + ' ' + f.rule + ' ' + f.title + ' ' + (f.norm || '')).toLowerCase().indexOf(needle) < 0) return false;
      return true;
    }).sort(function (a, b) {
      return AP.sevRank(a.severity) - AP.sevRank(b.severity) || String(a.rule).localeCompare(b.rule) || (a.year || 0) - (b.year || 0);
    });
  }
  const query = function (fl) {
    const q = new URLSearchParams();
    Object.keys(fl).forEach(function (k) { if (fl[k] && !(k === 'verdict' && fl[k] === 'FAIL')) q.set(k, fl[k]); });
    const s = q.toString();
    return s ? '?' + s : '';
  };

  // ------------------------------------------------------------------ the inbox

  function inbox(selected, r) {
    const st = S();
    const fl = filtersFrom(r.q);
    const all = st.findings;
    const count = function (v) { return all.filter(function (f) { return v === 'ALL' || f.verdict === v; }).length; };
    const listBox = h('div', { class: 'inbox-list', id: 'findings-list' });
    const countLine = h('p', { class: 'inbox-count', role: 'status', 'aria-live': 'polite' });

    function paint() {
      const shown = apply(fl);
      countLine.textContent = shown.length === 1 ? '1 Ergebnis' : shown.length + ' Ergebnisse';
      if (!shown.length) {
        listBox.replaceChildren(AP.empty(fl.verdict === 'FAIL' && !fl.q && !fl.sev && !fl.rule && !fl.year && !fl.status && !fl.family
          ? 'Keine Beanstandungen' : 'Keine Ergebnisse mit diesen Filtern',
        fl.verdict === 'FAIL' && !all.some(function (f) { return f.verdict === 'FAIL'; })
          ? 'Keine Prüfung hat in diesem Paket etwas beanstandet.' : 'Filter ändern oder zurücksetzen.',
        AP.button('Filter zurücksetzen', { onclick: function () { location.hash = '#/findings?verdict=ALL'; } })));
        return;
      }
      listBox.replaceChildren(h('ul', { class: 'inbox-items', role: 'list' }, shown.map(function (f) {
        const status = AP.statusOf(f);
        return h('li', { 'data-verdict': f.verdict, class: 'inbox-item' + (selected && selected.idx === f.idx ? ' is-selected' : '') },
          h('a', { href: '#/findings/' + f.idx + query(fl), class: 'inbox-link', 'aria-current': selected && selected.idx === f.idx ? 'true' : null },
            h('span', { class: 'inbox-top' }, f.verdict === 'FAIL' ? AP.severityBadge(f.severity) : AP.verdictBadge(f.verdict),
              h('span', { class: 'inbox-meta', text: f.family + (f.year ? ' · ' + f.year : '') }),
              status ? AP.statusBadge(status) : null),
            h('span', { class: 'inbox-title', text: f.title }),
            h('span', { class: 'inbox-text' }, AP.hashText(f.statement, true))));
      })));
    }

    const set = function (k) {
      return function (v) {
        fl[k] = v;
        AP.setQuery(Object.assign({}, fl, { verdict: fl.verdict === 'FAIL' ? '' : fl.verdict }));
        paint();
      };
    };
    const rules = Array.from(new Set(all.map(function (f) { return f.rule; }))).sort();
    const years = Array.from(new Set(all.map(function (f) { return f.year; }).filter(function (y) { return y !== null; }))).sort();
    const families = Array.from(new Set(all.map(function (f) { return f.family; }))).sort();
    const verdictSeg = AP.segmented('Nach Urteil filtern', [['FAIL', 'Beanstandet', count('FAIL')], ['N-A', 'Nicht anwendbar', count('N-A')],
      ['PASS', 'Bestanden', count('PASS')], ['ALL', 'Alle', count('ALL')]], fl.verdict, function (v) {
      verdictSeg.querySelectorAll('.seg-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.value === v)); });
      set('verdict')(v);
    });
    const toolbar = h('div', { class: 'toolbar' },
      AP.searchField('Befunde durchsuchen', fl.q, set('q'), { id: 'findings-search' }),
      AP.select('Schwere', [['', 'Alle']].concat(['kritisch', 'hoch', 'mittel', 'hinweis', 'ok'].map(function (s) { return [s, AP.SEVERITY[s]]; })), fl.sev, set('sev')),
      AP.select('Regel', [['', 'Alle Regeln']].concat(rules.map(function (x) { return [x, AP.ruleTitle(x)]; }).sort(function (a, b) { return a[1].localeCompare(b[1], 'de'); })), fl.rule, set('rule')),
      AP.select('Bereich', [['', 'Alle']].concat(families.map(function (x) { return [x, x]; })), fl.family, set('family')),
      AP.select('Jahr', [['', 'Alle']].concat(years.map(function (x) { return [String(x), String(x)]; })), fl.year, set('year')),
      AP.select('Status', [['', 'Alle']].concat(Object.keys(AP.STATUS).map(function (s) { return [s, AP.STATUS[s]]; })), fl.status, set('status')));
    paint();
    const onTriage = function () { paint(); };
    document.addEventListener('ap:triage', onTriage);
    AP.cleanups.push(function once() {
      document.removeEventListener('ap:triage', onTriage);
      AP.cleanups.splice(AP.cleanups.indexOf(once), 1);
    });

    const failN = count('FAIL');
    const openN = all.filter(AP.isOpen).length;
    return AP.page({
      wide: true,
      title: 'Befunde',
      sub: failN ? failN + ' Beanstandungen, davon ' + openN + ' offen · ' + all.length + ' Prüfergebnisse insgesamt'
        : 'Keine Beanstandung · ' + all.length + ' Prüfergebnisse',
      body: [h('div', { class: 'inbox-filters' }, verdictSeg, toolbar),
        h('div', { class: 'inbox' + (selected ? ' has-selection' : '') },
          h('div', { class: 'inbox-col' }, countLine, listBox),
          h('div', { class: 'inbox-detail', id: 'finding-detail' }, selected ? detail(selected, fl) :
            AP.empty('Einen Befund wählen', 'Die Beweiskette eines Befunds erscheint hier: die Prüfung, ihre Nachweise, die Buchungen, Belege und der Gesetzestext.')))],
    });
  }

  AP.views.findings = function (r) {
    return { area: 'findings', crumbs: [['Befunde']], title: 'Befunde', node: inbox(null, r) };
  };
  AP.views.finding = function (idx, r) {
    const f = S().findings[parseInt(idx, 10)];
    if (!f) return AP.views.notFound('Der Befund ' + idx);
    return { area: 'findings', crumbs: [['Befunde', '#/findings' + (r.q.toString() ? '?' + r.q.toString() : '')], [f.title + (f.year ? ' ' + f.year : '')]],
      title: f.title, node: inbox(f, r),
      after: function () {
        const d = document.getElementById('finding-detail');
        if (d && window.matchMedia('(max-width: 64rem)').matches) d.scrollIntoView({ block: 'start' });
      } };
  };

  // ------------------------------------------------------------------ a finding's detail

  function detail(f, fl) {
    const st = S();
    const books = st.books && st.books.ok ? st.books : null;
    const texts = [f.statement].concat(f.evidence.map(function (e) { return e.text + ' ' + (e.path || ''); })).join(' \n ');
    const refs = AP.references(books, texts);
    const entries = refs.entries.map(function (id) { return books.entries.get(id); });
    const vouchers = refs.vouchers.slice();
    entries.forEach(function (e) { if (e.voucher && !vouchers.includes(e.voucher.toUpperCase())) vouchers.push(e.voucher.toUpperCase()); });
    const txs = refs.txs;
    const shown = apply(fl);
    const pos = shown.findIndex(function (x) { return x.idx === f.idx; });
    const prev = pos > 0 ? shown[pos - 1] : null;
    const next = pos >= 0 && pos < shown.length - 1 ? shown[pos + 1] : null;
    const status = AP.statusOf(f);

    const steps = [];
    steps.push(step('integrity', 'Prüfung', [
      h('p', null, h('strong', { text: f.title }), ' ', h('span', { class: 'muted', text: '· ' + f.family })),
      h('p', { class: 'muted' }, checkText(f))]));
    if (f.evidence.length) {
      steps.push(step('file', 'Nachweise der Prüfung', h('ul', { class: 'evidence-list' }, f.evidence.map(function (e) {
        return h('li', null, h('span', { class: 'ev-text' }, AP.hashText(e.text)), e.path ? [' ', AP.pathLink(e.path)] : null);
      }))));
    }
    if (entries.length) {
      steps.push(step('books', entries.length === 1 ? 'Betroffene Buchung' : 'Betroffene Buchungen', AP.table([
        { label: 'Buchung', cell: function (e) { return AP.entryLink(e.id); } },
        { label: 'Datum', cell: function (e) { return AP.date(e.date); } },
        { label: 'Text', cell: function (e) { return e.text; }, cls: 'cell-text' },
        { label: 'Betrag', num: true, cell: function (e) { return AP.amount(e.debit); } },
        { label: 'Saldo', num: true, cell: function (e) { return e.sum ? h('span', { class: 'flag', text: AP.eur(e.sum) }) : '0,00'; } },
      ], entries, { cls: 'compact' })));
    }
    if (vouchers.length) {
      steps.push(step('vouchers', vouchers.length === 1 ? 'Beleg' : 'Belege', h('ul', { class: 'chips' }, vouchers.map(function (v) {
        const path = books ? books.voucherFiles.get(v.toLowerCase()) : null;
        return h('li', null, AP.voucherLink(v), path ? null : h('span', { class: 'flag', text: 'fehlt im Paket' }));
      }))));
    }
    if (txs.length) {
      steps.push(step('chain', txs.length === 1 ? 'Wallet-Bewegung' : 'Wallet-Bewegungen', h('ul', { class: 'evidence-list' }, txs.map(function (tx) {
        const t = books && books.transfers.find(function (x) { return x.tx.toLowerCase() === tx.toLowerCase(); });
        if (!t) return h('li', { class: 'mono' }, AP.hashText(tx));
        const label = function (a) { const w = books.wallets.get(a.toLowerCase()); return w ? w.label : AP.shortHash(a); };
        return h('li', null, h('span', { class: 'mono' }, AP.hashText(tx)), ' · ', AP.date(t.date), ' · ',
          h('strong', { text: t.amount + ' ' + t.asset }), ' · ', label(t.from), ' → ', label(t.to), ' · ',
          t.entry ? AP.entryLink(t.entry) : h('span', { class: 'flag', text: 'keine Buchung' }), ' ', AP.pathLink(t.path));
      }))));
    }
    steps.push(step('law', 'Rechtsgrundlage', AP.lawText(f)));

    const others = st.findings.filter(function (x) { return x.rule === f.rule && x.idx !== f.idx; });
    return h('article', { class: 'detail', 'data-verdict': f.verdict, 'aria-labelledby': 'finding-title' },
      h('div', { class: 'detail-nav' },
        h('a', { href: '#/findings' + query(fl), class: 'btn btn-quiet btn-sm detail-back' }, AP.icon('back'), h('span', { text: 'Alle Befunde' })),
        h('span', { class: 'detail-pos muted', text: pos >= 0 ? (pos + 1) + ' von ' + shown.length : '' }),
        h('span', { class: 'detail-steps' },
          prev ? h('a', { href: '#/findings/' + prev.idx + query(fl), class: 'btn btn-quiet btn-sm', 'aria-label': 'Vorheriger Befund' }, AP.icon('back')) : null,
          next ? h('a', { href: '#/findings/' + next.idx + query(fl), class: 'btn btn-quiet btn-sm', 'aria-label': 'Nächster Befund' }, AP.icon('chevron')) : null)),
      h('header', { class: 'detail-head' },
        h('div', { class: 'detail-badges' }, f.verdict === 'FAIL' ? AP.severityBadge(f.severity) : null,
          AP.verdictBadge(f.verdict), h('span', { class: 'muted', text: f.family }),
          f.year ? h('span', { class: 'muted', text: String(f.year) }) : null),
        h('h2', { id: 'finding-title', class: 'detail-title', text: f.title + (f.year ? ' ' + f.year : '') }),
        f.norm ? h('p', { class: 'detail-norm' }, AP.icon('law'), h('span', { text: f.norm })) : null),
      h('p', { class: 'statement' }, AP.hashText(f.statement)),
      status ? h('div', { class: 'triage' },
        h('span', { class: 'field-label', text: 'Status' }),
        AP.segmented('Status des Befunds', Object.keys(AP.STATUS).map(function (s) { return [s, AP.STATUS[s]]; }), status, function (s) {
          AP.setStatus(f, s);
          document.querySelectorAll('.triage .seg-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.value === s)); });
          AP.toast('Status: ' + AP.STATUS[s]);
        }),
        h('span', { class: 'triage-note', text: 'Nur in diesem Browser gespeichert.' })) : null,
      h('section', { class: 'chain-steps', 'aria-label': 'Beweiskette' }, h('h3', { class: 'section-label', text: 'Beweiskette' }), h('ol', null, steps)),
      others.length ? h('section', { class: 'related' }, h('h3', { class: 'section-label', text: 'Dieselbe Regel in anderen Jahren' }),
        h('ul', { class: 'related-list' }, others.map(function (o) {
          return h('li', null, h('a', { href: '#/findings/' + o.idx + query(Object.assign({}, fl, { verdict: 'ALL' })) },
            AP.verdictBadge(o.verdict), ' ', h('span', { text: (o.year || 'ohne Jahr') + ': ' }), AP.hashText(o.statement, true)));
        }))) : null);
  }

  function step(icon, title, body) {
    return h('li', { class: 'chain-step' }, h('span', { class: 'chain-icon' }, AP.icon(icon)),
      h('div', { class: 'chain-body' }, h('p', { class: 'chain-title', text: title }), body));
  }

  function checkText(f) {
    if (CHECK_DE[f.rule]) return CHECK_DE[f.rule];
    const law = lawRule(f.rule);
    if (law) return 'Regel ' + law.id + ' wendet ' + law.norm + ' auf die Bücher an; jeder Parameter ist im gespeicherten Gesetzestext belegt.';
    return f.title + (f.norm ? ' nach ' + f.norm : '') + '.';
  }

  function lawRule(rule) {
    const m = /^law\.([a-z]\d\d)$/i.exec(rule);
    return m && AP.LAWS ? AP.LAWS.rules[m[1].toLowerCase()] : null;
  }

  // The source slugs a norm cites: '§ 147 Abs. 1 Nr. 4 AO' -> ['ao-147'] (only texts the viewer carries).
  AP.normSources = function (norm) {
    const out = [];
    if (!norm || !AP.LAWS) return out;
    const re = /§\s*(\d+[a-z]?)/g;
    let m;
    while ((m = re.exec(norm))) {
      const rest = norm.slice(m.index);
      const law = LAWS.map(function (l) { const i = rest.search(new RegExp('\\b' + l + '\\b')); return [l, i]; })
        .filter(function (x) { return x[1] >= 0; }).sort(function (a, b) { return a[1] - b[1]; })[0];
      if (!law) continue;
      const slug = law[0].toLowerCase() + '-' + m[1];
      if (AP.LAWS.sources[slug] && !out.includes(slug)) out.push(slug);
    }
    return out;
  };

  function passage(text, quote) {
    const i = quote ? text.indexOf(quote) : -1;
    if (i < 0) return h('p', { class: 'law-text' }, text);
    return h('p', { class: 'law-text' }, text.slice(0, i), h('mark', { text: quote }), text.slice(i + quote.length));
  }

  function sourceHead(slug) {
    const s = AP.LAWS.sources[slug] || {};
    return h('p', { class: 'law-head' }, h('strong', { text: s.heading || slug }),
      s.url ? h('span', { class: 'law-src', title: 'Quelle, nicht geöffnet: ' + s.url }, ' · Quelle: ', h('span', { class: 'mono', text: s.url.replace(/^https?:\/\//, '') }),
        s.fetched ? ', abgerufen ' + s.fetched.slice(0, 10).split('-').reverse().join('.') : '') : null);
  }

  // The law text of a finding: the passages of its rule's parameters, or the first paragraph of the cited norms.
  AP.lawText = function (f) {
    const law = lawRule(f.rule);
    if (law) {
      const bySource = new Map();
      law.params.forEach(function (p) {
        if (!p.source || !p.passage) return;
        const list = bySource.get(p.source) || [];
        const same = list.find(function (x) { return x.passage === p.passage; });
        if (same) same.also.push(p); else list.push(Object.assign({ also: [] }, p));
        bySource.set(p.source, list);
      });
      const blocks = [];
      bySource.forEach(function (list, slug) {
        blocks.push(h('div', { class: 'law' }, sourceHead(slug), list.map(function (p) {
          return h('blockquote', { class: 'law-quote' }, passage(p.passage, p.quote),
            // The value the rule takes from the passage, in German; the parameter's code name stays in the rule module.
            h('p', { class: 'law-param' }, (p.also.length ? 'Angewandte Werte: ' : 'Angewandter Wert: '),
              h('span', { class: 'mono', text: [p].concat(p.also).map(function (x) {
                return x.value + (x.years && x.years.length ? ' (' + x.years.join('–') + ')' : '');
              }).join(' · ') })));
        })));
      });
      return [h('p', null, h('strong', { text: law.norm }), ' ', h('span', { class: 'muted', text: '· Regel ' + law.id })),
        law.summary ? h('p', { class: 'law-summary', text: law.summary }) : null,
        blocks.length ? blocks : h('p', { class: 'muted', text: 'Zu dieser Regel liegt kein gespeicherter Text vor.' }),
        law.not_covered ? h('details', { class: 'law-limits' }, h('summary', { text: 'Was die Regel nicht prüft' }),
          h('p', { text: law.not_covered })) : null];
    }
    if (!f.norm) return h('p', { class: 'muted', text: 'Diese Prüfung stützt sich auf keine einzelne Norm: sie prüft die innere Stimmigkeit der Bücher und Dokumente.' });
    const slugs = AP.normSources(f.norm);
    if (!slugs.length) return h('p', { class: 'muted' }, 'Für ', h('strong', { text: f.norm }), ' liegt in Logbuch kein gespeicherter Gesetzestext vor.');
    return [h('p', null, h('strong', { text: f.norm })), slugs.map(function (slug) {
      return h('div', { class: 'law' }, sourceHead(slug), h('blockquote', { class: 'law-quote' }, h('p', { class: 'law-text', text: AP.LAWS.sources[slug].first })));
    })];
  };
})(window.AP = window.AP || {});
