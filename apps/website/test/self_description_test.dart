// SPDX-License-Identifier: Apache-2.0

// The self-description names only the field (owner, 2026-12-21: "still not
// generic and very product specific"). The eyebrow, the H1, the paragraph
// under it, the meta, Open Graph and Twitter descriptions, the share image's
// text and the JSON-LD description of the home pages say "fintech software
// studio", "traditional finance" and "finance on the blockchain", and never
// a product, a product's job or a stack. The products are named only in the
// fact sheet, as equal examples. A correction became this check.
@Timeout(Duration(minutes: 5))
library;

import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/page_meta.dart';
import 'package:website/src/routes.dart';

import 'support/page_text.dart';

/// The words of a product or its job: the product names, what each product
/// does (annual accounts, bookkeeping, audit and tax; smart contracts, SDKs,
/// EVM, wallets) and the stack. Both languages in one list: a page in one
/// language must not carry the other's either.
final productLevel = RegExp(
  // Product names.
  'Logbuch|wearenotabank|notabank|viem|Volyt|'
  // The traditional-finance products' jobs.
  'Jahresabschl|annual accounts|Buchhaltung|Buchführung|bookkeeping|'
  r'accounting|Bilanz|balance sheet|Prüfung|Prüfer|audit|Steuer|\btax|'
  'GoBD|DATEV|'
  // The blockchain products' jobs.
  r'Smart Contract|\bSDKs?\b|\bEVM\b|Wallet|Stablecoin|\bToken|Solidity|'
  // The stack.
  r'\bDart\b|Flutter|Jaspr',
  caseSensitive: false,
);

/// The owner's line of 2026-12-21, verbatim, split into eyebrow and H1.
const Map<Lang, ({String eyebrow, String h1})> _line = {
  Lang.de: (
    eyebrow: 'Fintech-Softwarestudio aus Heinsberg',
    h1:
        'Wir entwickeln Software für das klassische Finanzwesen und für '
        'Finanzen auf der Blockchain.',
  ),
  Lang.en: (
    eyebrow: 'Fintech software studio in Heinsberg',
    h1:
        'We build software for traditional finance and for finance on the '
        'blockchain.',
  ),
};

String _attr(String html, String pattern) {
  final m = RegExp(pattern).firstMatch(html);
  expect(m, isNotNull, reason: pattern);
  return m![1]!;
}

String _strip(String s) =>
    s.replaceAll(RegExp('<[^>]*>'), '').replaceAll(RegExp(r'\s+'), ' ').trim();

void main() {
  setUpAll(() async {
    final result = await Process.run(Platform.resolvedExecutable, [
      'run',
      'tool/build.dart',
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}\n${result.stderr}');
  });

  test('the scan catches product-level words and passes the field', () {
    for (final bad in [
      'Software, die einen Jahresabschluss nachvollziehbar macht',
      'Software, die Anwendungen mit Smart Contracts verbindet',
      'software that makes accounting traceable',
      'Developer tools for EVM chains',
      'Logbuch und Volyt',
      'a Dart SDK',
    ]) {
      expect(productLevel.hasMatch(bad), isTrue, reason: bad);
    }
    for (final lang in Lang.values) {
      expect(productLevel.hasMatch(_line[lang]!.eyebrow), isFalse);
      expect(productLevel.hasMatch(_line[lang]!.h1), isFalse);
    }
  });

  for (final lang in Lang.values) {
    group('home ${lang.code}', () {
      late String html;
      setUp(() => html = builtHtml(PageKey.home, lang));

      test("the eyebrow and the H1 are the owner's line, verbatim", () {
        final c = homeCopy[lang]!;
        expect(c.eyebrow, _line[lang]!.eyebrow);
        expect(headlineText(c.h1), _line[lang]!.h1);
        expect(pageMeta[PageKey.home]![lang]!.h1, _line[lang]!.h1);
      });

      test('no product-level word in the self-description', () {
        final c = homeCopy[lang]!;
        final meta = pageMeta[PageKey.home]![lang]!;
        final jsonLd = [
          for (final m in RegExp(
            r'<script type="application/ld\+json">(.*?)</script>',
            dotAll: true,
          ).allMatches(html))
            jsonDecode(m[1]!) as Map<String, dynamic>,
        ];
        final texts = <String, String>{
          // The copy, and so the share image, which renders eyebrow and H1.
          'copy eyebrow': c.eyebrow,
          'copy H1': headlineText(c.h1),
          'copy lede': c.lede,
          'meta title': meta.title,
          'meta description': meta.description,
          'meta H1': meta.h1,
          // The built page.
          'eyebrow': _strip(_attr(html, '<p class="eyebrow[^"]*">(.*?)</p>')),
          'H1': _strip(_attr(html, r'<h1[^>]*>([\s\S]*?)</h1>')),
          'lede': _strip(
            _attr(html, r'<p class="bc-lede[^"]*"[^>]*>([\s\S]*?)</p>'),
          ),
          'description': _attr(
            html,
            '<meta name="description" content="([^"]*)"',
          ),
          'og:description': _attr(
            html,
            '<meta property="og:description" content="([^"]*)"',
          ),
          'og:image:alt': _attr(
            html,
            '<meta property="og:image:alt" content="([^"]*)"',
          ),
          'twitter:description': _attr(
            html,
            '<meta name="twitter:description" content="([^"]*)"',
          ),
          for (final b in jsonLd) 'JSON-LD ${b['@type']}': jsonEncode(b),
        };
        expect(jsonLd, isNotEmpty);
        final hits = [
          for (final MapEntry(:key, :value) in texts.entries)
            for (final m in productLevel.allMatches(value))
              '$key: "${m[0]}" in "$value"',
        ];
        expect(hits, isEmpty);
      });
    });
  }
}
