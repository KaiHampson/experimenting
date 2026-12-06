/* Buildings & structures (front view): house/shop, tower (castle, lighthouse, spire, windmill). */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;
  const WALLS = ['cream', 'tan', 'white', 'sky', 'pink', 'lime', 'yellow', 'orange', 'teal', 'grey'];
  const ROOFS = ['red', 'blue', 'purple', 'green', 'brown', 'slate', 'orange', 'teal'];
  const SIGNS = ['SHOP', 'CAFE', 'INN', 'TOYS', 'PIZZA', 'BAKE', 'GAMES', 'TEA'];

  LAB.def({
    id: 'house', cat: 'buildings', name: 'House / shop', box: [100, 104], px: 1.6, lw: 2, fx: 'shatter', states: ['idle', 'hit', 'destroyed'],
    blurb: 'Front-view building: floors, roof style, windows, door, chimney, shop awning with sign.',
    params: [
      { k: 'width', t: 'num', min: 0.8, max: 1.2, step: 0.05, d: 1 },
      { k: 'floors', t: 'int', min: 1, max: 3, d: 2 },
      { k: 'roof', t: 'enum', o: ['gable', 'flat', 'hip', 'dome'] },
      { k: 'wall', t: 'color', o: WALLS },
      { k: 'roofColor', t: 'color', o: ROOFS },
      { k: 'windows', t: 'int', min: 1, max: 3, d: 2 },
      { k: 'shutters', t: 'bool', p: 0.4 },
      { k: 'chimney', t: 'bool', p: 0.5 },
      { k: 'shop', t: 'bool', p: 0.4 },
    ],
    tweak(P, r) { if (P.roof === 'dome' && r.chance(0.5)) P.roof = 'gable'; },
    build(P, A, d) {
      const t = A.t, r = rng(P.seed), wc = PAL[P.wall], rc = PAL[P.roofColor];
      d.pal = { wall: wc, wall2: col.shift(wc, -0.1), roof: rc, roof2: col.shift(rc, -0.16), glass: PAL.glass, frame: '#fdf8ee', door: PAL.brown, accent: PAL[r.pick(LAB.HUES)], awn: PAL[r.pick(['red', 'green', 'blue', 'orange', 'pink', 'teal'])], sign: PAL.cream, light: '#ffe58a', smoke: '#d8d3e0', brick: PAL.red, plant: PAL.leaf };
      const gy = 50, fh = 22, W = 62 * P.width, x0 = -W / 2, top = gy - P.floors * fh;
      const fl = P.floors;
      // chimney + smoke (behind roof)
      if (P.chimney && P.roof !== 'dome') {
        const cx = W * 0.28, ch = P.roof === 'flat' ? 10 : 20;
        for (let k = 0; k < 3; k++) { const q = ((t * 0.7) + k / 3) % 1; d.circ(cx + q * 8 + Math.sin(q * 6) * 2, top - ch - 6 - q * 22, 2.4 + q * 4, 'smoke', { sh: false }); }
        d.rect(cx - 4.5, top - ch - 4, 9, ch + 6, 'brick', {}, 1);
        d.rect(cx - 6, top - ch - 6, 12, 4, 'wall2', {}, 1);
      }
      // roof
      if (P.roof === 'gable') { const R = [[x0 - 7, top + 2], [0, top - 28], [-x0 + 7, top + 2]]; d.fill(R, 'roof'); for (let k = 1; k < 4; k++) d.line([[x0 - 7 + k * 6.5, top + 2 - k * 7.5], [-x0 + 7 - k * 6.5, top + 2 - k * 7.5]], 1, 'roof2', { ol: false }); d.circ(0, top - 9, 5, 'glass'); d.line([[0, top - 14], [0, top - 4]], 1.2, 'frame', { ol: false }); }
      else if (P.roof === 'hip') { const R = [[x0 - 6, top + 2], [x0 + 9, top - 18], [-x0 - 9, top - 18], [-x0 + 6, top + 2]]; d.fill(R, 'roof'); for (let k = 1; k < 3; k++) d.line([[x0 - 6 + k * 5, top + 2 - k * 6.7], [-x0 + 6 - k * 5, top + 2 - k * 6.7]], 1, 'roof2', { ol: false }); }
      else if (P.roof === 'dome') { d.line([[0, top - 26], [0, top - 36]], 1.6, PAL.gold); d.circ(0, top - 37, 2.5, PAL.gold); d.fill(G.arc(0, top + 1, W * 0.42, 26, Math.PI, TAU), 'roof'); d.ell(-W * 0.15, top - 15, 4, 6, '#fff', { hl: true }, 0.5); }
      // walls
      const wall = G.box(x0, top, -x0, gy);
      d.fill(wall, 'wall');
      if (P.roof === 'flat') { d.rect(x0 - 3, top - 5, W + 6, 6, 'roof', {}, 1.5); d.rect(-x0 - 20, top - 11, 12, 6, PAL.steel, {}, 1); }
      for (let f = 1; f < fl; f++) d.line([[x0, gy - f * fh], [-x0, gy - f * fh]], 1.2, 'wall2', { ol: false });
      // windows
      const n = P.windows, light = (i) => Math.sin(t * 2 + i * 7.3) > 0.85;
      for (let f = 0; f < fl; f++) {
        const yb = gy - f * fh, isGround = f === 0;
        for (let i = 0; i < n; i++) {
          if (isGround && (P.shop || n === 1)) continue;
          const x = x0 + (W * (i + 0.5)) / n;
          if (isGround && Math.abs(x) < 9) continue;
          const ww = 10, wh = 11, wy = yb - fh + 5;
          if (P.shutters) { d.rect(x - ww / 2 - 4, wy, 4, wh, 'accent', {}, 0.5); d.rect(x + ww / 2, wy, 4, wh, 'accent', {}, 0.5); }
          d.rect(x - ww / 2, wy, ww, wh, light(f * 3 + i) ? 'light' : 'glass', { gl: false }, 1);
          d.line([[x, wy], [x, wy + wh]], 1, 'frame', { ol: false }); d.line([[x - ww / 2, wy + wh / 2], [x + ww / 2, wy + wh / 2]], 1, 'frame', { ol: false });
          d.rect(x - ww / 2 - 1.5, wy + wh, ww + 3, 2.2, 'wall2', {}, 0.5);
        }
      }
      // door
      const dx = P.shop ? -W * 0.25 : 0;
      d.fill(G.arc(dx, gy - 13, 6.5, 6.5, Math.PI, TAU).concat([[dx + 6.5, gy], [dx - 6.5, gy]]), 'door');
      d.circ(dx + 3.5, gy - 7, 1.1, PAL.gold, { sh: false });
      d.rect(dx - 8.5, gy - 1.5, 17, 2.5, 'wall2', {}, 0.5);
      if (P.shop) {
        d.rect(W * 0.02, gy - 16, W * 0.42, 14, 'glass', {}, 1.5);
        d.fill(G.clip(G.box(W * 0.02, gy - 16, W * 0.44, gy - 2), G.halfPlane(W * 0.1, gy, W * 0.24, gy - 20)), '#fff', { hl: true });
        const ay = gy - fh + 1, aw = W + 6, k = 6, sw = aw / k, wave = Math.sin(t * 3) * 0.6;
        for (let i = 0; i < k; i++) { const ax = x0 - 3 + i * sw; d.fill([[ax, ay], [ax + sw, ay], [ax + sw, ay + 6 + wave]].concat(G.arc(ax + sw / 2, ay + 6 + wave, sw / 2, 2.6, 0, Math.PI, 4)).concat([[ax, ay + 6 + wave]]), i % 2 ? 'frame' : 'awn', { sh: false }); }
        d.line([[x0 - 3, ay], [-x0 + 3, ay]], 1.4, 'awn');
        const word = r.pick(SIGNS);
        if (fl > 1) { d.rect(-word.length * 3.6 - 4, ay - 11, word.length * 7.2 + 8, 10, 'sign', {}, 2); d.text(word, 0, ay - 6, 5.4, 1.2, PAL.ink, { ol: false }); }
      }
      d.rect(x0 - 2, gy - 2, W + 4, 3, 'wall2', {}, 1);
    },
  });

  /* ======================= TOWER ======================= */
  LAB.def({
    id: 'tower', cat: 'buildings', name: 'Tower / landmark', box: [84, 136], px: 1.8, lw: 2.2, fx: 'shatter', states: ['idle', 'hit', 'destroyed'],
    blurb: 'Tall landmark: castle tower (waving flag), lighthouse (sweeping beam), sci-fi spire, windmill.',
    params: [
      { k: 'type', t: 'enum', o: ['castle', 'lighthouse', 'spire', 'windmill'] },
      { k: 'height', t: 'num', min: 0.8, max: 1.1, step: 0.05, d: 1 },
      { k: 'color', t: 'color', o: ['stone', 'cream', 'tan', 'grey', 'white', 'slate', 'pink'] },
      { k: 'accent', t: 'color' },
      { k: 'roof', t: 'bool', p: 0.6 },
    ],
    build(P, A, d) {
      const t = A.t, ac = PAL[P.accent], c = PAL[P.color];
      d.pal = { wall: c, wall2: col.shift(c, -0.13), accent: ac, accent2: col.shift(ac, -0.15), glass: PAL.glass, door: PAL.brown, dark: '#2a2236', beam: '#fff6b8', gold: PAL.gold, wood: PAL.bark, sail: PAL.cream };
      const gy = 66, H = 104 * P.height, top = gy - H;
      if (P.type === 'castle') {
        const w0 = 22, w1 = 18, body = [[-w0, gy], [-w1, top + 16], [w1, top + 16], [w0, gy]];
        d.fill(body, 'wall');
        for (let y = gy - 8, k = 0; y > top + 18; y -= 8, k++) { d.line([[-w0 + 1, y], [w0 - 1, y]], 0.9, 'wall2', { ol: false }); for (let x = -w0 + (k % 2 ? 6 : 2); x < w0 - 2; x += 9) d.line([[x, y], [x, y + 8]], 0.9, 'wall2', { ol: false }); }
        d.fill(G.box(-w1 - 4, top + 6, w1 + 4, top + 18), 'wall');
        for (let i = 0; i < 4; i++) d.rect(-w1 - 4 + i * ((2 * w1 + 8 - 7) / 3), top - 1, 7, 8, 'wall', {}, 0.5);
        if (P.roof) {
          const ry = top - 1; d.fill([[-w1 - 6, ry + 2], [0, ry - 34], [w1 + 6, ry + 2]], 'accent');
          d.line([[0, ry - 34], [0, ry - 48]], 1.4, 'wood');
          const wv = (k) => Math.sin(t * 6 - k * 1.2) * 2;
          d.fill([[0, ry - 48], [7, ry - 47 + wv(1)], [14, ry - 46 + wv(2)], [14, ry - 40 + wv(2)], [7, ry - 41 + wv(1)], [0, ry - 41]], 'accent2', { sh: false });
        }
        for (const y of [top + 30, top + 52]) d.rect(-1.8, y, 3.6, 10, 'dark', {}, 1.8);
        d.fill(G.arc(0, gy - 14, 8, 8, Math.PI, TAU).concat([[8, gy], [-8, gy]]), 'door');
        for (let k = -1; k <= 1; k++) d.line([[k * 4, gy - 20], [k * 4, gy]], 0.9, PAL.ink, { ol: false });
      } else if (P.type === 'lighthouse') {
        const w0 = 18, w1 = 11, ty = top + 26, body = [[-w0, gy], [-w1, ty], [w1, ty], [w0, gy]];
        d.fill(body, 'wall');
        for (let i = 0; i < 3; i++) { const y0 = ty + 8 + i * ((gy - ty) / 3.4); d.fill(G.clip(body, G.box(-40, y0, 40, y0 + 10)), 'accent', { ol: false, sh: false }); }
        d.fill(G.arc(0, gy - 9, 5, 5, Math.PI, TAU).concat([[5, gy], [-5, gy]]), 'door');
        d.rect(-2, ty + 12, 4, 6, 'glass', {}, 1);
        d.rect(-w1 - 5, ty - 4, 2 * w1 + 10, 5, 'dark', {}, 1);
        d.rect(-w1 + 2, ty - 18, 2 * w1 - 4, 14, 'glass', {}, 2);
        const a = t * 2.4, sw = Math.cos(a), len = 46;
        if (Math.abs(sw) > 0.05) d.fill([[0, ty - 12], [len * Math.sign(sw), ty - 12 - 9 * Math.abs(sw)], [len * Math.sign(sw), ty - 12 + 9 * Math.abs(sw)]], 'beam', { gl: true, a: 0.75 });
        d.circ(0, ty - 11, 4, 'beam', { gl: true });
        d.fill([[-w1, ty - 18], [0, ty - 32], [w1, ty - 18]], 'accent');
        d.circ(0, ty - 33, 2, 'gold');
      } else if (P.type === 'spire') {
        const body = G.smooth([[0, top - 4], [5, top + 20], [10, gy - 30], [16, gy - 6], [18, gy], [-18, gy], [-16, gy - 6], [-10, gy - 30], [-5, top + 20]], true, 3);
        d.fill(body, 'wall');
        d.fill(G.clip(body, G.box(-1.5, top - 10, 1.5, gy)), 'accent', { ol: false, sh: false });
        for (let i = 0; i < 3; i++) { const q = ((t * 0.5) + i / 3) % 1, y = gy - 10 - q * (H - 20), w = 6 + (1 - q) * 14; d.fill(G.ell(0, y, w, 2.2), 'accent', { gl: true }); }
        const blink = Math.floor(t * 2) % 2 === 0;
        d.line([[0, top - 4], [0, top - 18]], 1.4, 'dark'); d.circ(0, top - 19, 2.6, blink ? '#ff5d6c' : '#6a2a3a', { gl: blink });
        d.fill(G.arc(0, gy - 8, 6, 6, Math.PI, TAU).concat([[6, gy], [-6, gy]]), 'dark');
      } else {
        const w0 = 20, w1 = 13, ty = top + 30, body = [[-w0, gy], [-w1, ty], [w1, ty], [w0, gy]];
        d.fill(body, 'wall');
        d.fill(G.arc(0, gy - 10, 6, 6, Math.PI, TAU).concat([[6, gy], [-6, gy]]), 'door');
        d.rect(-3.5, ty + 18, 7, 8, 'glass', {}, 3.5);
        d.fill(G.arc(0, ty + 2, w1 + 4, 14, Math.PI, TAU), 'accent');
        const hub = [0, ty - 4], a0 = t * 1.6;
        for (let i = 0; i < 4; i++) {
          d.save(); d.translate(hub[0], hub[1]); d.rotate(a0 + (i * Math.PI) / 2);
          d.line([[0, 0], [0, -40]], 2, 'wood');
          d.fill(G.box(1, -40, 10, -10), 'sail');
          for (let k = 1; k < 4; k++) d.line([[1, -10 - k * 7.5], [10, -10 - k * 7.5]], 0.8, 'wood', { ol: false });
          d.restore();
        }
        d.circ(hub[0], hub[1], 3.6, 'wood');
      }
    },
  });
})();
