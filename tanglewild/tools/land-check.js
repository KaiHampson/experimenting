/* node tools/land-check.js: makes 20 valleys and prints what a player would care about. */
const T = require('../js/land.js');
for (let s = 1; s <= 20; s++) { const t0 = Date.now(), L = T.make(s); let n = 0, a = [], op = 0, tot = 0; const t1 = Date.now();
  L.streams.forEach((S, si) => { if (si) S.pts.forEach((p, pi) => { const f = L.floodC(si, pi); if (f) { n++; a.push(f.area | 0); } }); });
  for (let x = 4; x < 224; x += 6) for (let z = 4; z < 224; z += 6) { tot++; if (L.open(x, z) && L.water(x, z) > 0) op++; }
  a.sort((x, y) => x - y); let mn = 1e9, mx = -1e9; for (const v of L.h) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  console.log(s, (t1 - t0) + 'ms', 'dams', n, 'pond m2', a[0], a[a.length >> 1], a[a.length - 1], 'open', (op / tot).toFixed(2), 'h', mn.toFixed(1), mx.toFixed(1), 'trees', L.trees.length, 'motes', L.motes.length, 'shr', L.shrines.length, 'starts', L.starts.map(p => L.damSite(p.x, p.z, 22) ? 'Y' : 'n').join('')); }
