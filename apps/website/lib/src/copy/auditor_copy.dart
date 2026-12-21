// SPDX-License-Identifier: Apache-2.0

/// The Logbuch page copy (the auditor-package viewer), EN and DE side by side
/// (all rights reserved). The company in the demo packages is invented, and
/// the page says so in a callout of its own. The page links Logbuch's source
/// in this public repository and says that the tool that builds the packages
/// is still private. Logbuch's own address is not set up yet: no link to it.
library;

import 'package:website/src/routes.dart';

/// All copy of the auditor-package page in one language.
typedef AuditorCopy = ({
  String eyebrow,
  String lede,

  /// What the package holds, after the lede.
  String body,

  /// The callout: the company in the examples is made up.
  String fiction,

  /// What stays in the browser.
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
    eyebrow: 'Logbuch · Demo',
    lede:
        'Logbuch opens auditor packages: one file each that makes a set of '
        'annual accounts traceable.',
    body:
        'A package holds the journal, the vouchers, the documents generated '
        'from them, the executed notebooks and the results of the automatic '
        'checks. Its manifest lists every file with its SHA-256 checksum, so '
        'Logbuch can tell whether anything was changed.',
    fiction:
        'Both examples are made up: the company Kiesel Codewerk Muster UG, '
        'its people, figures and addresses do not exist.',
    note:
        'The file is read in this browser only: nothing is uploaded, nothing '
        'is stored, and once the page has loaded it sends no further request.',
    sourceLink: 'The source code of Logbuch is on GitHub',
    builderNote: 'The tool that builds the packages is still private.',
    demoClean: 'Open example: clean books',
    demoFlawed: 'Open example: books with findings',
    ownFile: 'Open your own file',
    dropHint: 'Or drop an .auditpkg file onto the page.',
    frameTitle: 'Logbuch, the auditor package viewer',
    viewerNote: 'Logbuch itself is in German.',
  ),
  Lang.de: (
    eyebrow: 'Logbuch · Demo',
    lede:
        'Logbuch öffnet Prüfungspakete: jeweils eine Datei, die einen '
        'Jahresabschluss nachvollziehbar macht.',
    body:
        'Ein Paket enthält das Journal, die Belege, die daraus erzeugten '
        'Dokumente, die ausgeführten Notebooks und die Ergebnisse der '
        'automatischen Prüfungen. Sein Manifest nennt jede Datei mit ihrer '
        'SHA-256-Prüfsumme, so erkennt Logbuch, ob etwas verändert wurde.',
    fiction:
        'Beide Beispiele sind erfunden: Die Kiesel Codewerk Muster UG, ihre '
        'Personen, Zahlen und Adressen gibt es nicht.',
    note:
        'Die Datei wird nur in diesem Browser gelesen: Nichts wird '
        'hochgeladen, nichts gespeichert, und nach dem Laden stellt die Seite '
        'keine Anfrage mehr.',
    sourceLink: 'Der Quellcode von Logbuch liegt auf GitHub',
    builderNote: 'Das Werkzeug, das die Pakete erzeugt, ist noch privat.',
    demoClean: 'Beispiel öffnen: saubere Bücher',
    demoFlawed: 'Beispiel öffnen: Bücher mit Befunden',
    ownFile: 'Eigene Datei öffnen',
    dropHint: 'Oder ziehen Sie eine .auditpkg-Datei auf die Seite.',
    frameTitle: 'Logbuch, der Prüfungspaket-Viewer',
    viewerNote: '',
  ),
};
