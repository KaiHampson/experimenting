/* board.js: Watershed's pieces on the Inked map. Each player's ground tinted and ringed in their colour, thin dashed
   lines where one town's ground meets another's, ink lines between regions, towns (outposts, towns, cities, homes,
   walls) and buildings (mills, quarries, monuments) as low-poly models, and the previews a card shows while you choose
   where to play it: the ground it would win, the reach of a shape card, the towns it can go on.
   Classic script: WATERSHED_BOARD(ctx, ink). */
(function () {
  'use strict';
  window.WATERSHED_BOARD = function (ctx, ink) {
    const { THREE, S, LAND, V } = ctx, K = S.K;
    const group = new THREE.Group(); S.scene.add(group);
    const C = (c) => new THREE.Color(c);
    const mat = {
      town: V.basic('#1b1424', { transparent: true, opacity: 0.4, depthWrite: false, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }),
      region: V.basic('#1b1424', { polygonOffsetFactor: -5, polygonOffsetUnits: -10 }),
      ink: V.basic(K.PAL.ink, { polygonOffsetFactor: -6, polygonOffsetUnits: -12 }),
      ok: V.basic('#ffffff', { transparent: true, opacity: 0.9, depthTest: false }),
      okInk: V.basic(K.PAL.ink, { transparent: true, opacity: 0.55, depthTest: false }),
      hot: V.basic('#ffffff', { depthTest: false }),
      hotInk: V.basic(K.PAL.ink, { depthTest: false }),
      bad: V.basic('#ff3f5e', { depthTest: false }),
    };
    const own = {};
    const ownMat = (c) => own[c] || (own[c] = V.basic(c, { polygonOffsetFactor: -7, polygonOffsetUnits: -14 }));

    /* ---------- models ---------- */
    const models = {};
    const WALLS = '#e3dccd', DOOR = '#3a2a20', STONE = '#a49b93';
    function house(r, x, z, w, h, d, color, rot = 0) {
      const P = K.part, g = K.geo;
      P(r, g.box(w, h, d), WALLS, { p: [x, h / 2, z], r: [0, rot, 0] });
      P(r, g.cone(Math.max(w, d) * 0.78, h * 0.8, 4), color, { p: [x, h + h * 0.4, z], r: [0, rot + Math.PI / 4, 0] });
    }
    function flag(r, x, z, h, color, big) {
      const P = K.part, g = K.geo, s = big ? 1.5 : 1;
      P(r, g.cyl(0.04, 0.04, h, 4), DOOR, { p: [x, h / 2, z] });
      P(r, g.slab([[0, 0], [0.7 * s, 0.2 * s], [0, 0.4 * s]], 0.05), color, { p: [x + 0.03, h - 0.42 * s, z], r: [Math.PI / 2, 0, 0] });
    }
    function wallRing(r, rad, n) {
      const P = K.part, g = K.geo;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, a2 = ((k + 0.5) / n) * Math.PI * 2, seg = 2 * rad * Math.sin(Math.PI / n);
        P(r, g.box(seg * 0.82, 0.55, 0.22), STONE, { p: [Math.cos(a2) * rad, 0.27, Math.sin(a2) * rad], r: [0, -a2 + Math.PI / 2, 0] });
        P(r, g.cyl(0.2, 0.24, 0.85, 6), '#8f877f', { p: [Math.cos(a) * rad, 0.42, Math.sin(a) * rad] });
      }
    }
    // a town by its level: an outpost is one hut and a flag; a town adds houses and a tower; a city more of both
    function townModel(t, color) {
      const key = `t${t.level}${t.walled ? 'w' : ''}${t.home ? 'h' : ''}${color}`;
      if (models[key]) return models[key];
      return (models[key] = K.model((r) => {
        const P = K.part, g = K.geo;
        if (t.level === 0) {
          house(r, 0, 0, 0.8, 0.55, 0.7, color);
          flag(r, 0.6, 0.3, 1.6, color, t.home);
        } else {
          const big = t.level === 2, th = big ? 2.6 : 1.8;
          P(r, g.cyl(0.36, 0.44, th, 6), WALLS, { p: [0, th / 2, 0] });
          P(r, g.cone(0.55, 0.8, 6), color, { p: [0, th + 0.4, 0] });
          house(r, 0.95, 0.25, 0.85, 0.6, 0.7, color, 0.3);
          house(r, -0.7, 0.7, 0.75, 0.55, 0.65, color, -0.5);
          house(r, -0.35, -0.85, 0.8, 0.6, 0.7, color, 0.9);
          if (big) { house(r, 1.0, -0.85, 0.9, 0.85, 0.8, color, 0.1); house(r, -1.25, -0.2, 0.7, 0.5, 0.6, color, 1.2); house(r, 0.4, 1.15, 0.8, 0.6, 0.7, color, -0.2); }
          if (t.home) flag(r, 0, 0, th + 1.6, color, true);
        }
        if (t.walled) wallRing(r, t.level === 0 ? 1.05 : t.level === 1 ? 1.75 : 2.15, t.level === 0 ? 6 : 9);
      }));
    }
    function buildModel(kind, color) {
      const key = kind + color;
      if (models[key]) return models[key];
      const P = K.part, g = K.geo;
      return (models[key] = K.model((r) => {
        if (kind === 'mill') {
          P(r, g.box(1.2, 0.85, 1.0), '#efe4cc', { p: [0, 0.42, 0] });
          P(r, g.cone(0.95, 0.65, 4), color, { p: [0, 1.15, 0], r: [0, Math.PI / 4, 0] });
          P(r, g.torus(0.5, 0.1, 4, 10), '#6e4a30', { p: [0.7, 0.55, 0], r: [0, Math.PI / 2, 0] });
        } else if (kind === 'quarry') {
          P(r, g.ico(0.55, 0), '#a49b93', { p: [0, 0.35, 0] });
          P(r, g.ico(0.4, 0), '#8f877f', { p: [0.6, 0.25, 0.25] });
          P(r, g.ico(0.32, 0), '#b8b0a8', { p: [-0.5, 0.2, 0.3] });
          P(r, g.box(0.7, 0.3, 0.45), color, { p: [0.15, 0.2, -0.6] });
        } else if (kind === 'monument') {
          P(r, g.box(1.1, 0.35, 1.1), '#bdb5a8', { p: [0, 0.17, 0] });
          P(r, g.cyl(0.16, 0.42, 3.0, 4), '#f4f1ea', { p: [0, 1.85, 0], r: [0, Math.PI / 4, 0] });
          P(r, g.box(0.5, 0.12, 0.5), color, { p: [0, 0.4, 0], r: [0, Math.PI / 4, 0] });
        }
      }));
    }

    /* ---------- the ground: who holds it, and what a chosen card can reach ---------- */
    let G = null, L = null;
    let cand = null, candKey = '';
    const WHITE = C('#ffffff'), DIM = C('#40385a'), tmp = C('#000000'), cols = [];
    const tint = (i) => {
      if (!G || L.sea[i]) return null;
      const o = G.owner[i];
      if (cand) { // a card is chosen: the ground it can go on lights up, the rest of the land dims
        if (cand[i]) return o >= 0 ? [tmp.copy(cols[o]).lerp(WHITE, 0.55), 0.5] : [WHITE, 0.42];
        return [o >= 0 ? tmp.copy(cols[o]).lerp(DIM, 0.45) : DIM, 0.3];
      }
      return o >= 0 ? [cols[o], 0.38] : null;
    };
    // light up the ground a chosen card can go on: mask is one byte per cell (null: no card chosen). key says when it changed.
    function candidates(mask, key) {
      key = mask ? key : '';
      if (key === candKey) return;
      candKey = key; cand = mask;
      if (G) ink.retint();
    }
    function lines(list, w, lift, o) { return V.ribbons(list.map((b) => ({ pts: V.drape(L, LAND, b.pts, ink.heightAt, w, lift, 0), o: { closed: b.closed } })), o); }
    function mesh(geo, m, order) { if (!geo) return null; const x = new THREE.Mesh(geo, m); x.layers.set(K.LAYER_FX); x.renderOrder = order; return x; }
    // closed loops (grid space) around a set of cells; only their bounding box is contoured
    function loopsOf(cells) {
      if (!cells.length) return [];
      const N = L.N; let x0 = N, y0 = N, x1 = 0, y1 = 0;
      for (const i of cells) { const x = i % N, y = (i / N) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1);
      const w = Math.max(x1 - x0, y1 - y0) + 3, f = new Float32Array(w * w); // contours() takes a square grid
      for (const i of cells) f[(((i / N) | 0) - y0) * w + (i % N) - x0] = 1;
      return LAND.contours(f, w, 0.5).map((l) => { const pts = []; for (let k = 0; k < l.pts.length; k += 2) pts.push(l.pts[k] + x0, l.pts[k + 1] + y0); return { pts: LAND.chaikin(pts, l.closed, 2), closed: l.closed }; });
    }
    function refresh(game) {
      G = game; L = G.L;
      G.players.forEach((P, k) => { cols[k] = C(P.color); });
      // no trees right where towns and buildings stand
      const N = L.N, clearMask = new Uint8Array(N * N), clearAt = (c, r) => { const x0 = c % N, y0 = (c / N) | 0; for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y0 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x0 + r); x++) if ((x - x0) ** 2 + (y - y0) ** 2 <= r * r) clearMask[y * N + x] = 1; };
      for (const t of G.towns) clearAt(t.cell, t.level === 0 ? 2 : t.level === 1 ? 4 : 5);
      for (const b of G.builds) clearAt(b.cell, 2);
      ink.overlay({ regions: false, tint, clear: (c) => clearMask[c] === 1 }); ink.retint(); ink.trees();
      const gl = new THREE.Group(), n = L.N * L.N;
      // dashed lines where one town's ground meets another's; solid ones between regions
      const from = new Int16Array(n).fill(-1), reg = new Int16Array(n).fill(-1);
      for (let i = 0; i < n; i++) { if (L.sea[i]) continue; from[i] = G.from[i]; reg[i] = G.region[i]; }
      const towns = lines(LAND.labelEdges(L, from), 0.12, 0.28, { dash: [0.55, 0.45] });
      const regions = lines(LAND.labelEdges(L, reg), 0.26, 0.3);
      gl.add(...[mesh(towns, mat.town, 8), mesh(regions, mat.region, 9)].filter(Boolean));
      // each player's ground, ringed in their colour over a line of ink
      G.players.forEach((P, k) => {
        const cells = []; for (let i = 0; i < n; i++) if (G.owner[i] === k) cells.push(i);
        const ls = loopsOf(cells), under = lines(ls, 0.62, 0.34), over = lines(ls, 0.36, 0.36);
        gl.add(...[mesh(under, mat.ink, 10), mesh(over, ownMat(P.color), 11)].filter(Boolean));
      });
      V.swap(group, 'lines', gl);
      pieces();
    }
    function put(gb, recipe, cell, rot) {
      const N = L.N, [x, z] = LAND.toWorld(L, cell % N, (cell / N) | 0), m = K.meshes(recipe);
      m.position.set(x, ink.heightAt(x, z) - 0.08, z); m.rotation.y = rot;
      m.traverse((o) => { o.userData.keepGeo = true; });
      gb.add(m);
    }
    function pieces() {
      const gb = new THREE.Group();
      for (const t of G.towns) put(gb, townModel(t, G.players[t.owner].color), t.cell, (t.id * 1.7) % 6.28);
      for (const b of G.builds) { const o = G.owner[b.cell]; put(gb, buildModel(b.kind, o >= 0 ? G.players[o].color : '#d8d0c0'), b.cell, (b.cell * 0.37) % 6.28); }
      V.swap(group, 'pieces', gb);
    }
    const worldOf = (cell) => { const N = L.N; return LAND.toWorld(L, cell % N, (cell / N) | 0); };
    function ringMeshes(gr, x, z, r, w, m, mi, order) {
      const a = V.ribbon(V.ring(x, z, r, ink.heightAt, w * 1.9, 0.6), { closed: true }), b = V.ribbon(V.ring(x, z, r, ink.heightAt, w, 0.65), { closed: true });
      gr.add(mesh(a, mi, order), mesh(b, m, order + 1));
    }
    const townR = (t) => (t.level === 0 ? 1.35 : t.level === 1 ? 2.1 : 2.6);
    /* the preview while a card is chosen:
       gain: cells the play would win (outlined), ok: whether it can be played there,
       ring: { x, z, r } a shape card's reach or a building's spot, towns: ids a town card can go on, hot: the one under the pointer */
    function preview(o) {
      if (!o) { V.swap(group, 'hl', null); return; }
      const gh = new THREE.Group();
      if (o.gain && o.gain.length) {
        const ls = loopsOf(o.gain), a0 = lines(ls, 0.7, 0.45), a = lines(ls, 0.38, 0.46);
        if (a0) gh.add(mesh(a0, mat.hotInk, 14)); if (a) gh.add(mesh(a, mat.hot, 15));
      }
      if (o.towns) for (const id of o.towns) { const t = G.towns[id], [x, z] = worldOf(t.cell); ringMeshes(gh, x, z, townR(t), 0.3, mat.ok, mat.okInk, 16); }
      if (o.hot != null && G.towns[o.hot]) { const t = G.towns[o.hot], [x, z] = worldOf(t.cell); ringMeshes(gh, x, z, townR(t) + 0.35, 0.5, o.ok ? mat.hot : mat.bad, mat.hotInk, 18); }
      if (o.ring) ringMeshes(gh, o.ring.x, o.ring.z, o.ring.r, 0.5, o.ok ? mat.hot : mat.bad, mat.hotInk, 20);
      V.swap(group, 'hl', gh);
    }
    function pulse(t) { mat.ok.opacity = 0.6 + 0.4 * Math.sin(t * 5); }
    return { refresh, pieces, preview, pulse, candidates, group };
  };
})();
