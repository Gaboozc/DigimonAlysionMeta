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

# Listas añadidas a mano en meta.json (extraDecks): se suman a las descargadas.
known = {d["id"] for d in decks}
for d in meta.get("extraDecks", []):
    if d["id"] not in known:
        decks.append(dict(d))

# Mazos de entrada (EN) con lista en meta.json (shop.entryDecks[].list): sustituyen a los de packs.json,
# que para EN-01/EN-03 traían los mazos físicos ST-7/ST-8, no los del juego.
# Lo mismo para los mazos de inicio (shop.starterLists) y los del Modo Historia (shop.storyLists).
packByCode = {p["code"]: p for p in packs}
shop = meta.get("shop", {})
premades = [dict(d, kind="entry") for d in shop.get("entryDecks", [])]
premades += [dict(d, code=code, kind="starter", name=(packByCode.get(code) or {}).get("name", code)) for code, d in shop.get("starterLists", {}).items()]
premades += [dict(d, code=code, kind="story") for code, d in shop.get("storyLists", {}).items()]
for d in premades:
    lst = d.get("list")
    if not lst:
        continue
    code, rows = d["code"], lst["main"] + lst["eggs"]
    bad = [cid for cid, _ in rows if cid not in byId]
    if bad:
        print(f"{code}: cartas que no están en la base: {bad}")
    ids = list(dict.fromkeys(cid for cid, _ in rows if cid in byId))
    old = packByCode.get(code)
    for c in cards:
        if code in c.get("packs", []):
            c["packs"] = [x for x in c["packs"] if x != code]
    for cid in ids:
        byId[cid].setdefault("packs", [])
        if code not in byId[cid]["packs"]:
            byId[cid]["packs"].append(code)
    pack = {"code": code, "name": d["name"], "kind": d["kind"], "description": old["description"] if old else "",
            "info": old["info"] if old else "", "rates": [], "cards": ids,
            "list": [{"id": cid, "qty": q} for cid, q in rows], "source": d.get("source", ""),
            "deckCode": d.get("deckCode")}
    if old:
        packs[packs.index(old)] = pack
    else:
        packs.append(pack)
    packByCode[code] = pack
    print(f"{code}: {sum(q for _, q in lst['main'])} + {sum(q for _, q in lst['eggs'])} huevos, {len(ids)} cartas distintas")
packs.sort(key=lambda p: (["booster", "starter", "entry", "story"].index(p["kind"]), p["code"]))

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
    # Gana la coincidencia más larga: «Omnimon Zwart Defeat» antes que «Omnimon».
    d["archetype_id"], best = None, 0
    for a in meta["archetypes"]:
        for m in a.get("deckMatch", []):
            if m.lower() in d["name"].lower() and len(m) > best:
                d["archetype_id"], best = a["id"], len(m)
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
    if d.get("proposal"):  # las propuestas de la web no cuentan como uso real en el meta
        continue
    for line in d["cards"]:
        u = use[line["id"]]
        u["decks"] += 1
        u["copies"] += line["qty"]
        if d["archetype_id"]:
            u["archetypes"].add(d["archetype_id"])
usage = {k: {"decks": v["decks"], "copies": v["copies"], "archetypes": sorted(v["archetypes"])} for k, v in use.items()}

missing = sorted({l["id"] for d in decks for l in d["cards"] if l["id"] not in byId})
bad_keys = [(a["id"], k) for a in meta["archetypes"] for k in a.get("keyCards", []) + ([a["keyCard"]] if a.get("keyCard") else []) if k not in byId]

# Matchups (meta.matchups): los arquetipos y cartas citados tienen que existir.
arch_ids = {a["id"] for a in meta["archetypes"]}
bad_mu = [(p["vs"], x) for p in meta.get("matchups", {}).get("plans", [])
          for x in [p["vs"], *p.get("counters", [])] if x not in arch_ids]
bad_mu += [(p["vs"], o) for p in meta.get("matchups", {}).get("plans", []) for n in p.get("notes", []) for o in n["vs"] if o not in arch_ids]
bad_mu += [(p["vs"], cid) for p in meta.get("matchups", {}).get("plans", []) for t in p.get("tech", []) for cid in t["cards"] if cid not in byId]

bad_feat = [f["id"] for f in meta.get("featuredDecks", []) if f["id"] not in {d["id"] for d in decks}]
print("destacados no encontrados:", bad_feat)
bundle = {"cards": cards, "packs": packs, "decks": decks, "meta": meta, "usage": usage}
with open(os.path.join(D, "bundle.js"), "w", encoding="utf-8") as f:
    f.write("/* Generado por scripts/bundle.py — no editar a mano */\nwindow.ALYSION=")
    json.dump(bundle, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")
print(f"bundle: {len(cards)} cartas, {len(packs)} sobres, {len(decks)} mazos")
print("mazos sin arquetipo:", [d["name"] for d in decks if not d["archetype_id"]])
print("cartas de mazos que no están en la base:", missing)
print("cartas clave no encontradas:", bad_keys)
print("matchups con referencias rotas:", bad_mu)

# Cache-busting: index.html pide cada archivo con ?v=<hash de su contenido>,
# para que el navegador descargue los datos nuevos en cuanto cambian.
import hashlib, re
root = os.path.dirname(os.path.abspath(D))
idx = os.path.join(root, "index.html")
if os.path.exists(idx):
    html = open(idx, encoding="utf-8").read()
    for rel in ("data/bundle.js", "assets/app.js", "assets/style.css"):
        p = os.path.join(root, rel)
        if os.path.exists(p):
            v = hashlib.sha1(open(p, "rb").read()).hexdigest()[:10]
            html = re.sub(r'(["\'])' + re.escape(rel) + r'(\?v=[0-9a-f]+)?\1', lambda m: f'{m.group(1)}{rel}?v={v}{m.group(1)}', html)
    open(idx, "w", encoding="utf-8").write(html)
    print("index.html: versiones actualizadas")
