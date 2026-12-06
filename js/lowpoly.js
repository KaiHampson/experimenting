/* Low-poly 3D builders for three.js. Classic script: call LAB.makeLowpoly(THREE) once three.js is loaded.
   Every model is built from primitives (icosahedra, cones, boxes, lathes, extrusions) with vertex jitter, using
   the same palette as the 2D recipes. Materials are assigned afterwards by applyMode(): flat-shaded, toon + outline, or neon edges. */
(function () {
  'use strict';
  const LAB = window.LAB;
  LAB.makeLowpoly = function (THREE) {
    const PAL = LAB.PAL, C = LAB.col, TAU = Math.PI * 2, INK = '#1d1726';
    const hx = (k) => (k && k[0] === '#' ? k : PAL[k] || '#ff00ff');
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    /* ---------- geometry helpers ---------- */
    // Move each vertex by a hash of its position, so vertices shared by several faces move together (no cracks).
    function jitter(geo, amt, seed = 1) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const r = LAB.rng(LAB.hash(Math.round(x * 997), Math.round(y * 997), Math.round(z * 997), seed));
        p.setXYZ(i, x + (r() - 0.5) * amt, y + (r() - 0.5) * amt, z + (r() - 0.5) * amt);
      }
      geo.computeVertexNormals();
      return geo;
    }
    function taperBox(w, h, d, front = 0.7, top = 1) { // box whose +z end is narrower (and optionally lower top)
      const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = (z / d + 0.5); p.setX(i, p.getX(i) * (1 + (front - 1) * k)); if (p.getY(i) > 0) p.setY(i, p.getY(i) * (1 + (top - 1) * k)); }
      g.computeVertexNormals(); return g;
    }
    function shapeFrom(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
    function slab(pts, depth) { // extrude a 2D outline (x, z) into a thin plate lying flat (thickness along y)
      const g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth, bevelEnabled: false });
      g.translate(0, 0, -depth / 2); g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g;
    }
    function prism(pts, depth) { // extrude a 2D outline (x, y) along z, centred
      const g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth, bevelEnabled: false });
      g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g;
    }
    const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
    function part(parent, geo, c, o = {}) {
      const m = new THREE.Mesh(geo);
      Object.assign(m.userData, { c: hx(c), em: o.em || 0, metal: o.metal || 0, glass: !!o.glass, add: !!o.add, gem: !!o.gem, noOutline: !!o.noOutline });
      if (o.p) m.position.set(...o.p);
      if (o.r) m.rotation.set(...o.r);
      if (o.s != null) typeof o.s === 'number' ? m.scale.setScalar(o.s) : m.scale.set(...o.s);
      m.castShadow = !o.add; m.receiveShadow = !o.add;
      parent.add(m);
      return m;
    }
    const grp = (parent, p) => { const g = new THREE.Group(); if (p) g.position.set(...p); parent.add(g); return g; };

    /* ---------- materials / modes ---------- */
    const cache = new Map();
    let gradientMap = null;
    function toonGradient() {
      if (gradientMap) return gradientMap;
      gradientMap = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
      gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
      return gradientMap;
    }
    function material(mode, u) {
      const key = [mode, u.c, u.em, u.metal, u.glass, u.add, u.gem].join('|');
      if (cache.has(key)) return cache.get(key);
      let m;
      if (u.add) m = new THREE.MeshBasicMaterial({ color: u.c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      else if (mode === 'neon') m = new THREE.MeshBasicMaterial({ color: u.em ? C.neon(u.c) : C.mix(u.c, '#0b0820', 0.86) });
      else if (mode === 'toon') m = new THREE.MeshToonMaterial({ color: u.c, gradientMap: toonGradient(), emissive: u.em ? u.c : '#000000', emissiveIntensity: u.em * 0.8, transparent: u.glass, opacity: u.glass ? 0.85 : 1 });
      else if (u.gem) m = new THREE.MeshStandardMaterial({ color: u.c, flatShading: true, roughness: 0.12, metalness: 0.3, emissive: u.c, emissiveIntensity: 0.28, transparent: true, opacity: 0.93 });
      else m = new THREE.MeshStandardMaterial({ color: u.c, flatShading: true, roughness: u.metal ? 0.32 : u.glass ? 0.15 : 0.85, metalness: u.metal, emissive: u.em ? u.c : '#000000', emissiveIntensity: u.em, transparent: u.glass, opacity: u.glass ? 0.82 : 1 });
      if (mode === 'toon') m.flatShading = true;
      cache.set(key, m);
      return m;
    }
    const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    const edgeCache = new Map();
    function applyMode(root, mode) {
      const fx = [];
      root.traverse((o) => { if (o.userData.fx) fx.push(o); });
      fx.forEach((o) => o.parent.remove(o));
      const meshes = [];
      root.traverse((o) => { if (o.isMesh && o.userData.c) meshes.push(o); });
      for (const m of meshes) {
        const u = m.userData;
        m.material = material(mode, u);
        m.castShadow = mode !== 'neon' && !u.add;
        if (mode === 'toon' && !u.add && !u.noOutline) { // inverted hull: a slightly larger back-face copy in ink
          const geo = m.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
          const s = new THREE.Vector3(); geo.boundingBox.getSize(s);
          const th = 0.028, o = new THREE.Mesh(geo, outlineMat);
          o.scale.set(1 + th / Math.max(0.02, (s.x / 2) * Math.abs(m.scale.x)), 1 + th / Math.max(0.02, (s.y / 2) * Math.abs(m.scale.y)), 1 + th / Math.max(0.02, (s.z / 2) * Math.abs(m.scale.z)));
          const c = new THREE.Vector3(); geo.boundingBox.getCenter(c); o.position.copy(c).multiply(new THREE.Vector3(1 - o.scale.x, 1 - o.scale.y, 1 - o.scale.z));
          o.userData.fx = true; o.castShadow = false; m.add(o);
        }
        if (mode === 'neon' && !u.add) {
          const hex = C.neon(u.c);
          if (!edgeCache.has(hex)) edgeCache.set(hex, new THREE.LineBasicMaterial({ color: hex }));
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 14), edgeCache.get(hex));
          e.userData.fx = true; m.add(e);
        }
      }
    }
    const MODES = {
      flat: { name: 'Flat-shaded', bg: '#dfe8f5', ground: '#f4efe4', groundEdge: '#d8cfbf' },
      toon: { name: 'Toon + outline', bg: '#f6efe2', ground: '#ffffff', groundEdge: '#e5dccb' },
      neon: { name: 'Neon edges', bg: '#0b0820', ground: '#140f2e', groundEdge: '#ff3fb5' },
    };

    /* ---------- builders ---------- */
    const HUES = LAB.HUES;
    const B = {};
    const def = (o) => { o.params = o.params.concat([{ k: 'seed', t: 'seed' }]); B[o.id] = o; };

    def({
      id: 'critter', name: 'Critter', h: 2.1, blurb: 'Jittered icosahedron body, eyes, ears or horns, feet, belly patch and mouth. Hops and blinks.',
      params: [{ k: 'color', t: 'color', o: HUES }, { k: 'shape', t: 'enum', o: ['round', 'tall', 'wide', 'pear'] }, { k: 'eyes', t: 'int', min: 1, max: 3, d: 2 }, { k: 'ears', t: 'enum', o: ['none', 'cone', 'round', 'bunny', 'horns', 'antenna'] }, { k: 'mouth', t: 'enum', o: ['smile', 'open', 'teeth', 'none'] }, { k: 'belly', t: 'bool' }, { k: 'spots', t: 'bool' }],
      build(P) {
        const g = new THREE.Group(), body = grp(g), c = hx(P.color), light = C.shift(c, 0.2), dark = C.shift(c, -0.2);
        const S = { round: [1, 0.92, 1], tall: [0.84, 1.16, 0.84], wide: [1.18, 0.8, 1.04], pear: [0.95, 1.02, 0.95] }[P.shape];
        const bg = jitter(ico(1, 1), 0.08, P.seed);
        if (P.shape === 'pear') { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i) * 0.22; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } bg.computeVertexNormals(); }
        part(body, bg, c, { s: S });
        const surf = (ux, uy) => [ux * S[0], uy * S[1], S[2] * Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy))];
        if (P.belly) part(body, jitter(ico(0.62, 1), 0.05, P.seed + 1), light, { p: [0, -0.24 * S[1], 0.52 * S[2]], s: [S[0], S[1] * 0.85, 0.6], noOutline: true });
        if (P.spots) { const r = LAB.rng(P.seed + 5); for (let i = 0; i < 4; i++) { const a = r.f(0.6, 2.5) + Math.PI, y = r.f(-0.2, 0.5), q = Math.sqrt(1 - y * y); part(body, ico(r.f(0.12, 0.2), 0), dark, { p: [Math.cos(a) * q * S[0] * 0.93, y * S[1], Math.sin(a) * q * S[2] * 0.93], s: [1, 1, 0.5], noOutline: true }); } }
        const eyes = grp(body), n = P.eyes, es = n === 1 ? 0.34 : n === 2 ? 0.24 : 0.19;
        const xs = n === 1 ? [0] : n === 2 ? [-0.34, 0.34] : [-0.44, 0, 0.44];
        xs.forEach((ux, i) => {
          const uy = 0.26 + (n === 3 && i === 1 ? 0.2 : 0), [x, y, z] = surf(ux, uy);
          part(eyes, ico(es, 1), '#ffffff', { p: [x, y, z - es * 0.32] });
          part(eyes, ico(es * 0.52, 1), INK, { p: [x, y, z + es * 0.42], noOutline: true });
          part(eyes, ico(es * 0.17, 0), '#ffffff', { p: [x + es * 0.16, y + es * 0.18, z + es * 0.86], em: 0.6, noOutline: true });
        });
        const [mx, my, mz] = surf(0, -0.12);
        if (P.mouth === 'smile' || P.mouth === 'teeth') part(body, new THREE.TorusGeometry(0.14, 0.04, 4, 8, Math.PI), INK, { p: [mx, my + 0.04, mz - 0.03], r: [0, 0, Math.PI], noOutline: true });
        if (P.mouth === 'teeth') { part(body, new THREE.BoxGeometry(0.07, 0.07, 0.05), '#ffffff', { p: [mx - 0.05, my - 0.06, mz - 0.01], noOutline: true }); part(body, new THREE.BoxGeometry(0.07, 0.07, 0.05), '#ffffff', { p: [mx + 0.05, my - 0.06, mz - 0.01], noOutline: true }); }
        if (P.mouth === 'open') part(body, ico(0.13, 1), '#5a1830', { p: [mx, my - 0.02, mz - 0.05], s: [1.1, 0.8, 0.5], noOutline: true });
        const ear = (fn) => [-1, 1].forEach(fn);
        if (P.ears === 'cone') ear((s) => part(body, jitter(new THREE.ConeGeometry(0.22, 0.52, 5), 0.03, P.seed), c, { p: [s * 0.46 * S[0], 0.86 * S[1], 0], r: [0, 0, -s * 0.38] }));
        if (P.ears === 'round') ear((s) => { part(body, ico(0.24, 1), c, { p: [s * 0.6 * S[0], 0.72 * S[1], -0.05], s: [1, 1, 0.55] }); part(body, ico(0.13, 1), light, { p: [s * 0.62 * S[0], 0.74 * S[1], 0.06], s: [1, 1, 0.4], noOutline: true }); });
        if (P.ears === 'bunny') ear((s) => part(body, jitter(new THREE.CapsuleGeometry(0.12, 0.62, 2, 6), 0.02, P.seed), c, { p: [s * 0.3 * S[0], 1.2 * S[1], -0.05], r: [0.15, 0, -s * 0.22], s: [1, 1, 0.6] }));
        if (P.ears === 'horns') ear((s) => part(body, new THREE.ConeGeometry(0.12, 0.46, 6), '#f3e6c8', { p: [s * 0.42 * S[0], 0.88 * S[1], 0.08], r: [0, 0, -s * 0.5] }));
        if (P.ears === 'antenna') { part(body, new THREE.CylinderGeometry(0.025, 0.025, 0.46, 5), INK, { p: [0, S[1] + 0.18, 0], noOutline: true }); part(body, ico(0.1, 1), 'yellow', { p: [0, S[1] + 0.44, 0], em: 0.7 }); }
        ear((s) => part(g, jitter(ico(0.26, 1), 0.04, P.seed + s), dark, { p: [s * 0.42 * S[0], 0.09, 0.18], s: [1, 0.55, 1.3] }));
        ear((s) => part(body, ico(0.17, 1), c, { p: [s * 0.98 * S[0], -0.12 * S[1], 0.12], s: [0.6, 1, 0.65] }));
        const ph = (P.seed % 100) / 15;
        return { g, update(t) { const b = Math.abs(Math.sin(t * 2.6 + ph)), q = 1 - b; body.position.y = S[1] + b * 0.2; body.scale.set(1 + q * 0.06, 1 - q * 0.08, 1 + q * 0.06); eyes.scale.y = (t + ph) % 3.4 < 0.12 ? 0.12 : 1; } };
      },
    });

    def({
      id: 'tree', name: 'Tree', h: 2.4, blurb: 'Round (stacked chunky icosahedra), pine (stacked 7-sided cones), palm (curved segmented trunk) or cactus. Sways.',
      params: [{ k: 'type', t: 'enum', o: ['round', 'pine', 'palm', 'cactus'] }, { k: 'leaves', t: 'color', o: ['leaf', 'green', 'moss', 'teal', 'lime', 'orange', 'pink'] }, { k: 'height', t: 'num', min: 0.8, max: 1.3, d: 1 }],
      tweak(P) { if (P.type === 'cactus') P.leaves = 'green'; if (P.type !== 'round' && (P.leaves === 'orange' || P.leaves === 'pink' || P.leaves === 'lime')) P.leaves = P.type === 'pine' ? 'green' : 'leaf'; },
      build(P) {
        const g = new THREE.Group(), r = LAB.rng(P.seed), lc = hx(P.leaves), h = P.height, bark = PAL.bark;
        if (P.type === 'round') {
          part(g, jitter(new THREE.CylinderGeometry(0.1, 0.17, h, 6), 0.03, P.seed), bark, { p: [0, h / 2, 0] });
          const blobs = [[0, h + 0.42, 0, 0.66], [-0.4, h + 0.12, 0.15, 0.46], [0.42, h + 0.18, -0.1, 0.48], [0.05, h + 0.1, 0.42, 0.4]];
          for (const [x, y, z, s] of blobs.slice(0, r.i(3, 4))) part(g, jitter(ico(s, 0), 0.14, P.seed + x * 9), C.shift(lc, r.f(-0.07, 0.05)), { p: [x, y, z], r: [r.f(0, 3), r.f(0, 3), 0] });
          if (P.leaves === 'red' || r.chance(0.4)) for (let i = 0; i < 4; i++) { const a = r.f(0, TAU); part(g, ico(0.07, 0), 'red', { p: [Math.cos(a) * 0.55, h + 0.2 + r.f(0, 0.4), Math.sin(a) * 0.55], noOutline: true }); }
        } else if (P.type === 'pine') {
          part(g, new THREE.CylinderGeometry(0.1, 0.14, h * 0.5, 6), bark, { p: [0, h * 0.25, 0] });
          for (let k = 0; k < 3; k++) part(g, jitter(new THREE.ConeGeometry(0.78 - k * 0.19, 0.85, 7), 0.06, P.seed + k), C.shift(lc, -0.05 + k * 0.04), { p: [0, h * 0.42 + 0.4 + k * 0.46, 0], r: [0, r.f(0, 3), 0] });
        } else if (P.type === 'palm') {
          let x = 0, y = 0; const bend = r.f(0.18, 0.35) * r.sign();
          for (let k = 0; k < 6; k++) { const a = bend * (k / 6), len = 0.3 * h; part(g, new THREE.CylinderGeometry(0.075, 0.095, len, 6), C.shift(bark, k % 2 ? 0.06 : 0), { p: [x + Math.sin(a) * len / 2, y + Math.cos(a) * len / 2, 0], r: [0, 0, -a] }); x += Math.sin(a) * len; y += Math.cos(a) * len; }
          const top = grp(g, [x, y, 0]);
          for (let i = 0; i < 7; i++) { const f = grp(top); f.rotation.y = (i / 7) * TAU + r.f(0, 0.4); part(f, new THREE.ConeGeometry(0.17, 1.15, 4), C.shift(lc, r.f(-0.06, 0.04)), { p: [0.5, -0.12, 0], r: [0, 0, -Math.PI / 2 - 0.45], s: [1, 1, 0.28] }); }
          for (let i = 0; i < 3; i++) part(top, ico(0.09, 0), 'brown', { p: [Math.cos(i * 2.1) * 0.12, -0.12, Math.sin(i * 2.1) * 0.12] });
        } else {
          const ch = 1.25 * h;
          part(g, jitter(new THREE.CylinderGeometry(0.22, 0.25, ch, 8), 0.02, P.seed), lc, { p: [0, ch / 2, 0] });
          part(g, new THREE.SphereGeometry(0.22, 8, 4, 0, TAU, 0, Math.PI / 2), lc, { p: [0, ch, 0] });
          [[-1, 0.45, 0.4], [1, 0.62, 0.32]].slice(0, r.i(1, 2)).forEach(([s, y, l]) => { part(g, new THREE.CylinderGeometry(0.11, 0.11, 0.3, 7), lc, { p: [s * 0.32, ch * y, 0], r: [0, 0, Math.PI / 2] }); part(g, new THREE.CylinderGeometry(0.11, 0.11, l, 7), lc, { p: [s * 0.45, ch * y + l / 2, 0] }); part(g, new THREE.SphereGeometry(0.11, 7, 3, 0, TAU, 0, Math.PI / 2), lc, { p: [s * 0.45, ch * y + l, 0] }); });
          if (r.chance(0.6)) part(g, ico(0.1, 0), 'pink', { p: [0, ch + 0.2, 0], em: 0.2 });
        }
        const ph = r.f(0, 6);
        return { g, update(t) { g.rotation.z = Math.sin(t * 1.3 + ph) * 0.035; g.rotation.x = Math.sin(t * 0.9 + ph) * 0.02; } };
      },
    });

    def({
      id: 'rock', name: 'Rock & crystal', h: 1.6, blurb: 'Jittered dodecahedra (boulder, pile, slabs) and glowing hexagonal crystal clusters.',
      params: [{ k: 'kind', t: 'enum', o: ['boulder', 'pile', 'slab', 'crystal'] }, { k: 'stone', t: 'color', o: ['stone', 'slate', 'tan', 'brown'] }, { k: 'gem', t: 'color', o: ['purple', 'teal', 'pink', 'sky', 'lime'] }, { k: 'moss', t: 'bool' }],
      build(P) {
        const g = new THREE.Group(), r = LAB.rng(P.seed), sc = hx(P.stone);
        const rock = (s, p, j = 0.22) => part(g, jitter(new THREE.DodecahedronGeometry(s, 0), j * s, P.seed + p[0] * 13), C.shift(sc, r.f(-0.06, 0.06)), { p, s: [r.f(1, 1.3), r.f(0.65, 0.85), 1], r: [0, r.f(0, 3), 0] });
        if (P.kind === 'boulder') { rock(0.72, [0, 0.46, 0]); if (P.moss) part(g, jitter(new THREE.DodecahedronGeometry(0.42, 0), 0.08, P.seed), 'moss', { p: [0.05, 0.9, 0], s: [1.3, 0.35, 1.1] }); }
        if (P.kind === 'pile') { rock(0.5, [-0.35, 0.33, 0]); rock(0.42, [0.42, 0.28, 0.1]); rock(0.34, [0.02, 0.62, -0.05]); rock(0.22, [0.2, 0.15, 0.55]); }
        if (P.kind === 'slab') { part(g, jitter(new THREE.BoxGeometry(1.5, 0.36, 0.95), 0.12, P.seed), sc, { p: [0, 0.18, 0] }); part(g, jitter(new THREE.BoxGeometry(1.0, 0.3, 0.7), 0.12, P.seed + 1), C.shift(sc, 0.06), { p: [0.15, 0.5, 0], r: [0, 0.4, 0.12] }); if (P.moss) part(g, jitter(new THREE.BoxGeometry(0.6, 0.08, 0.5), 0.05, P.seed), 'moss', { p: [0.2, 0.68, 0], r: [0, 0.4, 0.12] }); }
        if (P.kind === 'crystal') {
          rock(0.5, [0, 0.25, 0]);
          const gc = hx(P.gem), n = r.i(3, 5);
          for (let i = 0; i < n; i++) {
            const cg = grp(g, [r.f(-0.25, 0.25), 0.35, r.f(-0.2, 0.2)]), L = i === 0 ? 1.0 : r.f(0.45, 0.8), w = i === 0 ? 0.17 : r.f(0.09, 0.14);
            cg.rotation.set(r.f(-0.5, 0.5), r.f(0, 3), i === 0 ? r.f(-0.1, 0.1) : r.f(-0.7, 0.7));
            part(cg, new THREE.CylinderGeometry(w, w, L, 6), gc, { p: [0, L / 2, 0], gem: true });
            part(cg, new THREE.CylinderGeometry(0, w, w * 1.8, 6), C.shift(gc, 0.12), { p: [0, L + w * 0.9, 0], gem: true });
          }
        }
        return { g, update() {} };
      },
    });

    def({
      id: 'kart', name: 'Party kart', h: 1.5, blurb: 'Tapered chassis, 8-sided wheels with hubs, helmeted driver, spoiler, exhausts. Wheels spin and the body jitters.',
      params: [{ k: 'body', t: 'color', o: HUES }, { k: 'driver', t: 'color', o: HUES }, { k: 'spoiler', t: 'bool' }, { k: 'wheels', t: 'enum', o: ['small', 'chunky'] }],
      build(P) {
        const g = new THREE.Group(), ch = grp(g), c = hx(P.body), drv = hx(P.driver);
        part(ch, taperBox(1.0, 0.28, 1.7, 0.66, 0.8), c, { p: [0, 0.36, 0] });
        part(ch, taperBox(0.62, 0.2, 0.5, 0.5, 0.7), C.shift(c, 0.12), { p: [0, 0.34, 1.0] });
        part(ch, new THREE.BoxGeometry(1.15, 0.12, 0.14), 'slate', { p: [0, 0.24, 1.25] });
        [-1, 1].forEach((s) => part(ch, new THREE.BoxGeometry(0.22, 0.2, 0.8), C.shift(c, -0.15), { p: [s * 0.56, 0.32, -0.1] }));
        part(ch, new THREE.BoxGeometry(0.52, 0.48, 0.12), 'dark', { p: [0, 0.66, -0.5], r: [-0.15, 0, 0] });
        part(ch, new THREE.TorusGeometry(0.15, 0.035, 4, 10), INK, { p: [0, 0.74, 0.28], r: [-0.9, 0, 0], noOutline: true });
        part(ch, ico(0.25, 1), drv, { p: [0, 0.68, -0.22], s: [1, 1.05, 0.9] });
        part(ch, ico(0.25, 1), C.shift(drv, 0.1), { p: [0, 1.08, -0.18] });
        part(ch, new THREE.BoxGeometry(0.32, 0.11, 0.12), '#2c3e66', { p: [0, 1.1, 0.03], glass: true });
        part(ch, new THREE.BoxGeometry(0.06, 0.06, 0.32), 'white', { p: [0, 1.3, -0.15], noOutline: true });
        if (P.spoiler) { part(ch, new THREE.BoxGeometry(1.15, 0.06, 0.32), C.shift(c, -0.08), { p: [0, 0.98, -0.88], r: [0.12, 0, 0] }); [-1, 1].forEach((s) => part(ch, new THREE.BoxGeometry(0.06, 0.36, 0.06), 'slate', { p: [s * 0.32, 0.76, -0.85] })); }
        [-1, 1].forEach((s) => part(ch, new THREE.CylinderGeometry(0.06, 0.07, 0.24, 6), 'silver', { p: [s * 0.22, 0.42, -0.92], r: [Math.PI / 2, 0, 0], metal: 0.6 }));
        const wheels = [], R = P.wheels === 'chunky' ? 0.31 : 0.25;
        for (const [x, z, k] of [[-0.62, 0.62, 0.9], [0.62, 0.62, 0.9], [-0.64, -0.6, 1.08], [0.64, -0.6, 1.08]]) {
          const w = grp(g, [x, R * k, z]), rr = R * k;
          part(w, new THREE.CylinderGeometry(rr, rr, 0.24, 8), '#2a2633', { r: [0, 0, Math.PI / 2] });
          part(w, new THREE.CylinderGeometry(rr * 0.45, rr * 0.45, 0.26, 6), 'silver', { r: [0, 0, Math.PI / 2], metal: 0.5, noOutline: true });
          wheels.push(w);
        }
        return { g, update(t) { for (const w of wheels) w.rotation.x = t * 9; ch.position.y = Math.abs(Math.sin(t * 17)) * 0.015; ch.rotation.z = Math.sin(t * 2) * 0.02; } };
      },
    });

    def({
      id: 'ship', name: 'Spaceship', h: 1.5, hover: 0.65, blurb: 'Hexagonal hull and nose cone, extruded wings (delta, swept or X), glass canopy, 1–3 engines with additive flickering flames. Banks as it flies.',
      params: [{ k: 'color', t: 'color', o: HUES }, { k: 'wings', t: 'enum', o: ['delta', 'swept', 'x'] }, { k: 'engines', t: 'int', min: 1, max: 3, d: 2 }, { k: 'fin', t: 'bool' }],
      build(P) {
        const g = new THREE.Group(), c = hx(P.color), acc = C.shift(c, -0.18);
        part(g, new THREE.CylinderGeometry(0.22, 0.3, 1.4, 6), c, { r: [Math.PI / 2, 0, 0] });
        part(g, new THREE.ConeGeometry(0.22, 0.75, 6), C.shift(c, 0.1), { p: [0, 0, 1.07], r: [Math.PI / 2, 0, 0] });
        part(g, ico(0.2, 1), '#7fd8ff', { p: [0, 0.17, 0.42], s: [1, 0.85, 1.9], glass: true, em: 0.25 });
        const W = { delta: [[0, 0.45], [1.25, -0.5], [1.12, -0.64], [0, -0.6]], swept: [[0, 0.25], [1.2, -0.6], [1.2, -0.8], [0, -0.45]], x: [[0, 0.2], [1.0, -0.3], [1.0, -0.45], [0, -0.4]] }[P.wings];
        const wing = (s, roll) => { const wg = grp(g); wg.rotation.z = roll; part(wg, slab(W.map(([x, z]) => [x, z]), 0.07), acc, { p: [s * 0.18, 0, -0.1], s: [s, 1, 1] }); part(wg, new THREE.BoxGeometry(0.07, 0.07, 0.5), 'slate', { p: [s * (0.18 + W[1][0] * 0.95), 0, -0.25], noOutline: true }); };
        if (P.wings === 'x') { for (const s of [-1, 1]) for (const v of [-1, 1]) wing(s, s * v * 0.32); } else { wing(-1, 0); wing(1, 0); }
        if (P.fin) part(g, prism([[0, 0], [0.45, 0], [0.05, 0.42]], 0.06), acc, { p: [0, 0.18, -0.5], r: [0, -Math.PI / 2, 0] });
        const n = P.engines, xs = n === 1 ? [0] : n === 2 ? [-0.3, 0.3] : [-0.36, 0, 0.36], flames = [];
        for (const x of xs) {
          part(g, new THREE.CylinderGeometry(0.12, 0.15, 0.42, 8), 'steel', { p: [x, 0, -0.78], r: [Math.PI / 2, 0, 0], metal: 0.4 });
          part(g, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8), 'fire2', { p: [x, 0, -1.0], r: [Math.PI / 2, 0, 0], em: 1, noOutline: true });
          const f = part(g, new THREE.ConeGeometry(0.1, 0.55, 7), '#ffb43e', { p: [x, 0, -1.28], r: [-Math.PI / 2, 0, 0], add: true });
          const f2 = part(g, new THREE.ConeGeometry(0.05, 0.32, 6), '#fff4c8', { p: [x, 0, -1.16], r: [-Math.PI / 2, 0, 0], add: true });
          flames.push(f, f2);
        }
        const r = LAB.rng(P.seed);
        return { g, update(t) { g.rotation.z = Math.sin(t * 1.2) * 0.28; g.position.y = Math.sin(t * 2) * 0.06; for (const f of flames) { const k = 0.75 + r() * 0.5; f.scale.set(1, k, 1); } } };
      },
    });

    def({
      id: 'house', name: 'House', h: 2.4, blurb: 'Box walls, extruded gable, hip or flat roof, framed windows that glow in neon, door and a chimney puffing low-poly smoke.',
      params: [{ k: 'wall', t: 'color', o: ['cream', 'sky', 'pink', 'tan', 'lime', 'white'] }, { k: 'roof', t: 'color', o: ['red', 'blue', 'brown', 'teal', 'purple', 'slate'] }, { k: 'floors', t: 'int', min: 1, max: 2, d: 1 }, { k: 'roofType', t: 'enum', o: ['gable', 'hip', 'flat'] }, { k: 'chimney', t: 'bool' }],
      build(P) {
        const g = new THREE.Group(), wc = C.mix(hx(P.wall), '#ffffff', P.wall === 'white' ? 0 : 0.35), rc = hx(P.roof), r = LAB.rng(P.seed);
        const w = 1.3, d = 1.0, h = 0.72 * P.floors;
        part(g, new THREE.BoxGeometry(w + 0.08, 0.1, d + 0.08), 'stone', { p: [0, 0.05, 0] });
        part(g, new THREE.BoxGeometry(w, h, d), wc, { p: [0, 0.1 + h / 2, 0] });
        const top = 0.1 + h;
        if (P.roofType === 'gable') part(g, prism([[-w / 2 - 0.12, 0], [w / 2 + 0.12, 0], [0, 0.62]], d + 0.22), rc, { p: [0, top, 0] });
        if (P.roofType === 'hip') { const R = (w + 0.22) / Math.SQRT2; part(g, new THREE.ConeGeometry(R, 0.62, 4), rc, { p: [0, top + 0.31, 0], r: [0, Math.PI / 4, 0], s: [1, 1, (d + 0.22) / (w + 0.22)] }); }
        if (P.roofType === 'flat') { part(g, new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), rc, { p: [0, top + 0.06, 0] }); part(g, new THREE.BoxGeometry(0.4, 0.22, 0.3), 'grey', { p: [0.25, top + 0.23, -0.1] }); }
        const dx = r.pick([-0.3, 0, 0.3]);
        part(g, new THREE.BoxGeometry(0.28, 0.46, 0.05), 'brown', { p: [dx, 0.33, d / 2 + 0.02] });
        part(g, ico(0.025, 0), 'gold', { p: [dx + 0.08, 0.32, d / 2 + 0.06], metal: 0.6, noOutline: true });
        const win = (x, y, z, ry) => { const wg = grp(g, [x, y, z]); wg.rotation.y = ry; part(wg, new THREE.BoxGeometry(0.32, 0.32, 0.04), 'white', {}); part(wg, new THREE.BoxGeometry(0.24, 0.24, 0.05), '#ffd66b', { em: 0.35, noOutline: true }); part(wg, new THREE.BoxGeometry(0.24, 0.03, 0.06), 'white', { noOutline: true }); };
        for (let f = 0; f < P.floors; f++) { const y = 0.1 + 0.72 * f + 0.44; for (const x of [-0.38, 0.38]) if (f > 0 || Math.abs(x - dx) > 0.3) win(x, y, d / 2 + 0.01, 0); win(w / 2 + 0.01, y, 0, Math.PI / 2); win(-w / 2 - 0.01, y, 0, -Math.PI / 2); }
        const puffs = [];
        if (P.chimney && P.roofType !== 'flat') {
          part(g, new THREE.BoxGeometry(0.18, 0.5, 0.18), 'red', { p: [w * 0.27, top + 0.32, -0.15] });
          for (let i = 0; i < 4; i++) puffs.push(part(g, ico(0.09, 0), '#e8e4f0', { p: [w * 0.27, top + 0.65, -0.15], noOutline: true }));
        }
        return { g, update(t) { puffs.forEach((p, i) => { const k = (t * 0.45 + i / puffs.length) % 1; p.position.set(w * 0.27 + Math.sin(k * 4 + i) * 0.08 + k * 0.25, top + 0.62 + k * 0.9, -0.15); p.scale.setScalar(0.6 + k * 1.6 * (1 - k * 0.5)); p.visible = k < 0.92; }); } };
      },
    });

    def({
      id: 'coin', name: 'Coin', h: 1.6, hover: 0.75, blurb: '14-sided cylinder with a torus rim and an extruded emblem on both faces. Metallic material; spins and bobs.',
      params: [{ k: 'metal', t: 'enum', o: ['gold', 'silver', 'bronze'] }, { k: 'emblem', t: 'enum', o: ['star', 'heart', 'diamond', 'none'] }],
      build(P) {
        const g = new THREE.Group(), spin = grp(g), mc = hx(P.metal);
        part(spin, new THREE.CylinderGeometry(0.55, 0.55, 0.12, 14), mc, { r: [Math.PI / 2, 0, 0], metal: 0.65 });
        part(spin, new THREE.TorusGeometry(0.55, 0.055, 4, 14), C.shift(mc, -0.1), { metal: 0.65 });
        const E = { star: LAB.geo.star(0, 0, 0.34, 0.15, 5), heart: Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return [0.021 * 16 * Math.sin(a) ** 3, 0.021 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.02]; }), diamond: [[0, 0.32], [0.24, 0], [0, -0.32], [-0.24, 0]] }[P.emblem];
        if (E) for (const s of [-1, 1]) part(spin, prism(E.map(([x, y]) => [x, P.emblem === 'star' ? -y : y]), 0.05), C.shift(mc, 0.12), { p: [0, 0, s * 0.07], metal: 0.65, noOutline: true });
        return { g, update(t) { spin.rotation.y = t * 2.4; spin.position.y = Math.sin(t * 2.2) * 0.08; } };
      },
    });

    def({
      id: 'gem', name: 'Gem', h: 1.5, hover: 0.75, blurb: 'Lathe-turned facets: brilliant (8 sides), step cut (4) or drop (7), with a glassy emissive material and an orbiting sparkle.',
      params: [{ k: 'color', t: 'color', o: ['red', 'sky', 'green', 'purple', 'pink', 'yellow', 'teal'] }, { k: 'cut', t: 'enum', o: ['brilliant', 'step', 'drop'] }],
      build(P) {
        const g = new THREE.Group(), spin = grp(g), gc = hx(P.color);
        const prof = { brilliant: [[0.001, -0.6], [0.55, 0.04], [0.38, 0.28], [0.001, 0.28]], step: [[0.001, -0.45], [0.52, 0], [0.52, 0.12], [0.33, 0.3], [0.001, 0.3]], drop: [[0.001, -0.55], [0.42, 0], [0.38, 0.25], [0.2, 0.45], [0.001, 0.52]] }[P.cut];
        const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), { brilliant: 8, step: 4, drop: 7 }[P.cut]);
        part(spin, geo, gc, { gem: true, r: [0, P.cut === 'step' ? Math.PI / 4 : 0, 0] });
        const sp = part(g, new THREE.OctahedronGeometry(0.06, 0), '#ffffff', { em: 1, noOutline: true });
        return { g, update(t) { spin.rotation.y = t * 1.3; spin.position.y = Math.sin(t * 2) * 0.07; const a = t * 2.4; sp.position.set(Math.cos(a) * 0.7, 0.25 + Math.sin(t * 3) * 0.2, Math.sin(a) * 0.7); sp.rotation.y = t * 4; } };
      },
    });

    def({
      id: 'crate', name: 'Crate', h: 1.7, blurb: 'Wooden crate (edge frame + diagonal braces), riveted metal crate, mystery box (3D “?” built from a torus arc), explosive barrel, gift box with bow.',
      params: [{ k: 'kind', t: 'enum', o: ['wood', 'metal', 'mystery', 'barrel', 'gift'] }, { k: 'color', t: 'color', o: HUES }],
      build(P) {
        const g = new THREE.Group(), box = grp(g, [0, 0.5, 0]), c = hx(P.color);
        const frame = (col, t = 0.12) => { for (const [ax, sx, sy, sz] of [[0, 1.02, t, t], [1, t, 1.02, t], [2, t, t, 1.02]]) for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = ax === 0 ? [0, a * 0.47, b * 0.47] : ax === 1 ? [a * 0.47, 0, b * 0.47] : [a * 0.47, b * 0.47, 0]; part(box, new THREE.BoxGeometry(sx, sy, sz), col, { p }); } };
        if (P.kind === 'wood') {
          part(box, new THREE.BoxGeometry(0.94, 0.94, 0.94), 'tan', {}); frame('brown');
          for (const [ry, off] of [[0, [0, 0, 0.48]], [0, [0, 0, -0.48]], [Math.PI / 2, [0.48, 0, 0]], [Math.PI / 2, [-0.48, 0, 0]]]) { const b = grp(box, off); b.rotation.y = ry; part(b, new THREE.BoxGeometry(1.15, 0.11, 0.05), 'brown', { r: [0, 0, Math.PI / 4] }); }
        }
        if (P.kind === 'metal') {
          part(box, new THREE.BoxGeometry(0.94, 0.94, 0.94), 'steel', { metal: 0.45 }); frame('slate', 0.1);
          for (const [x, y, z] of [[1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]) for (const f of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) { const p = f[2] ? [x * 0.32, y * 0.32, f[2] * 0.49] : [f[0] * 0.49, y * 0.32, x * 0.32]; part(box, ico(0.035, 0), 'silver', { p, metal: 0.7, noOutline: true }); }
          part(box, new THREE.BoxGeometry(0.5, 0.14, 0.03), c, { p: [0, 0, 0.495], em: 0.4, noOutline: true });
        }
        if (P.kind === 'mystery') {
          part(box, new THREE.BoxGeometry(0.96, 0.96, 0.96), 'yellow', {}); frame('orange', 0.09);
          const q = (ry) => { const qg = grp(box); qg.rotation.y = ry; const s = grp(qg, [0, 0.06, 0.5]); part(s, new THREE.TorusGeometry(0.15, 0.05, 4, 10, Math.PI * 1.35), 'white', { p: [0, 0.12, 0], r: [0, 0, -Math.PI * 0.35], noOutline: true }); part(s, new THREE.BoxGeometry(0.09, 0.14, 0.06), 'white', { p: [0, -0.08, 0], noOutline: true }); part(s, new THREE.BoxGeometry(0.09, 0.09, 0.06), 'white', { p: [0, -0.26, 0], noOutline: true }); };
          for (let i = 0; i < 4; i++) q((i * Math.PI) / 2);
        }
        if (P.kind === 'barrel') {
          part(box, new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10), 'red', {});
          for (const y of [-0.34, 0.34]) part(box, new THREE.CylinderGeometry(0.44, 0.44, 0.08, 10), 'dark', { p: [0, y, 0], noOutline: true });
          part(box, new THREE.CylinderGeometry(0.43, 0.43, 0.26, 10), 'yellow', { noOutline: true });
          part(box, prism([[0, 0.13], [0.11, -0.08], [-0.11, -0.08]], 0.03), INK, { p: [0, 0, 0.44], noOutline: true });
        }
        if (P.kind === 'gift') {
          part(box, new THREE.BoxGeometry(0.92, 0.82, 0.92), c, { p: [0, -0.05, 0] });
          part(box, new THREE.BoxGeometry(1.0, 0.18, 1.0), C.shift(c, -0.08), { p: [0, 0.4, 0] });
          const rib = C.mix(hx(c === PAL.yellow ? 'pink' : 'yellow'), '#ffffff', 0.1);
          part(box, new THREE.BoxGeometry(0.18, 1.02, 1.03), rib, { noOutline: true }); part(box, new THREE.BoxGeometry(1.03, 1.02, 0.18), rib, { noOutline: true });
          for (const s of [-1, 1]) part(box, new THREE.TorusGeometry(0.16, 0.05, 4, 8), rib, { p: [s * 0.14, 0.62, 0], r: [0, s * 0.5, s * 0.6] });
        }
        const ph = (P.seed % 50) / 8, bob = P.kind === 'mystery';
        return { g, update(t) { if (bob) { box.position.y = 0.6 + Math.sin(t * 2 + ph) * 0.08; box.rotation.y = t * 0.8; } } };
      },
    });

    /* ---------- variants ---------- */
    function randomParams(id, seed) {
      const R = B[id], r = LAB.rng(seed), P = {};
      for (const p of R.params) {
        if (p.t === 'seed') P.seed = 1 + Math.floor(r() * 99999);
        else if (p.t === 'enum' || p.t === 'color') P[p.k] = r.pick(p.o);
        else if (p.t === 'int') P[p.k] = r.i(p.min, p.max);
        else if (p.t === 'num') P[p.k] = +r.f(p.min, p.max).toFixed(2);
        else if (p.t === 'bool') P[p.k] = r.chance(0.5);
      }
      if (R.tweak) R.tweak(P, r);
      return P;
    }
    // first variants walk through the main enum so a lineup shows the range
    function variant(id, i, salt = 0) {
      const R = B[id], P = randomParams(id, LAB.hash(id, i, salt)), e = R.params.find((p) => p.t === 'enum');
      if (e && !salt) P[e.k] = e.o[i % e.o.length];
      if (R.tweak) R.tweak(P, LAB.rng(i));
      return P;
    }
    function build(id, P, mode = 'flat') { const o = B[id].build(P); o.g.userData.recipe = id; o.g.userData.params = P; applyMode(o.g, mode); return o; }

    return { builders: B, ids: Object.keys(B), MODES, build, variant, randomParams, applyMode, jitter, part, grp, taperBox, prism, slab };
  };
})();
