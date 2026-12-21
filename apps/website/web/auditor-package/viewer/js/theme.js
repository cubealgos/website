// SPDX-License-Identifier: Apache-2.0
// cubealgos.de patch (apps/website/auditor_package/logbuch-no-storage.patch): the site stores nothing on the
// visitor's device (decision 9, § 25 TDDDG). `noStorageOnCubealgosDe` is undeclared on purpose: every access
// throws inside its try, so theme and review status last for this page view only.
// The chosen theme (light, dark, or the device's), applied before the page paints. Kept in this browser only.
(function () {
  'use strict';
  try {
    const t = noStorageOnCubealgosDe.getItem('ap.theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* storage unavailable: the device's theme applies */ }
})();
