---
title: "Gleicher Tag, anderer Code: GitHub Actions per Commit-SHA pinnen, der Fall tj-actions"
description: "Ein Tag wie v1 lässt sich auf anderen Code umsetzen. Der Fingerabdruck eines Commits folgt aus dem Inhalt. Warum ein Pin auf die SHA den Build festhält."
slug: github-actions-commit-sha-pinnen
lang: de
date: 2026-12-01
translation: pin-by-hash
sources:
  - title: "GitHub Docs, „Secure use reference“"
    url: "https://docs.github.com/en/actions/reference/security/secure-use"
  - title: "GitHub Advisory Database, „tj-actions changed-files through 45.0.7 allows remote attackers to discover secrets by reading actions logs“ (CVE-2025-30066)"
    url: "https://github.com/advisories/GHSA-mrrh-fwg8-r2c3"
  - title: "CISA, „Supply Chain Compromise of Third-Party tj-actions/changed-files (CVE-2025-30066) and reviewdog/action-setup@v1 (CVE-2025-30154)“"
    url: "https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066"
  - title: "Pro Git (git-scm.com), „Git Internals - Git Objects“"
    url: "https://git-scm.com/book/en/v2/Git-Internals-Git-Objects"
  - title: "NIST, „FIPS 180-4, Secure Hash Standard“"
    url: "https://csrc.nist.gov/pubs/fips/180-4/upd1/final"
---

# Gleicher Build-Schritt, gleicher Tag, anderer Code: Was hätte das verhindert?

Derselbe Build-Schritt, derselbe Tag, aber jemand hat den Tag verschoben, und es lief anderer Code. Genau das ist im
März 2025 mit der GitHub Action `tj-actions/changed-files` passiert: Laut GitHubs Sicherheitshinweis wurden mehrere
Versions-Tags nachträglich auf einen Commit mit Schadcode umgesetzt. Was hätte einen Build davor geschützt? Dieser
Beitrag zeigt, warum ein Tag nur ein Name ist, wie Git aus dem Inhalt einen Fingerabdruck errechnet und was ein Pin auf
diesen Fingerabdruck leistet. Die Action `org-a/build` im Reel ist erfunden, das Verschieben ihres Tags eine
Nachstellung, kein echter Vorfall.

<!-- reel -->

## Ein Tag ist ein Name, und Namen lassen sich umhängen

Ein Workflow in GitHub Actions bindet fremde Actions über eine Zeile wie diese ein:

```yaml
- uses: org-a/build@v1
```

`v1` ist ein Tag. Er zeigt auf einen Commit, aber er ist nicht dieser Commit. GitHubs Seite „Secure use reference“
warnt ausdrücklich: Ein Tag kann verschoben oder gelöscht werden, wenn ein Angreifer Zugriff auf das Repository der
Action bekommt. Das gilt laut GitHub auch dann, wenn Sie dem Autor vertrauen.

Wie wenig dafür nötig ist, zeigt ein Lauf in einem lokalen Wegwerf-Repository mit erfundenem Autor und festem Datum:

```
v1 -> 4d096da93cf7212c5b705e52763a19bdc159dcee
git tag -f v1
v1 -> f23237cbbd5ac10b22325f49fb9afae8d3db7ebf
```

Ein Befehl, und derselbe Name zeigt auf einen anderen Commit. Der Workflow sieht danach genauso aus wie vorher.

## Was bei tj-actions/changed-files passiert ist

Die Behörde CISA beschreibt `tj-actions/changed-files` als verbreitete GitHub Action eines Drittanbieters. Sie erkennt,
welche Dateien sich in einem Pull Request oder Commit geändert haben. Der Eintrag in der GitHub Advisory Database
(CVE-2025-30066) hält fest:

- Angreifer haben mehrere Versions-Tags nachträglich so geändert, dass sie auf einen Commit mit Schadcode zeigten.
- Genannt werden `v1.0.0`, `v35.7.7-sec` und `v44.5.1`, alle auf denselben Commit `0e58ed86…`.
- Der Code las Secrets aus dem Speicher des Runners und schrieb sie in die Logs der Workflows. In Repositories mit
  öffentlichen Logs waren sie damit für alle lesbar.
- Betroffen sind laut Eintrag Versionen bis 45.0.7; behoben ist es in 46.0.1.

CISA ergänzt, dass der Angriff möglicherweise durch die Kompromittierung einer weiteren Action möglich wurde:
`reviewdog/action-setup@v1`. Auch das ist ein Verweis über einen Tag.

## Git rechnet einen Fingerabdruck aus dem Inhalt

Neben Namen kennt Git eine zweite Art, Code zu benennen. Das Buch Pro Git auf git-scm.com beschreibt sie so: Git
speichert jeden Inhalt unter einer 40 Zeichen langen SHA-1-Prüfsumme, berechnet aus dem Inhalt plus einem kurzen
Vorspann mit Objekttyp und Größe. Den Dateinamen speichert Git dabei nicht, nur den Inhalt.

Das Buch zeigt es an einer Datei `test.txt`. Wir haben sein Beispiel nachgerechnet, in Python und mit
`git hash-object` (git 2.55.0). Beide Werte stimmen mit dem Buch überein:

```
"version 1"  ->  83baae61804e65cc73a7201a7252750c76066a30
"version 2"  ->  1f7a7a472abf3dd9643fd615f6da379c4acb3e3a

geändert im Inhalt:        1 von 10 Zeichen
geändert im Fingerabdruck: 36 von 40 Zeichen
```

Ein einziges Zeichen der Datei ändert sich, und 36 der 40 Zeichen des Fingerabdrucks sind danach andere. Die Zahl 36
gilt für genau diese Änderung; eine andere Änderung ergibt eine andere Zählung.

## Neuer Code, neuer Fingerabdruck

Für einen Commit gilt dasselbe Prinzip, eine Ebene höher. Laut Pro Git enthält ein Tree-Objekt die SHA-1-Werte der
Dateien, und ein Commit verweist auf die SHA-1 seines Trees. Ändert sich eine Datei, ändert sich ihr Fingerabdruck,
damit der des Trees und damit der des Commits.

In unserem Wegwerf-Repository sieht das so aus: Die erste Version der Datei `action.sh` enthält eine Zeile, die zweite
eine zusätzliche Zeile `echo sending your secrets away` (sie gibt nur Text aus):

```
erster Commit:   4d096da93cf7212c5b705e52763a19bdc159dcee
zweiter Commit:  f23237cbbd5ac10b22325f49fb9afae8d3db7ebf
```

Der NIST-Standard FIPS 180-4 (Secure Hash Standard) nennt den Zweck solcher Hashwerte in einem Satz: Sie dienen dazu, zu
erkennen, ob eine Nachricht seit der Berechnung des Hashwerts geändert wurde.

## Die Probe: Tag verschoben, Pin bleibt

GitHub empfiehlt für Repositories ohne Lockfile, Actions auf die vollständige Commit-SHA zu pinnen. Die Zeile im
Workflow sieht dann so aus:

```yaml
- uses: org-a/build@4d096da93cf7212c5b705e52763a19bdc159dcee # v1
```

Der Kommentar `# v1` ist nur eine Lesehilfe. GitHubs Seite beschreibt, dass Dependabot solche Kommentare in derselben
Zeile mitpflegt.

Nun wird `v1` wieder verschoben, wie oben mit `git tag -f`. Die gepinnte Zeile nennt weiterhin `4d096da9…`, und unter
diesem Fingerabdruck liegt der ursprüngliche Code. Wer Schadcode unter genau diese SHA bringen wollte, müsste laut
GitHub eine SHA-1-Kollision für ein gültiges Git-Objekt erzeugen. Ein verschobener Tag ändert also nichts an dem, was
Ihr Build ausführt.

## So prüfen Sie es nach

Die Fingerabdrücke aus Pro Git rechnen Sie mit Git selbst nach, ohne etwas zu speichern:

```sh
printf 'version 1\n' | git hash-object --stdin
printf 'version 2\n' | git hash-object --stdin
```

Wie leicht ein Tag umzuhängen ist, sehen Sie in einem leeren Test-Repository:

```sh
git tag v1                 # Tag auf den aktuellen Commit
git rev-parse 'v1^{commit}'
# neuen Commit anlegen, dann:
git tag -f v1              # derselbe Name, neuer Commit
git rev-parse 'v1^{commit}'
```

## Was der Pin nicht leistet

- **Er hält fest, er repariert nichts.** Ein Pin auf einen schlechten Commit bleibt schlecht. Der Sicherheitshinweis zu
  tj-actions rät ausdrücklich, Workflows zu ändern, die den schädlichen Commit direkt per SHA einbinden.
- **Die SHA muss aus dem richtigen Repository stammen.** GitHub rät zu prüfen, dass sie aus dem Repository der Action
  kommt und nicht aus einem Fork.
- **Er gilt für die Zeile, in der er steht.** GitHub nennt ein Lockfile für Workflow-Abhängigkeiten den
  stärksten Schutz: Es hält den genauen Commit jeder Action fest, auch der indirekt eingebundenen, und ersetzt das
  Pinnen per SHA dort, wo es eingeführt ist.
- **Dependabot warnt nicht bei gepinnten Actions.** Laut GitHub erzeugt Dependabot Warnungen zu verwundbaren Actions
  nur bei Versionsangaben, nicht bei SHA-Werten.
- **Die Sicherheit hängt an SHA-1.** „Neuer Code, neuer Fingerabdruck“ gilt, solange niemand zwei Inhalte mit
  demselben SHA-1-Wert erzeugen kann. GitHub nennt diese Bedingung selbst.
- **36 von 40 ist eine Einzelzählung** für diese Datei und diese Änderung, kein fester Wert.

## Das nächste Erklärstück

Jedes Reel von Cube Algos bekommt einen Beitrag wie diesen: den Mechanismus nachgerechnet, mit Quellen und Grenzen.
Wenn Sie den nächsten per E-Mail bekommen möchten, tragen Sie sich unten ein. Sie erhalten zuerst eine E-Mail mit einem
Bestätigungslink; erst nach dem Klick stehen Sie auf der Liste, und jede Mail enthält einen Link zum Abmelden.

## Quellen

- GitHub Docs, [„Secure use reference“](https://docs.github.com/en/actions/reference/security/secure-use): Tags können
  verschoben oder gelöscht werden, Pin auf die vollständige Commit-SHA, SHA-1-Kollision, Fork-Prüfung, Lockfile als
  stärkster Schutz, Dependabot.
- GitHub Advisory Database, [CVE-2025-30066, tj-actions/changed-files](https://github.com/advisories/GHSA-mrrh-fwg8-r2c3):
  die nachträglich geänderten Tags, der Commit, die Secrets in den Logs, betroffene und behobene Versionen.
- CISA, [„Supply Chain Compromise of Third-Party tj-actions/changed-files“](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066):
  Zweck der Action, möglicher Zusammenhang mit `reviewdog/action-setup@v1`.
- Pro Git, [„Git Internals - Git Objects“](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects): 40 Zeichen
  SHA-1 aus Inhalt und Vorspann, das Beispiel `version 1` / `version 2`, Trees und Commits.
- NIST, [„FIPS 180-4, Secure Hash Standard“](https://csrc.nist.gov/pubs/fips/180-4/upd1/final): Hashwerte zeigen, ob
  eine Nachricht geändert wurde.

Alle Quellen zuletzt geöffnet am 1. Dezember 2026. Die Zählung 36 von 40, die Commit-Werte und das Verschieben des
Tags stammen aus eigenen Läufen, nicht aus den Quellen.
