// SPDX-License-Identifier: Apache-2.0

/// The home page copy, EN and DE side by side: the business card, layout B
/// "Steckbrief" (brand decisions 56, 58 and 59; all rights reserved).
/// Components render it, tests compare the built pages against it.
///
/// The self-description follows the owner's ruling of 2026-12-21: Cube Algos
/// is a fintech software studio, and its two fields, accounting and
/// blockchains, are named in parallel form, at the same level and by what the
/// software does. No product and no stack name is in the eyebrow, the H1 or
/// the paragraph; the products are equal examples in the fact sheet. The copy
/// offers no client work, names no price and claims nothing a product does
/// not back today (no tax, no audit).
///
/// The page exists in two states ([namesProduct]). They differ only in the
/// Produkte row: named, it lists Logbuch and wearenotabank; unnamed, Logbuch
/// alone. Everything that differs is a field here.
library;

import 'package:website/src/outbound.dart';
import 'package:website/src/routes.dart';

/// A headline in three parts; `mark` carries the drawn underline and is
/// always a whole word or phrase, never a part of one.
typedef Headline = ({String pre, String mark, String post});

/// The headline as one string.
String headlineText(Headline h) => '${h.pre}${h.mark}${h.post}';

/// A product in the fact sheet: which one (the page knows its link), its
/// name, and what it is, on its own line under the name.
typedef ProductEntry = ({ProductKey key, String name, String object});

/// The products the fact sheet can list.
enum ProductKey {
  /// The auditor-package viewer, a page of this site.
  logbuch,

  /// The GitHub organisation of the developer tools (wearenotabank
  /// `DEC-082`: the name always in lower case, D2, and never without its
  /// object, D3).
  wearenotabank,
}

/// All copy of the home page in one language.
typedef HomeCopy = ({
  /// The label: "Fintech-Softwarestudio", with the place.
  String eyebrow,

  /// The H1: our own software for both fields; the mark is on "our own", the
  /// one word that belongs to neither field.
  Headline h1,

  /// The paragraph under the H1, directly, at every width: one sentence per
  /// field, in the same form, each saying what the software does there.
  String lede,

  /// The label of the primary button, to the contact page.
  String contactLink,

  /// The title of the fact sheet.
  String sheetTitle,
  String productLabel,

  /// The products of the named state ([namesProduct]), in alphabetical order:
  /// equal examples, none set above the other.
  List<ProductEntry> products,

  /// The products of the unnamed state: without wearenotabank.
  List<ProductEntry> productsUnnamed,
  String focusLabel,

  /// The studio's two fields, in the same order as in the H1.
  String focus,
  String blogLabel,
  String contactLabel,
});

const ProductEntry _logbuchEn = (
  key: ProductKey.logbuch,
  name: 'Logbuch',
  object: 'Viewer for auditor packages, as a demo in the browser',
);
const ProductEntry _logbuchDe = (
  key: ProductKey.logbuch,
  name: 'Logbuch',
  object: 'Viewer für Prüfungspakete, als Demo im Browser',
);

/// The home copy per language.
const Map<Lang, HomeCopy> homeCopy = {
  Lang.en: (
    eyebrow: 'Fintech software studio in Heinsberg, Germany',
    h1: (
      pre: 'We build ',
      mark: 'our own',
      post: ' software for accounting and blockchains.',
    ),
    lede:
        'For accounting, we build software that makes a set of annual '
        'accounts traceable. For blockchains, we build software that '
        'connects applications to smart contracts.',
    contactLink: 'Write to us',
    sheetTitle: 'At a glance',
    productLabel: 'Products',
    products: [
      _logbuchEn,
      (
        key: ProductKey.wearenotabank,
        name: 'wearenotabank',
        object: 'Developer tools for EVM chains, among them viem_dart',
      ),
    ],
    productsUnnamed: [_logbuchEn],
    focusLabel: 'Focus',
    focus: 'Accounting · Blockchains',
    blogLabel: 'Blog',
    contactLabel: 'Contact',
  ),
  Lang.de: (
    eyebrow: 'Fintech-Softwarestudio aus Heinsberg',
    h1: (
      pre: 'Wir bauen ',
      mark: 'eigene',
      post: ' Software für Buchhaltung und Blockchains.',
    ),
    lede:
        'Für die Buchhaltung bauen wir Software, die einen Jahresabschluss '
        'nachvollziehbar macht. Für Blockchains bauen wir Software, die '
        'Anwendungen mit Smart Contracts verbindet.',
    contactLink: 'Schreiben Sie uns',
    sheetTitle: 'Steckbrief',
    productLabel: 'Produkte',
    products: [
      _logbuchDe,
      (
        key: ProductKey.wearenotabank,
        name: 'wearenotabank',
        object: 'Entwicklerwerkzeuge für EVM-Chains, darunter viem_dart',
      ),
    ],
    productsUnnamed: [_logbuchDe],
    focusLabel: 'Schwerpunkt',
    focus: 'Buchhaltung · Blockchains',
    blogLabel: 'Blog',
    contactLabel: 'Kontakt',
  ),
};

/// The headline of [lang]; the same in both states.
Headline homeHeadline(Lang lang) => homeCopy[lang]!.h1;

/// The products of [lang] in the state in which the site [named] the product.
List<ProductEntry> homeProducts(Lang lang, {bool named = namesProduct}) =>
    named ? homeCopy[lang]!.products : homeCopy[lang]!.productsUnnamed;
