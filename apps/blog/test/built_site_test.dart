// SPDX-License-Identifier: Apache-2.0

// Test files group many small cases in one `main`; the literals are the
// expected values.
// ignore_for_file: solid_lints/no_magic_number, solid_lints/function_lines_of_code
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import '../tool/src/built_site.dart';

const String _origin = 'https://blog.cubealgos.de';

const String _head =
    '''
<link href="$_origin/a/" rel="canonical"/>
<link href="$_origin/en/a/" rel="alternate" hreflang="en"/>
<link href="/feed.xml" rel="alternate" type="application/atom+xml"/>
<link href="/brand/tokens.css" rel="stylesheet"/>
<link href="/favicon.svg" rel="icon"/>
<script type="application/ld+json">{}</script>
''';

Directory site(Map<String, String?> files) {
  final dir = Directory.systemTemp.createTempSync('blog_built_');
  addTearDown(() => dir.deleteSync(recursive: true));
  final all = <String, String?>{
    'index.html': '<html><head>$_head</head><body></body></html>',
    'sitemap.xml': '',
    'robots.txt': '',
    'feed.xml': '',
    '404.html': '<html></html>',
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

List<String> problems(Map<String, String?> files) => [
  for (final f in checkBuiltSite(site(files), _origin)) f.toString(),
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
        'index.html': '<link href="https://x.example/a.css" rel="stylesheet"/>',
      }).single,
      contains('loads https://x.example/a.css'),
    );
    expect(
      problems({'index.html': '<img src="https://x.example/a.png"/>'}).single,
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
        'index.html': '<link href="https://other.example/" rel="canonical"/>',
      }).single,
      contains('canonical points off the site'),
    );
  });

  test('inline style fails, as an attribute and as an element', () {
    expect(
      problems({'index.html': '<p style="x:y">a</p>'}).single,
      contains('style attribute'),
    );
    expect(
      problems({'index.html': '<style>a{}</style>'}).single,
      contains('<style> element'),
    );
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
}
