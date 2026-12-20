"""Erzeugt die Python-Fehler-Einträge für content/begriffe.json (Aufruf: python3 werkzeuge/python_fehler.py content/begriffe.json).
Jedes Beispiel wird wirklich ausgeführt, damit die Ausgabe genau so aussieht wie im Terminal."""
import json, os, subprocess, sys, tempfile, textwrap

def run(code, extra=None):
    with tempfile.TemporaryDirectory() as d:
        with open(os.path.join(d, 'main.py'), 'w') as f:
            f.write(code)
        for name, inhalt in (extra or {}).items():
            mode = 'wb' if isinstance(inhalt, bytes) else 'w'
            with open(os.path.join(d, name), mode) as f:
                f.write(inhalt)
        p = subprocess.run([sys.executable, 'main.py'], cwd=d, capture_output=True, text=True, timeout=20)
        out = (p.stdout + p.stderr).replace(d + os.sep, '').rstrip()
        return out

def D(s):
    return textwrap.dedent(s).strip('\n')

FELDER = [
    {"id": "fehler-lesen", "name": "Fehlermeldungen lesen", "icon": "🔎", "text": "Traceback, Exception und die Werkzeuge zur Fehlersuche"},
    {"id": "fehler-syntax", "name": "Schreibfehler", "icon": "✏️", "text": "Python versteht den Text nicht, nichts läuft los"},
    {"id": "fehler-namen", "name": "Namen und Importe", "icon": "🏷️", "text": "Variablen, Attribute und Module, die Python nicht findet"},
    {"id": "fehler-typen", "name": "Typen und Werte", "icon": "🧪", "text": "Falscher Typ, unpassender Wert, Division durch null"},
    {"id": "fehler-sammlungen", "name": "Listen und Wörterbücher", "icon": "📦", "text": "Position oder Schlüssel gibt es nicht"},
    {"id": "fehler-dateien", "name": "Dateien und Daten", "icon": "📁", "text": "Pfade, Rechte, Zeichensätze und JSON"},
    {"id": "fehler-ablauf", "name": "Programmablauf", "icon": "🔁", "text": "Rekursion, Abbruch, Annahmen und vergessenes await"},
    {"id": "fehler-terminal", "name": "Terminal und Umgebung", "icon": "💻", "text": "Fehler, bevor Python überhaupt startet"},
]

E = []  # Einträge

def fehler(id, wort, feld, name, kurz, ursache, vorstellen, code, korr, suchen, extra=None, alias=None, varianten=None,
           fallstricke=None, robotik=None, merke=None, verwandt=None, text=None, korr_text=None, art='fehler',
           ausgabe=None, korr_ausgabe=None):
    b = {"id": id, "wort": wort}
    if alias: b["alias"] = alias
    b.update({"art": art, "feld": feld, "name": name, "kurz": kurz})
    if ursache: b["ursache"] = ursache
    if vorstellen: b["vorstellen"] = vorstellen
    if code is not None:
        bsp = {"code": D(code), "ausgabe": ausgabe if ausgabe is not None else run(D(code) + '\n', extra)}
        if text: bsp["text"] = text
        b["beispiel"] = bsp
    if korr is not None:
        k = {"code": D(korr)}
        out = korr_ausgabe if korr_ausgabe is not None else run(D(korr) + '\n', extra)
        if out: k["ausgabe"] = out
        if korr_text: k["text"] = korr_text
        b["korrektur"] = k
    if suchen: b["suchen"] = suchen
    if varianten: b["varianten"] = varianten
    if fallstricke: b["fallstricke"] = fallstricke
    if robotik: b["robotik"] = robotik
    if merke: b["merke"] = merke
    if verwandt: b["verwandt"] = [{"id": i, "art": a} for i, a in verwandt]
    E.append(b)
    return b

# ---------------------------------------------------------------- Fehlermeldungen lesen
fehler('traceback', 'Traceback', 'fehler-lesen', 'Der Bericht, den Python beim Absturz ausgibt', art='begriff',
       alias=['Traceback (most recent call last)', 'Stacktrace'],
       kurz='Zeigt den Weg, den das Programm bis zum Fehler gegangen ist, und ganz unten, **was** schiefging.',
       ursache=None,
       vorstellen='Eine Spur aus Brotkrumen. Oben steht, wo das Programm losgelaufen ist, jede weitere Stufe ist ein Funktionsaufruf tiefer. Die **letzte** Krume liegt genau dort, wo es knallte.',
       code='''
       def geschwindigkeit(weg, zeit):
           return weg / zeit

       def fahre(strecke):
           v = geschwindigkeit(strecke, 0)
           print(v)

       fahre(2.0)
       ''', korr=None,
       text='`most recent call last` heißt: Der jüngste Aufruf steht zuletzt. Darum liest man **von unten nach oben**.',
       suchen=['**Letzte Zeile:** Fehlertyp und Meldung, hier `ZeroDivisionError`: Es wurde durch null geteilt.',
               '**Darüber:** die Stelle, an der es knallte, mit Datei, Zeile und Funktion (`line 2, in geschwindigkeit`). Die Zeichen `^` und `~` zeigen auf den Teil der Zeile, der schuld ist.',
               '**Weiter nach oben:** Wer hat diese Funktion aufgerufen? Hier `fahre` mit `zeit = 0`. Oft liegt die eigentliche Ursache eine Stufe höher als der Knall.',
               'Zeilen aus fremden Dateien (Bibliotheken, `site-packages`) überspringen, bis wieder **deine** Datei kommt.'],
       fallstricke=['Die Zeichen `~~~^^^` gibt es erst ab Python 3.11. Ältere Versionen zeigen nur die Zeile.',
                    'Ein langer Traceback heißt nicht, dass es viele Fehler sind. Es ist **ein** Fehler mit einem langen Weg dorthin.'],
       robotik='In ROS 2 steht der Traceback im Terminal von `ros2 run` oder in der Ausgabe von `ros2 launch`, oft zwischen vielen anderen Log-Zeilen. Nach `Traceback` suchen und dann von unten lesen.',
       merke='Von unten lesen: Was? Wo? Wer hat gerufen?',
       verwandt=[('exception', 'teil-von'), ('pdb', 'fuehrt-zu')])

fehler('exception', 'Exception', 'fehler-lesen', 'Ausnahme: das Objekt, das einen Fehler meldet', art='klasse',
       alias=['Ausnahme', 'Exceptions'],
       kurz='Jeder Fehler ist ein Objekt einer Fehlerklasse. Wird es nicht abgefangen, bricht das Programm ab und zeigt den Traceback.',
       ursache='Fehlerklassen bilden einen Stammbaum. Ganz oben steht `BaseException`, darunter `Exception`, darunter Familien wie `LookupError` (für `IndexError` und `KeyError`) oder `OSError` (für `FileNotFoundError` und `PermissionError`). Wer eine Familie abfängt, fängt alle Kinder mit.',
       vorstellen='Ein Alarm, der nach oben weitergereicht wird: von der Funktion zu ihrem Aufrufer, dann zu dessen Aufrufer. Fängt ihn niemand auf, landet er beim Pförtner (Python) und das Programm stoppt.',
       code='''
       print(issubclass(KeyError, LookupError))
       print(issubclass(FileNotFoundError, OSError))
       print(KeyError.__mro__)
       ''', korr=None,
       text='Der Stammbaum eines Fehlers lässt sich mit `__mro__` anzeigen:',
       suchen=['Fehlertyp aus der letzten Zeile des Tracebacks ablesen.',
               'Im Glossar nachsehen, zu welcher Familie er gehört. Das sagt, welche Art von Problem es ist (Suchen, Datei, Typ …).'],
       robotik='Bibliotheken bringen eigene Fehlerklassen mit, etwa `serial.SerialException` bei pyserial. Sie erben von `Exception`, also gelten die gleichen Regeln.',
       verwandt=[('try-except', 'fuehrt-zu'), ('raise', 'fuehrt-zu')])

fehler('try-except', 'try / except', 'fehler-lesen', 'Fehler abfangen und gezielt reagieren', art='syntax',
       alias=['try:', 'except:', 'try', 'except', 'finally'],
       kurz='Code in `try` wird versucht. Tritt ein passender Fehler auf, läuft der `except`-Block statt des Absturzes.',
       ursache='Manche Fehler sind erwartbar: Eine Datei fehlt, ein Sensor antwortet nicht, ein Nutzer tippt Buchstaben statt einer Zahl. Dann soll das Programm sinnvoll reagieren statt abzustürzen.',
       vorstellen='Ein Sicherheitsnetz unter dem Seiltänzer. Es fängt nur, was hineinfällt, und nur die Fehler, für die es gespannt ist.',
       code='''
       eingabe = "12a"
       try:
           abstand = int(eingabe)
       except ValueError as e:
           print("Keine Zahl:", e)
           abstand = 0
       finally:
           print("Abstand:", abstand)
       ''', korr=None,
       suchen=['Fängt ein `except` zu viel (etwa ein nacktes `except:`), verschwindet der Fehler spurlos. Zum Suchen das `except` kurz auskommentieren, dann zeigt Python wieder den Traceback.',
               'Im `except`-Block `traceback.print_exc()` aufrufen, dann siehst du den Traceback trotzdem.'],
       fallstricke=['Nie nacktes `except:` oder `except Exception: pass`. Das verschluckt auch Tippfehler wie `NameError` und macht die Suche fast unmöglich.',
                    'Immer den genauen Fehlertyp fangen, den du erwartest, z. B. `except FileNotFoundError:`.',
                    '`finally` läuft immer, auch nach einem Fehler: gut zum Aufräumen (Motor aus, Port schließen).'],
       robotik='Beim Herunterfahren eines ROS-2-Knotens: `try: rclpy.spin(node)` / `except KeyboardInterrupt: pass` / `finally: node.destroy_node()`. So stoppt Strg+C sauber.',
       merke='Fang nur, was du erwartest. Alles andere soll laut sein.',
       verwandt=[('exception', 'braucht'), ('raise', 'gegenteil')])

fehler('raise', 'raise', 'fehler-lesen', 'Selbst einen Fehler auslösen', art='syntax',
       kurz='Mit `raise` meldest du selbst, dass etwas nicht stimmt, mit passender Fehlerklasse und Meldung.',
       ursache='Eine Funktion, die mit falschen Werten weiterrechnet, liefert später seltsame Ergebnisse an ganz anderer Stelle. Besser sofort und deutlich abbrechen, da wo der Fehler entsteht.',
       vorstellen='Die Reißleine im Zug: lieber sofort anhalten als mit offenem Fehler weiterfahren.',
       code='''
       def setze_drehzahl(rpm):
           if not 0 <= rpm <= 300:
               raise ValueError(f"Drehzahl {rpm} außerhalb 0 bis 300")
           print("Drehzahl", rpm)

       setze_drehzahl(120)
       setze_drehzahl(500)
       ''', korr=None,
       suchen=['Steht im Traceback ganz unten eine Zeile mit `raise`, kommt der Fehler absichtlich aus dem Code. Die Meldung dahinter erklärt, welche Bedingung verletzt wurde.',
               'Dann eine Stufe höher schauen: Wer hat den falschen Wert übergeben?'],
       robotik='Grenzwerte für Motoren, Gelenkwinkel oder Spannungen mit `raise ValueError` prüfen, bevor ein Befehl an die Hardware geht.',
       verwandt=[('valueerror', 'fuehrt-zu'), ('try-except', 'gegenteil')])

fehler('pdb', 'breakpoint()', 'fehler-lesen', 'Programm anhalten und hineinschauen', art='funktion',
       alias=['pdb', 'breakpoint', 'Debugger'],
       kurz='Hält das Programm an dieser Stelle an. Im Terminal kannst du dann Variablen ansehen und Zeile für Zeile weitergehen.',
       ursache='`print()` zeigt nur, woran du vorher gedacht hast. Im Debugger fragst du live nach jedem Wert, genau in dem Moment, in dem es schiefgeht.',
       vorstellen='Die Pausetaste beim Video: anhalten, genau hinschauen, dann Bild für Bild weiter.',
       code='''
       def mittelwert(werte):
           summe = sum(werte)
           breakpoint()   # hier hält Python an
           return summe / len(werte)

       mittelwert([12, 15, 9])
       ''', korr=None,
       ausgabe='> main.py(4)mittelwert()\n-> return summe / len(werte)\n(Pdb) p summe\n36\n(Pdb) p werte\n[12, 15, 9]\n(Pdb) c',
       text='Wichtige Befehle im `(Pdb)`-Prompt: `p x` Wert zeigen, `n` nächste Zeile, `s` in Funktion hinein, `w` wo bin ich (Traceback), `c` weiterlaufen, `q` beenden.',
       suchen=['Bei einem Absturz: `python -m pdb main.py` starten und `c` tippen. Beim Fehler hält der Debugger genau an der Unglücksstelle an.',
               'Dort mit `p` die verdächtigen Variablen ausgeben. Meist sieht man sofort einen falschen Wert (`None`, leere Liste, Text statt Zahl).',
               'In VS Code geht das gleiche mit Haltepunkten (roter Punkt links neben der Zeile) und F5.'],
       fallstricke=['`breakpoint()` vor dem Abgeben oder Hochladen wieder entfernen, sonst hält das Programm beim Nächsten an.'],
       robotik='Bei ROS-2-Knoten ist der Debugger in VS Code bequemer, weil Callbacks oft in anderen Threads laufen.',
       verwandt=[('traceback', 'braucht')])

fehler('warnung', 'Warning', 'fehler-lesen', 'Warnung: Hinweis, aber kein Abbruch', art='begriff',
       alias=['Warnung', 'DeprecationWarning', 'RuntimeWarning', 'UserWarning'],
       kurz='Eine Warnung meldet etwas Verdächtiges, das Programm läuft aber weiter.',
       ursache='Typische Warnungen: `DeprecationWarning` (diese Funktion wird bald entfernt), `RuntimeWarning` (etwa eine Koroutine ohne `await`), `SyntaxWarning` (z. B. `\\d` in einem normalen String).',
       vorstellen='Die gelbe Lampe im Auto: Du kannst weiterfahren, solltest dich aber bald darum kümmern.',
       code='''
       import re
       muster = "\\d+"
       print(re.findall(muster, "Sensor 12 und 15"))
       pfad = "C:\\neu\\daten"
       print(pfad)
       ''', korr=r'''
       import re
       muster = r"\d+"
       print(re.findall(muster, "Sensor 12 und 15"))
       pfad = r"C:\neu\daten"
       print(pfad)
       ''',
       text='Das Programm läuft durch, aber Python warnt (ab 3.12): `\\d` ist keine gültige Escape-Sequenz. Schlimmer ist die stille Falle: `\\n` in `C:\\neu` wurde zum Zeilenumbruch.',
       korr_text='Ein `r` vor dem String (raw string) lässt jeden Backslash so stehen, wie er geschrieben ist.',
       suchen=['Warnungen stehen oft weit oben in der Ausgabe und rutschen schnell aus dem Bild. Hochscrollen und nach `Warning` suchen.',
               'Mit `python -W error main.py` werden Warnungen zu echten Fehlern, dann bekommst du einen Traceback mit Zeilennummer.'],
       verwandt=[('coroutine-never-awaited', 'enthaelt'), ('exception', 'geschwister')])

# ---------------------------------------------------------------- Schreibfehler
fehler('syntaxerror', 'SyntaxError', 'fehler-syntax', 'Python versteht den Text nicht',
       kurz='Der Code verstößt gegen die Grammatik von Python. Das Programm startet gar nicht erst, auch Zeilen vor dem Fehler laufen nicht.',
       ursache='- vergessener Doppelpunkt nach `if`, `for`, `def`, `while`\n- Klammer oder Anführungszeichen nicht geschlossen\n- `=` (zuweisen) statt `==` (vergleichen) in einer Bedingung\n- Schlüsselwort falsch geschrieben (`esle`, `retrun`)',
       vorstellen='Ein Satz ohne Verb. Der Leser bricht nicht mittendrin ab, er fängt gar nicht erst an zu lesen.',
       code='''
       abstand = 15
       if abstand < 20
           print("Stopp")
       ''',
       korr='''
       abstand = 15
       if abstand < 20:
           print("Stopp")
       ''',
       suchen=['Kein `Traceback (most recent call last)`, sondern direkt `File …, line N`: Python hat den Code nur gelesen, nicht ausgeführt.',
               'Der `^` zeigt, wo Python **gemerkt** hat, dass etwas nicht stimmt. Der eigentliche Fehler steht dort oder **eine Zeile davor** (vor allem bei offenen Klammern).',
               'Neuere Pythons schlagen die Lösung oft gleich vor: `expected \':\'`, `Did you mean …?`'],
       varianten=[
           {"meldung": "expected ':'", "text": "Doppelpunkt am Ende von if, for, while, def, class fehlt."},
           {"meldung": "'(' was never closed", "text": "Klammer auf, aber nie zu. Die gemeldete Zeile ist die mit der offenen Klammer."},
           {"meldung": "unterminated string literal", "text": "Anführungszeichen am Anfang, aber keins am Ende."},
           {"meldung": "invalid syntax. Maybe you meant '==' or ':=' instead of '='?", "text": "In einer Bedingung steht = statt ==."},
           {"meldung": "invalid syntax. Perhaps you forgot a comma?", "text": "In einer Liste oder einem Aufruf fehlt ein Komma zwischen zwei Werten."},
           {"meldung": "unexpected EOF while parsing", "text": "Datei endet mitten im Ausdruck, meist eine Klammer offen (ältere Python-Version)."},
       ],
       fallstricke=['Die Zeilennummer zeigt manchmal auf die Zeile **nach** dem Fehler. Immer auch die Zeile davor prüfen.'],
       robotik='Ein SyntaxError in einem ROS-2-Knoten zeigt sich erst bei `ros2 run`, nicht bei `colcon build`, weil Python-Dateien beim Bauen nur kopiert werden.',
       merke='Kein Traceback-Kopf = Python hat gar nicht erst angefangen.',
       verwandt=[('indentationerror', 'enthaelt')])

fehler('indentationerror', 'IndentationError', 'fehler-syntax', 'Einrückung passt nicht',
       kurz='Ein Sonderfall von `SyntaxError`: Die Treppe der Einrückungen stimmt nicht, also weiß Python nicht, welche Zeilen zu welchem Block gehören.',
       ursache='- nach einer Zeile mit `:` fehlt die eingerückte Zeile (`expected an indented block`)\n- eine Zeile ist ohne Grund eingerückt (`unexpected indent`)\n- beim Zurückgehen passt die Tiefe zu keiner äußeren Ebene (`unindent does not match any outer indentation level`)',
       vorstellen='Eine Treppe, bei der eine Stufe nur halb so hoch ist. Python stolpert genau da.',
       code='''
       def stopp():
       print("Motor aus")

       stopp()
       ''',
       korr='''
       def stopp():
           print("Motor aus")

       stopp()
       ''',
       suchen=['Die gemeldete Zeile und die Zeile mit dem `:` davor vergleichen: Ist die eine genau 4 Leerzeichen tiefer?',
               'Leeren Block absichtlich? Dann `pass` hineinschreiben.',
               'Im Editor Leerzeichen sichtbar machen (VS Code: „Render Whitespace“).'],
       varianten=[
           {"meldung": "expected an indented block after 'if' statement on line 3", "text": "Unter der Zeile mit : fehlt der eingerückte Inhalt."},
           {"meldung": "unexpected indent", "text": "Diese Zeile ist eingerückt, obwohl davor kein : stand."},
           {"meldung": "unindent does not match any outer indentation level", "text": "Beim Ausrücken landest du zwischen zwei Ebenen, z. B. 2 statt 0 oder 4 Leerzeichen."},
       ],
       fallstricke=['Code aus dem Browser oder einer PDF kopiert? Dort stecken oft unsichtbare Tabulatoren oder geschützte Leerzeichen.'],
       merke='Nach jedem Doppelpunkt eine Stufe tiefer, immer 4 Leerzeichen.',
       verwandt=[('syntaxerror', 'teil-von'), ('taberror', 'enthaelt')])

fehler('taberror', 'TabError', 'fehler-syntax', 'Tabulator und Leerzeichen gemischt',
       kurz='Im selben Block sind manche Zeilen mit Tabulator, andere mit Leerzeichen eingerückt. Sieht gleich aus, ist für Python aber verschieden.',
       ursache='Code aus verschiedenen Quellen zusammenkopiert oder in zwei Editoren mit unterschiedlicher Einstellung bearbeitet.',
       vorstellen='Zwei Lineale, eins in Zentimetern, eins in Zoll. Die Striche sehen ähnlich aus, passen aber nicht zusammen.',
       code='def fahre():\n    print("los")\n\tprint("weiter")\n\nfahre()',
       korr='def fahre():\n    print("los")\n    print("weiter")\n\nfahre()',
       suchen=['Im Editor Leerzeichen sichtbar machen: Tabulatoren erscheinen als Pfeil, Leerzeichen als Punkt.',
               'VS Code: unten rechts auf „Spaces: 4“ klicken, dann „Convert Indentation to Spaces“.'],
       verwandt=[('indentationerror', 'teil-von')])

# ---------------------------------------------------------------- Namen und Importe
fehler('nameerror', 'NameError', 'fehler-namen', 'Diesen Namen kennt Python (noch) nicht',
       kurz='Ein Name (Variable, Funktion) wird benutzt, den es an dieser Stelle nicht gibt.',
       ursache='- Tippfehler (`sensor` statt `sensoren`, Groß- und Kleinschreibung)\n- Variable wird erst **später** angelegt\n- Variable existiert nur innerhalb einer Funktion\n- Modul nicht importiert (`math.sqrt` ohne `import math`)\n- Text ohne Anführungszeichen (`print(hallo)`)',
       vorstellen='Du rufst im Klassenzimmer nach „Max“, aber Max ist in einem anderen Raum, oder er heißt eigentlich „Maximilian“.',
       code='''
       sensoren = [12, 15, 9]
       for wert in sensor:
           print(wert)
       ''',
       korr='''
       sensoren = [12, 15, 9]
       for wert in sensoren:
           print(wert)
       ''',
       suchen=['Die Meldung nennt den Namen in Anführungszeichen. Genau diesen Namen im Code suchen (Strg+F).',
               '`Did you mean: …?` ist meist schon die Lösung.',
               'Gibt es den Namen, aber weiter unten oder in einer anderen Funktion? Dann Reihenfolge oder Gültigkeitsbereich prüfen.'],
       varianten=[
           {"meldung": "name 'sensor' is not defined. Did you mean: 'sensoren'?", "text": "Tippfehler, Python schlägt den ähnlichsten Namen vor."},
           {"meldung": "name 'math' is not defined. Did you forget to import 'math'?", "text": "import am Dateianfang fehlt."},
           {"meldung": "name 'true' is not defined. Did you mean: 'True'?", "text": "True, False und None schreibt man groß."},
       ],
       fallstricke=['In Jupyter-Notebooks gibt es den Namen manchmal nur, weil eine Zelle vorher lief. Nach einem Neustart fehlt er dann.'],
       merke='NameError: Strg+F nach dem Namen, Schreibweise vergleichen.',
       verwandt=[('unboundlocalerror', 'enthaelt'), ('attributeerror', 'geschwister')])

fehler('unboundlocalerror', 'UnboundLocalError', 'fehler-namen', 'Lokale Variable benutzt, bevor sie einen Wert hat',
       kurz='In einer Funktion wird eine Variable gelesen, der **in derselben Funktion** erst später etwas zugewiesen wird.',
       ursache='Sobald eine Funktion irgendwo `zaehler = …` schreibt, gilt `zaehler` in der **ganzen** Funktion als lokal. Die globale Variable gleichen Namens ist dann unsichtbar.',
       vorstellen='Du hast einen eigenen Notizzettel mit der Überschrift „Zähler“ angelegt, aber noch nichts darauf geschrieben. Die Tafel vorne mit dem gleichen Wort zählt für dich nicht mehr.',
       code='''
       zaehler = 0

       def tick():
           zaehler = zaehler + 1

       tick()
       ''',
       korr='''
       def tick(zaehler):
           return zaehler + 1

       zaehler = 0
       zaehler = tick(zaehler)
       print(zaehler)
       ''',
       korr_text='Besser Werte übergeben und zurückgeben. Notlösung: `global zaehler` als erste Zeile der Funktion.',
       suchen=['In der Funktion aus dem Traceback nach einer **Zuweisung** an diesen Namen suchen (`name =`, `name +=`).'],
       robotik='Typisch in ROS-2-Callbacks, die einen Zähler hochzählen sollen. Dort gehört der Zähler als `self.zaehler` in die Klasse.',
       verwandt=[('nameerror', 'teil-von')])

fehler('attributeerror', 'AttributeError', 'fehler-namen', 'Dieses Objekt hat so etwas nicht',
       kurz='Nach dem Punkt steht ein Name (Methode oder Eigenschaft), den das Objekt nicht hat.',
       ursache="- Tippfehler in der Methode (`liste.apend`)\n- Objekt ist von einem anderen Typ als gedacht\n- **Sehr häufig:** Das Objekt ist `None`, weil eine Funktion nichts zurückgibt (`'NoneType' object has no attribute …`)\n- eigene Datei heißt wie ein Modul, z. B. `random.py` oder `serial.py`",
       vorstellen='Du drückst bei einem Toaster auf die Taste „Spülen“. Die Taste gibt es nur bei der Spülmaschine.',
       code='''
       def lese_sensor():
           wert = 42
           # return fehlt

       messung = lese_sensor()
       print(messung.real)
       ''',
       korr='''
       def lese_sensor():
           wert = 42
           return wert

       messung = lese_sensor()
       print(messung.real)
       ''',
       suchen=["Steht `'NoneType' object`, ist die Variable leer. Eine Zeile höher nachsehen, woher sie kommt: Fehlt ein `return`? Gibt eine Methode wie `liste.sort()` absichtlich `None` zurück?",
               'Sonst mit `print(type(x))` und `print(dir(x))` nachsehen, was das Objekt wirklich ist und was es kann.',
               "Bei `module 'xy' has no attribute`: Gibt es im Projektordner eine Datei `xy.py`? Umbenennen."],
       varianten=[
           {"meldung": "'NoneType' object has no attribute 'append'", "text": "Variable ist None, meist weil eine Funktion kein return hat."},
           {"meldung": "'list' object has no attribute 'apend'. Did you mean: 'append'?", "text": "Tippfehler in der Methode."},
           {"meldung": "'str' object has no attribute 'append'", "text": "Variable ist Text statt Liste."},
           {"meldung": "module 'random' has no attribute 'randint' (consider renaming 'random.py' …)", "text": "Eigene Datei überdeckt das echte Modul."},
       ],
       fallstricke=['`liste = liste.sort()` macht die Liste zu `None`. `sort()` sortiert an Ort und Stelle und gibt nichts zurück. Richtig: `liste.sort()` oder `liste = sorted(liste)`.'],
       merke='NoneType im Fehler? Dann fehlt irgendwo ein return.',
       verwandt=[('nameerror', 'geschwister'), ('typeerror', 'geschwister')])

fehler('modulenotfounderror', 'ModuleNotFoundError', 'fehler-namen', 'Modul nicht gefunden',
       alias=['No module named'],
       kurz='`import` findet das Paket nicht. Es ist nicht installiert, oder es ist in einer **anderen** Python-Umgebung installiert.',
       ursache='- Paket nie installiert\n- installiert, aber in einer anderen Umgebung (anderes venv, anderes Python)\n- Paketname zum Installieren und zum Importieren sind verschieden: `pip install pyserial` → `import serial`, `pip install opencv-python` → `import cv2`, `pip install pyyaml` → `import yaml`\n- Tippfehler im Namen',
       vorstellen='Du suchst ein Buch im Regal deiner Wohnung, gekauft hast du es aber für die WG-Küche.',
       code='''
       import serial
       port = serial.Serial("/dev/ttyUSB0", 115200)
       ''',
       korr=None,
       text='Lösung im Terminal (venv vorher aktivieren):',
       suchen=['Prüfen, **welches** Python läuft: `python -c "import sys; print(sys.executable)"`. Liegt der Pfad im `.venv` deines Projekts?',
               'Mit genau diesem Python installieren: `python -m pip install pyserial`. So landet das Paket immer im richtigen Python.',
               'In VS Code unten rechts den Interpreter prüfen. Steht dort nicht dein `.venv`, darauf klicken und es auswählen.',
               'Bei eigenen Dateien: Startest du das Skript aus dem richtigen Ordner?'],
       fallstricke=['`pip install` und `python` können zu verschiedenen Pythons gehören. `python -m pip` statt `pip` vermeidet das.'],
       robotik='Bei ROS 2: `source install/setup.bash` vergessen? Dann findet Python dein eigenes Paket nicht. Systempakete wie `rclpy` kommen von `source /opt/ros/jazzy/setup.bash`.',
       merke='Erst fragen „welches Python?“, dann mit python -m pip installieren.',
       verwandt=[('importerror', 'teil-von'), ('externally-managed', 'geschwister')])

fehler('importerror', 'ImportError', 'fehler-namen', 'Modul da, aber der gewünschte Teil nicht',
       alias=['cannot import name'],
       kurz='Das Modul wurde gefunden, aber der Name hinter `from … import` steckt nicht darin. `ModuleNotFoundError` ist ein Sonderfall davon.',
       ursache='- Tippfehler im Namen\n- Funktion heißt in dieser Version des Pakets anders\n- **Zirkulärer Import:** `a.py` importiert `b.py` und `b.py` gleichzeitig `a.py` (`partially initialized module`)',
       vorstellen='Der Laden hat offen, aber genau dieses Produkt führt er nicht. Oder zwei Läden warten gegenseitig auf eine Lieferung des anderen.',
       code='''
       from math import sqroot
       print(sqroot(16))
       ''',
       korr='''
       from math import sqrt
       print(sqrt(16))
       ''',
       suchen=['Den Namen in der Doku des Pakets oder mit `import modul; print(dir(modul))` nachschlagen.',
               '`partially initialized module` in der Meldung: Import-Kreis. Gemeinsamen Code in eine dritte Datei auslagern oder den Import in die Funktion verschieben.'],
       verwandt=[('modulenotfounderror', 'enthaelt')])

# ---------------------------------------------------------------- Typen und Werte
fehler('typeerror', 'TypeError', 'fehler-typen', 'Falscher Typ für diese Operation',
       kurz='Eine Operation oder Funktion bekommt einen Wert vom falschen **Typ**, z. B. Text, wo eine Zahl stehen muss, oder zu viele bzw. zu wenige Argumente.',
       ursache='- Text und Zahl gemischt: `"Wert: " + 5`\n- `input()` liefert immer Text\n- Funktion mit falscher Zahl von Argumenten aufgerufen\n- etwas aufgerufen, das keine Funktion ist (`not callable`)\n- `None` statt eines Werts (Funktion ohne `return`)\n- Liste als Schlüssel im Dictionary (`unhashable`)',
       vorstellen='Du steckst einen USB-Stecker in eine Steckdose. Strom und Daten sind beides „Anschlüsse“, aber nicht vom gleichen Typ.',
       code='''
       spannung = 3.3
       print("Spannung: " + spannung + " V")
       ''',
       korr='''
       spannung = 3.3
       print(f"Spannung: {spannung} V")
       ''',
       korr_text='f-Strings wandeln Zahlen automatisch in Text um. Alternativ `str(spannung)`.',
       suchen=['Die Meldung nennt die beteiligten Typen (`str`, `float`, `NoneType` …). Mit `print(type(x))` prüfen, welche Variable den unerwarteten Typ hat.',
               'Der `^` im Traceback zeigt auf den Operator oder Aufruf, der scheitert.',
               "Bei `missing 1 required positional argument`: Aufruf und `def`-Zeile nebeneinanderlegen und Argumente zählen. Bei Methoden zählt `self` mit."],
       varianten=[
           {"meldung": 'can only concatenate str (not "float") to str', "text": "Text + Zahl. Mit f-String oder str() verbinden."},
           {"meldung": "unsupported operand type(s) for +: 'int' and 'str'", "text": "Zahl + Text, oft nach input(). Mit int() oder float() umwandeln."},
           {"meldung": "fahre() missing 1 required positional argument: 'tempo'", "text": "Beim Aufruf fehlt ein Argument."},
           {"meldung": "fahre() takes 1 positional argument but 2 were given", "text": "Zu viele Argumente. Bei Methoden: self in der def-Zeile vergessen."},
           {"meldung": "'int' object is not callable", "text": "Hinter einer Zahl stehen Klammern, oft weil eine Variable wie eine Funktion heißt (z. B. sum = 5, danach sum(...))."},
           {"meldung": "'NoneType' object is not subscriptable", "text": "Variable ist None und wird mit [ ] gelesen."},
           {"meldung": "unhashable type: 'list'", "text": "Liste als Schlüssel im Dictionary oder in einem set. Tupel nehmen."},
       ],
       fallstricke=['Variablen nie wie eingebaute Funktionen nennen (`list`, `sum`, `max`, `input`, `id`). Danach sind die Funktionen überdeckt.'],
       robotik='Häufig bei ROS-2-Nachrichten: `msg.data = 5` bei einem `Float64`-Topic wirft einen Fehler, weil 5 ein `int` ist. Richtig: `msg.data = 5.0`.',
       merke='TypeError: Wer hat welchen Typ? print(type(x)) fragt nach.',
       verwandt=[('valueerror', 'geschwister'), ('attributeerror', 'geschwister')])

fehler('valueerror', 'ValueError', 'fehler-typen', 'Richtiger Typ, aber unpassender Wert',
       kurz='Der Typ stimmt, der Inhalt aber nicht: `int("12a")` bekommt zwar Text, aber keinen, der eine Zahl darstellt.',
       ursache='- Umwandlung von Text, der keine Zahl ist (Komma statt Punkt, Leerzeichen, Einheit dabei)\n- Entpacken mit falscher Anzahl: `a, b = [1, 2, 3]`\n- Wert außerhalb des erlaubten Bereichs (`math.sqrt(-1)`)\n- eigene Prüfung mit `raise ValueError`',
       vorstellen='Ein Formular will deine Postleitzahl. Du schreibst „Freiberg“: Das Feld nimmt Text, aber nicht diesen.',
       code='''
       zeile = "3,3 V"
       spannung = float(zeile)
       ''',
       korr='''
       zeile = "3,3 V"
       zahl = zeile.replace(" V", "").replace(",", ".")
       spannung = float(zahl)
       print(spannung)
       ''',
       suchen=['Die Meldung zeigt den Wert in Anführungszeichen. Genau hinsehen: Komma? Leerzeichen? Zeilenumbruch `\\n`? Leer `\'\'`?',
               'Den Wert vor der Umwandlung mit `print(repr(zeile))` ausgeben, dann werden unsichtbare Zeichen sichtbar.'],
       varianten=[
           {"meldung": "could not convert string to float: '3,3 V'", "text": "Text ist keine Kommazahl im Python-Format (Punkt statt Komma, keine Einheit)."},
           {"meldung": "invalid literal for int() with base 10: '12.5'", "text": "int() nimmt keine Kommazahl als Text. Erst float(), dann int()."},
           {"meldung": "too many values to unpack (expected 2)", "text": "Links stehen weniger Variablen, als rechts Werte kommen."},
           {"meldung": "not enough values to unpack (expected 3, got 2)", "text": "Rechts kommen weniger Werte als links Variablen."},
           {"meldung": "math domain error", "text": "Mathematisch nicht erlaubt, z. B. Wurzel oder Logarithmus einer negativen Zahl."},
       ],
       robotik='Beim Lesen von seriellen Daten vom Arduino kommt oft `"23.5\\r\\n"` an. `float()` verträgt das zwar, aber halbe Zeilen wie `"23."` oder `""` nicht. Darum mit `.strip()` säubern und mit `try/except ValueError` absichern.',
       merke='TypeError = falsche Sorte, ValueError = richtige Sorte, falscher Inhalt.',
       verwandt=[('typeerror', 'geschwister'), ('raise', 'braucht')])

fehler('zerodivisionerror', 'ZeroDivisionError', 'fehler-typen', 'Division durch null',
       kurz='Es wird durch 0 geteilt (auch mit `//` oder `%`).',
       ursache='- Zeit, Anzahl oder Länge ist 0 (leere Liste beim Mittelwert)\n- Sensor liefert 0 oder ist noch nicht bereit\n- Zähler startet bei 0',
       vorstellen='Zwei Pizzen auf null Leute aufteilen: Die Frage hat keine sinnvolle Antwort.',
       code='''
       werte = []
       mittel = sum(werte) / len(werte)
       ''',
       korr='''
       werte = []
       mittel = sum(werte) / len(werte) if werte else 0.0
       print(mittel)
       ''',
       suchen=['Der `^` unter `/` zeigt die Division. Dann fragen: Woher kommt der Nenner, und warum ist er 0?',
               'Meist ist die Ursache eine leere Liste oder ein Startwert, nicht die Division selbst.'],
       robotik='Bei Odometrie: Geschwindigkeit = Weg / Zeit. Im allerersten Callback ist die Zeitdifferenz oft 0. Vorher prüfen: `if dt > 0:`.',
       verwandt=[('valueerror', 'geschwister')])

# ---------------------------------------------------------------- Listen und Wörterbücher
fehler('indexerror', 'IndexError', 'fehler-sammlungen', 'Position gibt es nicht',
       kurz='Eine Liste (oder ein Tupel, ein String) wird an einer Stelle gelesen, die es nicht gibt.',
       ursache='- Zählung beginnt bei **0**: Eine Liste mit 3 Elementen hat die Positionen 0, 1, 2\n- Schleife mit `range(len(liste) + 1)` oder `<=` statt `<`\n- Liste ist leer (`liste[0]` geht dann nicht)',
       vorstellen='Ein Regal mit drei Fächern, nummeriert 0, 1, 2. Fach 3 gibt es nicht, egal wie fest du greifst.',
       code='''
       sensoren = [12, 15, 9]
       print(sensoren[3])
       ''',
       korr='''
       sensoren = [12, 15, 9]
       print(sensoren[2])     # letztes Element
       print(sensoren[-1])    # auch das letzte, egal wie lang
       ''',
       suchen=['Länge und Index nebeneinander ausgeben: `print(len(liste), i)`. Der Index muss kleiner als die Länge sein.',
               'Statt `for i in range(len(liste))` lieber direkt `for wert in liste`. Dann kann der Index nicht falsch werden.'],
       varianten=[
           {"meldung": "list index out of range", "text": "Index zu groß oder Liste leer."},
           {"meldung": "string index out of range", "text": "Gleiches Problem bei einem Text."},
           {"meldung": "pop from empty list", "text": "pop() auf eine leere Liste."},
       ],
       robotik='Ein Laserscan (`LaserScan.ranges`) hat je nach Sensor 360 oder 720 Werte. Feste Indizes wie `ranges[360]` brechen beim anderen Sensor. Besser aus Winkel und `angle_increment` rechnen.',
       merke='Drei Elemente, letzter Index 2.',
       verwandt=[('keyerror', 'geschwister')])

fehler('keyerror', 'KeyError', 'fehler-sammlungen', 'Schlüssel gibt es nicht',
       kurz='Ein Dictionary wird mit einem Schlüssel gelesen, der nicht drin ist. Die Meldung zeigt nur den Schlüssel.',
       ursache='- Tippfehler oder andere Groß- und Kleinschreibung (`"Links"` statt `"links"`)\n- Schlüssel ist eine Zahl, gesucht wird mit Text (`1` gegen `"1"`)\n- Daten (JSON, Konfiguration) sehen anders aus als gedacht',
       vorstellen='Ein Schlüsselbrett mit Haken „Keller“ und „Auto“. Du greifst nach „Garage“: Da hängt nichts.',
       code='''
       motor = {"links": 50, "rechts": 48}
       print(motor["Links"])
       ''',
       korr='''
       motor = {"links": 50, "rechts": 48}
       print(motor["links"])
       print(motor.get("mitte", 0))   # mit Ersatzwert, kein Fehler
       ''',
       suchen=['Die letzte Zeile ist nur der Schlüssel, z. B. `KeyError: \'Links\'`. Mit `print(motor.keys())` alle vorhandenen Schlüssel anzeigen und vergleichen.',
               'Auf Anführungszeichen achten: `KeyError: 1` ist die Zahl, `KeyError: \'1\'` der Text.'],
       fallstricke=['`.get()` versteckt Tippfehler. Nur nutzen, wenn ein fehlender Schlüssel wirklich erlaubt ist.'],
       robotik='ROS-2-Parameter und YAML-Konfigurationen landen oft als Dictionary. Ein KeyError heißt dort meist: Parameter in der YAML falsch geschrieben oder falsch eingerückt.',
       verwandt=[('indexerror', 'geschwister')])

fehler('dict-changed-size', 'RuntimeError', 'fehler-sammlungen', 'Sammlung während der Schleife verändert',
       alias=['dictionary changed size during iteration'],
       kurz='Allgemeiner Laufzeitfehler. Am häufigsten: Ein Dictionary oder Set wird verändert, während eine Schleife darüber läuft.',
       ursache='Beim Durchlaufen merkt sich Python die Position. Wird gleichzeitig etwas hinzugefügt oder gelöscht, stimmt die Position nicht mehr.',
       vorstellen='Du zählst Leute in einer Schlange, während vorne welche gehen und hinten neue kommen.',
       code='''
       sensoren = {"vorne": 12, "hinten": 0, "links": 30}
       for name, wert in sensoren.items():
           if wert == 0:
               del sensoren[name]
       ''',
       korr='''
       sensoren = {"vorne": 12, "hinten": 0, "links": 30}
       for name, wert in list(sensoren.items()):
           if wert == 0:
               del sensoren[name]
       print(sensoren)
       ''',
       korr_text='`list(...)` macht vorher eine Kopie, über die die Schleife läuft. Oder neu aufbauen: `{k: v for k, v in sensoren.items() if v != 0}`.',
       suchen=['In der Schleife aus dem Traceback nach `del`, `.pop()`, `.append()` oder `[neu] =` an derselben Sammlung suchen.'],
       fallstricke=['Bei Listen gibt es keinen Fehler, aber Elemente werden still übersprungen. Das ist noch tückischer.'],
       verwandt=[('keyerror', 'geschwister')])

# ---------------------------------------------------------------- Dateien und Daten
fehler('filenotfounderror', 'FileNotFoundError', 'fehler-dateien', 'Datei oder Ordner nicht gefunden',
       alias=['No such file or directory', 'Errno 2'],
       kurz='Der Pfad zeigt ins Leere. Meist stimmt die Datei, aber Python sucht im **falschen Ordner**.',
       ursache='- Relativer Pfad wie `daten.csv` gilt vom **Arbeitsordner** aus, also von dort, wo du `python` gestartet hast, nicht vom Ordner des Skripts\n- Tippfehler, falsche Endung (`.txt` gegen `.csv`, Windows blendet Endungen aus)\n- Backslash-Falle unter Windows (`"C:\\neu"`)',
       vorstellen='Du sagst „Die Datei liegt im Schrank“, meinst aber den Schrank in deinem Zimmer. Python steht gerade in der Küche.',
       code='''
       with open("messung.csv") as f:
           print(f.read())
       ''',
       korr='''
       from pathlib import Path

       ordner = Path(__file__).parent      # Ordner des Skripts
       datei = ordner / "messung.csv"
       print(datei.exists())
       ''',
       korr_text='Pfade relativ zum Skript bauen, dann ist egal, von wo aus du startest.',
       suchen=['Die Meldung zeigt den Pfad, den Python versucht hat. Dazu ausgeben, wo Python gerade steht: `import os; print(os.getcwd())`.',
               'Im Terminal mit `ls` (Linux) oder `dir` (Windows) prüfen, ob die Datei dort wirklich liegt und wie sie genau heißt.'],
       robotik='In ROS 2 startet `ros2 launch` die Knoten in einem anderen Arbeitsordner. Dateien wie Karten oder Modelle darum über `get_package_share_directory("mein_paket")` finden.',
       merke='Relativer Pfad = vom Startordner aus, nicht vom Skript aus.',
       verwandt=[('permissionerror', 'geschwister')])

fehler('permissionerror', 'PermissionError', 'fehler-dateien', 'Keine Berechtigung',
       alias=['Permission denied', 'Errno 13'],
       kurz='Die Datei oder das Gerät existiert, aber dein Benutzer darf es nicht öffnen, schreiben oder ausführen.',
       ursache='- Datei ist in einem anderen Programm geöffnet (Windows, z. B. CSV in Excel)\n- Systemordner ohne Schreibrecht\n- Linux: serieller Port `/dev/ttyUSB0` gehört der Gruppe `dialout`, und du bist nicht drin\n- Ordner statt Datei angegeben',
       vorstellen='Die Tür ist da, du stehst davor, aber dein Schlüssel passt nicht.',
       code=None, korr=None,
       suchen=['Pfad aus der Meldung ansehen. Unter Linux mit `ls -l pfad` prüfen, wem die Datei gehört und welche Rechte sie hat.',
               'Unter Windows das andere Programm schließen, das die Datei offen hat.',
               'Nicht reflexartig `sudo python` nehmen. Das löst das Symptom und erzeugt neue Probleme (Dateien gehören danach root).'],
       robotik='Arduino oder Lidar am Raspberry Pi: `sudo usermod -aG dialout $USER`, danach einmal ab- und wieder anmelden. Dann klappt `/dev/ttyUSB0` ohne sudo.',
       verwandt=[('filenotfounderror', 'geschwister'), ('befehl-nicht-gefunden', 'geschwister')])
E[-1]["beispiel"] = {"code": 'import serial\nport = serial.Serial("/dev/ttyUSB0", 115200)',
                     "ausgabe": "Traceback (most recent call last):\n  File \"main.py\", line 2, in <module>\n    port = serial.Serial(\"/dev/ttyUSB0\", 115200)\n  …\nserial.serialutil.SerialException: [Errno 13] could not open port /dev/ttyUSB0: [Errno 13] Permission denied: '/dev/ttyUSB0'",
                     "text": "Typische Ausgabe auf dem Raspberry Pi (gekürzt). Die Bibliothek verpackt den PermissionError in ihre eigene Fehlerklasse, `Errno 13` verrät ihn."}
E[-1]["korrektur"] = {"code": "sudo usermod -aG dialout $USER\n# abmelden, wieder anmelden\ngroups        # dialout muss jetzt dabei sein"}

fehler('unicodedecodeerror', 'UnicodeDecodeError', 'fehler-dateien', 'Datei hat einen anderen Zeichensatz',
       alias=['codec can\'t decode'],
       kurz='Python liest die Datei als UTF-8, sie ist aber anders gespeichert (oft Windows-1252 oder Latin-1, etwa bei Umlauten aus Excel).',
       ursache='- CSV aus Excel oder einem älteren Messgerät\n- Binärdatei (Bild, `.xlsx`) im Textmodus geöffnet',
       vorstellen='Ein Brief in Kurzschrift. Die Buchstaben sind da, aber du liest sie mit dem falschen Alphabet.',
       code='''
       with open("werte.csv", encoding="utf-8") as f:
           print(f.read())
       ''',
       korr='''
       with open("werte.csv", encoding="cp1252") as f:
           print(f.read())
       ''',
       extra={"werte.csv": "Temperatur;Größe\n21,5;klein\n".encode("cp1252")},
       suchen=['`byte 0xf6` und ähnliche Werte stehen oft für Umlaute (`0xf6` ist ö in Windows-1252).',
               'Datei in VS Code öffnen: Unten rechts steht der erkannte Zeichensatz. Dort kann man auch „Save with Encoding → UTF-8“ wählen.'],
       fallstricke=['`encoding="utf-8"` beim Schreiben immer angeben. Unter Windows ist sonst der Standard ein anderer als unter Linux.'],
       verwandt=[('filenotfounderror', 'geschwister')])

fehler('jsondecodeerror', 'JSONDecodeError', 'fehler-dateien', 'Kein gültiges JSON',
       alias=['json.decoder.JSONDecodeError', 'Expecting value'],
       kurz='`json.loads()` oder `json.load()` bekommt Text, der kein gültiges JSON ist. Ist ein Sonderfall von `ValueError`.',
       ursache="- Komma nach dem letzten Element\n- einfache statt doppelte Anführungszeichen (`'x'` statt `\"x\"`)\n- `True`/`None` (Python) statt `true`/`null` (JSON)\n- Antwort ist leer oder eine HTML-Fehlerseite statt JSON",
       vorstellen='Ein Formular mit festen Kästchen. Ein Kreuz außerhalb der Kästchen kann die Maschine nicht lesen.',
       code='''
       import json
       text = '{"links": 50, "rechts": 48,}'
       daten = json.loads(text)
       ''',
       korr='''
       import json
       text = '{"links": 50, "rechts": 48}'
       daten = json.loads(text)
       print(daten["links"])
       ''',
       varianten=[
           {"meldung": "Illegal trailing comma before end of object", "text": "Komma nach dem letzten Eintrag (ab Python 3.13 so benannt)."},
           {"meldung": "Expecting property name enclosed in double quotes", "text": "Schlüssel in einfachen Anführungszeichen, oder (ältere Pythons) Komma am Ende."},
           {"meldung": "Expecting value: line 1 column 1 (char 0)", "text": "Text ist leer oder kein JSON (z. B. eine HTML-Seite)."},
           {"meldung": "Extra data", "text": "Nach dem JSON-Objekt kommt noch mehr Text, z. B. zwei Objekte hintereinander."},
       ],
       suchen=['Die vielen Zeilen aus `json/decoder.py` sind Pythons eigener Code. Überspringen, bis wieder `main.py` kommt: Dort steht dein Aufruf.',
               'Die Meldung nennt Zeile, Spalte und `char`-Position. Dort im Text nachsehen, das Zeichen direkt davor ist meist schuld.',
               '`Expecting value: line 1 column 1 (char 0)` heißt fast immer: Der Text ist leer oder gar kein JSON. Vorher `print(repr(text[:200]))`.'],
       robotik='Bei REST-Aufrufen (`requests.get(...).json()`) kommt dieser Fehler, wenn der Server einen Fehler als HTML schickt. Vorher `antwort.status_code` prüfen.',
       verwandt=[('valueerror', 'teil-von')])

# ---------------------------------------------------------------- Programmablauf
fehler('recursionerror', 'RecursionError', 'fehler-ablauf', 'Funktion ruft sich endlos selbst auf',
       alias=['maximum recursion depth exceeded'],
       kurz='Eine Funktion ruft sich immer wieder selbst auf, bis Pythons Grenze (etwa 1000 Ebenen) erreicht ist.',
       ursache='- Abbruchbedingung fehlt oder wird nie erreicht\n- zwei Funktionen rufen sich gegenseitig auf\n- eine Eigenschaft (`@property`) ruft sich aus Versehen selbst auf',
       vorstellen='Zwei Spiegel gegenüber: Das Bild wiederholt sich endlos, bis es zu klein zum Sehen ist.',
       code='''
       def countdown(n):
           print(n)
           countdown(n - 1)

       countdown(3)
       ''',
       korr='''
       def countdown(n):
           if n < 0:
               return
           print(n)
           countdown(n - 1)

       countdown(3)
       ''',
       suchen=['Der Traceback zeigt dieselbe Zeile immer wieder und `[Previous line repeated … more times]`. Das ist die Funktion, die kein Ende findet.',
               'In ihr die Abbruchbedingung suchen: Gibt es ein `return` vor dem Selbstaufruf, und wird es wirklich erreicht?'],
       verwandt=[('keyboardinterrupt', 'geschwister')])
# Die Ausgabe ist sehr lang: Mitte kürzen
_b = E[-1]["beispiel"]
_z = _b["ausgabe"].split('\n')
_tb = _z.index('Traceback (most recent call last):')
_b["ausgabe"] = '\n'.join(['3', '2', '1', '0', '-1', '…', 'bis etwa -990', '…'] + _z[_tb:])

fehler('keyboardinterrupt', 'KeyboardInterrupt', 'fehler-ablauf', 'Abbruch mit Strg+C',
       alias=['Strg+C', 'Ctrl+C'],
       kurz='Du hast im Terminal Strg+C gedrückt. Python bricht ab und zeigt, wo das Programm gerade war. Kein Programmierfehler.',
       ursache='- absichtlich abgebrochen\n- Programm hing in einer Endlosschleife oder wartete auf Eingabe, und du hast abgebrochen',
       vorstellen='Der Not-Aus-Knopf. Der Traceback ist hier nur das Protokoll, wo die Maschine gerade stand.',
       code='''
       import time
       while True:
           print("messe …")
           time.sleep(1)
       ''', korr='''
       import time
       try:
           while True:
               print("messe …")
               time.sleep(1)
       except KeyboardInterrupt:
           print("Beendet, Motor aus")
       ''',
       ausgabe='messe …\nmesse …\n^CTraceback (most recent call last):\n  File "main.py", line 4, in <module>\n    time.sleep(1)\n    ~~~~~~~~~~^^^\nKeyboardInterrupt',
       korr_ausgabe='messe …\nmesse …\n^CBeendet, Motor aus',
       suchen=['Nützlicher Trick: Hängt ein Programm, Strg+C drücken. Der Traceback zeigt dann genau, **wo** es hängt (welche Schleife, welches Warten).'],
       fallstricke=['`KeyboardInterrupt` erbt nicht von `Exception`. Ein `except Exception:` fängt Strg+C darum nicht ab, gut so.'],
       robotik='Strg+C ist der normale Weg, einen ROS-2-Knoten zu stoppen. Im `finally`-Block Motoren auf 0 setzen, bevor das Programm endet.',
       verwandt=[('try-except', 'braucht')])

fehler('assertionerror', 'AssertionError', 'fehler-ablauf', 'Eine Annahme im Code stimmt nicht',
       alias=['assert'],
       kurz='`assert bedingung` prüft eine Annahme. Ist sie falsch, gibt es diesen Fehler. Häufig in Tests.',
       ursache='- ein Test schlägt fehl (`pytest`)\n- ein Wert ist anders als der Programmierer angenommen hat',
       vorstellen='Ein Kontrollpunkt beim Lauf: „Hier müsstest du mindestens 5 km geschafft haben.“ Stimmt es nicht, wird abgebrochen.',
       code='''
       def mittelwert(werte):
           return sum(werte) / len(werte)

       assert mittelwert([2, 4]) == 3
       assert mittelwert([1, 2]) == 1, "Mittelwert falsch"
       ''', korr=None,
       suchen=['Die Zeile mit `assert` im Traceback zeigt die Annahme. Den Ausdruck links und rechts vom `==` einzeln ausgeben.',
               'pytest zeigt die beiden Werte sogar direkt an (`assert 1.5 == 1`).'],
       fallstricke=['`assert` nicht für Eingaben von außen nutzen. Mit `python -O` werden alle asserts übersprungen. Dafür `raise ValueError`.'],
       verwandt=[('raise', 'geschwister')])

fehler('coroutine-never-awaited', "coroutine … was never awaited", 'fehler-ablauf', 'Koroutine aufgerufen, aber nicht gestartet', art='begriff',
       alias=['was never awaited', 'never awaited'],
       kurz='Eine `async def`-Funktion wurde ohne `await` aufgerufen. Sie läuft dann gar nicht, Python warnt nur am Ende.',
       ursache='Der Aufruf einer Koroutine erzeugt nur ein Koroutinen-Objekt. Erst `await`, `asyncio.run()` oder `asyncio.create_task()` startet sie.',
       vorstellen='Du schreibst einen Auftrag auf einen Zettel, gibst ihn aber nie ab. Er liegt da, nichts passiert.',
       code='''
       import asyncio

       async def lade():
           await asyncio.sleep(0.1)
           print("geladen")

       async def main():
           lade()           # await fehlt

       asyncio.run(main())
       ''',
       korr='''
       import asyncio

       async def lade():
           await asyncio.sleep(0.1)
           print("geladen")

       async def main():
           await lade()

       asyncio.run(main())
       ''',
       suchen=['Kein Absturz, nur eine `RuntimeWarning`. Die Meldung nennt die Funktion und die Zeile. Dort `await` davorsetzen.',
               'Wird stattdessen mit dem Ergebnis gerechnet, kommt oft ein `TypeError` mit `coroutine` im Text. Gleiche Ursache.'],
       robotik='Passt zu Verteilte Software: `asyncio.gather()` und `await` aus der Vorlesung.',
       verwandt=[('warnung', 'teil-von')])

# ---------------------------------------------------------------- Terminal und Umgebung
fehler('befehl-nicht-gefunden', 'command not found', 'fehler-terminal', 'Das Terminal kennt den Befehl nicht', art='begriff',
       alias=['wird nicht als interner oder externer Befehl', 'is not recognized as an internal or external command', 'Der Befehl wurde nicht gefunden'],
       kurz='Noch kein Python-Fehler: Die Shell findet das Programm nicht, das du starten willst.',
       ursache='- Python ist nicht installiert oder nicht im `PATH`\n- Linux und Raspberry Pi: Befehl heißt `python3`, nicht `python`\n- Windows: Befehl heißt `py` oder `python`\n- venv nicht aktiviert (für Werkzeuge wie `pytest` oder `uvicorn`)\n- ROS 2: `source /opt/ros/jazzy/setup.bash` vergessen, dann fehlt `ros2`',
       vorstellen='Du rufst im Telefonbuch nach einem Namen, der dort nicht eingetragen ist. Der `PATH` ist das Telefonbuch.',
       code='python main.py', korr=None,
       ausgabe='bash: python: command not found\n\n# Windows (PowerShell):\npython : Die Benennung "python" wurde nicht als Name eines Cmdlet, einer Funktion,\neiner Skriptdatei oder eines ausführbaren Programms erkannt.',
       text='Hier läuft noch gar kein Python. Darum gibt es auch keinen Traceback.',
       suchen=['Prüfen, ob es den Befehl gibt: `which python3` (Linux) oder `where python` (Windows).',
               'Unter Linux `python3` statt `python` probieren.',
               'Für Werkzeuge aus einem venv: erst `source .venv/bin/activate` (Linux) bzw. `.venv\\Scripts\\activate` (Windows).'],
       merke='Kein Traceback = Python lief noch gar nicht. Das Problem liegt in der Shell.',
       verwandt=[('exit-code', 'geschwister'), ('modulenotfounderror', 'geschwister')])

fehler('externally-managed', 'externally-managed-environment', 'fehler-terminal', 'pip verweigert die Installation ins System-Python', art='begriff',
       kurz='Neuere Linux-Systeme (Ubuntu ab 23.04, Raspberry Pi OS Bookworm) erlauben `pip install` nicht direkt ins System-Python.',
       ursache='Das System selbst braucht sein Python für eigene Werkzeuge. Pakete von pip könnten diese kaputt machen. Darum soll man eine eigene Umgebung (venv) nutzen.',
       vorstellen='Der Hausmeister lässt dich nicht an die Heizungsanlage des ganzen Hauses. Für deine Wohnung bekommst du einen eigenen Heizkörper (venv).',
       code='pip install pyserial', korr='python3 -m venv .venv\nsource .venv/bin/activate\npython -m pip install pyserial',
       ausgabe='error: externally-managed-environment\n\n× This environment is externally managed\n╰─> To install Python packages system-wide, try apt install\n    python3-xyz, where xyz is the package you are trying to\n    install.\n    …',
       korr_ausgabe='',
       suchen=['Die Meldung schlägt selbst Wege vor: `apt install python3-…` oder ein venv. Für eigene Projekte immer das venv.'],
       fallstricke=['`--break-system-packages` macht die Meldung weg, aber genau das soll man nicht tun.'],
       robotik='Mit ROS 2 auf Ubuntu: Pakete, die ROS selbst braucht, über `apt` (`sudo apt install python3-serial`), eigene Zusatzpakete im venv.',
       verwandt=[('modulenotfounderror', 'geschwister')])

fehler('exit-code', 'Exit-Code', 'fehler-terminal', 'Die Zahl, mit der ein Programm endet', art='begriff',
       alias=['exit code', 'returncode', 'exited with code', 'process has died'],
       kurz='Jedes Programm meldet beim Ende eine Zahl. **0** heißt alles gut, alles andere heißt Fehler. Python endet nach einem Traceback mit **1**.',
       ursache='Andere Programme und Skripte (Shell, `colcon`, `ros2 launch`, GitHub Actions) lesen nur diese Zahl, nicht den Text. Darum steht dort oft nur „exit code 1“, und der eigentliche Fehler steht weiter oben.',
       vorstellen='Die Ampel nach einer Prüfung: grün (0) oder rot (nicht 0). Warum es rot ist, steht im Prüfbericht darüber.',
       code='python3 main.py\necho $?', korr=None,
       ausgabe='Traceback (most recent call last):\n  …\nZeroDivisionError: division by zero\n1',
       text='`echo $?` (Linux) bzw. `echo $LASTEXITCODE` (PowerShell) zeigt den Exit-Code des letzten Befehls.',
       suchen=['Steht nur „exit code 1“ oder „process has died“: in der Ausgabe **nach oben** scrollen bis zum `Traceback`.',
               'Bekannte Codes: `1` allgemeiner Fehler, `2` falsche Befehlszeile, `127` Befehl nicht gefunden, `130` Strg+C, `-11` bzw. `139` Speicherfehler (Segmentation fault, meist in C-Bibliotheken).'],
       robotik="In `ros2 launch` heißt es z. B. `[ERROR] [mein_knoten-1]: process has died [pid 4242, exit code 1]`. Der Traceback des Knotens steht ein paar Zeilen darüber.",
       verwandt=[('traceback', 'braucht'), ('befehl-nicht-gefunden', 'geschwister')])

if __name__ == '__main__':
    out = {"hinweis": "Eingebautes Glossar (Funktionen, Klassen, Adressen, Protokolle, Befehle, Fachbegriffe, Fehlermeldungen), Format siehe MODULFORMAT.md. Einträge aus Vorlesungsunterlagen kommen ins Modulpaket (Feld begriffe). Die Python-Fehler erzeugt werkzeuge/python_fehler.py, Ausgaben aus Python " + sys.version.split()[0] + ".",
           "felder": FELDER, "begriffe": E}
    json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(E), 'Einträge')
