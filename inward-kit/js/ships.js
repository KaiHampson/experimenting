/* Inward art kit: ships.js
   Every ship is assembled from primitives in code, +z forward. Each class has three tiers, and every tier ADDS
   visible parts (engines, pods, plates, turrets, sails), so a fleet's upgrades can be read off the board.
   Player classes take a faction colour; Scourge ships are thorny, crystalline and glow magenta.
   Classic script: INWARD.makeShips(K) with K = INWARD.makeInk(...). */
(function () {
  'use strict';
  const IW = window.INWARD;

  IW.makeShips = function (K) {
    const { part, grp, geo, jitter, shade, PAL, X } = K;
    const THREE = K.THREE;

    /* ---------- shared parts ---------- */
    function engine(g, x, y, z, r) {
      part(g, geo.cyl(r * 0.82, r, r * 2.2, 8), PAL.steel, { p: [x, y, z], r: [X, 0, 0] });
      part(g, geo.cyl(r * 0.7, r * 0.7, 0.03, 8), PAL.flame, { p: [x, y, z - r * 1.12], r: [X, 0, 0], glow: true, noOutline: true });
      part(g, geo.cone(r * 0.66, r * 3.4, 7), PAL.flame, { p: [x, y, z - r * 1.12 - r * 1.7], r: [-X, 0, 0], add: true });
      part(g, geo.cone(r * 0.36, r * 2.0, 6), PAL.flameCore, { p: [x, y, z - r * 1.12 - r * 1.0], r: [-X, 0, 0], add: true });
    }
    const canopy = (g, p, s) => part(g, geo.ico(0.2, 1), PAL.glass, { p, s, glow: true });
    function turret(g, x, y, z, c) {
      part(g, geo.cyl(0.17, 0.2, 0.13, 7), c, { p: [x, y, z] });
      part(g, geo.box(0.2, 0.12, 0.22), PAL.slate, { p: [x, y + 0.11, z] });
      for (const s of [-1, 1]) part(g, geo.cyl(0.03, 0.03, 0.5, 5), PAL.dark, { p: [x + s * 0.055, y + 0.12, z + 0.32], r: [X, 0, 0] });
    }
    const mirror = (fn) => { fn(-1); fn(1); };

    /* ---------- player classes ---------- */
    const CLASSES = {
      skiff: { name: 'Skiff', role: 'Mines and hauls', build(g, t, c) {
        const acc = shade(c, -0.28);
        part(g, geo.taper(0.9, 0.55, 1.3, 0.78, 0.8), c);
        part(g, geo.box(0.6, 0.22, 0.5), acc, { p: [0, 0.34, -0.32] });
        canopy(g, [0, 0.24, 0.36], [1, 0.7, 1.3]);
        mirror((s) => { part(g, geo.box(0.12, 0.12, 0.66), PAL.steel, { p: [s * 0.3, -0.1, 0.86], r: [0, -s * 0.22, 0] }); part(g, geo.cone(0.09, 0.26, 4), PAL.slate, { p: [s * 0.22, -0.1, 1.28], r: [X, 0, 0] }); });
        if (t >= 2) {
          part(g, geo.cone(0.16, 0.5, 6), PAL.slate, { p: [0, -0.06, 0.98], r: [X, 0, 0] });
          mirror((s) => { part(g, geo.capsule(0.17, 0.62), PAL.hull, { p: [s * 0.62, -0.05, -0.1], r: [X, 0, 0] }); part(g, geo.cyl(0.18, 0.18, 0.08, 6), acc, { p: [s * 0.62, -0.05, -0.1], r: [X, 0, 0] }); });
        }
        if (t >= 3) mirror((s) => { part(g, geo.slab([[0, 0.28], [0.75, 0.28], [0.75, -0.28], [0, -0.28]], 0.03), '#3657c8', { p: [s * 0.35, 0.48, -0.3], s: [s, 1, 1] }); part(g, geo.box(0.06, 0.06, 0.6), PAL.steel, { p: [s * 0.36, 0.48, -0.3] }); });
        if (t === 1) engine(g, 0, 0, -0.78, 0.17); else mirror((s) => engine(g, s * 0.25, 0, -0.78, 0.16));
      } },
      dart: { name: 'Dart', role: 'Cheap fighter, built in swarms', build(g, t, c) {
        const acc = shade(c, -0.25);
        part(g, geo.cyl(0.2, 0.28, 1.3, 6), c, { r: [X, 0, 0] });
        part(g, geo.cone(0.2, 0.72, 6), shade(c, 0.18), { p: [0, 0, 1.0], r: [X, 0, 0] });
        canopy(g, [0, 0.15, 0.36], [0.9, 0.8, 1.8]);
        mirror((s) => part(g, geo.slab([[0, 0.45], [1.15, -0.42], [1.05, -0.6], [0, -0.55]], 0.06), acc, { p: [s * 0.16, 0, -0.1], s: [s, 1, 1] }));
        part(g, geo.prism([[0, 0], [0.42, 0], [0.05, 0.36]], 0.05), acc, { p: [0, 0.16, -0.46], r: [0, -X, 0] });
        if (t >= 2) mirror((s) => { part(g, geo.cyl(0.045, 0.045, 0.62, 5), PAL.slate, { p: [s * 1.12, 0, -0.18], r: [X, 0, 0] }); part(g, geo.ico(0.06, 0), PAL.light, { p: [s * 1.12, 0, 0.15], glow: true, noOutline: true }); });
        if (t >= 3) mirror((s) => part(g, geo.slab([[0, 0.16], [0.36, -0.04], [0.3, -0.13], [0, -0.12]], 0.05), shade(c, 0.1), { p: [s * 0.14, 0, 0.62], s: [s, 1, 1] }));
        if (t < 3) engine(g, 0, 0, -0.76, 0.16); else mirror((s) => engine(g, s * 0.22, 0, -0.76, 0.14));
      } },
      warden: { name: 'Warden', role: 'Shields and escorts', build(g, t, c) {
        const acc = shade(c, -0.3);
        part(g, geo.cyl(0.55, 0.66, 1.6, 6), c, { r: [X, 0, 0], s: [1.25, 1, 0.72] });
        part(g, geo.cyl(0.52, 0.24, 0.26, 6), PAL.steel, { p: [0, 0, 0.92], r: [X, 0, 0], s: [1.2, 1, 0.75] });
        part(g, geo.torus(0.42, 0.055, 4, 12), PAL.shield, { p: [0, 0, 1.07], s: [1.15, 0.75, 1], glow: true });
        mirror((s) => part(g, geo.box(0.18, 0.5, 1.15), acc, { p: [s * 0.8, 0, -0.02] }));
        part(g, geo.box(0.42, 0.26, 0.46), PAL.hull, { p: [0, 0.4, -0.22] });
        part(g, geo.box(0.36, 0.07, 0.05), PAL.glass, { p: [0, 0.44, 0.02], glow: true, noOutline: true });
        if (t >= 2) { turret(g, 0, 0.48, 0.36, acc); mirror((s) => part(g, geo.box(0.12, 0.36, 0.7), PAL.hull, { p: [s * 0.93, 0, 0.1] })); }
        if (t >= 3) part(g, geo.torus(1.35, 0.035, 3, 28), PAL.shield, { r: [X, 0, 0], add: true });
        mirror((s) => engine(g, s * 0.34, 0, -0.95, 0.2));
        if (t >= 3) engine(g, 0, 0.32, -0.9, 0.15);
      } },
      lantern: { name: 'Lantern', role: 'Burns Blight off a world', build(g, t, c) {
        part(g, geo.cyl(0.16, 0.22, 1.2, 6), PAL.hull, { r: [X, 0, 0] });
        part(g, geo.box(0.07, 0.07, 1.05), c, { p: [0, 0.19, -0.05] });
        part(g, geo.torus(0.27, 0.06, 4, 10), c, { p: [0, 0, 0.56] });
        part(g, geo.ico(0.31, 1), PAL.light, { p: [0, 0, 0.98], glow: true });
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; part(g, geo.cyl(0.025, 0.025, 0.78, 4), PAL.brass, { p: [Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.98], r: [X, 0, 0] }); }
        part(g, geo.cone(0.14, 0.24, 6), PAL.brass, { p: [0, 0, 1.46], r: [X, 0, 0] });
        if (t >= 2) mirror((s) => { part(g, geo.slab([[0, 0.5], [1.15, 0.18], [1.15, -0.6], [0, -0.42]], 0.025), '#ffe7a3', { p: [s * 0.2, 0, -0.18], s: [s, 1, 1] }); part(g, geo.box(1.2, 0.05, 0.05), PAL.brassDark, { p: [s * 0.75, 0, -0.18] }); });
        if (t >= 3) mirror((s) => { part(g, geo.cyl(0.03, 0.03, 0.5, 4), PAL.brass, { p: [s * 1.12, 0, 0.1], r: [X, 0, 0] }); part(g, geo.ico(0.13, 1), PAL.light, { p: [s * 1.12, 0, 0.4], glow: true }); });
        engine(g, 0, 0, -0.72, 0.14);
      } },
      tender: { name: 'Tender', role: 'Carrier; builds outposts', build(g, t, c) {
        const acc = shade(c, -0.3);
        part(g, geo.taper(1.0, 0.72, 2.6, 0.86, 0.9), c);
        part(g, geo.box(0.72, 0.42, 0.06), PAL.dark, { p: [0, -0.06, 1.3], noOutline: true });
        part(g, geo.box(0.72, 0.05, 0.05), PAL.light, { p: [0, 0.18, 1.33], glow: true, noOutline: true });
        part(g, geo.box(1.02, 0.08, 2.3), PAL.hull, { p: [0, 0.38, -0.05] });
        part(g, geo.box(0.34, 0.52, 0.52), PAL.hull, { p: [0.3, 0.64, -0.62] });
        part(g, geo.box(0.3, 0.07, 0.05), PAL.glass, { p: [0.3, 0.74, -0.35], glow: true, noOutline: true });
        mirror((s) => part(g, geo.box(0.2, 0.42, 1.6), acc, { p: [s * 0.6, -0.05, -0.15] }));
        if (t >= 2) mirror((s) => { const d = grp(g, [s * 0.9, 0.12, 0.3], null, 0.34); CLASSES.dart.build(d, 1, c); });
        if (t >= 3) { part(g, geo.box(0.08, 0.08, 1.2), PAL.brass, { p: [-0.32, 0.74, 0.25], r: [-0.45, 0, 0] }); part(g, geo.box(0.06, 0.5, 0.06), PAL.dark, { p: [-0.32, 0.72, 0.8] }); }
        mirror((s) => engine(g, s * 0.3, 0, -1.42, 0.24));
        if (t >= 2) engine(g, 0, 0.22, -1.38, 0.18);
      } },
      sunbreaker: { name: 'Sunbreaker', role: 'Capital ship; breaks Nests', build(g, t, c) {
        const acc = shade(c, -0.3), coil = shade(c, 0.55);
        part(g, geo.taper(1.1, 0.8, 3.6, 0.45, 0.7), c);
        part(g, geo.taper(0.7, 0.4, 2.2, 0.6, 1), PAL.hull, { p: [0, 0.5, -0.45] });
        part(g, geo.cyl(0.14, 0.14, 1.6, 6), PAL.slate, { p: [0, 0, 2.3], r: [X, 0, 0] });
        for (const z of [1.85, 2.25, 2.65]) part(g, geo.torus(0.24, 0.065, 4, 10), coil, { p: [0, 0, z], glow: true });
        part(g, geo.cyl(0.2, 0.16, 0.2, 6), PAL.dark, { p: [0, 0, 3.12], r: [X, 0, 0] });
        part(g, geo.box(0.3, 0.46, 0.42), PAL.hull, { p: [0, 0.88, -1.15] });
        part(g, geo.box(0.28, 0.07, 0.05), PAL.glass, { p: [0, 0.98, -0.93], glow: true, noOutline: true });
        mirror((s) => part(g, geo.slab([[0, 0.6], [0.95, -0.2], [0.95, -0.62], [0, -0.82]], 0.07), acc, { p: [s * 0.48, -0.12, -0.85], s: [s, 1, 1] }));
        for (const z of [0.55, -0.1, -0.75].slice(0, t)) mirror((s) => turret(g, s * 0.36, 0.4, z, acc));
        const xs = t >= 3 ? [-0.42, -0.14, 0.14, 0.42] : [-0.34, 0, 0.34];
        for (const x of xs) engine(g, x, 0, -1.95, 0.24);
      } },
      ringwright: { name: 'Ringwright', role: 'Builds the Lantern Ring', build(g, t, c) {
        mirror((s) => part(g, geo.box(0.12, 0.12, 2.6), PAL.steel, { p: [s * 0.46, 0, 0] }));
        for (const z of [-1.05, -0.3, 0.45, 1.15]) part(g, geo.box(1.04, 0.08, 0.08), PAL.slate, { p: [0, 0, z] });
        part(g, geo.box(0.52, 0.42, 0.56), c, { p: [0, 0.16, -1.0] });
        part(g, geo.box(0.42, 0.07, 0.05), PAL.glass, { p: [0, 0.24, -0.71], glow: true, noOutline: true });
        mirror((s) => { part(g, geo.box(0.08, 0.62, 0.08), c, { p: [s * 0.46, 0.34, 0.95] }); part(g, geo.box(0.08, 0.08, 0.5), c, { p: [s * 0.46, 0.62, 1.15] }); });
        const seg = (y, n) => {
          const sg = grp(g, [0, y, 0.55]);
          part(sg, geo.torus(1.25, 0.11, 5, 10, Math.PI / 3.2), PAL.brass, { r: [X, 0, Math.PI / 2 - Math.PI / 6.4] , p: [0, 0, -1.2] });
          for (let k = 0; k < n; k++) { const a = Math.PI / 2 - Math.PI / 6.4 + ((k + 0.5) / n) * (Math.PI / 3.2); part(sg, geo.ico(0.1, 1), PAL.light, { p: [Math.cos(a) * 1.25, 0.12, -1.2 + Math.sin(a) * 1.25], glow: true }); }
        };
        seg(0.32, t >= 2 ? 3 : 2);
        if (t >= 3) seg(0.6, 3);
        mirror((s) => engine(g, s * 0.46, 0, -1.42, 0.18));
      } },
    };

    /* ---------- the Scourge ---------- */
    // a crystal: hexagonal shaft with a glowing tip, standing on `base` and pointing along `dir`
    function crystal(g, base, dir, len, r, attrs, colors = [PAL.scourge, PAL.scourgeGlow]) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
      const holder = grp(g, base); holder.quaternion.copy(q);
      part(holder, geo.cyl(r, r * 1.08, len, 6), colors[0], { p: [0, len / 2, 0], attrs });
      part(holder, geo.cone(r, r * 2.2, 6), colors[1], { p: [0, len + r * 1.1, 0], glow: true, attrs });
    }
    const spikes = (g, n, rad, len, r, seed, c = PAL.scourgeDark) => {
      const R = IW.rng(seed);
      for (let i = 0; i < n; i++) {
        const y = R.f(-0.8, 0.8), a = R.f(0, Math.PI * 2), q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q];
        const h = grp(g, d.map((v) => v * rad * 0.85)); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d));
        part(h, geo.cone(r, len * R.f(0.7, 1.2), 4), c, { p: [0, len * 0.45, 0] });
      }
    };
    const SCOURGE = {
      spore: { name: 'Spore', role: 'Drifts outward and seeds Blight', build(g, seed) {
        part(g, jitter(geo.ico(0.45, 1), 0.08, seed), PAL.scourge);
        spikes(g, 10, 0.45, 0.42, 0.07, seed);
        const R = IW.rng(seed + 3);
        for (let i = 0; i < 3; i++) { const a = R.f(-0.7, 0.7), b = R.f(-0.5, 0.5); part(g, geo.ico(0.07, 0), PAL.scourgeGlow, { p: [Math.sin(a) * 0.4, b * 0.4, Math.cos(a) * 0.38], glow: true, noOutline: true }); }
      } },
      raider: { name: 'Raider', role: 'Hunts at conjunctions', build(g, seed) {
        part(g, jitter(geo.ico(0.5, 1), 0.07, seed), PAL.scourge, { s: [0.72, 0.55, 1.8] });
        mirror((s) => part(g, geo.cone(0.1, 0.95, 4), PAL.scourgeDark, { p: [s * 0.24, -0.04, 1.05], r: [X, 0, s * 0.32] }));
        for (let i = 0; i < 4; i++) part(g, geo.cone(0.07, 0.42, 4), PAL.scourgeDark, { p: [0, 0.27, 0.45 - i * 0.32], r: [-0.55, 0, 0] });
        mirror((s) => { for (let i = 0; i < 3; i++) part(g, geo.box(0.04, 0.05, 0.22), PAL.scourgeGlow, { p: [s * 0.33, 0.02, 0.3 - i * 0.3], r: [0, s * 0.18, 0], glow: true, noOutline: true }); });
        const R = IW.rng(seed);
        for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.16, w = R.f(0.1, 0.25); part(g, geo.tube([[x, 0, -0.75], [x + w, 0.06, -1.25], [x - w, -0.05, -1.75], [x + w * 0.5, 0.02, -2.2]], 0.045, 10, 4), PAL.scourgeVein); }
      } },
      heart: { name: 'Heart-ship', role: 'Leads the Furnace packs', build(g, seed) {
        part(g, jitter(geo.ico(1.2, 1), 0.16, seed), PAL.scourge);
        part(g, geo.ico(0.52, 1), PAL.scourgeGlow, { p: [0, 0.05, 0.95], glow: true });
        const R = IW.rng(seed + 9);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + R.f(-0.15, 0.15), d = [Math.cos(a), R.f(-0.25, 0.25), Math.sin(a)]; crystal(g, d.map((v) => v * 1.05), d, R.f(0.5, 0.9), 0.13); }
        spikes(g, 6, 1.1, 0.7, 0.12, seed + 1);
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4, x = Math.cos(a) * 0.6, y = Math.sin(a) * 0.6; part(g, geo.tube([[x, y, -0.9], [x * 1.4, y * 1.3, -1.8], [x * 0.9, y * 1.6, -2.6], [x * 1.3, y * 2.0, -3.3]], 0.08, 12, 4), PAL.scourgeVein); }
      } },
      nest: { name: 'Nest', role: 'Spawns raiders; must be beaten, then burned', build(g, seed) {
        part(g, jitter(geo.ico(0.9, 0), 0.2, seed), PAL.scourgeRock, { s: [1.25, 0.45, 1.25] });
        const R = IW.rng(seed);
        for (let i = 0; i < 8; i++) { const a = R.f(0, Math.PI * 2), rr = R.f(0, 0.6), d = [Math.cos(a) * R.f(0.1, 0.55), 1, Math.sin(a) * R.f(0.1, 0.55)]; crystal(g, [Math.cos(a) * rr, 0.25, Math.sin(a) * rr], d, R.f(0.5, 1.6), R.f(0.12, 0.2)); }
      } },
    };

    /* ---------- building and caching ---------- */
    const cache = new Map();
    // baked geometries for one ship: K.meshes(...) for a single model, K.fleet(...) for many
    function bake(kind, opts = {}) {
      const key = [kind, opts.tier || 1, opts.color || '', opts.seed || 1].join('|');
      if (cache.has(key)) return cache.get(key);
      const b = K.model((g) => {
        if (CLASSES[kind]) CLASSES[kind].build(g, opts.tier || 1, opts.color || IW.FACTIONS[0].color);
        else SCOURGE[kind].build(g, opts.seed || 7);
      });
      cache.set(key, b);
      return b;
    }
    return { CLASSES, SCOURGE, crystal, bake, ids: Object.keys(CLASSES), scourgeIds: Object.keys(SCOURGE) };
  };
})();
