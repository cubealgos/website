// SPDX-License-Identifier: Apache-2.0
// The integrity page: what was verified on open, the package's own SHA-256, how it was built, the command that
// rebuilds it byte for byte, and the manifest with every file's hash.
(function (AP) {
  'use strict';
  const h = AP.h;
  const S = function () { return AP.state; };

  AP.views.integrity = function (r) {
    const st = S();
    const m = st.pkg.manifest;
    const files = Array.from(st.pkg.files.values()).map(function (f) { return f.entry; });
    const total = files.reduce(function (s, e) { return s + e.size; }, 0);
    const folders = new Map();
    files.forEach(function (e) { const t = e.path.split('/')[0]; folders.set(t, (folders.get(t) || 0) + 1); });

    const verified = h('ul', { class: 'checklist' }, [
      ['Grenzen', 'Größe, Anzahl und Verdichtung der Einträge innerhalb der Grenzen des Formats'],
      ['Struktur', 'Zip ohne Verschlüsselung, Pfade nach Abschnitt 3 des Formats, manifest.json als erster Eintrag'],
      ['Manifest', 'manifest.json und checks/results.json entsprechen ihrem Schema; die Abschnitte stehen in der festen Reihenfolge'],
      ['SHA-256', 'Alle ' + files.length + ' Dateien stimmen mit dem Manifest überein (SHA-256)'],
      ['Prüfzahlen', m.checks.pass + ' bestanden, ' + m.checks.fail + ' beanstandet, ' + m.checks.na + ' nicht anwendbar: wie in checks/results.json'],
    ].map(function (x) {
      return h('li', null, h('span', { class: 'check-ok' }, AP.icon('check')), h('span', null, h('strong', { text: x[0] }), h('span', { class: 'muted', text: ' · ' + x[1] })));
    }));

    // The command that rebuilds the package from the same books folder (BÜCHER) and compares the result.
    const out = 'neu-' + m.year + '.auditpkg';
    const lines = [
      'PYTHONPATH=src .venv/bin/python -m auditor_package build --books BÜCHER --year ' + m.year +
        (m.seed !== null && m.seed !== undefined ? ' --seed ' + m.seed + ' --variant ' + m.variant : '') + ' --out ' + out,
      'sha256sum ' + out,
    ];
    const cmd = lines.join('\n');
    const repro = m.sections.find(function (s) { return s.id === 'reproduction'; });

    let q = r.q.get('q') || '';
    let folder = r.q.get('folder') || '';
    const box = h('div');
    const count = h('p', { class: 'inbox-count', role: 'status', 'aria-live': 'polite' });
    function paint() {
      const needle = q.trim().toLowerCase();
      const rows = files.filter(function (e) {
        return (!folder || e.path.split('/')[0] === folder) && (!needle || (e.path + ' ' + e.sha256 + ' ' + e.media_type).toLowerCase().indexOf(needle) >= 0);
      });
      count.textContent = rows.length + ' von ' + files.length + ' Dateien';
      box.replaceChildren(rows.length ? AP.table([
        { key: 'path', label: 'Pfad', cls: 'cell-path', sort: function (e) { return e.path; }, cell: function (e) { return h('a', { href: AP.hrefFor(e.path), class: 'mono', text: e.path }); } },
        { key: 'type', label: 'Typ', sort: function (e) { return e.media_type; }, cell: function (e) { return h('span', { class: 'muted', text: e.media_type }); } },
        { key: 'size', label: 'Größe', num: true, sort: function (e) { return e.size; }, cell: function (e) { return AP.formatBytes(e.size); } },
        { key: 'sha', label: 'SHA-256', cell: function (e) { return h('span', { class: 'mono' }, AP.hashButton(e.sha256)); } },
        { key: 'ok', label: '', cell: function () { return h('span', { class: 'check-ok', title: 'geprüft' }, AP.icon('check')); } },
      ], rows, { id: 'manifest-table', cls: 'compact', caption: 'Manifest' }) : AP.empty('Keine Datei passt', 'Suche oder Ordner ändern.'));
    }
    paint();

    const node = AP.page({
      wide: true,
      title: 'Integrität',
      sub: 'Was beim Öffnen geprüft wurde, wie das Paket entstand und wie es sich Byte für Byte nachbauen lässt.',
      body: [
        h('div', { class: 'split' },
          AP.card('Beim Öffnen geprüft', [verified,
            AP.facts([['Paketdatei', st.pkg.name, 'mono'], ['Größe', AP.formatBytes(st.fileSize) + ' gepackt, ' + AP.formatBytes(total) + ' entpackt'],
              ['SHA-256 des Pakets', h('span', { class: 'mono' }, AP.hashButton(st.pkgHash))]])],
          { cls: 'card-ok', meta: 'im Browser, ohne Server' }),
          AP.card('Herkunft', AP.facts([
            ['Format', m.format + ' ' + m.format_version, 'mono'], ['Werkzeug', m.tool.name + ' ' + m.tool.version, 'mono'],
            ['Geschäftsjahr', String(m.year)], ['Bücher', m.years.join(', ')], ['Sprache', m.language],
            ['Abschnitte', m.sections.length + ' ausgeführte Notebooks'], ['Prüfungen', String(m.checks.pass + m.checks.fail + m.checks.na)]]))),
        AP.card('Reproduzieren', [
          h('p', null, 'Aus denselben Büchern neu gebaut, im Ordner des Werkzeugs auditor-package, ist das Paket Byte für Byte gleich, wenn dieselbe Python-Version, dieselben Bibliotheken und dieselbe zlib laufen; der SHA-256 muss dem oben entsprechen.'),
          h('pre', { class: 'code cmd', id: 'reproduce-command' }, h('code', null, AP.highlight(cmd, 'sh'))),
          h('div', { class: 'btn-row' }, AP.copyButton(cmd, 'Befehl kopieren'),
            repro ? AP.button('Abschnitt Reproduktion', { href: '#/section/' + repro.id, icon: 'notebooks' }) : null)]),
        AP.card('Manifest', [
          h('div', { class: 'toolbar' },
            AP.searchField('Pfad, Typ oder Hash', q, function (v) { q = v; AP.setQuery({ q: q, folder: folder }); paint(); }, { id: 'manifest-search' }),
            AP.select('Ordner', [['', 'Alle (' + files.length + ')']].concat(Array.from(folders.keys()).sort().map(function (k) {
              return [k, k + '/ (' + folders.get(k) + ')'];
            })), folder, function (v) { folder = v; AP.setQuery({ q: q, folder: folder }); paint(); })),
          count, box], { meta: 'manifest.json' }),
      ],
    });
    return { area: 'integrity', crumbs: [['Integrität']], title: 'Integrität', node: node };
  };
})(window.AP = window.AP || {});
