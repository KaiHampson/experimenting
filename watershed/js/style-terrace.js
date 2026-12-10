/* style-terrace.js: the map as a stepped paper model. Every height band is a cut layer stacked on the one below, so
   heights can be counted; the sea is a sheet of clear resin over stepped blue depths. Rivers step down the terraces
   as little falls, trees are paper cones, peaks carry map pins, and the whole block sits on a table casting shadows. */
(function () {
  'use strict';
  const ST = (window.TERRAIN_STYLES = window.TERRAIN_STYLES || {});
  ST.terrace = function (ctx) {
    const { THREE, S, LAND, V, mergeGeometries } = ctx;
    const group = new THREE.Group(); group.visible = false; S.scene.add(group);
    const C = (c) => new THREE.Color(c);
    const SEA_LV = [-0.55, -0.36, -0.2, -0.09], LAND_LV = [0, 0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9];
    const LV = SEA_LV.concat(LAND_LV);
    const COL = ['#21506f', '#2c6688', '#3b80a1', '#579db8', '#efe3b8', '#d3e4a3', '#b9d88d', '#9fca7c', '#89bb6d', '#77a964', '#a3aa6b', '#bba878', '#b09476', '#a08c80', '#b7aea6', '#dcd7d2', '#f7f5f1'].map(C);
    const TINT = ['#ff8aa0', '#6cc0ff', '#ffd23e', '#8fe07e', '#c49cff', '#ffae5e'].map(C);
    const VS = 0.85; // a little less vertical exaggeration than the inked view: the steps do the work
    const HEMI = new THREE.HemisphereLight('#fffaf0', '#8a7d6e', 1.35), SUN = new THREE.DirectionalLight('#fff4e2', 2.1);
    SUN.position.set(-38, 70, 26); SUN.castShadow = true;
    Object.assign(SUN.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 220 });
    SUN.shadow.mapSize.set(2048, 2048); SUN.shadow.bias = -0.0006; SUN.shadow.normalBias = 0.4; SUN.shadow.radius = 3;
    group.add(HEMI, SUN, SUN.target);
    const M = {
      land: new THREE.MeshLambertMaterial({ vertexColors: true }),
      resin: new THREE.MeshPhongMaterial({ color: '#8fd3e6', transparent: true, opacity: 0.38, shininess: 90, specular: '#ffffff', depthWrite: false }),
      lake: new THREE.MeshPhongMaterial({ color: '#7cc9e6', transparent: true, opacity: 0.78, shininess: 80, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
      river: V.basic('#3a8fd2'),
      border: V.basic('#3a1d4a', { polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
      tree: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
      table: new THREE.MeshLambertMaterial({ color: '#e7dfd0' }),
      pin: new THREE.MeshLambertMaterial({ color: '#e2493f' }),
      pinStem: new THREE.MeshLambertMaterial({ color: '#d8d8d8' }),
      cursor: V.basic('#ffffff', { depthTest: false, transparent: true, opacity: 0.95 }),
      cursorInk: V.basic('#0e0a16', { depthTest: false, transparent: true, opacity: 0.9 }),
    };
    const baseY = LV[0] * 18 * VS - 2.2;
    const table = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), M.table); table.position.y = baseY - 0.02; table.receiveShadow = true; group.add(table);
    const treeGeo = new THREE.ConeGeometry(0.55, 1.6, 7).translate(0, 0.8, 0), MAXT = 4000;
    const trees = new THREE.InstancedMesh(treeGeo, M.tree, MAXT); trees.castShadow = true; trees.receiveShadow = true; trees.count = 0; group.add(trees);
    let L = null, ov = { regions: false }, cursorAt = null;

    const step = (h) => { let k = 0; while (k + 1 < LV.length && LV[k + 1] <= h) k++; return k; };
    function heightAt(x, z) {
      if (!L) return 0;
      const [gx, gy] = LAND.toGrid(L, x, z);
      if (gx < 0 || gy < 0 || gx > L.N - 1 || gy > L.N - 1) return baseY;
      const hh = LAND.sample(L, L.h, gx, gy);
      if (hh < 0) return 0.02;
      return LV[step(hh)] * L.HS * VS;
    }
    // every height band as an extruded slab: contours of the band, holes nested inside, walls one step tall
    function buildLayers() {
      const N = L.N, P = N + 2, f = new Float32Array(P * P).fill(-2);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[(y + 1) * P + x + 1] = L.h[y * N + x];
      const geos = [], tmp = new THREE.Color();
      for (let k = 0; k < LV.length; k++) {
        const lv = LV[k], y0 = k ? LV[k - 1] * L.HS * VS : baseY, y1 = lv * L.HS * VS;
        const loops = k === 0 ? [{ closed: true, area: -1, pts: [0, 0, N + 1, 0, N + 1, N + 1, 0, N + 1].map((v) => v) }] : LAND.contours(f, P, lv).map((l) => ({ closed: l.closed, area: l.area, pts: LAND.chaikin(l.pts, l.closed, 1) }));
        if (k === 0) loops[0].pts = [1, 1, 1, N, N, N, N, 1];
        for (const l of loops) l.area = areaOf(l.pts);
        for (const sh of LAND.nest(loops, 1.2)) {
          const shape = new THREE.Shape(toShape(sh.outer));
          for (const hl of sh.holes) shape.holes.push(new THREE.Path(toShape(hl)));
          const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
          g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
          // colour: the cap takes the band's colour (tinted by region when that is on), the walls a darker cut edge
          const pos = g.attributes.position, col = new Float32Array(pos.count * 3), capEnd = g.groups.length ? g.groups[0].count : pos.count;
          for (let v = 0; v < pos.count; v++) {
            tmp.copy(COL[k]);
            if (v >= capEnd) tmp.multiplyScalar(0.8);
            else if (ov.regions && k >= SEA_LV.length) { const i = LAND.cellAt(L, pos.getX(v), pos.getZ(v)); if (L.region[i] >= 0) tmp.lerp(TINT[L.regions[L.region[i]].color], 0.32); }
            col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b;
          }
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          g.deleteAttribute('uv'); g.clearGroups();
          geos.push(g);
        }
      }
      const merged = mergeGeometries(geos); geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, M.land); mesh.castShadow = true; mesh.receiveShadow = true;
      V.swap(group, 'layers', mesh);
      // the resin sea over the map's square
      const half = L.size / 2, resin = new THREE.Mesh(new THREE.BoxGeometry(L.size, 0.02 - baseY, L.size), M.resin);
      resin.position.y = (0.02 + baseY) / 2; resin.renderOrder = 3;
      V.swap(group, 'resin', resin);
      void half;
    }
    function areaOf(p) { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }
    // padded grid coordinates -> shape points; shape y is -z so the extrusion stands up the right way
    function toShape(pts) { const out = []; for (let k = 0; k < pts.length; k += 2) { const [x, z] = LAND.toWorld(L, pts[k] - 1, pts[k + 1] - 1); out.push(new THREE.Vector2(x, -z)); } return out; }
    function buildLakes() {
      const N = L.N, gl = new THREE.Group();
      for (const lk of L.lakes) {
        const m = new Float32Array(N * N); for (let i = 0; i < m.length; i++) m[i] = L.lake[i] === lk.id ? 1 : 0;
        const y = LV[step(lk.level)] * L.HS * VS + 0.3;
        for (const sh of LAND.nest(LAND.contours(m, N, 0.5).map((l) => ({ closed: l.closed, pts: LAND.chaikin(l.pts, l.closed, 2), area: 0 })).map((l) => Object.assign(l, { area: areaOf(l.pts) })), 1)) {
          const toS = (p) => { const o = []; for (let k = 0; k < p.length; k += 2) { const [x, z] = LAND.toWorld(L, p[k], p[k + 1]); o.push(new THREE.Vector2(x, -z)); } return o; };
          const shape = new THREE.Shape(toS(sh.outer)); for (const hl of sh.holes) shape.holes.push(new THREE.Path(toS(hl)));
          const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
          const mesh = new THREE.Mesh(g, M.lake); mesh.renderOrder = 2; gl.add(mesh);
        }
      }
      V.swap(group, 'lakes', gl);
    }
    function buildRivers() {
      const list = [];
      for (const r of L.rivers) for (const run of V.riverRuns(L, LAND, r)) {
        const out = []; let py = null;
        for (let k = 0; k < run.length; k += 3) {
          const x = run[k], z = run[k + 1], y = heightAt(x, z) + 0.08;
          if (py !== null && Math.abs(y - py) > 0.05) out.push(x, py, z, run[k + 2] * 1.1);
          out.push(x, y, z, run[k + 2] * 1.1); py = y;
        }
        list.push(out);
      }
      const g = V.ribbons(list), m = g ? new THREE.Mesh(g, M.river) : null;
      if (m) m.renderOrder = 4;
      V.swap(group, 'rivers', m);
    }
    function buildBorders() {
      if (!ov.regions) { V.swap(group, 'borders', null); return; }
      const g = V.ribbons(L.borders.map((b) => V.drape(L, LAND, b.pts, heightAt, 0.45, 0.12, true)), { dash: [1.1, 0.7] });
      const m = g ? new THREE.Mesh(g, M.border) : null; if (m) m.renderOrder = 5;
      V.swap(group, 'borders', m);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pv = new THREE.Vector3(), sv = new THREE.Vector3(), tc = new THREE.Color();
    const TREE = ['#4f9a4a', '#5aa84f', '#3f8a49', '#6bb25a'].map(C);
    function buildTrees() {
      const list = LAND.trees(L, 1.5, 3); let n = 0;
      for (const t of list) {
        if (n >= MAXT) break;
        q.setFromAxisAngle(up, t.r); pv.set(t.x, heightAt(t.x, t.z), t.z); sv.set(t.s * 0.8, t.s * (t.k ? 1 : 0.8), t.s * 0.8);
        trees.setMatrixAt(n, m4.compose(pv, q, sv)); trees.setColorAt(n, tc.copy(TREE[(t.k * 2 + (t.r > 3 ? 1 : 0)) % 4])); n++;
      }
      trees.count = n; trees.instanceMatrix.needsUpdate = true; if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    }
    function buildPins() {
      const gp = new THREE.Group(), stem = new THREE.CylinderGeometry(0.07, 0.07, 3, 6).translate(0, 1.5, 0), head = new THREE.SphereGeometry(0.55, 14, 10).translate(0, 3.1, 0);
      for (const p of L.peaks) {
        const [x, z] = LAND.toWorld(L, p.x, p.y), y = heightAt(x, z);
        const a = new THREE.Mesh(stem, M.pinStem), b = new THREE.Mesh(head, M.pin);
        a.position.set(x, y, z); b.position.set(x, y, z); a.castShadow = b.castShadow = true; gp.add(a, b);
      }
      V.swap(group, 'pins', gp);
    }
    function cursor(x, z, r) {
      if (x == null) { V.swap(group, 'cursor', null); cursorAt = null; return; }
      cursorAt = [x, z, r];
      const gc = new THREE.Group(), a = V.ribbon(V.ring(x, z, r, heightAt, 0.6, 0.3), { closed: true }), b = V.ribbon(V.ring(x, z, r, heightAt, 0.28, 0.35), { closed: true });
      const ma = new THREE.Mesh(a, M.cursorInk), mb = new THREE.Mesh(b, M.cursor); ma.renderOrder = 20; mb.renderOrder = 21; gc.add(ma, mb);
      V.swap(group, 'cursor', gc);
    }
    return {
      id: 'terrace', kind: '3d', builtVer: -1, heightAt,
      title: 'Terrace', blurb: 'A stepped paper model: every height band is one layer, so you can count how high ground is at a glance.',
      show(on) {
        group.visible = on;
        if (on) { S.scene.background = C('#e7dfd0'); S.scene.fog = new THREE.Fog('#e7dfd0', 220, 520); S.K.set({ method: 'hull' }); }
      },
      build(land, quick) {
        L = land; buildLayers(); buildLakes(); buildRivers(); buildBorders(); buildPins();
        if (!quick) buildTrees();
        if (cursorAt) cursor(...cursorAt);
        this.builtVer = L.ver;
      },
      overlay(o) { const was = ov.regions; ov = Object.assign({}, o); if (L && was !== ov.regions) { buildLayers(); buildBorders(); } },
      pick(cx, cy) { return V.pick(S, cx, cy, heightAt, L ? L.HS * VS * 1.2 : 30); },
      project(x, y, z) { return S.toScreen([x, y, z]); },
      cursor,
      every: 700,
      frame() {},
    };
  };
})();
