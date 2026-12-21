// SPDX-License-Identifier: Apache-2.0

/// The home page copy, EN and DE side by side: the business card, layout B
/// "Steckbrief" (brand decisions 56, 58 and 59; all rights reserved).
/// Components render it, tests compare the built pages against it.
///
/// The self-description is the owner's line of 2026-12-21, verbatim: Cube
/// Algos is a fintech software studio that builds software for traditional
/// finance and for finance on the blockchain. The eyebrow, the H1 and the
/// paragraph name only the field: no product, no product's job and no stack
/// (`test/self_description_test.dart` fails on any of them). The products
/// are equal examples in the fact sheet, each in the same shape: name, one
/// line in its own field's terms, status, link. The copy offers no client
/// work, names no price and claims nothing a product does not back today.
///
/// The page exists in two states ([namesProduct]). They differ only in the
/// Produkte row: named, it lists wearenotabank too. Everything that differs
/// is a field here.
library;

import 'package:website/src/outbound.dart';
import 'package:website/src/routes.dart';

/// A headline in three parts; `mark` carries the drawn underline and is
/// always a whole word or phrase, never a part of one.
typedef Headline = ({String pre, String mark, String post});

/// The headline as one string.
String headlineText(Headline h) => '${h.pre}${h.mark}${h.post}';

/// A product in the fact sheet: which one (the page knows its link), its
/// name, what it is in its own field's terms, and where it stands today.
typedef ProductEntry = ({
  ProductKey key,
  String name,
  String object,
  String status,
});

/// The products the fact sheet can list.
enum ProductKey {
  /// Logbuch, which opens annual accounts in the browser; a page of this
  /// site.
  logbuch,

  /// The money app, before its launch; its own site is volyt.de.
  volyt,

  /// The GitHub organisation of the developer tools (wearenotabank
  /// `DEC-082`: the name always in lower case, D2, and never without its
  /// object, D3).
  wearenotabank,
}

/// All copy of the home page in one language.
typedef HomeCopy = ({
  /// The label: "Fintech-Softwarestudio", with the place; the first sentence
  /// of the owner's line.
  String eyebrow,

  /// The H1: the second sentence of the owner's line, both fields in one
  /// sentence; the mark is on "software", the one word that belongs to
  /// neither field.
  Headline h1,

  /// The paragraph under the H1, directly, at every width: it points to the
  /// products as examples and names none of them.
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

// "Financial statements", not "annual accounts": the products share a row,
// and wearenotabank D5 keeps "account" off it (regulated_language_test).
const ProductEntry _logbuchEn = (
  key: ProductKey.logbuch,
  name: 'Logbuch',
  object: 'Financial statements with every figure traced to its voucher',
  status: 'Demo in the browser',
);
const ProductEntry _logbuchDe = (
  key: ProductKey.logbuch,
  name: 'Logbuch',
  object: 'Jahresabschluss, jede Zahl bis zum Beleg nachvollziehbar',
  status: 'Demo im Browser',
);

// Volyt is described only with what its own pre-launch site says
// (volyt.de, 2026-12-21: "Your money. Only you can move it." and "Volyt is
// not available yet."). Its code is closed; nothing here comes from it.
const ProductEntry _volytEn = (
  key: ProductKey.volyt,
  name: 'Volyt',
  object: 'App for your money that only you can move',
  status: 'Not available yet',
);
const ProductEntry _volytDe = (
  key: ProductKey.volyt,
  name: 'Volyt',
  object: 'App für Ihr Geld, das nur Sie bewegen können',
  status: 'Noch nicht erhältlich',
);

/// The home copy per language.
const Map<Lang, HomeCopy> homeCopy = {
  Lang.en: (
    eyebrow: 'Fintech software studio in Heinsberg',
    h1: (
      pre: 'We build ',
      mark: 'software',
      post: ' for traditional finance and for finance on the blockchain.',
    ),
    lede: 'Our products are examples of both.',
    contactLink: 'Write to us',
    sheetTitle: 'At a glance',
    productLabel: 'Products',
    products: [
      _logbuchEn,
      _volytEn,
      (
        key: ProductKey.wearenotabank,
        name: 'wearenotabank',
        object: 'Developer tools for EVM chains',
        status: 'viem_dart is open source',
      ),
    ],
    productsUnnamed: [_logbuchEn, _volytEn],
    focusLabel: 'Focus',
    focus: 'Traditional finance · Finance on the blockchain',
    blogLabel: 'Blog',
    contactLabel: 'Contact',
  ),
  Lang.de: (
    eyebrow: 'Fintech-Softwarestudio aus Heinsberg',
    h1: (
      pre: 'Wir entwickeln ',
      mark: 'Software',
      post:
          ' für das klassische Finanzwesen und für Finanzen auf der '
          'Blockchain.',
    ),
    lede: 'Unsere Produkte sind Beispiele für beides.',
    contactLink: 'Schreiben Sie uns',
    sheetTitle: 'Steckbrief',
    productLabel: 'Produkte',
    products: [
      _logbuchDe,
      _volytDe,
      (
        key: ProductKey.wearenotabank,
        name: 'wearenotabank',
        object: 'Entwicklerwerkzeuge für EVM-Chains',
        status: 'viem_dart ist Open Source',
      ),
    ],
    productsUnnamed: [_logbuchDe, _volytDe],
    focusLabel: 'Schwerpunkt',
    focus: 'Klassisches Finanzwesen · Finanzen auf der Blockchain',
    blogLabel: 'Blog',
    contactLabel: 'Kontakt',
  ),
};

/// The headline of [lang]; the same in both states.
Headline homeHeadline(Lang lang) => homeCopy[lang]!.h1;

/// The products of [lang] in the state in which the site [named] the product.
List<ProductEntry> homeProducts(Lang lang, {bool named = namesProduct}) =>
    named ? homeCopy[lang]!.products : homeCopy[lang]!.productsUnnamed;
