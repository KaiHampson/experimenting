/* Tanglewild: the rules. One page (the host) runs this at 10 ticks a second and streams the result to the others.
   Keepers, whether people or computers, act only through input() and op(), so everyone plays by the same rules. */
(function (root) {
'use strict';
const TWL = root.TWLand || require('./land.js');
const DT = .1, DAY = 60, DAYS_PER_SEASON = 3, REACH = 15, SPEED = 8.6;
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const HOME_R = [0, 15, 18.5, 22], HOME_GAP = 33;
const WORKS = {
  meadow:  { n: 'Meadow',  cost: 8,  grow: 7,  gives: 1, r: 3.3 },
  thicket: { n: 'Berry thicket', cost: 9, grow: 9, gives: 1, r: 3.1 },
  grove:   { n: 'Grove',   cost: 11, grow: 13, gives: 1, r: 3.4 },
  willow:  { n: 'Willows', cost: 12, grow: 9,  gives: 1, r: 3.0 },
  den:     { n: 'Rock den', cost: 16, grow: 5, gives: 1, r: 3.2 },
};
const WK = Object.keys(WORKS);
/* what each animal wants, what it pays at dusk, how big a deal it is */
const KINDS = {
  rabbit: { n: 'Rabbit', pts: 1, want: { meadow: 1 }, sp: 5.2, w: 5 },
  deer:   { n: 'Deer',   pts: 2, want: { meadow: 1, grove: 1 }, sp: 6.0, w: 4.4 },
  beaver: { n: 'Beaver', pts: 2, want: { willow: 1 }, sp: 3.4, w: 2.2 },
  fox:    { n: 'Fox',    pts: 5, want: { thicket: 1, rabbit: 2 }, sp: 6.2, w: 2.0 },
  heron:  { n: 'Heron',  pts: 3, want: { pond: 1 }, sp: 7.5, w: 1.8 },
  otter:  { n: 'Otter',  pts: 5, want: { pond: 1, thicket: 1 }, sp: 4.4, w: 1.5 },
  bear:   { n: 'Bear',   pts: 9, want: { den: 1, thicket: 1, pond: 1 }, sp: 4.6, w: 1.1 },
  wolf:   { n: 'Wolf',   pts: 9, want: { den: 1, deer: 2 }, sp: 6.8, w: 1.1 },
  stag:   { n: 'White stag', pts: 10, want: { meadow: 2, grove: 2 }, sp: 7.0, w: 0 },
};
const KK = Object.keys(KINDS), TIER = ['rabbit', 'beaver', 'heron', 'deer', 'stag', 'fox', 'otter', 'bear', 'wolf'];
const BOONS = {
  swift:  { n: 'Swift feet', d: 'Walk 20% faster' },
  thumb:  { n: 'Green thumb', d: 'Plants grow twice as fast' },
  thrift: { n: 'Thrifty hands', d: 'Everything costs 20% less' },
  song:   { n: 'Gentle song', d: 'Animals follow you twice as quickly' },
  roots:  { n: 'Deep roots', d: 'Your content animals are twice as hard to lure away' },
  glow:   { n: 'Bright heart', d: 'Animals give you 25% more glow' },
  flock:  { n: 'Long leash', d: 'Lead 5 animals at once instead of 3' },
  thunder:{ n: 'Thunderclap', d: 'Your clap reaches further and comes back sooner' },
};
const TITLES = {
  land:  { n: 'Widest lands', d: 'most lantern light' },
  kinds: { n: 'Most kinds', d: 'most kinds of animal' },
  pond:  { n: 'Great water', d: 'biggest pond' },
  lead:  { n: 'Shepherd', d: 'most animals led home' },
  roam:  { n: 'Wanderer', d: 'most old stones found' },
};
/* dreams: a goal you pick for yourself. Reach it for its points, then dream again. */
const cnt = (q) => (W, k) => { let n = 0; for (const a of W.an) if (a.k === q && (a.st === 'home' || a.st === 'hunt')) { const h = byId(W.homes, a.h); if (h && h.k === k.i) n++; } return n; };
const DREAMS = {
  warren: { n: 'Rabbit country', d: '8 rabbits living with you', need: 8, pts: 25, i: 'rabbit', f: cnt('rabbit') }, herd: { n: 'The great herd', d: '6 deer living with you', need: 6, pts: 40, i: 'deer', f: cnt('deer') },
  hollow: { n: 'Fox hollow', d: '4 foxes living with you', need: 4, pts: 45, i: 'fox', f: cnt('fox') }, marsh: { n: 'Heron marsh', d: '4 herons living with you', need: 4, pts: 35, i: 'heron', f: cnt('heron') },
  play: { n: 'Otter play', d: '3 otters living with you', need: 3, pts: 45, i: 'otter', f: cnt('otter') }, bears: { n: 'Bear country', d: '3 bears living with you', need: 3, pts: 60, i: 'bear', f: cnt('bear') },
  pack: { n: 'The pack', d: '3 wolves living with you', need: 3, pts: 60, i: 'wolf', f: cnt('wolf') }, crown: { n: 'The white stag', d: 'Give the white stag a home', need: 1, pts: 45, i: 'stag', f: cnt('stag') },
  lodges: { n: 'Three dams', d: 'Beavers keeping 3 ponds for you', need: 3, pts: 50, i: 'beaver', f: (W, k) => W.ponds.filter((p) => p.lv > .7 && (byId(W.homes, p.h) || {}).k === k.i).length },
  kinds: { n: 'Everyone welcome', d: '7 kinds of animal at once', need: 7, pts: 45, i: 'lantern1', f: (W, k) => KK.filter((q) => cnt(q)(W, k) > 0).length }, lands: { n: 'A lit valley', d: '5 lanterns of your own', need: 5, pts: 40, i: 'lantern1', f: (W, k) => W.homes.filter((h) => h.k === k.i).length },
  beacon: { n: 'Beacon', d: '2 full-bright lanterns', need: 2, pts: 45, i: 'lantern3', f: (W, k) => W.homes.filter((h) => h.k === k.i && h.lv > 2).length }, stones: { n: 'Pilgrim', d: 'Visit all 5 old stones', need: 5, pts: 30, i: 'shrine', f: (W, k) => k.nfound },
  thief: { n: 'Sweet talker', d: 'Lead home 4 animals taken from rivals', need: 4, pts: 40, i: 'fox', f: (W, k) => k.stats.stolen - (k.dm || 0), rel: (k) => k.stats.stolen }, guide: { n: 'Pied piper', d: 'Lead 8 animals home from now on', need: 8, pts: 35, i: 'deer', f: (W, k) => k.led - (k.dm || 0), rel: (k) => k.led },
};
const DK = Object.keys(DREAMS), dreamN = (W, k, id) => Math.max(0, Math.min(DREAMS[id].need, DREAMS[id].f(W, k)));
function offerDreams(W, k) { const pool = DK.filter((d) => !k.dreamt.includes(d) && !(W.k.length < 2 && d === 'thief') && !(d === 'crown' && !W.an.some((a) => a.k === 'stag' && a.st !== 'home')) && (DREAMS[d].rel || dreamN(W, k, d) < DREAMS[d].need * .7)); k.doffer = []; while (k.doffer.length < 3 && pool.length) k.doffer.push(pool.splice((W.R() * pool.length) | 0, 1)[0]); if (!k.doffer.length) k.doffer = null; }
const TK = Object.keys(TITLES), TITLE_PTS = 8, STAG_FEAT = 0;
const COLORS = ['#ff8a3c', '#37b6ff', '#c06bff', '#ffd23c'];
const NAMES = ['Bramble', 'Sorrel', 'Pip', 'Wren', 'Tansy', 'Moss', 'Juniper', 'Rook'];
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2, dist = (a, b) => Math.sqrt(d2(a, b));

function create(o) {
  o = o || {};
  const L = o.land || TWL.make(o.seed || 1), R = TWL.rng((o.seed || 1) * 31 + 7);
  const W = { seed: o.seed || 1, L, R, t: 0, day: 0, dayT: 0, days: (o.days || 12), nid: 1, k: [], homes: [], works: [], an: [], ponds: [], ev: [], evn: 0, over: 0, holdDay: !!o.holdDay, noWild: !!o.noWild,
    motes: L.motes.map((m, i) => ({ x: m.x, z: m.z, on: 1, at: 0 })), shr: L.shrines.map((s) => ({ x: s.x, z: s.z, by: -1 })), sup: new Map(), spawnT: 0, stagDone: 0, herdDone: 0, titles: {}, relax: !!o.relax };
  for (let i = 0; i < (o.keepers || 4); i++) addKeeper(W, i, { name: NAMES[i], ai: true, skill: o.skill == null ? 1 : o.skill });
  for (let i = 0; i < 12; i++) spawn(W, pick(W), true);
  return W;
}
function addKeeper(W, i, p) {
  const s = W.L.starts[i % 4];
  const k = { i, name: p.name, hat: p.hat == null ? i : p.hat, ai: p.ai, skill: p.skill, style: p.style, x: s.x, z: s.z, dir: 0, mv: 0, ix: 0, iz: 0, hold: 0, glow: 34, pts: 0, stun: 0, clap: 0, luring: 0, lureP: 0, boons: [], offer: null, dream: null, doffer: null, dreamt: [], dt: 0, dn: 0, dm: 0, found: 0, nfound: 0, led: 0, hist: [], day: 0, B: null, stats: { home: 0, titles: 0, first: 0, planted: 0, stolen: 0, lost: 0 } };
  W.k[i] = k; return k;
}
const ev = (W, t, o) => { W.ev.push(Object.assign({ n: ++W.evn, t, at: W.t }, o)); if (W.ev.length > 40) W.ev.shift(); };
const season = (W) => Math.floor(Math.min(W.day, W.days - 1) / Math.max(1, W.days / 4)) % 4;
const byId = (A, id) => { for (const a of A) if (a.id === id) return a; return null; };
const homeAt = (W, x, z) => { let b = null, bd = 1e9; for (const h of W.homes) { const d = Math.sqrt((h.x - x) ** 2 + (h.z - z) ** 2); if (d < HOME_R[h.lv] && d < bd) { bd = d; b = h; } } return b; };
const has = (k, b) => k.boons.includes(b);
const price = (W, k, what) => { let c = what === 'home' ? homeCost(W, k) : what === 'up2' ? 32 : what === 'up3' ? 60 : WORKS[what].cost; if (has(k, 'thrift')) c *= .8; return Math.round(c); };
const homeCost = (W, k) => { const n = W.homes.filter((h) => h.k === k.i).length; return n === 0 ? 0 : 8 + 14 * n; };

/* ---- what a home offers, and who can live there ---- */
function supply(W, h) {
  const s = { meadow: 0, thicket: 0, grove: 0, willow: 0, den: 0, pond: 0, rabbit: 0, deer: 0, shelter: 0, water: 0, parea: 0 };
  for (const w of W.works) if (w.h === h.id && w.g >= 1) s[w.k] += WORKS[w.k].gives;
  for (const p of W.ponds) if (p.lv > .7 && touches(W, h, p)) { s.pond += pondRoom(p); s.parea += p.f.area; }
  for (const a of W.an) if (a.h === h.id && a.st === 'home' && s[a.k] != null) s[a.k]++;
  s.shelter = s.thicket + s.grove * 2 + s.den * 3; s.water = (s.pond || W.L.water(h.x, h.z) < HOME_R[h.lv] - 2) ? 1 : 0;
  return s;
}
const pondRoom = (p) => 1 + Math.min(3, Math.floor(p.f.area / 150));
function touches(W, h, p) { const key = h.id + ':' + h.lv; if (p.near[key] == null) { let n = 0; const r2 = HOME_R[h.lv] ** 2, N = TWL.N, C = TWL.CELL; for (const c of p.f.cells) { const x = (c % N) * C - h.x, z = ((c / N) | 0) * C - h.z; if (x * x + z * z < r2) n++; } p.near[key] = n >= 5 || (p.f.x - h.x) ** 2 + (p.f.z - h.z) ** 2 < r2 ? 1 : 0; } return p.near[key]; }
function allocate(W, h, extra) {
  const s = supply(W, h), left = Object.assign({}, s), res = W.an.filter((a) => a.h === h.id && a.st === 'home'); let ok = true; const unmet = new Map(); let cold = 0, sh = s.shelter;
  res.sort((a, b) => TIER.indexOf(a.k) - TIER.indexOf(b.k) || a.id - b.id);
  const list = extra ? res.concat([extra]) : res;
  for (const a of list) { const w = KINDS[a.k].want; let miss = null; for (const n in w) if (left[n] < w[n]) (miss = miss || []).push(n); if (!miss) for (const n in w) left[n] -= w[n]; if (miss) { unmet.set(a, miss); if (a === extra) ok = false; } sh--; if (sh < 0) cold++; }
  return { s, left, unmet, ok, cold, res };
}
function fits(W, h, kind) { const A = h.A || (h.A = allocate(W, h)); const w = KINDS[kind].want; for (const n in w) if (A.left[n] < w[n]) return false; if (kind === 'beaver' && !W.L.damSite(h.x, h.z, HOME_R[h.lv] + 6)) return A.s.water > 0; return true; }
function missing(W, h, kind) { const A = h.A || (h.A = allocate(W, h)), w = KINDS[kind].want, m = []; for (const n in w) for (let i = Math.max(0, A.left[n]); i < w[n]; i++) m.push(n); return m; }

/* ---- acts ---- */
function canPlace(W, k, what, x, z) {
  const L = W.L, near = Math.sqrt((k.x - x) ** 2 + (k.z - z) ** 2);
  if (near > REACH) return 'Too far: walk closer';
  if (L.edge(x, z) < 15) return 'Too close to the mountains';
  if (what === 'home') {
    if (L.water(x, z) < 1) return 'Not in the water'; if (L.slope(x, z) > .5) return 'Too steep';
    for (const h of W.homes) if ((h.x - x) ** 2 + (h.z - z) ** 2 < HOME_GAP * HOME_GAP) return 'Too close to another lantern';
    if (inPond(W, x, z)) return 'Not in the water';
    if (k.glow < price(W, k, 'home')) return 'Not enough glow'; return '';
  }
  const h = homeAt(W, x, z); if (!h || h.k !== k.i) return h ? 'That is ' + W.k[h.k].name + '’s land' : 'Plant inside your lantern light';
  const T = WORKS[what]; if (Math.sqrt((h.x - x) ** 2 + (h.z - z) ** 2) < 4.2) return 'Too close to the lantern';
  if (what === 'willow') { const w = L.water(x, z); if (w > 9) return 'Willows grow beside a stream'; }
  if (L.water(x, z) < .3) return 'Not in the water'; if (L.slope(x, z) > .75) return 'Too steep';
  if (inPond(W, x, z)) return 'Not in the pond';
  for (const w of W.works) if ((w.x - x) ** 2 + (w.z - z) ** 2 < (WORKS[w.k].r + T.r - .3) ** 2) return 'No room here';
  if (k.glow < price(W, k, what)) return 'Not enough glow'; return '';
}
function inPond(W, x, z) { const C = TWL.CELL, c = Math.round(z / C) * TWL.N + Math.round(x / C); for (const p of W.ponds) if (p.set.has(c)) return p; return null; }
function op(W, ki, a) {
  const k = W.k[ki]; if (!k || W.over) return 'no'; const [t, p, x, z] = a;
  if (t === 'dream') { const d = k.doffer && k.doffer[p]; if (d) { k.dream = d; k.doffer = null; k.dm = DREAMS[d].rel ? DREAMS[d].rel(k) : 0; k.dn = dreamN(W, k, d); ev(W, 'dream', { k: ki, d }); } return ''; }
  if (t === 'redream') { if (!k.dream) return 'No dream yet'; if (k.glow < 10) return 'Not enough glow'; k.glow -= 10; k.dreamt.push(k.dream); k.dream = null; offerDreams(W, k); return ''; }
  if (t === 'boon') { if (k.offer && BOONS[k.offer[p]]) { k.boons.push(k.offer[p]); ev(W, 'boon', { k: ki, b: k.offer[p] }); k.offer = null; } return ''; }
  if (t === 'emote') { ev(W, 'emote', { k: ki, e: clampI(p, 0, 5) }); return ''; }
  if (k.stun > 0) return 'Stunned';
  if (t === 'home') { const e = canPlace(W, k, 'home', p, x); if (e) return e; k.glow -= price(W, k, 'home'); const h = { id: W.nid++, k: ki, x: p, z: x, lv: 1, take: 0, by: -1, born: W.t, last: W.t }; W.homes.push(h); k.stats.home++; ev(W, 'home', { k: ki, x: p, z: x, h: h.id }); return ''; }
  if (t === 'work') { if (!WORKS[p]) return 'no'; const e = canPlace(W, k, p, x, z); if (e) return e; k.glow -= price(W, k, p); const h = homeAt(W, x, z); W.works.push({ id: W.nid++, h: h.id, k: p, x, z, g: 0 }); k.stats.planted++; ev(W, 'work', { k: ki, w: p, x, z }); return ''; }
  if (t === 'up') { const h = byId(W.homes, p); if (!h || h.k !== ki) return 'no'; if (h.lv >= 3) return 'Already at its brightest'; if (dist(h, k) > REACH) return 'Too far: walk closer'; const c = price(W, k, 'up' + (h.lv + 1)); if (k.glow < c) return 'Not enough glow'; k.glow -= c; h.lv++; h.A = null; ev(W, 'up', { k: ki, x: h.x, z: h.z, h: h.id }); return ''; }
  if (t === 'dig') { const w = byId(W.works, p); if (!w) return 'no'; const h = byId(W.homes, w.h); if (!h || h.k !== ki) return 'Not yours'; if (dist(w, k) > REACH) return 'Too far: walk closer'; W.works.splice(W.works.indexOf(w), 1); k.glow += Math.floor(WORKS[w.k].cost / 2); h.A = null; ev(W, 'dig', { k: ki, x: w.x, z: w.z }); return ''; }
  if (t === 'clap') { if (k.clap > 0) return 'Not ready'; k.clap = has(k, 'thunder') ? 8 : 12; doClap(W, k); return ''; }
  if (t === 'drop') { for (const b of W.an) if (b.ld === ki) letGo(W, b); return ''; }
  return 'no';
}
const clampI = (v, a, b) => Math.max(a, Math.min(b, v | 0));
function letGo(W, a, fear) { a.ld = -1; a.st = 'wild'; a.h = 0; a.think = fear ? 5 : 1.2; if (fear) flee(W, a, fear, 22); else { a.tx = a.x; a.tz = a.z; } }
function flee(W, a, from, d) { let x = a.x - from.x, z = a.z - from.z; const l = Math.sqrt(x * x + z * z) || 1; a.tx = TWL.clamp(a.x + x / l * d, 18, TWL.SIZE - 18); a.tz = TWL.clamp(a.z + z / l * d, 18, TWL.SIZE - 18); a.run = 3; }
function doClap(W, k) {
  const r = has(k, 'thunder') ? 13 : 9.5; ev(W, 'clap', { k: k.i, x: k.x, z: k.z, r });
  for (const o of W.k) if (o !== k && dist(o, k) < r) { o.stun = Math.max(o.stun, 1.3); o.luring = 0; o.lureP = 0; for (const a of W.an) if (a.ld === o.i) letGo(W, a, k); const l = Math.min(6, Math.floor(o.glow * .1)); if (l > 0) { o.glow -= l; k.glow += l; } ev(W, 'stun', { k: o.i, by: k.i, x: o.x, z: o.z, g: l }); }
  for (const a of W.an) if (dist(a, k) < r) { if (a.st === 'hunt') { a.st = 'home'; a.goal = 0; a.run = 3; ev(W, 'scared', { k: k.i, x: a.x, z: a.z }); } else if (a.st === 'wild' || a.st === 'go') { a.st = 'wild'; a.goal = 0; a.think = 4; flee(W, a, k, 20); } }
}

/* ---- animals ---- */
function pick(W) { const s = season(W); let T = 0; const w = KK.map((k) => { let v = KINDS[k].w; if (s === 0 && (k === 'rabbit' || k === 'deer')) v *= 1.4; if (W.day > 3 && 'fox heron otter bear wolf'.includes(k)) v *= 1.5; const n = W.an.filter((a) => a.k === k && a.st !== 'home').length; v /= 1 + n * .6; T += v; return v; }); let q = W.R() * T; for (let i = 0; i < KK.length; i++) { q -= w[i]; if (q <= 0) return KK[i]; } return 'rabbit'; }
function spawn(W, kind, any, at) {
  const L = W.L, R = W.R; let x, z;
  if (at) { x = at.x; z = at.z; } else for (let i = 0; i < 40; i++) {
    if (kind === 'beaver' || kind === 'otter') { const S = L.streams[1 + (R() * (L.streams.length - 1)) | 0], p = S.pts[(R() * S.pts.length) | 0]; x = p.x; z = p.z; } else { x = 20 + R() * (TWL.SIZE - 40); z = 20 + R() * (TWL.SIZE - 40); }
    if (L.edge(x, z) > 17 && (kind === 'beaver' || kind === 'otter' || L.open(x, z)) && !homeAt(W, x, z) && (any || W.k.every((k) => (k.x - x) ** 2 + (k.z - z) ** 2 > 500))) break;
  }
  const a = { id: W.nid++, k: kind, x, z, dir: R() * 6.28, st: 'wild', h: 0, goal: 0, ld: -1, tx: x, tz: z, think: R() * 3, un: 0, sad: 0, run: 0, born: W.t, was: -1 };
  W.an.push(a); return a;
}
function settle(W, a, h, led) {
  a.st = 'home'; a.h = h.id; a.goal = 0; a.ld = -1; a.un = 0; a.think = 0; h.A = null; h.last = W.t; const k = W.k[h.k];
  let bonus = 0; if (led) { k.led++; bonus = 2; if (a.was >= 0 && a.was !== h.k) { k.stats.stolen++; bonus = 5; } k.pts += bonus; k.stats.lead = (k.stats.lead || 0) + bonus; }
  const first = !W.an.some((b) => b !== a && b.k === a.k && b.st === 'home' && byId(W.homes, b.h) && byId(W.homes, b.h).k === h.k) && !(k.seen || (k.seen = {}))[a.k];
  if (first) { k.seen[a.k] = 1; k.pts += 3; k.stats.first += 3; }
  a.was = h.k; ev(W, 'settle', { k: h.k, a: a.k, x: a.x, z: a.z, led: led ? 1 : 0, first: first ? 1 : 0, p: bonus + (first ? 3 : 0) });
}
function leave(W, a, why) { const h = byId(W.homes, a.h); if (h) { h.A = null; ev(W, 'leave', { k: h.k, a: a.k, x: a.x, z: a.z, why }); } a.st = 'wild'; a.h = 0; a.goal = 0; a.un = 0; a.think = 5; a.tx = a.x + (W.R() - .5) * 30; a.tz = a.z + (W.R() - .5) * 30; }
function stepAnimal(W, a) {
  const L = W.L, R = W.R, K = KINDS[a.k]; let sp = K.sp * .28; a.think -= DT; if (a.run > 0) { a.run -= DT; sp = K.sp * 1.5; }
  if (a.ld >= 0) { const k = W.k[a.ld]; const idx = W.an.filter((b) => b.ld === a.ld && b.id < a.id).length, d = dist(a, k), gap = 2.2 + idx * 1.5; if (d > 30) letGo(W, a); else { a.tx = k.x; a.tz = k.z; sp = d > gap ? Math.min(SPEED * 1.12, d * 2.2) : 0; } }
  else if (a.st === 'wild') {
    if (a.think <= 0) {
      a.think = 2.2 + R() * 2;
      let best = null, bs = -1e9; if (W.t - a.born > 4) for (const h of W.homes) { const d = dist(a, h); if (d > 62 + 10 * h.lv) continue; if (!fits(W, h, a.k)) continue; const s = 14 * h.lv - d * .5 + R() * 8 - (h.k === a.was ? 6 : 0); if (s > bs) { bs = s; best = h; } }
      if (best) { a.st = 'go'; a.goal = best.id; }
      else if (a.k === 'stag') { a.tx = 40 + R() * 144; a.tz = 40 + R() * 144; a.think = 9; }
      else for (let i = 0; i < 6; i++) { const x = a.x + (R() - .5) * 26, z = a.z + (R() - .5) * 26; if (L.edge(x, z) > 17 && L.slope(x, z) < .7) { a.tx = x; a.tz = z; break; } }
    }
    if (a.k === 'stag') sp = K.sp * .5;
    for (const k of W.k) if (!a.run && dist(k, a) < (a.k === 'stag' ? 7 : 3.5) && k.mv && k.luring !== a.id) flee(W, a, k, 9);
  } else if (a.st === 'go') {
    const h = byId(W.homes, a.goal); if (!h || (a.think <= 0 && !fits(W, h, a.k))) { a.st = 'wild'; a.think = 1; a.goal = 0; }
    else { if (a.think <= 0) a.think = 1; a.tx = h.x; a.tz = h.z; sp = K.sp * .62; if (dist(a, h) < HOME_R[h.lv] * .72) { if (fits(W, h, a.k)) settle(W, a, h, 0); else { a.st = 'wild'; a.think = 3; } } }
  } else if (a.st === 'hunt') {
    const t = byId(W.an, a.goal); if (!t || t.st !== 'home') { a.st = 'home'; a.goal = 0; } else { a.tx = t.x; a.tz = t.z; sp = K.sp * .62; if (dist(a, t) < 1.8) { const h = byId(W.homes, t.h); ev(W, 'hunt', { k: h.k, a: t.k, x: t.x, z: t.z }); W.k[h.k].stats.lost++; leave(W, t, 'wolf'); flee(W, t, a, 26); t.think = 7; a.st = 'home'; a.goal = 0; } }
  } else if (a.st === 'home') {
    const h = byId(W.homes, a.h); if (!h) { a.st = 'wild'; a.h = 0; }
    else { const p = 'heron otter beaver'.includes(a.k) ? pondOf(W, h) : null; if (a.think <= 0) { a.think = 2 + R() * 4; const r = HOME_R[h.lv] * .8; if (p && R() < .85) { const c = p.f.cells[(R() * p.f.cells.length) | 0]; a.tx = (c % TWL.N) * TWL.CELL; a.tz = ((c / TWL.N) | 0) * TWL.CELL; } else { a.tx = h.x + (R() - .5) * 2 * r * .7; a.tz = h.z + (R() - .5) * 2 * r * .7; } } if (dist(a, h) > HOME_R[h.lv] + 4) sp = K.sp; if (a.sad) sp *= .5; }
  }
  const lured = W.k.some((k) => k.luring === a.id); if (lured) sp = 0;
  const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.sqrt(dx * dx + dz * dz); a.mv = 0;
  if (d > .5 && sp > 0) { const m = Math.min(d, sp * DT); a.x = TWL.clamp(a.x + dx / d * m, 8, TWL.SIZE - 8); a.z = TWL.clamp(a.z + dz / d * m, 8, TWL.SIZE - 8); a.dir = Math.atan2(dx, dz); a.mv = sp > K.sp * .5 ? 2 : 1; }
}
const pondOf = (W, h) => { for (const p of W.ponds) if (p.lv > .5 && touches(W, h, p)) return p; return null; };

/* ---- the beavers' dams ---- */
/* the best place beavers of this home could dam: never on a pond that is there, never drowning a lantern */
function damFor(W, h) {
  const hs = W.homes.includes(h) ? W.homes : W.homes.concat(h);
  return W.L.damSite(h.x, h.z, HOME_R[h.lv] + 6, (x, z) => W.ponds.some((p) => (p.f.x - x) ** 2 + (p.f.z - z) ** 2 < 200) || hs.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o === h ? 9 : 50)),
    (f) => !f.cells.some((c) => { const cx = (c % TWL.N) * TWL.CELL, cz = ((c / TWL.N) | 0) * TWL.CELL; return hs.some((o) => (cx - o.x) ** 2 + (cz - o.z) ** 2 < 12); }) && !W.ponds.some((p) => f.cells.some((c) => p.set.has(c))));
}
function stepDams(W) {
  for (const h of W.homes) { const b = W.an.filter((a) => a.h === h.id && a.st === 'home' && a.k === 'beaver'); if (!b.length) continue;
    let mine = W.ponds.filter((p) => p.h === h.id).length; if (mine >= Math.min(2, b.length)) continue;
    if (W.ponds.some((p) => !p.keep && touches(W, h, p))) { const p = W.ponds.find((q) => !q.keep && touches(W, h, q)); p.h = h.id; p.keep = 1; continue; }
    if (mine && b.length < 2) continue;
    const f = damFor(W, h); if (!f) continue;
    W.ponds.push({ id: W.nid++, h: h.id, si: f.si, pi: f.pi, f, set: new Set(f.cells), lv: 0, keep: 1, near: {} }); ev(W, 'dam', { k: h.k, x: f.x, z: f.z, m: Math.round(f.area) });
  }
  for (let i = W.ponds.length - 1; i >= 0; i--) { const p = W.ponds[i], h = byId(W.homes, p.h); p.keep = h && W.an.some((a) => a.h === h.id && a.st === 'home' && a.k === 'beaver') ? 1 : 0; const was = p.lv; p.lv = TWL.clamp(p.lv + (p.keep ? .5 / 14 : -.5 / 40), 0, 1); if (p.lv <= 0 && !p.keep) { ev(W, 'burst', { x: p.f.x, z: p.f.z, k: h ? h.k : -1 }); W.ponds.splice(i, 1); }
    if (p.lv > .6 && was <= .6) for (let j = W.works.length - 1; j >= 0; j--) { const w = W.works[j]; if (p.set.has(Math.round(w.z / TWL.CELL) * TWL.N + Math.round(w.x / TWL.CELL)) && w.k !== 'willow') { ev(W, 'drown', { x: w.x, z: w.z }); W.works.splice(j, 1); } } }
}

/* ---- a tick ---- */
function stepDream(W, k) {
  k.dt += DT; if (k.dt < 1) return; k.dt = 0; if (W.noDream) return;
  if (!k.dream) { if (!k.doffer && W.an.some((a) => a.st === 'home' && (byId(W.homes, a.h) || {}).k === k.i) && (k.dw = (k.dw || 0) + 1) > 5) { k.dw = 0; offerDreams(W, k); } return; }
  k.dn = dreamN(W, k, k.dream); if (k.dn >= DREAMS[k.dream].need) { const D = DREAMS[k.dream]; k.pts += D.pts; k.stats.dream = (k.stats.dream || 0) + D.pts; k.stats.dreams = (k.stats.dreams || 0) + 1; ev(W, 'dreamt', { k: k.i, d: k.dream, p: D.pts, x: k.x, z: k.z }); k.dreamt.push(k.dream); k.dream = null; k.dw = 0; }
}
function stepKeeper(W, k) {
  stepDream(W, k);
  if (k.stun > 0) { k.stun -= DT; k.mv = 0; } if (k.clap > 0) k.clap -= DT;
  if (k.ai || k.auto) { let x = k.ix, z = k.iz; const l = Math.sqrt(x * x + z * z); if (l > 1) { x /= l; z /= l; } moveKeeper(W, k, x, z, DT); }
  // seed flowers
  for (let i = 0; i < W.motes.length; i++) { const m = W.motes[i]; if (m.on) { if ((m.x - k.x) ** 2 + (m.z - k.z) ** 2 < 5.8) { m.on = 0; m.at = W.t + 70 + W.R() * 45; k.glow += 2; ev(W, 'mote', { k: k.i, x: m.x, z: m.z, i }); } } }
  // the old stones
  for (let i = 0; i < W.shr.length; i++) { const s = W.shr[i]; if (!(k.found & (1 << i)) && !k.offer && dist(s, k) < 4) { k.found |= 1 << i; k.nfound++; const pool = Object.keys(BOONS).filter((b) => !k.boons.includes(b)); k.offer = []; for (let q = 0; q < 3; q++) k.offer.push(pool.splice((W.R() * pool.length) | 0, 1)[0]); const first = s.by < 0; if (first) { s.by = k.i; k.pts += 3; k.stats.first += 3; } ev(W, 'shrine', { k: k.i, x: s.x, z: s.z, first: first ? 1 : 0 }); } }
  // calling an animal
  const max = has(k, 'flock') ? 5 : 3, following = W.an.filter((a) => a.ld === k.i);
  if (k.hold && k.stun <= 0) {
    let a = byId(W.an, k.luring); if (a && (dist(a, k) > 9.5 || a.ld >= 0 || (a.st === 'home' && byId(W.homes, a.h).k === k.i && !k.own))) a = null;
    if (!a) { k.lureP = 0; k.luring = 0; if (following.length < max) { let bs = 7.8; for (const b of W.an) { if (b.ld >= 0) continue; const bh = b.st === 'home' || b.st === 'hunt' ? byId(W.homes, b.h) : null; if (bh && bh.k === k.i) continue; let d = dist(b, k); if (d < 7.8) { if (bh && !b.sad) d += 3; if (d < bs) { bs = d; a = b; } } } } if (a) k.luring = a.id; }
    if (a) { const T = lureTime(W, k, a); if (T === Infinity) k.lureP = 0; else k.lureP += DT / T; if (k.lureP >= 1) { const h = byId(W.homes, a.h); if (h) { ev(W, 'steal', { k: k.i, from: h.k, a: a.k, x: a.x, z: a.z }); W.k[h.k].stats.lost++; h.A = null; } else ev(W, 'follow', { k: k.i, a: a.k, x: a.x, z: a.z }); a.ld = k.i; a.st = 'led'; a.h = 0; a.goal = 0; k.luring = 0; k.lureP = 0; } }
  } else { k.luring = 0; k.lureP = 0; }
  // coming home with them
  if (following.length) { const h = homeAt(W, k.x, k.z); if (h && h.k === k.i) for (const a of following) if (dist(a, h) < HOME_R[h.lv] + 1 && fits(W, h, a.k)) settle(W, a, h, 1); }
}
function lureTime(W, k, a) {
  let T = 1.1; const h = byId(W.homes, a.h);
  if (a.k === 'stag') T = 3.2;
  if (h && h.k !== k.i) { const o = W.k[h.k]; T = a.sad ? 1.8 : 3.8 + 1.9 * h.lv; if (!a.sad && has(o, 'roots')) T *= 2; if (!a.sad && dist(o, a) < 13) return Infinity; }
  return has(k, 'song') ? T / 2 : T;
}
function moveKeeper(W, k, x, z, dt) {
  const L = W.L, m = Math.sqrt(x * x + z * z); k.mv = 0; if (k.stun > 0 || m < .05) return; const n = W.an.filter((a) => a.ld === k.i).length;
  let sp = SPEED * (has(k, 'swift') ? 1.2 : 1) * (1 - .05 * Math.min(3, n)); if (L.riverD(k.x, k.z) < -.8 && !L.onFord(k.x, k.z)) sp *= .55; else { const p = inPond(W, k.x, k.z); if (p && p.lv > .4) sp *= .62; }
  const nx = k.x + x * sp * dt, nz = k.z + z * sp * dt, up = (L.at(nx, nz) - L.at(k.x, k.z)) / (sp * m * dt); if (up > .45) sp *= Math.max(.12, 1 - (up - .45) * 1.1);
  k.x = TWL.clamp(k.x + x * sp * dt, 9, TWL.SIZE - 9); k.z = TWL.clamp(k.z + z * sp * dt, 9, TWL.SIZE - 9); k.dir = Math.atan2(x, z); k.mv = 1;
}
function income(W, k) { let g = 0; for (const a of W.an) if (a.st === 'home' && !a.sad) { const h = byId(W.homes, a.h); if (h && h.k === k.i) g += .009 + .008 * Math.min(6, KINDS[a.k].pts); } return g * (has(k, 'glow') ? 1.25 : 1) + .1; }
function leaders(W) {
  const v = { land: [], kinds: [], pond: [], lead: [], roam: [] };
  for (const k of W.k) { const hs = W.homes.filter((h) => h.k === k.i), ids = new Set(hs.map((h) => h.id)), an = W.an.filter((a) => a.st === 'home' && ids.has(a.h)); v.land.push(hs.reduce((s, h) => s + Math.round(HOME_R[h.lv] ** 2 * 3.1416), 0)); v.kinds.push(new Set(an.map((a) => a.k)).size); v.pond.push(W.ponds.reduce((m, p) => p.keep && ids.has(p.h) ? Math.max(m, Math.round(p.f.area)) : m, 0)); v.lead.push(k.led); v.roam.push(k.nfound); }
  const T = {}; for (const t of TK) { const m = Math.max(...v[t]), w = v[t].filter((q) => q === m).length; T[t] = { v: v[t], k: m > 0 && w === 1 ? v[t].indexOf(m) : -1 }; } return T;
}
function dusk(W) {
  const pay = W.k.map(() => 0); for (const a of W.an) if (a.st === 'home' && !a.sad) { const h = byId(W.homes, a.h); if (h) pay[h.k] += KINDS[a.k].pts * (season(W) === 3 ? 2 : 1); }
  W.k.forEach((k, i) => { k.pts += pay[i]; k.stats.dusk = (k.stats.dusk || 0) + pay[i]; k.hist.push(k.pts); }); ev(W, 'dusk', { pay, day: W.day });
  // wolves go hunting where nobody stands guard
  for (const a of W.an) if (a.k === 'wolf' && a.st === 'home' && !a.sad) { const h = byId(W.homes, a.h); let b = null, bd = 75; for (const t of W.an) if (t.st === 'home' && (t.k === 'rabbit' || t.k === 'deer')) { const o = byId(W.homes, t.h); if (!o || o.k === h.k || o.lv >= 3 || W.an.some((g) => g.h === o.id && (g.k === 'bear' || g.k === 'wolf'))) continue; const d = dist(t, a); if (d < bd) { bd = d; b = t; } } if (b) { a.st = 'hunt'; a.goal = b.id; ev(W, 'howl', { k: byId(W.homes, b.h).k, by: h.k, x: a.x, z: a.z }); } }
}
function nextDay(W) {
  const s0 = season(W); W.day++; const end = W.day >= W.days, s1 = end ? -1 : season(W);
  if (s1 !== s0) { const T = leaders(W); for (const t of TK) if (T[t].k >= 0) { W.k[T[t].k].pts += TITLE_PTS; W.k[T[t].k].stats.titles += TITLE_PTS; } ev(W, 'season', { s: s1, won: TK.map((t) => T[t].k) }); }
  if (end) { W.over = 1; ev(W, 'over', {}); return; }
  if (s1 === 2 && !W.stagDone) { W.stagDone = 1; const z = 24; for (let i = 0; i < 7; i++) spawn(W, 'deer', true, { x: 100 + i * 4, z: z + (i % 3) * 3 }); }
  if (W.day === Math.round(W.days * .34) || W.day === Math.round(W.days * .67)) { let p = null; for (let i = 0; i < 60 && !p; i++) { const x = 40 + W.R() * 144, z = 40 + W.R() * 144; if (W.L.open(x, z) && !homeAt(W, x, z)) p = { x, z }; } const a = spawn(W, 'stag', true, p); ev(W, 'stag', { x: a.x, z: a.z }); }
}
function step(W) {
  if (W.over) return; W.t += DT; if (!W.holdDay) W.dayT += DT;
  const s = season(W); W.s = s;
  if (root.TWAI) for (const k of W.k) if (k.ai) root.TWAI.think(W, k);
  for (const k of W.k) stepKeeper(W, k);
  for (const a of W.an.slice()) stepAnimal(W, a);
  for (const m of W.motes) if (!m.on && W.t > m.at) m.on = 1;
  for (const w of W.works) if (w.g < 1) { const h = byId(W.homes, w.h), b = h && has(W.k[h.k], 'thumb') ? 2 : 1; w.g = Math.min(1, w.g + DT * b / WORKS[w.k].grow); if (w.g >= 1 && h) { h.A = null; ev(W, 'grown', { k: h.k, w: w.k, x: w.x, z: w.z }); } }
  const n = Math.round(W.t / DT);
  if (n % 5 === 0) {
    stepDams(W); for (const k of W.k) k.glow = Math.min(999, k.glow + income(W, k) * .5);
    for (const h of W.homes) { const A = h.A = allocate(W, h); let c = A.cold, any = 0;
      for (const a of A.res.slice().reverse()) { let why = 0; if (A.unmet.has(a)) { why = 1; a.un += .5; if (a.un > 18) { leave(W, a, 'want'); continue; } } else a.un = Math.max(0, a.un - 1); if (!why && s === 1 && !A.s.water) why = 2; if (!why && s === 3 && c > 0) { why = 3; c--; } a.sad = why; a.miss = A.unmet.get(a) || null; any++; }
      h.n = any; if (any) h.last = W.t;
      // an empty home is anybody's
      let by = -1; for (const k of W.k) if (dist(k, h) < 4.5) { if (k.i === h.k) { by = -2; break; } by = k.i; } if (!any && by >= 0 && W.t - h.born > 20) { h.by = by; h.take += .5 / 6; if (h.take >= 1) { ev(W, 'claim', { k: by, from: h.k, x: h.x, z: h.z }); h.k = by; h.take = 0; h.by = -1; h.born = W.t; } } else h.take = Math.max(0, h.take - .1);
    }
    if (n % 30 === 0 && !W.noWild) { const wild = W.an.filter((a) => a.st !== 'home').length; if (wild < (s === 0 ? 16 : 13)) spawn(W, pick(W)); for (let i = W.an.length - 1; i >= 0; i--) { const a = W.an[i]; if (a.st === 'wild' && a.k !== 'stag' && W.t - a.born > 170 && W.k.every((k) => dist(k, a) > 42)) { W.an.splice(i, 1); break; } } }
  }
  if (!W.holdDay) { if (!W.dusked && W.dayT >= DAY - 9) { W.dusked = 1; dusk(W); } if (W.dayT >= DAY) { W.dayT = 0; W.dusked = 0; nextDay(W); } }
}
/* final order: points, then animals living with you, then led home */
function standings(W) { const n = (k) => W.an.filter((a) => a.st === 'home' && (byId(W.homes, a.h) || {}).k === k.i).length; return W.k.slice().sort((a, b) => b.pts - a.pts || n(b) - n(a) || b.led - a.led || a.i - b.i); }
const api = { create, addKeeper, step, op, canPlace, price, supply, allocate, fits, missing, homeAt, inPond, season, leaders, income, moveKeeper, lureTime, standings, dist, byId, ev, spawn, has, touches, pondRoom, settle, leave,
  DT, DAY, REACH, SPEED, SEASONS, HOME_R, HOME_GAP, WORKS, WK, KINDS, KK, BOONS, DREAMS, DK, dreamN, offerDreams, damFor, TITLES, TK, TITLE_PTS, COLORS, NAMES };
root.TWSim = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
