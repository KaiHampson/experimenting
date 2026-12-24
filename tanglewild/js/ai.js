/* Tanglewild: the computer keepers. They walk, plant, call and clap through the same calls a person uses,
   so whatever they do, you can watch them do it. */
(function (root) {
'use strict';
const S = root.TWSim || require('./sim.js'), T = root.TWLand || require('./land.js');
const STYLES = {
  gardener: { rabbit: 1.3, deer: 1.4, beaver: .8, fox: 1.2, heron: .8, otter: .9, bear: .9, wolf: .7, stag: 1.3, steal: .45, roam: .8, home: 1.1 },
  builder:  { rabbit: 1, deer: 1, beaver: 1.6, fox: 1, heron: 1.4, otter: 1.6, bear: 1.5, wolf: .8, stag: 1, steal: .5, roam: .8, home: 1 },
  hunter:   { rabbit: 1.1, deer: 1.3, beaver: .7, fox: 1.6, heron: .7, otter: .8, bear: 1.2, wolf: 1.9, stag: 1.5, steal: 1.25, roam: .7, home: .9 },
  wanderer: { rabbit: 1, deer: 1.1, beaver: 1.2, fox: 1.1, heron: 1.1, otter: 1.1, bear: 1, wolf: 1, stag: 1.7, steal: .9, roam: 1.4, home: 1 },
};
const ORDER = ['gardener', 'builder', 'hunter', 'wanderer'];
/* skill: 0 easy, 1 normal, 2 hard. react: seconds before it notices; plan: how often it picks the good option */
const SKILL = [{ react: 2.6, plan: .45, speed: .74, steal: .35 }, { react: 1.3, plan: .75, speed: .9, steal: .8 }, { react: .55, plan: .95, speed: 1, steal: 1.1 }];
function goTo(k, x, z, B, near) { const dx = x - k.x, dz = z - k.z, d = Math.sqrt(dx * dx + dz * dz); if (d < (near || 1.2)) { k.ix = k.iz = 0; return true; } const s = B.sk.speed; k.ix = dx / d * s; k.iz = dz / d * s; return false; }
const cost = (W, k, l) => l.reduce((s, n) => s + (S.WORKS[n] ? S.price(W, k, n) : 0), 0);
/* what to plant at a home so that one more of this kind could live there; null if it can't be planned */
function recipe(W, h, kind, depth) {
  const miss = S.missing(W, h, kind), out = []; const grown = {}; for (const w of W.works) if (w.h === h.id && w.g < 1) grown[w.k] = (grown[w.k] || 0) + S.WORKS[w.k].gives;
  const need = {}; for (const m of miss) need[m] = (need[m] || 0) + 1;
  for (const m in need) { let n = need[m] - (grown[m] || 0); if (n <= 0) continue; if (S.WORKS[m]) { n = Math.ceil(n / S.WORKS[m].gives); for (let i = 0; i < n; i++) out.push(m); } else return null; }
  if (kind === 'beaver' && !W.L.damSite(h.x, h.z, S.HOME_R[h.lv] + 6)) return null; return { out, wait: miss.length > 0 && !out.length };
}
function spot(W, k, h, what) {
  const R = S.HOME_R[h.lv], me = { x: 0, z: 0, i: k.i, glow: 999, boons: [] }; let b = null, bs = -1e9; const dam = what === 'willow' ? W.L.damSite(h.x, h.z, R + 6) : null, pond = W.L.damSite(h.x, h.z, R + 6);
  for (let i = 0; i < 46; i++) { const a = W.R() * 6.283, r = 4.5 + W.R() * (R - 5.2), x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; me.x = x; me.z = z; if (S.canPlace(W, me, what, x, z)) continue; let s = W.R() * 3 - Math.abs(r - R * .6) * .1; if (dam) s -= Math.sqrt((dam.x - x) ** 2 + (dam.z - z) ** 2) * .4; if (what !== 'willow' && pond) { const c = Math.round(z / T.CELL) * T.N + Math.round(x / T.CELL); if (pond.cells.includes(c)) s -= 30; } if (s > bs) { bs = s; b = { x, z }; } }
  return bs > -20 ? b : null;
}
function homeSite(W, k, B) { let b = null, bs = -1e9; const L = W.L; for (let i = 0; i < 34; i++) { const from = W.homes.filter((h) => h.k === k.i), c = from.length && W.R() < .7 ? from[(W.R() * from.length) | 0] : k, x = c.x + (W.R() - .5) * 100, z = c.z + (W.R() - .5) * 100; if (L.edge(x, z) < 26 || L.slope(x, z) > .4 || L.water(x, z) < 3 || W.homes.some((h) => (h.x - x) ** 2 + (h.z - z) ** 2 < 35 * 35)) continue; const f = L.damSite(x, z, 20), wa = L.water(x, z), d = Math.sqrt((k.x - x) ** 2 + (k.z - z) ** 2); const s = (f ? 8 + Math.min(16, f.area / 22) : 0) * B.st.beaver * .7 + (wa < 13 ? 12 : -4) - L.slope(x, z) * 16 - d * .16 + W.R() * 5; if (s > bs) { bs = s; b = { x, z }; } } return b; }
function plan(W, k, B) {
  const st = B.st, sk = B.sk, opts = [], mine = W.homes.filter((h) => h.k === k.i), left = (W.days - W.day - W.dayT / S.DAY) * S.DAY, add = (s, g) => { if (s > 0) opts.push([s * (.8 + W.R() * .4), g]); };
  const lead = W.an.filter((a) => a.ld === k.i);
  if (lead.length) { let h = null, bd = 1e9; for (const a of lead) for (const q of mine) if (S.fits(W, q, a.k)) { const d = S.dist(q, k); if (d < bd) { bd = d; h = q; } } if (h) return { t: 'bring', h: h.id }; return { t: 'drop' }; }
  const hc = S.price(W, k, 'home'); if (!mine.length) { const s = homeSite(W, k, B); return s ? { t: 'home', x: s.x, z: s.z } : null; }
  const full = (h) => W.works.filter((w) => w.h === h.id).length >= [0, 9, 14, 21][h.lv];
  if (left > 70) {
    if (k.glow >= hc && mine.length < 7) add((14 + 9 / mine.length) * st.home * (mine.every((h) => W.works.filter((w) => w.h === h.id).length >= 4) ? 1.4 : .35), { t: 'home?' });
    for (const h of mine) if (h.lv < 3 && k.glow >= S.price(W, k, 'up' + (h.lv + 1))) add((full(h) ? 30 : 4) + h.n * 1.2, { t: 'up', h: h.id });
  }
  for (const h of mine) if (!full(h) || h.lv === 3) for (const kind of S.KK) { const r = recipe(W, h, kind); if (!r || r.wait) continue; if (kind === 'stag' && !W.an.some((a) => a.k === 'stag' && a.ld < 0 && a.st === 'wild')) continue; if (!r.out.length) continue; const c = cost(W, k, r.out); const val = S.KINDS[kind].pts * st[kind] * (W.an.some((a) => a.k === kind && a.st === 'wild') ? 1.5 : 1) * (kind === 'beaver' && !S.supply(W, h).pond ? 2.6 : 1); if (left < 45) continue; if (k.glow >= S.price(W, k, r.out[0])) add(46 * val / (c + 8) / (1 + S.dist(h, k) / 70), { t: 'work', h: h.id, w: r.out[0] }); }
  const s = S.season(W); if (left > 60) for (const h of mine) { const A = h.A; if (A && (s === 2 || s === 3) && h.n > A.s.shelter && k.glow >= S.price(W, k, 'grove')) add(26, { t: 'work', h: h.id, w: 'grove' }); }
  for (const a of W.an) { if (a.ld >= 0) continue; const own = a.st === 'home' || a.st === 'hunt' ? S.byId(W.homes, a.h) : null; if (own && own.k === k.i) continue; if (a.st === 'go') { const g = S.byId(W.homes, a.goal); if (g && g.k === k.i) continue; } let h = null, bd = 1e9; for (const q of mine) if (S.fits(W, q, a.k)) { const d = S.dist(q, a); if (d < bd) { bd = d; h = q; } } if (!h) continue; const trip = S.dist(a, k) + bd; let v = S.KINDS[a.k].pts * st[a.k] * 26 / (14 + trip * .75); if (own) { const T = S.lureTime(W, k, a); if (T === Infinity) continue; v *= st.steal * sk.steal * (a.sad ? 1.1 : .55) * (W.k[own.k].pts > k.pts ? 1.25 : .9); } add(v * 3.2, { t: 'call', a: a.id }); }
  for (let i = 0; i < W.shr.length; i++) if (!(k.found & (1 << i))) add(st.roam * 340 / (22 + S.dist(W.shr[i], k)) * (W.shr[i].by < 0 ? 1.3 : .8), { t: 'go', x: W.shr[i].x, z: W.shr[i].z, r: 2 });
  let m = null, md = 60; for (const q of W.motes) if (q.on) { const d = S.dist(q, k); if (d < md) { md = d; m = q; } } if (m) add((k.glow < 14 ? 15 : 4.5) * 14 / (9 + md), { t: 'go', x: m.x, z: m.z, r: 1 });
  for (const h of W.homes) if (h.k !== k.i && !h.n && W.t - h.born > 30) add(260 / (25 + S.dist(h, k)), { t: 'take', h: h.id });
  opts.sort((a, b) => b[0] - a[0]); if (!opts.length) return null; let i = 0; while (i < opts.length - 1 && i < 4 && W.R() > sk.plan) i++; const g = opts[i][1];
  if (g.t === 'home?') { const q = homeSite(W, k, B); return q ? { t: 'home', x: q.x, z: q.z } : null; }
  if (g.t === 'work') { const h = S.byId(W.homes, g.h), q = spot(W, k, h, g.w); if (!q) { if (h.lv < 3) return { t: 'save', h: h.id }; return null; } g.x = q.x; g.z = q.z; } return g;
}
function think(W, k) {
  let B = k.B; if (!B || B.k !== k.skill) { const n = k.style || ORDER[k.i % 4]; B = k.B = { st: STYLES[n], sk: Object.assign({}, SKILL[k.skill == null ? 1 : k.skill], k.tune), k: k.skill, wait: 1 + k.i * .7, g: null, gt: 0, alarm: 0 }; }
  if (k.doffer) { B.od = (B.od || 0) + S.DT; if (B.od > 3) { B.od = 0; let b = 0, bs = -1; k.doffer.forEach((d, i) => { const D = S.DREAMS[d], v = (S.dreamN(W, { ...k, dm: D.rel ? D.rel(k) : 0 }, d) / D.need + .15) * D.pts; if (v > bs) { bs = v; b = i; } }); S.op(W, k.i, ['dream', b]); } }
  if (k.offer) { B.ob = (B.ob || 0) + S.DT; if (B.ob > 2) { B.ob = 0; const w = { swift: 5, thumb: 3, thrift: 5, song: 3, roots: 3, glow: 5, flock: 1, thunder: 1 }; let b = 0; k.offer.forEach((o, i) => { if (w[o] > w[k.offer[b]]) b = i; }); S.op(W, k.i, ['boon', b]); } }
  if (k.stun > 0) { k.ix = k.iz = 0; k.hold = 0; return; }
  // somebody is calling one of mine, or a wolf is coming
  if (Math.round(W.t * 10) % 5 === k.i) { let foe = null; for (const o of W.k) if (o !== k) { const a = o.luring && S.byId(W.an, o.luring), h = a && S.byId(W.homes, a.h); if (h && h.k === k.i && S.dist(o, k) < 46) foe = o; } if (!foe) for (const a of W.an) if (a.st === 'hunt') { const t = S.byId(W.an, a.goal), h = t && S.byId(W.homes, t.h); if (h && h.k === k.i && S.dist(a, k) < 40) foe = a; } if (foe) { B.alarm += .5; if (B.alarm > B.sk.react) B.foe = { r: foe, u: W.t + 5 }; } else B.alarm = Math.max(0, B.alarm - .25); }
  if (B.foe && k.clap <= 0 && B.foe.u > W.t) { k.hold = 0; if (goTo(k, B.foe.r.x, B.foe.r.z, B, 6.5)) { S.op(W, k.i, ['clap']); B.foe = null; B.alarm = 0; } return; }
  B.gt += S.DT; if (B.wait > 0) { B.wait -= S.DT; if (!B.g) { k.ix = k.iz = 0; return; } }
  if (!B.g || B.gt > 26) { if (B.wait > 0) return; k.hold = 0; B.g = plan(W, k, B); B.gt = 0; if (!B.g) { B.wait = .8; return; } }
  const g = B.g, done = (w) => { B.g = null; k.hold = 0; k.ix = k.iz = 0; B.wait = w == null ? B.sk.react * (.4 + W.R() * .5) : w; };
  if (g.t === 'home') { if (goTo(k, g.x, g.z, B, 2)) { S.op(W, k.i, ['home', g.x, g.z]); done(); } }
  else if (g.t === 'work') { if (goTo(k, g.x, g.z, B, 6)) { S.op(W, k.i, ['work', g.w, g.x, g.z]); done(); } }
  else if (g.t === 'up') { const h = S.byId(W.homes, g.h); if (!h || h.k !== k.i) return done(); if (goTo(k, h.x, h.z, B, 5)) { S.op(W, k.i, ['up', h.id]); done(); } }
  else if (g.t === 'go') { if (goTo(k, g.x, g.z, B, g.r)) done(.1); }
  else if (g.t === 'take') { const h = S.byId(W.homes, g.h); if (!h || h.k === k.i || h.n) return done(); goTo(k, h.x, h.z, B, 3); }
  else if (g.t === 'call') { const a = S.byId(W.an, g.a); if (!a || (a.ld >= 0 && a.ld !== k.i)) return done(); if (a.ld === k.i) return done(.1); if (goTo(k, a.x, a.z, B, 5.2)) { k.hold = 1; if (k.luring && k.luring !== a.id) k.luring = a.id, k.lureP = 0; const o = S.byId(W.homes, a.h); if (o && S.dist(W.k[o.k], a) < 13 && !a.sad) done(1); } else if (S.dist(a, k) > 8) k.hold = 0; }
  else if (g.t === 'bring') { const h = S.byId(W.homes, g.h); if (!h || !W.an.some((a) => a.ld === k.i)) return done(.1); if (goTo(k, h.x, h.z, B, 3) && B.gt > 14) done(); }
  else if (g.t === 'drop') { S.op(W, k.i, ['drop']); done(); }
  else if (g.t === 'save') { const h = S.byId(W.homes, g.h); if (!h || h.lv >= 3) return done(); if (k.glow >= S.price(W, k, 'up' + (h.lv + 1))) B.g = { t: 'up', h: h.id }; else { let m = null, md = 50; for (const q of W.motes) if (q.on) { const d = S.dist(q, k); if (d < md) { md = d; m = q; } } if (m) goTo(k, m.x, m.z, B, 1); else done(); if (B.gt > 12) done(.2); } }
}
const api = { think, STYLES, ORDER, SKILL }; root.TWAI = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
