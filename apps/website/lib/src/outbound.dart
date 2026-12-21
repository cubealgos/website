// SPDX-License-Identifier: Apache-2.0

/// The only links to other sites the built pages may carry (decision 58, the
/// studio's LinkedIn page and the owner's list of products of 2026-12-21):
/// the GitHub organisation of wearenotabank, the pre-launch site of Volyt,
/// the studio's LinkedIn company page and the source of the auditor-package
/// viewer in this public repository. They are plain `<a href>` links and
/// nothing else: `html_check` and the built-output test allow exactly these
/// URLs as the `href` of an `<a>` and still fail on any other foreign link,
/// and on any foreign `src`, `srcset`, `url()` or form action (a link is not a
/// request). The links of the posts in `content/`
/// (`SiteContent.outboundAllowed`) are allowed the same way, and only as
/// links. So are the new addresses of the posts that moved to the blog
/// (`movedPosts`), which their old pages link to.
library;

import 'package:website/src/redirects.dart';

/// The GitHub organisation of wearenotabank, the studio's product.
const wearenotabankOrgUrl = 'https://github.com/wearenotabank';

/// The pre-launch site of Volyt, the studio's money app.
const volytUrl = 'https://volyt.de/';

/// The studio's LinkedIn company page.
const linkedinCompanyUrl = 'https://www.linkedin.com/company/cubealgos/';

/// The source of the auditor-package viewer the site serves: its vendored copy
/// in this public repository (Apache-2.0), on `development`. The repository
/// that builds the packages is private, so this is the one source link.
const auditorViewerSourceUrl =
    'https://github.com/cubealgos/website/tree/development/apps/website/web/auditor-package/viewer';

/// Whether the site names wearenotabank and links its organisation (brand
/// decision 58, under wearenotabank `DEC-082`).
///
/// This is the one switch. With `false` the home page says "We build our own
/// software for EVM chains." with its button to the contact page and no
/// Produkt row, the contact page and the head data lose the name, and no
/// built file carries the name or [wearenotabankOrgUrl]. After flipping it,
/// re-run `fvm dart run tool/og_images.dart` (the share images carry the H1;
/// `--check` fails until they match).
const namesProduct = true;

/// Exactly the URLs that may be linked, character for character (no query, no
/// fragment, no other path).
final Set<String> outboundUrls = {
  wearenotabankOrgUrl,
  volytUrl,
  linkedinCompanyUrl,
  auditorViewerSourceUrl,
  for (final r in movedPosts) ?r.movedTo,
};
