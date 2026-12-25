/* Tanglewild: the valley. Everything here comes from the seed, so every player's page grows the same ground.
   No Math.random and no trig in anything the game depends on. */
(function (root) {
'use strict';
const SIZE = 224, N = 181, CELL = SIZE / (N - 1), DAM_H = 1.75;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash(x, y, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
function noise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v); }
function fbm(x, y, s, o) { let a = .5, f = 1, t = 0, n = 0; for (let i = 0; i < (o || 4); i++) { t += a * noise(x * f, y * f, s + i * 17); n += a; a *= .5; f *= 2.03; } return t / n; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---- shaping the land. A brush stroke is (tool, x, z, size) and nothing else, so replaying the same strokes
   in the same order gives every page the same valley. L.log keeps them all. ---- */
const BRUSH = [2.2, 3.6, 5.5], TL = ['raise', 'lower', 'smooth', 'level', 'water', 'dry', 'clover', 'sand', 'moss', 'frost', 'ember', 'gloam', 'wild'], NOPOOL = -1e4;
function shaping(L) {
  const h = L.h, wd = L.wd, M = N * N, base = Float32Array.from(h), g = L.g = new Uint8Array(M), pl = L.pl = new Float32Array(M).fill(NOPOOL); L.base = base; L.log = []; L.ver = 0;
  const cellOf = (x, z) => clamp(Math.round(z / CELL), 0, N - 1) * N + clamp(Math.round(x / CELL), 0, N - 1); L.cell = cellOf;
  L.ground = (x, z) => g[cellOf(x, z)]; L.poolAt = (x, z) => { const v = pl[cellOf(x, z)]; return v > NOPOOL ? v : null; };
  const each = (x, z, R, f) => { const i0 = Math.max(3, Math.ceil((x - R) / CELL)), i1 = Math.min(N - 4, Math.floor((x + R) / CELL)), j0 = Math.max(3, Math.ceil((z - R) / CELL)), j1 = Math.min(N - 4, Math.floor((z + R) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i * CELL - x, dz = j * CELL - z, d = Math.sqrt(dx * dx + dz * dz); if (d <= R) f(j * N + i, d); } }; L.each = each;
  const levelFor = (x, z, r) => { let b = null, bd = 1e9; each(x, z, r + 1, (q, d) => { if (pl[q] > NOPOOL && d < bd) { bd = d; b = pl[q]; } }); return b == null ? h[cellOf(x, z)] - .32 : b; };
  const canWet = (q) => wd[q] > 1.7;
  /* what a stroke would do: { area m2 changed, err } */
  L.look = (t, x, z, s) => {
    const r = BRUSH[s], T = TL[t]; let n = 0, err = '';
    if (t >= 6) { const v = t === 12 ? 0 : t - 5; each(x, z, r, (q) => { if (g[q] !== v && pl[q] === NOPOOL && wd[q] > .3) n++; }); }
    else if (T === 'water') { const lv = levelFor(x, z, r), y = h[cellOf(x, z)]; if (y - lv > 3.2) err = 'Too steep: this ground is far above the pool'; else if (lv - y > 1.4 && pl[cellOf(x, z)] === NOPOOL) err = 'Too steep: this ground is far below the pool'; else if (L.slope(x, z) > .62 && pl[cellOf(x, z)] === NOPOOL) err = 'Too steep for a pool: flatten it first'; else each(x, z, r, (q) => { if (pl[q] === NOPOOL && canWet(q)) n++; }); }
    else if (T === 'dry') each(x, z, r, (q) => { if (pl[q] > NOPOOL) n++; });
    else if (T === 'raise') each(x, z, r, (q) => { if (h[q] < base[q] + 8.9 && wd[q] > .6) n++; });
    else if (T === 'lower') each(x, z, r, (q) => { if (h[q] > base[q] - 3.9 && pl[q] === NOPOOL && wd[q] > .6) n++; });
    else { const c = h[cellOf(x, z)]; each(x, z, r, (q) => { if (pl[q] === NOPOOL && wd[q] > .6 && (T === 'smooth' || Math.abs(h[q] - c) > .06)) n++; }); }
    return { area: n * CELL * CELL, err };
  };
  const NB = [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1];
  /* water keeps to its banks, and gets deeper away from them */
  const settlePools = (x, z, R) => {
    each(x, z, R + 2.6, (q) => { if (pl[q] === NOPOOL) return; if (h[q] > pl[q] - .04) { pl[q] = NOPOOL; } });
    each(x, z, R + 2.6, (q) => { if (pl[q] === NOPOOL) return; for (const o of NB) { const p = q + o; if (pl[p] === NOPOOL && h[p] < pl[q] + .14) h[p] = pl[q] + .14; } });
  };
  const deepen = (x, z, R) => each(x, z, R, (q) => { if (pl[q] === NOPOOL) return; let e = 5; for (let k = 1; k <= 4 && e === 5; k++) for (const o of [-k, k, -k * N, k * N, k - k * N, k + k * N, -k - k * N, -k + k * N]) { const p = q + o; if (p < 0 || p >= M || pl[p] === NOPOOL) { e = k; break; } } const y = pl[q] - (.12 + .4 * e); if (y < h[q]) h[q] = y; });
  L.stroke = (t, x, z, s) => {
    const r = BRUSH[s], T = TL[t], soft = (d) => 1 - smooth(r * .35, r + .3, d), bank = (q) => smooth(.6, 3.2, wd[q]);
    if (t >= 6) { const v = t === 12 ? 0 : t - 5; each(x, z, r, (q) => { if (pl[q] === NOPOOL && wd[q] > .3) g[q] = v; }); }
    else if (T === 'raise') each(x, z, r + .3, (q, d) => { h[q] = Math.min(Math.max(h[q], base[q] + 9), h[q] + .42 * soft(d) * bank(q)); });
    else if (T === 'lower') each(x, z, r + .3, (q, d) => { if (pl[q] === NOPOOL) h[q] = Math.max(Math.min(h[q], base[q] - 4), h[q] - .42 * soft(d) * bank(q)); });
    else if (T === 'smooth') { const o = []; each(x, z, r + .3, (q, d) => { if (pl[q] === NOPOOL) o.push(q, h[q] + ((h[q - 1] + h[q + 1] + h[q - N] + h[q + N] + h[q - N - 1] + h[q - N + 1] + h[q + N - 1] + h[q + N + 1]) / 8 - h[q]) * .75 * soft(d) * bank(q)); }); for (let i = 0; i < o.length; i += 2) h[o[i]] = o[i + 1]; }
    else if (T === 'level') { const c = h[cellOf(x, z)]; each(x, z, r + .3, (q, d) => { if (pl[q] === NOPOOL) h[q] += (c - h[q]) * .5 * soft(d) * bank(q); }); }
    else if (T === 'dry') each(x, z, r, (q) => { if (pl[q] > NOPOOL) { h[q] = pl[q] + .14; pl[q] = NOPOOL; } });
    else if (T === 'water') {
      let lv = levelFor(x, z, r); const other = new Set(); each(x, z, r + 1.3, (q) => { if (pl[q] > NOPOOL && pl[q] !== lv) other.add(pl[q]); });
      if (other.size) { let lo = lv; for (const o of other) if (o < lo) lo = o; const st = [], seen = new Set(); each(x, z, r + 1.3, (q) => { if (pl[q] > NOPOOL && pl[q] !== lo) { st.push(q); seen.add(q); } }); while (st.length) { const q = st.pop(); pl[q] = lo; if (h[q] > lo - .5) h[q] = lo - .5; for (const o of NB) { const p = q + o; if (!seen.has(p) && pl[p] > NOPOOL && pl[p] !== lo) { seen.add(p); st.push(p); } } } lv = lo; }
      each(x, z, r, (q) => { if (canWet(q)) { pl[q] = lv; g[q] = 0; if (h[q] > lv - .5) h[q] = lv - .5; } });
      each(x, z, r + 3, (q, d) => { if (pl[q] === NOPOOL && canWet(q) && h[q] > lv + .5) h[q] = lerp(Math.min(h[q], lv + .3 + (d - r) * .55), h[q], smooth(r, r + 3, d)); }); deepen(x, z, r + 5.2);
    }
    settlePools(x, z, r); L.ver++; damCache_(L); };
  L.shape = (t, x, z, s) => { L.log.push([t, x, z, s]); L.stroke(t, x, z, s); };
  L.reset = () => { h.set(base); g.set(L.g0); pl.set(L.pl0); L.log = []; L.ver++; damCache_(L); };
}
const damCache_ = (L) => { if (L.damCache) L.damCache.clear(); };

/* the lands: the Heartmeadow in the middle and seven wild ones round it, in an order the seed decides. Centres are written out so that no page needs trig. */
const REG = ['meadow', 'water', 'marsh', 'sand', 'frost', 'ember', 'gloam', 'sky'], RING = [[1, 0], [.6235, .7818], [-.2225, .9749], [-.901, .4339], [-.901, -.4339], [-.2225, -.9749], [.6235, -.7818]], NATIVE = [1, 3, 3, 2, 4, 5, 6, 1], COVER = [.6, .58, .4, .37, .37, .39, .39, .56];
function lands(L, r) {
  const seed = L.seed, ord = [1, 2, 3, 4, 5, 6, 7]; for (let k = 0; k < 60; k++) { for (let i = 6; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = ord[i]; ord[i] = ord[j]; ord[j] = t; } const a = ord.indexOf(4), b = ord.indexOf(5), d = Math.abs(a - b); if (d !== 1 && d !== 6) break; }
  L.regC = [{ x: SIZE / 2, z: SIZE / 2 }]; ord.forEach((g, i) => { L.regC[g] = { x: SIZE / 2 + RING[i][0] * 80, z: SIZE / 2 + RING[i][1] * 80 }; });
  const reg = L.reg = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x0 = i * CELL, z0 = j * CELL, x = x0 + (fbm(x0 / 24, z0 / 24, seed + 700, 3) - .5) * 34, z = z0 + (fbm(x0 / 24, z0 / 24, seed + 740, 3) - .5) * 34; let b = 0; if ((x - SIZE / 2) ** 2 + (z - SIZE / 2) ** 2 > 57 * 57) { let bd = 1e9; for (let g = 1; g < 8; g++) { const c = L.regC[g], d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; b = g; } } } reg[j * N + i] = b; }
  L.regAt = (x, z) => reg[clamp(Math.round(z / CELL), 0, N - 1) * N + clamp(Math.round(x / CELL), 0, N - 1)];
}
/* the High Shelf is all round hills */
function hills(L, r) { for (let k = 0, n = 0; k < 300 && n < 6; k++) { const x = 26 + r() * (SIZE - 52), z = 26 + r() * (SIZE - 52), R = 11 + r() * 5, H = 4.5 + r() * 2.5; if (L.regAt(x, z) !== 7 || L.wd[Math.round(z / CELL) * N + Math.round(x / CELL)] < R * .8) continue; n++; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.sqrt((i * CELL - x) ** 2 + (j * CELL - z) ** 2); if (d < R) { const q = j * N + i; L.h[q] += H * (1 - smooth(R * .25, R, d)) * smooth(1, 7, L.wd[q]); } } } }
/* each land has its own ground, and the wet ones have pools */
function nativeGround(L, r) {
  L.lakes = []; const dig = (g, n, R) => { for (let k = 0, m = 0; k < 900 && m < n; k++) { const x = 22 + r() * (SIZE - 44), z = 22 + r() * (SIZE - 44); if (L.regAt(x, z) !== g || L.water(x, z) < R + 2.5 || L.slope(x, z) > .36 || L.edge(x, z) < 21 || L.lakes.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 17 * 17)) continue; m++; L.lakes.push({ x, z, r: R, g }); L.stroke(4, x, z, 2); for (let i = 0; i < 2; i++) { const a = x + (r() - .5) * 8, b = z + (r() - .5) * 8; if (L.water(a, b) > 8) L.stroke(4, a, b, r() < .5 ? 2 : 1); } } }; dig(1, 9, 6); dig(2, 4, 5);
  for (let q = 0; q < N * N; q++) { const x = (q % N) * CELL, z = ((q / N) | 0) * CELL, g = L.reg[q]; if (L.pl[q] > NOPOOL || L.wd[q] < .5 || L.edge(x, z) < 3 || L.h[q] > 26) continue; if (fbm(x / 15, z / 15, L.seed + 800 + g, 3) > COVER[g]) L.g[q] = NATIVE[g]; }
  L.base.set(L.h); L.g0 = Uint8Array.from(L.g); L.pl0 = Float32Array.from(L.pl); L.log = []; L.ver = 0;
}
function make(seed) {
  const L = { seed, SIZE, N, CELL }, r = rng(seed * 7919 + 13);
  /* 1. the river, north to south, and the streams that join it */
  const river = { w: 4.4, pts: [], main: true };
  for (let z = -6; z <= SIZE + 6; z += 3) {
    const x = SIZE / 2 + (fbm(z / 62, 3.3, seed, 2) - .5) * 92 + (noise(z / 21, 9.1, seed + 5) - .5) * 13;
    river.pts.push({ x, z, y: 0 });
  }
  const nr = river.pts.length;
  river.pts.forEach((p, i) => { p.y = 12 - 9 * (i / (nr - 1)); });
  const streams = [river]; let side = r() < .5 ? 1 : -1;
  const joins = 6;
  for (let k = 0; k < joins; k++) {
    const jz = 24 + (SIZE - 44) * ((k + .25 + r() * .5) / joins), j = Math.round((jz + 6) / 3), J = river.pts[j], S = { w: 1.55, pts: [] };
    const ex = side > 0 ? SIZE - 10 : 10, len = Math.abs(ex - J.x), n = Math.max(10, Math.round(len / 3)), drift = -10 - r() * 26, s2 = seed + 40 + k * 7;
    for (let i = 0; i <= n; i++) {
      const t = i / n, env = smooth(0, .18, t);
      S.pts.push({ x: lerp(J.x, ex, t), z: J.z + drift * t + (noise(t * 5.2, k * 3.1, s2) - .5) * 24 * env, y: J.y + .15 + 2.3 * smooth(.03, .2, t) * (.4 + r() * 0) + (3.2 + 1.2 * noise(k, 1, s2)) * t + 9 * smooth(.72, 1, t) });
    }
    S.pts.reverse(); // source first, like the river
    streams.push(S); side = -side; if (r() < .18) side = -side;
  }
  L.streams = streams;
  /* 2. distance to each stretch of water, then the ground from it */
  const h = new Float32Array(N * N), wd = new Float32Array(N * N).fill(1e9), rd = new Float32Array(N * N).fill(1e9), wl = new Float32Array(N * N);
  const seg = (S, x, z) => { let bd = 1e9, by = 0, bi = 0; const P = S.pts; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (Math.abs(a.z - z) > bd + 6 && Math.abs(a.x - x) > bd + 6) continue; const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1), px = a.x + dx * t - x, pz = a.z + dz * t - z, d = Math.sqrt(px * px + pz * pz); if (d < bd) { bd = d; by = lerp(a.y, b.y, t); bi = i + t; } } return [bd, by, bi]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL, z = j * CELL, q = j * N + i; let H = 1e9, near = 1e9, lvl = 0;
    const roll = .7 + fbm(x / 45, z / 45, seed + 90, 2) * .9;
    for (const S of streams) {
      const [d, y, bi] = seg(S, x, z), w = S.w, e = Math.max(0, d - w);
      let hh = d < w * 1.35 ? y - (S.main ? 1.15 : .6) + (S.main ? 1.5 : .95) * smooth(w * .25, w * 1.35, d) : y + (S.main ? .35 : .35);
      hh += (.042 * e + .0021 * e * e * (S.main ? .55 : 1)) * roll;
      if (!S.main) { const k = streams.indexOf(S), pin = smooth(.5, .72, noise(bi * .23, k * 5.7, seed + 60)) * smooth(0, 3, S.pts.length - 1 - bi); hh += pin * (.4 + 2.2 * smooth(.4, 7, e)); } // narrows: where a short dam holds a lot of water
      if (hh < H) H = hh;
      if (d - w < near) { near = d - w; lvl = y; }
      if (S.main) rd[q] = d - w;
    }
    wd[q] = near; wl[q] = lvl;
    const off = smooth(2, 16, near), b = Math.min(x, z, SIZE - x, SIZE - z);
    H += (fbm(x / 26, z / 26, seed + 7, 4) - .42) * 5.2 * off + (fbm(x / 9, z / 9, seed + 8, 2) - .5) * .8 * smooth(1, 6, near);
    const rim = smooth(24, 2, b) * smooth(2, 14, rd[q]);
    H += rim * (9 + 12 * fbm(x / 17, z / 17, seed + 30, 3));
    h[q] = H;
  }
  L.h = h; L.wd = wd; L.rd = rd; L.wl = wl;
  const samp = (A, x, z) => { const fx = clamp(x / CELL, 0, N - 1.001), fz = clamp(z / CELL, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = j * N + i; return lerp(lerp(A[q], A[q + 1], u), lerp(A[q + N], A[q + N + 1], u), v); };
  L.at = (x, z) => samp(h, x, z);
  L.water = (x, z) => samp(wd, x, z);      // metres to the nearest stream or river edge (below 0: in it)
  L.riverD = (x, z) => samp(rd, x, z);
  L.slope = (x, z) => { const a = (L.at(x + 1.5, z) - L.at(x - 1.5, z)) / 3, b = (L.at(x, z + 1.5) - L.at(x, z - 1.5)) / 3; return Math.sqrt(a * a + b * b); };
  L.edge = (x, z) => Math.min(x, z, SIZE - x, SIZE - z);
  lands(L, r); hills(L, r); shaping(L);
  L.open = (x, z) => L.edge(x, z) > 15 && L.slope(x, z) < .62;
  /* 3. where a beaver would build: a short dam on a small stream that floods the most ground */
  L.flood = (si, pi) => {
    const S = streams[si], p = S.pts[pi], q = S.pts[pi + 1] || S.pts[pi - 1], o = S.pts[pi - 1]; if (!o || !S.pts[pi + 1]) return null;
    let fx = q.x - o.x, fz = q.z - o.z; const fl = Math.sqrt(fx * fx + fz * fz); fx /= fl; fz /= fl;
    const level = p.y + DAM_H, cells = [], seen = new Set(), st = [];
    const ci = Math.round((p.x - fx * 1.6) / CELL), cj = Math.round((p.z - fz * 1.6) / CELL); st.push(cj * N + ci); seen.add(cj * N + ci);
    let lo = 0, hi = 0;
    while (st.length) {
      const c = st.pop(), i = c % N, j = (c / N) | 0; if (i < 2 || j < 2 || i > N - 3 || j > N - 3) continue;
      const x = i * CELL - p.x, z = j * CELL - p.z, along = x * fx + z * fz; if (along > -.2) continue;
      if (h[c] >= level - .04) continue; if (rd[c] < 1) continue;
      cells.push(c); if (cells.length > 900) return null;
      if (along > -1.8) { const s = -x * fz + z * fx; if (s < lo) lo = s; if (s > hi) hi = s; }
      for (const n of [c - 1, c + 1, c - N, c + N]) if (!seen.has(n)) { seen.add(n); st.push(n); }
    }
    if (hi - lo > 19 || cells.length < 14) return null;
    cells.sort((a, b) => a - b);
    return { si, pi, x: p.x, z: p.z, fx, fz, y: level, bed: p.y, lo: lo - 1.2, hi: hi + 1.2, cells, area: cells.length * CELL * CELL };
  };
  const damCache = L.damCache = new Map();
  const floodC = (si, pi) => { const k = si * 1000 + pi; if (!damCache.has(k)) damCache.set(k, L.flood(si, pi)); return damCache.get(k); };
  L.floodC = floodC;
  L.damSite = (x, z, reach, taken, fine) => { let best = null, bs = -1; for (let si = 1; si < streams.length; si++) { const P = streams[si].pts; for (let pi = 2; pi < P.length - 2; pi++) { const d = Math.sqrt((P[pi].x - x) ** 2 + (P[pi].z - z) ** 2); if (d > (reach || 13)) continue; if (taken && taken(P[pi].x, P[pi].z)) continue; const f = floodC(si, pi); if (!f) continue; const s = f.area - d * 1.5; if (s > bs && (!fine || fine(f))) { bs = s; best = f; } } } return best; };
  nativeGround(L, r);
  /* 4. scenery, seed flowers, old stones, starts, fords */
  L.trees = []; L.rocks = []; L.ferns = [];
  for (let k = 0; k < 5200 && L.trees.length < 760; k++) {
    const x = 5 + r() * (SIZE - 10), z = 5 + r() * (SIZE - 10), e = L.edge(x, z), d = fbm(x / 30, z / 30, seed + 200, 3), y = L.at(x, z), w = L.water(x, z);
    if (w < 1.6 || d < .5 - .3 * smooth(26, 6, e) || (e > 24 && r() > (d - .47) * 6)) continue;
    const rg = L.regAt(x, z); if (L.poolAt(x, z) != null || r() < [0, .3, .1, .86, .35, .9, 0, .4][rg]) continue;
    let ok = true; for (let q = L.trees.length - 1; q >= 0 && q > L.trees.length - 760; q--) { const t = L.trees[q]; if ((t.x - x) ** 2 + (t.z - z) ** 2 < 5.3) { ok = false; break; } } if (!ok) continue;
    const pine = noise(x / 22, z / 22, seed + 300) + smooth(30, 8, e) * .5 > .52 + (w < 9 ? .3 : 0);
    L.trees.push({ x, z, y, k: pine || rg === 4 ? 0 : (r() < .3 ? 2 : 1), s: .75 + r() * .6, a: r() * 6.28 });
  }
  for (let k = 0; k < 330; k++) { const x = 6 + r() * (SIZE - 12), z = 6 + r() * (SIZE - 12), w = L.water(x, z); if (L.poolAt(x, z) != null || w < -.2 || (w > 3 && r() < .55 && L.edge(x, z) > 22)) continue; L.rocks.push({ x, z, y: L.at(x, z), k: (r() * 3) | 0, s: .35 + r() * r() * 1.5, a: r() * 6.28 }); }
  const far = (list, x, z, d) => list.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > d * d);
  L.motes = []; for (let k = 0; k < 9000 && L.motes.length < 96; k++) { const x = 16 + r() * (SIZE - 32), z = 16 + r() * (SIZE - 32); if (L.poolAt(x, z) == null && L.water(x, z) > 1.2 && L.slope(x, z) < .6 && far(L.motes, x, z, 11)) L.motes.push({ x, z }); }
  L.shrines = []; for (let D = 78; L.shrines.length < 5; D -= 3) for (let k = 0; k < 400 && L.shrines.length < 5; k++) { const x = 24 + r() * (SIZE - 48), z = 24 + r() * (SIZE - 48); if (L.poolAt(x, z) == null && L.water(x, z) > 8 && L.slope(x, z) < .4 && far(L.shrines, x, z, D)) L.shrines.push({ x, z }); }
  L.starts = []; const c4 = [[.35, .35], [.65, .65], [.65, .35], [.35, .65]];
  for (const [u, v] of c4) { let b = null, bs = -1e9; for (let k = 0; k < 160; k++) { const x = u * SIZE + (r() - .5) * 40, z = v * SIZE + (r() - .5) * 40; if (!L.open(x, z) || L.regAt(x, z) || L.water(x, z) < 3 || !far(L.starts, x, z, 50)) continue; const f = L.damSite(x, z, 20), s = -L.slope(x, z) * 20 - Math.abs(L.water(x, z) - 8) + (f ? 14 + Math.min(12, f.area / 25) : 0); if (s > bs) { bs = s; b = { x, z }; } } L.starts.push(b || { x: u * SIZE, z: v * SIZE }); }
  L.fords = []; for (let k = 0; k < 5; k++) { const i = Math.round((nr - 8) * (k + .7) / 5) + 2, p = river.pts[i], q = river.pts[i + 1]; const dx = q.x - p.x, dz = q.z - p.z, l = Math.sqrt(dx * dx + dz * dz); L.fords.push({ x: p.x, z: p.z, y: p.y, nx: -dz / l, nz: dx / l }); }
  L.onFord = (x, z) => L.fords.some((f) => { const dx = x - f.x, dz = z - f.z; return Math.abs(dx * f.nx + dz * f.nz) < 8 && Math.abs(-dx * f.nz + dz * f.nx) < 2; });
  return L;
}
const api = { REG, NATIVE, BRUSH, NOPOOL, make, SIZE, N, CELL, DAM_H, rng, noise, fbm, hash, clamp, lerp, smooth };
root.TWLand = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
