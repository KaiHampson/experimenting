# Party Asset Lab

A capabilities sampler for a multiplayer party game: game assets and techniques drawn **entirely in code**. There is no image generation and there are no downloaded or stock assets. It's plain HTML, CSS and JavaScript with no build step. The only library is three.js **0.160.0**, pinned, loaded from jsDelivr.

Start at **`index.html`**. It has a live demo, links to every page, the summary table, my style recommendation and what's out of reach.

| Page | What it shows |
|---|---|
| `index.html` | Hub: the same sprites in three styles, the summary table, recommendations, limits |
| `assets.html` | Part 1. 25 parametric 2D recipes × 3 styles (flat + outline, pixel, neon) with idle, move, hit and destroyed animations, variant walls, a live editor, SVG and sprite-sheet download, and honest notes per category |
| `lowpoly.html` | Part 1. Nine low-poly three.js builders in flat, toon and neon materials, GLB export, and 3D→2D sprite baking |
| `techniques/juice.html` | Particles, trails, shake, flash, hit-stop, score pops, squash and stretch, glow and CRT, each with a toggle |
| `techniques/lighting.html` | 2D lights and shadows, day–night cycle, generative seamless textures, dithering, SVG filter looks |
| `techniques/shaders.html` | three.js island with custom water and fire shaders, plus full-screen 2D shaders |
| `techniques/ui.html` | One set of UI pieces restyled five ways, including a code-drawn bitmap font |
| `techniques/audio.html` | 15 Web Audio sound effects with mutation, a random generator and WAV export |
| `export/index.html` | Every exported file (SVG, PNG, sprite sheets + JSON, tiles, GLB, WAV) |

## Running it

The 2D pages work straight from disk: double-click `index.html`.

The two three.js pages (`lowpoly.html`, `techniques/shaders.html`) import three.js from the CDN with an import map. Most browsers allow that from `file://`, but if yours doesn't, serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/.

## Exported files and regenerating them

`export/` holds 843 files (about 18 MB), all rendered headlessly from the recipes:

- `export/2d/<category>/<recipe>/…-flat.svg`, `…-neon.svg` and `…-pixel.png`. These are 3 to 10 variants per recipe: every preset for icons (34) and emotes (17), one file per type where a recipe has types (10 projectiles, 7 crates, 5 trees…), and ship damage states 0–3. In the SVGs, colour roles are CSS custom properties (`--body`, `--line`, …), so you can recolour one by editing a single line.
- `export/sheets/<category>/<recipe>-NN-<style>.png` plus a matching `.json`. Each sheet has one row per animation state (idle, move, hit, destroyed…). The JSON gives `frameWidth`, `frameHeight`, `columns`, and the `frames`, `fps` and `loop` of each row. Flat and neon frames are 80 px; pixel frames are at native art resolution, so scale them up by whole numbers with nearest-neighbour filtering.
- `export/backgrounds/`: seamless tiles (8 types × 3 styles), transparent seamless parallax space layers, landscapes and tile maps.
- `export/lowpoly/`: a GLB per builder (three variants each), 8-angle turntable strips in flat and toon, and 8-direction pixel sprites baked from the 3D models.
- `export/sfx/*.wav`: 44.1 kHz mono.
- `export/manifest.json` lists every file with its recipe, style, variant index and the exact parameters used.

To regenerate (needs Node 18+ and Playwright with Chromium):

```bash
npm install --no-save playwright
```

```bash
npx playwright install chromium
```

```bash
node tools/export.mjs
```

To make more or different variants, edit the variant selection at the top of the recipe loop in `tools/export.mjs`. Variants are seeded, so `LAB.variant(recipe, 7)` always gives the same result.

`node tools/shot.mjs <page.html[#hash]> <out.png> [width] [height] [waitMs]` takes a headless screenshot of any page.

**If the jsDelivr CDN is blocked** on the machine running the tools, unpack three.js into `.cache/three` and the tools will serve it from there. The folder is gitignored.

```bash
mkdir -p .cache && cd .cache && npm pack three@0.160.0 && tar xzf three-0.160.0.tgz && mv package three
```

## How the code is organised

```
js/core.js         RNG (seeded), colour helpers, geometry helpers, palettes, LAB.def / LAB.variant
js/render.js       one shape list → flat SVG/canvas, neon glow lines, or a low-res pixel raster
js/anim.js         animation states (idle, move, hit, destroyed…), frames, sprite sheets + JSON
js/recipes/*.js    the 2D recipes: parameters + a build(P, t) that emits shapes
js/backgrounds.js  seamless tiles, tile map, parallax space, landscape
js/lowpoly.js      three.js low-poly builders and material modes
js/sfx.js          Web Audio synth, presets, mutation, offline render to WAV
js/pixelfont.js    5×7 bitmap font drawn in code
js/notes.js        honest notes per category and the summary ratings
js/*.js            one script per page (gallery, hub, juice, lighting, shaders, ui, audio)
tools/             headless browser helper, exporter, screenshot tool
```

A recipe is `LAB.def({ id, cat, name, params: [...], build(P, anim, pen) })`. `params` describes each parameter (number range, enum or colour), which drives random variants and the live editor. `build` receives the parameters and the animation state and time (`anim.state`, `anim.t`, `anim.T` from 0 to 1), and adds polygons and polylines to `pen` with a few flags (outline, shadow, glow, highlight). The three renderers turn that list into a style, so adding one recipe gives you all three looks and all the animation states.
