// SPDX-License-Identifier: Apache-2.0

// The library page over the built site: the copy in order, the nine websites
// in the page's language, and that no other page links them.
@Timeout(Duration(minutes: 5))
library;

import 'dart:io';

import 'package:test/test.dart';
import 'package:website/src/content/site_content.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/copy/library_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page_meta.dart';
import 'package:website/src/routes.dart';

import 'support/page_text.dart';

void main() {
  setUpAll(() async {
    final result = await Process.run(Platform.resolvedExecutable, [
      'run',
      'tool/build.dart',
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}\n${result.stderr}');
  });

  for (final lang in Lang.values) {
    group('library ${lang.code}', () {
      late String html;
      final c = libraryCopy[lang]!;
      setUp(() => html = builtHtml(PageKey.library, lang));

      test('shows exactly the copy, in order', () {
        expect(mainBlocks(html), [
          'Cube Algos / ${c.crumb}',
          headlineText(c.h1),
          c.lede,
          c.terms,
          c.sheetTitle,
          for (final g in c.groups) ...[
            g.label,
            for (final s in g.sites) ...[s.name, s.object],
          ],
        ]);
        expect(pageMeta[PageKey.library]![lang]!.h1, headlineText(c.h1));
      });

      test('links each of the nine websites once, in this language', () {
        final main = html.substring(
          html.indexOf('<main'),
          html.indexOf('</main>'),
        );
        final links = [
          for (final m in RegExp(
            '<a rel="noreferrer" href="([^"]*)"',
          ).allMatches(main))
            m[1]!,
        ];
        expect(links, hasLength(9));
        expect(links.toSet(), {
          for (final origin in libraryOrigins) libraryUrl(origin, lang),
        });
      });

      test('Home names the library once and none of its websites', () {
        final home = builtHtml(PageKey.home, lang);
        final path = pathFor(PageKey.library, lang);
        expect('href="$path"'.allMatches(home), hasLength(1));
        for (final s in c.groups.expand((g) => g.sites)) {
          expect(home, isNot(contains(s.name)));
        }
      });
    });
  }

  test('no other page links a website of the library', () {
    for (final route in routesFor(shippedContent)) {
      if (route.key == PageKey.library) continue;
      final html = builtHtmlAt(route.path);
      for (final origin in libraryOrigins) {
        expect(html, isNot(contains(origin)), reason: route.path);
      }
    }
  });
}
