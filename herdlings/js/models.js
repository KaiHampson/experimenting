/* Herdlings — low-poly models. Built with the party-asset-lab low-poly builders and helpers (critter, tree, rock,
   coin, gem, crate + part/jitter/grp), then "baked": every part is merged into one vertex-coloured geometry plus
   one inverted-hull outline geometry. That keeps draw calls low enough for 150+ herdlings, loot and a forest. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});

  HG.makeModels = function (THREE, LP, mergeGeometries) {
    const PAL = LAB.PAL, C = LAB.col, TAU = Math.PI * 2, INK = '#1d1726';
    const { part, grp, jitter } = LP;
    const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
    const V3 = THREE.Vector3;

    const grad = new THREE.DataTexture(new Uint8Array([105, 180, 255]), 3, 1, THREE.RedFormat);
    grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
    const M = {
      toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad }),
      ink: new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }),
      grad,
    };

    // geometry → plain (non-indexed, position + normal only) so different primitives can be merged
    function plain(g) { g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }
    const tmpC = new THREE.Color(), tmpS = new V3(), tmpBox = new THREE.Box3(), tmpCen = new V3(), tmpSize = new V3();
    // Merge every coloured part under `root` into { body, line } geometries (positions in root's space).
    function bake(root, th = 0.03) {
      root.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), bodies = [], lines = [];
      root.traverse((m) => {
        if (!m.isMesh || !m.userData.c || m.userData.fx) return;
        const u = m.userData, mw = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const g = plain(m.geometry); g.applyMatrix4(mw);
        tmpC.set(u.c); if (u.em) tmpC.lerp(new THREE.Color('#ffffff'), Math.min(0.35, u.em * 0.3));
        const n = g.attributes.position.count, ca = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { ca[i * 3] = tmpC.r; ca[i * 3 + 1] = tmpC.g; ca[i * 3 + 2] = tmpC.b; }
        g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
        bodies.push(g);
        if (th && !u.noOutline && !u.add) {
          const og = plain(m.geometry); og.computeBoundingBox(); og.boundingBox.getSize(tmpSize); og.boundingBox.getCenter(tmpCen);
          m.getWorldScale(tmpS);
          const sx = 1 + th / Math.max(0.02, (tmpSize.x / 2) * Math.abs(tmpS.x)), sy = 1 + th / Math.max(0.02, (tmpSize.y / 2) * Math.abs(tmpS.y)), sz = 1 + th / Math.max(0.02, (tmpSize.z / 2) * Math.abs(tmpS.z));
          og.applyMatrix4(new THREE.Matrix4().makeTranslation(tmpCen.x * (1 - sx), tmpCen.y * (1 - sy), tmpCen.z * (1 - sz)).multiply(new THREE.Matrix4().makeScale(sx, sy, sz)));
          og.applyMatrix4(mw); lines.push(og);
        }
      });
      const body = bodies.length ? mergeGeometries(bodies) : null, line = lines.length ? mergeGeometries(lines) : null;
      bodies.forEach((g) => g.dispose()); lines.forEach((g) => g.dispose());
      if (body) body.computeBoundingBox();
      return { body, line };
    }
    // baked pair → a Group with a toon mesh and its outline
    function meshPair(b, shadow = true) {
      const g = new THREE.Group();
      if (b.body) { const m = new THREE.Mesh(b.body, M.toon); m.castShadow = shadow; m.receiveShadow = true; g.add(m); }
      if (b.line) g.add(new THREE.Mesh(b.line, M.ink));
      return g;
    }
    const bakeGroup = (build, th) => { const root = new THREE.Group(); build(root); return bake(root, th); };

    /* ---------- herdlings (from the lab's critter builder) ---------- */
    function species(sp) {
      const P = Object.assign({}, sp.model), o = LP.builders.critter.build(P), ph = (P.seed % 100) / 15;
      o.update((Math.PI / 2 - ph) / 2.6 + 3.4 * 2); // rest pose: top of the hop, eyes open
      o.g.traverse((m) => { if (m.isMesh && m.parent && m.parent.scale.y < 0.5) m.parent.scale.y = 1; });
      const b = bake(o.g, 0.075);
      const bb = b.body.boundingBox;
      return Object.assign(b, { h: bb.max.y });
    }

    /* ---------- keeper: the player character ---------- */
    function keeper(team) {
      const tc = team.color, td = team.dark;
      const body = bakeGroup((g) => {
        for (const s of [-1, 1]) part(g, jitter(new THREE.BoxGeometry(0.22, 0.2, 0.34), 0.02, s + 3), '#3a3150', { p: [s * 0.17, 0.1, 0.04] });
        part(g, jitter(new THREE.CylinderGeometry(0.33, 0.6, 0.98, 7), 0.03, 7), tc, { p: [0, 0.66, 0] });
        part(g, new THREE.CylinderGeometry(0.605, 0.62, 0.1, 7), td, { p: [0, 0.2, 0], noOutline: true });
        part(g, new THREE.CylinderGeometry(0.36, 0.36, 0.08, 7), '#fcefd4', { p: [0, 1.12, 0], noOutline: true });
        part(g, jitter(new THREE.BoxGeometry(0.52, 0.56, 0.3), 0.03, 5), 'brown', { p: [0, 0.82, -0.42] });
        part(g, new THREE.CylinderGeometry(0.14, 0.14, 0.62, 7), 'tan', { p: [0, 1.15, -0.44], r: [0, 0, Math.PI / 2] });
        part(g, new THREE.CapsuleGeometry(0.09, 0.28, 2, 6), tc, { p: [-0.5, 0.8, 0.05], r: [0.2, 0, 0.35] });
      });
      const head = bakeGroup((g) => {
        part(g, jitter(ico(0.37, 1), 0.03, 9), 'skin');
        for (const s of [-1, 1]) { part(g, ico(0.075, 1), INK, { p: [s * 0.14, 0.04, 0.32], noOutline: true }); part(g, ico(0.06, 0), '#f59a9a', { p: [s * 0.22, -0.08, 0.27], s: [1, 0.6, 0.5], noOutline: true }); }
        part(g, ico(0.07, 0), '#e8a87c', { p: [0, -0.04, 0.37], noOutline: true });
        part(g, new THREE.CylinderGeometry(0.66, 0.7, 0.07, 12), td, { p: [0, 0.2, 0] });
        part(g, jitter(new THREE.CylinderGeometry(0.27, 0.36, 0.4, 8), 0.02, 4), td, { p: [0, 0.42, 0] });
        part(g, new THREE.CylinderGeometry(0.37, 0.375, 0.1, 8), '#fcefd4', { p: [0, 0.28, 0], noOutline: true });
        part(g, new THREE.ConeGeometry(0.06, 0.5, 4), tc, { p: [0.28, 0.5, -0.1], r: [0.3, 0, -0.5] });
      });
      const arm = bakeGroup((g) => {
        part(g, new THREE.CapsuleGeometry(0.09, 0.28, 2, 6), tc, { p: [0, -0.12, 0], r: [0.25, 0, -0.25] });
        part(g, new THREE.CylinderGeometry(0.04, 0.05, 1.75, 5), 'bark', { p: [0.08, 0.36, 0.14] });
        part(g, new THREE.TorusGeometry(0.13, 0.035, 4, 8), '#ffc533', { p: [0.08, 1.2, 0.14], r: [Math.PI / 2, 0, 0], noOutline: true });
      });
      const root = new THREE.Group(), bodyG = meshPair(body), headG = meshPair(head), armG = meshPair(arm);
      headG.position.set(0, 1.42, 0); armG.position.set(0.5, 0.92, 0.08);
      const orb = new THREE.Mesh(ico(0.16, 1), new THREE.MeshBasicMaterial({ color: tc }));
      orb.position.set(0.08, 1.3, 0.14); armG.add(orb);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      orb.add(glow);
      const tilt = new THREE.Group(); tilt.add(bodyG, headG, armG); root.add(tilt);
      return { g: root, tilt, head: headG, arm: armG, orb, glow };
    }

    /* ---------- nest: a hollow stump with the team's banner ---------- */
    function nest(team, face) {
      const b = bakeGroup((g) => {
        part(g, jitter(new THREE.CylinderGeometry(1.65, 2.05, 1.5, 11, 2), 0.1, 31), 'bark', { p: [0, 0.75, 0] });
        part(g, jitter(new THREE.CylinderGeometry(1.72, 1.72, 0.2, 11), 0.05, 32), 'moss', { p: [0, 1.5, 0] });
        part(g, new THREE.CylinderGeometry(1.34, 1.34, 0.22, 11), '#3a2a20', { p: [0, 1.53, 0], noOutline: true });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; part(g, jitter(new THREE.ConeGeometry(0.32, 1.1, 5), 0.05, i), C.shift(PAL.bark, -0.05), { p: [Math.cos(a) * 1.95, 0.2, Math.sin(a) * 1.95], r: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1] }); }
        const door = grp(g); door.rotation.y = Math.PI / 2 - face;
        part(door, new THREE.CylinderGeometry(0.55, 0.55, 0.3, 10, 1, false, 0, Math.PI), '#2a1c14', { p: [0, 0.35, 1.92], r: [Math.PI / 2, 0, Math.PI / 2], noOutline: true });
        part(door, new THREE.BoxGeometry(1.1, 0.4, 0.3), '#2a1c14', { p: [0, 0.18, 1.92], noOutline: true });
        part(g, new THREE.CylinderGeometry(0.05, 0.06, 2.6, 5), 'bark', { p: [1.0, 2.6, -0.6] });
        part(g, LP.prism([[0, 0], [1.1, -0.28], [0, -0.62]], 0.06), team.color, { p: [1.03, 3.85, -0.6] });
        part(g, ico(0.09, 0), '#ffc533', { p: [1.0, 3.92, -0.6], noOutline: true });
        for (const [x, z, s] of [[-1.5, 1.2, 1], [-1.75, 0.5, 0.7]]) { part(g, new THREE.CylinderGeometry(0.06, 0.08, 0.3 * s, 5), 'cream', { p: [x, 1.6 + 0.15 * s, z] }); part(g, new THREE.SphereGeometry(0.24 * s, 8, 4, 0, TAU, 0, Math.PI / 2), 'red', { p: [x, 1.72 + 0.3 * s, z] }); }
      }, 0.04);
      const g = meshPair(b);
      const pad = new THREE.Mesh(new THREE.RingGeometry(2.25, 2.7, 40), new THREE.MeshBasicMaterial({ color: team.color, transparent: true, opacity: 0.55, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04; g.add(pad);
      return { g, pad };
    }

    /* ---------- loot (instanced per kind) ---------- */
    function loot(kind) {
      const root = new THREE.Group();
      if (kind === 'berry') {
        part(root, jitter(ico(0.3, 1), 0.04, 3), '#e2373f', { p: [0, 0.3, 0] });
        part(root, ico(0.07, 0), '#ffffff', { p: [0.12, 0.44, 0.18], noOutline: true });
        part(root, new THREE.CylinderGeometry(0.025, 0.03, 0.18, 4), '#4a3020', { p: [0, 0.62, 0], noOutline: true });
      } else if (kind === 'coin' || kind === 'gem' || kind === 'biggem') {
        const o = LP.build(kind === 'coin' ? 'coin' : 'gem', kind === 'coin' ? { metal: 'gold', emblem: 'star', seed: 5 } : { color: kind === 'gem' ? 'sky' : 'pink', cut: kind === 'gem' ? 'brilliant' : 'drop', seed: 9 }, 'flat');
        o.update(0); o.g.traverse((m) => { if (m.isMesh && m.userData.add) m.userData.fx = true; });
        const s = kind === 'coin' ? 0.62 : kind === 'gem' ? 0.66 : 1.15;
        o.g.scale.setScalar(s); o.g.position.y = kind === 'coin' ? -0.25 : -0.3 * s; root.add(o.g);
      } else if (kind === 'trophy') {
        const prof = [[0, 0], [0.48, 0], [0.48, 0.1], [0.2, 0.18], [0.12, 0.5], [0.2, 0.62], [0.5, 0.82], [0.58, 1.3], [0.5, 1.32], [0.42, 0.92], [0, 0.84]].map(([x, y]) => new THREE.Vector2(x, y));
        part(root, new THREE.LatheGeometry(prof, 10), 'gold');
        for (const s of [-1, 1]) part(root, new THREE.TorusGeometry(0.22, 0.06, 4, 8, Math.PI), 'gold', { p: [s * 0.56, 1.0, 0], r: [0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2] });
        part(root, LP.prism(LAB.geo.star(0, 0, 0.2, 0.09, 5).map(([x, y]) => [x, -y]), 0.05), '#fff3b0', { p: [0, 1.0, 0.5], noOutline: true });
        root.scale.setScalar(1.15);
      } else if (kind === 'shell') {
        part(root, jitter(new THREE.SphereGeometry(0.75, 8, 4, 0, TAU, 0, Math.PI / 2), 0.05, 4), '#8a3550', { s: [1, 0.7, 1.2] });
        for (let i = 0; i < 5; i++) { const a = i * 1.3; part(root, ico(0.12, 0), '#fcefd4', { p: [Math.cos(a) * 0.4, 0.38 + (i % 2) * 0.08, Math.sin(a) * 0.5], s: [1, 0.4, 1], noOutline: true }); }
      }
      return bake(root, 0.05);
    }
    function crate(kind) {
      const o = LP.build('crate', { kind: kind === 'gift' ? 'gift' : 'wood', color: 'pink', seed: 3 }, 'flat'); o.update(0);
      o.g.scale.setScalar(0.72);
      const r = new THREE.Group(); r.add(o.g); return bake(r, 0.04);
    }

    /* ---------- beast: the Grumblebug ---------- */
    function beast() {
      const body = bakeGroup((g) => {
        part(g, jitter(new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2), 0.07, 8), '#8a3550', { p: [0, 0.35, -0.1], s: [1.05, 0.85, 1.25] });
        part(g, new THREE.CylinderGeometry(1.0, 0.9, 0.3, 10), '#4a2236', { p: [0, 0.32, -0.1], s: [1.05, 1, 1.25] });
        part(g, new THREE.BoxGeometry(0.12, 0.08, 2.3), '#5c2038', { p: [0, 1.2, -0.1], noOutline: true });
        for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.4, y = 0.75 + (i % 3) * 0.12; part(g, ico(0.15, 0), '#fcefd4', { p: [Math.cos(a) * 0.62, y, Math.sin(a) * 0.75 - 0.1], s: [1, 0.45, 1], noOutline: true }); }
        part(g, jitter(ico(0.5, 1), 0.04, 9), '#3a2440', { p: [0, 0.5, 1.2] });
        for (const s of [-1, 1]) {
          part(g, ico(0.14, 1), '#ffd23e', { p: [s * 0.24, 0.72, 1.56], em: 0.6 });
          part(g, ico(0.065, 1), INK, { p: [s * 0.25, 0.74, 1.68], noOutline: true });
          part(g, new THREE.ConeGeometry(0.09, 0.62, 5), '#fcefd4', { p: [s * 0.22, 0.32, 1.78], r: [Math.PI / 2 + 0.2, 0, -s * 0.5] });
          part(g, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 4), INK, { p: [s * 0.22, 1.05, 1.42], r: [0.6, 0, s * 0.35], noOutline: true });
        }
      }, 0.05);
      const leg = bakeGroup((g) => { part(g, new THREE.CylinderGeometry(0.07, 0.05, 0.75, 5), '#3a2440', { p: [0.32, -0.12, 0], r: [0, 0, 1.1] }); }, 0.03);
      const g = new THREE.Group(), bodyG = meshPair(body), legs = [];
      g.add(bodyG);
      for (let i = 0; i < 6; i++) { const s = i < 3 ? 1 : -1, l = meshPair(leg); l.position.set(s * 0.95, 0.45, -0.7 + (i % 3) * 0.6); l.rotation.y = s > 0 ? 0 : Math.PI; g.add(l); legs.push(l); }
      const bar = new THREE.Group(), bg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.18), new THREE.MeshBasicMaterial({ color: INK, depthTest: false, transparent: true }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.1), new THREE.MeshBasicMaterial({ color: '#ec4d5c', depthTest: false, transparent: true }));
      fg.position.z = 0.001; bg.renderOrder = fg.renderOrder = 10; bar.add(bg, fg); bar.position.y = 2.3;
      return { g, body: bodyG, legs, bar, fg };
    }

    /* ---------- obstacles ---------- */
    function bramble(b, seed) {
      const r = LAB.rng(seed);
      return meshPair(bakeGroup((g) => {
        for (const [x, z] of b.cells) {
          const cx = x + 0.5 - b.x, cz = z + 0.5 - b.z;
          for (let k = 0; k < 3; k++) {
            const st = grp(g, [cx + r.f(-0.3, 0.3), 0, cz + r.f(-0.3, 0.3)]); st.rotation.set(r.f(-0.5, 0.5), r.f(0, 3), r.f(-0.5, 0.5));
            const L = r.f(1.1, 1.8);
            part(st, new THREE.CylinderGeometry(0.05, 0.1, L, 5), '#6b3f5a', { p: [0, L / 2, 0] });
            for (let t = 0; t < 3; t++) part(st, new THREE.ConeGeometry(0.05, 0.22, 4), '#f3e6c8', { p: [0.07, L * (0.25 + t * 0.25), 0], r: [0, t * 2, -Math.PI / 2], noOutline: true });
          }
          part(g, jitter(ico(0.42, 0), 0.12, x * 7 + z), '#3d6b3a', { p: [cx, 0.5 + r.f(0, 0.4), cz], s: [1, 0.8, 1] });
          if (r.chance(0.5)) part(g, ico(0.1, 0), '#4a2a8a', { p: [cx + 0.25, 0.9, cz + 0.2], noOutline: true });
        }
      }, 0.03));
    }
    function gate(p) {
      const horiz = p.side === 'N' || p.side === 'S';
      return meshPair(bakeGroup((g) => {
        for (let i = 0; i < 2; i++) for (const y of [0.55, 1.25, 1.9]) part(g, jitter(new THREE.BoxGeometry(horiz ? 1.0 : 0.16, 0.22, horiz ? 0.16 : 1.0), 0.03, i + y * 10), 'tan', { p: [horiz ? (i - 0.5) : 0, y, horiz ? 0 : (i - 0.5)] });
        for (const s of [-1, 0, 1]) part(g, jitter(new THREE.BoxGeometry(0.2, 2.3, 0.2), 0.03, s + 9), 'bark', { p: [horiz ? s : 0, 1.15, horiz ? 0 : s] });
        part(g, new THREE.BoxGeometry(horiz ? 1.6 : 0.18, 0.18, horiz ? 0.18 : 1.6), 'brown', { p: [0, 1.25, 0], r: horiz ? [0, 0, 0.75] : [0.75, 0, 0] });
      }, 0.03));
    }
    function lever() {
      const post = meshPair(bakeGroup((g) => { part(g, jitter(new THREE.BoxGeometry(0.34, 0.5, 0.34), 0.03, 2), 'slate', { p: [0, 0.25, 0] }); }, 0.03));
      const arm = meshPair(bakeGroup((g) => { part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5), 'bark', { p: [0, 0.45, 0] }); part(g, ico(0.13, 1), '#ec4d5c', { p: [0, 0.92, 0] }); }, 0.03));
      arm.position.y = 0.45; post.add(arm);
      return { g: post, arm };
    }

    /* ---------- static scenery: everything that never moves, merged into one pair of meshes ---------- */
    function scenery(S) {
      const root = new THREE.Group(), r = LAB.rng(S.W * 31 + S.H);
      const tree = (x, z, type, s, seed) => { const o = LP.builders.tree.build({ type, leaves: type === 'pine' ? 'green' : r.pick(['leaf', 'green', 'moss', 'leaf', 'lime']), height: r.f(0.9, 1.2), seed }); o.g.scale.setScalar(1.55 * s); o.g.position.set(x, 0, z); o.g.rotation.y = r.f(0, TAU); root.add(o.g); };
      for (const t of S.trees) tree(t.x, t.z, t.type, t.s, t.seed);
      for (const k of S.rocks) { const o = LP.builders.rock.build({ kind: k.ring ? 'boulder' : r.pick(['boulder', 'pile', 'boulder']), stone: k.ring ? 'stone' : r.pick(['stone', 'slate', 'tan']), gem: 'teal', moss: r.chance(0.4), seed: r.i(1, 9999) }); o.g.scale.set(k.s * (k.ring ? 1.25 : 1.5), k.s * (k.ring ? 2.1 : 1.5), k.s * (k.ring ? 1.25 : 1.5)); o.g.position.set(k.x, 0, k.z); o.g.rotation.y = r.f(0, TAU); root.add(o.g); }
      for (const [x, z] of S.hedges) {
        part(root, jitter(new THREE.BoxGeometry(1.02, 2.0, 1.02, 1, 2, 1), 0.06, x * 13 + z), '#3f8f46', { p: [x + 0.5, 1.0, z + 0.5] });
        part(root, jitter(ico(0.48, 0), 0.12, x * 7 + z * 3), r.pick(['#4fa356', '#47984e']), { p: [x + 0.5 + r.f(-0.15, 0.15), 2.05, z + 0.5 + r.f(-0.15, 0.15)], s: [1.1, 0.7, 1.1] });
        if (r.chance(0.25)) part(root, ico(0.08, 0), r.pick(['#ffffff', '#ffd23e', '#f566b4']), { p: [x + 0.5 + r.f(-0.5, 0.5), r.f(0.6, 1.8), z + (r.chance(0.5) ? -0.02 : 1.02)], noOutline: true });
      }
      // border forest, packed around the playing field
      const W = S.W, H = S.H, ring = [];
      for (let x = -4; x <= W + 4; x += 2.3) ring.push([x, r.f(-4.5, 1.4)], [x, H - r.f(-4.5, 1.4)], [x + 1.1, r.f(-9, -4.6)], [x + 1.1, H + r.f(4.6, 9)]);
      for (let z = 1; z <= H - 1; z += 2.3) ring.push([r.f(-4.5, 1.4), z], [W - r.f(-4.5, 1.4), z], [r.f(-9, -4.6), z + 1.1], [W + r.f(4.6, 9), z + 1.1]);
      for (const [x, z] of ring) tree(x, z, r.chance(0.55) ? 'pine' : 'round', r.f(1.0, 1.45), r.i(1, 99999));
      // grass tufts and flowers
      for (let i = 0; i < W * H / 14; i++) {
        const x = r.f(2.5, W - 2.5), z = r.f(2.5, H - 2.5); if (S.cellAt(x, z) !== 0) continue;
        if (S.teams.some((t) => Math.hypot(t.nest.x - x, t.nest.z - z) < 3.2)) continue;
        if (r.chance(0.8)) for (let k = 0; k < 3; k++) part(root, new THREE.ConeGeometry(0.06, r.f(0.25, 0.45), 3), r.pick(['#3f9a3c', '#5bb04a', '#4ca843']), { p: [x + r.f(-0.15, 0.15), 0.15, z + r.f(-0.15, 0.15)], r: [r.f(-0.3, 0.3), 0, r.f(-0.3, 0.3)], noOutline: true });
        else { part(root, new THREE.CylinderGeometry(0.015, 0.015, 0.3, 3), '#3f9a3c', { p: [x, 0.15, z], noOutline: true }); part(root, ico(0.08, 0), r.pick(['#ffffff', '#ffd23e', '#f566b4', '#48b4f2']), { p: [x, 0.32, z], noOutline: true }); }
      }
      // wild camps sit in little straw rings
      for (const c of S.camps) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; part(root, new THREE.ConeGeometry(0.12, 0.4, 4), '#e3c27c', { p: [c.x + Math.cos(a) * 1.25, 0.12, c.z + Math.sin(a) * 1.25], r: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], noOutline: true }); }
      return meshPair(bake(root, 0.04));
    }

    return { M, bake, meshPair, species, keeper, nest, loot, crate, beast, bramble, gate, lever, scenery };
  };
})();
