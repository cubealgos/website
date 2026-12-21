// SPDX-License-Identifier: Apache-2.0

// Test files group many small cases in one `main`; the literals are the
// expected values.
// ignore_for_file: solid_lints/no_magic_number
// ignore_for_file: solid_lints/function_lines_of_code
// ignore_for_file: missing_whitespace_between_adjacent_strings
// ignore_for_file: no_adjacent_strings_in_list
import 'dart:io';
import 'dart:typed_data';

import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import '../tool/src/built_site.dart';

const String _origin = 'https://blog.cubealgos.de';

const String _card =
    '<meta property="og:image" content="$_origin/og/a.png"/>'
    '<meta name="twitter:image" content="$_origin/og/a.png"/>';

const String _head =
    '''
<meta property="og:image" content="$_origin/og/a.png"/>
<meta name="twitter:image" content="$_origin/og/a.png"/>
<link href="$_origin/a/" rel="canonical"/>
<link href="$_origin/en/a/" rel="alternate" hreflang="en"/>
<link href="/feed.xml" rel="alternate" type="application/atom+xml"/>
<link href="/brand/tokens.css" rel="stylesheet"/>
<link href="/favicon.svg" rel="icon"/>
<script type="application/ld+json">{}</script>
''';

/// A PNG header of [width] x [height] and nothing else: all the check reads.
Uint8List png(int width, int height) {
  final size = ByteData(8)
    ..setUint32(0, width)
    ..setUint32(4, height);

  return Uint8List.fromList([
    ...const [137, 80, 78, 71, 13, 10, 26, 10],
    ...List.filled(8, 0),
    ...size.buffer.asUint8List(),
    ...List.filled(9, 0),
  ]);
}

Directory site(Map<String, String?> files, {Uint8List? card}) {
  final dir = Directory.systemTemp.createTempSync('blog_built_');
  addTearDown(() => dir.deleteSync(recursive: true));
  File(p.join(dir.path, 'og', 'a.png'))
    ..createSync(recursive: true)
    ..writeAsBytesSync(card ?? png(1200, 630));
  final all = <String, String?>{
    'index.html': '<html><head>$_head</head><body></body></html>',
    'sitemap.xml': '',
    'robots.txt': '',
    'feed.xml': '',
    '404.html': '<html><head>$_card</head></html>',
    ...files,
  };
  for (final MapEntry(:key, :value) in all.entries) {
    if (value == null) continue;
    File(p.join(dir.path, key))
      ..createSync(recursive: true)
      ..writeAsStringSync(value);
  }

  return dir;
}

List<String> problems(Map<String, String?> files, {Uint8List? card}) => [
  for (final f in checkBuiltSite(site(files, card: card), _origin))
    f.toString(),
];

void main() {
  test(
    'a page that loads only its own files and names its own origin passes',
    () {
      expect(problems({}), isEmpty);
    },
  );

  test('a script other than the JSON-LD data fails', () {
    expect(
      problems({'index.html': '<script src="/x.js"></script>'}),
      contains('index.html: an executable <script>'),
    );
  });

  test('a stylesheet, image or font from another host fails', () {
    expect(
      problems({
        'index.html':
            '$_card<link href="https://x.example/a.css" rel="stylesheet"/>',
      }).single,
      contains('loads https://x.example/a.css'),
    );
    expect(
      problems({'index.html': '$_card<img src="https://x.example/a.png"/>'})
          .single,
      contains('loads from another host'),
    );
    expect(
      problems({'a.css': '@font-face{src:url("https://x.example/f.woff2")}'})
          .single,
      contains('leaves the site'),
    );
  });

  test("a canonical or alternate off the blog's origin fails", () {
    expect(
      problems({
        'index.html':
            '$_card<link href="https://other.example/" rel="canonical"/>',
      }).single,
      contains('canonical points off the site'),
    );
  });

  test('inline style fails, as an attribute and as an element', () {
    expect(
      problems({'index.html': '$_card<p style="x:y">a</p>'}).single,
      contains('style attribute'),
    );
    expect(
      problems({'index.html': '$_card<style>a{}</style>'}).single,
      contains('<style> element'),
    );
  });

  test("Logbuch's internal file name fails, a path does not", () {
    String body(String text) =>
        '<html><head>$_card</head><body>$text</body></html>';
    final found = problems({
      'a/index.html': body(
        '<title>Logbuch: look inside an auditor\n  package</title>'
        '<img alt="Ein PRÜFUNGSPAKET" src="/a.png"/>'
        '<a href="https://github.com/WeAreNotABank">x</a>',
      ),
      'b/index.html': body(
        '<a href="https://cubealgos.de/en/auditor-package/">Logbuch</a>'
        '<p>Eine Logbuch-Datei öffnet den Jahresabschluss.</p>',
      ),
    });
    expect(
      found,
      contains('a/index.html: says "auditor package", an internal name'),
    );
    expect(
      found,
      contains('a/index.html: says "Prüfungspaket", an internal name'),
    );
    expect(
      found,
      contains(
        'a/index.html: names "wearenotabank", which the site no longer names',
      ),
    );
    expect(found.where((f) => f.startsWith('b/')), isEmpty);
  });

  test('a missing crawler file or 404 page is named', () {
    expect(problems({'sitemap.xml': null, '404.html': null}), [
      'sitemap.xml: is missing from the build',
      '404.html: is missing from the build',
    ]);
  });

  test('relative CSS urls on the site pass', () {
    expect(
      problems({'a.css': '@font-face{src:url("/fonts/a.woff2")}'}),
      isEmpty,
    );
  });

  group('the share card', () {
    String page(String head) => '<html><head>$head</head></html>';

    test('a page without og:image or twitter:image is named', () {
      expect(
        problems({'index.html': page('')}),
        containsAll([
          'index.html: has no og:image',
          'index.html: has no twitter:image',
        ]),
      );
    });

    test('an image that is not a PNG on the blog fails', () {
      expect(
        problems({
          'index.html': page(
            '<meta property="og:image" content="https://other.example/a.png"/>'
            '<meta name="twitter:image" content="$_origin/og/a.svg"/>',
          ),
        }),
        containsAll([
          'index.html: og:image is not a PNG on the blog: '
              'https://other.example/a.png',
          'index.html: twitter:image is not a PNG on the blog: '
              '$_origin/og/a.svg',
        ]),
      );
    });

    test('a card the build lacks is named', () {
      expect(
        problems({
          'index.html': page(
            '<meta property="og:image" content="$_origin/og/gone.png"/>'
            '<meta name="twitter:image" content="$_origin/og/gone.png"/>',
          ),
        }),
        contains(
          'index.html: og:image names a file the build lacks: '
          '$_origin/og/gone.png',
        ),
      );
    });

    test('a card that is not 1200 x 630 fails', () {
      expect(
        problems({}, card: png(1200, 600)),
        contains(
          'index.html: og:image is not a 1200x630 PNG: $_origin/og/a.png',
        ),
      );
    });

    test('og:image and twitter:image must name the same card', () {
      expect(
        problems({
          'index.html': page(
            '<meta property="og:image" content="$_origin/og/a.png"/>'
            '<meta name="twitter:image" content="$_origin/og/b.png"/>',
          ),
        }),
        contains('index.html: og:image and twitter:image differ'),
      );
    });
  });
}
