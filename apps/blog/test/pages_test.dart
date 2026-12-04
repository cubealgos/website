// SPDX-License-Identifier: Apache-2.0

// Test files group many small cases in one `main`; the literals are the
// expected values.
// ignore_for_file: solid_lints/no_magic_number, solid_lints/avoid_non_null_assertion
// ignore_for_file: solid_lints/avoid_late_keyword, solid_lints/number_of_parameters
// ignore_for_file: solid_lints/function_lines_of_code, solid_lints/cyclomatic_complexity
// ignore_for_file: lines_longer_than_80_chars

import 'package:blog/app.dart';
import 'package:blog/src/content/post_library.dart';
import 'package:blog/src/site_config.dart';
import 'package:jaspr/server.dart' show Jaspr;
import 'package:jaspr_test/server_test.dart';

const int _httpOk = 200;

void main() {
  // `ServerTester` never calls `main.server.dart`'s own initialisation; the
  // default refuses a `.html` request path such as `/404.html`.
  Jaspr.initializeApp();
  final library = PostLibrary.load(contentDirectory);

  const enPost = '/en/eip-7951-p256-signature-check';
  const dePost = '/eip-7951-p256-signatur-pruefen';
  const paths = [
    '/',
    '/en',
    dePost,
    enPost,
    '/en/why-0-1-plus-0-2-is-not-0-3',
    '/0-1-plus-0-2-gleitkommazahlen',
    '/404.html',
    '/en/404.html',
  ];

  for (final path in paths) {
    testServer('$path: structure and the constraints on the output', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final response = await tester.request(path);
      final body = response.body;
      final lang = path.startsWith('/en') ? 'en' : 'de';

      expect(response.statusCode, _httpOk);
      expect(RegExp('<h1[ >]').allMatches(body), hasLength(1));
      expect(body, contains('<html lang="$lang"'));
      expect(body, contains('class="skip" href="#main-content"'));
      expect(body, contains('id="main-content"'));
      expect(body, isNot(contains('<base')));
      // No executable script (the JSON-LD block is data), no inline style,
      // no style attribute.
      final scripts = RegExp('<script([^>]*)>').allMatches(body);
      expect(
        scripts.every(
          (m) => (m.group(1) ?? '').contains('application/ld+json'),
        ),
        isTrue,
      );
      expect(body, isNot(contains('<style')));
      expect(RegExp(r'\sstyle=').hasMatch(body), equals(false));
      // Every resource the page loads is on the site itself.
      for (final m in RegExp(
        r'<(?:link|img|source)[^>]*\s(?:href|src)="([^"]+)"[^>]*>',
      ).allMatches(body)) {
        final tag = m.group(0)!;
        final url = m.group(1)!;
        final loads =
            tag.contains('stylesheet') ||
            tag.contains('icon') ||
            tag.startsWith('<img') ||
            tag.startsWith('<source');
        if (loads) expect(url, contains(RegExp('^/')), reason: tag);
      }
    });
  }

  group('head metadata', () {
    testServer(
      'a post carries canonical, hreflang, x-default, Open Graph, Twitter and JSON-LD',
      (tester) async {
        tester.pumpComponent(App(library: library));
        final body = (await tester.request(enPost)).body;

        expect(body, contains('rel="canonical"'));
        expect(
          body,
          contains(
            '<link href="https://blog.cubealgos.de/en/eip-7951-p256-signature-check/" rel="canonical"/>',
          ),
        );
        expect(
          body,
          contains(
            'hreflang="de" href="https://blog.cubealgos.de/eip-7951-p256-signatur-pruefen/"',
          ),
        );
        expect(body, contains('hreflang="x-default"'));
        expect(body, contains('<meta name="description"'));
        for (final tag in [
          'og:type" content="article',
          'og:title',
          'og:description',
          'og:url',
          'og:image"',
          'twitter:card" content="summary_large_image',
          'twitter:title',
          'twitter:image',
        ]) {
          expect(body, contains(tag), reason: tag);
        }
        // The card is the PNG, with its size and alternative text.
        const png =
            'https://blog.cubealgos.de/og/en/eip-7951-p256-signature-check.png';
        expect(body, contains('property="og:image" content="$png"'));
        expect(body, contains('name="twitter:image" content="$png"'));
        for (final tag in [
          'og:image:type" content="image/png"',
          'og:image:width" content="1200"',
          'og:image:height" content="630"',
          'og:image:alt" content="Share card: ',
          'twitter:image:alt" content="Share card: ',
        ]) {
          expect(body, contains(tag), reason: tag);
        }
        expect(body, isNot(contains('eip-7951-p256-signature-check.svg')));
        expect(body, contains('"@type":"BlogPosting"'));
        expect(body, contains('"@type":"BreadcrumbList"'));
        expect(body, contains('type="application/atom+xml"'));
      },
    );

    testServer('a home page points its Open Graph image at the PNG card', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final body = (await tester.request('/')).body;

      expect(
        body,
        contains(
          'property="og:image" content="https://blog.cubealgos.de/og/de/site.png"',
        ),
      );
      expect(body, contains('og:image:width" content="1200"'));
      expect(body, contains('twitter:image:alt" content="Vorschaubild: '));
      expect(body, contains('"@type":"ImageObject"'));
    });

    testServer('the 404 page is noindex and has no alternates or JSON-LD', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final body = (await tester.request('/404.html')).body;

      expect(body, contains('noindex'));
      expect(RegExp('<link[^>]*hreflang').hasMatch(body), isFalse);
      expect(body, isNot(contains('canonical')));
      expect(body, isNot(contains('ld+json')));
    });
  });

  group('post page', () {
    testServer('band, answer box, both contents lists, next, sources, more', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final body = (await tester.request(enPost)).body;

      expect(body, contains('class="qband"'));
      expect(body, contains('<section class="answer" aria-label="In short">'));
      expect(body, contains('class="toc toc-wide"'));
      expect(body, contains('<details class="toc toc-small">'));
      expect(body, contains('Contents · 9 sections'));
      expect(body, contains('href="#a-contract-only-ever-sees-numbers"'));
      // The posts name no next post and no update.
      expect(body, isNot(contains('<section class="next">')));
      expect(body, isNot(contains('Updated')));
      // The post's own "Sources" section is the only one: the front matter's
      // list is not printed (printFrontMatterSources is off).
      expect(body, contains('<h2 id="sources-2">Sources</h2>'));
      expect(body, isNot(contains('<h2 id="sources">')));
      expect(body, contains('More posts'));
      // The headline is the body's question, the title is the search title.
      expect(
        body,
        contains('<h1>How does a smart contract know your phone signed?</h1>'),
      );
      expect(
        body,
        contains(
          'How does a smart contract know your phone signed? EIP-7951, P-256 and passkeys on Ethereum · Cube Algos',
        ),
      );
      // The link to the other language is on the band.
      expect(
        body,
        contains('hreflang="de" href="/eip-7951-p256-signatur-pruefen/"'),
      );
      // Code is kept one line per span.
      expect(body, contains('<span class="ln">'));
    });

    testServer('the German page uses the German furniture words', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final body = (await tester.request(dePost)).body;

      for (final word in [
        'Kurz gesagt',
        'Inhalt · 9 Abschnitte',
        'Quellen',
        'Weitere Beiträge',
        'Hauptseite',
        'Zum Inhalt springen',
      ]) {
        expect(body, contains(word), reason: word);
      }
      expect(
        body,
        contains('hreflang="en" href="/en/eip-7951-p256-signature-check/"'),
      );
    });
  });

  group('home page', () {
    testServer('shows the newest post as band and box and lists the rest', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final body = (await tester.request('/en')).body;

      expect(body, contains('Blog · 6 posts'));
      expect(body, contains('class="lead-q"'));
      expect(body, contains('<section class="answer" aria-label="In short">'));
      expect(body, contains('class="qlist"'));
      expect(body, contains('Why did the API key survive obfuscation?'));
      expect(body, contains('"@type":"Blog"'));
      expect(body, contains('hreflang="de" href="https://blog.cubealgos.de/"'));
    });
  });

  group('header and footer', () {
    testServer('one row of links; footer slots left empty are omitted', (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final body = (await tester.request('/')).body;

      expect(body, contains('class="head-nav"'));
      expect(body, contains('<span class="host">cubealgos.de</span>'));
      expect(
        body,
        contains('<span class="short" aria-hidden="true">Hauptseite</span>'),
      );
      expect(
        body,
        contains('<span class="short" aria-hidden="true">EN</span>'),
      );
      expect(body, contains('class="foot-bottom"'));
      expect(body, isNot(contains('foot-descriptor')));
      expect(body, isNot(contains('foot-statement')));
      expect(body, isNot(contains('foot-notes')));
      expect(body, contains('href="/feed.xml"'));
    });

    testServer("the footer links the main site's legal pages per language", (
      tester,
    ) async {
      tester.pumpComponent(App(library: library));
      final de = (await tester.request('/')).body;
      final en = (await tester.request('/en')).body;

      expect(de, contains('href="https://cubealgos.de/impressum/"'));
      expect(de, contains('href="https://cubealgos.de/datenschutz/"'));
      expect(en, contains('href="https://cubealgos.de/en/impressum/"'));
      expect(en, contains('href="https://cubealgos.de/en/datenschutz/"'));
      expect(en, contains('href="/en/feed.xml"'));
      expect(en, contains('© Cube Algos UG (haftungsbeschränkt)'));
    });
  });

  testServer('an unknown path renders the 404 of its language', (tester) async {
    tester.pumpComponent(App(library: library));

    expect(notFoundLocaleFor('/en/nope').code, 'en');
    expect(notFoundLocaleFor('/nope').code, 'de');
    expect(notFoundLocaleFor('/english').code, 'de');
  });
}
