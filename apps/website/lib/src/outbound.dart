// SPDX-License-Identifier: Apache-2.0

/// The only links to other sites the built pages may carry (decision 58, the
/// studio's LinkedIn page and the owner's list of products of 2026-12-21):
/// the pre-launch site of Volyt, the studio's LinkedIn company page and the
/// source of the auditor-package viewer in this public repository. The site
/// no longer names wearenotabank or links its organisation (owner,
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

/// The pre-launch site of Volyt, the studio's money app.
const volytUrl = 'https://volyt.de/';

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
  linkedinCompanyUrl,
  auditorViewerSourceUrl,
  for (final r in movedPosts) ?r.movedTo,
};
