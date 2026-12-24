/* Tanglewild: everything you see. Reads the world (W) and draws it; never changes it. */
import * as THREE from 'three';
const S = window.TWSim, T = window.TWLand;
const V3 = THREE.Vector3, C = (h) => new THREE.Color(h), clamp = T.clamp, lerp = T.lerp, smooth = T.smooth;
const U = { t: { value: 0 }, snow: { value: 0 }, autumn: { value: 0 }, dry: { value: 0 }, night: { value: 0 }, homes: { value: Array.from({ length: 28 }, () => new THREE.Vector4(0, 0, 0, 0)) }, cols: { value: S.COLORS.map(C) }, focus: { value: new V3() }, sel: { value: new THREE.Vector4(0, 0, 0, 0) } };

/* ---- models from Blender ---- */
const un = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }
export const MODELS = {};
for (const n in window.TWMODELS) MODELS[n] = window.TWMODELS[n].map((p) => { const g = new THREE.BufferGeometry(), q = un(p.p, Int16Array), P = new Float32Array(q.length); for (let i = 0; i < q.length; i++) P[i] = q[i] / 32767 * p.s; const c = un(p.c, Uint8Array), CC = new Float32Array(c.length); for (let i = 0; i < c.length; i++) CC[i] = lin[c[i]]; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(un(p.q, Int8Array), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(CC, 3)); g.setIndex(new THREE.BufferAttribute(un(p.i, Uint16Array), 1)); return { n: p.n, o: p.o, g }; });

/* one shared look: soft light, a rim, snow on what faces up, leaves that turn and sway */
const matCache = {};
export function mat(kind) {
  if (matCache[kind]) return matCache[kind];
  const leaf = kind.includes('leaf'), m = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (kind === 'glow') { m.emissive = C('#ffffff'); m.emissiveIntensity = .75; }
  if (kind === 'ghost') { m.transparent = true; m.opacity = .55; m.depthWrite = false; }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT: U.t, uSnow: U.snow, uAut: U.autumn, uDry: U.dry });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vWN; varying float vSeed;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vSeed = 0.;
      #ifdef USE_INSTANCING
        vec3 io = instanceMatrix[3].xyz; vSeed = fract(sin(dot(io.xz, vec2(12.98, 78.2))) * 437.5);
        vWN = normalize(mat3(instanceMatrix) * normal);
        ${leaf ? 'float sw = max(0., position.y) * .028; transformed.x += sin(uT * 1.7 + io.x * .35 + position.y * .8) * sw; transformed.z += cos(uT * 1.3 + io.z * .4 + position.x) * sw * .7;' : ''}
      #else
        vWN = normalize(mat3(modelMatrix) * normal);
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow, uAut, uDry; varying vec3 vWN; varying float vSeed;').replace('#include <color_fragment>', `#include <color_fragment>
      ${leaf ? `vec3 fall = mix(vec3(.86,.33,.05), vec3(.93,.60,.08), vSeed); fall = mix(fall, vec3(.62,.10,.05), step(.78, vSeed)); float lum = dot(diffuseColor.rgb, vec3(.3,.6,.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, fall * (lum * 2.6 + .12), uAut * ${kind === 'leafpine' ? '.08' : '.86'}); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22,1.05,.66), uDry * .5);` : ''}
      ${kind === 'glow' || kind === 'plain' ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.92,1.), uSnow * smoothstep(.35, .8, vWN.y) * .92);'}`)
      .replace('#include <opaque_fragment>', `float rim = pow(1. - max(0., dot(normalize(vViewPosition), normal)), 3.); outgoingLight += rim * .16 * diffuseColor.rgb * (1. + directLight.color);
      #include <opaque_fragment>`.replace('directLight.color', '1.'));
  };
  m.customProgramCacheKey = () => 'tw' + kind; return matCache[kind] = m;
}
const partMat = (model, n) => n === 'glow' ? mat('glow') : n === 'leaf_t' ? mat(model === 'pine' ? 'leafpine' : 'leaf') : mat('std');
const ANIMALS = new Set(S.KK);

/* a pool of copies of one model, drawn in one call a part */
class Pool {
  constructor(sc, name, cap, o = {}) { this.name = name; this.cap = cap; this.n = 0; this.parts = MODELS[name].map((p) => { const m = new THREE.InstancedMesh(p.g, ANIMALS.has(name) ? mat('plain') : o.mat || partMat(name, p.n), cap); m.count = 0; m.frustumCulled = !!o.cull; m.castShadow = o.shadow !== false; m.receiveShadow = !!o.recv; if (o.color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); sc.add(m); return { n: p.n, o: p.o, m }; }); }
  begin() { this.n = 0; }
  end() { for (const p of this.parts) { p.m.count = this.n; p.m.instanceMatrix.needsUpdate = true; if (p.m.instanceColor) p.m.instanceColor.needsUpdate = true; } }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3(), _e = new THREE.Euler(), _b = new THREE.Matrix4(), _c = new THREE.Color();
const put = (pool, x, y, z, a, sx, sy, sz) => { if (pool.n >= pool.cap) return; _q.setFromEuler(_e.set(0, a, 0)); for (const p of pool.parts) { _p.set(p.o[0] * sx, p.o[1] * sy, p.o[2] * sx).applyQuaternion(_q); _p.x += x; _p.y += y; _p.z += z; p.m.setMatrixAt(pool.n, _m.compose(_p, _q, _s.set(sx, sy, sz == null ? sx : sz))); } pool.n++; };

export function createView(host, W0) {
  const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; host.appendChild(R.domElement);
  const cam = new THREE.PerspectiveCamera(38, 1, 1, 420), V = { R, cam, yaw: 0, pitch: .86, dist: 30, tDist: 30, tYaw: 0, shake: 0, q: 1, look: new V3(112, 5, 112), cine: 0 };
  let sc, W, L, ground, sun, hemi, amb, pools = {}, decor = [], tufts = [], ponds = new Map(), homesG = new Map(), keepG = [], shr = [], sm = new Map(), ghost = null, water = [], rings, icons = [], tethers = [], waves = [], glows = [], dam, orbs = [], sky, me = 0, stars, meGlow;
  /* ---- textures drawn in code ---- */
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const glowTex = cv(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.5)'); r.addColorStop(.6, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const ringTex = cv(128, 128, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 13; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.globalAlpha = .22; g.fillStyle = '#fff'; g.fill(); });
  const iconTex = {}; V.setIcon = (k, canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; iconTex[k] = t; };
  const partTex = cv(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });

  /* ---- particles: one buffer for bursts, orbs and weather ---- */
  const PN = 900, P = { p: new Float32Array(PN * 3), c: new Float32Array(PN * 3), s: new Float32Array(PN), v: [], i: 0 }; for (let i = 0; i < PN; i++) P.v.push({ l: 0 });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P.p, 3)); pg.setAttribute('color', new THREE.BufferAttribute(P.c, 3)); pg.setAttribute('size', new THREE.BufferAttribute(P.s, 1));
  const pointMat = (add) => new THREE.ShaderMaterial({ uniforms: { map: { value: partTex }, k: { value: 600 } }, vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float k; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * k / -mv.z; gl_Position = projectionMatrix * mv; }', fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); if (t.a < .02) discard; gl_FragColor = vec4(vC, t.a);\n#include <colorspace_fragment>\n\n}', transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const pMat = pointMat(false), points = new THREE.Points(pg, pMat); points.frustumCulled = false;
  const spark = (x, y, z, col, o) => { const i = P.i = (P.i + 1) % PN, v = P.v[i]; _c.set(col); P.c[i * 3] = _c.r; P.c[i * 3 + 1] = _c.g; P.c[i * 3 + 2] = _c.b; P.p[i * 3] = x; P.p[i * 3 + 1] = y; P.p[i * 3 + 2] = z; Object.assign(v, { l: 1, d: 1, vx: 0, vy: 0, vz: 0, g: 0, s: .2, to: null, drag: 0 }, o); };
  V.burst = (x, z, col, n, o = {}) => { const y = (o.y == null ? L.at(x, z) + .6 : o.y); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, k = (o.sp || 3) * (.4 + Math.random() * .7); spark(x, y, z, Array.isArray(col) ? col[i % col.length] : col, { vx: Math.cos(a) * k, vz: Math.sin(a) * k, vy: (o.up || 3) * (.4 + Math.random() * .8), g: o.g == null ? 7 : o.g, d: o.d || .8 + Math.random() * .5, s: (o.s || .24) * (.6 + Math.random() * .8), drag: o.drag || 1 }); } };
  V.orb = (x, z, k, col, delay, y) => { for (let i = 0; i < 1; i++) spark(x, y == null ? L.at(x, z) + 1.4 : y, z, col, { to: k, d: 1.5, wait: delay || 0, s: .42, vx: (Math.random() - .5) * 5, vz: (Math.random() - .5) * 5, vy: 4 + Math.random() * 3 }); };
  function stepParticles(dt) { for (let i = 0; i < PN; i++) { const v = P.v[i]; if (v.l <= 0) { P.s[i] = 0; continue; } if (v.wait > 0) { v.wait -= dt; P.s[i] = 0; continue; } v.l -= dt / v.d; const j = i * 3; if (v.to != null) { const k = keepG[v.to]; if (k) { const t = 1 - Math.max(0, v.l), f = t * t * 14; P.p[j] += (v.vx * (1 - t) + (k.x - P.p[j]) * f) * dt; P.p[j + 1] += (v.vy * (1 - t) + (k.y + 1.6 - P.p[j + 1]) * f) * dt; P.p[j + 2] += (v.vz * (1 - t) + (k.z - P.p[j + 2]) * f) * dt; } P.s[i] = v.s; } else { v.vy -= v.g * dt; const f = 1 - v.drag * dt; v.vx *= f; v.vz *= f; P.p[j] += v.vx * dt; P.p[j + 1] += v.vy * dt; P.p[j + 2] += v.vz * dt; P.s[i] = v.s * Math.min(1, v.l * 2.2); } } pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = pg.attributes.size.needsUpdate = true; }
  // weather round the camera: petals, dust, leaves, snow
  const WN = 420, wx = { p: new Float32Array(WN * 3), c: new Float32Array(WN * 3), s: new Float32Array(WN), r: [] }; for (let i = 0; i < WN; i++) wx.r.push([Math.random(), Math.random(), Math.random(), Math.random()]);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wx.p, 3)); wg.setAttribute('color', new THREE.BufferAttribute(wx.c, 3)); wg.setAttribute('size', new THREE.BufferAttribute(wx.s, 1)); const wpts = new THREE.Points(wg, pMat); wpts.frustumCulled = false;

  /* ---- build the valley ---- */
  function build(w) {
    W = w; L = W.L; if (sc) { sc.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    sc = new THREE.Scene(); V.sc = sc; sc.fog = new THREE.Fog('#bfe0e8', 70, 230); sc.background = C('#bfe0e8'); pools = {}; decor = []; tufts = []; ponds.clear(); homesG.clear(); keepG = []; shr = []; sm.clear(); water = []; icons = []; tethers = []; waves = []; ghost = null;
    hemi = new THREE.HemisphereLight('#dff2ff', '#6f8a4a', 1.5); sun = new THREE.DirectionalLight('#fff0d0', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sc.add(hemi, sun, sun.target); sizeShadow(); meGlow = new THREE.PointLight('#ffb866', 0, 26, 1.4); sc.add(meGlow);
    buildGround(); buildWater(); buildDecor(); sc.add(points, wpts);
    for (const k of S.KK) pools[k] = new Pool(sc, k, k === 'rabbit' || k === 'deer' ? 80 : 44);
    for (const k of S.WK) pools[k] = new Pool(sc, k, 150, { recv: true }); pools.mote = new Pool(sc, 'mote', 100, { shadow: false }); pools.damlog = new Pool(sc, 'damlog', 160); pools.lodge = new Pool(sc, 'lodge', 24); pools.reed2 = new Pool(sc, 'reed', 200, { shadow: false }); pools.dead = new Pool(sc, 'dead', 120);
    const rg = new THREE.PlaneGeometry(1, 1); rg.rotateX(-Math.PI / 2); rings = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: .9 }), 240); rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(720), 3); rings.frustumCulled = false; rings.renderOrder = 2; sc.add(rings);
    for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true })); s.visible = false; s.renderOrder = 8; sc.add(s); icons.push(s); }
    for (const s of W.shr) { const g = new THREE.Group(); for (const p of MODELS.shrine) { const m = new THREE.Mesh(p.g, p.n === 'glow' ? new THREE.MeshBasicMaterial({ color: '#8ff5e0' }) : mat('std')); m.position.set(...p.o); m.castShadow = m.receiveShadow = p.n !== 'glow'; g.add(m); } g.position.set(s.x, L.at(s.x, s.z) - .05, s.z); const gl = sprite('#7ff0dc', 7); gl.position.y = 2; g.add(gl); g.gl = gl; sc.add(g); shr.push(g); }
    syncKeepers(); U.homes.value.forEach((h) => h.set(0, 0, 0, 0));
  }
  const sprite = (col, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(s); return m; };
  function sizeShadow() { const k = V.q > 1 ? 46 : 38; Object.assign(sun.shadow.camera, { left: -k, right: k, top: k, bottom: -k, near: 10, far: 190 }); sun.shadow.camera.updateProjectionMatrix(); }
  function buildGround() {
    const N = L.N, g = new THREE.BufferGeometry(), p = new Float32Array(N * N * 3), c = new Float32Array(N * N * 3), idx = [];
    const A = [C('#86b653'), C('#6fa347'), C('#a9c561'), C('#c9bd78'), C('#d8c794'), C('#8f8b8c'), C('#a8a19b'), C('#5c8c48'), C('#7a7f5e')]; const col = new THREE.Color(), t2 = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, x = i * L.CELL, z = j * L.CELL, h = L.h[q], w = L.wd[q], sl = L.slope(x, z), n = T.fbm(x / 13, z / 13, W.seed + 500, 3), n2 = T.noise(x / 3.1, z / 3.1, W.seed + 501); p[q * 3] = x; p[q * 3 + 1] = h; p[q * 3 + 2] = z;
      col.copy(A[0]).lerp(A[1], smooth(.4, .65, n)).lerp(A[2], smooth(.52, .3, n) * .7).lerp(A[7], smooth(12, 1, w) * .45); if (n2 > .62) col.lerp(A[2], .22); col.lerp(A[3], smooth(13, 21, h) * .5); col.lerp(t2.copy(A[5]).lerp(A[6], n2), smooth(.62, 1.05, sl + n * .12)); col.lerp(A[4], smooth(.75, .05, w) * .85); if (w < -.4) col.lerp(A[8], .65); if (h > 27) col.lerp(C('#f2f6fa'), smooth(27, 34, h + n * 5));
      c[q * 3] = col.r; c[q * 3 + 1] = col.g; c[q * 3 + 2] = col.b; if (i < N - 1 && j < N - 1) ((i + j) & 1) ? idx.push(q, q + N, q + 1, q + 1, q + N, q + N + 1) : idx.push(q, q + N, q + N + 1, q, q + N + 1, q + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uSnow: U.snow, uAut: U.autumn, uDry: U.dry, uH: U.homes, uC: U.cols, uT: U.t, uNight: U.night, uSel: U.sel });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN2 = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSnow, uAut, uDry, uT, uNight; uniform vec4 uH[28]; uniform vec3 uC[4]; uniform vec4 uSel; varying vec3 vW; varying vec3 vN2; vec3 gGlow;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float a = n2(vW.xz * 1.7), b = n2(vW.xz * 6.3 + 7.); float gr = smoothstep(.0, .12, diffuseColor.g - diffuseColor.r); diffuseColor.rgb *= .9 + .16 * a + .1 * step(.62, b) * gr;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.5))) * vec3(1.65, 1.12, .42), uAut * .6 * gr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.5))) * vec3(1.5, 1.3, .62), uDry * .55 * gr);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .92, 1.), uSnow * smoothstep(.5, .75, vN2.y + a * .25 - .1) * .9);
        gGlow = vec3(0.); for (int i = 0; i < 28; i++) { vec4 H = uH[i]; if (H.z < .5) continue; float d = distance(vW.xz, H.xy); if (d > H.z + 1.5) continue; vec3 c = uC[int(H.w)]; float wob = (n2(vW.xz * .9) - .5) * .5; float e = d + wob - H.z;
          float ln = smoothstep(.34, .16, abs(e + .3)) * .85; float in_ = smoothstep(0., -5., e); diffuseColor.rgb = mix(diffuseColor.rgb, c, ln + (1. - in_) * step(e, 0.) * .2); diffuseColor.rgb *= 1. + step(e, 0.) * .06; gGlow += c * (ln * .28 + smoothstep(H.z * .75, 0., d) * .42) * uNight; }
        if (uSel.z > .5) { float d = distance(vW.xz, uSel.xy), an = atan(vW.z - uSel.y, vW.x - uSel.x); float ln = smoothstep(.2, .08, abs(d - uSel.z)) * step(.35, fract(an * uSel.z * .3 + uT * .4)); diffuseColor.rgb = mix(diffuseColor.rgb, uSel.w > .5 ? vec3(1.) : vec3(1., .2, .2), ln); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight += gGlow;\n#include <opaque_fragment>'); };
    ground = new THREE.Mesh(g, m); ground.receiveShadow = true; ground.name = 'ground'; sc.add(ground);
    // a skirt so the edges fall into mist
    const sk = new THREE.Mesh(new THREE.RingGeometry(150, 700, 48), new THREE.MeshBasicMaterial({ color: '#9fb7a4' })); sk.rotation.x = -Math.PI / 2; sk.position.set(112, 2, 112); sc.add(sk); V.skirt = sk;
  }
  const waterMat = () => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { op: { value: 1 }, uSun: { value: new THREE.Color(1, 1, 1) } }]), vertexShader: `attribute float edge; attribute float dep; varying vec3 vW; varying float vE, vD; 
#include <fog_pars_vertex>
    void main(){ vW = (modelMatrix * vec4(position,1.)).xyz; vE = edge; vD = dep; vec4 mvPosition = viewMatrix * vec4(vW,1.); gl_Position = projectionMatrix * mvPosition; 
#include <fog_vertex>
    }`, fragmentShader: `uniform float uT, uSnow, uNight, op; uniform vec3 uSun; varying vec3 vW; varying float vE, vD; 
#include <common>
    #include <fog_pars_fragment>
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
    void main(){ vec2 p = vW.xz; float a = n2(p * .55 + vec2(uT * .35, -uT * .7)), b = n2(p * 1.5 + vec2(-uT * .5, uT * .4)); vec3 c = mix(vec3(.17,.56,.62), vec3(.05,.27,.42), smoothstep(.1, 1.4, vD)); c += vec3(.10,.16,.15) * smoothstep(.55, .8, a * .6 + b * .5);
      float sp = smoothstep(.80, .86, n2(p * 2.6 + uT * .8) * .6 + b * .5); c += sp * .55 * uSun; float foam = smoothstep(.34, .05, vD + (b - .5) * .28); c = mix(c, vec3(.86,.96,.95), foam * .75); c = mix(c, vec3(.78,.88,.95), uSnow * smoothstep(.75, .25, vD + a * .3) * .85); c *= mix(uSun, vec3(.20,.28,.5), uNight * .72); gl_FragColor = vec4(c, (.80 + .15 * smoothstep(.2, 1.2, vD)) * op);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }` }); m.uniforms.uT = U.t; m.uniforms.uSnow = U.snow; m.uniforms.uNight = U.night; m.uniforms.uSun = V.sunU || (V.sunU = { value: new THREE.Color(1, 1, 1) }); return m; };
  function buildWater() {
    const m = waterMat(); for (const S0 of L.streams) { const Pn = S0.pts, hw = S0.w * 1.75 + .4, K = 6, p = [], d = [], idx = []; for (let i = 0; i < Pn.length; i++) { const a = Pn[Math.max(0, i - 1)], b = Pn[Math.min(Pn.length - 1, i + 1)]; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz); dx /= l; dz /= l; for (let k = 0; k <= K; k++) { const o = (k / K * 2 - 1) * hw, x = Pn[i].x - dz * o, z = Pn[i].z + dx * o; p.push(x, Pn[i].y, z); d.push(Pn[i].y - L.at(x, z)); if (i && k) { const q = i * (K + 1) + k; idx.push(q, q - 1, q - K - 2, q, q - K - 2, q - K - 1); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(d, 1)); g.setAttribute('edge', new THREE.Float32BufferAttribute(new Array(d.length).fill(0), 1)); g.setIndex(idx); const me2 = new THREE.Mesh(g, m); me2.material.side = THREE.DoubleSide; me2.renderOrder = 1; sc.add(me2); water.push(me2); }
    const fp = new Pool(sc, 'ford', 8, { recv: true }); fp.begin(); for (const f of L.fords) put(fp, f.x, f.y - .02, f.z, Math.atan2(-f.nz, f.nx), 1, 1); fp.end();
  }
  function buildDecor() {
    const names = ['pine', 'birch', 'oak'], G = 4, r = T.rng(W.seed + 9), cell = (x, z) => Math.min(G - 1, x / L.SIZE * G | 0) + G * Math.min(G - 1, z / L.SIZE * G | 0);
    const bins = {}; const push = (n, o) => { const k = n + '|' + cell(o.x, o.z); (bins[k] || (bins[k] = [])).push(o); };
    L.trees.forEach((t) => push(names[t.k], { x: t.x, z: t.z, y: t.y - .1, a: t.a, s: t.s * 1.12 })); L.rocks.forEach((t) => push('rock' + t.k, { x: t.x, z: t.z, y: t.y - .1, a: t.a, s: t.s }));
    for (let i = 0; i < 260; i++) { const S0 = L.streams[(r() * L.streams.length) | 0], p = S0.pts[(r() * S0.pts.length) | 0], o = (r() < .5 ? -1 : 1) * (S0.w * (1 + r() * .35)), x = p.x + o, z = p.z + (r() - .5) * 3; if (L.edge(x, z) > 6 && Math.abs(L.water(x, z)) < .9) push('reed', { x, z, y: L.at(x, z) - .05, a: r() * 6, s: .8 + r() * .5 }); }
    for (let i = 0; i < 300; i++) { const t = L.trees[(r() * L.trees.length) | 0], x = t.x + (r() - .5) * 5, z = t.z + (r() - .5) * 5; if (L.water(x, z) > .8 && L.slope(x, z) < .8) push('fern', { x, z, y: L.at(x, z), a: r() * 6, s: .6 + r() * .6 }); }
    for (const k in bins) { const [n] = k.split('|'), A = bins[k], pool = new Pool(sc, n, A.length, { cull: true, recv: true, shadow: n !== 'reed' && n !== 'fern' }); pool.begin(); A.forEach((o) => put(pool, o.x, o.y, o.z, o.a, o.s, o.s)); pool.end(); pool.parts.forEach((p) => p.m.computeBoundingSphere()); decor.push({ pool, A, hid: new Uint8Array(A.length) }); }
    // grass, in patches that switch off with distance
    const TG = 9, per = V.q > 1 ? 210 : V.q > 0 ? 130 : 50, tb = new THREE.MeshLambertMaterial(); tb.copy(mat('leaf')); for (let gz = 0; gz < TG; gz++) for (let gx = 0; gx < TG; gx++) { const A = [], cs = L.SIZE / TG; for (let i = 0; i < per; i++) { const x = (gx + r()) * cs, z = (gz + r()) * cs, w = L.water(x, z); if (w < .9 || L.slope(x, z) > .7 || L.at(x, z) > 24 || T.fbm(x / 9, z / 9, W.seed + 77, 2) < .43) continue; A.push([x, z, .7 + r() * .75, r() * 6]); } if (!A.length) continue; const pool = new Pool(sc, 'tuft', A.length, { cull: true, shadow: false, color: true, recv: true }); pool.begin(); A.forEach((o, i) => { put(pool, o[0], L.at(o[0], o[1]) - .06, o[1], o[3], o[2] * 1.15, o[2] * 1.15); _c.set('#86b653').lerp(C('#c3d470'), T.noise(o[0] / 7, o[1] / 7, 3) * .8); pool.parts[0].m.setColorAt(i, _c); }); pool.end(); pool.parts.forEach((p) => p.m.computeBoundingSphere()); tufts.push({ pool, A, hid: new Uint8Array(A.length), x: (gx + .5) * cs, z: (gz + .5) * cs }); }
  }
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function clear(test) { for (const D of decor.concat(tufts)) { let ch = 0; D.A.forEach((o, i) => { if (D.hid[i]) return; const x = o.x == null ? o[0] : o.x, z = o.z == null ? o[1] : o.z; if (test(x, z, D.pool.name)) { D.hid[i] = 1; ch = 1; D.pool.parts.forEach((p) => p.m.setMatrixAt(i, ZERO)); if (/pine|birch|oak/.test(D.pool.name)) V.burst(x, z, ['#8fc25a', '#6fa548', '#c9e08a'], 5, { up: 4, s: .3 }); } }); if (ch) D.pool.parts.forEach((p) => { p.m.instanceMatrix.needsUpdate = true; }); } }

  /* ---- people ---- */
  function syncKeepers() { W.k.forEach((k, i) => { const old = keepG[i]; if (old && old.hat === k.hat) return; if (old) sc.remove(old.g); const g = new THREE.Group(), o = { g, hat: k.hat, x: k.x, z: k.z, y: L.at(k.x, k.z), dir: k.dir, ph: 0, sq: 0, p: {} }; for (const p of MODELS['keeper' + (k.hat % 4)]) { const m = new THREE.Mesh(p.g, p.n === 'glow' ? new THREE.MeshBasicMaterial({ color: C(S.COLORS[i]).lerp(C('#fff6d8'), .55) }) : p.n === 'cloak_t' ? new THREE.MeshLambertMaterial({ vertexColors: true, color: S.COLORS[i] }) : mat('plain')); m.position.set(...p.o); m.castShadow = p.n !== 'glow'; g.add(m); o.p[p.n] = m; } const gl = sprite(S.COLORS[i], 3.4); gl.position.set(.13, .5, .58); o.p.glow.add(gl); o.gl = gl; g.scale.setScalar(1.3); const tr = new THREE.Mesh(new THREE.RingGeometry(.72, .92, 28), new THREE.MeshBasicMaterial({ color: S.COLORS[i], transparent: true, opacity: .85, depthWrite: false })); tr.rotation.x = -Math.PI / 2; tr.position.y = .07; g.add(tr); o.ring = tr; sc.add(g); keepG[i] = o; }); }
  function drawKeepers(dt) {
    syncKeepers(); W.k.forEach((k, i) => { const o = keepG[i], f = i === me ? 1 - Math.exp(-dt * 26) : 1 - Math.exp(-dt * 11); const px = o.x, pz = o.z; if (Math.abs(k.x - o.x) + Math.abs(k.z - o.z) > 12) { o.x = k.x; o.z = k.z; } o.x += (k.x - o.x) * f; o.z += (k.z - o.z) * f; const v = Math.hypot(o.x - px, o.z - pz) / Math.max(dt, .001), p = S.inPond(W, o.x, o.z), onF = L.onFord(o.x, o.z); let gy = L.at(o.x, o.z); if (onF) { const fd = L.fords.reduce((b, q) => Math.hypot(q.x - o.x, q.z - o.z) < Math.hypot(b.x - o.x, b.z - o.z) ? q : b); gy = Math.max(gy, fd.y + .28); } if (p) gy = Math.max(gy, lerp(p.f.bed, p.f.y, p.lv) - .75); o.y += (gy - o.y) * (1 - Math.exp(-dt * 18));
      let da = k.dir - o.dir; da = Math.atan2(Math.sin(da), Math.cos(da)); o.dir += da * (1 - Math.exp(-dt * 12)); const mv = clamp(v / 6, 0, 1); o.ph += dt * 13 * mv; const bob = Math.abs(Math.sin(o.ph)) * .1 * mv, idle = Math.sin(U.t.value * 2 + i) * .012; o.sq = Math.max(0, o.sq - dt * 3.2);
      const st = k.stun > 0 ? Math.sin(U.t.value * 22) * .16 : 0, q = 1 + Math.sin(o.sq * Math.PI) * .22; o.g.position.set(o.x, o.y + bob, o.z); o.g.rotation.set(mv * .09, o.dir, st); o.g.scale.set(1.3 * (1 / Math.sqrt(q)), 1.3 * (q + idle), 1.3 * (1 / Math.sqrt(q)));
      if (o.p.l1) { o.p.l1.rotation.x = Math.sin(o.ph) * .9 * mv; o.p.l2.rotation.x = -Math.sin(o.ph) * .9 * mv; } const up = k.luring ? -.7 : 0; o.arm = lerp(o.arm || 0, up, 1 - Math.exp(-dt * 9)); for (const n of ['arm', 'glow']) o.p[n].rotation.x = o.arm + Math.sin(o.ph) * .1 * mv; o.gl.scale.setScalar(3 + U.night.value * 3.4 + (k.luring ? 2.4 + Math.sin(U.t.value * 12) * .5 : 0)); o.gl.material.opacity = .55 + U.night.value * .4; o.ring.position.y = .07 - bob / 1.3;
      if (mv > .5 && Math.random() < dt * 9) { const w = L.water(o.x, o.z) < 0 && !onF; spark(o.x, o.y + .15, o.z, w ? '#d8f6ff' : U.snow.value > .5 ? '#ffffff' : '#d9c79a', { vx: (Math.random() - .5) * 1.4, vz: (Math.random() - .5) * 1.4, vy: w ? 2.4 : .7, g: w ? 7 : 0, d: .5, s: w ? .2 : .3, drag: 2 }); }
    });
    const m = keepG[me]; if (m) { meGlow.position.set(m.x, m.y + 3, m.z); meGlow.intensity = 60 * U.night.value; meGlow.color.set('#ffc27a'); }
  }
  V.pop = (i) => { if (keepG[i]) keepG[i].sq = 1; };

  /* ---- animals ---- */
  const BIG = { rabbit: 1.75, deer: 1.3, beaver: 1.6, fox: 1.5, heron: 1.45, otter: 1.65, bear: 1.2, wolf: 1.35, stag: 1.25 };
  const RS = { rabbit: 1.5, deer: 2.4, beaver: 1.9, fox: 1.9, heron: 1.8, otter: 1.9, bear: 3.0, wolf: 2.4, stag: 3.2 };
  let ri = 0, ii = 0;
  const icon = (k, x, y, z, s, op) => { const t = iconTex[k], sp = icons[ii]; if (!t || !sp) return; ii++; sp.visible = true; if (sp.material.map !== t) { sp.material.map = t; sp.material.needsUpdate = true; } sp.material.opacity = op == null ? 1 : op; sp.position.set(x, y, z); const d = clamp(cam.position.distanceTo(sp.position) / 34, .7, 2.2); sp.scale.setScalar(s * d); }; V.icon = icon;
  const ringAt = (x, y, z, s, col, a) => { if (ri >= 240) return; const nx = L.at(x - .8, z) - L.at(x + .8, z), nz = L.at(x, z - .8) - L.at(x, z + .8); _q.setFromUnitVectors(_p.set(0, 1, 0), _s.set(nx, 1.6, nz).normalize()); rings.setMatrixAt(ri, _m.compose(_p.set(x, y + .09, z), _q, _s.set(s, 1, s))); rings.setColorAt(ri, _c.set(col).multiplyScalar(a == null ? 1 : a)); ri++; };
  function drawAnimals(dt) {
    for (const k of S.KK) pools[k].begin(); const seen = new Set(), t = U.t.value, f = 1 - Math.exp(-dt * 9);
    for (const a of W.an) {
      let o = sm.get(a.id); seen.add(a.id); if (!o) sm.set(a.id, o = { x: a.x, z: a.z, y: L.at(a.x, a.z), dir: a.dir, ph: Math.random() * 6, age: 0, fly: 0, joy: 0, hd: 0 }); o.k = a.k; o.age += dt; const px = o.x, pz = o.z; o.x += (a.x - o.x) * f; o.z += (a.z - o.z) * f; const v = Math.hypot(o.x - px, o.z - pz) / Math.max(dt, .001); let da = a.dir - o.dir; da = Math.atan2(Math.sin(da), Math.cos(da)); o.dir += da * (1 - Math.exp(-dt * 8));
      const K = S.KINDS[a.k], pd = S.inPond(W, o.x, o.z), inS = L.water(o.x, o.z) < 0; let gy = L.at(o.x, o.z), swim = 0; if (pd) { const wy = lerp(pd.f.bed, pd.f.y, pd.lv); if (wy > gy + .5 && a.k !== 'heron') { gy = wy - (a.k === 'bear' || a.k === 'deer' || a.k === 'wolf' ? .75 : .32); swim = 1; } else if (a.k === 'heron') gy = Math.max(gy, wy - .7); } else if (inS && (a.k === 'beaver' || a.k === 'otter')) { gy += .35; swim = 1; }
      const mv = clamp(v / (K.sp * .5), 0, 1.4); o.ph += dt * (a.k === 'rabbit' ? 9 : a.k === 'bear' ? 8 : 10) * (mv > .08 ? .5 + mv * .6 : 0); const m = clamp(mv * 2, 0, 1), far = Math.hypot(a.tx - a.x, a.tz - a.z);
      if (a.k === 'heron') o.fly = lerp(o.fly, mv > .15 && (far > 5 || a.ld >= 0) ? 1 : 0, 1 - Math.exp(-dt * 2.2)); o.y = lerp(o.y, gy, 1 - Math.exp(-dt * 12)); o.joy = Math.max(0, o.joy - dt * 1.6);
      const hop = a.k === 'rabbit' ? Math.max(0, Math.sin(o.ph)) * .42 * m : Math.abs(Math.sin(o.ph)) * .05 * m, joy = Math.abs(Math.sin(o.joy * 9)) * .7 * o.joy, s = BIG[a.k] * smooth(0, .5, o.age), y = o.y + (hop + joy) + o.fly * 3.6 + (a.k === 'heron' ? .0 : 0);
      const pitch = a.k === 'rabbit' ? -Math.cos(o.ph) * .22 * m : swim ? -.05 : 0, pool = pools[a.k]; _q.setFromEuler(_e.set(pitch + o.fly * .15, o.dir, a.sad ? Math.sin(t * 1.4 + a.id) * .03 : 0, 'YXZ')); _b.compose(_p.set(o.x, y, o.z), _q, _s.set(s, s, s));
      const graze = !a.sad && mv < .1 && !a.run ? smooth(.2, .6, Math.sin(t * .7 + a.id * 1.7)) : 0; o.hd = lerp(o.hd, a.sad ? .45 : graze * (a.k === 'deer' || a.k === 'stag' ? 1.25 : .5), f * .5);
      if (pool.n < pool.cap) { const n = pool.n++; for (const p of pool.parts) { let rx = 0, rz = 0, ry = 0; const L4 = { l1: 0, l2: Math.PI, l3: Math.PI, l4: 0 }[p.n]; if (L4 != null) { rx = a.k === 'rabbit' ? Math.cos(o.ph) * .8 * m * (p.n > 'l2' ? -1 : 1) : Math.sin(o.ph + L4) * .62 * m; if (a.k === 'heron') rx = o.fly * 1.35 + (1 - o.fly) * Math.sin(o.ph + (p.n === 'l1' ? 0 : Math.PI)) * .5 * m; if (swim) rx *= .4; } else if (p.n === 'head') { rx = o.hd + Math.sin(o.ph * 2) * .05 * m; ry = mv < .1 ? Math.sin(t * .9 + a.id) * .3 : 0; } else if (p.n === 'tail') ry = Math.sin(t * (o.joy ? 16 : 3) + a.id) * .28; else if (p.n[0] === 'w') { const sd = p.n === 'w1' ? -1 : 1; rz = sd * o.fly * (1.1 + Math.sin(t * 11) * .65); } _m.compose(_p.set(...p.o), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(p.n[0] === 'w' ? 1 + o.fly * 1.6 : 1, 1 + (p.n[0] === 'w' ? o.fly * .5 : 0), 1)); p.m.setMatrixAt(n, _m.premultiply(_b)); } }
      const h = a.st === 'home' || a.st === 'hunt' ? S.byId(W.homes, a.h) : null, col = a.ld >= 0 ? S.COLORS[a.ld] : h ? S.COLORS[h.k] : a.k === 'stag' ? '#e9f0ff' : '#ffffff', lit = a.ld >= 0 ? 1 : h ? (a.sad ? .55 : 1) : a.k === 'stag' ? 1 : .5; if (!(o.fly > .4)) ringAt(o.x, o.y + (swim ? .3 : 0), o.z, RS[a.k] * smooth(0, .5, o.age) * (a.k === 'stag' && !h ? 1.15 + Math.sin(t * 4) * .12 : 1), col, lit); o.top = y + s * (a.k === 'stag' ? 3.4 : a.k === 'deer' ? 2.3 : a.k === 'heron' ? 2 : a.k === 'bear' ? 2 : a.k === 'wolf' ? 1.75 : a.k === 'rabbit' ? 1.1 : 1.05);
      if (a.sad && h) { const w = a.sad === 1 ? (a.miss && a.miss[0]) : a.sad === 2 ? 'water' : 'cold'; if (w) icon('need_' + w, o.x, o.top + .7 + Math.sin(t * 2 + a.id) * .08, o.z, 1.5); } else if (a.st === 'hunt') icon('hunt', o.x, o.top + .8, o.z, 1.7); else if (a.k === 'stag' && !h && a.ld < 0) { icon('star', o.x, o.top + .8 + Math.sin(t * 3) * .15, o.z, 1.6); if (Math.random() < dt * 14) spark(o.x + (Math.random() - .5) * 2, o.y + Math.random() * 3, o.z + (Math.random() - .5) * 2, '#fff3b8', { vy: 1, d: .9, s: .2 }); }
      if (a.st === 'go' && !h) { const g = S.byId(W.homes, a.goal); if (g && g.k === me) icon('heart', o.x, o.top + .7, o.z, 1.1, .9); }
      if (a.run > 0 && Math.random() < dt * 10) spark(o.x, o.y + .2, o.z, '#d9c79a', { vy: 1, d: .5, s: .3, drag: 1 });
    }
    for (const [id] of sm) if (!seen.has(id)) sm.delete(id); for (const k of S.KK) pools[k].end();
  }
  V.joy = (x, z) => { let b = null, bd = 9; for (const o of sm.values()) { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; b = o; } } if (b) b.joy = 1; };
  V.posOf = (id) => sm.get(id); V.keeper = (i) => keepG[i];

  /* ---- things planted, lanterns, ponds ---- */
  const known = new Set();
  function drawWorks() {
    for (const k of S.WK) pools[k].begin(); const t = U.t.value;
    for (const w of W.works) { let o = sm.get('w' + w.id); if (!o) { sm.set('w' + w.id, o = { a: (w.id * 2.4) % 6.28, pop: 0, g: w.g, t0: t }); const r = S.WORKS[w.k].r + .6; clear((x, z) => (x - w.x) ** 2 + (z - w.z) ** 2 < r * r); } o.seen = t; if (w.g >= 1 && o.g < 1) o.pop = t; o.g = w.g; const g = w.g >= 1 ? 1 : .22 + .72 * w.g, p = o.pop && t - o.pop < .5 ? 1 + Math.sin((t - o.pop) * Math.PI * 2) * .2 * (1 - (t - o.pop) * 2) : 1, b = Math.min(1, (t - o.t0) * 5); put(pools[w.k], w.x, L.at(w.x, w.z) - .08, w.z, o.a, g * p * b, g * (2 - p) * b * (w.k === 'den' ? 1 : 1)); }
    for (const k of S.WK) pools[k].end();
  }
  function drawHomes(dt) {
    const t = U.t.value, seen = new Set(); W.homes.forEach((h, i) => { seen.add(h.id); let o = homesG.get(h.id); if (!o || o.lv !== h.lv) { const born = o ? o.born : t; if (o) sc.remove(o.g); const g = new THREE.Group(); o = { g, lv: h.lv, k: -1, born, r: o ? o.r : 0, up: t, gl: [] }; for (const p of MODELS['lantern' + h.lv]) { const m = new THREE.Mesh(p.g, p.n === 'glow' ? new THREE.MeshBasicMaterial() : p.n === 'flag_t' ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : mat('std')); m.position.set(...p.o); m.castShadow = p.n !== 'glow'; g.add(m); o[p.n] = m; } o.s = sprite('#fff', 6); o.s.position.y = 2.6 + h.lv * .55; g.add(o.s); g.position.set(h.x, L.at(h.x, h.z) - .06, h.z); sc.add(g); homesG.set(h.id, o); clear((x, z) => (x - h.x) ** 2 + (z - h.z) ** 2 < 9); }
      if (o.k !== h.k) { o.k = h.k; o.flag_t.material.color.set(S.COLORS[h.k]); o.glow.material.color.set(S.COLORS[h.k]).lerp(C('#fff4d0'), .62); o.s.material.color.set(S.COLORS[h.k]); } o.r = lerp(o.r, S.HOME_R[h.lv], 1 - Math.exp(-dt * 3)); const gs = smooth(0, .45, t - o.up), pop = 1 + Math.sin(gs * Math.PI) * .18; o.g.scale.set(pop * 1.25, (o.lv > 1 && t - o.born > 1 ? 1 : gs) * 1.25 * (2 - pop), pop * 1.25); o.s.scale.setScalar((5 + h.lv * 1.5) * (.65 + U.night.value * .9) * (1 + Math.sin(t * 5 + i) * .04)); o.s.material.opacity = .45 + U.night.value * .5; U.homes.value[i] && U.homes.value[i].set(h.x, h.z, o.r, h.k); if (h.take > 0) icon('claim', h.x, L.at(h.x, h.z) + 6.4, h.z, 1.8); });
    for (let i = W.homes.length; i < 28; i++) U.homes.value[i].set(0, 0, 0, 0); for (const [id, o] of homesG) if (!seen.has(id)) { sc.remove(o.g); homesG.delete(id); }
  }
  function pondMesh(p) {
    const N = L.N, f = p.f, set = new Set(f.cells); for (let k = 0; k < 2; k++) for (const c of [...set]) for (const n of [c - 1, c + 1, c - N, c + N]) set.add(n); const v = new Map(), pos = [], dep = [], idx = []; const vi = (c) => { if (!v.has(c)) { let x = (c % N) * L.CELL, z = ((c / N) | 0) * L.CELL; const al = (x - f.x) * f.fx + (z - f.z) * f.fz; if (al > .4) { x -= f.fx * (al - .4); z -= f.fz * (al - .4); } v.set(c, pos.length / 3); pos.push(x, 0, z); dep.push(f.y - L.at(x, z)); } return v.get(c); };
    for (const c of set) if (set.has(c + 1) && set.has(c + N) && set.has(c + N + 1)) { const a = vi(c), b = vi(c + 1), d = vi(c + N), e = vi(c + N + 1); idx.push(a, d, b, b, d, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(dep, 1)); g.setAttribute('edge', new THREE.Float32BufferAttribute(new Array(dep.length).fill(0), 1)); g.setIndex(idx); const m = new THREE.Mesh(g, waterMat()); m.renderOrder = 1; m.base = dep; sc.add(m);
    const r = T.rng(p.id), sh = []; for (const c of f.cells) { const d = f.y - L.h[c], x = (c % N) * L.CELL, z = ((c / N) | 0) * L.CELL; if (d < .45 && r() < .22) sh.push([x + r() - .5, z + r() - .5, r() * 6, .8 + r() * .5]); } const dead = []; L.trees.forEach((q) => { if (f.cells.includes(Math.round(q.z / L.CELL) * N + Math.round(q.x / L.CELL))) dead.push([q.x, q.z, q.a, q.s]); });
    const deep = f.cells.filter((c) => f.y - L.h[c] > .7), lc = deep[(r() * deep.length) | 0]; return { m, sh, dead, lodge: lc != null ? [(lc % N) * L.CELL, ((lc / N) | 0) * L.CELL] : null, done: 0 };
  }
  function drawPonds() {
    const seen = new Set(), D = pools.damlog, lo = pools.lodge, rd = pools.reed2, de = pools.dead; D.begin(); lo.begin(); rd.begin(); de.begin();
    for (const p of W.ponds) { seen.add(p.id); let o = ponds.get(p.id); if (!o) { ponds.set(p.id, o = pondMesh(p)); } const f = p.f, y = lerp(f.bed - .1, f.y, p.lv); o.m.position.y = y; o.m.visible = p.lv > .08; const da = o.m.geometry.attributes.dep; if (Math.abs((o.last || 0) - p.lv) > .02) { o.last = p.lv; for (let i = 0; i < da.count; i++) da.array[i] = o.m.base[i] - (f.y - y); da.needsUpdate = true; }
      if (p.lv > .55 && !o.done) { o.done = 1; clear((x, z, n) => n !== 'reed' && p.set.has(Math.round(z / L.CELL) * L.N + Math.round(x / L.CELL))); }
      const n = Math.max(2, Math.ceil((f.hi - f.lo) / 1.15)), a = Math.atan2(f.fx, f.fz); for (let i = 0; i < n; i++) { const s = lerp(f.lo, f.hi, (i + .5) / n), x = f.x - f.fz * s, z = f.z + f.fx * s, gy = Math.min(L.at(x, z), f.y), H = f.y + .3 - gy; if (H < .15) continue; put(D, x + f.fx * .35, gy - .15, z + f.fz * .35, a + ((i * 7) % 3 - 1) * .12, 1, Math.max(.12, (H + .15) / 1.85 * clamp(p.lv * 1.5, .1, 1)), 1); }
      if (p.lv > .6) { if (o.lodge) put(lo, o.lodge[0], f.y - .35, o.lodge[1], p.id, 1.1, 1.1); const g = smooth(.6, 1, p.lv); for (const q of o.sh) put(rd, q[0], L.at(q[0], q[1]) - .05, q[1], q[2], q[3] * g, q[3] * g); for (const q of o.dead) put(de, q[0], L.at(q[0], q[1]), q[1], q[2], q[3], q[3]); } }
    for (const [id, o] of ponds) if (!seen.has(id)) { sc.remove(o.m); o.m.geometry.dispose(); ponds.delete(id); } D.end(); lo.end(); rd.end(); de.end();
  }
  function drawMotes() { const p = pools.mote, t = U.t.value; p.begin(); W.motes.forEach((m, i) => { if (m.on) { const s = 1.35 + Math.sin(t * 2.4 + i) * .08; put(p, m.x, L.at(m.x, m.z) - .02, m.z, i, s, s); if (Math.random() < .012) spark(m.x, L.at(m.x, m.z) + 1, m.z, '#ffeeb0', { vy: .8, vx: (Math.random() - .5), d: 1.6, s: .14 }); } }); p.end(); W.shr.forEach((s, i) => { const f = W.k[me] && W.k[me].found & (1 << i), g = shr[i]; g.gl.material.opacity = f ? .18 : .6 + Math.sin(t * 2) * .2; g.gl.scale.setScalar(f ? 5 : 8); if (!f) icon('stone', s.x, L.at(s.x, s.z) + 4.4 + Math.sin(t * 1.6) * .15, s.z, 1.5); }); }

  /* ---- the thread of light while an animal is being called ---- */
  function tether(i, x0, y0, z0, x1, y1, z1, col, pr) { let o = tethers[i]; if (!o) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(66), 3)); o = tethers[i] = { l: new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true, depthTest: false })), dots: [] }; for (let k = 0; k < 9; k++) { const s = sprite('#fff', .7); s.material.depthTest = false; sc.add(s); o.dots.push(s); } sc.add(o.l); } o.on = 1; o.l.visible = true; o.l.material.color.set(col); const a = o.l.geometry.attributes.position; const at = (u, v) => v.set(lerp(x0, x1, u), lerp(y0, y1, u) + Math.sin(u * Math.PI) * (.9 + Math.sin(U.t.value * 7 + u * 9) * .16), lerp(z0, z1, u)); for (let k = 0; k < 22; k++) { at(k / 21, _p); a.setXYZ(k, _p.x, _p.y, _p.z); } a.needsUpdate = true; o.l.geometry.computeBoundingSphere(); o.dots.forEach((s, k) => { s.visible = true; s.material.color.set(col); at(1 - ((k / 9 + U.t.value * .9) % 1), s.position); s.scale.setScalar(.45 + pr * .9); }); }
  function drawTethers() { tethers.forEach((o) => { if (o) o.on = 0; }); W.k.forEach((k, i) => { const g = keepG[i]; if (!k.luring) return; const a = sm.get(k.luring); if (!a) return; const lx = g.x + Math.sin(g.dir) * .8, lz = g.z + Math.cos(g.dir) * .8; tether(i, lx, g.y + 2.6, lz, a.x, a.top - .5, a.z, S.COLORS[i], k.lureP); icon('ring' + clamp(Math.round(k.lureP * 16), 0, 16), a.x, a.top + .9, a.z, 2); }); let n = 4; if (V.pulls) for (const p of V.pulls) { const a = sm.get(p.id); if (a && n < 12) tether(n++, p.x, L.at(p.x, p.z) + 1, p.z, a.x, a.top, a.z, '#ffffff', 0); } tethers.forEach((o) => { if (o && !o.on) { o.l.visible = false; o.dots.forEach((s) => { s.visible = false; }); } }); }

  /* ---- what you are about to plant ---- */
  V.ghost = (o) => { V.pulls = o ? o.pulls : null; if (!o) { if (ghost) ghost.g.visible = false; U.sel.value.z = 0; if (V.pl) V.pl.visible = false; return; }
    if (!ghost || ghost.k !== o.k) { if (ghost) sc.remove(ghost.g); const g = new THREE.Group(); for (const p of MODELS[o.k === 'home' ? 'lantern1' : o.k]) { const m = new THREE.Mesh(p.g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .72, depthWrite: true, emissive: '#ffffff', emissiveIntensity: .12 })); m.position.set(...p.o); g.add(m); } sc.add(g); ghost = { g, k: o.k }; }
    ghost.g.visible = true; ghost.g.position.set(o.x, L.at(o.x, o.z), o.z); ghost.g.scale.setScalar((o.k === 'home' ? 1.25 : 1) * (1 + Math.sin(U.t.value * 5) * .02)); ghost.g.children.forEach((m) => m.material.color.set(o.ok ? '#ffffff' : '#ff5b5b')); U.sel.value.set(o.x, o.z, o.k === 'home' ? S.HOME_R[1] : S.WORKS[o.k].r, o.ok ? 1 : 0);
    if (o.pond && V.plf !== o.pond) { if (V.pl) sc.remove(V.pl); V.plf = o.pond; const p = pondMesh({ f: o.pond, id: 1 }).m; p.position.y = o.pond.y + .02; p.material.uniforms.op.value = .55; p.renderOrder = 3; V.pl = p; } if (V.pl) V.pl.visible = !!o.pond; };
  V.wave = (x, z, r, col) => { const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, side: THREE.DoubleSide, depthTest: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, L.at(x, z) + .5, z); sc.add(m); waves.push({ m, r, t: 0 }); };

  /* ---- light: morning, noon, dusk, night; spring to winter ---- */
  const DAYK = [[0, '#ffc9a0', 1.7, '#cfe0ff', 1.15, '#f7d3b8', .5, .12], [8, '#fff1d6', 2.5, '#dff0ff', 1.5, '#c5e6f0', 1.15, 0], [30, '#fff6e2', 2.7, '#e4f3ff', 1.55, '#bfe4f2', 1.2, 0], [45, '#ffcf8a', 2.5, '#ffe3c4', 1.3, '#f6d29c', .7, 0], [52, '#ff9a5c', 1.7, '#c7a8d6', 1.05, '#d98f86', .34, .45], [56, '#8ea2ff', .8, '#6c7fc4', .95, '#3e4a80', .8, 1], [60, '#ffc9a0', 1.7, '#cfe0ff', 1.15, '#f7d3b8', .5, .12]];
  const a1 = new THREE.Color(), a2 = new THREE.Color(); let lightT = 8;
  function light(dt) {
    const s = W.over ? 0 : S.season(W), T0 = W.dayT || 0; if (V.title) lightT = 41 + Math.sin(U.t.value * .1) * 3; else { let d = T0 - lightT; if (Math.abs(d) > 30) lightT = T0; else lightT += d * (1 - Math.exp(-dt * 3)); }
    let i = 0; while (i < DAYK.length - 2 && lightT >= DAYK[i + 1][0]) i++; const A = DAYK[i], B = DAYK[i + 1], u = smooth(0, 1, clamp((lightT - A[0]) / (B[0] - A[0]), 0, 1)); const mx = (k) => a1.set(A[k]).lerp(a2.set(B[k]), u);
    sun.color.copy(mx(1)); sun.intensity = lerp(A[2], B[2], u); V.sunU.value.copy(sun.color).multiplyScalar(.45 + sun.intensity * .22); hemi.color.copy(mx(3)); hemi.intensity = lerp(A[4], B[4], u); hemi.groundColor.set(s === 3 ? '#8fa0b8' : s === 2 ? '#9a7a45' : '#7d944f').multiplyScalar(lerp(1, .55, U.night.value)); const sk = mx(5); if (s === 3) sk.lerp(a2.set('#dfe8f2'), .35 * (1 - U.night.value)); if (s === 1) sk.lerp(a2.set('#ffe9b8'), .2 * (1 - U.night.value)); sc.fog.color.copy(sk); sc.background.copy(sk); V.skirt.material.color.copy(sk).multiplyScalar(.97); const el = lerp(A[6], B[6], u); U.night.value = lerp(A[7], B[7], u);
    const az = lerp(-1.1, 1.1, lightT / 60), f = U.focus.value; sun.position.set(f.x + Math.sin(az) * 70 * Math.cos(el * .8), f.y + 25 + 62 * Math.sin(clamp(el, .42, 1.2)), f.z + 46); sun.target.position.copy(f); const g = (U.night.value > .5) ? 1 : 1; const e = 1 - Math.exp(-dt * .6); U.snow.value += ((s === 3 ? 1 : 0) - U.snow.value) * e * g; U.autumn.value += ((s === 2 ? 1 : s === 3 ? .75 : 0) - U.autumn.value) * e; U.dry.value += ((s === 1 ? 1 : 0) - U.dry.value) * e;
  }
  const WCOL = [['#ffd3e4', '#ffffff'], ['#fff2b8', '#ffe08a'], ['#e8822e', '#c9452a', '#f0b23c'], ['#ffffff', '#eef5ff']];
  function weather() { const s = S.season(W), t = U.t.value, f = U.focus.value, nt = U.night.value, n = [90, 40, 150, 420][s]; for (let i = 0; i < WN; i++) { const r = wx.r[i], fire = nt > .3 && s < 2 && i < 70; if (i >= n && !fire) { wx.s[i] = 0; continue; } const w = 64, sp = fire ? .15 : [.9, .2, 1.4, 2.6][s]; const x = ((r[0] * w + t * (s === 3 ? 1.6 : 1.1) * (.5 + r[3])) % w) - w / 2, y = fire ? 1 + r[1] * 3 + Math.sin(t * 1.3 + i) * .5 : 14 - ((r[1] * 15 + t * sp * (.6 + r[3] * .7)) % 15), z = ((r[2] * w + Math.sin(t * .7 + i) * 1.2) % w) - w / 2, gx = f.x + x, gz = f.z + z; wx.p[i * 3] = gx + Math.sin(t * 1.4 + i) * .7; wx.p[i * 3 + 1] = L.at(clamp(gx, 0, 224), clamp(gz, 0, 224)) + y; wx.p[i * 3 + 2] = gz; const cc = fire ? '#e9ff8a' : WCOL[s][i % WCOL[s].length]; _c.set(cc); wx.c[i * 3] = _c.r; wx.c[i * 3 + 1] = _c.g; wx.c[i * 3 + 2] = _c.b; wx.s[i] = fire ? .2 * (0.5 + .5 * Math.sin(t * 3 + i * 2)) * nt : s === 1 ? .08 : s === 3 ? .13 : .16; } wg.attributes.position.needsUpdate = wg.attributes.color.needsUpdate = wg.attributes.size.needsUpdate = true; }

  /* ---- camera and frame ---- */
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  V.pick = (cx, cy) => { const r = R.domElement.getBoundingClientRect(); nd.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); ray.setFromCamera(nd, cam); const o = ray.ray.origin, d = ray.ray.direction; let t = 4, pt = 4; for (let i = 0; i < 260; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < L.at(clamp(x, 0, 224), clamp(z, 0, 224))) { let a = pt, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (o.y + d.y * m < L.at(clamp(o.x + d.x * m, 0, 224), clamp(o.z + d.z * m, 0, 224))) b = m; else a = m; } return { x: o.x + d.x * b, z: o.z + d.z * b }; } pt = t; t += .6 + t * .006; if (t > 330) break; } return null; };
  V.project = (x, y, z) => { _p.set(x, y, z).project(cam); const e = R.domElement; return { x: (_p.x + 1) / 2 * e.clientWidth, y: (1 - _p.y) / 2 * e.clientHeight, ok: _p.z < 1 }; };
  V.resize = () => { const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, V.q > 1 ? 2 : V.q > 0 ? 1.5 : 1)); R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); pMat.uniforms.k.value = R.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)); };
  V.quality = (q) => { const was = V.q; V.q = q; R.shadowMap.enabled = q > 0; if (sc) { sun.castShadow = q > 0; sizeShadow(); sc.traverse((o) => { if (o.material && was !== q) o.material.needsUpdate = true; }); } V.resize(); };
  V.setMe = (i) => { me = i; };
  V.build = build; V.L = () => L;
  V.frame = (dt, focus) => {
    U.t.value += dt; ri = 0; ii = 0; const e = 1 - Math.exp(-dt * 7); V.dist += (V.tDist - V.dist) * e; let dy = V.tYaw - V.yaw; V.yaw += dy * e;
    drawKeepers(dt); const k = keepG[me]; if (V.title) { const a = U.t.value * .035; V.look.set(112 + Math.cos(a) * 18, L.at(112, 112) + 3, 112 + Math.sin(a) * 18); cam.position.set(V.look.x + Math.sin(a) * 62, V.look.y + 34, V.look.z + Math.cos(a) * 62); } else { const fx = focus ? focus.x : k.x, fz = focus ? focus.z : k.z, fy = focus ? L.at(fx, fz) : k.y; const g = 1 - Math.exp(-dt * (focus ? 3 : 9)); V.look.x += (fx - V.look.x) * g; V.look.z += (fz - V.look.z) * g; V.look.y += (fy + 1.4 - V.look.y) * (1 - Math.exp(-dt * 5)); const pt = V.pitch + smooth(30, 74, V.dist) * .22, c = Math.cos(pt) * V.dist; cam.position.set(V.look.x + Math.sin(V.yaw) * c, V.look.y + Math.sin(pt) * V.dist, V.look.z + Math.cos(V.yaw) * c); }
    const gy = L.at(clamp(cam.position.x, 0, 224), clamp(cam.position.z, 0, 224)) + 3; if (cam.position.y < gy) cam.position.y = gy; if (V.shake > 0) { V.shake = Math.max(0, V.shake - dt * 2.4); const s = V.shake * V.shake * .55; cam.position.x += (Math.random() - .5) * s; cam.position.y += (Math.random() - .5) * s; } cam.lookAt(V.look); cam.updateMatrixWorld(); U.focus.value.copy(V.look);
    const D = V.dist; sc.fog.near = V.title ? 60 : D + 34; sc.fog.far = V.title ? 230 : D + 165; light(dt); drawAnimals(dt); drawWorks(); drawHomes(dt); drawPonds(); drawMotes(); drawTethers(); if (V.onIcons) V.onIcons(icon);
    for (let i = ii; i < icons.length; i++) icons[i].visible = false; rings.count = ri; rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true; for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt * 2.2; w.m.scale.setScalar(.5 + w.r * (1 - (1 - w.t) ** 2)); w.m.material.opacity = 1 - w.t; if (w.t >= 1) { sc.remove(w.m); waves.splice(i, 1); } }
    const lim = V.q > 1 ? 110 : V.q > 0 ? 84 : 55; for (const t of tufts) { const on = (t.x - V.look.x) ** 2 + (t.z - V.look.z) ** 2 < lim * lim; t.pool.parts[0].m.visible = on; } weather(); stepParticles(dt); R.render(sc, cam);
  };
  /* small pictures of the models, for buttons and the field guide */
  V.portraits = (list, size) => { const s2 = new THREE.Scene(), out = {}; s2.add(new THREE.HemisphereLight('#ffffff', '#b8a88a', 2.1)); const d = new THREE.DirectionalLight('#fff2d8', 2.6); d.position.set(3, 5, 4); s2.add(d); const c2 = new THREE.PerspectiveCamera(28, 1, .1, 60), old = R.getPixelRatio(), W2 = R.domElement.width, H2 = R.domElement.height, sh = R.shadowMap.enabled; R.shadowMap.enabled = false; const rt = document.createElement('canvas'); R.setPixelRatio(1); R.setSize(size, size, false); R.setClearColor(0, 0);
    for (const n of list) { const g = new THREE.Group(); for (const p of MODELS[n]) { const m = new THREE.Mesh(p.g, p.n === 'glow' ? new THREE.MeshBasicMaterial({ color: '#ffe9a8' }) : p.n === 'cloak_t' || p.n === 'flag_t' ? new THREE.MeshLambertMaterial({ vertexColors: true, color: S.COLORS[0] }) : new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(...p.o); g.add(m); } const bx = new THREE.Box3().setFromObject(g), ce = bx.getCenter(new V3()), sz = bx.getSize(new V3()).length(); s2.add(g); const an = ANIMALS.has(n); c2.position.set(ce.x + sz * (an ? 1.35 : .5), ce.y + sz * (an ? .55 : .9), ce.z + sz * (an ? 1.6 : 1.9)); c2.lookAt(ce); R.render(s2, c2); const cv2 = document.createElement('canvas'); cv2.width = cv2.height = size; cv2.getContext('2d').drawImage(R.domElement, 0, 0); out[n] = cv2; s2.remove(g); }
    R.setPixelRatio(old); R.shadowMap.enabled = sh; V.resize(); return out; };
  V.sprites = { glowTex }; V.info = () => R.info.render; build(W0); V.resize(); return V;
}
