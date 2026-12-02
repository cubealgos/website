---
title: "Warum ist 0.1 + 0.2 nicht 0.3? Gleitkommazahlen in Python und JavaScript"
description: "Binäre Gleitkommazahlen bauen Brüche aus Halben; darin endet ein Zehntel nie. Darum ergibt 0.1 + 0.2 nicht 0.3, und darum rechnet man Geld in ganzen Cent."
slug: 0-1-plus-0-2-gleitkommazahlen
lang: de
date: 2026-12-01
translation: float
sources:
  - title: "Python-Dokumentation, „Floating-Point Arithmetic: Issues and Limitations“"
    url: "https://docs.python.org/3/tutorial/floatingpoint.html"
  - title: "Python-Dokumentation, „Built-in Types“"
    url: "https://docs.python.org/3/library/stdtypes.html"
  - title: "ethereum.org, „Technical intro to ether“"
    url: "https://ethereum.org/developers/docs/intro-to-ether/"
---

# Wie addiert man Geld, wenn 0.1 + 0.2 nicht 0.3 ergibt?

Python addiert 0,1 und 0,2 und erhält 0,3, dann fünfzehn Nullen und eine Vier: `0.30000000000000004`. JavaScript gibt
dasselbe aus. Wie addiert man also Geldbeträge ohne diese Vier? Dieser Beitrag geht der Vier auf den Grund, in drei
Schritten: ein Drittel auf Papier, ein Zehntel in Halben, der Wert, den der Rechner tatsächlich speichert. Danach folgt
die Lösung aus dem Reel, ganze Cent, und wo sie aufhört. Alle Ausgaben stammen aus einem eigenen Lauf mit Python 3.13.5
und Node.js 22.20.0; die Beträge sind erfunden.

<!-- reel -->

## Kein Fehler in Python

Die Python-Dokumentation ist an dieser Stelle deutlich: Das liegt in der Natur binärer Gleitkommazahlen. Es ist kein
Fehler in Python und auch keiner in Ihrem Code. Dieselbe Art von Ergebnis liefert laut Dokumentation jede Sprache, die
die Gleitkomma-Rechnung der Hardware nutzt, auch wenn manche Sprachen den Unterschied nicht standardmäßig anzeigen. Für JavaScript haben wir es geprüft:

```
python3   >>> 0.1 + 0.2
          0.30000000000000004
node      > 0.1 + 0.2
          0.30000000000000004
```

Um zu sehen, woher die Vier kommt, hilft ein Umweg über das Papier.

## Auf Papier endet ein Drittel nie

Schreiben Sie ein Drittel als Dezimalzahl: 0,3. Besser 0,33. Noch besser 0,333. Die Python-Dokumentation nutzt genau
dieses Beispiel: Wie viele Stellen Sie auch schreiben, das Ergebnis ist nie genau 1/3, nur eine immer bessere Näherung.

Der Grund: Dezimalzahlen setzen sich aus Zehnteln, Hundertsteln und Tausendsteln zusammen. Ein Drittel lässt sich aus
diesen Bausteinen nicht genau zusammensetzen. Es bleibt immer ein Rest.

## Im Rechner endet ein Zehntel nie

Ein Rechner speichert Gleitkommazahlen nicht in Zehnteln, sondern im Zweiersystem. Seine Bausteine sind Halbe, Viertel,
Achtel, Sechzehntel und so weiter. Die Dokumentation zeigt es an einem Beispiel: Die binäre Zahl 0,101 bedeutet
1/2 + 0/4 + 1/8, also denselben Wert wie dezimal 0,625.

Nun das Zehntel. Unser Lauf setzt es aus Halben zusammen, Stelle für Stelle:

```
1/10 im Zweiersystem:  0.000110011001100110011001...

1/10 = 1/16 + 1/32 + 1/256 + 1/512 + 1/4096 + ...
```

Das Muster `0011` wiederholt sich ohne Ende. Die Dokumentation sagt es so: Im Zweiersystem ist 1/10 ein unendlich
periodischer Bruch. Wie ein Drittel in Dezimalzahlen lässt sich ein Zehntel in Halben nicht genau aufschreiben.

## 0,1 wird ein wenig zu groß gespeichert

Irgendwo muss der Rechner abbrechen. Fast alle Plattformen speichern Pythons Gleitkommazahlen laut Dokumentation im
Format IEEE 754 „double precision“ mit 53 Bit Genauigkeit. Für 0,1 ergibt das den Bruch `3602879701896397 / 2**55`.
Ausgeschrieben ist das genau dieser Wert:

```
gespeichert für 0.1:  0.1000000000000000055511151231257827021181583404541015625
gespeichert für 0.2:  0.200000000000000011102230246251565404236316680908203125
```

Beim Runden auf 53 Bit wurde aufgerundet. Die Dokumentation hält fest, dass der gespeicherte Wert deshalb ein wenig
größer ist als 1/10. Bei 0,2 ist es genauso. Python zeigt beim Ausgeben die kürzeste Zahl, die zu diesem Wert gehört,
also `0.1`. Erst eine Rechnung macht den Rest sichtbar.

Addiert man die beiden gespeicherten Werte, landet das Ergebnis auf einem anderen gespeicherten Wert als die Zahl 0,3:

```
0.1 + 0.2 ergibt:  0.3000000000000000444089209850062616169452667236328125
0.3 ist:           0.299999999999999988897769753748434595763683319091796875
```

Für das erste zeigt Python `0.30000000000000004`, für das zweite `0.3`. Darum ergibt `0.1 + 0.2 == 0.3` den Wert
`False`. Die Dokumentation zeigt dasselbe mit dreimal 0,1. In unserem Lauf ergibt zehnmal 0,1 nicht 1, sondern
`0.9999999999999999`.

## Die Probe: in ganzen Cent rechnen

Nun eine einzige Änderung: Statt 0,10 und 0,20 rechnen Sie 10 und 20, also Cent statt Euro-Bruchteile.

```
>>> 10 + 20
30
>>> 10 + 20 == 30
True
```

Ganze Zahlen haben keine Nachkommastellen, also auch keinen Rest wie das Zehntel. Für Python gilt laut Dokumentation
zusätzlich: Ganze Zahlen haben unbegrenzte Genauigkeit. Erst bei der Anzeige wird aus 30 Cent wieder `0.30`.

## Der zweite Fall: Ethereum rechnet in Wei

Dieselbe Idee steckt in Ethereum. Laut ethereum.org ist Wei die kleinste mögliche Menge Ether, und ein Wei entspricht
10^-18 Ether. Jede Transaktion trägt ein Feld für den Wert, und dieser Wert ist in Wei angegeben. Auch Kontostände
werden in Wei geführt.

Unser Lauf rechnet das Beispiel aus dem Reel in Wei nach:

```
0,1 Ether  =  100000000000000000 Wei
0,2 Ether  =  200000000000000000 Wei
Summe      =  300000000000000000 Wei   genau 0,3 Ether
```

Keine Vier, weil nur ganze Zahlen addiert werden.

## So prüfen Sie es nach

```python
from decimal import Decimal

print(0.1 + 0.2)                        # 0.30000000000000004
print(Decimal(0.1))                     # der gespeicherte Wert von 0.1
print(10 + 20)                          # 30, in Cent
print(Decimal("0.1") + Decimal("0.2"))  # 0.3
```

Das Modul `decimal` ist der Weg, den die Python-Dokumentation für Fälle nennt, die exakte Dezimalzahlen brauchen, etwa
in der Buchhaltung. Beachten Sie die Anführungszeichen: `Decimal("0.1")` ist genau ein Zehntel, `Decimal(0.1)` dagegen
übernimmt den schon gerundeten Wert der Gleitkommazahl.

## Was ganze Cent nicht lösen

- **Teilen bleibt Teilen.** 100 Cent auf drei Personen ergeben in Python `divmod(100, 3)`, also `(33, 1)`. Ein Cent
  bleibt übrig, und Ihr Code muss entscheiden, wer ihn bekommt.
- **JavaScript hat eine Grenze für ganze Zahlen.** In unserem Lauf gibt Node.js für `2**53 + 1` den Wert
  `9007199254740992` aus, eine Eins zu wenig; `Number.MAX_SAFE_INTEGER` ist `9007199254740991`. Ein Ether hat 10^18
  Wei und liegt damit weit über dieser Grenze. Python liefert für dieselbe Rechnung `9007199254740993`.
- **Runden bei der Anzeige ist nur Kosmetik.** Die Dokumentation nennt die schön gerundete Ausgabe eine Illusion: Der
  gespeicherte Wert bleibt, wie er ist.
- **„Zu groß“ gilt für 0,1, nicht für jede Zahl.** Der gespeicherte Wert von 0,3 liegt knapp darunter, wie der Codeblock
  oben zeigt.
- **Geprüft haben wir Python und JavaScript.** Die Aussage über andere Sprachen stammt aus der Python-Dokumentation,
  nicht aus unserem Lauf.

## Das nächste Erklärstück

Jedes Reel von Cube Algos bekommt einen Beitrag wie diesen: den Mechanismus nachgerechnet, mit Quellen und Grenzen.
Wenn Sie den nächsten per E-Mail bekommen möchten, tragen Sie sich unten ein. Sie erhalten zuerst eine E-Mail mit einem
Bestätigungslink; erst nach dem Klick stehen Sie auf der Liste, und jede Mail enthält einen Link zum Abmelden.

## Quellen

- Python-Dokumentation, [„Floating-Point Arithmetic: Issues and Limitations“](https://docs.python.org/3/tutorial/floatingpoint.html):
  das Drittel in Dezimalzahlen, binäre Brüche, 1/10 als periodischer Bruch, 53 Bit, `3602879701896397 / 2**55`,
  gespeichert etwas größer als 1/10, kein Fehler in Python, das Modul `decimal`.
- Python-Dokumentation, [„Built-in Types“](https://docs.python.org/3/library/stdtypes.html): ganze Zahlen haben
  unbegrenzte Genauigkeit.
- ethereum.org, [„Technical intro to ether“](https://ethereum.org/developers/docs/intro-to-ether/): Wei als kleinste
  Menge Ether, 10^-18 Ether, Werte und Kontostände in Wei.

Alle Quellen zuletzt geöffnet am 1. Dezember 2026. Alle Ausgaben in den Codeblöcken, die Zerlegung von 1/10 in Halbe,
die Wei-Summe und die JavaScript-Grenze stammen aus eigenen Läufen (Python 3.13.5, Node.js 22.20.0), nicht aus den
Quellen.
