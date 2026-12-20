// SPDX-License-Identifier: Apache-2.0
// The page: open a package by file pick or drop, verify it, then show overview, sections, checks and files.
// State lives in memory only; navigation uses the URL fragment, which never leaves the browser.
(function (AP) {
  'use strict';
  const h = AP.h;
  const $ = function (sel) { return document.querySelector(sel); };
  let pkg = null;

  const TOP_LABELS = {
    documents: 'Dokumente', figures: 'Abbildungen', books: 'Bücher', vouchers: 'Belege', chain: 'Chain',
    checks: 'Prüfergebnisse', notebooks: 'Notebooks',
  };
  const COMPANY_LABELS = [
    ['name', 'Name'], ['legal_form', 'Rechtsform'], ['seat', 'Sitz'], ['address', 'Anschrift'],
    ['register_court', 'Registergericht'], ['register_number', 'Registernummer'], ['tax_number', 'Steuernummer'],
    ['tax_office', 'Finanzamt'], ['municipality', 'Gemeinde'], ['managing_directors', 'Geschäftsführung'],
  ];

  function setState(state) { document.body.dataset.state = state; }

  // ------------------------------------------------------------------ opening

  async function open(file) {
    if (!file) return;
    AP.revokeAll();
    pkg = null;
    setState('loading');
    const status = $('#status');
    status.textContent = file.name + ' wird geprüft …';
    $('#refusal').replaceChildren();
    try {
      const result = await AP.openPackage(file, function (done, total) {
        status.textContent = file.name + ': SHA-256 ' + done + ' von ' + total + ' Dateien geprüft';
      });
      pkg = Object.assign(result, { name: file.name });
      status.textContent = '';
      buildNav();
      setState('ready');
      if (location.hash && location.hash !== '#/overview') location.hash = '#/overview'; else route();
    } catch (err) {
      showRefusal(file.name, err);
    }
  }

  function showRefusal(name, err) {
    setState('refused');
    $('#status').textContent = '';
    const rule = err instanceof AP.PackageError ? err.rule : 'Structure';
    const details = (err.details || []).slice(0, 50);
    $('#refusal').replaceChildren(h('div', { class: 'card refusal', role: 'alert' },
      h('p', { class: 'eyebrow', text: 'Paket abgelehnt' }),
      h('h1', { text: name }),
      h('p', null, 'Das Paket verletzt die Regel ', h('strong', { text: rule }),
        ' des Formats. Von einem abgelehnten Paket wird nichts angezeigt.'),
      h('pre', { class: 'file-text', id: 'refusal-message', text: err.message }),
      details.length > 1 ? h('ul', { class: 'mismatches' }, details.map(function (d) {
        return h('li', { class: 'mono', text: d });
      })) : null));
  }

  // ------------------------------------------------------------------ navigation

  function navLink(href, label, extra) {
    return h('a', { href: href, class: 'nav-link', 'data-href': href }, h('span', { text: label }), extra || null);
  }

  function buildNav() {
    const m = pkg.manifest;
    const fails = pkg.results.filter(function (r) { return r.verdict === 'FAIL'; }).length;
    const groups = {};
    for (const path of pkg.files.keys()) {
      const top = path.split('/')[0];
      if (top === 'notebooks') continue;
      (groups[top] = groups[top] || []).push(path);
    }
    $('#nav').replaceChildren(
      h('div', { class: 'nav-group' },
        navLink('#/overview', 'Überblick'),
        navLink('#/checks', 'Prüfergebnisse', fails ? h('span', { class: 'badge badge-fail', text: String(fails) })
          : h('span', { class: 'badge badge-pass', text: 'ok' }))),
      h('div', { class: 'nav-group' }, h('p', { class: 'nav-title', text: 'Abschnitte' }),
        m.sections.map(function (s) { return navLink('#/section/' + s.id, s.title); })),
      h('div', { class: 'nav-group' }, h('p', { class: 'nav-title', text: 'Dateien' }),
        ['documents', 'figures', 'books', 'vouchers', 'chain', 'checks'].filter(function (g) { return groups[g]; })
          .map(function (g) {
            return h('details', { class: 'nav-folder', open: g === 'documents' },
              h('summary', null, TOP_LABELS[g], h('span', { class: 'count', text: String(groups[g].length) })),
              groups[g].map(function (p) { return navLink('#/file/' + p, p.slice(g.length + 1)); }));
          })));
    $('#package-name').textContent = pkg.name;
  }

  function markActive() {
    const want = location.hash.startsWith('#/checks') ? '#/checks' : location.hash;
    document.querySelectorAll('.nav-link').forEach(function (a) {
      if (a.dataset.href === want) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function route() {
    if (!pkg) return;
    const hash = decodeURIComponent(location.hash.slice(1) || '/overview');
    const main = $('#content');
    let view;
    if (hash.startsWith('/section/')) view = sectionView(hash.slice('/section/'.length));
    else if (hash.startsWith('/file/')) view = fileView(hash.slice('/file/'.length));
    else if (hash.startsWith('/checks')) view = checksView(hash.split('/')[2] || 'ALL');
    else view = overview();
    main.replaceChildren(view);
    main.scrollTop = 0;
    window.scrollTo(0, 0);
    markActive();
  }

  // ------------------------------------------------------------------ views

  function overview() {
    const m = pkg.manifest;
    const c = m.company;
    const fails = pkg.results.filter(function (r) { return r.verdict === 'FAIL'; });
    const tile = function (label, value, cls) {
      return h('div', { class: 'tile ' + (cls || '') }, h('p', { class: 'tile-label', text: label }),
        h('p', { class: 'tile-value', text: String(value) }));
    };
    return h('div', { class: 'view' },
      h('p', { class: 'eyebrow', text: 'Prüfungspaket · Geschäftsjahr ' + m.year }),
      h('h1', { text: c.name + ' ' + c.legal_form }),
      h('p', { class: 'lead' }, 'Bücher ' + m.years.join(', ') + '. ',
        h('span', { class: 'verified' }, 'Alle ' + pkg.files.size + ' Dateien stimmen mit dem Manifest überein (SHA-256).')),
      h('div', { class: 'tiles' },
        tile('Prüfungen bestanden', m.checks.pass, 'tile-pass'),
        tile('Beanstandet', m.checks.fail, m.checks.fail ? 'tile-fail' : ''),
        tile('Nicht anwendbar', m.checks.na),
        tile('Dateien', pkg.files.size)),
      fails.length ? h('section', { class: 'card' }, h('h2', { text: 'Beanstandungen' }),
        h('ul', { class: 'fail-list' }, fails.map(function (r) {
          return h('li', null, h('a', { href: '#/checks/FAIL', class: 'mono', text: r.rule }),
            r.year ? ' (' + r.year + ') ' : ' ', r.statement);
        }))) : null,
      h('div', { class: 'two-col' },
        h('section', { class: 'card' }, h('h2', { text: 'Gesellschaft' }), h('dl', { class: 'facts' },
          COMPANY_LABELS.filter(function (k) { return c[k[0]] !== undefined; }).map(function (k) {
            const v = c[k[0]];
            return [h('dt', { text: k[1] }), h('dd', { text: Array.isArray(v) ? v.join(', ') : v })];
          }))),
        h('section', { class: 'card' }, h('h2', { text: 'Paket' }), h('dl', { class: 'facts' },
          [['Datei', pkg.name], ['Format', m.format + ' ' + m.format_version],
            ['Werkzeug', m.tool.name + ' ' + m.tool.version], ['Sprache', m.language],
            ['Variante', m.variant === null ? '–' : m.variant], ['Seed', m.seed === null ? '–' : String(m.seed)]]
            .map(function (kv) { return [h('dt', { text: kv[0] }), h('dd', { class: 'mono', text: kv[1] })]; })))),
      h('section', { class: 'card' }, h('h2', { text: 'Abschnitte' }), h('ol', { class: 'section-list' },
        m.sections.map(function (s) { return h('li', null, h('a', { href: '#/section/' + s.id, text: s.title })); }))));
  }

  function fileMeta(path) {
    const f = pkg.files.get(path);
    return h('div', { class: 'file-meta' },
      h('span', { class: 'mono', text: path }),
      h('span', { text: AP.formatBytes(f.entry.size) }),
      h('span', { text: f.entry.media_type }),
      h('span', { class: 'verified mono', title: 'SHA-256 ' + f.entry.sha256,
        text: 'SHA-256 ' + f.entry.sha256.slice(0, 12) + '… geprüft' }),
      h('a', { href: AP.blobUrl(f.data, 'application/octet-stream'), download: path.split('/').pop(),
        text: 'Speichern' }));
  }

  function sectionView(id) {
    const s = pkg.manifest.sections.find(function (x) { return x.id === id; });
    if (!s) return notFound('Abschnitt ' + id);
    const ctx = { pkg: pkg, from: s.notebook };
    let body;
    try {
      body = AP.renderNotebook(JSON.parse(new TextDecoder().decode(pkg.files.get(s.notebook).data)), ctx);
    } catch (e) {
      body = h('p', { class: 'muted', text: 'Das Notebook ist kein lesbares JSON: ' + e.message });
    }
    const idx = pkg.manifest.sections.indexOf(s);
    const prev = pkg.manifest.sections[idx - 1];
    const next = pkg.manifest.sections[idx + 1];
    return h('div', { class: 'view' },
      h('p', { class: 'eyebrow', text: 'Abschnitt ' + (idx + 1) + ' von ' + pkg.manifest.sections.length }),
      fileMeta(s.notebook), body,
      h('nav', { class: 'pager' },
        prev ? h('a', { href: '#/section/' + prev.id, text: '← ' + prev.title }) : h('span'),
        next ? h('a', { href: '#/section/' + next.id, text: next.title + ' →' }) : h('span')));
  }

  function fileView(path) {
    const f = pkg.files.get(path);
    if (!f) return notFound(path);
    if (path.startsWith('notebooks/')) {
      const s = pkg.manifest.sections.find(function (x) { return x.notebook === path; });
      if (s) return sectionView(s.id);
    }
    const cited = pkg.results.filter(function (r) {
      return r.evidence.some(function (e) { return e.path === path; });
    });
    return h('div', { class: 'view' },
      h('p', { class: 'eyebrow', text: TOP_LABELS[path.split('/')[0]] || 'Datei' }),
      h('h1', { class: 'file-title', text: path.split('/').pop() }),
      fileMeta(path),
      cited.length ? h('p', { class: 'cited' }, 'Beleg für: ', cited.map(function (r, i) {
        return [i ? ', ' : '', h('a', { href: '#/checks/' + r.verdict, class: 'mono' + (r.verdict === 'FAIL' ? ' fail-text' : ''),
          text: r.rule + (r.year ? ' ' + r.year : '') + ' ' + r.verdict })];
      })) : null,
      h('div', { class: 'file-body' }, AP.renderFile(path, f, { pkg: pkg })));
  }

  function verdictBadge(v) {
    return h('span', { class: 'verdict verdict-' + v.toLowerCase(), text: v });
  }

  function checksView(filter) {
    const all = pkg.results;
    const shown = filter === 'ALL' ? all : all.filter(function (r) { return r.verdict === filter; });
    const count = function (v) { return all.filter(function (r) { return r.verdict === v; }).length; };
    const button = function (v, label, n) {
      return h('a', { href: '#/checks/' + v, class: 'filter', 'aria-pressed': String(filter === v),
        'data-verdict': v }, label, h('span', { class: 'count', text: String(n) }));
    };
    return h('div', { class: 'view' },
      h('p', { class: 'eyebrow', text: pkg.manifest.checks.path }),
      h('h1', { text: 'Prüfergebnisse' }),
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Nach Urteil filtern' },
        button('ALL', 'Alle', all.length), button('FAIL', 'FAIL', count('FAIL')),
        button('PASS', 'PASS', count('PASS')), button('N-A', 'N-A', count('N-A'))),
      h('div', { class: 'table-wrap' }, h('table', { class: 'checks-table', id: 'checks-table' },
        h('thead', null, h('tr', null, ['Urteil', 'Regel', 'Jahr', 'Norm', 'Feststellung', 'Belege'].map(function (t) {
          return h('th', { text: t });
        }))),
        h('tbody', null, shown.map(function (r) {
          return h('tr', { class: 'row-' + r.verdict.toLowerCase(), 'data-verdict': r.verdict },
            h('td', null, verdictBadge(r.verdict)),
            h('td', { class: 'mono', text: r.rule }),
            h('td', { class: 'mono', text: r.year === null ? '–' : String(r.year) }),
            h('td', { text: r.norm || '–' }),
            h('td', { text: r.statement }),
            h('td', null, r.evidence.length ? h('ul', { class: 'evidence' }, r.evidence.map(function (e) {
              const ok = e.path && pkg.files.has(e.path);
              return h('li', null, e.text, ok ? [' ', h('a', { href: AP.fileHref({ pkg: pkg }, e.path),
                class: 'mono evidence-link', text: e.path })] : (e.path ? h('span', { class: 'mono muted',
                text: ' ' + e.path + ' (nicht im Paket)' }) : null));
            })) : h('span', { class: 'muted', text: '–' })));
        })))),
      shown.length ? null : h('p', { class: 'muted', text: 'Keine Ergebnisse mit diesem Urteil.' }));
  }

  function notFound(what) {
    return h('div', { class: 'view' }, h('h1', { text: 'Nicht im Paket' }), h('p', { class: 'mono', text: what }));
  }

  // ------------------------------------------------------------------ wiring

  function init() {
    setState('empty');
    const input = $('#file-input');
    input.addEventListener('change', function () { open(input.files[0]); input.value = ''; });
    document.querySelectorAll('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () { input.click(); });
    });
    // A drop anywhere opens the package; the browser's own handling (navigating to the file) is suppressed.
    let depth = 0;
    window.addEventListener('dragenter', function (e) { e.preventDefault(); depth++; document.body.classList.add('dragging'); });
    window.addEventListener('dragleave', function () { if (--depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
    window.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
    window.addEventListener('drop', function (e) {
      e.preventDefault();
      depth = 0;
      document.body.classList.remove('dragging');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) open(f);
    });
    window.addEventListener('hashchange', route);
    if (!('DecompressionStream' in window)) {
      $('#status').textContent = 'Dieser Browser kann keine Zip-Dateien entpacken (DecompressionStream fehlt).';
    }
  }

  AP.open = open;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.AP = window.AP || {});
