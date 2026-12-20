// SPDX-License-Identifier: Apache-2.0

/// The auditor-package page copy, EN and DE side by side (all rights
/// reserved). The company in the demo packages is invented. The page links the
/// viewer's source in this public repository and says that the tool that
/// builds the packages is still private.
library;

import 'package:website/src/routes.dart';

/// All copy of the auditor-package page in one language.
typedef AuditorCopy = ({
  String eyebrow,
  String lede,

  /// What the package holds, after the lede.
  String body,

  /// The made-up company and what stays in the browser.
  String note,

  /// The link text of the viewer's source on GitHub, after the note.
  String sourceLink,

  /// After the source link: the package builder is still private.
  String builderNote,
  String demoClean,
  String demoFlawed,
  String ownFile,

  /// The hint under the buttons: a file can also be dropped.
  String dropHint,

  /// The accessible name of the framed viewer.
  String frameTitle,

  /// The note above the viewer; empty where none is needed.
  String viewerNote,
});

/// The copy per language.
const Map<Lang, AuditorCopy> auditorCopy = {
  Lang.en: (
    eyebrow: 'Demo · .auditpkg',
    lede:
        'An auditor package is one file that makes a set of annual accounts '
        'traceable.',
    body:
        'It holds the journal, the vouchers, the documents generated from '
        'them, the executed notebooks and the results of the automatic '
        'checks. Its manifest lists every file with its SHA-256 checksum, so '
        'the viewer can tell whether anything was changed.',
    note:
        'The company in both examples is invented, and so are its names, '
        'figures and addresses. The file is read in this browser only: '
        'nothing is uploaded, and once the page has loaded it sends no further '
        'request.',
    sourceLink: 'The source code of the viewer is on GitHub',
    builderNote: 'The tool that builds the packages is still private.',
    demoClean: 'Open example: clean books',
    demoFlawed: 'Open example: books with errors',
    ownFile: 'Open your own file',
    dropHint: 'Or drop an .auditpkg file onto the page.',
    frameTitle: 'Auditor package viewer',
    viewerNote: 'The viewer itself is in German.',
  ),
  Lang.de: (
    eyebrow: 'Demo · .auditpkg',
    lede:
        'Ein Prüfungspaket ist eine Datei, die einen Jahresabschluss '
        'nachvollziehbar macht.',
    body:
        'Es enthält das Journal, die Belege, die daraus erzeugten Dokumente, '
        'die ausgeführten Notebooks und die Ergebnisse der automatischen '
        'Prüfungen. Sein Manifest nennt jede Datei mit ihrer '
        'SHA-256-Prüfsumme, so erkennt der Viewer, ob etwas verändert wurde.',
    note:
        'Die Firma in beiden Beispielen ist erfunden, ebenso ihre Namen, '
        'Zahlen und Adressen. Die Datei wird nur in diesem Browser gelesen: '
        'Nichts wird hochgeladen, und nach dem Laden stellt die Seite keine '
        'Anfrage mehr.',
    sourceLink: 'Der Quellcode des Viewers liegt auf GitHub',
    builderNote: 'Das Werkzeug, das die Pakete erzeugt, ist noch privat.',
    demoClean: 'Beispiel öffnen: saubere Bücher',
    demoFlawed: 'Beispiel öffnen: Bücher mit Fehlern',
    ownFile: 'Eigene Datei öffnen',
    dropHint: 'Oder ziehen Sie eine .auditpkg-Datei auf die Seite.',
    frameTitle: 'Prüfungspaket-Viewer',
    viewerNote: '',
  ),
};
