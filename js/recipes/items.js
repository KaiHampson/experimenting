/* Items & pickups: coin (spin), gem (cuts & facets), power-up (container + icon), crate (wood/metal/mystery/barrel/gift/chest). */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;

  /* ======================= COIN ======================= */
  const METALS = { gold: ['#ffc533', '#e8962a'], silver: ['#d6dde8', '#9aa4b8'], bronze: ['#e09a5c', '#a8653a'], ruby: ['#ff5d73', '#c22a4a'], emerald: ['#4fd68a', '#239a5c'], sapphire: ['#5ea8ff', '#3a5fd0'] };
  LAB.def({
    id: 'coin', cat: 'items', name: 'Coin', box: [36, 36], px: 1, lw: 1.5, fx: 'collect', states: ['idle', 'destroyed'], stateNames: { idle: 'spin', destroyed: 'collect' }, dur: { idle: 1.2 }, frames: { idle: 10 },
    blurb: 'Spinning coin (classic scale-X spin) with metal, symbol and rim variants.',
    showcase: { k: 'metal', v: Object.keys(METALS), label: 'Metals' },
    params: [
      { k: 'metal', t: 'enum', o: Object.keys(METALS) },
      { k: 'symbol', t: 'enum', o: ['star', 'heart', 'crown', 'number', 'ring', 'bolt'] },
      { k: 'rim', t: 'enum', o: ['plain', 'dots', 'ridged'] },
      { k: 'value', t: 'int', min: 1, max: 9, d: 1 },
    ],
    build(P, A, d) {
      const [m1, m2] = METALS[P.metal];
      d.pal = { metal: m1, metal2: m2, metal3: col.mix(m1, '#ffffff', 0.45), edge: col.shift(m2, -0.1) };
      const ang = A.T * TAU, cs = Math.cos(ang), k = Math.max(Math.abs(cs), 0.12), R = 15;
      const bob = Math.sin(A.T * TAU) * 1.2;
      d.save(); d.translate(0, bob);
      d.fill(G.ell(Math.sin(ang) * 2.6, 0, R * k + 0.5, R), 'edge');
      d.save(); d.scale(k, 1);
      d.circ(0, 0, R, cs > 0 ? 'metal' : 'metal2');
      d.circ(0, 0, R * 0.74, cs > 0 ? 'metal2' : 'edge', { ol: false });
      d.circ(0, 0, R * 0.66, cs > 0 ? 'metal' : 'metal2', { ol: false });
      if (P.rim === 'dots') for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; d.circ(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 0.9, 'metal3', { ol: false, sh: false }); }
      else if (P.rim === 'ridged') for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; d.line([[Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78], [Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95]], 0.8, 'metal2', { ol: false }); }
      if (cs > 0) {
        if (P.symbol === 'number') d.text(String(P.value), 0, 0, 10, 2.2, 'metal2', { ol: false });
        else if (P.symbol === 'ring') d.line(G.ell(0, 0, 4.5, 4.5).concat([[4.5, 0]]), 2.4, 'metal2', { ol: false });
        else { d.save(); d.scale(1, 1); d.pen = null; const sub = new LAB.Pen(); LAB.icon(sub, P.symbol, 6); d.restore(); sub.shapes.forEach((s) => { s.c = 'metal2'; s.ol = false; s.sh = false; }); d.save(); d.add(sub.shapes.map((s) => Object.assign(s, s.p ? { p: s.p.map((q) => d.pt(q[0], q[1])) } : { l: s.l.map((q) => d.pt(q[0], q[1])) }))); d.restore(); }
      }
      d.fill(G.clip(G.ell(0, 0, R, R), [[-R, -R * 0.2], [-R * 0.2, -R], [R * 0.1, -R], [-R, R * 0.1]]), '#fff', { hl: true });
      d.restore(); d.restore();
    },
  });

  /* ======================= GEM ======================= */
  LAB.def({
    id: 'gem', cat: 'items', name: 'Gem', box: [36, 36], px: 1, lw: 1.5, fx: 'collect', states: ['idle', 'destroyed'], stateNames: { destroyed: 'collect' },
    blurb: 'Cut gems with light/dark facets: round brilliant, emerald cut, heart, pear, side-view diamond.',
    showcase: { k: 'cut', v: ['round', 'emerald', 'heart', 'pear', 'diamond'], label: 'Cuts' },
    params: [
      { k: 'cut', t: 'enum', o: ['round', 'emerald', 'heart', 'pear', 'diamond'] },
      { k: 'color', t: 'color', o: ['red', 'sky', 'green', 'purple', 'pink', 'yellow', 'teal', 'orange'] },
      { k: 'size', t: 'num', min: 0.85, max: 1.1, step: 0.05, d: 1 },
    ],
    build(P, A, d) {
      const c = PAL[P.color];
      d.pal = { g: c, g2: col.shift(c, -0.14), g3: col.shift(c, 0.12), g4: col.mix(c, '#ffffff', 0.6), g1: col.shift(c, -0.26) };
      const bob = Math.sin(A.T * TAU) * 1.5, no = { ol: false, sh: false };
      d.save(); d.translate(0, bob); d.scale(P.size);
      const facetFan = (outer, inner, cols) => { for (let i = 0; i < outer.length; i++) { const j = (i + 1) % outer.length; d.fill([outer[i], outer[j], inner[j], inner[i]], cols[i % cols.length], no); } };
      if (P.cut === 'round') { const O = G.reg(0, 0, 14, 8, -Math.PI / 8), I = G.reg(0, 0, 7, 8, -Math.PI / 8); d.fill(O, 'g'); facetFan(O, I, ['g3', 'g4', 'g3', 'g', 'g2', 'g1', 'g2', 'g']); d.fill(I, 'g3', no); }
      else if (P.cut === 'emerald') { const O = G.roundPoly([[-10, -13], [10, -13], [13, -10], [13, 10], [10, 13], [-10, 13], [-13, 10], [-13, -10]], 0), I = [[-6, -8], [6, -8], [8, -6], [8, 6], [6, 8], [-6, 8], [-8, 6], [-8, -6]]; d.fill(O, 'g'); facetFan(O, I, ['g4', 'g3', 'g', 'g2', 'g1', 'g2', 'g', 'g3']); d.fill(I, 'g3', no); }
      else if (P.cut === 'heart') { const O = G.heart(0, 1, 15, 32), I = G.heart(0, 0.5, 8, 32); d.fill(O, 'g'); d.fill(G.clip(O, G.box(0, -30, 30, 30)), 'g2', no); d.fill(I, 'g3', no); d.fill(G.clip(I, G.box(0, -30, 30, 30)), 'g', no); }
      else if (P.cut === 'pear') { const O = [[0, -15]].concat(G.arc(0, 4, 10, 10, -0.15 * Math.PI + 0, 1.15 * Math.PI + 0, 16).map(([x, y]) => [x, y])).map(([x, y], i, a) => [x, y]); const ring = G.smooth([[0, -15], [8, -2], [10, 6], [5, 13], [-5, 13], [-10, 6], [-8, -2]], true, 4); const I = G.sc(ring, 0.5, 0.5, 0, 2); d.fill(ring, 'g'); facetFan(G.smooth([[0, -15], [8, -2], [10, 6], [5, 13], [-5, 13], [-10, 6], [-8, -2]], true, 1), G.sc(G.smooth([[0, -15], [8, -2], [10, 6], [5, 13], [-5, 13], [-10, 6], [-8, -2]], true, 1), 0.5, 0.5, 0, 2), ['g3', 'g', 'g2', 'g1', 'g2', 'g4', 'g4']); d.fill(I, 'g3', no); }
      else { const crown = [[-14, -3], [-8, -11], [8, -11], [14, -3]], pav = [[-14, -3], [14, -3], [0, 14]]; d.fill(G.roundPoly([[-14, -3], [-8, -11], [8, -11], [14, -3], [0, 14]], 0.5), 'g'); d.fill([[-14, -3], [-8, -11], [-4, -3]], 'g4', no); d.fill([[-4, -3], [-8, -11], [0, -11]], 'g3', no); d.fill([[-4, -3], [0, -11], [4, -3]], 'g', no); d.fill([[4, -3], [0, -11], [8, -11]], 'g', no); d.fill([[4, -3], [8, -11], [14, -3]], 'g2', no); d.fill([[-14, -3], [-4, -3], [0, 14]], 'g3', no); d.fill([[-4, -3], [4, -3], [0, 14]], 'g', no); d.fill([[4, -3], [14, -3], [0, 14]], 'g1', no); }
      const sp = (A.T * 1.4) % 1;
      if (sp < 0.45) { const k = Math.sin((sp / 0.45) * Math.PI) * 6; d.fill(G.star(-5, -6, k, k * 0.22, 4), '#ffffff', { gl: true }); }
      d.restore();
    },
  });

  /* ======================= POWER-UP ======================= */
  LAB.def({
    id: 'powerup', cat: 'items', name: 'Power-up', box: [42, 42], px: 1.1, lw: 1.6, fx: 'collect', states: ['idle', 'destroyed'], stateNames: { destroyed: 'collect' },
    blurb: 'Container × icon × colour. Pulsing ring + bob in idle; burst on collect.',
    params: [
      { k: 'icon', t: 'enum', o: ['bolt', 'heart', 'star', 'shield', 'speed', 'magnet', 'clock', 'bomb', 'x2', 'gift', 'crown', 'dice'] },
      { k: 'container', t: 'enum', o: ['bubble', 'badge', 'hex', 'capsule', 'shield'] },
      { k: 'color', t: 'color' },
    ],
    build(P, A, d) {
      const c = PAL[P.color], T = A.T;
      const ic = { bolt: 'yellow', heart: 'red', star: 'yellow', shield: 'sky', speed: 'orange', magnet: 'red', clock: 'sky', bomb: 'grey', x2: 'pink', gift: 'pink', crown: 'gold', dice: 'red' }[P.icon];
      d.pal = { box: c, box2: col.shift(c, -0.15), box3: col.mix(c, '#ffffff', 0.55), icon: PAL[ic], icon2: col.shift(PAL[ic], -0.18), white: '#fffaf0', dark: PAL.ink, ring: col.mix(c, '#ffffff', 0.4) };
      const bob = Math.sin(T * TAU) * 2, q = (T * 1.5) % 1;
      if (q < 0.7) { const rr = 15 + q * 10; d.line(G.ell(0, bob, rr, rr).concat([[rr, bob]]), 2 * (1 - q / 0.7) + 0.3, 'ring', { gl: true }); }
      d.save(); d.translate(0, bob);
      let C;
      if (P.container === 'bubble') C = G.ell(0, 0, 16, 16);
      else if (P.container === 'badge') C = G.rrect(-15, -15, 30, 30, 7);
      else if (P.container === 'hex') C = G.reg(0, 0, 17, 6, 0);
      else if (P.container === 'capsule') C = G.rrect(-18, -13, 36, 26, 13);
      else C = G.roundPoly([[0, -17], [15, -11], [14, 4], [0, 17], [-14, 4], [-15, -11]], 3);
      d.fill(C, 'box');
      d.fill(G.sc(C, 0.8, 0.8), 'box3', { ol: false });
      d.save(); d.rotate(Math.sin(T * TAU * 2) * 0.08); LAB.icon(d, P.icon, 9.5); d.restore();
      d.fill(G.clip(G.sc(C, 0.92, 0.92), G.halfPlane(-20, -2, 6, -20)), '#fff', { hl: true });
      d.restore();
    },
  });

  /* ======================= CRATE ======================= */
  LAB.def({
    id: 'crate', cat: 'items', name: 'Crate / container', box: [46, 46], px: 1.2, lw: 1.8, fx: 'shatter', states: ['idle', 'hit', 'destroyed'],
    blurb: 'Breakables: wooden crate, metal crate, mystery box, barrel, explosive barrel, gift box, treasure chest.',
    showcase: { k: 'type', v: ['wood', 'metal', 'mystery', 'barrel', 'explosive', 'gift', 'chest'], label: 'Seven types, one recipe' },
    params: [
      { k: 'type', t: 'enum', o: ['wood', 'metal', 'mystery', 'barrel', 'explosive', 'gift', 'chest'] },
      { k: 'color', t: 'color' },
      { k: 'ribbon', t: 'color' },
    ],
    build(P, A, d) {
      const t = A.t, T = A.T, c = PAL[P.color], rc = PAL[P.ribbon];
      d.pal = { wood: PAL.tan, wood2: col.shift(PAL.tan, -0.18), wood3: PAL.bark, metal: PAL.steel, metal2: col.shift(PAL.steel, -0.2), box: c, box2: col.shift(c, -0.16), box3: col.mix(c, '#fff', 0.35), rib: rc, rib2: col.shift(rc, -0.15), haz: PAL.yellow, red: PAL.red, gold: PAL.gold, dark: PAL.ink, white: '#fffaf0' };
      const s = 19, gy = 20, no = { ol: false, sh: false }, ty = P.type;
      d.save();
      if (ty === 'mystery') d.translate(0, -Math.abs(Math.sin(T * TAU)) * 2.5);
      if (ty === 'gift') { d.translate(0, gy); d.rotate(Math.sin(T * TAU * 2) * 0.05); d.translate(0, -gy); }
      if (ty === 'wood') {
        d.rect(-s, -s + 1, 2 * s, 2 * s - 1, 'wood', {}, 1.5);
        for (const y of [-6, 6]) d.line([[-s + 4, y], [s - 4, y]], 0.9, 'wood2', no);
        d.fill(G.clip(G.ribbon([[-s + 3, s - 4], [s - 3, -s + 5]], 6, 6, false), G.box(-s + 4, -s + 5, s - 4, s - 4)), 'wood');
        d.line([[-s + 3, -s + 3], [s - 3, -s + 3], [s - 3, s - 3], [-s + 3, s - 3], [-s + 3, -s + 3]], 0.01, 'wood2', no);
        for (const [x, y] of [[-s + 2.6, -s + 3.6], [s - 2.6, -s + 3.6], [-s + 2.6, s - 2.6], [s - 2.6, s - 2.6]]) d.circ(x, y, 1.1, 'metal2', no);
        d.fill(G.box(-s, -s + 1, -s + 4.5, s), 'wood2', no); d.fill(G.box(s - 4.5, -s + 1, s, s), 'wood2', no);
        d.fill(G.box(-s, -s + 1, s, -s + 5.5), 'wood3', { ol: false, sh: false, a: 0.5 }); d.fill(G.box(-s, s - 4.5, s, s), 'wood2', no);
      } else if (ty === 'metal') {
        d.rect(-s, -s + 1, 2 * s, 2 * s - 1, 'metal', {}, 2.5);
        d.rect(-s + 5, -s + 6, 2 * s - 10, 2 * s - 11, 'metal2', { sh: false }, 1.5);
        const band = G.box(-s + 5, -3, s - 5, 4);
        d.fill(band, 'haz', { ol: false, sh: false });
        for (let i = -4; i < 5; i++) d.fill(G.clip([[i * 5, -3], [i * 5 + 2.5, -3], [i * 5 - 1, 4], [i * 5 - 3.5, 4]], band), 'dark', no);
        for (const [x, y] of [[-s + 2.6, -s + 3.6], [s - 2.6, -s + 3.6], [-s + 2.6, s - 2.6], [s - 2.6, s - 2.6]]) d.circ(x, y, 1.3, 'metal2');
      } else if (ty === 'mystery') {
        const B = G.rrect(-s, -s + 1, 2 * s, 2 * s - 1, 3);
        d.fill(B, 'box');
        d.fill(G.clip(B, G.halfPlane(-s, s, s, -s)), 'box3', no);
        d.rect(-s + 4, -s + 5, 2 * s - 8, 2 * s - 9, 'box', { sh: false }, 2);
        for (const [x, y] of [[-s + 2.5, -s + 3.5], [s - 2.5, -s + 3.5], [-s + 2.5, s - 2.5], [s - 2.5, s - 2.5]]) d.circ(x, y, 1, 'box2', no);
        const k = 1 + Math.sin(T * TAU * 2) * 0.06;
        d.save(); d.scale(k); d.text('?', 0, 1, 20, 4.2, 'white'); d.restore();
      } else if (ty === 'barrel' || ty === 'explosive') {
        const B = G.smooth([[-s + 3, -s + 1], [s - 3, -s + 1], [s, 0], [s - 3, s], [-s + 3, s], [-s, 0]], true, 4);
        d.fill(B, ty === 'barrel' ? 'wood' : 'red');
        if (ty === 'barrel') for (const x of [-7, 0, 7]) d.line([[x, -s + 3], [x * 1.12, 0], [x, s - 2]], 0.9, 'wood2', no);
        for (const y of [-s + 6, s - 6]) d.fill(G.clip(G.box(-30, y - 2, 30, y + 2), B), 'metal2', { ol: false, sh: false });
        if (ty === 'explosive') { d.fill(G.clip(G.box(-30, -6, 30, 6), B), 'haz', no); d.fill(G.roundPoly([[0, -5], [5, 4], [-5, 4]], 1), 'dark', no); d.line([[0, -2], [0, 1]], 1.2, 'haz', no); const f = Math.floor(t * 12) % 2; d.fill(G.star(0, -s - 1, f ? 4 : 3, 1.4, 6, t * 3), 'haz', { gl: true }); }
        d.ell(-s * 0.55, -s * 0.4, 2.2, 5, '#fff', { hl: true }, 0.2);
      } else if (ty === 'gift') {
        d.rect(-s + 2, -s + 10, 2 * s - 4, 2 * s - 10, 'box');
        d.fill(G.box(-3, -s + 10, 3, s), 'rib', { ol: false });
        d.rect(-s, -s + 4, 2 * s, 8, 'box', {}, 1.5);
        d.fill(G.box(-3, -s + 4, 3, -s + 12), 'rib', { ol: false });
        const w = Math.sin(T * TAU * 2) * 0.1;
        for (const q of [-1, 1]) { d.save(); d.translate(0, -s + 4); d.rotate(q * (0.5 + w)); d.ell(q * 6, -2, 6.5, 3.6, 'rib'); d.ell(q * 6, -2, 3, 1.4, 'rib2', no); d.restore(); }
        d.circ(0, -s + 3.5, 2.8, 'rib');
      } else {
        const open = (Math.sin(T * TAU) * 0.5 + 0.5) * 0.25;
        d.rect(-s, -3, 2 * s, s + 3, 'wood', {}, 1.5);
        if (open > 0.05) d.fill(G.ell(0, -3, s * 0.8, 3 + open * 14), 'gold', { gl: true });
        d.save(); d.translate(0, -3); d.translate(0, 0); d.scale(1, 1 - open);
        d.fill(G.arc(0, 0, s, 12, Math.PI, TAU, 14), 'wood');
        for (const x of [-s + 5, s - 5]) d.fill(G.clip(G.box(x - 2.2, -14, x + 2.2, 0), G.arc(0, 0, s, 12, Math.PI, TAU, 14)), 'gold', no);
        d.restore();
        for (const x of [-s + 5, s - 5]) d.fill(G.box(x - 2.2, -3, x + 2.2, s), 'gold', no);
        d.line([[-s, -3], [s, -3]], 1, 'wood2', no);
        d.rect(-3.5, -4, 7, 7, 'gold', {}, 1); d.circ(0, -1, 1, 'dark', no);
      }
      d.restore();
    },
  });
})();
