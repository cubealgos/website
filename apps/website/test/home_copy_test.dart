// SPDX-License-Identifier: Apache-2.0

@Timeout(Duration(minutes: 5))
library;

import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page_meta.dart';
import 'package:website/src/routes.dart';

import 'support/page_text.dart';

/// What the shipped home page shows, in order (the named state): the statement
/// (eyebrow, H1, paragraph, the one button) and the fact sheet (the products,
/// each with its object, focus, contact, then one foot line). The facts and
/// the focus are typed here independently of the copy and of
/// `lib/src/legal_facts.dart`, so a drift in either fails.
List<String> expectedBlocks(Lang lang) {
  final c = homeCopy[lang]!;
  return [
    c.eyebrow,
    headlineText(c.h1),
    c.lede,
    c.contactLink,
    c.sheetTitle,
    c.productLabel,
    for (final e in c.products) ...[e.name, e.object],
    c.focusLabel,
    if (lang == Lang.de)
      'Buchhaltung · Blockchains'
    else
      'Accounting · Blockchains',
    c.contactLabel,
    'hello@cubealgos.de',
    [
      'Cube Algos UG (haftungsbeschränkt), Heinsberg',
      'Amtsgericht Aachen, HRB 27008',
      'Impressum',
    ].join(' · '),
  ];
}

/// Names that never stand in the self-description (owner's ruling of
/// 2026-12-21): the products and the stack.
final _productOrStack = RegExp(
  'Logbuch|wearenotabank|viem_dart|Dart|Flutter|Jaspr',
  caseSensitive: false,
);

void main() {
  setUpAll(() async {
    final result = await Process.run(Platform.resolvedExecutable, [
      'run',
      'tool/build.dart',
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}\n${result.stderr}');
  });

  for (final lang in Lang.values) {
    group('home ${lang.code}', () {
      late String html;
      setUp(() => html = builtHtml(PageKey.home, lang));

      test('the site ships the named state', () {
        expect(namesProduct, isTrue);
      });

      test('the page shows exactly the copy, in order', () {
        expect(mainBlocks(html), expectedBlocks(lang));
      });

      test('title, description and the single H1 match the copy', () {
        final meta = pageMeta[PageKey.home]![lang]!;
        expect(meta.h1, headlineText(homeCopy[lang]!.h1));
        expect('<h1'.allMatches(html), hasLength(1));
        expect(RegExp('<title>(.*?)</title>').firstMatch(html)![1], meta.title);
        expect(html, contains('<meta name="description" content='));
        expect(html, contains('content="${meta.description}"'));
      });

      test('no <base> element: in-page links stay on the page', () {
        expect(html, isNot(contains('<base')));
      });

      test('the H1 underlines "our own", nothing else', () {
        final h1 = RegExp(
          '<h1[^>]*>(.*?)</h1>',
          dotAll: true,
        ).firstMatch(html)!;
        expect(
          RegExp('<span class="mark nohy">(.*?)</span>')
              .allMatches(h1[1]!)
              .map((m) => m[1]),
          [if (lang == Lang.de) 'eigene' else 'our own'],
        );
        expect(
          headlineText(homeCopy[lang]!.h1),
          lang == Lang.de
              ? 'Wir bauen eigene Software für Buchhaltung und Blockchains.'
              : 'We build our own software for accounting and blockchains.',
        );
      });

      test('the self-description: the label, both fields, no product, no '
          'stack', () {
        final c = homeCopy[lang]!;
        final meta = pageMeta[PageKey.home]![lang]!;
        final label = lang == Lang.de
            ? RegExp('Fintech-Softwarestudio')
            : RegExp('fintech software studio', caseSensitive: false);
        expect(c.eyebrow, matches(label));
        expect(meta.title, matches(label));
        expect(meta.description, matches(label));
        final fields = lang == Lang.de
            ? [RegExp('Buchhaltung'), RegExp('Blockchains')]
            : [
                RegExp('accounting', caseSensitive: false),
                RegExp('blockchains', caseSensitive: false),
              ];
        for (final text in [
          c.eyebrow,
          headlineText(c.h1),
          c.lede,
          meta.title,
          meta.description,
        ]) {
          expect(text, isNot(matches(_productOrStack)), reason: text);
        }
        // Both fields, each once, in the H1, the paragraph, the description
        // and the focus: neither is named more often than the other.
        for (final text in [
          headlineText(c.h1),
          c.lede,
          meta.description,
          c.focus,
        ]) {
          for (final f in fields) {
            expect(f.allMatches(text), hasLength(1), reason: '$f in $text');
          }
        }
      });

      test('one button, to the contact page; no product leads', () {
        final c = homeCopy[lang]!;
        expect('class="btn"'.allMatches(html), hasLength(1));
        expect(
          html,
          contains(
            '<span class="btn-wrap"><a class="btn" '
            'href="${pathFor(PageKey.contact, lang)}">${c.contactLink}</a>'
            '</span>',
          ),
        );
        expect(html, isNot(contains('class="text-link"')));
        expect(html, isNot(contains('class="btn-note"')));
      });

      test('the outbound arrow is decoration, hidden from assistive tech', () {
        final arrows = RegExp('<svg class="ext"[^>]*>').allMatches(html);
        expect(arrows, hasLength(1), reason: 'the wearenotabank entry');
        for (final m in arrows) {
          expect(m[0], contains('aria-hidden="true"'));
          expect(m[0], contains('focusable="false"'));
        }
      });

      test('the sheet: product, focus, contact, and one foot line', () {
        final c = homeCopy[lang]!;
        expect(
          [for (final m in RegExp('<dt>(.*?)</dt>').allMatches(html)) m[1]],
          [c.productLabel, c.focusLabel, c.contactLabel],
        );
        // The register number stays on one line.
        expect(html, contains('<span class="nobr">HRB 27008</span>'));
        // Only the Impressum is a link in the foot line, and it is in this
        // language.
        final foot = RegExp(
          '<p class="b-sheet-foot">(.*?)</p>',
          dotAll: true,
        ).firstMatch(html)![1]!;
        expect(
          foot,
          contains('<a href="${pathFor(PageKey.impressum, lang)}">'),
        );
        expect('<a '.allMatches(foot), hasLength(1));
      });

      test('the products are equal entries, each object plain text', () {
        final c = homeCopy[lang]!;
        // Alphabetical, and each in the same form: the name as a link, the
        // object on its own line under it.
        expect(c.products.map((e) => e.name), ['Logbuch', 'wearenotabank']);
        final compact = html.replaceAll(RegExp(r'>\s+<'), '><');
        expect(
          compact,
          contains(
            [
              '<div class="b-sheet-product"><span>',
              '<a href="${pathFor(PageKey.auditorPackage, lang)}">Logbuch</a>',
              '</span><p class="b-sheet-object">${c.products[0].object}</p>',
              '</div>',
            ].join(),
          ),
        );
        // The second object holds viem_dart, wrapped against hyphenation.
        expect(
          compact,
          contains(
            '<p class="b-sheet-object">'
            '${c.products[1].object.replaceFirst('viem_dart', '')}'
            '<span class="nohy">viem_dart</span></p>',
          ),
        );
        expect('class="b-sheet-product"'.allMatches(html), hasLength(2));
        // The only link to GitHub is the wearenotabank entry.
        expect('href="$wearenotabankOrgUrl"'.allMatches(html), hasLength(1));
      });

      test('there is no blog row: the posts are on the blog', () {
        final c = homeCopy[lang]!;
        expect(html, isNot(contains('>${c.blogLabel}<')));
        expect(html, isNot(contains('href="${pathFor(PageKey.blog, lang)}"')));
      });

      test('the sheet holds the sting, the only mark on the page', () {
        expect('class="cas-mark"'.allMatches(html), hasLength(1));
        expect(html, contains('<div class="ledger-mark">'));
        expect(html, contains('src="/sting.js"'));
        // The page is not revealed on scroll: no reveal script, no .reveal.
        expect(html, isNot(contains('reveal.js')));
        expect(html, isNot(contains('class="reveal')));
      });

      test('the paragraph: one sentence per field, directly under the H1', () {
        final c = homeCopy[lang]!;
        // The same form for both fields, each saying what the software does
        // there, and nothing a product does not back today (no tax, no
        // audit, no "secure").
        expect(
          c.lede,
          lang == Lang.de
              ? 'Für die Buchhaltung bauen wir Software, die einen '
                    'Jahresabschluss nachvollziehbar macht. Für Blockchains '
                    'bauen wir Software, die Anwendungen mit Smart Contracts '
                    'verbindet.'
              : 'For accounting, we build software that makes a set of '
                    'annual accounts traceable. For blockchains, we build '
                    'software that connects applications to smart contracts.',
        );
        expect(
          c.lede,
          isNot(
            matches(
              RegExp(
                r'Steuer|\btax|prüft|geprüft|audits?\b|sicher|secure',
                caseSensitive: false,
              ),
            ),
          ),
        );
        // E-C-3: nothing sits between the H1 and the paragraph, on any width.
        final between = RegExp(
          '</h1>(.*?)<p class="bc-lede',
          dotAll: true,
        ).firstMatch(html)![1]!;
        expect(between.trim(), isEmpty);
        // One paragraph, never a shortened phone variant.
        expect('class="bc-lede'.allMatches(html), hasLength(1));
        // The founder sentence is gone (owner, PR #103): Home names no
        // founder.
        expect(
          mainBlocks(html).join('\n'),
          isNot(
            matches(
              RegExp(
                'Kevin Scheeren|Gegründet|founded|Geschäftsführer|'
                'managing director|eigenen Betrieb|Software für unseren|'
                'run the company',
              ),
            ),
          ),
        );
      });

      test('the only mail address is hello@cubealgos.de (sheet, footer)', () {
        final mail = RegExp('href="(mailto:[^"]*)"').allMatches(html);
        expect(mail.map((m) => m[1]).toSet(), {'mailto:hello@cubealgos.de'});
        expect(html, isNot(contains('href="tel:')));
        expect(html, isNot(contains('<form')));
      });

      test(
        'the structured data is the Organization block with its brand alone',
        () {
          final blocks = [
            for (final m in RegExp(
              r'<script type="application/ld\+json">(.*?)</script>',
              dotAll: true,
            ).allMatches(html))
              jsonDecode(m[1]!) as Map<String, dynamic>,
          ];
          expect(blocks.map((b) => b['@type']), ['Organization']);
          expect(blocks.single['brand'], {
            '@type': 'Brand',
            'name': 'wearenotabank',
            'url': wearenotabankOrgUrl,
            'description': 'Developer tools for EVM chains',
          });
          expect(blocks.single['sameAs'], [linkedinCompanyUrl]);
          expect(
            blocks.single['description'],
            pageMeta[PageKey.home]![Lang.en]!.description,
          );
          expect(html, isNot(contains('FAQPage')));
        },
      );

      test('no client work: no lanes, rail, FAQ, project button or call', () {
        for (final gone in [
          'class="lane',
          'class="rail',
          'class="faq',
          '<details',
          '<summary',
          'id="projekte"',
          'id="projects"',
          'is-call',
          'FAQPage',
          'class="band',
          'class="cta',
          'class="room',
          'class="hero',
        ]) {
          expect(html, isNot(contains(gone)), reason: gone);
        }
        final text = mainBlocks(html).join('\n');
        expect(
          text,
          isNot(
            matches(
              RegExp(
                'Projekt anfragen|Start a project|Erstgespräch|first call|'
                r'kostenlos|Angebot|\bFragen\b|\bQuestions\b|Kundschaft|'
                r'\bBetriebe\b|Gründungsteams|businesses and founders',
                caseSensitive: false,
              ),
            ),
          ),
        );
      });

      test('no privacy item on Home: the fact is in the Datenschutz', () {
        final text = mainBlocks(html).join('\n');
        expect(
          text,
          isNot(matches(RegExp('Cookie|Tracking', caseSensitive: false))),
        );
      });

      test('no price, no pricing model', () {
        final text = mainBlocks(html).join('\n');
        expect(text, isNot(matches(RegExp(r'€|\bEUR\b|\bEuro\b'))));
        expect(text, isNot(matches(RegExp(r'\d\s?%'))));
        expect(text, isNot(matches(_pricing)));
      });

      test('links to other sites are the allow-listed', () {
        final hrefs = {
          for (final m in RegExp(
            '<a [^>]*href="(https?://[^"]*)"',
          ).allMatches(html))
            m[1]!,
        };
        expect(hrefs, {wearenotabankOrgUrl, linkedinCompanyUrl});
        expect(html, contains('rel="noreferrer"'));
      });
    });
  }
}

/// Words of a pricing model: the studio's pages say nothing about prices, a
/// fixed price, VAT or an hourly rate (decisions 42 and 43).
final _pricing = RegExp(
  'Festpreis|fixed price|Stundensatz|hourly|per hour|pro Stunde|'
  r'\bUSt\b|\bVAT\b|zzgl|Nettopreis|keine Kosten|costs nothing|'
  r'\bPreis|\bprices?\b',
  caseSensitive: false,
);
