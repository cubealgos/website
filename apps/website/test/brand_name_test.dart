// SPDX-License-Identifier: Apache-2.0

// The site no longer names wearenotabank (owner, 2026-12-21: "yes drop it
// from there too"), and its products include a money app before its launch
// (Volyt). As tests over the built output and over the scans themselves:
//  * No file of the build writes the name, in any spelling, or "bank" at all.
//  * The head and the statement of Home carry the business object.
//  * No banking vocabulary, no comparison with banks, no currency imagery
//    (the regulated-language test covers the words of the pages). These
//    began as wearenotabank `DEC-082` D5, D6 and D8; they stay for Volyt.
@Timeout(Duration(minutes: 5))
library;

import 'dart:io';

import 'package:path/path.dart' as p;

import 'package:test/test.dart';
import 'package:website/src/auditor_package.dart';
import 'package:website/src/content/site_content.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/widgets.dart';

import 'support/page_text.dart';

const _buildDir = 'build/jaspr';

/// Every way of writing the name that is not allowed or is the allowed one:
/// the words run together or apart, any case, `notabank` alone.
final _name = RegExp(
  r'we[\s_-]*are[\s_-]*not[\s_-]*a[\s_-]*bank|notabank',
  caseSensitive: false,
);

/// Every way [text] writes the name, in any spelling, and every "bank" in it
/// (on its own, in capitals, or as part of the name).
List<String> nameProblems(String text) {
  final problems = <String>[];
  for (final m in _name.allMatches(text)) {
    problems.add('names it: "${m[0]}"');
  }
  for (final m in RegExp('bank', caseSensitive: false).allMatches(text)) {
    final around = text.substring(
      (m.start - 12).clamp(0, text.length),
      (m.end + 4).clamp(0, text.length),
    );
    problems.add('"bank": "$around"');
  }
  return problems;
}

/// The text files of the build (pages, sitemap, manifest, scripts, styles,
/// SVGs): everything the name could be written in. Logbuch, the vendored
/// auditor-package viewer, and the demo packages' base64 (`demos.js`) are
/// not the site's writing: a bookkeeping viewer says "Bank" (Kasse und Bank,
/// bank lines), and base64 holds any letters.
Iterable<File> _textFiles() sync* {
  for (final f in Directory(_buildDir).listSync(recursive: true)) {
    final rel = p.relative(f.path, from: _buildDir).replaceAll(r'\', '/');
    if (isVendoredViewer(rel) || '/$rel' == demosScript) continue;
    if (f is File &&
        RegExp(r'\.(html|xml|txt|json|webmanifest|svg|css|js)$')
            .hasMatch(f.path)) {
      yield f;
    }
  }
}

void main() {
  setUpAll(() async {
    final result = await Process.run(Platform.resolvedExecutable, [
      'run',
      'tool/build.dart',
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}\n${result.stderr}');
  });

  test('the scan catches every wrong spelling and passes the right one', () {
    for (final bad in [
      'Wearenotabank',
      'WeAreNotABank',
      'We Are Not A Bank',
      'we are not a bank',
      'notabank',
      'WEARENOTABANK',
      'wearenotabanks',
      'mywearenotabank',
      'wearenota<b>bank</b>',
      'wearenot<span>abank</span>',
      'a Bank',
      'bank',
      'wearenotabank',
      'href="https://github.com/wearenotabank"',
      '"name":"wearenotabank"',
    ]) {
      expect(nameProblems(bad), isNotEmpty, reason: bad);
    }
    for (final good in [
      'no name at all',
      'Cube Algos is a fintech software studio in Heinsberg.',
    ]) {
      expect(nameProblems(good), isEmpty, reason: good);
    }
  });

  test('no file of the build names wearenotabank or says "bank"', () {
    final hits = <String>[];
    var scanned = 0;
    for (final f in _textFiles()) {
      scanned++;
      for (final problem in nameProblems(f.readAsStringSync())) {
        hits.add('${f.path}: $problem');
      }
    }
    expect(hits, isEmpty);
    // The scan saw the pages, the sitemap and the styles.
    expect(scanned, greaterThanOrEqualTo(12));
  });

  test('the H1 marks one word, its mark', () {
    for (final lang in Lang.values) {
      final html = builtHtml(PageKey.home, lang);
      final marks = [
        for (final m in RegExp(
          '<span class="mark nohy">(.*?)</span>',
          dotAll: true,
        ).allMatches(html))
          m[1],
      ];
      expect(marks, [homeCopy[lang]!.h1.mark], reason: lang.code);
    }
  });

  test('the no-hyphen scan finds a word that is not wrapped', () {
    const ok =
        '<p>Von <span class="nohy">Kevin Scheeren</span> und '
        '<span class="mark nohy">Kevin Scheeren</span>.</p>';
    expect(unwrappedTerms(ok), isEmpty);
    for (final bad in [
      '<p>Kevin Scheeren gründete es.</p>',
      '<p><span>Kevin Scheeren</span></p>',
      '<p><span class="nohy">Kevin Scheeren gründete</span></p>',
      '<p>Von <span class="nohy">Kevin</span> Scheeren</p>',
    ]) {
      expect(unwrappedTerms(bad), isNotEmpty, reason: bad);
    }
    // Names in attributes and scripts are no text.
    expect(
      unwrappedTerms(
        '<a href="https://example.org/" title="Kevin Scheeren">x'
        ' </a><script>{"name":"Kevin Scheeren"}</script>',
      ),
      isEmpty,
    );
  });

  test('every Kevin Scheeren is wrapped, none hyphenated', () {
    final hits = <String>[];
    var wrapped = 0;
    for (final f in _textFiles().where((f) => f.path.endsWith('.html'))) {
      final html = f.readAsStringSync();
      hits.addAll(unwrappedTerms(html).map((t) => '${f.path}: $t'));
      wrapped += RegExp('class="(mark )?nohy"').allMatches(html).length;
    }
    expect(hits, isEmpty);
    // The Impressum carries the founder's name, the H1s their mark.
    expect(wrapped, greaterThanOrEqualTo(4));
    final css = File('$_buildDir/site.css').readAsStringSync();
    expect(RegExp(r'\.nohy\s*\{[^}]*\bhyphens:\s*none').hasMatch(css), isTrue);
  });

  test('noHyphen wraps the words and leaves the rest as text', () {
    expect(noHyphenTerms, ['Kevin Scheeren']);
    final parts = noHyphen('Hi Kevin Scheeren.');
    expect(parts, hasLength(3));
    expect(noHyphen('nothing to wrap'), hasLength(1));
    expect(noHyphen(''), isEmpty);
  });

  test('the head and the statement carry the business object and no name', () {
    final object = {
      Lang.de: RegExp('Software|Smart Contracts|[Ww]erkzeuge'),
      Lang.en: RegExp('software|smart contracts|[Dd]eveloper tools'),
    };
    for (final lang in Lang.values) {
      final html = builtHtml(PageKey.home, lang);
      final description = RegExp('<meta name="description" content="([^"]*)"')
          .firstMatch(html)![1]!;
      // No product leads the page (owner's ruling of 2026-12-21): the
      // description, the eyebrow, the H1 and the paragraph name none.
      expect(description, isNot(contains('wearenotabank')));
      expect(description, matches(object[lang]!), reason: lang.code);
      // The share tags repeat it; the share image carries the eyebrow.
      expect(
        html,
        contains('<meta property="og:description" content="$description"/>'),
      );
      final blocks = mainBlocks(html);
      for (final block in blocks.take(3)) {
        expect(block, isNot(contains('wearenotabank')), reason: block);
      }
      // The H1 carries the object; the paragraph points to the products.
      expect(blocks[1], matches(object[lang]!), reason: lang.code);
      // The eyebrow names the studio kind.
      expect(blocks.first, matches(RegExp('studio', caseSensitive: false)));
    }
  });

  test('no banking vocabulary, no currency or bank imagery', () {
    final banking = RegExp(
      r'\bBank(en|ing)?\b|Konto|Einlage|Zinsen|Sparen|IBAN|Girocard|'
      r'\baccount\b|deposit|interest|savings|credit card|\bIBAN\b|€|&euro;|'
      'Sparkasse|better than a bank|besser als eine Bank|statt einer Bank|'
      'instead of a bank|no bank',
      caseSensitive: false,
    );
    final hits = <String>[];
    for (final route in routesFor(shippedContent)) {
      if (route.key == PageKey.impressum || route.key == PageKey.datenschutz) {
        continue;
      }
      final html = builtHtmlAt(route.path);
      final head = [
        RegExp('<title>(.*?)</title>').firstMatch(html)![1]!,
        RegExp('<meta name="description" content="([^"]*)"')
            .firstMatch(html)![1]!,
      ];
      for (final block in [...head, ...mainBlocks(html)]) {
        for (final m in banking.allMatches(block)) {
          hits.add('${route.path}: "${m[0]}" in "$block"');
        }
      }
    }
    expect(hits, isEmpty);
    // No currency sign in any page, legal ones included, or in any SVG.
    for (final f in _textFiles().where(
      (f) => f.path.endsWith('.html') || f.path.endsWith('.svg'),
    )) {
      expect(f.readAsStringSync(), isNot(contains('€')), reason: f.path);
    }
  });
}

/// The [noHyphenTerms] words of the text of [html] that do not sit alone in a
/// `span.nohy` (or the H1's `span.mark.nohy`): in the body, outside tags,
/// attributes and scripts.
List<String> unwrappedTerms(String html) {
  final body = html
      .replaceAll(RegExp('<script[^>]*>.*?</script>', dotAll: true), '<s/>')
      .replaceAll(RegExp('<head>.*?</head>', dotAll: true), '');
  final tags = RegExp('<[^>]*>').allMatches(body).toList();
  final problems = <String>[];
  // A word split over two nodes ("Kevin" in a span, "Scheeren" outside) is
  // found in the text of the page but in no single node.
  final segments = [
    for (var i = 0; i <= tags.length; i++)
      body.substring(
        i == 0 ? 0 : tags[i - 1].end,
        i == tags.length ? body.length : tags[i].start,
      ),
  ];
  final flat = segments.join();
  for (final term in noHyphenTerms) {
    if (term.allMatches(flat).length !=
        segments.fold(0, (n, s) => n + term.allMatches(s).length)) {
      problems.add('"$term" split over two nodes');
    }
  }
  for (var i = 0; i <= tags.length; i++) {
    final from = i == 0 ? 0 : tags[i - 1].end;
    final to = i == tags.length ? body.length : tags[i].start;
    final text = body.substring(from, to);
    for (final term in noHyphenTerms) {
      if (!text.contains(term)) continue;
      final open = i == 0 ? '' : tags[i - 1][0]!;
      final close = i == tags.length ? '' : tags[i][0]!;
      final wrapped =
          text == term &&
          RegExp(r'^<span class="(mark )?nohy">$').hasMatch(open) &&
          close == '</span>';
      if (!wrapped) problems.add('"$term" in "$text"');
    }
    // A name split across two nodes is no whole word.
  }
  return problems;
}
