# Alysion Meta

**Web publicada:** https://gaboozc.github.io/DigimonAlysionMeta/

Web estática para seguir el meta de **Digimon Alysion** (el juego de cartas digital de Bandai Namco para móvil, lanzado el 25/11/2026).

- **Meta**: tier list de consenso a partir de 5 fuentes de la comunidad, comparativa por fuente, resultados de torneo, peso de cada color y cartas más jugadas.
- **Mazos**: 30 arquetipos con plan de juego, puntos fuertes y débiles, cartas clave, sobres prioritarios, códigos de mazo y listas completas (curva, colores, coste en CP). Incluye una sección de **mazos en desarrollo** (por ahora Diaboromon y Argomon): arquetipos que crecerán con las próximas expansiones.
- **Cartas**: base de datos de las 655 cartas, con búsqueda por texto de efecto y filtros por color, tipo, nivel, rareza, set y sobre.
- **Sobres**: probabilidades de cada sobre BD-01 a BD-05, qué mazos necesitan cada uno y qué cartas del meta contiene.
- **Tienda**: qué vende la tienda del juego (mazos ST/EN por 250 DigiGems, las 27 cartas promo por monedas y las cartas restringidas), con su tier y misión de desbloqueo.
- **Deck Builder** (`#/builder`): buscas cartas y pulsas «+»; van cayendo en un **mat** visual (o en vista de lista). Comprueba las reglas y enseña estadísticas: validación 50 + 5, curva frente a la media del meta, colores, costes, CP, probabilidades de robo, huecos en las líneas de digievolución, cartas que buscan nombres o rasgos, perfil de efectos, arquetipo más parecido y qué mazos y colores le hacen counter.
- **Decks personalizados** (`#/decks`): donde se guardan los mazos de cada visitante (en su navegador, sin cuenta) y los mazos personalizados de la web (Diaboromon Reboot, D-Brigade Reboot, MetalGarurumon Morado, Argomon Digisorción, De-Digivolve Negro, Quitar fuentes Azul, UlforceVeedramon Azul, Imperialdramon DNA y UlforceVeedramon + Imperialdramon, Fortaleza Negra (Millenniummon), Yukinamon ALYSION Azul (mejorado), en `extraDecks` con `proposal: true`). Al abrir uno se ve el mazo tal cual (`#/deck/…`) con «Editar», que lo lleva al Deck Builder; también duplicar, borrar, copiar lista y compartir por enlace. En «Mazos de la web» también salen las listas de fuentes que se indiquen en `featuredDecks` de `meta.json` (`{id, label}`), con su fuente en la ficha.
- **Guía**: construcción de mazos, costes de creación (CP), consejos F2P y metodología.

## Uso

No necesita compilación ni dependencias. Abre `index.html` en el navegador, o sírvelo como sitio estático:

```bash
python3 -m http.server 8000   # y abre http://localhost:8000
```

Funciona igual en GitHub Pages (Settings → Pages → rama y carpeta raíz).

## Estructura

| Ruta | Contenido |
| --- | --- |
| `index.html`, `assets/` | La web (HTML, CSS y JS sin dependencias). |
| `data/meta.json` | **Editado a mano.** Fuentes, tiers por fuente, arquetipos, torneos, reglas y Tienda (`shop`). |
| `data/cards.json`, `packs.json`, `decks.json` | Generados a partir de las fuentes. |
| `data/bundle.js` | Todo lo anterior en un solo archivo que carga la web. |
| `scripts/` | Descarga y procesado de datos. |

## Actualizar los datos

```bash
scripts/scrape.sh /tmp/alysion-raw                    # descarga páginas (lento a propósito)
python3 -I scripts/build_data.py /tmp/alysion-raw data # cartas, sobres y listas
python3 -I scripts/bundle.py data                      # genera data/bundle.js
```

Lo llegado con la Temporada 2 aún no está en MetaAlysion: `scripts/import_bd05.py` añade BD-05 (Battle of Omni), las promos P-028 a P-040, los mazos de inicio ST-07/ST-08, las cartas ST10 y ED01 que usan listas del meta, las guías de simbozz.gg y las listas de Game8, a partir de la base de cartas de simbozz.gg, la API pública de digimoncard.io y las páginas de mazo de Game8 (el docstring explica los ficheros que necesita). Los mazos del meta de Game8 van a `decks.json`; las listas de los mazos del juego, a `meta.json` (`shop.entryDecks[].list`, `shop.starterLists` y `shop.storyLists`), y el bundle las muestra en la vista de sobres. Las 10 exclusivas de ALYSION (BD5-001 a BD5-010) están transcritas a mano en ese script desde la imagen de cada carta, y su rareza aún no se conoce. Arquetipos con `outlook.label` que empieza por «Nuevo » se muestran en su propio panel de novedades.

Para marcar un arquetipo como **mazo en desarrollo**, añádele en `data/meta.json` un campo `outlook` con `label`, `text` y `sources`. Un arquetipo sin ningún tier en `tiers` se muestra como «Sin valorar» y no entra en la tier list. Las listas añadidas a mano van en `extraDecks` (mismo formato que `decks.json`) y se asignan al arquetipo por `deckMatch`.

Los counters (en el editor y en la página de cada mazo) salen de `matchups` en `data/meta.json`: por cada mazo (`vs`), los arquetipos que lo castigan según digimonalysiondecks.com (`counters`), las notas de su guía de simbozz.gg (`notes`: rivales, veredicto `+`/`-`/vacío y texto; las de categorías llevan `label` y no cuentan como counter), los efectos que le hacen daño (`weakTo`, con las claves de `TOOLS` en `assets/app.js`), tech por color y el plan de juego. El bundle avisa si algún arquetipo o carta citada no existe.

Para cambiar la tier list solo hay que editar `data/meta.json` (el tier de cada fuente en `tiers`) y volver a ejecutar `scripts/bundle.py`. El bundle avisa si un mazo no encaja en ningún arquetipo o si una carta clave no existe.

### Cómo se calcula el consenso

Cada tier se convierte en puntos (S=5, A=4, B=3, C=2, D=1). La puntuación es una media con una fuente neutra extra de 3 puntos, para que un mazo valorado por una sola web no supere a uno con consenso amplio. Tier final: S ≥ 4,3 · A ≥ 3,6 · B ≥ 3,0 · C ≥ 2,5 · D por debajo.

## Fuentes

- [MetaAlysion](https://metaalysion.com): base de datos de cartas, sobres, listas y tier list (28/11/2026).
- [simbozz.gg](https://simbozz.gg/news/digimon-alysion-tier-list-december-2026): tier list y guías con listas de Master Rank (02/12/2026).
- [Game8](https://game8.co/games/Digimon-Alysion/archives/557342): tier list con códigos de mazo (diciembre 2026).
- [digimonalysiondecks.com](https://digimonalysiondecks.com): win rates simulados.
- [digimonalysion.com](https://digimonalysion.com): resultados de LDCC Shardbreaker #1 (01/12/2026).
- [Web oficial](https://digimon-alysion.com/en/).

Proyecto fan no oficial, sin relación con Bandai Namco. Las imágenes de las cartas se enlazan desde MetaAlysion, digimoncard.io y simbozz.gg, y pertenecen a sus propietarios. Las portadas de los sobres BD-01 a BD-04 (`assets/packs/`) son recortes de una imagen promocional publicada por simbozz.gg.
