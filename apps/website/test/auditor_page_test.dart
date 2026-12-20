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

  test('the page is /pruefungspaket/ and /en/auditor-package/', () {
    expect(pathFor(PageKey.auditorPackage, Lang.de), '/pruefungspaket/');
    expect(pathFor(PageKey.auditorPackage, Lang.en), '/en/auditor-package/');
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

      test('says the company is invented and links the viewer source', () {
        final text = mainBlocks(html).join(' ');
        expect(text, contains(lang == Lang.de ? 'erfunden' : 'invented'));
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
