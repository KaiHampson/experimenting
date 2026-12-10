/* style-chart.js: the map as a flat survey chart on a 2D canvas. Watercolour height tints with hill shading, contour
   lines, inked coast with ripple lines offshore, tapering rivers, tree and mountain marks, dashed watershed borders,
   a compass and a scale bar. Drag to pan (or right-drag, or two fingers), wheel or pinch to zoom. */
(function () {
  'use strict';
  const ST = (window.TERRAIN_STYLES = window.TERRAIN_STYLES || {});
  ST.chart = function (ctx) {
    const { LAND, el } = ctx, B = LAND.B;
    const cv = document.createElement('canvas'); el.appendChild(cv);
    const g = cv.getContext('2d');
    const FONT = '"SF Pro Rounded", ui-rounded, Nunito, system-ui, sans-serif';
    let L = null, ov = { regions: false }, base = null, P = null, dirty = true, cursorAt = null, fitted = false, W = 1, H = 1, dpr = 1, fitS = 8;
    const view = { s: 8, ox: 0, oy: 0 };

    /* ---------- colours ---------- */
    const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const HYP = [[0, '#dde8bb'], [0.12, '#cddfa3'], [0.28, '#e5dba8'], [0.45, '#dbc395'], [0.62, '#c8ad8c'], [0.78, '#dbd3ca'], [0.9, '#f6f3ee']].map(([h, c]) => [h, hex(c)]);
    const TINTB = {}; TINTB[B.FOREST] = [hex('#a3c690'), 0.5]; TINTB[B.MARSH] = [hex('#c2dbc6'), 0.55]; TINTB[B.BEACH] = [hex('#f1e5bf'), 0.75];
    TINTB[B.HEATH] = [hex('#e8dba3'), 0.35]; TINTB[B.ROCK] = [hex('#cbbfb2'), 0.35]; TINTB[B.SNOW] = [hex('#fbfaf7'), 0.85];
    const REG = ['#ff8aa0', '#6cc0ff', '#ffd23e', '#8fe07e', '#c49cff', '#ffae5e'].map(hex);
    const SEA = [[0, hex('#d3ebf0')], [0.08, hex('#a9d2e1')], [0.3, hex('#7fb0cc')]], LAKE = hex('#b2daea');
    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    function ramp(stops, v) { if (v <= stops[0][0]) return stops[0][1]; for (let k = 1; k < stops.length; k++) if (v <= stops[k][0]) return lerp3(stops[k - 1][1], stops[k][1], (v - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0])); return stops[stops.length - 1][1]; }

    /* ---------- the painted base: one pixel per quarter cell ---------- */
    function buildBase() {
      const N = L.N, n = N * N, cr = new Float32Array(n), cg = new Float32Array(n), cb = new Float32Array(n), h = L.h, k = L.HS / (2 * L.cell) * 1.6;
      const lx = -0.55, ly = -0.65, lz = 0.52, ll = Math.hypot(lx, ly, lz);
      for (let i = 0; i < n; i++) {
        const x = i % N, y = (i / N) | 0;
        let c;
        if (L.sea[i]) c = ramp(SEA, -h[i]);
        else if (L.lake[i] >= 0) c = LAKE;
        else {
          c = ramp(HYP, h[i]);
          const t = TINTB[L.biome[i]]; if (t) c = lerp3(c, t[0], t[1]);
          const dx = (Math.max(0, h[Math.min(n - 1, i + 1)]) - Math.max(0, h[Math.max(0, i - 1)])) * k, dy = (Math.max(0, h[Math.min(n - 1, i + N)]) - Math.max(0, h[Math.max(0, i - N)])) * k;
          const nl = Math.hypot(dx, dy, 1), d = (-dx * lx - dy * ly + lz) / nl / ll, s = Math.max(-0.42, Math.min(0.26, (d - lz / ll) * 1.5));
          c = c.map((v) => v * (1 + s));
          if (ov.regions && L.region[i] >= 0) c = lerp3(c, REG[L.regions[L.region[i]].color], 0.26);
          if (x === 0 || y === 0) c = c.slice();
        }
        cr[i] = c[0]; cg[i] = c[1]; cb[i] = c[2];
      }
      const R = (N - 1) * 4, img = new ImageData(R, R), d = img.data;
      for (let py = 0; py < R; py++) {
        const gy = (py + 0.5) / 4, y0 = Math.min(N - 2, gy | 0), fy = gy - y0;
        for (let px = 0; px < R; px++) {
          const gx = (px + 0.5) / 4, x0 = Math.min(N - 2, gx | 0), fx = gx - x0, i = y0 * N + x0;
          const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
          const grain = ((((px * 73856093) ^ (py * 19349663)) >>> 0) % 1000) / 1000 * 10 - 5, o = (py * R + px) * 4;
          d[o] = cr[i] * w00 + cr[i + 1] * w10 + cr[i + N] * w01 + cr[i + N + 1] * w11 + grain;
          d[o + 1] = cg[i] * w00 + cg[i + 1] * w10 + cg[i + N] * w01 + cg[i + N + 1] * w11 + grain;
          d[o + 2] = cb[i] * w00 + cb[i + 1] * w10 + cb[i + N] * w01 + cb[i + N + 1] * w11 + grain * 0.8;
          d[o + 3] = 255;
        }
      }
      base = base && base.width === R ? base : Object.assign(document.createElement('canvas'), { width: R, height: R });
      base.getContext('2d').putImageData(img, 0, 0);
    }

    /* ---------- the drawn lines and marks, in world units ---------- */
    function pathOf(loops, iters = 2) {
      const p = new Path2D();
      for (const l of loops) {
        const pts = LAND.chaikin(l.pts, l.closed, iters);
        for (let k = 0; k < pts.length; k += 2) { const [x, z] = LAND.toWorld(L, pts[k], pts[k + 1]); k ? p.lineTo(x, z) : p.moveTo(x, z); }
        if (l.closed) p.closePath();
      }
      return p;
    }
    function buildPaths() {
      const N = L.N, n = N * N, f = new Float32Array(n), landM = new Uint8Array(n);
      for (let i = 0; i < n; i++) { f[i] = L.sea[i] ? L.h[i] : Math.max(L.h[i], 0.001); landM[i] = L.sea[i] ? 0 : 1; }
      const dist = LAND.chamfer(N, landM), neg = new Float32Array(n); for (let i = 0; i < n; i++) neg[i] = -dist[i];
      P = { coast: pathOf(LAND.contours(f, N, 0)), ripples: [1.7, 3.4, 5.4].map((d) => pathOf(LAND.contours(neg, N, -d))), thin: new Path2D(), index: new Path2D() };
      for (let lv = 0.05; lv < 1; lv += 0.05) { const lp = pathOf(LAND.contours(L.h, N, lv), 1); (Math.abs(lv / 0.25 - Math.round(lv / 0.25)) < 0.01 ? P.index : P.thin).addPath(lp); }
      const lm = new Float32Array(n); for (let i = 0; i < n; i++) lm[i] = L.lake[i] >= 0 ? 1 : 0;
      P.lakes = pathOf(LAND.contours(lm, N, 0.5));
      P.rivers = []; for (const r of L.rivers) for (const run of ctx.V.riverRuns(L, LAND, r)) P.rivers.push(run);
      P.borders = new Path2D();
      for (const b of L.borders) { for (let k = 0; k < b.pts.length; k += 2) { const [x, z] = LAND.toWorld(L, b.pts[k], b.pts[k + 1]); k ? P.borders.lineTo(x, z) : P.borders.moveTo(x, z); } }
      P.trees = LAND.trees(L, 1.35, 2);
      // mountain marks on high, rough ground; marsh tufts on wet flats
      P.mounts = []; P.marsh = [];
      const jit = (spacing, salt, fn) => { const st = spacing / L.cell; for (let y = 2; y < N - 2; y += st) for (let x = 2; x < N - 2; x += st) { const r = LAND.rng(LAND.hash(L.seed, Math.round(x * 9), Math.round(y * 9), salt)); const gx = x + (r() - 0.5) * st * 0.8, gy = y + (r() - 0.5) * st * 0.8, i = Math.round(gy) * N + Math.round(gx); fn(i, gx, gy, r); } };
      jit(2.9, 7, (i, gx, gy, r) => { const b = L.biome[i]; if (L.h[i] > 0.4 && (b === B.ROCK || b === B.SNOW || L.slope[i] > 0.9) && r() < 0.85) { const [x, z] = LAND.toWorld(L, gx, gy); P.mounts.push({ x, z, k: 0.55 + L.h[i] * 0.9 }); } });
      for (const p of L.peaks) { const [x, z] = LAND.toWorld(L, p.x, p.y); P.mounts.push({ x, z, k: 1.1 + p.h * 1.1, peak: true }); }
      P.mounts.sort((a, b) => a.z - b.z);
      jit(1.7, 9, (i, gx, gy, r) => { if (L.biome[i] === B.MARSH && r() < 0.7) { const [x, z] = LAND.toWorld(L, gx, gy); P.marsh.push({ x, z }); } });
    }

    /* ---------- drawing ---------- */
    function resize() {
      const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight, d = Math.min(2, devicePixelRatio || 1);
      if (w === W && h === H && d === dpr) return false;
      W = w; H = h; dpr = d; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
      return true;
    }
    function fit() {
      resize();
      const top = W < 640 ? 150 : 96, bottom = W < 640 ? 124 : 70;
      fitS = Math.min((W - 24) / (L.size * 1.02), (H - top - bottom) / (L.size * 1.02));
      view.s = fitS; view.ox = W / 2; view.oy = top + (H - top - bottom) / 2; dirty = true; ctx.changed();
    }
    function draw() {
      const s = view.s, half = L.size / 2, px = 1 / s;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#ded5c1'; g.fillRect(0, 0, W, H);
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * view.ox, dpr * view.oy);
      g.fillStyle = 'rgba(70,52,30,.22)'; g.fillRect(-half + 5 * px, -half + 6 * px, L.size, L.size);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(base, -half, -half, L.size, L.size);
      g.save(); g.beginPath(); g.rect(-half, -half, L.size, L.size); g.clip();
      g.lineJoin = 'round'; g.lineCap = 'round';
      [0.5, 0.33, 0.2].forEach((a, k) => { g.strokeStyle = `rgba(46,100,140,${a})`; g.lineWidth = 1 * px; g.stroke(P.ripples[k]); });
      g.strokeStyle = 'rgba(112,82,52,.3)'; g.lineWidth = 0.8 * px; g.stroke(P.thin);
      g.strokeStyle = 'rgba(104,74,46,.55)'; g.lineWidth = 1.3 * px; g.stroke(P.index);
      g.fillStyle = '#b2daea'; g.fill(P.lakes);
      if (ov.regions) {
        g.strokeStyle = 'rgba(122,40,92,.18)'; g.lineWidth = 8 * px; g.stroke(P.borders);
        g.strokeStyle = '#7a2f5c'; g.lineWidth = 2 * px; g.setLineDash([7 * px, 5 * px]); g.stroke(P.borders); g.setLineDash([]);
      }
      // rivers taper from source to mouth
      g.strokeStyle = '#2d6eae';
      for (const run of P.rivers) for (let k = 0; k + 3 < run.length; k += 3) {
        g.lineWidth = Math.max(1.1 * px, run[k + 2] * 0.8); g.beginPath(); g.moveTo(run[k], run[k + 1]); g.lineTo(run[k + 3], run[k + 4]); g.stroke();
      }
      g.strokeStyle = '#2c5d86'; g.lineWidth = 1.4 * px; g.stroke(P.lakes);
      g.strokeStyle = '#23222b'; g.lineWidth = 2.4 * px; g.stroke(P.coast);
      // marsh tufts
      g.strokeStyle = '#4f7d63'; g.lineWidth = 1 * px; g.beginPath();
      for (const m of P.marsh) { for (const d of [-0.35, 0, 0.35]) { g.moveTo(m.x + d, m.z); g.lineTo(m.x + d * 1.4, m.z - 0.45 + Math.abs(d) * 0.4); } g.moveTo(m.x - 0.55, m.z); g.lineTo(m.x + 0.55, m.z); }
      g.stroke();
      // trees: little round crowns and pointed firs
      const tr = Math.max(0.3, 2.2 * px);
      g.lineWidth = 0.9 * px; g.strokeStyle = '#38603a';
      for (const t of P.trees) {
        const r = tr * t.s * 1.3; g.beginPath();
        if (t.k) { g.moveTo(t.x, t.z - r * 1.5); g.lineTo(t.x + r * 0.8, t.z + r * 0.4); g.lineTo(t.x - r * 0.8, t.z + r * 0.4); g.closePath(); g.fillStyle = '#6f9e63'; }
        else { g.arc(t.x, t.z - r * 0.3, r, 0, Math.PI * 2); g.fillStyle = '#8ebb73'; }
        g.fill(); g.stroke();
      }
      // mountain marks, back to front
      for (const m of P.mounts) {
        const w = 1.9 * m.k, hh = 1.35 * m.k, x = m.x, z = m.z;
        g.beginPath(); g.moveTo(x - w / 2, z); g.lineTo(x - w * 0.05, z - hh); g.lineTo(x + w / 2, z); g.closePath();
        g.fillStyle = '#f5efe3'; g.fill();
        g.beginPath(); g.moveTo(x - w * 0.05, z - hh); g.lineTo(x + w / 2, z); g.lineTo(x + w * 0.08, z); g.closePath(); g.fillStyle = 'rgba(105,84,64,.42)'; g.fill();
        g.beginPath(); g.moveTo(x - w / 2, z); g.lineTo(x - w * 0.05, z - hh); g.lineTo(x + w / 2, z); g.strokeStyle = '#2b2620'; g.lineWidth = (m.peak ? 1.5 : 1.1) * px; g.stroke();
        if (m.peak) { g.beginPath(); g.arc(x - w * 0.05, z - hh, 2.6 * px, 0, Math.PI * 2); g.fillStyle = '#7a2f5c'; g.fill(); }
      }
      if (ov.regions) for (const p of L.passes) {
        const [x, z] = LAND.toWorld(L, p.x, p.y), r = 4.2 * px;
        g.strokeStyle = '#7a2f5c'; g.lineWidth = 1.8 * px;
        g.beginPath(); g.arc(x - r * 1.7, z, r * 1.4, -0.75, 0.75); g.stroke(); g.beginPath(); g.arc(x + r * 1.7, z, r * 1.4, Math.PI - 0.75, Math.PI + 0.75); g.stroke();
      }
      g.restore();
      // the sheet's edge, compass and scale
      g.strokeStyle = '#23222b'; g.lineWidth = 2 * px; g.strokeRect(-half, -half, L.size, L.size);
      g.lineWidth = 0.8 * px; g.strokeRect(-half + 1.2, -half + 1.2, L.size - 2.4, L.size - 2.4);
      compass(half - 6.5, -half + 7, 4.2);
      scale(-half + 3.5, half - 4);
      if (cursorAt) { g.beginPath(); g.arc(cursorAt[0], cursorAt[1], cursorAt[2], 0, Math.PI * 2); g.strokeStyle = '#0e0a16'; g.lineWidth = 3.5 * px; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.6 * px; g.stroke(); }
    }
    function compass(x, z, r) {
      const px = 1 / view.s;
      g.save(); g.translate(x, z);
      for (let k = 0; k < 4; k++) {
        g.rotate(Math.PI / 2);
        g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.22, -r * 0.22); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#23222b'; g.fill();
        g.beginPath(); g.moveTo(0, -r); g.lineTo(-r * 0.22, -r * 0.22); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#f5efe3'; g.fill(); g.strokeStyle = '#23222b'; g.lineWidth = 0.9 * px; g.stroke();
      }
      g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.lineWidth = 0.8 * px; g.stroke();
      g.fillStyle = '#23222b'; g.font = `900 ${r * 0.62}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText('N', 0, -r * 1.02);
      g.restore();
    }
    function scale(x, z) {
      const px = 1 / view.s, kmU = L.size / L.km, seg = 2.5 * kmU, n = 4;
      for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? '#f5efe3' : '#23222b'; g.fillRect(x + k * seg, z - 0.6, seg, 0.6); }
      g.strokeStyle = '#23222b'; g.lineWidth = 0.9 * px; g.strokeRect(x, z - 0.6, seg * n, 0.6);
      g.fillStyle = '#23222b'; g.font = `800 ${Math.max(1.3, 11 * px)}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'bottom';
      g.fillText('10 km', x, z - 0.9);
    }

    /* ---------- pan and zoom ---------- */
    const ptrs = new Map(); let pinch = null;
    const clampS = (s) => Math.max(fitS * 0.55, Math.min(fitS * 9, s));
    function zoomAt(cx, cy, f) {
      const r = cv.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, s2 = clampS(view.s * f), k = s2 / view.s;
      view.ox = x - (x - view.ox) * k; view.oy = y - (y - view.oy) * k; view.s = s2; dirty = true; ctx.changed();
    }
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016))); }, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: ctx.tool() === 'look' || e.button === 1 || e.button === 2 });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    });
    cv.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        view.ox += mx - pinch.x; view.oy += my - pinch.y; zoomAt(mx, my, d / (pinch.d || d)); pinch = { d, x: mx, y: my };
      } else if (ptrs.size === 1 && p.pan) { view.ox += dx; view.oy += dy; dirty = true; ctx.changed(); }
      if (ptrs.size && el.style.cursor !== 'grabbing' && p.pan) cv.style.cursor = 'grabbing';
    });
    const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; cv.style.cursor = ''; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    return {
      id: 'chart', kind: '2d', builtVer: -1,
      title: 'Chart', blurb: 'A flat survey map with contour lines. The clearest for planning moves: every river, border and pass is visible at once.',
      heightAt: () => 0,
      show(on) { if (on) { resize(); if (L && !fitted) { fit(); fitted = true; } dirty = true; } },
      build(land) { L = land; buildBase(); buildPaths(); if (!fitted && el.clientWidth) { fit(); fitted = true; } dirty = true; this.builtVer = L.ver; ctx.changed(); },
      overlay(o) { const was = ov.regions; ov = Object.assign({}, o); if (L && was !== ov.regions) { buildBase(); dirty = true; } },
      pick(cx, cy) { const r = cv.getBoundingClientRect(); return { x: (cx - r.left - view.ox) / view.s, y: 0, z: (cy - r.top - view.oy) / view.s }; },
      project(x, y, z) { const r = cv.getBoundingClientRect(); return { x: r.left + view.ox + x * view.s, y: r.top + view.oy + z * view.s, on: true }; },
      cursor(x, z, r) { const c = x == null ? null : [x, z, r]; if (String(c) !== String(cursorAt)) { cursorAt = c; dirty = true; } },
      every: 260,
      frame() { if (!L) return; if (resize()) { fit(); } if (dirty) { draw(); dirty = false; } },
      fit,
    };
  };
})();
