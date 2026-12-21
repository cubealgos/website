// SPDX-License-Identifier: Apache-2.0

@Timeout(Duration(minutes: 5))
library;

// The expected sentences are written as adjacent literals for line length.
// ignore_for_file: no_adjacent_strings_in_list

import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:test/test.dart';
import 'package:website/src/auditor_package.dart';
import 'package:website/src/content/site_content.dart';
import 'package:website/src/icons.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page.dart' show revealPages;
import 'package:website/src/page_meta.dart';
import 'package:website/src/redirects.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/seo.dart';

import 'support/fixtures.dart';

const _buildDir = 'build/jaspr';

String _fileFor(String path) => path.endsWith('/') ? '${path}index.html' : path;

/// The references (`src`, `href`, `action`, `srcset`) of [html] that leave the
/// site's own host, except the `href` of an `<a>` to a URL of [allowed]
/// (default [outboundUrls]; a link is not a request).
List<String> foreignReferences(String html, {Set<String>? allowed}) {
  final links = allowed ?? outboundUrls;
  final tag = RegExp(r'<([a-zA-Z0-9]+)\b([^>]*)>');
  final attr = RegExp(r'''\b(src|href|action|srcset)="([^"]*)"''');
  final host = Uri.parse(siteOrigin).host;
  return [
    for (final t in tag.allMatches(html))
      for (final a in attr.allMatches(t[2]!))
        if ((a[2]!.startsWith('//') || a[2]!.contains('://')) &&
            Uri.parse(a[2]!).host != host &&
            !(t[1] == 'a' && a[1] == 'href' && links.contains(a[2])))
          a[2]!,
  ];
}

void main() {
  final content = shippedContent;
  final routes = routesFor(content);

  setUpAll(() async {
    final result = await Process.run(Platform.resolvedExecutable, [
      'run',
      'tool/build.dart',
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}\n${result.stderr}');
  });

  String read(String path) =>
      File(p.join(_buildDir, _fileFor(path).substring(1))).readAsStringSync();

  test('the build holds the pages of the route table and the retired ones', () {
    final built = [
      for (final f in Directory(_buildDir).listSync(recursive: true))
        if (f is File && f.path.endsWith('.html'))
          '/${p.relative(f.path, from: _buildDir)}',
    ]..sort();
    final expected = [
      for (final r in routes) _fileFor(r.path),
      for (final r in retiredPages) '/${r.file}',
      viewerSrc,
    ]..sort();
    expect(built, expected);
  });

  test('About and Works are gone: no page, no sitemap entry, no link', () {
    expect(Directory('$_buildDir/arbeiten').existsSync(), isFalse);
    expect(Directory('$_buildDir/en/work').existsSync(), isFalse);
    expect(Directory('$_buildDir/img').existsSync(), isFalse);
    final sitemap = File('$_buildDir/sitemap.xml').readAsStringSync();
    for (final gone in ['/ueber/', '/en/about/', '/arbeiten/', '/en/work/']) {
      expect(sitemap, isNot(contains(gone)), reason: gone);
      for (final f in Directory(_buildDir).listSync(recursive: true)) {
        if (f is File && f.path.endsWith('.html')) {
          expect(
            f.readAsStringSync(),
            isNot(contains('href="$gone')),
            reason: '${f.path} links $gone',
          );
        }
      }
    }
  });

  group('the redirects of the retired About URLs', () {
    test('there is one per language, to the home page of that language', () {
      expect([for (final r in redirects) r.path], ['/ueber/', '/en/about/']);
      expect([for (final r in redirects) r.target], ['/', '/en/']);
    });

    for (final r in redirects) {
      test('${r.path}: a refresh, the home page as canonical, noindex', () {
        final html = read(r.path);
        expect(html, contains('<html lang="${r.lang.code}">'));
        expect(
          html,
          contains('<meta http-equiv="refresh" content="0; url=${r.target}"/>'),
        );
        expect(
          html,
          contains('<link href="$siteOrigin${r.target}" rel="canonical"/>'),
        );
        expect(html, contains('<meta name="robots" content="noindex"/>'));
        expect(html, isNot(contains('rel="alternate"')));
        // A link for a browser that does not follow the refresh, and nothing
        // else: no script, no inline style.
        expect(html, contains('<a href="${r.target}">'));
        expect(html, isNot(contains('<script')));
        expect(html, isNot(contains('<style')));
        expect(html, isNot(contains(' style=')));
      });
    }
  });

  group('the old addresses of the Logbuch page (#22)', () {
    test('there is one per language, to the Logbuch page of that language', () {
      expect(
        [for (final r in movedPages) r.path],
        ['/pruefungspaket/', '/en/auditor-package/'],
      );
      expect(
        [for (final r in movedPages) r.target],
        ['/logbuch/', '/en/logbuch/'],
      );
    });

    for (final r in movedPages) {
      test('${r.path}: a refresh, the Logbuch page as canonical, noindex', () {
        final html = read(r.path);
        expect(html, contains('<html lang="${r.lang.code}">'));
        expect(
          html,
          contains('<meta http-equiv="refresh" content="0; url=${r.target}"/>'),
        );
        expect(
          html,
          contains('<link href="$siteOrigin${r.target}" rel="canonical"/>'),
        );
        expect(html, contains('<meta name="robots" content="noindex"/>'));
        expect(html, isNot(contains('rel="alternate"')));
        expect(html, contains('<a href="${r.target}">'));
        expect(html, contains('Logbuch'));
        expect(html, isNot(contains('<script')));
        expect(html, isNot(contains('<style')));
        expect(html, isNot(contains(' style=')));
      });
    }

    test('no page links an old address; the sitemap lists only the new', () {
      final sitemap = File('$_buildDir/sitemap.xml').readAsStringSync();
      for (final r in movedPages) {
        expect(sitemap, isNot(contains('<loc>$siteOrigin${r.path}</loc>')));
        expect(sitemap, contains('<loc>$siteOrigin${r.target}</loc>'));
        for (final f in Directory(_buildDir).listSync(recursive: true)) {
          if (f is File && f.path.endsWith('.html')) {
            expect(
              f.readAsStringSync(),
              isNot(contains('href="${r.path}"')),
              reason: '${f.path} links ${r.path}',
            );
          }
        }
      }
    });
  });

  group('the posts that moved to the blog', () {
    test('their old pages are built, one per language', () {
      expect(
        [for (final r in movedPosts) r.path],
        [
          '/blog/ki-agenten-in-unseren-repositories/',
          '/en/blog/ai-agents-in-our-repositories/',
        ],
      );
      expect(
        [for (final r in movedPosts) r.target],
        [
          'https://blog.cubealgos.de/ki-agenten-in-unseren-repositories/',
          'https://blog.cubealgos.de/en/ai-agents-in-our-repositories/',
        ],
      );
    });

    for (final r in movedPosts) {
      test('${r.path}: a refresh and the canonical at the blog, noindex', () {
        final html = read(r.path);
        expect(html, contains('<html lang="${r.lang.code}">'));
        expect(
          html,
          contains('<meta http-equiv="refresh" content="0; url=${r.target}"/>'),
        );
        expect(html, contains('<link href="${r.target}" rel="canonical"/>'));
        expect(html, contains('<meta name="robots" content="noindex"/>'));
        expect(html, isNot(contains('rel="alternate"')));
        expect(html, contains('<a href="${r.target}">'));
        expect(html, isNot(contains('<script')));
        expect(html, isNot(contains('<style')));
      });
    }

    test('the website lists no post and no blog page any more', () {
      expect(content.hasPosts, isFalse);
      expect(routes.map((r) => r.key), isNot(contains(PageKey.blog)));
      expect(routes.map((r) => r.key), isNot(contains(PageKey.post)));
    });
  });

  test('every page has lang, a unique title, hreflang and canonical', () {
    final titles = <String>{};
    for (final route in routes) {
      final html = read(route.path);
      final lang = route.lang;
      final where = route.path;
      expect(html, contains('<html lang="${lang.code}">'), reason: where);
      final title = RegExp('<title>(.*?)</title>').firstMatch(html)![1]!;
      expect(title, metaFor(route, content).title, reason: where);
      expect(titles.add('${lang.code}:$title'), isTrue, reason: where);
      if (route.key == PageKey.notFound) {
        // noindex, no canonical, no hreflang alternates.
        expect(html, contains('<meta name="robots" content="noindex"/>'));
        expect(html, isNot(contains('rel="canonical"')), reason: where);
        expect(html, isNot(contains('rel="alternate"')), reason: where);
        continue;
      }
      for (final alt in route.alternates(content)) {
        expect(
          html,
          contains(
            '<link hreflang="${alt.code}" '
            'href="$siteOrigin${route.pathIn(alt, content)}" rel="alternate"/>',
          ),
          reason: where,
        );
      }
      expect(
        html,
        contains(
          '<link hreflang="x-default" '
          'href="$siteOrigin${route.pathIn(route.xDefault(content), content)}" '
          'rel="alternate"/>',
        ),
        reason: where,
      );
      expect(
        html,
        contains('<link href="${route.url}" rel="canonical"/>'),
        reason: where,
      );
    }
  });

  test('every indexable page has Open Graph and Twitter tags', () {
    for (final route in routes) {
      final html = read(route.path);
      final lang = route.lang;
      final where = route.path;
      if (route.key == PageKey.notFound) {
        expect(html, isNot(contains('og:image')), reason: where);
        continue;
      }
      final meta = metaFor(route, content);
      for (final tag in [
        '<meta property="og:title" content="${meta.title}"/>',
        '<meta property="og:url" content="${route.url}"/>',
        '<meta property="og:type" content="website"/>',
        '<meta property="og:locale" content="${ogLocale(lang)}"/>',
        '<meta property="og:image" content="${shareImageUrl(lang)}"/>',
        '<meta name="twitter:card" content="summary_large_image"/>',
        '<meta name="twitter:image" content="${shareImageUrl(lang)}"/>',
      ]) {
        expect(html, contains(tag), reason: where);
      }
    }
  });

  test('both home pages carry Organization JSON-LD and no FAQPage', () {
    for (final lang in Lang.values) {
      final html = read(pathFor(PageKey.home, lang));
      final blocks = [
        for (final m in RegExp(
          r'<script type="application/ld\+json">(.*?)</script>',
          dotAll: true,
        ).allMatches(html))
          jsonDecode(m[1]!) as Map<String, dynamic>,
      ];
      expect(blocks.map((b) => b['@type']), ['Organization']);
      expect(blocks.single, organizationJsonLd());
    }
  });

  test('the sitemap carries the alternates and robots.txt points at it', () {
    final xml = File('$_buildDir/sitemap.xml').readAsStringSync();
    expect(xml, sitemapXml(content));
    expect(
      File('$_buildDir/robots.txt').readAsStringSync(),
      contains('Sitemap: https://cubealgos.de/sitemap.xml'),
    );
  });

  test('the built HTML references only same-origin resources', () {
    for (final route in routes) {
      final path = route.path;
      expect(
        foreignReferences(read(path), allowed: content.outboundAllowed),
        isEmpty,
        reason: path,
      );
      // Scripts: only the same-origin loaders (the sting on home, reveal on
      // the content pages) and the JSON-LD data block (Organization) on home.
      final scripts = RegExp('<script[^>]*>').allMatches(read(path));
      expect(scripts.map((m) => m[0]), switch (route.key) {
        PageKey.home => [
          contains('src="/sting.js"'),
          contains('type="application/ld+json"'),
        ],
        _ when revealPages.contains(route.key) => [
          contains('src="/reveal.js"'),
        ],
        // The demo packages and the page's script (auditor_page_test).
        PageKey.auditorPackage => [
          contains('src="$demosScript"'),
          contains('src="$pageScript"'),
        ],
        _ => isEmpty,
      }, reason: path);
    }
  });

  test('every page links the icon set and the manifest; the files exist', () {
    for (final route in routes) {
      final path = route.path;
      final html = read(path);
      for (final href in [faviconSvg, faviconIco, appleTouchIcon]) {
        expect(html, contains('href="$href"'), reason: path);
      }
      expect(html, contains('<link href="$manifestPath" rel="manifest"/>'));
    }
    for (final f in iconFiles) {
      expect(File('$_buildDir$f').existsSync(), isTrue, reason: f);
    }
    final manifest = jsonDecode(
      File('$_buildDir$manifestPath').readAsStringSync(),
    ) as Map<String, dynamic>;
    expect(manifest['name'], 'Cube Algos');
    expect(manifest['theme_color'], '#EDEEF1');
    expect(manifest['background_color'], '#EDEEF1');
    expect((manifest['icons'] as List).length, 4);
  });

  test('a link off the allow list is a foreign reference', () {
    for (final url in [
      'https://github.com/other',
      'https://www.linkedin.com/in/someone',
      'https://www.linkedin.com/company/other/',
      '${linkedinCompanyUrl}about/',
      linkedinCompanyUrl.substring(0, linkedinCompanyUrl.length - 1),
      '$linkedinCompanyUrl?ref=x',
      '$volytUrl?ref=x',
      '${volytUrl}en/',
      // wearenotabank is no longer linked (owner, 2026-12-21).
      'https://github.com/wearenotabank',
      'https://github.com/wearenotabank/viem_dart',
      'https://github.com/cubealgos',
      'https://kevinscheeren.de/',
      'https://github.com/kevinscheeren',
    ]) {
      expect(foreignReferences('<a href="$url">x</a>'), [url]);
    }
    for (final url in outboundUrls) {
      expect(foreignReferences('<a href="$url">x</a>'), isEmpty);
      // Only as the href of a link, never as a request.
      expect(foreignReferences('<img src="$url"/>'), [url]);
      expect(foreignReferences('<link href="$url" rel="stylesheet"/>'), [url]);
    }
  });

  test('the links of posts are allowed as links, and only those', () {
    const url = 'https://example.org/fixture';
    final fixture = fixtureContent();
    expect(
      foreignReferences(
        '<a href="$url">x</a>',
        allowed: fixture.outboundAllowed,
      ),
      isEmpty,
    );
    expect(foreignReferences('<a href="$url">x</a>'), [url]);
    expect(
      foreignReferences('<img src="$url"/>', allowed: fixture.outboundAllowed),
      [url],
    );
    expect(
      foreignReferences(
        '<a href="$url/other">x</a>',
        allowed: fixture.outboundAllowed,
      ),
      ['$url/other'],
    );
  });

  test('no page links the founder, the studio org or anything else', () {
    // The founder's own site and profiles went with About (decision 59); Home
    // links Volyt and the footer LinkedIn, the auditor-package page the
    // source of its viewer. wearenotabank is linked nowhere (owner,
    // 2026-12-21).
    final href = RegExp('<a [^>]*href="(https://[^"]*)"');
    final external = <String>{};
    for (final route in routes) {
      final urls = [
        for (final m in href.allMatches(read(route.path)))
          if (!m[1]!.startsWith(siteOrigin)) m[1]!,
      ];
      for (final u in urls) {
        expect(
          content.outboundAllowed,
          contains(u),
          reason: '${route.path} links $u',
        );
      }
      if (route.key != PageKey.post) external.addAll(urls);
    }
    expect(external, {volytUrl, linkedinCompanyUrl, auditorViewerSourceUrl});
    for (final f in Directory(_buildDir).listSync(recursive: true)) {
      if (f is File && f.path.endsWith('.html')) {
        final html = f.readAsStringSync();
        // Links only: the Datenschutz still names kevinscheeren.de as an
        // example of a linked site.
        // The one link into cubealgos on GitHub is the viewer's source.
        final rest = html.replaceAll('href="$auditorViewerSourceUrl"', '');
        for (final gone in [
          'https://kevinscheeren.de',
          'https://github.com/kevinscheeren',
          'https://www.linkedin.com/in/',
          'https://github.com/cubealgos',
        ]) {
          expect(
            rest,
            isNot(contains('href="$gone')),
            reason: '${f.path}: $gone',
          );
        }
      }
    }
  });

  test('no built text file names the product in development', () {
    // Decision 45: no name, no mark, no section, in no page, script, style
    // sheet, sitemap, JSON-LD block or manifest.
    final name = RegExp('barrierewacht', caseSensitive: false);
    final seen = <String>[];
    for (final f in Directory(_buildDir).listSync(recursive: true)) {
      if (f is! File) continue;
      final rel = p.relative(f.path, from: _buildDir);
      expect(rel, isNot(matches(name)), reason: rel);
      if (!RegExp(r'\.(html|css|js|json|xml|txt|svg|webmanifest)$')
          .hasMatch(rel)) {
        continue;
      }
      seen.add(rel);
      expect(f.readAsStringSync(), isNot(matches(name)), reason: rel);
    }
    expect(seen, isNotEmpty);
  });

  test('no page description names a price', () {
    for (final entry in pageMeta.values) {
      for (final meta in entry.values) {
        expect(
          meta.description,
          isNot(
            matches(
              RegExp(r'€|Festpreis|fixed price|\bab \d', caseSensitive: false),
            ),
          ),
          reason: meta.title,
        );
      }
    }
  });

  group('Impressum', () {
    // The facts, as in the company's facts file (typed here independently of
    // lib/src/legal_facts.dart so a drift in either fails the test).
    const facts = [
      'Cube Algos UG (haftungsbeschränkt)',
      'An der Maar 19',
      '52525 Heinsberg',
      'Kevin Scheeren',
      'Amtsgericht Aachen',
      'HRB 27008',
      'DE363092217',
      '+49 1525 7107984',
    ];
    const mail = '<a href="mailto:hello@cubealgos.de">hello@cubealgos.de</a>';
    const tel = '<a href="tel:+4915257107984">+49 1525 7107984</a>';

    for (final lang in Lang.values) {
      test('${lang.code} page carries every fact and both links', () {
        final html = read(pathFor(PageKey.impressum, lang));
        for (final f in facts) {
          expect(html, contains(f));
        }
        expect(html, contains(mail));
        expect(html, contains(tel));
        // The VAT ID is text, not a link.
        expect(html, isNot(contains('href="DE363092217')));
        expect(RegExp('<h1[^>]*>Impressum</h1>').hasMatch(html), isTrue);
      });
    }

    test('names who is responsible for the content under § 18(2) MStV', () {
      // Typed here independently of lib/src/legal_facts.dart.
      // The name is wrapped in a no-hyphen span: compare the text.
      String text(String path) =>
          read(path)
              .replaceAll(RegExp('<[^>]*>'), '')
              .replaceAll(RegExp(r'\s+'), ' ');
      expect(
        text('/impressum/'),
        contains(
          'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV: '
          'Kevin Scheeren, An der Maar 19, 52525 Heinsberg',
        ),
      );
      expect(
        text('/en/impressum/'),
        contains(
          'Responsible for the content under § 18(2) MStV: '
          'Kevin Scheeren, An der Maar 19, 52525 Heinsberg',
        ),
      );
    });

    test('only the English page says the German text is authoritative', () {
      const line = 'The German version of this page is legally authoritative.';
      expect(read('/en/impressum/'), contains(line));
      expect(read('/impressum/'), isNot(contains(line)));
    });

    test('the German page has § 5 DDG and both liability sections', () {
      final html = read('/impressum/');
      for (final h in [
        'Angaben gemäß § 5 DDG',
        'Haftung für Inhalte',
        'Haftung für Links',
      ]) {
        expect(html, contains('<h2>$h</h2>'));
      }
    });

    test('title and description are as specified; indexable; in sitemap', () {
      const desc = {
        Lang.en:
            'Legal notice under section 5 DDG for Cube Algos UG '
            '(haftungsbeschränkt), operator of cubealgos.de.',
        Lang.de:
            'Angaben gemäß § 5 DDG für die Cube Algos UG (haftungsbeschränkt), '
            'Betreiberin von cubealgos.de.',
      };
      final sitemap = File('$_buildDir/sitemap.xml').readAsStringSync();
      for (final lang in Lang.values) {
        final html = read(pathFor(PageKey.impressum, lang));
        expect(html, contains('<title>Impressum | Cube Algos</title>'));
        expect(html, contains('content="${desc[lang]}"'));
        expect(html, isNot(contains('noindex')));
        expect(sitemap, contains(urlFor(PageKey.impressum, lang)));
      }
    });

    test(
      'every page links the Impressum and the Datenschutz in the footer',
      () {
        for (final route in routes) {
          final footerHtml = read(route.path)
              .substring(read(route.path).indexOf('<footer'));
          for (final key in [PageKey.impressum, PageKey.datenschutz]) {
            expect(
              footerHtml,
              contains('href="${pathFor(key, route.lang)}"'),
              reason: route.path,
            );
          }
        }
      },
    );
  });

  group('Datenschutz', () {
    const mail = '<a href="mailto:hello@cubealgos.de">hello@cubealgos.de</a>';
    const tel = '<a href="tel:+4915257107984">+49 1525 7107984</a>';
    const identical = [
      'Cube Algos UG (haftungsbeschränkt)',
      'An der Maar 19',
      '52525 Heinsberg',
      mail,
      tel,
    ];
    // Plain statements, per language: [text, ...].
    const must = {
      Lang.en: [
        'The German version of this page is legally authoritative.',
        'This website is served from a server in Germany. Cube Algos rents '
            'the server from STRATO AG (Berlin) and operates it itself.',
        'No access logs, no storage of IP addresses',
        'to write no access logs for this website',
        "Visitors' IP addresses are therefore not stored on this server.",
        'It acts for us as a processor',
        'Right to object:',
        '(Art. 77 GDPR)',
        'This website sets no cookies and uses no tracking or analytics.',
        'loads no content from third parties and embeds no external content',
        'The fonts of this website are self-hosted',
        'Your browser makes no request to Google Fonts or to any other '
            'third party for them.',
        'This website contains links to pages of third parties, for example '
            'to kevinscheeren.de, GitHub and LinkedIn (including the '
            'LinkedIn page of Cube Algos). They are plain links: only when you '
            'click one does your browser leave this website '
            'and request the linked page; before that, no data is sent to '
            'these providers. What happens to your data there is governed by '
            'their own privacy notices.',
        'The mailboxes are provided by Proton AG (Switzerland)',
        'LDI NRW',
        'We use no automated decision-making',
        'We have not appointed a data protection officer.',
      ],
      Lang.de: [
        'Den Server mietet Cube Algos bei der STRATO AG (Berlin) und '
            'betreibt ihn selbst.',
        'Keine Zugriffsprotokolle, keine Speicherung von IP-Adressen',
        'keine Zugriffsprotokolle (Access Logs) schreiben',
        'Auf diesem Server werden deshalb keine IP-Adressen der '
            'Besucherinnen und Besucher gespeichert.',
        'Sie ist dabei als Auftragsverarbeiterin für uns tätig',
        'Widerspruchsrecht:',
        '(Art. 77 DSGVO)',
        'Diese Website setzt keine Cookies, verwendet kein Tracking und keine '
            'Analysedienste.',
        'Die Schriftarten dieser Website sind selbst gehostet',
        'Ihr Browser stellt dafür keine Verbindung zu Google Fonts oder '
            'einem anderen Dritten her.',
        'Diese Website enthält Links auf Seiten Dritter, unter anderem auf '
            'kevinscheeren.de, GitHub und LinkedIn (darunter die '
            'LinkedIn-Seite von Cube Algos). Es sind gewöhnliche Links: '
            'Erst wenn Sie einen anklicken, verlässt Ihr Browser '
            'diese Website und ruft die verlinkte Seite auf; vorher werden '
            'keine Daten an diese Anbieter übertragen. Was dort mit Ihren '
            'Daten geschieht, richtet sich nach deren eigenen '
            'Datenschutzhinweisen.',
        'Die Postfächer stellt Proton AG (Schweiz) bereit',
        'LDI NRW',
        'keine automatisierte Entscheidungsfindung',
        'Wir haben keinen Datenschutzbeauftragten bestellt.',
      ],
    };

    for (final lang in Lang.values) {
      test('${lang.code} page states every required point', () {
        final html = read(pathFor(PageKey.datenschutz, lang));
        for (final text in [...identical, ...must[lang]!]) {
          expect(html, contains(text));
        }
        // Providers: STRATO and Proton once each, no others.
        expect('STRATO'.allMatches(html), hasLength(1));
        expect('Proton'.allMatches(html), hasLength(1));
        for (final other in [
          'Hetzner',
          'Cloudflare',
          'Amazon',
          'Microsoft',
          'Google Analytics',
          'Matomo',
          'Plausible',
        ]) {
          expect(html, isNot(contains(other)));
        }
        // The page never mentions accessibility law.
        expect(html, isNot(contains('BFSG')));
        expect(html, isNot(contains('Barrierefreiheitsstärkungsgesetz')));
      });
    }

    test(
      'the sections are numbered consecutively and cross-refer correctly',
      () {
        // Heading text and the sections the Art. 21 paragraph points at, per
        // language: (heading of the section, phrase that cites its number).
        const headings = {
          Lang.en: [
            'Controller',
            'Hosting',
            'No access logs, no storage of IP addresses',
            'No cookies, no tracking, no analytics',
            'Fonts',
            'Links to other websites',
            'Contact by email',
            'No automated decision-making',
            'Data protection officer',
            'Your rights',
          ],
          Lang.de: [
            'Verantwortlicher',
            'Hosting',
            'Keine Zugriffsprotokolle, keine Speicherung von IP-Adressen',
            'Keine Cookies, kein Tracking, keine Analyse',
            'Schriftarten',
            'Links zu anderen Websites',
            'Kontakt per E-Mail',
            'Keine automatisierte Entscheidungsfindung',
            'Datenschutzbeauftragter',
            'Ihre Rechte',
          ],
        };
        const crossRef = {
          Lang.en: '(sections 3 and 7)',
          Lang.de: '(Abschnitte 3 und 7)',
        };
        const updated = {
          Lang.en: '14 October 2026',
          Lang.de: '14. Oktober 2026',
        };
        for (final lang in Lang.values) {
          final html = read(pathFor(PageKey.datenschutz, lang));
          final found = [
            for (final m in RegExp(
              r'<h2[^>]*>(\d+)\. ([^<]*)</h2>',
            ).allMatches(html))
              (int.parse(m[1]!), m[2]!),
          ];
          expect(found, [
            for (var i = 0; i < headings[lang]!.length; i++)
              (i + 1, headings[lang]![i]),
          ], reason: lang.code);
          // The cross-reference names the logs section (3) and the contact
          // section (7), the two that rest on Art. 6(1)(f).
          expect(html, contains(crossRef[lang]));
          expect(html, contains(updated[lang]));
          expect(html, isNot(contains('3 October 2026')));
          expect(html, isNot(contains('3. Oktober 2026')));
        }
      },
    );

    test('the section on links is open-ended, naming the fixed ones', () {
      // The providers of the fixed allow-list, as the section names them. The
      // list is "for example" (unter anderem): the links of a work or a post
      // may lead anywhere without a new sentence here.
      const named = {
        'kevinscheeren.de': 'kevinscheeren.de',
        'github.com': 'GitHub',
        'linkedin.com': 'LinkedIn',
      };
      String registrable(String host) =>
          host.split('.').reversed.take(2).toList().reversed.join('.');
      final hosts = {
        for (final u in [auditorViewerSourceUrl, linkedinCompanyUrl])
          registrable(Uri.parse(u).host),
      };
      // The GitHub link (the source of the viewer) is to a provider the
      // section already names; the open list needs no new
      // sentence (copy section 5, item 11). The text still names
      // kevinscheeren.de as an example, though no page links it any more.
      expect(hosts, {'github.com', 'linkedin.com'});
      expect(named.keys.toSet().containsAll(hosts), isTrue);
      const open = {Lang.en: 'for example to', Lang.de: 'unter anderem auf'};
      const closed = {Lang.en: 'namely', Lang.de: 'namentlich'};
      for (final lang in Lang.values) {
        final html = read(pathFor(PageKey.datenschutz, lang));
        final start = html.indexOf(
          lang == Lang.en
              ? 'Links to other websites'
              : 'Links zu anderen Websites',
        );
        final end = html.indexOf(
          lang == Lang.en ? '7. Contact by email' : '7. Kontakt per E-Mail',
        );
        expect(start, greaterThan(-1));
        expect(end, greaterThan(start));
        final section = html.substring(start, end);
        for (final name in named.values) {
          expect(section, contains(name));
        }
        expect(section, contains(open[lang]));
        expect(section, isNot(contains(closed[lang])));
        // The mechanism sentence stays: a plain link sends nothing before the
        // click.
        expect(
          section,
          contains(
            lang == Lang.en
                ? 'only when you click one does your browser leave this website'
                : 'Erst wenn Sie einen anklicken, verlässt Ihr Browser',
          ),
        );
        // Plain text: the section itself links nothing.
        expect(section, isNot(contains('<a ')));
      }
    });

    test('section 7: both addresses, bases, recipients, processor', () {
      for (final lang in Lang.values) {
        final html = read(pathFor(PageKey.datenschutz, lang));
        final start = html.indexOf(
          lang == Lang.en ? '7. Contact by email' : '7. Kontakt per E-Mail',
        );
        final end = html.indexOf(
          lang == Lang.en
              ? '8. No automated decision-making'
              : '8. Keine automatisierte Entscheidungsfindung',
        );
        final section = html.substring(start, end);
        // Both addresses, as mailto links.
        expect(section, contains('href="mailto:hello@cubealgos.de"'));
        expect(section, contains('href="mailto:security@cubealgos.de"'));
        final en = lang == Lang.en;
        for (final text in [
          // hello@: lit. f as the main case, lit. b for a person who wants a
          // contract with the company.
          if (en) 'Art. 6(1)(f) GDPR' else 'Art. 6 Abs. 1 lit. f DSGVO',
          if (en) 'Art. 6(1)(b) GDPR' else 'Art. 6 Abs. 1 lit. b DSGVO',
          // security@: lit. f, and lit. c for what the CRA requires.
          if (en) 'Art. 6(1)(c) GDPR' else 'Art. 6 Abs. 1 lit. c DSGVO',
          'Cyber Resilience Act',
          // Recipients.
          'CERT-Bund',
          'ENISA',
          // The reporter's identity only with consent.
          if (en) 'only with your consent' else 'nur mit Ihrer Zustimmung',
          // Processor, retention.
          'Proton AG (${en ? 'Switzerland' : 'Schweiz'})',
          if (en) 'retention obligations' else 'Aufbewahrungspflichten',
        ]) {
          expect(section, contains(text), reason: '${lang.code}: $text');
        }
        // lit. f comes first for hello@ (the main case), lit. b after it.
        expect(
          section.indexOf(
            en ? 'Art. 6(1)(f) GDPR' : 'Art. 6 Abs. 1 lit. f DSGVO',
          ),
          lessThan(
            section.indexOf(
              en ? 'Art. 6(1)(b) GDPR' : 'Art. 6 Abs. 1 lit. b DSGVO',
            ),
          ),
        );
      }
    });

    test('only the English page says the German text is authoritative', () {
      expect(read('/datenschutz/'), isNot(contains('legally authoritative')));
    });

    test('title and description are as specified', () {
      const desc = {
        Lang.en:
            'How Cube Algos UG (haftungsbeschränkt) handles personal data on '
            'cubealgos.de: no cookies, no tracking, no access logs.',
        Lang.de:
            'Wie Cube Algos UG (haftungsbeschränkt) auf cubealgos.de mit '
            'personenbezogenen Daten umgeht: keine Cookies, kein Tracking, '
            'keine Zugriffsprotokolle.',
      };
      final sitemap = File('$_buildDir/sitemap.xml').readAsStringSync();
      for (final lang in Lang.values) {
        final html = read(pathFor(PageKey.datenschutz, lang));
        expect(html, contains('<title>Datenschutz | Cube Algos</title>'));
        expect(html, contains('content="${desc[lang]}"'));
        expect(html, isNot(contains('noindex')));
        expect(sitemap, contains(urlFor(PageKey.datenschutz, lang)));
      }
    });

    test('contact details match the Impressum exactly', () {
      for (final lang in Lang.values) {
        final imp = read(pathFor(PageKey.impressum, lang));
        final ds = read(pathFor(PageKey.datenschutz, lang));
        for (final f in identical) {
          expect(imp, contains(f));
          expect(ds, contains(f));
        }
      }
    });

    test('the claims hold for the built site', () {
      // No form, no cookie access, no third-party host (html_check covers the
      // hosts), no storage of any kind (html_check enforces it too).
      for (final f in Directory(_buildDir).listSync(recursive: true)) {
        if (f is! File) continue;
        final name = p.relative(f.path, from: _buildDir);
        if (name.startsWith('fonts/') || name.endsWith('.woff2')) continue;
        if (!RegExp(r'\.(html|js|css)$').hasMatch(name)) continue;
        final text = f.readAsStringSync();
        expect(text, isNot(contains('document.cookie')), reason: name);
        expect(text, isNot(contains('localStorage')), reason: name);
        expect(text, isNot(contains('indexedDB')), reason: name);
        if (name.endsWith('.html')) {
          expect(text, isNot(contains('<form')), reason: name);
        }
        expect(text, isNot(contains('sessionStorage')), reason: name);
        expect(text, isNot(contains('sting-seen')), reason: name);
      }
    });
  });

  test('fonts: only the display face is preloaded, all faces are built', () {
    for (final route in routes) {
      final path = route.path;
      final html = read(path);
      expect(
        RegExp('rel="preload"').allMatches(html),
        hasLength(1),
        reason: path,
      );
      expect(
        html,
        matches(RegExp(r'<link [^>]*href="/fonts/onest-800\.woff2"[^>]*>')),
        reason: path,
      );
      final tag = RegExp('<link [^>]*preload[^>]*>').firstMatch(html)![0]!;
      for (final attr in ['as="font"', 'type="font/woff2"', 'crossorigin']) {
        expect(tag, contains(attr), reason: path);
      }
      expect(html, contains('href="/fonts/fonts.css"'), reason: path);
    }
    final css = File('$_buildDir/fonts/fonts.css').readAsStringSync();
    expect('font-display: swap'.allMatches(css), hasLength(3));
    for (final f in [
      'onest-400.woff2',
      'onest-800.woff2',
      'dm-mono-400.woff2',
    ]) {
      expect(File('$_buildDir/fonts/$f').existsSync(), isTrue, reason: f);
      expect(css, contains('/fonts/$f'));
    }
    expect(
      File('$_buildDir/fonts/licenses/Onest-OFL.txt').existsSync() &&
          File('$_buildDir/fonts/licenses/DMMono-OFL.txt').existsSync(),
      isTrue,
    );
  });

  test('the three font files total under 120 KB', () {
    final total = [
      for (final f in Directory('$_buildDir/fonts').listSync())
        if (f is File && f.path.endsWith('.woff2')) f.lengthSync(),
    ].fold<int>(0, (a, b) => a + b);
    expect(total, lessThan(120 * 1000));
  });

  group('page frame', () {
    // The footer (decision 59): the legal links, the address and LinkedIn in
    // one row and the company line; no tagline, no repeated navigation, no
    // second language switch.
    const frame = {
      Lang.en: (
        linkedin: 'Cube Algos on LinkedIn',
        skip: 'Skip to content',
        nav: ['Contact'],
      ),
      Lang.de: (
        linkedin: 'Cube Algos auf LinkedIn',
        skip: 'Zum Inhalt springen',
        nav: ['Kontakt'],
      ),
    };
    const bottom = '© 2026 Cube Algos UG (haftungsbeschränkt)';
    final anchor = RegExp('<a ([^>]*)>(.*?)</a>');

    for (final route in routes) {
      {
        final lang = route.lang;
        final path = route.path;
        test('$path renders through the shell', () {
          final html = read(path);
          final f = frame[lang]!;
          // Skip link first, then landmarks in order.
          final order = [
            '<a class="skip" href="#main">${f.skip}</a>',
            '<header',
            '<nav',
            '<main ',
            '<footer',
          ].map(html.indexOf).toList();
          expect(order, everyElement(isNonNegative), reason: path);
          expect(html, matches(RegExp('<main [^>]*id="main"')), reason: path);
          expect(order, orderedEquals([...order]..sort()), reason: path);
          // The header navigation: Blog and Contact, in that order.
          final headerHtml = html.substring(
            html.indexOf('<header'),
            html.indexOf('</header>'),
          );
          final navHtml = RegExp(
            '<nav class="primary".*?</nav>',
            dotAll: true,
          ).firstMatch(headerHtml)![0]!;
          expect([for (final m in anchor.allMatches(navHtml)) m[2]], f.nav);
          // Footer: the legal links, the address, LinkedIn, the company line.
          final footerHtml = html.substring(html.indexOf('<footer'));
          expect(footerHtml, isNot(contains('tagline')));
          expect(footerHtml, isNot(contains('Softwarestudio seit')));
          expect(footerHtml, isNot(contains('Software studio since')));
          expect(footerHtml, contains('<p>$bottom</p>'));
          expect(
            footerHtml,
            contains(
              '<a href="mailto:hello@cubealgos.de">hello@cubealgos.de</a>',
            ),
          );
          expect('<nav'.allMatches(footerHtml), hasLength(1));
          expect(footerHtml, isNot(contains('lang-switch')));
          final labels = [for (final m in anchor.allMatches(footerHtml)) m[2]!];
          expect(labels, [
            'Impressum',
            'Datenschutz',
            'hello@cubealgos.de',
            f.linkedin,
          ]);
          // The company page: a plain link to the allow-listed URL.
          expect(
            footerHtml,
            contains(
              '<a rel="noreferrer" href="$linkedinCompanyUrl">'
              '${f.linkedin}</a>',
            ),
          );
          // The language switch is in the header only.
          final switchLinks = [
            for (final m in anchor.allMatches(html))
              if (m[1]!.contains('hreflang=') && (m[2] == 'DE' || m[2] == 'EN'))
                m,
          ];
          expect(switchLinks, hasLength(2), reason: path);
          for (final m in switchLinks) {
            final target = Lang.values.firstWhere(
              (l) => m[2] == l.code.toUpperCase(),
            );
            expect(
              m[1],
              contains('href="${route.switchPath(target, content)}"'),
            );
            expect(m[1], contains('lang="${target.code}"'));
            expect(m[1], contains('hreflang="${target.code}"'));
            expect(
              m[1]!.contains('aria-current="true"'),
              target == lang,
              reason: '$path ${m[2]}',
            );
          }
        });
      }
    }
  });
}
