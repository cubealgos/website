// SPDX-License-Identifier: Apache-2.0

// The site no longer names wearenotabank (owner, 2026-12-21: "yes drop it from
// there too"). The switch of brand decision 58 (`namesProduct`) and the state
// that named it are gone: Home and Contact, rendered whole in both languages,
// carry neither the name, its library viem_dart, nor a link to its
// organisation, and the allow-list does not hold it. The scan of every built
// file is in `brand_name_test.dart`.
import 'dart:convert';

import 'package:test/test.dart';
import 'package:website/src/copy/contact_copy.dart';
import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/seo.dart';

import 'support/fixtures.dart';
import 'support/render.dart';

final _gone = RegExp('notabank|viem', caseSensitive: false);

void main() {
  test('the allow-list holds no wearenotabank', () {
    expect(outboundUrls.where(_gone.hasMatch), isEmpty);
    expect(outboundUrls, isNot(contains('https://github.com/wearenotabank')));
  });

  for (final lang in Lang.values) {
    test('${lang.code}: the products are Logbuch, Volyt and the library', () {
      expect(homeProducts(lang).map((e) => e.name), [
        'Logbuch',
        'Volyt',
        if (lang == Lang.de) 'Bibliothek' else 'Library',
      ]);
      for (final e in homeProducts(lang)) {
        expect('${e.name} ${e.object} ${e.status}', isNot(matches(_gone)));
      }
    });

    test('${lang.code}: the contact topics name it nowhere', () {
      for (final t in contactTopics(lang)) {
        expect('${t.lead} ${t.text}', isNot(matches(_gone)));
      }
    });

    test(
      '${lang.code}: Home and Contact, whole pages, carry nothing of it',
      () async {
        for (final key in [PageKey.home, PageKey.contact]) {
          final html = await renderHtml(
            PageShell(route: Route(key, lang), content: fixtureContent()),
          );
          expect(html, isNot(matches(_gone)), reason: key.name);
          expect(html, isNot(contains('"@type":"Brand"')), reason: key.name);
        }
      },
    );
  }

  test('the structured data has no brand', () {
    expect(jsonEncode(organizationJsonLd()), isNot(matches(_gone)));
  });
}
