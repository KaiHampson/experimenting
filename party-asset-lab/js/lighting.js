/* techniques/lighting.html — 2D shadow casting, sprite shadows + time of day, generative textures, dithering, SVG filter looks. */
(function () {
  'use strict';
  const { render: RN, anim: A, byId, col: C } = LAB, TAU = Math.PI * 2, DPR = Math.min(2, window.devicePixelRatio || 1);
  const $ = (id) => document.getElementById(id);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const sprite = (R, P, w, h, st = 'flat', t = 0) => { let F = A.frame(R, P, A.states(R)[0], t, { tight: true }); if (st === 'pixel') F = Object.assign({}, F, { px: Math.max(F.view.w / w, F.view.h / h) }); return RN.toCanvas(F, st, Math.round(w), Math.round(h)); };
  const visible = new Map();
  const io = new IntersectionObserver((es) => es.forEach((e) => visible.set(e.target, e.isIntersecting)));
  function animate(node, fn) { io.observe(node); const loop = (now) => { if (visible.get(node)) fn(now / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  function hiDPI(cv, w, h) { cv.width = w * DPR; cv.height = h * DPR; cv.style.width = '100%'; cv.style.maxWidth = w + 'px'; const x = cv.getContext('2d'); x.setTransform(DPR, 0, 0, DPR, 0, 0); return x; }

  /* ================= 1. 2D lights with shadow casting ================= */
  (function lights() {
    const W = 960, H = 420, cv = $('light'), ctx = hiDPI(cv, W, H);
    const opt = { soft: true, rays: false, pixel: false };
    const boxes = [[150, 90, 70, 70], [330, 250, 90, 60], [560, 110, 60, 110], [720, 270, 110, 50], [820, 70, 60, 60], [250, 300, 50, 50], [470, 300, 40, 40]];
    // crate sprites first, then shrink each occluder to the sprite's visible pixels so shadows start at the crate's edge
    const crateImgs = boxes.map((b, i) => sprite(byId.crate, Object.assign(LAB.variant(byId.crate, i), { kind: i % 2 ? 'metal' : 'wood' }), b[2], b[3]));
    const drawn = boxes.map((b) => b.slice());
    boxes.forEach((b, i) => { const c = crateImgs[i], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } if (x1 > x0) { b[0] += x0 * b[2] / c.width; b[1] += y0 * b[3] / c.height; const w = (x1 - x0 + 1) * b[2] / c.width, h = (y1 - y0 + 1) * b[3] / c.height; b[2] = w; b[3] = h; } });
    const segs = [];
    for (const [x, y, w, h] of boxes) segs.push([[x, y], [x + w, y]], [[x + w, y], [x + w, y + h]], [[x + w, y + h], [x, y + h]], [[x, y + h], [x, y]]);
    segs.push([[0, 0], [W, 0]], [[W, 0], [W, H]], [[W, H], [0, H]], [[0, H], [0, 0]]);
    const ends = []; for (const s of segs) ends.push(s[0], s[1]);
    function visibility(lx, ly) {
      const hits = [];
      for (const [px, py] of ends) {
        const a0 = Math.atan2(py - ly, px - lx);
        for (const a of [a0 - 1e-4, a0, a0 + 1e-4]) {
          const dx = Math.cos(a), dy = Math.sin(a); let best = Infinity;
          for (const [[x1, y1], [x2, y2]] of segs) {
            const sx = x2 - x1, sy = y2 - y1, den = dx * sy - dy * sx; if (Math.abs(den) < 1e-9) continue;
            const t = ((x1 - lx) * sy - (y1 - ly) * sx) / den, u = ((x1 - lx) * dy - (y1 - ly) * dx) / den;
            if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
          }
          if (best < Infinity) hits.push([a, lx + dx * best, ly + dy * best]);
        }
      }
      return hits.sort((p, q) => p[0] - q[0]);
    }
    // scene layer: floor tiles + crates + critters (drawn once)
    const floor = mk(W, H), fx = floor.getContext('2d'), T = LAB.bg.tile('stone', 'flat', 21, 0, 64);
    for (let i = 0; i < W; i += 64) for (let j = 0; j < H; j += 64) fx.drawImage(T, i, j);
    fx.fillStyle = 'rgba(244,240,232,.25)'; fx.fillRect(0, 0, W, H);
    const crate = byId.crate, critter = byId.critter;
    const actors = [[420, 200], [700, 200], [120, 330], [880, 360], [300, 150]].map(([x, y], i) => ({ x, y, img: sprite(critter, LAB.variant(critter, i + 4), 54, 54) }));
    const crates = crateImgs;
    const light = mk(W, H), lx = light.getContext('2d'), tmp = mk(160, 160), tx = tmp.getContext('2d');
    const lowL = mk(W / 3, H / 3), llx = lowL.getContext('2d');
    let mouse = null;
    cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mouse = { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; });
    cv.addEventListener('pointerleave', () => (mouse = null));
    const LIGHTS = [
      { col: [255, 200, 120], r: 300, pos: (t) => (mouse ? [mouse.x, mouse.y] : [480 + Math.sin(t * 0.6) * 330, 210 + Math.sin(t * 1.1) * 120]) },
      { col: [80, 200, 255], r: 240, pos: (t) => [600 + Math.cos(t * 0.8) * 150, 200 + Math.sin(t * 0.8) * 120] },
      { col: [255, 80, 160], r: 200, flicker: true, pos: () => [80, 70] },
    ];
    const AMB = [22, 18, 52];
    function lightAt(x, y, t) { // used for box tops
      const c = AMB.slice();
      for (const L of LIGHTS) { const [px, py] = L.pos(t), d = Math.hypot(px - x, py - y), f = Math.max(0, 1 - d / L.r) ** 1.5; for (let i = 0; i < 3; i++) c[i] += L.col[i] * f; }
      return `rgb(${c.map((v) => Math.min(255, v) | 0).join(',')})`;
    }
    animate(cv, (t) => {
      lx.globalCompositeOperation = 'source-over'; lx.fillStyle = `rgb(${AMB.join(',')})`; lx.fillRect(0, 0, W, H);
      lx.globalCompositeOperation = 'lighter';
      for (const L of LIGHTS) {
        const [px, py] = L.pos(t), k = L.flicker ? 0.8 + Math.sin(t * 23) * 0.08 + Math.sin(t * 7.3) * 0.12 : 1;
        const samples = opt.soft ? [[0, 0], [-7, -5], [7, 5], [6, -7], [-6, 7]] : [[0, 0]];
        for (const [ox, oy] of samples) {
          const poly = visibility(px + ox, py + oy);
          lx.save(); lx.beginPath(); poly.forEach(([, x, y], i) => (i ? lx.lineTo(x, y) : lx.moveTo(x, y))); lx.closePath(); lx.clip();
          const g = lx.createRadialGradient(px, py, 0, px, py, L.r * k), a = 1 / samples.length;
          g.addColorStop(0, `rgba(${L.col.join(',')},${a})`); g.addColorStop(0.5, `rgba(${L.col.join(',')},${a * 0.35})`); g.addColorStop(1, `rgba(${L.col.join(',')},0)`);
          lx.fillStyle = g; lx.fillRect(px - L.r, py - L.r, L.r * 2, L.r * 2); lx.restore();
        }
      }
      lx.globalCompositeOperation = 'source-over';
      let L = light;
      if (opt.pixel) { // quantise the light map to 4 levels with ordered dithering, at 1/3 resolution
        llx.imageSmoothingEnabled = true; llx.drawImage(light, 0, 0, W / 3, H / 3);
        const img = llx.getImageData(0, 0, W / 3, H / 3), d = img.data, B = RN.BAYER;
        for (let y = 0; y < H / 3; y++) for (let x = 0; x < W / 3; x++) { const p = (y * (W / 3) + x) * 4, th = B[(y & 3) * 4 + (x & 3)] - 0.5; for (let c = 0; c < 3; c++) d[p + c] = Math.min(255, Math.max(0, Math.round((d[p + c] / 255) * 4 + th) / 4 * 255)); }
        llx.putImageData(img, 0, 0); L = lowL;
      }
      ctx.imageSmoothingEnabled = !opt.pixel;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(floor, 0, 0, W, H);
      for (const a of actors) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(a.x, a.y + 24, 20, 6, 0, 0, TAU); ctx.fill(); ctx.drawImage(a.img, a.x - 27, a.y - 27 + Math.abs(Math.sin(t * 3 + a.x)) * -4); }
      ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(L, 0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      // crate tops are lit by the lights' falloff (they sit above the shadows they cast)
      drawn.forEach(([x, y, w, h], i) => { const c = crates[i]; tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, 160, 160); tx.drawImage(c, 0, 0, w, h); tx.globalCompositeOperation = 'multiply'; tx.fillStyle = lightAt(x + w / 2, y + h / 2, t); tx.fillRect(0, 0, w, h); tx.globalCompositeOperation = 'destination-in'; tx.drawImage(c, 0, 0, w, h); ctx.drawImage(tmp, 0, 0, w, h, x, y, w, h); });
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18; ctx.drawImage(L, 0, 0, W, H); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      for (const Lt of LIGHTS) { const [px, py] = Lt.pos(t); ctx.fillStyle = `rgb(${Lt.col.join(',')})`; ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      if (opt.rays) { const [px, py] = LIGHTS[0].pos(t), poly = visibility(px, py); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; for (const [, x, y] of poly) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke(); } ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 2; ctx.beginPath(); poly.forEach(([, x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke(); }
    });
    for (const [k, label] of [['soft', 'Soft shadows (5 samples per light)'], ['rays', 'Show rays & visibility polygon'], ['pixel', 'Pixel light: 4 dithered levels']]) {
      const i = document.createElement('input'); i.type = 'checkbox'; i.checked = opt[k]; i.onchange = () => (opt[k] = i.checked);
      const l = document.createElement('label'); l.append(i, label); $('lightOpts').append(l);
    }
  })();

  /* ================= 2. sprite shadows + time of day ================= */
  (function day() {
    const W = 960, H = 300, cv = $('day'), ctx = hiDPI(cv, W, H), GY = 230;
    const props = [];
    const add = (R, P, x, w, h) => { const img = sprite(R, P, w, h); const sh = mk(img.width, img.height), s = sh.getContext('2d'); s.drawImage(img, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = '#1d1726'; s.fillRect(0, 0, sh.width, sh.height); props.push({ img, sh, x, w, h }); };
    add(byId.tree, Object.assign(LAB.variant(byId.tree, 1), { type: 'round' }), 90, 110, 140);
    add(byId.house, LAB.variant(byId.house, 2), 250, 150, 150);
    add(byId.critter, LAB.variant(byId.critter, 5), 380, 56, 56);
    add(byId.tree, Object.assign(LAB.variant(byId.tree, 3), { type: 'pine' }), 480, 90, 140);
    add(byId.tower, Object.assign(LAB.variant(byId.tower, 0), { type: 'windmill' }), 610, 140, 190);
    add(byId.critter, LAB.variant(byId.critter, 8), 720, 50, 50);
    add(byId.house, LAB.variant(byId.house, 6), 830, 150, 150);
    const lamps = [190, 560, 760];
    let hour = 9, auto = true, kind = 'projected';
    const slider = $('hour'), lab = $('hourLab');
    slider.oninput = () => { hour = +slider.value; auto = false; $('dayAuto').checked = false; };
    $('dayAuto').onchange = (e) => (auto = e.target.checked);
    $('shadowKind').onchange = (e) => (kind = e.target.value);
    const SKY = [[0, '#0b1030', '#1d1f4a'], [5, '#0b1030', '#2a2a5a'], [6.5, '#ff9a6b', '#ffd59a'], [8, '#7cc8ff', '#cdeeff'], [17, '#7cc8ff', '#d8f2ff'], [18.8, '#ff7a59', '#ffc36b'], [20, '#2b2458', '#7d4a7a'], [21.5, '#0b1030', '#1d1f4a'], [24, '#0b1030', '#1d1f4a']];
    const TINT = [[0, '#4a4f9a'], [5, '#4a4f9a'], [6.5, '#ffc0a0'], [8, '#ffffff'], [17, '#ffffff'], [18.8, '#ffb080'], [20, '#8a70b0'], [21.5, '#4a4f9a'], [24, '#4a4f9a']];
    const lerpStops = (S, h, i) => { for (let k = 0; k < S.length - 1; k++) if (h >= S[k][0] && h <= S[k + 1][0]) { const f = (h - S[k][0]) / (S[k + 1][0] - S[k][0]); return C.mix(S[k][i], S[k + 1][i], f); } return S[0][i]; };
    const stars = Array.from({ length: 70 }, (_, i) => [LAB.hash('s', i) % W, (LAB.hash('y', i) % 150), (LAB.hash('r', i) % 3) * 0.5 + 0.5]);
    animate(cv, (t) => {
      if (auto) { hour = (hour + 1 / 60 * 0.9) % 24; slider.value = hour; }
      lab.textContent = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
      const sunA = ((hour - 6) / 12) * Math.PI, elev = Math.sin(sunA), az = Math.cos(sunA), night = Math.max(0, Math.min(1, (-elev + 0.05) * 5));
      const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, lerpStops(SKY, hour, 1)); g.addColorStop(1, lerpStops(SKY, hour, 2)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, GY);
      if (night > 0) { ctx.fillStyle = `rgba(255,255,255,${night})`; for (const [x, y, r] of stars) { ctx.globalAlpha = night * (0.6 + 0.4 * Math.sin(t * 2 + x)); ctx.fillRect(x, y, r * 2, r * 2); } ctx.globalAlpha = 1; }
      // sun / moon
      if (elev > -0.15) { const sx = W / 2 - az * W * 0.45, sy = GY - elev * 190; ctx.fillStyle = '#fff2a8'; ctx.strokeStyle = '#1d1726'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, TAU); ctx.fill(); ctx.stroke(); }
      else { const ma = ((hour + 6) % 24 - 6) / 12 * Math.PI, mx = W / 2 - Math.cos(ma) * W * 0.4, my = GY - Math.sin(ma) * 170; ctx.fillStyle = '#f2f0ff'; ctx.beginPath(); ctx.arc(mx, my, 16, 0, TAU); ctx.fill(); ctx.fillStyle = lerpStops(SKY, hour, 1); ctx.beginPath(); ctx.arc(mx + 7, my - 4, 14, 0, TAU); ctx.fill(); }
      // ground
      ctx.fillStyle = '#7cc66b'; ctx.fillRect(0, GY, W, H - GY); ctx.fillStyle = '#5fae55'; ctx.fillRect(0, GY, W, 6); ctx.strokeStyle = '#1d1726'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, GY); ctx.lineTo(W, GY); ctx.stroke();
      // shadows
      const sAlpha = 0.3 * Math.max(0, Math.min(1, elev * 4));
      for (const p of props) {
        const bx = p.x, by = GY + 14;
        if (kind === 'blob') { ctx.fillStyle = `rgba(29,23,38,${0.22 + night * 0.05})`; ctx.beginPath(); ctx.ellipse(bx, by, p.w * 0.38, 9, 0, 0, TAU); ctx.fill(); continue; }
        if (sAlpha <= 0.01) continue;
        const len = Math.min(1.6, 0.28 / Math.max(0.12, elev)), skew = az * len * 1.4;
        ctx.save(); ctx.globalAlpha = sAlpha; ctx.setTransform(DPR, 0, -skew * DPR, -0.42 * len * DPR, bx * DPR, by * DPR);
        ctx.drawImage(p.sh, -p.w / 2, -p.h, p.w, p.h); ctx.restore();
      }
      for (const p of props) ctx.drawImage(p.img, p.x - p.w / 2, GY + 14 - p.h, p.w, p.h);
      // lamp posts (drawn in code)
      for (const x of lamps) { ctx.strokeStyle = '#1d1726'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, GY + 12); ctx.lineTo(x, GY - 70); ctx.stroke(); ctx.strokeStyle = '#3a3150'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = night > 0.2 ? '#ffe9a0' : '#d8d2c0'; ctx.strokeStyle = '#1d1726'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(x - 10, GY - 88, 20, 20, 5); ctx.fill(); ctx.stroke(); }
      // ambient tint + night glows
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = lerpStops(TINT, hour, 1); ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      if (night > 0) for (const x of lamps) { const gg = ctx.createRadialGradient(x, GY - 78, 0, x, GY - 78, 120); gg.addColorStop(0, `rgba(255,210,120,${0.75 * night})`); gg.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = gg; ctx.fillRect(x - 120, GY - 200, 240, 240); }
      ctx.globalCompositeOperation = 'source-over';
    });
  })();

  /* ================= 3. generative textures ================= */
  const BG = LAB.bg;
  function vorPts(seed, n) { const r = LAB.rng(seed); return Array.from({ length: n }, () => [r(), r()]); }
  function vor(pts, u, v) { let d1 = 9, d2 = 9, id = 0; for (let k = 0; k < pts.length; k++) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const dx = pts[k][0] + ox - u, dy = pts[k][1] + oy - v, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d; } return { d1, d2, id }; }
  const ramp = (stops, v) => { v = Math.max(0, Math.min(0.9999, v)); const f = v * (stops.length - 1), i = Math.floor(f); return C.hex2rgb(C.mix(stops[i], stops[i + 1], f - i)); };
  const TEX = {
    'Wood grain': (s) => { const n = BG.fbm(s, 2, 3); return (u, v) => { const w = (n(u * 2, v * 8) * 5 + u * 9) % 1; return ramp(['#8a5a3a', '#b9824f', '#d9a46a', '#b9824f'], w * 0.85 + n(u * 8, v * 30) * 0.15); }; },
    Marble: (s) => { const n = BG.fbm(s, 2, 5); return (u, v) => { const m = Math.abs(Math.sin((u + v) * TAU * 1 + n(u * 2, v * 2) * 9)); return ramp(['#5d5a72', '#c9c4d6', '#f4f1ec', '#ffffff'], Math.pow(m, 0.35)); }; },
    Clouds: (s) => { const n = BG.fbm(s, 3, 5); return (u, v) => { const c = Math.max(0, Math.min(1, (n(u * 3, v * 3) - 0.45) * 4)); return C.hex2rgb(C.mix('#6fc3ff', '#ffffff', c)); }; },
    'Lava cells': (s) => { const P = vorPts(s, 14), n = BG.fbm(s, 3, 3); return (u, v) => { const q = vor(P, u, v), e = q.d2 - q.d1; return e < 0.03 ? [40, 10, 20] : ramp(['#7a1020', '#e2373f', '#ff7a2a', '#ffd23e'], Math.min(1, e * 4 + n(u * 3, v * 3) * 0.3)); }; },
    Bricks: (s) => { const r = LAB.rng(s), shade = Array.from({ length: 64 }, () => r.f(-0.08, 0.08)), n = BG.fbm(s, 8, 3); return (u, v) => { const rows = 8, y = v * rows, row = Math.floor(y), x = u * 4 + (row % 2) * 0.5, col = Math.floor(x), fx = x - col, fy = y - row; if (fx < 0.05 || fy < 0.1) return C.hex2rgb('#d8cfc0'); return C.hex2rgb(C.shift('#c0583f', shade[(row * 7 + col) % 64] + (n(u * 8, v * 8) - 0.5) * 0.12)); }; },
    Camo: (s) => { const n = BG.fbm(s, 3, 4); return (u, v) => { const q = n(u * 3, v * 3); return C.hex2rgb(q < 0.4 ? '#3d4a2a' : q < 0.5 ? '#6b7a3a' : q < 0.6 ? '#8a6a44' : '#b8b07a'); }; },
    Terrazzo: (s) => { const P = vorPts(s, 40), r = LAB.rng(s), cols = P.map(() => r.pick(['#ec4d5c', '#ffd23e', '#48b4f2', '#3fbb6c', '#1d1726', '#f6f3ec'])), sz = P.map(() => r.f(0.015, 0.05)); return (u, v) => { const q = vor(P, u, v); return q.d1 < sz[q.id] ? C.hex2rgb(cols[q.id]) : [244, 236, 224]; }; },
    Scales: () => (u, v) => { const rows = 8, y = v * rows, row = Math.floor(y), x = u * 6 + (row % 2) * 0.5, fx = (x % 1) - 0.5, fy = y - row; const d = Math.hypot(fx, fy - 0.0); return d > 0.62 ? C.hex2rgb('#1f7f6e') : ramp(['#2fa58a', '#5fd6b0', '#c7f5e0'], 1 - d * 1.4 + (fy > 0.75 ? -0.3 : 0)); },
    Gingham: () => (u, v) => { const a = Math.floor(u * 8) % 2, b = Math.floor(v * 8) % 2; return C.hex2rgb(a && b ? '#ec4d5c' : a || b ? '#f5a3aa' : '#fff6f0'); },
    Halftone: (s) => { const n = BG.fbm(s, 2, 3); return (u, v) => { const g = 14, cx = (Math.floor(u * g) + 0.5) / g, cy = (Math.floor(v * g) + 0.5) / g, r = n(cx * 2, cy * 2) * 0.75 / g; return Math.hypot(u - cx, v - cy) < r ? C.hex2rgb('#4e6ff0') : [255, 246, 225]; }; },
    Sprinkles: (s) => { const r = LAB.rng(s), sp = Array.from({ length: 70 }, () => ({ x: r(), y: r(), a: r.f(0, 3.14), c: C.hex2rgb(r.pick(['#ec4d5c', '#ffd23e', '#48b4f2', '#3fbb6c', '#8f5cf2', '#ffffff'])) })); return (u, v) => { for (const q of sp) { let dx = u - q.x, dy = v - q.y; dx -= Math.round(dx); dy -= Math.round(dy); const along = dx * Math.cos(q.a) + dy * Math.sin(q.a), across = -dx * Math.sin(q.a) + dy * Math.cos(q.a); if (Math.abs(along) < 0.03 && Math.abs(across) < 0.009) return q.c; } return [255, 182, 210]; }; },
    'Star field': (s) => { const P = vorPts(s, 60), r = LAB.rng(s), b = P.map(() => r.f(0.3, 1)); return (u, v) => { const q = vor(P, u, v), k = Math.max(0, 1 - q.d1 * 60) * b[q.id]; return C.hex2rgb(C.mix('#0b0820', '#fff6c8', Math.min(1, k * 1.5))); }; },
  };
  const TILEABLE = new Set(['Wood grain', 'Marble', 'Clouds', 'Lava cells', 'Bricks', 'Camo', 'Terrazzo', 'Scales', 'Gingham', 'Halftone', 'Sprinkles', 'Star field']);
  let texSeed = 3;
  function drawTextures() {
    const box = $('tex'); box.innerHTML = '';
    for (const [name, fn] of Object.entries(TEX)) {
      const S = 128, c = mk(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), f = fn(texSeed);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const p = f(i / S, j / S), o = (j * S + i) * 4; img.data[o] = p[0]; img.data[o + 1] = p[1]; img.data[o + 2] = p[2]; img.data[o + 3] = 255; }
      x.putImageData(img, 0, 0);
      const show = mk(192, 192), sx = show.getContext('2d'); sx.fillStyle = sx.createPattern(c, 'repeat'); sx.scale(0.75, 0.75); sx.fillRect(0, 0, 256, 256);
      show.style.cssText = 'border-radius:10px;width:144px;height:144px';
      const fig = document.createElement('figure'); fig.append(show); const cap = document.createElement('div'); cap.textContent = name + (TILEABLE.has(name) ? ' · tiles' : ''); fig.append(cap); box.append(fig);
    }
  }
  $('texRoll').onclick = () => { texSeed++; drawTextures(); };
  drawTextures();

  /* ================= 4. dithering ================= */
  (function dither() {
    const w = 192, h = 108, src = mk(w, h), sx = src.getContext('2d');
    LAB.bg.drawLandscape(sx, 'flat', 4, w, h, 3);
    const g = sx.createRadialGradient(150, 30, 2, 156, 36, 26); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#ff9ad5'); g.addColorStop(1, '#5b2a86'); sx.fillStyle = g; sx.beginPath(); sx.arc(156, 36, 22, 0, TAU); sx.fill();
    const PALS = { 'Party 8': ['#1d1726', '#ec4d5c', '#ffb020', '#ffd23e', '#3fbb6c', '#48b4f2', '#8f5cf2', '#f4f0e8'], 'Handheld 4': ['#1f3b23', '#4f7a3a', '#9bbc5a', '#d8f0a0'], 'Synth 6': ['#0b0820', '#3a1c71', '#d7266d', '#ff7a59', '#ffd166', '#3be8ff'], '1-bit': ['#1d1726', '#f4f0e8'] };
    const B8 = (() => { const m = [[0]]; let M = m; for (let n = 1; n < 8; n *= 2) { const N = []; for (let y = 0; y < n * 2; y++) { N[y] = []; for (let x = 0; x < n * 2; x++) { const b = M[y % n][x % n] * 4; N[y][x] = b + [[0, 2], [3, 1]][Math.floor(y / n)][Math.floor(x / n)]; } } M = N; } return M.flat().map((v) => (v + 0.5) / 64); })();
    const near = (P, r, g, b) => { let best = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const p = P[i], d = (p[0] - r) ** 2 * 0.3 + (p[1] - g) ** 2 * 0.59 + (p[2] - b) ** 2 * 0.11; if (d < bd) { bd = d; best = i; } } return P[best]; };
    function run(algo, palName) {
      const P = PALS[palName].map(C.hex2rgb), img = sx.getImageData(0, 0, w, h), d = Float32Array.from(img.data), out = new ImageData(w, h), spread = 255 / Math.max(2, P.length - 1) * 0.9;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4; let r = d[o], gg = d[o + 1], b = d[o + 2];
        if (algo.startsWith('Bayer')) { const th = algo === 'Bayer 4×4' ? RN.BAYER[(y & 3) * 4 + (x & 3)] - 0.5 : B8[(y & 7) * 8 + (x & 7)] - 0.5; r += th * spread; gg += th * spread; b += th * spread; }
        const q = near(P, r, gg, b); out.data[o] = q[0]; out.data[o + 1] = q[1]; out.data[o + 2] = q[2]; out.data[o + 3] = 255;
        if (algo === 'Floyd–Steinberg' || algo === 'Atkinson') {
          const er = [r - q[0], gg - q[1], b - q[2]];
          const K = algo === 'Atkinson' ? [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]] : [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]];
          for (const [dx, dy, k] of K) { const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= w || yy >= h) continue; const p = (yy * w + xx) * 4; d[p] += er[0] * k; d[p + 1] += er[1] * k; d[p + 2] += er[2] * k; }
        }
      }
      const c = mk(w, h); c.getContext('2d').putImageData(out, 0, 0); return c;
    }
    let pal = 'Party 8';
    const chips = $('palChips');
    for (const k of Object.keys(PALS)) { const b = document.createElement('button'); b.className = 'btn small' + (k === pal ? ' on' : ''); b.textContent = k; b.onclick = () => { pal = k; chips.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); draw(); }; chips.append(b); }
    function draw() {
      const box = $('dith'); box.innerHTML = '';
      const add = (c, name) => { c.style.cssText = 'width:288px;height:162px;image-rendering:pixelated;border-radius:8px'; const f = document.createElement('figure'); f.append(c); const cap = document.createElement('div'); cap.textContent = name; f.append(cap); box.append(f); };
      const o = mk(w, h); o.getContext('2d').drawImage(src, 0, 0); add(o, 'Source (flat landscape + gradient ball)');
      for (const a of ['None (nearest colour)', 'Bayer 4×4', 'Bayer 8×8', 'Floyd–Steinberg', 'Atkinson']) add(run(a, pal), a);
    }
    draw();
  })();

  /* ================= 5. SVG filter looks ================= */
  (function svgLooks() {
    const items = [[byId.tree, Object.assign(LAB.variant(byId.tree, 1), { type: 'round' }), 10, 40, 120], [byId.house, LAB.variant(byId.house, 2), 110, 30, 140], [byId.critter, LAB.variant(byId.critter, 2), 240, 115, 70], [byId.flyer, LAB.variant(byId.flyer, 1), 250, 20, 80]];
    const uri = (R, P) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(RN.svg(A.thumb(R, P, { tight: true }), 'flat', { size: 256 }));
    const art = items.map(([R, P, x, y, s]) => `<image href="${uri(R, P)}" x="${x}" y="${y}" width="${s}" height="${s}"/>`).join('');
    const ground = '<ellipse cx="170" cy="190" rx="165" ry="14" fill="#9fd77f" stroke="#1d1726" stroke-width="2.5"/>';
    const LOOKS = [
      ['Clean (no filter)', '', '#f3efe6', ''],
      ['Paper + ink', `<filter id="f-paper" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="3.5" result="ink"/><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="8" result="grain"/><feColorMatrix in="grain" type="matrix" values="0 0 0 0 0.93  0 0 0 0 0.9  0 0 0 0 0.84  0 0 0 -0.9 1.1" result="paper"/><feBlend in="ink" in2="paper" mode="multiply"/></filter>`, '#efe8d8', 'f-paper'],
      ['Watercolour', `<filter id="f-wc" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="3" seed="5" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="9" result="d"/><feGaussianBlur in="d" stdDeviation="1.3" result="b"/><feColorMatrix in="b" type="matrix" values="1 0 0 0 0.06  0 1 0 0 0.06  0 0 1 0 0.06  0 0 0 0.85 0" result="soft"/><feMorphology in="d" operator="erode" radius="1" result="er"/><feComposite in="d" in2="er" operator="out" result="edge"/><feColorMatrix in="edge" type="matrix" values="0.6 0 0 0 0  0 0.6 0 0 0  0 0 0.6 0 0  0 0 0 0.5 0" result="edge2"/><feMerge><feMergeNode in="soft"/><feMergeNode in="edge2"/></feMerge></filter>`, '#f7f2e6', 'f-wc'],
      ['Boiling sketch (animated)', `<filter id="f-boil" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence id="boilT" type="turbulence" baseFrequency="0.05" numOctaves="2" seed="1" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="5"/></filter>`, '#ffffff', 'f-boil'],
      ['Riso print', `<filter id="f-riso" x="-5%" y="-5%" width="110%" height="110%"><feComponentTransfer in="SourceGraphic" result="post"><feFuncR type="discrete" tableValues="0.1 0.93 1"/><feFuncG type="discrete" tableValues="0.1 0.45 0.85"/><feFuncB type="discrete" tableValues="0.3 0.6 0.95"/></feComponentTransfer><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed="2" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.4 1.25" result="speck"/><feComposite in="post" in2="speck" operator="in" result="grainy"/><feOffset in="SourceAlpha" dx="3" dy="2" result="off"/><feFlood flood-color="#ff4fa3" flood-opacity="0.55"/><feComposite in2="off" operator="in" result="ghost"/><feMerge><feMergeNode in="ghost"/><feMergeNode in="grainy"/></feMerge></filter>`, '#fbf3e4', 'f-riso'],
    ];
    const box = $('svgLooks');
    for (const [name, def, bg, id] of LOOKS) {
      const f = document.createElement('figure');
      f.innerHTML = `<svg viewBox="0 0 340 215" width="340" height="215" style="background:${bg};border-radius:10px;max-width:100%"><defs>${def}</defs><g ${id ? `filter="url(#${id})"` : ''}>${ground}${art}</g></svg><div>${name}</div>`;
      box.append(f);
    }
    const T = document.getElementById('boilT'); let k = 0;
    setInterval(() => { if (T && visible.get(box) !== false) T.setAttribute('seed', String((k = (k + 1) % 3) + 1)); }, 130);
    io.observe(box);
  })();
  window.LAB_READY = true;
})();
