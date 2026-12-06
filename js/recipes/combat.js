/* Projectiles, weapons and explosions. */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng, ease } = LAB;

  /* ======================= PROJECTILE (points right) ======================= */
  const PTYPES = ['bullet', 'laser', 'plasma', 'rocket', 'arrow', 'bomb', 'shuriken', 'fireball', 'pie', 'balloon'];
  LAB.def({
    id: 'projectile', cat: 'combat', name: 'Projectile', box: [44, 36], px: 1, lw: 1.5, states: ['idle', 'destroyed'], stateNames: { idle: 'fly', destroyed: 'impact' }, dur: { idle: 0.8, destroyed: 0.7 },
    fx: (P) => (P.type === 'pie' || P.type === 'balloon' ? 'poof' : 'explode'),
    blurb: 'Bullets, laser bolts, plasma, rockets, arrows, bombs, shuriken, fireballs — plus party throwables (pie, water balloon).',
    showcase: { k: 'type', v: PTYPES, label: 'Ten projectile types' },
    params: [{ k: 'type', t: 'enum', o: PTYPES }, { k: 'color', t: 'color' }, { k: 'size', t: 'num', min: 0.85, max: 1.15, step: 0.05, d: 1 }],
    build(P, A, d) {
      const t = A.t, T = A.T, c = PAL[P.color], no = { ol: false, sh: false };
      d.pal = { c, c2: col.shift(c, -0.15), c3: col.mix(c, '#ffffff', 0.55), brass: PAL.gold, copper: PAL.bronze, metal: PAL.steel, metal2: col.shift(PAL.steel, -0.2), wood: PAL.bark, dark: '#2d2838', cream: PAL.cream, tin: PAL.silver, smoke: '#d8d3e0', water: PAL.sky };
      d.save(); d.scale(P.size);
      const ty = P.type, fl = 1 + Math.sin(t * 50) * 0.12;
      if (ty === 'bullet') { for (let k = 0; k < 3; k++) d.line([[-20 + k * 2, -3 + k * 3], [-8 + k * 2, -3 + k * 3]], 1, 'c3', { ol: false, a: 0.8 }); d.fill(G.rrect(-8, -3.5, 12, 7, 2), 'brass'); d.fill([[4, -3.5]].concat(G.arc(4, 0, 7, 3.5, -Math.PI / 2, Math.PI / 2, 8), [[4, 3.5]]), 'copper'); }
      else if (ty === 'laser') { d.fill(G.capsule(-16, 0, 14, 0, 2 * fl, 4 * fl), 'c', { gl: true }); d.fill(G.capsule(-12, 0, 13, 0, 1, 2), '#ffffff', { gl: true }); }
      else if (ty === 'plasma') { for (let i = 0; i < 3; i++) { const a = t * 9 + (i * TAU) / 3; d.circ(-4 + Math.cos(a) * 11, Math.sin(a) * 11, 1.8, 'c3', { gl: true }); } d.fill(G.ribbon([[-18, 0], [-8, 0]], 1, 7, false), 'c', { gl: true, a: 0.6 }); d.circ(0, 0, 8 * fl, 'c', { gl: true }); d.circ(0, 0, 4.5, '#ffffff', { gl: true }); }
      else if (ty === 'rocket') { for (let k = 0; k < 3; k++) { const q = (T + k / 3) % 1; d.circ(-14 - q * 12, Math.sin(q * 9) * 2, 2 + q * 4, 'smoke', { sh: false }); } d.save(); d.rotate(Math.PI / 2); LAB.flame(d, 0, 12, 6, 9, t); d.restore(); for (const s of [-1, 1]) d.fill([[-12, 0], [-8, s * 3], [-14, s * 8], [-14, 0]], 'c2'); d.fill(G.rrect(-12, -4, 20, 8, 3), 'metal'); d.fill([[7, -4]].concat(G.arc(7, 0, 9, 4, -Math.PI / 2, Math.PI / 2, 8), [[7, 4]]), 'c'); d.circ(0, 0, 1.8, 'dark', no); }
      else if (ty === 'arrow') { d.line([[-18, 0], [12, 0]], 1.8, 'wood'); d.fill([[10, -4], [19, 0], [10, 4], [12, 0]], 'metal'); for (const s of [-1, 1]) d.fill([[-19, 0], [-14, 0], [-10, s * 5], [-16, s * 5]], 'c'); }
      else if (ty === 'bomb') { d.save(); d.rotate(T * TAU); d.circ(0, 0, 10, 'dark'); d.ell(-4, -4, 3, 2, '#fff', { hl: true }, -0.6); d.rect(-3, -13, 6, 4, 'metal2', {}, 1); d.line(G.quad([0, -13], [2, -18], [6, -17]), 1.3, PAL.tan, { ol: false }); const f = Math.floor(t * 20) % 2; d.fill(G.star(6, -17, f ? 4.5 : 3.2, 1.4, 6), PAL.yellow, { gl: true }); d.restore(); }
      else if (ty === 'shuriken') { d.save(); d.rotate(t * 18); d.fill(G.star(0, 0, 13, 4, 4, 0), 'metal'); d.fill(G.clip(G.star(0, 0, 13, 4, 4, 0), G.halfPlane(-20, 20, 20, -20)), 'metal2', no); d.circ(0, 0, 2.6, 'dark', { sh: false }); d.restore(); for (let k = 1; k < 3; k++) d.line(G.arc(0, 0, 13, 13, Math.PI * 0.6 + k * 0.2, Math.PI * 1.4 - k * 0.2, 8), 1, 'c3', { ol: false, a: 0.7 }); }
      else if (ty === 'fireball') { const tail = (k, cc) => d.fill(G.smooth([[10 * k, 0], [6 * k, -8 * k], [-6 * k, -6 * k * fl], [-22 * k * fl, 0], [-6 * k, 6 * k * fl], [6 * k, 8 * k]], true, 4), cc, { gl: true }); tail(1, 'fire4'); tail(0.75, 'fire3'); tail(0.5, 'fire2'); d.circ(2, 0, 3.5, 'fire1', { gl: true }); }
      else if (ty === 'pie') { d.save(); d.rotate(T * TAU); d.fill([[-12, -1], [12, -1], [9, 7], [-9, 7]], 'tin'); d.fill(G.arc(0, -1, 12, 4, Math.PI, TAU, 10).concat([[12, -1], [-12, -1]]), PAL.tan); d.fill(G.smooth([[-10, -2], [-8, -9], [-3, -7], [0, -12], [4, -8], [9, -10], [10, -2]], true, 3), 'cream'); d.circ(1, -12, 2.4, PAL.red); d.restore(); }
      else { const sq = 1 + Math.sin(t * 20) * 0.08; d.save(); d.scale(sq, 1 / sq); d.fill(G.smooth([[12, 0], [6, -10], [-6, -10], [-11, 0], [-6, 10], [6, 10]], true, 4), 'water'); d.ell(-3, -5, 4, 2.2, '#fff', { hl: true }, -0.4); d.fill([[-11, 0], [-15, -3], [-15, 3]], 'water'); d.restore(); }
      d.restore();
    },
  });

  /* ======================= WEAPON (side view, points right) ======================= */
  LAB.def({
    id: 'weapon', cat: 'combat', name: 'Weapon', box: [84, 56], px: 1.3, lw: 1.8, states: ['idle', 'attack'], dur: { idle: 1.6, attack: 0.6 },
    blurb: 'Procedural blaster, sword, squeaky party hammer and magic wand, each with an attack animation.',
    showcase: { k: 'type', v: ['blaster', 'sword', 'hammer', 'wand'], label: 'Four weapon families' },
    params: [
      { k: 'type', t: 'enum', o: ['blaster', 'sword', 'hammer', 'wand'] },
      { k: 'color', t: 'color' },
      { k: 'accent', t: 'color' },
      { k: 'length', t: 'num', min: 0.8, max: 1.2, step: 0.05, d: 1 },
      { k: 'scope', t: 'bool', p: 0.5 },
    ],
    build(P, A, d) {
      const t = A.t, T = A.T, c = PAL[P.color], ac = PAL[P.accent], L = P.length, st = A.state, no = { ol: false, sh: false };
      d.pal = { body: c, body2: col.shift(c, -0.16), accent: ac, accent2: col.shift(ac, -0.15), metal: PAL.steel, metal2: col.shift(PAL.steel, -0.2), blade: '#e6edf7', blade2: '#b4c0d4', grip: PAL.bark, gold: PAL.gold, glow: ac, dark: PAL.ink, white: '#fffaf0' };
      const atk = st === 'attack';
      if (P.type === 'blaster') {
        const rec = atk ? Math.max(0, 1 - T * 4) * 5 : 0, hover = atk ? 0 : Math.sin((t / 1.6) * TAU) * 1.5;
        d.save(); d.translate(-rec - 6, hover);
        const bl = 22 * L;
        d.rect(10, -9, bl, 6, 'metal', {}, 2); d.rect(10 + bl - 2, -10.5, 5, 9, 'accent2', {}, 1.5);
        d.fill(G.roundPoly([[-22, -12], [14, -12], [16, -4], [6, -2], [2, 2], [-8, 2], [-14, 16], [-22, 16], [-18, 2], [-24, -2]], 2.5), 'body');
        d.line(G.arc(-5, 3, 5, 5, 0, Math.PI, 6), 1.4, 'dark', { ol: false });
        d.rect(-16, -10, 20, 5, 'glow', { gl: true }, 2.5);
        const pulse = 0.5 + 0.5 * Math.sin(t * 6);
        d.rect(-16 + 20 * pulse - 3, -10, 3, 5, '#ffffff', { gl: true }, 1);
        if (P.scope) { d.rect(-10, -19, 18, 6, 'body2', {}, 3); d.circ(8, -16, 3, 'glow', { gl: true }); d.line([[-4, -13], [-4, -12]], 2, 'metal2'); }
        d.fill(G.clip(G.box(-22, -12, 14, -7), [[-22, -12], [14, -12], [16, -4], [-24, -2]]), 'body2', no);
        if (atk && T < 0.3) { const k = 1 - T / 0.3; d.fill(G.star(14 + bl + 6, -6, 10 * k + 2, 4 * k + 1, 6, t * 10), 'fire2', { gl: true }); d.circ(14 + bl + 6, -6, 4 * k, '#fff', { gl: true }); }
        d.restore();
        return;
      }
      // melee: pivot at grip, swing on attack
      const ang = atk ? -1.6 + ease.back(Math.min(1, T / 0.45)) * 2.6 - (T > 0.45 ? (T - 0.45) * 2 : 0) : -0.35 + Math.sin((t / 1.6) * TAU) * 0.08;
      const piv = [-22, 14];
      if (atk && T > 0.15 && T < 0.6) { const q = (T - 0.15) / 0.45, a0 = -1.6, a1 = ang; const arc = G.arc(piv[0], piv[1], 52 * L, 52 * L, a0 - Math.PI / 2 + Math.PI / 2, a1, 12); d.fill(G.ribbon(arc.map(([x, y]) => [x, y]), 1, 8 * (1 - q), false), P.type === 'wand' ? 'glow' : '#ffffff', { gl: true, a: 0.7 }); }
      d.save(); d.translate(piv[0], piv[1]); d.rotate(ang);
      if (P.type === 'sword') {
        const bl = 46 * L;
        d.fill([[10, -4], [10 + bl, -4], [16 + bl, 0], [10 + bl, 4], [10, 4]], 'blade');
        d.fill(G.clip([[10, -4], [10 + bl, -4], [16 + bl, 0], [10 + bl, 4], [10, 4]], G.box(0, 0, 100, 10)), 'blade2', no);
        d.line([[14, 0], [6 + bl, 0]], 1, 'blade2', { ol: false });
        d.fill(G.roundPoly([[8, -11], [12, -11], [12, 11], [8, 11]], 1.5), 'gold');
        d.rect(-6, -2.6, 15, 5.2, 'grip', {}, 1.5);
        for (let x = -4; x < 8; x += 3) d.line([[x, -2.6], [x + 1.5, 2.6]], 0.8, 'dark', { ol: false });
        d.circ(-8, 0, 3.6, 'accent');
      } else if (P.type === 'hammer') {
        const hl = 40 * L;
        d.rect(-6, -2.5, hl, 5, 'grip', {}, 2.5);
        d.save(); d.translate(hl - 2, 0);
        d.fill(G.rrect(-9, -15, 18, 30, 6), 'body');
        d.fill(G.rrect(-9.5, -15, 19, 6, 3), 'accent', {}); d.fill(G.rrect(-9.5, 9, 19, 6, 3), 'accent', {});
        d.ell(-4, -6, 2.5, 4, '#fff', { hl: true });
        d.restore();
        if (atk && T > 0.4 && T < 0.8) { const q = (T - 0.4) / 0.4; for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; d.fill(G.star(hl + 14 + Math.cos(a) * 14 * q, Math.sin(a) * 14 * q, 4 * (1 - q) + 0.5, 1.6 * (1 - q) + 0.2, 4), 'fire2', { gl: true }); } }
      } else {
        const sl = 44 * L;
        d.fill(G.ribbon(G.quad([-8, 0], [sl * 0.5, -3], [sl, 0], 6), 3.4, 4.6, false), 'grip');
        d.line([[sl - 6, -5], [sl + 2, -8]], 1.6, 'gold'); d.line([[sl - 6, 5], [sl + 2, 8]], 1.6, 'gold');
        const k = 1 + Math.sin(t * 5) * 0.08;
        d.circ(sl + 5, 0, 7 * k, 'glow', { gl: true }); d.circ(sl + 3, -2, 2.6, '#ffffff', { gl: true });
        for (let i = 0; i < 3; i++) { const q = ((t * 0.8) + i / 3) % 1, a = i * 2.1 + t; if (q < 0.8) d.fill(G.star(sl + 5 + Math.cos(a) * 14 * q, Math.sin(a) * 14 * q, 3 * (1 - q) + 0.5, 1, 4), 'glow', { gl: true }); }
      }
      d.restore();
    },
  });

  /* ======================= EXPLOSION (animated effect) ======================= */
  const EXPAL = {
    fire: ['#fff7d6', '#ffd23e', '#f88a3a', '#e2373f', '#7d7690'], plasma: ['#f2fbff', '#9fe6ff', '#48b4f2', '#4e6ff0', '#5a6178'],
    toxic: ['#f6ffd8', '#d4f65a', '#a6d94b', '#3fbb6c', '#596079'], magic: ['#fff0ff', '#ffb3e6', '#f566b4', '#8f5cf2', '#5a4a7a'],
    ice: ['#ffffff', '#d9f6ff', '#9fe6ff', '#6fb6e8', '#8e94aa'], cartoon: ['#ffffff', '#ffd23e', '#f88a3a', '#ec4d5c', '#596079'],
  };
  const WORDS = ['POW', 'BAM', 'BOOM', 'ZAP', 'KO', 'WHAM'];
  LAB.def({
    id: 'explosion', cat: 'combat', name: 'Explosion', box: [104, 104], px: 1.6, lw: 2.2, states: ['boom'], stateNames: { boom: 'boom' }, dur: { boom: 0.9 }, frames: { boom: 12 }, pad: 0.12, thumbT: 0.24,
    blurb: 'One-shot effect: fireball puffs, shockwave, sparks, debris, smoke. Six palettes incl. a comic-burst "POW".',
    showcase: { k: 'palette', v: Object.keys(EXPAL), label: 'Palettes (frame 3 of 12)', t: 0.22 },
    params: [
      { k: 'palette', t: 'enum', o: Object.keys(EXPAL) },
      { k: 'puffs', t: 'int', min: 5, max: 12, d: 8 },
      { k: 'ring', t: 'bool', p: 0.7, d: true },
      { k: 'sparks', t: 'bool', p: 0.7, d: true },
      { k: 'debris', t: 'bool', p: 0.5 },
      { k: 'smoke', t: 'bool', p: 0.6, d: true },
      { k: 'size', t: 'num', min: 0.75, max: 1.1, step: 0.05, d: 1 },
    ],
    build(P, A, d) {
      const p = A.T, r = rng(P.seed), C = EXPAL[P.palette], S = 46 * P.size;
      d.pal = { c0: C[0], c1: C[1], c2: C[2], c3: C[3], c4: C[4] };
      const pick = (q) => (q < 0.12 ? 'c0' : q < 0.3 ? 'c1' : q < 0.55 ? 'c2' : q < 0.75 ? 'c3' : 'c4');
      const puffR = (q) => (q < 0.25 ? ease.out(q / 0.25) : 1 - ease.in((q - 0.25) / 0.75));
      if (P.palette === 'cartoon') {
        const k = p < 0.15 ? ease.back(p / 0.15) : p < 0.75 ? 1 + Math.sin(p * 30) * 0.03 : 1 - ease.in((p - 0.75) / 0.25);
        if (k > 0.02) {
          d.save(); d.scale(k); d.rotate(Math.sin(p * 8) * 0.05);
          const spikes = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, rr = i % 2 ? S * 0.62 : S * r.f(0.9, 1.05); spikes.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.85]); }
          d.fill(spikes, 'c3'); d.fill(G.sc(spikes, 0.72, 0.72), 'c1', { ol: false });
          d.text(r.pick(WORDS), 0, 0, S * 0.38, S * 0.09, '#ffffff', {});
          d.restore();
        }
        return;
      }
      if (P.smoke) for (let i = 0; i < 6; i++) { const a = r() * TAU, dd = r.f(0.05, 0.3) * S, delay = r.f(0.2, 0.35), q = (p - delay) / 0.65; if (q < 0 || q > 1) continue; d.circ(Math.cos(a) * dd * (1 + q), Math.sin(a) * dd - S * 0.45 * q, S * r.f(0.16, 0.24) * puffR(q), 'c4'); }
      if (P.ring && p < 0.5) { const q = p / 0.5, rr = S * (0.2 + 0.9 * ease.out(q)); d.line(G.ell(0, 0, rr, rr * 0.9).concat([[rr, 0]]), S * 0.08 * (1 - q) + 0.4, 'c0', { gl: true }); }
      if (p < 0.12) d.circ(0, 0, S * 0.7 * ease.out(p / 0.12), 'c0', { gl: true });
      for (let i = 0; i < P.puffs; i++) {
        const a = (i / P.puffs) * TAU + r.f(-0.3, 0.3), d0 = r.f(0.05, 0.25) * S, delay = r.f(0, 0.15), q = (p - delay) / r.f(0.5, 0.8);
        if (q < 0 || q > 1) continue;
        const dist = d0 + S * 0.35 * ease.out(q);
        d.circ(Math.cos(a) * dist, Math.sin(a) * dist - S * 0.1 * q, S * r.f(0.2, 0.32) * puffR(q), pick(q), { sh: q > 0.5 });
      }
      if (P.sparks && p < 0.5) for (let i = 0; i < 10; i++) { const a = r() * TAU, q = p / 0.5, r0 = S * (0.2 + 0.9 * ease.out(q)), r1 = r0 + S * 0.2 * (1 - q); d.line([[Math.cos(a) * r0, Math.sin(a) * r0], [Math.cos(a) * r1, Math.sin(a) * r1]], S * 0.035, 'c1', { gl: true }); }
      if (P.debris) for (let i = 0; i < 7; i++) { const a = r() * TAU, sp = r.f(0.6, 1.1) * S, q = Math.min(1, p * 1.3), x = Math.cos(a) * sp * ease.out(q), y = Math.sin(a) * sp * ease.out(q) + S * 0.5 * q * q, k = 1 - ease.in(p); if (k > 0.05) d.fill(G.reg(x, y, S * 0.06 * k + 0.5, 3, p * 12 + i), 'c4'); }
    },
  });
})();
