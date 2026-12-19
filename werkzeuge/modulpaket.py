#!/usr/bin/env python3
"""Baut aus einem Modulordner ein Modulpaket (eine JSON-Datei), das die App per Link oder Datei importiert.

Aufruf:
  python3 werkzeuge/modulpaket.py <modul-ordner> [--meta modul.json] [-o pakete/<id>.json]

Der Ordner enthält <stufe>.json (beginner, fortgeschritten, experte), optional tree.json
und optional szenarien.json (Terminal-Storylines, gleiches Format wie content/terminal/szenarien.json)
sowie formeln.json (Formel-Erklärungen, gleiches Format wie content/formeln.json)
und begriffe.json (Glossar, gleiches Format wie content/begriffe.json).
Die Moduldaten (id, title, icon, group, levels, baum) stehen in modul.json im Ordner
oder werden aus content/topics.json übernommen, wenn der Ordner unter content/ liegt.
"""
import argparse, json, pathlib, sys

STUFEN = ("beginner", "fortgeschritten", "experte")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ordner")
    ap.add_argument("--meta")
    ap.add_argument("-o", "--out")
    ap.add_argument("--version", default="1")
    a = ap.parse_args()
    d = pathlib.Path(a.ordner)
    meta_path = pathlib.Path(a.meta) if a.meta else d / "modul.json"
    if meta_path.exists():
        topic = json.loads(meta_path.read_text(encoding="utf-8"))
    else:
        topics = json.loads((d.parent / "topics.json").read_text(encoding="utf-8"))["topics"]
        topic = next((t for t in topics if t["id"] == d.name), None)
        if not topic:
            sys.exit(f"Keine modul.json in {d} und kein Eintrag {d.name} in topics.json")
    files = {}
    for s in STUFEN:
        f = d / f"{s}.json"
        if f.exists():
            files[f.name] = json.loads(f.read_text(encoding="utf-8"))
    if (d / "tree.json").exists():
        files["tree.json"] = json.loads((d / "tree.json").read_text(encoding="utf-8"))
        topic["baum"] = True
    topic.setdefault("levels", {s: ("fertig" if f"{s}.json" in files else "geplant") for s in STUFEN})
    for s, st in topic["levels"].items():
        if st == "fertig" and f"{s}.json" not in files:
            sys.exit(f"Stufe {s} ist fertig, aber {s}.json fehlt")
    pack = {"format": "robolernen-modul", "version": str(topic.pop("version", a.version)), "topic": topic, "files": files}
    if (d / "szenarien.json").exists():
        pack["szenarien"] = json.loads((d / "szenarien.json").read_text(encoding="utf-8"))["szenarien"]
    if (d / "formeln.json").exists():
        pack["formeln"] = json.loads((d / "formeln.json").read_text(encoding="utf-8"))["formeln"]
    if (d / "begriffe.json").exists():
        gl = json.loads((d / "begriffe.json").read_text(encoding="utf-8"))
        pack["begriffe"] = gl["begriffe"]
        if gl.get("felder"):
            pack["felder"] = gl["felder"]
    out = pathlib.Path(a.out or f"pakete/{topic['id']}.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(pack, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{out} geschrieben: {len(files)} Dateien, {len(pack.get('szenarien', []))} Szenarien, {len(pack.get('formeln', []))} Formeln, {len(pack.get('begriffe', []))} Begriffe")

if __name__ == "__main__":
    main()
