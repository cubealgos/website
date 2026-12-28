// SPDX-License-Identifier: Apache-2.0

/// The only links to other sites the built pages may carry (decision 58, the
/// studio's LinkedIn page and the owner's list of products of 2026-12-21):
/// the pre-launch site of Volyt, the site of Logbuch, the nine websites of the
/// library (linked from the library page alone), the studio's LinkedIn
/// company page and the source of the auditor-package viewer in this public
/// repository. The site no longer names wearenotabank or links its
/// organisation (owner,
/// 2026-12-21: "yes drop it from there too"). They are plain `<a href>`
/// links and nothing else: `html_check` and the built-output test allow
/// exactly these URLs as the `href` of an `<a>` and still fail on any other
/// foreign link, and on any foreign `src`, `srcset`, `url()` or form action (a
/// link is not a request). The links of the posts in `content/`
/// (`SiteContent.outboundAllowed`) are allowed the same way, and only as
/// links. So are the new addresses of the posts that moved to the blog
/// (`movedPosts`), which their old pages link to.
library;

import 'package:website/src/redirects.dart';
import 'package:website/src/routes.dart';

/// The pre-launch site of Volyt, the studio's money app.
const volytUrl = 'https://volyt.de/';

/// The site of Logbuch, German at the root and English below `/en/`.
String logbuchUrl(Lang lang) =>
    'https://getlogbuch.de/${lang == Lang.en ? 'en/' : ''}';

/// The nine websites of the library, each on a domain of its own.
const briefYourAgentOrigin = 'https://briefyouragent.com/';

/// Money as Code.
const moneyAsCodeOrigin = 'https://moneyascode.xyz/';

/// VAT Side Up.
const vatSideUpOrigin = 'https://vatsideup.xyz/';

/// Receipt Rows.
const receiptRowsOrigin = 'https://receiptrows.xyz/';

/// Traced Sheets.
const tracedSheetsOrigin = 'https://tracedsheets.store/';

/// Runway Sheet.
const runwaySheetOrigin = 'https://runwaysheet.xyz/';

/// Statement Bench.
const statementBenchOrigin = 'https://statementbench.xyz/';

/// Filings in Plain.
const filingsInPlainOrigin = 'https://filingsinplain.xyz/';

/// Scenes from Data.
const scenesFromDataOrigin = 'https://scenesfromdata.xyz/';

/// All of them.
const List<String> libraryOrigins = [
  briefYourAgentOrigin,
  moneyAsCodeOrigin,
  vatSideUpOrigin,
  receiptRowsOrigin,
  tracedSheetsOrigin,
  runwaySheetOrigin,
  statementBenchOrigin,
  filingsInPlainOrigin,
  scenesFromDataOrigin,
];

/// The start page of a library website in [lang]: English at the root, German
/// below `/de/`.
String libraryUrl(String origin, Lang lang) =>
    lang == Lang.de ? '${origin}de/' : origin;

/// The studio's LinkedIn company page.
const linkedinCompanyUrl = 'https://www.linkedin.com/company/cubealgos/';

/// The source of the auditor-package viewer the site serves: its vendored copy
/// in this public repository (Apache-2.0), on `development`. The repository
/// that builds the packages is private, so this is the one source link.
const auditorViewerSourceUrl =
    'https://github.com/cubealgos/website/tree/development/apps/website/web/auditor-package/viewer';

/// Exactly the URLs that may be linked, character for character (no query, no
/// fragment, no other path).
final Set<String> outboundUrls = {
  volytUrl,
  for (final lang in Lang.values) ...[
    logbuchUrl(lang),
    for (final origin in libraryOrigins) libraryUrl(origin, lang),
  ],
  linkedinCompanyUrl,
  auditorViewerSourceUrl,
  for (final r in movedPosts) ?r.movedTo,
};
