// SPDX-License-Identifier: Apache-2.0

@Timeout(Duration(minutes: 5))
library;

import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';
import 'package:website/src/content/site_content.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page_meta.dart';
import 'package:website/src/routes.dart';

import 'support/page_text.dart';

/// What the shipped home page shows, in order (the named state): the statement
/// (eyebrow, H1, paragraph, the button with its line, the text link) and the
/// fact sheet (product with its object, focus, blog, contact, then one foot
/// line). The facts are
/// typed here independently of `lib/src/legal_facts.dart`, so a drift in
/// either fails.
List<String> expectedBlocks(Lang lang) {
  final c = homeCopy[lang]!;
  final post = shippedContent.newestPostFor(lang)!;
  return [
    c.eyebrow,
    headlineText(c.h1),
    c.lede,
    c.productButton,
    c.productButtonNote,
    c.contactLink,
    c.sheetTitle,
    c.productLabel,
    'wearenotabank',
    c.productObject,
    c.focusLabel,
    'Dart · Flutter · EVM · Fintech',
    c.blogLabel,
    post.title,
    c.contactLabel,
    'hello@cubealgos.de',
    [
      'Cube Algos UG (haftungsbeschränkt), Heinsberg',
      'Amtsgericht Aachen, HRB 27008',
      'Impressum',
    ].join(' · '),
  ];
}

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

      test('the H1 underlines the Dart apps, nothing else', () {
        final h1 = RegExp(
          '<h1[^>]*>(.*?)</h1>',
          dotAll: true,
        ).firstMatch(html)!;
        expect(
          RegExp('<span class="mark nohy">(.*?)</span>')
              .allMatches(h1[1]!)
              .map((m) => m[1]),
          [if (lang == Lang.de) 'Dart-Apps' else 'Dart apps'],
        );
        expect(
          headlineText(homeCopy[lang]!.h1),
          lang == Lang.de
              ? 'Wir bauen Werkzeuge, die Dart-Apps mit EVM-Chains verbinden.'
              : 'We build tools that connect Dart apps to EVM chains.',
        );
      });

      test('one button, to the organisation; the contact link is text', () {
        expect('class="btn"'.allMatches(html), hasLength(1));
        final c = homeCopy[lang]!;
        const open = '<span class="nohy">wearenotabank</span>';
        expect(
          html,
          contains(
            '<a class="btn" rel="noreferrer" href="$wearenotabankOrgUrl">$open',
          ),
        );
        expect(
          html,
          contains(
            '<a class="text-link" href="${pathFor(PageKey.contact, lang)}">'
            '${c.contactLink}</a>',
          ),
        );
      });

      test('the outbound arrow is decoration, hidden from assistive tech', () {
        final arrows = RegExp('<svg class="ext"[^>]*>').allMatches(html);
        expect(arrows, hasLength(2), reason: 'the button and the Produkt row');
        for (final m in arrows) {
          expect(m[0], contains('aria-hidden="true"'));
          expect(m[0], contains('focusable="false"'));
        }
      });

      test('the sheet: product, focus, blog, contact, and one foot line', () {
        final c = homeCopy[lang]!;
        expect(
          [for (final m in RegExp('<dt>(.*?)</dt>').allMatches(html)) m[1]],
          [c.productLabel, c.focusLabel, c.blogLabel, c.contactLabel],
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

      test('the product object is plain text under the name', () {
        final c = homeCopy[lang]!;
        expect(
          html,
          contains('<p class="b-sheet-object">${c.productObject}</p>'),
        );
        expect(
          html,
          contains('<p class="btn-note">${c.productButtonNote}</p>'),
        );
        expect(html, isNot(contains('<nohy>${c.productObject}')));
        // github.com in the button line is text: the only links to GitHub are
        // the button and the Produkt row.
        expect('href="$wearenotabankOrgUrl"'.allMatches(html), hasLength(2));
      });

      test('the blog row links the newest post itself', () {
        final post = shippedContent.newestPostFor(lang)!;
        final path = routePath(PageKey.post, post.lang, post.slug);
        expect(post.lang, lang, reason: "a post in the visitor's language");
        expect(html, contains('<a href="$path">${post.title}</a>'));
        expect(
          html,
          isNot(contains('href="${pathFor(PageKey.blog, lang)}"><')),
        );
      });

      test('the sheet holds the sting, the only mark on the page', () {
        expect('class="cas-mark"'.allMatches(html), hasLength(1));
        expect(html, contains('<div class="ledger-mark">'));
        expect(html, contains('src="/sting.js"'));
        // The page is not revealed on scroll: no reveal script, no .reveal.
        expect(html, isNot(contains('reveal.js')));
        expect(html, isNot(contains('class="reveal')));
      });

      test('the paragraph names the object, directly under the H1', () {
        final c = homeCopy[lang]!;
        // D3: the first sentence puts the name next to what is made; D10: the
        // name is never the actor; E-C-6: viem_dart is an independent port.
        expect(
          c.lede,
          startsWith(
            lang == Lang.de
                ? 'Unter dem Namen wearenotabank entstehen SDKs, Bibliotheken '
                      'und Smart Contracts, darunter viem_dart, eine '
                      'unabhängige Portierung von viem in reines Dart.'
                : 'Under the name wearenotabank we make SDKs, libraries and '
                      'smart contracts, among them viem_dart, an independent '
                      'port of viem to pure Dart.',
          ),
        );
        // The names in it are never hyphenated by the browser.
        expect(
          html,
          contains(
            lang == Lang.de
                ? 'Unter dem Namen <span class="nohy">wearenotabank</span> '
                      'entstehen'
                : 'Under the name <span class="nohy">wearenotabank</span> we '
                      'make',
          ),
        );
        expect(
          html,
          contains(
            '<span class="nohy">viem_dart</span>, '
            '${lang == Lang.de ? 'eine unabhängige' : 'an independent'}',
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
      });

      test('the paragraph has no clause beyond the object', () {
        final text = mainBlocks(html).join('\n');
        expect(
          text,
          isNot(
            matches(
              RegExp('eigenen Betrieb|Software für unseren|run the company'),
            ),
          ),
        );
        // The founder sentence is gone (owner, PR #103): Home names no
        // founder, in either state.
        for (final named in [true, false]) {
          final lede = homeLede(lang, named: named);
          // The paragraph ends on the object; the named state adds the one
          // sentence on what viem_dart is built for.
          expect(
            lede,
            endsWith(
              !named
                  ? 'Dart.'
                  : lang == Lang.de
                  ? 'Dart. viem_dart ist für Server, Flutter und Jaspr gebaut.'
                  : 'Dart. viem_dart is built for servers, Flutter and Jaspr.',
            ),
          );
          expect(
            lede,
            isNot(
              matches(
                RegExp(
                  'Scheeren|Gegründet|founded|Geschäftsführer|'
                  'managing director',
                ),
              ),
            ),
          );
        }
        expect(text, isNot(contains('Kevin Scheeren')));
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
