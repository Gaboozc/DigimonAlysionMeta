/* Alysion Meta — visor del meta de Digimon Alysion. Sin dependencias. */
(() => {
  "use strict";
  const DB = window.ALYSION;
  const app = document.getElementById("app");
  const modal = document.getElementById("card-modal");
  if (!DB) {
    app.textContent = "No se encontró data/bundle.js. Ejecuta scripts/bundle.py.";
    return;
  }

  // ---------- datos e índices ----------
  const cardById = new Map(DB.cards.map((c) => [c.id, c]));
  const meta = DB.meta;
  const sources = new Map(meta.sources.map((s) => [s.id, s]));
  const archById = new Map(meta.archetypes.map((a) => [a.id, a]));
  const decksByArch = new Map();
  for (const d of DB.decks) {
    if (!d.archetype_id) continue;
    if (!decksByArch.has(d.archetype_id)) decksByArch.set(d.archetype_id, []);
    decksByArch.get(d.archetype_id).push(d);
  }

  const COLOR_ES = { Red: "Rojo", Blue: "Azul", Yellow: "Amarillo", Green: "Verde", Black: "Negro", Purple: "Morado", White: "Blanco" };
  const COLORS = Object.keys(COLOR_ES);
  const TYPE_ES = { Digimon: "Digimon", "Digi-Egg": "Digi-Egg", Tamer: "Tamer", Option: "Option" };
  const RARITY_SHORT = { Common: "C", Uncommon: "U", Rare: "R", "Super Rare": "SR", "Secret Rare": "SEC", Promo: "P" };
  const RARITY_ES = { Common: "Común", Uncommon: "Infrecuente", Rare: "Rara", "Super Rare": "Super Rara", "Secret Rare": "Secreta", Promo: "Promo" };
  const TIERS = ["S", "A", "B", "C", "D"];
  const PACK_ES = {
    "BD-01": "Muchos Digimon verdes de tipo Vegetal e Insecto, además de cartas rojas, azules y amarillas. Originales de ALYSION: Kanata Hondo y Gemmon.",
    "BD-02": "Llegan las cartas negras y moradas. Originales de ALYSION: Valner Dragnogh y Renamon.",
    "BD-03": "Muchos Digimon con efectos de seguridad. Originales de ALYSION: Shoto Kazama (Negro) y Pteromon.",
    "BD-04": "Muchos Digimon relacionados con Greymon. Originales de ALYSION: Shishiko Sakigake y Liollmon.",
  };
  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("es-ES"));

  // Puntuación de consenso: media bayesiana de los puntos de cada fuente (S=5 … D=1),
  // con una "fuente fantasma" de 3 puntos para que un solo voto no domine.
  const PRIOR = 3, PRIOR_W = 1;
  for (const a of meta.archetypes) {
    const pts = Object.values(a.tiers).map((t) => meta.tierPoints[t]);
    a.n = pts.length;
    // Sin ninguna fuente (p. ej. mazos en desarrollo) no se inventa un tier: queda "sin valorar".
    a.score = a.n ? (pts.reduce((x, y) => x + y, 0) + PRIOR * PRIOR_W) / (pts.length + PRIOR_W) : 0;
    a.tier = !a.n ? null : a.score >= 4.3 ? "S" : a.score >= 3.6 ? "A" : a.score >= 3.0 ? "B" : a.score >= 2.5 ? "C" : "D";
    const wins = meta.tournaments.flatMap((t) => t.results).filter((r) => r.archetype === a.id);
    a.tournament = wins.map((r) => r.place);
    const lists = decksByArch.get(a.id) || [];
    const cps = [...Object.values(a.cp || {}), ...lists.filter((d) => !d.stats.unknown).map((d) => d.stats.cp)].filter(Boolean);
    a.cpMin = cps.length ? Math.min(...cps) : null;
  }
  const ranked = [...meta.archetypes].sort((x, y) => y.score - x.score || y.n - x.n);
  const rated = ranked.filter((a) => a.n);
  const developing = meta.archetypes.filter((a) => a.outlook);
  const scoreText = (a) => (a.n ? `${a.score.toFixed(2)} pts` : "Sin valorar");
  const devBadge = (a) => (a.outlook ? h("span", { class: "devtag", title: a.outlook.text }, a.outlook.label || "En desarrollo") : null);

  const imgUrl = (id) => {
    const c = cardById.get(id);
    return (c && c.image) || `https://images.digimoncard.io/images/cards/${id}.jpg`;
  };

  // ---------- utilidades DOM ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (k === "style") el.setAttribute("style", v);
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const tierBadge = (t, cls = "") => h("span", { class: `tier ${t || "none"} ${cls}`, title: t ? `Tier ${t}` : "Sin valorar" }, t || "–");
  const dots = (colors) => h("span", { class: "row", style: "gap:3px" }, colors.map((c) => h("span", { class: `dot c-${c}`, title: COLOR_ES[c] || c })));
  // Imágenes: la de la base de datos y, si falla, réplicas conocidas; al final, un marcador con el nombre.
  function cardImg(id, alt) {
    const urls = [...new Set([imgUrl(id), `https://images.digimoncard.io/images/cards/${id}.jpg`,
      `https://assets.simbozz.gg/Digimon_Alysion/${id}.webp`, `https://assets.simbozz.gg/Digimon_Alysion/${id}.png`])];
    let i = 0;
    const img = h("img", { src: urls[0], alt: alt || id, loading: "lazy", referrerpolicy: "no-referrer", decoding: "async" });
    img.addEventListener("error", () => {
      if (++i < urls.length) { img.src = urls[i]; return; }
      const c = cardById.get(id);
      img.replaceWith(h("span", { class: "fallback", role: "img", "aria-label": alt || id }, h("b", null, c ? c.name : id), h("small", null, id)));
    });
    return img;
  }
  function cardTile(id, { qty, badge, caption } = {}) {
    const c = cardById.get(id);
    const btn = h("button", { class: "card", type: "button", "data-card": id, "aria-label": `${c ? c.name : id} (${id})`, onclick: (e) => openCard(id, navListFor(e.currentTarget)) },
      cardImg(id, c ? `${c.name} (${id})` : id),
      qty ? h("span", { class: "qty" }, `×${qty}`) : null,
      badge ? h("span", { class: "badge" }, badge) : null);
    if (!caption) return btn;
    return h("div", null, btn, h("div", { class: "cardcap" }, h("b", null, c ? c.name : id), h("span", { class: "faint" }, caption)));
  }
  function archTile(a) {
    return h("a", { class: "arch", href: `#/mazo/${a.id}` },
      a.keyCard ? cardImg(a.keyCard, a.name) : h("span", { class: "noimg" }),
      h("div", null,
        h("div", { class: "t" }, a.name),
        h("div", { class: "meta" }, dots(a.colors), h("span", { class: "srcs" }, meta.sources.map((s) => a.tiers[s.id] ? h("span", { class: `tier ${a.tiers[s.id]}`, title: `${s.name}: ${a.tiers[s.id]}` }, a.tiers[s.id]) : null)),
          h("span", { class: "score", title: "Puntuación de consenso (1–5)" }, a.score.toFixed(2)))));
  }
  function effectBlock(title, paras) {
    const TITLE_ES = { Effect: "Efecto", "Inherited effect": "Efecto heredado", "Security effect": "Efecto de seguridad" };
    return h("div", { class: "effect" }, h("h4", null, TITLE_ES[title] || title),
      paras.map((p) => h("p", null, p.map(([k, v]) => (k === "x" ? v : h("span", { class: `kw-${k}` }, v))))));
  }
  function bars(entries, { max, colorFn, fmtFn = (v) => v } = {}) {
    const top = max || Math.max(1, ...entries.map((e) => e[1]));
    return h("div", { class: "bars" }, entries.map(([k, v]) => h("div", { class: "bar" },
      h("span", null, k), h("span", { class: "track" }, h("span", { class: "fill", style: `width:${(v / top) * 100}%;${colorFn ? `background:${colorFn(k)}` : ""}` })), h("b", null, fmtFn(v)))));
  }
  const cssColor = (c) => `var(--${String(c).toLowerCase()})`;

  // ---------- dónde conseguir una carta ----------
  const packByCode = new Map(DB.packs.map((p) => [p.code, p]));
  const KIND_ES = { booster: "Sobre", starter: "Mazo de inicio", entry: "Mazo de entrada" };
  const ALYSION_STARTERS = { SD01: "Mazo de inicio de ALYSION SD-01 (Gemmon)", SD02: "Mazo de inicio de ALYSION SD-02 (Yukinamon)" };
  // Portada del sobre: arte real para BD-01..04; para mazos ST/EN, su carta de portada (el Digimon de más nivel).
  const PACK_ART = { "BD-01": "assets/packs/BD-01.webp", "BD-02": "assets/packs/BD-02.webp", "BD-03": "assets/packs/BD-03.webp", "BD-04": "assets/packs/BD-04.webp" };
  function packCover(p) {
    let best = null;
    for (const id of p.cards) {
      const c = cardById.get(id);
      if (c && c.type === "Digimon" && (!best || (c.level || 0) > (best.level || 0))) best = c;
    }
    return best ? best.id : p.cards[0];
  }
  function packArt(p, cls) {
    const alt = `${p.code} · ${p.name}`;
    const inner = PACK_ART[p.code]
      ? h("img", { src: PACK_ART[p.code], alt, loading: "lazy", decoding: "async" })
      : cardImg(packCover(p), alt);
    return h("span", { class: `packart ${cls || ""}${PACK_ART[p.code] ? "" : " cardcover"}`, title: alt }, inner);
  }
  const SHOP = meta.shop || {};
  const shopTag = () => h("span", { class: "shoptag" }, "Tienda");
  function whereToGet(c) {
    const items = (c.packs || []).map((code) => {
      const p = packByCode.get(code);
      if (!p) return h("li", null, code);
      const art = h("a", { href: `#/sobres/${encodeURIComponent(code)}`, onclick: () => modal.close(), tabindex: "-1", "aria-hidden": "true" }, packArt(p, "thumb"));
      const link = h("a", { href: `#/sobres/${encodeURIComponent(code)}`, onclick: () => modal.close() }, `${KIND_ES[p.kind] || "Sobre"} ${code} · ${p.name}`);
      const inList = p.list ? p.list.find((l) => l.id === c.id) : null;
      if (p.kind !== "booster") return h("li", { class: "packli" }, art, h("div", null, shopTag(), link, inList ? h("span", { class: "small muted" }, ` · ×${inList.qty} en el mazo`) : null,
        h("div", { class: "small muted" }, `Se compra en la Tienda: llave del mazo por ${SHOP.deckPrice || "250 DigiGems"}; recibes el mazo al completar su misión.${p.kind === "starter" ? " No sale en los sobres." : ""}`)));
      const rate = p.rates.find((r) => r.rarity === c.rarity);
      const pct = rate ? parseFloat(rate.perCardPack) : NaN;
      return h("li", { class: "packli" }, art, h("div", null, link,
        h("div", { class: "small muted" }, `${RARITY_ES[c.rarity] || c.rarity || "Rareza desconocida"}`,
          Number.isFinite(pct) && pct > 0 ? ` · ${rate.perCardPack} por sobre (≈ 1 de cada ${Math.round(100 / pct)} sobres)` : "")));
    });
    const set = c.id.split("-")[0];
    const shopLink = (text) => h("a", { href: "#/tienda", onclick: () => modal.close() }, text);
    const shopIcon = () => h("a", { href: "#/tienda", onclick: () => modal.close(), tabindex: "-1", "aria-hidden": "true" }, h("span", { class: "packart thumb shopicon" }, "🛒"));
    if (set === "P") {
      const also = (SHOP.promoAlsoIn || {})[c.id];
      items.push(h("li", { class: "packli" }, shopIcon(), h("div", null, shopTag(), shopLink("Carta promo de la Tienda"),
        h("div", { class: "small muted" }, `Se compra con monedas (${SHOP.promoPrice || "desde 500 monedas por copia"}). No sale en sobres ni se puede crear con CP.`,
          also ? ` También viene en el mazo de entrada ${also}.` : ""))));
    }
    if ((SHOP.restricted || []).includes(c.id)) {
      items.push(h("li", { class: "packli" }, shopIcon(), h("div", null, shopTag(), shopLink("También a la venta en la Tienda"),
        h("div", { class: "small muted" }, SHOP.restrictedNote || "Carta restringida: 1 copia por cuenta, por monedas."))));
    }
    if (!items.length) {
      items.push(h("li", null, ALYSION_STARTERS[set] ? `${ALYSION_STARTERS[set]}: se consigue gratis en el Modo Historia. No sale en los sobres.`
        : "No aparece en ningún sobre ni mazo de inicio registrado."));
    }
    return h("div", { class: "effect where" }, h("h4", null, "Dónde conseguirla"),
      h("ul", { class: "clean" }, items),
      c.craft ? h("p", { class: "small muted", style: "margin:6px 0 0" }, `También puedes crearla por ${fmt(c.craft)} CP.`) : null);
  }

  // ---------- modal de carta ----------
  // Navegación entre cartas: la lista de la que se abrió la carta (resultado de búsqueda, lista de mazo, sobre…).
  const cardNav = { ids: [], i: 0 };
  function navListFor(el) {
    const grid = el.closest(".cardgrid");
    if (grid && grid.navIds) return grid.navIds;
    const scope = el.closest("section.panel, .decklayout") || grid || el.parentElement;
    return [...new Set([...scope.querySelectorAll(".card[data-card]")].map((b) => b.dataset.card))];
  }
  function stepCard(d) {
    const n = cardNav.ids.length;
    if (n < 2 || !modal.open) return;
    cardNav.i = (cardNav.i + d + n) % n;
    showCard(cardNav.ids[cardNav.i]);
  }
  function openCard(id, list) {
    cardNav.ids = list && list.includes(id) ? list : [id];
    cardNav.i = cardNav.ids.indexOf(id);
    showCard(id);
  }
  function navBar() {
    const n = cardNav.ids.length;
    const close = h("button", { class: "btn", type: "button", onclick: () => modal.close(), "aria-label": "Cerrar" }, "✕");
    if (n < 2) return h("div", { class: "modalnav" }, h("span", { class: "spacer" }), close);
    return h("div", { class: "modalnav" },
      h("button", { class: "btn", type: "button", onclick: () => stepCard(-1), "aria-label": "Carta anterior" }, "‹ Anterior"),
      h("span", { class: "small muted navcount" }, `${cardNav.i + 1} / ${n}`),
      h("button", { class: "btn", type: "button", onclick: () => stepCard(1), "aria-label": "Carta siguiente" }, "Siguiente ›"),
      h("span", { class: "spacer" }), close);
  }
  function preloadNeighbours() {
    const n = cardNav.ids.length;
    if (n < 2) return;
    for (const d of [1, -1]) { const nid = cardNav.ids[(cardNav.i + d + n) % n]; const im = new Image(); im.referrerPolicy = "no-referrer"; im.src = imgUrl(nid); }
  }
  function showCard(id) {
    const c = cardById.get(id);
    modal.replaceChildren();
    const close = navBar();
    if (!c) {
      modal.append(close, h("div", { class: "modal" }, cardImg(id), h("div", null, h("h2", null, id), h("p", { class: "muted" }, "Esta carta no está en la base de datos importada."))));
      if (!modal.open) modal.showModal();
      modal.scrollTop = 0;
      return;
    }
    const u = DB.usage[id];
    const kv = [
      ["Tipo", TYPE_ES[c.type] || c.type], ["Rareza", RARITY_ES[c.rarity] || c.rarity || "—"],
      ["Nivel", c.level ? `Lv.${c.level}` : "—"], [c.type === "Option" ? "Coste de uso" : "Coste", c.cost ?? "—"],
      ["DP", c.dp ? fmt(c.dp) : "—"], ["Crear", c.craft ? `${fmt(c.craft)} CP` : "—"],
      ...c.digivolve.map((d, i) => [`Digievolución${c.digivolve.length > 1 ? " " + (i + 1) : ""}`, `${d.cost} desde ${d.from}`]),
    ];
    modal.append(close, h("div", { class: "modal" },
      h("div", null, cardImg(id, c.name), c.altArt ? h("p", { class: "small faint", style: "margin-top:8px" }, "También disponible en arte alternativo premium.") : null),
      h("div", null,
        h("p", { class: "muted small", style: "margin:0" }, `${c.id}${(c.packs || []).length ? " · " + c.packs.join(", ") : ""}`),
        h("h2", { style: "margin:.2em 0 .3em" }, c.name),
        h("div", { class: "row" }, dots(c.colors), c.colors.map((x) => COLOR_ES[x] || x).join(" / "), c.traits.map((t) => h("span", { class: "pill" }, t))),
        h("div", { class: "kv" }, kv.map(([k, v]) => h("div", null, h("span", null, k), h("b", null, v)))),
        whereToGet(c),
        Object.keys(c.effects).length ? Object.entries(c.effects).map(([t, p]) => effectBlock(t, p))
          : h("div", { class: "effect" }, h("h4", null, "Efecto"), h("p", { class: "muted" }, "Sin efecto (carta vanilla).")),
        u ? h("div", { class: "effect" }, h("h4", null, "Uso en el meta"),
          h("p", null, `Aparece en ${u.decks} de ${DB.decks.length} listas (${u.copies} copias en total).`),
          h("div", { class: "row" }, u.archetypes.map((aid) => archById.get(aid)).filter(Boolean).map((a) => h("a", { class: "pill", href: `#/mazo/${a.id}`, onclick: () => modal.close() }, a.name))))
          : h("p", { class: "muted small" }, "No aparece en ninguna de las listas del meta recopiladas."),
        h("p", { class: "small" }, h("a", { href: `https://metaalysion.com/cards/${encodeURIComponent(c.id)}`, target: "_blank", rel: "noopener" }, "Ver en MetaAlysion ↗")))));
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    preloadNeighbours();
  }
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); });
  document.addEventListener("keydown", (e) => {
    if (!modal.open || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); stepCard(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); stepCard(1); }
  });
  // Deslizar a izquierda/derecha en móvil.
  let touch = null;
  modal.addEventListener("touchstart", (e) => { if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
  modal.addEventListener("touchend", (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) stepCard(dx < 0 ? 1 : -1);
  }, { passive: true });

  // ---------- vista: Meta ----------
  function viewMeta() {
    const top3 = rated.slice(0, 3);
    const mostPlayed = Object.entries(DB.usage)
      .filter(([id]) => cardById.get(id) && cardById.get(id).type !== "Digi-Egg")
      .sort((a, b) => b[1].decks - a[1].decks || b[1].copies - a[1].copies).slice(0, 18);
    // Peso del meta por color: suma de puntuaciones de los arquetipos de tier S–B.
    const colorWeight = {};
    for (const a of ranked.filter((x) => "SAB".includes(x.tier))) for (const c of a.colors) colorWeight[c] = (colorWeight[c] || 0) + a.score / a.colors.length;

    return [
      h("section", { class: "hero" },
        h("div", null,
          h("p", { class: "muted", style: "margin:0" }, meta.season),
          h("h1", null, "Meta de Digimon Alysion"),
          h("p", { class: "muted" }, `Tier list de consenso a partir de ${meta.sources.length} fuentes de la comunidad · actualizado el ${new Date(meta.updated).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}`)),
        h("div", { class: "stats" },
          h("div", { class: "stat" }, h("b", null, DB.cards.length), h("span", null, "cartas")),
          h("div", { class: "stat" }, h("b", null, meta.archetypes.length), h("span", null, "arquetipos")),
          h("div", { class: "stat" }, h("b", null, DB.decks.length), h("span", null, "listas")),
          h("div", { class: "stat" }, h("b", null, DB.packs.filter((p) => p.kind === "booster").length), h("span", null, "sobres")))),

      h("h2", null, "Top 3 del consenso"),
      h("div", { class: "podium" }, top3.map((a, i) => h("a", { class: "panel", href: `#/mazo/${a.id}` },
        h("span", { class: "n" }, i + 1), cardImg(a.keyCard, a.name),
        h("div", null, h("b", null, a.name), h("div", { class: "muted small" }, a.style),
          h("div", { class: "row small", style: "margin-top:4px" }, tierBadge(a.tier), `${a.score.toFixed(2)} pts · ${a.n} fuentes`),
          a.tournament.length ? h("div", { class: "small", style: "color:var(--accent)" }, `🏆 ${a.tournament.join(", ")} en LDCC`) : null)))),

      h("h2", null, "Tier list de consenso"),
      h("p", { class: "muted small" }, "Cada mini-casilla es el tier que le da una fuente (en el orden: ", meta.sources.map((s) => s.name).join(", "), "). El número es la puntuación media ponderada (5 = S)."),
      h("div", { class: "tierboard" }, TIERS.map((t) => {
        const items = ranked.filter((a) => a.tier === t);
        return items.length ? h("div", { class: `tierrow ${t}` }, h("div", { class: "label" }, t), h("div", { class: "items" }, items.map(archTile))) : null;
      })),

      h("h2", null, "Comparativa por fuente"),
      h("div", { class: "tablewrap" }, h("table", null,
        h("thead", null, h("tr", null, h("th", null, "#"), h("th", null, "Arquetipo"), h("th", { class: "center" }, "Consenso"),
          meta.sources.map((s) => h("th", { class: "center", title: s.method }, s.name)), h("th", { class: "center" }, "WR simulado"), h("th", { class: "center" }, "CP aprox."))),
        h("tbody", null, rated.map((a, i) => h("tr", null,
          h("td", { class: "faint" }, i + 1),
          h("td", null, h("span", { class: "row", style: "flex-wrap:nowrap" }, dots(a.colors), h("a", { href: `#/mazo/${a.id}` }, a.name))),
          h("td", { class: "center" }, tierBadge(a.tier), " ", h("span", { class: "faint small" }, a.score.toFixed(2))),
          meta.sources.map((s) => h("td", { class: "center" }, tierBadge(a.tiers[s.id]))),
          h("td", { class: "center" }, a.winrate && a.winrate.dad ? `${a.winrate.dad}%` : "—"),
          h("td", { class: "center" }, a.cpMin ? fmt(a.cpMin) : "—")))))),

      h("div", { class: "grid cols-2", style: "margin-top:28px" },
        h("div", { class: "panel" },
          h("h3", null, "Resultados de torneo"),
          meta.tournaments.map((t) => h("div", null,
            h("p", { class: "muted small" }, `${t.name} · fuente: ${sources.get(t.source).name}`),
            h("ol", { class: "clean" }, t.results.map((r) => {
              const a = archById.get(r.archetype);
              return h("li", null, h("b", null, r.place), " — ", h("a", { href: `#/mazo/${a.id}` }, a.name));
            }))))),
        h("div", { class: "panel" },
          h("h3", null, "Peso de cada color en el meta (tiers S–B)"),
          bars(Object.entries(colorWeight).sort((a, b) => b[1] - a[1]).map(([c, v]) => [COLOR_ES[c], v]), {
            colorFn: (k) => cssColor(Object.keys(COLOR_ES).find((c) => COLOR_ES[c] === k)), fmtFn: (v) => v.toFixed(1),
          }))),

      h("h2", null, "Cartas más jugadas"),
      h("p", { class: "muted small" }, `Número de listas (de ${DB.decks.length}) que incluyen cada carta. Pulsa una carta para ver sus detalles.`),
      h("div", { class: "cardgrid" }, mostPlayed.map(([id, u]) => cardTile(id, { badge: `${u.decks} listas`, caption: `${u.copies} copias · ${(cardById.get(id).packs || []).join(", ")}` }))),

      h("div", { class: "notice" }, "Las tier lists de lanzamiento cambian rápido. Los win rates de digimonalysiondecks.com son simulados, no partidas reales. Consulta la sección ", h("a", { href: "#/guia" }, "Guía"), " para ver la metodología."),
    ];
  }

  // ---------- vista: Mazos ----------
  const deckFilter = { color: null, tier: null, q: "" };
  function viewDecks() {
    const list = h("div", { class: "grid cols-3" });
    const draw = () => {
      const q = deckFilter.q.toLowerCase();
      const items = ranked.filter((a) => (!deckFilter.color || a.colors.includes(deckFilter.color)) && (!deckFilter.tier || a.tier === deckFilter.tier) &&
        (!q || `${a.name} ${a.style} ${a.summary}`.toLowerCase().includes(q)));
      list.replaceChildren(...items.map((a) => h("a", { class: "panel", href: `#/mazo/${a.id}`, style: "display:flex;gap:14px;color:var(--text)" },
        a.keyCard ? h("div", { class: "deck-thumb", style: "width:78px;flex:none" }, cardImg(a.keyCard, a.name)) : null,
        h("div", null,
          h("div", { class: "row" }, tierBadge(a.tier), h("b", null, a.name), devBadge(a)),
          h("div", { class: "row small muted", style: "margin:4px 0" }, dots(a.colors), a.style),
          h("p", { class: "small", style: "margin:0 0 6px" }, a.summary),
          h("div", { class: "row small faint" }, `${(decksByArch.get(a.id) || []).length} listas`, a.cpMin ? `· desde ${fmt(a.cpMin)} CP` : "", a.deckCodes.length ? `· ${a.deckCodes.length} códigos` : "")))));
      if (!items.length) list.append(h("p", { class: "muted" }, "Ningún mazo coincide con los filtros."));
    };
    const colorBtns = h("div", { class: "colorpicks" }, COLORS.filter((c) => c !== "White").map((c) => h("button", {
      type: "button", class: `c-${c} ${deckFilter.color === c ? "on" : deckFilter.color ? "off" : ""}`, title: COLOR_ES[c], "aria-pressed": deckFilter.color === c ? "true" : "false",
      onclick: (e) => { deckFilter.color = deckFilter.color === c ? null : c; render(); },
    })));
    const tierSel = h("select", { onchange: (e) => { deckFilter.tier = e.target.value || null; draw(); } },
      h("option", { value: "" }, "Todos los tiers"), TIERS.map((t) => h("option", { value: t, selected: deckFilter.tier === t }, `Tier ${t}`)));
    const search = h("input", { type: "search", placeholder: "Buscar mazo…", value: deckFilter.q, oninput: (e) => { deckFilter.q = e.target.value; draw(); } });
    draw();
    return [
      h("h1", null, "Mazos del meta"),
      h("p", { class: "muted" }, "Todos los arquetipos que aparecen en alguna tier list, ordenados por consenso, más los mazos en desarrollo. Entra en uno para ver estrategia, listas completas y códigos de mazo."),
      developing.length ? h("section", { class: "panel devpanel" },
        h("h2", { style: "margin:0 0 4px" }, "Mazos en desarrollo"),
        h("p", { class: "muted small", style: "margin:0 0 12px" }, "Arquetipos que hoy no dominan el meta pero que crecerán con las próximas expansiones del juego. Los seguimos aparte para tenerlos listos cuando lleguen sus cartas."),
        h("div", { class: "grid cols-2" }, developing.map((a) => h("a", { class: "devcard", href: `#/mazo/${a.id}` },
          a.keyCard ? h("div", { class: "deck-thumb", style: "width:64px;flex:none" }, cardImg(a.keyCard, a.name)) : null,
          h("div", null,
            h("div", { class: "row" }, tierBadge(a.tier), h("b", null, a.name)),
            h("div", { class: "small muted devmeta" }, dots(a.colors), `${a.style} · ${a.n ? `Tier ${a.tier}` : "Sin valorar"}`),
            h("p", { class: "small", style: "margin:0" }, a.outlook.text)))))) : null,
      h("div", { class: "filters" }, h("label", { class: "field wide" }, "Buscar", search), h("div", { class: "field" }, "Color", colorBtns), h("label", { class: "field" }, "Tier", tierSel)),
      list,
      h("h2", null, "Listas de la comunidad"),
      h("p", { class: "muted small" }, "Listas publicadas por jugadores que no corresponden a ningún arquetipo de las tier lists."),
      h("div", { class: "row" }, DB.decks.filter((d) => !d.archetype_id).map((d) => h("a", { class: "pill", href: `#/lista/${encodeURIComponent(d.id)}` }, `${d.name} · ${d.author || d.source}`))),
    ];
  }

  // ---------- vista: Mazo ----------
  function deckListView(d) {
    const groups = { "Digi-Egg": [], Digimon: [], Tamer: [], Option: [], "?": [] };
    for (const l of d.cards) {
      const c = cardById.get(l.id);
      groups[c ? c.type : "?"].push(l);
    }
    for (const g of Object.values(groups)) g.sort((a, b) => ((cardById.get(a.id) || {}).level || 0) - ((cardById.get(b.id) || {}).level || 0));
    const curveOrder = ["Lv.3", "Lv.4", "Lv.5", "Lv.6", "Lv.7", "Tamer", "Option"];
    const curve = curveOrder.map((k) => [k, d.stats.curve[k] || 0]);
    const maxC = Math.max(1, ...curve.map((c) => c[1]));
    const text = d.cards.map((l) => `${l.qty} ${l.name} ${l.id}`).join("\n");
    const copyBtn = h("button", { class: "btn", type: "button", onclick: async (e) => {
      try { await navigator.clipboard.writeText(text); e.target.textContent = "¡Copiada!"; } catch { e.target.textContent = "No se pudo copiar"; }
      setTimeout(() => (e.target.textContent = "Copiar lista"), 1600);
    } }, "Copiar lista");
    return h("div", { class: "decklayout" },
      h("div", null,
        Object.entries(groups).filter(([, v]) => v.length).map(([k, v]) => [
          h("div", { class: "group-title" }, `${k === "?" ? "Otras" : k} · ${v.reduce((s, l) => s + l.qty, 0)}`),
          h("div", { class: "cardgrid small" }, v.map((l) => cardTile(l.id, { qty: l.qty }))),
        ])),
      h("aside", { class: "panel", style: "align-self:start" },
        h("div", { class: "row" }, h("b", null, d.name), h("span", { class: "spacer" })),
        h("p", { class: "small muted" }, `${d.source}${d.author ? " · " + d.author : ""}`),
        h("div", { class: "kv" },
          h("div", null, h("span", null, "Cartas"), h("b", null, d.total)),
          h("div", null, h("span", null, "Coste CP"), h("b", null, fmt(d.stats.cp))),
          d.deckCode ? h("div", null, h("span", null, "Código"), h("b", { class: "code" }, d.deckCode)) : null),
        d.stats.unknown ? h("p", { class: "small faint" }, `${d.stats.unknown} cartas sin datos de rareza no cuentan en el CP.`) : null,
        h("div", { class: "group-title" }, "Curva"),
        h("div", { class: "curve" }, curve.map(([k, v]) => h("div", { class: "col" }, h("span", { class: "v" }, v || ""), h("span", { class: "colbar", style: `height:${(v / maxC) * 80}%` }), h("span", { class: "k" }, k)))),
        h("div", { class: "group-title" }, "Colores"),
        bars(Object.entries(d.stats.colors).sort((a, b) => b[1] - a[1]).map(([c, v]) => [COLOR_ES[c] || c, v]), {
          colorFn: (k) => cssColor(Object.keys(COLOR_ES).find((c) => COLOR_ES[c] === k) || "accent"),
        }),
        d.notes && d.notes.length ? h("div", null, h("div", { class: "group-title" }, "Notas de la fuente (inglés)"), d.notes.map((n) => h("p", { class: "small muted" }, n))) : null,
        h("div", { class: "row", style: "margin-top:10px" }, copyBtn, h("a", { class: "btn", href: d.url, target: "_blank", rel: "noopener" }, "Fuente ↗"))));
  }

  function viewDeck(id) {
    const a = archById.get(id);
    if (!a) return [h("h1", null, "Mazo no encontrado"), h("a", { href: "#/mazos" }, "← Volver a mazos")];
    const lists = decksByArch.get(id) || [];
    const holder = h("div");
    const tabs = h("div", { class: "tabs", role: "tablist" });
    const select = (i) => {
      [...tabs.children].forEach((b, j) => { b.classList.toggle("on", i === j); b.setAttribute("aria-selected", i === j ? "true" : "false"); });
      holder.replaceChildren(deckListView(lists[i]));
    };
    lists.forEach((d, i) => tabs.append(h("button", { type: "button", role: "tab", onclick: () => select(i) }, `${d.source}: ${d.name}`)));
    if (lists.length) select(0);

    return [
      h("p", null, h("a", { href: "#/mazos" }, "← Todos los mazos")),
      h("section", { class: "deckhead" },
        a.keyCard ? h("button", { class: "card", type: "button", onclick: () => openCard(a.keyCard) }, cardImg(a.keyCard, a.name)) : h("div"),
        h("div", null,
          h("div", { class: "row muted small" }, dots(a.colors), a.colors.map((c) => COLOR_ES[c]).join(" / "), "·", a.style),
          h("h1", { style: "margin:.2em 0" }, a.name, " ", devBadge(a)),
          h("p", null, a.summary),
          a.tournament.length ? h("p", { style: "color:var(--accent)" }, `🏆 LDCC Shardbreaker #1: ${a.tournament.join(", ")}`) : null,
          h("div", { class: "srctable" }, meta.sources.map((s) => h("a", { class: "s", href: s.url, target: "_blank", rel: "noopener", title: s.method }, tierBadge(a.tiers[s.id]), s.name)))),
        h("div", { style: "text-align:center" }, tierBadge(a.tier, "big"), h("div", { class: "small muted", style: "margin-top:6px" }, scoreText(a)), h("div", { class: "small faint" }, `${a.n} fuentes`))),

      a.outlook ? h("div", { class: "notice devnotice" }, h("b", null, `${a.outlook.label || "En desarrollo"}: `), a.outlook.text,
        (a.related || []).length ? [" Relacionado: ", a.related.map((rid) => archById.get(rid)).filter(Boolean).map((r) => h("a", { class: "pill", href: `#/mazo/${r.id}`, style: "margin:0 4px" }, tierBadge(r.tier), r.name))] : null,
        (a.outlook.sources || []).length ? h("div", { class: "small faint", style: "margin-top:6px" }, "Fuentes: ", a.outlook.sources.map((src, i) => [i ? " · " : "", h("a", { href: src.url, target: "_blank", rel: "noopener" }, src.name)])) : null) : null,

      h("div", { class: "grid cols-2", style: "margin-top:20px" },
        h("div", { class: "panel" }, h("h3", null, "Plan de juego"), h("p", null, a.plan || "Sin descripción detallada todavía."),
          a.packs.length ? h("p", { class: "small" }, "Sobres prioritarios: ", a.packs.map((p) => h("a", { class: "pill", href: "#/sobres", style: "margin-right:4px" }, p))) : null,
          a.winrate && a.winrate.dad ? h("p", { class: "small muted" }, `Win rate simulado: ${a.winrate.dad}% (digimonalysiondecks.com)`) : null,
          a.cpMin ? h("p", { class: "small muted" }, `Coste aproximado: desde ${fmt(a.cpMin)} CP`) : null,
          !a.outlook && (a.related || []).length ? h("p", { class: "small" }, "Mazos relacionados: ", a.related.map((rid) => archById.get(rid)).filter(Boolean)
            .map((r) => h("a", { class: "pill", href: `#/mazo/${r.id}`, style: "margin-right:4px" }, tierBadge(r.tier), r.name, " ", devBadge(r)))) : null),
        h("div", { class: "panel" },
          h("h3", null, "Puntos fuertes"), h("ul", { class: "clean pros" }, a.strengths.map((s) => h("li", null, s))),
          h("h3", { style: "margin-top:12px" }, "Puntos débiles"), h("ul", { class: "clean cons" }, a.weaknesses.map((s) => h("li", null, s))))),

      a.keyCards.length ? [h("h2", null, "Cartas clave"), h("div", { class: "cardgrid" }, a.keyCards.map((k) => cardTile(k, { caption: (cardById.get(k) || {}).rarity || "" })))] : null,

      a.deckCodes.length ? [h("h2", null, "Códigos de mazo"),
        h("p", { class: "muted small" }, "Impórtalos en el juego desde el editor de mazos."),
        h("div", { class: "row" }, a.deckCodes.map((c) => h("button", { class: "btn", type: "button", title: "Copiar código", onclick: async (e) => {
          try { await navigator.clipboard.writeText(c.code); e.currentTarget.lastChild.textContent = " ¡copiado!"; } catch { /* sin portapapeles */ }
        } }, h("span", { class: "code" }, c.code), h("span", { class: "faint" }, ` ${sources.get(c.source).name}`))))] : null,

      h("h2", null, `Listas (${lists.length})`),
      lists.length ? [tabs, holder] : h("p", { class: "muted" }, "Todavía no hay una lista completa recopilada para este arquetipo",
        (a.related || []).length ? [": de momento, usa como base ", a.related.map((rid) => archById.get(rid)).filter(Boolean).map((r, i) => [i ? ", " : "", h("a", { href: `#/mazo/${r.id}` }, r.name)]), "."] : "; usa los códigos de mazo de arriba o la fuente."),
    ];
  }

  function viewCommunityDeck(id) {
    const d = DB.decks.find((x) => x.id === id);
    if (!d) return [h("h1", null, "Lista no encontrada"), h("a", { href: "#/mazos" }, "← Volver a mazos")];
    return [h("p", null, h("a", { href: "#/mazos" }, "← Todos los mazos")), h("h1", null, d.name),
      h("p", { class: "muted" }, "Lista de la comunidad publicada en ", d.source, d.author ? ` por ${d.author}` : "", ". No aparece en las tier lists."), deckListView(d)];
  }

  // ---------- vista: Cartas ----------
  const cf = { q: "", colors: new Set(), type: "", level: "", rarity: "", set: "", pack: "", metaOnly: false, sort: "id" };
  const PAGE = 120;
  function viewCards() {
    const sets = [...new Set(DB.cards.map((c) => c.id.split("-")[0]))].sort();
    const grid = h("div", { class: "cardgrid" });
    const count = h("p", { class: "muted small" });
    const more = h("button", { class: "btn", type: "button", style: "margin:18px auto;display:flex" }, "Mostrar más");
    let shown = PAGE, result = [];

    const text = (c) => `${c.name} ${c.id} ${c.traits.join(" ")} ${Object.values(c.effects).flat(2).map((s) => (Array.isArray(s) ? s[1] : s)).join(" ")}`.toLowerCase();
    const textCache = new Map(DB.cards.map((c) => [c.id, text(c)]));
    const sorters = {
      id: (a, b) => a.id.localeCompare(b.id, "en", { numeric: true }),
      name: (a, b) => a.name.localeCompare(b.name),
      cost: (a, b) => (a.cost ?? 99) - (b.cost ?? 99),
      dp: (a, b) => (b.dp || 0) - (a.dp || 0),
      level: (a, b) => (a.level || 0) - (b.level || 0),
      usage: (a, b) => ((DB.usage[b.id] || {}).decks || 0) - ((DB.usage[a.id] || {}).decks || 0),
    };
    const apply = () => {
      const q = cf.q.trim().toLowerCase();
      result = DB.cards.filter((c) =>
        (!q || textCache.get(c.id).includes(q)) &&
        (!cf.colors.size || c.colors.some((x) => cf.colors.has(x))) &&
        (!cf.type || c.type === cf.type) &&
        (!cf.level || String(c.level) === cf.level) &&
        (!cf.rarity || c.rarity === cf.rarity) &&
        (!cf.set || c.id.split("-")[0] === cf.set) &&
        (!cf.pack || (c.packs || []).includes(cf.pack)) &&
        (!cf.metaOnly || DB.usage[c.id])).sort(sorters[cf.sort]);
      shown = PAGE;
      draw();
    };
    const draw = () => {
      count.textContent = `${result.length} cartas`;
      grid.navIds = result.map((c) => c.id); // en el modal se puede recorrer todo el resultado, no solo lo mostrado
      grid.replaceChildren(...result.slice(0, shown).map((c) => cardTile(c.id, {
        badge: DB.usage[c.id] ? `★ ${DB.usage[c.id].decks}` : null,
        caption: `${c.id} · ${RARITY_SHORT[c.rarity] || c.rarity || ""}`,
      })));
      more.hidden = shown >= result.length;
    };
    more.addEventListener("click", () => { shown += PAGE; draw(); });

    const sel = (label, key, opts) => h("label", { class: "field" }, label, h("select", { onchange: (e) => { cf[key] = e.target.value; apply(); } },
      opts.map(([v, t]) => h("option", { value: v, selected: cf[key] === v }, t))));
    const colorBtns = h("div", { class: "colorpicks" }, COLORS.map((c) => h("button", {
      type: "button", class: `c-${c} ${cf.colors.has(c) ? "on" : cf.colors.size ? "off" : ""}`, title: COLOR_ES[c], "aria-pressed": cf.colors.has(c) ? "true" : "false",
      onclick: (e) => {
        cf.colors.has(c) ? cf.colors.delete(c) : cf.colors.add(c);
        [...colorBtns.children].forEach((b, i) => { const on = cf.colors.has(COLORS[i]); b.className = `c-${COLORS[i]} ${on ? "on" : cf.colors.size ? "off" : ""}`; b.setAttribute("aria-pressed", on); });
        apply();
      },
    })));
    const search = h("input", { type: "search", placeholder: "Nombre, número, rasgo o texto de efecto…", value: cf.q });
    let t;
    search.addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { cf.q = e.target.value; apply(); }, 150); });
    apply();
    return [
      h("h1", null, "Base de datos de cartas"),
      h("p", { class: "muted" }, "Todas las cartas disponibles en Digimon Alysion. ★ indica en cuántas listas del meta aparece la carta."),
      h("div", { class: "filters" },
        h("label", { class: "field wide" }, "Buscar", search),
        h("div", { class: "field" }, "Colores", colorBtns),
        sel("Tipo", "type", [["", "Todos"], ...Object.keys(TYPE_ES).map((k) => [k, TYPE_ES[k]])]),
        sel("Nivel", "level", [["", "Todos"], ...[2, 3, 4, 5, 6, 7].map((n) => [String(n), `Lv.${n}`])]),
        sel("Rareza", "rarity", [["", "Todas"], ...Object.keys(RARITY_ES).filter((r) => DB.cards.some((c) => c.rarity === r)).map((r) => [r, RARITY_ES[r]])]),
        sel("Set", "set", [["", "Todos"], ...sets.map((s) => [s, s])]),
        sel("Sobre / mazo", "pack", [["", "Todos"], ...DB.packs.map((p) => [p.code, `${p.code} ${p.name}`])]),
        sel("Ordenar", "sort", [["id", "Número"], ["name", "Nombre"], ["cost", "Coste"], ["level", "Nivel"], ["dp", "DP"], ["usage", "Uso en el meta"]]),
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: cf.metaOnly, onchange: (e) => { cf.metaOnly = e.target.checked; apply(); } }), "Solo cartas del meta")),
      count, grid, more,
    ];
  }

  // "50 + 4 Digi-Huevos" para una lista con copias.
  function listCount(list) {
    let main = 0, eggs = 0;
    for (const l of list) ((cardById.get(l.id) || {}).type === "Digi-Egg" ? (eggs += l.qty) : (main += l.qty));
    return eggs ? `${main} + ${eggs} Digi-Huevos` : `${main} cartas`;
  }
  // ---------- vista: Sobres ----------
  function viewPacks() {
    const boosters = DB.packs.filter((p) => p.kind === "booster");
    const others = DB.packs.filter((p) => p.kind !== "booster");
    const packBlock = (p) => {
      const metaCards = p.cards.filter((id) => DB.usage[id]).map((id) => [id, DB.usage[id]])
        .sort((a, b) => b[1].decks - a[1].decks);
      const highValue = metaCards.filter(([id]) => ["Rare", "Super Rare", "Secret Rare"].includes((cardById.get(id) || {}).rarity));
      const archs = meta.archetypes.filter((a) => a.packs.includes(p.code)).sort((x, y) => y.score - x.score);
      return h("section", { class: "panel", id: p.code },
        h("div", { class: "packhead" }, packArt(p, "big"), h("div", null,
          h("div", { class: "row" }, h("h2", { style: "margin:0" }, `${p.code} · ${p.name}`), h("span", { class: "spacer" }), h("span", { class: "pill" }, p.list ? listCount(p.list) : `${p.cards.length} cartas`)),
          PACK_ES[p.code] || p.description ? h("p", { class: "muted", style: "margin-top:8px" }, PACK_ES[p.code] || p.description) : null)),
        archs.length ? h("p", { class: "small" }, "Mazos que lo necesitan: ", archs.map((a) => h("a", { class: "pill", href: `#/mazo/${a.id}`, style: "margin:2px" }, tierBadge(a.tier), a.name))) : null,
        p.rates.length ? h("div", { class: "tablewrap", style: "margin:12px 0" }, h("table", null,
          h("thead", null, h("tr", null, ["Rareza", "Cartas", "Por hueco", "Carta concreta / hueco", "Carta concreta / sobre"].map((t) => h("th", null, t)))),
          h("tbody", null, p.rates.map((r) => h("tr", null, h("td", null, RARITY_ES[r.rarity] || r.rarity), h("td", null, r.count), h("td", null, r.slot), h("td", null, r.perCardSlot), h("td", null, r.perCardPack)))))) : null,
        highValue.length ? [h("div", { class: "group-title" }, `Raras, SR y SEC del meta (${highValue.length})`),
          h("div", { class: "cardgrid small" }, highValue.map(([id, u]) => cardTile(id, { badge: `${u.decks}`, caption: RARITY_SHORT[cardById.get(id).rarity] })))] : null,
        h("details", { style: "margin-top:10px" }, h("summary", { class: "muted", style: "cursor:pointer" }, p.list ? `Ver la lista (${p.cards.length} cartas distintas)` : `Ver las ${p.cards.length} cartas`),
          h("div", { class: "cardgrid small", style: "margin-top:10px" }, p.list ? p.list.map((l) => cardTile(l.id, { qty: l.qty })) : p.cards.map((id) => cardTile(id))),
          p.source ? h("p", { class: "small faint", style: "margin:8px 0 0" }, "Lista según ", h("a", { href: p.source, target: "_blank", rel: "noopener" }, "Game8"), ".") : null));
    };
    return [
      h("h1", null, "Sobres y mazos de inicio"),
      h("p", { class: "muted" }, meta.rules.packs),
      h("div", { class: "grid" }, boosters.map(packBlock)),
      h("h2", null, "Mazos de inicio (ST) y de entrada (EN)"),
      h("p", { class: "muted" }, meta.rules.starters),
      h("div", { class: "grid cols-2" }, others.map(packBlock)),
    ];
  }

  // ---------- vista: Tienda ----------
  function viewShop() {
    const starters = DB.packs.filter((p) => p.kind === "starter");
    const promos = DB.cards.filter((c) => c.id.startsWith("P-")).map((c) => c.id);
    const deckRow = (code, name, extra, tier) => {
      const p = packByCode.get(code);
      return h("div", { class: "shopdeck" },
        p ? h("a", { href: `#/sobres/${encodeURIComponent(code)}`, "aria-hidden": "true", tabindex: "-1" }, packArt(p, "thumb")) : h("span", { class: "packart thumb shopicon" }, "🃏"),
        h("div", null,
          h("div", { class: "row", style: "gap:6px" }, tier ? tierBadge(tier) : null,
            p ? h("a", { href: `#/sobres/${encodeURIComponent(code)}` }, h("b", null, `${code} · ${name}`)) : h("b", null, `${code} · ${name}`)),
          h("div", { class: "small muted" }, extra)));
    };
    return [
      h("h1", null, "Tienda"),
      h("p", { class: "muted" }, SHOP.where || ""),
      h("div", { class: "panel" }, h("h3", null, "Qué se puede comprar"), h("ul", { class: "clean" }, (SHOP.sells || []).map((t) => h("li", null, t)))),
      h("h2", null, `Mazos de inicio (ST) · ${SHOP.deckPrice || "250 DigiGems"} cada uno`),
      h("p", { class: "muted" }, SHOP.deckHow || ""),
      h("div", { class: "grid cols-3" }, starters.map((p) => deckRow(p.code, p.name, `${p.cards.length} cartas distintas · cartas exclusivas (no salen en sobres)`, (SHOP.starterTiers || {})[p.code]))),
      h("h2", null, `Mazos de entrada (EN) · ${SHOP.deckPrice || "250 DigiGems"} cada uno`),
      h("p", { class: "muted" }, SHOP.entryNote || ""),
      h("div", { class: "grid cols-3" }, (SHOP.entryDecks || []).map((d) => deckRow(d.code, d.name, [`Misión para desbloquearlo: ${d.mission}`, h("br"), d.list ? "Lista completa: 50 cartas + 4 Digi-Huevos" : "Lista de cartas pendiente"], d.tier))),
      h("p", { class: "small faint" }, "Tier de los mazos ST y EN según Game8. ", SHOP.storyDecks || ""),
      h("h2", null, `Cartas promo · ${SHOP.promoPrice || "desde 500 monedas por copia"}`),
      h("p", { class: "muted" }, "Solo se consiguen en la Tienda, con monedas: no salen en sobres ni se pueden crear con CP. ★ = número de listas del meta que la usan."),
      h("div", { class: "cardgrid small" }, promos.map((id) => cardTile(id, { badge: DB.usage[id] ? `★ ${DB.usage[id].decks}` : null, caption: id }))),
      (SHOP.restricted || []).length ? [
        h("h2", null, "Cartas restringidas"),
        h("p", { class: "muted" }, SHOP.restrictedNote || ""),
        h("div", { class: "cardgrid small" }, SHOP.restricted.map((id) => cardTile(id, { caption: id })))] : null,
      h("p", { class: "small faint", style: "margin-top:18px" }, `Datos de la Tienda actualizados el ${SHOP.updated || "—"}. Fuentes: `,
        (SHOP.sources || []).map((src, i) => [i ? " · " : "", h("a", { href: src.url, target: "_blank", rel: "noopener" }, src.name)])),
    ];
  }

  // ---------- vista: Guía ----------
  function viewGuide() {
    const r = meta.rules;
    return [
      h("h1", null, "Guía rápida"),
      h("div", { class: "grid cols-2" },
        h("div", { class: "panel" }, h("h3", null, "Construcción de mazos"), h("p", null, r.deck),
          h("h3", null, "Crear cartas (CP)"),
          h("div", { class: "kv" }, Object.entries(r.craft).map(([k, v]) => h("div", null, h("span", null, RARITY_ES[k] || k), h("b", null, `${fmt(v)} CP`)))),
          h("p", { class: "small muted" }, r.dismantle)),
        h("div", { class: "panel" }, h("h3", null, "Consejos F2P"), h("ul", { class: "clean" }, r.f2p.map((t) => h("li", null, t))))),
      h("h2", null, "Metodología"),
      h("div", { class: "panel" },
        h("p", null, "Cada fuente asigna un tier a los mazos que valora. Convertimos cada tier en puntos (S=5, A=4, B=3, C=2, D=1) y calculamos una media ponderada con una fuente neutra extra de 3 puntos, para que un mazo valorado por una sola fuente no supere a uno con consenso amplio."),
        h("p", null, "El tier de consenso sale de esa puntuación: S ≥ 4,3 · A ≥ 3,6 · B ≥ 3,0 · C ≥ 2,5 · D por debajo. Los mazos equivalentes de distintas fuentes se agrupan en un solo arquetipo (por ejemplo, «Greymon Midrange» de Game8 y «Omnimon» de otras webs)."),
        h("p", { class: "muted small" }, "Coste en CP de cada lista: suma del coste de crear cada copia según su rareza, sin contar arte alternativo ni cartas que ya tengas.")),
      h("h2", null, "Fuentes"),
      h("div", { class: "tablewrap" }, h("table", null,
        h("thead", null, h("tr", null, h("th", null, "Fuente"), h("th", null, "Fecha"), h("th", null, "Método"))),
        h("tbody", null, meta.sources.map((s) => h("tr", null, h("td", null, h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name)), h("td", null, s.date), h("td", { style: "white-space:normal" }, s.method)))))),
      h("p", { class: "muted small", style: "margin-top:12px" }, "Cartas, sobres y listas importadas de MetaAlysion y simbozz.gg. Los datos se regeneran con scripts/scrape.sh, scripts/build_data.py y scripts/bundle.py (ver README)."),
    ];
  }

  // ---------- enrutador ----------
  const routes = { meta: viewMeta, mazos: viewDecks, mazo: viewDeck, lista: viewCommunityDeck, cartas: viewCards, sobres: viewPacks, tienda: viewShop, guia: viewGuide };
  function render() {
    const [name, arg] = location.hash.replace(/^#\/?/, "").split("/");
    const view = routes[name] || viewMeta;
    const nav = name === "mazo" || name === "lista" ? "mazos" : routes[name] ? name : "meta";
    document.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === nav));
    app.replaceChildren(...[view(decodeURIComponent(arg || ""))].flat(Infinity).filter(Boolean));
  }
  let lastRoute = "";
  window.addEventListener("hashchange", () => {
    const route = location.hash.split("/").slice(0, 2).join("/");
    if (modal.open) modal.close();
    render();
    const [name, arg] = location.hash.replace(/^#\/?/, "").split("/");
    const target = name === "sobres" && arg && document.getElementById(decodeURIComponent(arg));
    if (target) target.scrollIntoView({ block: "start" });
    else if (route !== lastRoute) window.scrollTo(0, 0);
    lastRoute = route;
  });
  render();
  { // enlace directo a un sobre al cargar la página
    const [name, arg] = location.hash.replace(/^#\/?/, "").split("/");
    const target = name === "sobres" && arg && document.getElementById(decodeURIComponent(arg));
    if (target) target.scrollIntoView({ block: "start" });
  }
})();
