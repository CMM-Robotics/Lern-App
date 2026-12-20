# RoboLernen

Persönliche Lern-App für Robotik und IT: Leitfaden, Lernkarten, Quiz, Spickliste, Befehlsbaum und Terminal-Training.
Läuft als installierbare Web-App (PWA), offline, ohne App Store. Der Lernfortschritt bleibt auf dem Gerät.

**App öffnen:** https://cmm-robotics.github.io/Lern-App/
Auf dem Android-Handy in Chrome öffnen, Menü ⋮ → „Zum Startbildschirm hinzufügen“ bzw. „App installieren“.

## Aufbau: festes Gerüst, Module als Daten

| Teil | Ort | Ändert sich |
|---|---|---|
| Gerüst und Engines (Ansichten, Wiederholung, Befehlsbaum, Terminal-Simulator, interaktive Bilder) | `index.html`, `app.js`, `baum.js`, `term.js`, `anschauung.js`, `kommentare.js`, `markieren.js`, `hilfreich.js`, `style.css`, `sw.js` | selten |
| Modulliste, Kategorien, „Aktuell dran“ | `content/topics.json` | bei jedem neuen Modul |
| Eingebaute Module | `content/<id>/<stufe>.json`, optional `tree.json` | laufend |
| Terminal-Storylines | `content/terminal/szenarien.json` | laufend |
| Wochenplan, Startwert | `content/wochenplan.json` | selten (danach auf dem Gerät) |
| Importierbare Modulpakete | `pakete/<id>.json` | bei Bedarf |

Es gibt zwei Wege, Module in die App zu bringen:

1. **Eingebaut (Standard):** Ordner `content/<id>/` anlegen, Eintrag in `content/topics.json`, committen und pushen. GitHub Pages veröffentlicht automatisch, die App holt neue Module beim nächsten Öffnen mit Internet und speichert sie für offline. Nichts muss aufs Handy kopiert werden.
2. **Importiert:** Ein Modulpaket (eine JSON-Datei) in der App unter „Module verwalten“ per Link oder Datei laden. Gut für Module, die nicht ins öffentliche Repository sollen, oder zum Ausprobieren. Liegt nur auf dem Gerät, lässt sich dort aktualisieren und entfernen.

Details zum Format: [MODULFORMAT.md](MODULFORMAT.md).

## Neues Modul in 4 Schritten

1. `vorlage/beispiel-pruefung/` kopieren nach `content/<neue-id>/` (oder nach `vorlage/<neue-id>/` für ein Importpaket).
2. `beginner.json` füllen.
3. Eingebaut: Eintrag in `content/topics.json` ergänzen. Importpaket: `python3 werkzeuge/modulpaket.py vorlage/<neue-id>` erzeugt `pakete/<neue-id>.json`.
4. Committen und pushen.

Nach Änderungen am Gerüst (JS, CSS, HTML) in `sw.js` die Zahl in `CACHE` hochzählen, damit Handys die neue Version laden. Für reine Moduländerungen ist das nicht nötig.

## Markieren ⭐

Oben rechts an jeder Lernkarte, Quizfrage, jedem Spicklisten-Eintrag, Leitfaden-Abschnitt und im Fenster einer Formel oder eines Glossar-Begriffs sitzt ein ☆. Antippen erhöht die Stufe: ★ wichtig, ★★ sehr wichtig, ★★★ Kern / Prüfung, danach wieder ☆. Lange drücken öffnet die Palette. Unten rechts über 💬 öffnet ⭐ dieselbe Palette für die Stelle in der Bildschirmmitte oder für ausgewählten Text (lange drücken, Text markieren, dann ⭐): Stufe, Zweck (Übungsdeck, Zusammenfassung, öfter in der Runde, fürs Glossar ausarbeiten), Notiz und Sammlung.

Wirkung: In jeder Runde ist ein einstellbarer Anteil Markiertes (Start 30 %), und nach einer richtigen Antwort kommt Markiertes früher wieder (★ 70 %, ★★ 50 %, ★★★ 35 % des üblichen Abstands). Abschnitte, Textstellen, Formeln und Begriffe kommen als Merk-Karten. Unter „⭐ Markiert“ (Startseite) gibt es Liste, Zusammenfassung mit Markdown-Export und ein eigenes Übungsdeck, jeweils filterbar nach Modul, Stufe, Sammlung und Zweck. Markierungen liegen in `localStorage` (`robolernen.markierungen.v1`) und kommen mit in die Sicherung unter „Fortschritt“.

## Wochenplan 🗓️

Startseite → „🗓️ Wochenplan“ (`#/woche`, Engine `wochenplan.js`). Der frühere Wochenplaner als Teil der App: Raster Mo bis So mit Zeitlinie, Liste je Tag, Stunden je Kategorie, Affirmation des Tages. Block antippen öffnet das Bearbeiten-Fenster (Zeit, Tage, Kategorie, Raum, Notiz, Duplizieren, Löschen). Lange drücken und ziehen verschiebt einen Block auf einen anderen Tag oder eine andere Zeit (15-Minuten-Raster); bei Blöcken mit mehreren Tagen nur den gezogenen Tag. Freie Stelle antippen legt einen neuen Block an.

Startwert ist `content/wochenplan.json` (Export des Wochenplaners, Format `version: 1`). Die Datei ist absichtlich leer: Das Repository ist öffentlich, der echte Plan mit Zeiten und Räumen gehört nicht hinein. Er lebt nur auf dem Gerät und kommt per Import oder Sicherung dorthin. Danach gilt die Fassung auf dem Gerät (`localStorage` `robolernen.wochenplan.v1`), sie kommt mit in die Sicherung unter „Fortschritt“. Import und Export unter „⚙️ Einstellungen“ im selben Format wie `Wochenplaner.html`.

## Quest-Karte 🗺️ (Entwurf)

Startseite → „🗺️ Quest-Karte“ (`#/quest`, Engine `quest.js`, Daten `content/quest.json`). Zeigt die Labor-Experimente als Weg auf einer Karte, zuerst für Kräfte Stufe 1. Ein im Labor aufgelöstes Experiment gilt als abgeschlossen und schaltet das nächste frei. Offene, noch nicht abgeschlossene Knoten sind die Lernfront (blau, pulsierend). Gesperrte Knoten öffnen ein Fenster mit „Zuerst: …“ und „Trotzdem öffnen“. Lage der Knoten und Voraussetzungen stehen in `quest.json` und lassen sich dort anpassen. Das Labor bleibt unverändert, die Karte liest nur dessen Fortschritt.

## Hardware-Raum 🧠 (Entwurf)

Startseite → „🧠 Hardware-Raum“ (`#/hw`, Engine `hardware-raum.js`, Daten `content/rechner.json`). Rechneraufbau als Schemata zum Aufklappen: Roboter-Rechner → CPU → Kern → ALU → Addierer → Gatter → Transistor. Jedes Bauteil ist antippbar und öffnet ein Fachblatt (Was, Warum, So arbeitet es, Kennzahlen, Fachbegriffe und Zeichen, Software-Bezug, Robotik, Zusammenhänge, passende Lernmodule). ⤵ heißt: Das Bauteil lässt sich aufklappen. Dazu Querschnitte: Speicherhierarchie als Pyramide, CPU-Varianten im Vergleich, Thread, Befehlszyklus, Befehlssatz, sowie zwei Wege (`#/hw/weg/<id>`) vom Transistor zum ROS-2-Knoten und von einer Python-Zeile bis zum Addierer. Gelesene Fachblätter merkt sich die App (`store.hw`). Neue Bauteile: Eintrag in `teile`, Lage im Raster über `schema.kinder` des Elternteils.

## Kommentare zur App

Unten rechts ist immer 💬: Damit hält man an jeder Stelle eine Anregung, ein Lob, eine Kritik oder einen Fehler fest, auf Wunsch mit angetippter Stelle. Unter „Meine Kommentare zur App“ (Startseite, Mehr) lassen sie sich als Markdown oder JSON speichern, teilen oder kopieren und als erledigt abhaken. Die Datei kommt nach `S:\AI_Workspace\_eingang\` und ist Grundlage für die nächsten Verbesserungen.

## Lokal ausprobieren

```
python3 -m http.server 8000
```
dann http://localhost:8000 öffnen.

## Hinweis

Das Repository ist öffentlich, also auch alle eingebauten Module. Private Inhalte als Modulpaket per Datei importieren.
