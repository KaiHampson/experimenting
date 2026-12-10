/* art-kit.js — the whole look of Inward in one file: toon-shaded low-poly models with black ink outlines, the ships,
   the worlds and the Scourge, the space and tabletop backdrops, and the inked-paper UI that floats over the board.
   Everything is drawn in code: no images, models, fonts or downloads. Plain JavaScript, no build step.

   LOAD IT
     <script type="importmap">{ "imports": {
       "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
       "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/" } }</script>
     <script src="art-kit.js"></script>                       <!-- a classic script: works from file:// too -->
     <script type="module">
       import * as THREE from 'three';
       import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
       import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
       const S = ARTKIT.stage(THREE, { mergeGeometries, OrbitControls }, { backdrop: 'space' });   // or 'table' / 'plain'
       ARTKIT.injectUI();                                                                          // the paper-card CSS
       S.scene.add(S.K.meshes(S.SH.bake('dart', { tier: 2, color: '#5ec8ff' })));
       S.start();
     </script>
   Everything hangs off one object, window.ARTKIT (the same object as window.INWARD, its old name).

   WHAT IS IN HERE
     1. INK    ARTKIT.makeInk(THREE, { mergeGeometries }) -> K
               K.part(parent, geometry, colour, { p, r, s, glow, add, noOutline })  one flat-shaded coloured part
               K.grp(parent, { p, r, s }) a group of parts; K.geo.{box, taper, cyl, cone, ico, slab, ...} low-poly shapes
               K.model(build) bakes parts into <= 4 geometries { body, glow, add, hull, size, radius, tris }
               K.meshes(baked) -> Group to add to a scene; K.fleet(baked, n) -> instanced copies (set(i, m4), color(i, c), show(n), commit())
               K.set({ method: 'hull'|'hull-world'|'edges'|'both', px, bands: 2..4, ink, lod: [fadeStartPx, fullPx] })
               K.render(renderer, scene, camera, seconds) instead of renderer.render (runs the edge pass when it is on)
               K.blightify / K.growify: shader hooks for creeping corruption and growth; ARTKIT.PAL palette;
               ARTKIT.rng(seed) seeded random (r(), r.f(a, b), r.i(a, b), r.pick(list)); ARTKIT.hash(...); ARTKIT.fbm(x, y, z)
     2. SHIPS  ARTKIT.makeShips(K) -> SH; SH.bake(id, { tier: 1..3, color }) cached baked ship, +z forward
               player: skiff, dart, warden, lantern, tender, sunbreaker, ringwright; Scourge: spore, raider, heart, nest
     3. SPACE  ARTKIT.makeSpace(K, SH) -> SP; SP.planet(type, seed, { radius, blight }) -> { group, setBlight(0..1) }
               types: ice, gas, moon, garden, ruins, lava; also asteroid, comet, station, ringSegment, blackHole(r) (call
               .update(t, camera) each frame), stars(), backdrop(), table(boardR, rings), orbitLines(rings)
     4. UI     ARTKIT.injectUI(), ARTKIT.cardHTML({ title, text, kind, color, glyph, cost, foot }), ARTKIT.toast(text, 'good'|'bad'),
               ARTKIT.floatText(x, y, text), ARTKIT.arrowPath(a, b) for SVG arrows, ARTKIT.GLYPHS / ARTKIT.glyph(name)
     5. STAGE  ARTKIT.stage(THREE, libs, options): renderer, scene, camera, orbit controls, lights, backdrop, resize, loop,
               plus toScreen(v3) for HTML labels, raycast(x, y) for clicks and fit(radius) to frame the board

   THE LOOK IN FOUR RULES
     1. Flat faces, few of them: boxes, tapers, cones, low-segment cylinders, extruded outlines; per-face normals.
     2. Toon bands: MeshToonMaterial with a 2-4 step ramp; colour from vertex colours, so a whole model is one material.
     3. Black ink only when it helps: near-black (#0e0a16) outlines on solid parts, faded out on anything a few pixels
        across (K.S.lod), on a mid-indigo sky so the ink still reads.
     4. Glows have no ink: flames, cockpits, veins and discs are unlit or additive and carry no outline.
   UI: paper (#fff8ec) cards with a 3px ink border and a hard 4px ink drop shadow, heavy rounded system type, one accent
   yellow (#ffd23e), Scourge magenta (#ff3fb4) for danger, green and pink tints for good and bad news. */

/* =====================================================================================================================
   1. INK: palette, noise, the part-and-bake system, toon materials, both outline methods
   (from inward-kit/js/ink.js)
   ===================================================================================================================== */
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
      // a colour per copy, multiplied into the body's own colours (white leaves a copy as it is)
      const ic = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3); ic.setUsage(THREE.DynamicDrawUsage);
      for (const [k, mat] of [['body', mats.body || M.body], ['glow', mats.glow || M.glow], ['add', mats.add || M.add], ['hull', mats.hull || M.hull]]) {
        if (!b[k]) continue;
        const m = new THREE.InstancedMesh(b[k], mat, count); m.instanceMatrix = im; m.frustumCulled = false;
        if (k === 'body') m.instanceColor = ic;
        if (k === 'add' || k === 'hull') m.layers.set(LAYER_FX);
        if (k === 'hull') m.userData.hull = true;
        g.add(m); list.push(m);
      }
      return { group: g, count, matrix: im, set(i, m4) { m4.toArray(im.array, i * 16); }, color(i, c) { c.toArray(ic.array, i * 3); }, show(n) { for (const m of list) m.count = n; }, commit() { im.needsUpdate = true; ic.needsUpdate = true; } };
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

/* =====================================================================================================================
   2. SHIPS: seven player classes at three tiers, four Scourge units
   (from inward-kit/js/ships.js)
   ===================================================================================================================== */
/* Inward art kit: ships.js
   Every ship is assembled from primitives in code, +z forward. Each class has three tiers, and every tier ADDS
   visible parts (engines, pods, plates, turrets, sails), so a fleet's upgrades can be read off the board.
   Player classes take a faction colour; Scourge ships are thorny, crystalline and glow magenta.
   Classic script: INWARD.makeShips(K) with K = INWARD.makeInk(...). */
(function () {
  'use strict';
  const IW = window.INWARD;

  IW.makeShips = function (K) {
    const { part, grp, geo, jitter, shade, PAL, X } = K;
    const THREE = K.THREE;

    /* ---------- shared parts ---------- */
    function engine(g, x, y, z, r) {
      part(g, geo.cyl(r * 0.82, r, r * 2.2, 8), PAL.steel, { p: [x, y, z], r: [X, 0, 0] });
      part(g, geo.cyl(r * 0.7, r * 0.7, 0.03, 8), PAL.flame, { p: [x, y, z - r * 1.12], r: [X, 0, 0], glow: true, noOutline: true });
      part(g, geo.cone(r * 0.66, r * 3.4, 7), PAL.flame, { p: [x, y, z - r * 1.12 - r * 1.7], r: [-X, 0, 0], add: true });
      part(g, geo.cone(r * 0.36, r * 2.0, 6), PAL.flameCore, { p: [x, y, z - r * 1.12 - r * 1.0], r: [-X, 0, 0], add: true });
    }
    const canopy = (g, p, s) => part(g, geo.ico(0.2, 1), PAL.glass, { p, s, glow: true });
    function turret(g, x, y, z, c) {
      part(g, geo.cyl(0.17, 0.2, 0.13, 7), c, { p: [x, y, z] });
      part(g, geo.box(0.2, 0.12, 0.22), PAL.slate, { p: [x, y + 0.11, z] });
      for (const s of [-1, 1]) part(g, geo.cyl(0.03, 0.03, 0.5, 5), PAL.dark, { p: [x + s * 0.055, y + 0.12, z + 0.32], r: [X, 0, 0] });
    }
    const mirror = (fn) => { fn(-1); fn(1); };

    /* ---------- player classes ---------- */
    const CLASSES = {
      skiff: { name: 'Skiff', role: 'Mines and hauls', build(g, t, c) {
        const acc = shade(c, -0.28);
        part(g, geo.taper(0.9, 0.55, 1.3, 0.78, 0.8), c);
        part(g, geo.box(0.6, 0.22, 0.5), acc, { p: [0, 0.34, -0.32] });
        canopy(g, [0, 0.24, 0.36], [1, 0.7, 1.3]);
        mirror((s) => { part(g, geo.box(0.12, 0.12, 0.66), PAL.steel, { p: [s * 0.3, -0.1, 0.86], r: [0, -s * 0.22, 0] }); part(g, geo.cone(0.09, 0.26, 4), PAL.slate, { p: [s * 0.22, -0.1, 1.28], r: [X, 0, 0] }); });
        if (t >= 2) {
          part(g, geo.cone(0.16, 0.5, 6), PAL.slate, { p: [0, -0.06, 0.98], r: [X, 0, 0] });
          mirror((s) => { part(g, geo.capsule(0.17, 0.62), PAL.hull, { p: [s * 0.62, -0.05, -0.1], r: [X, 0, 0] }); part(g, geo.cyl(0.18, 0.18, 0.08, 6), acc, { p: [s * 0.62, -0.05, -0.1], r: [X, 0, 0] }); });
        }
        if (t >= 3) mirror((s) => { part(g, geo.slab([[0, 0.28], [0.75, 0.28], [0.75, -0.28], [0, -0.28]], 0.03), '#3657c8', { p: [s * 0.35, 0.48, -0.3], s: [s, 1, 1] }); part(g, geo.box(0.06, 0.06, 0.6), PAL.steel, { p: [s * 0.36, 0.48, -0.3] }); });
        if (t === 1) engine(g, 0, 0, -0.78, 0.17); else mirror((s) => engine(g, s * 0.25, 0, -0.78, 0.16));
      } },
      dart: { name: 'Dart', role: 'Cheap fighter, built in swarms', build(g, t, c) {
        const acc = shade(c, -0.25);
        part(g, geo.cyl(0.2, 0.28, 1.3, 6), c, { r: [X, 0, 0] });
        part(g, geo.cone(0.2, 0.72, 6), shade(c, 0.18), { p: [0, 0, 1.0], r: [X, 0, 0] });
        canopy(g, [0, 0.15, 0.36], [0.9, 0.8, 1.8]);
        mirror((s) => part(g, geo.slab([[0, 0.45], [1.15, -0.42], [1.05, -0.6], [0, -0.55]], 0.06), acc, { p: [s * 0.16, 0, -0.1], s: [s, 1, 1] }));
        part(g, geo.prism([[0, 0], [0.42, 0], [0.05, 0.36]], 0.05), acc, { p: [0, 0.16, -0.46], r: [0, -X, 0] });
        if (t >= 2) mirror((s) => { part(g, geo.cyl(0.045, 0.045, 0.62, 5), PAL.slate, { p: [s * 1.12, 0, -0.18], r: [X, 0, 0] }); part(g, geo.ico(0.06, 0), PAL.light, { p: [s * 1.12, 0, 0.15], glow: true, noOutline: true }); });
        if (t >= 3) mirror((s) => part(g, geo.slab([[0, 0.16], [0.36, -0.04], [0.3, -0.13], [0, -0.12]], 0.05), shade(c, 0.1), { p: [s * 0.14, 0, 0.62], s: [s, 1, 1] }));
        if (t < 3) engine(g, 0, 0, -0.76, 0.16); else mirror((s) => engine(g, s * 0.22, 0, -0.76, 0.14));
      } },
      warden: { name: 'Warden', role: 'Shields and escorts', build(g, t, c) {
        const acc = shade(c, -0.3);
        part(g, geo.cyl(0.55, 0.66, 1.6, 6), c, { r: [X, 0, 0], s: [1.25, 1, 0.72] });
        part(g, geo.cyl(0.52, 0.24, 0.26, 6), PAL.steel, { p: [0, 0, 0.92], r: [X, 0, 0], s: [1.2, 1, 0.75] });
        part(g, geo.torus(0.42, 0.055, 4, 12), PAL.shield, { p: [0, 0, 1.07], s: [1.15, 0.75, 1], glow: true });
        mirror((s) => part(g, geo.box(0.18, 0.5, 1.15), acc, { p: [s * 0.8, 0, -0.02] }));
        part(g, geo.box(0.42, 0.26, 0.46), PAL.hull, { p: [0, 0.4, -0.22] });
        part(g, geo.box(0.36, 0.07, 0.05), PAL.glass, { p: [0, 0.44, 0.02], glow: true, noOutline: true });
        if (t >= 2) { turret(g, 0, 0.48, 0.36, acc); mirror((s) => part(g, geo.box(0.12, 0.36, 0.7), PAL.hull, { p: [s * 0.93, 0, 0.1] })); }
        if (t >= 3) part(g, geo.torus(1.35, 0.035, 3, 28), PAL.shield, { r: [X, 0, 0], add: true });
        mirror((s) => engine(g, s * 0.34, 0, -0.95, 0.2));
        if (t >= 3) engine(g, 0, 0.32, -0.9, 0.15);
      } },
      lantern: { name: 'Lantern', role: 'Burns Blight off a world', build(g, t, c) {
        part(g, geo.cyl(0.16, 0.22, 1.2, 6), PAL.hull, { r: [X, 0, 0] });
        part(g, geo.box(0.07, 0.07, 1.05), c, { p: [0, 0.19, -0.05] });
        part(g, geo.torus(0.27, 0.06, 4, 10), c, { p: [0, 0, 0.56] });
        part(g, geo.ico(0.31, 1), PAL.light, { p: [0, 0, 0.98], glow: true });
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; part(g, geo.cyl(0.025, 0.025, 0.78, 4), PAL.brass, { p: [Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.98], r: [X, 0, 0] }); }
        part(g, geo.cone(0.14, 0.24, 6), PAL.brass, { p: [0, 0, 1.46], r: [X, 0, 0] });
        if (t >= 2) mirror((s) => { part(g, geo.slab([[0, 0.5], [1.15, 0.18], [1.15, -0.6], [0, -0.42]], 0.025), '#ffe7a3', { p: [s * 0.2, 0, -0.18], s: [s, 1, 1] }); part(g, geo.box(1.2, 0.05, 0.05), PAL.brassDark, { p: [s * 0.75, 0, -0.18] }); });
        if (t >= 3) mirror((s) => { part(g, geo.cyl(0.03, 0.03, 0.5, 4), PAL.brass, { p: [s * 1.12, 0, 0.1], r: [X, 0, 0] }); part(g, geo.ico(0.13, 1), PAL.light, { p: [s * 1.12, 0, 0.4], glow: true }); });
        engine(g, 0, 0, -0.72, 0.14);
      } },
      tender: { name: 'Tender', role: 'Carrier; builds outposts', build(g, t, c) {
        const acc = shade(c, -0.3);
        part(g, geo.taper(1.0, 0.72, 2.6, 0.86, 0.9), c);
        part(g, geo.box(0.72, 0.42, 0.06), PAL.dark, { p: [0, -0.06, 1.3], noOutline: true });
        part(g, geo.box(0.72, 0.05, 0.05), PAL.light, { p: [0, 0.18, 1.33], glow: true, noOutline: true });
        part(g, geo.box(1.02, 0.08, 2.3), PAL.hull, { p: [0, 0.38, -0.05] });
        part(g, geo.box(0.34, 0.52, 0.52), PAL.hull, { p: [0.3, 0.64, -0.62] });
        part(g, geo.box(0.3, 0.07, 0.05), PAL.glass, { p: [0.3, 0.74, -0.35], glow: true, noOutline: true });
        mirror((s) => part(g, geo.box(0.2, 0.42, 1.6), acc, { p: [s * 0.6, -0.05, -0.15] }));
        if (t >= 2) mirror((s) => { const d = grp(g, [s * 0.9, 0.12, 0.3], null, 0.34); CLASSES.dart.build(d, 1, c); });
        if (t >= 3) { part(g, geo.box(0.08, 0.08, 1.2), PAL.brass, { p: [-0.32, 0.74, 0.25], r: [-0.45, 0, 0] }); part(g, geo.box(0.06, 0.5, 0.06), PAL.dark, { p: [-0.32, 0.72, 0.8] }); }
        mirror((s) => engine(g, s * 0.3, 0, -1.42, 0.24));
        if (t >= 2) engine(g, 0, 0.22, -1.38, 0.18);
      } },
      sunbreaker: { name: 'Sunbreaker', role: 'Capital ship; breaks Nests', build(g, t, c) {
        const acc = shade(c, -0.3), coil = shade(c, 0.55);
        part(g, geo.taper(1.1, 0.8, 3.6, 0.45, 0.7), c);
        part(g, geo.taper(0.7, 0.4, 2.2, 0.6, 1), PAL.hull, { p: [0, 0.5, -0.45] });
        part(g, geo.cyl(0.14, 0.14, 1.6, 6), PAL.slate, { p: [0, 0, 2.3], r: [X, 0, 0] });
        for (const z of [1.85, 2.25, 2.65]) part(g, geo.torus(0.24, 0.065, 4, 10), coil, { p: [0, 0, z], glow: true });
        part(g, geo.cyl(0.2, 0.16, 0.2, 6), PAL.dark, { p: [0, 0, 3.12], r: [X, 0, 0] });
        part(g, geo.box(0.3, 0.46, 0.42), PAL.hull, { p: [0, 0.88, -1.15] });
        part(g, geo.box(0.28, 0.07, 0.05), PAL.glass, { p: [0, 0.98, -0.93], glow: true, noOutline: true });
        mirror((s) => part(g, geo.slab([[0, 0.6], [0.95, -0.2], [0.95, -0.62], [0, -0.82]], 0.07), acc, { p: [s * 0.48, -0.12, -0.85], s: [s, 1, 1] }));
        for (const z of [0.55, -0.1, -0.75].slice(0, t)) mirror((s) => turret(g, s * 0.36, 0.4, z, acc));
        const xs = t >= 3 ? [-0.42, -0.14, 0.14, 0.42] : [-0.34, 0, 0.34];
        for (const x of xs) engine(g, x, 0, -1.95, 0.24);
      } },
      ringwright: { name: 'Ringwright', role: 'Builds the Lantern Ring', build(g, t, c) {
        mirror((s) => part(g, geo.box(0.12, 0.12, 2.6), PAL.steel, { p: [s * 0.46, 0, 0] }));
        for (const z of [-1.05, -0.3, 0.45, 1.15]) part(g, geo.box(1.04, 0.08, 0.08), PAL.slate, { p: [0, 0, z] });
        part(g, geo.box(0.52, 0.42, 0.56), c, { p: [0, 0.16, -1.0] });
        part(g, geo.box(0.42, 0.07, 0.05), PAL.glass, { p: [0, 0.24, -0.71], glow: true, noOutline: true });
        mirror((s) => { part(g, geo.box(0.08, 0.62, 0.08), c, { p: [s * 0.46, 0.34, 0.95] }); part(g, geo.box(0.08, 0.08, 0.5), c, { p: [s * 0.46, 0.62, 1.15] }); });
        const seg = (y, n) => {
          const sg = grp(g, [0, y, 0.55]);
          part(sg, geo.torus(1.25, 0.11, 5, 10, Math.PI / 3.2), PAL.brass, { r: [X, 0, Math.PI / 2 - Math.PI / 6.4] , p: [0, 0, -1.2] });
          for (let k = 0; k < n; k++) { const a = Math.PI / 2 - Math.PI / 6.4 + ((k + 0.5) / n) * (Math.PI / 3.2); part(sg, geo.ico(0.1, 1), PAL.light, { p: [Math.cos(a) * 1.25, 0.12, -1.2 + Math.sin(a) * 1.25], glow: true }); }
        };
        seg(0.32, t >= 2 ? 3 : 2);
        if (t >= 3) seg(0.6, 3);
        mirror((s) => engine(g, s * 0.46, 0, -1.42, 0.18));
      } },
    };

    /* ---------- the Scourge ---------- */
    // a crystal: hexagonal shaft with a glowing tip, standing on `base` and pointing along `dir`
    function crystal(g, base, dir, len, r, attrs, colors = [PAL.scourge, PAL.scourgeGlow]) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
      const holder = grp(g, base); holder.quaternion.copy(q);
      part(holder, geo.cyl(r, r * 1.08, len, 6), colors[0], { p: [0, len / 2, 0], attrs });
      part(holder, geo.cone(r, r * 2.2, 6), colors[1], { p: [0, len + r * 1.1, 0], glow: true, attrs });
    }
    const spikes = (g, n, rad, len, r, seed, c = PAL.scourgeDark) => {
      const R = IW.rng(seed);
      for (let i = 0; i < n; i++) {
        const y = R.f(-0.8, 0.8), a = R.f(0, Math.PI * 2), q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q];
        const h = grp(g, d.map((v) => v * rad * 0.85)); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d));
        part(h, geo.cone(r, len * R.f(0.7, 1.2), 4), c, { p: [0, len * 0.45, 0] });
      }
    };
    const SCOURGE = {
      spore: { name: 'Spore', role: 'Drifts outward and seeds Blight', build(g, seed) {
        part(g, jitter(geo.ico(0.45, 1), 0.08, seed), PAL.scourge);
        spikes(g, 10, 0.45, 0.42, 0.07, seed);
        const R = IW.rng(seed + 3);
        for (let i = 0; i < 3; i++) { const a = R.f(-0.7, 0.7), b = R.f(-0.5, 0.5); part(g, geo.ico(0.07, 0), PAL.scourgeGlow, { p: [Math.sin(a) * 0.4, b * 0.4, Math.cos(a) * 0.38], glow: true, noOutline: true }); }
      } },
      raider: { name: 'Raider', role: 'Hunts at conjunctions', build(g, seed) {
        part(g, jitter(geo.ico(0.5, 1), 0.07, seed), PAL.scourge, { s: [0.72, 0.55, 1.8] });
        mirror((s) => part(g, geo.cone(0.1, 0.95, 4), PAL.scourgeDark, { p: [s * 0.24, -0.04, 1.05], r: [X, 0, s * 0.32] }));
        for (let i = 0; i < 4; i++) part(g, geo.cone(0.07, 0.42, 4), PAL.scourgeDark, { p: [0, 0.27, 0.45 - i * 0.32], r: [-0.55, 0, 0] });
        mirror((s) => { for (let i = 0; i < 3; i++) part(g, geo.box(0.04, 0.05, 0.22), PAL.scourgeGlow, { p: [s * 0.33, 0.02, 0.3 - i * 0.3], r: [0, s * 0.18, 0], glow: true, noOutline: true }); });
        const R = IW.rng(seed);
        for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.16, w = R.f(0.1, 0.25); part(g, geo.tube([[x, 0, -0.75], [x + w, 0.06, -1.25], [x - w, -0.05, -1.75], [x + w * 0.5, 0.02, -2.2]], 0.045, 10, 4), PAL.scourgeVein); }
      } },
      heart: { name: 'Heart-ship', role: 'Leads the Furnace packs', build(g, seed) {
        part(g, jitter(geo.ico(1.2, 1), 0.16, seed), PAL.scourge);
        part(g, geo.ico(0.52, 1), PAL.scourgeGlow, { p: [0, 0.05, 0.95], glow: true });
        const R = IW.rng(seed + 9);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + R.f(-0.15, 0.15), d = [Math.cos(a), R.f(-0.25, 0.25), Math.sin(a)]; crystal(g, d.map((v) => v * 1.05), d, R.f(0.5, 0.9), 0.13); }
        spikes(g, 6, 1.1, 0.7, 0.12, seed + 1);
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4, x = Math.cos(a) * 0.6, y = Math.sin(a) * 0.6; part(g, geo.tube([[x, y, -0.9], [x * 1.4, y * 1.3, -1.8], [x * 0.9, y * 1.6, -2.6], [x * 1.3, y * 2.0, -3.3]], 0.08, 12, 4), PAL.scourgeVein); }
      } },
      nest: { name: 'Nest', role: 'Spawns raiders; must be beaten, then burned', build(g, seed) {
        part(g, jitter(geo.ico(0.9, 0), 0.2, seed), PAL.scourgeRock, { s: [1.25, 0.45, 1.25] });
        const R = IW.rng(seed);
        for (let i = 0; i < 8; i++) { const a = R.f(0, Math.PI * 2), rr = R.f(0, 0.6), d = [Math.cos(a) * R.f(0.1, 0.55), 1, Math.sin(a) * R.f(0.1, 0.55)]; crystal(g, [Math.cos(a) * rr, 0.25, Math.sin(a) * rr], d, R.f(0.5, 1.6), R.f(0.12, 0.2)); }
      } },
    };

    /* ---------- building and caching ---------- */
    const cache = new Map();
    // baked geometries for one ship: K.meshes(...) for a single model, K.fleet(...) for many
    function bake(kind, opts = {}) {
      const key = [kind, opts.tier || 1, opts.color || '', opts.seed || 1].join('|');
      if (cache.has(key)) return cache.get(key);
      const b = K.model((g) => {
        if (CLASSES[kind]) CLASSES[kind].build(g, opts.tier || 1, opts.color || IW.FACTIONS[0].color);
        else SCOURGE[kind].build(g, opts.seed || 7);
      });
      cache.set(key, b);
      return b;
    }
    return { CLASSES, SCOURGE, crystal, bake, ids: Object.keys(CLASSES), scourgeIds: Object.keys(SCOURGE) };
  };
})();

/* =====================================================================================================================
   3. SPACE: planets, asteroids, comets, stations, Ring segments, the black hole, skies and the tabletop
   (from inward-kit/js/space.js)
   ===================================================================================================================== */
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

/* =====================================================================================================================
   4. THE UI LOOK: inked paper cards floating over the 3D board
   INWARD.injectUI() adds the stylesheet once (at the top of <head>, so your own CSS still wins). Class names:
   .card .btn(.go .big .small) .muted .dot .sun .meter>.bar>i .gcard(.band b p .cf) .lbl .chip .badge .float
   .verdict(.good .bad) .toast(.good .bad) .overlay>.card .hl .hide. Tokens live on :root (--ink, --paper, --accent...).
   ===================================================================================================================== */
(function () {
  'use strict';
  const IW = window.INWARD;
  IW.UI_CSS = `
:root { --ink: #0e0a16; --paper: #fff8ec; --paper2: #f4ead8; --muted: #6b6378; --accent: #ffd23e; --line: #e6dccb; --bad: #d23c5a; --good: #1f9e5a; --scourge: #ff3fb4; --sun: #ffd23e; --space: #2f3a86;
  --font: ui-rounded, "SF Pro Rounded", "Nunito", system-ui, -apple-system, "Segoe UI", sans-serif; }
.ak-root, .ak-root * { box-sizing: border-box; }
.card { background: var(--paper); color: var(--ink); border: 3px solid var(--ink); border-radius: 16px; box-shadow: 0 4px 0 var(--ink); font-family: var(--font); }
.btn { font: inherit; font-family: var(--font); cursor: pointer; color: var(--ink); border: 2.5px solid var(--ink); background: #fff; border-radius: 10px; padding: 4px 10px; font-weight: 800; min-height: 34px; }
.btn:disabled { cursor: default; opacity: .45; }
.btn.go { background: var(--ink); color: #fff; }
.btn.accent { background: var(--accent); box-shadow: 0 3px 0 var(--ink); }
.btn.big { font-size: 16px; padding: 6px 16px; min-height: 42px; }
.btn.small { min-height: 30px; padding: 2px 8px; font-size: 12.5px; }
.muted { color: var(--muted); }
.dot { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--ink); display: inline-block; vertical-align: -1px; background: var(--c, #fff); }
i.sun { width: 12px; height: 12px; border-radius: 50%; background: var(--sun); border: 2px solid var(--ink); display: inline-block; box-shadow: 0 0 0 2px #fff3c9; }
.meter span { font-size: 12px; font-weight: 800; display: block; white-space: nowrap; }
.bar { height: 11px; border: 2.5px solid var(--ink); border-radius: 8px; background: #fff; overflow: hidden; display: flex; }
.bar > i { display: block; background: var(--c, var(--scourge)); }
.bar.segs { gap: 2px; background: var(--ink); } .bar.segs > i { flex: 1; background: #fff; } .bar.segs > i.on { background: var(--accent); }
.gcard { border: 3px solid var(--ink); border-radius: 14px; background: #fff; overflow: hidden; box-shadow: 0 3px 0 var(--ink); display: flex; flex-direction: column; text-align: left; color: var(--ink); font-family: var(--font); }
.gcard .band { background: var(--kc, #d8d0e6); border-bottom: 3px solid var(--ink); display: flex; align-items: center; gap: 5px; padding: 2px 7px; font-size: 10.5px; font-weight: 900; text-transform: uppercase; letter-spacing: .05em; min-height: 24px; }
.gcard .band span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gcard .band em { font-style: normal; background: #fff; border: 2px solid var(--ink); border-radius: 8px; padding: 0 5px; font-size: 12px; letter-spacing: 0; }
.gcard .band svg { width: 16px; height: 16px; fill: #fff; stroke: var(--ink); stroke-width: 2; stroke-linejoin: round; flex: none; }
.gcard > b { font-size: 14.5px; padding: 4px 8px 0; line-height: 1.2; }
.gcard p { margin: 2px 8px 6px; font-size: 12px; font-weight: 700; flex: 1; line-height: 1.3; }
.gcard .cf { display: block; padding: 0 8px 7px; font-size: 11px; font-weight: 900; color: var(--muted); }
.lbl { position: absolute; transform: translate(-50%, 0); background: #fff; color: var(--ink); border: 2.5px solid var(--ink); border-radius: 9px; padding: 0 6px 1px; font: 900 12px/1.25 var(--font); white-space: nowrap; box-shadow: 0 2px 0 var(--ink); text-align: center; pointer-events: none; }
.lbl small { display: block; font-size: 10.5px; font-weight: 800; color: var(--muted); }
.chip { display: inline-flex; align-items: center; gap: 2px; border: 2px solid var(--ink); border-radius: 8px; padding: 0 4px; background: #fff; font: 900 11px/1.3 var(--font); color: var(--ink); }
.chip i { width: 9px; height: 9px; border-radius: 50%; background: var(--c); border: 1.5px solid var(--ink); display: inline-block; }
.badge { position: absolute; transform: translate(-50%, -50%); border: 2.5px solid var(--ink); border-left: 7px solid var(--c, var(--ink)); border-radius: 9px; background: #fff; font: 900 12.5px/1.5 var(--font); padding: 0 6px; white-space: nowrap; box-shadow: 0 2px 0 var(--ink); }
.float { position: fixed; transform: translate(-50%, -50%); background: #fff; border: 2.5px solid var(--ink); border-radius: 10px; padding: 1px 8px; font: 900 13px/1.4 var(--font); white-space: nowrap; box-shadow: 0 3px 0 var(--ink); pointer-events: none; z-index: 30; animation: ak-float 1.8s ease-out forwards; }
.float.good { background: #e2f5e6; } .float.bad { background: #ffe3ea; }
@keyframes ak-float { 0% { opacity: 0; margin-top: 8px; } 12% { opacity: 1; margin-top: 0; } 75% { opacity: 1; } 100% { opacity: 0; margin-top: -26px; } }
.verdict { font-family: var(--font); border-radius: 10px; padding: 5px 8px; font-weight: 800; font-size: 12.5px; margin: 6px 0; background: var(--paper2); }
.verdict.good { background: #e2f5e6; } .verdict.bad { background: #fbe3e8; }
.ak-toasts { position: fixed; right: 10px; top: 10px; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; z-index: 40; pointer-events: none; width: min(360px, calc(100vw - 20px)); }
.toast { padding: 6px 12px; font-weight: 800; font-size: 13px; animation: ak-pop .25s ease-out; }
.toast.bad { background: #ffe3ea; } .toast.good { background: #e2f5e6; }
@keyframes ak-pop { from { transform: translateY(-8px); opacity: 0; } to { transform: none; opacity: 1; } }
.overlay { position: fixed; inset: 0; display: grid; place-items: center; z-index: 50; background: rgba(14, 10, 22, .45); padding: 12px; overflow-y: auto; }
.overlay > .card { width: min(720px, 100%); padding: 18px 20px; max-height: calc(100vh - 24px); overflow-y: auto; }
.overlay h1 { margin: 0 0 4px; font-size: 30px; font-weight: 900; letter-spacing: -.5px; }
.hl { outline: 4px solid var(--accent) !important; outline-offset: 3px; animation: ak-hl .9s ease-in-out infinite alternate; }
@keyframes ak-hl { from { outline-color: var(--accent); } to { outline-color: #ff8a3d; } }
.hide { display: none !important; }
@media (prefers-reduced-motion: reduce) { .hl, .float, .toast { animation: none; } }
`;
  IW.injectUI = function () {
    if (document.getElementById('ak-ui')) return;
    const st = document.createElement('style'); st.id = 'ak-ui'; st.textContent = IW.UI_CSS;
    document.head.prepend(st);
  };
  // small icons for card bands and buttons, as SVG paths on a 24-unit box
  IW.GLYPHS = {
    square: 'M4 4h16v16H4ZM8 8v8h8V8Z',
    arrow: 'M3 12 21 4 15.5 12 21 20Z',
    diamond: 'M12 2.5 20.5 12 12 21.5 3.5 12Z',
    shield: 'M12 2.5 20 5.5V12c0 5-3.6 8.2-8 9.5C7.6 20.2 4 17 4 12V5.5Z',
    burst: 'M12 2 14 8.5 20.5 6 16.5 11.5 22 15 15.2 15.4 15 22 12 16.4 9 22 8.8 15.4 2 15 7.5 11.5 3.5 6 10 8.5Z',
    gear: 'M12 2 20.7 7v10L12 22l-8.7-5V7ZM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Z',
    star: 'M12 2.5 14.8 9h6.9l-5.6 4.2 2.1 6.8L12 15.9 5.8 20l2.1-6.8L2.3 9h6.9Z',
    drop: 'M12 2.5C8 8 5.5 11.4 5.5 14.6a6.5 6.5 0 0 0 13 0C18.5 11.4 16 8 12 2.5Z',
  };
  IW.glyph = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IW.GLYPHS[name] || name}" fill-rule="evenodd"/></svg>`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  IW.esc = esc;
  // a playing card: a colour band naming its kind, its name, exactly what it does, and an optional cost and footer line
  IW.cardHTML = function (o) {
    return `<div class="gcard ${o.cls || ''}" style="--kc:${o.color || '#d8d0e6'}" ${o.attrs || ''}><div class="band">${IW.glyph(o.glyph || 'square')}<span>${esc(o.kind || '')}</span>${o.cost != null ? `<em>${esc(o.cost)}</em>` : ''}</div><b>${esc(o.title || '')}</b><p>${o.html || esc(o.text || '')}</p>${o.foot ? `<small class="cf">${esc(o.foot)}</small>` : ''}</div>`;
  };
  IW.toast = function (text, kind, ms = 6000) {
    let box = document.querySelector('.ak-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'ak-toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const el = document.createElement('div'); el.className = 'card toast' + (kind ? ' ' + kind : ''); el.textContent = text;
    box.appendChild(el); while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.remove(), ms);
    return el;
  };
  // a word that floats up from a point on screen and fades (pair with stage.toScreen)
  IW.floatText = function (x, y, text, kind) {
    const el = document.createElement('div'); el.className = 'float' + (kind ? ' ' + kind : ''); el.textContent = text;
    el.style.left = x + 'px'; el.style.top = y + 'px'; document.body.appendChild(el);
    setTimeout(() => el.remove(), 1900);
    return el;
  };
  // a curved arrow between two screen points, for SVG overlays: returns the path and an arrowhead path
  IW.arrowPath = function (a, b, o = {}) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const bend = (o.bend == null ? Math.min(60, L * 0.18) : o.bend), trim = o.trim == null ? 16 : o.trim, hs = o.head || 11;
    const cx = (a.x + b.x) / 2 + nx * bend, cy = (a.y + b.y) / 2 + ny * bend, ex = b.x - (dx / L) * trim, ey = b.y - (dy / L) * trim;
    const tx = ex - cx, ty = ey - cy, tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl;
    return {
      d: `M${a.x},${a.y} Q${cx},${cy} ${ex},${ey}`,
      head: `M${ex},${ey} L${ex - ux * hs - uy * hs * 0.6},${ey - uy * hs + ux * hs * 0.6} L${ex - ux * hs + uy * hs * 0.6},${ey - uy * hs - ux * hs * 0.6}Z`,
      mid: { x: 0.25 * a.x + 0.5 * cx + 0.25 * ex, y: 0.25 * a.y + 0.5 * cy + 0.25 * ey },
    };
  };
})();

/* =====================================================================================================================
   5. INWARD.stage(): a ready-to-draw scene in one call
   const S = INWARD.stage(THREE, { mergeGeometries, OrbitControls }, { el, backdrop: 'space'|'table'|'plain', ... });
   S.scene.add(S.K.meshes(S.SH.bake('dart', { tier: 2, color: '#5ec8ff' })));
   S.onFrame((t, dt) => { ... }); S.start();
   Options: el (container, default document.body), backdrop ('space'), background (colour, for 'plain'), boardR (table size),
   rings (orbit radii to draw), fov (38), camera ([0, 14, 22]), target ([0, 0, 0]), controls (true), ink ({ px, lod, method, bands }),
   pixelRatio (max 2). Returns { THREE, K, SH, SP, PAL, scene, camera, controls, renderer, onFrame, start, stop, resize,
   toScreen(v3 or [x,y,z]) -> { x, y, on }, raycast(clientX, clientY, objects) -> first hit or null, fit(radius) }.
   ===================================================================================================================== */
(function () {
  'use strict';
  const IW = window.INWARD;
  IW.stage = function (THREE, libs, o = {}) {
    const el = o.el || document.body, PAL = IW.PAL;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(o.pixelRatio || 2, devicePixelRatio));
    renderer.domElement.style.display = 'block'; renderer.domElement.style.touchAction = 'none';
    // the canvas fills its box in CSS pixels; without this, a phone's high-density screen shows it at 2 or 3 times the size
    if (el !== document.body) Object.assign(renderer.domElement.style, { width: '100%', height: '100%' });
    el.appendChild(renderer.domElement);
    const K = IW.makeInk(THREE, libs), SH = IW.makeShips(K), SP = IW.makeSpace(K, SH);
    if (o.ink) K.set(o.ink);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(o.fov || 38, 1, 0.5, 900); camera.layers.enable(K.LAYER_FX);
    const cp = o.camera || [0, 14, 22], tg = o.target || [0, 0, 0];
    camera.position.set(cp[0], cp[1], cp[2]);
    let controls = null;
    if (o.controls !== false && libs.OrbitControls) {
      controls = new libs.OrbitControls(camera, renderer.domElement);
      Object.assign(controls, { enableDamping: true, maxPolarAngle: Math.PI * 0.49 });
      controls.target.set(tg[0], tg[1], tg[2]); controls.update();
    } else camera.lookAt(tg[0], tg[1], tg[2]);
    const bd = o.backdrop || 'space';
    if (bd === 'table') {
      scene.background = new THREE.Color('#2a1c14');
      scene.add(new THREE.HemisphereLight('#ffeacc', '#5a3a26', 1.25));
      const d = new THREE.DirectionalLight('#fff0d8', 2.6); d.position.set(4, 12, 6); scene.add(d);
      scene.add(SP.table(o.boardR || 20, o.rings || []));
    } else {
      scene.background = new THREE.Color(o.background || PAL.space);
      scene.add(new THREE.HemisphereLight('#c9dcff', '#3a2150', 1.3));
      const d = new THREE.DirectionalLight('#fff3dc', 2.3); d.position.set(6, 12, 7); scene.add(d);
      if (bd === 'space') { scene.add(SP.backdrop(), SP.stars()); if (o.rings && o.rings.length) scene.add(SP.orbitLines(o.rings)); }
    }
    function size() { const r = el === document.body ? { width: innerWidth, height: innerHeight } : el.getBoundingClientRect(); return [Math.max(1, r.width), Math.max(1, r.height)]; }
    function resize() { const [w, h] = size(); renderer.setSize(w, h, el === document.body); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    addEventListener('resize', resize); resize();
    // move the camera back until a circle of this radius fits the view
    function fit(R) {
      const [w, h] = size(), ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tx = ty * (w / h);
      const t = controls ? controls.target : new THREE.Vector3(tg[0], tg[1], tg[2]), dir = camera.position.clone().sub(t).normalize();
      camera.position.copy(t).addScaledVector(dir, (R / Math.min(tx, ty)) * 1.05);
      if (controls) controls.update(); else camera.lookAt(t);
    }
    const tmp = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function toScreen(v) {
      if (Array.isArray(v)) tmp.set(v[0], v[1], v[2]); else tmp.copy(v);
      tmp.project(camera); const r = renderer.domElement.getBoundingClientRect();
      return { x: ((tmp.x + 1) / 2) * r.width + r.left, y: ((1 - tmp.y) / 2) * r.height + r.top, on: tmp.z < 1 };
    }
    function raycast(cx, cy, objects) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); ray.layers.enableAll();
      const hits = ray.intersectObjects(objects || scene.children, true).filter((h) => !h.object.userData.hull);
      return hits[0] || null;
    }
    const fns = []; let raf = 0, last = 0; const T0 = performance.now();
    function loop(now) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - (last || now)) / 1000), t = (now - T0) / 1000; last = now;
      for (const f of fns) f(t, dt);
      if (controls) controls.update();
      K.render(renderer, scene, camera, t);
    }
    return {
      THREE, K, SH, SP, PAL, scene, camera, controls, renderer, resize, fit, toScreen, raycast,
      onFrame(f) { fns.push(f); return this; },
      start() { if (!raf) raf = requestAnimationFrame(loop); return this; },
      stop() { cancelAnimationFrame(raf); raf = 0; return this; },
    };
  };
  window.ARTKIT = IW; // the same object under a neutral name, for a game that is not Inward
})();
