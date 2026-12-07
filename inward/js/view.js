/* Inward prototype: view.js
   The 3D orrery for a running match. It draws whatever the game hands it each frame (a display: the time to show,
   the ships on each planet, fleets in flight) and never changes the match. Built from the art kit (../inward-kit/js):
   worlds, homes, instanced fleets, raiders, the Lantern Ring. Labels and screen positions for the HTML layer too. */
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

    scene.add(new THREE.HemisphereLight('#c9dcff', '#3a2150', 1.3));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.2); sun.position.set(6, 12, 7); scene.add(sun);
    scene.add(new THREE.PointLight('#ffcf8a', 1.6, 0, 0));
    scene.add(SP.backdrop(), SP.stars(), SP.orbitLines(SIM.RINGS.map((r) => r.r)));

    // sim (x, y) maps to the scene's x and -z, so orbits turn counter-clockwise seen from above
    const P = (xy, y = 0, out = new V3()) => out.set(xy[0], y, -xy[1]);
    let D = { t: 0, stacks: null, movers: [], u: 0, raidsFly: [] }; // what to show this frame
    const posAt = (key, t = D.t) => SIM.posOf(s, key, t);

    // the black hole and the Lantern Ring around it
    const hole = SP.blackHole(1.2); scene.add(hole.group);
    const RING_R = 5.6, seg = [];
    for (let k = 0; k < SIM.C.segments; k++) {
      const a = (k * Math.PI * 2) / SIM.C.segments, arc = (Math.PI * 2) / SIM.C.segments - 0.08;
      const off = K.meshes(SP.ringSegment(RING_R, arc, false)), on = K.meshes(SP.ringSegment(RING_R, arc, true));
      off.rotation.y = on.rotation.y = a; on.visible = false; scene.add(off, on); seg.push({ off, on });
    }
    const belt = new THREE.Group(); scene.add(belt);
    { const ast = K.fleet(SP.asteroid(5), 200), R = IW.rng(9), m = new THREE.Matrix4(), sc = new V3();
      for (let i = 0; i < 200; i++) { const a = R.f(0, Math.PI * 2), r = R.f(12.6, 15.4); m.makeRotationFromEuler(new THREE.Euler(R.f(0, 6), R.f(0, 6), R.f(0, 6))); m.scale(sc.setScalar(R.f(0.22, 0.6))); m.setPosition(Math.cos(a) * r, R.f(-0.35, 0.35), Math.sin(a) * r); ast.set(i, m); }
      ast.commit(); belt.add(ast.group); }

    // worlds and homes
    const SIZE = { gas: 1.25, moon: 0.55, ice: 0.62, garden: 0.78, ruins: 0.72, lava: 0.6 };
    const stationB = SIM.FACTIONS.map((f) => SP.station(f.color));
    const W = s0.worlds.map((w) => {
      const pl = SP.planet(w.type, w.id * 7 + 3, { radius: SIZE[w.type], blight: w.blight }); scene.add(pl.group);
      const nest = K.meshes(SH.bake('nest', { seed: 30 + w.id })); nest.scale.setScalar(0.42); nest.visible = false; scene.add(nest);
      return { w, pl, r: SIZE[w.type], nest, stn: null, owner: -1, spin: 0.15 + (w.id % 5) * 0.04 };
    });
    const H = s0.players.map((p) => {
      const pl = SP.planet(p.world, 101 + p.id * 13, { radius: 1.05, blight: 0 }); scene.add(pl.group);
      const stn = K.meshes(stationB[p.id]); stn.scale.setScalar(0.55); scene.add(stn);
      const halo = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.75, 48), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      halo.rotation.x = -Math.PI / 2; halo.layers.set(K.LAYER_FX); scene.add(halo);
      return { p, pl, stn, halo };
    });
    const radiusOf = (key) => (key === 'hz' ? RING_R : SIM.isHome(key) ? 1.05 : W[+key.slice(1)].r);
    // reach: a ring round the planet a drag starts from
    const reach = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 160), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    reach.rotation.x = -Math.PI / 2; reach.layers.set(K.LAYER_FX); reach.visible = false; scene.add(reach);
    let reachFrom = null;
    // a brass hoop round the planet under the pointer or chosen
    const hoop = K.meshes(K.model((g) => K.part(g, K.geo.torus(1, 0.07, 4, 40), PAL.brass, { r: [K.X, 0, 0] }))); hoop.visible = false; scene.add(hoop);
    let hoopKey = null;

    /* ---------- fleets: one instanced fleet per faction and model; a Ship is the kit's Dart, a Settler its Tender ---------- */
    const MODEL = { ship: 'dart', settler: 'tender' };
    const MAX = 160, fleets = {};
    function fleetOf(pid, k) {
      const tier = k === 'ship' && s.players[pid].up.plating ? 2 : 1, key = pid + ':' + k;
      let f = fleets[key];
      if (!f || f.tier !== tier) { if (f) scene.remove(f.f.group); f = fleets[key] = { tier, n: 0, f: K.fleet(SH.bake(MODEL[k], { tier, color: s.players[pid].color }), MAX) }; scene.add(f.f.group); }
      return f;
    }
    const raiders = K.fleet(SH.bake('raider', { seed: 4 }), 120); scene.add(raiders.group);
    const mtx = new THREE.Matrix4(), up = new V3(0, 1, 0), tmp = new V3(), sc = new V3(), a0 = new V3(), a1 = new V3(), dir = new V3(), c0 = new V3();
    function put(F, pos, d, scale) {
      if (F.n >= MAX) return;
      if (d.lengthSq() < 1e-9) d.set(0, 0, 1);
      mtx.lookAt(tmp.copy(pos).add(d), pos, up); mtx.scale(sc.set(scale, scale, scale)); mtx.setPosition(pos); F.f.set(F.n++, mtx);
    }
    const SHIP_S = 0.24, golden = 2.39996;
    const slot = (i) => [Math.cos(i * golden) * (0.25 + 0.09 * Math.sqrt(i)), Math.sin(i * 1.7) * 0.18, Math.sin(i * golden) * (0.25 + 0.09 * Math.sqrt(i))];
    // the point a fleet aims for: the planet, or the stretch of Ring nearest where it came from
    function aim(key, fromKey, t) {
      if (key !== 'hz') return posAt(key, t);
      const f = posAt(fromKey, t), L = Math.hypot(f[0], f[1]) || 1; return [(f[0] / L) * RING_R, (f[1] / L) * RING_R];
    }
    function arc(fromXY, toXY, u, lift, out) { out.set(fromXY[0] + (toXY[0] - fromXY[0]) * u, Math.sin(Math.PI * u) * lift, -(fromXY[1] + (toXY[1] - fromXY[1]) * u)); return out; }
    function drawFleets(t) {
      for (const k in fleets) fleets[k].n = 0;
      // ships on planets: each faction on its own orbit round the planet, Settlers on an inner one
      s.players.forEach((p, pid) => {
        const st = D.stacks ? D.stacks[pid] : p.at;
        let band = 0;
        for (const key in st) {
          const a = st[key]; if (!a || key === 'hz') continue;
          const c = P(posAt(key), 0, c0), r0 = radiusOf(key) + 0.55 + pid * 0.22;
          for (const [k, n, r, w] of [['ship', Math.min(40, a.ship), r0 + 0.3, 0.5], ['settler', Math.min(6, a.settler), r0, 0.32]]) {
            if (!n) continue;
            const F = fleetOf(pid, k);
            for (let i = 0; i < n; i++) {
              const ang = t * w * (pid % 2 ? -1 : 1) + (i / n) * Math.PI * 2 + pid * 0.8 + band, y = 0.25 + Math.sin(ang * 3 + i) * 0.08;
              a1.set(c.x + Math.cos(ang) * r, y, c.z + Math.sin(ang) * r); dir.set(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(pid % 2 ? -1 : 1);
              put(F, a1, dir, SHIP_S);
            }
          }
          band += 0.4;
        }
      });
      // fleets in flight during a turn's resolution: along an arc from where they left to where they land
      for (const m of D.movers) {
        const k = Math.min(1, Math.max(0, m.k)), from = posAt(m.from), to = aim(m.to, m.from);
        arc(from, to, k, m.to === 'hz' ? 1.2 : 1.8, a0); arc(from, to, Math.min(1, k + 0.01), 1.8, a1); dir.subVectors(a1, a0).normalize();
        let idx = 0;
        for (const [kk, n] of [['ship', Math.min(40, m.ship)], ['settler', Math.min(6, m.settler)]]) {
          if (!n) continue;
          const F = fleetOf(m.p, kk);
          for (let i = 0; i < n; i++, idx++) { const q = slot(idx); a1.set(a0.x + q[0], a0.y + q[1], a0.z + q[2]); put(F, a1, dir, SHIP_S); }
        }
      }
      for (const k in fleets) { const F = fleets[k]; F.f.show(F.n); F.f.commit(); }
      // raiders: gathering round their Nest while a raid is announced, flying in while it lands
      let n = 0;
      for (const r of D.raidsFly) {
        const cnt = Math.max(3, Math.min(14, Math.round(r.strength / 3))), k = Math.min(1, Math.max(0, r.k));
        const from = posAt(r.from), to = posAt(r.to);
        arc(from, to, k, 0.9, a0); arc(from, to, Math.min(1, k + 0.01), 0.9, a1); dir.subVectors(a1, a0).normalize();
        for (let i = 0; i < cnt && n < 120; i++) { const q = slot(i); a1.set(a0.x + q[0] * 1.4, a0.y + q[1], a0.z + q[2] * 1.4); mtx.lookAt(tmp.copy(a1).add(dir), a1, up); mtx.scale(sc.setScalar(0.3)); mtx.setPosition(a1); raiders.set(n++, mtx); }
      }
      if (!D.raidsFly.length) for (const r of s.raids) {
        const c = P(posAt(r.from), 0, c0), cnt = Math.max(3, Math.min(12, Math.round(r.strength / 3))), rr = radiusOf(r.from) + 0.9;
        for (let i = 0; i < cnt && n < 120; i++) { const ang = t * 1.1 + (i / cnt) * Math.PI * 2; a1.set(c.x + Math.cos(ang) * rr, 0.4 + Math.sin(ang * 2) * 0.15, c.z + Math.sin(ang) * rr); dir.set(-Math.sin(ang), 0, Math.cos(ang)); mtx.lookAt(tmp.copy(a1).add(dir), a1, up); mtx.scale(sc.setScalar(0.28)); mtx.setPosition(a1); raiders.set(n++, mtx); }
      }
      raiders.show(n); raiders.commit();
    }

    /* ---------- flashes: a quick burst where a battle, a raid or a claim happens ---------- */
    const flashes = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.layers.set(K.LAYER_FX); m.visible = false; scene.add(m); return { m, t0: -9 }; });
    let clock = 0;
    function flash(key, color, size = 2.6) { const f = flashes.reduce((a, b) => (a.t0 < b.t0 ? a : b)); f.t0 = clock; f.size = size; f.key = key; f.m.material.color.set(color); f.m.visible = true; }

    /* ---------- labels: name plus the ships on each planet, as coloured chips ---------- */
    const box = $('labels'), lp = new V3();
    const keys = [...s0.players.map((p) => 'h' + p.id), ...s0.worlds.map((w) => 'w' + w.id)];
    const labels = keys.map((key) => { const el = document.createElement('div'); el.className = 'lbl'; el.dataset.key = key; box.appendChild(el); return { key, el, html: '', imp: 0 }; });
    let marks = {}; // the game's per-planet marks: 'target', 'dim', 'source', 'hot'
    const chips = (key) => {
      let h = '';
      s.players.forEach((p, pid) => { const a = (D.stacks ? D.stacks[pid] : p.at)[key]; if (!a || (!a.ship && !a.settler)) return; h += `<span class="chip" style="--c:${p.color}">${a.ship ? `<i></i>${a.ship}` : ''}${a.settler ? `<b title="Settler">⚑${a.settler > 1 ? a.settler : ''}</b>` : ''}</span>`; });
      return h;
    };
    function labelHTML(L) {
      const key = L.key, ch = chips(key), raid = s.raids.find((r) => r.to === key);
      const warn = raid ? `<span class="warn">raid ${raid.strength}</span>` : '';
      if (SIM.isHome(key)) {
        const p = s.players[+key.slice(1)], you = p.id === me;
        L.imp = you ? 6 : 4; L.color = p.color;
        return `<b>${p.name}${you ? ' (you)' : ''}</b>${p.fallen ? '<small>fallen</small>' : p.integrity < 100 ? `<small>home ${Math.round(p.integrity)}%</small>` : ''}${warn}${ch ? `<span class="chips">${ch}</span>` : ''}`;
      }
      const w = s.worlds[+key.slice(1)], rally = s.rallies.find((r) => r.key === key);
      let sub;
      if (w.nest) { sub = `<span class="nest">Nest ${SIM.hostile(s, w)}</span>`; L.imp = 2.5; L.color = '#ff3fb4'; }
      else if (w.owner >= 0) { sub = `<span>${s.players[w.owner].name}</span>`; L.imp = 2; L.color = s.players[w.owner].color; }
      else if (w.blight > 0) { sub = `<span class="bl">${w.beaten ? 'burning' : `Blight ${SIM.hostile(s, w)}`}</span>`; L.imp = 1; L.color = '#b45cff'; }
      else { sub = '<span class="muted">clean</span>'; L.imp = 0.6; L.color = null; }
      if (ch) L.imp += 2;
      if (raid) L.imp += 2;
      return `<b>${w.name}</b>${sub}${rally ? `<span class="rally">strike · turn ${rally.muster + 1}</span>` : ''}${warn}${ch ? `<span class="chips">${ch}</span>` : ''}`;
    }
    let lastLabels = 0;
    function drawLabels(now) {
      const w = innerWidth, h = innerHeight, todo = [], small = w < 700, dist = camera.position.distanceTo(controls.target);
      const refresh = now - lastLabels > 150; if (refresh) lastLabels = now;
      for (const L of labels) {
        if (refresh) { const html = labelHTML(L); const cls = 'lbl' + (SIM.isHome(L.key) ? ' home' : '') + (marks[L.key] ? ' ' + marks[L.key] : '') + (hoopKey === L.key ? ' hover' : ''); if (html !== L.html || cls !== L.cls) { L.html = html; L.cls = cls; L.el.innerHTML = html; L.el.className = cls; L.el.style.borderColor = L.color || ''; L._w = L.el.offsetWidth; L._h = L.el.offsetHeight; } }
        const pos = P(posAt(L.key), 0, lp);
        pos.y += radiusOf(L.key) + 0.35; pos.project(camera);
        const m = marks[L.key], important = L.imp >= (small ? 2.5 : 1.5) || m === 'target' || m === 'source' || m === 'near' || hoopKey === L.key;
        const vis = pos.z < 1 && Math.abs(pos.x) < 1.05 && Math.abs(pos.y) < 1.05 && (important || dist < (small ? 30 : 42));
        if (!vis) { L.el.style.display = 'none'; continue; }
        todo.push({ L, x: Math.max((L._w || 60) / 2 + 2, Math.min(w - (L._w || 60) / 2 - 2, ((pos.x + 1) / 2) * w)), y: ((1 - pos.y) / 2) * h - (L._h || 30), imp: L.imp + (m === 'target' ? 5 : 0) + (hoopKey === L.key ? 10 : 0) });
      }
      todo.sort((a, b) => b.imp - a.imp);
      const placed = [];
      for (const T of todo) {
        const r = { x0: T.x - (T.L._w || 60) / 2, x1: T.x + (T.L._w || 60) / 2, y0: T.y, y1: T.y + (T.L._h || 30) };
        const hitOf = () => placed.find((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0);
        let hit = hitOf();
        for (let k = 0; k < 3 && hit; k++) { const d = hit.y0 - r.y1 - 2; r.y0 += d; r.y1 += d; hit = hitOf(); }
        if (hit && T.imp < 4) { T.L.el.style.display = 'none'; continue; }
        placed.push(r); T.L.el.style.display = ''; T.L.el.style.left = T.x + 'px'; T.L.el.style.top = r.y0 + 'px';
      }
    }

    /* ---------- picking and screen positions ---------- */
    function screenOf(key, y = 0) {
      const rect = renderer.domElement.getBoundingClientRect();
      P(key === 'hz' ? [0, 0] : posAt(key), y, lp); lp.project(camera);
      return { x: ((lp.x + 1) / 2) * rect.width + rect.left, y: ((1 - lp.y) / 2) * rect.height + rect.top, on: lp.z < 1 };
    }
    // the planet (or the Horizon) nearest a point on screen, within a finger's width of its edge
    function pick(cx, cy, slack = 26) {
      const rect = renderer.domElement.getBoundingClientRect(); let best = null;
      const test = (key) => {
        P(key === 'hz' ? [0, 0] : posAt(key), 0, lp); const c = lp.clone(); lp.project(camera); if (lp.z > 1) return;
        const sx = ((lp.x + 1) / 2) * rect.width + rect.left, sy = ((1 - lp.y) / 2) * rect.height + rect.top;
        const e = c.add(tmp.set(radiusOf(key), 0, 0)).project(camera), pr = Math.abs(((e.x + 1) / 2) * rect.width + rect.left - sx);
        const d = Math.hypot(sx - cx, sy - cy) - pr;
        if (d < slack && (!best || d < best.d)) best = { key, d };
      };
      for (const key of keys) test(key);
      if (!best) { // the black hole and the Ring round it count as the Horizon
        P([0, 0], 0, lp); const c = lp.clone(); lp.project(camera);
        const sx = ((lp.x + 1) / 2) * rect.width + rect.left, sy = ((1 - lp.y) / 2) * rect.height + rect.top;
        const e = c.add(tmp.set(RING_R + 0.6, 0, 0)).project(camera), pr = Math.abs(((e.x + 1) / 2) * rect.width + rect.left - sx);
        if (Math.hypot(sx - cx, sy - cy) < pr) best = { key: 'hz', d: 0 };
      }
      return best ? best.key : null;
    }
    // a point on the board plane under the pointer (for the end of a drag arrow)
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new V3(0, 1, 0), 0), v2 = new THREE.Vector2();
    function boardPoint(cx, cy) {
      const rect = renderer.domElement.getBoundingClientRect();
      v2.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1); ray.setFromCamera(v2, camera);
      const out = new V3(); return ray.ray.intersectPlane(plane, out) ? out : null;
    }

    /* ---------- framing ---------- */
    function resize() {
      const w = innerWidth, h = innerHeight, fa = o.freeArea(); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 54 : 38;
      camera.setViewOffset(w, h, fa.dx, fa.dy, w, h); camera.updateProjectionMatrix();
    }
    function frame() {
      const fa = o.freeArea(), ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), elev = 1.05, R = 25;
      const tY = ty * (fa.h / innerHeight), tX = ty * (fa.w / innerHeight);
      const Rx = R + (innerWidth < innerHeight ? 8 : 4); // room at the sides for the homes' labels
      const Dd = Math.max(Rx / tX, (R * Math.sin(elev) + 1) / tY) * 1.0 + R * Math.cos(elev) * 0.45;
      controls.target.set(0, 0, 0); camera.position.set(0, Dd * Math.sin(elev), Dd * Math.cos(elev)); controls.update();
    }

    /* ---------- each frame ---------- */
    function update(t, dt, now) {
      clock = t; D = o.display();
      controls.update();
      hole.update(t, camera);
      belt.rotation.y = (Math.PI * 2 * D.t) / SIM.period(14);
      for (let k = 0; k < seg.length; k++) { seg[k].on.visible = k < s.segments; seg[k].off.visible = k >= s.segments; }
      for (const x of W) {
        const w = x.w; P(posAt(w.key), 0, x.pl.group.position); x.pl.group.rotation.y += dt * x.spin; x.pl.setBlight(w.nest ? 1 : w.blight);
        x.nest.visible = w.nest; if (w.nest) { x.nest.position.copy(x.pl.group.position); x.nest.position.y += x.r * 0.55; x.nest.rotation.y = t * 0.3 + w.id; }
        if (w.owner !== x.owner) { if (x.stn) scene.remove(x.stn); x.stn = null; x.owner = w.owner; if (w.owner >= 0) { x.stn = K.meshes(stationB[w.owner]); x.stn.scale.setScalar(0.42); scene.add(x.stn); } }
        if (x.stn) { const a = t * 0.6 + w.id, r = x.r + 0.5; x.stn.position.set(x.pl.group.position.x + Math.cos(a) * r, 0.6, x.pl.group.position.z + Math.sin(a) * r); x.stn.rotation.y = -a; }
      }
      for (const h of H) {
        P(posAt(h.p.key), 0, h.pl.group.position); h.pl.group.rotation.y += dt * 0.12;
        h.pl.setBlight(h.p.fallen ? 0.8 : Math.max(0, (100 - h.p.integrity) / 100) * 0.6);
        h.halo.position.copy(h.pl.group.position); h.halo.position.y = -0.6;
        const a = t * 0.5 + h.p.id, r = 1.4; h.stn.position.set(h.pl.group.position.x + Math.cos(a) * r, 0.9, h.pl.group.position.z + Math.sin(a) * r); h.stn.rotation.y = -a;
      }
      reach.visible = reachFrom != null;
      if (reachFrom) { const rr = reachFrom.r; reach.scale.set(rr, rr, 1); P(posAt(reachFrom.key), -0.5, reach.position); reach.material.color.set(reachFrom.color); }
      hoop.visible = hoopKey != null && hoopKey !== 'hz';
      if (hoop.visible) { P(posAt(hoopKey), 0, hoop.position); hoop.scale.setScalar(radiusOf(hoopKey) + 0.45); hoop.rotation.y = t * 0.5; }
      drawFleets(t);
      for (const f of flashes) {
        if (!f.m.visible) continue;
        const k = (t - f.t0) / 0.9; if (k >= 1) { f.m.visible = false; continue; }
        P(f.key === 'hz' ? aim('hz', 'h' + me) : posAt(f.key), 0.3, f.m.position); f.m.scale.setScalar(0.4 + f.size * k); f.m.material.opacity = 0.85 * (1 - k);
      }
      K.render(renderer, scene, camera, t);
      drawLabels(now);
    }

    function setState(s1, me1) {
      s = s1; me = me1;
      W.forEach((x, i) => { x.w = s.worlds[i]; });
      H.forEach((h, i) => { h.p = s.players[i]; });
      for (const L of labels) L.html = '';
      for (const k in fleets) { scene.remove(fleets[k].f.group); delete fleets[k]; }
      hoopKey = null; reachFrom = null; marks = {};
    }

    return { update, pick, screenOf, boardPoint, setState, resize, frame, flash, renderer, camera, controls, K, RING_R,
      setHover: (key) => { hoopKey = key; }, setReach: (r) => { reachFrom = r; }, setMarks: (m) => { marks = m || {}; } };
  };
})();
