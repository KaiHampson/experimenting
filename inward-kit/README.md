# Inward art kit

The look for *Inward*, an incremental fleet game: low-poly spaceships, worlds and the Scourge, with toon shading and thick black ink outlines.
Everything is built in code. There are no image files, models or downloaded assets.

Open `index.html` in a browser to see it. It needs a network connection the first time, because it loads three.js 0.160.0 from jsDelivr. There is no build step.

| Tab | What it shows |
| --- | --- |
| Orrery | The solar system as a turning board game: rings, worlds, the asteroid belt, Scourge nests, a black hole with the Lantern Ring, and up to 900 instanced ships |
| Shipyard | The seven ship classes in four faction colours, at tiers 1 to 3. Each tier adds visible parts |
| Worlds | Six planet types, asteroids, a comet, an outpost and the black hole, with a Blight slider |
| Scourge | Spore, raider, heart-ship and nest, plus a blighted world being burned clean by a Lantern |

The settings card switches the ink method, line thickness, number of toon bands, and the backdrop (space or tabletop).
URL options give quick views, for example `index.html?tab=shipyard&method=both&backdrop=table&tier=3&faction=1`.

## Files

| File | What it holds |
| --- | --- |
| `js/ink.js` | The palette, toon materials, both outline methods, and the part-and-bake system. Everything else builds on it |
| `js/ships.js` | The seven ship classes and four Scourge units, each a function that adds parts per tier |
| `js/space.js` | Planets, asteroids, comets, stations, Lantern Ring segments, the black hole, the sky, and the tabletop board |
| `js/showcase.js` | The demo page only. A game does not need it |
| `index.html` | The demo page's layout and the three.js import map |

The `js` files are classic scripts that attach to `window.INWARD`, so they work from `file://` and in any setup without a bundler.

## The look in four rules

1. **Flat faces, few of them.** Parts are boxes, tapered boxes, cones, low-segment cylinders and extruded outlines. Normals are per-face, so every facet catches light on its own.
2. **Toon bands.** `MeshToonMaterial` with a 2-, 3- or 4-step ramp. Colour comes from vertex colours, so a whole ship is one material.
3. **Black ink, only when it helps.** An outline goes around every solid part. It is near-black (`#0e0a16`), and the sky is kept mid-indigo so the ink still reads against it. Ink fades out on anything small on screen: a ship a few pixels across has none, and gets its full line as you zoom in. That keeps a board full of ships calm.
4. **Glows have no ink.** Engine flames, cockpits, Blight veins and the black-hole disk are unlit or additive and carry no outline, so they read as light.

## The two outline methods

**Inverted hull (the default).** Each model gets a second mesh drawn back faces only, in ink colour, pushed outward along a smoothed normal.
- `hull` pushes by a fixed number of screen pixels, so lines stay the same weight at any zoom.
- `hull-world` pushes by a fixed world distance, so lines thin out with distance like an inked model.
- Each hull carries its model's radius (`aRad`). The shader works out how many pixels that radius covers and fades the line between `K.S.lod[0]` and `K.S.lod[1]` pixels (default 9 to 22). `K.set({ lod: [0, 0] })` inks everything.
- The smoothed normal is stored in an `outlineNormal` attribute: the face normals averaged per corner position. Hard-edged boxes stay closed this way instead of cracking at the corners.
- It works with instancing, so a 900-ship fleet still costs one extra draw call per ship class.
- Its weakness: it only draws silhouettes, not creases inside a shape.

**Screen-space edges.** The scene is rendered three times:
1. Colour, into a multisampled target.
2. Normals and depth, for solid things only.
3. A full-screen pass that draws ink wherever the depth or the normal jumps between neighbouring pixels.

It catches inner creases and overlaps the hull misses. It costs two extra passes, and it skips anything on layer 1 (`K.LAYER_FX`): flames, glows, stars and Blight crystals.

**Both** combines them: the hull for bold silhouettes, the edge pass for the creases inside them. For a game with large fleets, use `hull` for ships and switch on `both` for close-up views.

## Making a model

```js
// after three.js is loaded
const K = INWARD.makeInk(THREE, { mergeGeometries });
const b = K.model((g) => {
  K.part(g, K.geo.taper(0.6, 0.3, 1.4, 0.4), '#5ec8ff');                        // hull, narrow at the front (+z)
  K.part(g, K.geo.slab([[0, 0.2], [0.9, -0.3], [0, -0.5]], 0.06), '#eef1f7', { p: [0.2, 0, 0] });
  K.part(g, K.geo.cone(0.12, 0.5), '#ffa63a', { add: true, p: [0, 0, -0.95], r: [-K.X, 0, 0] }); // flame
  K.part(g, K.geo.ico(0.14, 0), '#8fe9ff', { glow: true, p: [0, 0.18, 0.3] });                  // cockpit
});
scene.add(K.meshes(b));                    // one model: up to four meshes (body, glow, flame, ink)
const f = K.fleet(b, 500); scene.add(f.group); // many copies: f.set(i, matrix4), f.show(n), f.commit()
// each frame, instead of renderer.render(scene, camera):
K.render(renderer, scene, camera, seconds);
```

- `K.part(parent, geometry, colour, { p, r, s, glow, add, noOutline, attrs })` adds one coloured part. Parts can sit inside groups (`K.grp`), and mirrored groups (scale −1) are handled.
- `K.model(build)` bakes every part into at most four merged geometries: `body`, `glow`, `add` and `hull`. It also returns `size`, `radius` and `tris`.
- `K.set({ method, px, bands, ink, lod })` changes the look everywhere at once.
- `INWARD.makeShips(K).bake('dart', { tier: 2, color: '#ff8a3d' })` returns a baked ship. Classes: `skiff`, `dart`, `warden`, `lantern`, `tender`, `sunbreaker`, `ringwright`. Scourge: `spore`, `raider`, `heart`, `nest`. Results are cached.
- `INWARD.makeSpace(K, ships).planet('garden', seed, { radius, blight })` returns `{ group, setBlight(0..1) }`. Types: `ice`, `gas`, `moon`, `garden`, `ruins`, `lava`.

## Blight

Each Blight-able vertex carries a random seed. Materials patched with `K.blightify` compare that seed against a `uBlight` uniform:
- below the threshold, the vertex turns Scourge-violet;
- a thin glowing front marks the edge of the spread;
- crystals (`K.growify`) scale up out of their base point as the front passes them.

Spreading Blight is one uniform change, with no rebuild.

## Limits

- No GLB export in this kit. The Party Asset Lab in this repository has an exporter if one is needed.
- The edge pass makes every frame three passes. On weak phones, keep it to close-ups.
- The size fade applies to the hull only. The screen-space edge pass still inks small ships, so keep it for close-ups.
- Blight crystals are left out of the edge pass, because the pass cannot see vertex-shader growth. They keep their hull outline.
- Frame rates on the demo's stats line were measured with software rendering in a headless browser. A real GPU will be much faster.
