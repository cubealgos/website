/* SPDX-License-Identifier: Apache-2.0 */
/* The auditor-package page: hands a demo package or the visitor's own file to
   the vendored viewer in the frame (its AP.open). The demos are bytes in
   demos.js, loaded with the page, so opening one makes no request. A file
   dropped anywhere on the page opens too. Stores nothing. */
(function () {
  'use strict';

  function viewer() {
    var frame = document.getElementById('ap-viewer');
    var w = frame && frame.contentWindow;
    return w && w.AP && typeof w.AP.open === 'function' ? w.AP : null;
  }

  function show(file) {
    var ap = viewer();
    if (!ap || !file) return;
    ap.open(file);
    document.getElementById('ap-viewer').scrollIntoView({ block: 'start' });
  }

  function demo(name) {
    var bin = atob(window.AP_DEMOS[name]);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: 'application/zip' });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-demo]').forEach(function (b) {
      b.addEventListener('click', function () { show(demo(b.dataset.demo)); });
    });
    var input = document.getElementById('ap-file');
    document.querySelectorAll('[data-ap-pick]').forEach(function (b) {
      b.addEventListener('click', function () { input.click(); });
    });
    input.addEventListener('change', function () {
      show(input.files[0]);
      input.value = '';
    });
    // The browser would otherwise navigate to a file dropped on the page.
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      e.preventDefault();
      show(e.dataTransfer && e.dataTransfer.files[0]);
    });
  });
})();
