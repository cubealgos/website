---
title: "Woher weiß ein Smart Contract, dass Ihr Handy signiert hat? EIP-7951, P-256 und Passkeys auf Ethereum"
description: "Seit Fusaka prüft Ethereum P-256-Signaturen selbst. Der Prüfer bekommt fünf Zahlen und antwortet mit 1 oder gar nicht, Schritt für Schritt erklärt."
slug: eip-7951-p256-signatur-pruefen
lang: de
date: 2026-12-01
translation: phone-signature-check
sources:
  - title: "Ethereum Improvement Proposals, „EIP-7951: Precompile for secp256r1 Curve Support“"
    url: "https://eips.ethereum.org/EIPS/eip-7951"
  - title: "ethereum.org, „Fusaka“"
    url: "https://ethereum.org/en/roadmap/fusaka/"
  - title: "ethereum.org, „Ethereum accounts“"
    url: "https://ethereum.org/en/developers/docs/accounts/"
---

# Woher weiß ein Smart Contract, dass Ihr Handy signiert hat?

Der Sicherheitschip Ihres Handys signiert einen Handelsauftrag, und ein Smart Contract auf Ethereum nimmt ihn an, ohne
Ihr Handy je zu sehen. Woher weiß er, dass die Signatur echt ist? Seit dem Upgrade Fusaka gibt es dafür einen Prüfer,
der in Ethereum selbst eingebaut ist, beschrieben in EIP-7951. Dieser Beitrag zeigt, was in diesen Prüfer hineingeht,
was herauskommt und woran die Prüfung scheitert.

Der Auftrag ist ein Beispiel. Die Zahlen unten stammen aus einem Lauf in Python, bei dem ein Software-Schlüssel den
Handychip vertritt. Ein Handy, ein Contract oder eine Blockchain waren nicht beteiligt.

<!-- reel -->

## Ein Contract sieht nur Zahlen

Ein Smart Contract ist Code im Ethereum-Netz, keine App auf Ihrem Handy. Was das Handy auch tut: Der Contract bekommt
nur die Daten, mit denen er aufgerufen wird, also Bytes. „Mein Handy hat das signiert“ muss deshalb zu etwas werden,
das der Contract nachrechnen kann.

Sicherheitschips signieren mit einer elliptischen Kurve namens secp256r1, auch P-256 genannt. EIP-7951 sagt das
ausdrücklich: Sichere Hardware, Hardware-Sicherheitsmodule und FIDO2/WebAuthn-Authentifikatoren nutzen secp256r1, um
Schlüssel zu speichern und zu signieren. Ethereum selbst verwendet bereits eine andere Kurve, secp256k1. Die
Anwendungen, die das EIP ermöglicht, waren nach seinen Worten bis dahin „currently impossible or prohibitively
expensive“, also unmöglich oder unbezahlbar teuer.

Fusaka hat das geändert. Laut ethereum.org ging das Upgrade am 3. Dezember 2025 live und brachte einen eingebauten
Prüfer für P-256-Signaturen im Stil von Passkeys, fest unter der Adresse 0x100.

## Die Signatur sind zwei Zahlen, der Schlüssel zwei weitere

Wenn der Chip signiert, entsteht eine Signatur aus zwei Zahlen, r und s genannt. Dazu hat der Chip ein Schlüsselpaar.
Der private Schlüssel bleibt im Chip und erzeugt die Signaturen. Der öffentliche Schlüssel ist die Hälfte, die er
herzeigen darf: ein Punkt auf der Kurve, also ebenfalls zwei Zahlen, x und y. Die Seite von ethereum.org zu Konten
beschreibt das für Ethereums eigene Schlüssel so: Aus dem privaten Schlüssel lässt sich der öffentliche ableiten,
umgekehrt nicht.

Signatur und der Schlüssel, der sie erzeugt haben soll, sind also vier Zahlen. Jede passt in 32 Bytes.

## Der Prüfer bekommt fünf Zahlen

Der Prüfer unter 0x100 heißt P256VERIFY. EIP-7951 legt seine Eingabe fest: genau 160 Bytes, gelesen als fünf Werte zu
je 32 Bytes. Der erste ist ein Hash der Nachricht, ein kurzer Fingerabdruck: Ändert sich ein Zeichen der Nachricht,
ändert sich fast der ganze Hash. Die anderen vier sind die zwei Zahlen der Signatur und die zwei des Schlüssels.

So sah die Eingabe in unserem Lauf aus, für die Nachricht `approve order A` und mit SHA-256 als Hash:

```
Bytes   0–31   Hash h   926104cb1a287afe…
Bytes  32–63   r        (Signatur, Teil 1)
Bytes  64–95   s        (Signatur, Teil 2)
Bytes  96–127  x        (öffentlicher Schlüssel, Teil 1)
Bytes 128–159  y        (öffentlicher Schlüssel, Teil 2)
               5 × 32 = 160 Bytes
```

Die Antwort ist kurz. Bei einer gültigen Signatur gibt der Prüfer 32 Bytes zurück, deren letztes Byte eine 1 ist. Bei
einer ungültigen Signatur oder einer Eingabe, die er nicht lesen kann, gibt er gar nichts zurück: null Bytes. Er bricht
nie ab (kein „revert“), und eine gescheiterte Prüfung kostet so viel Gas wie eine erfolgreiche.

In unserem Lauf lieferte die Signatur für `approve order A`, geprüft mit dem Schlüssel, der sie erzeugt hat, das `…01`.

## Ein Buchstabe anders: Die Antwort bleibt leer

Jetzt dieselbe Signatur, derselbe Schlüssel, aber die Nachricht lautet `approve order B`. Der Hash wird neu berechnet:

```
Auftrag A:  926104cb1a287afe469012223c07a45fd5eca7f0fced14625567896d9d842a9b
Auftrag B:  ac02a01d69cb1760b71e9a9257bf16e7e9c54b7ec02364232248b06ceb505af7
```

60 der 64 Zeichen sind anders. Die Signatur gehört zum ersten Hash, nicht zum zweiten, also gibt der Prüfer nichts
zurück. Umgekehrt genauso: Ein zweiter Schlüssel signiert `approve order A` korrekt. Geprüft mit seinem eigenen
öffentlichen Schlüssel ergibt das `…01`, geprüft mit dem des Handys nichts.

Außerdem haben wir tausendmal je ein zufälliges Byte verändert, in der Nachricht oder in einer der beiden Zahlen der
Signatur. Keine der 1.000 veränderten Eingaben bestand. Unser Prüfer, in Python nach den Schritten des EIP
ausgeschrieben, kam bei allen 1.000 zum selben Ergebnis wie die Bibliothek `cryptography`.

## Was der Contract aus einem Ja erfährt

Ein `…01` sagt genau eines: Wer den privaten Schlüssel zu x und y hat, hat diesen Hash signiert. Weiß der Contract
bereits, dass x und y der Schlüssel Ihres Handys sind, und wurde der Hash aus genau diesem Auftrag gebildet, dann heißt
ein Ja: Ihr Handy hat genau diesen Auftrag signiert. Das Handy selbst braucht der Contract dafür nie.

Deshalb will der Prüfer den Schlüssel als Eingabe. EIP-7951 hat sich für Prüfen statt Wiederherstellen des Schlüssels
entschieden. Ethereums älterer Prüfer für die eigene Kurve, ECRECOVER, geht den anderen Weg und gewinnt einen
Schlüssel aus der Signatur zurück. Für P-256 begründet das EIP seine Wahl damit, dass Hardware direkt prüft und Prüfen
bei dieser Kurve effizienter ist.

Der Preis je Prüfung steht im EIP: 6.900 Gas, gegenüber 3.000 für ECRECOVER. Die Autoren schreiben, dass P-256 in
ihren Messungen deutlich langsamer war, und haben die Kosten entsprechend angehoben.

## So rechnen Sie es nach

Der Aufbau der Eingabe passt in wenige Zeilen Python mit dem Paket `cryptography`. Die Funktion `check` liest die fünf
Zahlen aus den 160 Bytes und antwortet wie der Prüfer: 32 Bytes mit einer 1 am Ende, oder nichts.

```python
import hashlib
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, utils
from cryptography.exceptions import InvalidSignature

key = ec.generate_private_key(ec.SECP256R1())  # stands in for the phone's chip
pub = key.public_key()
r, s = utils.decode_dss_signature(key.sign(b"approve order A", ec.ECDSA(hashes.SHA256())))
x, y = pub.public_numbers().x, pub.public_numbers().y

def call(order):  # the 160 bytes for the checker at 0x100
    words = [r, s, x, y]
    return hashlib.sha256(order).digest() + b"".join(w.to_bytes(32, "big") for w in words)

def check(data):  # same answer as the checker: 1 or nothing
    h = data[:32]
    r_, s_, x_, y_ = (int.from_bytes(data[i:i + 32], "big") for i in range(32, 160, 32))
    try:
        q = ec.EllipticCurvePublicNumbers(x_, y_, ec.SECP256R1()).public_key()
        q.verify(utils.encode_dss_signature(r_, s_), h, ec.ECDSA(utils.Prehashed(hashes.SHA256())))
        return (1).to_bytes(32, "big")
    except (InvalidSignature, ValueError):
        return b""

print(len(call(b"approve order A")))           # 160
print(check(call(b"approve order A")).hex())   # 000…001
print(check(call(b"approve order B")).hex())   # empty line
```

Die eigentliche Rechnung auf der Kurve übernimmt hier die Bibliothek. Der Lauf hinter diesem Beitrag hat die Prüfung
zusätzlich aus den Kurvenparametern und Schritten des EIP ausgeschrieben und beide Ergebnisse verglichen.

## Was die Prüfung nicht leistet

- **Sie weiß nicht, wem der Schlüssel gehört.** Der Prüfer beantwortet nur, ob dieser Schlüssel diesen Hash signiert
  hat. Welcher Schlüssel zu welchem Nutzer gehört, muss der Contract vorher festhalten.
- **Sie prüft den Hash, nicht den Auftrag.** Den Text des Auftrags sieht der Prüfer nie. Was der Hash abdeckt und
  welche Hashfunktion ihn bildet, legen der Contract und die signierende Seite fest. SHA-256 ist die Wahl in unserem
  Lauf, keine Vorgabe des EIP.
- **Eine gültige Signatur ist nicht eindeutig.** Laut EIP-7951 ist für P-256-Signaturen nicht vorgeschrieben, dass sie
  „non-malleable“ sind, sich also nicht in eine zweite gültige Form umschreiben lassen. Anwendungen, die das brauchen,
  sollen eigene Prüfungen ergänzen.
- **Der Lauf ist kein Handy.** Ein Software-Schlüssel hat den Chip vertreten, ein Contract oder eine Blockchain war nicht
  beteiligt. Die Antworten oben stammen aus Code, der dem EIP folgt, nicht von einem Ethereum-Knoten.

## Das nächste Erklärstück

Jedes Reel von Cube Algos bekommt einen Beitrag wie diesen: den Mechanismus nachgerechnet, mit Quellen und Grenzen.
Wenn Sie den nächsten per E-Mail bekommen möchten, tragen Sie sich unten ein. Sie erhalten zuerst eine E-Mail mit einem
Bestätigungslink; erst nach dem Klick stehen Sie auf der Liste, und jede Mail enthält einen Link zum Abmelden.

## Quellen

- Ethereum Improvement Proposals, [„EIP-7951: Precompile for secp256r1 Curve Support“](https://eips.ethereum.org/EIPS/eip-7951):
  Adresse 0x100, 160 Bytes Eingabe, die Antwort, 6.900 gegenüber 3.000 Gas, Prüfen statt Wiederherstellen, sichere
  Hardware mit secp256r1, Umformbarkeit.
- ethereum.org, [„Fusaka“](https://ethereum.org/en/roadmap/fusaka/): das Datum, 3. Dezember 2025, und der Prüfer unter
  0x100.
- ethereum.org, [„Ethereum accounts“](https://ethereum.org/en/developers/docs/accounts/): Der öffentliche Schlüssel folgt
  aus dem privaten, nicht umgekehrt.

Alle Quellen zuletzt geöffnet am 1. Dezember 2026. Die Hashes, die 60 von 64 Zeichen, der zweite Schlüssel und die
1.000 veränderten Eingaben stammen aus unserem eigenen Lauf (Python mit der Bibliothek `cryptography`), nicht aus den
Quellen.
