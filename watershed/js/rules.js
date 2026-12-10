/* rules.js: Watershed, a card game played on one island. No drawing by hand: everything you do is a card with a cost
   and a reward. The island is cut into blocks (about fifty, inside its watershed regions). You claim blocks, build on
   them and reshape the ground; your blocks produce harvest and stone from what is on them (fields, forest, rivers, bare
   rock), and those pay for the next cards. Every season ends with a harvest and scoring: whoever holds the most blocks
   in a region leads it, and whoever holds the block with a region's highest ground holds its summit. Stores hold
   STORE of each at most; what doesn't fit is sold at the harvest for a point per SELL. Ten seasons;
   most points wins, so there is always a winner.
   Pure JavaScript (UMD): window.RULES in a page (after land.js), require('./rules.js') in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./land.js'));
  else root.RULES = factory(root.LAND);
})(typeof self !== 'undefined' ? self : this, function (LAND) {
  'use strict';
  const B = LAND.B;
  const ROUNDS = 10, HAND = 5, HAND_MAX = 7, PLAYS = 2, MAX_PLAYS = 4, EXTRA = 1, GROW = 4, PLOT_CELLS = 230, LEAD = 2, SUMMIT = 1, STORE = 15, SELL = 5;
  const YG = +(typeof process !== 'undefined' && process.env && process.env.WS_YG) || 110, YS = +(typeof process !== 'undefined' && process.env && process.env.WS_YS) || 40, YMAX = 2;
  const SEATS = [
    { name: 'You', color: '#ffd23e' },
    { name: 'Kestrel', color: '#ff5d8f' },
    { name: 'Sedge', color: '#9a6bff' },
    { name: 'Marrow', color: '#2fd0c0' },
  ];

  /* ---------- the cards ---------- */
  // cost and reward: g harvest, s stone, p points, cards to draw. brush: [mode, radius in world units, strength]
  const CARDS = {
    stake: { name: 'Stake', kind: 'Claim', cost: { g: 2 }, target: 'plot', basic: true, text: 'Claim an empty block next to your land. Once a turn.' },
    pioneer: { name: 'Pioneer', kind: 'Claim', cost: { g: 3, s: 1 }, target: 'plot', text: 'Claim an empty block anywhere on the island.' },
    beacon: { name: 'Beacon', kind: 'Claim', cost: { s: 2 }, target: 'plot', text: 'Claim an empty block with a named peak on it, anywhere.', reward: { p: 2 } },
    seize: { name: 'Seize', kind: 'Claim', cost: { g: 2, s: 2 }, target: 'plot', text: "Take a rival's block next to yours. Locked blocks and homes can't be taken." },
    fence: { name: 'Fence', kind: 'Claim', cost: { s: 1 }, target: 'plot', text: 'Lock one of your blocks: nobody can seize it or move its ground.', reward: { p: 1 } },
    mill: { name: 'Mill', kind: 'Build', cost: { s: 2 }, target: 'plot', text: 'Build on your block with a river: +2 harvest every season while the river runs through it.', reward: { p: 1 } },
    quarry: { name: 'Quarry', kind: 'Build', cost: { g: 2 }, target: 'plot', text: 'Build on your block with bare rock: +2 stone every season.', reward: { p: 1 } },
    monument: { name: 'Monument', kind: 'Build', cost: { g: 2, s: 3 }, target: 'plot', text: 'Build on any block of yours. The monument also locks the block.', reward: { p: 4 } },
    upheaval: { name: 'Upheaval', kind: 'Shape', cost: { g: 1 }, target: 'point', brush: ['raise', 7, 0.13], text: 'Push the ground up in a wide ring. Rivers turn away; a summit can change hands.', reward: { s: 1 } },
    dig: { name: 'Dig', kind: 'Shape', cost: { s: 1 }, target: 'point', brush: ['lower', 6, 0.1], text: 'Dig the ground down in a wide ring. Water runs to the low places.', reward: { g: 1 } },
    dam: { name: 'Dam', kind: 'Shape', cost: { s: 1 }, target: 'point', brush: ['raise', 2.6, 0.2], text: 'A tall, narrow bank. Across a river, it backs the water up into a lake.', reward: { p: 1 } },
    cut: { name: 'Cut', kind: 'Shape', cost: { g: 1 }, target: 'point', brush: ['lower', 2.8, 0.17], text: 'A deep, narrow notch. Cut through a ridge to send a river your way.', reward: { p: 1 } },
    landslide: { name: 'Landslide', kind: 'Shape', cost: { g: 1 }, target: 'point', brush: ['flatten', 7, 0.12], text: 'Level the ground in a wide ring: hills slump, hollows fill.', reward: { s: 1 } },
    feast: { name: 'Feast', kind: 'Gain', cost: {}, target: null, text: 'Gain 3 harvest.', reward: { g: 3 } },
    survey: { name: 'Survey', kind: 'Gain', cost: { g: 1 }, target: null, text: 'Draw 2 cards.', reward: { cards: 2 } },
    barter: { name: 'Barter', kind: 'Gain', cost: { g: 3 }, target: null, text: 'Trade 3 harvest for 2 stone.', reward: { s: 2 } },
  };
  const DECK = { pioneer: 3, beacon: 2, seize: 4, fence: 4, mill: 4, quarry: 3, monument: 3, upheaval: 4, dig: 4, dam: 3, cut: 3, landslide: 3, feast: 4, survey: 3, barter: 3 };
  // what a block's ground is worth, per cell
  const GW = [], SW = [];
  GW[B.MEADOW] = 1; GW[B.FOREST] = 0.7; GW[B.MARSH] = 0.6; GW[B.HEATH] = 0.35; GW[B.BEACH] = 0.3;
  SW[B.ROCK] = 1; SW[B.SNOW] = 0.6; SW[B.HEATH] = 0.25;

  /* ---------- a new game ---------- */
  function newGame(seed, o = {}) {
    const L = LAND.create(seed);
    const G = { seed, L, round: 1, rounds: o.rounds || ROUNDS, order: [], turn: 0, plays: 0, tossed: false, staked: false, over: false, winner: -1, players: [], plots: [], deck: [], discard: [], log: [], rng: LAND.rng(LAND.hash(seed, 99)) };
    partition(G);
    const np = o.players || 4;
    for (let k = 0; k < np; k++) G.players.push({ id: k, name: SEATS[k].name, color: SEATS[k].color, cpu: k > 0 || !!o.allCpu, g: 4, s: 2, p: 0, hand: [], last: null });
    refresh(G);
    pickHomes(G);
    for (const [k, c] of Object.entries(DECK)) for (let i = 0; i < c; i++) G.deck.push(k);
    shuffle(G.deck, G.rng);
    for (const P of G.players) draw(G, P, HAND);
    lockMask(G); refresh(G);
    G.order = turnOrder(G);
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

  // Blocks: each watershed region is split into blocks of about PLOT_CELLS cells (k-means seeds, then grown over the
  // ground so blocks never jump a ridge into the next region). A band of sea round each block belongs to it too, so
  // ground raised out of the sea still has an owner. Blocks and regions stay fixed for the whole game.
  function partition(G) {
    const L = G.L, N = L.N, n = N * N, plotOf = new Int16Array(n).fill(-1), plots = [];
    const byReg = L.regions.map(() => []);
    for (let i = 0; i < n; i++) if (L.region[i] >= 0) byReg[L.region[i]].push(i);
    G.regions = L.regions.map((g) => ({ id: g.id, name: g.name, label: g.label, color: g.color, plots: [] }));
    byReg.forEach((cells, r) => {
      if (!cells.length) return;
      const k = Math.max(1, Math.round(cells.length / PLOT_CELLS));
      let seeds = [L.regions[r].label];
      const dmin = new Float32Array(cells.length).fill(1e12);
      while (seeds.length < k) { // farthest-point start, then a few rounds of k-means
        const s = seeds[seeds.length - 1], sx = s % N, sy = (s / N) | 0; let best = -1, bd = -1;
        for (let c = 0; c < cells.length; c++) { const i = cells[c], d = (i % N - sx) ** 2 + (((i / N) | 0) - sy) ** 2; if (d < dmin[c]) dmin[c] = d; if (dmin[c] > bd) { bd = dmin[c]; best = i; } }
        seeds.push(best);
      }
      for (let it = 0; it < 5 && k > 1; it++) {
        const sx = new Float64Array(k), sy = new Float64Array(k), cnt = new Float64Array(k);
        for (const i of cells) { const x = i % N, y = (i / N) | 0; let b = 0, bd = 1e12; seeds.forEach((s, j) => { const d = (s % N - x) ** 2 + (((s / N) | 0) - y) ** 2; if (d < bd) { bd = d; b = j; } }); sx[b] += x; sy[b] += y; cnt[b]++; }
        seeds = seeds.map((s, j) => { if (!cnt[j]) return s; const cx = sx[j] / cnt[j], cy = sy[j] / cnt[j]; let b = s, bd = 1e12; for (const i of cells) { const d = (i % N - cx) ** 2 + (((i / N) | 0) - cy) ** 2; if (d < bd) { bd = d; b = i; } } return b; });
      }
      for (const s of new Set(seeds)) { plotOf[s] = plots.length; plots.push({ id: plots.length, region: r, seed: s }); }
    });
    const grow = (ok, limit) => {
      const q = [], dist = new Int16Array(n);
      for (let i = 0; i < n; i++) if (plotOf[i] >= 0) q.push(i);
      for (let h = 0; h < q.length; h++) {
        const i = q[h], x = i % N, y = (i / N) | 0;
        if (limit && dist[i] >= limit) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const j = ny * N + nx; if (plotOf[j] >= 0 || !ok(i, j)) continue;
          plotOf[j] = plotOf[i]; dist[j] = dist[i] + 1; q.push(j);
        }
      }
    };
    grow((i, j) => !L.sea[j] && L.region[j] === L.region[i]);
    grow((i, j) => !L.sea[j]);
    grow(() => true, 9);
    const lists = plots.map(() => []);
    for (let i = 0; i < n; i++) if (plotOf[i] >= 0) lists[plotOf[i]].push(i);
    for (const p of plots) {
      p.cells = Int32Array.from(lists[p.id]); p.adj = new Set(); p.owner = -1; p.locked = false; p.home = false; p.build = null; p.name = '';
      let sx = 0, sy = 0, c = 0; for (const i of p.cells) if (!L.sea[i]) { sx += i % N; sy += (i / N) | 0; c++; }
      p.cx = c ? sx / c : p.seed % N; p.cy = c ? sy / c : (p.seed / N) | 0;
      G.regions[p.region].plots.push(p.id);
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, a = plotOf[i]; if (a < 0) continue;
      if (x < N - 1) { const b = plotOf[i + 1]; if (b >= 0 && b !== a) { plots[a].adj.add(b); plots[b].adj.add(a); } }
      if (y < N - 1) { const b = plotOf[i + N]; if (b >= 0 && b !== a) { plots[a].adj.add(b); plots[b].adj.add(a); } }
    }
    G.plotOf = plotOf; G.plots = plots;
  }
  // homes: good coastal blocks, as far from each other as they can be
  function pickHomes(G) {
    const L = G.L, N = L.N;
    const coastal = (p) => { for (const i of p.cells) if (L.sea[i]) return true; return false; };
    let cand = G.plots.filter((p) => p.land >= 120 && coastal(p) && p.g + p.s >= 2);
    if (cand.length < G.players.length) cand = G.plots.filter((p) => p.land >= 60);
    const chosen = [cand[Math.floor(G.rng() * cand.length)]];
    while (chosen.length < G.players.length) {
      let best = null, bd = -1;
      for (const p of cand) { if (chosen.includes(p)) continue; const d = Math.min(...chosen.map((q) => Math.hypot(p.cx - q.cx, p.cy - q.cy))) - (4 - p.g - p.s) * 2; if (d > bd) { bd = d; best = p; } }
      chosen.push(best);
    }
    shuffle(chosen, G.rng).forEach((p, k) => { p.owner = k; p.home = true; p.locked = true; p.build = 'home'; });
    void N;
  }
  function lockMask(G) {
    const m = new Uint8Array(G.L.N * G.L.N);
    for (const p of G.plots) if (p.locked) for (const i of p.cells) m[i] = 1;
    G.mask = m;
  }

  /* ---------- what every block is worth right now ---------- */
  function refresh(G) {
    const L = G.L, n = L.N * L.N, T = L.riverT;
    for (const p of G.plots) Object.assign(p, { land: 0, lake: 0, river: 0, rock: 0, gs: 0, ss: 0, top: -1, peak: null });
    for (let i = 0; i < n; i++) {
      const pi = G.plotOf[i]; if (pi < 0 || L.sea[i]) continue;
      const p = G.plots[pi];
      if (L.lake[i] >= 0) { p.lake++; continue; }
      p.land++;
      const b = L.biome[i];
      p.gs += GW[b] || 0; p.ss += (SW[b] || 0) + Math.max(0, L.h[i] - 0.3) * 1.5;
      if (L.riverOf[i] >= 0) { p.river++; p.gs += 1.6 * Math.min(3, Math.sqrt(L.A[i] / T)); }
      if (b === B.ROCK || b === B.SNOW) p.rock++;
      if (p.top < 0 || L.h[i] > L.h[p.top]) p.top = i;
    }
    // a block makes at most YMAX in all: mostly its main product
    for (const p of G.plots) {
      let g = Math.min(YMAX, Math.round(p.gs / YG)), s = Math.min(YMAX, Math.round(p.ss / YS));
      while (g + s > YMAX) { if (p.gs / YG >= p.ss / YS) s--; else g--; }
      p.g = g; p.s = s;
    }
    for (const pk of L.peaks) { const pi = G.plotOf[pk.cell]; if (pi >= 0 && !G.plots[pi].peak) G.plots[pi].peak = pk; }
    G.summit = G.regions.map(() => -1);
    for (const p of G.plots) if (p.top >= 0) { const s = G.summit[p.region]; if (s < 0 || L.h[p.top] > L.h[G.plots[s].top]) G.summit[p.region] = p.id; }
  }
  const buildYield = (p) => (p.build === 'mill' ? { g: p.river >= 3 ? 2 : 0, s: 0 } : p.build === 'quarry' ? { g: 0, s: p.rock >= 6 ? 2 : 0 } : { g: 0, s: 0 });
  function plotYield(p) { const b = buildYield(p); return { g: p.g + b.g, s: p.s + b.s }; }
  function income(G, pi) {
    const out = { g: 1, s: 1 };
    for (const p of G.plots) if (p.owner === pi) { const y = plotYield(p); out.g += y.g; out.s += y.s; }
    return out;
  }
  // who leads each region and holds each summit, and the points that gives each player per season
  function standing(G) {
    const n = G.players.length, lead = G.regions.map(() => -1), summit = G.regions.map(() => -1), pts = new Array(n).fill(0), blocks = new Array(n).fill(0);
    G.regions.forEach((g, r) => {
      const c = new Array(n).fill(0);
      for (const id of g.plots) { const o = G.plots[id].owner; if (o >= 0) c[o]++; }
      const mx = Math.max(...c); if (mx > 0 && c.filter((v) => v === mx).length === 1) { lead[r] = c.indexOf(mx); pts[lead[r]] += LEAD; }
      const s = G.summit[r]; if (s >= 0 && G.plots[s].owner >= 0) { summit[r] = G.plots[s].owner; pts[summit[r]] += SUMMIT; }
    });
    for (const p of G.plots) if (p.owner >= 0) blocks[p.owner]++;
    return { lead, summit, pts, blocks };
  }

  /* ---------- playing a card ---------- */
  const afford = (P, c) => (c.g || 0) <= P.g && (c.s || 0) <= P.s;
  // the first PLAYS cards a turn cost what they say; each card after that costs EXTRA more of both, and more again
  // and claiming costs more as you grow: +1 harvest for every GROW blocks you hold
  const surcharge = (G) => Math.max(0, G.plays - PLAYS + 1) * EXTRA;
  const GROWS = { stake: 1, pioneer: 1, seize: 1 };
  const held = (G, pi) => { let n = 0; for (const p of G.plots) if (p.owner === pi) n++; return n; };
  function costOf(G, key, pi = current(G)) {
    const c = CARDS[key].cost, x = pi === current(G) ? surcharge(G) : 0, grow = GROWS[key] ? Math.floor(held(G, pi) / GROW) : 0;
    return { g: (c.g || 0) + x + grow, s: (c.s || 0) + x };
  }
  const costText = (c) => [c.g ? `${c.g} harvest` : '', c.s ? `${c.s} stone` : ''].filter(Boolean).join(' and ');
  const no = (why) => ({ ok: false, why });
  const mine = (G, pi, p) => [...p.adj].some((a) => G.plots[a].owner === pi);
  const current = (G) => G.order[G.turn];
  function plotAt(G, x, z) { const i = LAND.cellAt(G.L, x, z); return { i, p: G.plotOf[i] >= 0 ? G.plots[G.plotOf[i]] : null }; }
  // can player pi play `key` on `target` (a block id, or { x, z } for shape cards)? -> { ok, why }
  function check(G, pi, key, target, ignoreTurn) {
    const P = G.players[pi], c = CARDS[key];
    if (G.over) return no('The game is over.');
    if (!ignoreTurn && current(G) !== pi) return no('It is not your turn.');
    if (!ignoreTurn && G.plays >= MAX_PLAYS) return no(`You have played ${MAX_PLAYS} cards this turn.`);
    if (key === 'stake' && G.staked && !ignoreTurn) return no('You can stake once a turn.');
    const cost = costOf(G, key, pi);
    if (!afford(P, cost)) return no(`Needs ${costText(cost)}${surcharge(G) ? ' (extra card)' : ''}.`);
    if (c.target === 'plot') {
      const p = G.plots[target]; if (!p) return no('Choose a block.');
      if (key === 'stake' || key === 'pioneer' || key === 'beacon') {
        if (p.owner >= 0) return no(p.owner === pi ? 'You already hold this block.' : `${G.players[p.owner].name} holds this block.`);
        if (p.land < 15) return no('This block is under water.');
        if (key === 'stake' && !mine(G, pi, p)) return no('Stake only reaches blocks next to yours.');
        if (key === 'beacon' && !p.peak) return no('Beacon needs a block with a named peak.');
      } else if (key === 'seize') {
        if (p.owner < 0) return no('Nobody holds this block: stake it instead.');
        if (p.owner === pi) return no('You already hold this block.');
        if (p.home) return no('Homes cannot be taken.');
        if (p.locked) return no('This block is locked.');
        if (!mine(G, pi, p)) return no('Seize only reaches blocks next to yours.');
      } else {
        if (p.owner !== pi) return no('Choose one of your own blocks.');
        if (key === 'fence' && p.locked) return no('This block is already locked.');
        if (key !== 'fence' && p.build) return no('This block already has a building.');
        if (key === 'mill' && p.river < 3) return no('A mill needs a river running through the block.');
        if (key === 'quarry' && p.rock < 6) return no('A quarry needs bare rock on the block.');
      }
    } else if (c.target === 'point') {
      if (!target) return no('Choose a place.');
      const { i, p } = plotAt(G, target.x, target.z);
      if (!p || G.L.sea[i]) return no('Choose a place on land.');
      if (p.owner !== pi && !mine(G, pi, p)) return no('Shape only your own blocks or blocks next to them.');
      if (p.locked) return no('This block is locked: its ground cannot move.');
    }
    return { ok: true };
  }
  // play a card: ref is 'stake' or an index into the hand
  function play(G, pi, ref, target) {
    const P = G.players[pi], key = ref === 'stake' ? 'stake' : P.hand[ref];
    if (!key) return no('No such card.');
    const v = check(G, pi, key, target); if (!v.ok) return v;
    const c = CARDS[key], cost = costOf(G, key, pi);
    P.g -= cost.g; P.s -= cost.s; G.plays++; if (key === 'stake') G.staked = true;
    if (ref !== 'stake') { P.hand.splice(ref, 1); G.discard.push(key); }
    const ev = { pi, key, target, round: G.round };
    apply(G, pi, key, target, ev);
    const r = c.reward || {};
    P.g = Math.min(STORE, P.g + (r.g || 0)); P.s = Math.min(STORE, P.s + (r.s || 0)); P.p += r.p || 0; if (r.cards) draw(G, P, r.cards);
    ev.reward = r;
    G.log.push(ev);
    return { ok: true, ev };
  }
  function apply(G, pi, key, target, ev) {
    const c = CARDS[key];
    if (c.target === 'plot') {
      const p = G.plots[target]; ev.from = p.owner;
      if (key === 'stake' || key === 'pioneer' || key === 'beacon' || key === 'seize') p.owner = pi;
      else if (key === 'fence') p.locked = true;
      else { p.build = key; if (key === 'monument') p.locked = true; }
      if (key === 'fence' || key === 'monument') lockMask(G);
    } else if (c.target === 'point') {
      const [mode, r, amt] = c.brush;
      ev.before = G.L.h.slice();
      LAND.brush(G.L, target.x, target.z, r, amt, mode, G.mask);
      LAND.analyse(G.L);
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
    G.plays = 0; G.tossed = false; G.staked = false; G.turn++;
    if (G.turn < G.order.length) return null;
    const rep = harvest(G);
    G.round++; G.turn = 0;
    if (G.round > G.rounds) finish(G); else G.order = turnOrder(G);
    return rep;
  }
  function harvest(G) {
    refresh(G);
    const st = standing(G), rep = { round: G.round, players: [] };
    G.players.forEach((P, pi) => {
      // what doesn't fit in the store is sold: a point for every SELL
      const inc = income(G, pi), g0 = P.g, s0 = P.s;
      P.g = Math.min(STORE, P.g + inc.g); P.s = Math.min(STORE, P.s + inc.s);
      const over = g0 + inc.g - P.g + s0 + inc.s - P.s, sold = Math.floor(over / SELL);
      P.p += st.pts[pi] + sold;
      rep.players.push({ pi, g: inc.g, s: inc.s, p: st.pts[pi] + sold, sold, over, lostG: g0 + inc.g - P.g, lostS: s0 + inc.s - P.s });
    });
    rep.lead = st.lead; rep.summit = st.summit;
    return rep;
  }
  // the trailing player goes first; ties rotate with the season
  function turnOrder(G) {
    const n = G.players.length;
    return G.players.map((P, k) => k).sort((a, b) => G.players[a].p - G.players[b].p || ((a - G.round + 1 + n * 9) % n) - ((b - G.round + 1 + n * 9) % n));
  }
  // most points wins; then most blocks; then the highest summit; then the earlier seat. There is always one winner.
  function finish(G) {
    G.over = true;
    const st = standing(G), L = G.L;
    const top = G.players.map((P, k) => { let h = 0; for (const p of G.plots) if (p.owner === k && p.top >= 0) h = Math.max(h, L.h[p.top]); return h; });
    const rank = G.players.map((P, k) => k).sort((a, b) => G.players[b].p - G.players[a].p || st.blocks[b] - st.blocks[a] || top[b] - top[a] || a - b);
    G.rank = rank; G.winner = rank[0];
  }

  /* ---------- computer players ---------- */
  const val = (c) => (c.g || 0) * 0.9 + (c.s || 0) * 1.25;
  // what harvest and stone are worth to a player right now: little if the next harvest would overflow the store anyway
  function valuer(G, pi) {
    const P = G.players[pi], inc = income(G, pi), wg = P.g + inc.g > STORE ? 0.15 : 0.9, ws = P.s + inc.s > STORE ? 0.2 : 1.25;
    return (c) => (c.g || 0) * wg + (c.s || 0) * ws;
  }
  const yv = (y) => y.g + y.s * 1.3;
  // how a change to who holds what shifts region leads and summits, in points per season
  function seasonPoints(G) { return standing(G).pts; }
  function evalPlot(G, pi, key, p) {
    const val = valuer(G, pi);
    const left = G.rounds - G.round + 1, c = CARDS[key], r = c.reward || {};
    let v = (r.p || 0) + val({ g: r.g, s: r.s }) - val(costOf(G, key, pi));
    const before = seasonPoints(G);
    const swap = (fn) => { const o = { owner: p.owner, locked: p.locked, build: p.build }; fn(); const after = seasonPoints(G); Object.assign(p, o); return after; };
    if (key === 'stake' || key === 'pioneer' || key === 'beacon' || key === 'seize') {
      const after = swap(() => { p.owner = pi; });
      v += yv(p) * left * 0.55 + (after[pi] - before[pi]) * left * 0.8;
      for (let k = 0; k < before.length; k++) if (k !== pi) v -= (after[k] - before[k]) * left * 0.35;
      if (key === 'seize') v += yv(p) * left * 0.3;
      v += [...p.adj].filter((a) => G.plots[a].owner < 0).length * 0.25; // room to grow
    } else if (key === 'fence' || key === 'monument') {
      const threat = [...p.adj].some((a) => G.plots[a].owner >= 0 && G.plots[a].owner !== pi);
      v += threat && !p.locked ? (yv(p) * 0.25 + (G.summit[p.region] === p.id ? 1 : 0)) * left : 0.1;
      if (key === 'monument' && p.build) return -9;
    } else if (key === 'mill' || key === 'quarry') {
      v += (key === 'mill' ? 2 : 2.6) * left * (key === 'mill' && p.river < 6 ? 0.55 : 0.8);
    }
    return v;
  }
  function snapshot(G) { const L = G.L, s = {}; for (const k of ['sea', 'w', 'rec', 'order', 'nLand', 'A', 'lake', 'lakes', 'rivers', 'riverOf', 'riverT', 'region', 'regions', 'borders', 'passes', 'peaks', 'slope', 'moist', 'biome', 'forest', 'distSea', 'ver', 'ms']) s[k] = L[k]; s.h = L.h.slice(); return s; }
  function restore(G, s) { const h = s.h; delete s.h; Object.assign(G.L, s); G.L.h.set(h); refresh(G); }
  function worth(G) { const pts = seasonPoints(G); return G.players.map((P, k) => yv(income(G, k)) + pts[k] * 1.6); }
  function evalShape(G, pi, key, pt) {
    const val = valuer(G, pi);
    const left = G.rounds - G.round + 1, c = CARDS[key], r = c.reward || {};
    const before = worth(G), snap = snapshot(G);
    LAND.brush(G.L, pt.x, pt.z, c.brush[1], c.brush[2], c.brush[0], G.mask); LAND.analyse(G.L); refresh(G);
    const after = worth(G); restore(G, snap);
    let v = (after[pi] - before[pi]) * left * 0.5 + (r.p || 0) + val({ g: r.g, s: r.s }) - val(costOf(G, key, pi));
    for (let k = 0; k < before.length; k++) if (k !== pi) v -= (after[k] - before[k]) * left * 0.22;
    return v;
  }
  // a few promising places for a shape card: under my best block where a summit is close; on rivers next to my land
  function shapeSpots(G, pi, key) {
    const L = G.L, N = L.N, out = [];
    const at = (i) => { const [x, z] = LAND.toWorld(L, i % N, (i / N) | 0); return { x, z }; };
    if (key === 'upheaval' || key === 'landslide') {
      for (const r of G.regions) {
        const s = G.summit[r.id]; if (s < 0 || G.plots[s].owner === pi) continue;
        let best = null; for (const id of r.plots) { const p = G.plots[id]; if (p.owner === pi && !p.locked && p.top >= 0 && (!best || L.h[p.top] > L.h[best.top])) best = p; }
        if (best && L.h[G.plots[s].top] - L.h[best.top] < 0.12) out.push(at(best.top));
      }
    }
    for (const p of G.plots) {
      if (p.locked || p.river < 3 || (p.owner !== pi && !mine(G, pi, p))) continue;
      let bi = -1; for (const i of p.cells) if (L.riverOf[i] >= 0 && (bi < 0 || L.A[i] > L.A[bi])) bi = i;
      if (bi >= 0 && (p.owner !== pi || key === 'cut' || key === 'dig')) out.push(at(bi));
    }
    shuffle(out, G.rng);
    return out.filter((pt) => check(G, pi, key, pt, true).ok).slice(0, 2);
  }
  // the CPU's next play: { ref, target } or null when it would rather stop
  function cpuChoose(G, pi) {
    const val = valuer(G, pi);
    const P = G.players[pi]; if (G.plays >= MAX_PLAYS || G.over) return null;
    let best = null;
    const consider = (ref, key, target, v) => { if (!best || v > best.v) best = { ref, key, target, v }; };
    const refs = ['stake'].concat(P.hand.map((k, i) => i));
    let sims = 0;
    for (const ref of refs) {
      const key = ref === 'stake' ? 'stake' : P.hand[ref], c = CARDS[key];
      if (!afford(P, costOf(G, key, pi))) continue;
      if (c.target === 'plot') { for (const p of G.plots) if (check(G, pi, key, p.id).ok) consider(ref, key, p.id, evalPlot(G, pi, key, p)); }
      else if (c.target === 'point') { if (sims < 4) for (const pt of shapeSpots(G, pi, key)) { sims++; consider(ref, key, pt, evalShape(G, pi, key, pt)); } }
      else {
        const r = c.reward;
        let v = val({ g: r.g, s: r.s }) - val(costOf(G, key, pi)) + (r.cards ? 1.1 : 0);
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
  // toss a card it can't use: unaffordable for a while, or with nowhere to go
  function cpuToss(G, pi) {
    const P = G.players[pi];
    if (P.hand.length < HAND) return;
    let worst = -1, wv = 1e9;
    P.hand.forEach((k, i) => { const c = CARDS[k], gap = Math.max(0, (c.cost.g || 0) - P.g) + Math.max(0, (c.cost.s || 0) - P.s) * 1.3; const v = -gap + (c.target === 'plot' && !G.plots.some((p) => check(G, pi, k, p.id, true).ok) ? -3 : 0); if (v < wv) { wv = v; worst = i; } });
    if (wv < -1.5) toss(G, pi, worst);
  }

  return { newGame, play, check, toss, endTurn, refresh, income, plotYield, standing, cpuChoose, cpuTurn, cpuToss, current, plotAt, CARDS, DECK, SEATS, ROUNDS, PLAYS, MAX_PLAYS, EXTRA, GROW, GROWS, HAND, LEAD, SUMMIT, STORE, SELL, costText, costOf, surcharge };
});
