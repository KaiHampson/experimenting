/* Herdlings — CPU keepers. A bot produces the same input object a human would ({mx, mz, throw, call, swap,
   rush}) plus an aim point and species choice, so the simulation treats bots and people identically. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});
  const hyp = Math.hypot;

  HG.createBot = function (S, k, opts = {}) {
    const SPECIES = HG.SPECIES, rnd = LAB.rng(1000 + k.id * 77 + (opts.seed || 0));
    const B = { task: null, decideT: rnd.f(0, 0.5), thrown: 0, throwT: 0, callT: 0, nav: null, navKey: '', stuckT: 0, lx: k.x, lz: k.z, wanderT: 0, wx: 0, wz: 0 };
    const slow = opts.level === 'easy' ? 1.8 : 1;

    function standCell(px, pz, R) { // a cell this keeper can walk to, within throwing range of (px, pz)
      if (!k.field) return null;
      let best = null, bs = Infinity;
      const r = Math.ceil(R);
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const cx = Math.floor(px) + dx, cz = Math.floor(pz) + dz;
        if (cx < 0 || cz < 0 || cx >= S.W || cz >= S.H) continue;
        const f = k.field[cz * S.W + cx]; if (f === Infinity) continue;
        const d = hyp(cx + 0.5 - px, cz + 0.5 - pz); if (d > R || d < 1.4) continue;
        const s = d * 0.6 + f * 0.12; if (s < bs) { bs = s; best = [cx, cz]; }
      }
      return best;
    }
    function goTo(cell, inp) {
      const key = cell[0] + ',' + cell[1];
      if (key !== B.navKey && (!B.nav || B.navAge > 0.6)) { B.navKey = key; B.nav = S.field([cell], false); B.navAge = 0; }
      const n = S.descend(B.nav, k.x, k.z, false);
      if (!n || n.d === 0) { const dx = cell[0] + 0.5 - k.x, dz = cell[1] + 0.5 - k.z, d = hyp(dx, dz); if (d > 0.3) { inp.mx = dx / d; inp.mz = dz / d; } return d < 0.8; }
      const dx = n.x - k.x, dz = n.z - k.z, d = hyp(dx, dz) || 1; inp.mx = dx / d; inp.mz = dz / d;
      return false;
    }
    function pickTask() {
      const { f, all } = S.counts(k), F = f[0] + f[1] + f[2] + f[3];
      let strength = 0; for (let s = 0; s < 4; s++) strength += f[s] * SPECIES[s].carry;
      const crew = all[0] + all[1] + all[2] + all[3];
      const cand = [];
      const dist = (x, z) => hyp(x - k.x, z - k.z);
      // regroup with idle crew, or wake wild herdlings
      let nearIdle = null, ni = Infinity, nearWild = null, nw = Infinity;
      for (const c of S.critters) {
        if (c.owner === k.id && c.state === 'idle') { const d = dist(c.x, c.z); if (d < ni) { ni = d; nearIdle = c; } }
        else if (c.state === 'wild' && crew < HG.TUNE.crewMax) { const d = dist(c.x, c.z); if (d < nw) { nw = d; nearWild = c; } }
      }
      if (nearIdle) cand.push({ kind: 'gather', x: nearIdle.x, z: nearIdle.z, score: (F < 4 ? 3 : 0.8) / (2 + ni * 0.12) });
      if (nearWild) cand.push({ kind: 'recruit', x: nearWild.x, z: nearWild.z, score: (F < 5 ? 3.2 : crew < 14 ? 1.4 : 0.5) / (2 + nw * 0.12) });
      if (F > 0) {
        const fl = S.flows[k.team];
        for (const it of S.items) {
          if (it.gone) continue;
          const mine = it.str ? it.str[k.team] : 0, need = it.w - mine; if (need <= 0) continue;
          const land = S.fieldAt(fl.land, it.x, it.z), swim = S.fieldAt(fl.swim, it.x, it.z);
          let sp = -1, avail = strength;
          if (land === Infinity) { if (swim === Infinity) continue; sp = 3; avail = f[3]; if (!avail) continue; }
          else if (it.w >= 6 && f[2]) sp = 2;
          const rival = it.str && it.str.some((s, t) => t !== k.team && s > 0);
          let sc = it.v / (5 + dist(it.x, it.z) * 0.45 + Math.min(land, swim) * 0.12);
          if (avail < need) sc *= 0.25;
          if (rival && S.coop) sc *= 0.3;
          cand.push({ kind: 'item', ref: it, x: it.x, z: it.z, sp, need, score: sc });
        }
        for (const b of S.brambles) if (b.alive && f[0] >= 2) cand.push({ kind: 'bramble', ref: b, x: b.ox, z: b.oz, sp: 0, need: Math.min(f[0], 4), score: 6 / (5 + dist(b.ox, b.oz) * 0.45) });
        for (const p of S.pens) if (!p.open && f[1] >= 1) cand.push({ kind: 'lever', ref: p, x: p.lever.x, z: p.lever.z, sp: 1, need: Math.min(f[1], 2), score: 8 / (5 + dist(p.lever.x, p.lever.z) * 0.45) });
        for (const c of S.crates) if (c.alive) cand.push({ kind: 'crate', ref: c, x: c.x, z: c.z, sp: f[0] ? 0 : -1, need: 3, score: 4 / (5 + dist(c.x, c.z) * 0.45) });
        for (const b of S.beasts) if (b.alive && f[0] * 1.5 + F * 0.4 >= 5 && dist(b.x, b.z) < 16) cand.push({ kind: 'beast', ref: b, x: b.x, z: b.z, sp: f[0] ? 0 : -1, need: Math.min(F, 6), score: 6 / (5 + dist(b.x, b.z) * 0.45) });
      }
      cand.sort((a, b) => b.score - a.score);
      return cand[0] || null;
    }
    function valid(t) {
      if (!t) return false;
      if (t.kind === 'item') return !t.ref.gone && (t.ref.str ? t.ref.str[k.team] : 0) < t.ref.w;
      if (t.kind === 'lever') return !t.ref.open;
      if (t.kind === 'gather' || t.kind === 'recruit') return true;
      return t.ref.alive;
    }

    const think = function (dt) {
      const inp = { mx: 0, mz: 0 };
      if (S.phase !== 'play') return inp;
      B.decideT -= dt; B.throwT -= dt; B.callT -= dt; B.navAge = (B.navAge || 0) + dt;
      if (B.decideT <= 0 || !valid(B.task)) { const t = pickTask(); if (!B.task || !t || t.kind !== B.task.kind || t.ref !== B.task.ref || t.kind === 'gather' || t.kind === 'recruit') { B.task = t; B.thrown = 0; B.navKey = ''; B.nav = null; } B.decideT = 0.6 * slow; }
      // stuck? wander a moment
      B.stuckT = hyp(k.x - B.lx, k.z - B.lz) < 0.02 && B.moveWanted ? B.stuckT + dt : 0; B.lx = k.x; B.lz = k.z;
      if (B.stuckT > 1.2) { B.wanderT = 0.8; B.stuckT = 0; const a = rnd.f(0, Math.PI * 2); B.wx = Math.cos(a); B.wz = Math.sin(a); B.navKey = ''; }
      if (B.wanderT > 0) { B.wanderT -= dt; inp.mx = B.wx; inp.mz = B.wz; B.moveWanted = true; return inp; }
      const t = B.task; B.moveWanted = false;
      if (!t) return inp;
      if (t.kind === 'gather' || t.kind === 'recruit') {
        const d = hyp(t.x - k.x, t.z - k.z);
        if (d > 4.5) { const cell = standCell(t.x, t.z, 4) || [Math.floor(t.x), Math.floor(t.z)]; goTo(cell, inp); B.moveWanted = true; }
        else { inp.call = true; B.callT = 0.3; B.decideT = Math.min(B.decideT, 0.35); }
        if (B.callT > 0) inp.call = true;
        return inp;
      }
      const { f } = S.counts(k);
      let sp = t.sp >= 0 && f[t.sp] ? t.sp : -1;
      if (sp < 0) { if (t.kind === 'lever' || (t.kind === 'item' && t.sp === 3)) { B.task = null; return inp; } for (let s = 0; s < 4; s++) if (f[s] && (sp < 0 || SPECIES[s].carry > SPECIES[sp].carry)) sp = s; }
      if (sp < 0) { B.task = null; return inp; }
      const R = SPECIES[sp].range - 1.2, d = hyp(t.x - k.x, t.z - k.z);
      const clear = S.los(k.x, k.z, t.x, t.z, true, 1.2) || SPECIES[sp].vault;
      if (d > R || !clear) {
        const cell = standCell(t.x, t.z, R);
        if (!cell) { B.task = null; return inp; }
        goTo(cell, inp); B.moveWanted = true;
        return inp;
      }
      // in range: face it, pick the species and throw
      inp.mx = (t.x - k.x) / d * 0.05; inp.mz = (t.z - k.z) / d * 0.05;
      inp.sel = sp; inp.aim = { x: t.x, z: t.z, ref: t.ref, kind: t.kind };
      if (B.throwT <= 0 && k.sel === sp) {
        inp.throw = true; B.throwT = (0.26 + rnd.f(0, 0.12)) * slow;
        B.thrown += SPECIES[sp].carry;
        if (B.thrown >= (t.need || 1) + (t.kind === 'item' ? 0 : 1)) { B.task = null; B.decideT = 0.5 * slow; }
      }
      return inp;
    };
    if (opts.level !== 'easy') return think;
    // easy CPUs walk a bit slower and stop to dawdle every few seconds
    let nap = rnd.f(2, 5);
    return function easyThink(dt) {
      nap -= dt;
      if (nap < 0) { if (nap < -0.8) nap = rnd.f(3, 6); return { mx: 0, mz: 0 }; }
      const r = think(dt); r.mx *= 0.8; r.mz *= 0.8; return r;
    };
  };
})();
