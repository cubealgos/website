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
/// each with its object and status, focus, contact, then one foot line). The
/// facts and the focus are typed here independently of the copy and of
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
    for (final e in c.products) ...[e.name, e.object, e.status],
    c.focusLabel,
    if (lang == Lang.de)
      'Klassisches Finanzwesen · Finanzen auf der Blockchain'
    else
      'Traditional finance · Finance on the blockchain',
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

      test('the H1 underlines "software", nothing else', () {
        final h1 = RegExp(
          '<h1[^>]*>(.*?)</h1>',
          dotAll: true,
        ).firstMatch(html)!;
        expect(
          RegExp('<span class="mark nohy">(.*?)</span>')
              .allMatches(h1[1]!)
              .map((m) => m[1]),
          [if (lang == Lang.de) 'Software' else 'software'],
        );
      });

      test('the self-description: the label and both fields, each once', () {
        // No product-level word: test/self_description_test.dart.
        final c = homeCopy[lang]!;
        final meta = pageMeta[PageKey.home]![lang]!;
        final label = lang == Lang.de
            ? RegExp('Fintech-Softwarestudio')
            : RegExp('fintech software studio', caseSensitive: false);
        expect(c.eyebrow, matches(label));
        expect(meta.title, matches(label));
        expect(meta.description, matches(label));
        final fields = lang == Lang.de
            ? [
                RegExp('klassische', caseSensitive: false),
                RegExp('auf der Blockchain'),
              ]
            : [
                RegExp('traditional finance', caseSensitive: false),
                RegExp('on the blockchain', caseSensitive: false),
              ];
        for (final text in [headlineText(c.h1), meta.description, c.focus]) {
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
        expect(arrows, hasLength(2), reason: 'Volyt and wearenotabank');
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

      test('the products are equal entries in the same shape', () {
        final c = homeCopy[lang]!;
        // All of the studio's products, alphabetical, none singled out; each
        // the name as a link, then its object and its status on their own
        // lines under it.
        expect(c.products.map((e) => e.name), [
          'Logbuch',
          'Volyt',
          'wearenotabank',
        ]);
        final compact = html.replaceAll(RegExp(r'>\s+<'), '><');
        const nohy = '<span class="nohy">viem_dart</span>';
        String line(String cls, String text) =>
            '<p class="$cls">${text.replaceAll('viem_dart', nohy)}</p>';
        String name(ProductEntry e) => switch (e.key) {
          ProductKey.logbuch =>
            '<a href="${pathFor(PageKey.auditorPackage, lang)}">Logbuch</a>',
          ProductKey.volyt =>
            '<a rel="noreferrer" href="$volytUrl">Volyt<svg class="ext"',
          ProductKey.wearenotabank =>
            '<a rel="noreferrer" href="$wearenotabankOrgUrl"><span '
                'class="nohy">wearenotabank</span><svg class="ext"',
        };
        for (final e in c.products) {
          expect(e.object, isNotEmpty);
          expect(e.status, isNotEmpty);
          expect(
            compact,
            contains('<div class="b-sheet-product"><span>${name(e)}'),
            reason: e.name,
          );
          expect(
            compact,
            contains(
              '</span>${line('b-sheet-object', e.object)}'
              '${line('b-sheet-status', e.status)}</div>',
            ),
            reason: e.name,
          );
        }
        expect('class="b-sheet-product"'.allMatches(html), hasLength(3));
        // viem_dart stands under wearenotabank, and nowhere else.
        expect(c.products.last.status, contains('viem_dart'));
        expect('viem_dart'.allMatches(compact), hasLength(1));
        // Volyt says only what its own pre-launch site says.
        expect(
          c.products[1].status,
          lang == Lang.de ? 'Noch nicht erhältlich' : 'Not available yet',
        );
        expect('href="$wearenotabankOrgUrl"'.allMatches(html), hasLength(1));
        expect('href="$volytUrl"'.allMatches(html), hasLength(1));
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

      test('the paragraph: points to the products, directly under the H1', () {
        final c = homeCopy[lang]!;
        expect(
          c.lede,
          lang == Lang.de
              ? 'Unsere Produkte sind Beispiele für beides.'
              : 'Our products are examples of both.',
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

      test('the structured data is the Organization block, with no brand', () {
        final blocks = [
          for (final m in RegExp(
            r'<script type="application/ld\+json">(.*?)</script>',
            dotAll: true,
          ).allMatches(html))
            jsonDecode(m[1]!) as Map<String, dynamic>,
        ];
        expect(blocks.map((b) => b['@type']), ['Organization']);
        expect(blocks.single, isNot(contains('brand')));
        expect(blocks.single['sameAs'], [linkedinCompanyUrl]);
        expect(
          blocks.single['description'],
          pageMeta[PageKey.home]![Lang.en]!.description,
        );
        expect(html, isNot(contains('FAQPage')));
      });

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
        expect(hrefs, {volytUrl, wearenotabankOrgUrl, linkedinCompanyUrl});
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
