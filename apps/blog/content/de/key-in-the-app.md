---
title: "Warum hat der API-Key die Obfuscation überlebt? Flutter, Dart und Geheimnisse in einer App"
description: "Ein Key im Dart-Code landet in der App-Datei, und --obfuscate benennt nur Symbole um. Was eine Suche findet und was ein Server ändert."
slug: api-key-flutter-obfuscation
lang: de
date: 2026-12-01
translation: key-in-the-app
sources:
  - title: "Flutter docs, „Obfuscate Dart code“"
    url: "https://docs.flutter.dev/deployment/obfuscate"
  - title: "GNU-Binutils-Dokumentation, „strings“"
    url: "https://sourceware.org/binutils/docs/binutils/strings.html"
---

# Warum hat der API-Key die Obfuscation überlebt?

Eine Entwicklerin hat ihre App obfuskiert, um einen API-Key zu verstecken. Trotzdem kam der Key mit einer einzigen Suche
heraus. Wie kann das sein, wenn der Code doch verschleiert war? Und was hält einen Key wirklich aus der App heraus?
Dieser Beitrag verfolgt den Key vom Quellcode in die fertige Datei, durch Darts Option `--obfuscate` und wieder hinaus.

Die Entwicklerin ist ein Beispiel, kein echter Vorfall. Die Builds sind echt: Sie liefen mit Dart 3.14.0 und
`dart compile exe` auf erfundenen Namen, und alle Ausgaben unten stammen aus diesem Lauf. Es ist ein nativer Dart-Build,
kein Flutter-Build für Android oder iOS; diesen Fall decken die zitierten Flutter-Dokumente ab.

<!-- reel -->

## Ein Key im Code ist ein Key in der Datei

App A ruft Dienst A auf. Dienst A verlangt bei jeder Anfrage einen API-Key, also landet der Key dort, wo er am
bequemsten erreichbar ist: als Konstante im Code.

```dart
const apiKey = 'KEY-A-7Q2M9X4LP8';

class ServiceAClient {
  String authorizationHeader() => 'Bearer $apiKey';
}
```

Beim Release-Build macht der Compiler daraus Maschinencode und Daten. Die Funktion braucht zur Laufzeit den Text
`Bearer KEY-A-7Q2M9X4LP8`, also muss dieser Text irgendwo in der Datei stehen. In unserem Lauf war der normale Build
6.566.008 Bytes groß, und der Key steckte darin.

## Wer die Datei hat, kann ihren Text auflisten

Um ihn zu finden, reicht ein Standardbefehl. `strings` gehört zu den GNU Binutils. Das Handbuch beschreibt, was er tut:
Er gibt für jede Datei die lesbaren Zeichenfolgen aus, die mindestens 4 Zeichen lang sind. Leiten Sie das an `grep`
weiter, und Sie haben eine Suche:

```
$ strings app_plain | grep KEY-A
Bearer KEY-A-7Q2M9X4LP8
```

Kein Decompiler, kein Spezialwerkzeug. Wer die Datei hat, kann das ausführen.

## Obfuscation benennt um, sie versteckt nicht

Also schaltete die Entwicklerin Obfuscation ein. Die Flutter-Dokumentation beschreibt, was dabei passiert: Funktions-
und Klassennamen im kompilierten Dart-Code werden verborgen, indem jedes Symbol durch ein anderes ersetzt wird. Dieselbe
Seite benennt die Grenzen deutlich:

- Geheimnisse in einer App zu speichern, nennt sie „a poor security practice“, also schlechte Sicherheitspraxis.
- Obfuscation verschlüsselt keine Ressourcen und schützt nicht vor Reverse Engineering.
- „It only renames symbols with more obscure names.“ Sie benennt Symbole also nur in unverständlichere Namen um.

Der Lauf zeigt beide Hälften. Die Dokumentation erklärt, wie man eine Obfuscation-Map speichert, eine JSON-Liste aus
alten und neuen Namen. Unsere hält die Umbenennung fest:

```
ServiceAClient       -> Uj
authorizationHeader  -> sG
```

Die Namen haben sich geändert. Der Text, den die Funktion braucht, nicht, denn er ist Daten, kein Name. Dieselbe Suche im
obfuskierten Build:

```
$ strings app_obf | grep KEY-A
Bearer KEY-A-7Q2M9X4LP8
```

Der Key blieb, Buchstabe für Buchstabe. Ein Detail aus dem Lauf lohnt sich: Weder `ServiceAClient` noch
`authorizationHeader` tauchten in der Ausgabe von `strings` als lesbarer Text auf, auch ohne Obfuscation. Die
Umbenennung sieht man also in der Map, nicht in der Suche. Was die Suche findet, ist genau das, was Obfuscation nicht
anfasst.

## Version zwei: Der Key zieht auf einen Server

Die Lösung: den Key gar nicht erst ausliefern. In Version zwei ruft App A den Dienst A nicht mehr selbst auf. Sie fragt
Server A, einen Server, den die Entwicklerin selbst betreibt. Server A hält den Key und ruft Dienst A im Auftrag der App
auf.

```dart
const serverA = 'https://server-a.invalid/quote';

class ServerAClient {
  String requestLine() => 'GET $serverA';
}
```

Derselbe Build-Befehl, dieselbe Suche:

```
$ strings app_v2 | grep KEY-A
(keine Ausgabe)
```

Es kommt nichts heraus, weil es nichts zu finden gibt. Der Key ist nicht besser versteckt; er ist nicht in der Datei.

## Richtig suchen

Eine Falle aus dem Lauf: Wer nur nach dem Wort `KEY` sucht statt nach dem Key selbst, testet nicht sauber. In jedem der
drei Builds lieferte `strings` 87 andere Zeilen mit `KEY`, etwa `ANY PRIVATE KEY`. Keine davon ist der Key von App A, und
sie stehen auch in Version zwei. Suchen Sie nach dem Geheimnis selbst oder nach einem Teil davon, den kein anderer Text
enthält.

## So prüfen Sie es nach

Sie brauchen das Dart SDK und die GNU Binutils. Legen Sie den ersten Codeausschnitt oben in `app.dart` ab, ergänzen Sie
ein `main`, das `authorizationHeader()` aufruft, und bauen Sie zweimal:

```
dart compile exe app.dart -o app_plain
dart compile exe app.dart -o app_obf \
  --extra-gen-snapshot-options=--obfuscate \
  --extra-gen-snapshot-options=--save-obfuscation-map=obf_map.json

strings app_plain | grep KEY-A
strings app_obf   | grep KEY-A
```

Für eine Flutter-App nennt die Dokumentation einen Befehl, mit der Zielplattform als Platzhalter: `flutter build <build-target> --obfuscate
--split-debug-info=/<symbols-directory>`, dazu dieselbe Option `--save-obfuscation-map` für die Map. Wo der Dart-Code in
einem Android- oder iOS-Paket liegt, war nicht Teil dieses Laufs.

## Was die Lösung nicht leistet

- **Server A braucht eine eigene Absicherung.** Der Key ist aus der App, aber den Endpunkt des Servers kann jeder
  aufrufen, der ihn findet. Wer ihn nutzen darf und wie oft, muss dort geprüft werden. Das ist eine Überlegung zum
  Beispiel, keine Aussage aus einer Quelle.
- **Alte Builds behalten den Key.** Version zwei ändert nur neue Builds. Jede Kopie der alten Datei enthält weiter die
  Zeile, die die Suche gefunden hat. Ein ausgelieferter Key sollte deshalb als bekannt gelten.
  Auch das ist eine Überlegung, keine Aussage aus einer Quelle.
- **Obfuscation benennt weiter um.** Laut Dokumentation erschweren die neuen Namen einem Angreifer das Reverse
  Engineering. Der Lauf zeigt die Grenze: Die Namen änderten sich, die Daten im Code nicht.
- **Nicht jedes Ziel wird abgedeckt.** Laut Dokumentation funktioniert Obfuscation nur im Release-Build, und Web-Apps
  unterstützen sie nicht.
- **Das war kein mobiler Build.** Der Lauf hat nativen Dart-Code für Linux kompiliert. Die Warnung für Flutters eigene
  Ziele steht in der Flutter-Dokumentation; der Lauf zeigt den Mechanismus, nicht jede Plattform.

## Das nächste Erklärstück

Jedes Reel von Cube Algos bekommt einen Beitrag wie diesen: den Mechanismus nachgerechnet, mit Quellen und Grenzen.
Wenn Sie den nächsten per E-Mail bekommen möchten, tragen Sie sich unten ein. Sie erhalten zuerst eine E-Mail mit einem
Bestätigungslink; erst nach dem Klick stehen Sie auf der Liste, und jede Mail enthält einen Link zum Abmelden.

## Quellen

- Flutter docs, [„Obfuscate Dart code“](https://docs.flutter.dev/deployment/obfuscate): was Obfuscation umbenennt, die
  Warnung zu Geheimnissen, keine Verschlüsselung von Ressourcen, nur Release-Builds, keine Web-Apps, die Build-Optionen
  und die Obfuscation-Map.
- GNU-Binutils-Dokumentation, [„strings“](https://sourceware.org/binutils/docs/binutils/strings.html): lesbare
  Zeichenfolgen ab 4 Zeichen.

Alle Quellen zuletzt geöffnet am 1. Dezember 2026. Die Builds liefen am 1. Dezember 2026 mit Dart 3.14.0
(`dart compile exe`) und GNU strings 2.44; die Dateigröße, die Einträge der Map und die 87 anderen Zeilen sind eigene
Zählungen aus diesem Lauf, keine Zahlen aus den Quellen.
