/* lowpoly.html — one shared WebGL canvas renders every lineup via scissor rects (no per-card WebGL context).
   Called from the page's inline module with three.js + addons: LAB.lowpolyPage({ THREE, OrbitControls, GLTFExporter }). */
(function () {
  'use strict';
  LAB.lowpolyPage = function ({ THREE, OrbitControls, GLTFExporter }) {
    const LP = LAB.makeLowpoly(THREE), TAU = Math.PI * 2;
    const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v); } e.append(...kids); return e; };
    const download = (name, blob) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
    let mode = 'flat';

    const canvas = el('canvas', { id: 'gl' });
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:5';
    document.body.append(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    function lights(scene, span = 8) {
      scene.add(new THREE.HemisphereLight('#ffffff', '#9a8fb0', 1.7));
      const sun = new THREE.DirectionalLight('#fff3df', 2.4);
      sun.position.set(span * 0.35, 9, 7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: 5, bottom: -5, near: 1, far: 30 });
      sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
      scene.add(sun);
    }
    function platform(r = 0.95) { const g = new THREE.Group(); LP.part(g, new THREE.CylinderGeometry(r, r * 1.07, 0.14, 16), '#efe6d6', { p: [0, -0.07, 0] }); return g; }

    /* ---------- lineup views ---------- */
    const views = [];
    function makeView(stage, id, info) {
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 2, 0.1, 200);
      lights(scene);
      const controls = new OrbitControls(cam, stage);
      Object.assign(controls, { enableZoom: false, enablePan: false, enableDamping: true, minPolarAngle: 0.5, maxPolarAngle: 1.45 });
      const v = { stage, id, scene, cam, controls, info, items: [], salt: 0, sel: 0 };
      populate(v);
      views.push(v);
      return v;
    }
    function populate(v) {
      for (const it of v.items) v.scene.remove(it.pivot);
      v.items = [];
      const R = LP.builders[v.id], n = v.stage.clientWidth < 700 ? 3 : 5;
      const built = [];
      for (let i = 0; i < n; i++) {
        const P = LP.variant(v.id, i, v.salt), o = LP.build(v.id, P, mode); o.update(0);
        const s = new THREE.Box3().setFromObject(o.g).getSize(new THREE.Vector3());
        built.push({ P, o, ext: Math.max(s.x, s.z) });
      }
      const maxExt = Math.max(...built.map((b) => b.ext)), sp = Math.max(1.9, maxExt * 1.08 + 0.3);
      built.forEach(({ P, o, ext }, i) => {
        const pivot = new THREE.Group();
        pivot.position.x = (i - (n - 1) / 2) * sp;
        const pl = platform(Math.min(1.15, Math.max(0.62, ext * 0.42 + 0.22))); LP.applyMode(pl, mode); pivot.add(pl);
        o.g.position.y = R.hover || 0; pivot.add(o.g);
        v.scene.add(pivot);
        v.items.push({ o, P, pivot, phase: i * 0.7 });
      });
      v.scene.background = new THREE.Color(LP.MODES[mode].bg);
      const W = n * sp, aspect = v.stage.clientWidth / v.stage.clientHeight, hf = Math.atan(Math.tan((13 * Math.PI) / 180) * aspect);
      const dist = Math.max((W / 2 + 0.25) / Math.tan(hf), (R.h * 0.74 + 0.6) / Math.tan((13 * Math.PI) / 180));
      v.cam.position.set(0, R.h * 0.45 + dist * 0.36, dist);
      v.controls.target.set(0, R.h * 0.4, 0); v.controls.update();
      v.stats = null;
    }

    function frame(now) {
      const t = now / 1000, W = window.innerWidth, H = window.innerHeight;
      const sz = renderer.getSize(new THREE.Vector2());
      if (sz.x !== W || sz.y !== H) renderer.setSize(W, H, false);
      renderer.setScissorTest(false); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.setScissorTest(true);
      for (const v of views) {
        const r = v.stage.getBoundingClientRect();
        if (r.bottom < 0 || r.top > H || r.width === 0) continue;
        const x = r.left, y = H - r.bottom;
        renderer.setViewport(x, y, r.width, r.height); renderer.setScissor(x, y, r.width, r.height);
        v.cam.aspect = r.width / r.height; v.cam.updateProjectionMatrix();
        for (const it of v.items) { it.o.update(t + it.phase); it.pivot.rotation.y = Math.sin(t * 0.45 + it.phase) * 1.1; }
        v.controls.update();
        renderer.render(v.scene, v.cam);
        if (!v.stats) { const i = renderer.info.render; v.stats = true; v.info.textContent = `${v.items.length} models on screen · ${i.triangles.toLocaleString()} triangles · ${i.calls} draw calls (incl. outlines/edges & shadow-free platforms)`; }
      }
      requestAnimationFrame(frame);
    }

    /* ---------- export: GLB + baked sprites ---------- */
    function exportGLB(id, list) { // list of params → one GLB with the models side by side (flat materials)
      return new Promise((res, rej) => {
        const root = new THREE.Group(); root.name = id + '-lineup';
        list.forEach((P, i) => { const o = LP.build(id, P, 'flat'); o.update(0); o.g.name = `${id}_${i}`; o.g.position.x = (i - (list.length - 1) / 2) * 2.5; root.add(o.g); });
        new GLTFExporter().parse(root, (glb) => res(glb), rej, { binary: true });
      });
    }
    let baker = null;
    function bake(id, P, opt = {}) { // render a model from n directions into a sprite strip
      const n = opt.n || 8, cell = opt.cell || 128, pixel = !!opt.pixel, m = opt.mode || mode, elev = opt.elev ?? 0.55;
      const S = pixel ? (opt.res || 56) : cell * 2;
      if (!baker) { baker = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true }); baker.setPixelRatio(1); }
      baker.setSize(S, S, false);
      const scene = new THREE.Scene(); lights(scene, 3);
      const o = LP.build(id, P, m); o.update(opt.t ?? 0.4); scene.add(o.g);
      const box = new THREE.Box3().setFromObject(o.g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      const half = Math.max(s.x, s.z, s.y) * 0.62, cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 100);
      cam.position.set(c.x, c.y + Math.sin(elev) * 20, c.z + Math.cos(elev) * 20); cam.lookAt(c);
      const out = document.createElement('canvas'); out.width = n * cell; out.height = cell;
      const ctx = out.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = tmp.height = S;
      const tctx = tmp.getContext('2d');
      if (m === 'neon') scene.background = new THREE.Color('#0b0820');
      for (let k = 0; k < n; k++) {
        o.g.rotation.y = (k / n) * TAU;
        baker.setClearColor(0x000000, 0); baker.render(scene, cam);
        tctx.clearRect(0, 0, S, S); tctx.drawImage(baker.domElement, 0, 0);
        if (pixel) { // hard alpha + 1px ink outline → reads as pixel art
          const img = tctx.getImageData(0, 0, S, S), d = img.data, a = new Uint8Array(S * S);
          for (let i = 0; i < S * S; i++) a[i] = d[i * 4 + 3] > 100 ? 1 : 0;
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const i = y * S + x, p = i * 4;
            if (a[i]) { d[p + 3] = 255; continue; }
            const nb = (x > 0 && a[i - 1]) || (x < S - 1 && a[i + 1]) || (y > 0 && a[i - S]) || (y < S - 1 && a[i + S]);
            if (nb && m !== 'neon') { d[p] = 29; d[p + 1] = 23; d[p + 2] = 38; d[p + 3] = 255; } else d[p + 3] = m === 'neon' ? d[p + 3] : 0;
          }
          tctx.putImageData(img, 0, 0);
        }
        ctx.imageSmoothingEnabled = !pixel; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(tmp, k * cell, 0, cell, cell);
      }
      scene.traverse((x) => { if (x.isMesh && x.userData.fx) x.geometry.dispose(); });
      return out;
    }
    window.LPAPI = { LP, exportGLB, bake, variant: LP.variant, ids: LP.ids, builders: LP.builders, toBase64: (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); } };

    /* ---------- page ---------- */
    const box = document.getElementById('lp');
    const modeBar = document.getElementById('modes');
    for (const [k, M] of Object.entries(LP.MODES)) modeBar.append(el('button', { class: 'btn' + (k === mode ? ' on' : ''), 'data-m': k, on: { click: () => setMode(k) } }, M.name));
    function setMode(m) {
      mode = m;
      modeBar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
      for (const v of views) { for (const it of v.items) { LP.applyMode(it.o.g, m); LP.applyMode(it.pivot.children[0], m); } v.scene.background = new THREE.Color(LP.MODES[m].bg); v.stats = null; }
      refreshBakes();
    }
    for (const id of LP.ids) {
      const R = LP.builders[id];
      const stage = el('div', { class: 'lpstage' }), info = el('div', { class: 'muted', style: 'font-size:12.5px;margin-top:4px' });
      const card = el('section', { class: 'recipe card', id: 'lp-' + id },
        el('header', {}, el('h3', {}, R.name), el('span', { class: 'muted', html: `${R.blurb} <b>${R.params.length} parameters</b>: ${R.params.map((p) => p.k).join(', ')}.` })),
        stage, info);
      box.append(card);
      const v = makeView(stage, id, info);
      card.append(el('div', { class: 'ctrl' },
        el('button', { class: 'btn small', on: { click: () => { v.salt++; populate(v); } } }, '🎲 Reroll'),
        el('button', { class: 'btn small', on: { click: async () => download(`${id}-lineup.glb`, new Blob([await exportGLB(id, v.items.map((i) => i.P))], { type: 'model/gltf-binary' })) } }, 'Download GLB (this lineup)'),
        el('button', { class: 'btn small', on: { click: () => bake(id, v.items[0].P, { n: 8, cell: 192 }).toBlob((b) => download(`${id}-turntable-8.png`, b)) } }, 'Turntable PNG (8 angles)'),
        el('span', { class: 'muted' }, 'Drag to orbit.')));
    }
    // 3D → 2D bake card
    const bakeBox = el('div');
    box.append(el('section', { class: 'recipe card', id: 'lp-bake' },
      el('header', {}, el('h3', {}, '3D → 2D: baked 8-direction sprites'), el('span', { class: 'muted', html: 'The 2D recipes have one fixed view. For a top-down game that needs a kart or critter facing 8 directions, render the low-poly model from 8 angles into a sprite strip. <b>Pixel</b> renders at 56px with no antialiasing, a hard alpha edge and a 1px ink outline, so it reads as pixel art. <b>Smooth</b> is supersampled. Uses the current 3D style.' })),
      bakeBox));
    function refreshBakes() {
      bakeBox.innerHTML = '';
      const rows = [['kart', 1, true], ['critter', 2, true], ['ship', 0, false], ['kart', 3, false]];
      for (const [id, i, pixel] of rows) {
        const c = bake(id, LP.variant(id, i), { n: 8, cell: pixel ? 112 : 112, pixel });
        c.style.cssText = `max-width:100%;image-rendering:${pixel ? 'pixelated' : 'auto'};background:${LP.MODES[mode].bg};border-radius:10px`;
        bakeBox.append(el('div', { class: 'ctrl' }, el('span', { class: 'lab', style: 'width:150px' }, `${LP.builders[id].name} · ${pixel ? 'pixel' : 'smooth'}`)), c);
      }
    }
    refreshBakes();
    requestAnimationFrame(frame);
    window.LAB_READY = true;
  };
})();
