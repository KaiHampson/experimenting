/* Tanglewild: the computer keepers. They walk, plant, call and clap through the same calls a person uses,
   so whatever they do, you can watch them do it. */
(function (root) {
'use strict';
const S = root.TWSim || require('./sim.js'), T = root.TWLand || require('./land.js');
/* likes: which lands a style builds, in order of preference. Each lantern gets one land as its theme. */
const STYLES = {
  gardener: { likes: ['meadow', 'sky', 'gloam', 'marsh'], beaver: 1, steal: .45, roam: .8, home: 1.1 },
  builder:  { likes: ['water', 'marsh', 'frost', 'water'], beaver: 1.6, steal: .5, roam: .8, home: 1 },
  hunter:   { likes: ['meadow', 'sand', 'ember', 'sky'], beaver: .7, steal: 1.25, roam: .7, home: .9 },
  wanderer: { likes: ['sand', 'gloam', 'water', 'frost'], beaver: 1.2, steal: .9, roam: 1.4, home: 1 },
};
const taste = (W, k, B, h, kind) => { if (!h.th || h.tk !== k.i) { const n = W.homes.filter((o) => o.k === k.i && o !== h && o.th && o.tk === k.i).length; h.th = B.st.likes[(n + (B.off || 0)) % 4]; h.tk = k.i; } const K = S.KINDS[kind]; return (K.g === h.th ? 1.7 : K.g === 'meadow' ? 1 : .6) * (kind === 'beaver' ? B.st.beaver : 1); };
const ORDER = ['gardener', 'builder', 'hunter', 'wanderer'];
/* skill: 0 easy, 1 normal, 2 hard. react: seconds before it notices; plan: how often it picks the good option */
const SKILL = [{ react: 4, plan: .28, speed: .64, steal: .25 }, { react: 2.7, plan: .45, speed: .76, steal: .5 }, { react: .55, plan: .95, speed: 1, steal: 1.1 }];
function goTo(k, x, z, B, near) { const dx = x - k.x, dz = z - k.z, d = Math.sqrt(dx * dx + dz * dz); if (d < (near || 1.2)) { k.ix = k.iz = 0; return true; } const s = B.sk.speed; k.ix = dx / d * s; k.iz = dz / d * s; return false; }
/* does this kind help the dream this keeper is chasing? */
const DG = { shoal: 'water', marsh: 'marsh', dunes: 'sand', snows: 'frost', forge: 'ember', dark: 'gloam' }, DK1 = { warren: 'rabbit', herd: 'deer', hollow: 'fox', bears: 'bear', pack: 'wolf', whale: 'whalet', lodges: 'beaver' };
const hope = (k, kind) => { const d = k.dream; return d && (DG[d] === S.KINDS[kind].g || DK1[d] === kind || (d === 'giants' && S.KINDS[kind].pts >= 8)); };
/* what a home still lacks before one more of this kind could live there, as things to plant and land to shape; null if it can't be planned */
const PAINTS = { clover: 6, sand: 7, moss: 8, frost: 9, ember: 10, gloam: 11, pool: 4, deep: 4, hill: 0 }, RATE = { pool: .28, deep: .8, hill: 5 };
function recipe(W, k, h, kind) {
  const miss = S.missing(W, h, kind), out = []; let c = 0, wait = 0; const G = S.habitat(W, h);
  for (const m of miss) {
    if (PAINTS[m.n] != null) { const lack = m.need - m.have; if (m.n === 'hill' && lack > 7) return null; c += lack * (RATE[m.n] || .14) * 1.15; out.push({ s: PAINTS[m.n], n: m.n, need: (m.n === 'hill' ? 0 : m.n === 'pool' || m.n === 'deep' ? G[m.n] : G[m.n]) + (m.n === 'hill' ? m.need + .4 : lack + 1) }); }
    else if (S.WORKS[m.n]) { let n = m.need - m.have; for (const w of W.works) if (w.h === h.id && w.k === m.n && w.g < 1) { n--; wait = 1; } for (let i = 0; i < n; i++) { out.push({ w: m.n }); c += S.price(W, k, m.n); } }
    else return null;
  }
  out.sort((a, b) => (a.w ? 1 : 0) - (b.w ? 1 : 0)); return { out, c, wait: wait && !out.length };
}
/* where the next brush stroke should go: beside what is already there, clear of the lantern and of other lands */
function strokeAt(W, k, h, tool, sz, near) {
  const L = W.L, R = S.HOME_R[h.lv], r = T.BRUSH[sz], me = { x: 0, z: 0, i: k.i, glow: 999, boons: k.boons }; let b = null, bs = -1e9; const v = tool >= 6 ? tool - 5 : -1;
  for (let i = 0; i < 34; i++) { let x, z; if (near && i < 20) { const a = W.R() * 6.283, d = tool === 0 ? W.R() * .8 : r * (.9 + W.R() * .9); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; } else { const a = W.R() * 6.283, d = 5 + W.R() * (R - 6); x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d; }
    me.x = x; me.z = z; const q = S.canSculpt(W, me, tool, x, z, sz); if (q.err) continue; let bad = 0, kin = 0; L.each(x, z, r + 1.2, (c) => { if (v > 0) { if (L.g[c] === v) kin++; else if (L.g[c]) bad++; } else if (tool === 4) { if (L.pl[c] > T.NOPOOL) kin++; else if (L.g[c]) bad++; } });
    const d = Math.sqrt((h.x - x) ** 2 + (h.z - z) ** 2), s = q.area * .12 + Math.min(kin, 6) * .5 - bad * .4 - Math.max(0, d + r - R) * 1.2 - (tool === 4 ? L.slope(x, z) * 8 : 0) - (tool === 0 && !near ? Math.abs(d - R * .7) : 0) + W.R() * 1.5; if (s > bs) { bs = s; b = { x, z, c: q.cost }; } }
  return b;
}
function spot(W, k, h, what) {
  const R = S.HOME_R[h.lv], me = { x: 0, z: 0, i: k.i, glow: 999, boons: [] }, on = S.WORKS[what].on, tag = on === 'water' ? 4 : 0; let b = null, bs = -1e9; const dam = what === 'willow' ? S.damFor(W, h) : null, pond = S.damFor(W, h);
  const wet = tag ? S.habitat(W, h).wet : null, pp = tag && !wet.length ? W.ponds.find((p) => p.lv > .7 && S.touches(W, h, p)) : null, C = wet && wet.length ? wet : pp ? pp.f.cells : null;
  for (let i = 0; i < (on ? 90 : 46); i++) { const a = W.R() * 6.283; let r = 4.5 + W.R() * (R - 5.2), x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (C) { const c = C[(W.R() * C.length) | 0]; x = (c % T.N) * T.CELL; z = ((c / T.N) | 0) * T.CELL; r = R * .6; } me.x = x; me.z = z; if (S.canPlace(W, me, what, x, z)) continue; let s = W.R() * 3 - Math.abs(r - R * .6) * .1; if (dam) s -= Math.sqrt((dam.x - x) ** 2 + (dam.z - z) ** 2) * .4; if (what !== 'willow' && pond && !tag) { const c = Math.round(z / T.CELL) * T.N + Math.round(x / T.CELL); if (pond.cells.includes(c)) s -= 30; } if (s > bs) { bs = s; b = { x, z }; } }
  return bs > -20 ? b : null;
}
function homeSite(W, k, B) { let b = null, bs = -1e9; const L = W.L; for (let i = 0; i < 34; i++) { const from = W.homes.filter((h) => h.k === k.i), c = from.length && W.R() < .7 ? from[(W.R() * from.length) | 0] : k, x = c.x + (W.R() - .5) * 100, z = c.z + (W.R() - .5) * 100; if (L.edge(x, z) < 26 || L.slope(x, z) > .4 || L.water(x, z) < 3 || W.homes.some((h) => (h.x - x) ** 2 + (h.z - z) ** 2 < 35 * 35)) continue; const f = L.damSite(x, z, 20), wa = L.water(x, z), d = Math.sqrt((k.x - x) ** 2 + (k.z - z) ** 2); const s = (f ? 8 + Math.min(16, f.area / 22) : 0) * B.st.beaver * .7 + (wa < 13 ? 12 : -4) - L.slope(x, z) * 16 - d * .16 + W.R() * 5; if (s > bs) { bs = s; b = { x, z }; } } return b; }
function plan(W, k, B) {
  const st = B.st, sk = B.sk, opts = [], mine = W.homes.filter((h) => h.k === k.i), left = (W.days - W.day - W.dayT / S.DAY) * S.DAY, add = (s, g) => { if (s > 0) opts.push([s * (.8 + W.R() * .4), g]); };
  const lead = W.an.filter((a) => a.ld === k.i);
  if (lead.length === 1 && left > 40) { let b = null, bd = 24; for (const a of W.an) if (a.st === 'wild' && S.KINDS[a.k].pts >= 2) { const d = S.dist(a, k); if (d < bd && mine.some((h) => S.fits(W, h, a.k)) && a.k !== lead[0].k) { bd = d; b = a; } } if (b && k.glow > 6 && W.R() < sk.plan) return { t: 'call', a: b.id }; }
  if (lead.length) { let h = null, bd = 1e9; for (const a of lead) for (const q of mine) if (S.fits(W, q, a.k)) { const d = S.dist(q, k); if (d < bd) { bd = d; h = q; } } if (h) return k.glow > 30 && bd > 62 && W.R() < sk.plan ? { t: 'send' } : { t: 'bring', h: h.id }; return mine.length ? { t: 'bring', h: mine[0].id } : { t: 'drop' }; }
  const hc = S.price(W, k, 'home'); if (!mine.length) { const s = homeSite(W, k, B); return s ? { t: 'home', x: s.x, z: s.z } : null; }
  const full = (h) => W.works.filter((w) => w.h === h.id).length >= [0, 11, 16, 24][h.lv];
  if (left > 70) {
    if (k.glow >= hc && mine.length < 7) add((14 + 9 / mine.length) * st.home * (mine.every((h) => W.works.filter((w) => w.h === h.id).length >= 4) ? 1.4 : .35), { t: 'home?' });
    for (const h of mine) if (h.lv < 3 && k.glow >= S.price(W, k, 'up' + (h.lv + 1))) add((full(h) || h.n >= S.ROOM[h.lv] - 1 ? 34 : 4) + h.n * 1.2, { t: 'up', h: h.id });
  }
  if (left > 40) for (const h of mine) { if (h.n >= S.ROOM[h.lv]) continue; for (const kind of S.KK) { if (S.KINDS[kind].rare) continue; const r = recipe(W, k, h, kind); if (!r || r.wait || !r.out.length) continue; if (full(h) && r.out.some((o) => o.w)) continue; const p = r.out[0], val = S.KINDS[kind].pts * taste(W, k, B, h, kind) * (h.aim === kind ? 1.6 : 1) * (hope(k, kind) ? 2.2 : 1) * (S.supply(W, h)[kind] > 1 && !hope(k, kind) ? .35 : 1) * (kind === 'beaver' && !S.supply(W, h).pond && r.out.every((o) => o.w) ? 5 : 1) * (left < 150 && r.c > 40 ? .4 : 1); if (r.c > k.glow * 1.7 + 14) continue; if (k.glow >= (p.w ? S.price(W, k, p.w) : 7)) add(46 * val / (r.c + 9) / (1 + S.dist(h, k) / 70), p.w ? { t: 'work', h: h.id, w: p.w, kind } : { t: 'paint', h: h.id, s: p.s, n: p.n, need: p.need, kind, left: 9 }); } }
  if (k.glow > 26 && left > 90) for (const a of S.mineOf(W, k)) if (!a.el && S.KINDS[a.k].pts > 2) { const g = S.giftsFor(W, k, a); if (g.length) add(13, { t: 'gift', a: a.id, e: g[0] }); }
  const s = S.season(W); if (left > 60) for (const h of mine) { const A = h.A; if (A && (s === 2 || s === 3) && A.cold > 0 && k.glow >= S.price(W, k, 'grove')) add(26, { t: 'work', h: h.id, w: 'grove' }); }
  if (k.glow >= 4) { const can = new Map(); for (const a of W.an) { if (a.ld >= 0 || a.st === 'home' || a.st === 'hunt' || a.st === 'join' || a.st === 'fly') continue; if (a.st === 'go' || a.st === 'visit') { const g = S.byId(W.homes, a.goal); if (g && g.k === k.i) continue; } if (!can.has(a.k)) can.set(a.k, mine.filter((h) => S.fits(W, h, a.k))); let bd = 1e9; for (const q of can.get(a.k)) bd = Math.min(bd, S.dist(q, a)); if (bd > 1e8) continue; const trip = S.dist(a, k) + bd * .8; if (trip / 7 > left - 14) continue; add(S.KINDS[a.k].pts * 110 / (16 + trip * .55) * (hope(k, a.k) ? 1.7 : 1), { t: 'call', a: a.id }); } }
  // somebody else's bubble, balloon or welcome, close enough to spoil
  if (k.clap <= 0) for (const a of W.an) { const h = a.st === 'fly' ? S.byId(W.homes, a.goal) : a.st === 'join' ? S.byId(W.homes, a.h) : null, o = a.ld >= 0 ? a.ld : h ? h.k : -1; if (o < 0 || o === k.i) continue; const d = S.dist(a, k); if (d > 48) continue; add(st.steal * sk.steal * S.KINDS[a.k].pts * 34 / (14 + d) * (W.k[o].pts > k.pts ? 1.25 : .8), { t: 'raid', a: a.id }); }
  // a tune for a home that hasn't heard one lately
  if (k.sg <= 0) for (const h of mine) if (h.A) { let n = 0; for (const a of h.A.res) if (a.st === 'home' && (a.att || 0) < .3) n += S.KINDS[a.k].pts; if (n > 3) add(n * 1.5 * (st.home || 1) / (1 + S.dist(h, k) / 40), { t: 'play', h: h.id }); }
  for (let i = 0; i < W.shr.length; i++) if (!(k.found & (1 << i))) add(st.roam * 340 / (22 + S.dist(W.shr[i], k)) * (W.shr[i].by < 0 ? 1.3 : .8), { t: 'go', x: W.shr[i].x, z: W.shr[i].z, r: 2 });
  let m = null, md = 60; for (const q of W.motes) if (q.on) { const d = S.dist(q, k); if (d < md) { md = d; m = q; } } if (m) add((k.glow < 14 ? 15 : 4.5) * 14 / (9 + md), { t: 'go', x: m.x, z: m.z, r: 1 });
  for (const h of W.homes) if (h.k !== k.i && !h.n && W.t - h.born > 30) add(260 / (25 + S.dist(h, k)), { t: 'take', h: h.id });
  opts.sort((a, b) => b[0] - a[0]); if (!opts.length) return null; let i = 0; while (i < opts.length - 1 && i < 4 && W.R() > sk.plan) i++; const g = opts[i][1];
  if (g.t === 'home?') { const q = homeSite(W, k, B); return q ? { t: 'home', x: q.x, z: q.z } : null; }
  if (g.t === 'paint') { S.byId(W.homes, g.h).aim = g.kind; }
  if (g.t === 'work') { const h = S.byId(W.homes, g.h); if (g.kind) h.aim = g.kind; const q = spot(W, k, h, g.w); if (!q) { if (h.lv < 3) return { t: 'save', h: h.id }; return null; } g.x = q.x; g.z = q.z; } return g;
}
function think(W, k) {
  let B = k.B; if (!B || B.k !== k.skill) { const n = k.style || ORDER[k.i % 4]; B = k.B = { st: STYLES[n], sk: Object.assign({}, SKILL[k.skill == null ? 1 : k.skill], k.tune), k: k.skill, off: (W.R() * 2) | 0, wait: 1 + k.i * .7, g: null, gt: 0, alarm: 0 }; }
  if (k.doffer) { B.od = (B.od || 0) + S.DT; if (B.od > 3) { B.od = 0; let b = 0, bs = -1; k.doffer.forEach((d, i) => { const D = S.DREAMS[d], v = (S.dreamN(W, { ...k, dm: D.rel ? D.rel(k) : 0 }, d) / D.need + .15 + (DG[d] && k.B && k.B.st.likes.includes(DG[d]) ? .5 : 0)) * D.pts; if (v > bs) { bs = v; b = i; } }); S.op(W, k.i, ['dream', b]); } }
  if (k.offer) { B.ob = (B.ob || 0) + S.DT; if (B.ob > 2) { B.ob = 0; const w = { swift: 5, thumb: 3, thrift: 5, song: 3, roots: 3, glow: 5, flock: 1, thunder: 1 }; let b = 0; k.offer.forEach((o, i) => { if (w[o] > w[k.offer[b]]) b = i; }); S.op(W, k.i, ['boon', b]); } }
  if (k.stun > 0) { k.ix = k.iz = 0; k.hold = 0; return; }
  // somebody is calling one of mine, or a wolf is coming
  if (Math.round(W.t * 10) % 5 === k.i) { let foe = null; for (const a of W.an) if (a.st === 'join' || a.st === 'fly' || a.ld === k.i) { const h = S.byId(W.homes, a.st === 'fly' ? a.goal : a.h); if (a.ld !== k.i && (!h || h.k !== k.i)) continue; for (const o of W.k) if (o !== k && S.dist(o, a) < 13 && S.dist(o, k) < 30) foe = o; } if (!foe) for (const a of W.an) if (a.st === 'hunt') { const t = S.byId(W.an, a.goal), h = t && S.byId(W.homes, t.h); if (h && h.k === k.i && S.dist(a, k) < 40) foe = a; } if (foe) { B.alarm += .5; if (B.alarm > B.sk.react) B.foe = { r: foe, u: W.t + 5 }; } else B.alarm = Math.max(0, B.alarm - .25); }
  if (B.foe && k.clap <= 0 && B.foe.u > W.t) { k.hold = 0; if (goTo(k, B.foe.r.x, B.foe.r.z, B, 6.5)) { S.op(W, k.i, ['clap']); B.foe = null; B.alarm = 0; } return; }
  B.gt += S.DT; if (B.wait > 0) { B.wait -= S.DT; if (!B.g) { k.ix = k.iz = 0; return; } }
  if (!B.g || B.gt > 26) { if (B.wait > 0) return; k.hold = 0; B.g = plan(W, k, B); B.gt = 0; if (!B.g) { B.wait = .8; return; } }
  const g = B.g, done = (w) => { B.g = null; k.hold = 0; k.ix = k.iz = 0; B.wait = w == null ? B.sk.react * (.4 + W.R() * .5) : w; };
  if (g.t === 'home') { if (goTo(k, g.x, g.z, B, 2)) { S.op(W, k.i, ['home', g.x, g.z]); done(); } }
  else if (g.t === 'work') { if (goTo(k, g.x, g.z, B, 6)) { S.op(W, k.i, ['work', g.w, g.x, g.z]); done(); } }
  else if (g.t === 'gift') { const a = S.byId(W.an, g.a); if (!a) return done(); if (goTo(k, a.x, a.z, B, 5)) { S.op(W, k.i, ['gift', a.id, g.e]); done(); } }
  else if (g.t === 'paint') { // stroke after stroke, walking along with it, where everyone can watch
    const h = S.byId(W.homes, g.h); if (!h || h.k !== k.i) return done(); const G = S.habitat(W, h), have = g.n === 'hill' ? G.hill : G[g.n]; if (have >= g.need || g.left <= 0 || k.glow < 3) return done(.3);
    if (!g.q) { g.q = strokeAt(W, k, h, g.s, 1, g.at); if (!g.q || g.q.c > k.glow) return done(1); } if (goTo(k, g.q.x, g.q.z, B, 7)) { g.next = (g.next || 0) - S.DT; if (g.next <= 0) { S.op(W, k.i, ['sculpt', g.s, g.q.x, g.q.z, 1]); g.at = g.at && g.s === 0 ? g.at : g.q; g.q = null; if (g.s !== 0) g.left--; else if (++g.hills > 40) g.left = 0; g.hills = g.hills || 1; g.next = g.s === 0 ? .3 : .55; B.gt = 0; } } }
  else if (g.t === 'up') { const h = S.byId(W.homes, g.h); if (!h || h.k !== k.i) return done(); if (goTo(k, h.x, h.z, B, 5)) { S.op(W, k.i, ['up', h.id]); done(); } }
  else if (g.t === 'go') { if (goTo(k, g.x, g.z, B, g.r)) done(.1); }
  else if (g.t === 'take') { const h = S.byId(W.homes, g.h); if (!h || h.k === k.i || h.n) return done(); goTo(k, h.x, h.z, B, 3); }
  else if (g.t === 'call') { const a = S.byId(W.an, g.a); if (!a || a.ld >= 0 || a.st === 'home' || a.st === 'join' || a.st === 'fly') return done(.1); if (goTo(k, a.x, a.z, B, 11)) { g.aim = (g.aim || 0) + S.DT; if (k.th <= 0 && g.aim > B.sk.react * .22) { if (k.glow < 1 || (g.n = (g.n || 0) + 1) > 9) return done(); const d = S.dist(a, k) / 27, v = S.KINDS[a.k].sp * (a.run > 0 ? 1.5 : .28) * (a.slow > 0 ? .45 : 1) * (a.mv ? 1 : 0), e = (1 - B.sk.plan) * 3.4, l = Math.sqrt((a.tx - a.x) ** 2 + (a.tz - a.z) ** 2) || 1; S.op(W, k.i, ['throw', a.x + (a.tx - a.x) / l * v * d + (W.R() - .5) * e, a.z + (a.tz - a.z) / l * v * d + (W.R() - .5) * e, a.id]); } } }
  else if (g.t === 'send') { S.op(W, k.i, ['send']); done(.3); }
  else if (g.t === 'raid') { const a = S.byId(W.an, g.a); if (!a || !(a.ld >= 0 || a.st === 'fly' || a.st === 'join') || a.ld === k.i || B.gt > 14) return done(.2); if (goTo(k, a.x, a.z, B, 7)) { S.op(W, k.i, ['clap']); B.g = { t: 'call', a: a.id }; B.gt = 0; } }
  else if (g.t === 'play') { const h = S.byId(W.homes, g.h); if (!h || h.k !== k.i) return done(); if (goTo(k, h.x, h.z, B, 4)) { S.op(W, k.i, ['play']); done(1.4); } }
  else if (g.t === 'bring') { const h = S.byId(W.homes, g.h); if (!h || !W.an.some((a) => a.ld === k.i)) return done(.1); if (goTo(k, h.x, h.z, B, 3) && B.gt > 14) done(); }
  else if (g.t === 'drop') { S.op(W, k.i, ['drop']); done(); }
  else if (g.t === 'save') { const h = S.byId(W.homes, g.h); if (!h || h.lv >= 3) return done(); if (k.glow >= S.price(W, k, 'up' + (h.lv + 1))) B.g = { t: 'up', h: h.id }; else { let m = null, md = 50; for (const q of W.motes) if (q.on) { const d = S.dist(q, k); if (d < md) { md = d; m = q; } } if (m) goTo(k, m.x, m.z, B, 1); else done(); if (B.gt > 12) done(.2); } }
}
const api = { think, STYLES, ORDER, SKILL }; root.TWAI = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
