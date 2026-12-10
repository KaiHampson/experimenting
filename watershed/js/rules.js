/* rules.js: Watershed, a card game played on one island. Everything you do is a card with a cost and often a reward.
   Nothing is cut up in advance: you found towns, and each town's people spread out over the ground around it. Going
   uphill is slow, valleys and rivers are quick, and lakes and the sea stop them. Every spot of ground belongs to whoever
   reaches it first (bigger towns count for more), so borders settle along ridges and move when the ground is reshaped.
   Your ground produces harvest (fields, forest, rivers) and stone (bare rock, high ground); that pays for the cards.
   Every season: whoever holds most of a watershed region leads it, and whoever holds its highest point holds its
   summit. Ten seasons; most points wins, so there is always a winner.
   Pure JavaScript (UMD): window.RULES in a page (after land.js), require('./rules.js') in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./land.js'));
  else root.RULES = factory(root.LAND);
})(typeof self !== 'undefined' ? self : this, function (LAND) {
  'use strict';
  const B = LAND.B;
  const env = (k, d) => +(typeof process !== 'undefined' && process.env && process.env[k]) || d; // playtest overrides
  const ROUNDS = 10, HAND = 5, HAND_MAX = 7, PLAYS = 2, MAX_PLAYS = 4, EXTRA = 1, GROW = 3;
  const SUMMIT = 1, STORE = 15, SELL = 5;
  // leading a region is worth more as the seasons go on, so the end of the game still matters: 1, then 2, then 3
  const leadPts = (G, round = G.round) => (round <= 3 ? 1 : round <= 7 ? 2 : 3);
  const GAP = 10, NEAR = 5, LOCK_R = 6, BUILD_GAP = 3;                // in grid cells
  const LEVELS = [
    { name: 'Outpost', power: 1, reach: env('WS_R0', 18) },
    { name: 'Town', power: 1.45, reach: env('WS_R1', 25) },
    { name: 'City', power: 2, reach: env('WS_R2', 33) },
  ];
  const WALL = 1.3;                                                    // a wall multiplies a town's power
  const SEATS = [
    { name: 'You', color: '#ffd23e' },
    { name: 'Kestrel', color: '#ff5d8f' },
    { name: 'Sedge', color: '#9a6bff' },
    { name: 'Marrow', color: '#2fd0c0' },
  ];

  /* ---------- the cards ---------- */
  // cost and reward: g harvest, s stone, p points, cards to draw. target: 'spot' (a place), 'town', or none.
  // brush: [mode, radius in world units, strength]
  const CARDS = {
    outpost: { name: 'Outpost', kind: 'Settle', cost: { g: 2 }, target: 'spot', basic: true, text: 'Found an outpost on your ground or just past its edge. Once a turn.' },
    pioneer: { name: 'Pioneer', kind: 'Settle', cost: { g: 3, s: 1 }, target: 'spot', text: 'Found an outpost on wild ground anywhere on the island.' },
    beacon: { name: 'Beacon', kind: 'Settle', cost: { s: 2 }, target: 'spot', text: 'Found an outpost on a named peak no rival holds. Its people spread downhill fast.', reward: { p: 2 } },
    grow: { name: 'Grow', kind: 'Settle', cost: { g: 2, s: 1 }, target: 'town', text: 'An outpost of yours becomes a town, or a town a city: it reaches further and pushes borders back.', reward: { p: 1 } },
    seize: { name: 'Seize', kind: 'Settle', cost: { g: 2, s: 2 }, target: 'town', text: "Take a rival's outpost where your ground meets theirs. Not homes or walled towns." },
    wall: { name: 'Wall', kind: 'Settle', cost: { s: 2 }, target: 'town', text: "Wall a town of yours: it holds its ground harder, can't be seized, and the ground near it can't be reshaped.", reward: { p: 1 } },
    mill: { name: 'Mill', kind: 'Build', cost: { s: 2 }, target: 'spot', text: 'Build on a river in your ground: +2 harvest every season while the river runs past.', reward: { p: 1 } },
    quarry: { name: 'Quarry', kind: 'Build', cost: { g: 2 }, target: 'spot', text: 'Build on bare rock in your ground: +2 stone every season.', reward: { p: 1 } },
    monument: { name: 'Monument', kind: 'Build', cost: { g: 2, s: 3 }, target: 'spot', text: "Build anywhere in your ground. The ground near it can't be reshaped.", reward: { p: 4 } },
    upheaval: { name: 'Upheaval', kind: 'Shape', cost: { g: 1 }, target: 'spot', brush: ['raise', 6, 0.07], text: 'Push the ground up in a wide ring. Uphill is slow going, so borders and rivers shift.', reward: { s: 1 } },
    dig: { name: 'Dig', kind: 'Shape', cost: { s: 1 }, target: 'spot', brush: ['lower', 5, 0.05], text: 'Dig the ground down in a wide ring. Water runs to the low places.', reward: { g: 1 } },
    dam: { name: 'Dam', kind: 'Shape', cost: { s: 1 }, target: 'spot', brush: ['raise', 2.4, 0.09], text: 'A tall, narrow bank. Across a river it backs the water up into a lake, and nobody spreads across a lake.', reward: { p: 1 } },
    cut: { name: 'Cut', kind: 'Shape', cost: { g: 1 }, target: 'spot', brush: ['lower', 2.6, 0.08], text: 'A deep, narrow notch. Open a way through a ridge, or send a river your way.', reward: { p: 1 } },
    landslide: { name: 'Landslide', kind: 'Shape', cost: { g: 1 }, target: 'spot', brush: ['flatten', 6, 0.12], text: 'Level the ground in a wide ring: hills slump and hollows fill. Easy going for whoever spreads there.', reward: { s: 1 } },
    feast: { name: 'Feast', kind: 'Gain', cost: {}, target: null, text: 'Gain 3 harvest.', reward: { g: 3 } },
    survey: { name: 'Survey', kind: 'Gain', cost: { g: 1 }, target: null, text: 'Draw 2 cards.', reward: { cards: 2 } },
    barter: { name: 'Barter', kind: 'Gain', cost: { g: 3 }, target: null, text: 'Trade 3 harvest for 2 stone.', reward: { s: 2 } },
  };
  const DECK = { pioneer: 3, beacon: 2, grow: 5, seize: 3, wall: 3, mill: 4, quarry: 3, monument: 3, upheaval: 3, dig: 3, dam: 3, cut: 3, landslide: 3, feast: 4, survey: 3, barter: 3 };
  const SETTLE = { outpost: 1, pioneer: 1, beacon: 1 };
  const GROWS = { outpost: 1, pioneer: 1 };
  // what ground is worth each season, per cell, and how much of it makes one harvest or one stone
  const GW = [], SW = [], GD = env('WS_GD', 400), SD = env('WS_SD', 100);
  GW[B.MEADOW] = 1; GW[B.FOREST] = 0.7; GW[B.MARSH] = 0.6; GW[B.HEATH] = 0.35; GW[B.BEACH] = 0.3;
  SW[B.ROCK] = 1; SW[B.SNOW] = 0.6; SW[B.HEATH] = 0.25;
  // how hard ground is to cross, by biome; climbing costs more than going down; rivers carry people along
  const TF = []; TF[B.MEADOW] = 1; TF[B.BEACH] = 1; TF[B.HEATH] = 1.1; TF[B.FOREST] = 1.25; TF[B.MARSH] = 1.5; TF[B.ROCK] = 1.35; TF[B.SNOW] = 1.8;
  const UP = env('WS_UP', 70), DOWN = 18, RIVER = 0.55;
  const SQ2 = Math.SQRT2, NX = [1, -1, 0, 0, 1, 1, -1, -1], NY = [0, 0, 1, -1, 1, -1, 1, -1], ND = [1, 1, 1, 1, SQ2, SQ2, SQ2, SQ2];

  /* ---------- a new game ---------- */
  function newGame(seed, o = {}) {
    const L = LAND.create(seed), n = L.N * L.N;
    const G = { seed, L, round: 1, rounds: o.rounds || ROUNDS, order: [], turn: 0, plays: 0, tossed: false, settled: false, over: false, winner: -1, players: [], towns: [], builds: [], deck: [], discard: [], log: [], rng: LAND.rng(LAND.hash(seed, 99)), names: LAND.namer(seed) };
    G.owner = new Int8Array(n); G.from = new Int16Array(n); G.best = new Float32Array(n); G.cg = new Float32Array(n); G.cs = new Float32Array(n);
    // regions stay as they were when the island rose, so their names and borders never jump about
    G.region = Int16Array.from(L.region);
    G.regions = L.regions.map((g) => ({ id: g.id, name: g.name, label: g.label, color: g.color, land: 0, summit: -1 }));
    const np = o.players || 4;
    for (let k = 0; k < np; k++) G.players.push({ id: k, name: SEATS[k].name, color: SEATS[k].color, cpu: k > 0 || !!o.allCpu, g: 4, s: 2, p: 0, hand: [] });
    pickHomes(G);
    for (const [k, c] of Object.entries(DECK)) for (let i = 0; i < c; i++) G.deck.push(k);
    shuffle(G.deck, G.rng);
    for (const P of G.players) draw(G, P, HAND);
    refresh(G);
    G.order = turnOrder(G);
    // whoever goes later in the first season starts with a little more harvest, to make up for the ground the others took first
    G.order.forEach((pi, k) => { G.players[pi].g += Math.ceil(k / 2); });
    return G;
  }
  function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function draw(G, P, n) {
    for (let k = 0; k < n && P.hand.length < HAND_MAX; k++) {
      if (!G.deck.length) { G.deck = shuffle(G.discard, G.rng); G.discard = []; }
      if (!G.deck.length) return;
      P.hand.push(G.deck.pop());
    }
  }
  function addTown(G, pi, cell, level, home) {
    const t = { id: G.towns.length, owner: pi, cell, level, home: !!home, walled: false, name: G.names.get('town', LAND.hash(G.seed, cell)), cache: null };
    G.towns.push(t); return t;
  }
  // homes: low ground near the coast, off the rivers, as far from each other as they can be
  function pickHomes(G) {
    const L = G.L, N = L.N, cand = [];
    for (let i = 0; i < N * N; i++) {
      if (L.sea[i] || L.lake[i] >= 0 || L.riverOf[i] >= 0) continue;
      const d = L.distSea[i]; if (d < 3 || d > 9 || L.h[i] > 0.35) continue;
      cand.push(i);
    }
    const xy = (i) => [i % N, (i / N) | 0], dist = (a, b) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return Math.hypot(ax - bx, ay - by); };
    const chosen = [cand[Math.floor(G.rng() * cand.length)]];
    while (chosen.length < G.players.length) {
      let best = -1, bd = -1;
      for (let k = 0; k < cand.length; k += 3) { const c = cand[k], d = Math.min(...chosen.map((q) => dist(c, q))); if (d > bd) { bd = d; best = c; } }
      chosen.push(best);
    }
    shuffle(chosen, G.rng).forEach((c, k) => addTown(G, k, c, 1, true));
  }

  /* ---------- who holds what: towns spread over the ground ---------- */
  // every cell a town's people reach within `reach`, with what it cost them to get there.
  // Dijkstra over the grid's 8 neighbours, with scratch arrays shared between calls (a generation stamp clears them).
  let SDIST = null, SMARK = null, SGEN = 0, HC = new Float64Array(1 << 14), HK = new Int32Array(1 << 14);
  function spread(L, cell, reach) {
    const N = L.N, n = N * N, cells = [], costs = [];
    if (cell < 0 || L.sea[cell] || L.lake[cell] >= 0) return { cells: new Int32Array(0), cost: new Float32Array(0) };
    if (!SDIST || SDIST.length !== n) { SDIST = new Float64Array(n); SMARK = new Uint32Array(n); SGEN = 0; }
    const gen = ++SGEN, h = L.h, sea = L.sea, lake = L.lake, biome = L.biome, riv = L.riverOf;
    let hn = 0;
    const push = (c, k) => {
      if (hn >= HC.length) { const c2 = new Float64Array(HC.length * 2), k2 = new Int32Array(HK.length * 2); c2.set(HC); k2.set(HK); HC = c2; HK = k2; }
      let i = hn++;
      while (i > 0) { const p = (i - 1) >> 1; if (HC[p] <= c) break; HC[i] = HC[p]; HK[i] = HK[p]; i = p; }
      HC[i] = c; HK[i] = k;
    };
    SDIST[cell] = 0; SMARK[cell] = gen; push(0, cell);
    while (hn) {
      const d = HC[0], i = HK[0], lc = HC[--hn], lk = HK[hn];
      if (hn) { let a = 0; for (;;) { const l = 2 * a + 1; if (l >= hn) break; const m = l + 1 < hn && HC[l + 1] < HC[l] ? l + 1 : l; if (HC[m] >= lc) break; HC[a] = HC[m]; HK[a] = HK[m]; a = m; } HC[a] = lc; HK[a] = lk; }
      if (d > SDIST[i]) continue;
      cells.push(i); costs.push(d);
      const x = i % N, y = (i / N) | 0, hi = h[i], ri = riv[i] >= 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx; if (sea[j] || lake[j] >= 0) continue;
        const dh = h[j] - hi;
        let c = ND[k] + (dh > 0 ? UP * dh : -DOWN * dh);
        c *= TF[biome[j]] || 1;
        if (ri && riv[j] >= 0) c *= RIVER;
        const nd = d + c; if (nd > reach) continue;
        if (SMARK[j] !== gen || nd < SDIST[j]) { SMARK[j] = gen; SDIST[j] = nd; push(nd, j); }
      }
    }
    return { cells: Int32Array.from(cells), cost: Float32Array.from(costs) };
  }
  const power = (t, level = t.level) => LEVELS[level].power * (t.walled ? WALL : 1);
  function reachOf(G, t, level = t.level) {
    const key = G.L.ver + '|' + level;
    if (level !== t.level) return spread(G.L, t.cell, LEVELS[level].reach);
    if (!t.cache || t.cache.key !== key) t.cache = Object.assign(spread(G.L, t.cell, LEVELS[level].reach), { key });
    return t.cache;
  }
  function territory(G) {
    const { owner, from, best } = G;
    best.fill(Infinity); from.fill(-1);
    for (const t of G.towns) {
      const r = reachOf(G, t), pw = power(t);
      for (let k = 0; k < r.cells.length; k++) { const c = r.cells[k], e = r.cost[k] / pw; if (e < best[c]) { best[c] = e; from[c] = t.id; } }
    }
    for (let c = 0; c < owner.length; c++) owner[c] = from[c] >= 0 ? G.towns[from[c]].owner : -1;
  }
  // everything that follows from who holds what: production per cell, region sizes and summits, the lock and reach masks
  function refresh(G) {
    const L = G.L, N = L.N, n = N * N, T = L.riverT;
    territory(G);
    for (const g of G.regions) { g.land = 0; g.summit = -1; }
    for (let i = 0; i < n; i++) {
      G.cg[i] = 0; G.cs[i] = 0;
      if (L.sea[i] || L.lake[i] >= 0) continue;
      const b = L.biome[i];
      G.cg[i] = (GW[b] || 0) + (L.riverOf[i] >= 0 ? 1.6 * Math.min(3, Math.sqrt(L.A[i] / T)) : 0);
      G.cs[i] = (SW[b] || 0) + Math.max(0, L.h[i] - 0.3) * 1.5;
      const r = G.region[i]; if (r < 0) continue;
      const g = G.regions[r]; g.land++; if (g.summit < 0 || L.h[i] > L.h[g.summit]) g.summit = i;
    }
    // where shape cards can't reach: near homes, walled towns and monuments
    const lock = (G.lock = new Uint8Array(n));
    const stamp = (c, r) => { const x0 = c % N, y0 = (c / N) | 0; for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y0 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x0 + r); x++) if ((x - x0) ** 2 + (y - y0) ** 2 <= r * r) lock[y * N + x] = 1; };
    for (const t of G.towns) if (t.home || t.walled) stamp(t.cell, LOCK_R);
    for (const b of G.builds) if (b.kind === 'monument') stamp(b.cell, LOCK_R);
    // each player's ground plus a band just past its edge, where Outpost and the shape cards can reach
    G.near = G.players.map((P, pi) => {
      const m = new Uint8Array(n), q = [], d = new Uint8Array(n);
      for (let i = 0; i < n; i++) if (G.owner[i] === pi) { m[i] = 1; q.push(i); }
      for (let h = 0; h < q.length; h++) {
        const i = q[h]; if (d[i] >= NEAR) continue;
        const x = i % N, y = (i / N) | 0;
        for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (m[j] || L.sea[j]) continue; m[j] = 1; d[j] = d[i] + 1; q.push(j); }
      }
      return m;
    });
  }
  // what a building makes right now; it goes to whoever holds its ground
  function buildYield(G, b) {
    const L = G.L, N = L.N, near = (test) => { const x = b.cell % N, y = (b.cell / N) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N && test(yy * N + xx)) return true; } return false; };
    if (b.kind === 'mill') return { g: near((i) => L.riverOf[i] >= 0) ? 2 : 0, s: 0 };
    if (b.kind === 'quarry') return { g: 0, s: near((i) => L.biome[i] === B.ROCK || L.biome[i] === B.SNOW) ? 2 : 0 };
    return { g: 0, s: 0 };
  }
  // a player's harvest and stone each season: 1 of each from home, the rest from the ground they hold and their buildings
  function income(G, pi) {
    let g = 0, s = 0, cells = 0;
    for (let i = 0; i < G.owner.length; i++) if (G.owner[i] === pi) { g += G.cg[i]; s += G.cs[i]; cells++; }
    const out = { g: 1 + Math.round(g / GD), s: 1 + Math.round(s / SD), cells, gland: Math.round(g / GD), sland: Math.round(s / SD), gb: 0, sb: 0 };
    for (const b of G.builds) if (G.owner[b.cell] === pi) { const y = buildYield(G, b); out.g += y.g; out.s += y.s; out.gb += y.g; out.sb += y.s; }
    return out;
  }
  // who leads each region (the most of its ground, and at least a third of it), who holds each summit, and the points
  function standing(G) {
    const n = G.players.length, R = G.regions.length, cnt = new Int32Array(R * n), land = new Array(n).fill(0);
    for (let i = 0; i < G.owner.length; i++) { const o = G.owner[i]; if (o < 0) continue; land[o]++; const r = G.region[i]; if (r >= 0) cnt[r * n + o]++; }
    const lead = new Array(R).fill(-1), summit = new Array(R).fill(-1), pts = new Array(n).fill(0), share = [];
    G.regions.forEach((g, r) => {
      let mx = 0, who = -1, tie = false;
      for (let k = 0; k < n; k++) { const v = cnt[r * n + k]; if (v > mx) { mx = v; who = k; tie = false; } else if (v === mx && v > 0) tie = true; }
      share.push(Array.from(cnt.subarray(r * n, r * n + n)));
      if (who >= 0 && !tie && mx * 3 >= g.land) { lead[r] = who; pts[who] += leadPts(G); }
      if (g.summit >= 0 && G.owner[g.summit] >= 0) { summit[r] = G.owner[g.summit]; pts[summit[r]] += SUMMIT; }
    });
    return { lead, summit, pts, land, share };
  }

  /* ---------- playing a card ---------- */
  const afford = (P, c) => (c.g || 0) <= P.g && (c.s || 0) <= P.s;
  const costText = (c) => [c.g ? `${c.g} harvest` : '', c.s ? `${c.s} stone` : ''].filter(Boolean).join(' and ');
  const no = (why) => ({ ok: false, why });
  const current = (G) => G.order[G.turn];
  // the first PLAYS cards a turn cost what they say; each card after that costs EXTRA more of both, and more again.
  // Founding outposts costs more as you grow: +1 harvest for every GROW towns you have past your first.
  const surcharge = (G) => Math.max(0, G.plays - PLAYS + 1) * EXTRA;
  const townsOf = (G, pi) => G.towns.filter((t) => t.owner === pi);
  function costOf(G, key, pi = current(G)) {
    const c = CARDS[key].cost, x = pi === current(G) ? surcharge(G) : 0, grow = GROWS[key] ? Math.floor((townsOf(G, pi).length - 1) / GROW) : 0;
    return { g: (c.g || 0) + x + grow, s: (c.s || 0) + x };
  }
  const cellOf = (G, t) => (typeof t === 'number' ? t : t && t.x != null ? LAND.cellAt(G.L, t.x, t.z) : -1);
  const gridDist = (N, a, b) => Math.hypot((a % N) - (b % N), ((a / N) | 0) - ((b / N) | 0));
  function townNear(G, c, r) { const N = G.L.N; let best = null, bd = r; for (const t of G.towns) { const d = gridDist(N, t.cell, c); if (d <= bd) { bd = d; best = t; } } return best; }
  // the named peak a Beacon at c would go on
  function peakNear(G, c) { const N = G.L.N; let best = null, bd = 5; for (const p of G.L.peaks) { const d = gridDist(N, p.cell, c); if (d <= bd) { bd = d; best = p; } } return best; }
  // where a settle card played at c founds its outpost (Beacon snaps to the peak)
  function settleCell(G, key, c) { if (key === 'beacon') { const p = peakNear(G, c); return p ? p.cell : -1; } return c; }
  function touches(G, pi, t) {
    const N = G.L.N;
    for (let i = 0; i < G.from.length; i++) {
      if (G.from[i] !== t.id) continue;
      const x = i % N, y = (i / N) | 0;
      for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx >= 0 && ny >= 0 && nx < N && ny < N && G.owner[ny * N + nx] === pi) return true; }
    }
    return false;
  }
  // can player pi play `key` on `target`? target: { x, z } or a cell for spot cards, a town id for town cards -> { ok, why }
  function check(G, pi, key, target, ignoreTurn) {
    const P = G.players[pi], c = CARDS[key], L = G.L, N = L.N;
    if (G.over) return no('The game is over.');
    if (!ignoreTurn && current(G) !== pi) return no('It is not your turn.');
    if (!ignoreTurn && G.plays >= MAX_PLAYS) return no(`You have played ${MAX_PLAYS} cards this turn.`);
    if (key === 'outpost' && G.settled && !ignoreTurn) return no('You can play Outpost once a turn.');
    const cost = costOf(G, key, pi);
    if (!afford(P, cost)) return no(`Needs ${costText(cost)}${surcharge(G) ? ' (extra card)' : ''}.`);
    if (c.target === 'spot') {
      let i = cellOf(G, target); if (i < 0) return no('Choose a place.');
      if (L.sea[i]) return no('That is the sea.');
      if (L.lake[i] >= 0) return no('That is a lake.');
      if (SETTLE[key]) {
        if (key === 'beacon') { const pk = peakNear(G, i); if (!pk) return no('Beacon goes on a named peak.'); i = pk.cell; }
        const o = G.owner[i];
        if (o >= 0 && o !== pi) return no(`${G.players[o].name} holds this ground.`);
        if (key === 'outpost' && !G.near[pi][i]) return no('Outpost goes on your ground or just past its edge.');
        if (key === 'pioneer' && o >= 0) return no('Pioneer goes on wild ground.');
        const t = townNear(G, i, GAP - 0.01); if (t) return no(`Too close to ${t.name}.`);
      } else if (c.kind === 'Build') {
        if (G.owner[i] !== pi) return no('Build on your own ground.');
        for (const b of G.builds) if (gridDist(N, b.cell, i) < BUILD_GAP) return no('Too close to another building.');
        const t = townNear(G, i, 2); if (t) return no(`Too close to ${t.name}.`);
        if (key === 'mill' && buildYield(G, { kind: 'mill', cell: i }).g === 0) return no('A mill goes on a river.');
        if (key === 'quarry' && buildYield(G, { kind: 'quarry', cell: i }).s === 0) return no('A quarry goes on bare rock.');
      } else if (c.kind === 'Shape') {
        if (!G.near[pi][i]) return no('Shape your own ground or just past its edge.');
        if (G.lock[i]) return no("Ground near homes, walls and monuments can't be reshaped.");
      }
    } else if (c.target === 'town') {
      const t = G.towns[target]; if (!t) return no('Choose a town.');
      if (key === 'grow') { if (t.owner !== pi) return no('Choose one of your own towns.'); if (t.level >= 2) return no(`${t.name} is already a city.`); }
      else if (key === 'wall') { if (t.owner !== pi) return no('Choose one of your own towns.'); if (t.walled) return no(`${t.name} is already walled.`); }
      else if (key === 'seize') {
        if (t.owner === pi) return no('That is already yours.');
        if (t.home) return no('Homes cannot be seized.');
        if (t.walled) return no(`${t.name} is walled.`);
        if (t.level > 0) return no('Only outposts can be seized.');
        if (!touches(G, pi, t)) return no(`Your ground must meet ${t.name}'s.`);
      }
    }
    return { ok: true };
  }
  // play a card: ref is 'outpost' or an index into the hand
  function play(G, pi, ref, target) {
    const P = G.players[pi], key = ref === 'outpost' ? 'outpost' : P.hand[ref];
    if (!key) return no('No such card.');
    const v = check(G, pi, key, target); if (!v.ok) return v;
    const c = CARDS[key], cost = costOf(G, key, pi);
    P.g -= cost.g; P.s -= cost.s; G.plays++; if (key === 'outpost') G.settled = true;
    if (ref !== 'outpost') { P.hand.splice(ref, 1); G.discard.push(key); }
    const ev = { pi, key, target, round: G.round, land0: standing(G).land };
    apply(G, pi, key, target, ev);
    const r = c.reward || {};
    P.g = Math.min(STORE, P.g + (r.g || 0)); P.s = Math.min(STORE, P.s + (r.s || 0)); P.p += r.p || 0; if (r.cards) draw(G, P, r.cards);
    ev.reward = r; ev.land1 = standing(G).land;
    G.log.push(ev);
    return { ok: true, ev };
  }
  function apply(G, pi, key, target, ev) {
    const c = CARDS[key], L = G.L;
    if (c.target === 'spot') {
      const i = cellOf(G, target); ev.cell = i;
      if (SETTLE[key]) { const t = addTown(G, pi, settleCell(G, key, i), 0, false); ev.town = t.id; ev.cell = t.cell; }
      else if (c.kind === 'Build') G.builds.push({ kind: key, cell: i });
      else { const [mode, r, amt] = c.brush, pt = typeof target === 'number' ? at(G, target) : target; ev.before = L.h.slice(); LAND.brush(L, pt.x, pt.z, r, amt, mode, G.lock); LAND.analyse(L); }
    } else if (c.target === 'town') {
      const t = G.towns[target]; ev.town = t.id; ev.cell = t.cell; ev.from = t.owner;
      if (key === 'grow') t.level++;
      else if (key === 'wall') t.walled = true;
      else if (key === 'seize') t.owner = pi;
    }
    refresh(G);
  }
  function toss(G, pi, ref) {
    const P = G.players[pi];
    if (current(G) !== pi || G.tossed || !P.hand[ref]) return no('You can toss one card a turn.');
    G.discard.push(P.hand.splice(ref, 1)[0]); G.tossed = true;
    return { ok: true };
  }
  // the next player's turn; after the last one, the harvest. Returns the harvest report when a season ends.
  function endTurn(G) {
    const P = G.players[current(G)];
    draw(G, P, Math.max(0, HAND - P.hand.length));
    G.plays = 0; G.tossed = false; G.settled = false; G.turn++;
    if (G.turn < G.order.length) return null;
    const rep = harvest(G);
    G.round++; G.turn = 0;
    if (G.round > G.rounds) finish(G); else G.order = turnOrder(G);
    return rep;
  }
  function harvest(G) {
    refresh(G);
    const st = standing(G), rep = { round: G.round, players: [], lead: st.lead, summit: st.summit };
    G.players.forEach((P, pi) => {
      // what doesn't fit in the store is sold: a point for every SELL
      const inc = income(G, pi), g0 = P.g, s0 = P.s;
      P.g = Math.min(STORE, P.g + inc.g); P.s = Math.min(STORE, P.s + inc.s);
      const lostG = g0 + inc.g - P.g, lostS = s0 + inc.s - P.s, sold = Math.floor((lostG + lostS) / SELL);
      P.p += st.pts[pi] + sold;
      rep.players.push({ pi, g: inc.g, s: inc.s, p: st.pts[pi] + sold, sold, lostG, lostS });
    });
    return rep;
  }
  // the trailing player goes first; ties rotate with the season, starting with seat 0
  function turnOrder(G) {
    const n = G.players.length;
    return G.players.map((P, k) => k).sort((a, b) => G.players[a].p - G.players[b].p || ((a - G.round + 1 + n * 9) % n) - ((b - G.round + 1 + n * 9) % n));
  }
  // most points wins; then most ground; then the highest ground held; then the earlier seat. Always one winner.
  function finish(G) {
    G.over = true;
    const st = standing(G), L = G.L, top = G.players.map(() => 0);
    for (let i = 0; i < G.owner.length; i++) { const o = G.owner[i]; if (o >= 0 && L.h[i] > top[o]) top[o] = L.h[i]; }
    G.rank = G.players.map((P, k) => k).sort((a, b) => G.players[b].p - G.players[a].p || st.land[b] - st.land[a] || top[b] - top[a] || a - b);
    G.winner = G.rank[0];
  }

  /* ---------- previews: the ground a move would win, and from whom ---------- */
  // [{ cell, from }] for the cells a new outpost, a bigger or walled town, or a seized town would take
  function gains(G, pi, key, target) {
    const out = [];
    if (SETTLE[key]) {
      const cell = settleCell(G, key, cellOf(G, target)); if (cell < 0) return out;
      const r = spread(G.L, cell, LEVELS[0].reach);
      for (let k = 0; k < r.cells.length; k++) { const i = r.cells[k]; if (r.cost[k] < G.best[i] && G.owner[i] !== pi) out.push({ cell: i, from: G.owner[i] }); }
    } else if (key === 'grow' || key === 'wall') {
      const t = G.towns[target]; if (!t) return out;
      const lv = key === 'grow' ? Math.min(2, t.level + 1) : t.level, pw = LEVELS[lv].power * (t.walled || key === 'wall' ? WALL : 1), r = reachOf(G, t, lv);
      for (let k = 0; k < r.cells.length; k++) { const i = r.cells[k]; if (r.cost[k] / pw < G.best[i] && G.owner[i] !== pi) out.push({ cell: i, from: G.owner[i] }); }
    } else if (key === 'seize') {
      const t = G.towns[target]; if (!t) return out;
      for (let i = 0; i < G.from.length; i++) if (G.from[i] === t.id) out.push({ cell: i, from: G.owner[i] });
    }
    return out;
  }

  /* ---------- computer players ---------- */
  const yv = (y) => y.g + y.s * 1.3;
  function valuer(G, pi) {
    const P = G.players[pi], inc = income(G, pi), wg = P.g + inc.g > STORE ? 0.2 : 0.9, ws = P.s + inc.s > STORE ? 0.25 : 1.25;
    return (c) => (c.g || 0) * wg + (c.s || 0) * ws;
  }
  // what a set of gained cells is worth to pi: more production and points for them, less for the rivals they come from
  function gainValue(G, pi, list, left, st) {
    if (!list.length) return 0;
    const n = G.players.length, share = st.share.map((s) => s.slice()), sumGain = G.regions.map(() => false);
    let dg = 0, ds = 0; const lossG = new Array(n).fill(0), lossS = new Array(n).fill(0);
    const summitCell = new Map(); G.regions.forEach((g, r) => { if (g.summit >= 0) summitCell.set(g.summit, r); });
    for (const { cell, from } of list) {
      dg += G.cg[cell]; ds += G.cs[cell];
      if (from >= 0) { lossG[from] += G.cg[cell]; lossS[from] += G.cs[cell]; }
      const r = G.region[cell]; if (r >= 0) { share[r][pi]++; if (from >= 0) share[r][from]--; }
      if (summitCell.has(cell)) sumGain[summitCell.get(cell)] = true;
    }
    const pts = new Array(n).fill(0);
    G.regions.forEach((g, r) => {
      let mx = 0, who = -1, tie = false;
      for (let k = 0; k < n; k++) { const v = share[r][k]; if (v > mx) { mx = v; who = k; tie = false; } else if (v === mx && v > 0) tie = true; }
      if (who >= 0 && !tie && mx * 3 >= g.land) pts[who] += leadPts(G);
      const so = sumGain[r] ? pi : st.summit[r]; if (so >= 0) pts[so] += SUMMIT;
    });
    let v = (dg / GD + (ds / SD) * 1.3) * left * 0.55 + (pts[pi] - st.pts[pi]) * left * 0.8;
    for (let k = 0; k < n; k++) if (k !== pi) v -= (pts[k] - st.pts[k]) * left * 0.35 - (lossG[k] / GD + (lossS[k] / SD) * 1.3) * left * 0.15;
    return v;
  }
  function snapshot(G) { const L = G.L, s = {}; for (const k of ['sea', 'w', 'rec', 'order', 'nLand', 'A', 'lake', 'lakes', 'rivers', 'riverOf', 'riverT', 'region', 'regions', 'borders', 'passes', 'peaks', 'slope', 'moist', 'biome', 'forest', 'distSea', 'ver', 'ms']) s[k] = L[k]; s.h = L.h.slice(); return s; }
  function restore(G, s) { const h = s.h; delete s.h; Object.assign(G.L, s); G.L.h.set(h); refresh(G); }
  function worth(G) { const pts = standing(G).pts; return G.players.map((P, k) => yv(income(G, k)) + pts[k] * 1.6); }
  function evalShape(G, pi, key, pt, val) {
    const left = G.rounds - G.round + 1, c = CARDS[key], r = c.reward || {};
    const before = worth(G), snap = snapshot(G);
    LAND.brush(G.L, pt.x, pt.z, c.brush[1], c.brush[2], c.brush[0], G.lock); LAND.analyse(G.L); refresh(G);
    const after = worth(G); restore(G, snap);
    let v = (after[pi] - before[pi]) * left * 0.5 + (r.p || 0) + val({ g: r.g, s: r.s }) - val(costOf(G, key, pi));
    for (let k = 0; k < before.length; k++) if (k !== pi) v -= (after[k] - before[k]) * left * 0.22;
    return v;
  }
  function at(G, i) { const [x, z] = LAND.toWorld(G.L, i % G.L.N, (i / G.L.N) | 0); return { x, z }; }
  // a sample of places a settle card could go
  function settleSpots(G, pi, key) {
    const L = G.L, N = L.N, out = [];
    if (key === 'beacon') { for (const p of L.peaks) out.push(p.cell); return out; }
    const stride = key === 'pioneer' ? 5 : 3, off = (G.round * 7 + pi) % stride;
    for (let y = off; y < N; y += stride) for (let x = off; x < N; x += stride) {
      const i = y * N + x; if (L.sea[i] || L.lake[i] >= 0) continue;
      if (key === 'outpost' ? G.near[pi][i] && G.owner[i] !== pi : G.owner[i] < 0) out.push(i);
    }
    shuffle(out, G.rng);
    return out.slice(0, 45);
  }
  // a few places a shape card might help: summits near my ground, rivers near my ground, the edges I share with rivals
  function shapeSpots(G, pi, key) {
    const L = G.L, out = [];
    if (key === 'upheaval' || key === 'landslide') for (const g of G.regions) if (g.summit >= 0 && G.owner[g.summit] !== pi) {
      let best = -1; for (let i = 0; i < G.owner.length; i++) if (G.owner[i] === pi && G.region[i] === g.id && (best < 0 || L.h[i] > L.h[best])) best = i;
      if (best >= 0) out.push(best);
    }
    for (let k = 0; k < 600 && out.length < 12; k++) {
      const i = Math.floor(G.rng() * G.owner.length); if (!G.near[pi][i] || L.sea[i] || L.lake[i] >= 0) continue;
      if (L.riverOf[i] >= 0 && (key === 'dig' || key === 'cut' || key === 'dam')) out.push(i);
      else if (G.owner[i] >= 0 && G.owner[i] !== pi && (key === 'upheaval' || key === 'cut' || key === 'landslide')) out.push(i);
    }
    shuffle(out, G.rng);
    return out.map((i) => at(G, i)).filter((pt) => check(G, pi, key, pt, true).ok).slice(0, 2);
  }
  function touchesAny(G, pi, t) { for (let k = 0; k < G.players.length; k++) if (k !== pi && touches(G, k, t)) return true; return false; }
  function buildSpots(G, pi, key) {
    const L = G.L, out = [];
    for (let i = 0; i < G.owner.length; i++) {
      if (G.owner[i] !== pi || L.lake[i] >= 0) continue;
      if (key === 'mill' && L.riverOf[i] < 0) continue;
      if (key === 'quarry' && L.biome[i] !== B.ROCK) continue;
      out.push(i);
    }
    if (key === 'mill') out.sort((a, b) => L.A[b] - L.A[a]); else shuffle(out, G.rng);
    return out.slice(0, 30);
  }
  // the CPU's next play: { ref, key, target, v } or null when it would rather stop
  function cpuChoose(G, pi) {
    const P = G.players[pi]; if (G.plays >= MAX_PLAYS || G.over) return null;
    const val = valuer(G, pi), left = G.rounds - G.round + 1, st = standing(G);
    let best = null; const consider = (ref, key, target, v) => { if (!best || v > best.v) best = { ref, key, target, v }; };
    const refs = ['outpost'].concat(P.hand.map((k, i) => i));
    let sims = 0;
    for (const ref of refs) {
      const key = ref === 'outpost' ? 'outpost' : P.hand[ref], c = CARDS[key], r = c.reward || {};
      if (!afford(P, costOf(G, key, pi))) continue;
      if (key === 'outpost' && G.settled) continue;
      const base = (r.p || 0) + val({ g: r.g, s: r.s }) - val(costOf(G, key, pi));
      if (SETTLE[key]) {
        for (const i of settleSpots(G, pi, key)) { if (!check(G, pi, key, i).ok) continue; consider(ref, key, i, base + gainValue(G, pi, gains(G, pi, key, i), left, st)); }
      } else if (c.target === 'town') {
        for (const t of G.towns) {
          if (!check(G, pi, key, t.id).ok) continue;
          let v = base + gainValue(G, pi, gains(G, pi, key, t.id), left, st);
          if (key === 'wall') v += touchesAny(G, pi, t) ? left * 0.4 : -0.5;
          consider(ref, key, t.id, v);
        }
      } else if (c.kind === 'Build') {
        for (const i of buildSpots(G, pi, key)) { if (!check(G, pi, key, i).ok) continue; consider(ref, key, i, base + (key === 'monument' ? 0.3 : 2 * left * (key === 'mill' ? 0.6 : 0.75))); break; }
      } else if (c.kind === 'Shape') {
        if (sims < 3) for (const pt of shapeSpots(G, pi, key)) { sims++; consider(ref, key, pt, evalShape(G, pi, key, pt, val)); }
      } else {
        let v = base + (r.cards ? 1.1 : 0);
        if (key === 'feast' && P.g < 3) v += 1; if (key === 'barter' && P.s < 2) v += 1;
        consider(ref, key, null, v);
      }
    }
    return best && best.v > 0.25 ? best : null;
  }
  // a whole CPU turn (for Node playtests; the page plays CPU turns one card at a time so you can watch)
  function cpuTurn(G) {
    const pi = current(G), plays = [];
    for (let k = 0; k < MAX_PLAYS; k++) { const ch = cpuChoose(G, pi); if (!ch) break; const r = play(G, pi, ch.ref, ch.target); if (!r.ok) break; plays.push(ch.key); }
    cpuToss(G, pi);
    return plays;
  }
  // toss a card it can't use for a while
  function cpuToss(G, pi) {
    const P = G.players[pi];
    if (P.hand.length < HAND) return;
    let worst = -1, wv = 1e9;
    P.hand.forEach((k, i) => { const c = CARDS[k], gap = Math.max(0, (c.cost.g || 0) - P.g) + Math.max(0, (c.cost.s || 0) - P.s) * 1.3; const v = -gap + (c.target === 'town' && !G.towns.some((t) => check(G, pi, k, t.id, true).ok) ? -3 : 0); if (v < wv) { wv = v; worst = i; } });
    if (wv < -1.5) toss(G, pi, worst);
  }

  return { newGame, play, check, toss, endTurn, refresh, income, standing, gains, spread, power, cpuChoose, cpuTurn, cpuToss, current, costOf, surcharge, townNear, peakNear, settleCell, buildYield, townsOf, cellOf, at, CARDS, DECK, SEATS, LEVELS, ROUNDS, PLAYS, MAX_PLAYS, EXTRA, GROW, GROWS, SETTLE, HAND, leadPts, SUMMIT, STORE, SELL, GAP, NEAR, LOCK_R, costText };
});
