# RoboLernen – Arbeitsregeln für Claude

Persönliche Lern-App von Caio für Robotik und IT, als PWA unter https://cmm-robotics.github.io/Lern-App/. Technik und Modulformat: `README.md`, `MODULFORMAT.md`. Projektdoku (Ziel, Stand, Entscheidungen, Log) liegt im AI-Workspace unter `studium/studium-lern-app/` (Projekt-ID `studium-lern-app`).

## Git
- Branches legt Claude selbst an und merged selbst (PR, dann Merge nach `main`). GitHub Pages veröffentlicht `main` automatisch.
- Branch-Namen nennen den Bereich der Änderung, z. B. `kommentar-palette`, `mathe-modul`, `pruefung-elektronik`. Nie Thread-Nummern oder generische Namen.
- Nach Änderungen am Gerüst (JS, CSS, HTML) die Version an drei Stellen hochzählen: `CACHE` in `sw.js`, `?v=` an den Dateien in `index.html` und `APP_STAND` in `app.js`. Bei reinen Moduländerungen nicht nötig.
- Vor dem Merge im Handyformat testen (alle betroffenen Ansichten, keine Konsolenfehler).

## Wie Caio lernt (Leitlinien für Inhalte)
1. Visuell und zum Anfassen: je Abschnitt ein Bild, am besten interaktiv (Engine `anschauung.js`).
2. An bekannte Konzepte anknüpfen (Wasser-Bild, Tachonadel, Odometrie, tf2 …) und von Grund auf erklären.
3. Jeder Abschnitt zeigt den Bezug zur Robotik.
4. Befehle als Pfade (Befehlsbaum), Farbe zeigt Zweck und Ebene.
5. Zu jeder Abkürzung, jedem Flag und Befehl: wofür er steht, warum es ihn gibt, wann man ihn braucht.
6. Einhändig bedienbar: Kreismenü statt Tippen, Storylines im simulierten Terminal.
7. Erst Beginner für alle Themen im gleichen Aufbau, dann je Thema anpassen, dann Fortgeschritten und Experte.

## Aufbau, der bleiben soll
- Festes Gerüst mit Engines, Inhalte nur als Daten (`content/<id>/<stufe>.json`, `content/topics.json`).
- Kategorien als Sammelfenster mit „Wofür“-Text, darüber die Box „Aktuell dran“ (`topics.json`: `kategorien`, `aktuell`).
- Kommentar-Palette 💬 überall. Caio exportiert die Kommentare als Markdown, sie sind die Arbeitsliste für Verbesserungen.

- Keine persönlichen Daten ins Repository, solange es öffentlich ist: kein Wochenplan mit Zeiten oder Räumen, keine Termine, keine Kontaktdaten. `content/wochenplan.json` bleibt ein leerer Startwert, der echte Plan lebt nur auf dem Gerät.

## Offen
- Vier Prüfungsmodule 2027 für „Aktuell dran“: Elektronik, Rohstoff- und Energiewirtschaft, Verteilte Systeme, 3D-Computergraphik. Unterlagen und Termine liefert Caio.
- Zugangsschutz: Fremde sollen die App später nicht nutzen können. Bis dahin ist das Repository öffentlich, daher kommen Prüfungsinhalte aus Vorlesungsunterlagen nur als importierte Pakete (`pakete/`, Werkzeug `werkzeuge/modulpaket.py`) und nicht nach `content/`.

## Sprache
Deutsch, kurze klare Sätze. Datum für Caio ausgeschrieben („18. Dezember“).
