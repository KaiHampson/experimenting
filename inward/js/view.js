/* Inward prototype: view.js
   The 3D orrery for a running match. It reads the rules engine's state every frame and never changes it.
   Built from the art kit (../inward-kit/js): worlds, homes, instanced fleets, raiders, convoys, the Lantern Ring. */
(function () {
  'use strict';
  const IW = window.INWARD;

  IW.makeView = function (THREE, libs, SIM, s0, o) {
    let s = s0, me = o.me; // rebound by setState when a new match starts on the same layout
    const V3 = THREE.Vector3, $ = (id) => document.getElementById(id);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    $('stage').appendChild(renderer.domElement);
    const K = IW.makeInk(THREE, libs), SH = IW.makeShips(K), SP = IW.makeSpace(K, SH), PAL = IW.PAL;
    K.set({ px: 2.4, lod: [10, 24] });
    const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.space);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900); camera.layers.enable(K.LAYER_FX);
    const controls = new libs.OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enableDamping: true, maxPolarAngle: Math.PI * 0.47, minDistance: 10, maxDistance: 110, enablePan: true, screenSpacePanning: false });

    // light and sky
    scene.add(new THREE.HemisphereLight('#c9dcff', '#3a2150', 1.3));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.2); sun.position.set(6, 12, 7); scene.add(sun);
    scene.add(new THREE.PointLight('#ffcf8a', 1.6, 0, 0));
    scene.add(SP.backdrop(), SP.stars(), SP.orbitLines(SIM.RINGS.map((r) => r.r)));

    // sim (x, y) in months-and-orbit units maps to the scene's x and -z, so orbits turn counter-clockwise seen from above
    const P = (xy, y = 0, out = new V3()) => out.set(xy[0], y, -xy[1]);

    // the black hole and the Lantern Ring around it
    const hole = SP.blackHole(1.2); scene.add(hole.group);
    const RING_R = 5.6, seg = [];
    for (let k = 0; k < SIM.C.segments; k++) {
      const a = (k * Math.PI * 2) / SIM.C.segments, arc = (Math.PI * 2) / SIM.C.segments - 0.08;
      const off = K.meshes(SP.ringSegment(RING_R, arc, false)), on = K.meshes(SP.ringSegment(RING_R, arc, true));
      off.rotation.y = on.rotation.y = a; on.visible = false; scene.add(off, on); seg.push({ off, on });
    }

    // the Belt: instanced asteroids that turn with it
    const belt = new THREE.Group(); scene.add(belt);
    { const ast = K.fleet(SP.asteroid(5), 200), R = IW.rng(9), m = new THREE.Matrix4(), sc = new V3();
      for (let i = 0; i < 200; i++) { const a = R.f(0, Math.PI * 2), r = R.f(12.6, 15.4); m.makeRotationFromEuler(new THREE.Euler(R.f(0, 6), R.f(0, 6), R.f(0, 6))); m.scale(sc.setScalar(R.f(0.22, 0.6))); m.setPosition(Math.cos(a) * r, R.f(-0.35, 0.35), Math.sin(a) * r); ast.set(i, m); }
      ast.commit(); belt.add(ast.group); }

    // worlds
    const SIZE = { gas: 1.25, moon: 0.55, ice: 0.62, garden: 0.78, ruins: 0.72, lava: 0.6 };
    const stationB = SIM.FACTIONS.map((f) => SP.station(f.color));
    const W = s0.worlds.map((w) => {
      const pl = SP.planet(w.type, w.id * 7 + 3, { radius: SIZE[w.type], blight: w.blight }); scene.add(pl.group);
      const nest = K.meshes(SH.bake('nest', { seed: 30 + w.id })); nest.scale.setScalar(0.42); nest.visible = false; scene.add(nest);
      return { w, pl, r: SIZE[w.type], nest, stn: null, owner: -1, spin: 0.15 + (w.id % 5) * 0.04 };
    });
    // homes: the faction's world type, with its station always in orbit and a coloured ring under it
    const H = s0.players.map((p) => {
      const pl = SP.planet(p.world, 101 + p.id * 13, { radius: 1.05, blight: 0 }); scene.add(pl.group);
      const stn = K.meshes(stationB[p.id]); stn.scale.setScalar(0.55); scene.add(stn);
      const halo = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.75, 48), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      halo.rotation.x = -Math.PI / 2; halo.layers.set(K.LAYER_FX); scene.add(halo);
      return { p, pl, stn, halo };
    });
    // your reach: a ring around your home with the radius you can launch to
    const reach = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 160), new THREE.MeshBasicMaterial({ color: s.players[me].color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    reach.rotation.x = -Math.PI / 2; reach.layers.set(K.LAYER_FX); scene.add(reach);
    // selection: a brass hoop round the chosen world
    const hoop = K.meshes(K.model((g) => K.part(g, K.geo.torus(1, 0.07, 4, 40), PAL.brass, { r: [K.X, 0, 0] }))); hoop.visible = false; scene.add(hoop);
    let selected = null;

    /* ---------- fleets: one instanced fleet per faction and model, rebuilt when a technology raises the Ship's tier ----------
       A Ship is drawn with the kit's Dart, a Settler with its Tender; a trade convoy is a Skiff and a Ring segment a Ringwright */
    const MODEL = { ship: 'dart', settler: 'tender', convoy: 'skiff', segment: 'ringwright' };
    const MAX = 90, fleets = {};
    function fleetOf(pid, k) {
      const tier = k === 'ship' ? SIM.tierOf(s.players[pid], k) : 1, key = pid + ':' + k;
      let f = fleets[key];
      if (!f || f.tier !== tier) {
        if (f) scene.remove(f.f.group);
        f = fleets[key] = { tier, n: 0, f: K.fleet(SH.bake(MODEL[k], { tier, color: s.players[pid].color }), MAX) };
        scene.add(f.f.group);
      }
      return f;
    }
    const raiders = K.fleet(SH.bake('raider', { seed: 4 }), 80); scene.add(raiders.group);
    const mtx = new THREE.Matrix4(), up = new V3(0, 1, 0), tmp = new V3(), sc = new V3(), a0 = new V3(), a1 = new V3(), dir = new V3();
    function put(F, pos, d, scale) {
      if (F.n >= MAX) return;
      if (d.lengthSq() < 1e-9) d.set(0, 0, 1);
      mtx.lookAt(tmp.copy(pos).add(d), pos, up); mtx.scale(sc.set(scale, scale, scale)); mtx.setPosition(pos); F.f.set(F.n++, mtx);
    }
    const SHIP_S = 0.24, golden = 2.39996;
    // a ship's spot in a loose formation, from its index
    const slot = (i) => [Math.cos(i * golden) * (0.25 + 0.09 * Math.sqrt(i)), Math.sin(i * 1.7) * 0.18, Math.sin(i * golden) * (0.25 + 0.09 * Math.sqrt(i))];
    function pathPoint(from, to, u, lift, out) { out.set(from[0] + (to[0] - from[0]) * u, Math.sin(Math.PI * u) * lift, -(from[1] + (to[1] - from[1]) * u)); return out; }
    function drawFleets(t) {
      for (const k in fleets) fleets[k].n = 0;
      // at home: guards on a tight, quick orbit; miners further out and slower, dipping toward the rocks; Settlers between
      s.players.forEach((p, pid) => {
        const hp = P(SIM.homePos(p, s.t, s), 0, a0), g = SIM.guards(p);
        const bands = [['ship', Math.min(24, g), 1.75, 0.5, 0.06], ['settler', Math.min(5, p.ships.settler), 2.25, 0.3, 0.1], ['ship', Math.min(24, p.mine), 2.8, 0.16, 0.32]];
        bands.forEach(([k, n, r, w, bob], band) => {
          if (!n) return;
          const F = fleetOf(pid, k);
          for (let i = 0; i < n; i++) {
            const a = t * w + (i / n) * Math.PI * 2 + band * 1.3, y = Math.sin(a * 3 + i) * bob;
            a1.set(hp.x + Math.cos(a) * r, y, hp.z + Math.sin(a) * r); dir.set(-Math.sin(a), 0, Math.cos(a));
            put(F, a1, dir, SHIP_S);
          }
        });
      });
      // on missions: along the transfer arc, or circling the target while they wait or burn
      for (const m of s.missions) {
        if (m.raid) continue;
        const pid = m.owner; let center = null, u = 0;
        if (m.phase === 'out' || m.phase === 'back') {
          u = Math.min(1, Math.max(0, (s.t - m.t0) / Math.max(1e-6, m.t1 - m.t0)));
          let to = m.to;
          if (m.target === 'horizon' && m.phase === 'out') { const L = Math.hypot(m.from[0], m.from[1]) || 1; to = [(m.from[0] / L) * RING_R, (m.from[1] / L) * RING_R]; }
          pathPoint(m.from, to, u, 1.6, a0); pathPoint(m.from, to, Math.min(1, u + 0.01), 1.6, a1); dir.subVectors(a1, a0).normalize();
        } else center = P(SIM.worldPos(s.worlds[m.target], s.t), 0, a0);
        let idx = 0;
        const parts = SIM.KINDS.map((k) => [k, Math.min(30, m.ships[k] || 0)]); if (m.segment) parts.unshift(['segment', 1]);
        for (const [k, n] of parts) {
          if (!n) continue;
          const F = fleetOf(pid, k);
          for (let i = 0; i < n; i++, idx++) {
            if (center) { const a = t * 0.8 + idx * 0.7, r = W[m.target].r + 0.9 + (idx % 3) * 0.25; a1.set(center.x + Math.cos(a) * r, 0.3 + Math.sin(idx) * 0.2, center.z + Math.sin(a) * r); dir.set(-Math.sin(a), 0, Math.cos(a)); put(F, a1, dir, SHIP_S); }
            else { const q = slot(idx); a1.set(a0.x + q[0], a0.y + q[1], a0.z + q[2]); put(F, a1, dir, SHIP_S); }
          }
        }
      }
      // convoys: one Skiff per shipment, in the sender's colour
      for (const c of s.convoys) {
        const F = fleetOf(c.from, 'convoy'), u = Math.min(1, Math.max(0, (s.t - c.t0) / Math.max(1e-6, c.t1 - c.t0)));
        const A = SIM.homePos(s.players[c.from], s.t, s), B = SIM.homePos(s.players[c.to], s.t, s);
        pathPoint(A, B, u, 2.4, a0); pathPoint(A, B, Math.min(1, u + 0.01), 2.4, a1); dir.subVectors(a1, a0).normalize(); put(F, a0, dir, SHIP_S * 1.1);
      }
      for (const k in fleets) { const F = fleets[k]; F.f.show(F.n); F.f.commit(); }
      // raids: Scourge raiders from the Nest to the victim's home
      let n = 0;
      for (const m of s.missions) {
        if (!m.raid) continue;
        const u = Math.min(1, Math.max(0, (s.t - m.t0) / Math.max(1e-6, m.t1 - m.t0))), cnt = Math.max(2, Math.min(10, Math.round(m.strength / 5)));
        pathPoint(m.fromPos, m.to, u, 0.8, a0); pathPoint(m.fromPos, m.to, Math.min(1, u + 0.01), 0.8, a1); dir.subVectors(a1, a0).normalize();
        for (let i = 0; i < cnt && n < 80; i++) { const q = slot(i); a1.set(a0.x + q[0] * 1.4, a0.y + q[1], a0.z + q[2] * 1.4); mtx.lookAt(tmp.copy(a1).add(dir), a1, up); mtx.scale(sc.setScalar(0.3)); mtx.setPosition(a1); raiders.set(n++, mtx); }
      }
      raiders.show(n); raiders.commit();
    }

    /* ---------- flashes: a quick burst where a battle or a burn happens ---------- */
    const flashes = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.layers.set(K.LAYER_FX); m.visible = false; scene.add(m); return { m, t0: -9 }; });
    let clock = 0;
    function flash(at, color, size = 2.6) {
      const f = flashes.reduce((a, b) => (a.t0 < b.t0 ? a : b));
      f.t0 = clock; f.size = size; f.at = at; f.m.material.color.set(color); f.m.visible = true;
    }
    const flashAt = (what) => (what.world != null ? () => P(SIM.worldPos(s.worlds[what.world], s.t), 0.3, new V3()) : () => P(SIM.homePos(s.players[what.home], s.t, s), 0.3, new V3()));

    /* ---------- labels ---------- */
    const box = $('labels'), lp = new V3();
    const labels = [
      ...H.map((h) => ({ kind: 'home', id: h.p.id, el: null, key: '', imp: 3 })),
      ...W.map((x) => ({ kind: 'world', id: x.w.id, el: null, key: '', imp: 0 })),
    ];
    for (const L of labels) { L.el = document.createElement('div'); L.el.className = 'lbl'; box.appendChild(L.el); }
    function labelText(L) {
      if (L.kind === 'home') {
        const p = s.players[L.id], you = L.id === me;
        L.imp = 4; L.color = p.color;
        return `${p.name}${you ? ' (you)' : ''}<small>${p.fallen ? 'fallen' : `home ${Math.round(p.integrity)}%`}</small>`;
      }
      // at a glance only Nests and held worlds are labelled, on one line; the rest appear when zoomed in or chosen
      const w = s.worlds[L.id], sel = selected === L.id;
      let sub;
      if (w.nest) { sub = `Nest ${SIM.nestStrength(s, w)}`; L.imp = 2; L.color = '#ff3fb4'; }
      else if (w.owner >= 0) { sub = s.players[w.owner].name; L.imp = 1.5; L.color = s.players[w.owner].color; }
      else if (w.blight > 0) { sub = `Blight ${Math.round(w.blight * 100)}%`; L.imp = 1; L.color = '#b45cff'; }
      else { sub = 'clean'; L.imp = 0.5; L.color = null; }
      if (sel) { L.imp = 5; return `${w.name}<small>${sub}</small>`; }
      return `${w.name} <span class="muted">· ${sub}</span>`;
    }
    let lastLabels = 0;
    function drawLabels(now) {
      const w = innerWidth, h = innerHeight, todo = [], small = w < 700, dist = camera.position.distanceTo(controls.target);
      const refresh = now - lastLabels > 250; if (refresh) lastLabels = now;
      for (const L of labels) {
        if (refresh) { const k = labelText(L); if (k !== L.key) { L.key = k; L.el.innerHTML = k; L.el.style.borderColor = L.color || ''; L.el.classList.toggle('home', L.kind === 'home'); L._w = L.el.offsetWidth; L._h = L.el.offsetHeight; } }
        const pos = L.kind === 'home' ? P(SIM.homePos(s.players[L.id], s.t, s), 0, lp) : P(SIM.worldPos(s.worlds[L.id], s.t), 0, lp);
        const r = L.kind === 'home' ? 1.05 : W[L.id].r;
        pos.y += r + 0.35; pos.project(camera);
        const vis = pos.z < 1 && Math.abs(pos.x) < 1.05 && Math.abs(pos.y) < 1.05 && (L.imp >= (small ? 2 : 1.5) || dist < (small ? 30 : 42));
        if (!vis) { L.el.style.display = 'none'; continue; }
        todo.push({ L, x: ((pos.x + 1) / 2) * w, y: ((1 - pos.y) / 2) * h - (L._h || 30) });
      }
      // the most important label keeps its spot; others slide up out of the way, or hide if they still collide
      todo.sort((a, b) => b.L.imp - a.L.imp);
      const placed = [];
      for (const T of todo) {
        const r = { x0: T.x - (T.L._w || 60) / 2, x1: T.x + (T.L._w || 60) / 2, y0: T.y, y1: T.y + (T.L._h || 30) };
        const hitOf = () => placed.find((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0);
        let hit = hitOf();
        for (let k = 0; k < 3 && hit; k++) { const d = hit.y0 - r.y1 - 2; r.y0 += d; r.y1 += d; hit = hitOf(); }
        if (hit && T.L.imp < 3) { T.L.el.style.display = 'none'; continue; }
        placed.push(r); T.L.el.style.display = ''; T.L.el.style.left = T.x + 'px'; T.L.el.style.top = r.y0 + 'px';
      }
    }

    /* ---------- picking: the nearest world or home to a tap, by screen distance ---------- */
    function pick(cx, cy) {
      const rect = renderer.domElement.getBoundingClientRect(); let best = null;
      const test = (kind, id, xy, r) => {
        P(xy, 0, lp); const c = lp.clone(); lp.project(camera); if (lp.z > 1) return;
        const sx = ((lp.x + 1) / 2) * rect.width + rect.left, sy = ((1 - lp.y) / 2) * rect.height + rect.top;
        const e = c.add(tmp.set(r, 0, 0)).project(camera), pr = Math.abs(((e.x + 1) / 2) * rect.width + rect.left - sx);
        const d = Math.hypot(sx - cx, sy - cy) - pr;
        if (d < 26 && (!best || d < best.d)) best = { kind, id, d };
      };
      s.worlds.forEach((w) => test('world', w.id, SIM.worldPos(w, s.t), W[w.id].r));
      s.players.forEach((p) => test('home', p.id, SIM.homePos(p, s.t, s), 1.05));
      return best;
    }

    /* ---------- framing ---------- */
    function resize() {
      const w = innerWidth, h = innerHeight, fa = o.freeArea(); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 54 : 38;
      camera.setViewOffset(w, h, fa.dx, fa.dy, w, h); camera.updateProjectionMatrix();
    }
    function frame() {
      const fa = o.freeArea(), ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), elev = 1.0, R = 26;
      const tY = ty * (fa.h / innerHeight), tX = ty * (fa.w / innerHeight);
      const D = Math.max(R / tX, (R * Math.sin(elev) + 1) / tY) * 1.02 + R * Math.cos(elev) * 0.45;
      controls.target.set(0, 0, 0); camera.position.set(0, D * Math.sin(elev), D * Math.cos(elev)); controls.update();
    }

    /* ---------- each frame ---------- */
    function update(t, dt, now) {
      clock = t;
      controls.update();
      hole.update(t, camera);
      belt.rotation.y = (Math.PI * 2 * s.t) / SIM.period(14);
      for (let k = 0; k < seg.length; k++) { seg[k].on.visible = k < s.segments; seg[k].off.visible = k >= s.segments; }
      for (const x of W) {
        const w = x.w; P(SIM.worldPos(w, s.t), 0, x.pl.group.position); x.pl.group.rotation.y += dt * x.spin; x.pl.setBlight(w.nest ? 1 : w.blight);
        x.nest.visible = w.nest; if (w.nest) { x.nest.position.copy(x.pl.group.position); x.nest.position.y += x.r * 0.55; x.nest.rotation.y = t * 0.3 + w.id; }
        if (w.owner !== x.owner) { if (x.stn) scene.remove(x.stn); x.stn = null; x.owner = w.owner; if (w.owner >= 0) { x.stn = K.meshes(stationB[w.owner]); x.stn.scale.setScalar(0.42); scene.add(x.stn); } }
        if (x.stn) { const a = t * 0.6 + w.id, r = x.r + 0.7; x.stn.position.set(x.pl.group.position.x + Math.cos(a) * r, 0.35, x.pl.group.position.z + Math.sin(a) * r); x.stn.rotation.y = -a; }
      }
      for (const h of H) {
        P(SIM.homePos(h.p, s.t, s), 0, h.pl.group.position); h.pl.group.rotation.y += dt * 0.12;
        h.pl.setBlight(h.p.fallen ? 0.8 : Math.max(0, (100 - h.p.integrity) / 100) * 0.6);
        h.halo.position.copy(h.pl.group.position); h.halo.position.y = -0.6;
        const a = t * 0.5 + h.p.id, r = 1.6; h.stn.position.set(h.pl.group.position.x + Math.cos(a) * r, 0.6, h.pl.group.position.z + Math.sin(a) * r); h.stn.rotation.y = -a;
      }
      const showReach = o.showReach();
      reach.visible = showReach; if (showReach) { const rr = SIM.range(s.players[me]); reach.scale.set(rr, rr, 1); reach.position.copy(H[me].pl.group.position); reach.position.y = -0.55; }
      hoop.visible = selected != null;
      if (selected != null) { const x = W[selected]; hoop.position.copy(x.pl.group.position); hoop.scale.setScalar(x.r + 0.45); hoop.rotation.y = t * 0.5; }
      drawFleets(t);
      for (const f of flashes) {
        if (!f.m.visible) continue;
        const k = (t - f.t0) / 0.9; if (k >= 1) { f.m.visible = false; continue; }
        f.m.position.copy(f.at()); f.m.scale.setScalar(0.4 + f.size * k); f.m.material.opacity = 0.85 * (1 - k);
      }
      K.render(renderer, scene, camera, t);
      drawLabels(now);
    }

    // a new match on the same layout: worlds and homes keep their models, and read the new state
    function setState(s1, me1) {
      s = s1; me = me1;
      W.forEach((x, i) => { x.w = s.worlds[i]; });
      H.forEach((h, i) => { h.p = s.players[i]; });
      reach.material.color.set(s.players[me].color);
      for (const L of labels) L.key = '';
      for (const k in fleets) { scene.remove(fleets[k].f.group); delete fleets[k]; }
      selected = null;
    }

    return { update, pick, setState, resize, frame, flash: (what, color, size) => flash(flashAt(what), color, size), select: (id) => (selected = id), get selected() { return selected; }, renderer, camera, controls, K };
  };
})();
