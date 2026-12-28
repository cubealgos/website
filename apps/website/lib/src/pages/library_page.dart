// SPDX-License-Identifier: Apache-2.0

import 'package:jaspr/dom.dart';
import 'package:jaspr/server.dart';
import 'package:website/src/copy/library_copy.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/widgets.dart';

/// The library page body, in the layout of the home page: the statement on
/// one side, the nine websites on the ledger card beside it, grouped by the
/// kind of piece they show.
class LibraryPage extends StatelessComponent {
  /// Creates the library page in [lang].
  const new({required this.lang, super.key});

  /// The page's language.
  final Lang lang;

  @override
  Component build(BuildContext context) {
    final c = libraryCopy[lang]!;
    return el('div', classes: 'wrap gridlines bc-grid', [
      el('div', classes: 'b-text', [
        p(classes: 'eyebrow rise', [
          a([t('Cube Algos')], href: pathFor(PageKey.home, lang)),
          t(' / ${c.crumb}'),
        ]),
        h1(
          classes: 'bc-h1 rise',
          attributes: const {'data-i': '1'},
          [
            t(c.h1.pre),
            span(classes: 'mark $noHyphenClass', [t(c.h1.mark)]),
            t(c.h1.post),
          ],
        ),
        for (final text in [c.lede, c.terms])
          p(
            classes: 'bc-lede rise',
            attributes: const {'data-i': '2'},
            [t(text)],
          ),
      ]),
      el(
        'section',
        classes: 'ledger b-sheet rise',
        attrs: const {'data-i': '2', 'aria-labelledby': 'sheet-label'},
        [
          div(classes: 'ledger-head', [
            h2(id: 'sheet-label', classes: 'ledger-label', [t(c.sheetTitle)]),
          ]),
          dl(classes: 'stack', [
            for (final group in c.groups)
              div([
                dt([t(group.label)]),
                dd([for (final site in group.sites) _site(site)]),
              ]),
          ]),
        ],
      ),
    ]);
  }

  Component _site(LibrarySite site) => div(classes: 'b-sheet-product', [
    span([
      a(
        [t(site.name), const ExternalMark()],
        href: site.url,
        attributes: const {'rel': 'noreferrer'},
      ),
    ]),
    p(classes: 'b-sheet-object', [t(site.object)]),
  ]);
}
