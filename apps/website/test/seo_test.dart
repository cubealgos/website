// SPDX-License-Identifier: Apache-2.0

import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';
import 'package:website/src/content/site_content.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page_meta.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/seo.dart';

import '../tool/src/og_images.dart';
import '../tool/src/seo_check.dart';
import 'support/fixtures.dart';

void main() {
  test('the Organization JSON-LD has the required fields', () {
    final org = organizationJsonLd();
    expect(organizationProblems(org), isEmpty);
    expect(org['@type'], 'Organization');
    expect(org['name'], 'Cube Algos UG (haftungsbeschränkt)');
    expect(org['url'], 'https://cubealgos.de/');
    expect(org['email'], 'hello@cubealgos.de');
    expect(org['logo'], 'https://cubealgos.de/brand/logo/mark.svg');
    expect(org['sameAs'], ['https://www.linkedin.com/company/cubealgos/']);
    // The studio describes itself by its field alone, with no product.
    expect(
      org['description'],
      'Cube Algos is a fintech software studio in Heinsberg. We build '
      'software for traditional finance and for finance on the blockchain.',
    );
    // No product is the brand: the products are equal examples on the page.
    expect(org, isNot(contains('brand')));
    expect(
      File('web/brand/logo/mark.svg').existsSync(),
      isTrue,
      reason: 'the logo URL points at a vendored file',
    );
  });

  test('an Organization with a brand is rejected: no product singled out', () {
    final bad = {
      ...organizationJsonLd(),
      'brand': {'@type': 'Brand', 'name': 'Volyt', 'url': volytUrl},
    };
    expect(organizationProblems(bad), ['brand is set']);
    expect(jsonEncode(organizationJsonLd()), isNot(contains('notabank')));
  });

  test('an Organization without name or on another host is rejected', () {
    final bad = {...organizationJsonLd()}
      ..remove('name')
      ..['logo'] = 'https://example.com/l.svg';
    expect(
      organizationProblems(bad),
      containsAll(['missing name', 'logo is not on https://cubealgos.de']),
    );
  });

  test(
    'an Organization sameAs outside the outbound allow-list is rejected',
    () {
      const other = 'https://www.linkedin.com/in/someone';
      final bad = {
        ...organizationJsonLd(),
        'sameAs': [linkedinCompanyUrl, other],
      };
      expect(organizationProblems(bad), [
        'sameAs $other is not on the outbound allow-list',
      ]);
    },
  );

  test('the sitemap lists the shipped pages with alternates and no 404', () {
    final xml = sitemapXml(shippedContent);
    // Home, Contact, the auditor-package page, Impressum and Datenschutz in
    // two languages: no post and no blog index, the posts are on the blog.
    expect('<url>'.allMatches(xml).length, 10);
    expect(xml, isNot(contains('404')));
    // About folded into Home and Works is gone, the Logbuch page moved (#22):
    // their old URLs are redirect pages, no destinations.
    for (final retired in [
      '/blog/',
      '/ueber/',
      '/en/about/',
      '/arbeiten/',
      '/en/work/',
      '/pruefungspaket/',
      '/en/auditor-package/',
    ]) {
      expect(xml, isNot(contains(retired)), reason: retired);
    }
    expect(
      xml,
      contains(
        '<xhtml:link rel="alternate" hreflang="x-default" '
        'href="https://cubealgos.de/"/>',
      ),
    );
    for (final key in [
      PageKey.home,
      PageKey.contact,
      PageKey.impressum,
      PageKey.datenschutz,
    ]) {
      for (final lang in Lang.values) {
        expect(xml, contains('<loc>${urlFor(key, lang)}</loc>'));
      }
    }
  });

  test('the sitemap of a site with several posts lists them all', () {
    final content = fixtureContent();
    final xml = sitemapXml(content);
    // 5 fixed pages x 2, 2 blog indexes, 3 posts.
    expect('<url>'.allMatches(xml).length, 10 + 2 + 3);
    for (final r in routesFor(content)) {
      if (r.key == PageKey.notFound) continue;
      expect(xml, contains('<loc>${r.url}</loc>'));
    }
  });

  test('the share image carries the eyebrow and the H1 of the home page', () {
    for (final lang in Lang.values) {
      final html = imageHtml(lang);
      expect(html, contains(homeCopy[lang]!.eyebrow));
      expect(html, contains(fixedMeta(PageKey.home, lang).h1));
    }
  });

  test('one share image per language, at the shared size', () {
    expect(shareImagePath(Lang.de), '/og/og-de.png');
    expect(shareImagePath(Lang.en), '/og/og-en.png');
    expect(checkImages(), isEmpty);
  });

  test('pngSize reads the header and rejects other bytes', () {
    final bytes = File('web/og/og-en.png').readAsBytesSync();
    expect(pngSize(bytes), (width: 1200, height: 630));
    expect(pngSize([1, 2, 3]), isNull);
  });

  test('the image inputs digest is stable', () {
    expect(inputsDigest(), inputsDigest());
  });
}
