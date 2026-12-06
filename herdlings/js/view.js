/* Herdlings — three.js view. Builds the world for a simulation and draws it every frame: instanced herdlings,
   loot and crates, keepers with throw reticles, beasts, nests, obstacles, ground and water, particles, floating
   labels and a camera that frames every human player. Reads the sim; never changes it. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});

  HG.createView = function (THREE, mergeGeometries, LP, host) {
    const SPECIES = HG.SPECIES, TAU = Math.PI * 2, V3 = THREE.Vector3;
    const MD = HG.makeModels(THREE, LP, mergeGeometries);
    const mobile = matchMedia('(pointer: coarse)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(mobile ? 1.5 : 2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 500);
    const hemi = new THREE.HemisphereLight('#fff6e6', '#6b8a55', 1.15);
    const sun = new THREE.DirectionalLight('#fff3d6', 1.9);
    sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(hemi, sun, sun.target);
    const SKY = { day: new THREE.Color('#bfe6f7'), dusk: new THREE.Color('#f7b98a') };
    scene.background = SKY.day.clone(); scene.fog = new THREE.Fog(SKY.day.clone(), 60, 200);

    // shared geometry built once
    const SPG = SPECIES.map((sp) => MD.species(sp));
    const LOOTG = Object.fromEntries(Object.keys(HG.LOOT).map((k) => [k, MD.loot(k)]));
    const CRATEG = { wood: MD.crate('wood'), gift: MD.crate('gift') };
    const ghostGeo = new THREE.IcosahedronGeometry(0.5, 1);

    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new V3(), s4 = new V3(), col = new THREE.Color();
    const setM = (mesh, i, x, y, z, rx, ry, rz, sx, sy, sz) => { p4.set(x, y, z); e4.set(rx, ry, rz, 'YXZ'); q4.setFromEuler(e4); s4.set(sx, sy ?? sx, sz ?? sx); m4.compose(p4, q4, s4); mesh.setMatrixAt(i, m4); };
    function instanced(b, cap, shadow = true) {
      const body = new THREE.InstancedMesh(b.body, MD.M.toon, cap); body.castShadow = shadow; body.receiveShadow = true; body.count = 0; body.frustumCulled = false;
      const line = b.line ? new THREE.InstancedMesh(b.line, MD.M.ink, cap) : null;
      if (line) { line.instanceMatrix = body.instanceMatrix; line.count = 0; line.frustumCulled = false; }
      return { body, line, add(root) { root.add(body); if (line) root.add(line); }, setCount(n) { body.count = n; if (line) line.count = n; body.instanceMatrix.needsUpdate = true; } };
    }

    /* ---------- particles ---------- */
    const PMAX = 1800, pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pSize = new Float32Array(PMAX), pAlpha = new Float32Array(PMAX);
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('alpha', new THREE.BufferAttribute(pAlpha, 1));
    const pMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = vA * smoothstep(0.5, 0.32, r); gl_FragColor = vec4(vC, a); }',
    });
    const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; scene.add(points);
    const parts = [];
    function emit(n, x, y, z, o) {
      for (let i = 0; i < n && parts.length < PMAX; i++) {
        const a = Math.random() * TAU, sp = (o.speed || 3) * (0.4 + Math.random() * 0.8), up = o.up ?? 3;
        const c = o.colors ? o.colors[(Math.random() * o.colors.length) | 0] : o.color || '#ffffff'; col.set(c);
        parts.push({ x: x + (Math.random() - 0.5) * (o.spread || 0.3), y, z: z + (Math.random() - 0.5) * (o.spread || 0.3), vx: Math.cos(a) * sp, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * sp, life: 0, max: (o.life || 0.7) * (0.7 + Math.random() * 0.6), size: (o.size || 0.3) * (0.7 + Math.random() * 0.6), grow: o.grow || 0, grav: o.grav ?? 9, drag: o.drag ?? 2, r: col.r, g: col.g, b: col.b });
      }
    }
    function updateParticles(dt) {
      let n = 0;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life += dt; if (p.life >= p.max) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        p.vy -= p.grav * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy *= p.grav ? 1 : dr;
        p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
      }
      for (const p of parts) { const k = p.life / p.max; pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z; pCol[n * 3] = p.r; pCol[n * 3 + 1] = p.g; pCol[n * 3 + 2] = p.b; pSize[n] = p.size * (1 + p.grow * k); pAlpha[n] = 1 - k * k; n++; }
      pGeo.setDrawRange(0, n);
      for (const k of ['position', 'color', 'size', 'alpha']) pGeo.attributes[k].needsUpdate = true;
    }

    /* ---------- floating labels (DOM) ---------- */
    const layer = document.createElement('div'); layer.className = 'labels'; host.appendChild(layer);
    const pool = []; let used = 0;
    const proj = new V3();
    function toScreen(x, y, z) { proj.set(x, y, z).project(camera); return proj.z < 1 ? [(proj.x * 0.5 + 0.5) * host.clientWidth, (-proj.y * 0.5 + 0.5) * host.clientHeight] : null; }
    function label(x, y, z, text, cls, color) {
      const s = toScreen(x, y, z); if (!s || s[0] < -150 || s[1] < -60 || s[0] > host.clientWidth + 150 || s[1] > host.clientHeight + 60) return;
      let el = pool[used]; if (!el) { el = document.createElement('div'); layer.appendChild(el); pool.push(el); }
      used++;
      if (el._t !== text) { el.textContent = text; el._t = text; }
      if (el._c !== cls) { el.className = 'lbl ' + cls; el._c = cls; }
      if (el._col !== color) { el.style.setProperty('--c', color || '#fff'); el._col = color; }
      const tr = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px) translate(-50%, -100%)`; el.style.transform = tr; el.style.setProperty('--t', tr); el.style.display = '';
    }
    function popup(x, y, z, text, cls, color) {
      const s = toScreen(x, y, z); if (!s) return;
      const el = document.createElement('div'); el.className = 'pop ' + (cls || ''); el.textContent = text; el.style.setProperty('--c', color || '#fff');
      el.style.left = s[0] + 'px'; el.style.top = s[1] + 'px'; layer.appendChild(el); setTimeout(() => el.remove(), 1300);
    }

    /* ---------- per-round world ---------- */
    let W = null; // world objects for the current sim
    function noise(seed) {
      const r = LAB.rng(seed), g = new Float32Array(64 * 64).map(() => r());
      const at = (x, z) => g[((z & 63) << 6) | (x & 63)];
      return (x, z) => { const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return (at(x0, z0) * (1 - sx) + at(x0 + 1, z0) * sx) * (1 - sz) + (at(x0, z0 + 1) * (1 - sx) + at(x0 + 1, z0 + 1) * sx) * sz; };
    }
    function ground(S) {
      const pad = 26, gw = S.W + pad * 2, gh = S.H + pad * 2;
      const geo = new THREE.PlaneGeometry(gw, gh, gw, gh); geo.rotateX(-Math.PI / 2); geo.translate(S.W / 2, 0, S.H / 2);
      const pos = geo.attributes.position, n = pos.count, ca = new Float32Array(n * 3), nz = noise(S.W * 7 + S.H), c1 = new THREE.Color('#86cf5f'), c2 = new THREE.Color('#6fbd52');
      const forest = new THREE.Color('#4d8a40'), sand = new THREE.Color('#ead28e'), dirt = new THREE.Color('#d2ab6e'), clover = new THREE.Color('#9ad86e'), gravel = new THREE.Color('#bdb5a0'), hay = new THREE.Color('#dcc47f');
      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), z = pos.getZ(i), v = nz(x * 0.18, z * 0.18) * 0.7 + nz(x * 0.6 + 9, z * 0.6) * 0.3;
        col.copy(c1).lerp(c2, v);
        const edge = Math.min(x - 2, z - 2, S.W - 2 - x, S.H - 2 - z); if (edge < 0) col.lerp(forest, Math.min(1, -edge / 3));
        for (const p of S.ponds) { const u = (x - p.x) / (p.rx + 1.1), w = (z - p.z) / (p.rz + 1.1), d = u * u + w * w; if (d < 1) col.lerp(sand, Math.min(1, (1 - d) * 4)); }
        for (const t of S.teams) { const d = Math.hypot(x - t.nest.x, z - t.nest.z); if (d < 4) col.lerp(dirt, Math.min(1, (4 - d) / 1.2)); }
        for (const p of S.pens) if (x > p.x0 + 0.8 && x < p.x0 + p.pw - 0.8 && z > p.z0 + 0.8 && z < p.z0 + p.ph - 0.8) col.lerp(clover, 0.7);
        for (const p of S.pockets) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.R) col.lerp(gravel, Math.min(1, (p.R - d) / 1.2) * 0.8); }
        for (const c of S.camps) { const d = Math.hypot(x - c.x, z - c.z); if (d < 1.4) col.lerp(hay, Math.min(1, (1.4 - d) * 2) * 0.8); }
        ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      const m = new THREE.Mesh(geo, MD.M.toon); m.receiveShadow = true; return m;
    }
    const waterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'uniform float uTime; varying vec3 vW; varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec2 uC; uniform float uIsland; varying vec3 vW; varying vec2 vU;
        void main(){ float r = length(vU); float di = length(vW.xz - uC);
          float wv = sin(vW.x * 1.3 + uTime * 1.4) * sin(vW.z * 1.1 - uTime * 1.1) + 0.5 * sin((vW.x + vW.z) * 2.3 - uTime * 2.0);
          vec3 deep = vec3(0.15, 0.50, 0.82), shallow = vec3(0.33, 0.74, 0.92), foam = vec3(0.96, 0.99, 1.0);
          vec3 c = mix(deep, shallow, step(0.35, wv) * 0.6 + smoothstep(0.55, 1.0, r) * 0.5);
          float edge = step(0.9 + 0.03 * sin(atan(vU.y, vU.x) * 9.0 + uTime * 2.0), r);
          float isl = step(di, uIsland + 0.3 + 0.08 * sin(atan(vW.z - uC.y, vW.x - uC.x) * 7.0 - uTime * 2.0));
          if (wv > 1.05) c = mix(c, foam, 0.55);
          c = mix(c, foam, max(edge, isl));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    function water(p) {
      const mat = waterMat.clone(); mat.uniforms = { uTime: waterMat.uniforms.uTime, uC: { value: new THREE.Vector2(p.x, p.z) }, uIsland: { value: p.island } };
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat); m.rotation.x = -Math.PI / 2; m.scale.set(p.rx, p.rz, 1); m.position.set(p.x, 0.06, p.z);
      const isle = new THREE.Mesh(new THREE.CylinderGeometry(p.island, p.island + 0.25, 0.3, 16), new THREE.MeshToonMaterial({ color: '#ead28e', gradientMap: MD.M.grad })); isle.position.set(p.x, 0.05, p.z); isle.receiveShadow = true;
      const g = new THREE.Group(); g.add(m, isle); return g;
    }

    function build(S) {
      if (W) { scene.remove(W.root); W.root.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); }
      parts.length = 0;
      const root = new THREE.Group(); scene.add(root);
      W = { root, S, nests: [], brambles: new Map(), gates: [], levers: [], beasts: [], keepers: [], camT: new V3(S.W / 2, 0, S.H / 2), camD: 60, orbit: 0, shake: 0, flash: [] };
      root.add(ground(S));
      for (const p of S.ponds) root.add(water(p));
      root.add(MD.scenery(S));
      for (const t of S.teams) { const face = Math.atan2(S.H / 2 - t.nest.z, S.W / 2 - t.nest.x), n = MD.nest(t, face); n.g.position.set(t.nest.x, 0, t.nest.z); root.add(n.g); W.nests.push(n); }
      for (const b of S.brambles) { const m = MD.bramble(b, b.id * 13 + 5); m.position.set(b.x, 0, b.z); root.add(m); W.brambles.set(b.id, m); }
      for (const p of S.pens) {
        const g = MD.gate(p); g.position.set(p.gx, 0, p.gz); root.add(g); W.gates.push(g);
        const l = MD.lever(); l.g.position.set(p.lever.x, 0, p.lever.z); l.g.rotation.y = p.side === 'E' || p.side === 'W' ? Math.PI / 2 : 0; root.add(l.g); W.levers.push(l);
      }
      W.crit = SPG.map((g) => { const im = instanced(g, 260); im.add(root); return im; });
      W.ghost = new THREE.InstancedMesh(ghostGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), 200); W.ghost.count = 0; W.ghost.frustumCulled = false; root.add(W.ghost);
      W.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.62, 0.95, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }), 600);
      W.rings.count = 0; W.rings.frustumCulled = false; W.rings.renderOrder = 1; root.add(W.rings);
      W.loot = Object.fromEntries(Object.entries(LOOTG).map(([k, g]) => { const im = instanced(g, 220); im.add(root); return [k, im]; }));
      W.crates = Object.fromEntries(Object.entries(CRATEG).map(([k, g]) => { const im = instanced(g, 48); im.add(root); return [k, im]; }));
      for (const b of S.beasts) { const o = MD.beast(); root.add(o.g); root.add(o.bar); W.beasts.push(o); }
      const dotGeo = new THREE.SphereGeometry(0.09, 6, 4);
      for (const k of S.keepers) {
        const t = { color: k.color, dark: k.dark }, o = MD.keeper(t); root.add(o.g);
        o.ret = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.9, depthWrite: false }));
        o.retIn = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12).rotateX(-Math.PI / 2), o.ret.material); o.ret.add(o.retIn); o.ret.renderOrder = 2; root.add(o.ret);
        o.dots = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.8 }), 8); o.dots.frustumCulled = false; root.add(o.dots);
        o.wh = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.0, depthWrite: false })); o.wh.renderOrder = 2; root.add(o.wh);
        o.whFill = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.0, depthWrite: false })); o.wh.add(o.whFill);
        W.keepers.push(o);
      }
      const half = Math.max(S.W, S.H) / 2 + 8;
      Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 220 }); sun.shadow.camera.updateProjectionMatrix();
      sun.target.position.set(S.W / 2, 0, S.H / 2); sun.position.set(S.W / 2 - 30, 60, S.H / 2 + 22);
      [ghostGeo, dotGeo].forEach((g) => (g.userData.shared = true));
      for (const g of [...SPG, ...Object.values(LOOTG), ...Object.values(CRATEG)]) { if (g.body) g.body.userData.shared = true; if (g.line) g.line.userData.shared = true; }
    }

    /* ---------- events → particles, popups, camera shake ---------- */
    function onEvents(S, evs) {
      if (!W) return;
      for (const e of evs) {
        switch (e.type) {
          case 'throw': emit(4, e.k.x, 0.2, e.k.z, { color: '#e8dcc0', speed: 1.5, up: 1, life: 0.4, size: 0.35, grow: 1.5, grav: 0 }); break;
          case 'land': emit(5, e.x, 0.1, e.z, { color: '#efe4c8', speed: 2, up: 1.2, life: 0.45, size: 0.3, grow: 1.4, grav: 1 }); break;
          case 'thud': emit(6, e.x, 0.6, e.z, { color: '#ffffff', speed: 2.5, up: 1, life: 0.4, size: 0.25 }); popup(e.x, 1.2, e.z, 'thud', 'small'); break;
          case 'splash': emit(14, e.x, 0.2, e.z, { colors: ['#9fe6ff', '#ffffff', '#58c4ec'], speed: 2, up: 5, life: 0.7, size: 0.22 }); break;
          case 'deliver': {
            const n = S.teams[e.team].nest; emit(26, n.x, 2, n.z, { colors: ['#ffd23e', '#ffffff', S.teams[e.team].color], speed: 4, up: 7, life: 1.1, size: 0.28 });
            popup(n.x, 3.4, n.z, '+' + e.v, 'score', S.teams[e.team].color); W.flash[e.team] = 1; break;
          }
          case 'hatch': emit(12, e.x, 0.6, e.z, { colors: [SPECIES[e.c.sp].color, '#ffffff'], speed: 2, up: 4, life: 0.8, size: 0.22 }); break;
          case 'ko': emit(10, e.x, 0.5, e.z, { colors: ['#ffffff', '#e9e1f7'], speed: 2.2, up: 1.5, life: 0.6, size: 0.4, grow: 1, grav: 0 }); break;
          case 'bonk': emit(8, e.x, 0.8, e.z, { colors: ['#ffd23e', '#ffffff'], speed: 4, up: 3, life: 0.5, size: 0.22 }); popup(e.x, 1.4, e.z, 'BONK!', 'bonk'); break;
          case 'bite': emit(8, e.x, 0.6, e.z, { colors: ['#ec4d5c', '#ffffff'], speed: 3, up: 2, life: 0.5, size: 0.25 }); popup(e.x, 1.8, e.z, 'CHOMP', 'bite'); W.shake = Math.max(W.shake, 0.15); break;
          case 'crate': emit(18, e.x, 0.6, e.z, { colors: ['#c98a4e', '#a8693f', '#e3b47c'], speed: 4, up: 5, life: 0.8, size: 0.25 }); popup(e.x, 1.6, e.z, 'Crack!', 'small'); break;
          case 'bramble': emit(30, e.x, 0.8, e.z, { colors: ['#3d6b3a', '#6b3f5a', '#4a2a8a'], speed: 4, up: 5, life: 1, size: 0.3 }); popup(e.x, 2.2, e.z, 'Cleared!', 'big'); W.shake = Math.max(W.shake, 0.2); break;
          case 'gate': emit(20, e.x, 0.5, e.z, { color: '#e8dcc0', speed: 3, up: 2, life: 0.9, size: 0.5, grow: 1.5, grav: 0.5 }); popup(e.x, 2.6, e.z, 'Gate open!', 'big'); break;
          case 'beastDie': emit(40, e.x, 0.8, e.z, { colors: ['#ffd23e', '#ffffff', '#8a3550', '#ec4d5c'], speed: 5, up: 7, life: 1.2, size: 0.32 }); popup(e.x, 2.6, e.z, 'Beast down!', 'big'); W.shake = Math.max(W.shake, 0.35); break;
          case 'beastSpawn': emit(14, e.b.x, 0.3, e.b.z, { color: '#e8dcc0', speed: 3, up: 1, life: 0.8, size: 0.6, grow: 1.5, grav: 0 }); break;
          case 'wake': if (Math.random() < 0.5) popup(e.c.x, 1.3, e.c.z, '!', 'small', '#ffd23e'); break;
          case 'shake': emit(8, e.b.x, 0.5, e.b.z, { color: '#e8dcc0', speed: 3, up: 1, life: 0.5, size: 0.4, grow: 1, grav: 0 }); break;
        }
      }
    }

    /* ---------- per-frame sync ---------- */
    let time = 0;
    function render(S, dt, opt = {}) {
      time += dt;
      if (!W || W.S !== S) build(S);
      waterMat.uniforms.uTime.value = time;
      // daylight: golden hour over the last quarter of the round
      const prog = S.limit ? Math.min(1, S.t / S.limit) : 0, dusk = Math.max(0, (prog - 0.72) / 0.28);
      scene.background.copy(SKY.day).lerp(SKY.dusk, dusk * 0.85); scene.fog.color.copy(scene.background);
      sun.color.set('#fff3d6').lerp(new THREE.Color('#ffb070'), dusk); sun.intensity = 1.9 - dusk * 0.45; hemi.intensity = 1.15 - dusk * 0.25;

      /* herdlings */
      const counts = [0, 0, 0, 0]; let nr = 0, ng = 0;
      for (const c of S.critters) {
        const sp = SPECIES[c.sp], base = sp.size / 1.0;
        if (c.state === 'ko') {
          const age = HG.TUNE.koTime - c.ko; if (age < 1.6) { setM(W.ghost, ng++, c.x, 0.4 + age * 1.4, c.z, 0, 0, 0, base * (1 - age / 2)); }
          continue;
        }
        let y = c.y, sx = 1, sy = 1, rx = 0, rz = 0;
        const ry = Math.PI / 2 - c.face;
        if (c.state === 'wild') { const b = Math.sin(time * 1.6 + c.id); sy = 0.78 + b * 0.04; sx = 1.12 - b * 0.03; rz = 0.25; }
        else if (c.state === 'air') { rx = c.air.t * 13; sy = 1.08; sx = 0.94; }
        else if (c.state === 'carry') { y += Math.abs(Math.sin(time * 13 + c.id)) * 0.07; rx = -0.22; }
        else if (c.state === 'attack') { rx = 0.5 + Math.sin(time * 22 + c.id) * 0.25; }
        else if (c.state === 'smash' || c.state === 'chew' || c.state === 'pull') { const b = Math.abs(Math.sin(c.hop)); rx = 0.15 + b * 0.35; sy = 1 - b * 0.08; }
        else if (c.moving > 0.4) { const h = Math.abs(Math.sin(c.hop)), q = 1 - h; y += h * 0.32 * base * 1.6; sx = 1 + q * 0.12; sy = 1 - q * 0.14; }
        else { const b = Math.sin(time * 2.4 + c.id * 1.7); sy = 1 + b * 0.03; }
        if (sp.swim && c.state !== 'air' && c.state !== 'attack') y += 0.22 + Math.sin(time * 3 + c.id) * 0.06;
        if (c.state === 'swim') y -= 0.18;
        setM(W.crit[c.sp].body, counts[c.sp]++, c.x, y, c.z, rx, ry, rz, base * sx, base * sy, base * sx);
        if (c.owner >= 0 && c.state !== 'air') { setM(W.rings, nr, c.x, 0.035, c.z, 0, 0, 0, base); W.rings.setColorAt(nr, col.set(S.keepers[c.owner].color)); nr++; }
      }
      W.crit.forEach((im, i) => im.setCount(counts[i]));
      W.rings.count = nr; W.rings.instanceMatrix.needsUpdate = true; if (W.rings.instanceColor) W.rings.instanceColor.needsUpdate = true;
      W.ghost.count = ng; W.ghost.instanceMatrix.needsUpdate = true;

      /* loot and crates */
      used = 0;
      const lc = {}; for (const k in W.loot) lc[k] = 0;
      for (const it of S.items) {
        if (it.gone) continue;
        const spin = it.carriers.length ? 0 : time * 1.6 + it.id, pop = it.pop ? 1 - it.pop * 0.6 : 1;
        const sh = it.shake ? Math.sin(time * 60) * 0.06 : 0;
        setM(W.loot[it.kind].body, lc[it.kind]++, it.x + sh, it.y + (it.carriers.length ? 0 : Math.sin(time * 2 + it.id) * 0.05), it.z, 0, it.kind === 'trophy' || it.kind === 'shell' ? it.id : spin, 0, pop);
        if (it.carriers.length) {
          const T = it.team >= 0 ? it.team : it.carriers[0].team, s = it.str ? it.str[T] : 0;
          label(it.x, it.y + it.r * 2 + 0.9, it.z, `${s}/${it.w}`, it.lift ? 'cnt lift' : 'cnt', S.teams[T] ? S.teams[T].color : '#fff');
          if (it.hint === 'floatie') label(it.x, it.y + it.r * 2 + 1.7, it.z, 'needs Floaties', 'hint', SPECIES[3].color);
          else if (it.hint === 'lever') label(it.x, it.y + it.r * 2 + 1.7, it.z, 'gate shut: Bouncers pull the lever', 'hint', SPECIES[1].color);
          else if (it.hint === 'tug') label(it.x, it.y + it.r * 2 + 1.7, it.z, 'TUG!', 'hint tug', '#fff');
        }
      }
      for (const k in W.loot) W.loot[k].setCount(lc[k]);
      const cc = { wood: 0, gift: 0 };
      for (const c of S.crates) { if (!c.alive) continue; const w = c.hit ? Math.sin(time * 50) * 0.06 : 0; setM(W.crates[c.kind].body, cc[c.kind]++, c.x, 0, c.z, w, c.id, w, 1); }
      for (const k in W.crates) W.crates[k].setCount(cc[k]);

      /* obstacles */
      for (const b of S.brambles) { const m = W.brambles.get(b.id); if (!m) continue; m.visible = b.alive; if (b.hit) m.position.x = b.x + Math.sin(time * 70) * 0.05; if (b.alive && b.hp < b.maxHp) label(b.ox, 2.4, b.oz, `${Math.round((b.hp / b.maxHp) * 100)}%`, 'hp', '#c9a0ff'); }
      S.pens.forEach((p, i) => {
        const g = W.gates[i]; if (p.open) { g.position.y = Math.max(-2.6, g.position.y - dt * 3); g.visible = g.position.y > -2.5; } else g.position.x = p.gx + (p.hit ? Math.sin(time * 60) * 0.03 : 0);
        W.levers[i].arm.rotation.z = p.open ? -1.1 : -(p.lever.t / p.lever.need) * 1.1 + (p.hit ? Math.sin(time * 30) * 0.05 : 0);
      });
      for (const c of S.camps) { let n = 0; for (const o of S.critters) if (o.camp === c && o.state === 'wild') n++; if (n) label(c.x, 1.5 + Math.sin(time * 1.5) * 0.15, c.z, 'z z z', 'zzz', SPECIES[c.sp].color); }

      /* beasts */
      S.beasts.forEach((b, i) => {
        const o = W.beasts[i]; o.g.visible = b.alive; o.bar.visible = b.alive && b.hp < b.maxHp;
        if (!b.alive) return;
        o.g.position.set(b.x, 0, b.z); o.g.rotation.y = Math.PI / 2 - b.face;
        const walk = Math.min(1, b.moving / 2);
        o.legs.forEach((l, j) => { l.rotation.z = Math.sin(time * 14 + j * 2.1) * 0.45 * walk; });
        o.body.position.y = Math.abs(Math.sin(time * 14)) * 0.06 * walk; o.body.rotation.x = b.state === 'charge' ? 0.08 : 0;
        const hurt = b.hurt > 0 ? 1 + Math.sin(time * 40) * 0.03 : 1; o.body.scale.set(hurt, 1 / hurt, hurt);
        o.bar.position.set(b.x, 2.6, b.z); o.bar.quaternion.copy(camera.quaternion);
        const f = Math.max(0, b.hp / b.maxHp); o.fg.scale.x = Math.max(0.001, f); o.fg.position.x = -(1 - f) * 0.75;
      });

      /* keepers, reticles, whistles */
      S.keepers.forEach((k, i) => {
        const o = W.keepers[i], mv = Math.min(1, k.moving / 4);
        o.g.position.set(k.x, 0, k.z); o.g.rotation.y = Math.PI / 2 - k.face;
        o.tilt.position.y = Math.abs(Math.sin(time * 11)) * 0.1 * mv; o.tilt.rotation.x = mv * 0.12;
        o.arm.rotation.x = -Math.sin(time * 11) * 0.5 * mv - (k.throwCd > 0 ? (k.throwCd / HG.TUNE.throwCooldown) * 1.6 : 0);
        o.head.rotation.y = Math.sin(time * 0.7 + i) * 0.15;
        const cs = k.calling ? 1.6 + Math.sin(time * 30) * 0.3 : 1; o.glow.scale.setScalar(cs);
        const show = opt.reticles !== false && (!opt.humansOnly || !k.bot);
        o.ret.visible = o.dots.visible = show;
        if (show) {
          const r = k.ret, snap = !!r.ref, pulse = 1 + Math.sin(time * 6) * 0.08;
          o.ret.position.set(r.x, 0.06, r.z); o.ret.scale.setScalar((snap ? 1.45 : 1) * pulse); o.ret.rotation.y = snap ? time * 2 : 0;
          const sp = SPECIES[k.sel], dx = r.x - k.x, dz = r.z - k.z, d = Math.hypot(dx, dz), h = Math.min(sp.arc + d * (sp.vault ? 0.12 : 0.04), 6);
          for (let j = 0; j < 8; j++) { const t = (j + 1) / 9; setM(o.dots, j, k.x + dx * t, 1.0 + 4 * h * t * (1 - t) * 0.8, k.z + dz * t, 0, 0, 0, 1); }
          o.dots.instanceMatrix.needsUpdate = true; o.dots.material.color.set(sp.color);
        }
        o.wh.position.set(k.x, 0.07, k.z); o.wh.scale.setScalar(Math.max(0.01, k.whistle)); o.wh.material.opacity = Math.min(0.9, k.whistle / 2); o.whFill.material.opacity = Math.min(0.14, k.whistle / 30);
        if (!k.bot || opt.names) label(k.x, 3.0, k.z, k.name, 'name', k.color);
      });
      W.nests.forEach((n, i) => { const f = W.flash[i] || 0; n.pad.material.opacity = 0.45 + f * 0.5 + Math.sin(time * 3) * 0.05; n.pad.scale.setScalar(1 + f * 0.08); W.flash[i] = Math.max(0, f - dt * 2); });
      for (let j = used; j < pool.length; j++) if (pool[j].style.display !== 'none') pool[j].style.display = 'none';

      updateParticles(dt);
      updateCamera(S, dt, opt);
      renderer.render(scene, camera);
    }

    function updateCamera(S, dt, opt) {
      const aspect = host.clientWidth / Math.max(1, host.clientHeight), pitch = 0.95;
      let tx, tz, dist;
      const fit = Math.max(S.W / aspect, S.H) * 1.05 + 8;
      if (opt.attract) {
        W.orbit += dt * 0.04; tx = S.W / 2 + Math.cos(W.orbit) * S.W * 0.12; tz = S.H / 2 + Math.sin(W.orbit) * S.H * 0.1; dist = fit * 0.72;
      } else {
        const ks = S.keepers.filter((k) => !k.bot); const list = ks.length ? ks : S.keepers;
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const k of list) { x0 = Math.min(x0, k.x); x1 = Math.max(x1, k.x); z0 = Math.min(z0, k.z); z1 = Math.max(z1, k.z); }
        tx = (x0 + x1) / 2; tz = (z0 + z1) / 2 + 1.5;
        const spread = Math.max((x1 - x0) / aspect, z1 - z0);
        dist = Math.min(fit, Math.max(aspect < 1 ? 32 : 27, 22 + spread * 1.25));
      }
      const k = 1 - Math.exp(-dt * 3.5);
      W.camT.x += (tx - W.camT.x) * k; W.camT.z += (tz - W.camT.z) * k; W.camD += (dist - W.camD) * k;
      W.shake = Math.max(0, W.shake - dt);
      const sh = W.shake * W.shake * 2;
      camera.position.set(W.camT.x + (Math.random() - 0.5) * sh, Math.sin(pitch) * W.camD, W.camT.z + Math.cos(pitch) * W.camD + (Math.random() - 0.5) * sh);
      camera.lookAt(W.camT.x, 0, W.camT.z);
      scene.fog.near = W.camD * 1.1; scene.fog.far = W.camD * 2.6;
    }

    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
      pMat.uniforms.uScale.value = h * 0.9;
    }
    window.addEventListener('resize', resize); resize();

    // little portraits of each species and keeper for the HUD, rendered from the same models
    function icons() {
      const r2 = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r2.setSize(96, 96, false);
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#ffffff', '#888888', 1.4)); const dl = new THREE.DirectionalLight('#ffffff', 1.4); dl.position.set(2, 4, 5); sc.add(dl);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
      const out = SPECIES.map((sp, i) => {
        const g = MD.meshPair(SPG[i], false); g.rotation.y = -0.45; sc.add(g);
        const h = SPG[i].h; cam.position.set(0, h * 0.62, h * 2.15); cam.lookAt(0, h * 0.45, 0);
        r2.render(sc, cam); const url = r2.domElement.toDataURL(); sc.remove(g); return url;
      });
      r2.dispose(); return out;
    }

    return { render, build, onEvents, resize, icons, renderer, camera, scene, get world() { return W; } };
  };
})();
