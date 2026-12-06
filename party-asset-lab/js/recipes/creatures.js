/* Creatures: critter (small), monster (big), flyer, swimmer.
   Every recipe: params → build(P, {state,t,T}, pen). Coordinates in "units"; box = sprite bounds; ground near +box/2. */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;
  const hueAt = (name, off) => LAB.HUES[(LAB.HUES.indexOf(name) + off + LAB.HUES.length) % LAB.HUES.length];

  function bodyPts(type, bw, bh, n = 40) {
    const out = [];
    const e = { round: 2, tall: 2.6, wide: 2.5, pear: 2.1, bean: 3.2, blob: 2.2, square: 3.6 }[type] || 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      let x = bw * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / e), y = bh * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / e);
      if (type === 'pear') x *= 0.74 + 0.36 * ((y / bh + 1) / 2);
      if (type === 'bean') y = sa > 0 ? y * 0.82 : y * 1.04;
      out.push([x, y]);
    }
    return out;
  }
  LAB.bodyPts = bodyPts;

  // shared eye drawing: kind = normal | blink | hit | angry | sleepy
  function eye(d, x, y, s, kind, look = [0, 0], o = {}) {
    if (kind === 'blink' || kind === 'sleepy') { d.line(G.arc(x, y - s * 0.2, s * 0.8, s * 0.55, 0.15 * Math.PI, 0.85 * Math.PI), Math.max(1.4, s * 0.28), 'pupil', { ol: false }); return; }
    if (kind === 'hit') { const w = s * 0.75; d.line([[x - w, y - w], [x + w * 0.6, y], [x - w, y + w]].map((p, i) => (o.side < 0 ? [2 * x - p[0], p[1]] : p)), Math.max(1.4, s * 0.3), 'pupil', { ol: false }); return; }
    d.ell(x, y, s * 0.9, s, 'eye', { sh: true });
    const px = x + look[0] * s * 0.35, py = y + look[1] * s * 0.3 + s * 0.08;
    d.ell(px, py, s * 0.52, s * 0.62, 'pupil', { ol: false, sh: false });
    d.circ(px - s * 0.2, py - s * 0.25, s * 0.2, '#ffffff', { ol: false, sh: false });
    if (kind === 'angry') { // eyelid = eye clipped above a slanted line (inner corner lower)
      const sd = o.side < 0 ? -1 : 1, outer = [x - sd * s * 1.2, y - s * 0.85], inner = [x + sd * s * 1.2, y - s * 0.05];
      const hp = sd > 0 ? G.halfPlane(outer[0], outer[1], inner[0], inner[1]) : G.halfPlane(inner[0], inner[1], outer[0], outer[1]);
      d.fill(G.clip(G.ell(x, y, s * 0.98, s * 1.08), hp), o.lid || 'body', { sh: false });
    }
  }
  LAB.eye = eye;

  /* ======================= CRITTER ======================= */
  LAB.def({
    id: 'critter', cat: 'creatures', name: 'Critter', box: [64, 64], px: 1.75, lw: 2.2, fx: 'poof',
    blurb: 'Small, round party critter — the most likely "player character".',
    params: [
      { k: 'body', t: 'enum', o: ['round', 'tall', 'wide', 'pear', 'bean'] },
      { k: 'color', t: 'color' },
      { k: 'pattern', t: 'enum', o: ['none', 'belly', 'spots', 'stripes', 'mask'] },
      { k: 'eyes', t: 'int', min: 1, max: 3, d: 2 },
      { k: 'eyeSize', t: 'num', min: 0.75, max: 1.35, step: 0.05, d: 1 },
      { k: 'ears', t: 'enum', o: ['none', 'cat', 'bunny', 'horns', 'antennae', 'leaf', 'round'] },
      { k: 'mouth', t: 'enum', o: ['smile', 'fang', 'open', 'cat', 'flat'] },
      { k: 'tail', t: 'enum', o: ['none', 'curl', 'fluff', 'spike'] },
      { k: 'feet', t: 'bool', p: 0.85, d: true },
      { k: 'cheeks', t: 'bool', p: 0.5 },
    ],
    tweak(P, r) { P.eyes = r.pick([1, 2, 2, 2, 2, 3]); if (r.chance(0.45)) P.tail = 'none'; },
    build(P, A, d) {
      const c = PAL[P.color], r = rng(P.seed), t = A.t, st = A.state;
      d.pal = { body: c, body2: col.shift(c, -0.12), belly: col.mix(c, '#fff8e8', 0.72), inner: '#ff9ab8', eye: '#ffffff', pupil: PAL.ink,
        mouth: '#5b2333', tongue: '#ff6f8e', cheek: '#ff7f9e', horn: PAL.cream, accent: PAL[hueAt(P.color, 5)], feet: col.shift(c, -0.1), leaf: PAL.leaf };
      const gy = 27;
      let [bw, bh] = { round: [20, 18.5], tall: [16, 22], wide: [25, 15], pear: [19, 19], bean: [18, 20] }[P.body];
      let hop = 0, sx = 1, sy = 1, footPh = 0, blink = false, look = [Math.sin(t * 1.3) * 0.6, 0], earWob = Math.sin(t * 3.9) * 0.08;
      if (st === 'move') {
        const ph = (t / 0.4) % 1, s = Math.sin(ph * Math.PI);
        hop = s * 9; sy = 1 + 0.1 * s - 0.16 * Math.max(0, 1 - s * 3); sx = 1 / sy; footPh = ph; look = [1, 0]; earWob = -s * 0.25;
      } else {
        const ph = (t / 1.6) * TAU; sy = 1 + 0.035 * Math.sin(ph); sx = 1 - 0.03 * Math.sin(ph); blink = t % 1.6 > 1.42;
      }
      if (st === 'hit') { sx = 1.12; sy = 0.86; }
      const footLift = P.feet ? 3.5 : 0;
      const body = bodyPts(P.body, bw, bh);
      const bottom = Math.max(...body.map((p) => p[1]));
      const cy = gy - footLift - bottom;
      const B = G.tx(body, 0, cy);
      const top = cy + Math.min(...body.map((p) => p[1]));
      d.save(); d.translate(0, gy - hop); d.scale(sx, sy); d.translate(0, -gy);
      // tail
      if (P.tail !== 'none') {
        d.save(); d.translate(bw * 0.78, cy + bh * 0.5); d.rotate(Math.sin(t * (st === 'move' ? 14 : 4)) * 0.25);
        if (P.tail === 'curl') d.line(G.smooth([[-2, 0], [5, -1], [7.5, -5], [5, -8.5], [1.5, -7], [2.5, -4]], false, 4), 2.6, 'body');
        else if (P.tail === 'fluff') d.circ(6, -1, 6.5, 'belly');
        else d.fill([[-2, -5], [6, -9], [5, -3], [12, -4], [8, 1], [13, 4], [0, 4]], 'body2');
        d.restore();
      }
      // feet
      if (P.feet) for (const s of [-1, 1]) {
        const lift = st === 'move' ? Math.max(0, Math.sin(footPh * TAU + (s > 0 ? 0 : Math.PI))) * 4 : 0;
        d.ell(s * bw * 0.48, gy - 2.6 - lift, 6.2, 4, 'feet');
      }
      // ears (behind body)
      const ex = bw * 0.52, ey = top + bh * 0.28;
      for (const s of [-1, 1]) {
        d.save(); d.scale(s, 1);
        if (P.ears === 'cat') { d.save(); d.translate(ex, ey); d.rotate(earWob * s); d.fill([[-7, 5], [1, -12], [8, 3]], 'body'); d.fill([[-3.5, 3], [1, -7], [4.5, 2]], 'inner', { ol: false, sh: false }); d.restore(); }
        else if (P.ears === 'bunny') { d.save(); d.translate(ex * 0.7, ey + 2); d.rotate(0.22 + earWob * 1.6); d.ell(0, -12, 4.8, 13, 'body'); d.ell(0, -11, 2.2, 9, 'inner', { ol: false, sh: false }); d.restore(); }
        else if (P.ears === 'horns') { d.save(); d.translate(ex * 0.9, ey + 2); d.fill(G.smooth([[-4, 3], [-3, -5], [3, -12], [8, -14], [5, -8], [4, 2]], true, 4), 'horn'); d.restore(); }
        else if (P.ears === 'antennae') { const w = Math.sin(t * 5 + s) * 2; d.line(G.quad([ex * 0.45, ey + 3], [ex * 0.6, ey - 9], [ex * 0.95 + w, ey - 15]), 1.6, PAL.ink, { ol: false }); d.circ(ex * 0.95 + w, ey - 15, 3.4, 'accent'); }
        else if (P.ears === 'round') { d.circ(ex, ey, 6.5, 'body'); d.circ(ex, ey, 3.3, 'inner', { ol: false, sh: false }); }
        d.restore();
      }
      if (P.ears === 'leaf') { d.line(G.quad([0, top + 2], [-1, top - 4], [2, top - 8]), 1.8, PAL.bark); d.save(); d.translate(2, top - 8); d.rotate(-0.6 + earWob * 2); d.ell(6, 0, 7, 3.6, 'leaf'); d.restore(); }
      // body + pattern
      d.fill(B, 'body');
      d.ell(-bw * 0.42, cy - bh * 0.52, bw * 0.2, bh * 0.11, '#ffffff', { hl: true }, -0.6);
      const patt = { ol: false, sh: false };
      if (P.pattern === 'belly') d.fill(G.clip(G.ell(0, cy + bh * 0.45, bw * 0.62, bh * 0.6), B), 'belly', { ol: false });
      else if (P.pattern === 'spots') for (let i = 0; i < 4; i++) { const a = r.f(-2.6, -0.5); d.fill(G.clip(G.ell(Math.cos(a) * bw * r.f(0.55, 0.95), cy + Math.sin(a) * bh * r.f(0.5, 0.9), r.f(2.5, 4.5), r.f(2.5, 4)), B), 'body2', patt); }
      else if (P.pattern === 'stripes') for (let i = 0; i < 3; i++) { const y = top + 2 + i * 5.5; d.fill(G.clip(G.box(-bw * 2, y, bw * 2, y + 2.6), G.rot(B, 0, 0, 0)), 'body2', patt); }
      else if (P.pattern === 'mask') d.fill(G.clip(G.rrect(-bw * 1.2, cy - bh * 0.42, bw * 2.4, bh * 0.5, 4), B), col.shift(c, -0.3), patt);
      // eyes
      const n = P.eyes, s = 5.8 * P.eyeSize * (n === 1 ? 1.35 : n === 3 ? 0.8 : 1);
      const ey2 = cy - bh * 0.16;
      const xs = n === 1 ? [0] : n === 2 ? [-bw * 0.38, bw * 0.38] : [-bw * 0.48, 0, bw * 0.48];
      xs.forEach((x, i) => eye(d, x, ey2 - (n === 3 && i === 1 ? 3.5 : 0), s, st === 'hit' ? 'hit' : blink ? 'blink' : 'normal', look, { side: x < 0 ? 1 : -1 }));
      // mouth
      const my = ey2 + s + 4.2;
      if (st === 'hit') d.ell(0, my + 1, 2.8, 3.4, 'mouth');
      else if (P.mouth === 'smile') d.line(G.arc(0, my - 2.5, 4.5, 3.6, 0.2 * Math.PI, 0.8 * Math.PI), 1.7, 'mouth', { ol: false });
      else if (P.mouth === 'fang') { d.line(G.arc(0, my - 2.5, 5, 3.4, 0.15 * Math.PI, 0.85 * Math.PI), 1.7, 'mouth', { ol: false }); d.fill([[1, my + 0.7], [4, my + 0.2], [2.6, my + 4]], '#ffffff', { sh: false }); }
      else if (P.mouth === 'open') { const m = G.arc(0, my - 2, 5, 5, 0, Math.PI); d.fill(m, 'mouth', { sh: false }); d.fill(G.clip(G.ell(0, my + 3, 3.4, 2.4), m), 'tongue', { ol: false, sh: false }); }
      else if (P.mouth === 'cat') d.line(G.arc(-2.4, my - 1, 2.4, 2.2, 0.1 * Math.PI, 0.95 * Math.PI).concat(G.arc(2.4, my - 1, 2.4, 2.2, 0.05 * Math.PI, 0.9 * Math.PI)), 1.6, 'mouth', { ol: false });
      else d.line([[-3.5, my], [3.5, my]], 1.8, 'mouth', { ol: false });
      if (P.cheeks) for (const x of [-1, 1]) d.ell(x * (bw * 0.62), my - 1, 3.6, 2.2, 'cheek', { ol: false, sh: false, a: 0.7 });
      d.restore();
    },
  });

  /* ======================= MONSTER (big) ======================= */
  LAB.def({
    id: 'monster', cat: 'creatures', name: 'Big monster', box: [128, 128], px: 2.6, lw: 3.6, fx: 'poof',
    blurb: 'Boss-sized monster: body, horns, mouth, arms, back spikes, belly plates.',
    params: [
      { k: 'body', t: 'enum', o: ['blob', 'square', 'pear', 'tall'] },
      { k: 'color', t: 'color' },
      { k: 'eyes', t: 'int', min: 1, max: 3, d: 2 },
      { k: 'eyeSize', t: 'num', min: 0.8, max: 1.4, step: 0.05, d: 1 },
      { k: 'angry', t: 'bool', p: 0.5 },
      { k: 'horns', t: 'enum', o: ['none', 'bull', 'ram', 'unicorn', 'nubs'] },
      { k: 'mouth', t: 'enum', o: ['teeth', 'tusks', 'underbite', 'grin'] },
      { k: 'arms', t: 'enum', o: ['claws', 'stubby', 'tentacles', 'none'] },
      { k: 'spikes', t: 'bool', p: 0.5 },
      { k: 'belly', t: 'enum', o: ['plates', 'patch', 'none'] },
      { k: 'fur', t: 'bool', p: 0.3 },
    ],
    build(P, A, d) {
      const c = PAL[P.color], t = A.t, st = A.state, r = rng(P.seed);
      d.pal = { body: c, body2: col.shift(c, -0.14), belly: col.mix(c, '#fff3d6', 0.65), horn: PAL.cream, claw: '#fffaf0', eye: '#ffffff', pupil: PAL.ink,
        mouth: '#4a1830', tooth: '#ffffff', spike: PAL[hueAt(P.color, 4)], leg: col.shift(c, -0.08), lid: col.shift(c, -0.05) };
      const gy = 58;
      const [bw, bh] = { blob: [40, 37], square: [38, 36], pear: [38, 38], tall: [33, 44] }[P.body];
      let bob = 0, lean = 0, sy = 1, armA = Math.sin(t * 2.2) * 0.12, legPh = 0;
      if (st === 'move') { const ph = (t / 0.8) * TAU; lean = Math.sin(ph) * 0.07; bob = -Math.abs(Math.sin(ph)) * 5; legPh = ph; armA = Math.sin(ph) * 0.45; }
      else sy = 1 + Math.sin((t / 1.6) * TAU) * 0.025;
      if (st === 'hit') { lean = -0.12; sy = 0.92; armA = -0.6; }
      const legH = 11;
      const body = G.tx(bodyPts(P.body === 'blob' ? 'blob' : P.body, bw, bh, 48), 0, 0);
      const bottom = Math.max(...body.map((p) => p[1])), cy = gy - legH - bottom + 4, B = G.tx(body, 0, cy);
      const top = cy + Math.min(...body.map((p) => p[1]));
      d.save(); d.translate(0, gy + bob); d.rotate(lean); d.scale(1 / Math.sqrt(sy), sy); d.translate(0, -gy);
      // legs
      for (const s of [-1, 1]) { const lift = st === 'move' ? Math.max(0, Math.sin(legPh + (s > 0 ? 0 : Math.PI))) * 7 : 0; d.fill(G.rrect(s * bw * 0.45 - 9, gy - legH - 8 - lift, 18, legH + 8, 7), 'leg'); for (let k = -1; k <= 1; k++) d.fill(G.ell(s * bw * 0.45 + k * 5, gy - 1 - lift, 2.6, 2.2), 'claw', { sh: false }); }
      // back spikes
      if (P.spikes) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.42, x = Math.cos(a) * bw * 0.92, y = cy + Math.sin(a) * bh * 0.95; d.save(); d.translate(x, y); d.rotate(a + Math.PI / 2); d.fill([[-6, 4], [0, -12 - (i === 2 ? 3 : 0)], [6, 4]], 'spike'); d.restore(); }
      // horns
      for (const s of [-1, 1]) {
        d.save(); d.scale(s, 1); const hx = bw * 0.5, hy = top + bh * 0.22;
        if (P.horns === 'bull') d.fill(G.ribbon(G.smooth([[hx - 2, hy + 2], [hx + 10, hy - 6], [hx + 18, hy - 14], [hx + 20, hy - 26]], false, 4), 11, 1.5), 'horn');
        else if (P.horns === 'ram') d.fill(G.ribbon(G.smooth([[hx - 4, hy], [hx + 8, hy - 12], [hx + 18, hy - 4], [hx + 14, hy + 8], [hx + 6, hy + 4]], false, 4), 10, 4), 'horn');
        else if (P.horns === 'nubs') d.fill(G.ell(hx, hy - 4, 6, 8, 0.4), 'horn');
        d.restore();
      }
      if (P.horns === 'unicorn') d.fill([[-7, top + 6], [0, top - 26], [7, top + 6]], PAL.gold);
      // body
      d.fill(B, 'body');
      if (P.fur) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI + Math.PI * 0.05, x = Math.cos(a) * bw * 0.95, y = cy + Math.sin(a) * bh * 0.93; d.fill([[x - 4, y - 2], [x + Math.cos(a) * 7, y + Math.sin(a) * 7], [x + 4, y - 2]], 'body'); }
      d.ell(-bw * 0.45, cy - bh * 0.55, bw * 0.2, bh * 0.1, '#ffffff', { hl: true }, -0.6);
      if (P.belly === 'plates') for (let i = 0; i < 3; i++) d.fill(G.clip(G.rrect(-bw * 0.42, cy + bh * 0.08 + i * 10, bw * 0.84, 8.5, 4), B), 'belly');
      else if (P.belly === 'patch') d.fill(G.clip(G.ell(0, cy + bh * 0.55, bw * 0.6, bh * 0.55), B), 'belly', { ol: false });
      // eyes
      const n = P.eyes, s = 9 * P.eyeSize * (n === 1 ? 1.45 : n === 3 ? 0.8 : 1), ey = cy - bh * 0.28;
      const xs = n === 1 ? [0] : n === 2 ? [-bw * 0.36, bw * 0.36] : [-bw * 0.5, 0, bw * 0.5];
      const blink = st !== 'move' && t % 1.6 > 1.45;
      xs.forEach((x, i) => eye(d, x, ey - (n === 3 && i === 1 ? 6 : 0), s, st === 'hit' ? 'hit' : blink ? 'blink' : P.angry ? 'angry' : 'normal', [Math.sin(t) * 0.6, 0.2], { side: x < 0 ? 1 : x > 0 ? -1 : 1, lid: 'lid' }));
      // mouth
      const my = ey + s + 8, mw = bw * 0.55, mh = st === 'hit' ? 16 : 11;
      const M = [[-mw, my]].concat(G.arc(0, my, mw, mh, Math.PI, 0).slice(1, -1), [[mw, my]]);
      if (P.mouth === 'grin') { d.fill(M, 'mouth', { sh: false }); d.fill(G.clip(G.box(-mw, my, mw, my + 4), M), 'tooth', { ol: false, sh: false }); d.line([[-mw + 2, my + 4], [mw - 2, my + 4]], 1.4, PAL.ink, { ol: false }); }
      else {
        d.fill(M, 'mouth', { sh: false });
        const nT = P.mouth === 'teeth' ? 5 : 2;
        for (let i = 0; i < nT; i++) { const x0 = -mw * 0.8 + (i * mw * 1.6) / nT, x1 = x0 + (mw * 1.6) / nT, h = P.mouth === 'teeth' ? 6 : 8; d.fill([[x0 + 1, my], [x1 - 1, my], [(x0 + x1) / 2, my + h]], 'tooth', { sh: false }); }
        if (P.mouth === 'tusks') for (const q of [-1, 1]) d.fill(G.smooth([[q * mw * 0.75, my + 6], [q * mw * 0.95, my - 4], [q * mw * 1.05, my - 14], [q * mw * 0.75, my - 2], [q * mw * 0.55, my + 4]], true, 3), 'tooth');
        if (P.mouth === 'underbite') for (const q of [-1, 1]) d.fill([[q * mw * 0.6 - 3, my + mh * 0.75], [q * mw * 0.6 + 3, my + mh * 0.75], [q * mw * 0.6, my - 3]], 'tooth', { sh: false });
      }
      // arms
      for (const s of [-1, 1]) {
        d.save(); d.scale(s, 1); d.translate(bw * 0.86, cy + 2); d.rotate(armA * s * -1 + 0.2);
        if (P.arms === 'claws') { d.fill(G.capsule(0, 0, 10, 22, 8, 7), 'body'); for (let k = -1; k <= 1; k++) d.fill([[10 + k * 5 - 2.4, 27], [10 + k * 6.5, 35], [10 + k * 5 + 2.4, 27]], 'claw', { sh: false }); d.circ(10, 24, 7.5, 'body'); }
        else if (P.arms === 'stubby') d.fill(G.ell(4, 8, 7, 11, -0.5), 'body');
        else if (P.arms === 'tentacles') { const w = Math.sin(t * 3 + s) * 4; d.fill(G.ribbon(G.smooth([[0, 0], [8, 8 + w], [6, 20], [14, 28 - w], [20, 26]], false, 4), 11, 3), 'body2'); }
        d.restore();
      }
      d.restore();
    },
  });

  /* ======================= FLYER ======================= */
  function wing(d, type, flap) {
    if (type === 'bat' || type === 'dragon') {
      const tip = [[0, -2], [9, -12], [20, -16], [31, -11], [33, -2]];
      const pts = tip.slice(); const sc = [[33, -2], [25, 3], [16, 1], [7, 5], [0, 5]];
      for (let i = 0; i < sc.length - 1; i++) pts.push(...G.quad(sc[i], [(sc[i][0] + sc[i + 1][0]) / 2, (sc[i][1] + sc[i + 1][1]) / 2 - 5], sc[i + 1], 4).slice(1));
      d.fill(pts, 'wing');
      d.line([[0, 0], [20, -15], [31, -11]], 1.3, 'bone', { ol: false });
      d.line([[20, -15], [24, 1]], 1, 'bone', { ol: false });
    } else if (type === 'bird') {
      d.fill(G.smooth([[0, -4], [10, -11], [22, -11], [32, -7], [27, -3], [31, 1], [24, 1], [26, 5], [18, 4], [8, 6], [0, 5]], true, 3), 'wing');
      d.line(G.smooth([[6, -3], [16, -5], [24, -4]], false, 3), 1.2, 'bone', { ol: false });
    } else {
      d.fill(G.ell(14, -8, 13, 6.5, -0.45), 'wing');
      d.fill(G.ell(11, 3, 10, 4.8, 0.35), 'wing');
      d.line([[2, -2], [24, -13]], 1, 'bone', { ol: false });
    }
  }
  LAB.def({
    id: 'flyer', cat: 'creatures', name: 'Flyer', box: [92, 64], px: 1.75, lw: 2.2, fx: 'poof', dur: { idle: 1.6, move: 0.8 },
    blurb: 'Hovering creature with flapping wings: bat, bird, bug or tiny dragon.',
    params: [
      { k: 'type', t: 'enum', o: ['bat', 'bird', 'bug', 'dragon'] },
      { k: 'color', t: 'color' },
      { k: 'wingColor', t: 'color' },
      { k: 'size', t: 'num', min: 0.85, max: 1.15, step: 0.05, d: 1 },
      { k: 'eyeSize', t: 'num', min: 0.8, max: 1.3, step: 0.05, d: 1 },
      { k: 'legs', t: 'bool', p: 0.6 },
    ],
    tweak(P, r) { if (P.type === 'bug') P.wingColor = 'sky'; },
    build(P, A, d) {
      const c = PAL[P.color], t = A.t, st = A.state, ty = P.type;
      const wc = ty === 'bug' ? '#d9f4ff' : ty === 'bird' ? col.shift(c, -0.08) : col.mix(PAL[P.wingColor], c, 0.35);
      d.pal = { body: c, body2: col.shift(c, -0.15), wing: wc, bone: col.shift(wc, -0.3), belly: col.mix(c, '#fff3da', 0.7), eye: '#fff', pupil: PAL.ink, beak: PAL.orange, horn: PAL.cream, mouth: '#5b2333' };
      const rate = st === 'move' ? 3 / 0.8 : 4 / 1.6, ph = t * rate * TAU, flap = Math.sin(ph);
      const bob = -flap * 3 + (st === 'move' ? 0 : Math.sin((t / 1.6) * TAU) * 2);
      d.save(); d.scale(P.size); d.translate(0, bob + 2);
      if (st === 'move') d.rotate(0.12);
      const bw = ty === 'bug' ? 11 : 13, bh = ty === 'bug' ? 14 : 13;
      // wings (behind)
      for (const s of [-1, 1]) { d.save(); d.scale(s, 1); d.translate(bw * 0.6, -3); d.rotate(-flap * 0.7 - 0.1); if (st === 'hit') d.rotate(0.6); wing(d, ty, flap); d.restore(); }
      if (ty === 'bird') for (const a of [-0.35, 0, 0.35]) { d.save(); d.translate(0, bh * 0.7); d.rotate(a); d.fill(G.ell(0, 7, 3.4, 8), 'body2'); d.restore(); }
      if (ty === 'bug') d.fill([[-3, bh * 0.85], [0, bh * 1.35], [3, bh * 0.85]], PAL.ink);
      if (ty === 'dragon') d.fill(G.ribbon(G.smooth([[4, bh * 0.6], [12, bh * 0.9], [16, bh * 0.5], [20, bh * 0.6]], false, 3), 5, 1.5), 'body');
      // legs
      if (P.legs) for (const s of [-1, 1]) {
        if (ty === 'bug') for (const k of [0, 1]) d.line([[s * 5, 4 + k * 5], [s * 12, 7 + k * 6 + flap], [s * 13, 12 + k * 6]], 1.4, PAL.ink, { ol: false });
        else d.line([[s * 4, bh - 1], [s * 4.5, bh + 6], [s * 6.5, bh + 8]], 1.6, ty === 'bird' ? PAL.orange : 'body2', { ol: false });
      }
      // ears / horns
      if (ty === 'bat') for (const s of [-1, 1]) d.fill([[s * 3, -bh * 0.75], [s * 9, -bh * 1.45], [s * 11, -bh * 0.5]], 'body');
      if (ty === 'dragon') for (const s of [-1, 1]) d.fill([[s * 4, -bh * 0.8], [s * 8, -bh * 1.5], [s * 10, -bh * 0.6]], 'horn');
      if (ty === 'bug') for (const s of [-1, 1]) { d.line(G.quad([s * 3, -bh * 0.8], [s * 4, -bh * 1.5], [s * 9, -bh * 1.7]), 1.3, PAL.ink, { ol: false }); d.circ(s * 9, -bh * 1.7, 2.2, 'body2'); }
      // body
      const B = G.ell(0, 0, bw, bh);
      d.fill(B, 'body');
      if (ty === 'bug') for (let i = 0; i < 2; i++) d.fill(G.clip(G.box(-20, 3 + i * 5.5, 20, 5.6 + i * 5.5), B), PAL.ink, { ol: false, sh: false });
      else d.fill(G.clip(G.ell(0, bh * 0.55, bw * 0.65, bh * 0.6), B), 'belly', { ol: false });
      d.ell(-bw * 0.4, -bh * 0.5, bw * 0.22, bh * 0.12, '#fff', { hl: true }, -0.6);
      const es = 4.6 * P.eyeSize, blink = st !== 'move' && t % 1.6 > 1.45;
      for (const s of [-1, 1]) eye(d, s * bw * 0.4, -bh * 0.15, es, st === 'hit' ? 'hit' : blink ? 'blink' : 'normal', [st === 'move' ? 1 : 0, 0], { side: -s });
      if (ty === 'bird') d.fill([[-3.5, bh * 0.2], [3.5, bh * 0.2], [0, bh * 0.2 + 6]], 'beak');
      else if (ty === 'bat') { d.line(G.arc(0, bh * 0.25, 3.5, 2.5, 0.15 * Math.PI, 0.85 * Math.PI), 1.4, 'mouth', { ol: false }); for (const s of [-1, 1]) d.fill([[s * 1.2, bh * 0.4], [s * 3.2, bh * 0.36], [s * 2.3, bh * 0.55]], '#fff', { sh: false }); }
      else d.line(G.arc(0, bh * 0.22, 3, 2.4, 0.2 * Math.PI, 0.8 * Math.PI), 1.4, 'mouth', { ol: false });
      d.restore();
    },
  });

  /* ======================= SWIMMER ======================= */
  LAB.def({
    id: 'swimmer', cat: 'creatures', name: 'Swimmer', box: [84, 60], px: 1.75, lw: 2.2, fx: 'poof',
    blurb: 'Side-view sea creature: fish (fins/tail/stripe options), pufferfish or jellyfish.',
    params: [
      { k: 'type', t: 'enum', o: ['fish', 'fish', 'puffer', 'jelly'] },
      { k: 'color', t: 'color' },
      { k: 'accent', t: 'color' },
      { k: 'length', t: 'num', min: 0.8, max: 1.25, step: 0.05, d: 1 },
      { k: 'height', t: 'num', min: 0.7, max: 1.3, step: 0.05, d: 1 },
      { k: 'tail', t: 'enum', o: ['fork', 'round', 'moon'] },
      { k: 'dorsal', t: 'enum', o: ['fin', 'sail', 'spiky', 'none'] },
      { k: 'stripes', t: 'int', min: 0, max: 3 },
    ],
    build(P, A, d) {
      const c = PAL[P.color], ac = PAL[P.accent], t = A.t, st = A.state, ty = P.type;
      d.pal = { body: c, body2: col.shift(c, -0.15), fin: col.mix(ac, c, 0.25), belly: col.mix(c, '#fffbe8', 0.65), stripe: col.mix(ac, '#ffffff', 0.15), eye: '#fff', pupil: PAL.ink, mouth: '#5b2333', spike: col.mix(c, '#fff8e0', 0.5) };
      const sp = st === 'move' ? 2.5 : 1, ph = t * TAU * (st === 'move' ? 1 / 0.4 : 1 / 0.8);
      const bob = Math.sin((t / 1.6) * TAU) * 2;
      d.save(); d.translate(0, bob);
      const blink = st !== 'move' && t % 1.6 > 1.45, ek = st === 'hit' ? 'hit' : blink ? 'blink' : 'normal';
      if (ty === 'jelly') {
        const pulse = st === 'move' ? Math.sin(ph) : Math.sin(ph * 0.5) * 0.6, w = 20 * P.length, h = 16 * P.height;
        d.translate(0, -6 - pulse * 2);
        for (let i = 0; i < 5; i++) { const x = (i - 2) * w * 0.35, pts = []; for (let k = 0; k <= 6; k++) pts.push([x + Math.sin(ph + i + k * 0.9) * 2.5 * (k / 6), 4 + k * 4.4 * (1 + pulse * 0.08)]); d.fill(G.ribbon(pts, 3.4, 1.2), i % 2 ? 'fin' : 'body2'); }
        const dome = G.arc(0, 4, w * (1 - pulse * 0.08), h * (1 + pulse * 0.1), Math.PI, TAU, 24);
        const bot = []; for (let i = 0; i <= 8; i++) { const x = w * (1 - pulse * 0.08) * (1 - (i / 8) * 2); bot.push([x, 4 + (i % 2 ? 3 : 0)]); }
        d.fill(dome.concat(bot.slice(1, -1)), 'body');
        d.ell(-w * 0.45, -h * 0.35 + 4, w * 0.2, h * 0.14, '#fff', { hl: true }, -0.5);
        for (const s of [-1, 1]) eye(d, s * w * 0.32, -2, 3.6, ek, [0, 0], { side: -s });
        d.line(G.arc(0, 0.5, 2.6, 2, 0.2 * Math.PI, 0.8 * Math.PI), 1.3, 'mouth', { ol: false });
        d.restore(); return;
      }
      if (ty === 'puffer') {
        const inflate = 1 + (st === 'hit' ? 0.25 : Math.max(0, Math.sin(ph * 0.5)) * 0.08), R0 = 17 * inflate * P.height;
        d.translate(-2, 0);
        d.save(); d.translate(-R0 + 1, 0); d.rotate(Math.sin(ph) * 0.35); d.fill([[2, 0], [-9, -8], [-7, 0], [-9, 8]], 'fin'); d.restore();
        for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; d.fill([[Math.cos(a - 0.12) * R0 * 0.92, Math.sin(a - 0.12) * R0 * 0.92], [Math.cos(a) * (R0 + 6), Math.sin(a) * (R0 + 6)], [Math.cos(a + 0.12) * R0 * 0.92, Math.sin(a + 0.12) * R0 * 0.92]], 'spike', { sh: false }); }
        const B = G.ell(0, 0, R0, R0 * 0.95);
        d.fill(B, 'body');
        d.fill(G.clip(G.ell(0, R0 * 0.55, R0 * 0.85, R0 * 0.55), B), 'belly', { ol: false });
        for (let i = 0; i < 5; i++) { const a = -2.4 + i * 0.4; d.circ(Math.cos(a) * R0 * 0.6, Math.sin(a) * R0 * 0.55, 1.6, 'body2', { ol: false, sh: false }); }
        d.ell(-R0 * 0.4, -R0 * 0.55, R0 * 0.2, R0 * 0.1, '#fff', { hl: true }, -0.5);
        d.save(); d.translate(2, 6); d.rotate(Math.sin(ph * 1.5) * 0.4); d.fill(G.ell(4, 0, 5, 3), 'fin'); d.restore();
        eye(d, R0 * 0.45, -R0 * 0.25, 4.8, ek, [1, 0], { side: -1 });
        d.ell(R0 * 0.9, R0 * 0.12, 2.2, 2.6, 'mouth', { sh: false });
        d.restore(); return;
      }
      // fish
      const L = 28 * P.length, H = 15 * P.height, wig = Math.sin(ph) * 0.06 * sp;
      d.skewX(0); d.rotate(wig * 0.4);
      const tailBase = [-L * 0.9, 0];
      d.save(); d.translate(tailBase[0] + 2, 0); d.rotate(Math.sin(ph) * 0.38);
      if (P.tail === 'fork') d.fill([[2, 0], [-12, -12], [-8, 0], [-12, 12]], 'fin');
      else if (P.tail === 'round') d.fill(G.ell(-7, 0, 9, 9).filter((p) => p[0] < -1).concat([[2, 3], [2, -3]]), 'fin');
      else d.fill(G.smooth([[2, 0], [-6, -6], [-14, -14], [-9, 0], [-14, 14], [-6, 6]], true, 3), 'fin');
      d.restore();
      if (P.dorsal === 'fin') d.fill([[-L * 0.35, -H * 0.85], [-L * 0.05, -H * 1.55], [L * 0.25, -H * 0.9]], 'fin');
      else if (P.dorsal === 'sail') d.fill(G.smooth([[-L * 0.55, -H * 0.7], [-L * 0.3, -H * 1.75], [L * 0.15, -H * 1.6], [L * 0.35, -H * 0.85]], true, 4), 'fin');
      else if (P.dorsal === 'spiky') for (let i = 0; i < 4; i++) { const x = -L * 0.4 + i * L * 0.2; d.fill([[x - 3, -H * 0.85], [x + 1, -H * 1.5], [x + 4, -H * 0.85]], 'fin'); }
      d.fill([[-L * 0.1, H * 0.85], [-L * 0.25, H * 1.35], [L * 0.15, H * 0.85]], 'fin');
      const B = G.smooth([[L, 0], [L * 0.6, -H * 0.85], [0, -H], [-L * 0.6, -H * 0.7], [-L * 0.92, 0], [-L * 0.6, H * 0.7], [0, H], [L * 0.6, H * 0.85]], true, 5);
      d.fill(B, 'body');
      d.fill(G.clip(G.ell(L * 0.05, H * 0.75, L * 0.85, H * 0.5), B), 'belly', { ol: false });
      for (let i = 0; i < P.stripes; i++) { const x = L * 0.2 - i * L * 0.42; d.fill(G.clip(G.box(x - 3.2, -H * 2, x + 3.2, H * 2), B), 'stripe', { ol: false, sh: false }); }
      d.ell(-L * 0.1, -H * 0.55, L * 0.25, H * 0.12, '#fff', { hl: true }, -0.1);
      d.save(); d.translate(L * 0.2, H * 0.35); d.rotate(Math.sin(ph * 1.3) * 0.4 + 0.5); d.fill(G.smooth([[1, 0], [-4, -3], [-10, -1], [-9, 2], [-4, 2.5]], true, 3), 'fin'); d.restore();
      eye(d, L * 0.55, -H * 0.2, 4.6, ek, [1, 0], { side: -1 });
      d.line(G.arc(L * 0.8, H * 0.15, 3, 2.5, 0.4 * Math.PI, 0.95 * Math.PI), 1.4, 'mouth', { ol: false });
      if (st === 'idle') for (let i = 0; i < 2; i++) { const q = ((t / 1.6) + i * 0.5) % 1; d.circ(L * 1.05 + Math.sin(q * 9) * 2, -q * 26, 1.5 + q * 1.5, '#e8fbff', { sh: false }); }
      d.restore();
    },
  });
})();
