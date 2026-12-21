// SPDX-License-Identifier: Apache-2.0

/// The Logbuch page copy, EN and DE side by side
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

  /// What a Logbuch file holds, after the lede.
  String body,

  /// The callout: the company in the examples is made up.
  String fiction,

  /// What stays in the browser.
  String note,

  /// The link text of the viewer's source on GitHub, after the note.
  String sourceLink,

  /// After the source link: the tool that creates the files is still
  /// private.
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
        "Logbuch opens a company's books in the browser: the annual accounts "
        'and everything behind them, in one file.',
    body:
        'A Logbuch file holds the journal, the vouchers, the documents '
        'generated from them, the executed notebooks and the results of the '
        'automatic checks. It lists every file inside with its SHA-256 '
        'checksum, so Logbuch can tell whether anything was changed.',
    fiction:
        'Both examples are made up: the company Kiesel Codewerk Muster UG, '
        'its people, figures and addresses do not exist.',
    note:
        'The file is read in this browser only: nothing is uploaded, nothing '
        'is stored, and once the page has loaded it sends no further request.',
    sourceLink: 'The source code of Logbuch is on GitHub',
    builderNote: 'The tool that creates Logbuch files is still private.',
    demoClean: 'Open example: clean books',
    demoFlawed: 'Open example: books with findings',
    ownFile: 'Open your own file',
    dropHint: 'Or drop a Logbuch file onto the page.',
    frameTitle: 'Logbuch in the browser',
    viewerNote: 'Logbuch itself is in German.',
  ),
  Lang.de: (
    eyebrow: 'Logbuch · Demo',
    lede:
        'Logbuch öffnet die Bücher einer Firma im Browser: den '
        'Jahresabschluss und alles, was dahintersteht, in einer Datei.',
    body:
        'Eine Logbuch-Datei enthält das Journal, die Belege, die daraus '
        'erzeugten Dokumente, die ausgeführten Notebooks und die Ergebnisse '
        'der automatischen Prüfungen. Sie nennt jede enthaltene Datei mit '
        'ihrer SHA-256-Prüfsumme, so erkennt Logbuch, ob etwas verändert '
        'wurde.',
    fiction:
        'Beide Beispiele sind erfunden: Die Kiesel Codewerk Muster UG, ihre '
        'Personen, Zahlen und Adressen gibt es nicht.',
    note:
        'Die Datei wird nur in diesem Browser gelesen: Nichts wird '
        'hochgeladen, nichts gespeichert, und nach dem Laden stellt die Seite '
        'keine Anfrage mehr.',
    sourceLink: 'Der Quellcode von Logbuch liegt auf GitHub',
    builderNote: 'Das Werkzeug, das Logbuch-Dateien erzeugt, ist noch privat.',
    demoClean: 'Beispiel öffnen: saubere Bücher',
    demoFlawed: 'Beispiel öffnen: Bücher mit Befunden',
    ownFile: 'Eigene Datei öffnen',
    dropHint: 'Oder ziehen Sie eine Logbuch-Datei auf die Seite.',
    frameTitle: 'Logbuch im Browser',
    viewerNote: '',
  ),
};
