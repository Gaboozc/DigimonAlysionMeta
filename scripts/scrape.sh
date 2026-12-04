#!/bin/bash
# Descarga las páginas fuente (cartas, sobres y mazos) a una carpeta local.
# Uso: scripts/scrape.sh <carpeta_raw>
# Respeta a los sitios: una petición cada ~0,3 s y no vuelve a bajar lo que ya existe.
set -u
RAW=${1:?Uso: scripts/scrape.sh <carpeta_raw>}
UA='Mozilla/5.0 (AlysionMeta fan viewer)'
mkdir -p "$RAW"/{idx,cards,packs,decks,simbozz}
get() { [ -s "$2" ] || { curl -s -L --max-time 30 -A "$UA" -o "$2" "$1"; sleep 0.3; }; }

# Índice de cartas de MetaAlysion (paginado) y cada ficha de carta
for p in $(seq 1 20); do get "https://metaalysion.com/cards?page=$p" "$RAW/idx/p$p.html"; done
ids=$(cat "$RAW"/idx/*.html | grep -ao 'href="/cards/[A-Za-z0-9-]*"' | sed 's#href="/cards/##; s#"##' | sort -u)
echo "$(echo "$ids" | wc -l) cartas"
for id in $ids; do get "https://metaalysion.com/cards/$id" "$RAW/cards/$id.html"; done

# Sobres y mazos de inicio
for p in bd-01 bd-02 bd-03 bd-04 st-01 st-02 st-03 st-04 st-05 st-06 en-01 en-03; do
  get "https://metaalysion.com/packs/$p" "$RAW/packs/$p.html"
done

# Mazos de MetaAlysion (tier list + listado)
get https://metaalysion.com/tier-list "$RAW/decks/tier-list.html"
for p in 1 2 3 4 5; do get "https://metaalysion.com/decks?page=$p" "$RAW/decks/list$p.html"; done
for d in $(cat "$RAW"/decks/*.html | grep -ao 'href="/decks/[0-9]*"' | sed 's#[^0-9]##g' | sort -un); do
  get "https://metaalysion.com/decks/$d" "$RAW/decks/d$d.html"
done

# Guías de mazo de simbozz.gg
get https://simbozz.gg/digimon-alysion/decks "$RAW/simbozz/_index.html"
for slug in $(grep -ao '/digimon-alysion/decks/[a-z0-9-]*' "$RAW/simbozz/_index.html" | sort -u | sed 's#.*/##'); do
  get "https://simbozz.gg/digimon-alysion/decks/$slug" "$RAW/simbozz/$slug.html"
done
rm -f "$RAW/simbozz/_index.html"
echo "Listo. Ahora: python3 -I scripts/build_data.py $RAW data && python3 -I scripts/bundle.py data"
