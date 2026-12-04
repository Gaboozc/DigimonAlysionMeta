#!/usr/bin/env python3
"""Une data/*.json en data/bundle.js (window.ALYSION) y calcula estadísticas derivadas.

Uso:  python3 -I scripts/bundle.py [carpeta_data]
"""
import json
import os
import sys
from collections import defaultdict

D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "data")
load = lambda n: json.load(open(os.path.join(D, n), encoding="utf-8"))
cards, packs, decks, meta = load("cards.json"), load("packs.json"), load("decks.json"), load("meta.json")
byId = {c["id"]: c for c in cards}

# Sobres prioritarios de cada arquetipo: los que contienen sus cartas clave,
# ordenados por el valor en CP de esas cartas (lo más caro de conseguir primero).
for a in meta["archetypes"]:
    weight = defaultdict(int)
    for k in dict.fromkeys(a.get("keyCards", [])):
        c = byId.get(k)
        for p in (c or {}).get("packs", []):
            weight[p] += c.get("craft") or 0
    if weight:
        a["packs"] = sorted(weight, key=lambda p: -weight[p])

# Mazos -> arquetipo (por nombre del mazo)
for d in decks:
    d["archetype_id"] = None
    for a in meta["archetypes"]:
        if any(m.lower() in d["name"].lower() for m in a.get("deckMatch", [])):
            d["archetype_id"] = a["id"]
            break
    cp = 0
    unknown = 0
    curve = defaultdict(int)
    colors = defaultdict(int)
    types = defaultdict(int)
    for line in d["cards"]:
        c = byId.get(line["id"])
        if not c:
            unknown += line["qty"]
            continue
        cp += (c.get("craft") or 0) * line["qty"]
        if c["type"] == "Digi-Egg":
            types["Digi-Egg"] += line["qty"]
            continue
        types[c["type"]] += line["qty"]
        key = f"Lv.{c['level']}" if c.get("level") else c["type"]
        curve[key] += line["qty"]
        for col in c["colors"][:1]:
            colors[col] += line["qty"]
    d["stats"] = {"cp": cp, "unknown": unknown, "curve": curve, "colors": colors, "types": types}

# Uso de cartas en el meta (cuántos mazos la juegan y copias medias)
use = defaultdict(lambda: {"decks": 0, "copies": 0, "archetypes": set()})
for d in decks:
    for line in d["cards"]:
        u = use[line["id"]]
        u["decks"] += 1
        u["copies"] += line["qty"]
        if d["archetype_id"]:
            u["archetypes"].add(d["archetype_id"])
usage = {k: {"decks": v["decks"], "copies": v["copies"], "archetypes": sorted(v["archetypes"])} for k, v in use.items()}

missing = sorted({l["id"] for d in decks for l in d["cards"] if l["id"] not in byId})
bad_keys = [(a["id"], k) for a in meta["archetypes"] for k in a.get("keyCards", []) + ([a["keyCard"]] if a.get("keyCard") else []) if k not in byId]

bundle = {"cards": cards, "packs": packs, "decks": decks, "meta": meta, "usage": usage}
with open(os.path.join(D, "bundle.js"), "w", encoding="utf-8") as f:
    f.write("/* Generado por scripts/bundle.py — no editar a mano */\nwindow.ALYSION=")
    json.dump(bundle, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")
print(f"bundle: {len(cards)} cartas, {len(packs)} sobres, {len(decks)} mazos")
print("mazos sin arquetipo:", [d["name"] for d in decks if not d["archetype_id"]])
print("cartas de mazos que no están en la base:", missing)
print("cartas clave no encontradas:", bad_keys)
