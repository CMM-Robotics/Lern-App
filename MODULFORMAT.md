# Modulformat

## Moduleintrag (`content/topics.json` bzw. `modul.json`)

```json
{ "id": "git", "title": "Git", "icon": "🌿", "group": "Software", "prio": 2, "baum": true,
  "levels": { "beginner": "fertig", "fortgeschritten": "geplant", "experte": "geplant" } }
```

- `id`: Kleinbuchstaben, Ziffern, Bindestriche. Gleich dem Ordnernamen. Nie ändern, der Lernfortschritt hängt daran.
- `levels`: `fertig` = Datei `<stufe>.json` existiert und ist sichtbar, `geplant` = Kachel „bald“.
- `baum: true`: Modul hat `tree.json`, damit stehen Befehlsbaum, „Befehle bauen“ und das Terminal zur Verfügung.
- `kategorie`: Lernbereich (Sammelfenster) auf der Startseite, eine `id` aus `kategorien` in `content/topics.json` (`grundlagen`, `software`, `systeme`, `hardware`, `robotik`, `werkzeuge`). Fehlt sie, wird sie aus `group` abgeleitet, sonst landet das Modul unter „Weitere Module“.
- `group`: frei, z. B. `Prüfung` für Prüfungsmodule. Importierte Pakete mit `group: "Prüfung"` oder `aktuell: true` erscheinen automatisch in „Aktuell dran“.

## Kategorien und „Aktuell dran“ (`content/topics.json`)

```json
"kategorien": [ { "id": "grundlagen", "title": "Ingenieur-Grundlagen", "icon": "🧮", "text": "kurz", "wofuer": "länger, im Sammelfenster" } ],
"aktuell": { "ids": ["mathe", "elektrotechnik"], "platzhalter": [ { "title": "Prüfung 1", "icon": "🎓", "text": "Name fehlt noch" } ] }
```

- `aktuell.ids`: Module, die in der Box „Aktuell dran“ oben auf der Startseite stehen. In der täglichen Runde kommen neue Fragen zuerst aus diesen Modulen.
- `aktuell.platzhalter`: reservierte Plätze für Module, die es noch nicht gibt. Sobald das Modul da ist, Platzhalter entfernen und die `id` in `ids` eintragen.
- In der App kann man jedes Thema über 📌 selbst anheften oder lösen; das wird auf dem Gerät gespeichert und gilt zusätzlich zur Vorgabe.

## Stufendatei (`<stufe>.json`)

| Feld | Inhalt | Engine |
|---|---|---|
| `intro`, `guide[]` (`title`, `body`) | Leitfaden, kleines Markdown | Leitfaden |
| `guide[].id` (optional) | feste ID des Abschnitts, damit ⭐-Markierungen auch nach einer Umbenennung hängen bleiben. Ohne `id` gilt der Titel. | Markieren |
| `guide[].figur`, `guide[].mehr`, `guide[].bezug` | interaktives Bild (siehe unten), Text nach dem Bild, Kasten „Robotik-Bezug“ | Leitfaden, Anschauung |
| `cards[].figur` | interaktives Bild auf der Kartenrückseite | Karten, Anschauung |
| `cards[]` (`id`, `front`, `back`, `mnemonic`) | Lernkarten | Karten, Runde |
| `quiz[]` (`id`, `q`, `options[]`, `answer`, `explain`, `mnemonic`) | Multiple Choice, `answer` = Index | Quiz, Runde |
| `cheats[]` (`id`, `cmd`, `what`, `name`, `example`, `mnemonic`) | Spickliste | Spickliste, Runde |
| `tasks[]` | Aufgaben für „Befehle bauen“ (nur mit `tree.json`) | Befehlsbaum |

Die `id` jedes Eintrags bleibt stabil, sonst geht der Fortschritt verloren.

## Interaktive Bilder (`figur`)

```json
"figur": { "typ": "matrix", "start": "drehung", "titel": "optional", "text": "Bildunterschrift" }
```

Bildtypen der Engine „Anschauung“ (`anschauung.js`): `tensor`, `vektor`, `addition`, `skalar`, `kreuz`, `matrix` (Startknöpfe `einheit`, `drehung`, `strecken`, `scherung`, `spiegeln`, `platt`), `koordinaten`, `ableitung`, `integral`, `zeiger`, `wasser`, `ohm`, `kirchhoff`, `rc`, `motor`, `pwm`, `tiefpass`, `adc`, `traceback` (Traceback Schritt für Schritt von unten nach oben lesen, Regler `s` 0 bis 5). Startwerte der Regler lassen sich mit ihrem Namen setzen, z. B. `{ "typ": "vektor", "x": 1, "y": 3 }`. Ein neuer Bildtyp ist eine Änderung am Gerüst.

## Formel-Erklärungen (`content/formeln.json`)

Formeln mit ausführlicher Erklärung. In der App ist jede verknüpfte Formel antippbar und öffnet ein Fenster. Formeln in Backticks werden auch ohne `{f:}` erkannt (über `formel` und `alias`); Formeln ohne Erklärung stehen nur gesetzt im Text, ohne Kästchen und nicht antippbar.

```json
{ "id": "leistung-widerstand", "formel": "P = R · I²", "name": "Leistung am Widerstand", "themen": ["elektrotechnik"],
  "groessen": [ { "sym": "P", "name": "Leistung", "einheit": "W" } ],
  "kurz": "ein Satz", "herleitung": ["Schritt 1", "Schritt 2"], "warum": "Markdown", "vorstellen": "Markdown",
  "figur": { "typ": "ohm" }, "beispiel": "…", "gilt": "Gültigkeitsbereich", "robotik": "…", "merke": "Eselsbrücke", "quelle": "optional",
  "verwandt": [ { "id": "leistung", "art": "folgt-aus" } ] }
```

- Verweis im Text (Leitfaden, Karten, Quiz): `{f:<id>}` statt der Formel in Backticks. Die App zeigt die Formel antippbar.
- An Karten, Quizfragen und Spicklisten-Einträgen: Feld `formel` mit einer `id` oder einer Liste von `id`s.
- `verwandt.art`: `folgt-aus` (entsteht aus), `geschwister` (gleiche Größe anders ausgedrückt), `fuehrt-zu`, `spezialfall`, `analog`. Die Gegenrichtung ergänzt die App selbst, also nur eine Richtung eintragen.
- Formelsatz (`formelsatz.js`): Formeln werden als MathML gesetzt. Schreibweise: `a_b` oder `a_{bc}` = Index, `R1` = R mit Index 1, `a^b` oder `a^{bc}` und ², ³ = Hochzahl, `a / b` = Bruch (Zähler ist das Produkt links davon, Klammern um Zähler und Nenner fallen weg), `√x` oder `√(…)` = Wurzel, Wörter ab drei Buchstaben stehen als Text.
- Formeln aus Vorlesungsunterlagen kommen ins Modulpaket: Feld `formeln` (gleiches Format), im Modulordner als `formeln.json`, `werkzeuge/modulpaket.py` übernimmt sie.

## Glossar (`content/begriffe.json`, Feld `begriffe` im Modulpaket)

Funktionen, Klassen, Module, Adressen, Protokolle, Befehle, Dateien und Fachbegriffe. In der App sind sie farbig und antippbar, ohne Symbol darüber. Antippen öffnet ein Fenster.

```json
{ "id": "asyncio-gather", "wort": "gather()", "alias": ["asyncio.gather()"], "art": "funktion", "name": "Kurzer Untertitel",
  "signatur": "await asyncio.gather(*aws, return_exceptions=False)", "parameter": [ { "name": "*aws", "text": "…" } ], "rueckgabe": "…",
  "kurz": "ein Satz", "warum": "Markdown", "vorstellen": "Markdown",
  "beispiel": { "code": "…", "ausgabe": "…", "text": "optional, Markdown" }, "fallstricke": ["…"], "robotik": "…", "merke": "…", "quelle": "VSoft 06",
  "verwandt": [ { "id": "asyncio-as-completed", "art": "geschwister" } ] }
```

- `art` bestimmt die Farbe: `funktion` (Cyan), `klasse` (Grün), `modul` (Hellgrün), `syntax` (Violett), `adresse` (Orange), `protokoll` (Blau), `befehl` (Grau), `datei` (Pink), `begriff` (Gelb, unterstrichen), `fehler` (Rot, Fehlermeldungen wie `TypeError`).
- Zusatzfelder für Fehlermeldungen (gehen auch bei anderen Arten): `ursache` (Markdown, Abschnitt „Typische Ursachen“), `korrektur` (`{ "code", "ausgabe", "text" }`, „So behebst du es“), `suchen` (Liste, „So findest du die Stelle“), `varianten` (`[{ "meldung", "text" }]`, weitere Meldungen derselben Art). Eine Ausgabe mit Traceback wird automatisch eingefärbt: Was (rot), Wo (blau), welcher Teil (gelb), Weg dorthin (grau).
- Die Python-Fehler in `content/begriffe.json` erzeugt `werkzeuge/python_fehler.py`. Es führt jedes Beispiel wirklich aus, damit die Ausgabe stimmt. Neue Fehler dort eintragen und das Werkzeug neu laufen lassen, nicht die JSON-Datei von Hand ändern.
- Erkannt wird Code in Backticks und **fetter** Text, wenn er zu `wort` oder `alias` passt. Ein Doppelpunkt am Ende, ein `await ` davor und Argumente in Klammern werden ignoriert (`asyncio.run(coro)` passt zu `asyncio.run()`). Ausdrücklicher Verweis: `{g:<id>}`.
- An Karten, Quizfragen und Spicklisten-Einträgen: Feld `begriff` (id oder Liste). Fehlt es, sucht die Spickliste die Wörter im Befehl.
- `verwandt.art`: `geschwister` (ähnlich, aber anders), `gegenteil`, `braucht`, `fuehrt-zu`, `teil-von`, `enthaelt`. Die Gegenrichtung ergänzt die App.
- `feld`: Aufgabenfeld des Eintrags (id). Die Felder stehen im Paket: `begriffe.json` hat neben `begriffe` die Liste `felder: [{ "id": "nebenlaeufigkeit", "name": "Nebenläufigkeit", "icon": "🧵", "text": "ein Satz" }]`, `werkzeuge/modulpaket.py` übernimmt sie als `felder`. Reihenfolge der Liste = Reihenfolge in der Ansicht. Einträge ohne gültiges `feld` stehen unter „Sonstiges“. `content/begriffe.json` kann ebenfalls eine Liste `felder` haben.
- `herkunft`: `"caio"` bei Begriffen, die Caio selbst gesammelt oder gewünscht hat (Etikett „von dir“, Umschaltung „Von mir“). Beim Ausarbeiten aus Mein Lexikon immer setzen, auch bei schon vorhandenen Einträgen. Zusätzlich gilt jedes Wort, das im Lexikon auf dem Gerät steht, als „von dir“.
- Einträge gelten in allen Modulen. Allgemeine Wörter (z. B. `id`) nicht als `wort` oder `alias` eintragen.
- Zusatzfelder für Formate, Protokolle und Konzepte (gehen bei allen Arten): `regeln` (Liste, „📌 Kernregeln“), `aufbau` (Markdown, „🧩 Aufbau“), `ebene` (Zahl 1 bis 6, Einordnung vom Kleinen zum Großen: 1 Bits und Zeichen, 2 Datei, 3 Datenträger, 4 Verbindung, 5 Netz, 6 Verteiltes System), `analogie` (Liste von Markdown-Sätzen, „🔭 Im Kleinen wie im Großen“: dieselbe Idee auf einer anderen Ebene).
- `content/begriffe-daten.json` (von Hand gepflegt) enthält Dateiformate, Dateisysteme, Protokolle und Daten in verteilten Systemen. Neben `felder` und `begriffe` hat sie `bereiche` (`[{ "id", "name", "icon", "felder": [feld-ids] }]`, Bereichs-Filter über den Aufgabenfeldern) und `ebenen` (`[{ "n", "name", "icon", "text" }]`, Reiter „Klein → Groß“). Felder ohne Bereich erscheinen unter dem Namen ihres Modulpakets.
- Gleiche `id` in eingebauter Datei und Modulpaket: Das Paket gewinnt, fehlende Felder (z. B. `ebene`, `regeln`) kommen vom eingebauten Eintrag, `verwandt` wird zusammengeführt.
- Einträge aus Vorlesungsunterlagen kommen ins Modulpaket: im Modulordner als `begriffe.json`, `werkzeuge/modulpaket.py` übernimmt sie.
- Ansicht `#/glossar`: Liste mit Suche und Filter nach Art, Baum (Quelle → Art → Einträge, „Enthält“ als Unterzweige), Formeln und „Mein Lexikon“.
- Mein Lexikon (`lexikon.js`, nur auf dem Gerät): Fette Begriffe ohne Glossar-Eintrag haben eine graue Punktlinie und lassen sich antippen („Ins Lexikon“ oder „Näher erklären“), markierter Text bekommt den Knopf „📖 Ins Lexikon“. Export als Markdown. Sobald es zu einem gesammelten Wort einen Glossar-Eintrag gibt, gilt es als ausgearbeitet. Fett gedruckte Überschriften wie „Merke:“ oder „Robotik-Bezug:“ zählen nicht als Begriff.

## Befehlsbaum (`tree.json`) und Terminal-Szenarien

Format siehe Feld `hinweis` in `content/git/tree.json` und `content/terminal/szenarien.json`.

## Modulpaket (Import per Link oder Datei)

```json
{ "format": "robolernen-modul", "version": "1",
  "topic": { ...Moduleintrag... },
  "files": { "beginner.json": { ... }, "tree.json": { ... } },
  "szenarien": [ ...optional... ], "formeln": [ ...optional... ], "begriffe": [ ...optional... ] }
```

Erzeugen mit `python3 werkzeuge/modulpaket.py <ordner>`. Link zum Import, wenn das Paket im Repository liegt:
`https://cmm-robotics.github.io/Lern-App/pakete/<id>.json`

## Engines

Module liefern nur Daten. Was ein Modul darstellen kann, bestimmen die Engines im Gerüst: Leitfaden, Lernkarten, Quiz, Spickliste, Befehlsbaum, Terminal-Simulator (Linux und Git), Anschauung und Formel-Erklärungen (interaktive Bilder mit Schiebereglern) und Glossar. Eine neue Engine (z. B. eine Schaltungs- oder Robotersimulation) ist eine Änderung am Gerüst und kommt per Update der App; danach können alle Module sie nutzen.
