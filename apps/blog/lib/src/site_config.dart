// SPDX-License-Identifier: Apache-2.0

import 'package:blog/src/site/blog_locale.dart';

/// The one configuration file of the blog: everything a clone changes about
/// the site itself lives here, everything about its words lives in
/// `site/blog_strings.dart`, everything about its looks in `web/theme.css`.

/// The name shown in the header brand, page titles, structured data and share
/// cards.
const String productName = 'Cube Algos';

/// The origin the blog is served from. Every canonical address, `hreflang`
/// alternate, sitemap entry, feed link and share-card address is built on it,
/// so moving the blog to another host is this one line.
const String siteOrigin = 'https://blog.cubealgos.de';

/// The address of the main site (`apps/website`), linked from the header and
/// the footer. It ends with a slash.
const String mainSiteUrl = 'https://cubealgos.de/';

/// The main site's origin without the trailing slash, the base of its legal
/// pages in the footer.
String get mainSiteOrigin => mainSiteUrl.substring(0, mainSiteUrl.length - 1);

/// The languages the blog is written in. The first one is the default: it
/// lives unprefixed at `/`, every other one under `/<code>/`. Every language
/// needs a `content/<code>/` folder and an entry in `BlogStrings`.
const List<BlogLocale> siteLanguages = [BlogLocale.de, BlogLocale.en];

/// Front-matter fields a post may carry that the blog accepts and ignores.
/// None today: the posts carry only the blog's own fields, and any other
/// field fails the build.
const Set<String> ignoredFrontMatterFields = {};

/// The front-matter field that pairs a post with its translations: posts of
/// two languages with the same value in it are each other's `hreflang`
/// alternate and get the language switch. A value may be used once per
/// language. A clone whose posts already share another field across
/// languages names it here (`translation` is the blog's own).
const String translationFrontMatterField = 'translation';

/// Whether a post page prints the list of its front-matter `sources` (under a
/// "Sources" heading). Turn it off for posts that carry their own sources
/// section in the body; `sources` stays accepted in the front matter.
///
/// Off here: every post of the blog has its own "Quellen"/"Sources" section in
/// the body, so the printed list would repeat it.
const bool printFrontMatterSources = false;

/// The folder, relative to the package, that holds the posts
/// (`content/<code>/*.md`).
const String contentDirectory = 'content';
