// SPDX-License-Identifier: Apache-2.0

/// Title, meta description and H1 of every page.
///
/// Titles and descriptions come from the brand copy (brand decisions 56, 58
/// and 59). Home's head carries the owner's line of 2026-12-21, which names
/// only the field: no product, no product's job, no stack. [pageMetaUnnamed]
/// holds the wording that differs in the state in which the site does not
/// name wearenotabank ([namesProduct]).
library;

import 'package:website/src/content/site_content.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/routes.dart';

/// The head and heading text of one page in one language.
typedef PageMeta = ({String title, String description, String h1});

/// Every page's [PageMeta] per language, for the state in which the site names
/// wearenotabank. The pages of a post take theirs from their data file
/// ([metaFor]).
const Map<PageKey, Map<Lang, PageMeta>> pageMeta = {
  PageKey.home: {
    Lang.en: (
      title: 'Cube Algos UG | Fintech software studio in Heinsberg',
      description:
          'Cube Algos is a fintech software studio in Heinsberg. We build '
          'software for traditional finance and for finance on the '
          'blockchain.',
      h1:
          'We build software for traditional finance and for finance on the '
          'blockchain.',
    ),
    Lang.de: (
      title: 'Cube Algos UG | Fintech-Softwarestudio in Heinsberg',
      description:
          'Cube Algos ist ein Fintech-Softwarestudio aus Heinsberg. Wir '
          'entwickeln Software für das klassische Finanzwesen und für '
          'Finanzen auf der Blockchain.',
      h1:
          'Wir entwickeln Software für das klassische Finanzwesen und für '
          'Finanzen auf der Blockchain.',
    ),
  },
  PageKey.contact: {
    Lang.en: (
      title: 'Contact | Cube Algos',
      description:
          'Write to Cube Algos about collaboration, integrations, grants and '
          'press. Report vulnerabilities to security@cubealgos.de.',
      h1: 'Write to us.',
    ),
    Lang.de: (
      title: 'Kontakt | Cube Algos',
      description:
          'Schreiben Sie Cube Algos zu Zusammenarbeit, Integrationen, '
          'Förderprogrammen und Presse. Schwachstellen melden Sie an '
          'security@cubealgos.de.',
      h1: 'Schreiben Sie uns.',
    ),
  },
  PageKey.auditorPackage: {
    Lang.en: (
      title: 'Logbuch: annual accounts in the browser | Cube Algos',
      description:
          "Logbuch opens a company's annual accounts in your browser and "
          'traces every figure to its voucher. Try two examples from an '
          'invented company, or a Logbuch file of your own. Nothing is '
          'uploaded.',
      h1: 'Logbuch: follow every figure in the annual accounts to its voucher.',
    ),
    Lang.de: (
      title: 'Logbuch: Jahresabschluss im Browser | Cube Algos',
      description:
          'Logbuch öffnet den Jahresabschluss einer Firma im Browser und '
          'führt jede Zahl auf ihren Beleg zurück. Probieren Sie zwei '
          'erfundene Beispiele aus oder Ihre eigene Logbuch-Datei. Nichts '
          'wird hochgeladen.',
      h1: 'Logbuch: jede Zahl im Jahresabschluss bis zu ihrem Beleg verfolgen.',
    ),
  },
  PageKey.blog: {
    Lang.en: (
      title: 'Blog | Cube Algos',
      description:
          'Notes from the Cube Algos studio: how we work and what we learn '
          'along the way.',
      h1: 'Blog',
    ),
    Lang.de: (
      title: 'Blog | Cube Algos',
      description:
          'Notizen aus dem Studio von Cube Algos: wie wir arbeiten und was '
          'wir dabei lernen.',
      h1: 'Blog',
    ),
  },
  PageKey.impressum: {
    Lang.en: (
      title: 'Impressum | Cube Algos',
      description:
          'Legal notice under section 5 DDG for Cube Algos UG '
          '(haftungsbeschränkt), operator of cubealgos.de.',
      h1: 'Impressum',
    ),
    Lang.de: (
      title: 'Impressum | Cube Algos',
      description:
          'Angaben gemäß § 5 DDG für die Cube Algos UG (haftungsbeschränkt), '
          'Betreiberin von cubealgos.de.',
      h1: 'Impressum',
    ),
  },
  PageKey.datenschutz: {
    Lang.en: (
      title: 'Datenschutz | Cube Algos',
      description:
          'How Cube Algos UG (haftungsbeschränkt) handles personal data on '
          'cubealgos.de: no cookies, no tracking, no access logs.',
      h1: 'Datenschutz',
    ),
    Lang.de: (
      title: 'Datenschutz | Cube Algos',
      description:
          'Wie Cube Algos UG (haftungsbeschränkt) auf cubealgos.de mit '
          'personenbezogenen Daten umgeht: keine Cookies, kein Tracking, '
          'keine Zugriffsprotokolle.',
      h1: 'Datenschutz',
    ),
  },
  PageKey.notFound: {
    Lang.en: (
      title: 'Page not found | Cube Algos',
      description: 'The page you were looking for does not exist.',
      h1: 'This page swam off.',
    ),
    Lang.de: (
      title: 'Seite nicht gefunden | Cube Algos',
      description: 'Die gesuchte Seite existiert nicht.',
      h1: 'Diese Seite ist davongeschwommen.',
    ),
  },
};

/// The wording that differs when the site does not name wearenotabank
/// ([namesProduct] is false): Contact carries the description of the live
/// copy v3. Home names no product in its head data, so it is the same in
/// both states, and so are title and H1 of every other page.
const Map<PageKey, Map<Lang, PageMeta>> pageMetaUnnamed = {
  PageKey.contact: {
    Lang.en: (
      title: 'Contact | Cube Algos',
      description:
          'Write to Cube Algos at hello@cubealgos.de about collaborations, '
          'integrations, grants or press. Report vulnerabilities to '
          'security@cubealgos.de.',
      h1: 'Write to us.',
    ),
    Lang.de: (
      title: 'Kontakt | Cube Algos',
      description:
          'Schreiben Sie Cube Algos an hello@cubealgos.de, zu '
          'Zusammenarbeit, Integrationen, Förderprogrammen und Presse. '
          'Schwachstellen bitte an security@cubealgos.de.',
      h1: 'Schreiben Sie uns.',
    ),
  },
};

/// The suffix of the title of a post.
const siteTitleSuffix = ' | Cube Algos';

/// The head and heading text of [key] in [lang], a page without a slug, for the
/// state in which the site [named] wearenotabank or not.
PageMeta fixedMeta(PageKey key, Lang lang, {bool named = namesProduct}) =>
    (named ? null : pageMetaUnnamed[key]?[lang]) ?? pageMeta[key]![lang]!;

/// The head and heading text of [route]: the fixed table for the fixed pages,
/// the data file for a post. [named] is whether the site names
/// wearenotabank.
PageMeta metaFor(
  Route route,
  SiteContent content, {
  bool named = namesProduct,
}) {
  switch (route.key) {
    case PageKey.post:
      final post = content.postBySlug(route.lang, route.slug!)!;
      return (
        title: '${post.seoTitle}$siteTitleSuffix',
        description: post.description,
        h1: post.title,
      );
    case PageKey.home ||
        PageKey.contact ||
        PageKey.auditorPackage ||
        PageKey.blog ||
        PageKey.impressum ||
        PageKey.datenschutz ||
        PageKey.notFound:
      return fixedMeta(route.key, route.lang, named: named);
  }
}
