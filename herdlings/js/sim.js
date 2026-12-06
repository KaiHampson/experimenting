/* Herdlings — game simulation. Pure JavaScript (no three.js): world generation, keepers, herdlings, loot,
   beasts, scoring. Each tick it takes one input object per keeper, so the same code could later run on a host
   for online play. The view reads its state; `events` tells the view and audio what just happened. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});
  const TAU = Math.PI * 2, hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const LAND = 0, WATER = 1, SOLID = 2, BRAMBLE = 3, GATE = 4;
  HG.CELL = { LAND, WATER, SOLID, BRAMBLE, GATE };
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

  HG.createSim = function (opt) {
    const SPECIES = HG.SPECIES, LOOT = HG.LOOT, TUNE = HG.TUNE;
    const rnd = LAB.rng(opt.seed || 1);
    const players = opt.players, nP = players.length, coop = opt.mode === 'coop';
    const nTeams = coop ? 1 : nP;
    const W = coop ? 70 + nP * 5 : [0, 70, 74, 84, 94][nP], H = Math.round(W * 0.7);
    const cells = new Uint8Array(W * H), wall = new Uint8Array(W * H), tag = new Int16Array(W * H).fill(-1);
    const S = {
      W, H, cells, wall, tag, mode: opt.mode, coop, t: 0, limit: opt.time || (coop ? 300 : 240), phase: 'ready', readyT: opt.ready ?? 3,
      teams: [], keepers: [], critters: [], items: [], crates: [], brambles: [], pens: [], beasts: [], camps: [], ponds: [], pockets: [],
      trees: [], rocks: [], hedges: [], flows: [], events: [], goal: 0, result: null, nextId: 1, version: 0,
    };
    const ev = (type, o = {}) => { o.type = type; S.events.push(o); };
    const cid = (cx, cz) => cz * W + cx;
    const cellAt = (x, z) => { const cx = Math.floor(x), cz = Math.floor(z); return cx < 0 || cz < 0 || cx >= W || cz >= H ? SOLID : cells[cid(cx, cz)]; };
    const pass = (c, swim) => c === LAND || (swim && c === WATER);
    const walk = (x, z, swim) => pass(cellAt(x, z), swim);
    S.cellAt = cellAt; S.walk = walk;

    /* ---------- pathfinding: Dijkstra distance fields over the grid ---------- */
    // typed-array heap shared by every field computation (each cell can be queued at most 8 times)
    const HQ = new Int32Array(W * H * 8 + 64), HK = new Float32Array(W * H * 8 + 64);
    const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
    function field(srcs, swim) {
      const D = new Float32Array(W * H).fill(Infinity); let n = 0;
      const push = (i, k) => { let c = n++; while (c > 0) { const p = (c - 1) >> 1; if (HK[p] <= k) break; HQ[c] = HQ[p]; HK[c] = HK[p]; c = p; } HQ[c] = i; HK[c] = k; };
      for (const [cx, cz] of srcs) { if (cx < 0 || cz < 0 || cx >= W || cz >= H) continue; const i = cid(cx, cz); D[i] = 0; push(i, 0); }
      while (n > 0) {
        const i = HQ[0], d = HK[0];
        n--; if (n > 0) { const li = HQ[n], lk = HK[n]; let c = 0; for (;;) { const l = 2 * c + 1; if (l >= n) break; const r = l + 1, m = r < n && HK[r] < HK[l] ? r : l; if (HK[m] >= lk) break; HQ[c] = HQ[m]; HK[c] = HK[m]; c = m; } HQ[c] = li; HK[c] = lk; }
        if (d > D[i]) continue;
        const cx = i % W, cz = (i - cx) / W;
        for (let q = 0; q < 8; q++) {
          const nx = cx + DX[q], nz = cz + DZ[q]; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
          const j = nz * W + nx, cj = cells[j]; if (!(cj === LAND || (swim && cj === WATER))) continue;
          if (q > 3) { const a = cells[cz * W + nx], b = cells[nz * W + cx]; if (!(a === LAND || (swim && a === WATER)) || !(b === LAND || (swim && b === WATER))) continue; }
          const nd = d + DC[q]; if (nd < D[j]) { D[j] = nd; push(j, nd); }
        }
      }
      return D;
    }
    // direction to walk down a field from (x, z): returns the centre of the best neighbouring cell, or null
    function descend(D, x, z, swim) {
      const cx = Math.floor(x), cz = Math.floor(z); if (cx < 0 || cz < 0 || cx >= W || cz >= H) return null;
      let best = D[cid(cx, cz)], bx = -1, bz = -1;
      for (const [dx, dz] of NB) {
        const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        if (dx && dz && (!pass(cells[cid(nx, cz)], swim) || !pass(cells[cid(cx, nz)], swim))) continue;
        const d = D[cid(nx, nz)]; if (d < best) { best = d; bx = nx; bz = nz; }
      }
      if (bx < 0) return D[cid(cx, cz)] < Infinity ? { x: cx + 0.5, z: cz + 0.5, d: best } : null;
      return { x: bx + 0.5, z: bz + 0.5, d: best };
    }
    const fieldAt = (D, x, z) => { const cx = Math.floor(x), cz = Math.floor(z); return cx < 0 || cz < 0 || cx >= W || cz >= H ? Infinity : D[cid(cx, cz)]; };
    function los(x0, z0, x1, z1, swim, slack = 0) { // straight walkable line?
      const d = hyp(x1 - x0, z1 - z0), n = Math.ceil((d - slack) / 0.35);
      for (let i = 1; i <= n; i++) { const k = Math.min(1, (i * 0.35) / d); if (!walk(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, swim)) return false; }
      return true;
    }
    function nearestFree(x, z, swim, maxR = 6) {
      if (walk(x, z, swim)) return { x, z };
      const cx = Math.floor(x), cz = Math.floor(z);
      let best = null, bd = Infinity;
      for (let r = 1; r <= maxR && !best; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H || !pass(cells[cid(nx, nz)], swim)) continue;
        const d = hyp(nx + 0.5 - x, nz + 0.5 - z); if (d < bd) { bd = d; best = { x: nx + 0.5, z: nz + 0.5 }; }
      }
      return best || { x, z };
    }
    function moveSlide(e, dx, dz, swim, r = 0.25) {
      const sx = Math.sign(dx) * r, sz = Math.sign(dz) * r;
      if (dx && walk(e.x + dx + sx, e.z, swim)) e.x += dx;
      if (dz && walk(e.x, e.z + dz + sz, swim)) e.z += dz;
    }
    function refreshFlows() {
      S.flows = S.teams.map((t) => {
        const src = [];
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (hyp(dx, dz) <= 2) src.push([Math.floor(t.nest.x) + dx, Math.floor(t.nest.z) + dz]);
        return { land: field(src, false), swim: field(src, true) };
      });
      for (const k of S.keepers) k.fieldT = 0;
      S.version++;
    }
    S.field = field; S.descend = descend; S.fieldAt = fieldAt; S.los = los;

    /* ---------- world generation ---------- */
    const occ = [];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (x < 2 || z < 2 || x >= W - 2 || z >= H - 2) cells[cid(x, z)] = SOLID;
    const nestPos = coop ? [[W / 2, H / 2]] : { 2: [[9, H / 2], [W - 9, H / 2]], 3: [[9, 9], [W - 9, 9], [W / 2, H - 9]], 4: [[9, 9], [W - 9, 9], [9, H - 9], [W - 9, H - 9]] }[nTeams];
    for (let i = 0; i < nTeams; i++) {
      const [x, z] = nestPos[i];
      S.teams.push(Object.assign({ id: i, score: 0, hatch: 0, delivered: 0, nest: { x, z, r: 2.3 } }, HG.TEAMS[i], coop ? { name: 'Team', color: '#3fbb6c', dark: '#237a45', mark: '★' } : {}));
      occ.push({ x, z, r: 6 });
    }
    function spot(r, pad = 2, minNest = 11, near = null, nearR = 0) {
      for (let k = 0; k < 400; k++) {
        let x, z;
        if (near) { const a = rnd.f(0, TAU), d = rnd.f(nearR * 0.6, nearR); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
        else { x = rnd.f(3 + r, W - 3 - r); z = rnd.f(3 + r, H - 3 - r); }
        if (x < 3 + r || z < 3 + r || x > W - 3 - r || z > H - 3 - r) continue;
        if (S.teams.some((t) => hyp(t.nest.x - x, t.nest.z - z) < minNest + r)) continue;
        if (occ.some((q) => hyp(q.x - x, q.z - z) < q.r + r + pad)) continue;
        return { x, z };
      }
      return null;
    }
    const addItem = (kind, x, z) => { const L = LOOT[kind], it = { id: S.nextId++, kind, x, z, y: 0, w: L.w, v: L.v, r: L.r, maxC: Math.max(2, L.w * 2), carriers: [], gone: false, moving: false, team: -1, hint: null, shake: 0 }; S.items.push(it); return it; };
    const addCrate = (x, z, kind = 'wood') => { const c = { id: S.nextId++, x, z, hp: 24, maxHp: 24, alive: true, kind, drops: kind === 'gift' ? ['gem', 'coin'] : ['coin', 'coin', 'berry', 'berry'] }; S.crates.push(c); return c; };
    const mc = (x, z) => [Math.floor(x), Math.floor(z)];

    // ponds with a loot island in the middle
    const nPonds = W > 80 ? 3 : 2;
    for (let i = 0; i < nPonds; i++) {
      const rx = rnd.f(4.5, 6.2), rz = rnd.f(3.6, 4.8), p = spot(Math.max(rx, rz) + 0.5, 2.5, 12); if (!p) continue;
      for (let z = Math.floor(p.z - rz - 1); z <= p.z + rz + 1; z++) for (let x = Math.floor(p.x - rx - 1); x <= p.x + rx + 1; x++) {
        const u = (x + 0.5 - p.x) / rx, v = (z + 0.5 - p.z) / rz; if (u * u + v * v <= 1 && cells[cid(x, z)] === LAND) cells[cid(x, z)] = WATER;
      }
      for (let z = Math.floor(p.z - 2); z <= p.z + 2; z++) for (let x = Math.floor(p.x - 2); x <= p.x + 2; x++) if (hyp(x + 0.5 - p.x, z + 0.5 - p.z) <= 1.45) cells[cid(x, z)] = LAND;
      S.ponds.push({ x: p.x, z: p.z, rx, rz, island: 1.45 });
      occ.push({ x: p.x, z: p.z, r: Math.max(rx, rz) + 0.5 });
      addItem(rnd.chance(0.5) ? 'biggem' : 'gem', p.x, p.z);
    }
    // hedge pens: loot behind a gate; only Bouncers can vault in and pull the lever
    const nPens = W > 76 ? 2 : 1;
    for (let i = 0; i < nPens; i++) {
      const pw = 9, ph = 7, p = spot(6, 2, 13); if (!p) continue;
      const x0 = Math.floor(p.x - pw / 2), z0 = Math.floor(p.z - ph / 2), id = S.pens.length;
      const dx = W / 2 - p.x, dz = H / 2 - p.z, side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'E' : 'W') : dz > 0 ? 'S' : 'N';
      const gate = [];
      for (let z = z0; z < z0 + ph; z++) for (let x = x0; x < x0 + pw; x++) {
        if (x !== x0 && x !== x0 + pw - 1 && z !== z0 && z !== z0 + ph - 1) continue;
        const mx = x0 + Math.floor(pw / 2), mz = z0 + Math.floor(ph / 2);
        const isGate = (side === 'E' && x === x0 + pw - 1 && (z === mz || z === mz - 1)) || (side === 'W' && x === x0 && (z === mz || z === mz - 1)) ||
          (side === 'S' && z === z0 + ph - 1 && (x === mx || x === mx - 1)) || (side === 'N' && z === z0 && (x === mx || x === mx - 1));
        const j = cid(x, z); wall[j] = 1; tag[j] = id;
        if (isGate) { cells[j] = GATE; gate.push([x, z]); } else { cells[j] = SOLID; S.hedges.push([x, z]); }
      }
      const gx = gate.reduce((a, g) => a + g[0] + 0.5, 0) / gate.length, gz = gate.reduce((a, g) => a + g[1] + 0.5, 0) / gate.length;
      const inX = side === 'E' ? -1.6 : side === 'W' ? 1.6 : 1.4, inZ = side === 'S' ? -1.6 : side === 'N' ? 1.6 : 1.4;
      S.pens.push({ id, x0, z0, pw, ph, side, gate, gx, gz, lever: { x: gx + inX, z: gz + inZ, t: 0, need: 2.6 }, open: false, cx: x0 + pw / 2, cz: z0 + ph / 2 });
      occ.push({ x: p.x, z: p.z, r: 6 });
      const big = addItem(rnd.chance(0.55) ? 'trophy' : 'biggem', x0 + pw / 2 + (side === 'E' ? -1.2 : side === 'W' ? 1.2 : 0), z0 + ph / 2 + (side === 'S' ? -0.8 : side === 'N' ? 0.8 : 0));
      addItem('coin', x0 + 2, z0 + 2); addItem('coin', x0 + pw - 2, z0 + ph - 2);
      big.inPen = id;
    }
    // bramble pockets: a ring of rocks plugged by brambles that Chompers can chew through
    const nPockets = nTeams > 2 ? 3 : 2;
    for (let i = 0; i < nPockets; i++) {
      const R = 3.1, p = spot(R + 1.2, 2, 12); if (!p) continue;
      const a0 = Math.atan2(H / 2 - p.z, W / 2 - p.x), id = S.brambles.length, plug = [];
      for (let z = Math.floor(p.z - R - 2); z <= p.z + R + 2; z++) for (let x = Math.floor(p.x - R - 2); x <= p.x + R + 2; x++) {
        const d = hyp(x + 0.5 - p.x, z + 0.5 - p.z); if (d < R - 0.7 || d > R + 0.7) continue;
        let da = Math.atan2(z + 0.5 - p.z, x + 0.5 - p.x) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        const j = cid(x, z);
        if (Math.abs(da) < 0.52) { cells[j] = BRAMBLE; tag[j] = id; plug.push([x, z]); } else { cells[j] = SOLID; wall[j] = 1; S.rocks.push({ x: x + 0.5, z: z + 0.5, s: rnd.f(0.55, 0.75), ring: true }); }
      }
      S.brambles.push({ id, cells: plug, x: p.x + Math.cos(a0) * R, z: p.z + Math.sin(a0) * R, ox: p.x + Math.cos(a0) * (R + 1.7), oz: p.z + Math.sin(a0) * (R + 1.7), a: a0, hp: 70, maxHp: 70, alive: true });
      S.pockets.push({ x: p.x, z: p.z, R, a0 });
      occ.push({ x: p.x, z: p.z, r: R + 1.2 });
      addItem('gem', p.x - 0.7, p.z + 0.4); addItem('gem', p.x + 0.6, p.z - 0.5);
      if (rnd.chance(0.5)) addCrate(p.x, p.z + 0.9 * (rnd.chance(0.5) ? 1 : -1), 'gift'); else addItem('biggem', p.x, p.z);
    }
    // heavy loot in the open: needs a big crew (or Haulers)
    const heavy = [];
    for (let i = 0; i < 1 + Math.floor(nTeams / 2); i++) { const p = spot(1.2, 3, coop ? 14 : 16); if (p) heavy.push(addItem('trophy', p.x, p.z)), occ.push({ x: p.x, z: p.z, r: 1.6 }); }
    // wild herdling camps near the place each species is useful
    const camp = (sp, near, nearR) => {
      const p = spot(1.4, 1.5, 9, near, nearR) || spot(1.4, 1.5, 9); if (!p) return;
      const n = 3 + (rnd.chance(0.5) ? 1 : 0), cp = { x: p.x, z: p.z, sp, n }; S.camps.push(cp); occ.push({ x: p.x, z: p.z, r: 1.6 });
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rnd.f(0, 1), d = k ? 0.75 : 0; const pos = nearestFree(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, false); addCritter(sp, -1, pos.x, pos.z, 'wild').camp = cp; }
    };
    // loose loot and crates
    const loose = (kind, n) => { for (let i = 0; i < n; i++) { const p = spot(0.6, 1.2, 7); if (p) { addItem(kind, p.x, p.z); occ.push({ x: p.x, z: p.z, r: 0.8 }); } } };
    function addCritter(sp, owner, x, z, state) {
      const k = owner >= 0 ? S.keepers[owner] : null;
      const c = { id: S.critters.length, sp, owner, team: k ? k.team : -1, x, z, y: 0, face: rnd.f(0, TAU), state, st: 0, ref: null, kind: null, slot: 0, ang: 0, air: null, ko: 0, hop: rnd.f(0, 6), moving: 0, tx: x, tz: z, think: rnd.f(0, 0.5) };
      S.critters.push(c); return c;
    }

    // keepers and their starting crews
    players.forEach((pl, i) => {
      const team = coop ? 0 : i, nest = S.teams[team].nest;
      const a = coop ? (i / nP) * TAU + 0.6 : Math.atan2(H / 2 - nest.z, W / 2 - nest.x);
      const k = { id: i, team, name: pl.name, bot: !!pl.bot, color: HG.TEAMS[i].color, dark: HG.TEAMS[i].dark, mark: HG.TEAMS[i].mark, x: nest.x + Math.cos(a) * 3.6, z: nest.z + Math.sin(a) * 3.6, vx: 0, vz: 0, face: a, sel: 0, whistle: 0, calling: false, throwCd: 0, ret: { x: nest.x, z: nest.z, ref: null, kind: null }, field: null, fieldT: i * 0.1, moving: 0, stats: { points: 0, recruits: 0, bonks: 0, lost: 0, throws: 0 } };
      S.keepers.push(k);
    });
    S.keepers.forEach((k) => TUNE.starter.forEach((sp, j) => { const p = nearestFree(k.x - Math.cos(k.face) * 1.5 + rnd.f(-1, 1), k.z - Math.sin(k.face) * 1.5 + rnd.f(-1, 1), false); addCritter(sp, k.id, p.x, p.z, 'follow'); }));

    const nCamps = Math.max(2, Math.ceil(nTeams * 0.75));
    for (let i = 0; i < nCamps; i++) {
      const pk = S.pockets[i % Math.max(1, S.pockets.length)], pn = S.pens[i % Math.max(1, S.pens.length)], po = S.ponds[i % Math.max(1, S.ponds.length)], hv = heavy[i % Math.max(1, heavy.length)];
      camp(0, pk ? { x: pk.x, z: pk.z } : null, 8);
      camp(1, pn ? { x: pn.cx, z: pn.cz } : null, 9);
      camp(2, hv ? { x: hv.x, z: hv.z } : null, 6);
      camp(3, po ? { x: po.x, z: po.z } : null, Math.max(po ? po.rx : 5, 5) + 3);
    }
    loose('berry', 12 + nTeams * 4); loose('coin', 5 + nTeams * 2); loose('gem', 2 + nTeams);
    for (let i = 0; i < 3 + nTeams; i++) { const p = spot(0.8, 1.5, 9); if (p) { addCrate(p.x, p.z, rnd.chance(0.25) ? 'gift' : 'wood'); occ.push({ x: p.x, z: p.z, r: 1 }); } }
    // trees and rocks: solid cells
    const nTrees = Math.round(W * H / 110);
    for (let i = 0; i < nTrees; i++) { const p = spot(0.7, 1.4, 6); if (!p) continue; const [cx, cz] = mc(p.x, p.z); cells[cid(cx, cz)] = SOLID; S.trees.push({ x: cx + 0.5, z: cz + 0.5, s: rnd.f(0.85, 1.25), type: rnd.chance(0.7) ? 'round' : 'pine', seed: rnd.i(1, 99999) }); occ.push({ x: p.x, z: p.z, r: 0.8 }); }
    for (let i = 0; i < Math.round(nTrees / 3); i++) { const p = spot(0.6, 1.2, 6); if (!p) continue; const [cx, cz] = mc(p.x, p.z); cells[cid(cx, cz)] = SOLID; S.rocks.push({ x: cx + 0.5, z: cz + 0.5, s: rnd.f(0.6, 0.95) }); occ.push({ x: p.x, z: p.z, r: 0.7 }); }
    // beasts
    const nBeasts = coop ? 2 + Math.floor(nP / 2) : Math.max(2, nTeams);
    function spawnBeast(b) {
      const p = spot(1.2, 1, 16) || { x: W / 2, z: H / 2 };
      const q = nearestFree(p.x, p.z, false);
      Object.assign(b, { x: q.x, z: q.z, face: rnd.f(0, TAU), hp: TUNE.beastHp, maxHp: TUNE.beastHp, alive: true, state: 'wander', st: 0, tx: q.x, tz: q.z, biteCd: 1, shakeCd: 4, respawn: 0, hurt: 0 });
      return b;
    }
    for (let i = 0; i < nBeasts; i++) S.beasts.push(spawnBeast({ id: S.nextId++, r: 1.1 }));

    refreshFlows();
    // co-op target: about half of everything on the map
    let total = 0; for (const it of S.items) total += it.v;
    for (const c of S.crates) for (const d of c.drops) total += LOOT[d].v;
    total += nBeasts * (LOOT.shell.v + 2 * LOOT.berry.v);
    S.totalValue = total;
    S.goal = Math.max(20, Math.round((total * 0.75) / 5) * 5);

    /* ---------- helpers ---------- */
    const SP = (c) => SPECIES[c.sp];
    function setState(c, s) {
      if (c.state === 'carry' && c.ref) { const a = c.ref.carriers, i = a.indexOf(c); if (i >= 0) a.splice(i, 1); }
      c.state = s; c.ref = null; c.kind = null; c.st = 0;
    }
    function knockOut(c, by) {
      if (c.state === 'ko' || c.state === 'wild') return;
      setState(c, 'ko'); c.ko = TUNE.koTime; c.y = 0;
      const k = S.keepers[c.owner]; if (k) k.stats.lost++;
      if (by) by.stats.bonks++;
      ev('ko', { c, x: c.x, z: c.z });
    }
    const crewSize = (k) => { let n = 0; for (const c of S.critters) if (c.owner === k.id) n++; return n; };
    S.followers = (k) => S.critters.filter((c) => c.owner === k.id && c.state === 'follow');
    function targetPos(ref, kind) {
      if (kind === 'bramble') return { x: ref.ox, z: ref.oz };
      if (kind === 'lever') return { x: ref.lever.x, z: ref.lever.z };
      return { x: ref.x, z: ref.z };
    }
    function validTarget(ref, kind) {
      if (!ref) return false;
      if (kind === 'item') return !ref.gone && ref.carriers.length < ref.maxC;
      if (kind === 'lever') return !ref.open;
      return ref.alive;
    }
    function reachable(c, x, z, slack) { return los(c.x, c.z, x, z, SP(c).swim, slack); }
    // pick up something useful nearby: beasts, brambles, crates, levers, loot
    function seek(c, R, pref) {
      if (c.owner < 0) return false;
      if (pref && validTarget(pref.ref, pref.kind)) { const p = targetPos(pref.ref, pref.kind); if (hyp(p.x - c.x, p.z - c.z) < R * 2 && reachable(c, p.x, p.z, 1.2)) return engage(c, pref.ref, pref.kind); }
      let best = null, bk = null, bd = R;
      for (const b of S.beasts) { if (!b.alive) continue; const d = hyp(b.x - c.x, b.z - c.z) - b.r - 0.5; if (d < bd && reachable(c, b.x, b.z, b.r + 0.4)) { bd = d; best = b; bk = 'beast'; } }
      for (const b of S.brambles) { if (!b.alive) continue; const d = hyp(b.ox - c.x, b.oz - c.z) - 0.8; if (d < bd && reachable(c, b.ox, b.oz, 0.5)) { bd = d; best = b; bk = 'bramble'; } }
      for (const p of S.pens) { if (p.open) continue; const d = hyp(p.lever.x - c.x, p.lever.z - c.z) - 0.6; if (d < bd && reachable(c, p.lever.x, p.lever.z, 0.3)) { bd = d; best = p; bk = 'lever'; } }
      for (const k of S.crates) { if (!k.alive) continue; const d = hyp(k.x - c.x, k.z - c.z) - 0.7; if (d < bd && reachable(c, k.x, k.z, 0.9)) { bd = d; best = k; bk = 'crate'; } }
      for (const it of S.items) { if (it.gone || it.carriers.length >= it.maxC) continue; const d = hyp(it.x - c.x, it.z - c.z) - it.r; if (d < bd && reachable(c, it.x, it.z, it.r + 0.3)) { bd = d; best = it; bk = 'item'; } }
      if (best) return engage(c, best, bk);
      return false;
    }
    function engage(c, ref, kind) {
      const p = targetPos(ref, kind), d = hyp(p.x - c.x, p.z - c.z);
      const reach = kind === 'item' ? ref.r + 0.55 : kind === 'beast' ? ref.r + 0.6 : kind === 'crate' ? 1.05 : kind === 'bramble' ? 1.4 : 0.9;
      if (d > reach) { setState(c, 'goto'); c.ref = ref; c.kind = kind; return true; }
      return attach(c, ref, kind);
    }
    function attach(c, ref, kind) {
      if (!validTarget(ref, kind)) { setState(c, 'idle'); return false; }
      setState(c, kind === 'item' ? 'carry' : kind === 'beast' ? 'attack' : kind === 'crate' ? 'smash' : kind === 'bramble' ? 'chew' : 'pull');
      c.ref = ref; c.kind = kind;
      if (kind === 'item') {
        const used = new Set(ref.carriers.map((o) => o.slot)); let s = 0; while (used.has(s)) s++;
        c.slot = s; ref.carriers.push(c); ev('grab', { c, item: ref });
      } else if (kind === 'beast') { c.ang = Math.atan2(c.z - ref.z, c.x - ref.x) - ref.face; c.ang2 = rnd.f(0.2, 0.9); ev('latch', { c, b: ref }); }
      else c.ang = Math.atan2(c.z - (kind === 'bramble' ? ref.z : kind === 'lever' ? ref.lever.z : ref.z), c.x - (kind === 'bramble' ? ref.x : kind === 'lever' ? ref.lever.x : ref.x)) + rnd.f(-0.25, 0.25);
      return true;
    }
    function steer(c, tx, tz, speed, dt, arrive = 0.12) {
      const dx = tx - c.x, dz = tz - c.z, d = hyp(dx, dz);
      if (d < arrive) { c.moving = 0; return true; }
      const v = Math.min(speed * dt, d), ux = dx / d, uz = dz / d;
      const ox = c.x, oz = c.z;
      moveSlide(c, ux * v, uz * v, SP(c).swim, 0.18);
      const moved = hyp(c.x - ox, c.z - oz);
      c.moving = moved / dt; if (moved > 0.001) c.face = Math.atan2(uz, ux);
      c.stuck = moved < v * 0.3 ? (c.stuck || 0) + dt : 0;
      return false;
    }
    function nearShore(c) { const p = nearestFree(c.x, c.z, false, 8); return p; }

    /* ---------- keepers ---------- */
    function smartAim(k) {
      const sp = SPECIES[k.sel], R = sp.range, fx = Math.cos(k.face), fz = Math.sin(k.face);
      let best = null, bs = Infinity;
      const consider = (x, z, kind, ref, pri) => {
        const dx = x - k.x, dz = z - k.z, d = hyp(dx, dz); if (d > R + 1.6 || d < 0.8) return;
        const ang = Math.acos(clamp((dx * fx + dz * fz) / d, -1, 1)); if (ang > 0.72) return;
        const s = ang * 7 + d * 0.22 - pri; if (s < bs) { bs = s; best = { x, z, kind, ref }; }
      };
      for (const it of S.items) if (!it.gone && it.carriers.length < it.maxC) consider(it.x, it.z, 'item', it, 0.6 + Math.min(1.5, it.v / 10));
      for (const c of S.crates) if (c.alive) consider(c.x, c.z, 'crate', c, 0.8);
      for (const b of S.beasts) if (b.alive) consider(b.x, b.z, 'beast', b, 1.6);
      for (const b of S.brambles) if (b.alive) consider(b.ox, b.oz, 'bramble', b, sp.id === 'chomper' ? 2.2 : 0.4);
      for (const p of S.pens) if (!p.open) consider(p.lever.x, p.lever.z, 'lever', p, sp.vault ? 2.4 : 0);
      if (best) return best;
      return { x: k.x + fx * R * 0.72, z: k.z + fz * R * 0.72, kind: null, ref: null };
    }
    function throwOne(k) {
      if (k.throwCd > 0) return;
      const fol = S.followers(k).filter((c) => hyp(c.x - k.x, c.z - k.z) < 6);
      if (!fol.length) return;
      if (!fol.some((c) => c.sp === k.sel)) { for (let j = 1; j <= 4; j++) { const s = (k.sel + j) % 4; if (fol.some((c) => c.sp === s)) { k.sel = s; break; } } }
      let c = null, cd = Infinity; for (const f of fol) if (f.sp === k.sel) { const d = hyp(f.x - k.x, f.z - k.z); if (d < cd) { cd = d; c = f; } }
      if (!c) return;
      const sp = SP(c), tg = k.ret;
      let tx = tg.x + rnd.f(-0.3, 0.3), tz = tg.z + rnd.f(-0.3, 0.3);
      const dx = tx - k.x, dz = tz - k.z, d = hyp(dx, dz), maxD = sp.range + 1.6;
      if (d > maxD) { tx = k.x + (dx / d) * maxD; tz = k.z + (dz / d) * maxD; }
      const dd = hyp(tx - k.x, tz - k.z);
      setState(c, 'air');
      c.air = { x0: k.x, z0: k.z, x1: tx, z1: tz, t: 0, dur: 0.42 + dd * 0.035 + (sp.vault ? 0.18 : 0), h: sp.arc + dd * (sp.vault ? 0.12 : 0.04), ref: tg.ref, kind: tg.kind, by: k };
      c.x = k.x; c.z = k.z; c.face = Math.atan2(dz, dx);
      k.throwCd = TUNE.throwCooldown; k.stats.throws++;
      ev('throw', { k, c });
    }
    function rush(k) {
      const fol = S.followers(k); if (!fol.length) return;
      fol.forEach((c, i) => { const a = i * 2.4, r = 0.55 * Math.sqrt(i + 0.5); setState(c, 'rush'); c.tx = k.ret.x + Math.cos(a) * r; c.tz = k.ret.z + Math.sin(a) * r; });
      ev('rush', { k, n: fol.length });
    }
    function updateKeeper(k, inp, dt) {
      inp = inp || {};
      // movement
      let mx = inp.mx || 0, mz = inp.mz || 0; const m = hyp(mx, mz); if (m > 1) { mx /= m; mz /= m; }
      const sp = TUNE.keeperSpeed * (k.calling ? 0.8 : 1);
      k.vx += (mx * sp - k.vx) * Math.min(1, dt * 12); k.vz += (mz * sp - k.vz) * Math.min(1, dt * 12);
      const ox = k.x, oz = k.z;
      moveSlide(k, k.vx * dt, k.vz * dt, false, 0.4);
      k.moving = hyp(k.x - ox, k.z - oz) / dt;
      if (m > 0.2) k.face = Math.atan2(mz, mx);
      if (inp.sel != null && inp.sel !== k.sel) { k.sel = inp.sel; }
      if (inp.swap) {
        const counts = [0, 0, 0, 0]; for (const c of S.critters) if (c.owner === k.id && c.state === 'follow') counts[c.sp]++;
        const dir = inp.swap < 0 ? 3 : 1;
        for (let j = 1; j <= 4; j++) { const s = (k.sel + dir * j) % 4; if (counts[s] || j === 4) { k.sel = s; break; } }
        ev('swap', { k });
      }
      k.ret = inp.aim ? { x: inp.aim.x, z: inp.aim.z, ref: inp.aim.ref || null, kind: inp.aim.kind || null } : smartAim(k);
      k.throwCd -= dt;
      if (inp.throw) throwOne(k);
      if (inp.rush) rush(k);
      // whistle: grows while held, recalls own crew and wakes wild herdlings
      if (inp.call) {
        if (!k.calling) ev('whistle', { k });
        k.calling = true; k.whistle = Math.min(TUNE.whistleMax, k.whistle + dt * 16);
        let crew = crewSize(k);
        for (const c of S.critters) {
          const d = hyp(c.x - k.x, c.z - k.z); if (d > k.whistle) continue;
          if (c.owner === k.id && c.state !== 'follow' && c.state !== 'air' && c.state !== 'ko' && c.state !== 'swim') { setState(c, 'follow'); }
          else if (c.state === 'wild' && crew < TUNE.crewMax) { c.owner = k.id; c.team = k.team; setState(c, 'follow'); crew++; k.stats.recruits++; ev('wake', { c, k }); }
        }
      } else { k.calling = false; k.whistle = Math.max(0, k.whistle - dt * 30); }
      // a fresh distance field towards this keeper, so returning herdlings can find the way
      k.fieldT -= dt;
      if (k.fieldT <= 0) { k.field = field([[Math.floor(k.x), Math.floor(k.z)]], false); k.fieldT = 0.45; }
    }

    /* ---------- herdlings ---------- */
    function updateCritter(c, dt, fol) {
      const sp = SP(c);
      c.hop += dt * (c.moving > 0.5 ? 9 + c.moving : 2.4);
      switch (c.state) {
        case 'wild': c.moving = 0; return;
        case 'ko':
          c.ko -= dt; c.y += dt * 1.2;
          if (c.ko <= 0) { const n = S.teams[c.team].nest, a = rnd.f(0, TAU), p = nearestFree(n.x + Math.cos(a) * 2.8, n.z + Math.sin(a) * 2.8, false); c.x = p.x; c.z = p.z; c.y = 0; setState(c, 'return'); ev('respawn', { c }); }
          return;
        case 'air': {
          const A = c.air; A.t += dt; const p = Math.min(1, A.t / A.dur);
          const nx = A.x0 + (A.x1 - A.x0) * p, nz = A.z0 + (A.z1 - A.z0) * p;
          const j = cellAt(nx, nz) === SOLID || cellAt(nx, nz) === GATE ? wall[cid(Math.floor(nx), Math.floor(nz))] : 0;
          if (j && !sp.vault && p > 0.05) { // hit a hedge or rock wall: drop back
            const q = nearestFree(c.x, c.z, true); c.x = q.x; c.z = q.z; c.y = 0; setState(c, 'idle'); ev('thud', { c, x: c.x, z: c.z });
            if (cellAt(c.x, c.z) === WATER && !sp.swim) setState(c, 'swim');
            return;
          }
          c.x = nx; c.z = nz; c.y = 4 * A.h * p * (1 - p);
          if (p >= 1) land(c);
          return;
        }
        case 'swim': {
          if (sp.swim || walk(c.x, c.z, false)) { setState(c, 'idle'); return; }
          if (!c.shore || c.st === 0) c.shore = nearShore(c);
          c.st += dt;
          const dx = c.shore.x - c.x, dz = c.shore.z - c.z, d = hyp(dx, dz);
          if (d < 0.2) { setState(c, 'idle'); return; }
          c.x += (dx / d) * Math.min(d, 2.4 * dt); c.z += (dz / d) * Math.min(d, 2.4 * dt); c.face = Math.atan2(dz, dx); c.moving = 2.4;
          return;
        }
        case 'follow': {
          const k = S.keepers[c.owner], list = fol[c.owner], i = list.indexOf(c), n = list.length;
          const fx = Math.cos(k.face), fz = Math.sin(k.face), back = 1.5 + Math.sqrt(n) * 0.16;
          const a = i * 2.39996, r = 0.58 * Math.sqrt(i + 0.6);
          const tx = k.x - fx * back + Math.cos(a) * r, tz = k.z - fz * back + Math.sin(a) * r;
          const d = hyp(tx - c.x, tz - c.z), speed = sp.speed * (d > 4 ? 1.35 : 1) * (sp.speed < 5 && d > 2 ? 1.3 : 1);
          c.st += dt;
          if (d > 0.4 && !los(c.x, c.z, tx, tz, sp.swim) && k.field) {
            const nxt = descend(k.field, c.x, c.z, false);
            if (nxt) { steer(c, nxt.x, nxt.z, speed, dt, 0.05); return; }
          }
          steer(c, tx, tz, speed, dt, 0.1);
          if (d < 0.6) c.face = k.face + Math.sin(c.hop * 0.3) * 0.2;
          return;
        }
        case 'return': {
          const k = S.keepers[c.owner]; c.st += dt;
          const d = hyp(k.x - c.x, k.z - c.z);
          if (d < 4.5 && los(c.x, c.z, k.x, k.z, false)) { setState(c, 'follow'); return; }
          const nxt = k.field && descend(k.field, c.x, c.z, false);
          if (!nxt || c.st > 40) { setState(c, 'idle'); return; }
          steer(c, nxt.x, nxt.z, sp.speed, dt, 0.05);
          return;
        }
        case 'idle':
          c.moving = 0; c.think -= dt;
          if (c.think <= 0) { c.think = 0.45 + rnd.f(0, 0.2); seek(c, 3.6); }
          return;
        case 'rush':
          c.st += dt;
          if (steer(c, c.tx, c.tz, sp.speed * 1.15, dt, 0.5) || c.st > 6 || (c.stuck || 0) > 0.8) { setState(c, 'idle'); if (!seek(c, 5)) c.think = 0.3; }
          return;
        case 'goto': {
          if (!validTarget(c.ref, c.kind)) { setState(c, 'idle'); return; }
          const p = targetPos(c.ref, c.kind), ref = c.ref, kind = c.kind;
          const reach = kind === 'item' ? ref.r + 0.55 : kind === 'beast' ? ref.r + 0.6 : kind === 'crate' ? 1.05 : kind === 'bramble' ? 1.4 : 0.9;
          c.st += dt;
          if (hyp(p.x - c.x, p.z - c.z) <= reach) { attach(c, ref, kind); return; }
          steer(c, p.x, p.z, sp.speed, dt, 0.05);
          if (c.st > 7 || (c.stuck || 0) > 1.5) setState(c, 'idle');
          return;
        }
        case 'carry': {
          const it = c.ref; if (!it || it.gone) { setState(c, 'idle'); return; }
          const a = (c.slot / it.maxC) * TAU + 0.4, rr = it.r + 0.32;
          c.x = it.x + Math.cos(a) * rr; c.z = it.z + Math.sin(a) * rr;
          c.face = it.moving ? Math.atan2(it.dz || 0, it.dx || 1) : a + Math.PI; c.moving = it.moving ? 3 : 0;
          return;
        }
        case 'attack': {
          const b = c.ref; if (!b || !b.alive) { setState(c, 'idle'); c.think = 0.2; return; }
          const a = b.face + c.ang, rr = b.r * 0.82;
          c.x = b.x + Math.cos(a) * rr; c.z = b.z + Math.sin(a) * rr; c.y = 0.35 + c.ang2 * 0.5; c.face = a + Math.PI;
          b.hp -= sp.dps * dt; b.hurt = 0.15;
          return;
        }
        case 'smash': case 'chew': case 'pull': {
          const ref = c.ref; if (!validTarget(ref, c.kind)) { setState(c, 'idle'); c.y = 0; c.think = 0.15; return; }
          const cx = c.state === 'chew' ? ref.ox : c.state === 'pull' ? ref.lever.x : ref.x, cz = c.state === 'chew' ? ref.oz : c.state === 'pull' ? ref.lever.z : ref.z;
          const rr = c.state === 'chew' ? 0.9 : c.state === 'pull' ? 0.55 : 0.85;
          const tx = cx + Math.cos(c.ang) * rr, tz = cz + Math.sin(c.ang) * rr;
          if (hyp(tx - c.x, tz - c.z) > 0.08) steer(c, tx, tz, sp.speed * 0.6, dt, 0.05);
          c.face = Math.atan2(cz - c.z, cx - c.x); c.moving = 0; c.hop += dt * 10;
          if (c.state === 'smash') { ref.hp -= (sp.dps * 0.7 + 1) * dt; ref.hit = 0.12; if (ref.hp <= 0) breakCrate(ref); }
          else if (c.state === 'chew') { ref.hp -= sp.chew * dt; ref.hit = 0.12; if (ref.hp <= 0) clearBramble(ref); }
          else { ref.lever.t += dt * (sp.vault ? 1.3 : 1); ref.hit = 0.12; if (ref.lever.t >= ref.lever.need) openPen(ref); }
          return;
        }
      }
    }
    function land(c) {
      const sp = SP(c), A = c.air; c.y = 0;
      const cl = cellAt(c.x, c.z);
      if (cl !== LAND && cl !== WATER) { const q = nearestFree(c.x, c.z, sp.swim); c.x = q.x; c.z = q.z; }
      setState(c, 'idle');
      if (cellAt(c.x, c.z) === WATER && !sp.swim) { setState(c, 'swim'); ev('splash', { c, x: c.x, z: c.z }); return; }
      ev('land', { c, x: c.x, z: c.z });
      // landed on a beast: latch on
      for (const b of S.beasts) if (b.alive && hyp(b.x - c.x, b.z - c.z) < b.r + 0.6) { b.hp -= 2; attach(c, b, 'beast'); return; }
      // versus: bonk rival herdlings
      if (!S.coop) {
        let n = sp.bonk;
        for (const o of S.critters) {
          if (n <= 0) break;
          if (o.team === c.team || o.team < 0 || o.state === 'ko' || o.state === 'air' || o.state === 'wild') continue;
          if (hyp(o.x - c.x, o.z - c.z) < 1.0) { knockOut(o, A.by); n--; ev('bonk', { c, o, x: o.x, z: o.z }); }
        }
      }
      if (!seek(c, 2.6, A.ref ? { ref: A.ref, kind: A.kind } : null)) c.think = 0.6;
    }
    function breakCrate(k) {
      k.alive = false; ev('crate', { crate: k, x: k.x, z: k.z });
      k.drops.forEach((d, i) => { const a = (i / k.drops.length) * TAU + 0.3, p = nearestFree(k.x + Math.cos(a) * 0.9, k.z + Math.sin(a) * 0.9, false); const it = addItem(d, p.x, p.z); it.pop = 1; });
    }
    function clearBramble(b) {
      b.alive = false; for (const [x, z] of b.cells) cells[cid(x, z)] = LAND;
      ev('bramble', { b, x: b.x, z: b.z }); refreshFlows();
    }
    function openPen(p) {
      p.open = true; for (const [x, z] of p.gate) { cells[cid(x, z)] = LAND; wall[cid(x, z)] = 0; }
      ev('gate', { pen: p, x: p.gx, z: p.gz }); refreshFlows();
    }

    /* ---------- loot ---------- */
    function updateItem(it, dt) {
      if (it.gone) return;
      it.pop = Math.max(0, (it.pop || 0) - dt * 2);
      it.shake = Math.max(0, it.shake - dt);
      const str = [0, 0, 0, 0], swimOK = [true, true, true, true];
      for (const c of it.carriers) { str[c.team] += SPECIES[c.sp].carry; if (!SPECIES[c.sp].swim) swimOK[c.team] = false; }
      let T = -1, s1 = 0, s2 = 0;
      for (let t = 0; t < 4; t++) { if (str[t] > s1) { s2 = s1; s1 = str[t]; T = t; } else if (str[t] > s2) s2 = str[t]; }
      it.str = str; it.lift = s1 >= it.w;
      it.moving = false; it.hint = null;
      if (T < 0 || s1 < it.w) { it.y += (0 - it.y) * Math.min(1, dt * 8); it.team = T; return; }
      it.team = T;
      it.y += (0.35 - it.y) * Math.min(1, dt * 8);
      if (s1 === s2) { it.shake = 0.2; it.hint = 'tug'; return; }
      const fl = S.flows[T], water = swimOK[T], D = water ? fl.swim : fl.land;
      const here = fieldAt(D, it.x, it.z);
      if (here === Infinity) {
        it.shake = 0.15;
        if (!water && fieldAt(fl.swim, it.x, it.z) < Infinity) it.hint = 'floatie';
        else it.hint = it.inPen != null && !S.pens[it.inPen].open ? 'lever' : 'blocked';
        return;
      }
      const nest = S.teams[T].nest;
      let tx, tz;
      if (hyp(nest.x - it.x, nest.z - it.z) < 7 && los(it.x, it.z, nest.x, nest.z, water)) { tx = nest.x; tz = nest.z; }
      else { const n = descend(D, it.x, it.z, water); if (!n) return; tx = n.x; tz = n.z; }
      let slow = 99; for (const c of it.carriers) if (c.team === T) slow = Math.min(slow, SPECIES[c.sp].speed);
      const speed = TUNE.carryBase * (slow / 5.5) * (1 + 0.6 * clamp((s1 - it.w) / it.w, 0, 1)) * (s2 ? clamp((s1 - s2) / s1 + 0.25, 0.25, 1) : 1);
      const dx = tx - it.x, dz = tz - it.z, d = hyp(dx, dz) || 1, v = Math.min(d, speed * dt);
      it.x += (dx / d) * v; it.z += (dz / d) * v; it.dx = dx; it.dz = dz; it.moving = true;
      if (s2) it.hint = 'tug';
      if (hyp(nest.x - it.x, nest.z - it.z) < nest.r) deliver(it, T);
    }
    function deliver(it, T) {
      const team = S.teams[T]; it.gone = true;
      team.score += it.v; team.delivered++; team.hatch += it.v;
      const share = new Map();
      for (const c of it.carriers) if (c.team === T) share.set(c.owner, (share.get(c.owner) || 0) + SPECIES[c.sp].carry);
      let tot = 0; for (const v of share.values()) tot += v;
      let top = -1, tv = -1; for (const [o, v] of share) { S.keepers[o].stats.points += (it.v * v) / tot; if (v > tv) { tv = v; top = o; } }
      ev('deliver', { item: it, team: T, v: it.v, x: it.x, z: it.z });
      for (const c of it.carriers.slice()) { setState(c, c.team === T ? 'return' : 'idle'); }
      it.carriers.length = 0;
      // new herdlings hatch at the nest for the keeper who did most of the carrying
      while (team.hatch >= TUNE.hatchCost && top >= 0) {
        team.hatch -= TUNE.hatchCost;
        const k = S.keepers[top]; if (crewSize(k) >= TUNE.crewMax) break;
        const a = rnd.f(0, TAU), p = nearestFree(team.nest.x + Math.cos(a) * 2.6, team.nest.z + Math.sin(a) * 2.6, false);
        const c = addCritter(k.sel, k.id, p.x, p.z, 'return'); c.y = 0; ev('hatch', { c, x: p.x, z: p.z });
      }
      if (S.coop && team.score >= S.goal) finish();
    }

    /* ---------- beasts ---------- */
    function updateBeast(b, dt) {
      if (!b.alive) { b.respawn -= dt; if (b.respawn <= 0) { spawnBeast(b); ev('beastSpawn', { b }); } return; }
      b.hurt = Math.max(0, b.hurt - dt); b.biteCd -= dt; b.shakeCd -= dt; b.st += dt;
      if (b.hp <= 0) { killBeast(b); return; }
      const near = (r) => { let best = null, bd = r; for (const c of S.critters) { if (c.owner < 0 || c.state === 'ko' || c.state === 'air' || (c.state === 'attack' && c.ref === b)) continue; const d = hyp(c.x - b.x, c.z - b.z); if (d < bd) { bd = d; best = c; } } return best; };
      let speed = 2;
      if (b.state === 'wander') {
        if (b.st > 4 || hyp(b.tx - b.x, b.tz - b.z) < 0.6) { const p = nearestFree(clamp(b.x + rnd.f(-9, 9), 4, W - 4), clamp(b.z + rnd.f(-9, 9), 4, H - 4), false); b.tx = p.x; b.tz = p.z; b.st = 0; }
        const t = near(6.5); if (t) { b.state = 'charge'; b.st = 0; b.prey = t; ev('roar', { b }); }
      } else if (b.state === 'charge') {
        speed = 3.6; const t = b.prey;
        if (!t || t.state === 'ko' || b.st > 3) { b.state = 'rest'; b.st = 0; }
        else { b.tx = t.x; b.tz = t.z; }
        if (b.biteCd <= 0) {
          let n = 2, any = false;
          for (const c of S.critters) {
            if (n <= 0) break; if (c.owner < 0 || c.state === 'ko' || c.state === 'air' || (c.state === 'attack' && c.ref === b)) continue;
            const dx = c.x - b.x, dz = c.z - b.z, d = hyp(dx, dz); if (d > b.r + 0.7) continue;
            knockOut(c, null); n--; any = true;
          }
          if (any) { b.biteCd = 1.6; ev('bite', { b, x: b.x + Math.cos(b.face) * b.r, z: b.z + Math.sin(b.face) * b.r }); }
        }
      } else if (b.state === 'rest') { speed = 0.6; if (b.st > 1.6) { b.state = 'wander'; b.st = 0; } }
      // shrug off herdlings now and then
      if (b.shakeCd <= 0) {
        b.shakeCd = 4.2; let any = false;
        for (const c of S.critters) if (c.state === 'attack' && c.ref === b && rnd.chance(0.4)) {
          const a = rnd.f(0, TAU), q = nearestFree(b.x + Math.cos(a) * 2.6, b.z + Math.sin(a) * 2.6, SPECIES[c.sp].swim);
          setState(c, 'air'); c.air = { x0: c.x, z0: c.z, x1: q.x, z1: q.z, t: 0, dur: 0.5, h: 1.4, ref: null, kind: null, by: null }; any = true;
        }
        if (any) ev('shake', { b });
      }
      // keepers get shoved, not hurt
      for (const k of S.keepers) { const dx = k.x - b.x, dz = k.z - b.z, d = hyp(dx, dz); if (d < b.r + 0.5 && d > 0.01) moveSlide(k, (dx / d) * 0.12, (dz / d) * 0.12, false, 0.4); }
      const dx = b.tx - b.x, dz = b.tz - b.z, d = hyp(dx, dz);
      if (d > 0.2) {
        const want = Math.atan2(dz, dx); let da = want - b.face; da = Math.atan2(Math.sin(da), Math.cos(da));
        b.face += clamp(da, -dt * 4, dt * 4);
        const v = speed * dt * Math.max(0, Math.cos(da));
        const ox = b.x, oz = b.z; moveSlide(b, Math.cos(b.face) * v, Math.sin(b.face) * v, false, 0.9);
        b.moving = hyp(b.x - ox, b.z - oz) / dt;
        if (b.moving < speed * 0.2 && b.state === 'wander') b.st += dt * 3;
      } else b.moving = 0;
    }
    function killBeast(b) {
      b.alive = false; b.respawn = TUNE.beastRespawn;
      for (const c of S.critters) if (c.state === 'attack' && c.ref === b) { c.y = 0; setState(c, 'idle'); c.think = 0.2; }
      const p0 = nearestFree(b.x, b.z, false); addItem('shell', p0.x, p0.z).pop = 1;
      for (let i = 0; i < 2; i++) { const a = i * Math.PI + 0.7, p = nearestFree(b.x + Math.cos(a) * 1.4, b.z + Math.sin(a) * 1.4, false); addItem('berry', p.x, p.z).pop = 1; }
      ev('beastDie', { b, x: b.x, z: b.z });
    }

    /* ---------- crowd separation ---------- */
    const grid = new Map();
    const SEP = { follow: 1, idle: 1, goto: 1, return: 1, rush: 1, wild: 1, swim: 1, smash: 0.5, chew: 0.5, pull: 0.5 };
    function separate() {
      grid.clear();
      for (const c of S.critters) { if (!SEP[c.state]) continue; const key = (Math.floor(c.x) << 16) | Math.floor(c.z); let a = grid.get(key); if (!a) grid.set(key, (a = [])); a.push(c); }
      for (const c of S.critters) {
        if (!SEP[c.state] || c.state === 'wild') continue;
        const r1 = SPECIES[c.sp].size * 1.25, cx = Math.floor(c.x), cz = Math.floor(c.z);
        let px = 0, pz = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const a = grid.get(((cx + dx) << 16) | (cz + dz)); if (!a) continue;
          for (const o of a) { if (o === c) continue; const ex = c.x - o.x, ez = c.z - o.z, d = hyp(ex, ez), min = r1 + SPECIES[o.sp].size * 1.25; if (d < min && d > 1e-4) { const k = (min - d) / d * 0.5; px += ex * k; pz += ez * k; } else if (d <= 1e-4) { px += (c.id % 7 - 3) * 0.01; pz += (c.id % 5 - 2) * 0.01; } }
        }
        for (const k of S.keepers) { const ex = c.x - k.x, ez = c.z - k.z, d = hyp(ex, ez); if (d < 0.75 && d > 1e-4) { px += (ex / d) * (0.75 - d) * 0.6; pz += (ez / d) * (0.75 - d) * 0.6; } }
        if (px || pz) moveSlide(c, clamp(px, -0.2, 0.2) * SEP[c.state], clamp(pz, -0.2, 0.2) * SEP[c.state], SPECIES[c.sp].swim, 0.12);
      }
    }

    /* ---------- round flow ---------- */
    function finish() {
      if (S.phase === 'over') return;
      S.phase = 'over';
      const best = Math.max(...S.teams.map((t) => t.score));
      if (S.coop) { const left = S.limit - S.t, win = S.teams[0].score >= S.goal; S.result = { win, stars: win ? (left > 110 ? 3 : left > 40 ? 2 : 1) : 0, timeLeft: Math.max(0, left) }; }
      else S.result = { winners: S.teams.filter((t) => t.score === best).map((t) => t.id) };
      ev('end', { result: S.result });
    }
    S.step = function (dt, inputs) {
      S.events.length = 0;
      if (S.phase === 'ready') { const before = Math.ceil(S.readyT); S.readyT -= dt; if (Math.ceil(S.readyT) !== before) ev('count', { n: Math.ceil(S.readyT) }); if (S.readyT <= 0) { S.phase = 'play'; ev('go'); } return; }
      if (S.phase !== 'play') return;
      S.t += dt;
      S.keepers.forEach((k, i) => updateKeeper(k, inputs[i], dt));
      const fol = S.keepers.map(() => []);
      for (const c of S.critters) if (c.state === 'follow') fol[c.owner].push(c);
      for (const c of S.critters) updateCritter(c, dt, fol);
      for (const it of S.items) updateItem(it, dt);
      for (const b of S.beasts) updateBeast(b, dt);
      for (const k of S.crates) k.hit = Math.max(0, (k.hit || 0) - dt);
      for (const b of S.brambles) b.hit = Math.max(0, (b.hit || 0) - dt);
      for (const p of S.pens) p.hit = Math.max(0, (p.hit || 0) - dt);
      separate();
      const left = S.limit - S.t;
      if (left <= 10 && Math.ceil(left) !== Math.ceil(left + dt)) ev('tick', { n: Math.ceil(left) });
      if (left <= 0) finish();
    };
    S.crewSize = crewSize;
    S.counts = (k) => { const f = [0, 0, 0, 0], all = [0, 0, 0, 0]; for (const c of S.critters) if (c.owner === k.id) { all[c.sp]++; if (c.state === 'follow') f[c.sp]++; } return { f, all }; };
    return S;
  };
})();
