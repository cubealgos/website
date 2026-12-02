---
title: "Wenn Claude Code das Deploy-Skript trotz Deny-Regel ausführt: Warum geht nichts live?"
description: "Eine Deny-Regel in Claude Code prüft den Befehlstext, ein voller Pfad rutscht durch. Ein Contract-Deployment braucht trotzdem eine Signatur."
slug: claude-code-deny-regel-deployment-signatur
lang: de
date: 2026-12-01
translation: agent-cannot-sign
sources:
  - title: "Claude Code Docs, „Configure permissions“"
    url: "https://code.claude.com/docs/en/permissions"
  - title: "ethereum.org, „Transactions“"
    url: "https://ethereum.org/en/developers/docs/transactions/"
  - title: "ethereum.org, „Ethereum accounts“"
    url: "https://ethereum.org/en/developers/docs/accounts/"
---

# Wenn Claude Code das Deploy-Skript trotzdem ausführt: Warum geht nichts live?

Angenommen, eine Deny-Regel soll Claude Code daran hindern, das Deploy-Skript auszuführen, und es läuft trotzdem. Warum
geht dann nichts live? Hier treffen zwei Mechanismen aufeinander: wie Claude Code eine Berechtigungsregel mit einem Befehl
abgleicht, und was Ethereum verlangt, bevor ein Smart Contract tatsächlich im Netz steht. Dieser Beitrag geht beide
durch.

Die Entwicklerin, das Skript und seine zwei Aufrufformen sind ein erfundenes Beispiel. Es folgt dem Muster, das die
Dokumentation von Claude Code selbst für `curl`, `rm` und `git push` zeigt.

<!-- reel -->

## Eine Deny-Regel für das Deploy-Skript

Claude Code kann vor einem Befehl anhalten und mit einer Berechtigungsabfrage nachfragen. In den Einstellungen lassen
sich manche dieser Fragen im Voraus beantworten. Die Seite zu Berechtigungen kennt drei Arten von Regeln: allow, ask und
deny. Deny-Regeln hindern Claude Code daran, das genannte Werkzeug zu benutzen. Geprüft wird zuerst deny, dann ask,
dann allow, und der erste Treffer entscheidet.

Durchgesetzt werden die Regeln von Claude Code, nicht vom Modell. Die Dokumentation sagt das ausdrücklich: Anweisungen
im Prompt oder in `CLAUDE.md` beeinflussen, was Claude versucht, ändern aber nichts an diesen Regeln.

Im Beispiel trägt die Entwicklerin also eine Deny-Regel für das Deploy-Skript in die Projekteinstellungen ein, im
Format aus der Dokumentation:

```json
{
  "permissions": {
    "deny": [
      "Bash(./deploy.sh *)"
    ]
  }
}
```

## Die Regel traf nur den kurzen Befehl

Eine Bash-Regel in Claude Code vergleicht Text. Die Dokumentation fasst das in einem Satz: Bash-Regeln gleichen den
ganzen Befehlstext ab, wobei `*` für beliebigen Text steht. Alles vor dem ersten `*` muss genau so dastehen.

Genau das ist im Beispiel passiert:

```
$ ./deploy.sh
  denied by rule

$ /work/app/deploy.sh
  deployment built
  waiting for signature
```

Der erste Befehl beginnt mit `./deploy.sh`, die Regel greift, der Befehl wird abgelehnt. Der zweite startet dieselbe
Datei über ihren vollen Pfad. Sein Text beginnt mit `/work/app/`, also greift die Regel nicht.

Das ist dokumentiertes Verhalten, kein Fehler. Die Seite hat dafür einen eigenen Abschnitt, „What a Bash rule doesn’t
match“. Eine Regel erfasst dasselbe Programm nicht, wenn es in anderer Form aufgerufen wird. Eine Deny- oder Ask-Regel
deckt also die Aufrufform ab, die Claude üblicherweise erzeugt, und ist laut Dokumentation keine Sicherheitsgrenze um
das Programm („isn’t a security boundary around the program“). Die Beispiele der Seite:

- `Bash(curl *)` stoppt `curl https://example.com`, aber nicht `/usr/bin/curl https://example.com` oder
  `sh -c 'curl https://example.com'`.
- `Bash(rm *)` stoppt `rm -rf build/`, aber nicht `/bin/rm -rf build/` oder `bash -c 'rm -rf build/'`.
- `Bash(git push *)` stoppt `git push origin main`, aber nicht `git -C . push origin main`.

Ob die zweite Form dann ohne Rückfrage läuft, entscheiden laut Dokumentation die übrigen Regeln und der
Berechtigungsmodus. Im Beispiel ließen sie den Befehl durch.

## Was die Dokumentation stattdessen anbietet

Für Grenzen, die halten müssen, nennt dieselbe Seite zwei Werkzeuge. Für Grenzen bei Dateisystem und Netzwerk, die nicht
vom Befehlstext abhängen, verweist sie auf Sandboxing. Wer den vollen Befehlstext vor dem Start mit eigener Logik prüfen
will, kann einen PreToolUse-Hook einsetzen. Das Beispiel geht einen dritten Weg, der von keiner Regel abhängt.

## Ein Deployment braucht eine Signatur

Auf Ethereum geht ein Smart Contract über eine Transaktion live. ethereum.org führt „contract deployment transactions“
als eigene Art auf: eine Transaktion ohne „to“-Adresse, bei der das Datenfeld den Code des Contracts enthält.

Jede Transaktion braucht eine Signatur. ethereum.org beschreibt Transaktionen als kryptografisch signierte Anweisungen
von Konten. Die Signatur entsteht, wenn der private Schlüssel des Absenders die Transaktion signiert. Die Seite zu
Konten sagt es ohne Umweg: „You need a private key to sign messages and transactions“, ohne privaten Schlüssel also
keine Signatur.

Im Beispiel kommt das Deploy-Skript deshalb nur so weit, wie es ohne Schlüssel kommt. Das Terminal zeigt
`deployment built`, dann `waiting for signature`. Für den letzten Schritt fehlt dem Skript der Schlüssel.

## Wo der Schlüssel bleibt

Im Beispiel verwahrt eine Person den privaten Schlüssel, nicht auf dem Rechner des Agenten. Das ist die Entscheidung des
Beispiels, und sie ist der Kern der Sache. Der Agent hat das Deployment gebaut, aber senden konnte es nur, wer den
Schlüssel hat.

Warum der Schlüssel woanders liegen sollte und nicht nur hinter einer weiteren Regel, steht auf derselben
Berechtigungsseite. Read-Deny-Regeln für eine Datei gelten für Claudes Dateiwerkzeuge und für Dateibefehle, die Claude
Code erkennt. Sie gelten nicht für einen Befehl, der Dateien liest, ohne sie zu nennen, etwa `grep -r pattern .` aus dem
Verzeichnis, in dem die Datei liegt. Ein Schlüssel in einer Datei auf dem Rechner des Agenten wäre also durch dieselbe
Art von Textabgleich geschützt, an dem das Deploy-Skript vorbeikam. Ein Schlüssel, der nicht auf diesem Rechner liegt,
ist mit keiner Form eines Befehls dort erreichbar. Das folgt aus dem Beispiel, nicht aus der Dokumentation.

Die Seite zu Konten ergänzt, warum das zählt: Ein extern verwaltetes Konto wird von jedem kontrolliert, der die privaten
Schlüssel hat. Ein Contract hat nach dem Deployment keinen eigenen privaten Schlüssel; ihn steuert sein Code.

## Was das nicht heißt

- **Die Regel ist nicht nutzlos.** Sie hat die kurze Form gestoppt, also die Form, die Claude üblicherweise erzeugt. Eine
  Sicherheitsgrenze ist sie nicht, und das behauptet die Dokumentation auch nicht.
- **Das Beispiel ist erfunden.** Das Skript, der Pfad `/work/app/deploy.sh` und die Ausgaben sind eine Illustration nach
  dem `curl`-Muster der Dokumentation, keine aufgezeichnete Sitzung.
- **Eine Signatur ist keine Prüfung des Codes.** Wer den Schlüssel hat, entscheidet, ob das Deployment rausgeht. Ob der
  Contract richtig ist, beantwortet die Signatur nicht.
- **Den Schlüssel woanders zu verwahren, ist eine Entscheidung, keine Regel von Ethereum.** Ethereum verlangt nur eine
  Signatur. Wo der Schlüssel liegt und wer ihn hat, legt fest, wer das Deployment einrichtet.

## Das nächste Erklärstück

Jedes Reel von Cube Algos bekommt einen Beitrag wie diesen: den Mechanismus nachgerechnet, mit Quellen und Grenzen.
Wenn Sie den nächsten per E-Mail bekommen möchten, tragen Sie sich unten ein. Sie erhalten zuerst eine E-Mail mit einem
Bestätigungslink; erst nach dem Klick stehen Sie auf der Liste, und jede Mail enthält einen Link zum Abmelden.

## Quellen

- Claude Code Docs, [„Configure permissions“](https://code.claude.com/docs/en/permissions): deny, ask und allow, Regeln
  durchgesetzt von Claude Code, Bash-Regeln gleichen Befehlstext ab, was eine Bash-Regel nicht erfasst, Sandboxing und
  PreToolUse-Hooks, die Grenzen von Read-Deny-Regeln.
- ethereum.org, [„Transactions“](https://ethereum.org/en/developers/docs/transactions/): Transaktionen sind signiert;
  Transaktionen zum Deployment von Contracts.
- ethereum.org, [„Ethereum accounts“](https://ethereum.org/en/developers/docs/accounts/): Zum Signieren braucht es einen
  privaten Schlüssel; extern verwaltete Konten und Contract-Konten.

Alle Quellen zuletzt geöffnet am 1. Dezember 2026. Die Terminalzeilen in diesem Beitrag sind eine Illustration, keine
Ausgabe eines Laufs.
