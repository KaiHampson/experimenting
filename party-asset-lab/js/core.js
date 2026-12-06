/* Party Asset Lab — core: RNG, colour, geometry, Pen (shape recorder), stroke font, recipe registry.
   Plain script (no modules) so pages also work when opened straight from disk. Everything hangs off window.LAB. */
(function () {
  'use strict';
  const LAB = (window.LAB = window.LAB || {});
  const TAU = Math.PI * 2;
  LAB.TAU = TAU;

  /* ---------------- RNG ---------------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  LAB.hash = function (...xs) {
    let h = 2166136261 >>> 0;
    for (const x of xs) {
      const s = typeof x === 'string' ? x : JSON.stringify(x);
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 0x9e37; h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  LAB.rng = function (seed) {
    // scramble the seed (murmur3 finaliser) first: nearby seeds otherwise give correlated sequences
    let h = (typeof seed === 'number' ? seed : LAB.hash(seed)) >>> 0;
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    const f = mulberry32(h);
    const r = () => f();
    r.f = (a = 0, b = 1) => a + (b - a) * f();
    r.i = (a, b) => Math.floor(a + (b - a + 1) * f());
    r.pick = (arr) => arr[Math.floor(f() * arr.length)];
    r.chance = (p) => f() < p;
    r.sign = () => (f() < 0.5 ? -1 : 1);
    r.n = () => (f() + f() + f() - 1.5) / 1.5; // ~normal in [-1,1]
    r.shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return r;
  };

  /* ---------------- Colour ---------------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  LAB.clamp = clamp;
  LAB.lerp = (a, b, t) => a + (b - a) * t;
  function hex2rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgb2hex(c) { return '#' + c.slice(0, 3).map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
  function rgb2hsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }
  function hueToward(h, target, amt) { let d = ((target - h + 540) % 360) - 180; return h + clamp(amt, -Math.abs(d), Math.abs(d)) * Math.sign(d); }
  const col = (LAB.col = {
    hex2rgb, rgb2hex, rgb2hsl, hsl2rgb,
    hsl: (hex) => rgb2hsl(hex2rgb(hex)),
    fromHsl: (h, s, l) => rgb2hex(hsl2rgb(h, s, l)),
    mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex([0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t)); },
    rgba(hex, a) { const [r, g, b] = hex2rgb(hex); return `rgba(${r},${g},${b},${a})`; },
    // lighten/darken with pixel-art style hue shifting: shadows drift to blue/purple, lights to yellow
    shift(hex, dl) {
      let [h, s, l] = rgb2hsl(hex2rgb(hex));
      if (s < 0.08) return rgb2hex(hsl2rgb(250, 0.12, l + dl));
      if (dl < 0) { h = hueToward(h, 255, -dl * 90); s = clamp(s + -dl * 0.25, 0, 1); }
      else { h = hueToward(h, 55, dl * 70); s = clamp(s - dl * 0.15, 0, 1); }
      return rgb2hex(hsl2rgb(h, s, clamp(l + dl, 0.03, 0.97)));
    },
    // 5-step ramp [darkest, dark, base, light, lightest]
    ramp(hex) {
      const k = col._rc[hex]; if (k) return k;
      const r = [col.shift(hex, -0.26), col.shift(hex, -0.13), hex, col.shift(hex, 0.11), col.shift(hex, 0.22)];
      return (col._rc[hex] = r);
    },
    _rc: {},
    lum(hex) { const [r, g, b] = hex2rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; },
    // neon remap: vivid, light, fully saturated; greys become near-white
    neon(hex) {
      const k = col._nc[hex]; if (k) return k;
      const [h, s, l] = rgb2hsl(hex2rgb(hex));
      const out = s < 0.14 ? (l < 0.3 ? '#b9c6ff' : '#eef6ff') : rgb2hex(hsl2rgb(h, 1, clamp(l, 0.56, 0.7)));
      return (col._nc[hex] = out);
    },
    _nc: {},
  });

  /* A curated "party" palette. Recipes pick from these names so hundreds of variants stay on-palette. */
  LAB.PAL = {
    red: '#ec4d5c', orange: '#f88a3a', yellow: '#ffd23e', lime: '#a6d94b', green: '#3fbb6c', teal: '#2cc3b1',
    sky: '#48b4f2', blue: '#4e6ff0', purple: '#8f5cf2', pink: '#f566b4', brown: '#a8693f', tan: '#e3b47c',
    grey: '#8e94aa', slate: '#596079', white: '#f6f3ec', cream: '#fcefd4', skin: '#f5c9a0', ink: '#1d1726',
    gold: '#ffc533', silver: '#c9d1de', bronze: '#d08a4c', glass: '#9fe6ff', steel: '#9aa4b8', dark: '#3a3150',
    leaf: '#4cb85a', moss: '#7fae3c', bark: '#8a5a3a', stone: '#9a98a8', water: '#3fa6e6', sand: '#ecd08f',
    fire1: '#fff3b0', fire2: '#ffc53a', fire3: '#ff7a2a', fire4: '#e2373f', smoke: '#7d7690',
  };
  LAB.HUES = ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'sky', 'blue', 'purple', 'pink'];
  LAB.INK = LAB.PAL.ink;
  LAB.c = (name) => LAB.PAL[name] || name;

  /* ---------------- Geometry (everything becomes polygons / polylines) ---------------- */
  const G = (LAB.geo = {});
  G.ell = function (cx, cy, rx, ry, rot = 0, n) {
    n = n || clamp(Math.round(Math.sqrt(Math.max(rx, ry, 0.5)) * 7), 12, 48);
    const c = Math.cos(rot), s = Math.sin(rot), out = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; out.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return out;
  };
  G.arc = function (cx, cy, rx, ry, a0, a1, n) {
    n = n || clamp(Math.round((Math.abs(a1 - a0) / TAU) * Math.sqrt(Math.max(rx, ry, 0.5)) * 8), 3, 40);
    const out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    return out;
  };
  G.rrect = function (x, y, w, h, r = 0) {
    r = Math.min(r, w / 2, h / 2);
    if (r <= 0.01) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const n = clamp(Math.round(Math.sqrt(r) * 2.5), 2, 8), out = [];
    const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (Math.PI / 2); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    corner(x + w - r, y + r, -Math.PI / 2); corner(x + w - r, y + h - r, 0); corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI);
    return out;
  };
  G.reg = (cx, cy, r, n, rot = -Math.PI / 2) => Array.from({ length: n }, (_, i) => [cx + Math.cos(rot + (i / n) * TAU) * r, cy + Math.sin(rot + (i / n) * TAU) * r]);
  G.star = function (cx, cy, ro, ri, n, rot = -Math.PI / 2) {
    const out = [];
    for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = rot + (i / (n * 2)) * TAU; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  };
  // Catmull-Rom through control points
  G.smooth = function (pts, closed = true, seg = 5) {
    const n = pts.length, out = [];
    if (n < 3) return pts.slice();
    const get = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      for (let j = 0; j < seg; j++) {
        const t = j / seg, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    if (!closed) out.push(pts[n - 1].slice());
    return out;
  };
  // right-half outline (top→bottom, x>=0) → full symmetric polygon
  G.mirror = function (half) {
    const out = half.map((p) => p.slice());
    for (let i = half.length - 1; i >= 0; i--) { const [x, y] = half[i]; if (Math.abs(x) > 1e-6 || (i !== 0 && i !== half.length - 1)) out.push([-x, y]); }
    return out;
  };
  G.flipX = (pts) => pts.map(([x, y]) => [-x, y]).reverse();
  G.tx = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
  G.sc = (pts, sx, sy = sx, cx = 0, cy = 0) => pts.map(([x, y]) => [cx + (x - cx) * sx, cy + (y - cy) * sy]);
  G.rot = function (pts, a, cx = 0, cy = 0) { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
  G.bez = function (p0, p1, p2, p3, n = 10) {
    const out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k])); }
    return out;
  };
  G.quad = function (p0, p1, p2, n = 8) { const out = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1].map((k) => u * u * p0[k] + 2 * u * t * p1[k] + t * t * p2[k])); } return out; };
  G.area = function (p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return a / 2; };
  G.bbox = function (p) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
  G.centroid = function (p) { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / p.length, y / p.length]; };
  G.inPoly = function (p, x, y) {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  G.distPolyline = function (p, x, y) {
    let best = Infinity;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      let t = L ? ((x - ax) * dx + (y - ay) * dy) / L : 0; t = clamp(t, 0, 1);
      const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey;
      if (d < best) best = d;
    }
    if (p.length === 1) { const ex = p[0][0] - x, ey = p[0][1] - y; best = ex * ex + ey * ey; }
    return Math.sqrt(best);
  };
  // Sutherland–Hodgman: clip any polygon by a CONVEX clip polygon
  G.clip = function (subject, clip) {
    const ccw = G.area(clip) > 0;
    const inside = (p, a, b) => { const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); return ccw ? c >= 0 : c <= 0; };
    const inter = (p, q, a, b) => {
      const A1 = q[1] - p[1], B1 = p[0] - q[0], C1 = A1 * p[0] + B1 * p[1];
      const A2 = b[1] - a[1], B2 = a[0] - b[0], C2 = A2 * a[0] + B2 * a[1];
      const d = A1 * B2 - A2 * B1; if (Math.abs(d) < 1e-9) return p.slice();
      return [(B2 * C1 - B1 * C2) / d, (A1 * C2 - A2 * C1) / d];
    };
    let out = subject;
    for (let i = 0; i < clip.length && out.length; i++) {
      const a = clip[i], b = clip[(i + 1) % clip.length], inp = out; out = [];
      for (let j = 0; j < inp.length; j++) {
        const P = inp[j], Q = inp[(j + 1) % inp.length], pi = inside(P, a, b), qi = inside(Q, a, b);
        if (pi) { out.push(P); if (!qi) out.push(inter(P, Q, a, b)); } else if (qi) out.push(inter(P, Q, a, b));
      }
    }
    return out;
  };
  G.halfPlane = (x0, y0, x1, y1, big = 1e4) => { // region left of the directed line (x0,y0)->(x1,y1)
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
    return [[x0 - ux * big, y0 - uy * big], [x0 + ux * big, y0 + uy * big], [x0 + ux * big + nx * big, y0 + uy * big + ny * big], [x0 - ux * big + nx * big, y0 - uy * big + ny * big]];
  };
  G.box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  G.hull = function (pts) { // monotone chain
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  // wobbly closed blob around a centre
  G.blob = function (cx, cy, rx, ry, n, jit, rnd, seg = 4) {
    const ctrl = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 + (rnd() * 2 - 1) * jit; ctrl.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return G.smooth(ctrl, true, seg);
  };
  // tapered stadium between two points (limbs, barrels, bones)
  G.capsule = function (x0, y0, x1, y1, r0, r1 = r0) {
    const a = Math.atan2(y1 - y0, x1 - x0), out = [];
    out.push(...G.arc(x1, y1, r1, r1, a - Math.PI / 2, a + Math.PI / 2));
    out.push(...G.arc(x0, y0, r0, r0, a + Math.PI / 2, a + Math.PI * 1.5));
    return out;
  };
  // polyline → filled ribbon with width tapering w0 → w1 (tentacles, fronds, flames, tails)
  G.ribbon = function (pts, w0, w1 = w0, cap = true) {
    const n = pts.length, L = [], Rr = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
      L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); Rr.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
    }
    const out = L.slice();
    if (cap && w1 > 0.4) { const e = pts[n - 1], p = pts[n - 2], a = Math.atan2(e[1] - p[1], e[0] - p[0]); out.push(...G.arc(e[0], e[1], w1 / 2, w1 / 2, a + Math.PI / 2, a - Math.PI / 2).slice(1, -1)); }
    return out.concat(Rr.reverse());
  };
  // round every corner of a polygon with radius r (r may be a number or per-vertex array)
  G.roundPoly = function (pts, r, n = 4) {
    const out = [], N = pts.length;
    for (let i = 0; i < N; i++) {
      const p = pts[(i - 1 + N) % N], c = pts[i], q = pts[(i + 1) % N], rr = Array.isArray(r) ? r[i] : r;
      if (!rr) { out.push(c.slice()); continue; }
      const d1 = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, d2 = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1, k1 = Math.min(rr, d1 / 2) / d1, k2 = Math.min(rr, d2 / 2) / d2;
      const a = [c[0] + (p[0] - c[0]) * k1, c[1] + (p[1] - c[1]) * k1], b = [c[0] + (q[0] - c[0]) * k2, c[1] + (q[1] - c[1]) * k2];
      out.push(...G.quad(a, c, b, n));
    }
    return out;
  };
  // jagged line (cracks / broken edges)
  G.jag = function (a, b, n, amp, rnd) {
    const out = [a.slice()], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    for (let i = 1; i < n; i++) { const t = i / n, o = (rnd() * 2 - 1) * amp; out.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o]); }
    out.push(b.slice());
    return out;
  };

  /* ---------------- Stroke font (for decals, "?" boxes, comic words) ---------------- */
  const O8 = [[0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1]];
  const P_ = [[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]];
  LAB.GLYPHS = {
    '0': [O8], '1': [[[1, 1], [2, 0], [2, 6]], [[1, 6], [3, 6]]], '2': [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [0, 6], [4, 6]]],
    '3': [[[0, 0], [4, 0], [2, 2.5], [3, 2.5], [4, 3.5], [4, 5], [3, 6], [1, 6], [0, 5]]], '4': [[[3, 6], [3, 0], [0, 4], [4, 4]]],
    '5': [[[4, 0], [0, 0], [0, 2.5], [3, 2.5], [4, 3.5], [4, 5], [3, 6], [0, 6]]], '6': [[[3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.5], [3, 2.5], [0, 2.5]]],
    '7': [[[0, 0], [4, 0], [1.5, 6]]], '8': [[[1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
    '9': [[[1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2.5], [1, 3.5], [4, 3.5]]],
    '?': [[[0, 1.3], [1, 0], [3, 0], [4, 1], [4, 2], [2, 3.3], [2, 4.2]], [[2, 5.8], [2, 6]]], '!': [[[2, 0], [2, 4]], [[2, 5.8], [2, 6]]],
    '+': [[[2, 1], [2, 5]], [[0, 3], [4, 3]]], '-': [[[0.5, 3], [3.5, 3]]], ' ': [], 'x': [[[0.5, 2], [3.5, 6]], [[3.5, 2], [0.5, 6]]],
    A: [[[0, 6], [2, 0], [4, 6]], [[0.7, 4], [3.3, 4]]], B: [[[0, 3], [3, 3], [4, 4], [4, 5], [3, 6], [0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
    C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]], D: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
    E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]], F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
    G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.5], [2.5, 3.5]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
    I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]], J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
    K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.6]], [[1.4, 2.4], [4, 6]]], L: [[[0, 0], [0, 6], [4, 6]]],
    M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]], N: [[[0, 6], [0, 0], [4, 6], [4, 0]]], O: [O8], P: [P_],
    Q: [O8, [[2.5, 4.5], [4, 6.2]]], R: [P_, [[2, 3], [4, 6]]],
    S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
    T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]], U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]], V: [[[0, 0], [2, 6], [4, 0]]],
    W: [[[0, 0], [1, 6], [2, 3], [3, 6], [4, 0]]], X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]], Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
    Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  };

  /* ---------------- Pen: records shapes under a transform stack ---------------- */
  class Pen {
    constructor(pal) { this.shapes = []; this.m = [1, 0, 0, 1, 0, 0]; this.st = []; this.pal = pal || {}; }
    save() { this.st.push(this.m.slice()); return this; }
    restore() { this.m = this.st.pop(); return this; }
    translate(x, y) { const m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; return this; }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a), m = this.m, [a0, b0, c0, d0] = m; m[0] = a0 * c + c0 * s; m[1] = b0 * c + d0 * s; m[2] = -a0 * s + c0 * c; m[3] = -b0 * s + d0 * c; return this; }
    scale(sx, sy = sx) { const m = this.m; m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; return this; }
    skewX(k) { const m = this.m; m[2] += m[0] * k; m[3] += m[1] * k; return this; }
    pt(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    get k() { const m = this.m; return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); }
    fill(pts, c, o) { if (!pts || pts.length < 3) return null; const s = Object.assign({ p: pts.map((q) => this.pt(q[0], q[1])), c }, o); this.shapes.push(s); return s; }
    line(pts, w, c, o) { if (!pts || !pts.length) return null; const s = Object.assign({ l: pts.map((q) => this.pt(q[0], q[1])), w: w * this.k, c }, o); this.shapes.push(s); return s; }
    ell(cx, cy, rx, ry, c, o, rot = 0) { return this.fill(G.ell(cx, cy, rx, ry, rot), c, o); }
    circ(cx, cy, r, c, o) { return this.fill(G.ell(cx, cy, r, r), c, o); }
    rect(x, y, w, h, c, o, r = 0) { return this.fill(G.rrect(x, y, w, h, r), c, o); }
    text(str, cx, cy, h, w, c, o) {
      str = String(str).toUpperCase(); const s = h / 6, adv = 5.6 * s, total = str.length * adv - 1.6 * s;
      let x = cx - total / 2;
      for (const ch of str) { for (const pl of LAB.GLYPHS[ch] || []) this.line(pl.map(([gx, gy]) => [x + gx * s, cy - h / 2 + gy * s]), w, c, o); x += adv; }
    }
    add(shapes) { for (const s of shapes) this.shapes.push(s); }
  }
  LAB.Pen = Pen;

  /* ---------------- Recipe registry ---------------- */
  LAB.recipes = [];
  LAB.byId = {};
  LAB.def = function (R) {
    R.params = R.params || [];
    if (!R.params.find((p) => p.k === 'seed')) R.params.push({ k: 'seed', t: 'seed' });
    LAB.recipes.push(R); LAB.byId[R.id] = R; return R;
  };
  LAB.randomParams = function (R, rnd) {
    const P = {};
    for (const p of R.params) {
      if (p.t === 'enum') P[p.k] = rnd.pick(p.o);
      else if (p.t === 'color') P[p.k] = rnd.pick(p.o || LAB.HUES);
      else if (p.t === 'int') P[p.k] = rnd.i(p.min, p.max);
      else if (p.t === 'num') { const st = p.step || 0.01; P[p.k] = Math.round(rnd.f(p.min, p.max) / st) * st; }
      else if (p.t === 'bool') P[p.k] = rnd.chance(p.p ?? 0.5);
      else if (p.t === 'seed') P[p.k] = rnd.i(1, 99999);
    }
    if (R.tweak) R.tweak(P, rnd);
    return P;
  };
  LAB.variant = function (R, i, salt = 0) {
    if (R.presets && i < R.presets.length && !salt) return Object.assign(LAB.defaults(R), R.presets[i]);
    return LAB.randomParams(R, LAB.rng(LAB.hash(R.id, i, salt)));
  };
  LAB.defaults = function (R) {
    const P = {};
    for (const p of R.params) {
      if ('d' in p) P[p.k] = p.d;
      else if (p.t === 'enum') P[p.k] = p.o[0];
      else if (p.t === 'color') P[p.k] = (p.o || LAB.HUES)[0];
      else if (p.t === 'int' || p.t === 'num') P[p.k] = p.t === 'int' ? Math.round((p.min + p.max) / 2) : (p.min + p.max) / 2;
      else if (p.t === 'bool') P[p.k] = false;
      else if (p.t === 'seed') P[p.k] = 1;
    }
    return P;
  };

  /* Easing helpers used by recipes/animation */
  LAB.ease = {
    out: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
    in: (t) => Math.pow(clamp(t, 0, 1), 2),
    inOut: (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    back: (t) => { t = clamp(t, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    pulse: (t, a, b) => (t < a || t > b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI)),
  };
})();
