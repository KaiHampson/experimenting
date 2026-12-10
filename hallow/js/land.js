/* land.js: one continuous island for a terrain strategy game. It generates the ground, then reads it the way water
   would: the sea, lakes, rivers, the drainage basins that become regions, the borders and passes between them, and the
   peaks. It also edits the ground (raise, lower, smooth) so rivers and borders move when the land does.
   Pure JavaScript with no dependencies (UMD): window.LAND in a page, require('./land.js') in Node.

   Coordinates: a square grid of N x N cells (gx, gy), cell i = gy * N + gx. World x and z run from -size/2 to size/2;
   heights h are unitless with sea level at 0 and the highest summit near 1. World y = h * HS. Real-world readouts
   use L.km (map width) and L.metres (the height of h = 1). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LAND = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SQ2 = Math.SQRT2;
  const NX = [1, -1, 0, 0, 1, 1, -1, -1], NY = [0, 0, 1, -1, 1, -1, 1, -1], ND = [1, 1, 1, 1, SQ2, SQ2, SQ2, SQ2];
  const BIOMES = ['Deep sea', 'Sea', 'Shallows', 'Lake', 'Beach', 'Marsh', 'Meadow', 'Forest', 'Heath', 'Rock', 'Snow'];
  const B = { DEEP: 0, SEA: 1, SHALLOW: 2, LAKE: 3, BEACH: 4, MARSH: 5, MEADOW: 6, FOREST: 7, HEATH: 8, ROCK: 9, SNOW: 10 };

  /* ---------- small maths ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function rng(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash() { let h = 2166136261; for (let k = 0; k < arguments.length; k++) { h ^= arguments[k] | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return h >>> 0; }

  // seeded 2D gradient noise, roughly -0.7..0.7
  function noise2(seed) {
    const r = rng(seed), perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256), p = [];
    for (let i = 0; i < 256; i++) p.push(i);
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    return function (x, y) {
      const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, xi = X & 255, yi = Y & 255;
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const k00 = perm[perm[xi] + yi], k10 = perm[perm[xi + 1] + yi], k01 = perm[perm[xi] + yi + 1], k11 = perm[perm[xi + 1] + yi + 1];
      const a = gx[k00] * fx + gy[k00] * fy, b = gx[k10] * (fx - 1) + gy[k10] * fy;
      const c = gx[k01] * fx + gy[k01] * (fy - 1), d = gx[k11] * (fx - 1) + gy[k11] * (fy - 1);
      const ab = a + u * (b - a);
      return ab + v * (c + u * (d - c) - ab);
    };
  }
  function fbm(nz, x, y, oct) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += nz(x * f, y * f) * a; f *= 2.02; a *= 0.5; } return s; }
  function ridged(nz, x, y, oct) {
    let s = 0, a = 0.5, f = 1, w = 1, norm = 0;
    for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(nz(x * f, y * f)) * 1.7; if (v < 0) v = 0; v *= v * w; w = Math.min(1, v * 2.2); s += v * a; norm += a; f *= 2.03; a *= 0.5; }
    return s / norm;
  }

  /* ---------- a binary min-heap of (key, cell) ---------- */
  function Heap(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  Heap.prototype.push = function (key, val) {
    let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= key) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = key; this.v[i] = val;
  };
  Heap.prototype.pop = function () {
    const top = this.v[0], n = --this.n, key = this.k[n], val = this.v[n];
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= key) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; }
    this.k[i] = key; this.v[i] = val;
    return top;
  };

  /* ---------- water: the sea, then where every drop of rain goes ---------- */
  // the sea is every cell below 0 that connects to the map edge
  function oceanMask(N, h) {
    const n = N * N, sea = new Uint8Array(n), q = new Int32Array(n);
    let qh = 0, qt = 0;
    for (let i = 0; i < N; i++) for (const c of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (h[c] < 0 && !sea[c]) { sea[c] = 1; q[qt++] = c; }
    while (qh < qt) {
      const i = q[qh++], x = i % N, y = (i / N) | 0;
      for (let k = 0; k < 8; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (!sea[j] && h[j] < 0) { sea[j] = 1; q[qt++] = j; } }
    }
    return sea;
  }
  // Priority flood from the coast: w is the ground with every hollow filled to its spill height (a lake, if deep enough),
  // rec is each land cell's steepest way down on w, order lists land cells from the sea upwards (receivers first).
  function route(N, h, sea) {
    const n = N * N, w = new Float32Array(n), rec = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap = new Heap(n);
    const order = new Int32Array(n);
    for (let i = 0; i < n; i++) if (sea[i]) { done[i] = 1; w[i] = 0; }
    for (let i = 0; i < n; i++) {
      if (!sea[i]) continue;
      const x = i % N, y = (i / N) | 0;
      for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx >= 0 && ny >= 0 && nx < N && ny < N && !sea[ny * N + nx]) { heap.push(0, i); break; } }
    }
    let m = 0;
    while (heap.n) {
      const i = heap.pop(), x = i % N, y = (i / N) | 0, wi = w[i];
      if (!sea[i]) order[m++] = i;
      for (let k = 0; k < 8; k++) {
        const nx = x + NX[k], ny = y + NY[k];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx;
        if (done[j]) continue;
        done[j] = 1;
        const wj = Math.max(h[j], wi + 1e-5 * ND[k]);
        w[j] = wj; heap.push(wj, j);
      }
    }
    for (let t = 0; t < m; t++) {
      const i = order[t], x = i % N, y = (i / N) | 0;
      let best = -1, bs = 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + NX[k], ny = y + NY[k];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx, s = (w[i] - w[j]) / ND[k];
        if (s > bs) { bs = s; best = j; }
      }
      rec[i] = best;
    }
    return { w, rec, order: order.subarray(0, m), m };
  }
  function accumulate(n, R, sea) {
    const A = new Float32Array(n);
    for (let t = 0; t < R.m; t++) A[R.order[t]] = 1;
    for (let t = R.m - 1; t >= 0; t--) { const i = R.order[t], r = R.rec[i]; if (r >= 0 && !sea[r]) A[r] += A[i]; }
    return A;
  }

  /* ---------- generation ---------- */
  function create(seed, o = {}) {
    const N = o.N || 161;
    const L = { seed: seed >>> 0, N, size: o.size || 100, HS: o.HS || 7.5, km: o.km || 40, metres: o.metres || 1500, ver: 0 };
    L.cell = L.size / (N - 1);
    L.h = new Float32Array(N * N);
    generate(L);
    analyse(L, o);
    return L;
  }
  function generate(L) {
    const { N, h, seed } = L, r = rng(hash(seed, 11));
    const nb = noise2(hash(seed, 1)), nw = noise2(hash(seed, 2)), nm = noise2(hash(seed, 3)), nz = noise2(hash(seed, 4)), nq = noise2(hash(seed, 5));
    const ang = r() * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang), stretch = 0.7 + r() * 0.28;
    const ox = r() * 100, oy = r() * 100, ridgeAng = r() * Math.PI, rc = Math.cos(ridgeAng), rs = Math.sin(ridgeAng);
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
      const u = (gx / (N - 1)) * 2 - 1, v = (gy / (N - 1)) * 2 - 1;
      const wx = u + 0.3 * fbm(nw, u * 1.6 + ox, v * 1.6 + oy, 4), wy = v + 0.3 * fbm(nw, u * 1.6 + oy + 31, v * 1.6 + ox - 17, 4);
      const ru = wx * ca - wy * sa, rv = (wx * sa + wy * ca) / stretch, d = Math.sqrt(ru * ru + rv * rv);
      const island = 1 - smooth(0.42, 1.12, d);
      const base = fbm(nb, wx * 2.3 + ox, wy * 2.3 + oy, 5);
      // mountains rise in bands across the island, so ranges divide it into valleys
      const zone = smooth(-0.08, 0.32, fbm(nz, wx * 1.2 + oy, wy * 1.2 - ox, 3) + 0.18 * Math.cos((wx * rc + wy * rs) * 4.2 + ox));
      const ridge = ridged(nm, wx * 1.9 + ox, wy * 1.9 + oy, 5);
      let e = -0.3 + island * 0.56 + base * 0.3 + ridge * zone * island * 0.55;
      const edge = Math.min(gx, gy, N - 1 - gx, N - 1 - gy) / (N * 0.07);
      e = Math.min(e, -0.25 + smooth(0, 1, edge) * 3);
      h[gy * N + gx] = e;
    }
    normalise(L);
    erode(L, 14, 0.0045);
    normalise(L);
    // mostly low, gentle land: the curve keeps the summits but lowers everything below them
    for (let i = 0; i < h.length; i++) if (h[i] > 0) h[i] = Math.pow(h[i], 1.55);
    // rain varies across the island: a fixed noise field the moisture map starts from
    L.rain = new Float32Array(N * N);
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) L.rain[gy * N + gx] = fbm(nq, (gx / N) * 3.1 + ox, (gy / N) * 3.1 + oy, 4);
  }
  // land tops out at 1 and the sea floor stops at -0.55
  function normalise(L) {
    const h = L.h; let mx = 1e-6;
    for (let i = 0; i < h.length; i++) if (h[i] > mx) mx = h[i];
    for (let i = 0; i < h.length; i++) h[i] = h[i] > 0 ? h[i] / mx : Math.max(-0.55, h[i] * 1.3);
  }
  // implicit stream-power erosion: rivers cut valleys in proportion to the water they carry
  function erode(L, iters, K) {
    const { N, h } = L, n = N * N;
    for (let it = 0; it < iters; it++) {
      const sea = oceanMask(N, h), R = route(N, h, sea), A = accumulate(n, R, sea);
      for (let t = 0; t < R.m; t++) {
        const i = R.order[t], r = R.rec[i]; if (r < 0) continue;
        const hr = sea[r] ? 0 : h[r]; if (h[i] <= hr) continue;
        const d = (i % N !== r % N && ((i / N) | 0) !== ((r / N) | 0)) ? SQ2 : 1, f = (K * Math.sqrt(A[i])) / d;
        h[i] = (h[i] + f * hr) / (1 + f);
      }
      // a little hillslope creep, so the valleys get soft sides
      const c = h.slice();
      for (let gy = 1; gy < N - 1; gy++) for (let gx = 1; gx < N - 1; gx++) {
        const i = gy * N + gx; if (c[i] <= 0) continue;
        h[i] = c[i] * 0.84 + (c[i - 1] + c[i + 1] + c[i - N] + c[i + N]) * 0.04;
      }
    }
  }

  /* ---------- reading the land: lakes, rivers, regions, borders, passes, peaks, climate ---------- */
  const LAKE_DEPTH = 0.004, SLOPE_HS = 18;
  function analyse(L, o = {}) {
    const { N, h } = L, n = N * N, t0 = now();
    const sea = oceanMask(N, h), R = route(N, h, sea), A = accumulate(n, R, sea), m = R.m, rec = R.rec, order = R.order;
    Object.assign(L, { sea, w: R.w, rec, order, nLand: m, A });
    const names = namer(L.seed);

    // lakes: filled hollows at least a few cells across
    const lake = new Int16Array(n).fill(-1), seen = new Uint8Array(n), lakes = [];
    for (let t = 0; t < m; t++) {
      const s = order[t]; if (seen[s] || R.w[s] - h[s] < LAKE_DEPTH) continue;
      const cells = [s]; seen[s] = 1;
      for (let q = 0; q < cells.length; q++) {
        const i = cells[q], x = i % N, y = (i / N) | 0;
        for (let k = 0; k < 8; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (!seen[j] && !sea[j] && R.w[j] - h[j] >= LAKE_DEPTH * 0.2) { seen[j] = 1; cells.push(j); } }
      }
      if (cells.length < 6) continue;
      let lv = 0, sx = 0, sy = 0; for (const i of cells) { lv = Math.max(lv, R.w[i]); sx += i % N; sy += (i / N) | 0; }
      const id = lakes.length; for (const i of cells) lake[i] = id;
      const cx = sx / cells.length, cy = sy / cells.length, at = nearestOf(N, cells, cx, cy);
      lakes.push({ id, cells: cells.length, level: lv, cell: at, name: names.get('lake', hash(L.seed, Math.round(cx / 10), Math.round(cy / 10))) });
    }

    // rivers: every cell with enough water upstream, split into a main stem and its tributaries
    const T = o.riverT || Math.max(24, m * 0.0032), head = new Int32Array(n).fill(-1), next = new Int32Array(n).fill(-1);
    for (let t = 0; t < m; t++) { const i = order[t], r = rec[i]; if (r >= 0 && !sea[r]) { next[i] = head[r]; head[r] = i; } }
    const rivers = [], riverOf = new Int16Array(n).fill(-1), stack = [];
    for (let t = 0; t < m; t++) { const i = order[t]; if (sea[rec[i]] && A[i] >= T) stack.push(i, -1); }
    while (stack.length) {
      const parent = stack.pop(), start = stack.pop(), id = rivers.length, cells = [start];
      let cur = start;
      for (;;) {
        let best = -1, bA = -1;
        for (let c = head[cur]; c !== -1; c = next[c]) if (A[c] >= T && A[c] > bA) { bA = A[c]; best = c; }
        if (best < 0) break;
        for (let c = head[cur]; c !== -1; c = next[c]) if (c !== best && A[c] >= T) stack.push(c, id);
        cells.push(best); cur = best;
      }
      cells.reverse();
      for (const c of cells) if (riverOf[c] < 0 && lake[c] < 0) riverOf[c] = id;
      rivers.push({ id, parent, cells, end: rec[start], flow: A[start], len: cells.length, name: '' });
    }
    // name the big ones, largest first
    const big = rivers.filter((r) => r.len >= 14 && r.flow >= T * 3).sort((a, b) => b.flow - a.flow).slice(0, 12);
    for (const r of big) { const c = r.cells[r.cells.length - 1]; r.name = names.get('river', hash(L.seed, Math.round((c % N) / 8), Math.round(c / N / 8))); }

    // regions: drainage basins, split where too big and merged where too small
    const regionTarget = o.regions || 12, target = m / regionTarget;
    const root = new Uint8Array(n);
    for (let t = 0; t < m; t++) { const i = order[t]; if (sea[rec[i]]) root[i] = 1; }
    const LA = new Float32Array(n), lab = new Int32Array(n);
    const local = () => {
      LA.fill(0);
      for (let t = m - 1; t >= 0; t--) { const i = order[t]; LA[i] += 1; if (!root[i] && rec[i] >= 0 && !sea[rec[i]]) LA[rec[i]] += LA[i]; }
      for (let t = 0; t < m; t++) { const i = order[t]; lab[i] = root[i] ? i : lab[rec[i]]; }
    };
    local();
    for (let it = 0; it < 40; it++) {
      let bigR = -1, bigS = 0;
      for (let t = 0; t < m; t++) { const i = order[t]; if (root[i] && LA[i] > bigS) { bigS = LA[i]; bigR = i; } }
      if (bigS <= target * 1.55) break;
      let best = -1, bv = 0;
      for (let t = 0; t < m; t++) { const j = order[t]; if (lab[j] !== bigR || j === bigR || lake[j] >= 0) continue; const v = Math.min(LA[j], bigS - LA[j]); if (v > bv) { bv = v; best = j; } }
      if (best < 0 || bv < target * 0.3) break;
      root[best] = 1; local();
    }
    const region = new Int16Array(n).fill(-1), keep = [];
    for (let t = 0; t < m; t++) { const i = order[t]; if (root[i] && LA[i] >= target * 0.32) { region[i] = keep.length; keep.push(i); } }
    for (let t = 0; t < m; t++) { const i = order[t]; const r = region[lab[i]]; if (r >= 0) region[i] = r; }
    // small coastal basins join whichever region reaches them first over land
    {
      const q = []; for (let t = 0; t < m; t++) if (region[order[t]] >= 0) q.push(order[t]);
      for (let qh = 0; qh < q.length; qh++) {
        const i = q[qh], x = i % N, y = (i / N) | 0;
        for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (!sea[j] && region[j] < 0) { region[j] = region[i]; q.push(j); } }
      }
      // islets out of reach become their own region
      for (let t = 0; t < m; t++) {
        const s = order[t]; if (region[s] >= 0) continue;
        const id = keep.length, cells = [s]; region[s] = id; keep.push(s);
        for (let qh = 0; qh < cells.length; qh++) { const i = cells[qh], x = i % N, y = (i / N) | 0; for (let k = 0; k < 8; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (!sea[j] && region[j] < 0) { region[j] = id; cells.push(j); } } }
      }
    }
    const regions = keep.map((r, id) => ({ id, outflow: r, coastal: !!sea[rec[r]], cells: 0, summit: -1, label: -1, rivers: [], neighbours: [], passes: [], color: 0, name: '' }));
    for (let t = 0; t < m; t++) { const i = order[t], g = regions[region[i]]; g.cells++; if (g.summit < 0 || h[i] > h[g.summit]) g.summit = i; }
    // label point: the cell deepest inside each region
    {
      const d = new Int32Array(n).fill(-1), q = [];
      for (let t = 0; t < m; t++) {
        const i = order[t], x = i % N, y = (i / N) | 0;
        for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; const j = ny * N + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || region[j] !== region[i]) { d[i] = 0; q.push(i); break; } }
      }
      for (let qh = 0; qh < q.length; qh++) {
        const i = q[qh], x = i % N, y = (i / N) | 0;
        for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (d[j] < 0 && region[j] === region[i]) { d[j] = d[i] + 1; q.push(j); } }
      }
      for (let t = 0; t < m; t++) { const i = order[t], g = regions[region[i]]; if (g.label < 0 || d[i] > d[g.label]) g.label = i; }
    }
    for (const r of rivers) if (r.name) { const c = r.cells[r.cells.length - 1]; regions[region[c]].rivers.push(r.id); }

    // borders between regions, traced along cell edges and smoothed; passes are the lowest crossing of each border
    const dS = chamfer(N, sea), { borders, passes } = traceBorders(L, region, rec, dS);
    for (const b of borders) if (!regions[b.a].neighbours.includes(b.b)) { regions[b.a].neighbours.push(b.b); regions[b.b].neighbours.push(b.a); }
    passes.forEach((p, k) => { regions[p.a].passes.push(k); regions[p.b].passes.push(k); });
    colourRegions(regions);
    for (const g of regions) g.name = names.get(g.cells < target * 0.25 && g.coastal ? 'isle' : 'region', hash(L.seed, Math.round((g.outflow % N) / 9), Math.round(g.outflow / N / 9)));

    // peaks, with prominence: how far you must come down before you can climb to anything higher
    const peaks = findPeaks(L, sea, names);
    for (const p of peaks) p.region = region[p.cell];
    for (const p of passes) p.name = names.get(p.gate ? 'ford' : 'pass', hash(L.seed, Math.round(p.x / 7), Math.round(p.y / 7)));

    // climate: slope, distance to water, moisture, then a biome for every cell
    const slope = new Float32Array(n), k = SLOPE_HS / (2 * L.cell); // measured at a fixed scale, so drawing the island flatter doesn't change its rock
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
      const i = gy * N + gx, xa = gx > 0 ? i - 1 : i, xb = gx < N - 1 ? i + 1 : i, ya = gy > 0 ? i - N : i, yb = gy < N - 1 ? i + N : i;
      slope[i] = Math.hypot((Math.max(h[xb], 0) - Math.max(h[xa], 0)) * k, (Math.max(h[yb], 0) - Math.max(h[ya], 0)) * k);
    }
    const fresh = new Uint8Array(n); for (let i = 0; i < n; i++) if (lake[i] >= 0 || (riverOf[i] >= 0 && A[i] > T * 1.5)) fresh[i] = 1;
    const dW = chamfer(N, fresh);
    const moist = new Float32Array(n), biome = new Uint8Array(n), forest = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const hh = h[i], gy = (i / N) | 0;
      if (sea[i]) { biome[i] = hh > -0.06 ? B.SHALLOW : hh > -0.22 ? B.SEA : B.DEEP; moist[i] = 1; continue; }
      const mo = clamp(0.3 + 0.42 * Math.exp(-dW[i] / 7) + 0.14 * Math.exp(-dS[i] / 9) + L.rain[i] * 0.75 + hh * 0.12, 0, 1);
      moist[i] = mo;
      if (lake[i] >= 0) { biome[i] = B.LAKE; continue; }
      const s = slope[i], snow = 0.76 + 0.06 * (gy / N);
      if (hh > snow) biome[i] = B.SNOW;
      else if (s > 1.3 || hh > 0.62) biome[i] = B.ROCK;
      else if (hh < 0.035 && dS[i] <= 2.5 && s < 0.4) biome[i] = B.BEACH;
      else if (mo > 0.68 && hh < 0.16 && s < 0.22) biome[i] = B.MARSH;
      else if (mo > 0.52) biome[i] = B.FOREST;
      else if (mo < 0.34) biome[i] = B.HEATH;
      else biome[i] = B.MEADOW;
      if (biome[i] === B.FOREST || biome[i] === B.MEADOW || biome[i] === B.HEATH) forest[i] = smooth(0.44, 0.78, mo) * (1 - smooth(0.46, 0.62, hh)) * (1 - smooth(0.55, 1.0, s));
    }
    Object.assign(L, { lake, lakes, rivers, riverOf, riverT: T, region, regions, borders, passes, peaks, slope, moist, biome, forest, distSea: dS });
    L.ver++;
    L.ms = now() - t0;
    return L;
  }
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function nearestOf(N, cells, cx, cy) { let best = cells[0], bd = 1e9; for (const i of cells) { const d = (i % N - cx) ** 2 + (((i / N) | 0) - cy) ** 2; if (d < bd) { bd = d; best = i; } } return best; }

  // two-pass chamfer distance (in cells) from every source cell
  function chamfer(N, src) {
    const n = N * N, d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = src[i] ? 0 : 1e9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - N] + 1); if (x > 0) v = Math.min(v, d[i - N - 1] + SQ2); if (x < N - 1) v = Math.min(v, d[i - N + 1] + SQ2); }
      d[i] = v;
    }
    for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) {
      const i = y * N + x; let v = d[i];
      if (x < N - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < N - 1) { v = Math.min(v, d[i + N] + 1); if (x < N - 1) v = Math.min(v, d[i + N + 1] + SQ2); if (x > 0) v = Math.min(v, d[i + N - 1] + SQ2); }
      d[i] = v;
    }
    return d;
  }

  // Borders run along the edges between land cells of different regions. Corner (cx, cy) sits at grid point
  // (cx - 0.5, cy - 0.5). Chains break where three regions meet or a border reaches the sea.
  function traceBorders(L, region, rec, dS) {
    const { N, h } = L, C = N + 1, adj = new Map(), passBest = new Map();
    const addEdge = (a, b, pair) => {
      for (const [p, q] of [[a, b], [b, a]]) { let l = adj.get(p); if (!l) adj.set(p, (l = [])); l.push({ to: q, pair }); }
    };
    const consider = (i, j, ra, rb, mx, my) => {
      if (dS[i] < 4 || dS[j] < 4) return; // where a border meets the sea is not a pass
      const a = Math.min(ra, rb), b = Math.max(ra, rb), key = a * 4096 + b, hh = Math.max(h[i], h[j]);
      const gate = rec[i] === j || rec[j] === i, cur = passBest.get(key);
      if (!cur || hh < cur.hh) passBest.set(key, { a, b, hh, x: mx, y: my, gate, cell: h[i] > h[j] ? i : j });
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, ri = region[i]; if (ri < 0) continue;
      if (x < N - 1) { const j = i + 1, rj = region[j]; if (rj >= 0 && rj !== ri) { addEdge(y * C + x + 1, (y + 1) * C + x + 1, ri * 4096 + rj); consider(i, j, ri, rj, x + 0.5, y); } }
      if (y < N - 1) { const j = i + N, rj = region[j]; if (rj >= 0 && rj !== ri) { addEdge((y + 1) * C + x, (y + 1) * C + x + 1, ri * 4096 + rj); consider(i, j, ri, rj, x, y + 0.5); } }
    }
    const used = new Set(), borders = [], ek = (p, q) => (p < q ? p * 1e7 + q : q * 1e7 + p);
    const pt = (c) => [(c % C) - 0.5, Math.floor(c / C) - 0.5];
    const walk = (start, first) => {
      const pts = [...pt(start)]; let prev = start, cur = first.to; used.add(ek(start, cur)); pts.push(...pt(cur));
      while ((adj.get(cur) || []).length === 2) {
        const nx = adj.get(cur).find((e) => e.to !== prev && !used.has(ek(cur, e.to))); if (!nx) break;
        used.add(ek(cur, nx.to)); prev = cur; cur = nx.to; pts.push(...pt(cur));
        if (cur === start) break;
      }
      const a = Math.floor(first.pair / 4096), b = first.pair % 4096;
      borders.push({ a: Math.min(a, b), b: Math.max(a, b), pts: chaikin(pts, cur === start, 3) });
    };
    for (const [c, l] of adj) if (l.length !== 2) for (const e of l) if (!used.has(ek(c, e.to))) walk(c, e);
    for (const [c, l] of adj) for (const e of l) if (!used.has(ek(c, e.to))) walk(c, e);
    const passes = [...passBest.values()].map((p) => ({ a: p.a, b: p.b, x: p.x, y: p.y, h: p.hh, gate: p.gate, cell: p.cell, name: '' }));
    return { borders, passes };
  }
  // smoothed lines along every edge between two different labels (both >= 0): plot and region outlines for a game
  function labelEdges(L, labels) { return traceBorders(L, labels, null, new Float32Array(L.N * L.N)).borders; }
  // greedy colouring so neighbouring regions never share a tint
  function colourRegions(regions) {
    const order = regions.slice().sort((a, b) => b.neighbours.length - a.neighbours.length);
    for (const g of order) { const used = new Set(g.neighbours.map((j) => regions[j].color)); let c = 0; while (used.has(c) && c < 5) c++; g.color = c; }
  }

  function findPeaks(L, sea, names) {
    const { N, h } = L, n = N * N, idx = [];
    for (let i = 0; i < n; i++) if (!sea[i]) idx.push(i);
    idx.sort((a, b) => h[b] - h[a]);
    const parent = new Int32Array(n).fill(-1), top = new Int32Array(n).fill(-1), prom = new Float32Array(n), col = new Int32Array(n).fill(-1);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (const i of idx) {
      const x = i % N, y = (i / N) | 0, roots = [];
      for (let k = 0; k < 8; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (parent[j] < 0) continue; const r = find(j); if (!roots.includes(r)) roots.push(r); }
      if (!roots.length) { parent[i] = i; top[i] = i; continue; }
      let main = roots[0]; for (const r of roots) if (h[top[r]] > h[top[main]]) main = r;
      for (const r of roots) if (r !== main) { prom[top[r]] = h[top[r]] - h[i]; col[top[r]] = i; parent[r] = main; }
      parent[i] = main;
    }
    for (const i of idx) if (parent[i] === i) prom[top[i]] = h[top[i]];
    const peaks = [];
    for (const i of idx) if (top[find(i)] === i || prom[i] > 0) { if (prom[i] >= 0.05 && h[i] >= 0.15) peaks.push(i); }
    return peaks.slice(0, 16).map((i) => ({ cell: i, x: i % N, y: (i / N) | 0, h: h[i], prom: prom[i], col: col[i], name: names.get('peak', hash(L.seed, Math.round((i % N) / 6), Math.round(i / N / 6))) }));
  }

  /* ---------- names ---------- */
  const NAME = {
    pre: ['Ash', 'Black', 'Bracken', 'Bright', 'Cold', 'Crow', 'Dun', 'Elder', 'Fern', 'Frost', 'Gold', 'Grey', 'Hare', 'High', 'Iron', 'Kestrel', 'Long', 'Marrow', 'Mist', 'Moss', 'Oak', 'Old', 'Raven', 'Red', 'Rook', 'Salt', 'Shale', 'Silver', 'Stag', 'Still', 'Stone', 'Thorn', 'Wether', 'White', 'Wild', 'Willow', 'Wolf', 'Wren', 'Yew', 'Heron', 'Lark', 'Rowan', 'Sedge', 'Flint', 'Amber', 'Hollow'],
    peak: ['crag', 'fell', 'horn', 'tor', 'pike', 'spire', 'crown', 'head', 'knott', 'cap'],
    river: ['water', 'brook', 'run', 'beck', 'burn', 'flow', 'wash', 'rill'],
    lake: ['mere', 'tarn', 'pool', 'water'],
    region: ['dale', 'vale', 'moor', 'reach', 'combe', 'hollow', 'march', 'down', 'strath', 'field', 'wold', 'glen'],
    isle: ['holm', 'isle', 'ey', 'skerry'],
    pass: ['gap', 'neck', 'saddle', 'col', 'notch', 'pass'],
    ford: ['ford', 'falls', 'bridge', 'steps'],
    town: ['ton', 'ham', 'by', 'stead', 'wick', 'thorpe', 'bury', 'stow', 'worth', 'hithe', 'cote', 'leigh'],
  };
  function namer(seed) {
    const used = new Set();
    return {
      get(kind, key) {
        for (let k = 0; k < 40; k++) {
          const r = rng(hash(key, k, kind.length * 31 + kind.charCodeAt(0)));
          const p = NAME.pre[(r() * NAME.pre.length) | 0], s = NAME[kind][(r() * NAME[kind].length) | 0];
          let name = p + s;
          if (kind === 'lake' && r() < 0.35) name = 'Lake ' + p;
          if (kind === 'pass' || kind === 'ford') name = p + ' ' + s[0].toUpperCase() + s.slice(1);
          if (kind === 'region' && r() < 0.25) name = p + ' ' + s[0].toUpperCase() + s.slice(1);
          if (!used.has(name)) { used.add(name); return name; }
        }
        return 'Unnamed';
      },
    };
  }

  /* ---------- geometry helpers shared by every renderer ---------- */
  // Marching squares on a grid field: closed loops (and open lines at the map edge) around every area >= level,
  // walked with the inside on the left as seen on screen (y down). Points are grid coordinates [x0, y0, x1, y1, ...].
  const SEGS = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] };
  function contours(field, N, level) {
    const next = new Map(), edgePt = (id) => {
      const vert = id & 1, c = id >> 1, x = c % N, y = (c / N) | 0;
      const a = field[c], b = vert ? field[c + N] : field[c + 1], t = (level - a) / (b - a);
      return vert ? [x, y + t] : [x + t, y];
    };
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
      const i = y * N + x, v0 = field[i], v1 = field[i + 1], v2 = field[i + N + 1], v3 = field[i + N];
      const cs = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
      if (cs === 0 || cs === 15) continue;
      const E = [i * 2, (i + 1) * 2 + 1, (i + N) * 2, i * 2 + 1]; // top, right, bottom, left
      let segs = SEGS[cs];
      if (cs === 5 || cs === 10) {
        const mid = (v0 + v1 + v2 + v3) / 4 >= level;
        segs = cs === 5 ? (mid ? [[1, 0], [3, 2]] : [[3, 0], [1, 2]]) : (mid ? [[0, 3], [2, 1]] : [[0, 1], [2, 3]]);
      }
      for (const [a, b] of segs) next.set(E[a], E[b]);
    }
    const out = [], starts = new Set(next.keys()), ends = new Set(next.values());
    const trace = (s) => {
      const pts = [...edgePt(s)]; let c = s;
      while (next.has(c)) { const nx = next.get(c); next.delete(c); if (nx === s) return { pts, closed: true }; pts.push(...edgePt(nx)); c = nx; }
      return { pts, closed: false };
    };
    for (const s of starts) if (!ends.has(s) && next.has(s)) out.push(trace(s)); // open lines first (they touch the map edge)
    for (const s of starts) if (next.has(s)) out.push(trace(s));
    for (const l of out) l.area = area(l.pts);
    return out;
  }
  function area(p) { let a = 0; const n = p.length; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }
  // Chaikin corner cutting; open lines keep their ends. stride > 2 carries extra values per point (a width, say).
  function chaikin(p, closed, iters = 2, stride = 2) {
    for (let it = 0; it < iters; it++) {
      const n = p.length / stride; if (n < 3) return p;
      const o = [];
      if (!closed) for (let k = 0; k < stride; k++) o.push(p[k]);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const j = (i + 1) % n;
        for (let k = 0; k < stride; k++) o.push(p[i * stride + k] * 0.75 + p[j * stride + k] * 0.25);
        for (let k = 0; k < stride; k++) o.push(p[i * stride + k] * 0.25 + p[j * stride + k] * 0.75);
      }
      if (!closed) for (let k = 0; k < stride; k++) o.push(p[p.length - stride + k]);
      p = o;
    }
    return p;
  }
  function inside(p, x, y) {
    let c = false; const n = p.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; }
    return c;
  }
  // closed loops from contours() -> [{ outer, holes }]: outer loops wind one way, holes the other
  function nest(loops, minArea = 0.6) {
    const ls = loops.filter((l) => l.closed && Math.abs(l.area) >= minArea);
    const outers = ls.filter((l) => l.area < 0).map((l) => ({ outer: l.pts, a: -l.area, holes: [] })).sort((a, b) => a.a - b.a);
    for (const l of ls) if (l.area > 0) { const o = outers.find((o) => inside(o.outer, l.pts[0], l.pts[1])); if (o) o.holes.push(l.pts); }
    return outers;
  }

  /* ---------- sampling, coordinates, descriptions ---------- */
  function sample(L, arr, gx, gy) {
    const N = L.N; gx = clamp(gx, 0, N - 1.0001); gy = clamp(gy, 0, N - 1.0001);
    const x = Math.floor(gx), y = Math.floor(gy), fx = gx - x, fy = gy - y, i = y * N + x;
    const a = arr[i] + (arr[i + 1] - arr[i]) * fx, b = arr[i + N] + (arr[i + N + 1] - arr[i + N]) * fx;
    return a + (b - a) * fy;
  }
  const toWorld = (L, gx, gy) => [(gx / (L.N - 1) - 0.5) * L.size, (gy / (L.N - 1) - 0.5) * L.size];
  const toGrid = (L, x, z) => [(x / L.size + 0.5) * (L.N - 1), (z / L.size + 0.5) * (L.N - 1)];
  const cellAt = (L, x, z) => { const [gx, gy] = toGrid(L, x, z), N = L.N; return clamp(Math.round(gy), 0, N - 1) * N + clamp(Math.round(gx), 0, N - 1); };
  const metres = (L, h) => Math.round((h * L.metres) / 10) * 10;
  const width = (L, A) => (0.14 + 0.021 * Math.sqrt(A)) * (L.size / 100); // river width in world units
  const km2 = (L, cells) => cells * (L.km / (L.N - 1)) ** 2;

  // trees on a jittered grid, kept where the forest is thick: [{ x, z, k: 0 broadleaf | 1 conifer, s, r }]
  function trees(L, spacing, salt = 1) {
    const out = [], N = L.N, step = spacing / L.cell;
    for (let y = 1; y < N - 1; y += step) for (let x = 1; x < N - 1; x += step) {
      const r = rng(hash(L.seed, Math.round(x * 13), Math.round(y * 13), salt));
      const gx = x + (r() - 0.5) * step * 0.9, gy = y + (r() - 0.5) * step * 0.9, i = Math.round(gy) * N + Math.round(gx);
      if (L.sea[i] || L.lake[i] >= 0 || L.riverOf[i] >= 0) continue;
      const f = sample(L, L.forest, gx, gy); if (r() > f * 1.15) continue;
      const hh = sample(L, L.h, gx, gy), [wx, wz] = toWorld(L, gx, gy);
      out.push({ x: wx, z: wz, gx, gy, h: hh, k: hh > 0.3 || r() < 0.25 ? 1 : 0, s: 0.75 + r() * 0.5, r: r() * Math.PI * 2 });
    }
    return out;
  }

  // what is at a cell, for the hover card
  function describe(L, i) {
    const out = { cell: i, biome: BIOMES[L.biome[i]], sea: !!L.sea[i], h: L.h[i], m: metres(L, Math.max(0, L.h[i])) };
    if (L.lake[i] >= 0) out.lake = L.lakes[L.lake[i]];
    let r = L.riverOf[i];
    if (r >= 0) { while (r >= 0 && !L.rivers[r].name) r = L.rivers[r].parent; out.river = r >= 0 ? L.rivers[r] : null; out.stream = true; }
    if (L.region[i] >= 0) out.region = L.regions[L.region[i]];
    const N = L.N, x = i % N, y = (i / N) | 0;
    out.peak = L.peaks.find((p) => Math.hypot(p.x - x, p.y - y) < 3.2) || null;
    out.pass = L.passes.find((p) => Math.hypot(p.x - x, p.y - y) < 2.6) || null;
    return out;
  }

  /* ---------- editing ---------- */
  // mode: 'raise' | 'lower' | 'smooth' | 'flatten'; r in world units; amt per call (about 0.02 for a gentle stroke)
  // mask (optional): cells set to 1 are locked and never change
  function brush(L, x, z, r, amt, mode, mask) {
    const { N, h } = L, [cx, cy] = toGrid(L, x, z), rc = r / L.cell, x0 = Math.max(1, Math.floor(cx - rc)), x1 = Math.min(N - 2, Math.ceil(cx + rc));
    const y0 = Math.max(1, Math.floor(cy - rc)), y1 = Math.min(N - 2, Math.ceil(cy + rc)), c = mode === 'smooth' ? h.slice() : null;
    const h0 = sample(L, h, cx, cy);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const d = Math.hypot(gx - cx, gy - cy) / rc; if (d >= 1) continue;
      const f = (1 - d * d) ** 2, i = gy * N + gx;
      if (mask && mask[i]) continue;
      if (mode === 'raise') h[i] += amt * f;
      else if (mode === 'lower') h[i] -= amt * f;
      else if (mode === 'smooth') { let s = 0; for (let k = 0; k < 8; k++) s += c[i + NX[k] + NY[k] * N]; h[i] += (s / 8 - h[i]) * Math.min(1, amt * 14 * f); }
      else if (mode === 'flatten') h[i] += (h0 - h[i]) * Math.min(1, amt * 10 * f);
      h[i] = clamp(h[i], -0.55, 1.3);
    }
    // the edge of the map always stays open sea
    const e = Math.ceil(N * 0.03);
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) if (gx < e || gy < e || gx >= N - e || gy >= N - e) { const i = gy * N + gx; if (h[i] > -0.06) h[i] = -0.06; }
  }

  return { create, analyse, brush, contours, chaikin, chamfer, nest, labelEdges, sample, toWorld, toGrid, cellAt, metres, width, km2, trees, describe, namer, rng, hash, BIOMES, B };
});
