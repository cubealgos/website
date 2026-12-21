// SPDX-License-Identifier: Apache-2.0

/// The retired pages and the redirect page each one is built as, and the
/// posts that moved to the blog.
///
/// About folded into Home (brand decision 59): `/ueber/` and `/en/about/`
/// lead to the home page of their language. The site is static files, so the
/// build writes a page at each retired path that redirects the browser at once
/// (`<meta http-equiv="refresh" content="0; url=...">`, which Google treats as
/// a permanent redirect), names the home page as canonical and is `noindex`. A
/// true `301` is the server's job: `docs/redirects.md` has the rule.
///
/// The Logbuch page moved from `/pruefungspaket/` and `/en/auditor-package/`
/// to `/logbuch/` and `/en/logbuch/` (#22): its old addresses keep a page in
/// the same form that leads to the new one ([movedPages]).
///
/// The posts that moved to the blog (`blog.cubealgos.de`) keep a page at their
/// old address in the same form: it names the post's new address as canonical
/// and carries a link to it ([movedPosts]).
library;

import 'package:website/src/copy/not_found_copy.dart';
import 'package:website/src/icons.dart';
import 'package:website/src/routes.dart';

/// A retired page: the [path] it answered at, the page of this site it leads
/// to ([to], the home page unless set) and the language of that page.
class Redirect {
  /// Creates the redirect from [path] to the page [to] in [lang], or to the
  /// absolute address [movedTo] when the page moved to another site.
  const new(this.path, this.lang, {this.to = PageKey.home, this.movedTo});

  /// The page of this site the redirect leads to; ignored with [movedTo].
  final PageKey to;

  /// The absolute address the page moved to, or `null` for a redirect to the
  /// home page.
  final String? movedTo;

  /// The retired path, directory style (`/ueber/`).
  final String path;

  /// The language of the target.
  final Lang lang;

  /// The path of the target.
  String get target => movedTo ?? pathFor(to, lang);

  /// The absolute URL of the target.
  String get targetUrl => movedTo ?? urlFor(to, lang);

  /// The file the build writes, relative to the build directory.
  String get file => '${path.substring(1)}index.html';
}

/// Every retired page. Nothing links to them; they exist for old links.
const List<Redirect> redirects = [
  Redirect('/ueber/', Lang.de),
  Redirect('/en/about/', Lang.en),
];

/// The pages that moved to another address on this site: the Logbuch page,
/// from `/pruefungspaket/` and `/en/auditor-package/` (#22).
const List<Redirect> movedPages = [
  Redirect('/pruefungspaket/', Lang.de, to: PageKey.auditorPackage),
  Redirect('/en/auditor-package/', Lang.en, to: PageKey.auditorPackage),
];

/// The origin of the blog the posts moved to.
const blogOrigin = 'https://blog.cubealgos.de';

/// The posts that moved to the blog: their old path here and their address
/// there. The slugs stay the same.
const List<Redirect> movedPosts = [
  Redirect(
    '/blog/ki-agenten-in-unseren-repositories/',
    Lang.de,
    movedTo: '$blogOrigin/ki-agenten-in-unseren-repositories/',
  ),
  Redirect(
    '/en/blog/ai-agents-in-our-repositories/',
    Lang.en,
    movedTo: '$blogOrigin/en/ai-agents-in-our-repositories/',
  ),
];

/// Every retired page the build writes: the redirects to the home page, the
/// moved pages and the moved posts.
const List<Redirect> retiredPages = [
  ...redirects,
  ...movedPages,
  ...movedPosts,
];

/// Every retired page that leads to a page of this site.
const List<Redirect> sameSiteRedirects = [...redirects, ...movedPages];

const Map<Lang, ({String title, String description, String link})> _movedText =
    {
      Lang.de: (
        title: 'Beitrag im Blog | Cube Algos',
        description: 'Dieser Beitrag steht jetzt im Blog von Cube Algos.',
        link: 'Zum Beitrag im Blog',
      ),
      Lang.en: (
        title: 'Post on the blog | Cube Algos',
        description: 'This post is now on the Cube Algos blog.',
        link: 'Read the post on the blog',
      ),
    };

const Map<Lang, ({String title, String description, String link})>
_logbuchText = {
  Lang.de: (
    title: 'Weiterleitung zu Logbuch | Cube Algos',
    description: 'Die Seite zu Logbuch hat eine neue Adresse.',
    link: 'Zu Logbuch',
  ),
  Lang.en: (
    title: 'Redirecting to Logbuch | Cube Algos',
    description: 'The Logbuch page has a new address.',
    link: 'Go to Logbuch',
  ),
};

const Map<Lang, ({String title, String description})> _text = {
  Lang.de: (
    title: 'Weiterleitung zur Startseite | Cube Algos',
    description: 'Weiterleitung zur Startseite von Cube Algos.',
  ),
  Lang.en: (
    title: 'Redirecting to the home page | Cube Algos',
    description: 'Redirecting to the Cube Algos home page.',
  ),
};

/// The HTML of the redirect page of [r]: refresh to the target, canonical to
/// the target, `noindex`, and a link to the target for a browser that does
/// not follow the refresh. Same-origin resources only, no inline CSS or
/// script.
String redirectHtml(Redirect r) {
  final movedText = r.movedTo != null
      ? _movedText[r.lang]!
      : r.to == PageKey.auditorPackage
      ? _logbuchText[r.lang]!
      : null;
  final title = movedText?.title ?? _text[r.lang]!.title;
  final description = movedText?.description ?? _text[r.lang]!.description;
  final link = movedText?.link ?? notFoundCopy[r.lang]!.homeAction;
  return '<!DOCTYPE html>\n'
      '<html lang="${r.lang.code}">\n'
      '<head>\n'
      '<meta charset="utf-8"/>\n'
      '<meta name="viewport" content="width=device-width, initial-scale=1"/>\n'
      '<title>$title</title>\n'
      '<meta name="description" content="$description"/>\n'
      '<meta name="robots" content="noindex"/>\n'
      '<meta http-equiv="refresh" content="0; url=${r.target}"/>\n'
      '<link href="${r.targetUrl}" rel="canonical"/>\n'
      '<link href="$faviconSvg" rel="icon" type="image/svg+xml"/>\n'
      '<link href="$faviconIco" rel="icon" sizes="any"/>\n'
      '<link href="$appleTouchIcon" rel="apple-touch-icon"/>\n'
      '<link href="$manifestPath" rel="manifest"/>\n'
      '<link href="/fonts/fonts.css" rel="stylesheet"/>\n'
      '<link href="/brand/tokens.css" rel="stylesheet"/>\n'
      '<link href="/site.css" rel="stylesheet"/>\n'
      '</head>\n'
      '<body>\n'
      '<main id="main" class="wrap">\n'
      '<p><a href="${r.target}">$link</a></p>\n'
      '</main>\n'
      '</body>\n'
      '</html>\n';
}
