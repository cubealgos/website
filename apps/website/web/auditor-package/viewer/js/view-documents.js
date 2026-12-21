// SPDX-License-Identifier: Apache-2.0
// Documents (Jahresabschluss, ELSTER, E-Bilanz: an in-app preview of every HTML, CSV and JSON file, with download),
// the vouchers, the notebooks and the view of any single package file.
(function (AP) {
  'use strict';
  const h = AP.h;
  const S = function () { return AP.state; };
  const dec = new TextDecoder('utf-8');

  const DOC_TITLES = {
    jahresabschluss: ['Jahresabschluss', 'Bilanz (§ 266 HGB) und Gewinn- und Verlustrechnung (§ 275 HGB)'],
    'elster-eingabe': ['ELSTER-Eingabebogen', 'Körperschaft-, Gewerbe- und Umsatzsteuererklärung: die Werte je Zeile'],
    'ebilanz-eingabe': ['E-Bilanz', 'Bilanz und GuV nach der Taxonomie, zur Übermittlung'],
    'ebilanz-kontennachweis': ['E-Bilanz-Kontennachweis', 'Jedes Konto mit seiner Taxonomie-Position'],
    kontenzuordnung: ['Kontenzuordnung', 'Jedes Konto mit seiner Position im Jahresabschluss'],
  };
  const FORMAT = { '.html': 'HTML', '.csv': 'CSV', '.json': 'JSON', '.pdf': 'PDF', '.md': 'Text', '.txt': 'Text', '.svg': 'SVG', '.png': 'PNG' };
  const ORDER = ['jahresabschluss', 'elster-eingabe', 'ebilanz-eingabe', 'ebilanz-kontennachweis', 'kontenzuordnung'];

  function docKey(path) { return path.split('/').pop().replace(/\.[^.]+$/, '').replace(/-\d{4}$/, ''); }
  function docTitle(key) {
    if (DOC_TITLES[key]) return DOC_TITLES[key][0];
    const t = key.replace(/-/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  // documents/<year>/<name>.<ext> grouped: year -> key -> [paths]
  function documents() {
    const out = new Map();
    for (const p of S().pkg.files.keys()) {
      if (!p.startsWith('documents/')) continue;
      const parts = p.split('/');
      const year = parts.length > 2 && /^\d{4}$/.test(parts[1]) ? parts[1] : 'Allgemein';
      const y = out.get(year) || new Map();
      const k = docKey(p);
      y.set(k, (y.get(k) || []).concat([p]));
      out.set(year, y);
    }
    return out;
  }
  const rank = function (k) { const i = ORDER.indexOf(k); return i < 0 ? 99 : i; };
  const formatOrder = function (a, b) { return ['.html', '.pdf', '.csv', '.json'].indexOf(AP.extOf(a)) - ['.html', '.pdf', '.csv', '.json'].indexOf(AP.extOf(b)); };

  AP.views.documents = function () {
    const st = S();
    const docs = documents();
    const years = st.pkg.manifest.years.map(String).sort().reverse();
    const blocks = years.map(function (y) {
      const set = docs.get(y);
      const docgen = st.findings.find(function (f) { return f.rule === 'docgen.build' && String(f.year) === y; });
      if (!set) {
        return AP.card('Geschäftsjahr ' + y, AP.empty('Für ' + y + ' liegen keine Dokumente vor',
          docgen && docgen.verdict === 'FAIL' ? ['Der Jahresabschluss wurde nicht erstellt: ', AP.hashText(docgen.statement)] : 'Das Paket enthält für dieses Jahr keine Dokumente.',
          docgen ? AP.button('Zum Befund', { href: '#/findings/' + docgen.idx + '?verdict=ALL', kind: 'primary' }) : null));
      }
      const keys = Array.from(set.keys()).sort(function (a, b) { return rank(a) - rank(b) || a.localeCompare(b); });
      return AP.card('Geschäftsjahr ' + y, h('ul', { class: 'doc-grid' }, keys.map(function (k) {
        const paths = set.get(k).slice().sort(formatOrder);
        const main = paths[0];
        return h('li', { class: 'doc' },
          h('a', { href: '#/documents/' + main, class: 'doc-link' },
            h('span', { class: 'doc-icon' }, AP.icon('documents')),
            h('span', { class: 'doc-text' }, h('span', { class: 'doc-title', text: docTitle(k) }),
              h('span', { class: 'doc-sub', text: DOC_TITLES[k] ? DOC_TITLES[k][1] : main }))),
          h('span', { class: 'doc-formats' }, paths.map(function (p) {
            return h('a', { href: '#/documents/' + p, class: 'fmt', title: p + ' · ' + AP.formatBytes(st.pkg.files.get(p).entry.size),
              text: FORMAT[AP.extOf(p)] || AP.extOf(p).slice(1).toUpperCase() });
          })));
      })), { meta: keys.length + ' Dokumente' });
    });
    const other = Array.from(docs.keys()).filter(function (y) { return !years.includes(y); });
    other.forEach(function (y) {
      blocks.push(AP.card(y, h('ul', { class: 'file-list' }, Array.from(docs.get(y).values()).flat().map(function (p) {
        return h('li', null, AP.pathLink(p));
      }))));
    });
    const figures = Array.from(st.pkg.files.keys()).filter(function (p) { return p.startsWith('figures/'); });
    if (figures.length) {
      blocks.push(AP.card('Abbildungen', h('ul', { class: 'figure-grid' }, figures.map(function (p) {
        const f = st.pkg.files.get(p);
        const type = { '.svg': 'image/svg+xml', '.png': 'image/png' }[AP.extOf(p)];
        return h('li', null, h('a', { href: '#/file/' + p, class: 'figure-card' },
          type ? h('img', { src: AP.blobUrl(f.data, type), alt: p, loading: 'lazy' }) : AP.icon('file'),
          h('span', { class: 'mono figure-name', text: p.replace(/^figures\//, '') })));
      })), { meta: figures.length + ' Dateien aus den Notebooks' }));
    }
    const node = AP.page({ title: 'Dokumente', sub: 'Die Dokumente, die das Werkzeug aus den Büchern erstellt hat, je Geschäftsjahr; jedes als Vorschau und zum Herunterladen.',
      body: blocks });
    return { area: 'documents', crumbs: [['Dokumente']], title: 'Dokumente', node: node };
  };

  // ------------------------------------------------------------------ one document

  AP.views.document = function (path) {
    const st = S();
    const f = st.pkg.files.get(path);
    if (!f) return AP.views.notFound('Das Dokument ' + path);
    const k = docKey(path);
    const dir = path.slice(0, path.lastIndexOf('/') + 1);
    const siblings = Array.from(st.pkg.files.keys()).filter(function (p) { return p.startsWith(dir) && p.indexOf('/', dir.length) < 0 && docKey(p) === k; }).sort(formatOrder);
    const year = (/^documents\/(\d{4})\//.exec(path) || [])[1];
    const cited = st.findings.filter(function (r) { return r.evidence.some(function (e) { return e.path === path; }); });
    const node = AP.page({
      wide: true,
      eyebrow: (year ? 'Geschäftsjahr ' + year + ' · ' : '') + (FORMAT[AP.extOf(path)] || 'Datei'),
      title: docTitle(k),
      sub: DOC_TITLES[k] ? DOC_TITLES[k][1] : null,
      actions: [AP.downloadButton(path, 'Herunterladen')],
      body: [
        siblings.length > 1 ? h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Format' }, siblings.map(function (p) {
          return h('a', { href: '#/documents/' + p, role: 'tab', class: 'tab', 'aria-selected': String(p === path),
            text: FORMAT[AP.extOf(p)] || AP.extOf(p) });
        })) : null,
        AP.fileMeta(path),
        cited.length ? h('p', { class: 'cited' }, 'Nachweis für: ', cited.map(function (r, i) {
          return [i ? ', ' : '', h('a', { href: '#/findings/' + r.idx + '?verdict=ALL', class: r.verdict === 'FAIL' ? 'fail-text' : null,
            text: AP.ruleTitle(r.rule) + (r.year ? ' ' + r.year : '') + (r.verdict === 'FAIL' ? ' (beanstandet)' : r.verdict === 'PASS' ? ' (bestanden)' : '') })];
        })) : null,
        h('div', { class: 'doc-preview' }, preview(path, f)),
      ],
    });
    return { area: 'documents', crumbs: [['Dokumente', '#/documents'], [docTitle(k) + (year ? ' ' + year : '')], [FORMAT[AP.extOf(path)] || path]],
      title: docTitle(k), node: node };
  };

  function preview(path, f) {
    const ext = AP.extOf(path);
    try {
      if (ext === '.csv') return csvPreview(path);
      if (ext === '.json') return jsonTree(JSON.parse(dec.decode(f.data)));
      if (ext === '.html') { const fr = AP.htmlFrame(dec.decode(f.data), path); fr.classList.add('doc-frame'); return fr; }
    } catch (e) {
      return h('div', null, h('p', { class: 'alert', text: 'Die Datei ließ sich nicht als ' + (FORMAT[ext] || ext) + ' lesen: ' + e.message }),
        h('pre', { class: 'file-text', text: dec.decode(f.data) }));
    }
    return AP.renderFile(path, f, { pkg: S().pkg });
  }

  function csvPreview(path) {
    const t = AP.booksTable(S().pkg, path);
    if (!t || !t.header.length) return AP.empty('Leere Datei', 'Diese CSV-Datei enthält keine Zeile.');
    const numeric = /^-?\d[\d.,]*$/;
    const box = h('div');
    let q = '';
    function paint() {
      const needle = q.trim().toLowerCase();
      const rows = needle ? t.rows.filter(function (r) { return t.header.some(function (k) { return String(r[k]).toLowerCase().indexOf(needle) >= 0; }); }) : t.rows;
      box.replaceChildren(h('p', { class: 'inbox-count', text: rows.length + ' von ' + t.rows.length + ' Zeilen' }),
        h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table data-table compact' },
          h('thead', null, h('tr', null, t.header.map(function (c) { return h('th', { scope: 'col', text: c }); }))),
          h('tbody', null, rows.slice(0, 3000).map(function (r) {
            return h('tr', null, t.header.map(function (c) { return h('td', { class: numeric.test(r[c]) ? 'num' : null }, AP.hashText(r[c])); }));
          })))));
    }
    paint();
    return h('div', { class: 'csv' }, t.comments.length ? h('pre', { class: 'file-text csv-comments', text: t.comments.join('\n') }) : null,
      h('div', { class: 'toolbar' }, AP.searchField('In der Tabelle suchen', '', function (v) { q = v; paint(); })), box);
  }

  // A JSON value as a tree: objects and arrays fold; children are built when opened.
  function jsonTree(v) {
    return h('div', { class: 'json-tree' }, node(null, v, 0));
  }
  function node(key, v, depth) {
    const label = key === null ? null : h('span', { class: 'json-key', text: key });
    if (v === null || typeof v !== 'object') {
      const cls = v === null ? 'json-null' : typeof v === 'number' ? 'json-num' : typeof v === 'boolean' ? 'json-bool' : 'json-str';
      return h('div', { class: 'json-leaf' }, label, label ? ': ' : null, h('span', { class: cls, text: typeof v === 'string' ? '"' + v + '"' : String(v) }));
    }
    const arr = Array.isArray(v);
    const keys = arr ? v.map(function (_, i) { return i; }) : Object.keys(v);
    const det = h('details', { class: 'json-node', open: depth < 2 },
      h('summary', null, label, label ? ': ' : null, h('span', { class: 'json-brace', text: arr ? '[' + keys.length + ']' : '{' + keys.length + '}' })));
    let built = false;
    const build = function () {
      if (built) return;
      built = true;
      det.appendChild(h('div', { class: 'json-children' }, keys.slice(0, 2000).map(function (k) { return node(String(k), v[k], depth + 1); }),
        keys.length > 2000 ? h('p', { class: 'muted', text: (keys.length - 2000) + ' weitere' }) : null));
    };
    if (det.open) build();
    det.addEventListener('toggle', function () { if (det.open) build(); });
    return det;
  }

  // ------------------------------------------------------------------ vouchers

  const VOUCHER_TYPES = { AR: 'Ausgangsrechnung', ER: 'Eingangsrechnung', KA: 'Kontoauszug', BX: 'Handelsbestätigung', EB: 'Eigenbeleg',
    ST: 'Steuer', TX: 'Tausch', GV: 'Gesellschaftsvertrag' };
  AP.voucherType = function (id) { return VOUCHER_TYPES[String(id).split('-')[0].toUpperCase()] || 'Beleg'; };

  function voucherRows() {
    const b = S().books;
    const map = new Map();
    b.entries.forEach(function (e) {
      if (!e.voucher) return;
      const id = e.voucher.toUpperCase();
      const v = map.get(id) || { id: id, entries: [], path: b.voucherFiles.get(id.toLowerCase()) || null };
      v.entries.push(e);
      map.set(id, v);
    });
    b.voucherFiles.forEach(function (path, low) {
      const id = low.toUpperCase();
      if (!map.has(id)) map.set(id, { id: id, entries: [], path: path });
    });
    const sums = AP.voucherSums();
    return Array.from(map.values()).map(function (v) {
      const inv = b.invoices.get(v.id);
      const first = v.entries[0];
      const f = v.path ? S().pkg.files.get(v.path) : null;
      const listed = v.path ? sums.get(v.path.split('/').pop().toLowerCase()) : null;
      return Object.assign(v, {
        type: AP.voucherType(v.id), date: inv ? inv.date : first ? first.date : '',
        partner: inv ? inv.counterparty : first ? first.text : '', amount: inv ? inv.gross : first ? first.debit : 0,
        state: !v.path ? 'missing' : listed && listed !== f.entry.sha256 ? 'changed' : listed ? 'ok' : 'unlisted',
      });
    });
  }

  AP.views.vouchers = function (r) {
    const st = S();
    if (!st.books || !st.books.ok) {
      const files = Array.from(st.pkg.files.keys()).filter(function (p) { return p.startsWith('vouchers/'); });
      return { area: 'vouchers', crumbs: [['Belege']], title: 'Belege', node: AP.page({ title: 'Belege',
        sub: 'Die Bücher des Pakets sind nicht lesbar; die Belegdateien stehen hier ohne ihre Buchungen.',
        body: files.length ? AP.card('Belegdateien', h('ul', { class: 'file-list' }, files.map(function (p) { return h('li', null, AP.pathLink(p)); })))
          : AP.empty('Keine Belege', 'Das Paket enthält keine Belegdateien.') }) };
    }
    const all = voucherRows();
    const fl = { q: r.q.get('q') || '', type: r.q.get('type') || '', state: r.q.get('state') || '', sort: r.q.get('sort') || 'date' };
    const box = h('div');
    const count = h('p', { class: 'inbox-count', role: 'status', 'aria-live': 'polite' });
    const STATE = { ok: 'geprüft', missing: 'fehlt', changed: 'verändert', unlisted: 'ohne Prüfsumme' };
    const cols = [
      { key: 'id', label: 'Beleg', sort: function (v) { return v.id; }, cell: function (v) { return AP.voucherLink(v.id); } },
      { key: 'type', label: 'Art', sort: function (v) { return v.type; }, cell: function (v) { return v.type; } },
      { key: 'date', label: 'Datum', sort: function (v) { return v.date + v.id; }, cell: function (v) { return h('span', { class: 'nowrap', text: AP.date(v.date) }); } },
      { key: 'partner', label: 'Geschäftspartner oder Text', cls: 'cell-text', sort: function (v) { return v.partner.toLowerCase(); }, cell: function (v) { return AP.mark(v.partner, fl.q); } },
      { key: 'amount', label: 'Betrag', num: true, sort: function (v) { return v.amount; }, cell: function (v) { return v.amount ? AP.amount(v.amount) : ''; } },
      { key: 'entries', label: 'Buchungen', sort: function (v) { return v.entries.length; }, cell: function (v) {
        return v.entries.length ? h('span', null, v.entries.slice(0, 2).map(function (e, i) { return [i ? ', ' : '', AP.entryLink(e.id)]; }),
          v.entries.length > 2 ? ' +' + (v.entries.length - 2) : '') : h('span', { class: 'muted', text: 'keine' });
      } },
      { key: 'state', label: 'Prüfsumme', sort: function (v) { return v.state; }, cell: function (v) {
        return h('span', { class: v.state === 'ok' ? 'ok-text' : 'flag', text: STATE[v.state] });
      } },
    ];
    function paint() {
      const needle = fl.q.trim().toLowerCase();
      const rows = all.filter(function (v) {
        if (fl.type && v.type !== fl.type) return false;
        if (fl.state && v.state !== fl.state) return false;
        if (needle && (v.id + ' ' + v.type + ' ' + v.partner + ' ' + v.entries.map(function (e) { return e.id; }).join(' ')).toLowerCase().indexOf(needle) < 0) return false;
        return true;
      });
      count.textContent = rows.length + ' von ' + all.length + ' Belegen';
      box.replaceChildren(rows.length ? AP.table(cols, rows, { sort: fl.sort, id: 'vouchers-table', caption: 'Belege',
        onSort: function (s) { fl.sort = s; sync(); paint(); }, rowAttrs: function (v) { return { class: v.state !== 'ok' ? 'row-flag' : null }; } })
        : AP.empty('Keine Belege gefunden', 'Mit diesen Filtern zeigt die Liste nichts.'));
    }
    function sync() { AP.setQuery({ q: fl.q, type: fl.type, state: fl.state, sort: fl.sort === 'date' ? '' : fl.sort }); }
    const set = function (k) { return function (v) { fl[k] = v; sync(); paint(); }; };
    const types = Array.from(new Set(all.map(function (v) { return v.type; }))).sort();
    const problems = all.filter(function (v) { return v.state !== 'ok'; }).length;
    paint();
    const node = AP.page({
      wide: true, title: 'Belege',
      sub: all.length + ' Belege · ' + (problems ? problems + ' fehlen, weichen ab oder stehen nicht in SHA256SUMS' : 'jeder vorhanden und passend zu SHA256SUMS'),
      body: [h('div', { class: 'toolbar' }, AP.searchField('Beleg, Geschäftspartner oder Buchung', fl.q, set('q'), { id: 'vouchers-search' }),
        AP.select('Art', [['', 'Alle']].concat(types.map(function (t) { return [t, t]; })), fl.type, set('type')),
        AP.select('Prüfsumme', [['', 'Alle'], ['ok', 'geprüft'], ['missing', 'fehlt'], ['changed', 'verändert'], ['unlisted', 'ohne Prüfsumme']], fl.state, set('state'))),
      count, box],
    });
    return { area: 'vouchers', crumbs: [['Belege']], title: 'Belege', node: node };
  };

  AP.views.voucher = function (id) {
    const st = S();
    if (!st.books || !st.books.ok) return AP.views.notFound('Der Beleg ' + id);
    const v = voucherRows().find(function (x) { return x.id === id.toUpperCase(); });
    if (!v) return AP.views.notFound('Der Beleg ' + id);
    const inv = st.books.invoices.get(v.id);
    const named = st.findings.filter(function (f) {
      const text = [f.statement].concat(f.evidence.map(function (e) { return e.text; })).join(' ').toUpperCase();
      return text.indexOf(v.id) >= 0 || v.entries.some(function (e) { return text.indexOf(e.id) >= 0; });
    });
    const node = AP.page({
      eyebrow: v.type + (v.date ? ' · ' + AP.date(v.date) : ''),
      title: [h('span', { class: 'mono', text: v.id })],
      sub: v.partner,
      actions: v.path ? [AP.downloadButton(v.path, 'Herunterladen')] : null,
      body: h('div', { class: 'split split-wide' },
        AP.card('Beleg', v.path ? AP.voucherBody(v.path, { download: false }) : h('div', { class: 'alert' }, AP.icon('findings'),
          h('span', null, 'Der Beleg ', h('strong', { class: 'mono', text: v.id }), ' liegt nicht im Paket, obwohl ', String(v.entries.length),
            v.entries.length === 1 ? ' Buchung ihn nennt.' : ' Buchungen ihn nennen.')), { meta: v.path || 'fehlt' }),
        h('div', { class: 'stack' },
          AP.card('Buchungen', v.entries.length ? AP.table([
            { label: 'Buchung', cell: function (e) { return AP.entryLink(e.id); } },
            { label: 'Datum', cell: function (e) { return AP.date(e.date); } },
            { label: 'Betrag', num: true, cell: function (e) { return AP.amount(e.debit); } },
          ], v.entries, { cls: 'compact' }) : AP.empty('Keine Buchung nennt diesen Beleg'), { meta: String(v.entries.length) }),
          inv ? AP.card(inv.direction === 'out' ? 'Ausgangsrechnung' : 'Eingangsrechnung', AP.facts([
            ['Geschäftspartner', inv.counterparty], ['Land', inv.country], ['Leistung', inv.item], ['Netto', AP.amount(inv.net, { unit: true })],
            ['Steuer', inv.reverseCharge ? '§ 13b UStG' : AP.amount(inv.vat, { unit: true })], ['Brutto', AP.amount(inv.gross, { unit: true })],
            ['Fällig', AP.date(inv.due)]])) : null,
          AP.card('Prüfungen', named.length ? h('ul', { class: 'finding-list' }, named.map(function (f) {
            return h('li', null, h('a', { href: '#/findings/' + f.idx + '?verdict=ALL', class: 'finding-row' }, AP.verdictBadge(f.verdict),
              h('span', { class: 'finding-main' }, h('span', { class: 'finding-title', text: f.title + (f.year ? ' ' + f.year : '') }),
                h('span', { class: 'finding-text' }, AP.hashText(f.statement, true)))));
          })) : AP.empty('Keine Prüfung nennt diesen Beleg')))),
    });
    return { area: 'vouchers', crumbs: [['Belege', '#/vouchers'], [v.id]], title: 'Beleg ' + v.id, node: node };
  };

  // ------------------------------------------------------------------ notebooks

  function nbOf(s) {
    try { return JSON.parse(dec.decode(S().pkg.files.get(s.notebook).data)); } catch (e) { return null; }
  }

  AP.views.notebooks = function () {
    const m = S().pkg.manifest;
    const node = AP.page({
      title: 'Notebooks',
      sub: 'Jeder Abschnitt des Pakets ist ein headless ausgeführtes Jupyter-Notebook: der Text, der Code, der lief, und seine Ausgaben.',
      body: h('ol', { class: 'nb-grid' }, m.sections.map(function (s, i) {
        const nb = nbOf(s);
        const cells = nb && nb.cells ? nb.cells : [];
        const code = cells.filter(function (c) { return c.cell_type === 'code'; }).length;
        const figs = cells.reduce(function (n, c) {
          return n + (c.outputs || []).filter(function (o) { return o.data && (o.data['image/png'] || o.data['image/svg+xml']); }).length;
        }, 0);
        const firstMd = cells.find(function (c) { return c.cell_type === 'markdown'; });
        const blurb = firstMd ? AP.joinSource(firstMd.source).split('\n').filter(function (l) { return l.trim() && !l.startsWith('#'); })[0] || '' : '';
        return h('li', null, h('a', { href: '#/section/' + s.id, class: 'nb-card' },
          h('span', { class: 'nb-num mono', text: String(i).padStart(2, '0') }),
          h('span', { class: 'nb-title', text: s.title }),
          h('span', { class: 'nb-blurb', text: blurb.replace(/[*_`]/g, '').slice(0, 150) }),
          h('span', { class: 'nb-meta' }, nb ? cells.length + ' Zellen · ' + code + ' mit Code' + (figs ? ' · ' + figs + ' Abbildungen' : '') : 'nicht lesbar')));
      })),
    });
    return { area: 'notebooks', crumbs: [['Notebooks']], title: 'Notebooks', node: node };
  };

  AP.views.section = function (id) {
    const st = S();
    const m = st.pkg.manifest;
    const s = m.sections.find(function (x) { return x.id === id; });
    if (!s) return AP.views.notFound('Der Abschnitt ' + id);
    const nb = nbOf(s);
    const body = nb ? AP.renderNotebook(nb, { pkg: st.pkg, from: s.notebook })
      : AP.empty('Das Notebook ist kein lesbares JSON', s.notebook);
    const idx = m.sections.indexOf(s);
    const prev = m.sections[idx - 1];
    const next = m.sections[idx + 1];
    const toc = h('nav', { class: 'toc', 'aria-label': 'Auf dieser Seite' });
    const node = h('div', { class: 'page page-section' },
      h('header', { class: 'section-head' },
        h('p', { class: 'eyebrow', text: 'Abschnitt ' + String(idx).padStart(2, '0') + (s.year ? ' · ' + s.year : '') }),
        h('div', { class: 'section-tools' }, AP.downloadButton(s.notebook, 'Notebook'))),
      AP.fictitious() ? h('p', { class: 'fictitious fictitious-section', text: AP.FICTITIOUS }) : null,
      AP.fileMeta(s.notebook),
      h('div', { class: 'section-layout' }, h('div', { class: 'section-main' }, body), toc),
      h('nav', { class: 'pager', 'aria-label': 'Abschnitte' },
        prev ? h('a', { href: '#/section/' + prev.id }, h('span', { class: 'pager-label', text: 'Zurück' }), h('span', { text: prev.title })) : h('span'),
        next ? h('a', { href: '#/section/' + next.id }, h('span', { class: 'pager-label', text: 'Weiter' }), h('span', { text: next.title })) : h('span')));
    return { area: 'notebooks', crumbs: [['Notebooks', '#/notebooks'], [s.title]], title: s.title, node: node,
      after: function () {
        const heads = Array.from(node.querySelectorAll('.section-main .cell-md h2'));
        if (heads.length < 2) { toc.remove(); node.querySelector('.section-layout').classList.add('no-toc'); return; }
        toc.appendChild(h('p', { class: 'toc-title', text: 'Auf dieser Seite' }));
        toc.appendChild(h('ul', null, heads.map(function (hd) {
          return h('li', null, h('button', { type: 'button', class: 'link-btn', text: hd.textContent,
            onclick: function () { hd.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }));
        })));
      } };
  };

  // ------------------------------------------------------------------ any single file

  AP.fileMeta = function (path) {
    const f = S().pkg.files.get(path);
    return h('div', { class: 'file-meta' },
      h('span', { class: 'mono', text: path }),
      h('span', { text: AP.formatBytes(f.entry.size) }),
      h('span', { text: f.entry.media_type }),
      h('span', { class: 'verified mono' }, 'SHA-256 ', AP.hashButton(f.entry.sha256), ' geprüft'));
  };

  AP.views.file = function (path) {
    const st = S();
    const f = st.pkg.files.get(path);
    if (!f) return AP.views.notFound('Die Datei ' + path);
    if (path.startsWith('notebooks/')) {
      const s = st.pkg.manifest.sections.find(function (x) { return x.notebook === path; });
      if (s) return AP.views.section(s.id);
    }
    const cited = st.findings.filter(function (r) { return r.evidence.some(function (e) { return e.path === path; }); });
    const top = path.split('/')[0];
    const label = { books: 'Bücher', chain: 'Chain', checks: 'Prüfergebnisse', figures: 'Abbildungen', vouchers: 'Belege', documents: 'Dokumente' }[top] || 'Datei';
    const node = AP.page({
      wide: true,
      eyebrow: label,
      title: path.split('/').pop(),
      titleClass: 'file-title',
      actions: [AP.downloadButton(path, 'Herunterladen')],
      body: [AP.fileMeta(path),
        cited.length ? h('p', { class: 'cited' }, 'Nachweis für: ', cited.map(function (r, i) {
          return [i ? ', ' : '', h('a', { href: '#/findings/' + r.idx + '?verdict=ALL', class: r.verdict === 'FAIL' ? 'fail-text' : null,
            text: AP.ruleTitle(r.rule) + (r.year ? ' ' + r.year : '') + (r.verdict === 'FAIL' ? ' (beanstandet)' : r.verdict === 'PASS' ? ' (bestanden)' : '') })];
        })) : null,
        h('div', { class: 'file-body' }, AP.renderFile(path, f, { pkg: st.pkg }))],
    });
    return { area: 'integrity', crumbs: [['Integrität', '#/integrity'], [path]], title: path.split('/').pop(), node: node };
  };
})(window.AP = window.AP || {});
