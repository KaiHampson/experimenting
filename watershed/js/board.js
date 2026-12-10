/* board.js: Watershed's pieces on the Inked map. Thin dashed lines between blocks, ink lines between regions, each
   player's land tinted and ringed in their colour, buildings (homes, mills, quarries, monuments, fences) as low-poly
   models, and the highlights a card shows while you choose where to play it. Classic script: WATERSHED_BOARD(ctx, ink). */
(function () {
  'use strict';
  window.WATERSHED_BOARD = function (ctx, ink) {
    const { THREE, S, LAND, V } = ctx, K = S.K;
    const group = new THREE.Group(); S.scene.add(group);
    const C = (c) => new THREE.Color(c);
    const mat = {
      block: V.basic('#1b1424', { transparent: true, opacity: 0.45, depthWrite: false, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }),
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
    const models = {};
    function model(kind, color) {
      const key = kind + color;
      if (models[key]) return models[key];
      const P = K.part, g = K.geo;
      return (models[key] = K.model((r) => {
        if (kind === 'home') {
          P(r, g.cyl(0.6, 0.75, 1.9, 6), '#e3dccd', { p: [0, 0.95, 0] });
          P(r, g.cone(0.85, 0.9, 6), color, { p: [0, 2.35, 0] });
          P(r, g.box(0.36, 0.5, 0.1), '#3a2a20', { p: [0, 0.3, 0.72] });
          P(r, g.cyl(0.04, 0.04, 1.2, 4), '#3a2a20', { p: [0, 3.2, 0] });
          P(r, g.slab([[0, 0], [0.8, 0.22], [0, 0.44]], 0.05), color, { p: [0.03, 3.55, 0], r: [Math.PI / 2, 0, 0] });
        } else if (kind === 'mill') {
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
        } else if (kind === 'fence') {
          for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; P(r, g.box(0.22, 0.85, 0.3), '#9d958c', { p: [Math.cos(a) * 0.45, 0.42, Math.sin(a) * 0.45], r: [0, a, 0] }); }
          P(r, g.box(0.95, 0.14, 0.95), color, { p: [0, 0.05, 0] });
        }
      }));
    }
    let G = null, L = null;
    const loops = new Map(); // block id -> loops (world [x, y, z, w]) for highlights, refreshed when the ground changes
    let loopsVer = -1;

    let cand = null, candKey = '';
    const WHITE = C('#ffffff'), DIM = C('#40385a'), tmp = C('#000000');
    const tint = (i) => {
      if (!G || L.sea[i]) return null;
      const pi = G.plotOf[i]; if (pi < 0) return null;
      const o = G.plots[pi].owner;
      if (cand) { // a card is chosen: the blocks it can go on light up, the rest of the land dims
        if (cand.has(pi)) return o >= 0 ? [tmp.copy(C(G.players[o].color)).lerp(WHITE, 0.55), 0.5] : [WHITE, 0.42];
        return [o >= 0 ? tmp.copy(C(G.players[o].color)).lerp(DIM, 0.45) : DIM, 0.3];
      }
      return o >= 0 ? [C(G.players[o].color), 0.38] : null;
    };
    // light up the blocks a chosen card can go on (null: none chosen). Recolours the ground only when the set changes.
    function candidates(ids) {
      const key = ids ? ids.join(',') : '';
      if (key === candKey) return;
      candKey = key; cand = ids ? new Set(ids) : null;
      if (G) ink.retint();
    }
    function landLabels(fn) { const n = L.N * L.N, out = new Int16Array(n).fill(-1); for (let i = 0; i < n; i++) if (!L.sea[i] && G.plotOf[i] >= 0) out[i] = fn(G.plots[G.plotOf[i]]); return out; }
    function lines(list, w, lift, o) { return V.ribbons(list.map((b) => ({ pts: V.drape(L, LAND, b.pts, ink.heightAt, w, lift, 0), o: { closed: b.closed } })), o); }
    function mesh(geo, m, order) { if (!geo) return null; const x = new THREE.Mesh(geo, m); x.layers.set(K.LAYER_FX); x.renderOrder = order; return x; }
    // the outline of one block, or of all land held by one player, as closed loops in grid space
    function outline(test) {
      const N = L.N, f = new Float32Array(N * N);
      for (let i = 0; i < f.length; i++) f[i] = !L.sea[i] && G.plotOf[i] >= 0 && test(G.plots[G.plotOf[i]]) ? 1 : 0;
      return LAND.contours(f, N, 0.5).map((l) => ({ pts: LAND.chaikin(l.pts, l.closed, 2), closed: l.closed }));
    }
    function blockLoops(p) {
      if (loopsVer !== L.ver) { loops.clear(); loopsVer = L.ver; }
      if (!loops.has(p.id)) {
        // only the block's bounding box needs contouring
        const N = L.N; let x0 = N, y0 = N, x1 = 0, y1 = 0;
        for (const i of p.cells) if (!L.sea[i]) { const x = i % N, y = (i / N) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1);
        const w = Math.max(x1 - x0, y1 - y0) + 2, f = new Float32Array(w * w); // contours() takes a square grid
        for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const gx = x + x0, gy = y + y0; if (gx >= N || gy >= N) continue; const i = gy * N + gx; f[y * w + x] = !L.sea[i] && G.plotOf[i] === p.id ? 1 : 0; }
        loops.set(p.id, LAND.contours(f, w, 0.5).map((l) => { const pts = []; for (let k = 0; k < l.pts.length; k += 2) pts.push(l.pts[k] + x0, l.pts[k + 1] + y0); return { pts: LAND.chaikin(pts, l.closed, 2), closed: l.closed }; }));
      }
      return loops.get(p.id);
    }
    function refresh(game) {
      G = game; L = G.L;
      ink.overlay({ regions: false, tint }); ink.retint();
      const gl = new THREE.Group();
      const blocks = lines(LAND.labelEdges(L, landLabels((p) => p.id)), 0.12, 0.28, { dash: [0.55, 0.45] });
      const regions = lines(LAND.labelEdges(L, landLabels((p) => p.region)), 0.26, 0.3);
      gl.add(...[mesh(blocks, mat.block, 8), mesh(regions, mat.region, 9)].filter(Boolean));
      G.players.forEach((P, k) => {
        const ls = outline((p) => p.owner === k);
        const under = lines(ls, 0.62, 0.34), over = lines(ls, 0.36, 0.36);
        gl.add(...[mesh(under, mat.ink, 10), mesh(over, ownMat(P.color), 11)].filter(Boolean));
      });
      V.swap(group, 'lines', gl);
      buildings();
    }
    // a spot for a building: rivers for mills, rock for quarries, the middle of the block for the rest
    function spot(p, kind, slot) {
      const N = L.N; let best = -1, bv = -1e9;
      for (const i of p.cells) {
        if (L.sea[i] || L.lake[i] >= 0) continue;
        const x = i % N, y = (i / N) | 0, d = Math.hypot(x - p.cx - slot * 2.6, y - p.cy + slot * 1.4), river = L.riverOf[i] >= 0;
        let v = -d;
        if (kind === 'mill') v = river ? -d * 0.2 + 50 : -d - 30 + (nearRiver(i) ? 60 : 0);
        else if (kind === 'quarry') v = (L.biome[i] === LAND.B.ROCK ? 40 : 0) - d;
        else if (river) v -= 20;
        if (v > bv) { bv = v; best = i; }
      }
      if (kind === 'mill' && best >= 0 && L.riverOf[best] >= 0) { const x = best % N, y = (best / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { const j = (y + dy) * N + x + dx; if (!L.sea[j] && L.riverOf[j] < 0 && L.lake[j] < 0) { best = j; break; } } }
      const [x, z] = LAND.toWorld(L, best % N, (best / N) | 0);
      return [x, z];
    }
    function nearRiver(i) { const N = L.N; for (const d of [1, -1, N, -N]) if (L.riverOf[i + d] >= 0) return true; return false; }
    function buildings() {
      const gb = new THREE.Group();
      for (const p of G.plots) {
        if (p.owner < 0) continue;
        const color = G.players[p.owner].color, put = (kind, slot) => {
          const [x, z] = spot(p, kind, slot), m = K.meshes(model(kind, color));
          m.position.set(x, ink.heightAt(x, z) - 0.08, z); m.rotation.y = (p.id * 1.7) % 6.28;
          m.traverse((o) => { o.userData.keepGeo = true; });
          gb.add(m);
        };
        if (p.build) put(p.build, 0);
        if (p.locked && !p.home && p.build !== 'monument') put('fence', p.build ? 1 : 0);
      }
      V.swap(group, 'buildings', gb);
    }
    // while a card is chosen: outline every block it can go on; the block under the pointer stands out
    function highlight(ids, hover, ok) {
      if (!ids) { V.swap(group, 'hl', null); return; }
      const gh = new THREE.Group(), list = [];
      for (const id of ids) for (const l of blockLoops(G.plots[id])) list.push(l);
      const a0 = lines(list, 0.62, 0.45), a = lines(list, 0.32, 0.46);
      if (a0) gh.add(mesh(a0, mat.okInk, 14));
      if (a) gh.add(mesh(a, mat.ok, 15));
      if (hover != null && G.plots[hover]) {
        const ls = blockLoops(G.plots[hover]), b0 = lines(ls, 1.1, 0.5), b = lines(ls, 0.62, 0.52);
        if (b0) gh.add(mesh(b0, mat.hotInk, 16)); if (b) gh.add(mesh(b, ok ? mat.hot : mat.bad, 17));
      }
      V.swap(group, 'hl', gh);
    }
    // a shape card's reach, drawn on the ground under the pointer
    function ring(x, z, r, ok) {
      if (x == null) { V.swap(group, 'ring', null); return; }
      const gr = new THREE.Group(), a = V.ribbon(V.ring(x, z, r, ink.heightAt, 0.95, 0.6), { closed: true }), b = V.ribbon(V.ring(x, z, r, ink.heightAt, 0.5, 0.65), { closed: true });
      const ma = new THREE.Mesh(a, mat.hotInk), mb = new THREE.Mesh(b, ok ? mat.hot : mat.bad);
      for (const m of [ma, mb]) m.layers.set(K.LAYER_FX);
      ma.renderOrder = 20; mb.renderOrder = 21; gr.add(ma, mb);
      V.swap(group, 'ring', gr);
    }
    function pulse(t) { mat.ok.opacity = 0.6 + 0.4 * Math.sin(t * 5); }
    return { refresh, buildings, highlight, ring, pulse, candidates, group };
  };
})();
