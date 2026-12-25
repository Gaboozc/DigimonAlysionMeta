#!/usr/bin/env python3
"""Convierte las páginas descargadas por scripts/scrape.sh en los JSON de data/.

Uso:  python3 -I scripts/build_data.py <carpeta_raw> <carpeta_data>

<carpeta_raw> contiene: cards/*.html, packs/*.html, decks/d*.html, simbozz/*.html
Las páginas son contenido de terceros: solo se extrae texto, nunca se ejecuta.
"""
import html as htmllib
import json
import os
import re
import sys
from html.parser import HTMLParser

RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)


def clean(s):
    s = re.sub(r"<!-- -->", "", s)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", " ", htmllib.unescape(s)).strip()


class EffectParser(HTMLParser):
    """Convierte el HTML de un efecto en párrafos de segmentos [tipo, texto]."""

    KIND = {"kw-timing": "T", "kw-keyword": "K", "kw-reminder": "R"}

    def __init__(self):
        super().__init__()
        self.paras, self.cur, self.stack = [], None, []

    def handle_starttag(self, tag, attrs):
        if tag == "p":
            self.cur = []
        cls = dict(attrs).get("class", "") or ""
        kind = next((v for k, v in self.KIND.items() if k in cls), None)
        self.stack.append(kind)

    def handle_endtag(self, tag):
        if self.stack:
            self.stack.pop()
        if tag == "p" and self.cur is not None:
            segs = [s for s in self.cur if s[1].strip()]
            if segs:
                self.paras.append(segs)
            self.cur = None

    def handle_data(self, data):
        if self.cur is None:
            return
        kind = next((k for k in reversed(self.stack) if k), "x")
        data = re.sub(r"\s+", " ", data)
        if self.cur and self.cur[-1][0] == kind:
            self.cur[-1][1] += data
        else:
            self.cur.append([kind, data])


def parse_effect(fragment):
    p = EffectParser()
    p.feed(fragment.replace("<!-- -->", ""))
    for para in p.paras:
        for seg in para:
            seg[1] = seg[1].strip() if seg[0] != "x" else seg[1]
    return p.paras


def parse_card(path):
    h = open(path, encoding="utf-8").read()
    i = h.find("Original art")
    main = h[i:] if i >= 0 else h
    head = re.search(r"<header>(.*?)</header>", main, re.S)
    if not head:
        return None
    head = head.group(1)
    name = clean(re.search(r"<h1[^>]*>(.*?)<span", head, re.S).group(1))
    ps = re.findall(r"<p[^>]*>(.*?)</p>", head, re.S)
    meta = [clean(x) for x in re.findall(r"<span[^>]*>(.*?)</span>", ps[0], re.S)] if ps else []
    traits = [clean(x) for x in re.findall(r"<span[^>]*>(.*?)</span>", ps[1], re.S)] if len(ps) > 1 else []
    colors = re.findall(r'<span title="([A-Za-z]+)"', head)
    rarities = ("Common", "Uncommon", "Rare", "Super Rare", "Secret Rare", "Promo")
    cid = meta[0] if meta else os.path.basename(path)[:-5]
    rarity = next((m for m in meta if m in rarities), "Promo" if cid.startswith("P-") else None)
    card = {
        "id": cid,
        "name": name,
        "type": meta[1] if len(meta) > 1 else None,
        "rarity": rarity,
        "colors": colors,
        "traits": traits,
    }
    stats = {}
    for dt, dds in re.findall(r"<dt[^>]*>(.*?)</dt>((?:<dd[^>]*>.*?</dd>)+)", main, re.S):
        stats[clean(dt)] = [clean(d) for d in re.findall(r"<dd[^>]*>(.*?)</dd>", dds, re.S)]

    def num(v):
        v = (v or "").replace(",", "")
        m = re.search(r"\d+", v)
        return int(m.group()) if m else None

    lv = stats.get("Level", [None])[0]
    card["level"] = num(lv)
    card["cost"] = num(stats.get("Play cost", [None])[0])
    card["useCost"] = num(stats.get("Use cost", [None])[0]) if "Use cost" in stats else None
    if card["cost"] is None and card["useCost"] is not None:
        card["cost"] = card["useCost"]
    card["dp"] = num(stats.get("DP", [None])[0])
    dv = stats.get("Digivolve")
    card["digivolve"] = []
    if dv:
        for k in range(0, len(dv) - 1, 2):
            card["digivolve"].append({"cost": num(dv[k]), "from": dv[k + 1]})
    card["stats"] = {k: v for k, v in stats.items() if k not in ("Level", "Play cost", "DP", "Digivolve", "Use cost")}
    craft = re.search(r"Craft <span[^>]*>([\d,]+) CP", main)
    dism = re.search(r"Dismantle <span[^>]*>([\d,]+) CP", main)
    card["craft"] = num(craft.group(1)) if craft else None
    card["dismantle"] = num(dism.group(1)) if dism else None
    card["effects"] = {}
    for title, body in re.findall(r"<h3[^>]*>([^<]*)</h3></div><div[^>]*>(.*?)</section>", main, re.S):
        title = clean(title)
        if title.lower().startswith("popular decks"):
            continue
        card["effects"][title] = parse_effect(body)
    img = re.search(r'<img[^>]+src="([^"]+)"[^>]+alt="[^"]*\(' + re.escape(card["id"]) + r'\)"', h)
    src = htmllib.unescape(img.group(1)) if img else None
    if src and src.startswith("/"):
        src = "https://metaalysion.com" + src.split("?")[0]
    card["image"] = src
    card["altArt"] = "Premium Alt-Art" in h
    return card


# ---------- cartas ----------
cards = {}
for f in sorted(os.listdir(os.path.join(RAW, "cards"))):
    if f.endswith(".html"):
        c = parse_card(os.path.join(RAW, "cards", f))
        if c:
            cards[c["id"]] = c

# ---------- sobres ----------
PACKS = [
    ("BD-01", "bd-01", "New Evolution", "booster"), ("BD-02", "bd-02", "Ultimate Power", "booster"),
    ("BD-03", "bd-03", "Union Impact", "booster"), ("BD-04", "bd-04", "Great Legend", "booster"),
    ("ST-01", "st-01", "Gaia Red", "starter"), ("ST-02", "st-02", "Cocytus Blue", "starter"),
    ("ST-03", "st-03", "Heaven's Yellow", "starter"), ("ST-04", "st-04", "Giga Green", "starter"),
    ("ST-05", "st-05", "Machine Black", "starter"), ("ST-06", "st-06", "Venomous Violet", "starter"),
    ("EN-01", "en-01", "Gallantmon", "entry"), ("EN-03", "en-03", "UlforceVeedramon", "entry"),
]
packs = []
for code, slug, title, kind in PACKS:
    p = os.path.join(RAW, "packs", slug + ".html")
    if not os.path.exists(p):
        continue
    h = open(p, encoding="utf-8").read()
    body = h[h.find("[/packs]") if "[/packs]" in h else 0:]
    desc = re.search(r"<h1[^>]*>.*?</h1>\s*<p[^>]*>(.*?)</p>\s*<p[^>]*>(.*?)</p>", h, re.S)
    rates = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
        cells = [clean(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)]
        if len(cells) == 5 and cells[1].isdigit():
            rates.append({"rarity": cells[0], "count": int(cells[1]), "slot": cells[2], "perCardSlot": cells[3], "perCardPack": cells[4]})
    ids = []
    for cid in re.findall(r'href="/cards/([A-Za-z0-9-]+)"', h):
        if cid not in ids:
            ids.append(cid)
    for cid in ids:
        if cid in cards:
            cards[cid].setdefault("packs", [])
            if code not in cards[cid]["packs"]:
                cards[cid]["packs"].append(code)
    packs.append({
        "code": code, "name": title, "kind": kind,
        "description": clean(desc.group(1)) if desc else "",
        "info": clean(desc.group(2)) if desc else "",
        "rates": rates, "cards": ids,
    })

# ---------- mazos (MetaAlysion) ----------
decks = []
ddir = os.path.join(RAW, "decks")
for f in sorted(os.listdir(ddir)):
    if not re.match(r"d\d+\.html$", f):
        continue
    h = open(os.path.join(ddir, f), encoding="utf-8").read()
    title = re.search(r"<title>(.*?)</title>", h, re.S)
    title = clean(title.group(1)).split(" · ")[0] if title else f
    title = re.sub(r"( — .*)? deck$", "", title)
    block = re.search(r"<h2[^>]*>Decklist</h2>\s*<pre[^>]*>(.*?)</pre>", h, re.S)
    lines = []
    for ln in htmllib.unescape(block.group(1)).splitlines() if block else []:
        m = re.match(r"\s*(\d+)\s+(.+?)\s+(\S+)\s*$", ln)
        if m:
            lines.append({"qty": int(m.group(1)), "name": m.group(2), "id": m.group(3)})
    if not lines:
        continue
    by = re.search(r"by <span[^>]*>([^<]+)", h)
    notes = re.search(r"Notes from (?:<!-- -->)?[^<]*</h2>(.*?)</section>", h, re.S)
    archetype = re.search(r"<span[^>]*>([A-Za-z][A-Za-z /&-]{1,30})</span><span[^>]*>by <span", h)
    decks.append({
        "id": "ma-" + f[1:-5],
        "source": "MetaAlysion",
        "url": "https://metaalysion.com/decks/" + f[1:-5],
        "name": title,
        "author": clean(by.group(1)) if by else None,
        "official": "Official MetaAlysion build" in h,
        "archetype": clean(archetype.group(1)) if archetype else None,
        "notes": [clean(x) for x in re.findall(r"<p[^>]*>(.*?)</p>", notes.group(1), re.S)] if notes else [],
        "cards": lines,
    })

# ---------- mazos (simbozz) ----------
sdir = os.path.join(RAW, "simbozz")
for f in sorted(os.listdir(sdir)) if os.path.isdir(sdir) else []:
    h = open(os.path.join(sdir, f), encoding="utf-8").read()
    t = re.search(r"<h1[^>]*>(.*?)</h1>", h, re.S)
    title = clean(t.group(1)) if t else f
    lines, seen = [], set()
    for m in re.finditer(r'alt="([^"]+?) \(([A-Za-z0-9-]+)\) Digimon Alysion card"[^>]*/?>\s*<span[^>]*>×(?:<!-- -->)?\s*(\d+)', h):
        if m.group(2) not in seen:
            seen.add(m.group(2))
            lines.append({"qty": int(m.group(3)), "name": htmllib.unescape(m.group(1)), "id": m.group(2)})
    code = re.search(r"Deck Code:\s*(\d+)", clean(h))
    lead = re.search(r"</h1>\s*<p[^>]*>(.*?)</p>", h, re.S)
    decks.append({
        "id": "sb-" + f[:-5],
        "source": "simbozz.gg",
        "url": "https://simbozz.gg/digimon-alysion/decks/" + f[:-5],
        "name": title.split(" Deck Guide")[0].split(" – ")[0],
        "author": "Simbozz",
        "official": False,
        "archetype": None,
        "deckCode": code.group(1) if code else None,
        "notes": [clean(lead.group(1))] if lead else [],
        "cards": lines,
    })

# Normaliza números de carta escritos sin cero (SD1-01 -> SD01-01).
for d in decks:
    for line in d["cards"]:
        if line["id"] not in cards:
            alt = re.sub(r"^([A-Z]+)(\d)-", r"\g<1>0\2-", line["id"])
            if alt in cards:
                line["id"] = alt
for d in decks:
    d["total"] = sum(c["qty"] for c in d["cards"])

json.dump(sorted(cards.values(), key=lambda c: c["id"]), open(os.path.join(OUT, "cards.json"), "w"), ensure_ascii=False, separators=(",", ":"))
json.dump(packs, open(os.path.join(OUT, "packs.json"), "w"), ensure_ascii=False, indent=1)
json.dump(decks, open(os.path.join(OUT, "decks.json"), "w"), ensure_ascii=False, indent=1)
print(f"{len(cards)} cartas, {len(packs)} sobres, {len(decks)} mazos")
