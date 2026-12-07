/* Inward art kit: ink.js
   The look: flat-shaded low-poly parts, toon bands, and thick black ink lines.
   - Palette, seeded random numbers and value noise
   - part() / grp() and geometry helpers for building models out of primitives
   - bake(): merges a tree of coloured parts into four geometries (lit body, unlit glow, additive flames, ink hull)
   - Outline method 1, the inverted hull: a back-face copy pushed out along SMOOTHED normals in the vertex shader,
     either a fixed number of screen pixels (default) or a fixed world thickness
   - Outline method 2, the screen-space edge pass: render normals + depth, draw ink where either jumps
   - fleet(): one InstancedMesh per material, all sharing one instance-matrix buffer, for hundreds of ships
   Classic script: INWARD.makeInk(THREE, { mergeGeometries }) once three.js has loaded. */
(function () {
  'use strict';
  const IW = (window.INWARD = window.INWARD || {});

  /* ---------- palette ---------- */
  IW.PAL = {
    ink: '#0e0a16', space: '#2f3a86', spaceLow: '#6b4596',
    hull: '#eef1f7', steel: '#9aa6bd', slate: '#5b627c', dark: '#2c2f42', glass: '#8fe9ff',
    flame: '#ffa63a', flameCore: '#fff2c4', light: '#ffe27a', shield: '#7ff3ff',
    scourge: '#33204a', scourgeDark: '#1b1029', scourgeGlow: '#ff3fb4', scourgeVein: '#b45cff', scourgeRock: '#3c3048',
    brass: '#e0ac46', brassDark: '#a8742a', wood: '#8a5a36', woodDark: '#5e3a22', felt: '#1d1840',
  };
  // the four home worlds from the design doc, one colour each
  IW.FACTIONS = [
    { id: 'rime', name: 'Rime', color: '#5ec8ff', rich: 'ice' },
    { id: 'forge', name: 'Forge', color: '#ff8a3d', rich: 'ore' },
    { id: 'corona', name: 'Corona', color: '#ffd23e', rich: 'light' },
    { id: 'archive', name: 'Archive', color: '#59d98e', rich: 'relics' },
  ];

  /* ---------- random numbers and noise ---------- */
  IW.hash = function () {
    let h = 2166136261;
    for (let i = 0; i < arguments.length; i++) { h ^= Math.imul(arguments[i] | 0, 2654435761); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; }
    return h >>> 0;
  };
  IW.rng = function (seed) {
    let s = seed >>> 0 || 1;
    const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.f = (a, b) => a + r() * (b - a);
    r.i = (a, b) => Math.floor(r.f(a, b + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.chance = (p) => r() < p;
    return r;
  };
  function vnoise(x, y, z, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const sm = (t) => t * t * (3 - 2 * t), u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
    const h = (a, b, c) => IW.hash(xi + a, yi + b, zi + c, seed) / 4294967296, l = (a, b, t) => a + (b - a) * t;
    return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
  }
  // fractal value noise in 0..1
  IW.fbm = function (x, y, z, seed = 1, oct = 3) {
    let a = 0, amp = 0.5, f = 1, tot = 0;
    for (let i = 0; i < oct; i++) { a += amp * vnoise(x * f, y * f, z * f, seed + i * 17); tot += amp; f *= 2.03; amp *= 0.5; }
    return a / tot;
  };

  IW.makeInk = function (THREE, libs) {
    const merge = libs.mergeGeometries, PAL = IW.PAL;
    const col = (c) => new THREE.Color(c);
    // lighten (k > 0) or darken (k < 0) a hex colour
    const shade = (c, k) => '#' + (k > 0 ? col(c).lerp(col('#ffffff'), k) : col(c).lerp(col('#000000'), -k)).getHexString();

    /* ---------- geometry helpers (all +z is "forward", +y is "up") ---------- */
    const X = Math.PI / 2;
    function shapeFrom(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
    const geo = {
      box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
      ico: (r, d = 1) => new THREE.IcosahedronGeometry(r, d),
      cyl: (rt, rb, h, n = 8) => new THREE.CylinderGeometry(rt, rb, h, n),
      cone: (r, h, n = 6) => new THREE.ConeGeometry(r, h, n),
      torus: (r, t, rs = 4, ts = 12, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc),
      capsule: (r, len, n = 6) => new THREE.CapsuleGeometry(r, len, 2, n),
      // box whose +z end is narrower (front) and optionally lower (top)
      taper(w, h, d, front = 0.7, top = 1) {
        const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const k = p.getZ(i) / d + 0.5; p.setX(i, p.getX(i) * (1 + (front - 1) * k)); if (p.getY(i) > 0) p.setY(i, p.getY(i) * (1 + (top - 1) * k)); }
        return g;
      },
      // a flat plate from an (x, z) outline, thickness along y: wings, sails, fins lying flat
      slab(pts, depth) { const g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); g.rotateX(X); return g; },
      // an (x, y) outline extruded along z, centred
      prism(pts, depth) { const g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g; },
      tube(pts, r, seg = 10, rs = 4) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs, false); },
    };
    // move each vertex by a hash of its position, so shared corners move together and nothing cracks
    function jitter(g, amt, seed = 1) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = IW.rng(IW.hash(Math.round(x * 997), Math.round(y * 997), Math.round(z * 997), seed));
        p.setXYZ(i, x + (r() - 0.5) * amt, y + (r() - 0.5) * amt, z + (r() - 0.5) * amt);
      }
      return g;
    }
    // a coloured part: kind 'body' (lit, toon), 'glow' (unlit, looks emissive) or 'add' (additive, flickers: flames)
    function part(parent, g, c, o = {}) {
      const m = new THREE.Mesh(g);
      m.userData = { c, kind: o.glow ? 'glow' : o.add ? 'add' : 'body', noOutline: !!(o.noOutline || o.add), attrs: o.attrs || null };
      if (o.p) m.position.set(...o.p);
      if (o.r) m.rotation.set(...o.r);
      if (o.s != null) typeof o.s === 'number' ? m.scale.setScalar(o.s) : m.scale.set(...o.s);
      parent.add(m);
      return m;
    }
    function grp(parent, p, r, s) { const g = new THREE.Group(); if (p) g.position.set(...p); if (r) g.rotation.set(...r); if (s != null) typeof s === 'number' ? g.scale.setScalar(s) : g.scale.set(...s); parent.add(g); return g; }

    /* ---------- materials ---------- */
    const U = { uInk: { value: col(PAL.ink) }, uPx: { value: 2.6 }, uWorld: { value: 0.035 }, uScreen: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uLod: { value: new THREE.Vector2(9, 22) }, uTime: { value: 0 } };
    const ramps = {};
    function ramp(n) { // toon light ramp: n hard bands, or 0 for a soft 24-step ramp
      if (ramps[n]) return ramps[n];
      const d = n === 2 ? [120, 255] : n === 3 ? [100, 180, 255] : n === 4 ? [80, 140, 200, 255] : Array.from({ length: 24 }, (_, i) => 70 + Math.round((185 * i) / 23));
      const t = new THREE.DataTexture(new Uint8Array(d), d.length, 1, THREE.RedFormat);
      t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
      return (ramps[n] = t);
    }
    const toonMats = new Set();
    function toon(o = {}) { const m = new THREE.MeshToonMaterial(Object.assign({ vertexColors: true, gradientMap: ramp(S.bands) }, o)); toonMats.add(m); return m; }

    // ink hull: back faces only, pushed out along the smoothed normal. GROW: parts scale out of a base point as uBlight passes their seed.
    // Ink fades with on-screen size: aRad is the model's radius, so a ship that is a few pixels across gets no line
    // (uLod.x) and a full line once it is uLod.y pixels in radius. Geometry without aRad reads 0 and always gets a line.
    const HULL_VS = `
      attribute vec3 outlineNormal; attribute float aRad;
      uniform float uPx; uniform float uWorld; uniform float uScreen; uniform vec2 uRes; uniform vec2 uLod;
      #ifdef GROW
      attribute float aSeed; attribute vec3 aBase; uniform float uBlight;
      #endif
      void main() {
        vec3 p = position; vec3 n = outlineNormal;
        #ifdef GROW
        float gr = smoothstep(aSeed, aSeed + 0.08, uBlight); p = aBase + (p - aBase) * gr;
        #endif
        vec4 wp = vec4(p, 1.0);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * wp;
        vec3 nv = normalize(mat3(modelViewMatrix) * n);
        float k = 1.0;
        if (aRad > 0.0) {
          mat4 M = modelViewMatrix;
          #ifdef USE_INSTANCING
          M = M * instanceMatrix;
          #endif
          vec4 cv = M * vec4(0.0, 0.0, 0.0, 1.0); float sc = length(M[0].xyz);
          float z = projectionMatrix[3][3] > 0.5 ? 1.0 : max(-cv.z, 1e-3);
          float rpx = aRad * sc * projectionMatrix[1][1] * uRes.y * 0.5 / z;
          k = smoothstep(uLod.x, uLod.y, rpx);
        }
        if (uScreen > 0.5) {
          vec4 c = projectionMatrix * mv;
          vec2 d = (projectionMatrix * vec4(nv, 0.0)).xy; float L = length(d);
          d = L > 1e-5 ? d / L : vec2(0.0);
          c.xy += d * uPx * k * 2.0 / uRes * c.w;
          gl_Position = c;
        } else { mv.xyz += nv * uWorld * k; gl_Position = projectionMatrix * mv; }
        if (k < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #ifdef GROW
        if (gr < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #endif
      }`;
    const HULL_FS = `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0);\n#include <colorspace_fragment>\n}`;
    function hullMaterial(extra) {
      return new THREE.ShaderMaterial({ uniforms: Object.assign({ uInk: U.uInk, uPx: U.uPx, uWorld: U.uWorld, uScreen: U.uScreen, uRes: U.uRes, uLod: U.uLod }, extra ? extra.uniforms : {}), defines: extra ? extra.defines : {}, vertexShader: HULL_VS, fragmentShader: HULL_FS, side: THREE.BackSide });
    }
    // flames: additive vertex colours that flicker per instance
    const addMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; varying vec3 vC; varying float vF;
        void main() { vC = color; vec4 wp = vec4(position, 1.0);
          #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          #endif
          vF = 0.72 + 0.28 * sin(uTime * 31.0 + position.x * 9.0 + position.y * 7.0 + float(gl_InstanceID) * 1.37);
          gl_Position = projectionMatrix * modelViewMatrix * wp; }`,
      fragmentShader: `varying vec3 vC; varying float vF; void main() { gl_FragColor = vec4(vC * vF, 1.0);\n#include <colorspace_fragment>\n}`,
    });
    // lod: on-screen radius in pixels where ink starts and where it is full; [0, 0] inks everything
    const S = { method: 'hull', px: 2.6, bands: 3, ink: PAL.ink, lod: [9, 22] };
    const M = { body: null, glow: new THREE.MeshBasicMaterial({ vertexColors: true }), add: addMat, hull: hullMaterial() };
    M.body = toon();

    /* ---------- Blight: per-vertex seed against a uBlight uniform ---------- */
    // Faces whose seed is below uBlight turn Scourge-dark, with a glowing creeping front and veins.
    function blightify(base, u) {
      const m = base.clone(); if (m.isMeshToonMaterial) toonMats.add(m);
      const toonish = !!m.isMeshToonMaterial;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uBlight = u.uBlight; sh.uniforms.uTime = U.uTime;
        sh.vertexShader = 'attribute float aSeed;\nvarying float vSeed;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed = aSeed;');
        sh.fragmentShader = 'uniform float uBlight;\nuniform float uTime;\nvarying float vSeed;\n' + sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
            float bl = step(vSeed, uBlight); float vein = step(0.87, fract(vSeed * 23.0 + 0.5));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.07, 0.035, 0.11), vec3(0.42, 0.12, 0.62), vein), bl);`)
          .replace('#include <emissivemap_fragment>', toonish ? `#include <emissivemap_fragment>
            float front = bl * (1.0 - smoothstep(0.0, 0.045, uBlight - vSeed));
            totalEmissiveRadiance += vec3(1.0, 0.16, 0.62) * (front * 1.1 + bl * vein * (0.45 + 0.25 * sin(uTime * 3.0 + vSeed * 40.0)));` : '#include <emissivemap_fragment>');
      };
      m.customProgramCacheKey = () => 'blight-' + m.type;
      return m;
    }
    function growify(base, u) { // crystals that grow out of their base point as the Blight reaches them
      const m = base.clone(); if (m.isMeshToonMaterial) toonMats.add(m);
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uBlight = u.uBlight;
        sh.vertexShader = 'attribute float aSeed;\nattribute vec3 aBase;\nuniform float uBlight;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat gr = smoothstep(aSeed, aSeed + 0.08, uBlight);\ntransformed = aBase + (transformed - aBase) * gr;');
      };
      m.customProgramCacheKey = () => 'grow-' + m.type;
      return m;
    }

    /* ---------- baking ---------- */
    const tmpC = new THREE.Color();
    function plain(g) { g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; }
    function flipWinding(g) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } }
    // per-corner normal = the average of the faces meeting at that point, so the pushed-out hull never splits at a hard edge
    function smoothNormals(g) {
      const p = g.attributes.position, n = p.count, acc = new Map(), keys = new Array(n);
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(), e = new THREE.Vector3();
      for (let i = 0; i < n; i++) keys[i] = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
      for (let i = 0; i < n; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        f.subVectors(b, a).cross(e.subVectors(c, a)); const L = f.length(); if (L < 1e-12) continue; f.divideScalar(L);
        for (let k = 0; k < 3; k++) { const v = acc.get(keys[i + k]); if (v) v.add(f); else acc.set(keys[i + k], f.clone()); }
      }
      const out = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const v = acc.get(keys[i]); if (v) { const L = v.length() || 1; out[i * 3] = v.x / L; out[i * 3 + 1] = v.y / L; out[i * 3 + 2] = v.z / L; } }
      g.setAttribute('outlineNormal', new THREE.BufferAttribute(out, 3));
      return g;
    }
    function constAttr(g, name, val) { const n = g.attributes.position.count, sz = val.length, a = new Float32Array(n * sz); for (let i = 0; i < n; i++) for (let k = 0; k < sz; k++) a[i * sz + k] = val[k]; g.setAttribute(name, new THREE.BufferAttribute(a, sz)); }
    // Merge every coloured part under `root` into { body, glow, add, hull } geometries in root space.
    function bake(root) {
      root.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), out = { body: [], glow: [], add: [], hull: [] }, attrNames = new Map();
      root.traverse((m) => { if (m.isMesh && m.userData.attrs) for (const [k, v] of Object.entries(m.userData.attrs)) attrNames.set(k, v.length); });
      root.traverse((m) => {
        if (!m.isMesh || !m.userData.c) return;
        const u = m.userData, mw = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const g = plain(m.geometry); g.applyMatrix4(mw); if (mw.determinant() < 0) flipWinding(g);
        for (const [k, sz] of attrNames) constAttr(g, k, (u.attrs && u.attrs[k]) || new Array(sz).fill(0));
        if (u.kind !== 'add' && !u.noOutline) out.hull.push(smoothNormals(g.clone()));
        tmpC.set(u.c); const n = g.attributes.position.count, ca = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { ca[i * 3] = tmpC.r; ca[i * 3 + 1] = tmpC.g; ca[i * 3 + 2] = tmpC.b; }
        g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
        out[u.kind].push(g);
      });
      const res = {};
      for (const k of ['body', 'glow', 'add', 'hull']) {
        if (!out[k].length) { res[k] = null; continue; }
        const g = merge(out[k]); out[k].forEach((x) => x.dispose());
        if (k !== 'hull') { g.deleteAttribute('outlineNormal'); g.computeVertexNormals(); }
        g.computeBoundingSphere(); res[k] = g;
      }
      const box = new THREE.Box3(); for (const k of ['body', 'glow']) if (res[k]) { res[k].computeBoundingBox(); box.union(res[k].boundingBox); }
      res.box = box; res.size = box.getSize(new THREE.Vector3()); res.radius = res.body ? res.body.boundingSphere.radius : 1;
      // the model's reach from its own origin, for the ink fade
      if (res.hull) { let r = 0.05; const v = new THREE.Vector3(); for (const k of ['body', 'glow']) if (res[k]) { const p = res[k].attributes.position; for (let i = 0; i < p.count; i++) r = Math.max(r, v.fromBufferAttribute(p, i).length()); } res.hull.setAttribute('aRad', new THREE.BufferAttribute(new Float32Array(res.hull.attributes.position.count).fill(r), 1)); }
      res.tris = ['body', 'glow', 'add'].reduce((s, k) => s + (res[k] ? res[k].attributes.position.count / 3 : 0), 0);
      return res;
    }
    // build parts with a callback, then bake them
    function model(build) { const root = new THREE.Group(); build(root); const b = bake(root); return b; }
    const LAYER_FX = 1; // objects the edge pass should not see: ink hulls, flames, glows that are not solid, stars
    // a baked model as a Group of up to four meshes
    function meshes(b, mats = M) {
      const g = new THREE.Group();
      if (b.body) g.add(new THREE.Mesh(b.body, mats.body || M.body));
      if (b.glow) g.add(new THREE.Mesh(b.glow, mats.glow || M.glow));
      if (b.add) { const m = new THREE.Mesh(b.add, mats.add || M.add); m.layers.set(LAYER_FX); m.renderOrder = 2; g.add(m); }
      if (b.hull) { const m = new THREE.Mesh(b.hull, mats.hull || M.hull); m.layers.set(LAYER_FX); m.userData.hull = true; g.add(m); }
      return g;
    }
    // many copies of one model: an InstancedMesh per material, all sharing one instance-matrix buffer
    function fleet(b, count, mats = M) {
      const g = new THREE.Group(), list = [];
      const im = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16); im.setUsage(THREE.DynamicDrawUsage);
      for (const [k, mat] of [['body', mats.body || M.body], ['glow', mats.glow || M.glow], ['add', mats.add || M.add], ['hull', mats.hull || M.hull]]) {
        if (!b[k]) continue;
        const m = new THREE.InstancedMesh(b[k], mat, count); m.instanceMatrix = im; m.frustumCulled = false;
        if (k === 'add' || k === 'hull') m.layers.set(LAYER_FX);
        if (k === 'hull') m.userData.hull = true;
        g.add(m); list.push(m);
      }
      return { group: g, count, matrix: im, set(i, m4) { m4.toArray(im.array, i * 16); }, show(n) { for (const m of list) m.count = n; }, commit() { im.needsUpdate = true; } };
    }

    /* ---------- outline method 2: screen-space edges ---------- */
    function edgePass(renderer) {
      const size = new THREE.Vector2();
      const colorRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
      const normRT = new THREE.WebGLRenderTarget(1, 1);
      normRT.depthTexture = new THREE.DepthTexture(1, 1); normRT.depthTexture.type = THREE.UnsignedIntType;
      const normMat = new THREE.MeshNormalMaterial();
      const quadMat = new THREE.ShaderMaterial({
        uniforms: { tColor: { value: colorRT.texture }, tNormal: { value: normRT.texture }, tDepth: { value: normRT.depthTexture }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uInk: U.uInk, cNear: { value: 0.5 }, cFar: { value: 900 }, uDepthK: { value: 0.018 }, uNormK: { value: 0.45 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `
          uniform sampler2D tColor; uniform sampler2D tNormal; uniform sampler2D tDepth;
          uniform vec2 uRes; uniform float uPx; uniform vec3 uInk; uniform float cNear; uniform float cFar; uniform float uDepthK; uniform float uNormK;
          varying vec2 vUv;
          float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * cNear * cFar / (cFar + cNear - z * (cFar - cNear)); }
          void main() {
            vec2 o = uPx / uRes;
            float d0 = lin(texture2D(tDepth, vUv).x); vec3 n0 = texture2D(tNormal, vUv).xyz * 2.0 - 1.0;
            float de = 0.0, ne = 0.0;
            for (int i = 0; i < 4; i++) {
              vec2 off = vec2(i == 0 || i == 2 ? o.x : -o.x, i < 2 ? o.y : -o.y);
              float d = lin(texture2D(tDepth, vUv + off).x); de = max(de, abs(d - d0) / min(d, d0));
              vec3 n = texture2D(tNormal, vUv + off).xyz * 2.0 - 1.0; ne = max(ne, 1.0 - dot(n, n0));
            }
            float e = max(step(uDepthK, de), step(uNormK, ne));
            vec4 c = texture2D(tColor, vUv);
            gl_FragColor = vec4(mix(c.rgb, uInk, e), 1.0);
            #include <colorspace_fragment>
          }`,
        depthTest: false, depthWrite: false,
      });
      const qScene = new THREE.Scene(), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat); quad.frustumCulled = false; qScene.add(quad);
      const prevClear = new THREE.Color();
      return {
        render(scene, camera) {
          renderer.getDrawingBufferSize(size);
          if (colorRT.width !== size.x || colorRT.height !== size.y) { colorRT.setSize(size.x, size.y); normRT.setSize(size.x, size.y); }
          renderer.setRenderTarget(colorRT); renderer.render(scene, camera);
          // normals + depth of solid things only: layer 0, no background, no hulls or flames
          const bg = scene.background, mask = camera.layers.mask, a = renderer.getClearAlpha(); renderer.getClearColor(prevClear);
          scene.background = null; scene.overrideMaterial = normMat; camera.layers.set(0);
          renderer.setClearColor(0x8080ff, 1); renderer.setRenderTarget(normRT); renderer.render(scene, camera);
          scene.background = bg; scene.overrideMaterial = null; camera.layers.mask = mask; renderer.setClearColor(prevClear, a);
          quadMat.uniforms.uRes.value.copy(size); quadMat.uniforms.uPx.value = Math.max(1, (S.px * renderer.getPixelRatio()) / 2);
          quadMat.uniforms.cNear.value = camera.near; quadMat.uniforms.cFar.value = camera.far;
          renderer.setRenderTarget(null); renderer.render(qScene, qCam);
        },
        dispose() { colorRT.dispose(); normRT.dispose(); },
      };
    }

    /* ---------- settings and rendering ---------- */
    let edges = null;
    function set(o) {
      Object.assign(S, o);
      U.uPx.value = S.px; U.uWorld.value = S.px * 0.014; U.uScreen.value = S.method === 'hull-world' ? 0 : 1; U.uInk.value.set(S.ink); U.uLod.value.set(S.lod[0], Math.max(S.lod[1], S.lod[0] + 0.01));
      for (const m of toonMats) m.gradientMap = ramp(S.bands);
    }
    const hullOn = () => S.method === 'hull' || S.method === 'hull-world' || S.method === 'both';
    function render(renderer, scene, camera, t) {
      U.uTime.value = t; renderer.getSize(U.uRes.value);
      const on = hullOn();
      scene.traverse((o) => { if (o.userData.hull) o.visible = on; });
      if (S.method === 'edges' || S.method === 'both') { if (!edges) edges = edgePass(renderer); edges.render(scene, camera); }
      else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
    }

    return { THREE, PAL, S, U, M, col, shade, geo, jitter, part, grp, X, bake, model, meshes, fleet, toon, hullMaterial, blightify, growify, smoothNormals, ramp, set, render, LAYER_FX };
  };
})();
