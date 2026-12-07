/* Inward art kit: showcase.js
   The page that shows everything: an orrery with fleets, a shipyard lineup, a gallery of worlds and the Scourge.
   URL options for quick looks: ?tab=shipyard&method=edges&backdrop=table&tier=3&faction=1&fleet=300 */
(function () {
  'use strict';
  const IW = window.INWARD;

  IW.showcase = function (THREE, libs) {
    const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.info.autoReset = false;
    $('stage').appendChild(renderer.domElement);
    const K = IW.makeInk(THREE, libs), SH = IW.makeShips(K), SP = IW.makeSpace(K, SH), PAL = IW.PAL, V3 = THREE.Vector3;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900); camera.layers.enable(K.LAYER_FX);
    const controls = new libs.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
    const A = { tab: qs.get('tab') || 'orrery', backdrop: qs.get('backdrop') || 'space', tier: +qs.get('tier') || 2, faction: +qs.get('faction') || 0, view: 'classes', cls: 'dart', blight: 0.25, spread: false, fleet: +qs.get('fleet') || 160, seed: 1 };
    const scenes = {};

    /* ---------- shared scene furniture ---------- */
    function lights(scene, center) {
      const L = { space: new THREE.Group(), table: new THREE.Group() };
      L.space.add(new THREE.HemisphereLight('#c9dcff', '#3a2150', 1.3));
      const d = new THREE.DirectionalLight('#fff3dc', 2.4); d.position.set(6, 10, 7); L.space.add(d);
      if (center) L.space.add(new THREE.PointLight('#ffcf8a', 1.6, 0, 0));
      L.table.add(new THREE.HemisphereLight('#ffeacc', '#5a3a26', 1.25));
      const t = new THREE.DirectionalLight('#fff0d8', 2.6); t.position.set(4, 12, 6); L.table.add(t);
      scene.add(L.space, L.table);
      return L;
    }
    function dressing(scene, boardR, rings, center) {
      const D = { space: new THREE.Group(), table: new THREE.Group(), L: lights(scene, center) };
      D.space.add(SP.backdrop(), SP.stars()); if (rings.length) D.space.add(SP.orbitLines(rings));
      D.table.add(SP.table(boardR, rings));
      scene.add(D.space, D.table);
      return D;
    }
    function applyBackdrop(S) {
      const sp = A.backdrop === 'space';
      S.D.space.visible = S.D.L.space.visible = sp; S.D.table.visible = S.D.L.table.visible = !sp;
      S.scene.background = new THREE.Color(sp ? PAL.space : '#2a1c14');
      if (S.onBackdrop) S.onBackdrop(sp);
    }
    const mtx = new THREE.Matrix4(), tmp = new V3(), up = new V3(0, 1, 0), sc = new V3();
    function place(fl, i, pos, dir, s) { mtx.lookAt(tmp.copy(pos).add(dir), pos, up); mtx.scale(sc.set(s, s, s)); mtx.setPosition(pos); fl.set(i, mtx); }

    /* ---------- orrery ---------- */
    function buildOrrery() {
      const scene = new THREE.Scene(), RINGS = [7, 11, 15, 19.5, 24], Y = 0.9;
      const S = { scene, labels: [], fit: { w: 50, d: 50, h: 4, y: 0, elev: 0.82 } };
      S.D = dressing(scene, 27, RINGS, true);
      const hole = SP.blackHole(1.2); hole.group.position.y = Y; scene.add(hole.group);
      S.labels.push({ obj: hole.group, text: 'The black hole', sub: 'accretion disk + lensed halo', off: [0, -0.4, 6.2], below: true });
      // the Lantern Ring, five segments of eight lit
      const ring = new THREE.Group(); ring.position.y = Y; scene.add(ring);
      for (let k = 0; k < 8; k++) { const seg = K.meshes(SP.ringSegment(5.4, Math.PI / 4 - 0.08, k < 5)); seg.rotation.y = (k * Math.PI) / 4; ring.add(seg); }
      S.labels.push({ obj: ring, text: 'Lantern Ring', sub: '5 of 8 segments lit', off: [-6.2, 0.8, 0] });
      // bodies on rotating rings, Kepler-ish: inner rings turn faster
      const spinners = [], bodies = [];
      const body = (ring, ang, type, size, blight, seed, label, sub) => {
        const holder = new THREE.Group(); holder.rotation.y = ang; scene.add(holder);
        const pl = SP.planet(type, seed, { radius: size, blight }); pl.group.position.set(RINGS[ring], Y + size * 0.15, 0); holder.add(pl.group);
        const peg = K.meshes(K.model((g) => { K.part(g, K.geo.cyl(0.06, 0.08, Y + 0.7, 6), PAL.brassDark, { p: [0, -(Y + 0.7) / 2, 0] }); K.part(g, K.geo.cyl(0.2, 0.26, 0.12, 6), PAL.brass, { p: [0, -(Y + 0.66), 0] }); }));
        peg.position.copy(pl.group.position); peg.position.y -= size * 0.9; holder.add(peg); peg.userData.table = true;
        spinners.push({ holder, w: 0.9 / Math.pow(RINGS[ring], 1.5) }); bodies.push({ pl, holder });
        if (label) S.labels.push({ obj: pl.group, text: label, sub, dy: size + 0.9 });
        return pl;
      };
      const rime = body(4, 5.6, 'ice', 1.1, 0, 3, 'Rime', 'home, at the Edge');
      body(3, 2.2, 'gas', 1.9, 0.12, 8, 'Gas giant', 'the Giants');
      const garden = body(1, 1.2, 'garden', 1.1, 0.55, 4, 'Garden world', 'Blight 55%');
      body(1, 4.1, 'ruins', 1.0, 0.15, 6, 'Ruin world');
      body(0, 0.5, 'lava', 0.9, 0.72, 2, 'Furnace world', 'Blight 72%');
      body(0, 3.5, 'lava', 0.6, 0.3, 12);
      // moons around the giant
      const giant = bodies[1];
      const moons = [0, 1].map((i) => { const m = SP.planet('moon', 20 + i, { radius: 0.38, blight: i ? 0.6 : 0 }); giant.holder.add(m.group); return m; });
      // the Belt: instanced asteroids, and Scourge Nests in it
      const ast = K.fleet(SP.asteroid(5), 340), belt = new THREE.Group(); belt.add(ast.group); scene.add(belt);
      const R = IW.rng(9);
      for (let i = 0; i < 340; i++) { const a = R.f(0, Math.PI * 2), r = R.f(13.8, 16.2); mtx.makeRotationFromEuler(new THREE.Euler(R.f(0, 6), R.f(0, 6), R.f(0, 6))); mtx.scale(sc.setScalar(R.f(0.3, 0.9))); mtx.setPosition(Math.cos(a) * r, Y + R.f(-0.4, 0.4), Math.sin(a) * r); ast.set(i, mtx); }
      ast.commit();
      for (let i = 0; i < 3; i++) { const n = K.meshes(SH.bake('nest', { seed: 30 + i })), a = 0.9 + i * 2.1; n.position.set(Math.cos(a) * 15, Y - 0.3, Math.sin(a) * 15); n.scale.setScalar(0.8); belt.add(n); if (!i) S.labels.push({ obj: n, text: 'Scourge Nest', sub: 'in the Belt reef', dy: 2.2 }); }
      spinners.push({ holder: belt, w: 0.9 / Math.pow(15, 1.5) });
      // a comet on a long tilted orbit, and a station by Rime
      const comet = K.meshes(SP.comet(3)); scene.add(comet);
      const stn = K.meshes(SP.station(IW.FACTIONS[0].color)); stn.scale.setScalar(0.7); rime.group.parent.add(stn);
      // fleets: Rime's ships mixed by class, plus Scourge raiders and spores
      const col = IW.FACTIONS[0].color, MAX = 900;
      const mix = [['dart', 0.58, 0.32], ['skiff', 0.24, 0.32], ['warden', 0.12, 0.3], ['lantern', 0.06, 0.32]];
      const fleets = mix.map(([k, share, s]) => { const f = K.fleet(SH.bake(k, { tier: 2, color: col }), MAX); scene.add(f.group); return { f, share, s, k }; });
      const raiders = K.fleet(SH.bake('raider', { seed: 4 }), 40), spores = K.fleet(SH.bake('spore', { seed: 2 }), 40);
      scene.add(raiders.group, spores.group);
      const jobs = Array.from({ length: MAX }, (_, i) => { const r = IW.rng(i * 31 + 7); return { tgt: r.pick([1, 2, 2, 3, 4, 0]), shuttle: r.chance(0.45), ph: r(), sp: r.f(0.05, 0.12), rad: r.f(1.8, 3.6), inc: r.f(-0.5, 0.5), h: r.f(1, 4) }; });
      const wp = (b) => b.pl.group.getWorldPosition(new V3());
      const p0 = new V3(), p1 = new V3(), dir = new V3();
      S.update = (t, dt) => {
        for (const s of spinners) s.holder.rotation.y += s.w * dt * 0.6;
        hole.update(t, camera);
        bodies.forEach((b, i) => (b.pl.group.rotation.y += dt * (0.1 + i * 0.02)));
        moons.forEach((m, i) => { const a = t * (0.5 + i * 0.3) + i * 3; m.group.position.set(RINGS[3] + Math.cos(a) * (3.2 + i), Y + Math.sin(a) * 0.4, Math.sin(a) * (3.2 + i)); m.group.rotation.y += dt * 0.3; });
        { const a = t * 0.05; comet.position.set(Math.cos(a) * 30, Y + 3 + Math.sin(a * 2) * 2, Math.sin(a) * 20); comet.lookAt(comet.position.clone().multiplyScalar(2)); }
        { const a = t * 0.7; stn.position.set(rime.group.position.x + Math.cos(a) * 2.2, rime.group.position.y + 0.8, Math.sin(a) * 2.2); stn.rotation.y = -a; }
        const home = wp(bodies[0]), targets = bodies.map(wp);
        let idx = 0; const n = A.fleet;
        const counts = fleets.map((F) => Math.round(n * F.share));
        fleets.forEach((F, fi) => {
          for (let i = 0; i < counts[fi]; i++, idx++) {
            const J = jobs[idx], T = targets[J.tgt];
            if (J.shuttle) {
              const u = (t * J.sp * 0.5 + J.ph) % 1, s = 0.5 - 0.5 * Math.cos(u * Math.PI * 2), s2 = 0.5 - 0.5 * Math.cos((u + 0.003) * Math.PI * 2);
              const arc = (k, out) => out.lerpVectors(home, T, k).add(tmp.set(0, Math.sin(Math.PI * k) * J.h, 0)).addScaledVector(up.clone().cross(T.clone().sub(home)).normalize(), Math.sin(Math.PI * k) * J.inc * 4);
              arc(s, p0); arc(s2, p1);
            } else {
              const a = t * J.sp * 6 + J.ph * 20, b = a + 0.02;
              p0.set(Math.cos(a) * J.rad, Math.sin(a) * J.inc * J.rad, Math.sin(a) * J.rad).add(T);
              p1.set(Math.cos(b) * J.rad, Math.sin(b) * J.inc * J.rad, Math.sin(b) * J.rad).add(T);
            }
            dir.subVectors(p1, p0); if (dir.lengthSq() < 1e-9) dir.set(0, 0, 1);
            place(F.f, i, p0, dir.normalize(), F.s);
          }
          F.f.show(counts[fi]); F.f.commit();
        });
        const G = targets[2];
        for (let i = 0; i < 40; i++) { const a = t * 0.9 + i * 0.157 * 4, rr = 2.3 + (i % 5) * 0.35, yy = Math.sin(t * 2 + i) * 0.5; p0.set(G.x + Math.cos(a) * rr, G.y + yy, G.z + Math.sin(a) * rr); dir.set(-Math.sin(a), 0, Math.cos(a)); place(raiders, i, p0, dir, 0.3); }
        raiders.show(24); raiders.commit();
        for (let i = 0; i < 40; i++) { const k = (t * 0.03 + i / 40) % 1, a = i * 2.4, rr = 3 + k * 22; p0.set(Math.cos(a) * rr, Y + Math.sin(i) * 1.5, Math.sin(a) * rr); dir.set(Math.cos(a), 0, Math.sin(a)); place(spores, i, p0, dir, 0.28 * Math.min(1, k * 8)); }
        spores.commit();
      };
      S.onBackdrop = (sp) => scene.traverse((o) => { if (o.userData.table) o.visible = !sp; });
      S.controls = () => `<h2>Orrery</h2><p>Rings turn at their own speeds; ships are instanced, one draw call per material per class.</p>
        <div class="row"><label for="fleet">Fleet</label><input id="fleet" type="range" min="20" max="900" step="10" value="${A.fleet}"><output id="fleetOut">${A.fleet}</output></div>`;
      S.bind = () => { $('fleet').oninput = (e) => { A.fleet = +e.target.value; $('fleetOut').textContent = A.fleet; }; };
      return S;
    }

    /* ---------- lineups: shipyard, worlds, scourge ---------- */
    function lineup(items, gap, rowLen, rowGap = gap * 1.2) { // items: [{obj}] → grid positions centred on the origin; returns the footprint
      const rows = Math.ceil(items.length / rowLen);
      items.forEach((it, i) => { const r = Math.floor(i / rowLen), c = i % rowLen, n = Math.min(rowLen, items.length - r * rowLen); it.obj.position.x = (c - (n - 1) / 2) * gap; it.obj.position.z = (r - (rows - 1) / 2) * rowGap; });
      return { w: Math.min(rowLen, items.length) * gap, d: (rows - 1) * rowGap + gap * 0.8 };
    }
    function pedestal(r) { return K.meshes(K.model((g) => { K.part(g, K.geo.cyl(r, r * 1.08, 0.3, 6), PAL.brass, { p: [0, 0.15, 0] }); K.part(g, K.geo.cyl(r * 0.8, r * 0.8, 0.04, 6), PAL.brassDark, { p: [0, 0.31, 0], noOutline: true }); })); }
    function buildShipyard() {
      const scene = new THREE.Scene(), S = { scene, labels: [], items: [] };
      S.D = dressing(scene, 22, [], false);
      const root = new THREE.Group(); scene.add(root);
      S.rebuild = () => {
        root.clear(); S.labels = []; S.items = [];
        const col = IW.FACTIONS[A.faction].color;
        const list = A.view === 'classes' ? SH.ids.map((k) => ({ k, t: A.tier })) : [1, 2, 3].map((t) => ({ k: A.cls, t }));
        for (const { k, t } of list) {
          const b = SH.bake(k, { tier: t, color: col }), m = K.meshes(b), holder = new THREE.Group(), s = 2.2 / Math.max(b.size.x, b.size.z, 1.6);
          m.scale.setScalar(s); m.position.y = 1.25; holder.add(m);
          const ped = pedestal(1.25); ped.userData.table = true; holder.add(ped);
          root.add(holder);
          S.items.push({ obj: holder, spin: m });
          S.labels.push({ obj: holder, text: A.view === 'classes' ? SH.CLASSES[k].name : `${SH.CLASSES[k].name}, tier ${t}`, sub: A.view === 'classes' ? SH.CLASSES[k].role : `${b.tris} triangles`, off: [0, 0, 1.35], below: true });
        }
        const fa = freeArea(), L = lineup(S.items, 3.7, A.view === 'classes' && fa.w / fa.h > 0.9 ? 4 : 3, 5.2);
        S.fit = { w: L.w, d: L.d, h: 2.6, y: 1.1, elev: 0.95 };
        S.onBackdrop(A.backdrop === 'space');
      };
      S.onBackdrop = (sp) => root.traverse((o) => { if (o.userData.table) o.visible = !sp; });
      S.update = (t) => S.items.forEach((it, i) => { it.spin.rotation.y = t * 0.45 + i * 0.6; it.spin.position.y = 1.25 + Math.sin(t * 1.6 + i) * 0.08; });
      S.controls = () => `<h2>Shipyard</h2><p>Every tier adds visible parts. Pick a faction colour, a tier, or one class across its three tiers.</p>
        <div class="sws" id="fac">${IW.FACTIONS.map((f, i) => `<button class="sw ${i === A.faction ? 'on' : ''}" data-v="${i}" style="background:${f.color}" aria-label="${f.name}, rich in ${f.rich}" title="${f.name}"></button>`).join('')}</div>
        <div class="row">Tier <span class="seg" id="tier">${[1, 2, 3].map((t) => `<button data-v="${t}" class="${t === A.tier ? 'on' : ''}">${t}</button>`).join('')}</span></div>
        <div class="seg" id="view"><button data-v="classes" class="${A.view === 'classes' ? 'on' : ''}">All classes</button><button data-v="tiers" class="${A.view === 'tiers' ? 'on' : ''}">One class, 3 tiers</button></div>
        <div class="seg" id="cls" style="margin-top:6px">${SH.ids.map((k) => `<button data-v="${k}" class="${k === A.cls ? 'on' : ''}">${SH.CLASSES[k].name}</button>`).join('')}</div>`;
      S.bind = () => {
        seg('fac', (v) => { A.faction = +v; S.rebuild(); }, '.sw');
        seg('tier', (v) => { A.tier = +v; if (A.view === 'tiers') A.view = 'classes'; S.rebuild(); renderCtl(); });
        seg('view', (v) => { A.view = v; S.rebuild(); frame(); });
        seg('cls', (v) => { A.cls = v; A.view = 'tiers'; S.rebuild(); renderCtl(); frame(); });
      };
      S.rebuild();
      return S;
    }
    function buildWorlds() {
      const scene = new THREE.Scene(), S = { scene, labels: [], items: [] };
      S.D = dressing(scene, 26, [], false);
      const root = new THREE.Group(); scene.add(root);
      let planets = [], hole = null;
      S.rebuild = () => {
        root.clear(); S.labels = []; S.items = []; planets = [];
        for (const type of Object.keys(SP.TYPES)) {
          const r = type === 'gas' ? 1.05 : type === 'moon' ? 0.8 : 1.15, pl = SP.planet(type, A.seed * 13 + type.length, { radius: r, blight: A.blight }), h = new THREE.Group();
          pl.group.position.y = 1.9; h.add(pl.group); root.add(h); planets.push(pl);
          S.items.push({ obj: h, spin: pl.group }); S.labels.push({ obj: h, text: SP.TYPES[type].name, sub: SP.TYPES[type].note, off: [0, 0.45, 0.9], below: true });
        }
        const misc = new THREE.Group(); root.add(misc);
        const a1 = K.meshes(SP.asteroid(A.seed)); a1.position.set(-0.9, 1.6, 0); a1.scale.setScalar(1.1); misc.add(a1);
        const a2 = K.meshes(SP.asteroid(A.seed + 3)); a2.position.set(0.2, 2.5, -0.4); a2.scale.setScalar(0.7); misc.add(a2);
        const c = K.meshes(SP.comet(A.seed)); c.position.set(0.8, 1.6, 0.3); c.rotation.y = 2.4; c.scale.setScalar(0.8); misc.add(c);
        S.items.push({ obj: misc }); S.labels.push({ obj: misc, text: 'Asteroids and a comet', sub: 'the Belt, the Edge', off: [0, 0.45, 0.9], below: true });
        const st = new THREE.Group(); const stn = K.meshes(SP.station(IW.FACTIONS[A.faction].color)); stn.position.y = 1.9; stn.scale.setScalar(1.4); st.add(stn); root.add(st);
        S.items.push({ obj: st, spin: stn }); S.labels.push({ obj: st, text: 'Outpost', sub: 'built on a claimed world', off: [0, 0.45, 0.9], below: true });
        const hb = new THREE.Group(); hole = SP.blackHole(0.4); hole.group.position.y = 1.9; hole.group.rotation.x = 0.25; hb.add(hole.group); root.add(hb);
        S.items.push({ obj: hb }); S.labels.push({ obj: hb, text: 'Black hole', sub: 'toon-banded disk', off: [0, 0.45, 0.9], below: true });
        const fa = freeArea(), L = lineup(S.items, 5.2, fa.w / fa.h > 1.5 ? 5 : 3, 6.2);
        S.fit = { w: L.w, d: L.d, h: 3.4, y: 1.5, elev: 0.9 };
      };
      S.update = (t, dt) => { S.items.forEach((it, i) => { if (it.spin) it.spin.rotation.y += dt * 0.25; }); if (hole) hole.update(t, camera); if (A.spread) { A.blight = (t * 0.08) % 1.05; planets.forEach((p) => p.setBlight(A.blight)); const o = $('blightOut'); if (o) { o.textContent = Math.round(Math.min(1, A.blight) * 100) + '%'; $('blight').value = A.blight; } } };
      S.setBlight = (v) => planets.forEach((p) => p.setBlight(v));
      S.controls = () => blightCtl('Worlds', 'Faces are coloured by noise; Blight creeps from one point, and crystals grow where it has been.') + `<button class="sw" style="width:auto;padding:0 10px;background:#fff;font-weight:900" id="reseed">New seeds</button>`;
      S.bind = () => { bindBlight(S); $('reseed').onclick = () => { A.seed++; S.rebuild(); }; };
      S.rebuild();
      return S;
    }
    function buildScourge() {
      const scene = new THREE.Scene(), S = { scene, labels: [], items: [] };
      S.D = dressing(scene, 20, [], false);
      let world = null;
      for (const k of SH.scourgeIds) {
        const b = SH.bake(k, { seed: 7 }), m = K.meshes(b), h = new THREE.Group(), s = (k === 'nest' ? 2.4 : 2.3) / Math.max(b.size.x, b.size.z, 1);
        m.scale.setScalar(s); m.position.y = k === 'nest' ? 0.6 : 1.6; h.add(m); scene.add(h);
        S.items.push({ obj: h, spin: m, bob: k !== 'nest' }); S.labels.push({ obj: h, text: SH.SCOURGE[k].name, sub: SH.SCOURGE[k].role, off: [0, 0, 1.3], below: true });
      }
      const h = new THREE.Group(); world = SP.planet('garden', 77, { radius: 1.3, blight: A.blight }); world.group.position.y = 1.7; h.add(world.group);
      const lan = K.meshes(SH.bake('lantern', { tier: 3, color: IW.FACTIONS[2].color })); lan.position.set(2.3, 2.3, 0.6); lan.scale.setScalar(0.6); lan.lookAt(world.group.position.clone().add(new V3(0, 0.4, 0))); h.add(lan);
      scene.add(h); S.items.push({ obj: h, spin: world.group }); S.labels.push({ obj: h, text: 'Blighted world', sub: 'a Lantern burns it clean', off: [0, 0, 1.3], below: true });
      const L = lineup(S.items, 4.4, 5); S.fit = { w: L.w, d: L.d, h: 3.2, y: 1.4, elev: 0.5 };
      S.update = (t, dt) => {
        S.items.forEach((it, i) => { if (it.spin) it.spin.rotation.y += dt * (it.bob ? 0.5 : 0.2); if (it.bob) it.spin.position.y = 1.6 + Math.sin(t * 1.4 + i) * 0.1; });
        if (A.spread) { A.blight = (t * 0.08) % 1.05; world.setBlight(A.blight); const o = $('blightOut'); if (o) { o.textContent = Math.round(Math.min(1, A.blight) * 100) + '%'; $('blight').value = A.blight; } }
      };
      S.setBlight = (v) => world.setBlight(v);
      S.controls = () => blightCtl('Scourge', 'Black-violet crystal, magenta glow. The Blight front glows as it spreads.');
      S.bind = () => bindBlight(S);
      return S;
    }
    const blightCtl = (title, note) => `<h2>${title}</h2><p>${note}</p>
      <div class="row"><label for="blight">Blight</label><input id="blight" type="range" min="0" max="1" step="0.01" value="${A.blight}"><output id="blightOut">${Math.round(A.blight * 100)}%</output></div>
      <div class="seg" id="spread" style="margin-bottom:8px"><button data-v="0" class="${A.spread ? '' : 'on'}">Hold</button><button data-v="1" class="${A.spread ? 'on' : ''}">Animate spread</button></div>`;
    function bindBlight(S) {
      $('blight').oninput = (e) => { A.blight = +e.target.value; A.spread = false; $('blightOut').textContent = Math.round(A.blight * 100) + '%'; S.setBlight(A.blight); for (const b of $('spread').children) b.classList.toggle('on', b.dataset.v === '0'); };
      seg('spread', (v) => { A.spread = v === '1'; if (!A.spread) S.setBlight(A.blight); });
    }

    /* ---------- UI ---------- */
    function seg(id, fn, sel = 'button') { const el = $(id); if (!el) return; el.onclick = (e) => { const b = e.target.closest(sel); if (!b || !el.contains(b)) return; for (const x of el.querySelectorAll(sel)) x.classList.toggle('on', x === b); fn(b.dataset.v); }; }
    const NOTES = {
      hull: 'Inverted hull: back faces pushed out along smoothed normals by a fixed number of screen pixels. Cheap, instancing-friendly; misses inner creases.',
      'hull-world': 'The same hull pushed a fixed world distance: bold up close, fine far away, like an inked model.',
      edges: 'Screen-space: normals and depth are rendered, and ink is drawn where either jumps. Catches inner creases; costs two extra passes.',
      both: 'Hull for bold silhouettes, screen edges for the creases inside them.',
      none: 'Toon bands only, no ink.',
    };
    function setMethod(v) { K.set({ method: v }); $('methodNote').textContent = NOTES[v]; for (const b of $('method').children) b.classList.toggle('on', b.dataset.v === v); }
    seg('method', setMethod);
    seg('bands', (v) => K.set({ bands: +v }));
    seg('backdrop', (v) => { A.backdrop = v; for (const S of Object.values(scenes)) applyBackdrop(S); });
    $('px').oninput = (e) => { K.set({ px: +e.target.value }); $('pxOut').textContent = (+e.target.value).toFixed(1); };
    $('fold').onclick = () => { const f = $('panel').classList.toggle('folded'); $('fold').textContent = f ? 'Settings ▴' : 'Settings ▾'; $('fold').setAttribute('aria-expanded', String(!f)); resize(); frame(); };
    function renderCtl() { const S = scenes[A.tab]; $('tabCtl').innerHTML = S.controls ? S.controls() : ''; if (S.bind) S.bind(); }
    // The panel covers part of the canvas, so the projection centre is moved into the free area (setViewOffset)
    // and each scene's footprint { w, d, h } is fitted to that area from its elevation angle.
    function freeArea() {
      const w = innerWidth, h = innerHeight, p = $('panel').getBoundingClientRect();
      if (w > 700) { const pw = Math.max(0, w - p.left); return { w: w - pw, h, dx: pw / 2, dy: 0 }; }
      const top = document.querySelector('header').getBoundingClientRect().bottom + 6, bot = Math.min(h, p.top);
      return { w, h: Math.max(80, bot - top), dx: 0, dy: (h - top - bot) / 2 };
    }
    function frame() {
      const S = scenes[A.tab], F = S.fit, fa = freeArea(), ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const tY = ty * (fa.h / innerHeight), tX = ty * (fa.w / innerHeight);
      const halfW = F.w / 2, halfH = (F.d / 2) * Math.sin(F.elev) + (F.h / 2) * Math.cos(F.elev);
      const D = Math.max(halfW / tX, halfH / tY) * 1.08 + (F.d / 2) * Math.cos(F.elev) * 0.55;
      controls.target.set(0, F.y, 0); camera.position.set(0, F.y + D * Math.sin(F.elev), D * Math.cos(F.elev)); controls.update();
    }
    const builders = { orrery: buildOrrery, shipyard: buildShipyard, worlds: buildWorlds, scourge: buildScourge };
    function show(tab) {
      A.tab = tab;
      if (!scenes[tab]) { scenes[tab] = builders[tab](); applyBackdrop(scenes[tab]); }
      for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.tab === tab);
      renderCtl(); resize(); frame(); labelsDirty = true;
    }
    seg('tabs', show);
    for (const b of $('backdrop').children) b.classList.toggle('on', b.dataset.v === A.backdrop);

    /* ---------- labels ---------- */
    let labelsDirty = true, labelEls = [];
    const box = $('labels'), lp = new V3();
    function drawLabels() {
      const S = scenes[A.tab];
      if (labelsDirty) {
        box.innerHTML = '';
        labelEls = S.labels.map((L) => { const d = document.createElement('div'); d.className = 'lbl'; d.innerHTML = `${L.text}${L.sub ? `<small>${L.sub}</small>` : ''}`; box.appendChild(d); d._w = d.offsetWidth; d._h = d.offsetHeight; return d; });
        labelsDirty = false;
      }
      const w = innerWidth, h = innerHeight, todo = [];
      S.labels.forEach((L, i) => {
        L.obj.getWorldPosition(lp); if (L.off) lp.add(tmp.set(...L.off)); lp.y += L.dy || 0; lp.project(camera);
        const el = labelEls[i]; if (!el) return;
        const vis = lp.z < 1 && Math.abs(lp.x) < 1.1 && Math.abs(lp.y) < 1.1; el.style.display = vis ? '' : 'none';
        if (vis) todo.push({ el, L, z: lp.z, x: ((lp.x + 1) / 2) * w, y: ((1 - lp.y) / 2) * h + (L.below ? 6 : -40) });
      });
      // nearest first keeps its spot; a label that would overlap one already placed slides away (down for labels below, up otherwise)
      todo.sort((a, b) => a.z - b.z);
      const placed = [];
      for (const T of todo) {
        const r = { x0: T.x - T.el._w / 2, x1: T.x + T.el._w / 2, y0: T.y, y1: T.y + T.el._h };
        for (let k = 0; k < 6; k++) {
          const q = placed.find((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0); if (!q) break;
          const d = T.L.below ? q.y1 - r.y0 + 3 : q.y0 - r.y1 - 3; r.y0 += d; r.y1 += d;
        }
        placed.push(r); T.el.style.left = T.x + 'px'; T.el.style.top = r.y0 + 'px';
      }
    }

    /* ---------- loop ---------- */
    function resize() {
      const w = innerWidth, h = innerHeight, fa = freeArea(); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 52 : 38;
      camera.setViewOffset(w, h, fa.dx, fa.dy, w, h); camera.updateProjectionMatrix();
    }
    addEventListener('resize', resize); resize();
    let last = performance.now(), fps = 60, statT = 0;
    const clock0 = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
      const t = (now - clock0) / 1000, S = scenes[A.tab];
      controls.update();
      if (S.update) S.update(t, dt);
      renderer.info.reset();
      K.render(renderer, S.scene, camera, t);
      drawLabels();
      if ((statT += dt) > 0.5) { statT = 0; $('stats').textContent = `${Math.round(fps)} fps · ${renderer.info.render.calls} draw calls · ${(renderer.info.render.triangles / 1000).toFixed(1)}k triangles`; }
    }
    // rebuilding a lineup changes its labels
    for (const name of ['shipyard', 'worlds']) {
      const b = builders[name];
      builders[name] = () => { const S = b(); const r = S.rebuild; S.rebuild = () => { r(); labelsDirty = true; }; return S; };
    }
    const m0 = qs.get('method'); setMethod(NOTES[m0] ? m0 : 'hull');
    show(builders[A.tab] ? A.tab : 'orrery');
    $('loading').remove();
    requestAnimationFrame(loop);
    IW.app = { A, K, SH, SP, scenes, camera, renderer, show };
  };
})();
