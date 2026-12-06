/* Nature: trees, rocks & crystals, small plants. Sway uses a skew anchored at the ground. */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;
  const LEAVES = ['leaf', 'green', 'lime', 'moss', 'teal', 'orange', 'red', 'pink', 'yellow'];
  function sway(d, gy, a) { d.translate(0, gy); d.skewX(a); d.translate(0, -gy); }

  /* ======================= TREE ======================= */
  LAB.def({
    id: 'tree', cat: 'nature', name: 'Tree', box: [88, 108], px: 1.6, lw: 2, fx: 'shatter', states: ['idle', 'hit', 'destroyed'],
    blurb: 'Round, pine, palm, cactus or spooky dead tree. Leaf colours include autumn and blossom.',
    showcase: { k: 'type', v: ['round', 'pine', 'palm', 'cactus', 'dead'], label: 'One recipe, five types' },
    params: [
      { k: 'type', t: 'enum', o: ['round', 'round', 'pine', 'palm', 'cactus', 'dead'] },
      { k: 'size', t: 'num', min: 0.8, max: 1.12, step: 0.04, d: 1 },
      { k: 'leaves', t: 'color', o: LEAVES },
      { k: 'trunk', t: 'color', o: ['bark', 'brown', 'slate', 'tan'] },
      { k: 'fruit', t: 'bool', p: 0.35 },
    ],
    tweak(P, r) { if (P.type === 'cactus') P.leaves = r.pick(['green', 'lime', 'moss', 'teal']); if (P.type === 'pine' || P.type === 'palm') P.leaves = r.pick(['leaf', 'green', 'teal', 'moss', 'lime']); },
    build(P, A, d) {
      const t = A.t, r = rng(P.seed), lc = PAL[P.leaves], tc = PAL[P.trunk], st = A.state;
      d.pal = { leaf: lc, leaf2: col.shift(lc, -0.12), leaf3: col.shift(lc, 0.08), trunk: tc, trunk2: col.shift(tc, -0.15), fruit: P.leaves === 'red' ? PAL.yellow : PAL.red, flower: PAL.pink, spine: '#fff6dc' };
      const gy = 52, S = P.size;
      d.save(); sway(d, gy, Math.sin(t * 2.2) * (P.type === 'palm' ? 0.06 : 0.035) + (st === 'hit' ? Math.sin(t * 40) * 0.1 : 0));
      d.scale(S, S); d.translate(0, gy / S - gy);
      const ty = P.type;
      if (ty === 'round') {
        d.fill([[-6, gy], [-4, gy - 34], [4, gy - 34], [6, gy], [9, gy + 1], [-9, gy + 1]], 'trunk');
        d.line([[0, gy - 22], [9, gy - 34]], 3, 'trunk');
        const cy = gy - 58, blobs = [];
        for (let i = 0; i < 6; i++) { const a = Math.PI + (i / 5) * Math.PI; blobs.push([Math.cos(a) * 20 + r.f(-3, 3), cy + 8 + Math.sin(a) * 15 + r.f(-3, 3), r.f(12, 16)]); }
        blobs.push([0, cy + 2, 19]);
        blobs.forEach(([x, y, rr], i) => d.circ(x, y, rr, i < 6 ? 'leaf2' : 'leaf'));
        d.fill(G.blob(-2, cy + 6, 25, 17, 9, 0.12, r), 'leaf');
        d.ell(-10, cy - 6, 7, 4, '#fff', { hl: true }, -0.5);
        if (P.fruit) for (let i = 0; i < 5; i++) d.circ(r.f(-20, 20), cy + r.f(-6, 16), 2.6, 'fruit');
      } else if (ty === 'pine') {
        d.rect(-4, gy - 14, 8, 15, 'trunk', {}, 1);
        for (let i = 0; i < 4; i++) {
          const w = 30 - i * 6.5, yb = gy - 10 - i * 15, h = 26;
          const pts = [[0, yb - h]];
          for (let k = 0; k <= 6; k++) pts.push([w - (k * 2 * w) / 6, yb + (k % 2 ? -3 : 1)]);
          d.fill([pts[0]].concat(pts.slice(1).reverse()), i % 2 ? 'leaf' : 'leaf2');
        }
        d.ell(-6, gy - 64, 4, 2.5, '#fff', { hl: true }, -0.8);
      } else if (ty === 'palm') {
        const tr = G.bez([0, gy], [-4, gy - 30], [10, gy - 50], [14, gy - 66], 10);
        d.fill(G.ribbon(tr, 9, 5, false), 'trunk');
        for (let i = 1; i < 9; i++) { const p = tr[i], q = tr[i + 1]; const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; d.line([[p[0] - Math.cos(a) * 4, p[1] - Math.sin(a) * 4], [p[0] + Math.cos(a) * 4, p[1] + Math.sin(a) * 4]], 1, 'trunk2', { ol: false }); }
        const top = tr[tr.length - 1];
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI + (i / 6) * Math.PI + Math.sin(t * 2 + i) * 0.05, len = 30 + (i % 2) * 6;
          const pts = G.quad(top, [top[0] + Math.cos(a) * len * 0.6, top[1] + Math.sin(a) * len * 0.6 - 8], [top[0] + Math.cos(a) * len, top[1] + Math.sin(a) * len * 0.5 + 10], 8);
          d.fill(leafShape(pts, 7), i % 2 ? 'leaf' : 'leaf2');
        }
        if (P.fruit !== false) for (let i = 0; i < 3; i++) d.circ(top[0] - 3 + i * 3.5, top[1] + 4 + (i % 2) * 2, 3, PAL.brown);
      } else if (ty === 'cactus') {
        const body = G.rrect(-9, gy - 62, 18, 63, 9);
        for (const s of [-1, 1]) { const h0 = s > 0 ? 30 : 22, up = s > 0 ? 18 : 14; d.fill(G.rrect(s > 0 ? 6 : -22, gy - h0 - 6, 16, 10, 5), 'leaf'); d.fill(G.rrect(s > 0 ? 14 : -22, gy - h0 - up, 9, up, 4.5), 'leaf'); }
        d.fill(body, 'leaf');
        for (const x of [-4, 0, 4]) d.line([[x, gy - 56], [x, gy - 3]], 0.9, 'leaf2', { ol: false });
        for (let i = 0; i < 9; i++) { const x = r.f(-7, 7), y = r.f(gy - 56, gy - 6); d.line([[x, y], [x + 1.5, y - 1.5]], 0.8, 'spine', { ol: false }); }
        if (P.fruit) for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; d.ell(Math.cos(a) * 3.5, gy - 64 + Math.sin(a) * 2, 3.4, 2.2, 'flower', {}, a); }
      } else {
        const branch = (x, y, a, len, w, depth) => {
          const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, mx = (x + ex) / 2 + Math.cos(a + 1.5) * len * 0.12, my = (y + ey) / 2 + Math.sin(a + 1.5) * len * 0.12;
          d.fill(G.ribbon(G.quad([x, y], [mx, my], [ex, ey], 4), w, w * 0.6, false), 'trunk');
          if (depth > 0) { const k = r.i(2, 3); for (let i = 0; i < k; i++) branch(ex, ey, a + (i - (k - 1) / 2) * 0.7 + r.f(-0.2, 0.2), len * r.f(0.6, 0.75), w * 0.6, depth - 1); }
        };
        d.fill([[-8, gy + 1], [-3, gy - 8], [3, gy - 8], [8, gy + 1]], 'trunk');
        branch(0, gy - 4, -Math.PI / 2, 30, 9, 3);
      }
      d.restore();
    },
  });
  function leafShape(pts, w) { // pointed leaf along a path
    const L = [], R = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = Math.sin((i / (n - 1)) * Math.PI) * w * 0.5 + 0.3;
      L.push([pts[i][0] - (dy / l) * k, pts[i][1] + (dx / l) * k]); R.push([pts[i][0] + (dy / l) * k, pts[i][1] - (dx / l) * k]);
    }
    return L.concat(R.reverse());
  }
  LAB.leafShape = leafShape;

  /* ======================= ROCK ======================= */
  LAB.def({
    id: 'rock', cat: 'nature', name: 'Rock / crystal', box: [68, 56], px: 1.4, lw: 2, fx: 'shatter', states: ['idle', 'hit', 'destroyed'],
    blurb: 'Faceted boulders, slabs, rock piles and glowing crystal clusters.',
    params: [
      { k: 'type', t: 'enum', o: ['boulder', 'slab', 'pile', 'crystal', 'spire'] },
      { k: 'color', t: 'color', o: ['stone', 'grey', 'slate', 'tan', 'brown'] },
      { k: 'crystal', t: 'color', o: ['sky', 'purple', 'pink', 'teal', 'lime', 'yellow', 'red'] },
      { k: 'size', t: 'num', min: 0.8, max: 1.15, step: 0.05, d: 1 },
      { k: 'moss', t: 'bool', p: 0.35 },
      { k: 'cracks', t: 'bool', p: 0.4 },
    ],
    build(P, A, d) {
      const t = A.t, r = rng(P.seed), c = PAL[P.color], cc = PAL[P.crystal];
      d.pal = { rock: c, rock2: col.shift(c, -0.12), rock3: col.shift(c, 0.1), moss: PAL.moss, xtal: cc, xtal2: col.shift(cc, -0.12), xtal3: col.mix(cc, '#ffffff', 0.45) };
      const gy = 24, S = P.size;
      const rock = (cx, w, h) => {
        const pts = []; for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; pts.push([cx + Math.cos(a) * w * r.f(0.8, 1), gy - 2 + Math.sin(a) * h * r.f(0.75, 1)]); }
        pts.push([cx + w * 0.95, gy], [cx - w * 0.95, gy]);
        const R = G.hull(pts);
        d.fill(R, 'rock');
        d.fill(G.clip(R, G.halfPlane(cx + w, gy - h * 0.55 + r.f(-3, 3), cx - w, gy - h * 0.7)), 'rock3', { ol: false, sh: false });
        d.fill(G.clip(R, G.halfPlane(cx + w * 0.35, gy + 5, cx + w * 0.55, gy - h * 1.2)), 'rock2', { ol: false, sh: false });
        if (P.moss) d.fill(G.clip(G.blob(cx - w * 0.2, gy - h * 0.95, w * 0.6, h * 0.3, 7, 0.3, r), R), 'moss', { ol: false });
        if (P.cracks) d.line(G.jag([cx - w * 0.1, gy - h * 0.8], [cx + w * 0.25, gy - h * 0.2], 4, 2, r), 1, PAL.ink, { ol: false });
        return R;
      };
      const xtal = (x, y, w, h, a) => {
        d.save(); d.translate(x, y); d.rotate(a);
        const X = [[-w, 0], [-w, -h], [0, -h - w * 1.2], [w, -h], [w, 0]];
        d.fill(X, 'xtal');
        d.fill(G.clip(X, G.box(0, -h * 2, w * 2, 2)), 'xtal2', { ol: false, sh: false });
        d.fill(G.clip(X, G.box(-w * 0.6, -h * 2, -w * 0.15, 2)), 'xtal3', { ol: false, sh: false });
        d.restore();
      };
      d.save(); d.translate(0, gy); d.scale(S); d.translate(0, -gy);
      if (P.type === 'boulder') rock(0, 26, 34);
      else if (P.type === 'slab') rock(0, 30, 18);
      else if (P.type === 'pile') { rock(-12, 17, 24); rock(13, 15, 18); rock(0, 12, 12); }
      else if (P.type === 'spire') { const R = G.roundPoly([[-16, gy], [-10, gy - 26], [-4, gy - 44], [3, gy - 40], [9, gy - 22], [16, gy]], 3); d.fill(R, 'rock'); d.fill(G.clip(R, G.halfPlane(2, gy + 5, 1, gy - 60)), 'rock2', { ol: false, sh: false }); if (P.moss) d.fill(G.clip(G.ell(-6, gy - 30, 8, 6), R), 'moss', { ol: false }); }
      else {
        xtal(-12, gy - 4, 5, 20, -0.4); xtal(12, gy - 4, 5.5, 18, 0.45); xtal(0, gy - 3, 7, 30, 0.02); xtal(-4, gy, 4, 10, -0.9); xtal(7, gy, 3.5, 9, 0.9);
        rock(0, 22, 9);
        const sp = (t * 0.9) % 1, sx = [-12, 6, 14][Math.floor(t * 0.9) % 3];
        if (sp < 0.5) { const k = Math.sin(sp * 2 * Math.PI) * 4.5; d.fill(G.star(sx, gy - 30 + (sx > 0 ? 10 : 0), k, k * 0.25, 4), '#ffffff', { gl: true }); }
      }
      d.restore();
    },
  });

  /* ======================= PLANT ======================= */
  LAB.def({
    id: 'plant', cat: 'nature', name: 'Plant / flower', box: [52, 60], px: 1.2, lw: 1.7, fx: 'shatter', states: ['idle', 'hit', 'destroyed'],
    blurb: 'Flowers (petal count & shape), tulips, bushes with berries, spotted mushrooms, grass tufts.',
    params: [
      { k: 'type', t: 'enum', o: ['flower', 'flower', 'tulip', 'bush', 'mushroom', 'grass'] },
      { k: 'petal', t: 'color', o: ['red', 'pink', 'yellow', 'purple', 'orange', 'white', 'sky', 'blue'] },
      { k: 'petals', t: 'int', min: 4, max: 9, d: 6 },
      { k: 'shape', t: 'enum', o: ['round', 'pointed', 'heart'] },
      { k: 'height', t: 'num', min: 0.7, max: 1.15, step: 0.05, d: 1 },
      { k: 'leaf', t: 'color', o: ['leaf', 'green', 'lime', 'moss', 'teal'] },
    ],
    build(P, A, d) {
      const t = A.t, r = rng(P.seed), pc = PAL[P.petal], lc = PAL[P.leaf];
      d.pal = { petal: pc, petal2: col.shift(pc, -0.12), center: P.petal === 'yellow' ? PAL.orange : PAL.yellow, leaf: lc, leaf2: col.shift(lc, -0.14), stem: col.shift(lc, -0.08), cap: pc, spot: '#fffaf0', stalk: PAL.cream, berry: pc };
      const gy = 27, H = 40 * P.height, st = A.state;
      d.save(); sway(d, gy, Math.sin(t * 2.6 + P.seed) * 0.08 + (st === 'hit' ? Math.sin(t * 40) * 0.15 : 0));
      const ty = P.type;
      if (ty === 'flower' || ty === 'tulip') {
        const top = [Math.sin(t * 2) * 1.5, gy - H];
        d.line(G.quad([0, gy], [-4, gy - H * 0.5], top), 2, 'stem');
        for (const s of [-1, 1]) { const y = gy - H * (s > 0 ? 0.35 : 0.5); d.fill(LAB.leafShape(G.quad([0, y], [s * 6, y - 6], [s * 13, y - 4], 6), 6), 'leaf'); }
        d.save(); d.translate(top[0], top[1]);
        if (ty === 'tulip') { d.fill(G.smooth([[-7, -2], [-8, -10], [-4, -8], [0, -13], [4, -8], [8, -10], [7, -2], [0, 4]], true, 3), 'petal'); d.fill(G.smooth([[-3, -2], [0, -11], [3, -2], [0, 3]], true, 3), 'petal2', { ol: false }); }
        else {
          const n = P.petals, R0 = 8.5;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + t * 0.2;
            d.save(); d.rotate(a);
            if (P.shape === 'round') d.ell(R0 * 0.75, 0, R0 * 0.62, R0 * 0.42, i % 2 ? 'petal' : 'petal2');
            else if (P.shape === 'pointed') d.fill([[1, -2.6], [R0 * 1.25, 0], [1, 2.6]], i % 2 ? 'petal' : 'petal2');
            else { d.circ(R0 * 0.72, -R0 * 0.22, R0 * 0.36, 'petal'); d.circ(R0 * 0.72, R0 * 0.22, R0 * 0.36, 'petal'); d.fill([[1, -2], [R0 * 0.9, -R0 * 0.4], [R0 * 0.9, R0 * 0.4], [1, 2]], 'petal', { ol: false }); }
            d.restore();
          }
          d.circ(0, 0, 3.8, 'center');
        }
        d.restore();
      } else if (ty === 'bush') {
        const blobs = [[-12, gy - 9, 10], [12, gy - 9, 10], [-5, gy - 18, 11], [7, gy - 17, 10], [0, gy - 8, 12]];
        blobs.forEach(([x, y, rr], i) => d.circ(x, y, rr, i < 2 ? 'leaf2' : 'leaf'));
        d.ell(-6, gy - 23, 4, 2.4, '#fff', { hl: true }, -0.4);
        for (let i = 0; i < 6; i++) d.circ(r.f(-16, 16), r.f(gy - 22, gy - 5), 2.1, 'berry');
      } else if (ty === 'mushroom') {
        const h = H * 0.55, cw = 16 + P.petals;
        d.fill(G.roundPoly([[-5, gy], [-4, gy - h], [4, gy - h], [5, gy]], 2), 'stalk');
        const cap = G.arc(0, gy - h + 2, cw, 18, Math.PI, TAU).concat(G.quad([cw, gy - h + 2], [0, gy - h - 2], [-cw, gy - h + 2], 6).slice(1, -1));
        d.fill(cap, 'cap');
        for (let i = 0; i < 4; i++) d.fill(G.clip(G.ell(r.f(-cw * 0.7, cw * 0.7), gy - h - r.f(4, 13), r.f(2.2, 3.6), r.f(2, 3)), cap), 'spot', { ol: false, sh: false });
        d.ell(-cw * 0.45, gy - h - 9, 3, 2, '#fff', { hl: true }, -0.6);
      } else {
        for (let i = 0; i < 7; i++) { const x = (i - 3) * 3.5, h = H * r.f(0.45, 0.85), bend = r.f(-6, 6) + Math.sin(t * 3 + i) * 1.5; d.fill(G.ribbon(G.quad([x, gy], [x + bend * 0.3, gy - h * 0.6], [x + bend, gy - h], 5), 3.4, 0.2, false), i % 2 ? 'leaf' : 'leaf2'); }
        if (P.petals > 6) { d.line([[2, gy], [3, gy - H * 0.8]], 1.2, 'stem'); d.circ(3, gy - H * 0.8, 3, 'petal'); }
      }
      d.restore();
    },
  });
})();
