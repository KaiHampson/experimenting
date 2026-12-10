# Terrain lab

The map for the next game, built first: one continuous island (no hexes) that water reads the way a player would, shown in three styles you can switch between. Open `index.html`.

## What the map works out

- **The ground:** warped noise with mountain ranges in bands, then a few rounds of river erosion so valleys look carved.
- **Water:** the sea is everything below sea level joined to the map edge. Every other hollow fills to its spill height, and the deep ones become lakes. Every cell drains somewhere, so rivers always reach the sea.
- **Rivers:** each river has a main stem and its tributaries, and the twelve biggest are named. Width grows with the water carried.
- **Regions:** each region is a drainage basin. Very big basins are split where a large tributary joins; small coastal scraps join the neighbour that reaches them first. Borders follow the watersheds, which are the ridgelines.
- **Passes and fords:** a pass is the lowest crossing of each border. A ford is where a river runs from one region into the next.
- **Peaks:** peaks are kept by prominence, which is how far you must come down before climbing anything higher.
- **Biomes:** from height, slope and moisture (distance to water plus rain noise): beach, marsh, meadow, forest, heath, rock, snow.

## The three styles

| Style | What it is | Good for |
|---|---|---|
| **Inked** | The art kit's look: faceted toon-shaded ground, black ink on ridges and coasts, low-poly trees, flags on peaks. | Character and feel. Heights read from the shading. |
| **Chart** | A flat survey map on a 2D canvas: tinted heights with hill shading, contour lines, tapering rivers, tree and mountain marks, a compass and a scale bar. | Planning: every river, border and pass is visible at once. |
| **Terrace** | A stepped paper model: each height band is one cut layer over a resin sea, with pins on peaks and soft shadows. | Reading height at a glance: you can count the steps. |

## Using it

- **Look** moves the view. In 3D, drag to turn, right-drag to pan and scroll to zoom; in Chart, drag to pan. Pinch works on touch.
- **Raise**, **Lower** and **Smooth** reshape the ground under the ring. While you drag, the ground moves at once (in Inked). Rivers, lakes, borders and names catch up every fraction of a second, and fully when you let go. **Undo** (Ctrl+Z) steps back one stroke.
- **Names** and **Regions** turn the labels and the watershed overlay on and off. Hover over or tap the map for a place card: what is there, its height, and its region's summit, outflow and ways in.
- **New island** makes another map; **Reset edits** returns this one to how it was generated. The style is in the address (`#ink`, `#chart`, `#terrace`).
- Keys: 1–4 pick a tool.

## Files

- `js/land.js`: generation, hydrology, regions, peaks, biomes and the brush. No dependencies, and it runs in Node: `require('./js/land.js').create(7)`.
- `js/view3d.js`: shared 3D helpers: draped ribbons, river paths, the brush ring, and picking the ground under the pointer.
- `js/style-ink.js`, `js/style-chart.js`, `js/style-terrace.js`: the three styles. Each has the same small interface (`build`, `pick`, `project`, `cursor`, `overlay`).
- `js/app.js`: the page: tabs, tools, labels, the place card, the brush and undo.
- `art-kit.js`: a copy of `../art-kit/art-kit.js`, carried in as the kit's header describes.

Plain HTML, CSS and JavaScript with no build step. three.js 0.160.0 comes from jsDelivr. Everything is drawn in code.
