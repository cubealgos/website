// SPDX-License-Identifier: Apache-2.0

import 'package:jaspr/dom.dart';
import 'package:jaspr/server.dart';
import 'package:website/src/auditor_package.dart';
import 'package:website/src/copy/auditor_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/page_meta.dart';
import 'package:website/src/routes.dart';
import 'package:website/src/widgets.dart';

/// The Logbuch page body: a short intro, a callout that the example company is
/// made up, one button per demo package,
/// a file pick (a drop works anywhere on the page) and the vendored viewer in
/// a frame below. `page.js` hands the chosen package to the viewer; without
/// JavaScript the viewer says it needs it.
class AuditorPage extends StatelessComponent {
  /// Creates the page in [lang].
  const new({required this.lang, super.key});

  /// The page's language.
  final Lang lang;

  @override
  Component build(BuildContext context) {
    final c = auditorCopy[lang]!;
    final h1Text = fixedMeta(PageKey.auditorPackage, lang).h1;
    return Component.fragment([
      el('section', classes: 'hero hero--page', [
        el('div', classes: 'wrap ap-intro', [
          p(classes: 'eyebrow', [t(c.eyebrow)]),
          h1(classes: 'hero-h1', [t(h1Text)]),
          p(classes: 'hero-sub', [t(c.lede)]),
          p([t(c.body)]),
          p(classes: 'ap-fiction', [t(c.fiction)]),
          p(classes: 'note', [
            t('${c.note} '),
            a(
              href: auditorViewerSourceUrl,
              attributes: const {'rel': 'noreferrer'},
              [t(c.sourceLink)],
            ),
            t('. ${c.builderNote}'),
          ]),
          el('div', classes: 'actions ap-actions', [
            for (final (i, name) in demoNames.indexed)
              span(classes: 'btn-wrap', [
                button(
                  type: ButtonType.button,
                  classes: 'btn',
                  attributes: {'data-demo': name},
                  [t(i == 0 ? c.demoClean : c.demoFlawed)],
                ),
              ]),
            button(
              type: ButtonType.button,
              classes: 'text-link ap-pick',
              attributes: const {'data-ap-pick': ''},
              [t(c.ownFile)],
            ),
            const input(
              type: InputType.file,
              id: 'ap-file',
              attributes: {
                'accept': '.auditpkg,application/zip',
                'hidden': '',
                'tabindex': '-1',
              },
            ),
          ]),
          p(classes: 'note', [t(c.dropHint)]),
        ]),
      ]),
      el(
        'section',
        classes: 'ap-viewer-sec',
        attrs: {'aria-label': c.frameTitle},
        [
          div(classes: 'wrap', [
            if (c.viewerNote.isNotEmpty) p(classes: 'note', [t(c.viewerNote)]),
            iframe(
              src: viewerSrc,
              id: 'ap-viewer',
              classes: 'ap-frame',
              attributes: {'title': c.frameTitle},
              const [],
            ),
          ]),
        ],
      ),
    ]);
  }
}
