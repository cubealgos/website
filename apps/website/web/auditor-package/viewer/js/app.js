// SPDX-License-Identifier: Apache-2.0
// cubealgos.de patch (apps/website/auditor_package/logbuch-no-storage.patch): the site stores nothing on the
// visitor's device (decision 9, § 25 TDDDG). `noStorageOnCubealgosDe` is undeclared on purpose: every access
// throws inside its try, so theme and review status last for this page view only.
// The application: open a package by file pick or drop, verify it, then run the shell around it (top bar, sidebar,
// breadcrumb, year switch, theme, search) and route between its pages, and close it again. State lives in memory;
// navigation uses the URL fragment, which never leaves the browser. The review status of findings and the theme are
// kept in browser storage, in this browser only; closing a package keeps its review status.
(function (AP) {
  'use strict';
  const h = AP.h;
  const $ = function (sel) { return document.querySelector(sel); };
  // The state of no open package. Pages may add their own memos to the state (keys starting with "_"); closing drops
  // every key that is not part of this shape, so no memo outlives its package.
  function emptyState() { return { pkg: null, books: null, findings: [], year: null, triage: {}, pkgHash: '', fileSize: 0 }; }
  const state = AP.state = emptyState();
  AP.views = AP.views || {};

  function setState(s) { document.body.dataset.state = s; }

  // ------------------------------------------------------------------ opening

  // Everything an opened package holds: the pages' own resources (charts, listeners), every blob: URL, the package
  // and its derived state, the search index, the shell's texts and the year switch. Opening another package and
  // closing call this first, so nothing of the previous package stays in memory or on screen.
  function release() {
    if (AP.palette && AP.palette.reset) AP.palette.reset();
    setDrawer(false);
    (AP.cleanups || []).slice().forEach(function (fn) { try { fn(); } catch (e) { /* released regardless */ } });
    AP.revokeAll();
    Object.keys(state).forEach(function (k) { delete state[k]; });
    Object.assign(state, emptyState());
    AP.journalState = null;
    firstRoute = true;
    ['#nav', '#content', '#crumbs', '#year-select', '#verify-badge', '#refusal', '#toasts'].forEach(function (sel) { $(sel).replaceChildren(); });
    ['#package-name', '#company-name'].forEach(function (sel) { $(sel).textContent = ''; $(sel).removeAttribute('title'); });
    $('#verify-badge').removeAttribute('title');
    $('#progress').hidden = true;
    $('#status').textContent = '';
    document.title = 'Logbuch';
    clearHash();
  }

  // The route leaves the address without a new history entry. Entries that earlier pages left behind lead nowhere
  // while no package is open (see the hashchange handler in init).
  function clearHash() {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  // Close the open package and return to the opening screen, the focus on its main button. Nothing is lost: the
  // review status stays in browser storage under the package's hash and is there again when the package is reopened.
  function close() {
    if (!state.pkg) return;
    release();
    setState('empty');
    $('#status').textContent = 'Das Paket wurde geschlossen.';
    $('#landing-pick').focus();
  }

  async function open(file) {
    if (!file) return;
    release();
    setState('loading');
    const status = $('#status');
    const bar = $('#progress-bar');
    $('#progress').hidden = false;
    bar.style.width = '0%';
    status.textContent = file.name + ' wird geprüft …';
    $('#refusal').replaceChildren();
    try {
      const result = await AP.openPackage(file, function (done, total) {
        status.textContent = file.name + ': SHA-256 ' + done + ' von ' + total + ' Dateien geprüft';
        bar.style.width = Math.round(100 * done / total) + '%';
      });
      const whole = new Uint8Array(await file.arrayBuffer());
      state.pkgHash = await AP.sha256hex(whole);
      state.fileSize = whole.length;
      state.pkg = Object.assign(result, { name: file.name });
      state.findings = AP.findingsOf(result.results);
      try { state.triage = JSON.parse(noStorageOnCubealgosDe.getItem('ap.triage.' + state.pkgHash) || '{}') || {}; } catch (e) { state.triage = {}; }
      try { state.books = AP.loadBooks(state.pkg); } catch (e) { state.books = { ok: false, reason: 'Die Bücher sind nicht lesbar: ' + e.message }; }
      state.year = result.manifest.year;
      status.textContent = '';
      $('#progress').hidden = true;
      buildShell();
      setState('ready');
      try { if (AP.palette) AP.palette.index(); } catch (e) { if (window.console) console.error(e); }
      route();
    } catch (err) {
      $('#progress').hidden = true;
      showRefusal(file.name, err);
    }
  }

  // A refusal in German: what the format rule protects, and the verifier's message translated. The verifier's own words
  // (the same as the reference reader's) stay available under "Technische Meldung" for whoever reports the problem.
  const RULE_DE = {
    Structure: ['Aufbau', 'Die Datei ist nicht so aufgebaut, wie ein Prüfungspaket aufgebaut sein muss.'],
    Manifest: ['Inhaltsverzeichnis', 'Das Inhaltsverzeichnis des Pakets (manifest.json) ist unvollständig oder widersprüchlich.'],
    Hashes: ['Prüfsummen', 'Mindestens eine Datei stimmt nicht mehr mit ihrer Prüfsumme überein: das Paket wurde nach dem Erstellen verändert.'],
    Limits: ['Grenzen', 'Das Paket ist größer, als ein Prüfungspaket sein darf.'],
  };
  const MESSAGE_DE = [
    [/^not a zip file this reader accepts.*$/, 'Das Zip-Archiv nutzt eine Form (mehrteilig oder Zip64), die ein Prüfungspaket nicht verwendet.'],
    [/^not a zip file.*$/, 'Die Datei ist kein lesbares Zip-Archiv.'],
    [/^(.+): SHA-256 differs from the manifest$/, '$1: Die SHA-256-Prüfsumme weicht vom Inhaltsverzeichnis ab.'],
    [/^(.+): size (\d+) differs from the manifest's (\d+)$/, '$1: $2 Bytes statt der verzeichneten $3 Bytes.'],
    [/^the first entry is not (.+)$/, 'Der erste Eintrag des Archivs ist nicht $1.'],
    [/^(.+): not UTF-8 JSON.*$/, '$1 ist kein gültiges JSON in UTF-8.'],
    [/^(\d+) entries, above the limit of (\d+)$/, '$1 Einträge, erlaubt sind höchstens $2.'],
    [/^(.+): directory entries are not allowed$/, '$1: Ordner-Einträge sind nicht erlaubt.'],
    [/^(.+): encrypted$/, '$1 ist verschlüsselt.'],
    [/^(.+): compression method (\d+) is not allowed$/, '$1: Die Kompressionsmethode $2 ist nicht erlaubt.'],
    [/^'(.+)': breaks the path rules$/, '$1: Der Pfad verletzt die Pfadregeln des Formats.'],
    [/^(.+): occurs twice$/, '$1 kommt zweimal vor.'],
    [/^(.+): (\d+) bytes, above the limit of (\d+)$/, '$1: $2 Bytes, erlaubt sind höchstens $3.'],
    [/^(.+): compression ratio above (.+)$/, '$1 ist stärker verdichtet als erlaubt (höchstens $2 : 1).'],
    [/^(\d+) bytes uncompressed, above the limit of (\d+)$/, 'Entpackt $1 Bytes, erlaubt sind höchstens $2.'],
    [/^package is (\d+) bytes, above the limit of (\d+)$/, 'Die Datei hat $1 Bytes, erlaubt sind höchstens $2.'],
    [/^manifest\.json: format_version .*$/, 'Das Paket hat eine Formatversion, die Logbuch nicht kennt.'],
    [/^manifest\.json: years must be ascending and contain year$/, 'Die Geschäftsjahre im Inhaltsverzeichnis sind nicht aufsteigend oder enthalten das Paketjahr nicht.'],
    [/^manifest\.json: sections are not the fixed section list.*$/, 'Die Abschnitte entsprechen nicht der festen Abschnittsliste des Formats.'],
    [/^manifest\.json: files are not sorted.*$/, 'Das Dateiverzeichnis ist nicht sortiert oder nennt einen Pfad zweimal.'],
    [/^manifest\.json: check counts differ from .*$/, 'Die Prüfzahlen im Inhaltsverzeichnis weichen von den Prüfergebnissen ab.'],
    [/^entries and manifest differ.*$/, 'Das Archiv enthält andere Dateien, als das Inhaltsverzeichnis nennt.'],
    [/^(.+) is missing$/, '$1 fehlt.'],
    [/^(.+): broken local header$/, '$1: Der Eintrag im Archiv ist beschädigt.'],
    [/^(.+): truncated$/, '$1 ist abgeschnitten.'],
    [/^(.+): cannot be inflated.*$/, '$1 lässt sich nicht entpacken.'],
    [/^(manifest\.json|checks\/results\.json): .*$/, '$1 entspricht nicht seinem Schema.'],
  ];
  AP.messageDe = function (msg) {
    for (const [re, de] of MESSAGE_DE) if (re.test(msg)) return msg.replace(re, de);
    return 'Das Paket entspricht nicht dem Format.';
  };
  function showRefusal(name, err) {
    setState('refused');
    $('#status').textContent = '';
    const rule = err instanceof AP.PackageError ? err.rule : 'Structure';
    const r = RULE_DE[rule] || RULE_DE.Structure;
    const details = (err.details || []).slice(0, 50);
    $('#refusal').replaceChildren(h('div', { class: 'card refusal', role: 'alert' },
      h('div', { class: 'card-body' },
        h('p', { class: 'eyebrow', text: 'Paket abgelehnt · ' + r[0] }),
        h('h2', { class: 'refusal-name', text: name }),
        h('p', { id: 'refusal-text' }, h('strong', { text: AP.messageDe(err.message) })),
        details.length > 1 ? h('ul', { class: 'mismatches' }, details.map(function (d) {
          return h('li', { class: 'mono', text: AP.messageDe(d) });
        })) : null,
        h('p', null, r[1] + ' Von einem abgelehnten Paket wird nichts angezeigt; bitte beim Absender eine unveränderte Fassung anfordern.'),
        h('details', { class: 'refusal-tech' }, h('summary', null, 'Technische Meldung'),
          h('pre', { class: 'file-text', id: 'refusal-message', text: err.message })),
        h('div', { class: 'drop-actions' }, AP.button('Anderes Paket wählen', { kind: 'primary', onclick: function () { $('#file-input').click(); } })))));
  }

  // ------------------------------------------------------------------ the shell

  const AREAS = [
    ['overview', '#/overview', 'Überblick', 'overview'],
    ['analytics', '#/analytics', 'Auswertungen', 'analytics'],
    ['findings', '#/findings', 'Befunde', 'findings'],
    ['books', '#/books', 'Buchungen', 'books'],
    ['accounts', '#/accounts', 'Konten', 'bank'],
    ['vouchers', '#/vouchers', 'Belege', 'vouchers'],
    ['documents', '#/documents', 'Dokumente', 'documents'],
  ];
  const PACKAGE_AREAS = [
    ['notebooks', '#/notebooks', 'Notebooks', 'notebooks'],
    ['integrity', '#/integrity', 'Integrität', 'integrity'],
  ];

  // The company's name with its legal form exactly once (the name may or may not carry it already), and the short
  // name without it for the top bar, the breadcrumb and the navigation, where the overview's heading names the form.
  const squash = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
  function shortName() {
    const c = state.pkg.manifest.company;
    const name = squash(c.name), form = squash(c.legal_form);
    if (!form) return name;
    const i = name.toLowerCase().lastIndexOf(form.toLowerCase());
    return i > 0 ? squash(name.slice(0, i) + name.slice(i + form.length)).replace(/[\s,]+$/, '') : name;
  }
  function companyName() {
    const c = state.pkg.manifest.company;
    const form = squash(c.legal_form);
    return form ? shortName() + ' ' + form : squash(c.name);
  }
  AP.companyName = companyName;
  AP.shortName = shortName;
  // Books whose company, people and figures are made up say so in the manifest (`company.fictitious`, docs/
  // package-format.md); every page then carries one quiet line saying it, under its heading.
  AP.FICTITIOUS = 'Die Gesellschaft, ihre Personen und alle Zahlen in diesem Paket sind erfunden.';
  AP.fictitious = function () { return !!(state.pkg && state.pkg.manifest.company.fictitious === true); };

  function navLink(area, href, label, icon, extra) {
    return h('a', { href: href, class: 'nav-link', 'data-area': area, 'data-href': href },
      AP.icon(icon), h('span', { class: 'nav-label', text: label }), extra || null);
  }

  function openCount() { return state.findings.filter(AP.isOpen).length; }

  function buildShell() {
    const m = state.pkg.manifest;
    const open = openCount();
    $('#nav').replaceChildren(
      h('div', { class: 'nav-head' },
        h('span', { class: 'nav-company', text: shortName() }),
        h('button', { type: 'button', class: 'icon-btn nav-close', 'aria-label': 'Navigation schließen',
          onclick: function () { setDrawer(false); } }, AP.icon('close'))),
      h('div', { class: 'nav-group' }, AREAS.map(function (a) {
        const badge = a[0] === 'findings' ? h('span', { class: 'nav-badge' + (open ? ' nav-badge-alert' : ''), id: 'nav-open-count',
          title: open ? open + ' offene Befunde' : 'Keine offenen Befunde', text: String(open) }) : null;
        return navLink(a[0], a[1], a[2], a[3], badge);
      })),
      h('div', { class: 'nav-group' }, h('p', { class: 'nav-title', text: 'Paket' }),
        PACKAGE_AREAS.map(function (a) { return navLink(a[0], a[1], a[2], a[3]); }),
        h('details', { class: 'nav-sections', open: true },
          h('summary', null, h('span', { text: 'Abschnitte' }), h('span', { class: 'count', text: String(m.sections.length) })),
          h('ol', { class: 'nav-section-list' }, m.sections.map(function (s, i) {
            return h('li', null, h('a', { href: '#/section/' + s.id, class: 'nav-sub', 'data-href': '#/section/' + s.id },
              h('span', { class: 'nav-num mono', text: String(i).padStart(2, '0') }), h('span', { text: s.title })));
          })))),
      h('div', { class: 'nav-foot' },
        h('p', { class: 'nav-local' }, AP.icon('integrity'), h('span', { text: 'Läuft nur in diesem Browser. Nichts wird hochgeladen.' })),
        h('div', { class: 'nav-foot-tools' },
          h('a', { href: '#/integrity', class: 'verify-badge verify-badge-nav' }, AP.icon('check'), h('span', { text: 'Verifiziert' })),
          themeButton(true),
          h('button', { type: 'button', class: 'btn btn-quiet btn-sm nav-close-package', id: 'nav-close-package', onclick: close },
            AP.icon('close'), h('span', { text: 'Paket schließen' })))));
    $('#package-name').textContent = state.pkg.name;
    $('#package-name').title = state.pkg.name;
    $('#company-name').textContent = shortName();
    $('#company-name').title = companyName();
    const sel = $('#year-select');
    sel.replaceChildren.apply(sel, m.years.slice().sort().reverse().map(function (y) {
      return h('option', { value: String(y), selected: y === state.year }, String(y));
    }));
    sel.value = String(state.year);
    const badge = $('#verify-badge');
    badge.replaceChildren(AP.icon('check'), h('span', { class: 'verify-long', text: 'Verifiziert · ' + state.pkg.files.size + ' Dateien' }),
      h('span', { class: 'verify-short', text: 'Verifiziert' }));
    badge.title = 'Alle ' + state.pkg.files.size + ' Dateien stimmen mit dem Manifest überein (SHA-256)';
  }

  AP.refreshBadges = function () {
    const el = document.getElementById('nav-open-count');
    if (!el) return;
    const n = openCount();
    el.textContent = String(n);
    el.classList.toggle('nav-badge-alert', n > 0);
  };

  AP.setYear = function (y) {
    state.year = y;
    $('#year-select').value = String(y);
  };

  // ------------------------------------------------------------------ theme

  const THEMES = ['system', 'light', 'dark'];
  const THEME_LABEL = { system: 'System', light: 'Hell', dark: 'Dunkel' };
  const THEME_ICON = { system: 'system', light: 'sun', dark: 'moon' };
  function currentTheme() { return document.documentElement.getAttribute('data-theme') || 'system'; }
  function paintThemeButtons() {
    const t = currentTheme();
    document.querySelectorAll('[data-theme-button]').forEach(function (b) {
      b.replaceChildren(AP.icon(THEME_ICON[t]));
      if (b.dataset.themeButton === 'labelled') b.appendChild(h('span', { text: 'Darstellung: ' + THEME_LABEL[t] }));
      b.setAttribute('aria-label', 'Darstellung: ' + THEME_LABEL[t] + ' (wechseln)');
      b.title = 'Darstellung: ' + THEME_LABEL[t];
    });
  }
  function cycleTheme() {
    const next = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    if (next === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', next);
    try { if (next === 'system') noStorageOnCubealgosDe.removeItem('ap.theme'); else noStorageOnCubealgosDe.setItem('ap.theme', next); } catch (e) { /* not kept */ }
    paintThemeButtons();
    document.dispatchEvent(new CustomEvent('ap:themechange', { detail: { theme: next } }));
  }
  function themeButton(labelled) {
    const b = h('button', { type: 'button', class: 'btn btn-quiet btn-sm theme-btn', 'data-theme-button': labelled ? 'labelled' : 'icon',
      onclick: cycleTheme });
    setTimeout(paintThemeButtons, 0);
    return b;
  }

  // ------------------------------------------------------------------ the navigation drawer (narrow screens)

  function setDrawer(openIt) {
    const button = $('#menu-button');
    const was = document.body.classList.contains('nav-open');
    document.body.classList.toggle('nav-open', openIt);
    button.setAttribute('aria-expanded', String(openIt));
    button.setAttribute('aria-label', openIt ? 'Navigation schließen' : 'Navigation öffnen');
    if (openIt && !was) {
      const first = document.querySelector('#nav [aria-current="page"]') || document.querySelector('#nav a');
      if (first) first.focus();
    } else if (!openIt && was && $('#nav').contains(document.activeElement)) {
      button.focus();
    }
  }
  AP.setDrawer = setDrawer;

  // ------------------------------------------------------------------ routing

  // '#/books/entry/2025-0004?x=1' -> {parts: ['books', 'entry', '2025-0004'], q: URLSearchParams}
  AP.parseHash = function (hash) {
    const raw = (hash || location.hash).replace(/^#\/?/, '');
    const qi = raw.indexOf('?');
    const path = qi >= 0 ? raw.slice(0, qi) : raw;
    const parts = path.split('/').filter(Boolean).map(function (p) {
      try { return decodeURIComponent(p); } catch (e) { return p; }
    });
    return { parts: parts, q: new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : '') };
  };
  // Replace the query of the current page without a new history entry or a re-render.
  AP.setQuery = function (params) {
    const r = AP.parseHash();
    const q = new URLSearchParams();
    Object.keys(params).forEach(function (k) { if (params[k] !== '' && params[k] !== null && params[k] !== undefined) q.set(k, params[k]); });
    const s = q.toString();
    history.replaceState(null, '', '#/' + r.parts.map(encodeURIComponent).join('/') + (s ? '?' + s : ''));
  };

  function resolve(r) {
    const p = r.parts;
    const head = p[0] || 'overview';
    const V = AP.views;
    switch (head) {
      case 'overview': return V.overview(r);
      case 'analytics': return V.analytics(r);
      case 'findings': return p[1] !== undefined ? V.finding(p[1], r) : V.findings(r);
      case 'checks': {
        const q = new URLSearchParams();
        q.set('verdict', p[1] || 'ALL');
        return V.findings({ parts: ['findings'], q: q });
      }
      case 'books':
        if (p[1] === 'entry') return V.entry(p[2], r);
        if (p[1] === 'account') return V.account(p[2], r);
        return V.journal(r);
      case 'accounts': return V.accounts(r);
      case 'vouchers': return p[1] ? V.voucher(p[1], r) : V.vouchers(r);
      case 'documents': return p.length > 1 ? V.document(p.slice(1).join('/'), r) : V.documents(r);
      case 'notebooks': return V.notebooks(r);
      case 'section': return V.section(p[1], r);
      case 'integrity': return V.integrity(r);
      case 'file': return V.file(p.slice(1).join('/'), r);
      default: return V.notFound('Die Seite „' + head + '“');
    }
  }

  let firstRoute = true;
  function route() {
    if (!state.pkg) return;
    const r = AP.parseHash();
    (AP.cleanups || []).slice().forEach(function (fn) { try { fn(); } catch (e) { /* the next page shows regardless */ } });
    let view;
    try {
      view = resolve(r);
    } catch (e) {
      view = { area: null, crumbs: [['Fehler']], title: 'Fehler', node: AP.page({ title: 'Diese Seite ließ sich nicht anzeigen',
        body: AP.empty('Beim Aufbau der Seite ist ein Fehler aufgetreten.', h('span', { class: 'mono', text: String(e && e.message || e) }),
          AP.button('Zum Überblick', { href: '#/overview', kind: 'primary' })) }) };
      if (window.console) console.error(e);
    }
    setDrawer(false);
    const main = $('#content');
    main.replaceChildren(view.node);
    $('#crumbs').replaceChildren(crumbs(view.crumbs || []));
    document.title = (view.title ? view.title + ' · ' : '') + 'Logbuch';
    markActive(view.area, r);
    window.scrollTo(0, 0);
    if (!firstRoute) main.focus({ preventScroll: true });
    firstRoute = false;
    if (view.after) view.after();
  }
  AP.route = route;

  function crumbs(list) {
    const ol = h('ol', null, h('li', null, h('a', { href: '#/overview', text: shortName(), class: 'crumb-root' })));
    list.forEach(function (c, i) {
      const last = i === list.length - 1;
      ol.appendChild(h('li', null, c[1] && !last ? h('a', { href: c[1], text: c[0] })
        : h('span', { 'aria-current': last ? 'page' : null, text: c[0] })));
    });
    return ol;
  }

  function markActive(area, r) {
    const here = '#/' + r.parts.map(encodeURIComponent).join('/');
    document.querySelectorAll('#nav .nav-link').forEach(function (a) {
      if (a.dataset.area === area) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('#nav .nav-sub').forEach(function (a) {
      if (a.dataset.href === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  AP.views.notFound = function (what) {
    return { area: null, crumbs: [['Nicht gefunden']], title: 'Nicht gefunden', node: AP.page({ title: 'Nicht im Paket',
      body: AP.empty(what + ' gibt es in diesem Paket nicht.', null, AP.button('Zum Überblick', { href: '#/overview', kind: 'primary' })) }) };
  };

  // ------------------------------------------------------------------ chart drill-down (the contract of docs/viewer-app.md)

  // A chart (or any element) asks for the bookings behind a figure: the journal opens with that selection.
  document.addEventListener('ap:drilldown', function (e) {
    const d = (e && e.detail) || {};
    const q = new URLSearchParams();
    if (d.year) q.set('year', String(d.year));
    if (d.entries && d.entries.length) q.set('entries', d.entries.join(','));
    if (d.accounts && d.accounts.length) q.set('accounts', d.accounts.join(','));
    else if (d.account) q.set('accounts', String(d.account));
    if (d.from) q.set('from', d.from);
    if (d.to) q.set('to', d.to);
    if (d.label) q.set('label', d.label);
    if (d.year && state.pkg && state.pkg.manifest.years.includes(+d.year)) AP.setYear(+d.year);
    location.hash = '#/books?' + q.toString();
  });

  // ------------------------------------------------------------------ wiring

  function init() {
    setState('empty');
    clearHash();   // a reload forgets the package; its old address leads nowhere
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
    // Without an open package (closed, or the page just loaded) a route leads nowhere: Back into the pages of a closed
    // package lands on the opening screen with a clean address.
    window.addEventListener('hashchange', function () { if (state.pkg) route(); else clearHash(); });
    $('#close-button').addEventListener('click', close);
    $('#menu-button').addEventListener('click', function () {
      setDrawer(!document.body.classList.contains('nav-open'));
    });
    $('#nav-backdrop').addEventListener('click', function () { setDrawer(false); });
    // A link to the page already shown fires no hashchange; the drawer closes on it all the same.
    $('#nav').addEventListener('click', function (e) { if (e.target.closest('a')) setDrawer(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('nav-open')) setDrawer(false);
    });
    document.addEventListener('click', function (e) {
      const btn = e.target.closest && e.target.closest('button.hash');
      if (btn) AP.toggleHash(btn);
    });
    $('#year-select').addEventListener('change', function (e) {
      state.year = parseInt(e.target.value, 10);
      route();
    });
    const tb = $('#theme-button');
    tb.dataset.themeButton = 'icon';
    tb.addEventListener('click', cycleTheme);
    paintThemeButtons();
    document.addEventListener('ap:triage', AP.refreshBadges);
    if (/Mac|iPhone|iPad/.test(navigator.platform || '')) $('#search-kbd').textContent = '⌘ K';
    if (!('DecompressionStream' in window)) {
      $('#status').textContent = 'Dieser Browser kann keine Zip-Dateien entpacken (DecompressionStream fehlt).';
    }
  }

  AP.open = open;
  AP.close = close;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.AP = window.AP || {});
