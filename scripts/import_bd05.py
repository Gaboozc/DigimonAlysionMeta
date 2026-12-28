#!/usr/bin/env python3
"""Añade a data/ lo publicado con la Temporada 2: BD-05 (Battle of Omni), las promos P-028 a
P-040, los mazos de inicio ST-07/ST-08, las cartas ST10 y ED01 que usan mazos del meta, y las
listas de mazos de simbozz.gg y Game8.

Uso:  python3 -I scripts/import_bd05.py <carpeta_raw> data

<carpeta_raw> contiene:
  sb_recs.json     registros de la base de cartas de simbozz.gg (número, nombre, color,
                   tipo, nivel, rareza, sobre, variante de arte, texto resumido)
  dcio/<ID>.json   respuesta de https://digimoncard.io/api-public/search.php?card=<ID>
                   (texto completo de las cartas BT5, promos, ST10 y ED01; coincide con simbozz)
  simbozz/*.html   guías de mazo de https://simbozz.gg/digimon-alysion/decks/<slug>
  g8_decks.json    listas de Game8 leídas de sus páginas de mazo (id de artículo, nombre,
                   código de mazo, entradilla y cartas con cantidad)

Las 10 exclusivas de ALYSION (BD5-001 a BD5-010) no están en digimoncard.io: su texto
está transcrito a mano más abajo, a partir de la carta (imagen de simbozz.gg) y del
resumen de simbozz. Es contenido de terceros: solo se lee texto, nunca se ejecuta.
"""
import json
import os
import re
import sys

RAW, OUT = sys.argv[1], sys.argv[2]

RARITY = {"C": "Common", "U": "Uncommon", "R": "Rare", "SR": "Super Rare", "SEC": "Secret Rare", "P": "Promo"}
CRAFT = {"Common": (40, 10), "Uncommon": (80, 20), "Rare": (200, 50), "Super Rare": (800, 200), "Secret Rare": (2400, 600)}
TIMINGS = {
    "When Digivolving", "When Attacking", "On Play", "On Deletion", "Your Turn", "Opponent's Turn", "All Turns",
    "Main", "Security", "Start of Your Turn", "End of Your Turn", "Start of Your Main Phase", "End of Attack",
    "Once Per Turn", "Twice Per Turn", "Counter", "Hand", "Breeding", "End of Opponent's Turn",
    "Start of Opponent's Turn", "End of All Turns",
}


def segments(line):
    """'[When Attacking] ＜Draw 1＞ (Draw ...) texto' -> [['T',..],['K',..],['R',..],['x',..]]"""
    out = []

    def add(kind, text):
        if not text:
            return
        if out and out[-1][0] == kind == "x":
            out[-1][1] += text
        else:
            out.append([kind, text])

    pos = 0
    tok = re.compile(r"\[([^\]]+)\]|＜([^＞]+)＞|<([^<>]+)>")
    for m in tok.finditer(line):
        add("x", line[pos:m.start()])
        if m.group(1) is not None:
            name = m.group(1)
            if name in TIMINGS:
                add("T", name)
            else:  # [Diaboromon], [Wizard]...: referencias a nombres o rasgos
                add("x", name)
        else:
            add("K", m.group(2) or m.group(3))
            rest = line[m.end():]
            r = re.match(r"\s*(\([^()]*(?:\([^()]*\)[^()]*)*\))", rest)
            if r:
                add("R", r.group(1))
                pos = m.end() + r.end()
                continue
        pos = m.end()
    add("x", line[pos:])
    # espacios como en el resto de la base: el texto tras una etiqueta empieza con espacio
    for s in out:
        if s[0] != "x":
            s[1] = s[1].strip()
    return [s for s in out if s[1].strip()]


def paras(text):
    lines = [l.strip() for l in re.split(r"\r?\n", text or "") if l.strip()]
    return [p for p in (segments(l) for l in lines) if p]


def strip_prefix(text, prefix):
    t = (text or "").strip()
    return t[len(prefix):].strip() if t.startswith(prefix) else None


def effects_from_dcio(d, ctype):
    eff = {}
    main = d.get("main_effect") or ""
    src = d.get("source_effect") or ""
    inh = strip_prefix(main, "Inherited Effect")
    if inh is not None:
        if inh:
            eff["Inherited effect"] = paras(inh)
    elif main.strip():
        eff["Effect"] = paras(main)
    if d.get("xros_req"):
        eff.setdefault("Effect", []).insert(0, segments(d["xros_req"].strip()))
    sec = strip_prefix(src, "Security Effect")
    inh2 = strip_prefix(src, "Inherited Effect")
    if sec is not None:
        eff["Security effect"] = paras(sec)
    elif inh2 is not None:
        eff["Inherited effect"] = eff.get("Inherited effect", []) + paras(inh2)
    elif src.strip():
        key = "Security effect" if ctype in ("Option", "Tamer") or src.strip().startswith("[Security]") else "Inherited effect"
        eff[key] = eff.get(key, []) + paras(src)
    return {k: v for k, v in eff.items() if v}


def traits_from_dcio(d, ctype):
    if ctype in ("Option", "Tamer"):
        return []
    ts = [d.get("form"), d.get("attribute")] + [d.get(f"digi_type{n}" if n > 1 else "digi_type") for n in range(1, 6)]
    seen = []
    for t in ts:
        if t and t not in seen and t != "-":
            seen.append(t)
    return seen


# La API da una sola condición de digievolución. Las segundas, y los colores que faltan,
# están leídos de la imagen de cada carta.
EXTRA_DV = {
    "BT5-015": [(1, "Red Lv.5")], "BT5-019": [(2, "Red Lv.6")], "BT5-029": [(1, "Blue Lv.5")],
    "BT5-056": [(1, "Green Lv.6")], "BT5-083": [(3, "Red Lv.5")], "BT5-085": [(3, "White Lv.6")],
    "BT5-086": [(4, "Blue Lv.6")], "BT5-087": [(6, "Purple Lv.6")], "BT5-111": [(6, "Blue Lv.6")],
    "BT5-112": [(3, "Purple Lv.6")],
}


def digivolve_from_dcio(d, colors):
    if d["type"] != "Digimon" or d.get("evolution_cost") is None:
        return []
    color = d.get("evolution_color") or colors[0]
    level = d.get("evolution_level") or (d["level"] - 1)
    dv = [{"cost": d["evolution_cost"], "from": f"{color} Lv.{level}"}]
    return dv + [{"cost": c, "from": f} for c, f in EXTRA_DV.get(d["id"], [])]


# --- Exclusivas de ALYSION (texto transcrito de la carta) ------------------------------
BD5 = {
    "BD5-001": dict(name="Kapurimon", type="Digi-Egg", colors=["Purple"], traits=["In-Training", "Lesser"], level=2,
                    effects={"Inherited effect": "[Your Turn] While you have no other Digimon in play, this Digimon with the [Wizard] trait gets +2000 DP."}),
    "BD5-002": dict(name="Shoutmon (King Version)", type="Digimon", colors=["Red"], traits=["Champion", "Data", "Mini Dragon"], level=4, cost=5, dp=5000, dv=(2, "Red Lv.3"),
                    effects={"Effect": "[When Digivolving] ＜Blitz＞ (If your opponent has 1 or more memory, this Digimon may attack.)",
                             "Inherited effect": "[Your Turn] This Digimon with ＜Blitz＞ in its text gains ＜Piercing＞ (When this Digimon attacks and deletes your opponent's Digimon in battle, it checks security before the attack ends.)"}),
    "BD5-003": dict(name="Lotosmon", type="Digimon", colors=["Green"], traits=["Mega", "Data", "Fairy"], level=6, cost=11, dp=11000, dv=(3, "Green Lv.5"),
                    effects={"Effect": "[When Digivolving] Reveal the top 3 cards of your deck. Add 1 Digimon card with the [Vegetation] or [Fairy] trait among them to the hand. Return the rest to the bottom of the deck.\n[Your Turn] When this Digimon would digivolve into a [Rafflesimon], reduce the digivolution cost by 1.",
                             "Inherited effect": "When ＜Digi-Burst＞ trashes this card, 1 of your Digimon gains ＜Security A. +1＞ for the turn. (This Digimon checks 1 additional security card.)"}),
    "BD5-004": dict(name="Gabumon", type="Digimon", colors=["Black"], traits=["Rookie", "Virus", "Reptile"], level=3, cost=3, dp=2000, dv=(0, "Black Lv.2"),
                    effects={"Inherited effect": "When ＜Digi-Burst＞ trashes this card, 1 of your Digimon gains ＜Blocker＞ until your opponent's turn ends. (This Digimon can block in the blocker timing.)"}),
    "BD5-005": dict(name="Kotemon", type="Digimon", colors=["Purple"], traits=["Rookie", "Data", "Reptile"], level=3, cost=3, dp=1000, dv=(0, "Purple Lv.2"),
                    effects={"Effect": "[On Deletion] Reveal the top 5 cards of your deck. Add 1 [Mukuro Kasukabe] and 1 Digimon card with the [Wizard] trait among them to the hand. Return the rest to the bottom of the deck."}),
    "BD5-006": dict(name="Musyamon", type="Digimon", colors=["Purple"], traits=["Champion", "Virus", "Wizard"], level=4, cost=6, dp=5000, dv=(2, "Purple Lv.3"),
                    effects={"Effect": "[When Attacking] ＜Draw 1＞ (Draw 1 card from your deck), and trash 1 card in your hand.",
                             "Inherited effect": "＜Retaliation＞ (When only this Digimon is deleted in battle, delete the Digimon it battled.)"}),
    "BD5-007": dict(name="Karatenmon", type="Digimon", colors=["Purple"], traits=["Ultimate", "Virus", "Wizard"], level=5, cost=8, dp=7000, dv=(3, "Purple Lv.4"),
                    effects={"Effect": "[When Attacking] Gain 1 memory.",
                             "Inherited effect": "[When Attacking] [Once Per Turn] By deleting 1 of your other Digimon, this Digimon unsuspends."}),
    "BD5-008": dict(name="Tactimon", type="Digimon", colors=["Purple"], traits=["Mega", "Data", "Wizard"], level=6, cost=12, dp=12000, dv=(4, "Purple Lv.5"),
                    effects={"Effect": "[When Digivolving] Unsuspend this Digimon.\n[When Attacking] [Once Per Turn] Delete 1 of your opponent's level 4 or lower Digimon. Then, if you have no other Digimon, you may play 1 level 3 purple Digimon card from your trash without paying the cost. Any [On Play] effects on Digimon played with this effect don't activate."}),
    "BD5-009": dict(name="Mukuro Kasukabe", type="Tamer", colors=["Purple"], traits=["ALYSION"], cost=3,
                    effects={"Effect": "[Start of Your Main Phase] If you have a purple Digimon with [Wizard] in any of its traits, gain 1 memory.\n[Your Turn] While you have only 1 Digimon, all of your [Wizard] trait Digimon get +2000 DP.",
                             "Security effect": "[Security] Play this card without paying the cost."}),
    "BD5-010": dict(name="Warrior's Sword Flash", type="Option", colors=["Purple"], traits=[], cost=8,
                    effects={"Effect": "When this card would be used, if you have only 1 Digimon with the [Wizard] trait, reduce the use cost by 3.\n[Main] Delete 1 of your opponent's Digimon with the lowest level.",
                             "Security effect": "[Security] Activate this card's [Main] effects."}),
}

recs = json.load(open(os.path.join(RAW, "sb_recs.json"), encoding="utf-8"))
sb = {r["id"]: r for r in recs if r["art"] in ("regular", "promo")}
alt = {r["id"].split("_")[0] for r in recs if "_" in r["id"]}

new = []
# ST10 y ED01: no salen en sobres, pero las usan mazos del meta de simbozz.gg.
OTHER = [f"ST10-{n:02d}" for n in range(1, 16)] + ["ED01-01", "ED01-02", "ED01-09", "ED01-10"]
ids = [f"BT5-{n:03d}" for n in range(1, 113)] + [f"P-{n:03d}" for n in range(28, 41)] + OTHER
for cid in ids:
    d = next(x for x in json.load(open(os.path.join(RAW, "dcio", cid + ".json"), encoding="utf-8")) if x["id"] == cid)
    r = sb[cid]
    ctype = d["type"]
    rarity = "Promo" if cid.startswith("P-") else RARITY[json.loads(r["rarity"])]
    craft, dism = CRAFT.get(rarity, (None, None))
    colors = [c for c in (d.get("color"), d.get("color2")) if c]
    card = {
        "id": cid, "name": d["name"], "type": ctype, "rarity": rarity, "colors": colors,
        "traits": traits_from_dcio(d, ctype),
        "level": d.get("level"), "cost": d.get("play_cost"),
        "useCost": d.get("play_cost") if ctype == "Option" else None,
        "dp": d.get("dp"),
        "digivolve": digivolve_from_dcio(d, colors),
        "stats": {}, "craft": craft, "dismantle": dism,
        "effects": effects_from_dcio(d, ctype),
        "image": f"https://images.digimoncard.io/images/cards/{cid}.jpg",
        "altArt": cid in alt,
    }
    if cid.startswith("BT5-"):
        card["packs"] = ["BD-05"]
    new.append(card)

for cid, b in BD5.items():
    ctype = b["type"]
    new.append({
        "id": cid, "name": b["name"], "type": ctype, "rarity": None, "colors": b["colors"], "traits": b["traits"],
        "level": b.get("level"), "cost": b.get("cost"), "useCost": b.get("cost") if ctype == "Option" else None,
        "dp": b.get("dp"),
        "digivolve": [{"cost": b["dv"][0], "from": b["dv"][1]}] if "dv" in b else [],
        "stats": {}, "craft": None, "dismantle": None,
        "effects": {k: paras(v) for k, v in b["effects"].items()},
        "image": f"https://assets.simbozz.gg/Digimon_Alysion/{cid}.webp",
        "altArt": cid in alt, "packs": ["BD-05"],
    })

# --- cards.json -------------------------------------------------------------------------
path = os.path.join(OUT, "cards.json")
cards = json.load(open(path, encoding="utf-8"))
have = {c["id"] for c in cards}
cards = sorted([c for c in cards if c["id"] not in {n["id"] for n in new}] + new, key=lambda c: c["id"])
json.dump(cards, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"cards.json: {len(new)} cartas de BD-05/promos/ST10/ED01 ({sum(1 for n in new if n['id'] not in have)} nuevas), total {len(cards)}")

# --- packs.json -------------------------------------------------------------------------
SLOTS = {"Common": 55.8, "Uncommon": 24.0, "Rare": 15.0, "Super Rare": 4.0, "Secret Rare": 0.5}
pack_cards = [n for n in new if "BD-05" in n.get("packs", [])]
rates = []
for rar, slot in SLOTS.items():
    cnt = sum(1 for n in pack_cards if n["rarity"] == rar)
    if cnt:
        per = slot / cnt
        rates.append({"rarity": rar, "count": cnt, "slot": f"{slot:.1f}%", "perCardSlot": f"{per:.3f}%",
                      "perCardPack": f"{(1 - (1 - per / 100) ** 6) * 100:.2f}%"})
pack = {
    "code": "BD-05", "name": "Battle of Omni", "kind": "booster",
    "description": "New Omnimon variants, Shoutmon DX, LordKnightmon and support for existing decks. ALYSION originals: Tactimon & Mukuro Kasukabe.",
    "info": f"{len(pack_cards)} cards · 6 cards per pack · 100 DigiGems, 500 Coins or 1 pack ticket",
    "rates": rates, "cards": [n["id"] for n in pack_cards],
}
ppath = os.path.join(OUT, "packs.json")
packs = [p for p in json.load(open(ppath, encoding="utf-8")) if p["code"] != "BD-05"]
idx = max(i for i, p in enumerate(packs) if p["kind"] == "booster") + 1
packs.insert(idx, pack)

# Mazos de inicio ST-07 y ST-08, a la venta en la Tienda desde la Temporada 2 (23-12-2026).
# Game8 aún no publica su lista: la ficha lleva las cartas ST7/ST8, como ST-01 a ST-06.
# Hasta ahora sus cartas colgaban de EN-01/EN-03 de MetaAlysion, que en el juego son otros mazos.
byid = {c["id"]: c for c in cards}
for code, name, prefix, g8code in (("ST-07", "Gallantmon", "ST7", "102616257"), ("ST-08", "UlforceVeedramon", "ST8", "102622398")):
    ids_st = sorted(i for i in byid if i.startswith(prefix + "-"))
    for i in ids_st:
        byid[i]["packs"] = [code]
    packs = [p for p in packs if p["code"] != code]
    packs.append({"code": code, "name": name, "kind": "starter", "description": "",
                  "info": f"Código de mazo (Game8): {g8code}", "rates": [], "cards": ids_st})
    print(f"packs.json: {code} {name} con {len(ids_st)} cartas")
for p in packs:
    if p["code"] in ("EN-01", "EN-03") and all(i.startswith(("ST7-", "ST8-")) for i in p["cards"]):
        p["cards"] = []  # la lista real del juego la pone meta.json (shop.entryDecks)
json.dump(cards, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(packs, open(ppath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"packs.json: BD-05 con {len(pack_cards)} cartas")

# --- mazos nuevos de simbozz.gg (mismo parser que scripts/build_data.py) -----------------
import html as htmllib  # noqa: E402


def clean(s):
    s = re.sub(r"<!-- -->", "", s)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", " ", htmllib.unescape(s)).strip()


sdir = os.path.join(RAW, "simbozz")
dpath = os.path.join(OUT, "decks.json")
decks = json.load(open(dpath, encoding="utf-8"))
known = {c["id"] for c in cards}
added = []
for f in sorted(os.listdir(sdir)) if os.path.isdir(sdir) else []:
    h = open(os.path.join(sdir, f), encoding="utf-8").read()
    t = re.search(r"<h1[^>]*>(.*?)</h1>", h, re.S)
    title = clean(t.group(1)) if t else f
    lines, seen = [], set()
    for m in re.finditer(r'alt="([^"]+?) \(([A-Za-z0-9-]+)\) Digimon Alysion card"[^>]*/?>\s*<span[^>]*>×(?:<!-- -->)?\s*(\d+)', h):
        if m.group(2) not in seen:
            seen.add(m.group(2))
            lines.append({"qty": int(m.group(3)), "name": htmllib.unescape(m.group(1)), "id": m.group(2)})
    for line in lines:
        if line["id"] not in known:
            alt = re.sub(r"^([A-Z]+)(\d)-", r"\g<1>0\2-", line["id"])
            if alt in known:
                line["id"] = alt
    if not lines:
        print("  sin lista:", f)
        continue
    miss = sorted({l["id"] for l in lines if l["id"] not in known})
    if miss:  # cartas de sets que aún no están en la base (ST10, ED01...)
        print(f"  omitido {f}: faltan {miss}")
        continue
    code = re.search(r"Deck Code:\s*(\d+)", clean(h))
    lead = re.search(r"</h1>\s*<p[^>]*>(.*?)</p>", h, re.S)
    name = title.split(" Deck Guide")[0].split(" – ")[0]
    if "Master Rank" in title and "Master Rank" not in name:
        name += " (Master Rank)"
    deck = {
        "id": "sb-" + f[:-5], "source": "simbozz.gg",
        "url": "https://simbozz.gg/digimon-alysion/decks/" + f[:-5],
        "name": name,
        "author": "Simbozz", "official": False, "archetype": None,
        "deckCode": code.group(1) if code else None,
        "notes": [clean(lead.group(1))] if lead else [],
        "cards": lines, "total": sum(c["qty"] for c in lines),
    }
    decks = [d for d in decks if d["id"] != deck["id"]] + [deck]
    added.append(deck)
# Nombres de carta de las guías antiguas: el parser anterior dejaba HTML en el primero.
names = {c["id"]: c["name"] for c in cards}
for d in decks:
    for line in d["cards"]:
        if "<" in line["name"] or '"' in line["name"]:
            line["name"] = names.get(line["id"], line["name"])
json.dump(decks, open(dpath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"decks.json: {len(added)} mazos de simbozz.gg añadidos o actualizados, total {len(decks)}")
for d in added:
    print(f"  {d['name']}: {d['total']} cartas")

# --- listas de Game8 ----------------------------------------------------------------------
# Mazos del meta -> decks.json. Mazos del juego (ST, EN, SD) -> meta.json (shop.*), que el
# bundle convierte en la lista de cada mazo en la vista de sobres.
g8path = os.path.join(RAW, "g8_decks.json")
g8 = json.load(open(g8path, encoding="utf-8")) if os.path.exists(g8path) else []
ctype = {c["id"]: c["type"] for c in cards}


def norm(cid):
    if cid in known:
        return cid
    alt = re.sub(r"^([A-Z]+)(\d)-", r"\g<1>0\2-", cid)
    return alt if alt in known else cid


def split_list(rows):
    main = [[r["id"], r["qty"]] for r in rows if ctype.get(r["id"]) != "Digi-Egg"]
    eggs = [[r["id"], r["qty"]] for r in rows if ctype.get(r["id"]) == "Digi-Egg"]
    return {"main": main, "eggs": eggs}


mpath = os.path.join(OUT, "meta.json")
meta = json.load(open(mpath, encoding="utf-8"))
shop = meta["shop"]
entry = {d["code"]: d for d in shop["entryDecks"]}
shop.setdefault("starterLists", {})
shop.setdefault("storyLists", {})
g8_added = []
for d in g8:
    url = f"https://game8.co/games/Digimon-Alysion/archives/{d['aid']}"
    rows = [{"id": norm(c["id"]), "qty": c["qty"], "name": c["name"]} for c in d["cards"]]
    miss = sorted({r["id"] for r in rows if r["id"] not in known})
    lst = split_list(rows)
    nmain = sum(q for _, q in lst["main"])
    if miss or nmain != 50:
        print(f"  Game8 omitido {d['name']}: {nmain} cartas en el mazo principal" + (f", faltan {miss}" if miss else ""))
        continue
    m = re.match(r"(ST|EN|SD)-(\d\d) (.+?) Deck$", d["name"])
    if m:
        code = f"{m.group(1)}-{m.group(2)}"
        item = {"list": lst, "source": url, "deckCode": d["deckCode"]}
        if m.group(1) == "EN":
            if code in entry and not entry[code].get("list"):  # EN-01 a EN-04 ya tienen lista
                entry[code].update(item)
                print(f"  Game8 {code}: lista añadida")
        elif m.group(1) == "ST":
            shop["starterLists"][code] = item
        else:
            shop["storyLists"][code] = dict(item, name=m.group(3))
        continue
    deck = {
        "id": "g8-" + d["aid"], "source": "Game8", "url": url,
        "name": re.sub(r" Deck$", "", d["name"]), "author": "Game8", "official": False, "archetype": None,
        "deckCode": d["deckCode"], "notes": [d["lead"]] if d["lead"] else [],
        "cards": [{"qty": r["qty"], "name": names.get(r["id"], r["name"]), "id": r["id"]} for r in rows],
        "total": sum(r["qty"] for r in rows),
    }
    decks = [x for x in decks if x["id"] != deck["id"]] + [deck]
    g8_added.append(deck["name"])
json.dump(decks, open(dpath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
open(mpath, "w", encoding="utf-8").write(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
print(f"decks.json: {len(g8_added)} mazos del meta de Game8 · meta.json: listas de "
      f"{len(shop['starterLists'])} ST, {len(shop['storyLists'])} SD y {sum(1 for d in shop['entryDecks'] if d.get('list'))} EN")
