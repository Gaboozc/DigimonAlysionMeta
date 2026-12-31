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
    "BD-05": "Nuevas versiones de Omnimon (Omnimon y Omnimon Zwart), Shoutmon DX, LordKnightmon y apoyo para mazos existentes. Originales de ALYSION: Tactimon y Mukuro Kasukabe, con una línea morada de Wizard.",
  };
  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("es-ES"));

  // Puntuación de consenso: media bayesiana de los puntos de cada fuente (S=5 … D=1),
  // con una "fuente fantasma" de 3 puntos para que un solo voto no domine.
  // Las fuentes anteriores al último sobre (meta.seasonStart) pesan menos (meta.staleWeight):
  // valoran mazos de otra temporada.
  const PRIOR = 3, PRIOR_W = 0.5;
  const srcWeight = (id) => { const s = sources.get(id); return s && meta.seasonStart && String(s.date) < meta.seasonStart ? (meta.staleWeight ?? 1) : 1; };
  for (const a of meta.archetypes) {
    const votes = Object.entries(a.tiers).map(([id, t]) => [meta.tierPoints[t], srcWeight(id)]);
    a.n = votes.length;
    // Sin ninguna fuente (p. ej. mazos en desarrollo) no se inventa un tier: queda "sin valorar".
    const W = votes.reduce((x, v) => x + v[1], 0);
    a.score = a.n ? (votes.reduce((x, v) => x + v[0] * v[1], 0) + PRIOR * PRIOR_W) / (W + PRIOR_W) : 0;
    a.tier = !a.n ? null : a.score >= 4.3 ? "S" : a.score >= 3.6 ? "A" : a.score >= 3.0 ? "B" : a.score >= 2.5 ? "C" : "D";
    const wins = meta.tournaments.flatMap((t) => t.results).filter((r) => r.archetype === a.id);
    a.tournament = wins.map((r) => r.place);
    const lists = decksByArch.get(a.id) || [];
    const cps = [...Object.values(a.cp || {}), ...lists.filter((d) => !d.stats.unknown).map((d) => d.stats.cp)].filter(Boolean);
    a.cpMin = cps.length ? Math.min(...cps) : null;
  }
  const ranked = [...meta.archetypes].sort((x, y) => y.score - x.score || y.n - x.n);
  const rated = ranked.filter((a) => a.n);
  const isNewSet = (a) => a.outlook && /^Nuevo /.test(a.outlook.label || "");
  const developing = meta.archetypes.filter((a) => a.outlook && !isNewSet(a));
  const newSet = meta.archetypes.filter(isNewSet);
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
        h("div", { class: "meta" }, dots(a.colors), h("span", { class: "srcs" }, meta.sources.map((s) => a.tiers[s.id] ? h("span", { class: `tier ${a.tiers[s.id]}${srcWeight(s.id) < 1 ? " stale" : ""}`, title: `${s.name}: ${a.tiers[s.id]}${srcWeight(s.id) < 1 ? " (anterior a la temporada actual)" : ""}` }, a.tiers[s.id]) : null)),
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
  const KIND_ES = { booster: "Sobre", starter: "Mazo de inicio", entry: "Mazo de entrada", story: "Mazo del Modo Historia" };
  // Cartas de mazos especiales que el juego aún no vende: solo aparecen en listas del meta.
  const SPECIAL_SETS = { ST10: "Carta del mazo especial ST-10 (Mastemon)", ED01: "Carta del mazo especial ED-01 de ALYSION (Rubeusdramon y Yukinamon)" };
  const ALYSION_STARTERS = { SD01: "Mazo de inicio de ALYSION SD-01 (Gemmon)", SD02: "Mazo de inicio de ALYSION SD-02 (Yukinamon)" };
  // Portada del sobre: arte real para BD-01..04; para mazos ST/EN, su carta de portada (el Digimon de más nivel).
  const PACK_ART = { "BD-01": "assets/packs/BD-01.webp", "BD-02": "assets/packs/BD-02.webp", "BD-03": "assets/packs/BD-03.webp", "BD-04": "assets/packs/BD-04.webp", "BD-05": "https://assets.simbozz.gg/Digimon_Alysion/BT5-086.webp" };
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
      const qty = inList ? h("span", { class: "small muted" }, ` · ×${inList.qty} en el mazo`) : null;
      if (p.kind === "story") return h("li", { class: "packli" }, art, h("div", null, link, qty,
        h("div", { class: "small muted" }, "Se consigue gratis en el Modo Historia.")));
      if (p.kind !== "booster") return h("li", { class: "packli" }, art, h("div", null, shopTag(), link, qty,
        h("div", { class: "small muted" }, `Se compra en la Tienda: llave del mazo por ${SHOP.deckPrice || "250 DigiGems"}; recibes el mazo al completar su misión.${p.kind === "starter" && /^ST\d/.test(c.id) ? " No sale en los sobres." : ""}`)));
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
        : SPECIAL_SETS[set] ? `${SPECIAL_SETS[set]}. No sale en los sobres y aún no está a la venta en la Tienda; la usan algunas listas del meta.`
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
          h("div", { class: "row small", style: "margin-top:4px" }, tierBadge(a.tier), `${a.score.toFixed(2)} pts · ${a.n} ${a.n === 1 ? "fuente" : "fuentes"}`),
          a.tournament.length ? h("div", { class: "small", style: "color:var(--accent)" }, `🏆 ${a.tournament.join(", ")} en LDCC`) : null)))),

      h("h2", null, "Tier list de consenso"),
      h("p", { class: "muted small" }, "Cada mini-casilla es el tier que le da una fuente (en el orden: ", meta.sources.map((s) => s.name).join(", "), "). El número es la puntuación media ponderada (5 = S). Las casillas atenuadas son de fuentes anteriores al último sobre (", meta.seasonStart || "—", ") y cuentan ", String(meta.staleWeight ?? 1).replace(".", ","), " de voto; las de la temporada actual, 1."),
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
      newSet.length ? h("section", { class: "panel devpanel" },
        h("h2", { style: "margin:0 0 4px" }, "Nuevos de BD-05 (Battle of Omni)"),
        h("p", { class: "muted small", style: "margin:0 0 12px" }, "Arquetipos que llegan con el último sobre. Las tier lists aún no los han puntuado: tienen estrategia y listas de guía, pero no tier."),
        h("div", { class: "grid cols-2" }, newSet.map((a) => h("a", { class: "devcard", href: `#/mazo/${a.id}` },
          a.keyCard ? h("div", { class: "deck-thumb", style: "width:64px;flex:none" }, cardImg(a.keyCard, a.name)) : null,
          h("div", null,
            h("div", { class: "row" }, h("b", null, a.name)),
            h("div", { class: "small muted devmeta" }, dots(a.colors), `${a.style} · Sin valorar`),
            h("p", { class: "small", style: "margin:0" }, a.summary)))))) : null,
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
        d.proposal ? h("p", { class: "small devtag", style: "display:block;white-space:normal" }, "Deck personalizado de esta web: lista teórica armada con el texto de las cartas; no sale de ninguna fuente ni de partidas reales.") : null,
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
        d.notes && d.notes.length ? h("div", null, h("div", { class: "group-title" }, d.proposal ? "Cómo funciona" : "Notas de la fuente (inglés)"), d.notes.map((n) => h("p", { class: "small muted" }, n))) : null,
        h("div", { class: "row", style: "margin-top:10px" }, copyBtn, d.id ? h("a", { class: "btn primary", href: d.proposal ? `#/deck/${encodeURIComponent(d.id)}` : `#/builder/${encodeURIComponent(d.id)}` }, d.proposal ? "Ver en Decks personalizados" : "Copiar al Deck Builder") : null, d.url ? h("a", { class: "btn", href: d.url, target: "_blank", rel: "noopener" }, "Fuente ↗") : null)));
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
        h("div", { style: "text-align:center" }, tierBadge(a.tier, "big"), h("div", { class: "small muted", style: "margin-top:6px" }, scoreText(a)), h("div", { class: "small faint" }, `${a.n} ${a.n === 1 ? "fuente" : "fuentes"}`))),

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

      (() => { const mb = matchupBlock(a); return mb ? h("section", { class: "panel", style: "margin-top:14px" }, h("h3", null, "Matchups y counters"), mb) : null; })(),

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
          p.source ? h("p", { class: "small faint", style: "margin:8px 0 0" }, "Lista según ", h("a", { href: p.source, target: "_blank", rel: "noopener" }, "Game8"), ".", p.deckCode ? ` Código de mazo: ${p.deckCode}.` : "") : null,
          !p.list && p.kind !== "booster" ? h("p", { class: "small faint", style: "margin:8px 0 0" }, "Aún no hay una lista completa publicada: se muestran las cartas propias del mazo.", p.info ? ` ${p.info}.` : "") : null,
          p.list ? h("a", { class: "btn", href: `#/builder/pack:${p.code}`, style: "margin-top:8px" }, "Copiar al Deck Builder") : null));
    };
    return [
      h("h1", null, "Sobres y mazos de inicio"),
      h("p", { class: "muted" }, meta.rules.packs),
      h("div", { class: "grid" }, boosters.map(packBlock)),
      h("h2", null, "Mazos de inicio (ST), de entrada (EN) y del Modo Historia (SD)"),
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
      h("div", { class: "grid cols-3" }, starters.map((p) => deckRow(p.code, p.name, p.list ? `Lista completa: 50 cartas + 4 Digi-Huevos · ${p.cards.length} cartas distintas` : `${p.cards.length} cartas propias · lista completa pendiente`, (SHOP.starterTiers || {})[p.code]))),
      h("h2", null, `Mazos de entrada (EN) · ${SHOP.deckPrice || "250 DigiGems"} cada uno`),
      h("p", { class: "muted" }, SHOP.entryNote || ""),
      h("div", { class: "grid cols-3" }, (SHOP.entryDecks || []).map((d) => deckRow(d.code, d.name, [`Misión para desbloquearlo: ${d.mission}`, h("br"), d.list ? "Lista completa: 50 cartas + 4 Digi-Huevos" : "Lista de cartas pendiente"], d.tier))),
      h("h2", null, "Mazos del Modo Historia (SD) · gratis"),
      h("p", { class: "muted" }, SHOP.storyDecks || ""),
      h("div", { class: "grid cols-3" }, DB.packs.filter((p) => p.kind === "story").map((p) => deckRow(p.code, p.name, "Recompensa del Modo Historia · lista completa: 50 cartas + 4 Digi-Huevos"))),
      h("p", { class: "small faint" }, "Tier de los mazos ST y EN según Game8."),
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
        h("p", null, "Cada fuente asigna un tier a los mazos que valora. Convertimos cada tier en puntos (S=5, A=4, B=3, C=2, D=1) y calculamos una media ponderada con media fuente neutra extra de 3 puntos, para que un mazo valorado por una sola fuente no supere a uno con consenso amplio."),
        h("p", null, "Cuando sale un sobre nuevo, las tier lists anteriores dejan de reflejar el meta: las fuentes con fecha anterior al ", meta.seasonStart || "—", " (inicio de la temporada actual) cuentan solo ", String(meta.staleWeight ?? 1).replace(".", ","), " de voto, y las posteriores 1 voto entero."),
        h("p", null, "El tier de consenso sale de esa puntuación: S ≥ 4,3 · A ≥ 3,6 · B ≥ 3,0 · C ≥ 2,5 · D por debajo. Los mazos equivalentes de distintas fuentes se agrupan en un solo arquetipo (por ejemplo, «Greymon Midrange» de Game8 y «Omnimon» de otras webs)."),
        h("p", { class: "muted small" }, "Coste en CP de cada lista: suma del coste de crear cada copia según su rareza, sin contar arte alternativo ni cartas que ya tengas.")),
      h("h2", null, "Fuentes"),
      h("div", { class: "tablewrap" }, h("table", null,
        h("thead", null, h("tr", null, h("th", null, "Fuente"), h("th", null, "Fecha"), h("th", null, "Peso"), h("th", null, "Método"))),
        h("tbody", null, meta.sources.map((s) => h("tr", null, h("td", null, h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name)), h("td", null, s.date), h("td", { class: "center" }, String(srcWeight(s.id)).replace(".", ",")), h("td", { style: "white-space:normal" }, s.method)))))),
      h("p", { class: "muted small", style: "margin-top:12px" }, "Cartas, sobres y listas importadas de MetaAlysion y simbozz.gg. Los datos se regeneran con scripts/scrape.sh, scripts/build_data.py y scripts/bundle.py (ver README)."),
    ];
  }

  // ---------- editor de mazos ----------
  // Todo se calcula en el navegador a partir de los datos de las cartas; el mazo se guarda en localStorage.
  const ED_KEY = "alysion-editor-v1";
  const MAIN_SIZE = 50, EGG_MAX = 5, MAX_COPIES = 4;
  const RESTRICTED = new Set(SHOP.restricted || []);
  const maxCopies = (id) => (RESTRICTED.has(id) ? 1 : MAX_COPIES);
  const isEgg = (c) => c && c.type === "Digi-Egg";
  const byCardOrder = (a, b) => {
    const A = cardById.get(a) || {}, B = cardById.get(b) || {};
    const t = ["Digi-Egg", "Digimon", "Tamer", "Option"];
    return t.indexOf(A.type) - t.indexOf(B.type) || (A.level || 0) - (B.level || 0) || (A.cost ?? 0) - (B.cost ?? 0) || a.localeCompare(b, "en", { numeric: true });
  };

  // Herramientas de interacción que se buscan en el texto (inglés) de cada carta.
  const TOOLS = [
    ["blocker", "Blocker", "Bloquea ataques (palabra clave Blocker)."],
    ["minusDP", "Reducir DP", "Efectos de -DP: eliminan sin atacar y superan a los Blockers."],
    ["delete", "Eliminar", "Efectos que eliminan Digimon directamente."],
    ["sweep", "Barrido", "Afectan a todos los Digimon rivales o a varios a la vez."],
    ["bounce", "Devolver a la mano", "Devuelven Digimon rivales a la mano."],
    ["bottom", "Al fondo del mazo", "Mandan Digimon rivales al fondo del mazo."],
    ["suspend", "Suspender rivales", "Suspenden Digimon del rival."],
    ["strip", "Quitar fuentes", "De-Digivolve o descartar cartas de digievolución."],
    ["piercing", "Piercing", "Siguen chequeando seguridad tras ganar una batalla."],
    ["jamming", "Jamming", "No mueren al combatir contra Digimon de seguridad."],
    ["rush", "Rush", "Pueden atacar el turno en que salen."],
    ["securityAttack", "Security A.", "Chequean seguridades extra."],
    ["reboot", "Reboot", "Se reactivan en el turno rival."],
    ["retaliation", "Retaliation", "Si los eliminan en batalla, eliminan al atacante."],
    ["draw", "Robo", "Roban cartas o añaden cartas a la mano."],
    ["memory", "Memoria", "Dan memoria extra."],
    ["recovery", "Recuperar seguridad", "Añaden cartas a tu seguridad."],
    ["recursion", "Recursión", "Recuperan o juegan cartas desde la basura."],
    ["digiburst", "Digi-Burst", "Efectos pagados quitando fuentes propias."],
    ["digisorption", "Digisorción", "Reducen el coste de digievolución suspendiendo Digimon propios."],
  ];
  const TOOL_LABEL = Object.fromEntries(TOOLS.map(([k, l]) => [k, l]));
  const TOOL_HELP = Object.fromEntries(TOOLS.map(([k, , d]) => [k, d]));
  // ---------- matchups ----------
  // meta.matchups: guía de counters de digimonalysiondecks.com (counters) y notas de las guías de mazo de simbozz.gg (notes).
  const MU = meta.matchups || { plans: [] };
  const planFor = new Map(MU.plans.map((p) => [p.vs, p]));
  const MU_SRC = { dad: (MU.source && MU.source.name) || "digimonalysiondecks.com", sb: "simbozz.gg" };
  const muCounters = new Map(), muBeats = new Map();
  const addRel = (map, a, b, src) => {
    if (a === b || !archById.has(a) || !archById.has(b)) return;
    if (!map.has(a)) map.set(a, new Map());
    const m = map.get(a);
    if (!m.has(b)) m.set(b, new Set());
    m.get(b).add(src);
  };
  for (const p of MU.plans) {
    for (const c of p.counters || []) { addRel(muCounters, p.vs, c, "dad"); addRel(muBeats, c, p.vs, "dad"); }
    // Solo las notas contra un mazo concreto (no las de categorías como «mazos agresivos») cuentan como counter.
    for (const n of p.notes || []) if (!n.label) for (const o of n.vs) {
      if (n.verdict === "-") { addRel(muCounters, p.vs, o, "sb"); addRel(muBeats, o, p.vs, "sb"); }
      if (n.verdict === "+") { addRel(muBeats, p.vs, o, "sb"); addRel(muCounters, o, p.vs, "sb"); }
    }
  }
  const archPill = (a, extra) => h("a", { class: "pill", href: `#/mazo/${a.id}`, title: extra || null }, tierBadge(a.tier), dots(a.colors), a.name);
  function relPills(map, id) {
    const m = map.get(id);
    if (!m || !m.size) return null;
    return h("div", { class: "row", style: "gap:6px" }, [...m].map(([oid, srcs]) => [archById.get(oid), srcs]).sort((x, y) => y[0].score - x[0].score)
      .map(([a, srcs]) => archPill(a, `Según ${[...srcs].map((s) => MU_SRC[s]).join(" y ")}`)));
  }
  const VERDICT = { "+": ["ok", "Ventaja"], "-": ["bad", "Desventaja"], "": ["", "Neutral"] };
  // Bloque de matchups de un arquetipo (página del mazo y editor).
  function matchupBlock(a) {
    const plan = planFor.get(a.id);
    const counters = relPills(muCounters, a.id), beats = relPills(muBeats, a.id);
    if (!plan && !counters && !beats) return null;
    const out = [
      h("div", { class: "group-title" }, "Le hacen counter"),
      counters || h("p", { class: "small muted" }, "Las fuentes no señalan ningún counter claro."),
      plan && plan.counterNote ? h("p", { class: "small muted" }, plan.counterNote) : null,
      h("div", { class: "group-title" }, "Hace counter a"),
      beats || h("p", { class: "small muted" }, "Las fuentes no señalan ningún matchup claramente favorable."),
      plan && plan.weakTo.length ? h("p", { class: "small" }, "Lo que le castiga: ", plan.weakTo.map((t) => h("span", { class: "pill", title: TOOL_HELP[t] || "" }, TOOL_LABEL[t] || t))) : null,
    ];
    if (plan && plan.plan.length) out.push(h("details", null, h("summary", { class: "small", style: "cursor:pointer" }, `Cómo jugar contra ${a.name}`),
      h("ul", { class: "clean small" }, plan.plan.map((x) => h("li", null, x)))));
    if (plan && (plan.notes || []).length) {
      out.push(h("details", { class: "munotes", open: true }, h("summary", { class: "small", style: "cursor:pointer" }, `Notas de matchup de su guía (${plan.notes.length})`),
        h("ul", { class: "munotes-list" }, plan.notes.map((n) => {
          const [cls, label] = VERDICT[n.verdict] || VERDICT[""];
          const opps = n.vs.map((x) => archById.get(x)).filter(Boolean);
          return h("li", null,
            h("div", { class: "muhead" }, h("span", { class: `verdict ${cls}` }, label), " ",
              n.label ? [h("b", null, n.label), h("span", { class: "faint small" }, ` (p. ej. ${opps.map((o) => o.name).join(", ")})`)]
                : opps.map((o, i) => [i ? ", " : "", h("a", { href: `#/mazo/${o.id}` }, tierBadge(o.tier), " ", o.name)])),
            h("p", { class: "small" }, n.text));
        })),
        plan.guide ? h("p", { class: "small faint" }, "Fuente: ", h("a", { href: plan.guide.url, target: "_blank", rel: "noopener" }, `guía de ${a.name} en ${plan.guide.name}`), ". ", MU.guidesNote || "") : null));
    }
    out.push(h("p", { class: "small faint" }, "Counters según ", h("a", { href: MU.source && MU.source.url, target: "_blank", rel: "noopener" }, MU_SRC.dad),
      " y las guías de mazo de simbozz.gg. Pasa el ratón por un mazo para ver la fuente."));
    return out;
  }

  const KW_TOOL = { Blocker: "blocker", Piercing: "piercing", Jamming: "jamming", Rush: "rush", "Security A.": "securityAttack", Reboot: "reboot",
    Retaliation: "retaliation", Draw: "draw", "De-Digivolve": "strip", Recovery: "recovery", "Digi-Burst": "digiburst", Digisorption: "digisorption" };
  const TEXT_TOOLS = [
    ["minusDP", /-\d+ ?DP/],
    ["delete", /\bdelete\b[^.]*\bopponent/i],
    ["sweep", /\ball (?:of )?(?:your )?opponent'?s?'? digimon|\bdelete all\b|each of your opponent'?s?'? digimon|\bup to \d+ of your opponent/i],
    ["bounce", /return[^.]*?opponent[^.]*?to (?:its|their) owner'?s?'? hand/i],
    ["bottom", /bottom of (?:its|their) owner'?s?'? deck/i],
    ["suspend", /suspend[^.]*opponent'?s?'? digimon|opponent'?s?'? digimon[^.]*\bsuspend/i],
    ["strip", /trash[^.]*digivolution cards?\b[^.]*opponent|digivolution cards? of [^.]*opponent[^.]*\btrash it/i],
    ["draw", /\bdraw \d|add [^.]*to (?:your|the) hand/i],
    ["memory", /gain \d+ memory|\+\d+ memory/i],
    ["recovery", /top of your security|to your security stack|recovery \+/i],
    ["recursion", /from your (?:trash|recycle bin)/i],
  ];
  const effText = (c) => Object.values(c.effects || {}).flat(2).map((x) => (Array.isArray(x) ? x[1] : x)).join(" ");
  const infoCache = new Map();
  function cardInfo(id) {
    if (infoCache.has(id)) return infoCache.get(id);
    const c = cardById.get(id);
    const info = { tools: new Set(), inheritedTools: new Set(), names: [], traits: [], security: false };
    if (c) {
      for (const [sec, lines] of Object.entries(c.effects || {})) {
        const inherited = /inherit/i.test(sec);
        for (const line of lines) {
          if (line.some(([k, t]) => k === "T" && /^\s*Rule\s*$/.test(t))) continue;
          if (/security/i.test(sec) || line.some(([k, t]) => k === "T" && /^\s*Security\s*$/.test(t))) { info.security = true; continue; }
          const target = inherited ? info.inheritedTools : info.tools;
          for (const [k, t] of line) if (k === "K") {
            const kw = Object.keys(KW_TOOL).find((x) => t.trim().startsWith(x));
            if (kw) target.add(KW_TOOL[kw]);
          }
          const text = line.filter(([k]) => k === "x" || k === "K").map(([, t]) => t).join(" ");
          // Por frases, ignorando las que protegen («can't be returned…»): no son interacción con el rival.
          for (const sent of text.split(/(?<=\.)\s+/)) {
            if (/\bcan't\b|\bcannot\b/i.test(sent)) continue;
            for (const [tool, re] of TEXT_TOOLS) if (re.test(sent)) target.add(tool);
          }
          if (!inherited) {
            for (const m of text.matchAll(/\b([A-Z][\w.\-]*(?: [A-Z][\w.\-]*)*) in (?:its|their) names?/g)) info.names.push(m[1]);
            for (const m of text.matchAll(/\bthe ([A-Z][\w\-]*(?: [A-Z][\w\-]*)?) (?:trait|type)\b/g)) info.traits.push(m[1]);
          }
        }
      }
    }
    info.names = [...new Set(info.names)];
    info.traits = [...new Set(info.traits)];
    infoCache.set(id, info);
    return info;
  }

  // Probabilidad de ver al menos 1 de K copias robando n cartas de un mazo de N.
  function atLeastOne(N, K, n) {
    if (K <= 0) return 0;
    if (n > N - K) return 1;
    let miss = 1;
    for (let i = 0; i < n; i++) miss *= (N - K - i) / (N - i);
    return 1 - miss;
  }
  const pct = (p) => `${Math.round(p * 100)} %`;

  // Medias de las listas del meta (mazos de 50), para comparar.
  const metaAvg = (() => {
    const keys = ["Lv.3", "Lv.4", "Lv.5", "Lv.6", "Lv.7", "Tamer", "Option", "eggs"];
    const acc = Object.fromEntries(keys.map((k) => [k, 0]));
    let n = 0;
    for (const d of DB.decks) {
      if (d.proposal) continue;
      let main = 0;
      const row = Object.fromEntries(keys.map((k) => [k, 0]));
      for (const l of d.cards) {
        const c = cardById.get(l.id);
        if (!c) continue;
        if (isEgg(c)) { row.eggs += l.qty; continue; }
        main += l.qty;
        const k = c.type === "Digimon" ? `Lv.${c.level}` : c.type;
        if (k in row) row[k] += l.qty;
      }
      if (main !== MAIN_SIZE) continue;
      n++;
      for (const k of keys) acc[k] += row[k];
    }
    for (const k of keys) acc[k] = n ? acc[k] / n : 0;
    acc.n = n;
    return acc;
  })();

  // «Mis mazos»: todos los mazos del usuario, guardados en este navegador (localStorage).
  const STORE_KEY = "alysion-decks-v1";
  const store = { decks: [], current: null };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const toMap = (arr) => new Map((arr || []).filter(([id, q]) => cardById.has(id) && q > 0).map(([id, q]) => [id, Math.min(maxCopies(id), q)]));
  const listToMap = (list) => {
    const m = new Map();
    for (const { id, qty } of list) if (cardById.has(id)) m.set(id, Math.min(maxCopies(id), (m.get(id) || 0) + qty));
    return m;
  };
  const sameCards = (a, b) => a.size === b.size && [...a].every(([id, q]) => b.get(id) === q);
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (saved && Array.isArray(saved.decks)) {
      store.decks = saved.decks.map((d) => ({ id: d.id || uid(), name: d.name || "", cards: toMap(d.cards), updated: d.updated || 0, from: d.from || null }));
      store.current = saved.current;
    } else { // versión anterior del editor: un solo mazo
      const old = JSON.parse(localStorage.getItem(ED_KEY) || "null");
      if (old && (old.cards || []).length) store.decks.push({ id: uid(), name: old.name || "Mi mazo", cards: toMap(old.cards), updated: Date.now(), from: null });
    }
  } catch { /* sin localStorage */ }
  const persist = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ current: store.current,
        decks: store.decks.map((d) => ({ id: d.id, name: d.name, cards: [...d.cards], updated: d.updated, from: d.from })) }));
    } catch { /* lleno o bloqueado */ }
  };
  let ed = store.decks.find((d) => d.id === store.current) || store.decks[0] || null;
  function newDeck(name, cards, from) {
    // Abrir otra vez la misma lista sin cambios no crea copias repetidas.
    const same = from && store.decks.find((d) => d.from === from && sameCards(d.cards, cards));
    const d = same || { id: uid(), name: name || "Mazo nuevo", cards, updated: Date.now(), from: from || null };
    if (!same) store.decks.unshift(d);
    store.current = d.id;
    ed = d;
    persist();
    return d;
  }
  function selectDeck(id) {
    const d = store.decks.find((x) => x.id === id);
    if (!d) return;
    ed = d;
    store.current = id;
    persist();
  }
  function deleteDeck(id) {
    store.decks = store.decks.filter((d) => d.id !== id);
    if (store.current === id) { store.current = store.decks[0] ? store.decks[0].id : null; ed = store.decks[0] || null; }
    persist();
  }
  let pendingImport = false; // «Importar una lista» desde el Deck Builder abre el panel de importar
  const ensureDeck = () => ed || newDeck("Mazo nuevo", new Map());
  const edSave = () => { ed.updated = Date.now(); persist(); };
  function edLoad(list, name) { // reemplaza las cartas del mazo actual (importar)
    ed.cards = listToMap(list);
    if (name) ed.name = name;
    edSave();
  }
  const shareUrl = (cards) => `${location.origin}${location.pathname}#/builder/${encodeURIComponent([...cards].map(([id, q]) => `${id}:${q}`).join(","))}`;
  // Resumen de un mazo para las fichas de «Mis mazos».
  function deckSummary(cards) {
    let main = 0, eggs = 0, cp = 0;
    const colors = {};
    let key = null;
    for (const [id, q] of cards) {
      const c = cardById.get(id);
      if (!c) continue;
      isEgg(c) ? (eggs += q) : (main += q);
      cp += (c.craft || 0) * q;
      for (const col of c.colors) colors[col] = (colors[col] || 0) + q;
      if (c.type === "Digimon" && (!key || c.level > key.c.level || (c.level === key.c.level && q > key.q))) key = { c, q };
    }
    const valid = main === MAIN_SIZE && eggs <= EGG_MAX && [...cards].every(([id, q]) => q <= maxCopies(id));
    return { main, eggs, cp, valid, key: key && key.c.id, colors: Object.entries(colors).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 3) };
  }
  // Texto "4 Agumon Expert BT1-011", "BT1-011 x4", "4x BT1-011"…
  function parseList(text) {
    const out = [], bad = [];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || /^(\/\/|#)/.test(line)) continue;
      const m = line.match(/\b((?:BT|ST|BD|EX|RB|P)\d*-\d{2,3})\b/i);
      if (!m) { bad.push(line); continue; }
      const id = m[1].toUpperCase().replace(/^(BT|ST|BD|EX|RB)(\d)-/, "$1$2-");
      const rest = line.replace(m[0], " ");
      const q = rest.match(/(?:^|\s)[x×]?(\d{1,2})[x×]?(?=\s|$)/i);
      if (!cardById.has(id)) { bad.push(line); continue; }
      out.push({ id, qty: q ? Number(q[1]) : 1 });
    }
    return { out, bad };
  }
  const deckText = (cards) => [...cards].sort((a, b) => byCardOrder(a[0], b[0])).map(([id, q]) => `${q} ${cardById.get(id).name} ${id}`).join("\n");
  const edText = () => deckText(ed.cards);
  const edShareUrl = () => shareUrl(ed.cards);

  function deckAnalysis(cards = ed.cards) {
    const rows = [...cards].map(([id, qty]) => ({ id, qty, c: cardById.get(id) })).filter((r) => r.c);
    const main = rows.filter((r) => !isEgg(r.c)), eggs = rows.filter((r) => isEgg(r.c));
    const nMain = main.reduce((s, r) => s + r.qty, 0), nEggs = eggs.reduce((s, r) => s + r.qty, 0);
    const sum = (list, f) => list.reduce((s, r) => s + (f(r) ? r.qty : 0), 0);
    const issues = [];
    if (nMain < MAIN_SIZE) issues.push(`Faltan ${MAIN_SIZE - nMain} cartas en el mazo principal (${nMain}/${MAIN_SIZE}).`);
    if (nMain > MAIN_SIZE) issues.push(`Sobran ${nMain - MAIN_SIZE} cartas en el mazo principal (${nMain}/${MAIN_SIZE}).`);
    if (nEggs > EGG_MAX) issues.push(`Máximo ${EGG_MAX} Digi-Huevos (tienes ${nEggs}).`);
    for (const r of rows) if (r.qty > maxCopies(r.id)) issues.push(`${r.c.name} (${r.id}): máximo ${maxCopies(r.id)} ${maxCopies(r.id) === 1 ? "copia (restringida)" : "copias"}.`);

    const colors = {};
    for (const r of rows) for (const col of r.c.colors) colors[col] = (colors[col] || 0) + r.qty;
    const mainColors = Object.entries(colors).sort((a, b) => b[1] - a[1]);
    const curveKeys = ["Lv.3", "Lv.4", "Lv.5", "Lv.6", "Lv.7", "Tamer", "Option"];
    const curve = Object.fromEntries(curveKeys.map((k) => [k, 0]));
    for (const r of main) { const k = r.c.type === "Digimon" ? `Lv.${r.c.level}` : r.c.type; if (k in curve) curve[k] += r.qty; }
    const costs = {};
    for (const r of main) { const k = r.c.cost == null ? "?" : r.c.cost >= 10 ? "10+" : String(r.c.cost); costs[k] = (costs[k] || 0) + r.qty; }
    let cp = 0, cpUnknown = 0;
    const rar = {};
    for (const r of rows) {
      rar[r.c.rarity] = (rar[r.c.rarity] || 0) + r.qty;
      if (r.c.craft == null) cpUnknown += r.qty; else cp += r.c.craft * r.qty;
    }
    const packsCP = {};
    for (const r of rows) {
      const b = (r.c.packs || []).find((p) => (packByCode.get(p) || {}).kind === "booster");
      const k = b || ((r.c.packs || [])[0]) || (r.id.startsWith("P-") ? "Tienda" : "?");
      packsCP[k] = (packsCP[k] || 0) + r.qty;
    }

    // Herramientas (copias que las tienen en su efecto principal; las heredadas aparte).
    const tools = {}, inherited = {};
    for (const r of rows) {
      const inf = cardInfo(r.id);
      for (const t of inf.tools) tools[t] = (tools[t] || 0) + r.qty;
      for (const t of inf.inheritedTools) inherited[t] = (inherited[t] || 0) + r.qty;
    }
    const securityCards = sum(main, (r) => cardInfo(r.id).security);

    // Cadena de digievolución por color y nivel.
    const ladder = {};
    const cnt = (col, lv) => (ladder[col] && ladder[col][lv]) || 0;
    for (const r of rows) {
      if (r.c.type !== "Digimon" && !isEgg(r.c)) continue;
      const lv = isEgg(r.c) ? 2 : r.c.level;
      for (const col of r.c.colors) { ladder[col] = ladder[col] || {}; ladder[col][lv] = (ladder[col][lv] || 0) + r.qty; }
    }
    const gaps = [], multi = [];
    for (const r of main.filter((x) => x.c.type === "Digimon" && x.c.level >= 4)) {
      const froms = (r.c.digivolve || []).map((d) => d.from.match(/^(\w+) Lv\.(\d)/)).filter(Boolean);
      if (!froms.length) continue;
      let have = froms.reduce((s, m) => s + cnt(m[1], Number(m[2])), 0);
      // Híbridos: pueden digievolucionar sobre un Tamer de su color.
      if (/as if the Tamer is a level/i.test(effText(r.c))) have += sum(main, (o) => o.c.type === "Tamer" && o.c.colors.some((x) => r.c.colors.includes(x)));
      if (r.c.colors.includes("White")) { multi.push(r); continue; }
      if (!have) gaps.push({ r, need: froms.map((m) => `${COLOR_ES[m[1]] || m[1]} Lv.${m[2]}`).join(" o ") });
    }
    const lv3noEgg = main.filter((x) => x.c.type === "Digimon" && x.c.level === 3 && (x.c.digivolve || []).length && !x.c.digivolve.some((d) => { const m = d.from.match(/^(\w+) Lv\.2/); return m && cnt(m[1], 2); }));

    // Referencias a nombres y rasgos dentro del mazo.
    const refs = [];
    for (const r of rows) {
      const inf = cardInfo(r.id);
      for (const n of inf.names) {
        const hits = rows.filter((o) => o.id !== r.id && o.c.name.toLowerCase().includes(n.toLowerCase()));
        refs.push({ r, kind: "nombre", what: n, hits, copies: hits.reduce((s, o) => s + o.qty, 0) });
      }
      for (const t of inf.traits) {
        const hits = rows.filter((o) => o.id !== r.id && (o.c.traits || []).some((x) => x.toLowerCase() === t.toLowerCase()));
        refs.push({ r, kind: "rasgo", what: t, hits, copies: hits.reduce((s, o) => s + o.qty, 0) });
      }
    }

    // Parecido con las listas del meta (similitud del coseno por copias).
    const vec = new Map(rows.map((r) => [r.id, r.qty]));
    const norm = Math.sqrt([...vec.values()].reduce((s, q) => s + q * q, 0)) || 1;
    const bestByArch = new Map();
    for (const d of DB.decks) {
      if (!d.archetype_id) continue;
      let dot = 0, n2 = 0;
      for (const l of d.cards) { n2 += l.qty * l.qty; dot += (vec.get(l.id) || 0) * l.qty; }
      const sim = dot / (norm * (Math.sqrt(n2) || 1));
      const prev = bestByArch.get(d.archetype_id);
      if (!prev || sim > prev.sim) bestByArch.set(d.archetype_id, { sim, deck: d });
    }
    // Arquetipos sin lista (en desarrollo): por sus cartas clave.
    for (const a of meta.archetypes) {
      if (bestByArch.has(a.id) || !(a.keyCards || []).length) continue;
      const have = a.keyCards.filter((id) => vec.has(id)).length;
      bestByArch.set(a.id, { sim: (have / a.keyCards.length) * 0.8, deck: null, byKeys: true });
    }
    const similar = [...bestByArch].map(([id, v]) => ({ a: archById.get(id), ...v })).filter((x) => x.a && x.sim > 0.05).sort((x, y) => y.sim - x.sim).slice(0, 4);

    return { rows, main, eggs, nMain, nEggs, issues, colors, mainColors, curve, costs, cp, cpUnknown, rar, packsCP, tools, inherited, securityCards, ladder, gaps, multi, lv3noEgg, refs, similar };
  }

  function viewEditor(arg) {
    // Cargar un mazo del meta (#/editor/<id>) o un enlace compartido (#/editor/BT1-011:4,…).
    if (arg) {
      const deck = DB.decks.find((d) => d.id === arg);
      const pack = arg.startsWith("pack:") && packByCode.get(arg.slice(5));
      const mine = arg.startsWith("mio:") && store.decks.find((d) => d.id === arg.slice(4));
      if (mine) selectDeck(mine.id);
      else if (deck) newDeck(`${deck.name} (copia)`, listToMap(deck.cards), `deck:${deck.id}`);
      else if (pack && pack.list) newDeck(`${pack.code} ${pack.name}`, listToMap(pack.list), `pack:${pack.code}`);
      else if (arg === "nuevo") { const empty = store.decks.find((d) => !d.cards.size); empty ? selectDeck(empty.id) : newDeck("Mazo nuevo", new Map()); }
      else if (arg.includes(":")) newDeck("Mazo compartido", listToMap(arg.split(",").map((s) => s.split(":")).map(([id, q]) => ({ id, qty: Number(q) || 1 }))), `share:${arg}`);
      history.replaceState(null, "", "#/builder");
    }
    ensureDeck();
    const openImport = pendingImport;
    pendingImport = false;

    // --- buscador de cartas ---
    const pf = { q: "", colors: new Set(), type: "", level: "" };
    const textCache = new Map(DB.cards.map((c) => [c.id, `${c.name} ${c.id} ${c.traits.join(" ")} ${Object.values(c.effects).flat(2).map((s) => (Array.isArray(s) ? s[1] : s)).join(" ")}`.toLowerCase()]));
    const pickGrid = h("div", { class: "pickgrid" });
    const pickCount = h("span", { class: "muted small" });
    const pickMore = h("button", { class: "btn", type: "button", style: "margin:12px auto 0;display:flex" }, "Mostrar más");
    let pickShown = 48, pickResult = [];
    const qtyLabels = new Map();
    const pickApply = () => {
      const q = pf.q.trim().toLowerCase();
      pickResult = DB.cards.filter((c) => (!q || textCache.get(c.id).includes(q)) && (!pf.colors.size || c.colors.some((x) => pf.colors.has(x))) &&
          (!pf.type || c.type === pf.type) && (!pf.level || String(c.level) === pf.level))
        .sort((a, b) => ((DB.usage[b.id] || {}).decks || 0) - ((DB.usage[a.id] || {}).decks || 0) || a.id.localeCompare(b.id, "en", { numeric: true }));
      pickShown = 48;
      pickDraw();
    };
    const pickDraw = () => {
      pickCount.textContent = `${pickResult.length} cartas`;
      qtyLabels.clear();
      pickGrid.navIds = pickResult.map((c) => c.id);
      pickGrid.replaceChildren(...pickResult.slice(0, pickShown).map((c) => {
        const lab = h("b", { class: "pq" });
        qtyLabels.set(c.id, lab);
        return h("div", { class: "pick" }, cardTile(c.id),
          h("div", { class: "pickbar" },
            h("button", { class: "btn mini", type: "button", "aria-label": `Quitar ${c.name}`, onclick: () => change(c.id, -1) }, "−"),
            lab,
            h("button", { class: "btn mini", type: "button", "aria-label": `Añadir ${c.name}`, onclick: () => change(c.id, +1) }, "+")));
      }));
      refreshQty();
      pickMore.hidden = pickShown >= pickResult.length;
    };
    const refreshQty = () => {
      for (const [id, lab] of qtyLabels) {
        const q = ed.cards.get(id) || 0;
        lab.textContent = q ? `${q}/${maxCopies(id)}` : "0";
        lab.parentElement.parentElement.classList.toggle("in", q > 0);
      }
    };
    pickMore.addEventListener("click", () => { pickShown += 48; pickDraw(); });
    const search = h("input", { type: "search", placeholder: "Buscar nombre, número, rasgo o efecto…" });
    let tmr;
    search.addEventListener("input", (e) => { clearTimeout(tmr); tmr = setTimeout(() => { pf.q = e.target.value; pickApply(); }, 150); });
    const colorBtns = h("div", { class: "colorpicks" }, COLORS.filter((c) => DB.cards.some((x) => x.colors.includes(c))).map((c) => h("button", {
      type: "button", class: `c-${c}`, title: COLOR_ES[c], "aria-pressed": "false", "data-c": c,
      onclick: () => {
        pf.colors.has(c) ? pf.colors.delete(c) : pf.colors.add(c);
        for (const b of colorBtns.children) { const on = pf.colors.has(b.dataset.c); b.className = `c-${b.dataset.c} ${on ? "on" : pf.colors.size ? "off" : ""}`; b.setAttribute("aria-pressed", on); }
        pickApply();
      },
    })));
    const sel = (label, key, opts) => h("label", { class: "field" }, label, h("select", { onchange: (e) => { pf[key] = e.target.value; pickApply(); } },
      opts.map(([v, t]) => h("option", { value: v }, t))));

    // --- mazo y estadísticas ---
    const deckBox = h("div");
    const stats = h("div", { class: "edstats" });
    const counter = h("div", { class: "edcounter" });
    const nameIn = h("input", { type: "search", class: "edname", placeholder: "Nombre del mazo", value: ed.name, "aria-label": "Nombre del mazo",
      oninput: (e) => { ed.name = e.target.value; edSave(); const o = mySel.querySelector(`option[value="${ed.id}"]`); if (o) o.textContent = `${ed.name || "Sin nombre"} · ${deckSummary(ed.cards).main}/50`; } });
    function change(id, d) {
      const c = cardById.get(id);
      const cur = ed.cards.get(id) || 0;
      const next = Math.max(0, Math.min(maxCopies(id), cur + d));
      if (d > 0 && isEgg(c)) {
        const eggs = [...ed.cards].reduce((s, [i, q]) => s + (isEgg(cardById.get(i)) ? q : 0), 0);
        if (eggs >= EGG_MAX) return flash(`Máximo ${EGG_MAX} Digi-Huevos.`);
      }
      if (d > 0 && next === cur) return flash(`${c.name}: máximo ${maxCopies(id)} ${maxCopies(id) === 1 ? "copia (restringida)" : "copias"}.`);
      next ? ed.cards.set(id, next) : ed.cards.delete(id);
      edSave();
      update();
    }
    const toast = h("div", { class: "edtoast", role: "status", "aria-live": "polite" });
    let toastT;
    function flash(msg) { toast.textContent = msg; toast.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove("on"), 1800); }

    const importBox = h("textarea", { rows: 8, placeholder: "Pega una lista: una carta por línea, p. ej.\n4 Agumon Expert BT1-011\nBT4-048 x2", "aria-label": "Lista para importar" });
    const importPanel = h("div", { class: "panel edimport", hidden: true },
      h("p", { class: "small muted", style: "margin-top:0" }, "Acepta el formato de «Copiar lista» de esta web y la mayoría de exportaciones (cantidad + número de carta)."),
      importBox,
      h("div", { class: "row", style: "margin-top:8px" },
        h("button", { class: "btn primary", type: "button", onclick: () => {
          const { out, bad } = parseList(importBox.value);
          if (!out.length) return flash("No se reconoció ninguna carta.");
          edLoad(out, ed.name);
          importPanel.hidden = true;
          update();
          flash(`Importadas ${out.reduce((s, l) => s + l.qty, 0)} cartas${bad.length ? ` · ${bad.length} líneas ignoradas` : ""}.`);
        } }, "Importar (reemplaza el mazo)"),
        h("button", { class: "btn", type: "button", onclick: () => (importPanel.hidden = true) }, "Cancelar")));
    const deckSel = h("select", { "aria-label": "Cargar una lista", onchange: (e) => {
      const v = e.target.value;
      e.target.value = "";
      if (!v) return;
      const deck = DB.decks.find((d) => d.id === v);
      const pack = v.startsWith("pack:") && packByCode.get(v.slice(5));
      if (deck) newDeck(`${deck.name} (copia)`, listToMap(deck.cards), `deck:${deck.id}`);
      else if (pack) newDeck(`${pack.code} ${pack.name}`, listToMap(pack.list), `pack:${pack.code}`);
      render();
    } },
      h("option", { value: "" }, "Partir de una lista…"),
      h("optgroup", { label: "Listas del meta" }, [...DB.decks].sort((a, b) => ((archById.get(b.archetype_id) || {}).score || 0) - ((archById.get(a.archetype_id) || {}).score || 0))
        .map((d) => h("option", { value: d.id }, `${d.name} · ${d.source}`))),
      h("optgroup", { label: "Mazos de la Tienda" }, DB.packs.filter((p) => p.list).map((p) => h("option", { value: `pack:${p.code}` }, `${p.code} ${p.name}`))));
    const copyBtn = (label, getText, done) => h("button", { class: "btn", type: "button", onclick: async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(getText()); b.textContent = done; } catch { b.textContent = "No se pudo copiar"; }
      setTimeout(() => (b.textContent = label), 1600);
    } }, label);

    // El mazo se ve como un mat (cartas) o como lista de texto.
    let deckMode = localStorage.getItem("alysion-deckmode") === "lista" ? "lista" : "mat";
    const modeBtns = h("div", { class: "seg", role: "group", "aria-label": "Vista del mazo" }, [["mat", "Mat"], ["lista", "Lista"]].map(([m, t]) =>
      h("button", { type: "button", "data-m": m, "aria-pressed": String(deckMode === m), onclick: () => {
        deckMode = m;
        try { localStorage.setItem("alysion-deckmode", m); } catch { /* bloqueado */ }
        for (const b of modeBtns.children) b.setAttribute("aria-pressed", String(b.dataset.m === m));
        update();
      } }, t)));
    function deckList(A) {
      if (!A.rows.length) return h("div", { class: "mat empty" }, h("p", null, "Tu mat está vacío."), h("p", { class: "small" }, "Busca cartas a la izquierda y pulsa «+»: irán apareciendo aquí. También puedes partir de una lista del meta o importar una lista de texto."));
      const groups = [["Digi-Egg", "Digi-Huevos"], ["Digimon", "Digimon"], ["Tamer", "Tamers"], ["Option", "Options"]];
      const ids = A.rows.map((x) => x.id);
      if (deckMode === "mat") return h("div", { class: "mat" }, groups.map(([t, label]) => {
        const g = A.rows.filter((r) => r.c.type === t).sort((a, b) => byCardOrder(a.id, b.id));
        if (!g.length) return null;
        return [h("div", { class: "group-title" }, `${label} · ${g.reduce((s, r) => s + r.qty, 0)}`),
          h("div", { class: "matgrid" }, g.map((r) => h("div", { class: "matcard" },
            h("button", { class: "card", type: "button", "data-card": r.id, "aria-label": `${r.c.name} (${r.id})`, onclick: () => openCard(r.id, ids) },
              cardImg(r.id, `${r.c.name} (${r.id})`), h("span", { class: "qty" }, `×${r.qty}`),
              RESTRICTED.has(r.id) ? h("span", { class: "badge" }, "R1") : null),
            h("div", { class: "pickbar" },
              h("button", { class: "btn mini", type: "button", "aria-label": `Quitar ${r.c.name}`, onclick: () => change(r.id, -1) }, "−"),
              h("b", { class: "pq" }, r.qty),
              h("button", { class: "btn mini", type: "button", "aria-label": `Añadir ${r.c.name}`, onclick: () => change(r.id, +1) }, "+")))))];
      }));
      return groups.map(([t, label]) => {
        const g = A.rows.filter((r) => r.c.type === t).sort((a, b) => byCardOrder(a.id, b.id));
        if (!g.length) return null;
        return [h("div", { class: "group-title" }, `${label} · ${g.reduce((s, r) => s + r.qty, 0)}`),
          h("ul", { class: "edlist" }, g.map((r) => h("li", null,
            h("span", { class: `dot c-${r.c.colors[0]}` }),
            h("span", { class: "lv" }, r.c.level ? `Lv${r.c.level}` : r.c.cost != null ? `${r.c.cost}` : ""),
            h("button", { class: "nm", type: "button", onclick: () => openCard(r.id, A.rows.map((x) => x.id)) }, r.c.name, h("small", null, ` ${r.id}`)),
            RESTRICTED.has(r.id) ? h("span", { class: "shoptag", title: "Restringida: 1 copia" }, "R1") : null,
            h("button", { class: "btn mini", type: "button", "aria-label": `Quitar ${r.c.name}`, onclick: () => change(r.id, -1) }, "−"),
            h("b", { class: "q" }, r.qty),
            h("button", { class: "btn mini", type: "button", "aria-label": `Añadir ${r.c.name}`, onclick: () => change(r.id, +1) }, "+"))))];
      });
    }

    const panel = (title, ...kids) => h("section", { class: "panel" }, h("h3", null, title), ...kids);
    const colorBars = (entries) => bars(entries.map(([c, v]) => [COLOR_ES[c] || c, v]), { colorFn: (k) => cssColor(COLORS.find((c) => COLOR_ES[c] === k) || "accent") });

    function statsView(A) {
      if (!A.rows.length) return [];
      const out = [];
      // Resumen
      const curve = Object.entries(A.curve);
      const maxC = Math.max(1, ...curve.map((c) => c[1]));
      out.push(h("section", { class: "panel wide2" }, h("h3", null, "Curva y tipos"),
        h("div", { class: "curve" }, curve.map(([k, v]) => h("div", { class: "col" }, h("span", { class: "v" }, v || ""),
          h("span", { class: "colbar", style: `height:${(v / maxC) * 80}%` }), h("span", { class: "k" }, k)))),
        metaAvg.n ? h("div", { class: "tablewrap", style: "margin-top:10px" }, h("table", { class: "edcmp" }, h("thead", null, h("tr", null, h("th", null, ""), ...curve.map(([k]) => h("th", null, k)), h("th", null, "Huevos"))),
          h("tbody", null,
            h("tr", null, h("td", null, "Tu mazo"), ...curve.map(([, v]) => h("td", null, v)), h("td", null, A.nEggs)),
            h("tr", { class: "muted" }, h("td", null, `Media meta (${metaAvg.n})`), ...curve.map(([k]) => h("td", null, metaAvg[k].toFixed(1))), h("td", null, metaAvg.eggs.toFixed(1)))))) : null,
        h("p", { class: "small faint" }, "La media sale de las listas de 50 cartas de las fuentes del meta.")));

      const costEntries = Object.entries(A.costs).sort((a, b) => (a[0] === "10+" ? 10 : a[0] === "?" ? 99 : +a[0]) - (b[0] === "10+" ? 10 : b[0] === "?" ? 99 : +b[0]));
      out.push(panel("Colores y costes",
        colorBars(A.mainColors),
        h("div", { class: "group-title" }, "Coste de juego (mazo principal)"),
        bars(costEntries.map(([k, v]) => [`Coste ${k}`, v]))));

      // Perfil de herramientas
      const toolEntries = TOOLS.map(([k]) => [k, A.tools[k] || 0, A.inherited[k] || 0]).filter((t) => t[1] || t[2]).sort((a, b) => b[1] - a[1]);
      const tmax = Math.max(1, ...toolEntries.map((t) => t[1] + t[2]));
      out.push(panel("Qué hace tu mazo",
        h("p", { class: "small muted", style: "margin-top:0" }, "Copias con cada efecto (en naranja, efecto principal; en azul, heredado: actúa desde debajo de la pila)."),
        h("div", { class: "bars" }, toolEntries.map(([k, v, inh]) => h("div", { class: "bar", title: TOOL_HELP[k] },
          h("span", null, TOOL_LABEL[k]),
          h("span", { class: "track" }, h("span", { class: "fill", style: `width:${(v / tmax) * 100}%` }), h("span", { class: "fill inh", style: `left:${(v / tmax) * 100}%;width:${(inh / tmax) * 100}%` })),
          h("b", null, inh ? `${v}+${inh}` : v)))),
        h("p", { class: "small muted" }, `${A.securityCards} de ${A.nMain} cartas tienen efecto de seguridad.`)));

      // Coste
      const RAR_ORDER = ["Common", "Uncommon", "Rare", "Super Rare", "Secret Rare", "Promo"];
      out.push(panel("Coste para construirlo",
        h("div", { class: "kv" },
          h("div", null, h("span", null, "CP total"), h("b", null, fmt(A.cp))),
          h("div", null, h("span", null, "Cartas sin CP"), h("b", null, A.cpUnknown))),
        A.cpUnknown ? h("p", { class: "small faint" }, "Las promos (P-) no se fabrican con CP: salen de la Tienda o de eventos.") : null,
        bars(RAR_ORDER.filter((r) => A.rar[r]).map((r) => [RARITY_ES[r] || r, A.rar[r]])),
        h("div", { class: "group-title" }, "Copias por sobre o mazo"),
        h("div", { class: "row", style: "gap:6px" }, Object.entries(A.packsCP).sort((a, b) => b[1] - a[1]).map(([p, v]) =>
          packByCode.has(p) ? h("a", { class: "pill", href: `#/sobres/${p}` }, `${p} · ${v}`) : h("span", { class: "pill" }, `${p} · ${v}`)))));

      // Probabilidades de robo
      const N = MAIN_SIZE;
      const probRow = (label, K) => {
        const p0 = atLeastOne(N, K, 5);
        return h("tr", null, h("td", null, label), h("td", null, K),
          h("td", null, pct(p0)), h("td", null, pct(1 - (1 - p0) ** 2)),
          h("td", null, pct(atLeastOne(N, K, 7))), h("td", null, pct(atLeastOne(N, K, 9))));
      };
      const lv3 = A.curve["Lv.3"], top = A.main.filter((r) => r.qty >= 2).sort((a, b) => b.qty - a.qty || byCardOrder(a.id, b.id)).slice(0, 10);
      out.push(h("section", { class: "panel wide2" }, h("h3", null, "Probabilidad de robo"),
        h("p", { class: "small muted", style: "margin-top:0" }, "Probabilidad de tener al menos una copia (mazo de 50). Mano inicial de 5; «turno 3» y «turno 5» cuentan el robo de cada turno yendo primero (7 y 9 cartas vistas). Las seguridades no cambian estas cifras."),
        A.nMain !== MAIN_SIZE ? h("p", { class: "small warn" }, `Calculado como si el mazo tuviera 50 cartas (ahora tiene ${A.nMain}).`) : null,
        h("div", { class: "tablewrap" }, h("table", null,
          h("thead", null, h("tr", null, ["", "Copias", "Mano inicial", "Con mulligan", "Turno 3", "Turno 5"].map((t) => h("th", null, t)))),
          h("tbody", null,
            probRow("Algún Lv.3", lv3), probRow("Algún Tamer", A.curve.Tamer), probRow("Alguna Option", A.curve.Option),
            top.map((r) => probRow(`${r.c.name} (${r.id})`, r.qty))))),
        lv3 ? null : h("p", { class: "small warn" }, "Sin Digimon de nivel 3 el mazo depende por completo de los Digi-Huevos para empezar.")));

      // Sinergias: cadena de digievolución
      const cols = Object.keys(A.ladder).sort((a, b) => (A.colors[b] || 0) - (A.colors[a] || 0));
      const lvls = [2, 3, 4, 5, 6, 7].filter((lv) => cols.some((c) => A.ladder[c][lv]));
      out.push(h("section", { class: "panel wide2" }, h("h3", null, "Sinergias: líneas de digievolución"),
        h("p", { class: "small muted", style: "margin-top:0" }, "Copias por color y nivel (Lv.2 = Digi-Huevos). Cada Digimon digievoluciona desde el color y nivel que indica su carta."),
        cols.length ? h("div", { class: "tablewrap" }, h("table", { class: "ladder" },
          h("thead", null, h("tr", null, h("th", null, "Color"), lvls.map((lv) => h("th", null, lv === 2 ? "Huevos" : `Lv.${lv}`)))),
          h("tbody", null, cols.map((c) => h("tr", null, h("td", null, h("span", { class: `dot c-${c}` }), " ", COLOR_ES[c] || c),
            lvls.map((lv) => h("td", { class: A.ladder[c][lv] ? "" : "faint" }, A.ladder[c][lv] || "·"))))))) : null,
        A.gaps.length ? [h("div", { class: "group-title" }, `Huecos en la línea (${A.gaps.length})`),
          h("ul", { class: "clean small" }, A.gaps.map((g) => h("li", { class: "warn" }, h("b", null, `${g.r.c.name} (Lv.${g.r.c.level})`), ` no tiene de dónde digievolucionar: no hay ${g.need} en el mazo.`)))]
          : h("p", { class: "small ok" }, "✔ Todos los Digimon de nivel 4 o más tienen al menos una carta en el mazo desde la que digievolucionar."),
        A.multi.length ? h("p", { class: "small faint" }, `${A.multi.map((r) => r.c.name).join(", ")}: cartas blancas de varios colores; pueden digievolucionar desde más de un color (revisa su carta).`) : null,
        A.lv3noEgg.length && A.nEggs ? h("p", { class: "small faint" }, `${A.lv3noEgg.map((r) => r.c.name).join(", ")}: ningún Digi-Huevo del mazo es de su color; solo entran jugándolos desde la mano.`) : null,
        !A.nEggs ? h("p", { class: "small warn" }, "No tienes Digi-Huevos: pierdes la zona de crianza, que es la forma más segura de construir tu pila.") : null));

      // Sinergias: referencias
      const refs = A.refs.sort((a, b) => a.copies - b.copies);
      out.push(h("section", { class: "panel wide2" }, h("h3", null, "Sinergias: cartas que se buscan"),
        refs.length ? h("ul", { class: "edrefs" }, refs.map((x) => h("li", { class: x.copies ? "" : "warn" },
          h("b", null, x.r.c.name), ` pide ${x.kind === "nombre" ? `«${x.what}» en el nombre` : `el rasgo ${x.what}`}: `,
          x.copies ? h("span", { class: "ok" }, `${x.copies} ${x.copies === 1 ? "copia" : "copias"} en el mazo`) : h("span", null, "ninguna carta del mazo lo cumple"),
          x.hits.length ? h("span", { class: "faint" }, ` (${x.hits.slice(0, 4).map((o) => o.c.name).join(", ")}${x.hits.length > 4 ? "…" : ""})`) : null)))
          : h("p", { class: "small muted" }, "Ninguna carta del mazo menciona nombres o rasgos concretos."),
        h("p", { class: "small faint" }, "Detectado en el texto de los efectos («with X in its name», «the X trait»).")));

      // Arquetipo y counters
      out.push(matchupView(A));
      return out;
    }

    function matchupView(A) {
      const best = A.similar[0];
      const match = best && best.sim >= 0.45 ? best.a : null;
      const mainColor = A.mainColors[0] && A.mainColors[0][0];
      const kids = [];
      kids.push(h("div", { class: "group-title" }, "Se parece a"),
        A.similar.length ? h("ul", { class: "edsim" }, A.similar.map((s) => h("li", null,
          tierBadge(s.a.tier), h("a", { href: `#/mazo/${s.a.id}` }, s.a.name), dots(s.a.colors),
          h("span", { class: "track" }, h("span", { class: "fill", style: `width:${Math.round(s.sim * 100)}%` })),
          h("b", null, pct(s.sim)), s.byKeys ? h("span", { class: "faint small" }, " (por cartas clave)") : null)))
          : h("p", { class: "small muted" }, "No se parece a ninguna lista conocida."),
        h("p", { class: "small faint" }, "Similitud por copias compartidas con la lista más cercana de cada arquetipo."));

      if (match) {
        kids.push(h("div", { class: "group-title" }, `Tu mazo juega como ${match.name}`), matchupBlock(match) || h("p", { class: "small muted" }, "Las fuentes no tienen datos de matchup para este arquetipo."));
      } else if (mainColor) {
        // Sin arquetipo claro: counters de los mazos de tu color principal.
        const ids = new Map();
        for (const a of meta.archetypes.filter((x) => x.colors.includes(mainColor))) for (const [o, src] of muCounters.get(a.id) || []) ids.set(o, src);
        const archs = [...ids.keys()].map((id) => archById.get(id)).filter((a) => !a.colors.includes(mainColor) || a.colors.length > 1).sort((x, y) => y.score - x.score);
        kids.push(h("div", { class: "group-title" }, `Counters habituales de los mazos ${(COLOR_ES[mainColor] || mainColor).toLowerCase()}s`),
          archs.length ? h("div", { class: "row", style: "gap:6px" }, archs.map((a) => archPill(a)))
            : h("p", { class: "small muted" }, "Las fuentes no recogen counters para este color."));
      }

      // Tu mazo contra los mazos top: ¿tienes las herramientas que los castigan?
      const verdict = (n) => (n >= 8 ? ["ok", "Bien equipado"] : n >= 3 ? ["mid", "Algo de respuesta"] : ["bad", "Sin respuesta"]);
      kids.push(h("div", { class: "group-title" }, "Tu mazo contra el meta"),
        h("div", { class: "tablewrap" }, h("table", { class: "edvs" },
          h("thead", null, h("tr", null, ["Rival", "Lo que le castiga", "Tus copias", ""].map((t) => h("th", null, t)))),
          h("tbody", null, MU.plans.filter((p) => p.weakTo.length && archById.has(p.vs)).sort((x, y) => archById.get(y.vs).score - archById.get(x.vs).score).map((p) => {
            const a = archById.get(p.vs);
            if (!a) return null;
            const have = p.weakTo.map((t) => [t, A.tools[t] || 0]);
            const total = have.reduce((s, x) => s + x[1], 0);
            const [cls, label] = verdict(total);
            const own = match && match.id === p.vs;
            return h("tr", null,
              h("td", null, h("a", { href: `#/mazo/${a.id}` }, tierBadge(a.tier), " ", a.name), own ? h("span", { class: "faint small" }, " (espejo)") : null),
              h("td", { class: "small" }, have.map(([t, n]) => h("span", { class: `pill ${n ? "on" : ""}`, title: TOOL_HELP[t] || "" }, `${TOOL_LABEL[t] || t}${n ? ` ${n}` : ""}`))),
              h("td", null, total),
              h("td", null, h("span", { class: `verdict ${cls}` }, label)));
          })))),
        h("p", { class: "small faint" }, "Estimación: cuenta tus copias con los efectos que, según la guía, castigan a cada mazo. No sustituye a jugar el matchup."));

      // Tecnología recomendada para tus colores
      const techs = MU.plans.flatMap((p) => p.tech.filter((t) => A.colors[t.color]).map((t) => ({ ...t, vs: archById.get(p.vs) }))).filter((t) => t.vs);
      if (techs.length) kids.push(h("div", { class: "group-title" }, "Tech para tus colores"),
        techs.map((t) => h("div", { class: "edtech" },
          h("div", { class: "cardgrid small" }, t.cards.filter((id) => cardById.has(id)).map((id) => cardTile(id, { qty: ed.cards.get(id) || null }))),
          h("p", { class: "small" }, h("b", null, `Contra ${t.vs.name}: `), t.text))));
      kids.push(h("p", { class: "small faint" }, "Fuente de los matchups: ", h("a", { href: MU.source && MU.source.url, target: "_blank", rel: "noopener" }, (MU.source && MU.source.name) || "—"), MU.source && MU.source.date ? ` (${MU.source.date}).` : "."));
      return h("section", { class: "panel wide2" }, h("h3", null, "Arquetipo y counters"), MU.note ? h("p", { class: "small muted", style: "margin-top:0" }, MU.note) : null, kids);
    }

    function update() {
      const A = deckAnalysis();
      counter.replaceChildren(
        h("span", { class: A.nMain === MAIN_SIZE ? "ok" : "warn" }, `${A.nMain}/${MAIN_SIZE}`), " mazo · ",
        h("span", { class: A.nEggs > EGG_MAX ? "warn" : "" }, `${A.nEggs}/${EGG_MAX}`), " huevos · ",
        h("span", null, `${fmt(A.cp)} CP`));
      deckBox.replaceChildren(...[
        A.issues.length ? h("ul", { class: "clean small edissues" }, A.issues.map((x) => h("li", { class: "warn" }, x)))
          : A.rows.length ? h("p", { class: "small ok" }, "✔ Mazo válido: 50 cartas, huevos y copias dentro del límite.") : null,
        deckList(A)].flat(Infinity).filter(Boolean));
      stats.replaceChildren(...statsView(A).flat(Infinity).filter(Boolean));
      refreshQty();
    }

    pickApply();
    update();
    const mySel = h("select", { "aria-label": "Mis mazos", class: "mysel", onchange: (e) => {
      if (e.target.value === "__new") newDeck("Mazo nuevo", new Map()); else selectDeck(e.target.value);
      render();
    } },
      store.decks.map((d) => h("option", { value: d.id, selected: d.id === ed.id }, `${d.name || "Sin nombre"} · ${deckSummary(d.cards).main}/50`)),
      h("option", { value: "__new" }, "＋ Mazo nuevo"));
    const deckPanel = h("aside", { class: "panel eddeck", id: "ed-deck" },
      h("div", { class: "row mybar" }, h("a", { class: "small", href: "#/decks" }, "← Mis mazos"), mySel,
        h("button", { class: "btn mini", type: "button", title: "Duplicar este mazo", onclick: () => { newDeck(`${ed.name || "Mazo"} (copia)`, new Map(ed.cards)); render(); flash("Mazo duplicado."); } }, "⧉"),
        h("button", { class: "btn mini", type: "button", title: "Borrar este mazo", onclick: () => { if (confirm(`¿Borrar «${ed.name || "Sin nombre"}»?`)) { deleteDeck(ed.id); render(); } } }, "🗑")),
      h("div", { class: "row" }, nameIn),
      h("div", { class: "row" }, counter, h("span", { class: "spacer" }), modeBtns),
      h("div", { class: "row", style: "gap:6px;margin:10px 0" },
        h("a", { class: "btn primary", href: `#/deck/mio:${ed.id}`, title: "Ver el mazo guardado" }, "Guardar y ver"),
        deckSel,
        h("button", { class: "btn", type: "button", onclick: () => { importPanel.hidden = !importPanel.hidden; if (!importPanel.hidden) importBox.focus(); } }, "Importar"),
        copyBtn("Copiar lista", edText, "¡Copiada!"),
        copyBtn("Compartir", edShareUrl, "¡Enlace copiado!"),
        h("button", { class: "btn", type: "button", onclick: () => { if (ed.cards.size && confirm("¿Vaciar el mazo?")) { ed.cards.clear(); edSave(); update(); } } }, "Vaciar")),
      importPanel,
      deckBox);
    if (openImport) { importPanel.hidden = false; setTimeout(() => importBox.focus(), 0); }
    const jump = h("button", { class: "btn primary edjump", type: "button", onclick: () => deckPanel.scrollIntoView({ block: "start" }) }, "Ver mazo ↓");
    return [
      h("div", { class: "row" }, h("h1", { style: "margin:.2em 0" }, "Deck Builder"), h("span", { class: "spacer" }),
        h("a", { class: "btn", href: "#/decks" }, "Decks personalizados →")),
      h("p", { class: "muted" }, "Busca cartas y pulsa «+»: van cayendo en tu mat. Abajo tienes las estadísticas: curva, probabilidades de robo, líneas de digievolución, sinergias y qué mazos le hacen counter. Los cambios se guardan solos en «Decks personalizados» (en este navegador)."),
      h("div", { class: "editor" },
        h("div", { class: "edpick" },
          h("div", { class: "filters" },
            h("label", { class: "field wide" }, "Buscar", search),
            h("div", { class: "field" }, "Colores", colorBtns),
            sel("Tipo", "type", [["", "Todos"], ...Object.keys(TYPE_ES).map((k) => [k, TYPE_ES[k]])]),
            sel("Nivel", "level", [["", "Todos"], ...[2, 3, 4, 5, 6, 7].map((n) => [String(n), `Lv.${n}`])])),
          h("div", { class: "row" }, pickCount, h("span", { class: "spacer" }), h("span", { class: "faint small" }, "Ordenadas por uso en el meta")),
          pickGrid, pickMore),
        deckPanel),
      h("h2", null, "Estadísticas"),
      stats,
      jump, toast,
    ];
  }

  // ---------- vista: Decks personalizados (mazos guardados) ----------
  const fmtDate = (t) => (t ? new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "");
  const clipBtn = (label, getText, done, cls = "btn mini wide") => h("button", { class: cls, type: "button", onclick: async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(getText()); b.textContent = done; } catch { b.textContent = "No se pudo copiar"; }
    setTimeout(() => (b.textContent = label), 1600);
  } }, label);
  const shareBtn = (cards, cls) => clipBtn("Compartir", () => shareUrl(cards), "¡Enlace copiado!", cls);

  function viewSaved() {
    const deckCard = ({ name, cards, href, meta: info, actions, badge }) => {
      const S = deckSummary(cards);
      return h("article", { class: "mydeck" },
        h("a", { class: "mythumb", href, "aria-label": `Ver ${name}` }, S.key ? cardImg(S.key, name) : h("span", { class: "noimg" })),
        h("div", { class: "mybody" },
          h("div", { class: "row", style: "gap:6px" }, h("a", { class: "myname", href }, name || "Sin nombre"), badge || null),
          h("div", { class: "row small muted", style: "gap:6px" }, dots(S.colors),
            h("span", { class: S.main === MAIN_SIZE ? "ok" : "warn" }, `${S.main}/50`), `· ${S.eggs} huevos · ${fmt(S.cp)} CP`,
            S.valid ? h("span", { class: "ok" }, "✔ válido") : h("span", { class: "warn" }, "incompleto")),
          info ? h("div", { class: "small faint" }, info) : null,
          h("div", { class: "row", style: "gap:6px;margin-top:8px" }, actions)));
    };

    const mine = h("div", { class: "mydecks" });
    const mineTitle = h("h2");
    const drawMine = () => {
      mineTitle.textContent = `Mis mazos (${store.decks.length})`;
      mine.replaceChildren(...(store.decks.length ? store.decks.map((d) => deckCard({
        name: d.name, cards: d.cards, href: `#/deck/mio:${d.id}`, meta: `Editado el ${fmtDate(d.updated)}`,
        actions: [
          h("a", { class: "btn mini wide primary", href: `#/deck/mio:${d.id}` }, "Ver mazo"),
          h("a", { class: "btn mini wide", href: `#/builder/mio:${d.id}` }, "Editar"),
          h("button", { class: "btn mini wide", type: "button", onclick: () => { newDeck(`${d.name || "Mazo"} (copia)`, new Map(d.cards)); drawMine(); } }, "Duplicar"),
          shareBtn(d.cards),
          h("button", { class: "btn mini wide", type: "button", onclick: () => { if (confirm(`¿Borrar «${d.name || "Sin nombre"}»? No se puede deshacer.`)) { deleteDeck(d.id); drawMine(); } } }, "Borrar"),
        ],
      })) : [h("div", { class: "panel empty" },
        h("p", { style: "margin-top:0" }, "Todavía no tienes mazos guardados. Ármalo en el Deck Builder: se guarda aquí solo."),
        h("a", { class: "btn primary", href: "#/builder/nuevo" }, "＋ Crear mi primer mazo"))]));
    };
    drawMine();

    const custom = DB.decks.filter((d) => d.proposal);
    // «Mazos de la web»: los personalizados y las listas de fuentes que se guardan aquí (meta.featuredDecks).
    const webDecks = [...custom.map((d) => ({ d })),
      ...(meta.featuredDecks || []).map((f) => ({ d: DB.decks.find((x) => x.id === f.id), label: f.label })).filter((x) => x.d)];
    const starts = [...DB.decks].filter((d) => !d.proposal && d.archetype_id && archById.get(d.archetype_id).n)
      .sort((a, b) => archById.get(b.archetype_id).score - archById.get(a.archetype_id).score);
    const seen = new Set();
    const topStarts = starts.filter((d) => (seen.has(d.archetype_id) ? false : seen.add(d.archetype_id))).slice(0, 8);

    return [
      h("div", { class: "hero" }, h("div", null,
        h("h1", null, "Decks personalizados"),
        h("p", { class: "muted", style: "max-width:760px" }, "Aquí se guardan los mazos que armas en el Deck Builder y los mazos personalizados de la web. Ábrelos para verlos y, si quieres cambiarlos, pulsa «Editar»: se abren en el Deck Builder.")),
        h("div", { class: "row" },
          h("a", { class: "btn primary", href: "#/builder/nuevo" }, "＋ Nuevo mazo"),
          h("a", { class: "btn", href: "#/builder/nuevo", onclick: () => { pendingImport = true; } }, "Importar una lista"))),

      mineTitle,
      h("p", { class: "small muted" }, "Se guardan solo en este navegador: no hace falta cuenta. Para enseñarle un mazo a alguien usa «Compartir»: el enlace abre una copia en su Deck Builder."),
      mine,

      webDecks.length ? [
        h("h2", null, `Mazos de la web (${webDecks.length})`),
        h("p", { class: "small muted" }, "Mazos guardados en la web para todos: los marcados «Deck personalizado» están armados aquí a partir del texto de las cartas (ideas para probar); el resto son listas publicadas por la fuente que indica cada ficha. Pulsa «Editar» para guardar una copia en «Mis mazos» y cambiarla."),
        h("div", { class: "mydecks" }, webDecks.map(({ d, label }) => deckCard({ name: label || d.name, cards: listToMap(d.cards), href: `#/deck/${encodeURIComponent(d.id)}`,
          badge: d.proposal ? h("span", { class: "devtag" }, "Deck personalizado") : h("span", { class: "pill" }, d.source),
          meta: d.proposal ? (d.notes || [])[1] || (d.notes || [])[0] : `${d.name}${d.author ? " · " + d.author : ""}`,
          actions: [
            h("a", { class: "btn mini wide primary", href: `#/deck/${encodeURIComponent(d.id)}` }, "Ver mazo"),
            h("a", { class: "btn mini wide", href: `#/builder/${encodeURIComponent(d.id)}` }, "Editar"),
            shareBtn(listToMap(d.cards)),
          ] })))] : null,

      h("h2", null, "Empieza desde una lista del meta"),
      h("p", { class: "small muted" }, "Abre una copia en el Deck Builder y cámbiala a tu gusto; la lista original no se toca."),
      h("div", { class: "row", style: "gap:6px" }, topStarts.map((d) => {
        const a = archById.get(d.archetype_id);
        return h("a", { class: "pill", href: `#/builder/${encodeURIComponent(d.id)}` }, tierBadge(a.tier), dots(a.colors), a.name);
      }), h("a", { class: "pill", href: "#/mazos" }, "Todos los mazos →")),
    ];
  }

  // Un mazo guardado (tuyo o de la web), tal cual: cartas, resumen y botón «Editar».
  function viewSavedDeck(arg) {
    const mine = arg.startsWith("mio:") && store.decks.find((d) => d.id === arg.slice(4));
    const site = !mine && DB.decks.find((d) => d.id === arg);
    if (!mine && !site) return [h("p", null, h("a", { href: "#/decks" }, "← Decks personalizados")), h("h1", null, "Mazo no encontrado"),
      h("p", { class: "muted" }, "Puede que lo hayas borrado o que se guardara en otro navegador.")];
    const cards = mine ? mine.cards : listToMap(site.cards);
    const name = mine ? mine.name || "Sin nombre" : site.name;
    const A = deckAnalysis(cards);
    const S = deckSummary(cards);
    const editHref = mine ? `#/builder/mio:${mine.id}` : `#/builder/${encodeURIComponent(site.id)}`;
    const arch = site && site.archetype_id && archById.get(site.archetype_id);
    const ids = A.rows.map((r) => r.id);
    const groups = [["Digi-Egg", "Digi-Huevos"], ["Digimon", "Digimon"], ["Tamer", "Tamers"], ["Option", "Options"]];
    const curve = Object.entries(A.curve);
    const maxC = Math.max(1, ...curve.map((c) => c[1]));

    return [
      h("p", null, h("a", { href: "#/decks" }, "← Decks personalizados")),
      h("section", { class: "deckhead" },
        S.key ? h("button", { class: "card", type: "button", onclick: () => openCard(S.key, ids) }, cardImg(S.key, name)) : h("div"),
        h("div", null,
          h("div", { class: "row muted small" }, dots(S.colors), mine ? `Tu mazo · editado el ${fmtDate(mine.updated)}` : `${site.source}${site.author ? " · " + site.author : ""}`),
          h("h1", { style: "margin:.2em 0" }, name, " ", site && site.proposal ? h("span", { class: "devtag" }, "Deck personalizado") : null),
          h("div", { class: "row small", style: "gap:8px" },
            h("span", { class: S.main === MAIN_SIZE ? "ok" : "warn" }, `${S.main}/50 cartas`), `· ${S.eggs} Digi-Huevos · ${fmt(S.cp)} CP ·`,
            S.valid ? h("span", { class: "ok" }, "✔ mazo válido") : h("span", { class: "warn" }, "incompleto")),
          h("div", { class: "row", style: "gap:8px;margin-top:12px" },
            h("a", { class: "btn primary", href: editHref }, "✎ Editar en el Deck Builder"),
            mine ? h("button", { class: "btn", type: "button", onclick: () => { const d = newDeck(`${name} (copia)`, new Map(cards)); location.hash = `#/deck/mio:${d.id}`; } }, "Duplicar") : null,
            clipBtn("Copiar lista", () => deckText(cards), "¡Copiada!", "btn"),
            shareBtn(cards, "btn"),
            site && site.url ? h("a", { class: "btn", href: site.url, target: "_blank", rel: "noopener" }, "Fuente ↗") : null,
            mine ? h("button", { class: "btn", type: "button", onclick: () => { if (confirm(`¿Borrar «${name}»? No se puede deshacer.`)) { deleteDeck(mine.id); location.hash = "#/decks"; } } }, "Borrar") : null),
          !mine ? h("p", { class: "small faint", style: "margin-bottom:0" }, "«Editar» guarda una copia en «Mis mazos»; este mazo no se modifica.") : null),
        h("div")),

      site && site.proposal ? h("div", { class: "notice devnotice" }, "Deck personalizado de esta web: lista teórica armada con el texto de las cartas; no sale de ninguna fuente ni de partidas reales.") : null,

      h("div", { class: "decklayout", style: "margin-top:16px" },
        h("div", { class: "mat" }, A.rows.length ? groups.map(([t, label]) => {
          const g = A.rows.filter((r) => r.c.type === t).sort((a, b) => byCardOrder(a.id, b.id));
          if (!g.length) return null;
          return [h("div", { class: "group-title" }, `${label} · ${g.reduce((s, r) => s + r.qty, 0)}`),
            h("div", { class: "cardgrid small" }, g.map((r) => cardTile(r.id, { qty: r.qty, badge: RESTRICTED.has(r.id) ? "R1" : null })))];
        }) : h("p", { class: "muted" }, "Este mazo está vacío. Pulsa «Editar» para añadir cartas.")),
        h("aside", { class: "panel", style: "align-self:start" },
          A.issues.length ? h("ul", { class: "clean small" }, A.issues.map((x) => h("li", { class: "warn" }, x)))
            : h("p", { class: "small ok", style: "margin-top:0" }, "✔ 50 cartas, huevos y copias dentro del límite."),
          h("div", { class: "group-title" }, "Curva"),
          h("div", { class: "curve" }, curve.map(([k, v]) => h("div", { class: "col" }, h("span", { class: "v" }, v || ""), h("span", { class: "colbar", style: `height:${(v / maxC) * 80}%` }), h("span", { class: "k" }, k)))),
          h("div", { class: "group-title" }, "Colores"),
          bars(A.mainColors.map(([c, v]) => [COLOR_ES[c] || c, v]), { colorFn: (k) => cssColor(COLORS.find((c) => COLOR_ES[c] === k) || "accent") }),
          A.similar.length ? [h("div", { class: "group-title" }, "Se parece a"),
            h("div", { class: "row", style: "gap:6px" }, A.similar.slice(0, 3).map((x) => h("a", { class: "pill", href: `#/mazo/${x.a.id}` }, tierBadge(x.a.tier), x.a.name, h("span", { class: "faint" }, ` ${pct(x.sim)}`))))] : null,
          arch ? h("p", { class: "small" }, "Arquetipo: ", h("a", { href: `#/mazo/${arch.id}` }, arch.name), " (matchups y counters).") : null,
          site && site.notes && site.notes.length ? [h("div", { class: "group-title" }, site.proposal ? "Cómo funciona" : "Notas"), site.notes.map((n) => h("p", { class: "small muted" }, n))] : null,
          h("p", { class: "small faint" }, "Probabilidades de robo, sinergias y counters completos: ", h("a", { href: editHref }, "ábrelo en el Deck Builder"), "."))),
    ];
  }

  // ---------- enrutador ----------
  const routes = { meta: viewMeta, mazos: viewDecks, mazo: viewDeck, lista: viewCommunityDeck, cartas: viewCards, sobres: viewPacks, tienda: viewShop, builder: viewEditor, editor: viewEditor, decks: viewSaved, deck: viewSavedDeck, guia: viewGuide };
  function render() {
    const [name, arg] = location.hash.replace(/^#\/?/, "").split("/");
    const view = routes[name] || viewMeta;
    const nav = name === "mazo" || name === "lista" ? "mazos" : name === "editor" ? "builder" : name === "deck" ? "decks" : routes[name] ? name : "meta";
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
