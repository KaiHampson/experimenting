/* Spaceships (top-down, nose up): fighter, freighter, mothership. All take damage 0–3. */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;
  const hueAt = (name, off) => LAB.HUES[(LAB.HUES.indexOf(name) + off + LAB.HUES.length) % LAB.HUES.length];

  // three nested glowing tongues, pointing +y from (x,y)
  LAB.flame = function (d, x, y, w, len, t, ph = 0) {
    const f = 1 + Math.sin(t * 41 + ph) * 0.13 + Math.sin(t * 23 + ph * 2.3) * 0.09;
    const layer = (ww, ll, c) => d.fill(G.smooth([[-ww / 2, 0], [-ww * 0.42, ll * 0.32], [0, ll], [ww * 0.42, ll * 0.32], [ww / 2, 0]], false, 4).map(([px, py]) => [x + px, y + py]), c, { gl: true });
    layer(w, len * f, 'fire3'); layer(w * 0.66, len * f * 0.7, 'fire2'); layer(w * 0.34, len * f * 0.42, 'fire1');
  };
  // damage decals shared by all ships: scorch (dark decal), cracks, small fires, smoke
  function damage(d, P, t, spots, surface, lvl) {
    const r = rng(P.seed + 77);
    if (lvl < 1) return;
    spots.slice(0, lvl + 1).forEach(([x, y, s]) => { d.fill(G.clip(G.blob(x, y, s, s * 0.8, 7, 0.35, r), surface), PAL.ink, { dk: true, a: 0.55 }); });
    if (lvl >= 2) spots.slice(0, lvl).forEach(([x, y, s]) => d.line(G.jag([x - s, y - s * 0.6], [x + s * 0.8, y + s * 0.7], 4, s * 0.3, r), Math.max(0.8, s * 0.12), PAL.ink, { ol: false }));
    if (lvl >= 2) spots.slice(0, lvl - 1).forEach(([x, y, s], i) => LAB.flame2(d, x, y, s * 0.9, t, i));
    if (lvl >= 2) spots.slice(0, lvl - 1).forEach(([x, y, s], i) => { for (let k = 0; k < 3; k++) { const q = (t * 1.4 + k / 3 + i * 0.3) % 1; d.circ(x + q * s * 0.8, y + q * s * 4, s * (0.35 + q * 0.6), PAL.smoke, { sh: false }); } });
  }
  // small upward licking fire (damage)
  LAB.flame2 = function (d, x, y, s, t, ph = 0) {
    const f = 1 + Math.sin(t * 30 + ph * 5) * 0.2;
    const lay = (k, c) => d.fill(G.smooth([[-s * 0.5 * k, 0], [-s * 0.3 * k, -s * 0.6 * k * f], [0, -s * 1.3 * k * f], [s * 0.3 * k, -s * 0.6 * k * f], [s * 0.5 * k, 0], [0, s * 0.25 * k]], true, 3).map(([px, py]) => [x + px, y + py]), c, { gl: true });
    lay(1, 'fire3'); lay(0.6, 'fire2');
  };

  /* ======================= FIGHTER ======================= */
  LAB.def({
    id: 'fighter', cat: 'ships', name: 'Fighter', box: [72, 84], px: 1.6, lw: 2, fx: 'explode', oy: 4,
    blurb: 'Player-sized space fighter. Hull, wings, engines, cockpit, guns and damage are parameters.',
    showcase: { k: 'damage', v: [0, 1, 2, 3], label: 'Damage states 0 → 3' },
    params: [
      { k: 'hull', t: 'enum', o: ['needle', 'dart', 'wide', 'round'] },
      { k: 'color', t: 'color' },
      { k: 'accent', t: 'color' },
      { k: 'wings', t: 'enum', o: ['delta', 'swept', 'forward', 'straight'] },
      { k: 'span', t: 'num', min: 0.7, max: 1.2, step: 0.05, d: 1 },
      { k: 'engines', t: 'int', min: 1, max: 3, d: 2 },
      { k: 'cockpit', t: 'enum', o: ['bubble', 'slit', 'twin'] },
      { k: 'fins', t: 'bool', p: 0.5 },
      { k: 'guns', t: 'bool', p: 0.6 },
      { k: 'damage', t: 'int', min: 0, max: 3, d: 0 },
    ],
    tweak(P, r) { P.damage = r.chance(0.75) ? 0 : r.i(1, 3); if (P.accent === P.color) P.accent = hueAt(P.color, 4); },
    build(P, A, d) {
      const c = PAL[P.color], ac = PAL[P.accent], t = A.t, st = A.state, sp = P.span;
      d.pal = { hull: col.mix(c, '#ffffff', 0.15), hull2: col.shift(c, -0.12), wing: c, accent: ac, metal: PAL.steel, metal2: col.shift(PAL.steel, -0.2), glass: PAL.glass, gun: PAL.slate };
      const sway = st === 'move' ? 0 : Math.sin((t / 1.6) * TAU) * 0.03;
      d.save(); d.rotate(sway); d.translate(Math.sin((t / 1.6) * TAU) * 1, 0);
      if (st === 'move') d.scale(0.9 + Math.sin(t * 8) * 0.04, 1);
      const half = { needle: [[0, -38], [3, -28], [5.5, -12], [6.5, 6], [6, 22], [4, 28]], dart: [[0, -34], [5, -20], [9, 0], [10, 17], [7, 26]],
        wide: [[0, -30], [7, -23], [12, -6], [13, 13], [10, 26]], round: [[0, -28], [9, -21], [12, -4], [11, 14], [7, 25]] }[P.hull];
      const hull = G.mirror(G.smooth(half, false, 4)), tailY = half[half.length - 1][1];
      const ww = { delta: [[4, -10], [30, 16], [26, 21], [4, 19]], swept: [[4, -2], [15, 6], [28, 17], [28, 23], [19, 20], [4, 16]],
        forward: [[4, 10], [26, -6], [29, 0], [17, 15], [4, 20]], straight: [[4, -2], [28, 0], [28, 9], [4, 12]] }[P.wings].map(([x, y]) => [x <= 4 ? x : 4 + (x - 4) * sp, y]);
      const lvl = P.damage;
      // engines + flames (behind everything)
      const ne = P.engines, exs = ne === 1 ? [0] : ne === 2 ? [-4.5, 4.5] : [-7, 0, 7];
      const flameLen = st === 'move' ? 17 : 8;
      exs.forEach((x, i) => LAB.flame(d, x, tailY + 3, 5.4, flameLen, t, i * 2));
      exs.forEach((x) => d.rect(x - 3, tailY - 4, 6, 8, 'metal2', {}, 1.5));
      // wings
      for (const s of [-1, 1]) {
        d.save(); d.scale(s, 1);
        let W = ww;
        if (lvl >= 3 && s > 0) W = G.clip(W, G.halfPlane(12, 30, 20, -20));
        d.fill(W, 'wing');
        const tipX = Math.max(...W.map((p) => p[0]));
        d.fill(G.clip(W, G.halfPlane(tipX - 5, -40, tipX - 5, 40)), 'accent', { ol: false, sh: false });
        if (lvl >= 3 && s > 0) d.line(G.jag([12, 30], [20, -20].map((v, i) => (i ? -8 : 17.6)), 5, 1.4, rng(P.seed)), 1.4, PAL.ink, { ol: false });
        if (P.fins) d.fill([[5, tailY - 10], [12, tailY - 2], [12, tailY + 3], [5, tailY]], 'hull2');
        if (P.guns && !(lvl >= 3 && s > 0)) { const gx = 4 + 16 * sp * 0.75; d.rect(gx - 1.3, -6, 2.6, 12, 'gun', {}, 1); }
        d.restore();
      }
      // hull
      d.fill(hull, 'hull');
      d.fill(G.clip(hull, G.box(-1.6, -40, 1.6, 40)), 'accent', { ol: false, sh: false });
      d.fill(G.clip(hull, G.box(-20, tailY - 9, 20, tailY - 6)), 'hull2', { ol: false, sh: false });
      // cockpit
      if (P.cockpit === 'bubble') { d.ell(0, -12, 4.6, 8.5, 'glass'); d.ell(-1.6, -15, 1.4, 3, '#fff', { hl: true }); }
      else if (P.cockpit === 'slit') { d.rect(-2.5, -22, 5, 14, 'glass', {}, 2.5); d.ell(-0.8, -18, 0.8, 2.6, '#fff', { hl: true }); }
      else for (const s of [-1, 1]) { d.ell(s * 2.8, -12, 2.4, 5, 'glass'); }
      damage(d, P, t, [[8 * sp + 6, 8, 4.5], [-2, 4, 3.5], [-12 * sp - 4, 12, 4], [2, -20, 3]], hull.concat([]), lvl);
      d.restore();
    },
  });

  /* ======================= FREIGHTER ======================= */
  LAB.def({
    id: 'freighter', cat: 'ships', name: 'Freighter', box: [84, 136], px: 2, lw: 2.4, fx: 'explode', oy: 6,
    blurb: 'Cargo hauler: spine with container rows (boxes or tanks), bridge, big engines.',
    showcase: { k: 'damage', v: [0, 1, 2, 3], label: 'Damage states 0 → 3' },
    params: [
      { k: 'rows', t: 'int', min: 3, max: 6, d: 4 },
      { k: 'cargo', t: 'enum', o: ['boxes', 'tanks', 'mixed'] },
      { k: 'color', t: 'color', o: ['grey', 'slate', 'tan', 'orange', 'teal', 'blue', 'yellow'] },
      { k: 'accent', t: 'color' },
      { k: 'engines', t: 'int', min: 2, max: 4, d: 2 },
      { k: 'dish', t: 'bool', p: 0.6 },
      { k: 'damage', t: 'int', min: 0, max: 3, d: 0 },
    ],
    tweak(P, r) { P.damage = r.chance(0.75) ? 0 : r.i(1, 3); },
    build(P, A, d) {
      const c = PAL[P.color], ac = PAL[P.accent], t = A.t, st = A.state, r = rng(P.seed);
      d.pal = { hull: c, hull2: col.shift(c, -0.14), accent: ac, metal: PAL.steel, metal2: col.shift(PAL.steel, -0.22), glass: PAL.glass, rib: PAL.ink };
      const rows = P.rows, rowH = 15, cargoL = rows * rowH, top = -cargoL / 2 - 8, bot = cargoL / 2 + 6;
      d.save(); d.rotate(st === 'move' ? 0 : Math.sin((t / 1.6) * TAU) * 0.015);
      const ne = P.engines, exs = Array.from({ length: ne }, (_, i) => (i - (ne - 1) / 2) * 11);
      exs.forEach((x, i) => LAB.flame(d, x, bot + 13, 8, st === 'move' ? 22 : 11, t, i * 1.7));
      // engine block
      d.fill(G.rrect(-ne * 6.5, bot - 2, ne * 13, 16, 4), 'hull2');
      exs.forEach((x) => d.rect(x - 4.5, bot + 9, 9, 6, 'metal2', {}, 2));
      // spine
      const spine = G.rrect(-5, top, 10, bot - top + 2, 3);
      d.fill(spine, 'metal');
      // cargo
      for (let i = 0; i < rows; i++) for (const s of [-1, 1]) {
        const y = top + 4 + i * rowH, kind = P.cargo === 'mixed' ? r.pick(['boxes', 'tanks']) : P.cargo, cc = PAL[r.pick(['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'tan'])];
        if (kind === 'boxes') { const bx = s > 0 ? 6 : -30; d.rect(bx, y, 24, rowH - 2, cc, {}, 1.5); for (let k = 1; k < 4; k++) d.line([[bx + k * 6, y + 2], [bx + k * 6, y + rowH - 4]], 0.9, col.shift(cc, -0.25), { ol: false }); }
        else { d.circ(s * 12, y + (rowH - 2) / 2, (rowH - 2) / 2, cc); d.circ(s * 24, y + (rowH - 2) / 2, (rowH - 2) / 2 - 1, cc); d.circ(s * 12 - 2, y + 4, 1.6, '#fff', { hl: true }); }
      }
      // bridge
      const bridge = G.smooth([[0, top - 22], [10, top - 16], [13, top - 2], [13, top + 4], [-13, top + 4], [-13, top - 2], [-10, top - 16]], true, 3);
      d.fill(bridge, 'hull');
      d.fill(G.clip(bridge, G.box(-20, top - 4, 20, top - 1)), 'accent', { ol: false, sh: false });
      for (let k = -2; k <= 2; k++) d.rect(k * 4 - 1.4, top - 14, 2.8, 4, 'glass', {}, 1);
      if (P.dish) { d.line([[9, top - 6], [17, top - 14]], 1.4, 'metal2'); d.circ(17, top - 14, 4.5, 'metal'); d.circ(17, top - 14, 1.5, 'accent', { sh: false }); }
      // side thrusters
      for (const s of [-1, 1]) d.rect(s * 31 - 2.5, bot - 6, 5, 10, 'hull2', {}, 2);
      damage(d, P, t, [[18, top + 20, 6], [-16, 4, 5], [0, top - 8, 4.5], [-20, bot - 14, 5]], G.box(-40, -80, 40, 80), P.damage);
      d.restore();
    },
  });

  /* ======================= MOTHERSHIP ======================= */
  LAB.def({
    id: 'mothership', cat: 'ships', name: 'Mothership', box: [200, 200], px: 2.6, lw: 3.6, fx: 'explode',
    blurb: 'Boss-scale ship: saucer, wedge cruiser or ring station, with chasing lights, turrets and hangars.',
    showcase: { k: 'damage', v: [0, 1, 2, 3], label: 'Damage states 0 → 3' },
    params: [
      { k: 'type', t: 'enum', o: ['saucer', 'wedge', 'ring'] },
      { k: 'color', t: 'color', o: ['grey', 'slate', 'purple', 'teal', 'blue', 'red', 'green'] },
      { k: 'lights', t: 'color', o: ['yellow', 'teal', 'pink', 'lime', 'orange', 'sky'] },
      { k: 'turrets', t: 'int', min: 2, max: 8, d: 4 },
      { k: 'damage', t: 'int', min: 0, max: 3, d: 0 },
    ],
    tweak(P, r) { P.damage = r.chance(0.75) ? 0 : r.i(1, 3); },
    build(P, A, d) {
      const c = PAL[P.color], lc = PAL[P.lights], t = A.t, st = A.state;
      d.pal = { hull: c, hull2: col.shift(c, -0.15), hull3: col.mix(c, '#ffffff', 0.25), light: lc, glass: PAL.glass, metal: PAL.steel, metal2: col.shift(PAL.steel, -0.25), bay: '#2a2240', glow: lc };
      const chase = Math.floor(t * (st === 'move' ? 16 : 8));
      const turret = (x, y, a) => { d.save(); d.translate(x, y); d.rotate(a); d.rect(-1.8, -14, 3.6, 12, 'metal2', {}, 1); d.circ(0, 0, 6.5, 'metal'); d.circ(0, 0, 2.2, 'light', { gl: true }); d.restore(); };
      let surface;
      if (P.type === 'saucer') {
        const spin = t * (st === 'move' ? 1.2 : 0.4);
        surface = G.ell(0, 0, 92, 92);
        d.fill(surface, 'hull');
        for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU + spin * 0.2, a1 = a0 + TAU / 24; d.fill([[Math.cos(a0) * 70, Math.sin(a0) * 70], ...G.arc(0, 0, 90, 90, a0, a1, 4), [Math.cos(a1) * 70, Math.sin(a1) * 70]], 'hull2', { ol: false, sh: false }); }
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; d.save(); d.rotate(a); d.rect(70, -9, 18, 18, 'bay', {}, 2); d.rect(84, -7, 3, 14, 'glow', { gl: true }); d.restore(); }
        d.circ(0, 0, 66, 'hull3');
        for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU + spin; d.circ(Math.cos(a) * 58, Math.sin(a) * 58, 3.2, (i + chase) % 4 === 0 ? '#ffffff' : 'light', { gl: true }); }
        d.circ(0, 0, 48, 'hull');
        for (let i = 0; i < P.turrets; i++) { const a = (i / P.turrets) * TAU + spin * 0.5; turret(Math.cos(a) * 36, Math.sin(a) * 36, a + Math.PI / 2 + Math.sin(t * 2 + i) * 0.4); }
        d.circ(0, 0, 24, 'glass'); d.ell(-8, -9, 7, 4.5, '#fff', { hl: true }, -0.7);
      } else if (P.type === 'wedge') {
        d.rotate(st === 'move' ? 0 : Math.sin((t / 1.6) * TAU) * 0.01);
        for (let i = 0; i < 5; i++) LAB.flame(d, (i - 2) * 22, 92, 14, st === 'move' ? 34 : 18, t, i);
        surface = [[0, -98], [72, 72], [64, 90], [-64, 90], [-72, 72]];
        d.fill(surface, 'hull');
        d.fill(G.clip(surface, G.halfPlane(0, -98, 0, 100)), 'hull2', { ol: false, sh: false });
        d.fill([[0, -70], [30, 40], [-30, 40]], 'hull3');
        for (let i = 0; i < 5; i++) d.rect((i - 2) * 22 - 8, 84, 16, 10, 'metal2', {}, 3);
        d.fill(G.rrect(-18, 30, 36, 40, 6), 'hull');
        d.fill(G.rrect(-10, 36, 20, 12, 3), 'glass');
        d.rect(-14, -10, 28, 26, 'bay', {}, 3); d.rect(-11, -6, 22, 4, 'glow', { gl: true });
        for (let i = 0; i < 8; i++) { const y = -40 + i * 13, w = 8 + i * 6; for (const s of [-1, 1]) d.circ(s * (w + 8), y, 1.6, (i + chase) % 3 ? 'light' : '#ffffff', { gl: true }); }
        for (let i = 0; i < P.turrets; i++) { const k = (i + 1) / (P.turrets + 1), s = i % 2 ? -1 : 1; turret(s * (12 + k * 46), -80 + k * 140, -0.2 * s + Math.sin(t * 2 + i) * 0.3); }
      } else {
        const spin = t * (st === 'move' ? 0.8 : 0.3);
        surface = G.ell(0, 0, 95, 95);
        for (let i = 0; i < 4; i++) { d.save(); d.rotate(spin + (i / 4) * TAU); d.rect(-5, -78, 10, 78, 'metal'); d.restore(); }
        for (let i = 0; i < 12; i++) {
          const a0 = (i / 12) * TAU + spin, a1 = a0 + TAU / 12 - 0.06;
          d.fill(G.arc(0, 0, 92, 92, a0, a1, 5).concat(G.arc(0, 0, 70, 70, a1, a0, 5)), i % 3 ? 'hull' : 'hull3');
          const am = (a0 + a1) / 2; d.circ(Math.cos(am) * 81, Math.sin(am) * 81, 3, (i + chase) % 4 ? 'light' : '#fff', { gl: true });
        }
        d.circ(0, 0, 34, 'hull2'); d.circ(0, 0, 22, 'hull'); d.circ(0, 0, 9, 'glow', { gl: true });
        for (let i = 0; i < P.turrets; i++) { const a = (i / P.turrets) * TAU - spin * 0.5; turret(Math.cos(a) * 28, Math.sin(a) * 28, a + Math.PI / 2); }
      }
      damage(d, P, t, [[40, 20, 14], [-30, -40, 12], [10, 55, 11], [-50, 30, 12]], surface, P.damage);
    },
  });
})();
