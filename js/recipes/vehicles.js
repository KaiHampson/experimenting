/* Vehicles: kart (top-down), car (side view), boat (side view on water). */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;
  const hueAt = (name, off) => LAB.HUES[(LAB.HUES.indexOf(name) + off + LAB.HUES.length) % LAB.HUES.length];

  /* ======================= KART (top-down, facing up) ======================= */
  LAB.def({
    id: 'kart', cat: 'vehicles', name: 'Kart', box: [52, 70], px: 1.4, lw: 1.8, fx: 'explode',
    blurb: 'Top-down party kart with driver. Hit = spin-out. Body, spoiler, number, wheels, colours.',
    params: [
      { k: 'body', t: 'enum', o: ['classic', 'wedge', 'round'] },
      { k: 'color', t: 'color' },
      { k: 'accent', t: 'color' },
      { k: 'helmet', t: 'color' },
      { k: 'number', t: 'int', min: 1, max: 9 },
      { k: 'spoiler', t: 'bool', p: 0.7 },
      { k: 'chunky', t: 'bool', p: 0.4 },
      { k: 'stripe', t: 'bool', p: 0.5 },
    ],
    build(P, A, d) {
      const c = PAL[P.color], t = A.t, st = A.state;
      d.pal = { body: c, body2: col.shift(c, -0.14), accent: PAL[P.accent], tyre: '#2d2838', tread: '#4a4458', helmet: PAL[P.helmet], visor: PAL.glass, metal: PAL.steel, decal: '#ffffff', num: PAL.ink, smoke: '#cfcad8' };
      const steer = st === 'move' ? Math.sin(t * 5) * 0.18 : 0;
      d.save();
      if (st === 'hit') d.rotate(LAB.ease.out(A.T) * TAU * 1.25);
      else if (st === 'move') d.rotate(Math.sin(t * 5) * 0.05);
      else d.translate(Math.sin(t * 55) * 0.25, Math.cos(t * 47) * 0.25);
      const tw = P.chunky ? 10 : 8, th = P.chunky ? 15 : 13, scroll = st === 'move' ? (t * 60) % 4 : 0;
      const wheel = (x, y, rot) => { d.save(); d.translate(x, y); d.rotate(rot); const W = G.rrect(-tw / 2, -th / 2, tw, th, 2.5); d.fill(W, 'tyre'); for (let k = -2; k <= 2; k++) { const yy = k * 3 + scroll - 1; if (Math.abs(yy) < th / 2 - 1.5) d.line([[-tw / 2 + 1.5, yy], [tw / 2 - 1.5, yy]], 1, 'tread', { ol: false }); } d.restore(); };
      for (const s of [-1, 1]) { wheel(s * 16, -17, steer); wheel(s * 17, 17, 0); }
      if (st === 'move' || st === 'idle') for (let k = 0; k < 3; k++) { const q = ((t * (st === 'move' ? 2.5 : 1.2)) + k / 3) % 1; d.circ((k - 1) * 3 + Math.sin(q * 7) * 1.5, 30 + q * 12, 1.5 + q * 3, 'smoke', { sh: false }); }
      const half = { classic: [[0, -31], [6, -29], [8, -20], [7, -9], [12, -3], [13, 12], [11, 23], [6, 27]], wedge: [[0, -32], [4, -30], [9, -12], [13, 4], [13, 20], [9, 27]], round: [[0, -28], [8, -26], [12, -14], [13, 4], [13, 18], [9, 27]] }[P.body];
      const B = G.mirror(G.smooth(half, false, 4));
      d.fill(G.rrect(-15, -33, 30, 6, 3), 'accent');
      if (P.spoiler) { d.line([[-7, 25], [-7, 30]], 2, 'metal'); d.line([[7, 25], [7, 30]], 2, 'metal'); }
      for (const s of [-1, 1]) d.circ(s * 4, 28, 2.4, 'metal');
      d.fill(B, 'body');
      if (P.stripe) for (const s of [-1, 1]) d.fill(G.clip(B, G.box(s * 2.2 - 1.3, -40, s * 2.2 + 1.3, 40)), 'accent', { ol: false, sh: false });
      d.fill(G.clip(B, G.box(-20, 8, 20, 12)), 'body2', { ol: false, sh: false });
      d.circ(0, -17, 5.4, 'decal'); d.text(String(P.number), 0, -17, 6, 1.3, 'num', { ol: false });
      d.line(G.arc(0, -3, 6, 4, Math.PI * 1.1, Math.PI * 1.9), 2, PAL.ink, { ol: false });
      d.circ(0, 5, 7.6, 'helmet');
      d.fill(G.clip(G.ell(0, 5, 7.6, 7.6), G.box(-10, -10, 10, 1.5)), 'visor', { ol: false });
      d.ell(-2.6, 3, 2.2, 1.3, '#fff', { hl: true }, -0.4);
      if (P.spoiler) d.fill(G.rrect(-16, 28, 32, 5.5, 2), 'accent');
      d.restore();
    },
  });

  /* ======================= CAR (side view, facing right) ======================= */
  const CAR = {
    hatch: { L: 74, low: 13, c0: -35, c1: 8, ch: 16, slopeF: 10, slopeR: 4 },
    sedan: { L: 86, low: 12, c0: -20, c1: 14, ch: 14, slopeF: 10, slopeR: 8 },
    van: { L: 86, low: 15, c0: -42, c1: 20, ch: 21, slopeF: 8, slopeR: 1 },
    pickup: { L: 90, low: 14, c0: -8, c1: 18, ch: 16, slopeF: 6, slopeR: 1, bed: true },
    sport: { L: 88, low: 10, c0: -16, c1: 12, ch: 11, slopeF: 16, slopeR: 14 },
    bus: { L: 100, low: 15, c0: -49, c1: 45, ch: 21, slopeF: 3, slopeR: 1 },
  };
  LAB.def({
    id: 'car', cat: 'vehicles', name: 'Car', box: [108, 62], px: 1.5, lw: 2, fx: 'explode', oy: -2,
    blurb: 'Side-view car from a body profile: hatch, sedan, van, pickup, sports car or bus.',
    params: [
      { k: 'type', t: 'enum', o: Object.keys(CAR) },
      { k: 'color', t: 'color' },
      { k: 'accent', t: 'color' },
      { k: 'wheel', t: 'num', min: 0.85, max: 1.3, step: 0.05, d: 1 },
      { k: 'stripe', t: 'bool', p: 0.4 },
      { k: 'roof', t: 'enum', o: ['none', 'rack', 'siren', 'surf'] },
    ],
    tweak(P, r) { if (r.chance(0.6)) P.roof = 'none'; },
    build(P, A, d) {
      const S = CAR[P.type], c = PAL[P.color], t = A.t, st = A.state;
      d.pal = { body: c, body2: col.shift(c, -0.14), accent: PAL[P.accent], glass: PAL.glass, tyre: '#2d2838', hub: PAL.silver, arch: '#2a2236', head: PAL.yellow, tail: PAL.red, metal: PAL.steel };
      const gy = 26, wr = 8.5 * P.wheel, wy = gy - wr, L = S.L, x0 = -L / 2, x1 = L / 2;
      const bounce = st === 'move' ? Math.abs(Math.sin(t * 9)) * -1.6 : Math.sin(t * 40) * 0.25;
      const pitch = st === 'move' ? -0.02 : st === 'hit' ? 0.12 : 0;
      const wxs = [x0 + 15 * Math.max(1, P.wheel * 0.95), x1 - 15 * Math.max(1, P.wheel * 0.95)];
      // exhaust
      if (st !== 'hit') for (let k = 0; k < 3; k++) { const q = ((t * (st === 'move' ? 2.5 : 1)) + k / 3) % 1; d.circ(x0 - 3 - q * 14, wy + 2 - q * 6, 1.5 + q * 3.5, '#cfcad8', { sh: false }); }
      d.save(); d.translate(0, bounce); d.rotate(pitch);
      const yb = wy + 3, yl = yb - S.low, yr = yl - S.ch;
      let body;
      if (S.bed) body = [[x0, yb], [x0, yl + 1], [S.c0 - 1, yl + 1], [S.c0, yr], [S.c1 - S.slopeF, yr], [S.c1, yl], [x1 - 3, yl + 2], [x1, yl + 6], [x1, yb]];
      else body = [[x0, yb], [x0, yl + 2], [S.c0 - S.slopeR, yl], [S.c0, yr], [S.c1 - S.slopeF, yr], [S.c1, yl], [x1 - 3, yl + 2], [x1, yl + 6], [x1, yb]];
      const B = G.roundPoly(body, [2, 3, 3, 4, 4, 3, 4, 3, 2]);
      if (P.roof === 'rack') { d.line([[S.c0 + 3, yr - 2], [S.c1 - S.slopeF - 2, yr - 2]], 1.6, 'metal'); for (const xx of [S.c0 + 5, S.c1 - S.slopeF - 4]) d.line([[xx, yr], [xx, yr - 2]], 1.4, 'metal'); d.rect(S.c0 + 6, yr - 7, 16, 5, 'accent', {}, 1.5); }
      if (P.roof === 'surf') d.fill(G.ell((S.c0 + S.c1 - S.slopeF) / 2, yr - 3, (S.c1 - S.c0) * 0.65, 2.4), 'accent');
      if (P.roof === 'siren') { const on = Math.floor(t * 6) % 2; d.rect((S.c0 + S.c1 - S.slopeF) / 2 - 7, yr - 4, 7, 4, on ? PAL.red : '#7a2030', { gl: !!on }, 1.5); d.rect((S.c0 + S.c1 - S.slopeF) / 2, yr - 4, 7, 4, on ? '#283a8a' : PAL.blue, { gl: !on }, 1.5); }
      d.fill(B, 'body');
      if (P.stripe) d.fill(G.clip(B, G.box(x0 - 2, yl + 3, x1 + 2, yl + 6)), 'accent', { ol: false, sh: false });
      // windows
      const inset = 2.6, wtop = yr + inset, wbot = yl - 1.2;
      const winL = S.c0 + inset + (S.bed ? 0 : 0), winR = S.c1 - inset * 1.4;
      const glass = [[winL - (S.bed ? 0 : S.slopeR * 0.55), wbot], [winL + S.slopeR * 0.25, wtop], [winR - S.slopeF * 0.75, wtop], [winR, wbot]];
      if (P.type === 'bus') { for (let k = 0; k < 7; k++) { const xx = winL + 2 + k * 12.4; d.rect(xx, wtop, 10, wbot - wtop, 'glass', {}, 1.5); } }
      else {
        d.fill(glass, 'glass');
        const pil = S.c0 + (S.c1 - S.c0) * (P.type === 'van' ? 0.62 : 0.5);
        d.fill(G.box(pil - 1.4, wtop - 1, pil + 1.4, wbot + 1), 'body', { ol: false, sh: false });
        d.fill(G.clip(glass, G.box(winL, wtop, winL + 6, wbot)), '#fff', { hl: true });
        d.line([[pil + 2, yl + 2], [pil + 2, yb - 4]], 0.9, 'body2', { ol: false });
        d.line([[pil + 5, yl + 4], [pil + 8, yl + 4]], 1.3, 'body2', { ol: false });
      }
      if (S.bed) d.fill(G.box(x0 + 2, yl + 1, S.c0 - 3, yl + 4), 'body2', { ol: false, sh: false });
      d.rect(x1 - 5, yl + 3, 5, 3.5, 'head', { gl: true }, 1.2);
      d.rect(x0, yl + 3, 3, 4, 'tail', { gl: true }, 1);
      d.fill(G.rrect(x1 - 6, yb - 4, 8, 4, 1.5), 'metal');
      d.fill(G.rrect(x0 - 2, yb - 4, 7, 4, 1.5), 'metal');
      d.restore();
      // wheels
      const spin = st === 'move' ? t * 18 : 0;
      for (const wx of wxs) {
        d.circ(wx, wy + bounce * 0.3, wr + 2.2, 'arch', { ol: false, sh: false });
        d.circ(wx, wy, wr, 'tyre');
        d.circ(wx, wy, wr * 0.55, 'hub');
        for (let k = 0; k < 5; k++) { const a = spin + (k / 5) * TAU; d.line([[wx + Math.cos(a) * wr * 0.15, wy + Math.sin(a) * wr * 0.15], [wx + Math.cos(a) * wr * 0.48, wy + Math.sin(a) * wr * 0.48]], 1, PAL.slate, { ol: false }); }
      }
    },
  });

  /* ======================= BOAT (side view, facing right) ======================= */
  LAB.def({
    id: 'boat', cat: 'vehicles', name: 'Boat', box: [108, 88], px: 1.6, lw: 2, fx: 'explode', oy: -4,
    blurb: 'Side-view boat bobbing on water: sailboat, speedboat or tugboat.',
    params: [
      { k: 'type', t: 'enum', o: ['sail', 'speed', 'tug'] },
      { k: 'color', t: 'color' },
      { k: 'accent', t: 'color' },
      { k: 'sail', t: 'color', o: ['white', 'cream', 'red', 'yellow', 'sky', 'pink', 'orange'] },
      { k: 'length', t: 'num', min: 0.85, max: 1.15, step: 0.05, d: 1 },
      { k: 'flag', t: 'bool', p: 0.6 },
      { k: 'water', t: 'bool', p: 1, d: true },
    ],
    build(P, A, d) {
      const c = PAL[P.color], t = A.t, st = A.state, ty = P.type;
      d.pal = { hull: c, hull2: col.shift(c, -0.15), accent: PAL[P.accent], deck: PAL.tan, wood: PAL.bark, sail: PAL[P.sail], sail2: col.shift(PAL[P.sail], -0.1), glass: PAL.glass, water: PAL.water, foam: '#e9fbff', metal: PAL.steel, tyre: '#2d2838', funnel: PAL.red };
      const L = 40 * P.length, wl = 22;
      const sp = st === 'move' ? 2 : 1, bob = Math.sin((t / 1.6) * TAU * sp) * 2.2, roll = Math.sin((t / 1.6) * TAU * sp + 1) * 0.04 + (st === 'move' ? -0.06 : 0);
      d.save(); d.translate(0, bob); d.rotate(roll);
      const deckY = wl - 8, bowY = deckY - 5, keel = wl + 9;
      const hull = G.roundPoly([[-L, deckY], [L + 6, bowY], [L - 2, wl + 3], [L - 14, keel], [-L + 6, keel - 1], [-L - 1, wl]], [0, 1, 6, 8, 6, 2]);
      if (ty === 'sail') {
        const billow = 1 + Math.sin(t * 2) * 0.04;
        d.line([[-4, deckY], [-4, deckY - 54]], 2.2, 'wood');
        d.fill(G.smooth([[-2, deckY - 52], [-2 + 26 * billow, deckY - 18], [-2 + 30 * billow, deckY - 4], [-2, deckY - 4]], true, 3), 'sail');
        d.fill([[-6, deckY - 50], [-6, deckY - 4], [-L + 6, deckY - 4]], 'sail2');
        if (P.flag) d.fill([[-4, deckY - 54], [-4 - 12, deckY - 52 + Math.sin(t * 8) * 1.5], [-4, deckY - 48]], 'accent', { sh: false });
      } else if (ty === 'speed') {
        d.fill([[-L + 2, deckY], [-L + 8, deckY - 7], [-L + 12, deckY - 7], [-L + 12, deckY]], 'metal');
        d.fill([[2, deckY], [10, deckY - 10], [18, deckY - 10], [24, deckY]], 'glass');
        d.fill(G.rrect(-14, deckY - 7, 12, 7, 2), 'accent');
        if (P.flag) { d.line([[-L + 4, deckY - 6], [-L + 4, deckY - 20]], 1.4, 'metal'); d.fill([[-L + 4, deckY - 20], [-L - 6, deckY - 18 + Math.sin(t * 9) * 1.5], [-L + 4, deckY - 15]], 'accent', { sh: false }); }
      } else {
        for (let k = 0; k < 3; k++) { const q = ((t * 0.9) + k / 3) % 1; d.circ(-10 - q * 10, deckY - 34 - q * 18, 3 + q * 5, '#d8d3e0', { sh: false }); }
        d.fill(G.rrect(-15, deckY - 34, 9, 18, 2), 'funnel');
        d.fill(G.box(-15, deckY - 30, -6, deckY - 26), PAL.ink, { ol: false });
        d.fill(G.rrect(-L + 10, deckY - 18, L + 4, 18, 3), 'deck');
        for (let k = 0; k < 3; k++) d.rect(-L + 14 + k * 11, deckY - 14, 7, 6, 'glass', {}, 1.5);
        d.fill(G.rrect(-2, deckY - 26, 18, 10, 2), 'deck');
        d.rect(2, deckY - 23, 10, 5, 'glass', {}, 1.5);
        if (P.flag) d.fill([[16, deckY - 26], [16 + 8, deckY - 24], [16, deckY - 21]], 'accent', { sh: false });
      }
      d.fill(hull, 'hull');
      d.fill(G.clip(hull, G.box(-L - 10, wl - 1, L + 10, wl + 2.5)), 'accent', { ol: false, sh: false });
      d.fill(G.clip(hull, G.box(-L - 10, deckY - 2, L + 10, deckY + 1.5)), 'deck', { ol: false, sh: false });
      if (ty === 'tug') for (let k = 0; k < 3; k++) d.circ(-L + 14 + k * 16, deckY + 6, 3.2, 'tyre');
      else for (let k = 0; k < 2; k++) d.circ(-6 + k * 12, deckY + 5, 1.8, 'glass');
      d.restore();
      if (P.water) {
        const wave = []; for (let i = 0; i <= 24; i++) { const x = -54 + i * 4.5; wave.push([x, wl + 4 + Math.sin(x * 0.12 + t * (st === 'move' ? 7 : 3)) * 1.6]); }
        d.fill(wave.concat([[54, 44], [-54, 44]]), 'water', { sh: false });
        d.line(wave, 1.6, 'foam', { ol: false });
        if (st === 'move') for (let k = 0; k < 5; k++) { const q = ((t * 2) + k / 5) % 1; d.circ(L + 8 + q * 8, wl + 2 - Math.sin(q * Math.PI) * 10, 2.4 * (1 - q) + 0.5, 'foam', { sh: false }); d.circ(-L - q * 22, wl + 4 + Math.sin(q * 8) * 1.5, 2 + q * 1.5, 'foam', { sh: false }); }
      }
    },
  });
})();
