/* style-ink.js (Hallow's copy): the map in the art kit's look. Hallow draws its own trees and has no peak flags, and
   recolours the ground often (fields, ash, snow, influence), so this copy keeps each face's own colour and the cell under
   it, and recolour() only rewrites the colours.
   Originally: the map in the art kit's look. Faceted low-poly ground with toon bands, black ink on ridges and
   silhouettes (the kit's screen-space edge pass), inked coasts and rivers, instanced low-poly trees with ink hulls,
   a glassy sea over a sandy sea floor, and flags on the named peaks. */
(function () {
  'use strict';
  const ST = (window.TERRAIN_STYLES = window.TERRAIN_STYLES || {});
  ST.ink = function (ctx) {
    const { THREE, S, LAND, V } = ctx, K = S.K, B = LAND.B;
    const group = new THREE.Group(); group.visible = false; S.scene.add(group);
    const C = (c) => new THREE.Color(c);
    const BIOME = [];
    BIOME[B.BEACH] = C('#f2dda2'); BIOME[B.MARSH] = C('#8db68a'); BIOME[B.MEADOW] = C('#acd26a'); BIOME[B.FOREST] = C('#5e9f4d');
    BIOME[B.HEATH] = C('#c9b86f'); BIOME[B.ROCK] = C('#a49b93'); BIOME[B.SNOW] = C('#f7f8fc'); BIOME[B.LAKE] = C('#5cb8e2');
    const ROCK = C('#9a9089'), SAND = C('#e7d39c'), SHOAL = C('#5fb3c9'), DEEP = C('#2a5b8c');
    const TINT = ['#ff8aa0', '#6cc0ff', '#ffd23e', '#8fe07e', '#c49cff', '#ffae5e'].map(C);
    const HEMI = new THREE.HemisphereLight('#eaf2ff', '#56473a', 1.25), SUN = new THREE.DirectionalLight('#fff1d8', 2.5);
    SUN.position.set(-30, 60, 35); group.add(HEMI, SUN);
    const M = {
      ground: K.toon(),
      sea: K.toon({ vertexColors: false, color: '#3c8fc8', transparent: true, opacity: 0.58, depthWrite: false }),
      floor: K.toon({ vertexColors: false, color: '#2a5b8c' }),
      ink: V.basic(K.PAL.ink),
      river: V.basic('#3fa0e6', { polygonOffsetFactor: -3, polygonOffsetUnits: -6 }),
      foam: V.basic('#e9f7ff', { transparent: true, opacity: 0.6, depthWrite: false }),
      border: V.basic('#2a1636', { polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
      cursor: V.basic('#ffffff', { depthTest: false, transparent: true, opacity: 0.95 }),
      cursorInk: V.basic(K.PAL.ink, { depthTest: false, transparent: true, opacity: 0.9 }),
    };
    // the sea: a glassy plane to the horizon over a deep floor
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), M.sea); sea.renderOrder = 3; group.add(sea);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), M.floor); floor.position.y = -6.2; group.add(floor);
    // tree and flag models, built once from parts
    const conifer = K.model((g) => {
      K.part(g, K.geo.cyl(0.06, 0.09, 0.4, 5), '#6e4a30', { p: [0, 0.2, 0] });
      K.part(g, K.geo.cone(0.44, 0.8, 6), '#2f7d4c', { p: [0, 0.75, 0] });
      K.part(g, K.geo.cone(0.31, 0.6, 6), '#3b9156', { p: [0, 1.12, 0] });
    });
    const broad = K.model((g) => {
      K.part(g, K.geo.cyl(0.07, 0.1, 0.5, 5), '#6e4a30', { p: [0, 0.25, 0] });
      K.part(g, K.geo.ico(0.46, 0), '#4c9a3b', { p: [0, 0.82, 0] });
      K.part(g, K.geo.ico(0.32, 0), '#64b04a', { p: [0.2, 1.02, 0.1] });
    });
    const flagModel = K.model((g) => {
      K.part(g, K.geo.cyl(0.05, 0.05, 2.4, 5), '#3a2a20', { p: [0, 1.2, 0] });
      K.part(g, K.geo.slab([[0, 0], [1.1, 0.32], [0, 0.64]], 0.06), '#ffd23e', { p: [0.04, 2.0, 0], r: [Math.PI / 2, 0, 0] });
      K.part(g, K.geo.ico(0.32, 0), '#8f877f', { p: [0, 0.1, 0] });
    });
    const MAXT = 7000, fleets = [K.fleet(broad, MAXT), K.fleet(conifer, MAXT)];
    // trees skip the edge pass (it would ink every tiny tree into a black speck); their own ink hull fades in up close
    for (const f of fleets) { f.show(0); f.group.traverse((o) => o.layers.set(K.LAYER_FX)); group.add(f.group); }
    let L = null, ov = { regions: false }, cursorAt = null;

    function heightAt(x, z) {
      if (!L) return 0;
      const [gx, gy] = LAND.toGrid(L, x, z);
      if (gx < 0 || gy < 0 || gx > L.N - 1 || gy > L.N - 1) return 0;
      const i = LAND.cellAt(L, x, z);
      if (L.lake[i] >= 0) return L.lakes[L.lake[i]].level * L.HS;
      const hh = LAND.sample(L, L.h, gx, gy);
      return hh <= 0 ? 0 : Math.max(hh, 0.012) * L.HS;
    }
    // ground mesh: a jittered grid of facets, coloured per face by biome, slope, depth and (optionally) region
    function vertY(gx, gy) {
      const hh = LAND.sample(L, L.h, gx, gy), i = Math.round(gy) * L.N + Math.round(gx);
      if (L.lake[i] >= 0) return [L.lakes[L.lake[i]].level * L.HS, 2, hh];
      if (hh < 0) return [hh * L.HS * 0.5, 1, hh];
      return [Math.max(hh, 0.012) * L.HS, 0, hh];
    }
    let gv = null; // the ground's vertex grid, kept so a brush stroke can move heights without a rebuild
    function buildGround() {
      const N = L.N, Mv = 113, step = (N - 1) / (Mv - 1), n = Mv * Mv;
      if (!gv) {
        gv = { Mv, gxs: new Float32Array(n), gys: new Float32Array(n), wx: new Float32Array(n), wz: new Float32Array(n), jit: new Float32Array((Mv - 1) * (Mv - 1) * 2) };
        for (let j = 0; j < Mv; j++) for (let i = 0; i < Mv; i++) {
          const v = j * Mv + i, r = LAND.rng(LAND.hash(i, j, 77)), edge = i === 0 || j === 0 || i === Mv - 1 || j === Mv - 1;
          gv.gxs[v] = i * step + (edge ? 0 : (r() - 0.5) * step * 0.7); gv.gys[v] = j * step + (edge ? 0 : (r() - 0.5) * step * 0.7);
        }
        for (let k = 0; k < gv.jit.length; k++) gv.jit[k] = ((LAND.hash(k, 5) % 1000) / 1000 - 0.5) * 0.05;
      }
      const { gxs, gys, wx, wz, jit } = gv, ys = new Float32Array(n), wt = new Uint8Array(n), hs = new Float32Array(n);
      for (let v = 0; v < n; v++) { const [x, z] = LAND.toWorld(L, gxs[v], gys[v]); wx[v] = x; wz[v] = z; const [y, w, hh] = vertY(gxs[v], gys[v]); ys[v] = y; wt[v] = w; hs[v] = hh; }
      const T = (Mv - 1) * (Mv - 1) * 6, pos = new Float32Array(T * 3), col = new Float32Array(T * 3), tv = new Int32Array(T), fbase = new Float32Array((T / 3) * 3), fcell = new Int32Array(T / 3);
      const c = new THREE.Color();
      let o = 0, f = 0;
      const tri = (a, b, d) => {
        const e1x = wx[b] - wx[a], e1y = ys[b] - ys[a], e1z = wz[b] - wz[a], e2x = wx[d] - wx[a], e2y = ys[d] - ys[a], e2z = wz[d] - wz[a];
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        if (ny < 0) { const t = b; b = d; d = t; nx = -nx; ny = -ny; nz = -nz; }
        fcell[f] = -1; faceColour(c, a, b, d, ny / (Math.hypot(nx, ny, nz) || 1), jit[f], f); f++;
        for (const p of [a, b, d]) { tv[o / 3] = p; pos[o] = wx[p]; pos[o + 1] = ys[p]; pos[o + 2] = wz[p]; col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; o += 3; }
      };
      const faceColour = (c, a, b, d, ny, jt, fi) => {
        const gx = (gxs[a] + gxs[b] + gxs[d]) / 3, gy = (gys[a] + gys[b] + gys[d]) / 3, i = Math.round(gy) * N + Math.round(gx);
        if (wt[a] === 1 && wt[b] === 1 && wt[d] === 1) { const dd = -(hs[a] + hs[b] + hs[d]) / 3; if (dd < 0.07) c.copy(SAND).lerp(SHOAL, Math.max(0, dd) / 0.07); else c.copy(SHOAL).lerp(DEEP, Math.min(1, (dd - 0.07) / 0.2)); c.toArray(fbase, fi * 3); return; }
        if (wt[a] && wt[b] && wt[d]) { c.copy(BIOME[B.LAKE]); c.toArray(fbase, fi * 3); return; }
        let bi = L.biome[i]; if (bi < B.LAKE) bi = B.BEACH; else if (bi === B.LAKE) bi = B.MARSH;
        c.copy(BIOME[bi]);
        if (bi === B.MEADOW || bi === B.FOREST) c.offsetHSL(-0.02 * L.h[i], 0, -0.06 * L.h[i]);
        if (ny < 0.74 && bi !== B.SNOW) c.lerp(ROCK, Math.min(1, (0.74 - ny) * 3));
        c.offsetHSL(0, 0, jt);
        if (ov.regions && L.region[i] >= 0) c.lerp(TINT[L.regions[L.region[i]].color], 0.34);
        c.toArray(fbase, fi * 3); fcell[fi] = i;
        if (ov.tint) { const t = ov.tint(i); if (t) c.lerp(t[0], t[1]); }
      };
      for (let j = 0; j < Mv - 1; j++) for (let i = 0; i < Mv - 1; i++) {
        const a = j * Mv + i, b = a + 1, cc = a + Mv, d = cc + 1;
        if (Math.abs(ys[a] - ys[d]) < Math.abs(ys[b] - ys[cc])) { tri(a, cc, d); tri(a, d, b); } else { tri(a, cc, b); tri(b, cc, d); }
      }
      gv.tv = tv; gv.fbase = fbase; gv.fcell = fcell;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      V.swap(group, 'ground', new THREE.Mesh(g, M.ground));
    }
    // rewrite the ground's colours only: each face's own colour, tinted by the overlay
    const rc = new THREE.Color();
    function recolour() {
      const m = group.getObjectByName('ground'); if (!m || !gv || !gv.fbase) return;
      const col = m.geometry.attributes.color, a = col.array, { fbase, fcell } = gv, nf = fcell.length;
      for (let f = 0; f < nf; f++) {
        rc.fromArray(fbase, f * 3);
        const i = fcell[f];
        if (i >= 0 && ov.tint) { const t = ov.tint(i); if (t) rc.lerp(t[0], t[1]); }
        const o = f * 9; a[o] = a[o + 3] = a[o + 6] = rc.r; a[o + 1] = a[o + 4] = a[o + 7] = rc.g; a[o + 2] = a[o + 5] = a[o + 8] = rc.b;
      }
      col.needsUpdate = true;
    }
    // while a stroke is under way: move the ground's heights only (colours, rivers and trees follow on the next rebuild)
    function liveGround() {
      const m = group.getObjectByName('ground'); if (!m || !gv) return;
      const { gxs, gys, tv } = gv, n = gxs.length, ys = new Float32Array(n), pos = m.geometry.attributes.position;
      for (let v = 0; v < n; v++) ys[v] = vertY(gxs[v], gys[v])[0];
      for (let k = 0; k < tv.length; k++) pos.array[k * 3 + 1] = ys[tv[k]];
      pos.needsUpdate = true; m.geometry.computeVertexNormals();
    }
    // coastline in ink, a pale line of surf just offshore, and inked lake shores
    function buildShores() {
      const N = L.N, f = new Float32Array(N * N);
      for (let i = 0; i < f.length; i++) f[i] = L.sea[i] ? L.h[i] : Math.max(L.h[i], 0.001);
      const coast = LAND.contours(f, N, 0).map((l) => ({ pts: V.drape(L, LAND, LAND.chaikin(l.pts, l.closed, 2), () => 0.05, 0.22, 0), o: { closed: l.closed } }));
      const surf = LAND.contours(f, N, -0.035).map((l) => ({ pts: V.drape(L, LAND, LAND.chaikin(l.pts, l.closed, 2), () => 0.03, 0.16, 0), o: { closed: l.closed } }));
      const shores = [];
      for (const lk of L.lakes) {
        const m = new Float32Array(N * N); for (let i = 0; i < m.length; i++) m[i] = L.lake[i] === lk.id ? 1 : 0;
        for (const l of LAND.contours(m, N, 0.5)) shores.push({ pts: V.drape(L, LAND, LAND.chaikin(l.pts, l.closed, 2), () => lk.level * L.HS + 0.05, 0.17, 0), o: { closed: l.closed } });
      }
      const ink = V.ribbons(coast.concat(shores)), foam = V.ribbons(surf);
      const gi = new THREE.Group();
      if (ink) { const m = new THREE.Mesh(ink, M.ink); m.layers.set(K.LAYER_FX); m.renderOrder = 4; gi.add(m); }
      if (foam) { const m = new THREE.Mesh(foam, M.foam); m.layers.set(K.LAYER_FX); m.renderOrder = 4; gi.add(m); }
      V.swap(group, 'shores', gi);
    }
    function buildRivers() {
      const under = [], over = [];
      for (const r of L.rivers) for (const run of V.riverRuns(L, LAND, r)) {
        const a = [], b = [];
        for (let k = 0; k < run.length; k += 3) { const y = heightAt(run[k], run[k + 1]) + 0.22; a.push(run[k], y, run[k + 1], run[k + 2] + 0.16); b.push(run[k], y + 0.03, run[k + 1], run[k + 2]); }
        under.push(a); over.push(b);
      }
      const gr = new THREE.Group(), gu = V.ribbons(under), go = V.ribbons(over);
      if (gu) { const m = new THREE.Mesh(gu, M.ink); m.layers.set(K.LAYER_FX); m.renderOrder = 5; gr.add(m); }
      if (go) { const m = new THREE.Mesh(go, M.river); m.layers.set(K.LAYER_FX); m.renderOrder = 6; gr.add(m); }
      V.swap(group, 'rivers', gr);
    }
    function buildBorders() {
      if (!ov.regions) { V.swap(group, 'borders', null); return; }
      const list = L.borders.map((b) => V.drape(L, LAND, b.pts, heightAt, 0.3, 0.35, 0));
      const g = V.ribbons(list, { dash: [1.1, 0.7] });
      const m = g ? new THREE.Mesh(g, M.border) : null;
      if (m) { m.layers.set(K.LAYER_FX); m.renderOrder = 7; }
      V.swap(group, 'borders', m);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    let treeCells = [[], []];
    function buildTrees() {
      const list = LAND.trees(L, 0.95, 1), counts = [0, 0];
      treeCells = [[], []];
      for (const t of list) {
        const f = fleets[t.k], i = counts[t.k]; if (i >= MAXT) continue;
        if (ov.clear) { const c = LAND.cellAt(L, t.x, t.z); if (c >= 0 && ov.clear(c)) continue; } // ground the overlay keeps clear of trees
        q.setFromAxisAngle(up, t.r); pv.set(t.x, heightAt(t.x, t.z) - 0.05, t.z); sv.setScalar(t.s * (t.k ? 1.05 : 0.95));
        f.set(i, m4.compose(pv, q, sv)); treeCells[t.k][i] = LAND.cellAt(L, t.x, t.z); counts[t.k]++;
      }
      colourTrees(false);
      fleets.forEach((f, k) => { f.show(counts[k]); f.commit(); });
    }
    // trees take the overlay's tint too (a little more strongly, since a tint only darkens them), so it shows through forest
    const TW = C('#ffffff'), tc = C('#ffffff');
    function colourTrees(commit = true) {
      fleets.forEach((f, k) => {
        const cells = treeCells[k];
        for (let i = 0; i < cells.length; i++) { tc.copy(TW); if (ov.tint && cells[i] >= 0) { const t = ov.tint(cells[i]); if (t) tc.lerp(t[0], Math.min(1, t[1] * 1.4)); } f.color(i, tc); }
        if (commit) f.commit();
      });
    }
    function buildFlags() {
      const gf = new THREE.Group();
      for (const p of L.peaks) {
        const [x, z] = LAND.toWorld(L, p.x, p.y), m = K.meshes(flagModel);
        m.position.set(x, heightAt(x, z) - 0.1, z); m.rotation.y = 0.6; m.traverse((o) => { o.userData.keepGeo = true; });
        gf.add(m);
      }
      V.swap(group, 'flags', gf);
    }
    function cursor(x, z, r) {
      if (x == null) { V.swap(group, 'cursor', null); cursorAt = null; return; }
      cursorAt = [x, z, r];
      const gc = new THREE.Group(), a = V.ribbon(V.ring(x, z, r, heightAt, 0.55, 0.5), { closed: true }), b = V.ribbon(V.ring(x, z, r, heightAt, 0.25, 0.55), { closed: true });
      const ma = new THREE.Mesh(a, M.cursorInk), mb = new THREE.Mesh(b, M.cursor);
      ma.renderOrder = 20; mb.renderOrder = 21; ma.layers.set(K.LAYER_FX); mb.layers.set(K.LAYER_FX); gc.add(ma, mb);
      V.swap(group, 'cursor', gc);
    }
    return {
      id: 'ink', kind: '3d', builtVer: -1, heightAt,
      title: 'Inked', blurb: 'Toon-shaded 3D with black ink lines, from the art kit. The most character; heights read from the shading.',
      show(on) {
        group.visible = on;
        if (on) { S.scene.background = C('#28598a'); S.scene.fog = new THREE.Fog('#28598a', 160, 420); K.set({ method: 'both', px: ctx.inkPx || 1.4, bands: 3, lod: [9, 20] }); }
      },
      build(land, quick) {
        L = land; buildGround(); buildShores(); buildRivers(); buildBorders();
        if (!ctx.noFlags) buildFlags();
        if (!quick && !ctx.noTrees) buildTrees();
        if (cursorAt) cursor(...cursorAt);
        this.builtVer = L.ver;
      },
      overlay(o) { const was = ov.regions; ov = Object.assign({}, o); if (L && was !== ov.regions) { buildGround(); buildBorders(); } },
      retint() { if (L) { buildGround(); colourTrees(); } },
      recolour,
      trees() { if (L) buildTrees(); },
      group,
      pick(cx, cy) { return V.pick(S, cx, cy, heightAt, L ? L.HS * 1.4 : 30); },
      project(x, y, z) { return S.toScreen([x, y, z]); },
      cursor,
      live(land) { L = land; liveGround(); },
      every: 350,
      frame() {},
    };
  };
})();
