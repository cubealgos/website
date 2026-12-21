// SPDX-License-Identifier: Apache-2.0

/// The contact page copy, EN and DE side by side (the reframe copy section
/// 4.2, brand decisions 56, 58 and 59; all rights reserved). Collaboration
/// in either field, integrations, grants and press; no investor line
/// (regulatory check of 2026-10-14, C-2), no client work, offered or denied.
///
/// The integrations topic is about the studio's open-source projects and
/// names none: the site no longer names wearenotabank (owner, 2026-12-21).
library;

import 'package:website/src/routes.dart';

/// One topic: a bold `lead` and its `text`.
typedef Topic = ({String lead, String text});

/// All copy of the contact page in one language.
typedef ContactCopy = ({
  String h1,
  String lede,
  String note,
  String topicsTitle,

  List<Topic> topics,
  String securityTitle,

  /// The paragraph on vulnerability reports; `[label](mailto:…)` link and
  /// `code` span.
  String security,
});

/// The address vulnerability reports go to.
const securityEmail = 'security@cubealgos.de';

/// The contact copy per language.
const Map<Lang, ContactCopy> contactCopy = {
  Lang.en: (
    h1: 'Write to us.',
    lede: 'Email us about collaboration, integrations, grants or press.',
    note: 'We treat your email as confidential.',
    topicsTitle: 'What to write about',
    topics: [
      (
        lead: 'Collaboration.',
        text:
            'You are building something related, in traditional finance or '
            'in finance on the blockchain, and want to work with us on '
            'something public.',
      ),
      (
        lead: 'Integrations.',
        text:
            'You want to build one of our open-source projects into your '
            'wallet, app or library. Ask usage questions in public, in that '
            "repository's issues, so everyone benefits from the answer.",
      ),
      (
        lead: 'Grants.',
        text:
            'Public grant programmes and grants from foundations or '
            'protocols that fit our work.',
      ),
      (lead: 'Press.', text: 'Questions about Cube Algos and our work.'),
    ],
    securityTitle: 'Report a vulnerability',
    security:
        'Please send vulnerability reports to '
        '[$securityEmail](mailto:$securityEmail). What a report should '
        'include is in the `SECURITY.md` file of each repository. Please '
        'wait for a fix before you disclose anything publicly. We pass on '
        'what you report only as far as a fix or a legally required report '
        'needs it, and your name only with your consent.',
  ),
  Lang.de: (
    h1: 'Schreiben Sie uns.',
    lede:
        'Per E-Mail erreichen Sie uns für Zusammenarbeit, Integrationen, '
        'Förderprogramme und Presse.',
    note: 'Ihre E-Mail behandeln wir vertraulich.',
    topicsTitle: 'Worum es gehen kann',
    topics: [
      (
        lead: 'Zusammenarbeit.',
        text:
            'Sie bauen an etwas Verwandtem, im klassischen Finanzwesen oder '
            'bei Finanzen auf der Blockchain, und möchten mit uns an einer '
            'öffentlichen Arbeit ansetzen.',
      ),
      (
        lead: 'Integrationen.',
        text:
            'Sie möchten eines unserer Open-Source-Projekte in Ihre Wallet, '
            'App oder Bibliothek einbinden. Fragen zur Nutzung stellen Sie am '
            'besten öffentlich, in den Issues des jeweiligen Repositorys: '
            'Dann haben alle etwas von der Antwort.',
      ),
      (
        lead: 'Förderprogramme.',
        text:
            'Öffentliche Förderprogramme und Grants von Stiftungen oder '
            'Protokollen, die zu unseren Arbeiten passen.',
      ),
      (lead: 'Presse.', text: 'Fragen zu Cube Algos und unseren Arbeiten.'),
    ],
    securityTitle: 'Schwachstellen melden',
    security:
        'Hinweise auf Schwachstellen schicken Sie bitte an '
        '[$securityEmail](mailto:$securityEmail). Was eine Meldung enthalten '
        'sollte, steht in der Datei `SECURITY.md` des jeweiligen '
        'Repositorys. Bitte veröffentlichen Sie Ihren Fund erst, wenn es '
        'eine Korrektur gibt. Was Sie melden, geben wir nur weiter, soweit '
        'eine Korrektur oder eine gesetzliche Meldung es verlangt; Ihren '
        'Namen nur mit Ihrer Zustimmung.',
  ),
};

/// The topics of [lang].
List<Topic> contactTopics(Lang lang) => contactCopy[lang]!.topics;
