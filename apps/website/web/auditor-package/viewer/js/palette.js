// SPDX-License-Identifier: Apache-2.0
// The command palette (Ctrl/Cmd-K): one search across pages, sections, findings, bookings, vouchers, accounts and
// documents of the open package, and the action that closes it. The index is built in memory when a package opens and
// dropped when it closes.
(function (AP) {
  'use strict';
  const h = AP.h;
  const $ = function (id) { return document.getElementById(id); };
  const GROUPS = { action: 'Aktionen', page: 'Seiten', section: 'Abschnitte', finding: 'Befunde', entry: 'Buchungen', voucher: 'Belege', account: 'Konten', document: 'Dokumente', file: 'Dateien' };
  const ORDER = ['action', 'page', 'finding', 'section', 'entry', 'voucher', 'account', 'document', 'file'];
  let items = [];
  let shown = [];
  let active = 0;
  let lastFocus = null;

  function index() {
    const st = AP.state;
    const m = st.pkg.manifest;
    items = [
      ['Überblick', '#/overview'], ['Auswertungen', '#/analytics'], ['Befunde', '#/findings'], ['Buchungen', '#/books'], ['Konten', '#/accounts'], ['Belege', '#/vouchers'],
      ['Dokumente', '#/documents'], ['Notebooks', '#/notebooks'], ['Integrität', '#/integrity'],
    ].map(function (p) { return { type: 'page', label: p[0], hint: '', href: p[1] }; });
    items.push({ type: 'action', label: 'Paket schließen', hint: 'Zurück zur Startseite', extra: 'schliessen beenden zu',
      run: function () { AP.close(); } });
    items.push({ type: 'page', label: AP.companyName(), hint: 'Gesellschaft', extra: [m.company.seat, m.company.register_number].filter(Boolean).join(' '), href: '#/overview' });
    m.sections.forEach(function (s, i) { items.push({ type: 'section', label: s.title, hint: 'Abschnitt ' + String(i).padStart(2, '0'), href: '#/section/' + s.id }); });
    st.findings.forEach(function (f) {
      items.push({ type: 'finding', label: f.title + (f.year ? ' ' + f.year : ''), hint: ({ PASS: 'Bestanden', FAIL: 'Beanstandet', 'N-A': 'Nicht anwendbar' }[f.verdict] || f.verdict) + ' · ' + f.family, extra: f.statement,
        href: '#/findings/' + f.idx + '?verdict=ALL', rank: f.verdict === 'FAIL' ? 0 : 1 });
    });
    const b = st.books;
    if (b && b.ok) {
      b.entries.forEach(function (e) {
        items.push({ type: 'entry', label: e.id + ' · ' + e.text, hint: AP.date(e.date) + ' · ' + AP.eur(e.debit) + '\u00a0€',
          extra: e.voucher + ' ' + (e.debit / 100).toFixed(2), href: '#/books/entry/' + encodeURIComponent(e.id) });
      });
      const seen = new Set();
      b.entries.forEach(function (e) {
        if (!e.voucher || seen.has(e.voucher.toUpperCase())) return;
        seen.add(e.voucher.toUpperCase());
        const inv = b.invoices.get(e.voucher);
        items.push({ type: 'voucher', label: e.voucher.toUpperCase(), hint: AP.voucherType(e.voucher) + (inv ? ' · ' + inv.counterparty : ''),
          extra: e.text, href: '#/vouchers/' + encodeURIComponent(e.voucher.toUpperCase()) });
      });
      b.accounts.forEach(function (name, acc) {
        items.push({ type: 'account', label: acc + ' ' + name, hint: AP.accountClass(acc), href: '#/books/account/' + encodeURIComponent(acc) });
      });
    }
    for (const p of st.pkg.files.keys()) {
      if (p.startsWith('documents/')) items.push({ type: 'document', label: p.replace(/^documents\//, ''), hint: 'Dokument', href: '#/documents/' + p });
      else if (!p.startsWith('notebooks/') && !p.startsWith('vouchers/')) items.push({ type: 'file', label: p, hint: 'Datei', href: '#/file/' + p });
    }
  }

  function search(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return items.filter(function (x) { return x.type === 'page' || (x.type === 'finding' && x.rank === 0); }).slice(0, 14)
        .concat(items.filter(function (x) { return x.type === 'action'; }));
    }
    const scored = [];
    for (const x of items) {
      const label = x.label.toLowerCase();
      const hay = label + ' ' + (x.hint || '').toLowerCase() + ' ' + (x.extra || '').toLowerCase();
      if (!words.every(function (w) { return hay.indexOf(w) >= 0; })) continue;
      const pos = label.indexOf(words[0]);
      const exact = label === q.trim().toLowerCase() || label.split(' ')[0] === q.trim().toLowerCase();
      scored.push({ x: x, s: (exact ? -1 : pos === 0 ? 0 : pos > 0 ? 1 : 2) * 10 + ORDER.indexOf(x.type) + (x.rank || 0) * 0.5 });
    }
    scored.sort(function (a, b) { return a.s - b.s; });
    const per = {};
    return scored.map(function (s) { return s.x; }).filter(function (x) { per[x.type] = (per[x.type] || 0) + 1; return per[x.type] <= 8; }).slice(0, 40);
  }

  function paint() {
    const q = $('palette-input').value;
    // Groups appear in the order of their best match; within a group, best match first.
    const found = search(q);
    const groupRank = {};
    found.forEach(function (x, i) { if (!(x.type in groupRank)) groupRank[x.type] = i; });
    shown = found.map(function (x, i) { return { x: x, i: i }; })
      .sort(function (a, b) { return groupRank[a.x.type] - groupRank[b.x.type] || a.i - b.i; }).map(function (o) { return o.x; });
    active = Math.min(active, Math.max(0, shown.length - 1));
    const list = $('palette-list');
    if (!shown.length) {
      list.replaceChildren(h('li', { class: 'palette-empty', role: 'presentation', text: 'Nichts gefunden für „' + q + '“' }));
      $('palette-input').removeAttribute('aria-activedescendant');
      return;
    }
    let group = null;
    const nodes = [];
    shown.forEach(function (x, i) {
      if (x.type !== group) { group = x.type; nodes.push(h('li', { class: 'palette-group', role: 'presentation', text: GROUPS[x.type] })); }
      nodes.push(h('li', { id: 'pal-' + i, role: 'option', class: 'palette-item', 'aria-selected': String(i === active), 'data-i': String(i),
        onclick: function () { go(i); }, onmousemove: function () { if (active !== i) { active = i; mark(); } } },
        h('span', { class: 'palette-label' }, AP.mark(x.label, q.split(/\s+/)[0])), h('span', { class: 'palette-hint', text: x.hint })));
    });
    list.replaceChildren.apply(list, nodes);
    mark();
  }
  function mark() {
    document.querySelectorAll('#palette-list .palette-item').forEach(function (el) {
      const on = el.dataset.i === String(active);
      el.setAttribute('aria-selected', String(on));
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
    $('palette-input').setAttribute('aria-activedescendant', 'pal-' + active);
  }
  function go(i) {
    const x = shown[i];
    if (!x) return;
    close();
    if (x.run) x.run();
    else if (location.hash === x.href) AP.route(); else location.hash = x.href;
  }

  function openPalette() {
    if (document.body.dataset.state !== 'ready') return;
    lastFocus = document.activeElement;
    $('palette').hidden = false;
    $('palette-backdrop').hidden = false;
    document.body.classList.add('palette-open');
    const input = $('palette-input');
    input.value = '';
    active = 0;
    paint();
    input.focus();
  }
  function close() {
    $('palette').hidden = true;
    $('palette-backdrop').hidden = true;
    document.body.classList.remove('palette-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  const isOpen = function () { return !$('palette').hidden; };

  function init() {
    $('search-trigger').addEventListener('click', openPalette);
    $('palette-backdrop').addEventListener('click', close);
    $('palette-input').addEventListener('input', function () { active = 0; paint(); });
    $('palette-input').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(shown.length - 1, active + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(active); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    // Focus stays inside the dialog while it is open.
    $('palette').addEventListener('keydown', function (e) { if (e.key === 'Tab') { e.preventDefault(); $('palette-input').focus(); } });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (isOpen()) close(); else openPalette();
      } else if (e.key === '/' && !isOpen() && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) {
        e.preventDefault();
        openPalette();
      }
    });
  }

  // A closed package leaves no index, result or focus target behind.
  function reset() {
    if (isOpen()) { lastFocus = null; close(); }
    items = [];
    shown = [];
    active = 0;
    lastFocus = null;
    $('palette-input').value = '';
    $('palette-input').removeAttribute('aria-activedescendant');
    $('palette-list').replaceChildren();
  }

  AP.palette = { index: index, open: openPalette, close: close, reset: reset };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.AP = window.AP || {});
