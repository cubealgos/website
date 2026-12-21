// SPDX-License-Identifier: Apache-2.0

import 'dart:convert';

import 'package:jaspr/dom.dart';
import 'package:jaspr/server.dart';
import 'package:website/src/chrome_text.dart';
import 'package:website/src/content/site_content.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/legal_facts.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/seo.dart';
import 'package:website/src/sting.dart';
import 'package:website/src/widgets.dart';

/// The home page body: the business card, layout B "Steckbrief". Beside the
/// statement (eyebrow, H1, paragraph and the one button) sits the fact sheet
/// on the ledger card: the products, focus, the newest post and contact, with
/// the company, register entry and Impressum link under it.
class HomePage extends StatelessComponent {
  /// Creates the home page in [lang] showing [content]. [productNamed] is
  /// whether the page names wearenotabank (the site's [namesProduct]).
  const new({
    required this.lang,
    required this.content,
    this.productNamed = namesProduct,
    super.key,
  });

  /// The page's language.
  final Lang lang;

  /// The posts of the site.
  final SiteContent content;

  /// Whether the Produkte row lists wearenotabank.
  final bool productNamed;

  @override
  Component build(BuildContext context) {
    final c = homeCopy[lang]!;
    return Component.fragment([
      el('div', classes: 'wrap gridlines bc-grid', [_statement(c), _sheet(c)]),
      el(
        'script',
        attrs: const {'type': 'application/ld+json'},
        [
          // `<` is escaped so the JSON can never close the script element.
          RawText(jsonEncode(organizationJsonLd()).replaceAll('<', r'\u003c')),
        ],
      ),
    ]);
  }

  /// The statement: eyebrow, H1, the paragraph that points to the products,
  /// and the one button, to the contact page. Only the field is named here;
  /// the products are in the fact sheet.
  Component _statement(HomeCopy c) {
    final h1Copy = homeHeadline(lang);
    return el('div', classes: 'b-text', [
      p(classes: 'eyebrow rise', [t(c.eyebrow)]),
      h1(
        classes: 'bc-h1 rise',
        attributes: const {'data-i': '1'},
        [
          t(h1Copy.pre),
          span(classes: 'mark $noHyphenClass', [t(h1Copy.mark)]),
          t(h1Copy.post),
        ],
      ),
      p(
        classes: 'bc-lede rise',
        attributes: const {'data-i': '2'},
        noHyphen(c.lede),
      ),
      el(
        'div',
        classes: 'actions rise',
        attrs: const {'data-i': '3'},
        [
          LinkButton(
            label: c.contactLink,
            href: pathFor(PageKey.contact, lang),
          ),
        ],
      ),
    ]);
  }

  /// The fact sheet: label and value rows on the route line, the mark sting in
  /// its head.
  Component _sheet(HomeCopy c) {
    final post = content.newestPostFor(lang);
    return el(
      'section',
      classes: 'ledger b-sheet rise',
      attrs: const {'data-i': '2', 'aria-labelledby': 'sheet-label'},
      [
        div(classes: 'ledger-head', [
          h2(id: 'sheet-label', classes: 'ledger-label', [t(c.sheetTitle)]),
          div(classes: 'ledger-mark', [RawText(stingSvg())]),
        ]),
        dl(classes: 'stack', [
          _row(c.productLabel, [
            for (final entry in homeProducts(lang, named: productNamed))
              _product(entry),
          ]),
          _row(c.focusLabel, [t(c.focus)]),
          if (post != null)
            _row(c.blogLabel, [
              a(
                [t(post.title)],
                href: routePath(PageKey.post, post.lang, post.slug),
                attributes: {
                  if (post.lang != lang) ...{
                    'lang': post.lang.code,
                    'hreflang': post.lang.code,
                  },
                },
              ),
            ]),
          _row(c.contactLabel, [
            a([t(email)], href: 'mailto:$email'),
          ]),
        ]),
        p(classes: 'b-sheet-foot', [
          t('$companyName, $addressPlace · $registerCourt, '),
          span(classes: 'nobr', [t(registerNumber)]),
          t(' · '),
          a([
            t(chromeText[lang]!.impressum),
          ], href: pathFor(PageKey.impressum, lang)),
        ]),
      ],
    );
  }

  /// One product, in the same shape for each: its name as a link, then its
  /// object and its status, each on its own line under it, unlinked (a name
  /// in them, viem_dart, is never hyphenated). The name is in a span: the
  /// renderer lays out an inline parent's content on one line, so no space
  /// sits between the name and the arrow (inside the link it would be
  /// underlined).
  Component _product(ProductEntry entry) {
    final external = entry.key != ProductKey.logbuch;
    return div(classes: 'b-sheet-product', [
      span([
        a(
          [...noHyphen(entry.name), if (external) const _ExternalMark()],
          href: switch (entry.key) {
            ProductKey.logbuch => pathFor(PageKey.auditorPackage, lang),
            ProductKey.volyt => volytUrl,
            ProductKey.wearenotabank => wearenotabankOrgUrl,
          },
          attributes: external ? const {'rel': 'noreferrer'} : null,
        ),
      ]),
      p(classes: 'b-sheet-object', noHyphen(entry.object)),
      p(classes: 'b-sheet-status', noHyphen(entry.status)),
    ]);
  }

  Component _row(String label, List<Component> value) => div([
    dt([t(label)]),
    dd(value),
  ]);
}

/// The small diagonal arrow after a link that leaves the site. Decoration:
/// the link's text already says where it goes.
class _ExternalMark extends StatelessComponent {
  const new();

  @override
  Component build(BuildContext context) => const RawText(
    '<svg class="ext" viewBox="0 0 12 12" aria-hidden="true" '
    'focusable="false"><path d="M3 1h8v8M11 1 1 11" fill="none" '
    'stroke="currentColor" stroke-width="2"/></svg>',
  );
}
