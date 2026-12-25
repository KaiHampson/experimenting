/* Tanglewild: the rules. One page (the host) runs this at 10 ticks a second and streams the result to the others.
   Keepers, whether people or computers, act only through input() and op(), so everyone plays by the same rules. */
(function (root) {
'use strict';
const TWL = root.TWLand || require('./land.js'), Q = root.TWKinds || require('./kinds.js');
const { WORKS, WK, KINDS, KK, TOOLS, GROUND, ELEM, EK, hitsFor } = Q;
const DT = .1, DAY = 60, DAYS_PER_SEASON = 3, REACH = 15, SPEED = 8.6;
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const HOME_R = [0, 15, 18.5, 22], HOME_GAP = 33;
const ROOM = [0, 7, 10, 15], CROWD = 285, WILD = 15, YOUNG = 32, CER = 8.5, THROW = 17; // WILD: creatures roaming each of the eight lands. CER: seconds a welcome takes; creatures one lantern can keep, creatures in the whole valley, seconds a young one takes to grow
const NEAT = KK.slice().sort((a, b) => KINDS[a].pts - KINDS[b].pts), RANK = {}; NEAT.forEach((k, i) => { RANK[k] = i; });
const BOONS = {
  swift:  { n: 'Swift feet', d: 'Walk 20% faster' },
  thumb:  { n: 'Green thumb', d: 'Plants grow twice as fast' },
  thrift: { n: 'Thrifty hands', d: 'Everything costs 20% less' },
  song:   { n: 'Sweet bubbles', d: 'Bigger creatures need one bubble fewer' },
  roots:  { n: 'Deep roots', d: 'Your creatures’ satisfaction falls half as fast' },
  glow:   { n: 'Bright heart', d: 'Animals give you 25% more glow' },
  flock:  { n: 'Long string', d: 'Tow 5 bubbles at once instead of 3' },
  thunder:{ n: 'Thunderclap', d: 'Your clap reaches further and comes back sooner' },
};
const TITLES = {
  land:  { n: 'Widest lands', d: 'most lantern light' },
  kinds: { n: 'Most kinds', d: 'most kinds of animal' },
  pond:  { n: 'Great water', d: 'most water in one light' },
  lead:  { n: 'Shepherd', d: 'most creatures brought home' },
  roam:  { n: 'Wanderer', d: 'most old stones found' },
};
/* dreams: a goal you pick for yourself. Reach it for its points, then dream again. */
const mineOf = (W, k) => W.an.filter((a) => (a.st === 'home' || a.st === 'hunt') && (byId(W.homes, a.h) || {}).k === k.i);
const cnt = (q) => (W, k) => mineOf(W, k).filter((a) => a.k === q).length, grp = (g) => (W, k) => mineOf(W, k).filter((a) => KINDS[a.k].g === g).length, best = (f) => (W, k) => W.homes.reduce((m, h) => h.k === k.i ? Math.max(m, f(W, h)) : m, 0);
const water = (W, h) => { const G = habitat(W, h); return Math.round(G.pool + G.pond); };
const DREAMS = {
  warren: { n: 'Tufthare country', d: '5 Tufthares living with you', need: 5, pts: 30, i: 'rabbit', f: cnt('rabbit') }, herd: { n: 'The great herd', d: '4 Dappleharts living with you', need: 4, pts: 40, i: 'deer', f: cnt('deer') },
  hollow: { n: 'Fox hollow', d: '2 Rustbrushes living with you', need: 2, pts: 45, i: 'fox', f: cnt('fox') }, bears: { n: 'Bear country', d: '2 Honeybacks living with you', need: 2, pts: 50, i: 'bear', f: cnt('bear') }, pack: { n: 'The pack', d: '2 Briarwolves living with you', need: 2, pts: 50, i: 'wolf', f: cnt('wolf') },
  crown: { n: 'The Moonstag', d: 'Give the Moonstag a home', need: 1, pts: 45, i: 'stag', f: cnt('stag') }, whale: { n: 'Room for a whale', d: 'Give a Whalet a home', need: 1, pts: 55, i: 'whalet', f: cnt('whalet') },
  shoal: { n: 'Water garden', d: '7 water creatures living with you', need: 7, pts: 45, i: 'glimmerfin', f: grp('water') }, marsh: { n: 'Queen of the bog', d: '5 marsh creatures living with you', need: 5, pts: 45, i: 'croakus', f: grp('marsh') }, dunes: { n: 'Little desert', d: '6 sand creatures living with you', need: 6, pts: 45, i: 'oasis', f: grp('sand') },
  snows: { n: 'Endless winter', d: '5 frost creatures living with you', need: 5, pts: 45, i: 'waddlecap', f: grp('frost') }, forge: { n: 'The warm ground', d: '5 ember creatures living with you', need: 5, pts: 45, i: 'kettletoise', f: grp('ember') }, dark: { n: 'Night garden', d: '5 gloam creatures living with you', need: 5, pts: 45, i: 'gloamcat', f: grp('gloam') },
  lake: { n: 'A lake of your own', d: '250 m² of water in one light', need: 250, pts: 40, i: 'isleback', f: best(water) }, peak: { n: 'Mountain maker', d: 'Ground 8 m above one of your lanterns', need: 8, pts: 35, i: 'glasshorn', f: best((W, h) => Math.floor(habitat(W, h).hill)) },
  young: { n: 'Nursery', d: '5 young born in your light from now on', need: 5, pts: 40, i: 'snowpuff', f: (W, k) => (k.stats.young || 0) - (k.dm || 0), rel: (k) => k.stats.young || 0 }, gifts: { n: 'Gift giver', d: '4 of your creatures carrying an element', need: 4, pts: 40, i: 'flarewing', f: (W, k) => mineOf(W, k).filter((a) => a.el).length },
  giants: { n: 'Big hearts', d: '3 creatures worth 8 or more', need: 3, pts: 50, i: 'mammoo', f: (W, k) => mineOf(W, k).filter((a) => KINDS[a.k].pts >= 8).length },
  lodges: { n: 'Three dams', d: 'Logsnouts keeping 3 ponds for you', need: 3, pts: 50, i: 'beaver', f: (W, k) => W.ponds.filter((p) => p.lv > .7 && (byId(W.homes, p.h) || {}).k === k.i).length },
  kinds: { n: 'Everyone welcome', d: '10 kinds of creature at once', need: 10, pts: 50, i: 'raccoon', f: (W, k) => new Set(mineOf(W, k).map((a) => a.k)).size }, lands: { n: 'A lit valley', d: '5 lanterns of your own', need: 5, pts: 40, i: 'lantern1', f: (W, k) => W.homes.filter((h) => h.k === k.i).length },
  beacon: { n: 'Beacon', d: '2 full-bright lanterns', need: 2, pts: 45, i: 'lantern3', f: (W, k) => W.homes.filter((h) => h.k === k.i && h.lv > 2).length }, stones: { n: 'Pilgrim', d: 'Visit all 5 old stones', need: 5, pts: 30, i: 'shrine', f: (W, k) => k.nfound },
  thief: { n: 'Sweet talker', d: 'Bring home 4 creatures popped out of rivals’ bubbles', need: 4, pts: 40, i: 'raccoon', f: (W, k) => k.stats.stolen - (k.dm || 0), rel: (k) => k.stats.stolen }, guide: { n: 'Pied piper', d: 'Bring 8 creatures home from now on', need: 8, pts: 35, i: 'deer', f: (W, k) => k.led - (k.dm || 0), rel: (k) => k.led },
};
const DK = Object.keys(DREAMS), dreamN = (W, k, id) => Math.max(0, Math.min(DREAMS[id].need, DREAMS[id].f(W, k)));
function offerDreams(W, k) { const pool = DK.filter((d) => !k.dreamt.includes(d) && !(W.k.length < 2 && d === 'thief') && !(d === 'crown' && !W.an.some((a) => a.k === 'stag' && a.st !== 'home')) && !(d === 'CROWN' && !W.an.some((a) => a.k === 'stag' && a.st !== 'home')) && (DREAMS[d].rel || dreamN(W, k, d) < DREAMS[d].need * .7)); k.doffer = []; while (k.doffer.length < 3 && pool.length) k.doffer.push(pool.splice((W.R() * pool.length) | 0, 1)[0]); if (!k.doffer.length) k.doffer = null; }
const TK = Object.keys(TITLES), TITLE_PTS = 8, STAG_FEAT = 0;
const COLORS = ['#ff8a3c', '#37b6ff', '#c06bff', '#ffd23c'];
const NAMES = ['Bramble', 'Sorrel', 'Pip', 'Wren', 'Tansy', 'Moss', 'Juniper', 'Rook'];
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2, dist = (a, b) => Math.sqrt(d2(a, b));

function create(o) {
  o = o || {};
  const L = o.land || TWL.make(o.seed || 1), R = TWL.rng((o.seed || 1) * 31 + 7);
  const W = { seed: o.seed || 1, L, R, t: 0, day: 0, dayT: 0, days: (o.days || 12), nid: 1, k: [], homes: [], works: [], an: [], ponds: [], ev: [], evn: 0, over: 0, holdDay: !!o.holdDay, noWild: !!o.noWild,
    motes: L.motes.map((m, i) => ({ x: m.x, z: m.z, on: 1, at: 0 })), shr: L.shrines.map((s) => ({ x: s.x, z: s.z, by: -1 })), sup: new Map(), spawnT: 0, stagDone: 0, herdDone: 0, titles: {}, relax: !!o.relax, free: !!o.free };
  for (let i = 0; i < (o.keepers || 4); i++) addKeeper(W, i, { name: NAMES[i], ai: true, skill: o.skill == null ? 1 : o.skill });
  W.thr = []; for (let g = 0; g < 8; g++) for (let i = 0; i < WILD; i++) spawn(W, pick(W, g), true, null, g);
  return W;
}
function addKeeper(W, i, p) {
  const s = W.L.starts[i % 4];
  const k = { i, name: p.name, hat: p.hat == null ? i : p.hat, ai: p.ai, skill: p.skill, style: p.style, x: s.x, z: s.z, dir: 0, mv: 0, ix: 0, iz: 0, hold: 0, glow: 34, pts: 0, stun: 0, clap: 0, th: 0, sg: 0, luring: 0, lureP: 0, boons: [], offer: null, dream: null, doffer: null, dreamt: [], dt: 0, dn: 0, dm: 0, found: 0, nfound: 0, led: 0, pin: '', hist: [], day: 0, B: null, stats: { home: 0, titles: 0, first: 0, planted: 0, stolen: 0, lost: 0 } };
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
/* the ground a lantern lights. Each patch belongs to the nearest lantern; worked out again only when land or lanterns change */
function habitat(W, h) {
  const L = W.L; let near = W.homes.filter((o) => o !== h && dist(o, h) < HOME_R[o.lv] + HOME_R[h.lv]), key = L.ver + ':' + h.lv; for (const o of near) key += ',' + o.id + '.' + o.lv;
  let G = h.G; if (!G || G.key !== key) {
    G = h.G = { key, clover: 0, sand: 0, moss: 0, frost: 0, ember: 0, gloam: 0, pool: 0, deep: 0, hill: 0, wet: [], pond: 0 }; const y0 = L.at(h.x, h.z), A = TWL.CELL * TWL.CELL;
    L.each(h.x, h.z, HOME_R[h.lv], (q, d) => { const x = (q % TWL.N) * TWL.CELL, z = ((q / TWL.N) | 0) * TWL.CELL; for (const o of near) { const e = (o.x - x) ** 2 + (o.z - z) ** 2; if (e < d * d && e < HOME_R[o.lv] ** 2) return; } if (L.h[q] - y0 > G.hill) G.hill = L.h[q] - y0; if (L.pl[q] > TWL.NOPOOL) { G.pool += A; if (L.pl[q] - L.h[q] > 1) G.deep += A; G.wet.push(q); } else if (L.g[q]) G[GROUND[L.g[q]]] += A; });
  }
  G.pond = 0; for (const p of W.ponds) if (p.lv > .7 && touches(W, h, p)) G.pond += Math.min(160, p.f.area); return G;
}
const isRes = (n) => Q.RES[n] && n !== 'hill' && n !== 'room';
function supply(W, h) {
  const G = habitat(W, h), s = { shelter: 0, water: 0, room: ROOM[h.lv], hill: G.hill, pool: G.pool + G.pond, deep: G.deep + G.pond * .3, pond: G.pond };
  for (const n of WK) s[n] = 0; for (const n of GROUND) if (n) s[n] = G[n];
  for (const w of W.works) if (w.h === h.id && w.g >= 1) s[w.k]++;
  for (const a of W.an) if (a.h === h.id && a.st === 'home') s[a.k] = (s[a.k] || 0) + 1;
  s.shelter = s.thicket + s.grove * 2 + s.den * 3; s.water = (s.pool > 8 || W.L.water(h.x, h.z) < HOME_R[h.lv] - 2) ? 1 : 0;
  return s;
}
function touches(W, h, p) { const key = h.id + ':' + h.lv; if (p.near[key] == null) { let n = 0; const r2 = HOME_R[h.lv] ** 2, N = TWL.N, C = TWL.CELL; for (const c of p.f.cells) { const x = (c % N) * C - h.x, z = ((c / N) | 0) * C - h.z; if (x * x + z * z < r2) n++; } p.near[key] = n >= 5 || (p.f.x - h.x) ** 2 + (p.f.z - h.z) ** 2 < r2 ? 1 : 0; } return p.near[key]; }
const hardy = (k) => { const q = KINDS[k]; return q.g === 'frost' || q.g === 'water' || q.g === 'ember' || q.way === 3; }, camel = (k) => 'sand ember'.includes(KINDS[k].g);
function allocate(W, h, extra) {
  const s = supply(W, h), left = Object.assign({}, s), res = W.an.filter((a) => a.h === h.id && (a.st === 'home' || a.st === 'join')); let ok = true; const unmet = new Map(); let cold = 0, sh = s.shelter;
  res.sort((a, b) => RANK[a.k] - RANK[b.k] || a.id - b.id); left.room -= res.length;
  const list = extra ? res.concat([extra]) : res;
  for (const a of list) { const w = KINDS[a.k].want; let miss = null; for (const n in w) if ((left[n] || 0) < w[n]) (miss = miss || []).push(n); const no = KINDS[a.k].no; if (!miss && no && s[no] > 10) miss = ['no']; if (!miss) for (const n in w) if (n !== 'hill') left[n] -= w[n]; if (miss) { unmet.set(a, miss); if (a === extra) ok = false; } if (hardy(a.k)) continue; sh--; if (sh < 0) cold++; }
  return { s, left, unmet, ok, cold, res };
}
const damOk = (W, h) => h.dk === W.L.ver + '.' + h.lv ? h.dv : (h.dk = W.L.ver + '.' + h.lv, h.dv = !!W.L.damSite(h.x, h.z, HOME_R[h.lv] + 6));
/* what is still missing before one more of this kind could live here: [{ n, have, need }] */
function missing(W, h, kind) {
  const A = h.A || (h.A = allocate(W, h)), K = KINDS[kind], m = []; for (const n in K.want) { const have = Math.max(0, A.left[n] || 0); if (have < K.want[n]) m.push({ n, have: Math.floor(have * 10) / 10, need: K.want[n] }); }
  if (K.no && A.s[K.no] > 10) m.push({ n: 'no', have: 0, need: 1, g: K.no }); if (kind === 'beaver' && A.s.pool < 25 && !damOk(W, h)) m.push({ n: 'pool', have: Math.floor(A.s.pool), need: 25 }); if (A.left.room < 1) m.push({ n: 'room', have: 0, need: 1 }); return m;
}
function fits(W, h, kind) { return missing(W, h, kind).length === 0; }

/* ---- acts ---- */
function canPlace(W, k, what, x, z) {
  const L = W.L, near = Math.sqrt((k.x - x) ** 2 + (k.z - z) ** 2);
  if (near > REACH) return 'Too far: walk closer';
  if (L.edge(x, z) < 15) return 'Too close to the mountains';
  if (what === 'home') {
    if (L.water(x, z) < 1 || L.poolAt(x, z) != null) return 'Not in the water'; if (L.slope(x, z) > .5) return 'Too steep';
    for (const h of W.homes) if ((h.x - x) ** 2 + (h.z - z) ** 2 < HOME_GAP * HOME_GAP) return 'Too close to another lantern';
    if (inPond(W, x, z)) return 'Not in the water';
    if (k.glow < price(W, k, 'home')) return 'Not enough glow'; return '';
  }
  const h = homeAt(W, x, z); if (!h || h.k !== k.i) return h ? 'That is ' + W.k[h.k].name + '’s land' : 'Plant inside your lantern light';
  const T = WORKS[what]; if (Math.sqrt((h.x - x) ** 2 + (h.z - z) ** 2) < 4.2) return 'Too close to the lantern';
  const bad = growErr(W, what, x, z); if (bad) return bad;
  for (const w of W.works) if ((w.x - x) ** 2 + (w.z - z) ** 2 < (WORKS[w.k].r + T.r - .3) ** 2) return 'No room here';
  if (k.glow < price(W, k, what)) return 'Not enough glow'; return '';
}
/* why a plant can't grow on this spot, or '' */
function growErr(W, what, x, z) {
  const L = W.L, on = WORKS[what].on, pool = L.poolAt(x, z) != null, pond = inPond(W, x, z);
  if (on === 'water') return pool || (pond && pond.lv > .6) ? '' : WORKS[what].n + (what === 'coral' ? ' grows' : ' grow') + ' in a pool or beaver pond';
  if (pool || L.water(x, z) < .3) return 'Not in the water'; if (pond) return 'Not in the pond'; if (L.slope(x, z) > .85) return 'Too steep';
  if (what === 'willow') { let near = L.water(x, z) <= 9; if (!near) L.each(x, z, 7, (q) => { if (L.pl[q] > TWL.NOPOOL) near = true; }); return near ? '' : 'Willows grow beside a stream or a pool'; }
  if (on) { const g = GROUND[L.ground(x, z)]; if (!on.includes(g)) return WORKS[what].n + ({ spike: ' grows', vent: ' opens' }[what] || ' grow') + ' only on ' + on.join(' or '); } return '';
}
/* what a brush stroke costs, or why it can't be done */
const STROKE = (t) => t < 4 ? .02 : t === 4 ? .28 : t === 5 ? .1 : t === 12 ? .03 : .14;
function canSculpt(W, k, t, x, z, s) {
  const L = W.L, r = TWL.BRUSH[s]; if (!(t >= 0 && t < TOOLS.length) || !r) return { err: 'no' };
  if (Math.sqrt((k.x - x) ** 2 + (k.z - z) ** 2) > REACH + 1) return { err: 'Too far: walk closer' }; if (L.edge(x, z) < 13) return { err: 'Too close to the mountains' };
  if (!W.free) { const h = homeAt(W, x, z); if (!h || h.k !== k.i) return { err: h ? 'That is ' + W.k[h.k].name + '’s land' : 'Shape land inside your lantern light' }; }
  if (t === 4) { for (const h of W.homes) if ((h.x - x) ** 2 + (h.z - z) ** 2 < (r + 2.6) ** 2) return { err: 'Too close to the lantern' }; for (const s of W.shr) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (r + 3) ** 2) return { err: 'Too close to the old stone' }; for (const w of W.works) if (WORKS[w.k].on !== 'water' && (w.x - x) ** 2 + (w.z - z) ** 2 < (r + 1) ** 2) return { err: WORKS[w.k].n + ' in the way' }; }
  if (t < 6 && W.ponds.length) { let hit = 0; L.each(x, z, r + 2, (q) => { for (const p of W.ponds) if (p.set.has(q)) hit = 1; }); if (hit) return { err: 'The Logsnouts look after this pond' }; for (const p of W.ponds) if ((p.f.x - x) ** 2 + (p.f.z - z) ** 2 < (r + 7) ** 2) return { err: 'Too close to the dam' }; }
  const q = L.look(t, x, z, s); if (q.err) return q; if (q.area < 1.2) return { err: t === 5 ? 'No pool here' : 'Nothing to change here', same: 1 };
  q.cost = Math.max(t === 12 ? 0 : 1, Math.round(q.area * STROKE(t) * (has(k, 'thrift') ? .8 : 1))); if (k.glow < q.cost) q.err = 'Not enough glow'; return q;
}
/* the gifts this creature could be given now, best first, or why not */
function giftsFor(W, k, a) {
  const h = a && byId(W.homes, a.h); if (!h || a.st !== 'home' || h.k !== k.i || a.baby > 0 || a.el) return []; const out = [];
  EK.forEach((e, i) => { const n = W.works.filter((w) => w.h === h.id && w.g >= 1 && ELEM[e].from.includes(w.k)).length, used = W.an.filter((b) => b.h === h.id && b.el === i + 1).length; if (n > used) out.push(i + 1); }); return out;
}
const GIFT = 12;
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
  if (t === 'sculpt') { const s = clampI(a[4], 0, 2), px = Math.round(x * 36) / 36, pz = Math.round(z * 36) / 36, q = canSculpt(W, k, p | 0, px, pz, s); if (q.err) return q.err; k.glow -= q.cost; W.L.shape(p | 0, px, pz, s); k.stats.shaped = (k.stats.shaped || 0) + q.area; resettle(W, px, pz, TWL.BRUSH[s] + 6); ev(W, 'shape', { k: ki, w: p | 0, x: px, z: pz, s }); return ''; }
  if (t === 'pin') { k.pin = KINDS[p] && k.pin !== p ? p : ''; return ''; }
  if (t === 'free') { const b = byId(W.an, p), h = b && byId(W.homes, b.h); if (!h || h.k !== ki) return 'Not yours'; if (dist(b, k) > REACH) return 'Too far: walk closer'; leave(W, b, 'free'); flee(W, b, h, 34); b.think = 9; return ''; }
  if (t === 'gift') { const b = byId(W.an, p); if (!b) return 'no'; if (dist(b, k) > REACH) return 'Too far: walk closer'; const g = giftsFor(W, k, b); if (!g.includes(x)) return 'No grown plant left to give that'; const c = Math.round(GIFT * (has(k, 'thrift') ? .8 : 1)); if (k.glow < c) return 'Not enough glow'; k.glow -= c; b.el = x; k.pts += 2; k.stats.first += 2; ev(W, 'gift', { k: ki, a: b.k, e: x, x: b.x, z: b.z, id: b.id }); return ''; }
  if (t === 'clap') { if (k.clap > 0) return 'Not ready'; k.clap = has(k, 'thunder') ? 8 : 12; doClap(W, k); return ''; }
  if (t === 'drop') { for (const b of W.an) if (b.ld === ki) letGo(W, b); return ''; }
  if (t === 'throw') { if (k.th > 0) return 'Not ready'; if (!isFinite(p) || !isFinite(x)) return 'no'; if (k.glow < 1) return 'Not enough glow'; let dx = p - k.x, dz = x - k.z; const d = Math.sqrt(dx * dx + dz * dz), m = d > THROW ? THROW / d : 1; dx *= m; dz *= m; const T = Math.min(d, THROW) / 27 + .08; k.th = .75; k.glow -= 1; if (d > .1) k.dir = Math.atan2(dx, dz); W.thr.push({ k: ki, x: k.x + dx, z: k.z + dz, id: z | 0, at: W.t + T }); ev(W, 'throw', { k: ki, x: k.x, z: k.z, tx: k.x + dx, tz: k.z + dz, d: T }); return ''; }
  if (t === 'send') { const L = W.an.filter((b) => b.ld === ki); if (!L.length) return 'You have no creature in tow'; let n = 0, why = ''; for (const b of L) { const h = bestHome(W, k, b); if (!h) { why = why || 'None of your homes has what it wants yet'; continue; } const c = sendCost(k, b); if (k.glow < c) { why = 'Not enough glow'; continue; } k.glow -= c; b.ld = -1; b.st = 'fly'; b.goal = h.id; b.tx = h.x; b.tz = h.z; n++; ev(W, 'send', { k: ki, a: b.k, x: b.x, z: b.z, id: b.id }); } return n ? '' : why; }
  if (t === 'play') { if (k.sg > 0) return 'Catch your breath first'; let n = 0; for (const b of W.an) if (b.st === 'home' && dist(b, k) < 15 && (byId(W.homes, b.h) || {}).k === ki) { b.att = 1; n++; } if (!n) return 'Stand among your own creatures to play'; k.sg = 12; ev(W, 'play', { k: ki, x: k.x, z: k.z, n }); return ''; }
  if (t === 'beat') { const b = byId(W.an, p); if (!b || b.st !== 'join' || (byId(W.homes, b.h) || {}).k !== ki || (b.beats || 0) >= 3 || W.t - (b.bt || 0) < .35 || !(b.cer > .55)) return 'no'; b.beats = (b.beats || 0) + 1; b.bt = W.t; ev(W, 'beat', { k: ki, id: b.id, x: b.x, z: b.z, n: b.beats }); return ''; }
  return 'no';
}
/* after the land changes: plants that can't live there any more go, and lanterns count again */
function resettle(W, x, z, r) { for (let i = W.works.length - 1; i >= 0; i--) { const w = W.works[i]; if ((w.x - x) ** 2 + (w.z - z) ** 2 < r * r && (WORKS[w.k].on || w.k === 'willow' || W.L.poolAt(w.x, w.z) != null) && growErr(W, w.k, w.x, w.z)) { ev(W, 'drown', { x: w.x, z: w.z, w: w.k }); W.works.splice(i, 1); } } for (const h of W.homes) h.A = null; }
const clampI = (v, a, b) => Math.max(a, Math.min(b, v | 0));
const sendCost = (k, a) => Math.max(1, Math.round((3 + KINDS[a.k].pts * .6) * (has(k, 'thrift') ? .8 : 1)));
/* the nearest of this keeper's homes that has all this creature wants */
function bestHome(W, k, a) { let b = null, bd = 1e9; for (const h of W.homes) if (h.k === k.i) { const d = dist(h, a); if (d < bd && fits(W, h, a.k)) { bd = d; b = h; } } return b; }
/* a rival pops the bubble, the balloon or the welcome: the creature drops out, dizzy, and anyone may catch it */
function popOut(W, a, by) { const h = byId(W.homes, a.st === 'fly' ? a.goal : a.h), v = a.ld >= 0 ? a.ld : h ? h.k : -1; if (h) h.A = null; a.was = v; a.ld = -1; a.st = 'wild'; a.h = 0; a.goal = 0; a.cer = 0; a.think = 5; a.slow = 5; a.hits = hitsFor(a.k) - 1; a.hk = -1; a.ht = W.t + 6; a.tx = a.x; a.tz = a.z; ev(W, 'popped', { k: v, by, a: a.k, x: a.x, z: a.z, id: a.id }); if (v >= 0) W.k[v].stats.lost++; }
/* where a bubble comes down */
function land1(W, o) {
  const k = W.k[o.k]; let b = null, bd = 2.5; for (const a of W.an) { const ok = a.st === 'wild' || (a.st === 'go' || a.st === 'visit') && (byId(W.homes, a.goal) || {}).k !== o.k, foe = a.st === 'fly' && (byId(W.homes, a.goal) || {}).k !== o.k; if (!(ok || foe) || a.ld >= 0) continue; const d = Math.sqrt((a.x - o.x) ** 2 + (a.z - o.z) ** 2) - (a.id % 8000 === o.id % 8000 ? 1 : 0); if (d < bd) { bd = d; b = a; } }
  if (!b) { ev(W, 'plop', { k: o.k, x: o.x, z: o.z }); return; } if (b.st === 'fly') return popOut(W, b, o.k);
  const need = Math.max(1, hitsFor(b.k) - (has(k, 'song') ? 1 : 0)); if (b.hk !== o.k && b.hk >= 0 || W.t > (b.ht || 0)) b.hits = 0; b.hk = o.k; b.hits = (b.hits || 0) + 1; b.ht = W.t + 9;
  if (b.hits < need) { b.slow = 3.6; b.st = 'wild'; b.goal = 0; b.think = 3; flee(W, b, k, 16); b.run = 2.2; ev(W, 'hit', { k: o.k, a: b.k, x: b.x, z: b.z, id: b.id, n: b.hits, m: need }); return; }
  b.hits = 0; if (W.an.filter((a) => a.ld === o.k).length >= (has(k, 'flock') ? 5 : 3)) { ev(W, 'fulltow', { k: o.k, x: b.x, z: b.z }); return; }
  b.ld = o.k; b.st = 'led'; b.goal = 0; b.h = 0; b.run = 0; b.slow = 0; b.miss = null; ev(W, 'follow', { k: o.k, a: b.k, x: b.x, z: b.z, id: b.id });
}
function letGo(W, a, fear) { a.was = a.ld; a.ld = -1; a.st = 'wild'; a.h = 0; a.think = fear ? 5 : 1.2; if (fear) flee(W, a, fear, 22); else { a.tx = a.x; a.tz = a.z; } }
function flee(W, a, from, d) { let x = a.x - from.x, z = a.z - from.z; const l = Math.sqrt(x * x + z * z) || 1; a.tx = TWL.clamp(a.x + x / l * d, 18, TWL.SIZE - 18); a.tz = TWL.clamp(a.z + z / l * d, 18, TWL.SIZE - 18); a.run = 3; }
function doClap(W, k) {
  const r = has(k, 'thunder') ? 13 : 9.5; ev(W, 'clap', { k: k.i, x: k.x, z: k.z, r });
  for (const o of W.k) if (o !== k && dist(o, k) < r) { o.stun = Math.max(o.stun, 1.3); o.luring = 0; o.lureP = 0; for (const a of W.an) if (a.ld === o.i) popOut(W, a, k.i); const l = Math.min(6, Math.floor(o.glow * .1)); if (l > 0) { o.glow -= l; k.glow += l; } ev(W, 'stun', { k: o.i, by: k.i, x: o.x, z: o.z, g: l }); }
  for (const a of W.an) if ((a.st === 'fly' || a.st === 'join') && dist(a, k) < r) { const h = byId(W.homes, a.st === 'fly' ? a.goal : a.h); if (h && h.k !== k.i) popOut(W, a, k.i); }
  for (const a of W.an) if (dist(a, k) < r) { if (a.st === 'hunt') { a.st = 'home'; a.goal = 0; a.run = 3; ev(W, 'scared', { k: k.i, x: a.x, z: a.z }); } else if (a.st === 'wild' || a.st === 'go') { a.st = 'wild'; a.goal = 0; a.think = 4; flee(W, a, k, 20); } }
}

/* ---- animals ---- */
const wetK = (k) => KINDS[k].way === 3 || k === 'beaver' || k === 'crocodile' || k === 'hippo' || k === 'floatle';
/* somebody who lives in this land */
function pick(W, g) { const L = Q.NATIVES[g]; let T = 0; const w = L.map(([k, m]) => { let v = m * (.3 + KINDS[k].w); let n = 0; for (const a of W.an) if (a.k === k && a.st === 'wild') n++; v /= 1 + n * .9; T += v; return v; }); let q = W.R() * T; for (let i = 0; i < L.length; i++) { q -= w[i]; if (q <= 0) return L[i][0]; } return L[0][0]; }
function spawn(W, kind, any, at, g) {
  const L = W.L, R = W.R; let x, z;
  if (at) { x = at.x; z = at.z; } else for (let i = 0; i < 60; i++) {
    const lk = g != null && L.lakes.filter((o) => o.g === g); if (wetK(kind) && lk && lk.length) { const o = lk[(R() * lk.length) | 0]; x = o.x + (R() - .5) * 5; z = o.z + (R() - .5) * 5; } else if (wetK(kind)) { const S = L.streams[(R() * L.streams.length) | 0], p = S.pts[(R() * S.pts.length) | 0]; x = p.x; z = p.z; } else { x = 20 + R() * (TWL.SIZE - 40); z = 20 + R() * (TWL.SIZE - 40); }
    if (g != null && i < 52 && L.regAt(x, z) !== g) continue; if (L.edge(x, z) > 17 && (wetK(kind) || L.open(x, z)) && !homeAt(W, x, z) && (any || W.k.every((k) => (k.x - x) ** 2 + (k.z - z) ** 2 > 500))) break;
  }
  const a = { id: W.nid++, k: kind, x, z, dir: R() * 6.28, st: 'wild', h: 0, goal: 0, ld: -1, tx: x, tz: z, think: R() * 3, un: 0, sad: 0, run: 0, born: W.t, was: -1, el: 0, baby: 0, joy: 60, att: 0, cer: 0, beats: 0, slow: 0, hits: 0, hk: -1, ht: 0, rg: g == null ? L.regAt(x, z) : g };
  W.an.push(a); return a;
}
/* every few seconds a creature hears about each lantern: one that would be happy there comes to stay, one that nearly would comes to look */
function arrivals(W) {
  if (W.noWild) return; const late = W.dayT > 34 || W.holdDay;
  for (const h of W.homes) {
    if (h.nx == null) h.nx = W.t + 5; if (W.t < h.nx) continue; h.nx = W.t + 11 + W.R() * 6; if (W.an.length >= CROWD) continue; const k = W.k[h.k], A = h.A || (h.A = allocate(W, h)); if (A.left.room < 1 || ((h.n || 0) >= ROOM[h.lv] * .55 && !k.pin)) continue; const on = W.an.filter((a) => a.goal === h.id && a.st !== 'hunt').length; if (on >= 3) continue;
    let T = 0, V = 0; const fit = [], look = [];
    for (const q of KK) { const K = KINDS[q]; if (K.rare || K.pts > 3 || (K.night && !late)) continue; const m = missing(W, h, q); let w = 1 + K.pts * .25; if (k.pin === q) w *= 5; if (!(k.seen || {})[q]) w *= 1.8; const same = W.an.filter((a) => a.k === q && (a.h === h.id || a.goal === h.id)).length; if (same >= (K.pts < 3 ? 3 : 2) && k.pin !== q) continue; w /= 1 + same * 1.5;
      if (!m.length) { fit.push([q, w]); T += w; } else if (m.length <= 2 && m.length < Object.keys(K.want).length + 1) { let near = 0; for (const x of m) near += Math.min(1, x.have / x.need); near += Object.keys(K.want).length - m.length; if (near > .45) { w *= near; look.push([q, w, m]); V += w; } } }
    const roll = (L, S) => { let r = W.R() * S; for (const e of L) { r -= e[1]; if (r <= 0) return e; } return L[L.length - 1]; };
    const go = fit.length && W.R() < (look.length ? .72 : 1) ? roll(fit, T) : null, vi = go ? null : look.length && W.an.filter((a) => a.st === 'visit' && a.goal === h.id).length < 2 ? roll(look, V) : null, e = go || vi; if (!e) continue;
    let p = null; for (let i = 0; i < 24 && !p; i++) { const a = W.R() * 6.283, r = HOME_R[h.lv] + 10 + W.R() * 8, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (W.L.edge(x, z) > 16 && W.L.slope(x, z) < .9) p = { x, z }; } if (!p) continue;
    const a = spawn(W, e[0], true, p); a.goal = h.id; a.st = go ? 'go' : 'visit'; a.think = go ? 1 : 0; a.vis = 32; if (vi) { a.miss = [e[2][0].n]; ev(W, 'visit', { k: h.k, a: a.k, x: a.x, z: a.z, m: e[2][0].n }); }
  }
}
/* two happy parents and room for a third: a young one */
function nests(W) { if (W.an.length >= CROWD) return; for (const h of W.homes) { if (W.t < (h.nb || 0) || W.R() > .3) continue; const A = h.A; if (!A) continue; const c = {}; for (const a of A.res) if (a.st === 'home' && a.joy >= 70 && !(a.baby > 0)) c[a.k] = (c[a.k] || 0) + 1; const can = Object.keys(c).filter((q) => c[q] > 1 && A.res.filter((a) => a.k === q).length < (KINDS[q].pts < 3 ? 5 : 4) && !KINDS[q].rare && fits(W, h, q)); if (!can.length) continue; const q = can[(W.R() * can.length) | 0], par = A.res.find((a) => a.k === q); h.nb = W.t + 34; const b = spawn(W, q, true, { x: par.x + .6, z: par.z + .6 }); b.baby = YOUNG; b.joy = 75; b.st = 'home'; b.h = h.id; b.was = h.k; h.A = null; const k = W.k[h.k]; k.pts += 2; k.stats.first += 2; k.stats.young = (k.stats.young || 0) + 1; ev(W, 'baby', { k: h.k, a: q, x: b.x, z: b.z, id: b.id }); } }
/* the welcome: one creature at a time is made a resident, for good. It floats to the circle by the lantern, tastes everything it wished for, and is carried up in the light */
function welcome(W, a, h, led) { a.st = 'join'; a.h = h.id; a.goal = 0; a.ld = -1; a.miss = null; a.cer = 0; a.beats = 0; a.byK = led ? 1 : 0; a.run = 0; h.A = null; h.last = W.t; const s = welcomeSpot(W, h); a.tx = s.x; a.tz = s.z; }
function welcomeSpot(W, h) { const D = [[0, 1], [.87, .5], [-.87, .5], [.87, -.5], [-.87, -.5], [0, -1]]; let b = null, bs = 1e9; for (const [u, v] of D) { const x = h.x + u * 4.6, z = h.z + v * 4.6; let s = W.L.slope(x, z) * 4 + (W.L.poolAt(x, z) != null || W.L.water(x, z) < 0 ? 9 : 0); for (const w of W.works) if ((w.x - x) ** 2 + (w.z - z) ** 2 < 9) s += 3; if (s < bs - .01) { bs = s; b = { x, z }; } } return b; }
function stepWelcome(W, a, h) {
  if (a.cer <= 0) { for (const b of W.an) if (b !== a && b.st === 'join' && b.h === h.id && (b.cer > 0 || b.id < a.id)) return; if (dist(a, { x: a.tx, z: a.tz }) > .8) return; ev(W, 'welcome', { k: h.k, a: a.k, x: a.x, z: a.z, id: a.id }); let i = 0; for (const b of W.an) if (b.st === 'home' && b.h === h.id && i < 9 && KINDS[b.k].way !== 3) { const u = Q.petName ? RINGS[i++ % 9] : [1, 0], r = 4.1 + KINDS[b.k].sz * .5; b.tx = a.tx + u[0] * r; b.tz = a.tz + u[1] * r; b.think = CER + 1; } }
  for (const b of W.an) if (b !== a && b.st !== 'join' && b.st !== 'fly' && b.ld < 0 && KINDS[b.k].way !== 3) { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01, r = 3.1 + KINDS[b.k].sz * .5; if (d < r) { const m = Math.min(r - d, 3.5 * DT), x = b.x + dx / d * m, z = b.z + dz / d * m; if (W.L.water(x, z) > 0) { b.x = x; b.z = z; } if ((b.tx - a.x) ** 2 + (b.tz - a.z) ** 2 < r * r) { b.tx = a.x + dx / d * (r + .8); b.tz = a.z + dz / d * (r + .8); } } } // room for the show
  a.cer += DT / CER; if (a.cer >= 1) { a.joy = 62 + 9 * a.beats; a.att = .35 + .2 * a.beats; settle(W, a, h, a.byK); }
}
const RINGS = [[1, 0], [-.94, .34], [.77, .64], [-.5, -.87], [.17, .98], [.17, -.98], [-.5, .87], [.77, -.64], [-.94, -.34]];
function settle(W, a, h, led) {
  a.st = 'home'; a.h = h.id; a.goal = 0; a.ld = -1; a.un = 0; a.cer = 0; a.think = 0; a.miss = null; h.A = null; h.last = W.t; const k = W.k[h.k]; if (k.pin === a.k) k.pin = '';
  let bonus = 0; if (led) { k.led++; bonus = 2 + KINDS[a.k].pts; if (a.was >= 0 && a.was !== h.k) { k.stats.stolen++; bonus += 5; } k.pts += bonus; k.stats.lead = (k.stats.lead || 0) + bonus; }
  const first = !W.an.some((b) => b !== a && b.k === a.k && b.st === 'home' && byId(W.homes, b.h) && byId(W.homes, b.h).k === h.k) && !(k.seen || (k.seen = {}))[a.k];
  if (first) { k.seen[a.k] = 1; k.pts += 3; k.stats.first += 3; }
  a.was = h.k; ev(W, 'settle', { k: h.k, a: a.k, x: a.x, z: a.z, led: led ? 1 : 0, id: a.id, first: first ? 1 : 0, p: bonus + (first ? 3 : 0), b: a.beats || 0 });
}
function leave(W, a, why) { const h = byId(W.homes, a.h); if (h) { h.A = null; ev(W, 'leave', { k: h.k, a: a.k, x: a.x, z: a.z, why }); } a.st = 'wild'; a.h = 0; a.goal = 0; a.un = 0; a.think = 5; a.tx = a.x + (W.R() - .5) * 30; a.tz = a.z + (W.R() - .5) * 30; a.miss = null; }
/* a spot in this home's water for swimmers and paddlers, or null */
/* a swimmer looks at a few places and takes the deepest */
function wetSpot(W, h) { let b = null, bd = -1; for (let i = 0; i < 4; i++) { const p = wetSpot1(W, h); if (!p) return null; const y = W.L.poolAt(p[0], p[1]), d = y == null ? .5 : y - W.L.at(p[0], p[1]); if (d > bd) { bd = d; b = p; } } return b; }
function wetSpot1(W, h) { const G = habitat(W, h), c = G.wet, p = pondOf(W, h); let q; if (c.length && (!p || W.R() < c.length / (c.length + p.f.cells.length))) q = c[(W.R() * c.length) | 0]; else if (p) q = p.f.cells[(W.R() * p.f.cells.length) | 0]; else return null; return [(q % TWL.N) * TWL.CELL, ((q / TWL.N) | 0) * TWL.CELL]; }
/* somebody you brought before the home was ready: it looks around for a while and stays if you finish the job */
function guest(W, a, h) { a.st = 'visit'; a.ld = -1; a.goal = h.id; a.h = 0; a.vis = 75; a.byK = 1; a.think = 0; const m = missing(W, h, a.k); a.miss = m.length ? [m[0].n] : null; ev(W, 'guest', { k: h.k, a: a.k, x: a.x, z: a.z, id: a.id }); }
function streamSpot(W, a) { let b = null, bd = 1e9; for (const S of W.L.streams) for (const p of S.pts) { const d = Math.abs(p.x - a.x) + Math.abs(p.z - a.z) + W.R() * 30; if (d < bd && W.L.edge(p.x, p.z) > 15) { bd = d; b = p; } } return b; }
const PADDLE = new Set(['heron', 'beaver', 'floatle', 'hippo', 'walrus', 'crocodile', 'capybara', 'croakus', 'umbrelly', 'dragonskim', 'waddlecap', 'mudhorn', 'moose', 'newtlet', 'reefclaw', 'bogling', 'squiggle']);
function stepAnimal(W, a) {
  if (a.baby > 0) { a.baby -= DT; if (a.baby <= 0) { a.baby = 0; ev(W, 'grownup', { a: a.k, x: a.x, z: a.z, k: (byId(W.homes, a.h) || { k: -1 }).k }); } }
  const L = W.L, R = W.R, K = KINDS[a.k]; let sp = K.sp * .28; a.think -= DT; if (a.run > 0) { a.run -= DT; sp = K.sp * 1.5; } if (a.slow > 0) { a.slow -= DT; sp *= .45; }
  if (a.ld >= 0) { const k = W.k[a.ld]; const idx = W.an.filter((b) => b.ld === a.ld && b.id < a.id).length, d = dist(a, k), gap = 2.6 + idx * 1.7; if (d > 60) letGo(W, a); else { a.tx = k.x; a.tz = k.z; sp = d > gap ? Math.min(SPEED * 1.35, (d - gap) * 3 + 1) : 0; } }
  else if (a.st === 'fly') { const h = byId(W.homes, a.goal); if (!h) { a.st = 'wild'; a.goal = 0; } else { a.tx = h.x; a.tz = h.z; sp = 6.2; if (dist(a, h) < 5) { if (fits(W, h, a.k)) welcome(W, a, h, 1); else guest(W, a, h); } } }
  else if (a.st === 'join') { const h = byId(W.homes, a.h); if (!h) { a.st = 'wild'; a.h = 0; } else { stepWelcome(W, a, h); sp = 5; } }
  else if (a.st === 'wild') {
    if (a.think <= 0) {
      a.think = 2.2 + R() * 2;
      let best = null, bs = -1e9; if (W.t - a.born > 4 && K.pts < 3) for (const h of W.homes) { const d = dist(a, h); if (d > 30 + 5 * h.lv || (h.n || 0) >= ROOM[h.lv] * .55) continue; /* the rest of the places are for the ones you fetch */ if (!fits(W, h, a.k)) continue; const s = 14 * h.lv - d * .5 + R() * 8 - (h.k === a.was ? 6 : 0); if (s > bs) { bs = s; best = h; } }
      if (best) { a.st = 'go'; a.goal = best.id; }
      else if (a.k === 'stag') { a.tx = 40 + R() * 144; a.tz = 40 + R() * 144; a.think = 9; }
      else if (wetK(a.k)) { const lk = L.lakes.find((o) => (o.x - a.x) ** 2 + (o.z - a.z) ** 2 < 130), p = lk ? { x: lk.x + (R() - .5) * 8, z: lk.z + (R() - .5) * 8 } : streamSpot(W, a); if (p) { a.tx = p.x; a.tz = p.z; a.think += 2; } }
      else if (L.regAt(a.x, a.z) !== a.rg) { const c = L.regC[a.rg], d = dist(a, c) || 1; a.tx = a.x + (c.x - a.x) / d * 14 + (R() - .5) * 8; a.tz = a.z + (c.z - a.z) / d * 14 + (R() - .5) * 8; }
      else for (let i = 0; i < 9; i++) { const x = a.x + (R() - .5) * 26, z = a.z + (R() - .5) * 26; if (L.regAt(x, z) === a.rg && L.edge(x, z) > 17 && L.slope(x, z) < .7 && L.poolAt(x, z) == null) { a.tx = x; a.tz = z; break; } }
    }
    if (a.k === 'stag') sp = K.sp * .5;
    for (const k of W.k) if (!a.run && dist(k, a) < (a.k === 'stag' ? 8 : 3.4 + K.pts * .4) && k.mv) flee(W, a, k, 9);
  } else if (a.st === 'go') {
    const h = byId(W.homes, a.goal); if (!h || (a.think <= 0 && !fits(W, h, a.k))) { a.st = 'wild'; a.think = 1; a.goal = 0; }
    else { if (a.think <= 0) a.think = 1; a.tx = h.x; a.tz = h.z; sp = K.sp * .62; if (dist(a, h) < HOME_R[h.lv] * .72) { if (fits(W, h, a.k)) welcome(W, a, h, 0); else { a.st = 'wild'; a.think = 3; } } }
  } else if (a.st === 'visit') {
    const h = byId(W.homes, a.goal); a.vis -= DT; if (!h || a.vis <= 0) { a.st = 'wild'; a.goal = 0; a.miss = null; a.byK = 0; a.think = 0; }
    else { const d = dist(a, h); if (d > HOME_R[h.lv] * .75 && a.vis > 6) { a.tx = h.x; a.tz = h.z; sp = K.sp * .7; } else if (a.think <= 0) { a.think = 2.5 + R() * 2; const m = missing(W, h, a.k); if (!m.length) welcome(W, a, h, a.byK ? 1 : 0); else { a.miss = [m[0].n]; const q = (K.way === 3 || PADDLE.has(a.k)) && wetSpot(W, h); if (q) { a.tx = q[0]; a.tz = q[1]; } else { a.tx = h.x + (R() - .5) * 14; a.tz = h.z + (R() - .5) * 14; } } } }
  } else if (a.st === 'hunt') {
    const t = byId(W.an, a.goal); if (!t || t.st !== 'home') { a.st = 'home'; a.goal = 0; } else { a.tx = t.x; a.tz = t.z; sp = K.sp * .62; if (dist(a, t) < 1.8) { const h = byId(W.homes, t.h); ev(W, 'hunt', { k: h.k, a: t.k, x: t.x, z: t.z }); t.joy = Math.max(0, t.joy - 35); flee(W, t, a, 9); t.think = 4; a.st = 'home'; a.goal = 0; } }
  } else if (a.st === 'home') {
    const h = byId(W.homes, a.h); if (!h) { a.st = 'wild'; a.h = 0; }
    else { if (a.think <= 0) { a.think = 2.4 + R() * 4.5; const r = HOME_R[h.lv] * .8, q = K.way === 3 || (PADDLE.has(a.k) && R() < .6) ? wetSpot(W, h) : null; if (q) { a.tx = q[0]; a.tz = q[1]; } else for (let i = 0; i < 6; i++) { a.tx = h.x + (R() - .5) * 2 * r * .75; a.tz = h.z + (R() - .5) * 2 * r * .75; if (K.way === 2 || L.poolAt(a.tx, a.tz) == null) break; } } if (dist(a, h) > HOME_R[h.lv] + 4) sp = K.sp; if (a.sad) sp *= .5; }
  }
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
  if (k.th > 0) k.th -= DT; if (k.sg > 0) k.sg -= DT;
  // coming home with bubbles in tow
  const following = W.an.filter((a) => a.ld === k.i); if (following.length) { const h = homeAt(W, k.x, k.z); if (h && h.k === k.i) for (const a of following) if (dist(a, h) < HOME_R[h.lv] + 1) { if (fits(W, h, a.k)) welcome(W, a, h, 1); else if (!bestHome(W, k, a)) guest(W, a, h); } }
}
/* satisfaction, 0 to 100, from four things: its wants, comfort in this season, company, and play. It decides what a creature pays */
const JOY = { want: 45, comfort: 25, company: 15, play: 15 };
function moodParts(W, h, a) { const A = h.A || (h.A = allocate(W, h)); let kin = 0, grp = 0; for (const b of A.res) if (b !== a) { if (b.k === a.k) kin++; if (KINDS[b.k].g === KINDS[a.k].g) grp++; } return { want: a.sad === 1 ? 0 : 1, comfort: a.sad > 1 ? 0 : 1, company: kin || grp > 1 ? 1 : 0, play: Math.min(1, (a.att || 0) * 1.6) }; }
const payF = (a) => a.joy >= 90 ? 1.5 : a.joy >= 50 ? 1 : a.joy >= 25 ? .5 : 0;
function moveKeeper(W, k, x, z, dt) {
  const L = W.L, m = Math.sqrt(x * x + z * z); k.mv = 0; if (k.stun > 0 || m < .05) return; const n = W.an.filter((a) => a.ld === k.i).length;
  let sp = SPEED * (has(k, 'swift') ? 1.2 : 1) * (1 - .05 * Math.min(3, n)); if (L.riverD(k.x, k.z) < -.8 && !L.onFord(k.x, k.z)) sp *= .55; else { const p = inPond(W, k.x, k.z); if (p && p.lv > .4) sp *= .62; }
  const nx = k.x + x * sp * dt, nz = k.z + z * sp * dt, up = (L.at(nx, nz) - L.at(k.x, k.z)) / (sp * m * dt); if (up > .45) sp *= Math.max(.12, 1 - (up - .45) * 1.1);
  k.x = TWL.clamp(k.x + x * sp * dt, 9, TWL.SIZE - 9); k.z = TWL.clamp(k.z + z * sp * dt, 9, TWL.SIZE - 9); k.dir = Math.atan2(x, z); k.mv = 1;
}
function income(W, k) { let g = 0; for (const a of W.an) if (a.st === 'home') { const h = byId(W.homes, a.h); if (h && h.k === k.i) g += (.005 + .0043 * Math.min(6, KINDS[a.k].pts) + (a.el ? .012 : 0)) * payF(a); } return g * (has(k, 'glow') ? 1.25 : 1) + .1; }
function leaders(W) {
  const v = { land: [], kinds: [], pond: [], lead: [], roam: [] };
  for (const k of W.k) { const hs = W.homes.filter((h) => h.k === k.i), ids = new Set(hs.map((h) => h.id)), an = W.an.filter((a) => a.st === 'home' && ids.has(a.h)); v.land.push(hs.reduce((s, h) => s + Math.round(HOME_R[h.lv] ** 2 * 3.1416), 0)); v.kinds.push(new Set(an.map((a) => a.k)).size); v.pond.push(hs.reduce((m, h) => Math.max(m, water(W, h)), 0)); v.lead.push(k.led); v.roam.push(k.nfound); }
  const T = {}; for (const t of TK) { const m = Math.max(...v[t]), w = v[t].filter((q) => q === m).length; T[t] = { v: v[t], k: m > 0 && w === 1 ? v[t].indexOf(m) : -1 }; } return T;
}
function dusk(W) {
  const pay = W.k.map(() => 0); for (const a of W.an) if (a.st === 'home') { const h = byId(W.homes, a.h); if (h && !(a.baby > 0)) pay[h.k] += (KINDS[a.k].pts + (a.el ? 2 : 0)) * (season(W) === 3 ? 2 : 1) * payF(a); }
  W.k.forEach((k, i) => { pay[i] = Math.round(pay[i]); k.pts += pay[i]; k.stats.dusk = (k.stats.dusk || 0) + pay[i]; k.hist.push(k.pts); }); ev(W, 'dusk', { pay, day: W.day });
  // wolves go hunting where nobody stands guard
  for (const a of W.an) if (a.k === 'wolf' && a.st === 'home' && !a.sad) { const h = byId(W.homes, a.h); let b = null, bd = 75; for (const t of W.an) if (t.st === 'home' && KINDS[t.k].pts <= 2 && KINDS[t.k].way <= 1) { const o = byId(W.homes, t.h); if (!o || o.k === h.k || o.lv >= 3 || W.an.some((g) => g.h === o.id && KINDS[g.k].guard)) continue; const d = dist(t, a); if (d < bd) { bd = d; b = t; } } if (b) { a.st = 'hunt'; a.goal = b.id; ev(W, 'howl', { k: byId(W.homes, b.h).k, by: h.k, x: a.x, z: a.z }); } }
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
  for (let i = 0; i < W.thr.length; i++) if (W.t >= W.thr[i].at) land1(W, W.thr.splice(i--, 1)[0]);
  for (const m of W.motes) if (!m.on && W.t > m.at) m.on = 1;
  for (const w of W.works) if (w.g < 1) { const h = byId(W.homes, w.h), b = h && has(W.k[h.k], 'thumb') ? 2 : 1; w.g = Math.min(1, w.g + DT * b / WORKS[w.k].grow); if (w.g >= 1 && h) { h.A = null; ev(W, 'grown', { k: h.k, w: w.k, x: w.x, z: w.z }); } }
  const n = Math.round(W.t / DT);
  if (n % 5 === 0) {
    stepDams(W); for (const k of W.k) k.glow = Math.min(999, k.glow + income(W, k) * .5);
    for (const h of W.homes) { const A = h.A = allocate(W, h); let c = A.cold, any = 0;
      for (const a of A.res.slice().reverse()) { let why = 0; if (A.unmet.has(a)) { why = 1; } if (!why && s === 1 && !A.s.water && !camel(a.k)) why = 2; if (!why && s === 3 && c > 0 && !hardy(a.k)) { why = 3; c--; } a.sad = why; a.miss = A.unmet.get(a) || null; any++; if (a.st === 'home') { a.att = Math.max(0, (a.att || 0) - .5 / 130); const p = moodParts(W, h, a), want = p.want * JOY.want + p.comfort * JOY.comfort + p.company * JOY.company + p.play * JOY.play; a.joy = TWL.clamp(a.joy + TWL.clamp(want - a.joy, has(W.k[h.k], 'roots') ? -.3 : -.6, 1.6), 0, 100); } }
      h.n = any; if (any) h.last = W.t;
      // an empty home is anybody's
      let by = -1; for (const k of W.k) if (dist(k, h) < 4.5) { if (k.i === h.k) { by = -2; break; } by = k.i; } if (!any && by >= 0 && W.t - h.born > 20 && !W.free) { h.by = by; h.take += .5 / 6; if (h.take >= 1) { ev(W, 'claim', { k: by, from: h.k, x: h.x, z: h.z }); h.k = by; h.take = 0; h.by = -1; h.born = W.t; } } else h.take = Math.max(0, h.take - .1);
    }
    arrivals(W); if (n % 30 === 0) nests(W);
    if (n % 10 === 0 && !W.noWild && W.an.length < CROWD) { const g = (n / 10) % 8; let c = 0; for (const a of W.an) if (a.st === 'wild' && a.rg === g) c++; if (c < WILD) spawn(W, pick(W, g), false, null, g); }
  }
  if (!W.holdDay) { if (!W.dusked && W.dayT >= DAY - 9) { W.dusked = 1; dusk(W); } if (W.dayT >= DAY) { W.dayT = 0; W.dusked = 0; nextDay(W); } }
}
/* final order: points, then animals living with you, then led home */
function standings(W) { const n = (k) => W.an.filter((a) => a.st === 'home' && (byId(W.homes, a.h) || {}).k === k.i).length; return W.k.slice().sort((a, b) => b.pts - a.pts || n(b) - n(a) || b.led - a.led || a.i - b.i); }
const api = { create, addKeeper, step, op, canPlace, price, supply, allocate, fits, missing, homeAt, inPond, season, leaders, income, moveKeeper, bestHome, sendCost, moodParts, payF, JOY, CER, THROW, WILD, welcome, guest, popOut, hitsFor, petName: Q.petName, LANDS: Q.LANDS, LG: Q.LG, standings, dist, byId, ev, spawn, has, touches, settle, leave, habitat, canSculpt, STROKE, growErr, giftsFor, GIFT, arrivals, mineOf, TOOLS, ROOM, YOUNG, ELEM, EK, CROWD,
  DT, DAY, REACH, SPEED, SEASONS, HOME_R, HOME_GAP, WORKS, WK, KINDS, KK, BOONS, DREAMS, DK, dreamN, offerDreams, damFor, TITLES, TK, TITLE_PTS, COLORS, NAMES };
root.TWSim = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
