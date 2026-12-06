/* techniques/shaders.html — a low-poly island scene (three.js) with a custom water shader and toon fire shader,
   plus two standalone 2D shaders. Called from the page's inline module: LAB.shadersPage({ THREE, OrbitControls }). */
(function () {
  'use strict';
  const NOISE = `
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }`;
  const WATER_VS = `
    uniform float uTime, uAmp; varying vec3 vWorld; varying float vWave;
    void main(){
      vec3 p = position;
      float w = sin(p.x * 0.6 + uTime * 1.2) * 0.5 + sin(p.z * 0.8 - uTime * 0.9) * 0.35 + sin((p.x + p.z) * 1.7 + uTime * 2.1) * 0.15;
      p.y += w * uAmp; vWave = w;
      vec4 wp = modelMatrix * vec4(p, 1.0); vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`;
  const WATER_FS = `
    uniform float uTime, uHalf; uniform sampler2D uHeight; uniform vec3 uDeep, uShallow, uFoam, uSky;
    varying vec3 vWorld; varying float vWave;
    ${NOISE}
    void main(){
      vec2 uv = vWorld.xz / (uHalf * 2.0) + 0.5;
      float h = -2.0;
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) h = texture2D(uHeight, uv).r * 4.0 - 2.0;
      float depth = clamp(-h, 0.0, 1.6) / 1.6;
      vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 0.9, depth));
      col *= 0.94 + 0.12 * step(0.55, vWave * 0.5 + 0.5);                       // toon wave bands
      float shore = 1.0 - smoothstep(0.0, 0.45, -h);
      float bands = step(0.55, fract(-h * 5.0 - uTime * 0.5 + noise(vWorld.xz * 1.3) * 0.6));
      float foam = max(step(0.86, shore), shore * bands * 0.85);
      float sparkle = step(1.18, noise(vWorld.xz * 2.4 + vec2(uTime * 0.6, uTime * 0.35)) * noise(vWorld.xz * 3.1 - uTime * 0.5) * 1.6);
      vec3 V = normalize(cameraPosition - vWorld);
      col = mix(col, uSky, pow(1.0 - max(V.y, 0.0), 4.0) * 0.6);
      col = mix(col, uFoam, foam);
      col += sparkle * 0.55 * (1.0 - depth * 0.3);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`;
  const FIRE_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const FIRE_FS = `
    uniform float uTime, uTurb; uniform vec3 uC1, uC2, uC3; varying vec2 vUv;
    ${NOISE}
    void main(){
      vec2 uv = vUv;
      float n = fbm(vec2(uv.x * 3.0, uv.y * 2.2 - uTime * 2.4));
      float d = abs(uv.x - 0.5) * 2.0;
      float flame = (1.0 - uv.y) * (1.0 - d * d) * 1.7 - n * uTurb - uv.y * 0.25 + 0.15;
      if (flame < 0.22) discard;
      vec3 col = flame > 0.85 ? uC1 : flame > 0.5 ? uC2 : uC3;                    // three toon steps
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`;
  const SKY_FS = `uniform vec3 uTop, uBottom; varying vec3 vDir; void main(){ float k = smoothstep(-0.05, 0.6, normalize(vDir).y); gl_FragColor = vec4(mix(uBottom, uTop, k), 1.0);
      #include <colorspace_fragment>
    }`;
  const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const CAUSTIC_FS = `
    uniform float uTime, uScale; uniform vec2 uRes; varying vec2 vUv;
    vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
    void main(){
      vec2 p = vUv * vec2(uRes.x / uRes.y, 1.0) * uScale;
      vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y)), o = h2(i + g); o = 0.5 + 0.45 * sin(uTime * 0.9 + 6.2831 * o);
        float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      float e = d2 - d1;
      vec3 deep = vec3(0.10, 0.42, 0.78), mid = vec3(0.16, 0.62, 0.92), lite = vec3(0.62, 0.92, 1.0);
      vec3 col = e < 0.06 ? lite : e < 0.16 ? mid : deep;                           // toon caustic bands
      float shore = smoothstep(0.25, 0.0, vUv.y + sin(vUv.x * 14.0 + uTime) * 0.025);
      col = mix(col, vec3(0.93, 0.82, 0.56), step(0.6, shore));
      col = mix(col, vec3(1.0), step(0.25, shore) * (1.0 - step(0.6, shore)));
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`;

  LAB.shadersPage = function ({ THREE, OrbitControls }) {
    const LP = LAB.makeLowpoly(THREE), C = LAB.col;
    const $ = (id) => document.getElementById(id);
    const v3 = (h) => new THREE.Color(h);

    /* ---------------- island scene ---------------- */
    const host = $('island'), renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(renderer.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 2, 0.1, 400);
    cam.position.set(13, 9, 15);
    const controls = new OrbitControls(cam, renderer.domElement);
    Object.assign(controls, { enableDamping: true, autoRotate: true, autoRotateSpeed: 0.6, maxPolarAngle: 1.42, minDistance: 8, maxDistance: 40 });
    controls.target.set(0, 0.8, 0);
    const hemi = new THREE.HemisphereLight('#ffffff', '#7a6aa0', 1.4); scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1d6', 2.6); sun.position.set(12, 16, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; scene.add(sun);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: { uTop: { value: v3('#62b6ff') }, uBottom: { value: v3('#dff3ff') } } }));
    scene.add(sky);
    scene.fog = new THREE.Fog('#dff3ff', 40, 150);

    // island height field (also baked into a texture the water shader reads for depth & foam)
    const R = 6.2, HALF = 9, fb = LAB.bg.fbm(77, 8, 4);
    const heightAt = (x, z) => { const r = Math.hypot(x, z) / R; return 2.0 * (1 - Math.pow(Math.min(r, 1.6), 2.1)) + (fb((x + 20) * 0.35, (z + 20) * 0.35) - 0.5) * 1.6 - 0.35 + Math.max(0, 1 - Math.hypot(x - 1.5, z + 1) / 2.2) * 1.3; };
    const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, 60, 60); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), rr = LAB.rng(5);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), z = pos.getZ(i);
      if (Math.abs(x) < HALF - 0.01 && Math.abs(z) < HALF - 0.01) { x += (LAB.rng(LAB.hash(Math.round(x * 50), Math.round(z * 50)))() - 0.5) * 0.25; z += (LAB.rng(LAB.hash(Math.round(z * 50), Math.round(x * 50)))() - 0.5) * 0.25; }
      const h = Math.max(-1.6, heightAt(x, z)); pos.setXYZ(i, x, h, z);
      const c = new THREE.Color(h < 0.22 ? '#ecd08f' : h < 1.95 ? C.shift(h < 0.7 ? '#7fcf5a' : '#5fb84f', (rr() - 0.5) * 0.08) : h < 2.6 ? '#9a98a8' : '#f4f1ec');
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    const island = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
    island.receiveShadow = true; island.castShadow = true; scene.add(island);
    const HT = 128, hd = new Uint8Array(HT * HT * 4);
    for (let j = 0; j < HT; j++) for (let i = 0; i < HT; i++) { const x = (i / (HT - 1) - 0.5) * HALF * 2, z = (j / (HT - 1) - 0.5) * HALF * 2, v = Math.round(Math.max(0, Math.min(1, (heightAt(x, z) + 2) / 4)) * 255); hd.set([v, v, v, 255], (j * HT + i) * 4); }
    const htex = new THREE.DataTexture(hd, HT, HT, THREE.RGBAFormat); htex.magFilter = htex.minFilter = THREE.LinearFilter; htex.needsUpdate = true;

    // water
    const wgeo = new THREE.PlaneGeometry(140, 140, 160, 160); wgeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(wgeo, new THREE.ShaderMaterial({ vertexShader: WATER_VS, fragmentShader: WATER_FS, fog: false,
      uniforms: { uTime: { value: 0 }, uAmp: { value: 0.12 }, uHalf: { value: HALF }, uHeight: { value: htex }, uDeep: { value: v3('#1f6fd1') }, uShallow: { value: v3('#38d1d6') }, uFoam: { value: v3('#ffffff') }, uSky: { value: v3('#bfe6ff') } } }));
    scene.add(water);

    // props from the low-poly builders, placed on the height field
    const place = (o, x, z, s = 1, ry = 0) => { o.g.position.set(x, heightAt(x, z) - 0.05, z); o.g.scale.setScalar(s); o.g.rotation.y = ry; o.g.traverse((m) => { if (m.isMesh) { m.castShadow = !m.userData.add; m.receiveShadow = true; } }); scene.add(o.g); return o; };
    const updaters = [], rp = LAB.rng(31);
    const spots = []; for (let k = 0; k < 400; k++) { const a = rp.f(0, Math.PI * 2), r = rp.f(0, R * 1.05), x = Math.cos(a) * r, z = Math.sin(a) * r; spots.push([x, z, heightAt(x, z)]); }
    const far = (x, z, list, d) => list.every(([a, b]) => Math.hypot(a - x, b - z) > d);
    const used = [[1.5, -1], [3.2, 0.4]];
    updaters.push(place(LP.build('house', Object.assign(LP.variant('house', 2), { floors: 1, roofType: 'gable', chimney: true, roof: 'red', wall: 'cream' })), 1.5, -1, 0.9, -0.6));
    let fireAt = [3.2, 0.4];
    let n = 0; for (const [x, z, h] of spots) { if (n >= 9) break; if (h > 0.6 && h < 1.4 && far(x, z, used, 1.4)) { updaters.push(place(LP.build('tree', Object.assign(LP.variant('tree', n), { type: n % 3 ? 'round' : 'pine' })), x, z, rp.f(0.7, 1), rp.f(0, 6))); used.push([x, z]); n++; } }
    n = 0; for (const [x, z, h] of spots) { if (n >= 4) break; if (h > 0.05 && h < 0.3 && far(x, z, used, 1.6)) { updaters.push(place(LP.build('tree', Object.assign(LP.variant('tree', 20 + n), { type: 'palm', leaves: 'leaf' })), x, z, 0.85, rp.f(0, 6))); used.push([x, z]); n++; } }
    n = 0; for (const [x, z, h] of spots) { if (n >= 5) break; if (h > 0.1 && far(x, z, used, 1.2)) { updaters.push(place(LP.build('rock', Object.assign(LP.variant('rock', n), { kind: n === 0 ? 'crystal' : n % 2 ? 'boulder' : 'pile' })), x, z, rp.f(0.5, 0.8), rp.f(0, 6))); used.push([x, z]); n++; } }
    const critters = []; for (let k = 0; k < 3; k++) { const o = place(LP.build('critter', LP.variant('critter', k + 1)), 0, 0, 0.42); critters.push({ o, a: k * 2.1, r: 2.2 + k * 0.5, s: 0.25 + k * 0.08 }); updaters.push(o); }
    // campfire: logs + toon fire billboard + flickering point light
    const fire = new THREE.Group(); fire.position.set(fireAt[0], heightAt(...fireAt), fireAt[1]); scene.add(fire);
    for (const r of [0.5, -0.5]) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 6), new THREE.MeshStandardMaterial({ color: '#8a5a3a', flatShading: true })); log.rotation.set(Math.PI / 2, 0, 0); log.rotation.z = r + Math.PI / 2; log.position.y = 0.07; log.castShadow = true; fire.add(log); }
    for (let k = 0; k < 7; k++) { const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: '#9a98a8', flatShading: true })); st.position.set(Math.cos(k / 7 * 6.28) * 0.42, 0.04, Math.sin(k / 7 * 6.28) * 0.42); fire.add(st); }
    const fireMat = new THREE.ShaderMaterial({ vertexShader: FIRE_VS, fragmentShader: FIRE_FS, transparent: true, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uTurb: { value: 0.95 }, uC1: { value: v3('#fff3b0') }, uC2: { value: v3('#ffc53a') }, uC3: { value: v3('#ff5a2a') } } });
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.1), fireMat); flame.position.y = 0.6; fire.add(flame);
    const fireLight = new THREE.PointLight('#ff9a4a', 4, 7, 1.6); fireLight.position.y = 0.8; fire.add(fireLight);

    const TIMES = {
      Day: { sky: ['#62b6ff', '#dff3ff'], fog: '#dff3ff', sun: ['#fff1d6', 2.6, [12, 16, 6]], hemi: ['#ffffff', '#7a6aa0', 1.4], water: ['#1f6fd1', '#38d1d6', '#bfe6ff'], fire: 2 },
      Sunset: { sky: ['#5a4aa8', '#ffb07a'], fog: '#f6a37c', sun: ['#ffb36b', 2.2, [16, 4, -4]], hemi: ['#ffd2b0', '#5a3a7a', 1.0], water: ['#2c4fa8', '#e0809a', '#ffc49a'], fire: 5 },
      Night: { sky: ['#070a24', '#1d2458'], fog: '#141a44', sun: ['#9fb2ff', 0.6, [-10, 14, -8]], hemi: ['#7080c0', '#120c2a', 0.45], water: ['#0a1c4a', '#1d5a8a', '#2a3a7a'], fire: 14 },
    };
    function setTime(k) {
      const T = TIMES[k];
      sky.material.uniforms.uTop.value.set(T.sky[0]); sky.material.uniforms.uBottom.value.set(T.sky[1]); scene.fog.color.set(T.fog);
      sun.color.set(T.sun[0]); sun.intensity = T.sun[1]; sun.position.set(...T.sun[2]);
      hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2];
      const u = water.material.uniforms; u.uDeep.value.set(T.water[0]); u.uShallow.value.set(T.water[1]); u.uSky.value.set(T.water[2]);
      fireLight.userData.base = T.fire;
      $('times').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.textContent === k));
    }
    for (const k of Object.keys(TIMES)) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = k; b.onclick = () => setTime(k); $('times').append(b); }
    setTime('Day');
    $('waveAmp').oninput = (e) => (water.material.uniforms.uAmp.value = +e.target.value);
    $('fireTurb').oninput = (e) => (fireMat.uniforms.uTurb.value = +e.target.value);

    let vis = true; new IntersectionObserver((es) => (vis = es[0].isIntersecting)).observe(host);
    function size() { const w = host.clientWidth, h = Math.max(320, Math.min(560, w * 0.52)); renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    window.addEventListener('resize', size); size();
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      if (!vis) return;
      const t = clock.getElapsedTime();
      water.material.uniforms.uTime.value = t; fireMat.uniforms.uTime.value = t;
      fireLight.intensity = (fireLight.userData.base || 3) * (0.8 + Math.sin(t * 17) * 0.1 + Math.sin(t * 7.7) * 0.12);
      flame.rotation.y = Math.atan2(cam.position.x - fire.position.x, cam.position.z - fire.position.z);
      for (const c of critters) { c.a += c.s * 0.016; const x = Math.cos(c.a) * c.r + 0.5, z = Math.sin(c.a) * c.r - 0.5; c.o.g.position.set(x, Math.max(0.05, heightAt(x, z)) - 0.05, z); c.o.g.rotation.y = -c.a; }
      for (const u of updaters) u.update(t);
      controls.update(); renderer.render(scene, cam);
    });

    /* ---------------- standalone 2D shader cards ---------------- */
    function quad(hostId, fs, uniforms, w = 480, h = 270) {
      const el = $(hostId), r = new THREE.WebGLRenderer({ antialias: false }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, h); r.domElement.style.cssText = 'width:100%;max-width:' + w + 'px;height:auto;border-radius:10px;display:block'; el.prepend(r.domElement);
      const sc = new THREE.Scene(), cm = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const m = new THREE.ShaderMaterial({ vertexShader: FIRE_VS.replace('projectionMatrix * modelViewMatrix * ', ''), fragmentShader: fs, uniforms: Object.assign({ uTime: { value: 0 }, uRes: { value: new THREE.Vector2(w, h) } }, uniforms), transparent: true });
      sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
      let on = true; new IntersectionObserver((es) => (on = es[0].isIntersecting)).observe(el);
      const ck = new THREE.Clock(); r.setAnimationLoop(() => { if (!on) return; m.uniforms.uTime.value = ck.getElapsedTime(); r.render(sc, cm); });
      return m;
    }
    const cm = quad('caustics', CAUSTIC_FS, { uScale: { value: 5 } });
    $('cScale').oninput = (e) => (cm.uniforms.uScale.value = +e.target.value);
    const FLAME2D = FIRE_FS.replace('if (flame < 0.22) discard;', 'if (flame < 0.22) { gl_FragColor = vec4(uBg, 1.0); return; }').replace('uniform vec3 uC1, uC2, uC3;', 'uniform vec3 uC1, uC2, uC3, uBg;').replace('vec2 uv = vUv;', 'vec2 uv = vec2(fract(vUv.x * 3.0), vUv.y * 1.05); float lane = floor(vUv.x * 3.0); uv.y += lane * 0.04;');
    const PALS = { Fire: ['#fff3b0', '#ffc53a', '#ff5a2a'], Plasma: ['#e8fbff', '#62e6ff', '#7a4cff'], Toxic: ['#f6ffb0', '#a8f03a', '#2fa84a'], Magic: ['#ffe8ff', '#ff7ae0', '#8f3cf2'] };
    const fm = quad('flame2d', FLAME2D, { uTurb: { value: 0.95 }, uC1: { value: v3('#fff3b0') }, uC2: { value: v3('#ffc53a') }, uC3: { value: v3('#ff5a2a') }, uBg: { value: v3('#1d1726') } });
    for (const [k, p] of Object.entries(PALS)) { const b = document.createElement('button'); b.className = 'btn small' + (k === 'Fire' ? ' on' : ''); b.textContent = k; b.onclick = () => { fm.uniforms.uC1.value.set(p[0]); fm.uniforms.uC2.value.set(p[1]); fm.uniforms.uC3.value.set(p[2]); $('flamePals').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }; $('flamePals').append(b); }
    $('src-water').textContent = (WATER_VS + '\n// ---- fragment ----\n' + WATER_FS).trim();
    $('src-fire').textContent = FIRE_FS.trim();
    $('src-caustic').textContent = CAUSTIC_FS.trim();
    window.LAB_READY = true;
  };
})();
