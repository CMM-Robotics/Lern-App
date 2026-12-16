# Modulformat

## Moduleintrag (`content/topics.json` bzw. `modul.json`)

```json
{ "id": "git", "title": "Git", "icon": "🌿", "group": "Software", "prio": 2, "baum": true,
  "levels": { "beginner": "fertig", "fortgeschritten": "geplant", "experte": "geplant" } }
```

- `id`: Kleinbuchstaben, Ziffern, Bindestriche. Gleich dem Ordnernamen. Nie ändern, der Lernfortschritt hängt daran.
- `levels`: `fertig` = Datei `<stufe>.json` existiert und ist sichtbar, `geplant` = Kachel „bald“.
- `baum: true`: Modul hat `tree.json`, damit stehen Befehlsbaum, „Befehle bauen“ und das Terminal zur Verfügung.
- `group`: frei, z. B. `Prüfung` für Prüfungsmodule.

## Stufendatei (`<stufe>.json`)

| Feld | Inhalt | Engine |
|---|---|---|
| `intro`, `guide[]` (`title`, `body`) | Leitfaden, kleines Markdown | Leitfaden |
| `cards[]` (`id`, `front`, `back`, `mnemonic`) | Lernkarten | Karten, Runde |
| `quiz[]` (`id`, `q`, `options[]`, `answer`, `explain`, `mnemonic`) | Multiple Choice, `answer` = Index | Quiz, Runde |
| `cheats[]` (`id`, `cmd`, `what`, `name`, `example`, `mnemonic`) | Spickliste | Spickliste, Runde |
| `tasks[]` | Aufgaben für „Befehle bauen“ (nur mit `tree.json`) | Befehlsbaum |

Die `id` jedes Eintrags bleibt stabil, sonst geht der Fortschritt verloren.

## Befehlsbaum (`tree.json`) und Terminal-Szenarien

Format siehe Feld `hinweis` in `content/git/tree.json` und `content/terminal/szenarien.json`.

## Modulpaket (Import per Link oder Datei)

```json
{ "format": "robolernen-modul", "version": "1",
  "topic": { ...Moduleintrag... },
  "files": { "beginner.json": { ... }, "tree.json": { ... } },
  "szenarien": [ ...optional... ] }
```

Erzeugen mit `python3 werkzeuge/modulpaket.py <ordner>`. Link zum Import, wenn das Paket im Repository liegt:
`https://cmm-robotics.github.io/Lern-App/pakete/<id>.json`

## Engines

Module liefern nur Daten. Was ein Modul darstellen kann, bestimmen die Engines im Gerüst: Leitfaden, Lernkarten, Quiz, Spickliste, Befehlsbaum und Terminal-Simulator (Linux und Git). Eine neue Engine (z. B. eine Schaltungs- oder Robotersimulation) ist eine Änderung am Gerüst und kommt per Update der App; danach können alle Module sie nutzen.
