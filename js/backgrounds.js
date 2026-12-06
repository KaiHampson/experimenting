/* Terrain tiles, tile map, parallax space and landscape — procedural canvas generators in three styles.
   Everything that should repeat is built from periodic noise so it tiles seamlessly. */
(function () {
  'use strict';
  const { rng, col, PAL, TAU, geo: G } = LAB;
  const BG = (LAB.bg = {});
  const BAYER = LAB.render.BAYER;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  BG.mk = mk;
  const smooth = (t) => t * t * (3 - 2 * t);

  /* ---------- periodic value noise ---------- */
  function lattice(seed, P) { const r = rng(seed), g = new Float32Array(P * P); for (let i = 0; i < g.length; i++) g[i] = r(); return g; }
  BG.noise = function (seed, P) {
    const g = lattice(seed, P);
    return (x, y) => {
      x = ((x % P) + P) % P; y = ((y % P) + P) % P;
      const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi), x1 = (xi + 1) % P, y1 = (yi + 1) % P;
      const a = g[yi * P + xi], b = g[yi * P + x1], c = g[y1 * P + xi], d = g[y1 * P + x1];
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
    };
  };
  // fbm tileable on [0,P): octave o uses lattice P*2^o sampled at x*2^o
  BG.fbm = function (seed, P, oct = 4) {
    const ns = Array.from({ length: oct }, (_, o) => BG.noise(seed + o * 101, P << o));
    return (x, y) => { let v = 0, a = 0.5, s = 0; for (let o = 0; o < oct; o++) { v += ns[o](x * (1 << o), y * (1 << o)) * a; s += a; a *= 0.5; } return v / s; };
  };
  BG.noise1 = function (seed, P, oct = 4) { const f = BG.fbm(seed, P, oct); return (x) => f(x, 0.5); };
  // wrapped voronoi points for cobbles / crusts
  function voronoi(seed, n) { const r = rng(seed); return Array.from({ length: n }, () => [r(), r(), r()]); }
  function vor(pts, u, v) { let d1 = 9, d2 = 9, id = 0, cx = 0, cy = 0; for (let k = 0; k < pts.length; k++) { const p = pts[k]; for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const dx = p[0] + ox - u, dy = p[1] + oy - v, dd = Math.sqrt(dx * dx + dy * dy); if (dd < d1) { d2 = d1; d1 = dd; id = k; cx = dx; cy = dy; } else if (dd < d2) d2 = dd; } } return { d1, d2, id, cx, cy }; }

  /* ---------- tiles ---------- */
  const TILE = {
    grass: { ramp: ['#2f7d4a', '#3fa35a', '#5cc265', '#8ad86c'], neon: '#3dff8e' },
    dirt: { ramp: ['#6b4430', '#87583a', '#a5714a', '#c18c5e'], neon: '#ff9a4d' },
    sand: { ramp: ['#c9a165', '#dfbb7a', '#ecd08f', '#f7e4ae'], neon: '#ffe066' },
    stone: { ramp: ['#4d4a5c', '#6e6b80', '#8f8ca2', '#b3b0c4'], neon: '#b18cff' },
    water: { ramp: ['#1f5fae', '#2e7fd0', '#3fa6e6', '#8fd6ff'], neon: '#3dd6ff' },
    planks: { ramp: ['#7a4a2c', '#9a6238', '#b97c48', '#d49a62'], neon: '#ff7ad9' },
    lava: { ramp: ['#3a1a24', '#a3243a', '#f05a2a', '#ffc53a'], neon: '#ff4d4d' },
    metal: { ramp: ['#4a5064', '#6a7288', '#8e96ab', '#c3cad8'], neon: '#7dc4ff' },
  };
  BG.TILES = Object.keys(TILE);
  // value field for a tile type at (u,v) in [0,1) → ramp position 0..3 (float), plus overrides
  function tileField(type, seed, t = 0) {
    const n = BG.fbm(seed, 4, 3), n2 = BG.fbm(seed + 9, 8, 2), V = voronoi(seed + 3, type === 'lava' ? 5 : 6), r = rng(seed + 5);
    const dots = Array.from({ length: 14 }, () => [r(), r(), r()]);
    return (u, v) => {
      let x = n(u * 4, v * 4);
      if (type === 'grass') { const b = n2(u * 8, v * 8); let k = 0.6 + x * 1.8 + (b > 0.62 ? 0.9 : 0); for (const d of dots) { const dx = Math.min(Math.abs(u - d[0]), 1 - Math.abs(u - d[0])), dy = Math.min(Math.abs(v - d[1]), 1 - Math.abs(v - d[1])); if (dx < 0.03 && dy < 0.06) k = d[2] > 0.85 ? -2 : 3; } return k; }
      if (type === 'dirt') { let k = 0.5 + x * 2; for (const d of dots.slice(0, 7)) { const dx = Math.min(Math.abs(u - d[0]), 1 - Math.abs(u - d[0])), dy = Math.min(Math.abs(v - d[1]), 1 - Math.abs(v - d[1])); const q = Math.hypot(dx, dy); if (q < 0.04) k = dy < 0.0 ? 3 : q < 0.025 ? 2.6 : 0; } return k; }
      if (type === 'sand') return 1.2 + x * 1.3 + Math.sin((u + v * 0.5) * TAU * 3 + x * 3) * 0.45;
      if (type === 'stone') { const o = vor(V, u, v); if (o.d2 - o.d1 < 0.06) return 0; const hl = -(o.cx + o.cy) * 6; return 1.3 + V[o.id][2] * 1.2 + hl * 0.5 + x * 0.4; }
      if (type === 'water') { const w = Math.sin((u * 2 + v) * TAU + t * 2 + x * 4) * Math.sin((v * 2 - u) * TAU - t * 1.3); return 1.5 + x * 0.8 + (w > 0.55 ? 1.6 : w < -0.7 ? -0.8 : 0); }
      if (type === 'planks') { const row = Math.floor(v * 4), vv = v * 4 - row, off = [0, 0.5, 0.25, 0.75][row], uu = (u + off) % 1; if (vv < 0.1) return 0; if (Math.abs(uu - 0.5) < 0.025) return 0; const grain = Math.sin((uu * 3 + n2(u * 8, row * 2) * 2) * TAU * 2); return 1.6 + grain * 0.35 + (vv < 0.22 ? 0.9 : 0) + x * 0.4; }
      if (type === 'lava') { const o = vor(V, u, v), glow = 0.5 + 0.5 * Math.sin(t * 3 + o.id); if (o.d2 - o.d1 < 0.1) return 2.2 + glow + x; return 0.3 + x * 0.8; }
      if (type === 'metal') { const e = Math.min(u, v, 1 - u, 1 - v); if (e < 0.04) return 0; if (e < 0.08) return 3; for (const [a, b] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) if (Math.hypot(u - a, v - b) < 0.045) return Math.hypot(u - a + 0.015, v - b + 0.015) < 0.03 ? 3 : 0.5; const tread = ((u + v) * 8) % 1 < 0.18 && ((u - v + 2) * 8) % 1 < 0.6; return 1.5 + (tread ? 1 : 0) + x * 0.2; }
      return 1.5;
    };
  }
  BG.tileField = tileField;
  BG.tile = function (type, style, seed = 1, t = 0, size) {
    const T = TILE[type];
    if (style === 'neon') return neonTile(type, seed, t, size || 64);
    const S = size || (style === 'pixel' ? 16 : 64), c = mk(S, S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S), f = tileField(type, seed, t);
    const R = T.ramp.map(col.hex2rgb);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let k = f((i + 0.5) / S, (j + 0.5) / S);
      if (style === 'pixel') k += (BAYER[(j & 3) * 4 + (i & 3)] - 0.5) * 0.9;
      const idx = Math.max(0, Math.min(3, Math.round(k - 0.25)));
      const p = (j * S + i) * 4, cc = R[idx]; img.data[p] = cc[0]; img.data[p + 1] = cc[1]; img.data[p + 2] = cc[2]; img.data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  };
  function neonTile(type, seed, t, S) {
    const c = mk(S, S), x = c.getContext('2d'), nc = TILE[type].neon, r = rng(seed);
    x.fillStyle = '#0b0820'; x.fillRect(0, 0, S, S);
    const glowLine = (fn, w = 1.5, a = 1) => { for (const [lw, al] of [[w * 5, 0.12], [w * 2.4, 0.25], [w, 1]]) { x.save(); x.globalAlpha = al * a; x.strokeStyle = nc; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); fn(); x.stroke(); x.restore(); } };
    // every neon tile has a faint edge grid so tiling reads as a grid floor
    glowLine(() => { x.moveTo(0, 0.5); x.lineTo(S, 0.5); x.moveTo(0.5, 0); x.lineTo(0.5, S); }, 1, 0.35);
    const wrapDraw = (draw) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); draw(); x.restore(); } };
    if (type === 'grass') for (let i = 0; i < 9; i++) { const px = r() * S, py = r() * S, h = 5 + r() * 6; wrapDraw(() => glowLine(() => { x.moveTo(px, py); x.lineTo(px - 2, py - h); x.moveTo(px, py); x.lineTo(px + 2.5, py - h * 0.8); }, 1.2)); }
    else if (type === 'stone' || type === 'lava') { const V = voronoi(seed + 3, 6); const img = x.getImageData(0, 0, S, S); const rgb = col.hex2rgb(nc); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = vor(V, i / S, j / S), e = o.d2 - o.d1; const a = e < 0.015 ? 1 : e < 0.05 ? 0.35 * (1 - (e - 0.015) / 0.035) : type === 'lava' ? 0.08 + 0.06 * Math.sin(t * 3 + o.id) : 0; if (a > 0) { const p = (j * S + i) * 4; for (let k = 0; k < 3; k++) img.data[p + k] = Math.min(255, img.data[p + k] + rgb[k] * a); } } x.putImageData(img, 0, 0); }
    else if (type === 'water') for (let k = 0; k < 3; k++) glowLine(() => { for (let i = 0; i <= S; i += 2) { const yy = (k + 0.5) * (S / 3) + Math.sin((i / S) * TAU * 2 + t * 2 + k) * 3; i ? x.lineTo(i, yy) : x.moveTo(i, yy); } }, 1.3);
    else if (type === 'planks') for (let k = 1; k < 4; k++) { glowLine(() => { x.moveTo(0, (k * S) / 4); x.lineTo(S, (k * S) / 4); }, 1.2, 0.8); const off = [0, 0.5, 0.25, 0.75][k - 1]; glowLine(() => { const xx = ((0.5 + off) % 1) * S; x.moveTo(xx, ((k - 1) * S) / 4); x.lineTo(xx, (k * S) / 4); }, 1, 0.6); }
    else if (type === 'metal') { glowLine(() => { x.moveTo(4, S / 2); x.lineTo(S * 0.35, S / 2); x.lineTo(S * 0.5, S * 0.3); x.lineTo(S - 4, S * 0.3); x.moveTo(S / 2, S - 4); x.lineTo(S / 2, S * 0.7); x.lineTo(S * 0.75, S * 0.55); }, 1.2); for (const [a, b] of [[S * 0.35, S / 2], [S * 0.75, S * 0.55]]) { x.fillStyle = nc; x.beginPath(); x.arc(a, b, 2.2, 0, TAU); x.fill(); } }
    else { for (let i = 0; i < 10; i++) { const px = r() * S, py = r() * S; x.fillStyle = nc; x.globalAlpha = 0.6; x.fillRect(px, py, 1.5, 1.5); } x.globalAlpha = 1; glowLine(() => { for (let i = 0; i <= S; i += 2) { const yy = S * 0.6 + Math.sin((i / S) * TAU) * 4; i ? x.lineTo(i, yy) : x.moveTo(i, yy); } }, 1, 0.5); }
    return c;
  }

  /* ---------- tile map: biome splat from one height field ---------- */
  // draw a recipe frame into a rect; pixel style rasterises at the rect's own resolution so small sprites stay crisp
  BG.sprite = function (ctx, F, style, rect) {
    if (style === 'pixel') { const m = ctx.getTransform(), dev = Math.abs(m.a) || 1; F = Object.assign({}, F, { px: Math.max(F.view.w / (rect.w * dev), F.view.h / (rect.h * dev)) }); }
    LAB.render.canvas(ctx, F, style, rect);
  };
  BG.map = function (style, seed, W, H, t = 0, opt = {}) {
    const unit = 1, w = Math.round(W / unit), h = Math.round(H / unit);
    const c = mk(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
    const hn = BG.fbm(seed, 8, 4), scale = 5.5 / Math.max(w, h);
    const hf = (x, y) => hn(x * scale, y * scale) + (0.5 - Math.hypot(x / w - 0.5, y / h - 0.5)) * 0.35;
    const levels = [['water', 0.42], ['sand', 0.465], ['grass', 0.63], ['dirt', 0.675], ['stone', 9]];
    const biome = (v) => levels.findIndex((l) => v < l[1]);
    const ts = style === 'pixel' ? 16 : 32;
    const tex = levels.map(([n]) => { const tc = style === 'neon' ? null : BG.tile(n, style, seed + 7, t, ts); return tc ? tc.getContext('2d').getImageData(0, 0, ts, ts).data : null; });
    const ink = col.hex2rgb(LAB.INK), foam = col.hex2rgb('#e8fbff'), bg = [11, 8, 32];
    const hv = new Float32Array(w * h), bi = new Int8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = hf(x, y); hv[y * w + x] = v; bi[y * w + x] = biome(v); }
    const neonC = levels.map(([n]) => col.hex2rgb(TILE[n].neon));
    // distance (up to R) to the nearest pixel of a higher biome → outlines, foam bands, neon edges
    const near = (x, y, b, R) => { let best = 99, nb = -1; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = bi[yy * w + xx]; if (q > b) { const d = Math.max(Math.abs(dx), Math.abs(dy)); if (d < best) { best = d; nb = q; } } } return [best, nb]; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, b = bi[p], o = p * 4;
      const R = style === 'pixel' ? 1 : b === 0 ? 4 : 2;
      const [d, edge] = b === 4 ? [99, -1] : near(x, y, b, R);
      let cc;
      if (style === 'neon') {
        const nc = neonC[b];
        cc = nc.map((q, i) => bg[i] + (q - bg[i]) * (b === 0 ? 0.16 : 0.09));
        if (b === 0 && Math.abs(((hv[p] * 60 + t * 0.6) % 1) - 0.5) < 0.06) cc = nc.map((q, i) => bg[i] + (q - bg[i]) * 0.35);
        if (d <= 1) { const strong = edge === 1 || edge === 4 || edge === 3; cc = neonC[edge].map((q, i) => bg[i] + (q - bg[i]) * (strong ? 1 : 0.55)); }
      } else {
        const tx = x % ts, ty = y % ts, q = (ty * ts + tx) * 4, dd = tex[b];
        cc = [dd[q], dd[q + 1], dd[q + 2]];
        if (style === 'pixel') { if (d <= 1) cc = b === 0 ? (Math.sin(x * 0.4 + y * 0.3 + t * 3) > -0.2 ? foam : cc) : ink; }
        else if (b === 0) { if (d <= 1 || (d === 3 && Math.sin(x * 0.25 + y * 0.18 + t * 2.5) > 0.1)) cc = foam; else if (d === 2) cc = cc.map((q) => q * 0.85 + 255 * 0.15); }
        else if (d <= 2) cc = ink;
      }
      img.data[o] = cc[0]; img.data[o + 1] = cc[1]; img.data[o + 2] = cc[2]; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // props: trees on grass, rocks on stone — drawn with the same recipes in the same style
    const r = rng(seed + 11), out = mk(W, H), o2 = out.getContext('2d');
    o2.imageSmoothingEnabled = false; o2.drawImage(c, 0, 0, W, H);
    if (style === 'neon') { o2.save(); o2.filter = 'blur(3px)'; o2.globalCompositeOperation = 'lighter'; o2.globalAlpha = 0.9; o2.drawImage(c, 0, 0, W, H); o2.restore(); }
    if (opt.props !== false) {
      const props = [];
      for (let i = 0; i < 80; i++) { const x = 8 + r() * (w - 16), y = 14 + r() * (h - 16), b = bi[Math.floor(y) * w + Math.floor(x)]; if (b === 2 && r() < 0.6) props.push(['tree', x, y]); else if (b === 4 && r() < 0.5) props.push(['rock', x, y]); }
      props.sort((a, b) => a[2] - b[2]);
      const sz = style === 'pixel' ? 28 : 34;
      for (const [id, x, y] of props) {
        const R = LAB.byId[id], P = LAB.variant(R, Math.floor(x * 31 + y * 17) % 50);
        if (id === 'tree') { P.type = r.pick(['round', 'pine', 'round']); P.size = 0.85; }
        const F = LAB.anim.frame(R, P, 'idle', t, { tight: true });
        const s = id === 'tree' ? sz : sz * 0.6;
        BG.sprite(o2, F, style, { x: x * unit - s / 2, y: y * unit - s * 0.92, w: s, h: s });
      }
    }
    return out;
  };

  /* ---------- planet recipe (used by the space background, also a gallery asset) ---------- */
  LAB.def({
    id: 'planet', cat: 'terrain', name: 'Planet', box: [80, 80], px: 1.4, lw: 2, states: ['idle'], pad: 0.4, dur: { idle: 4 },
    blurb: 'Background planets: rocky with craters, gas giant bands, ringed, icy.',
    params: [{ k: 'type', t: 'enum', o: ['rocky', 'gas', 'ringed', 'ice'] }, { k: 'color', t: 'color' }, { k: 'accent', t: 'color' }],
    build(P, A, d) {
      const r = rng(P.seed), c = PAL[P.color], ac = PAL[P.accent];
      d.pal = { p: c, p2: col.shift(c, -0.15), p3: col.mix(c, '#fff', 0.3), a: ac, a2: col.shift(ac, -0.12), ice: '#e9f6ff', ring: col.mix(ac, '#fff', 0.3) };
      const R0 = 26, B = G.ell(0, 0, R0, R0), no = { ol: false, sh: false }, rot = A.T * TAU;
      const ring = (a0, a1) => G.rot(G.arc(0, 0, R0 * 1.75, R0 * 0.42, a0, a1, 28), -0.35);
      if (P.type === 'ringed') d.line(ring(Math.PI, TAU), 5, 'ring');
      d.fill(B, 'p');
      if (P.type === 'gas' || P.type === 'ringed') for (let i = 0; i < 4; i++) { const y = -R0 + 8 + i * 12 + Math.sin(rot + i) * 1.5; d.fill(G.clip(G.box(-40, y, 40, y + r.f(3, 6)), B), i % 2 ? 'a' : 'p2', no); }
      if (P.type === 'rocky') for (let i = 0; i < 6; i++) { const a = r() * TAU, rr = r.f(0, R0 * 0.7), x = Math.cos(a) * rr + Math.sin(rot) * 3, y = Math.sin(a) * rr, s = r.f(2.5, 6); d.fill(G.clip(G.ell(x, y, s, s), B), 'p2', { ol: false, sh: false }); d.fill(G.clip(G.ell(x - s * 0.25, y - s * 0.25, s * 0.6, s * 0.6), B), 'p', no); }
      if (P.type === 'ice') { d.fill(G.clip(G.ell(0, -R0, R0 * 0.8, R0 * 0.35), B), 'ice', no); d.fill(G.clip(G.ell(0, R0, R0 * 0.7, R0 * 0.3), B), 'ice', no); for (let i = 0; i < 3; i++) d.line(G.jag([-R0 * 0.7, -6 + i * 7], [R0 * 0.7, -2 + i * 6], 5, 2, r), 1, 'p2', { ol: false }); }
      d.fill(G.clip(B, G.halfPlane(R0, R0 * 1.3, -R0 * 1.4, -R0 * 0.1)), '#000', { dk: true, a: 0.25, ol: false, sh: false });
      d.ell(-R0 * 0.45, -R0 * 0.45, R0 * 0.22, R0 * 0.13, '#fff', { hl: true }, -0.7);
      if (P.type === 'ringed') d.line(ring(0, Math.PI), 5, 'ring');
    },
  });

  /* ---------- space parallax ---------- */
  BG.SPACE_PAL = { flat: { sky: '#151033', neb: ['#5b2a86', '#1d6b8f'] }, pixel: { sky: '#120d2b', neb: ['#6a2c7a', '#224f8a'] }, neon: { sky: '#05030f', neb: ['#ff2fb3', '#2ff3ff'] } };
  BG.starLayer = function (style, seed, S, n, big) { // tileable star layer (transparent)
    const c = mk(S, S), x = c.getContext('2d'), r = rng(seed);
    for (let i = 0; i < n; i++) {
      const px = r() * S, py = r() * S, b = r(), hue = r.pick(['#ffffff', '#ffe9b0', '#b9d8ff', '#ffc7e6']);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const X = px + ox, Y = py + oy; if (X < -8 || Y < -8 || X > S + 8 || Y > S + 8) continue;
        x.fillStyle = hue; x.globalAlpha = 0.4 + b * 0.6;
        if (style === 'pixel') { x.fillRect(Math.floor(X), Math.floor(Y), 1, 1); if (big && b > 0.7) { x.globalAlpha *= 0.6; x.fillRect(Math.floor(X) - 1, Math.floor(Y), 3, 1); x.fillRect(Math.floor(X), Math.floor(Y) - 1, 1, 3); } }
        else if (style === 'neon') { const s = big ? 1 + b * 1.6 : 0.6 + b * 0.6; x.shadowColor = hue; x.shadowBlur = big ? 8 : 3; x.beginPath(); x.arc(X, Y, s, 0, TAU); x.fill(); if (big && b > 0.75) { x.strokeStyle = hue; x.lineWidth = 0.8; x.beginPath(); x.moveTo(X - 6, Y); x.lineTo(X + 6, Y); x.moveTo(X, Y - 6); x.lineTo(X, Y + 6); x.stroke(); } x.shadowBlur = 0; }
        else { const s = big ? 1 + b * 1.4 : 0.5 + b * 0.7; x.beginPath(); x.arc(X, Y, s, 0, TAU); x.fill(); if (big && b > 0.8) { x.beginPath(); x.moveTo(X - s * 4, Y); x.lineTo(X, Y - s * 0.6); x.lineTo(X + s * 4, Y); x.lineTo(X, Y + s * 0.6); x.fill(); x.beginPath(); x.moveTo(X, Y - s * 4); x.lineTo(X + s * 0.6, Y); x.lineTo(X, Y + s * 4); x.lineTo(X - s * 0.6, Y); x.fill(); } }
      }
    }
    x.globalAlpha = 1;
    return c;
  };
  BG.nebula = function (style, seed, S) {
    const res = style === 'pixel' ? S : Math.max(64, S / 2), c = mk(res, res), x = c.getContext('2d'), img = x.createImageData(res, res);
    const f = BG.fbm(seed, 4, 5), g = BG.fbm(seed + 50, 4, 3), pal = BG.SPACE_PAL[style], A1 = col.hex2rgb(pal.neb[0]), A2 = col.hex2rgb(pal.neb[1]);
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const u = (i / res) * 4, v = (j / res) * 4; let a = Math.max(0, f(u, v) - 0.45) * 2.6; const m = g(u, v);
      if (style === 'pixel') { a = Math.floor(a * 4 + BAYER[(j & 3) * 4 + (i & 3)]) / 4; }
      else if (style === 'neon') { const band = Math.abs(((f(u, v) * 9) % 1) - 0.5) < 0.04 && f(u, v) > 0.5; a = band ? 0.9 : a * 0.25; }
      a = Math.min(1, a);
      const p = (j * res + i) * 4; img.data[p] = A1[0] + (A2[0] - A1[0]) * m; img.data[p + 1] = A1[1] + (A2[1] - A1[1]) * m; img.data[p + 2] = A1[2] + (A2[2] - A1[2]) * m; img.data[p + 3] = a * (style === 'neon' ? 200 : 170);
    }
    x.putImageData(img, 0, 0);
    if (res === S) return c;
    const out = mk(S, S), o = out.getContext('2d'); o.imageSmoothingEnabled = true; o.drawImage(c, 0, 0, S, S); return out;
  };
  BG.spaceLayers = function (style, seed) {
    const S = style === 'pixel' ? 128 : 256;
    return { S, far: BG.starLayer(style, seed, S, style === 'pixel' ? 60 : 180, false), neb: BG.nebula(style, seed + 1, S), near: BG.starLayer(style, seed + 2, S, style === 'pixel' ? 14 : 40, true) };
  };
  BG.drawSpace = function (ctx, L, style, W, H, t, seed) {
    const scale = style === 'pixel' ? 3 : 1;
    ctx.save(); ctx.imageSmoothingEnabled = style !== 'pixel';
    ctx.fillStyle = BG.SPACE_PAL[style].sky; ctx.fillRect(0, 0, W, H);
    const layer = (img, speed) => { const S = L.S * scale, off = ((t * speed) % S + S) % S; for (let x = -S; x < W + S; x += S) for (let y = -S + off; y < H + S; y += S) ctx.drawImage(img, x, y, S, S); };
    layer(L.far, 6); layer(L.neb, 12);
    const pl = LAB.byId.planet, P1 = LAB.variant(pl, seed % 40), P2 = LAB.variant(pl, (seed + 7) % 40);
    const py = ((t * 20) % (H + 300)) - 150;
    LAB.render.canvas(ctx, LAB.anim.frame(pl, P1, 'idle', t, { tight: true }), style, { x: W * 0.62, y: py, w: 150, h: 150 });
    LAB.render.canvas(ctx, LAB.anim.frame(pl, P2, 'idle', t, { tight: true }), style, { x: W * 0.08, y: ((t * 28 + 260) % (H + 200)) - 100, w: 80, h: 80 });
    layer(L.near, 40);
    ctx.restore();
  };

  /* ---------- side-scrolling landscape ---------- */
  BG.LAND = {
    flat: { sky: ['#8fd3ff', '#d9f1ff'], layers: ['#b9c9ee', '#8fb0dc', '#62a86a', '#3f9150'], ground: '#a8693f' },
    pixel: { sky: ['#5fb7ff', '#a7dcff', '#e3f4ff'], layers: ['#9fb1e0', '#6f8fcf', '#4f9a55', '#2f7d44'], ground: '#87583a' },
    neon: { sky: ['#05030f', '#2a0a3d', '#5a0f5e'], layers: ['#ff2fb3', '#b44dff', '#2ff3ff', '#2ff3ff'], ground: '#ff2fb3' },
  };
  BG.drawLandscape = function (ctx, style, seed, W, H, t) {
    const pal = BG.LAND[style], pix = style === 'pixel' ? 3 : 1, w = Math.ceil(W / pix), h = Math.ceil(H / pix);
    const c = style === 'pixel' ? mk(w, h) : null, x = c ? c.getContext('2d') : ctx;
    x.save();
    if (style === 'pixel') { // dithered sky bands
      const img = x.createImageData(w, h), S = pal.sky.map(col.hex2rgb);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = (j / (h * 0.7)) * (S.length - 1) + BAYER[(j & 3) * 4 + (i & 3)] - 0.5; const k = Math.max(0, Math.min(S.length - 1, Math.round(v))); const p = (j * w + i) * 4; img.data[p] = S[k][0]; img.data[p + 1] = S[k][1]; img.data[p + 2] = S[k][2]; img.data[p + 3] = 255; }
      x.putImageData(img, 0, 0);
    } else { const g = x.createLinearGradient(0, 0, 0, h); pal.sky.forEach((cc, i) => g.addColorStop(i / (pal.sky.length - 1) * 0.75, cc)); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    // sun
    const sx = w * 0.72, sy = h * (style === 'neon' ? 0.52 : 0.25), sr = h * (style === 'neon' ? 0.2 : 0.09);
    if (style === 'neon') { const g = x.createLinearGradient(0, sy - sr, 0, sy + sr); g.addColorStop(0, '#ffe066'); g.addColorStop(1, '#ff2fb3'); x.fillStyle = g; x.shadowColor = '#ff2fb3'; x.shadowBlur = 30; x.beginPath(); x.arc(sx, sy, sr, 0, TAU); x.fill(); x.shadowBlur = 0; x.fillStyle = pal.sky[1]; for (let k = 0; k < 6; k++) { const yy = sy + sr * (0.1 + k * 0.16), hh = 1 + k * 1.3; x.fillRect(sx - sr, yy, sr * 2, hh); } }
    else { x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(sx, sy, sr, 0, TAU); x.fill(); if (style === 'flat') { x.strokeStyle = LAB.INK; x.lineWidth = 2.5; x.stroke(); } }
    // clouds (flat/pixel): one path of circles → stroke wide in ink, then fill, so the outline is the union
    if (style !== 'neon') { const r = rng(seed + 3); for (let i = 0; i < 5; i++) { const cw = w * 0.16, cx = ((r() * w + t * (8 + i * 2) / pix) % (w + cw * 2)) - cw, cy = h * (0.1 + r() * 0.25); x.beginPath(); for (const [dx, dy, rr] of [[0, 0, 1], [0.7, -0.35, 0.8], [1.4, 0, 0.9], [0.7, 0.2, 0.9]]) { const X = cx + dx * cw * 0.35, Y = cy + dy * cw * 0.35, RR = rr * cw * 0.22; x.moveTo(X + RR, Y); x.arc(X, Y, RR, 0, TAU); } if (style === 'flat') { x.strokeStyle = LAB.INK; x.lineWidth = 5; x.stroke(); } x.fillStyle = '#ffffff'; x.fill(); if (style === 'flat') { x.fillStyle = 'rgba(120,150,200,.18)'; x.save(); x.clip(); x.fillRect(cx - cw, cy + cw * 0.05, cw * 3, cw); x.restore(); } } }
    // ridge layers
    const layers = [[0.5, 0.18, 6, 0.08], [0.6, 0.16, 12, 0.16], [0.72, 0.12, 24, 0.35], [0.84, 0.08, 48, 0.7]];
    layers.forEach(([base, amp, speed], li) => {
      const P = Math.round(512 / pix), n = BG.noise1(seed + li * 13, 8, 4), off = (t * speed) / pix;
      const yAt = (X) => h * (base - amp * (n((((X + off) % P) + P) % P / P * 8) - 0.3) * (li < 2 ? 2.2 : 1.5));
      if (style === 'neon' && li < 2) { // wireframe mountains
        x.strokeStyle = pal.layers[li]; x.lineWidth = 1.4; x.shadowColor = pal.layers[li]; x.shadowBlur = 8; x.fillStyle = pal.sky[0];
        x.beginPath(); x.moveTo(0, h); for (let X = 0; X <= w; X += 24) x.lineTo(X, yAt(X)); x.lineTo(w, h); x.closePath(); x.fill(); x.stroke();
        for (let X = 0; X <= w; X += 24) { x.beginPath(); x.moveTo(X, yAt(X)); x.lineTo(X + 12, h * 0.75); x.stroke(); }
        x.shadowBlur = 0; return;
      }
      if (style === 'neon') return;
      x.fillStyle = pal.layers[li]; x.beginPath(); x.moveTo(0, h);
      for (let X = 0; X <= w; X += style === 'pixel' ? 1 : 4) x.lineTo(X, Math.round(yAt(X)));
      x.lineTo(w, h); x.closePath(); x.fill();
      if (style === 'flat' && li >= 2) { x.strokeStyle = LAB.INK; x.lineWidth = 2.5; x.stroke(); }
      if (style === 'pixel') { // 1px light rim along the ridge: a cheap pixel-art touch
        x.fillStyle = col.shift(pal.layers[li], 0.12); for (let X = 0; X <= w; X++) x.fillRect(X, Math.round(yAt(X)), 1, 1);
      }
      if (li >= 2) { // trees from the tree recipe, scrolled with this layer
        const tr = LAB.byId.tree, r = rng(seed + li), cnt = li === 2 ? 7 : 4, ts = (li === 2 ? 36 : 58) / pix;
        for (let k = 0; k < cnt; k++) {
          const px0 = r() * P, X0 = (((px0 - off) % P) + P) % P;
          const Pt = LAB.variant(tr, k + li * 10); Pt.type = r.pick(['round', 'pine', 'round']); Pt.size = 0.9; Pt.leaves = r.pick(['leaf', 'green', 'teal', 'moss']);
          for (const XX of [X0 - P, X0, X0 + P]) { if (XX < -ts || XX > w + ts) continue; BG.sprite(x, LAB.anim.frame(tr, Pt, 'idle', t, { tight: true }), style, { x: XX - ts / 2, y: yAt(XX) - ts * 0.9, w: ts, h: ts }); }
        }
      }
    });
    if (style === 'neon') { // perspective grid floor
      const hz = h * 0.75; x.fillStyle = '#0b0420'; x.fillRect(0, hz, w, h - hz);
      x.strokeStyle = pal.ground; x.shadowColor = pal.ground; x.shadowBlur = 10; x.lineWidth = 1.5;
      for (let k = -12; k <= 12; k++) { x.beginPath(); x.moveTo(w / 2 + k * 8, hz); x.lineTo(w / 2 + k * w * 0.18, h); x.stroke(); }
      for (let k = 0; k < 10; k++) { const q = ((k + (t * 0.8) % 1) / 10), yy = hz + (h - hz) * q * q; x.globalAlpha = q; x.beginPath(); x.moveTo(0, yy); x.lineTo(w, yy); x.stroke(); }
      x.globalAlpha = 1; x.shadowBlur = 0;
    } else { x.fillStyle = pal.ground; x.fillRect(0, h * 0.93, w, h); if (style === 'flat') { x.strokeStyle = LAB.INK; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, h * 0.93); x.lineTo(w, h * 0.93); x.stroke(); } }
    x.restore();
    if (c) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, w * pix, h * pix); ctx.restore(); }
  };
})();
