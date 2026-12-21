// SPDX-License-Identifier: Apache-2.0

/// Where the auditor-package page finds its parts in the built site.
///
/// The viewer is the static `viewer/` of the `auditor-package` repository
/// (Apache-2.0, Cube Algos), vendored unchanged into `web/auditor-package/
/// viewer/` (provenance in `web/auditor-package/README.md`). The two demo
/// packages are bytes in [demosScript], written by `tool/auditor_demos.dart`
/// from `auditor_package/`, so the page loads them with itself and opening one
/// makes no request.
library;

/// The vendored viewer's directory under the build root, with a trailing
/// slash. Its files are held to the viewer's own tests, not to the page rules
/// of this site; they are still checked for third-party hosts and storage.
const viewerDir = 'auditor-package/viewer/';

/// The viewer page the auditor-package page frames.
const viewerSrc = '/${viewerDir}index.html';

/// The demo packages as a script (`window.AP_DEMOS`, name -> base64).
const demosScript = '/auditor-package/demos.js';

/// The page's own script: hands a demo or the visitor's file to the viewer.
const pageScript = '/auditor-package/page.js';

/// The demo packages, in the order of their buttons: the file name each opens
/// as (also its key in `AP_DEMOS`).
const demoNames = [
  'kiesel-codewerk-2025.auditpkg',
  'kiesel-codewerk-2025-mit-befunden.auditpkg',
];

/// Whether [rel] (a path relative to the build root, `/` separated) is a file
/// of the vendored viewer.
bool isVendoredViewer(String rel) => rel.startsWith(viewerDir);
