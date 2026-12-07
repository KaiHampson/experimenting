/* Inward art kit: space.js
   Worlds and the things around them, all built in code:
   - planet(type): ice, gas giant (with a ring), moon, garden, ruins, lava. A displaced icosphere, every face coloured
     by noise; Blight creeps over it from an origin point (uBlight 0..1) and Scourge crystals grow where it has been.
   - asteroid, comet, station, Lantern Ring segment
   - blackHole(): horizon, a banded toon accretion disk, a lensed halo, infalling sparks
   - stars(), backdrop(): the space sky; table(): the wooden table and orrery board for the tabletop look
   Classic script: INWARD.makeSpace(K, ships) with K = INWARD.makeInk(...), ships = INWARD.makeShips(K). */
(function () {
  'use strict';
  const IW = window.INWARD;

  IW.makeSpace = function (K, SH) {
    const THREE = K.THREE, { part, grp, geo, jitter, shade, PAL, X } = K, V3 = THREE.Vector3;
    const TYPES = {
      ice: { name: 'Ice world', note: 'Rime, the home world at the Edge', detail: 3, amp: 0.07, freq: 2.2 },
      gas: { name: 'Gas giant', note: 'Banded, slightly squashed, with a ring', detail: 3, amp: 0, freq: 1.6 },
      moon: { name: 'Moon', note: 'Cratered rock: ore', detail: 2, amp: 0.05, freq: 2.6 },
      garden: { name: 'Garden world', note: 'Oceans and green land', detail: 3, amp: 0.1, freq: 1.9 },
      ruins: { name: 'Ruin world', note: 'Desert with the old people’s ruins: relics', detail: 3, amp: 0.08, freq: 2.4 },
      lava: { name: 'Furnace world', note: 'Black crust over glowing cracks', detail: 3, amp: 0.09, freq: 2.0 },
    };
    const pick = (arr, v) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(v * arr.length)))];

    /* ---------- planets ---------- */
    // returns { group, uniforms: { uBlight }, setBlight(v), radius }
    function planet(type, seed = 1, o = {}) {
      const T = TYPES[type], R = IW.rng(seed), r0 = o.radius || 1;
      const g = new THREE.IcosahedronGeometry(1, T.detail), p = g.attributes.position, v = new V3();
      // craters for moons: [centre direction, angular radius]
      const craters = type === 'moon' ? Array.from({ length: 9 }, () => [new V3(R.f(-1, 1), R.f(-1, 1), R.f(-1, 1)).normalize(), R.f(0.18, 0.42)]) : [];
      const height = (d) => {
        let h = IW.fbm(d.x * T.freq + 11, d.y * T.freq, d.z * T.freq, seed, 4);
        if (type === 'garden') h = Math.max(h, 0.5);
        for (const [c, a] of craters) { const t = d.angleTo(c) / a; if (t < 1) h -= 0.35 * (1 - t * t); else if (t < 1.3) h += 0.12 * (1 - (t - 1) / 0.3); }
        return h;
      };
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const h = height(v); v.multiplyScalar(r0 * (1 + T.amp * (h - 0.5) * 2)); if (type === 'gas') v.y *= 0.92; p.setXYZ(i, v.x, v.y, v.z); }
      // colour each face, and give it a Blight seed: angular distance from the origin of the infection, plus noise
      const origin = new V3(R.f(-1, 1), R.f(-0.5, 0.9), R.f(-1, 1)).normalize();
      const body = [], glow = [], seeds = { body: [], glow: [] }, a = new V3(), b = new V3(), c = new V3(), m = new V3();
      const tint = type === 'gas' ? (R() < 0.5 ? ['#f3d39a', '#e0a15f', '#f7e8c4', '#c57a45', '#eebc7d'] : ['#b9a6ff', '#8f78e8', '#d8cdff', '#7a5fd0', '#a993f2']) : null;
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        m.copy(a).add(b).add(c).divideScalar(3); const d = m.clone().normalize(), h = height(d), n = IW.fbm(d.x * 5 + 3, d.y * 5, d.z * 5, seed + 5, 2), lat = Math.abs(d.y);
        let col, hot = false;
        if (type === 'ice') col = n > 0.62 ? '#7cb9df' : h < 0.42 ? '#a6d6f2' : h < 0.58 ? '#d9f1ff' : '#ffffff';
        else if (type === 'gas') col = pick(tint, (Math.sin(d.y * 9 + IW.fbm(d.x * 2, d.y * 3, d.z * 2, seed, 2) * 4) + 1) / 2);
        else if (type === 'moon') col = h < 0.38 ? '#77706c' : h < 0.55 ? '#9b948f' : '#b8b1ab';
        else if (type === 'garden') col = h <= 0.5 ? (n > 0.55 ? '#3c9ae6' : '#2f7fd0') : lat > 0.82 ? '#ffffff' : h > 0.66 ? '#8a7a6e' : n > 0.5 ? '#5cc46a' : '#3f9a52';
        else if (type === 'ruins') col = h > 0.64 ? '#b38f5c' : n > 0.55 ? '#e8cf8a' : '#d4b46a';
        else if (type === 'lava') { hot = Math.abs(n - 0.5) < 0.06 || h < 0.36; col = hot ? (h < 0.3 ? '#ffd166' : '#ff6a2a') : n > 0.5 ? '#3b2a2a' : '#4d3532'; }
        const s = d.angleTo(origin) / Math.PI * 0.82 + IW.fbm(d.x * 3, d.y * 3, d.z * 3, seed + 9, 2) * 0.18;
        const list = hot ? glow : body, sl = hot ? seeds.glow : seeds.body, cc = new THREE.Color(col);
        for (const q of [a, b, c]) { list.push(q.x, q.y, q.z, cc.r, cc.g, cc.b); sl.push(s); }
      }
      const toGeo = (arr, sd) => {
        if (!arr.length) return null;
        const n = arr.length / 6, pos = new Float32Array(n * 3), cl = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { pos.set(arr.slice(i * 6, i * 6 + 3), i * 3); cl.set(arr.slice(i * 6 + 3, i * 6 + 6), i * 3); }
        const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.BufferAttribute(cl, 3)); out.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(sd), 1));
        out.computeVertexNormals(); return out;
      };
      const u = { uBlight: { value: o.blight || 0 } };
      const grpOut = new THREE.Group();
      const bodyGeo = toGeo(body, seeds.body), glowGeo = toGeo(glow, seeds.glow);
      if (bodyGeo) grpOut.add(new THREE.Mesh(bodyGeo, K.blightify(K.M.body, u)));
      if (glowGeo) grpOut.add(new THREE.Mesh(glowGeo, K.blightify(K.M.glow, u)));
      const hull = K.smoothNormals(new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone()));
      const hm = new THREE.Mesh(hull, K.M.hull); hm.layers.set(K.LAYER_FX); hm.userData.hull = true; grpOut.add(hm);
      // extras that belong to the world
      const extra = K.model((root) => {
        if (type === 'gas') {
          const r1 = r0 * 1.45, r2 = r0 * 2.15, prof = [[r1, -0.02], [r2, -0.02], [r2, 0.02], [r1, 0.02], [r1, -0.02]].map(([x, y]) => new THREE.Vector2(x, y));
          const ring = grp(root, null, [0.42, 0, 0.18]);
          part(ring, new THREE.LatheGeometry(prof, 48), shade(tint[0], -0.08));
          part(ring, new THREE.TorusGeometry(r0 * 1.75, 0.035, 3, 48), shade(tint[3], 0.1), { r: [X, 0, 0], noOutline: true });
        }
        if (type === 'ruins') for (let i = 0; i < 9; i++) {
          const d = new V3(R.f(-1, 1), R.f(-0.7, 0.7), R.f(-1, 1)).normalize(), h = grp(root, d.clone().multiplyScalar(r0 * 0.98).toArray()); h.quaternion.setFromUnitVectors(new V3(0, 1, 0), d);
          if (i % 3 === 0) { for (const s of [-1, 1]) part(h, geo.box(0.06, 0.26, 0.06), '#e6ddcf', { p: [s * 0.1, 0.13, 0] }); part(h, geo.box(0.3, 0.06, 0.08), '#e6ddcf', { p: [0, 0.27, 0] }); }
          else part(h, geo.box(R.f(0.08, 0.16), R.f(0.08, 0.26), R.f(0.08, 0.16)), R() < 0.5 ? '#cfc6b8' : '#b5aa98', { p: [0, 0.05, 0], r: [0, R.f(0, 3), 0] });
        }
      });
      if (extra.body) grpOut.add(K.meshes(extra));
      // Scourge crystals: placed on low-seed faces, they grow as the Blight front passes them
      const U2 = u, cr = K.model((root) => {
        const n = type === 'moon' ? 8 : 16, sp = seeds.body.length ? seeds.body : seeds.glow, src = body.length ? body : glow;
        for (let k = 0; k < n; k++) {
          const f = Math.floor(R() * (sp.length / 3)) * 3, s = sp[f], q = new V3(src[f * 6], src[f * 6 + 1], src[f * 6 + 2]);
          const d = q.clone().normalize(), base = d.clone().multiplyScalar(q.length() * 0.97);
          SH.crystal(root, base.toArray(), d.clone().add(new V3(R.f(-0.3, 0.3), R.f(-0.3, 0.3), R.f(-0.3, 0.3))).toArray(), R.f(0.14, 0.34) * r0, 0.045 * r0, { aSeed: [s + 0.03], aBase: base.toArray() });
        }
      });
      const gm = { body: K.growify(K.M.body, U2), glow: K.growify(K.M.glow, U2), hull: K.hullMaterial({ uniforms: { uBlight: U2.uBlight }, defines: { GROW: '' } }) };
      const crystals = K.meshes(cr, gm); crystals.traverse((o) => { if (o.isMesh) o.layers.set(K.LAYER_FX); });
      grpOut.add(crystals);
      return { group: grpOut, uniforms: u, setBlight: (x) => (u.uBlight.value = x), radius: r0, type, origin };
    }

    /* ---------- small bodies and builds ---------- */
    const asteroid = (seed) => K.model((g) => { const R = IW.rng(seed); part(g, jitter(geo.ico(0.5, 0), 0.32, seed), R() < 0.5 ? '#8c7f74' : '#6f6660', { s: [1, R.f(0.6, 0.9), R.f(0.7, 1.1)] }); if (R() < 0.4) part(g, jitter(geo.ico(0.2, 0), 0.1, seed + 1), '#a59a8e', { p: [0.32, 0.12, 0.1] }); });
    const comet = (seed) => K.model((g) => {
      part(g, jitter(geo.ico(0.42, 1), 0.12, seed), '#dff4ff');
      part(g, jitter(geo.ico(0.2, 0), 0.08, seed + 1), '#a6d6f2', { p: [0.25, 0.2, 0.1] });
      part(g, geo.cone(0.42, 3.2, 8), '#7fd8ff', { p: [0, 0, -1.75], r: [-X, 0, 0], add: true });
      part(g, geo.cone(0.22, 2.0, 6), '#e8fbff', { p: [0, 0, -1.15], r: [-X, 0, 0], add: true });
    });
    const station = (c) => K.model((g) => {
      part(g, geo.cyl(0.18, 0.18, 1.1, 8), PAL.hull);
      part(g, geo.torus(0.62, 0.09, 5, 16), c, { r: [X, 0, 0] });
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; part(g, geo.box(0.05, 0.05, 0.6), PAL.steel, { p: [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], r: [0, -a + X, 0] }); }
      for (const s of [-1, 1]) part(g, geo.box(0.6, 0.03, 0.34), '#3657c8', { p: [0, s * 0.7, 0] });
      part(g, geo.ico(0.1, 1), PAL.light, { p: [0, 0.6, 0], glow: true });
    });
    // one segment of the Lantern Ring: a brass arc with lamps
    const ringSegment = (R, arc, lit = true) => K.model((g) => {
      part(g, geo.torus(R, 0.13, 5, 12, arc), lit ? PAL.brass : PAL.slate, { r: [X, 0, 0] });
      part(g, geo.torus(R, 0.05, 3, 12, arc), lit ? PAL.brassDark : PAL.dark, { r: [X, 0, 0], p: [0, 0.14, 0], noOutline: true });
      for (let k = 0; k < 3; k++) { const a = ((k + 0.5) / 3) * arc; part(g, geo.ico(0.15, 1), lit ? PAL.light : '#4a4560', { p: [Math.cos(a) * R, 0.2, -Math.sin(a) * R], glow: lit }); }
    });

    /* ---------- the black hole ---------- */
    const DISK_FS = `
      uniform float uTime; uniform float uIn; uniform float uOut; varying vec3 vP;
      void main() {
        float r = length(vP.xy), rr = (r - uIn) / (uOut - uIn), a = atan(vP.y, vP.x);
        if (rr < 0.0 || rr > 1.0) discard;
        float heat = 1.0 - rr, arms = sin(a * 4.0 + 7.0 / (0.25 + rr) - uTime * 1.6) * 0.5 + 0.5;
        float v = heat * 0.92 + arms * 0.26 - 0.08;
        if (v < 0.1) discard;
        vec3 c = v > 0.82 ? vec3(1.0, 0.96, 0.84) : v > 0.6 ? vec3(1.0, 0.79, 0.29) : v > 0.38 ? vec3(1.0, 0.48, 0.23) : vec3(0.76, 0.23, 0.54);
        float rim = step(abs(v - 0.6), 0.012) + step(abs(v - 0.38), 0.012) + step(abs(v - 0.82), 0.012) + step(abs(v - 0.1), 0.02);
        gl_FragColor = vec4(mix(c, c * 0.55, min(rim, 1.0)), 1.0);
        #include <colorspace_fragment>
      }`;
    function blackHole(r = 1.2) {
      const g = new THREE.Group(), u = { uTime: K.U.uTime, uIn: { value: r * 1.45 }, uOut: { value: r * 3.9 } };
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshBasicMaterial({ color: '#06030c' })));
      const dm = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: DISK_FS });
      const disk = new THREE.Mesh(new THREE.RingGeometry(r * 1.45, r * 3.9, 96, 1), dm); disk.rotation.x = -X; g.add(disk);
      // the far side of the disk, bent over the top by gravity: a ring that always faces the camera
      const hu = { uTime: K.U.uTime, uIn: { value: r * 1.08 }, uOut: { value: r * 1.9 } };
      const halo = new THREE.Mesh(new THREE.RingGeometry(r * 1.08, r * 1.9, 96, 1), new THREE.ShaderMaterial({ uniforms: hu, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: DISK_FS, transparent: true, depthWrite: false }));
      halo.renderOrder = -1; g.add(halo);
      // sparks spiralling in
      const N = 260, pos = new Float32Array(N * 3), ph = new Float32Array(N);
      for (let i = 0; i < N; i++) ph[i] = Math.random();
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffd9a0', size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.add(sparks);
      for (const o of [disk, halo, sparks]) o.layers.set(K.LAYER_FX);
      return {
        group: g, radius: r,
        update(t, camera) {
          halo.quaternion.copy(camera.quaternion);
          for (let i = 0; i < N; i++) { const k = (ph[i] + t * 0.08) % 1, rr = r * (4.2 - 3.0 * k), a = ph[i] * 40 + t * (0.6 + 1.6 * k); pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = Math.sin(ph[i] * 90) * 0.08 * (1 - k); pos[i * 3 + 2] = Math.sin(a) * rr; }
          pg.attributes.position.needsUpdate = true;
        },
      };
    }

    /* ---------- skies and tables ---------- */
    function stars(n = 1800, R0 = 320) {
      const pos = new Float32Array(n * 3), cl = new Float32Array(n * 3), R = IW.rng(42), c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const v = new V3(R.f(-1, 1), R.f(-1, 1), R.f(-1, 1)).normalize().multiplyScalar(R0 * R.f(0.8, 1));
        pos.set([v.x, v.y, v.z], i * 3); c.set(R.pick(['#ffffff', '#cfe4ff', '#ffd9f2', '#fff1c4'])).multiplyScalar(R.f(0.5, 1)); cl.set([c.r, c.g, c.b], i * 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
      p.layers.set(K.LAYER_FX); return p;
    }
    function backdrop() { // a sky sphere: mid indigo above, violet haze below (kept light enough for black ink to read), a few soft nebula bands
      const m = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { cTop: { value: new THREE.Color(PAL.space) }, cLow: { value: new THREE.Color(PAL.spaceLow) } },
        vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 cTop; uniform vec3 cLow; varying vec3 vD;
          void main() { float k = smoothstep(-0.6, 0.5, vD.y); float neb = 0.5 + 0.5 * sin(vD.x * 3.1 + vD.z * 2.3 + sin(vD.y * 4.0) * 1.7);
            vec3 c = mix(cLow, cTop, k); c = mix(c, c * 1.6 + vec3(0.03, 0.0, 0.05), step(0.82, neb) * 0.35 * (1.0 - k));
            gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}`,
      });
      const s = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), m); s.layers.set(K.LAYER_FX); s.renderOrder = -10; return s;
    }
    // canvas textures drawn in code: wood grain for the table, a printed star chart for the board
    function canvasTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
    function table(boardR, rings) {
      const g = new THREE.Group(), R = IW.rng(5);
      const wood = canvasTex(512, 512, (x, w, h) => {
        x.fillStyle = PAL.wood; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) { x.strokeStyle = R() < 0.5 ? 'rgba(60,32,16,.35)' : 'rgba(190,130,80,.22)'; x.lineWidth = R.f(1, 4); x.beginPath(); const y0 = R.f(0, h); x.moveTo(0, y0); for (let k = 1; k <= 8; k++) x.lineTo((k * w) / 8, y0 + Math.sin(k + i) * R.f(2, 9)); x.stroke(); }
        for (let i = 0; i < 4; i++) { x.strokeStyle = 'rgba(40,20,10,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, (i * h) / 4); x.lineTo(w, (i * h) / 4); x.stroke(); }
      });
      wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(6, 6);
      const tableM = new THREE.Mesh(new THREE.PlaneGeometry(boardR * 6, boardR * 6), new THREE.MeshToonMaterial({ map: wood, gradientMap: K.ramp(3) })); tableM.rotation.x = -X; tableM.position.y = -1.3; g.add(tableM);
      const chart = canvasTex(1024, 1024, (x, w, h) => {
        x.fillStyle = PAL.felt; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(255,255,255,${R.f(0.15, 0.7)})`; x.beginPath(); x.arc(R.f(0, w), R.f(0, h), R.f(0.6, 2.2), 0, 7); x.fill(); }
        x.strokeStyle = 'rgba(224,172,70,.35)'; x.lineWidth = 2;
        for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * w * 0.1, h / 2 + Math.sin(a) * h * 0.1); x.lineTo(w / 2 + Math.cos(a) * w * 0.49, h / 2 + Math.sin(a) * h * 0.49); x.stroke(); }
      });
      const boardB = K.model((root) => { part(root, geo.cyl(boardR, boardR + 0.3, 0.5, 64), PAL.woodDark, { p: [0, -1.05, 0] }); part(root, geo.torus(boardR + 0.05, 0.16, 4, 64), PAL.brass, { r: [X, 0, 0], p: [0, -0.8, 0] }); });
      g.add(K.meshes(boardB));
      const top = new THREE.Mesh(new THREE.CircleGeometry(boardR - 0.05, 64), new THREE.MeshToonMaterial({ map: chart, gradientMap: K.ramp(3) })); top.rotation.x = -X; top.position.y = -0.79; g.add(top);
      // brass tracks with a stud at each of the 12 slots
      const tracks = K.model((root) => { for (const r of rings) { part(root, geo.torus(r, 0.07, 4, 96), PAL.brass, { r: [X, 0, 0], p: [0, -0.72, 0] }); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; part(root, geo.cyl(0.14, 0.16, 0.1, 6), PAL.brassDark, { p: [Math.cos(a) * r, -0.72, Math.sin(a) * r] }); } } });
      g.add(K.meshes(tracks));
      return g;
    }
    // faint orbit lines for the space look
    function orbitLines(rings) {
      const g = new THREE.Group();
      for (const r of rings) { const pts = Array.from({ length: 129 }, (_, i) => { const a = (i / 128) * Math.PI * 2; return new V3(Math.cos(a) * r, 0, Math.sin(a) * r); }); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#8f86c9', dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.45 })); l.computeLineDistances(); l.layers.set(K.LAYER_FX); g.add(l); }
      return g;
    }

    return { TYPES, planet, asteroid, comet, station, ringSegment, blackHole, stars, backdrop, table, orbitLines };
  };
})();
