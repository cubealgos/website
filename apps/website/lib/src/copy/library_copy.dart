// SPDX-License-Identifier: Apache-2.0

/// The copy of the library page, EN and DE side by side (all rights
/// reserved). The library is one product shown on nine websites; this page is
/// the one place that lists them, so the fact sheet on Home carries a single
/// entry for it.
library;

import 'package:website/src/copy/home_copy.dart';
import 'package:website/src/outbound.dart';
import 'package:website/src/routes.dart';

/// One website of the library: its name, its address in the page's language
/// and what it is about.
typedef LibrarySite = ({String name, String url, String object});

/// The websites that show the same kind of piece, under one label.
typedef LibraryGroup = ({String label, List<LibrarySite> sites});

/// All copy of the library page in one language.
typedef LibraryCopy = ({
  /// The page's name after the company's in the eyebrow.
  String crumb,
  Headline h1,

  /// What the library holds and how the websites relate to it.
  String lede,

  /// What a membership opens and the language of the pieces. The price is on
  /// the websites: this site names none (`brand_name_test`).
  String terms,
  String sheetTitle,
  List<LibraryGroup> groups,
});

LibrarySite _de(String name, String origin, String object) =>
    (name: name, url: libraryUrl(origin, Lang.de), object: object);

LibrarySite _en(String name, String origin, String object) =>
    (name: name, url: libraryUrl(origin, Lang.en), object: object);

/// The library copy per language.
final Map<Lang, LibraryCopy> libraryCopy = {
  Lang.en: (
    crumb: 'Library',
    h1: (pre: 'One ', mark: 'library', post: ', nine websites.'),
    lede:
        'Spreadsheets, TypeScript code and guides for people who work with '
        'numbers. Each website shows them to a different audience and gives '
        'part of them away.',
    terms: 'One membership opens everything.',
    sheetTitle: 'Websites',
    groups: [
      (
        label: 'Sheets',
        sites: [
          _en(
            'VAT Side Up',
            vatSideUpOrigin,
            'VAT and reserves for the self-employed',
          ),
          _en(
            'Receipt Rows',
            receiptRowsOrigin,
            'Expense sheet that finds receipts entered twice',
          ),
          _en(
            'Traced Sheets',
            tracedSheetsOrigin,
            'Yearly figures, from every total back to the receipt',
          ),
          _en(
            'Runway Sheet',
            runwaySheetOrigin,
            'Cash plan for the next thirteen weeks',
          ),
        ],
      ),
      (
        label: 'Code',
        sites: [
          _en(
            'Money as Code',
            moneyAsCodeOrigin,
            'TypeScript code that calculates exactly with money',
          ),
          _en(
            'Statement Bench',
            statementBenchOrigin,
            'Test files for importing transactions',
          ),
          _en(
            'Scenes from Data',
            scenesFromDataOrigin,
            'Tables that become moving charts',
          ),
        ],
      ),
      (
        label: 'Texts',
        sites: [
          _en(
            'Brief Your Agent',
            briefYourAgentOrigin,
            'Briefs for AI agents that write code',
          ),
          _en(
            'Filings in Plain',
            filingsInPlainOrigin,
            'Guide to the annual reports of US companies',
          ),
        ],
      ),
    ],
  ),
  Lang.de: (
    crumb: 'Bibliothek',
    h1: (pre: 'Eine ', mark: 'Bibliothek', post: ', neun Websites.'),
    lede:
        'Excel-Tabellen, TypeScript-Code und Anleitungen für alle, die mit '
        'Zahlen arbeiten. Jede Website stellt sie für andere Leute vor und '
        'verschenkt einen Teil davon.',
    terms: 'Eine Mitgliedschaft öffnet alles. Die Inhalte sind auf Englisch.',
    sheetTitle: 'Websites',
    groups: [
      (
        label: 'Tabellen',
        sites: [
          _de(
            'VAT Side Up',
            vatSideUpOrigin,
            'Umsatzsteuer und Rücklagen für Selbstständige',
          ),
          _de(
            'Receipt Rows',
            receiptRowsOrigin,
            'Ausgabentabelle, die doppelte Belege findet',
          ),
          _de(
            'Traced Sheets',
            tracedSheetsOrigin,
            'Jahreszahlen, von jeder Summe zurück zum Beleg',
          ),
          _de(
            'Runway Sheet',
            runwaySheetOrigin,
            'Geldplan für die nächsten dreizehn Wochen',
          ),
        ],
      ),
      (
        label: 'Code',
        sites: [
          _de(
            'Money as Code',
            moneyAsCodeOrigin,
            'TypeScript-Code, der mit Geld genau rechnet',
          ),
          _de(
            'Statement Bench',
            statementBenchOrigin,
            'Testdateien für den Import von Umsätzen',
          ),
          _de(
            'Scenes from Data',
            scenesFromDataOrigin,
            'Tabellen, aus denen bewegte Diagramme werden',
          ),
        ],
      ),
      (
        label: 'Texte',
        sites: [
          _de(
            'Brief Your Agent',
            briefYourAgentOrigin,
            'Aufgaben für KI-Agenten, die Code schreiben',
          ),
          _de(
            'Filings in Plain',
            filingsInPlainOrigin,
            'Leitfaden für die Jahresberichte von US-Firmen',
          ),
        ],
      ),
    ],
  ),
};
