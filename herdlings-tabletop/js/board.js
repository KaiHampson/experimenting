/* Herdlings Tabletop — the board. A three.js hex island on a wooden table, built from the same low-poly models as
   the real-time game. It reads the rules state (never changes it): build(G) lays out the island, sync(G) moves every
   piece toward where the rules say it is, and fx(events) plays the little moments (throws, bonks, deliveries, the
   tide). Also owns the camera (drag to turn, wheel or pinch to zoom, right-drag or two fingers to pan) and turns
   taps into hex keys. */
(function () {
  'use strict';
  const HT = window.HT;

  HT.createBoard = function (THREE, mergeGeometries, host) {
    const LP = LAB.makeLowpoly(THREE), MD = HG.makeModels(THREE, LP, mergeGeometries);
    const { part, jitter, grp } = LP;
    const TAU = Math.PI * 2, V3 = THREE.Vector3, SQ3 = Math.sqrt(3), INK = '#1d1726';
    const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
    const mobile = matchMedia('(pointer: coarse)').matches;

    const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(mobile ? 1.5 : 2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2e2433'); scene.fog = new THREE.Fog('#2e2433', 45, 120);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 300);
    const hemi = new THREE.HemisphereLight('#fff1dc', '#5a4a3a', 1.1);
    const sun = new THREE.DirectionalLight('#ffe9c7', 2.0);
    sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    scene.add(hemi, sun, sun.target);

    /* ---------- shared geometry ---------- */
    const SPG = HG.SPECIES.map((sp) => MD.species(sp));
    const FIG = SPG.map((g) => 0.46 / g.h); // herdling figure scale: about half a hex tall
    const LOOTG = {};
    for (const k of ['berry', 'coin', 'gem', 'biggem', 'trophy', 'shell']) LOOTG[k] = MD.loot(k);
    LOOTG.acorn = (() => { const r = new THREE.Group();
      part(r, jitter(ico(0.48, 1), 0.03, 3), '#ffc533', { p: [0, 0.55, 0], s: [1, 1.25, 1] });
      part(r, new THREE.SphereGeometry(0.56, 10, 5, 0, TAU, 0, Math.PI / 2), '#8a5a32', { p: [0, 0.85, 0], s: [1, 0.7, 1] });
      part(r, new THREE.CylinderGeometry(0.06, 0.08, 0.3, 5), '#5a3a22', { p: [0.05, 1.3, 0], r: [0, 0, -0.3] });
      part(r, ico(0.1, 0), '#fff3b0', { p: [0.2, 0.55, 0.38], noOutline: true });
      r.scale.setScalar(1.2); return MD.bake(r, 0.05); })();
    LOOTG.ember = (() => { const r = new THREE.Group();
      part(r, jitter(ico(0.32, 0), 0.06, 5), '#ff7a2a', { p: [0, 0.34, 0], em: 1 });
      part(r, jitter(ico(0.2, 0), 0.04, 8), '#ffd23e', { p: [0.12, 0.5, 0.08], em: 1, noOutline: true });
      for (let i = 0; i < 4; i++) part(r, ico(0.12, 0), '#6b3f2a', { p: [Math.cos(i * 1.6) * 0.32, 0.08, Math.sin(i * 1.6) * 0.32] });
      return MD.bake(r, 0.04); })();
    const LOOT_SCALE = { berry: 0.75, coin: 0.85, gem: 0.85, biggem: 0.7, trophy: 0.55, shell: 0.6, acorn: 0.7, ember: 0.9 };

    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new V3(), s4 = new V3(), col = new THREE.Color();
    const setM = (mesh, i, x, y, z, rx, ry, rz, sx, sy, sz) => { p4.set(x, y, z); e4.set(rx, ry, rz, 'YXZ'); q4.setFromEuler(e4); s4.set(sx, sy ?? sx, sz ?? sx); m4.compose(p4, q4, s4); mesh.setMatrixAt(i, m4); };
    function instanced(b, cap, shadow = true) {
      const body = new THREE.InstancedMesh(b.body, MD.M.toon, cap); body.castShadow = shadow; body.receiveShadow = true; body.count = 0; body.frustumCulled = false;
      const line = b.line ? new THREE.InstancedMesh(b.line, MD.M.ink, cap) : null;
      if (line) { line.instanceMatrix = body.instanceMatrix; line.count = 0; line.frustumCulled = false; }
      return { body, line, add(root) { root.add(body); if (line) root.add(line); }, setCount(n) { body.count = n; if (line) line.count = n; body.instanceMatrix.needsUpdate = true; } };
    }

    /* ---------- terrain look ---------- */
    const TH = { meadow: 0.32, hill: 0.62, hearth: 0.7, nest: 0.38, island: 0.26, pen: 0.34, hollow: 0.3, rock: 0.42, woods: 0.36, bramble: 0.32, water: 0 };
    const TC = { meadow: '#86cf5f', hill: '#a9d96a', hearth: '#b99a6a', nest: '#d8b478', island: '#ecd496', pen: '#9fdc72', hollow: '#c4bba6', rock: '#9a958a', woods: '#4f8f42', bramble: '#76924c', causeway: '#dcc48e', flooded: '#5fb4de' };
    const topY = (h) => (h.flooded ? 0.08 : TH[h.terrain] ?? 0.32);
    const hx = (h) => HT.hexXZ(h.q, h.r);

    // hex prism, bottom at 0, height 1: lighter top, darker sides (vertex colours, tinted per instance)
    const tileGeo = (() => {
      const g = new THREE.CylinderGeometry(0.94, 0.99, 1, 6, 1).toNonIndexed(); g.translate(0, 0.5, 0);
      const n = g.attributes.normal, c = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) { const v = n.getY(i) > 0.5 ? 1 : n.getY(i) < -0.5 ? 0.5 : 0.72; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
    })();
    const tileLine = (() => { const g = new THREE.CylinderGeometry(0.965, 1.015, 1.02, 6, 1); g.translate(0, 0.5, 0); return g; })();
    const ringGeo = new THREE.RingGeometry(0.74, 0.9, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2);
    const fillGeo = new THREE.CircleGeometry(0.9, 6, Math.PI / 6).rotateX(-Math.PI / 2);
    const discGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 18);
    const baseGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.035, 10);
    const cloudGeo = ico(0.5, 1);
    const waterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec3 vW;
        void main(){ float wv = sin(vW.x * 1.7 + uTime * 1.3) * sin(vW.z * 1.4 - uTime * 1.0) + 0.5 * sin((vW.x + vW.z) * 2.9 - uTime * 1.8);
          vec3 deep = vec3(0.16, 0.50, 0.80), shallow = vec3(0.34, 0.74, 0.92), foam = vec3(0.95, 0.99, 1.0);
          vec3 c = mix(deep, shallow, step(0.3, wv) * 0.55);
          if (wv > 1.1) c = mix(c, foam, 0.6);
          gl_FragColor = vec4(c, 1.0); }`,
    });

    /* ---------- particles and popups (same recipe as the real-time game) ---------- */
    const PMAX = 1200, pGeo = new THREE.BufferGeometry();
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
        const a = Math.random() * TAU, sp = (o.speed || 2) * (0.4 + Math.random() * 0.8), up = o.up ?? 2;
        col.set(o.colors ? o.colors[(Math.random() * o.colors.length) | 0] : o.color || '#ffffff');
        parts.push({ x: x + (Math.random() - 0.5) * (o.spread || 0.3), y, z: z + (Math.random() - 0.5) * (o.spread || 0.3), vx: Math.cos(a) * sp, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * sp, life: 0, max: (o.life || 0.7) * (0.7 + Math.random() * 0.6), size: (o.size || 0.2) * (0.7 + Math.random() * 0.6), grow: o.grow || 0, grav: o.grav ?? 6, drag: o.drag ?? 2, r: col.r, g: col.g, b: col.b });
      }
    }
    function updateParticles(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life += dt; if (p.life >= p.max) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        p.vy -= p.grav * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vz *= dr; if (!p.grav) p.vy *= dr;
        p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
      }
      let n = 0;
      for (const p of parts) { const k = p.life / p.max; pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z; pCol[n * 3] = p.r; pCol[n * 3 + 1] = p.g; pCol[n * 3 + 2] = p.b; pSize[n] = p.size * (1 + p.grow * k); pAlpha[n] = 1 - k * k; n++; }
      pGeo.setDrawRange(0, n);
      for (const k of ['position', 'color', 'size', 'alpha']) pGeo.attributes[k].needsUpdate = true;
    }
    const layer = document.createElement('div'); layer.className = 'labels'; host.appendChild(layer);
    const pool = []; let used = 0;
    const proj = new V3();
    function toScreen(x, y, z) { proj.set(x, y, z).project(camera); return proj.z < 1 ? [(proj.x * 0.5 + 0.5) * host.clientWidth, (-proj.y * 0.5 + 0.5) * host.clientHeight] : null; }
    function label(x, y, z, html, cls, color) {
      const s = toScreen(x, y, z); if (!s || s[0] < -80 || s[1] < -40 || s[0] > host.clientWidth + 80 || s[1] > host.clientHeight + 40) return;
      let el = pool[used]; if (!el) { el = document.createElement('div'); layer.appendChild(el); pool.push(el); }
      used++;
      if (el._t !== html) { el.innerHTML = html; el._t = html; }
      if (el._c !== cls) { el.className = 'lbl ' + cls; el._c = cls; }
      if (el._col !== color) { el.style.setProperty('--c', color || '#fff'); el._col = color; }
      el.style.transform = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px) translate(-50%, -100%)`; el.style.display = '';
    }
    function popup(x, y, z, text, cls, color, delay = 0) {
      const go = () => { const s = toScreen(x, y, z); if (!s) return;
        const el = document.createElement('div'); el.className = 'pop ' + (cls || ''); el.textContent = text; el.style.setProperty('--c', color || '#fff');
        el.style.left = s[0] + 'px'; el.style.top = s[1] + 'px'; layer.appendChild(el); setTimeout(() => el.remove(), 1500); };
      if (delay) setTimeout(go, delay); else go();
    }

    /* ---------- the world for one match ---------- */
    let W = null;
    const tex = (seed) => LAB.rng(seed);
    function table() {
      const g = new THREE.PlaneGeometry(160, 160, 80, 80); g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position, c = new Float32Array(pos.count * 3), a = new THREE.Color('#8a5a38'), b = new THREE.Color('#6e4429'), r = tex(5);
      const ph = Array.from({ length: 8 }, () => r.f(0, TAU));
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const grain = Math.sin(z * 2.1 + Math.sin(x * 0.13 + ph[0]) * 2.4 + Math.sin(x * 0.05 + ph[1]) * 3) * 0.5 + 0.5;
        const plank = Math.floor((z + 200) / 9) % 2;
        col.copy(a).lerp(b, grain * 0.55 + plank * 0.18); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const m = new THREE.Mesh(g, MD.M.toon); m.position.y = -0.45; m.receiveShadow = true; return m;
    }

    function build(G) {
      if (W) { scene.remove(W.root); W.root.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); }
      parts.length = 0;
      const root = new THREE.Group(); scene.add(root);
      const R = G.R, span = SQ3 * R + 1.6;
      W = { root, G, R, span, tiles: null, tileIdx: new Map(), decoRings: [], nests: [], keepers: [], items: new Map(), beasts: new Map(), groups: new Map(), camps: new Map(), brambles: new Map(), gates: new Map(), levers: new Map(), clouds: new Map(), flyers: [], hints: [], overlay: {}, hearth: null, t: 0 };
      root.add(table());
      // board: wooden frame, sea plate, tiles
      const frame = new THREE.Mesh(new THREE.CylinderGeometry(span + 1.3, span + 1.55, 0.5, 6), new THREE.MeshToonMaterial({ color: '#7a4b2c', gradientMap: MD.M.grad }));
      frame.rotation.y = Math.PI / 6; frame.position.y = -0.2; frame.receiveShadow = true; frame.castShadow = true; root.add(frame);
      const frameLine = new THREE.Mesh(new THREE.CylinderGeometry(span + 1.34, span + 1.59, 0.52, 6), MD.M.ink); frameLine.rotation.y = Math.PI / 6; frameLine.position.y = -0.2; root.add(frameLine);
      const sea = new THREE.Mesh(new THREE.CircleGeometry(span + 0.9, 6, Math.PI / 6 + Math.PI / 2).rotateX(-Math.PI / 2), waterMat); sea.position.y = 0.06; root.add(sea);
      const land = G.list.filter((h) => h.terrain !== 'water');
      const tiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: MD.M.grad }), land.length);
      const tl = new THREE.InstancedMesh(tileLine, MD.M.ink, land.length); tl.instanceMatrix = tiles.instanceMatrix;
      tiles.castShadow = true; tiles.receiveShadow = true;
      land.forEach((h, i) => { W.tileIdx.set(h.key, { i, y: topY(h), cur: topY(h), color: tileColor(h) }); });
      W.tiles = tiles; W.tileLine = tl; root.add(tiles, tl);
      updateTiles(true);
      // decorations, baked per ring so a flooded ring can sink as one
      for (let ring = 0; ring <= R; ring++) {
        const g = new THREE.Group(); decorate(G, g, ring); const b = MD.bake(g, 0.03); const pair = MD.meshPair(b); root.add(pair); W.decoRings[ring] = { g: pair, y: 0 };
      }
      // nests
      G.players.forEach((P) => {
        const n = G.at(P.nest), [x, z] = hx(n), o = MD.nest({ color: P.color, dark: P.dark }, Math.atan2(-z, -x));
        o.g.scale.setScalar(0.34); o.g.position.set(x, TH.nest, z); root.add(o.g); W.nests.push(o);
      });
      // the Hearthstump
      W.hearth = hearthstump(); root.add(W.hearth.g);
      // pens: hedges along the outside edges, a gate, a lever
      for (const P of G.pens) penPieces(G, P, root);
      for (const b of G.brambles) { const h = G.at(b.hex), [x, z] = hx(h); const m = MD.bramble({ cells: [[0, 0]], x: 0.5, z: 0.5 }, b.id * 13 + 7); m.scale.set(1.2, 0.8, 1.2); m.position.set(x, TH.bramble, z); root.add(m); W.brambles.set(b.id, { m, s: 1 }); }
      // fog clouds
      for (const h of G.list) {
        if (h.terrain === 'water') continue;
        const [x, z] = hx(h), g = new THREE.Group(), r = tex(h.seed);
        // low drifting puffs: they hide what is on a hex, not what kind of ground it is
        for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(cloudGeo, W.cloudMat || (W.cloudMat = new THREE.MeshToonMaterial({ color: '#f4f1ff', gradientMap: MD.M.grad, transparent: true, opacity: 0.88 }))); const a = i * 2.1 + r.f(0, 1); m.position.set(Math.cos(a) * 0.32, 0.05 + r.f(0, 0.12), Math.sin(a) * 0.32); m.scale.set(r.f(0.75, 0.95), r.f(0.4, 0.55), r.f(0.75, 0.95)); g.add(m); }
        g.position.set(x, topY(h) + 0.3, z); g.visible = h.fog; root.add(g); W.clouds.set(h.key, { g, a: h.fog ? 1 : 0 });
      }
      // instanced pieces
      W.figs = SPG.map((g) => { const im = instanced(g, 400); im.add(root); return im; });
      W.bases = new THREE.InstancedMesh(baseGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 400); W.bases.count = 0; W.bases.frustumCulled = false; root.add(W.bases);
      W.loot = Object.fromEntries(Object.entries(LOOTG).map(([k, g]) => { const im = instanced(g, 80); im.add(root); return [k, im]; }));
      W.rings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false }), 200); W.rings.count = 0; W.rings.frustumCulled = false; W.rings.renderOrder = 2; root.add(W.rings);
      W.fills = new THREE.InstancedMesh(fillGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, depthWrite: false }), 200); W.fills.count = 0; W.fills.frustumCulled = false; W.fills.renderOrder = 1; root.add(W.fills);
      W.discs = new THREE.InstancedMesh(discGeo, new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: MD.M.grad }), 120); W.discs.count = 0; W.discs.frustumCulled = false; W.discs.castShadow = true; root.add(W.discs);
      W.discLine = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 18), MD.M.ink, 120); W.discLine.instanceMatrix = W.discs.instanceMatrix; W.discLine.count = 0; W.discLine.frustumCulled = false; root.add(W.discLine);
      for (const P of G.players) { const o = MD.keeper({ color: P.color, dark: P.dark }); o.g.scale.setScalar(0.36); root.add(o.g); const [x, z] = hx(G.at(P.keeper)); W.keepers.push({ o, x, z, tx: x, tz: z, hop: 0, face: 0 }); }
      const half = span + 3;
      Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 120 }); sun.shadow.camera.updateProjectionMatrix();
      sun.position.set(-14, 34, 18); sun.target.position.set(0, 0, 0);
      for (const g of [tileGeo, tileLine, ringGeo, fillGeo, discGeo, baseGeo, cloudGeo]) g.userData.shared = true;
      for (const g of [...SPG, ...Object.values(LOOTG)]) { if (g.body) g.body.userData.shared = true; if (g.line) g.line.userData.shared = true; }
      cam.dist = cam.tDist = span * 2.35 + 4; cam.target.set(0, 0, 0); cam.tTarget.set(0, 0, 0);
      sync(G, true);
    }
    function tileColor(h) {
      const base = h.flooded ? TC.flooded : h.causeway && h.terrain === 'meadow' ? TC.causeway : TC[h.terrain] || TC.meadow;
      const r = tex(h.seed); col.set(base); col.offsetHSL(r.f(-0.012, 0.012), r.f(-0.04, 0.04), r.f(-0.035, 0.035));
      return col.clone();
    }
    function updateTiles(instant) {
      const G = W.G;
      for (const h of G.list) {
        const t = W.tileIdx.get(h.key); if (!t) continue;
        const [x, z] = hx(h), want = h.flooded ? 0.02 : TH[h.terrain] ?? 0.32;
        if (instant) t.cur = want; else t.cur += (want - t.cur) * 0.08;
        setM(W.tiles, t.i, x, 0, z, 0, 0, 0, 1, Math.max(0.02, t.cur), 1);
        W.tiles.setColorAt(t.i, t.color);
      }
      W.tiles.instanceMatrix.needsUpdate = true; if (W.tiles.instanceColor) W.tiles.instanceColor.needsUpdate = true;
    }
    function decorate(G, g, ring) {
      for (const h of G.list) {
        if (h.ring !== ring) continue;
        const [x, z] = hx(h), y = TH[h.terrain] ?? 0.32, r = tex(h.seed + 17);
        if (h.terrain === 'woods') {
          for (let i = 0; i < 3; i++) { const o = LP.builders.tree.build({ type: r.chance(0.5) ? 'pine' : 'round', leaves: r.pick(['leaf', 'green', 'moss', 'lime']), height: r.f(0.9, 1.2), seed: r.i(1, 99999) }); const a = i * 2.1 + r.f(0, 1); o.g.scale.setScalar(r.f(0.5, 0.62)); o.g.position.set(x + Math.cos(a) * 0.45, y, z + Math.sin(a) * 0.45); o.g.rotation.y = r.f(0, TAU); g.add(o.g); }
        } else if (h.terrain === 'rock') {
          const o = LP.builders.rock.build({ kind: r.pick(['boulder', 'pile']), stone: r.pick(['stone', 'slate']), gem: 'teal', moss: r.chance(0.4), seed: r.i(1, 9999) }); o.g.scale.setScalar(0.8); o.g.position.set(x, y, z); o.g.rotation.y = r.f(0, TAU); g.add(o.g);
        } else if (h.terrain === 'hill') {
          part(g, jitter(new THREE.DodecahedronGeometry(0.16, 0), 0.04, h.seed), 'stone', { p: [x + r.f(-0.5, 0.5), y + 0.08, z + r.f(-0.5, 0.5)] });
          for (let k = 0; k < 4; k++) part(g, new THREE.ConeGeometry(0.05, r.f(0.18, 0.3), 3), r.pick(['#4fa356', '#6dbb57']), { p: [x + r.f(-0.6, 0.6), y + 0.1, z + r.f(-0.6, 0.6)], noOutline: true });
        } else if (h.terrain === 'meadow' || h.terrain === 'island' || h.terrain === 'pen') {
          if (h.causeway) for (let k = 0; k < 3; k++) part(g, new THREE.CylinderGeometry(0.17, 0.19, 0.06, 7), '#c9b48a', { p: [x + r.f(-0.35, 0.35), y + 0.03, z + r.f(-0.35, 0.35)], noOutline: true });
          const n = h.terrain === 'island' ? 1 : 3;
          for (let k = 0; k < n; k++) {
            const px = x + r.f(-0.65, 0.65), pz = z + r.f(-0.65, 0.65);
            if (r.chance(0.7)) for (let j = 0; j < 3; j++) part(g, new THREE.ConeGeometry(0.04, r.f(0.15, 0.28), 3), r.pick(['#3f9a3c', '#5bb04a', '#4ca843']), { p: [px + r.f(-0.08, 0.08), y + 0.08, pz + r.f(-0.08, 0.08)], r: [r.f(-0.3, 0.3), 0, r.f(-0.3, 0.3)], noOutline: true });
            else { part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 3), '#3f9a3c', { p: [px, y + 0.1, pz], noOutline: true }); part(g, ico(0.06, 0), r.pick(['#ffffff', '#ffd23e', '#f566b4', '#48b4f2']), { p: [px, y + 0.21, pz], noOutline: true }); }
          }
        } else if (h.terrain === 'hollow') {
          for (let k = 0; k < 4; k++) part(g, jitter(new THREE.DodecahedronGeometry(0.1, 0), 0.03, h.seed + k), 'slate', { p: [x + r.f(-0.6, 0.6), y + 0.05, z + r.f(-0.6, 0.6)], noOutline: true });
        } else if (h.terrain === 'island') { /* sand only */ }
      }
      // reeds around ponds (on land next to water, ring-local)
    }
    function hearthstump() {
      const b = MD.bake((() => { const g = new THREE.Group();
        part(g, jitter(new THREE.CylinderGeometry(0.72, 0.9, 0.7, 10, 2), 0.05, 41), 'bark', { p: [0, 0.35, 0] });
        part(g, jitter(new THREE.CylinderGeometry(0.76, 0.76, 0.1, 10), 0.03, 42), 'moss', { p: [0, 0.72, 0] });
        part(g, new THREE.CylinderGeometry(0.55, 0.55, 0.1, 10), '#2f2420', { p: [0, 0.74, 0], noOutline: true });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; part(g, jitter(new THREE.ConeGeometry(0.16, 0.6, 5), 0.03, i), C(PAL().bark, -0.05), { p: [Math.cos(a) * 0.86, 0.12, Math.sin(a) * 0.86], r: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1] }); }
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; part(g, jitter(new THREE.DodecahedronGeometry(0.12, 0), 0.03, i), '#3a3236', { p: [Math.cos(a) * 0.3, 0.8, Math.sin(a) * 0.3], noOutline: true }); }
        return g; })(), 0.035);
      const g = MD.meshPair(b); g.position.y = TH.hearth;
      const coals = new THREE.Group(); g.add(coals);
      const fire = new THREE.Group(); fire.visible = false; g.add(fire);
      const fm = new THREE.MeshBasicMaterial({ color: '#ffb23e', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.16 - i * 0.015, 0.7 + (i % 2) * 0.3, 6), fm); m.position.set(Math.cos(i * 1.3) * 0.18, 1.1, Math.sin(i * 1.3) * 0.18); fire.add(m); }
      const glow = new THREE.PointLight('#ff9a3e', 0, 7, 1.6); glow.position.y = 1.2; g.add(glow);
      return { g, coals, fire, glow, lit: 0, shown: 0 };
    }
    const PAL = () => LAB.PAL, C = (c, d) => LAB.col.shift(c, d);
    function penPieces(G, P, root) {
      const cells = new Set(P.cells), hedge = new THREE.Group();
      let gateEdge = null;
      for (const k of P.cells) {
        const h = G.at(k), [x, z] = hx(h);
        HT.DIRS.forEach(([dq, dr], d) => {
          const n = G.H(h.q + dq, h.r + dr); if (n && cells.has(n.key)) return;
          const [nx, nz] = n ? hx(n) : [x + (SQ3 * (dq + dr / 2)), z + 1.5 * dr];
          const mx = (x + nx) / 2, mz = (z + nz) / 2, ang = Math.atan2(nx - x, nz - z);
          if (P.gate && P.gate.a === k && P.gate.b === (n && n.key)) { gateEdge = { mx, mz, ang }; return; }
          part(hedge, jitter(new THREE.BoxGeometry(1.0, 0.5, 0.2, 2, 1, 1), 0.03, mx * 9 + mz), '#3f8f46', { p: [mx, TH.pen + 0.25, mz], r: [0, ang, 0] });
          part(hedge, jitter(ico(0.16, 0), 0.04, mx * 3 + mz * 5), '#4fa356', { p: [mx, TH.pen + 0.52, mz], s: [1.6, 0.7, 1] });
        });
      }
      root.add(MD.meshPair(MD.bake(hedge, 0.03)));
      if (gateEdge) { const g = MD.gate({ side: 'E' }); g.scale.set(0.5, 0.3, 0.55); g.position.set(gateEdge.mx, TH.pen, gateEdge.mz); g.rotation.y = gateEdge.ang + Math.PI / 2; root.add(g); W.gates.set(P.id, { g, ang: gateEdge.ang + Math.PI / 2, open: 0 }); }
      if (P.lever) { const l = MD.lever(); const [x, z] = hx(G.at(P.lever)); l.g.scale.setScalar(0.7); l.g.position.set(x + 0.35, TH.pen, z - 0.2); root.add(l.g); W.levers.set(P.id, { l, open: 0 }); }
    }

    /* ---------- following the rules state ---------- */
    const keeperSpot = (G, pid, key) => { const [x, z] = hx(G.at(key)); const same = G.players.filter((p) => p.keeper === key); const i = same.findIndex((p) => p.id === pid); const a = 2.4 + i * 1.1; return [x + Math.cos(a) * 0.45, z + Math.sin(a) * 0.45]; };
    function sync(G, instant) {
      if (!W) return;
      W.G = G;
      // tiles that changed: brambles chewed, floods
      for (const h of G.list) { const t = W.tileIdx.get(h.key); if (t) t.color = tileColor(h); }
      updateTiles(instant);
      // keepers
      G.players.forEach((P, i) => { const k = W.keepers[i], [x, z] = keeperSpot(G, P.id, P.keeper); k.tx = x; k.tz = z; if (instant) { k.x = x; k.z = z; } });
      // items
      const live = new Set();
      for (const it of G.items) {
        if (it.gone) continue; live.add(it.id);
        let v = W.items.get(it.id);
        const [x, z] = hx(G.at(it.hex));
        if (!v) { v = { id: it.id, kind: it.kind, x, z, path: [], s: instant ? 1 : 0, out: 0 }; W.items.set(it.id, v); }
        v.hex = it.hex; v.it = it;
        if (!v.path.length) { v.tx = x; v.tz = z; }
        if (instant) { v.x = x; v.z = z; v.path.length = 0; v.s = 1; }
      }
      for (const [id, v] of W.items) if (!live.has(id) && !v.out) v.out = 0.001; // shrink away
      // beasts
      for (const b of G.beasts) {
        let v = W.beasts.get(b.id), [x, z] = hx(G.at(b.hex));
        if (!v && !b.alive) continue;
        if (!v) { const o = MD.beast(); o.g.scale.setScalar(b.queen ? 0.62 : 0.4); if (b.queen) addCrown(o.g); W.root.add(o.g); v = { o, x, z, s: instant ? 1 : 0, face: 0 }; W.beasts.set(b.id, v); }
        v.tx = x; v.tz = z; v.b = b; if (instant) { v.x = x; v.z = z; }
      }
      // groups
      const gl = new Set();
      for (const g of G.groups) {
        gl.add(g.id); let v = W.groups.get(g.id);
        if (!v) { const P = G.players[g.owner], k = W.keepers[g.owner]; v = { id: g.id, arc: instant ? 1 : 0, fx: k.x, fz: k.z, owner: g.owner }; W.groups.set(g.id, v); }
        v.g = g;
      }
      for (const id of [...W.groups.keys()]) if (!gl.has(id)) W.groups.delete(id);
      // camps
      for (const c of G.camps) { if (c.n > 0 && !W.camps.has(c.id)) W.camps.set(c.id, { c, s: instant ? 1 : 0 }); if (c.n <= 0) W.camps.delete(c.id); }
      // brambles, gates, levers, fog
      for (const b of G.brambles) { const v = W.brambles.get(b.id); if (v) v.cleared = b.cleared; }
      for (const P of G.pens) { const g = W.gates.get(P.id), l = W.levers.get(P.id); if (g) g.want = P.open ? 1 : 0; if (l) l.want = P.open ? 1 : 0; if (instant) { if (g) g.open = g.want; if (l) l.open = l.want; } }
      for (const h of G.list) { const c = W.clouds.get(h.key); if (c) { c.want = h.fog ? 1 : 0; if (instant) c.a = c.want; } }
      // flood: rings sink
      for (const h of G.list) if (h.flooded) { const d = W.decoRings[h.ring]; if (d) d.want = -0.9; }
      W.hearth.lit = hearthLevel(G);
    }
    function hearthLevel(G) {
      if (G.result && (G.result.win || G.result.reason === 'ember' || G.result.reason === 'acorn')) return 4;
      if (G.omen.id === 'ember') return G.coop ? G.teamEmbers || 0 : Math.max(0, ...G.players.map((p) => p.embers));
      return 0;
    }
    function addCrown(g) {
      const c = MD.meshPair(MD.bake((() => { const r = new THREE.Group(); part(r, new THREE.CylinderGeometry(0.42, 0.5, 0.3, 8, 1, true), 'gold', { p: [0, 0, 0] }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; part(r, new THREE.ConeGeometry(0.1, 0.32, 4), 'gold', { p: [Math.cos(a) * 0.44, 0.28, Math.sin(a) * 0.44] }); part(r, ico(0.06, 0), '#ec4d5c', { p: [Math.cos(a) * 0.47, 0.05, Math.sin(a) * 0.47], noOutline: true }); } return r; })(), 0.04));
      c.position.set(0, 1.05, 1.15); c.rotation.x = -0.25; g.add(c);
    }

    /* ---------- one-off moments ---------- */
    const pidColor = (G, pid) => (pid != null && G.players[pid] ? G.players[pid].color : '#ffffff');
    function fx(evs, G) {
      if (!W) return;
      for (const e of evs) {
        const at = (k) => { const h = G.at(k); const [x, z] = hx(h); return [x, topY(h), z]; };
        switch (e.type) {
          case 'whistle': { const [x, y, z] = at(e.hex); W.pulses = (W.pulses || []).concat({ x, z, t: 0, c: pidColor(G, e.pid) }); emit(6, x, y + 1, z, { colors: ['#ffffff', pidColor(G, e.pid)], speed: 1.5, up: 2, life: 0.6, size: 0.18 }); popup(x, y + 1.6, z, '♪ fweet!', 'small', pidColor(G, e.pid)); break; }
          case 'recruit': { const [x, y, z] = at(e.hex), k = W.keepers[e.pid]; for (let i = 0; i < e.n; i++) W.flyers.push({ sp: e.sp, fx: x + (i - 1) * 0.3, fz: z, tx: k.tx, tz: k.tz, t: -i * 0.12, d: 0.8, team: e.pid }); W.camps.delete(e.cid); popup(x, y + 1, z, `+${e.n} ${HG.SPECIES[e.sp].name}s`, 'small', pidColor(G, e.pid)); break; }
          case 'recall': { const [x, , z] = at(e.hex), k = W.keepers[e.pid]; let i = 0; for (let s = 0; s < 4; s++) for (let j = 0; j < Math.min(e.n[s], 4); j++) W.flyers.push({ sp: s, fx: x, fz: z, tx: k.tx, tz: k.tz, t: -(i++) * 0.06, d: 0.7, team: e.pid }); break; }
          case 'throw': {
            const k = W.keepers[e.pid]; emit(5, k.x, 0.6, k.z, { color: '#efe4c8', speed: 1.2, up: 1, life: 0.4, size: 0.25, grow: 1.2, grav: 0 });
            if (W.groups.has(e.gid)) { const [x, , z] = at(e.to); let i = 0; for (let s = 0; s < 4; s++) for (let j = 0; j < Math.min(e.n[s], 4); j++) W.flyers.push({ sp: s, fx: k.x, fz: k.z, tx: x, tz: z, t: -(i++) * 0.06, d: 0.7, team: e.pid }); }
            break;
          }
          case 'decoy': { const [x, y, z] = at(e.hex); emit(10, x, y + 0.2, z, { color: '#f4f1ff', speed: 1.5, up: 1, life: 0.6, size: 0.35, grow: 1.4, grav: 0 }); popup(x, y + 0.9, z, 'Bluff!', 'small', pidColor(G, e.pid)); break; }
          case 'ko': { const [x, y, z] = at(e.hex); emit(8, x, y + 0.3, z, { colors: ['#ffffff', '#e9e1f7'], speed: 1.6, up: 1.2, life: 0.6, size: 0.3, grow: 1, grav: 0 }); popup(x + (Math.random() - 0.5) * 0.6, y + 1.1, z, e.why === 'bite' ? 'CHOMP' : 'BONK!', e.why === 'bite' ? 'bite' : 'bonk', null, Math.random() * 250); break; }
          case 'hit': { const [x, y, z] = at(e.hex); emit(8, x, y + 0.5, z, { colors: ['#ffd23e', '#ffffff'], speed: 2.5, up: 2, life: 0.5, size: 0.18 }); popup(x, y + 1.4, z, '−' + e.n, 'bite'); break; }
          case 'bite': W.shake = Math.max(W.shake || 0, 0.1); break;
          case 'beastDie': { const [x, y, z] = at(e.hex); emit(36, x, y + 0.5, z, { colors: ['#ffd23e', '#ffffff', '#8a3550', '#ec4d5c'], speed: 3.5, up: 5, life: 1.1, size: 0.24 }); popup(x, y + 1.8, z, 'Beast down!', 'big'); W.shake = 0.3; const v = W.beasts.get(e.bid); if (v) v.dead = 0.001; break; }
          case 'beastSpawn': { const [x, y, z] = at(e.hex); emit(14, x, y + 0.2, z, { color: '#e8dcc0', speed: 2, up: 1, life: 0.8, size: 0.45, grow: 1.5, grav: 0 }); break; }
          case 'beastGone': { const v = W.beasts.get(e.bid); if (v) v.dead = 0.001; break; }
          case 'beastMove': { const v = W.beasts.get(e.bid); if (v) { const [x, , z] = at(e.to); v.tx = x; v.tz = z; } break; }
          case 'chew': { const [x, y, z] = at(e.hex); emit(10, x, y + 0.5, z, { colors: ['#3d6b3a', '#6b3f5a'], speed: 2, up: 2.5, life: 0.6, size: 0.18 }); popup(x, y + 1.3, z, 'chomp chomp', 'small'); break; }
          case 'bramble': { const [x, y, z] = at(e.hex); emit(30, x, y + 0.5, z, { colors: ['#3d6b3a', '#6b3f5a', '#4a2a8a'], speed: 3, up: 4, life: 1, size: 0.24 }); popup(x, y + 1.6, z, 'Cleared!', 'big'); W.shake = 0.2; break; }
          case 'gate': { const [x, y, z] = at(e.hex); emit(16, x, y + 0.3, z, { color: '#e8dcc0', speed: 2, up: 1.5, life: 0.9, size: 0.4, grow: 1.5, grav: 0.5 }); popup(x, y + 1.6, z, 'Gate open!', 'big'); break; }
          case 'carry': { const v = W.items.get(e.iid); if (v) { v.path = e.path.map((k) => hx(G.at(k))); } break; }
          case 'deliver': {
            const v = W.items.get(e.iid), [x, y, z] = at(e.hex), c = e.kind === 'ember' ? '#ff9a3e' : G.coop ? '#ffd23e' : (G.players.find((p) => p.team === e.side) || {}).color;
            if (v) v.out = 0.001;
            emit(26, x, y + 1, z, { colors: ['#ffd23e', '#ffffff', c], speed: 3, up: 5, life: 1.1, size: 0.22 });
            popup(x, y + 2, z, e.kind === 'acorn' ? 'The Acorn!' : '+' + e.v, e.kind === 'acorn' ? 'big' : 'score', c, 250); break;
          }
          case 'hatch': { const k = W.keepers[e.pid]; emit(12, k.x, 0.8, k.z, { colors: [HG.SPECIES[e.sp].color, '#ffffff'], speed: 1.5, up: 3, life: 0.8, size: 0.18 }); popup(k.x, 1.6, k.z, 'hatched!', 'small', HG.SPECIES[e.sp].color); break; }
          case 'koBack': break;
          case 'spawnItem': { const [x, y, z] = at(e.hex); emit(12, x, y + 0.3, z, { colors: ['#ffd23e', '#ffffff'], speed: 1.5, up: 3, life: 0.8, size: 0.16 }); break; }
          case 'campSpawn': { const [x, y, z] = at(e.hex); emit(10, x, y + 0.3, z, { color: '#ffffff', speed: 1.5, up: 2, life: 0.8, size: 0.2 }); break; }
          case 'itemLost': { const v = W.items.get(e.iid); if (v) v.out = 0.001; const [x, y, z] = at(e.hex); emit(12, x, y + 0.2, z, { colors: ['#9fe6ff', '#ffffff'], speed: 1.5, up: 3, life: 0.7, size: 0.18 }); break; }
          case 'drain': { const P = G.players[e.pid], [x, y, z] = at(P.nest); popup(x, y + 2.2, z, '−' + e.n, 'bite'); W.shake = 0.35; break; }
          case 'flood': for (const k of e.keys) { const [x, , z] = at(k); emit(3, x, 0.2, z, { colors: ['#9fe6ff', '#ffffff'], speed: 1.2, up: 2.5, life: 0.8, size: 0.2 }); } W.shake = 0.25; break;
          case 'hint': { const [x, y, z] = at(e.hex); W.hints.push({ x, y: y + 1.25, z, text: e.text, t: 0 }); break; }
          case 'hill': { const P = G.players[e.pid]; popup(0, 2, 0, `+${e.n}`, 'score', P.color, e.pid * 300); break; }
        }
      }
    }

    /* ---------- planning overlay: reach, targets, tokens ---------- */
    function overlay(o) { if (W) W.overlay = o || {}; }

    /* ---------- camera ---------- */
    const cam = { yaw: 0, tYaw: 0, pitch: 0.95, dist: 30, tDist: 30, target: new V3(), tTarget: new V3() };
    function view(pid) {
      if (!W) return;
      if (pid == null) { cam.tYaw = cam.yaw; return; }
      const [x, z] = hx(W.G.at(W.G.players[pid].nest));
      let a = Math.atan2(x, z); while (a - cam.yaw > Math.PI) a -= TAU; while (a - cam.yaw < -Math.PI) a += TAU;
      cam.tYaw = a; cam.tTarget.set(0, 0, 0); cam.tDist = W.span * 2.35 + 4;
    }
    function focus(key, zoom) { if (!W || !key) return; const [x, z] = hx(W.G.at(key)); cam.tTarget.set(x * 0.6, 0, z * 0.6); if (zoom) cam.tDist = Math.max(10, W.span * 1.6); }
    const el = renderer.domElement, ptrs = new Map();
    let drag = null, onTap = () => {}, onHover = () => {}, pinch = null;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: cam.tDist, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; return; }
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, pan: e.button === 2 || e.shiftKey, moved: false };
    });
    el.addEventListener('pointermove', (e) => {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        cam.tDist = clampD(pinch.dist * pinch.d / Math.max(20, d)); panBy(mx - pinch.mx, my - pinch.my); pinch.mx = mx; pinch.my = my; return;
      }
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true;
        if (drag.moved) { if (drag.pan) panBy(dx, dy); else { cam.tYaw -= dx * 0.006; cam.pitch = Math.max(0.45, Math.min(1.35, cam.pitch + dy * 0.004)); } }
        drag.x = e.clientX; drag.y = e.clientY; return;
      }
      if (e.pointerType === 'mouse') onHover(pickKey(e.clientX, e.clientY), e.clientX, e.clientY);
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (drag && !drag.moved && ptrs.size === 0) onTap(pickKey(e.clientX, e.clientY), e.clientX, e.clientY);
      if (ptrs.size === 0) drag = null;
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; pinch = null; });
    el.addEventListener('pointerleave', () => onHover(null));
    el.addEventListener('wheel', (e) => { e.preventDefault(); cam.tDist = clampD(cam.tDist * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    const clampD = (d) => Math.max(7, Math.min(W ? W.span * 3.6 + 10 : 80, d));
    function panBy(dx, dy) {
      const k = cam.dist * 0.0016, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
      cam.tTarget.x -= (dx * c + dy * s) * k; cam.tTarget.z -= (-dx * s + dy * c) * k;
      const lim = W ? W.span : 10; cam.tTarget.x = Math.max(-lim, Math.min(lim, cam.tTarget.x)); cam.tTarget.z = Math.max(-lim, Math.min(lim, cam.tTarget.z));
    }
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new V3(0, 1, 0), -0.35), hit = new V3();
    function pickKey(cx, cy) {
      if (!W) return null;
      const r = el.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(plane, hit)) return null;
      // world → axial (pointy-top, size 1), cube rounding
      const q = (SQ3 / 3) * hit.x - hit.z / 3, rr = (2 / 3) * hit.z;
      let x = q, z = rr, y = -x - z, rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
      const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
      if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
      const h = W.G.H(rx, rz); return h ? h.key : null;
    }
    function screenOf(key, lift = 1) { if (!W || !key) return null; const h = W.G.at(key); const [x, z] = hx(h); return toScreen(x, topY(h) + lift, z); }

    /* ---------- drawing ---------- */
    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (Math.abs(vo.x - vo.tx) + Math.abs(vo.y - vo.ty) > 0.5 || Math.abs(vo.z - vo.tz) > 0.002) {
        const k = 1 - Math.exp(-dt * 8); vo.x += (vo.tx - vo.x) * k; vo.y += (vo.ty - vo.y) * k; vo.z += (vo.tz - vo.z) * k; applyView();
      }
      if (!W) { renderer.render(scene, camera); return; }
      W.t += dt; waterMat.uniforms.uTime.value = W.t;
      used = 0;
      const G = W.G, ease = 1 - Math.exp(-dt * 7);
      // camera
      if (cam.spin) cam.tYaw += cam.spin * dt;
      cam.yaw += (cam.tYaw - cam.yaw) * (1 - Math.exp(-dt * 5)); cam.dist += (cam.tDist - cam.dist) * ease; cam.target.lerp(cam.tTarget, ease);
      const sh = (W.shake || 0) * 0.5; W.shake = Math.max(0, (W.shake || 0) - dt);
      camera.position.set(cam.target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist + (Math.random() - 0.5) * sh, Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist + (Math.random() - 0.5) * sh);
      camera.lookAt(cam.target.x, 0, cam.target.z);
      updateTiles(false);
      for (const d of W.decoRings) if (d && d.want != null) { d.y += (d.want - d.y) * 0.05; d.g.position.y = d.y; }
      // keepers
      W.keepers.forEach((k, i) => {
        const dx = k.tx - k.x, dz = k.tz - k.z, d = Math.hypot(dx, dz);
        if (d > 0.01) { const st = Math.min(d, dt * 3.2); k.x += (dx / d) * st; k.z += (dz / d) * st; k.hop += dt * 10; k.face = Math.atan2(dx, dz); }
        const h = G.at(G.players[i].keeper), base = Math.max(topY(h), surfaceAt(k.x, k.z));
        k.o.g.position.set(k.x, base + (d > 0.01 ? Math.abs(Math.sin(k.hop)) * 0.15 : 0), k.z);
        k.o.g.rotation.y += (k.face - k.o.g.rotation.y) * 0.15;
        k.o.glow.material.opacity = 0.3 + Math.sin(W.t * 3 + i) * 0.12;
      });
      // herdling figures: groups, followers, camps and flyers
      const counts = [0, 0, 0, 0]; let bases = 0;
      const fig = (sp, x, y, z, ry, team, tilt = 0) => {
        const im = W.figs[sp]; if (counts[sp] >= 400) return; const s = FIG[sp];
        setM(im.body, counts[sp]++, x, y, z, tilt, ry, 0, s);
        if (team != null && bases < 400) { setM(W.bases, bases, x, y - 0.01, z, 0, 0, 0, 1); col.set(team); W.bases.setColorAt(bases++, col); }
      };
      const byHex = new Map(); for (const v of W.groups.values()) { const a = byHex.get(v.g.hex) || []; a.push(v); byHex.set(v.g.hex, a); }
      for (const [key, vs] of byHex) {
        const h = G.at(key); if (!h) continue;
        const [hxx, hzz] = hx(h);
        vs.forEach((v, gi) => {
          const g = v.g, it = g.item != null ? W.items.get(g.item) : null, cx = it ? it.x : hxx, cz = it ? it.z : hzz;
          v.arc = Math.min(1, v.arc + dt * 1.7);
          const team = G.players[g.owner].color, list = figList(g.n, 7), sector = TAU / vs.length;
          const busy = HT.beastAt(G, key) ? 'fight' : it ? 'carry' : 'idle';
          list.forEach((sp, j) => {
            const a = gi * sector + (j + 0.5) * (sector / list.length) + 0.4, rad = it ? 0.5 : 0.22 + (list.length > 3 ? 0.25 : 0.1);
            let x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad, y = topY(h);
            const tt = v.arc;
            if (tt < 1) { const k = Math.max(0, Math.min(1, (tt - j * 0.04) / 0.8)); x = v.fx + (x - v.fx) * k; z = v.fz + (z - v.fz) * k; y = y + Math.sin(Math.PI * k) * 1.6 + (1 - k) * 0.5; }
            const bob = busy === 'carry' ? Math.abs(Math.sin(W.t * 7 + j)) * 0.06 : busy === 'fight' ? Math.abs(Math.sin(W.t * 11 + j * 2)) * 0.1 : 0;
            fig(sp, x, y + bob, z, Math.atan2(cx - x, cz - z), team);
          });
          if (list.length && v.arc >= 1) label(cx, topY(h) + 0.95, cz + (it ? 0 : 0), counts4(g.n), 'cnt', team);
        });
      }
      // followers walk with their keeper
      G.players.forEach((P, i) => {
        const k = W.keepers[i], list = figList(P.followers, 8);
        list.forEach((sp, j) => { const a = k.o.g.rotation.y + Math.PI + (j - (list.length - 1) / 2) * 0.55, r = 0.42 + (j % 2) * 0.16; const x = k.x + Math.sin(a) * r, z = k.z + Math.cos(a) * r; fig(sp, x, Math.max(surfaceAt(x, z), 0.1) + Math.abs(Math.sin(W.t * 4 + j)) * 0.03, z, k.o.g.rotation.y, P.color); });
        const f = HT.sum(P.followers); if (f) label(k.x, k.o.g.position.y + 1.05, k.z, `${P.mark} ${f}`, 'cnt', P.color);
      });
      for (const v of W.camps.values()) {
        const c = v.c, h = G.at(c.hex); if (!h || h.fog) continue; const [x, z] = hx(h);
        v.s = Math.min(1, v.s + dt * 2);
        for (let j = 0; j < Math.min(3, c.n); j++) { const a = j * 2.1 + 0.3; fig(c.sp, x + Math.cos(a) * 0.32, topY(h) + 0.05, z + Math.sin(a) * 0.32, a, null, 1.35); }
        label(x, topY(h) + 0.75, z, `z<small>z</small> ${c.n}`, 'zzz');
      }
      for (let i = W.flyers.length - 1; i >= 0; i--) {
        const f = W.flyers[i]; f.t += dt / f.d; if (f.t >= 1) { W.flyers.splice(i, 1); continue; } if (f.t < 0) continue;
        const k = f.t; fig(f.sp, f.fx + (f.tx - f.fx) * k, 0.4 + Math.sin(Math.PI * k) * 1.4, f.fz + (f.tz - f.fz) * k, 0, G.players[f.team] ? G.players[f.team].color : null);
      }
      W.figs.forEach((im, s) => im.setCount(counts[s]));
      W.bases.count = bases; W.bases.instanceMatrix.needsUpdate = true; if (W.bases.instanceColor) W.bases.instanceColor.needsUpdate = true;
      // loot
      const lc = {}; for (const k in W.loot) lc[k] = 0;
      const stack = new Map();
      for (const [id, v] of W.items) {
        if (v.path.length) { const [px, pz] = v.path[0], dx = px - v.x, dz = pz - v.z, d = Math.hypot(dx, dz), st = dt * 2.2; if (d <= st) { v.x = px; v.z = pz; v.path.shift(); } else { v.x += (dx / d) * st; v.z += (dz / d) * st; } }
        else { v.x += (v.tx - v.x) * ease; v.z += (v.tz - v.z) * ease; }
        if (v.out) { v.out += dt * 2.2; if (v.out >= 1) { W.items.delete(id); continue; } }
        v.s = Math.min(1, v.s + dt * 2.5);
        const h = G.at(v.hex); if (!h || (h.fog && !v.out)) continue;
        const n = stack.get(v.hex) || 0; stack.set(v.hex, n + 1);
        const sc = LOOT_SCALE[v.kind] * popS(v.s) * (v.out ? 1 - v.out : 1), y = Math.max(surfaceAt(v.x, v.z), topY(h)) + (v.path.length ? 0.35 : 0) + (v.out ? v.out * 0.8 : 0) + n * 0.12;
        const spin = v.kind === 'coin' || v.kind === 'gem' || v.kind === 'biggem' || v.kind === 'ember' ? W.t * 1.2 + id : id;
        setM(W.loot[v.kind].body, lc[v.kind]++, v.x + n * 0.18, y, v.z - n * 0.1, 0, spin, 0, sc);
        if (!v.out && v.it) itemLabel(G, v, y);
      }
      for (const k in W.loot) W.loot[k].setCount(lc[k]);
      // beasts
      for (const [id, v] of W.beasts) {
        const o = v.o, b = v.b, h = b && G.at(b.hex);
        if (v.dead) { v.dead += dt * 1.5; o.g.scale.setScalar((b.queen ? 0.62 : 0.4) * Math.max(0, 1 - v.dead)); if (v.dead >= 1) { W.root.remove(o.g); W.beasts.delete(id); } continue; }
        if (h && h.fog) { o.g.visible = false; continue; } o.g.visible = true;
        const dx = v.tx - v.x, dz = v.tz - v.z, d = Math.hypot(dx, dz);
        if (d > 0.01) { const st = Math.min(d, dt * 2); v.x += (dx / d) * st; v.z += (dz / d) * st; v.face = Math.atan2(dx, dz); }
        v.s = Math.min(1, v.s + dt * 2);
        o.g.position.set(v.x, (h ? topY(h) : 0.3) + (d > 0.01 ? Math.abs(Math.sin(W.t * 9)) * 0.06 : 0), v.z); o.g.rotation.y += (v.face - o.g.rotation.y) * 0.1;
        o.g.scale.setScalar((b.queen ? 0.62 : 0.4) * popS(v.s));
        o.legs.forEach((l, i) => { l.rotation.z = Math.sin(W.t * (d > 0.01 ? 14 : 2) + i * 1.3) * 0.2; });
        if (b.alive) label(v.x, (h ? topY(h) : 0) + (b.queen ? 1.9 : 1.3), v.z, `${b.queen ? '♛ ' : ''}${b.hp}<small>/${b.max}</small>`, 'hp');
      }
      // brambles, gates, levers, fog, hearth
      for (const v of W.brambles.values()) { if (v.cleared && v.s > 0) { v.s = Math.max(0, v.s - dt * 1.5); v.m.scale.set(1.2 * v.s, 0.8 * v.s, 1.2 * v.s); v.m.visible = v.s > 0; } }
      for (const b of G.brambles) if (!b.cleared) { const h = G.at(b.hex), [x, z] = hx(h); if (b.hp < b.max) label(x, topY(h) + 1.1, z, `${b.hp}<small>/${b.max}</small>`, 'hp'); }
      for (const v of W.gates.values()) { v.open += ((v.want || 0) - v.open) * 0.06; v.g.rotation.y = v.ang + v.open * 1.4; v.g.position.y = TH.pen - v.open * 0.05; }
      for (const v of W.levers.values()) { v.open += ((v.want || 0) - v.open) * 0.08; v.l.arm.rotation.z = -0.7 + v.open * 1.4; }
      for (const [, c] of W.clouds) { if (c.want == null) continue; c.a += (c.want - c.a) * 0.05; c.g.visible = c.a > 0.02; if (c.g.visible) { c.g.scale.setScalar(0.5 + c.a * 0.5); c.g.position.y = 0.42 + (1 - c.a) * 1.4 + Math.sin(W.t * 0.8 + c.g.position.x) * 0.04; c.g.rotation.y = W.t * 0.05 + c.g.position.z; } }
      const hs = W.hearth; hs.shown += (hs.lit - hs.shown) * 0.05; hs.fire.visible = hs.shown > 0.3; hs.fire.scale.setScalar(Math.min(1.4, 0.4 + hs.shown * 0.3) * (1 + Math.sin(W.t * 12) * 0.06)); hs.glow.intensity = hs.shown * 3;
      hs.fire.children.forEach((m, i) => { m.scale.y = 1 + Math.sin(W.t * 9 + i * 2) * 0.25; });
      if (hs.shown > 0.3 && Math.random() < dt * 8) emit(1, (Math.random() - 0.5) * 0.4, TH.hearth + 1.4, (Math.random() - 0.5) * 0.4, { colors: ['#ffb23e', '#ffd23e', '#ff7a2a'], speed: 0.3, up: 1.5, grav: -1, life: 1, size: 0.12 });
      // whistle pulses
      W.pulses = (W.pulses || []).filter((p) => (p.t += dt) < 0.9);
      // overlay
      drawOverlay(G, dt);
      // hints
      W.hints = W.hints.filter((h) => (h.t += dt) < 3.2);
      for (const h of W.hints) label(h.x, h.y, h.z, h.text, 'hint');
      updateParticles(dt);
      for (let i = used; i < pool.length; i++) if (pool[i].style.display !== 'none') pool[i].style.display = 'none';
      renderer.render(scene, camera);
    }
    const popS = (s) => (s >= 1 ? 1 : 1 + Math.sin(s * Math.PI) * 0.3 - (1 - s) * 0.9);
    function surfaceAt(x, z) { if (!W) return 0.3; const q = (SQ3 / 3) * x - z / 3, r = (2 / 3) * z; const h = W.G.H(Math.round(q), Math.round(r)) || W.G.H(Math.round(q + 0.01), Math.round(r)); return h ? topY(h) : 0.1; }
    function figList(n, cap) {
      const tot = HT.sum(n); if (!tot) return [];
      const out = []; const show = Math.min(cap, tot);
      for (let s = 0; s < 4; s++) { const k = Math.round((n[s] / tot) * show) || (n[s] ? 1 : 0); for (let i = 0; i < k && out.length < cap; i++) out.push(s); }
      return out;
    }
    function counts4(n) { return [0, 1, 2, 3].filter((s) => n[s]).map((s) => `<i style="--s:${HG.SPECIES[s].color}">${n[s]}</i>`).join(''); }
    function itemLabel(G, v, y) {
      const it = v.it, sides = HT.sides(G, it);
      if (!sides.length) { if (it.w > 1) label(v.x, y + 0.85, v.z, `<small>wt</small> ${it.w}`, 'wt'); return; }
      const top = sides[0], color = G.coop ? '#ffd23e' : (G.players.find((p) => p.team === top.side) || {}).color;
      const txt = sides.length > 1 ? sides.map((s) => s.str).join(' vs ') : `${top.str}/${it.w}`;
      label(v.x, y + 1.0, v.z, txt, 'lift' + (top.str >= it.w && sides.length < 2 ? ' ok' : '') + (sides.length > 1 ? ' tug' : ''), color);
    }
    function drawOverlay(G, dt) {
      const o = W.overlay || {};
      let nr = 0, nf = 0, nd = 0;
      const ringAt = (key, c, lift = 0.02, s = 1) => { const h = G.at(key); if (!h || nr >= 200) return; const [x, z] = hx(h); setM(W.rings, nr, x, topY(h) + lift, z, 0, 0, 0, s); col.set(c); W.rings.setColorAt(nr++, col); };
      const fillAt = (key, c) => { const h = G.at(key); if (!h || nf >= 200) return; const [x, z] = hx(h); setM(W.fills, nf, x, topY(h) + 0.015, z, 0, 0, 0, 1); col.set(c); W.fills.setColorAt(nf++, col); };
      if (o.fills) for (const [k, c] of o.fills) fillAt(k, c);
      if (o.rings) for (const [k, c] of o.rings) ringAt(k, c);
      if (o.sel) ringAt(o.sel, o.selColor || '#ffffff', 0.03, 1 + Math.sin(W.t * 6) * 0.04);
      if (o.hover) ringAt(o.hover, '#ffffff', 0.025, 0.92);
      for (const p of W.pulses || []) { const k = p.t / 0.9; if (nr < 200) { setM(W.rings, nr, p.x, 0.75, p.z, 0, 0, 0, 0.5 + k * 3.6); col.set(p.c); W.rings.setColorAt(nr++, col); } }
      // tokens: face-down discs (or face-up with counts) stacked on their hexes
      const stacks = new Map();
      for (const t of o.tokens || []) {
        const h = G.at(t.hex); if (!h || nd >= 120) continue; const [x, z] = hx(h), i = stacks.get(t.hex) || 0; stacks.set(t.hex, i + 1);
        const a = 0.6 + i * 1.25, px = x + Math.cos(a) * 0.55, pz = z + Math.sin(a) * 0.55, y = topY(h) + 0.06 + (t.lift ? 0.25 + Math.sin(W.t * 4 + i) * 0.05 : 0);
        setM(W.discs, nd, px, y, pz, 0, 0, 0, 1); col.set(G.players[t.pid].color); W.discs.setColorAt(nd++, col);
        if (t.n) label(px, y + 0.35, pz, counts4(t.n) + (t.help != null ? ' <b>help</b>' : ''), 'tok', G.players[t.pid].color);
        else label(px, y + 0.3, pz, t.decoy && t.mine ? 'bluff' : '?', 'tok q', G.players[t.pid].color);
      }
      W.rings.count = nr; W.fills.count = nf; W.discs.count = nd; W.discLine.count = nd;
      for (const m of [W.rings, W.fills, W.discs]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }

    // the UI covers part of the screen (the planning panel, the player strip): centre and fit the board in what is left
    const vo = { x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 1, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
    function inset(o) {
      Object.assign(vo.ins, o);
      const w = host.clientWidth, h = host.clientHeight, i = vo.ins;
      const fw = Math.max(120, w - i.left - i.right), fh = Math.max(120, h - i.top - i.bottom);
      vo.tx = w / 2 - (i.left + fw / 2); vo.ty = h / 2 - (i.top + fh / 2);
      const a = fw / fh, fitA = a < 1 ? Math.max(0.55, Math.min(1, 0.35 + 0.8 * a)) : 1; // tall free areas: pull back so the island fits side to side
      vo.tz = Math.min(fitA, Math.max(0.6, Math.min(1, 0.3 + 0.75 * Math.min(fw / w, fh / h))));
    }
    function applyView() { camera.zoom = vo.z; const w = host.clientWidth, h = host.clientHeight; camera.setViewOffset(w, h, vo.x, vo.y, w, h); }
    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h);
      camera.fov = w < h ? 52 : 38; inset({}); vo.x = vo.tx; vo.y = vo.ty; vo.z = vo.tz; applyView();
      pMat.uniforms.uScale.value = h * 0.9;
    }
    window.addEventListener('resize', resize); resize();
    requestAnimationFrame(frame);

    // portraits for the UI, rendered from the same models
    function icons() {
      const r2 = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r2.setSize(96, 96, false);
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#ffffff', '#888888', 1.4)); const dl = new THREE.DirectionalLight('#ffffff', 1.4); dl.position.set(2, 4, 5); sc.add(dl);
      const c2 = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
      const shot = (b, rot = -0.45) => { const g = MD.meshPair(b, false); g.rotation.y = rot; sc.add(g); const bb = b.body.boundingBox, h = bb.max.y - Math.min(0, bb.min.y), w = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z); const d = Math.max(h, w) * 2.0; c2.position.set(0, bb.min.y + h * 0.62, d); c2.lookAt(0, bb.min.y + h * 0.45, 0); r2.render(sc, c2); const url = r2.domElement.toDataURL(); sc.remove(g); return url; };
      const out = { species: SPG.map((b) => shot(b)), loot: {} };
      for (const k of Object.keys(LOOTG)) out.loot[k] = shot(LOOTG[k], 0.3);
      r2.dispose(); return out;
    }
    const busy = () => !!W && ([...W.items.values()].some((v) => v.path.length || (v.out && v.out < 1)) || W.flyers.length > 0 || [...W.groups.values()].some((v) => v.arc < 1) || W.keepers.some((k) => Math.hypot(k.tx - k.x, k.tz - k.z) > 0.05));

    return { build, sync, fx, overlay, view, focus, icons, busy, screenOf, pickKey, inset, spin(v) { cam.spin = v; }, popup: (key, text, cls, color) => { if (!W) return; const h = W.G.at(key); const [x, z] = hx(h); popup(x, topY(h) + 1.5, z, text, cls, color); },
      set onTap(f) { onTap = f; }, set onHover(f) { onHover = f; }, renderer, get world() { return W; } };
  };
})();
