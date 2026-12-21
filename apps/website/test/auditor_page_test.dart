// SPDX-License-Identifier: Apache-2.0

// The auditor-package page over the built site: the intro, one button per demo
// package, the file pick, the framed viewer and the vendored viewer itself.
// That the page makes no request after load is checked in a browser by
// `tool/browser_check.dart`.
@Timeout(Duration(minutes: 5))
library;

import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:test/test.dart';
import 'package:website/src/auditor_package.dart';
import 'package:website/src/copy/auditor_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/routes.dart';

import 'support/page_text.dart';

const _buildDir = 'build/jaspr';

void main() {
  setUpAll(() async {
    final result = await Process.run(Platform.resolvedExecutable, [
      'run',
      'tool/build.dart',
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}\n${result.stderr}');
  });

  test('the page is /logbuch/ and /en/logbuch/', () {
    expect(pathFor(PageKey.auditorPackage, Lang.de), '/logbuch/');
    expect(pathFor(PageKey.auditorPackage, Lang.en), '/en/logbuch/');
  });

  test('the old paths are no routes and not in the sitemap (#22)', () {
    final sitemap = File('$_buildDir/sitemap.xml').readAsStringSync();
    for (final old in ['/pruefungspaket/', '/en/auditor-package/']) {
      expect(resolve(old), isNull, reason: old);
      expect(sitemap, isNot(contains(old)), reason: old);
    }
  });

  for (final lang in Lang.values) {
    group('${lang.code}:', () {
      late String html;
      final c = auditorCopy[lang]!;
      setUp(() => html = builtHtml(PageKey.auditorPackage, lang));

      test('loads the demos and its script, deferred, from this site', () {
        expect(html, contains('<script src="$demosScript" defer'));
        expect(html, contains('<script src="$pageScript" defer'));
      });

      test('has one button per demo package and a file pick', () {
        for (final name in demoNames) {
          expect(html, contains('data-demo="$name"'));
        }
        expect(html, contains(c.demoClean));
        expect(html, contains(c.demoFlawed));
        expect(html, contains(c.ownFile));
        expect(html, contains('data-ap-pick'));
        expect(html, contains('accept=".auditpkg,application/zip"'));
      });

      test('frames the vendored viewer with a title', () {
        final frame = RegExp('<iframe[^>]*>').firstMatch(html)![0]!;
        expect(frame, contains('src="$viewerSrc"'));
        expect(frame, contains('title="${c.frameTitle}"'));
      });

      test('names Logbuch in the title, the heading and the frame', () {
        expect(
          RegExp('<title>([^<]*)</title>').firstMatch(html)![1],
          startsWith('Logbuch'),
        );
        expect(
          RegExp('<h1[^>]*>([^<]*)</h1>').firstMatch(html)![1],
          startsWith('Logbuch'),
        );
        expect(c.frameTitle, startsWith('Logbuch'));
        expect(c.sourceLink, contains('Logbuch'));
      });

      test('says in a callout of its own that the company is made up', () {
        final callout = RegExp('<p class="ap-fiction">([^<]*)</p>')
            .firstMatch(html);
        expect(callout, isNotNull);
        expect(callout![1]!.replaceAll(RegExp(r'\s+'), ' ').trim(), c.fiction);
        expect(c.fiction, contains(lang == Lang.de ? 'erfunden' : 'made up'));
        expect(c.fiction, contains('Kiesel Codewerk Muster UG'));
      });

      test("links nothing to Logbuch's own address (not set up yet)", () {
        expect(html, isNot(contains('logbuch.cubealgos.de')));
      });

      test('is not in the navigation', () {
        // The header nav is the same on every page: Home and this page.
        for (final key in [PageKey.home, PageKey.auditorPackage]) {
          final page = builtHtml(key, lang);
          final nav = RegExp(r'<nav class="primary"[\s\S]*?</nav>')
              .allMatches(page)
              .map((m) => m[0]!)
              .join();
          expect(
            nav,
            isNot(contains('href="${pathFor(PageKey.auditorPackage, lang)}"')),
            reason: '$key',
          );
        }
      });

      test('links the viewer source and says the builder is private', () {
        final text = mainBlocks(html).join(' ');
        expect(
          html,
          contains(
            '<a rel="noreferrer" href="$auditorViewerSourceUrl">'
            '${c.sourceLink}</a>. ${c.builderNote}',
          ),
        );
        expect(
          text,
          contains(lang == Lang.de ? 'noch privat' : 'still private'),
        );
        // The source link is the vendored viewer in this public repository,
        // on development, never the private package builder.
        expect(
          auditorViewerSourceUrl,
          'https://github.com/cubealgos/website/tree/development/'
          'apps/website/web/${viewerDir.substring(0, viewerDir.length - 1)}',
        );
        expect(html, isNot(contains('github.com/cubealgos/auditor')));
        expect(text, isNot(contains('auf Anfrage')));
        expect(text, isNot(contains('on request')));
      });
    });
  }

  test('the page is in the sitemap, both languages', () {
    final sitemap = File('$_buildDir/sitemap.xml').readAsStringSync();
    for (final lang in Lang.values) {
      expect(sitemap, contains(pathFor(PageKey.auditorPackage, lang)));
    }
  });

  test('the vendored viewer is Logbuch with the no-storage patch applied', () {
    final index = File('web/${viewerDir}index.html').readAsStringSync();
    expect(index, contains('<title>Logbuch</title>'));
    final patch = File('auditor_package/logbuch-no-storage.patch')
        .readAsStringSync();
    expect(patch, contains('noStorageOnCubealgosDe'));
    for (final f in ['js/theme.js', 'js/ui.js', 'js/app.js']) {
      final js = File('web/$viewerDir$f').readAsStringSync();
      expect(js, contains('noStorageOnCubealgosDe.'), reason: f);
      expect(js, isNot(contains('localStorage')), reason: f);
    }
  });

  test('robots.txt keeps the bare viewer page out of search results', () {
    final robots = File('$_buildDir/robots.txt').readAsStringSync();
    expect(robots.split('\n'), contains('Disallow: /$viewerDir'));
  });

  test('the viewer is built unchanged from web/auditor-package/viewer/', () {
    final src = Directory('web/$viewerDir');
    final files = src
        .listSync(recursive: true)
        .whereType<File>()
        .map((f) => p.relative(f.path, from: src.path))
        .toList();
    expect(files, contains('index.html'));
    for (final rel in files) {
      expect(
        File(p.join(_buildDir, viewerDir, rel)).readAsBytesSync(),
        File(p.join(src.path, rel)).readAsBytesSync(),
        reason: rel,
      );
    }
  });

  test("the viewer's own policy forbids every connection", () {
    final index = File('$_buildDir$viewerSrc').readAsStringSync();
    final csp = RegExp('http-equiv="Content-Security-Policy" content="([^"]*)"')
        .firstMatch(index)![1]!;
    expect(csp, contains("default-src 'none'"));
    expect(csp, contains("connect-src 'none'"));
  });

  test('each demo in demos.js is a zip that opens on its manifest', () {
    final js = File('$_buildDir$demosScript').readAsStringSync();
    for (final name in demoNames) {
      final m = RegExp(
        '${RegExp.escape(jsonEncode(name))}: "([A-Za-z0-9+/=]+)"',
      ).firstMatch(js);
      expect(m, isNotNull, reason: name);
      final bytes = base64Decode(m![1]!);
      // A local file header whose first entry is manifest.json.
      expect(bytes.sublist(0, 4), [0x50, 0x4b, 0x03, 0x04], reason: name);
      final nameLen = bytes[26] | bytes[27] << 8;
      expect(utf8.decode(bytes.sublist(30, 30 + nameLen)), 'manifest.json');
    }
  });
}
