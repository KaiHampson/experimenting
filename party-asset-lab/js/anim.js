/* Party Asset Lab — animation states, generic hit / destroy effects, sprite-sheet layout.
   Recipes animate idle/move themselves (they get {state,t,T}); "hit" adds shake + flash; "destroyed" is generic
   and picked per recipe: explode | poof | shatter | collect. Effects are shapes too, so they render in every style. */
(function () {
  'use strict';
  const { Pen, geo: G, col, ease, rng, hash, TAU } = LAB;
  const A = (LAB.anim = {});
  A.DUR = { idle: 1.6, move: 0.8, hit: 0.55, destroyed: 1.1, boom: 0.9, attack: 0.6 };
  A.LOOP = { idle: true, move: true, hit: false, destroyed: false, boom: false, attack: true };
  A.FRAMES = { idle: 8, move: 8, hit: 6, destroyed: 10, boom: 12, attack: 8 };
  A.DEFAULT_STATES = ['idle', 'move', 'hit', 'destroyed'];
  A.states = (R) => R.states || A.DEFAULT_STATES;
  A.dur = (R, st) => (R.dur && R.dur[st]) || A.DUR[st];
  A.frames = (R, st) => (R.frames && R.frames[st]) || A.FRAMES[st];

  // representative time for static thumbnails / SVG exports (explosions are empty at t=0)
  A.thumb = (R, P, opt = {}) => { const st = A.states(R)[0]; return A.frame(R, P, st, (R.thumbT || 0) * A.dur(R, st), opt); };
  A.build = function (R, P, state, t) {
    const pen = new Pen();
    R.build(P, { state, t, T: t / A.dur(R, state) }, pen);
    return pen;
  };
  A.view = function (R, pad) {
    const [w, h] = R.box, p = pad != null ? pad : R.pad != null ? R.pad : 0.34;
    const oy = R.oy || 0;
    return { x: (-w * (1 + p)) / 2, y: (-h * (1 + p)) / 2 + oy, w: w * (1 + p), h: h * (1 + p) };
  };
  const res = (c, pal) => (pal && pal[c]) || LAB.PAL[c] || c;
  function xform(s, f, scl = 1) {
    const n = Object.assign({}, s); delete n._bb; delete n._p;
    if (s.p) n.p = s.p.map(f); else { n.l = s.l.map(f); n.w = s.w * scl; }
    return n;
  }
  A.xform = xform;
  A.moveShapes = (shapes, dx, dy) => shapes.map((s) => xform(s, ([x, y]) => [x + dx, y + dy]));

  A.frame = function (R, P, state, t, opt = {}) {
    const dur = A.dur(R, state);
    let pen, flash = false, dx = 0;
    if (state === 'hit') {
      pen = A.build(R, P, 'hit', t);
      const k = 1 - Math.min(1, t / dur);
      dx = Math.sin(t * 70) * R.box[0] * 0.05 * k;
      flash = t < 0.07 || (t > 0.14 && t < 0.2);
    } else if (state === 'destroyed') {
      pen = destroy(R, P, Math.min(1, t / dur));
      flash = t < 0.05;
    } else pen = A.build(R, P, state, t);
    let shapes = pen.shapes;
    if (dx) shapes = A.moveShapes(shapes, dx, 0);
    return { shapes, pal: pen.pal, view: opt.view || A.view(R, opt.tight ? 0.06 : undefined), lw: R.lw, px: R.px, k: R.k, flash };
  };

  /* ---------------- destroy effects ---------------- */
  function fxRng(R, P) { return rng(hash(R.id, P.seed || 0, 'fx')); }
  function scaleAbout(s, c, k, dx = 0, dy = 0, rot = 0) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    return xform(s, ([x, y]) => { const X = (x - c[0]) * k, Y = (y - c[1]) * k; return [c[0] + X * cs - Y * sn + dx, c[1] + X * sn + Y * cs + dy]; }, k);
  }
  const fireCol = (q) => (q < 0.12 ? '#fff7d6' : q < 0.3 ? LAB.PAL.fire2 : q < 0.55 ? LAB.PAL.fire3 : q < 0.72 ? LAB.PAL.fire4 : LAB.PAL.smoke);
  const puffR = (q) => (q < 0.25 ? ease.out(q / 0.25) : 1 - ease.in((q - 0.25) / 0.75));

  function destroy(R, P, p) {
    const fx = typeof R.fx === 'function' ? R.fx(P) : R.fx || 'explode';
    const base = A.build(R, P, 'idle', 0), out = new Pen(base.pal), rnd = fxRng(R, P);
    const S = Math.max(R.box[0], R.box[1]), cy0 = R.cy || 0;
    if (fx === 'explode') {
      const pe = ease.out(Math.min(1, p * 1.4));
      base.shapes.forEach((s) => {
        const c = G.centroid(s.p || s.l), ang = Math.atan2(c[1] - cy0, c[0]) + rnd.f(-0.6, 0.6), sp = S * rnd.f(0.2, 0.55), rv = rnd.f(-4, 4);
        const k = 1 - ease.in(Math.max(0, (p - 0.3) / 0.55));
        if (k <= 0.02) return;
        const n = scaleAbout(s, c, k, Math.cos(ang) * sp * pe, Math.sin(ang) * sp * pe + S * 0.35 * p * p, rv * pe);
        n.c = col.mix(res(s.c, base.pal), '#2d2236', Math.min(1, p * 2.4) * 0.7); n.gl = false;
        out.shapes.push(n);
      });
      if (p < 0.45) { const q = p / 0.45; out.line(G.ell(0, cy0, S * (0.15 + 0.55 * ease.out(q)), S * (0.15 + 0.55 * ease.out(q))).concat([[S * (0.15 + 0.55 * ease.out(q)), cy0]]), S * 0.05 * (1 - q) + 0.4, '#fff3c4', { gl: true }); }
      for (let i = 0; i < 6; i++) { // smoke rising behind
        const a = rnd() * TAU, d = rnd.f(0.05, 0.25) * S, delay = rnd.f(0.15, 0.35), life = rnd.f(0.6, 0.8), q = (p - delay) / life;
        if (q < 0 || q > 1) continue;
        out.circ(Math.cos(a) * d * (1 + q), cy0 + Math.sin(a) * d - S * 0.35 * q, S * rnd.f(0.1, 0.15) * puffR(q), LAB.PAL.smoke, { sh: true });
      }
      for (let i = 0; i < 10; i++) {
        const a = rnd() * TAU, d0 = rnd.f(0, 0.16) * S, delay = rnd.f(0, 0.14), life = rnd.f(0.45, 0.75), q = (p - delay) / life;
        if (q < 0 || q > 1) continue;
        const d = d0 + S * 0.22 * ease.out(q);
        out.circ(Math.cos(a) * d, cy0 + Math.sin(a) * d - S * 0.08 * q, S * rnd.f(0.12, 0.2) * puffR(q), fireCol(q), { sh: q > 0.6 });
      }
      if (p < 0.4) for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + rnd.f(-0.3, 0.3), q = p / 0.4, r0 = S * (0.1 + 0.55 * ease.out(q)), r1 = r0 + S * 0.12 * (1 - q);
        out.line([[Math.cos(a) * r0, cy0 + Math.sin(a) * r0], [Math.cos(a) * r1, cy0 + Math.sin(a) * r1]], S * 0.025 + 0.3, LAB.PAL.fire2, { gl: true });
      }
    } else if (fx === 'poof') {
      let k = p < 0.12 ? 1 + (p / 0.12) * 0.15 : 1.15 * (1 - (p - 0.12) / 0.16);
      if (k > 0.02) base.shapes.forEach((s) => out.shapes.push(scaleAbout(s, [0, cy0], k)));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + rnd.f(-0.2, 0.2), d = S * (0.1 + 0.32 * ease.out(p)), r = S * rnd.f(0.09, 0.14) * (p < 0.12 ? p / 0.12 : 1 - ease.in((p - 0.12) / 0.88));
        if (r > 0.3) out.circ(Math.cos(a) * d, cy0 + Math.sin(a) * d * 0.8 - S * 0.06 * p, r, i % 2 ? '#ffffff' : LAB.PAL.cream);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3, d = S * (0.15 + 0.5 * ease.out(p)), r = S * 0.07 * (1 - ease.in(p));
        if (r > 0.3) out.fill(G.star(Math.cos(a) * d, cy0 + Math.sin(a) * d, r, r * 0.42, 4, p * 4), LAB.PAL.yellow, { sh: false });
      }
    } else if (fx === 'shatter') {
      const ground = R.box[1] * 0.42 + cy0;
      base.shapes.forEach((s) => {
        const c = G.centroid(s.p || s.l), vx = (c[0] / S) * S * rnd.f(0.3, 0.9) + rnd.f(-0.1, 0.1) * S, vy = -S * rnd.f(0.1, 0.4), rv = rnd.f(-3, 3);
        const k = 1 - ease.in(Math.max(0, (p - 0.45) / 0.5));
        if (k <= 0.02) return;
        out.shapes.push(scaleAbout(s, c, k, vx * p, Math.min(ground - c[1], vy * p + S * 1.4 * p * p), rv * p));
      });
      const cols = base.shapes.filter((s) => s.p && !s.gl).sort((a, b) => Math.abs(G.area(b.p)) - Math.abs(G.area(a.p))).slice(0, 3).map((s) => res(s.c, base.pal));
      for (let i = 0; i < 12; i++) {
        const a = rnd.f(-Math.PI * 0.95, -Math.PI * 0.05), sp = S * rnd.f(0.3, 0.75), r = S * rnd.f(0.04, 0.08) * (1 - ease.in(p));
        if (r < 0.3) continue;
        const x = Math.cos(a) * sp * p, y = cy0 + Math.sin(a) * sp * p + S * 1.1 * p * p;
        out.fill(G.reg(x, y, r, 3, rnd() * TAU + p * rv0(i)), cols[i % Math.max(1, cols.length)] || '#999');
      }
      for (let i = 0; i < 5; i++) {
        const x = (i / 4 - 0.5) * R.box[0] * 0.9, q = p, r = S * 0.09 * puffR(q);
        if (r > 0.3) out.circ(x + (x > 0 ? 1 : -1) * S * 0.12 * q, ground - r * 0.6 - S * 0.04 * q, r, '#d9cbb6', { sh: false });
      }
    } else if (fx === 'collect') {
      const k = p < 0.25 ? 1 + 0.35 * ease.out(p / 0.25) : 1.35 * (1 - ease.in((p - 0.25) / 0.3));
      const ty = -S * 0.3 * ease.out(p);
      if (k > 0.02) base.shapes.forEach((s) => out.shapes.push(scaleAbout(s, [0, cy0], k, 0, ty)));
      const rr = S * (0.2 + 0.45 * ease.out(p));
      if (p < 0.7) out.line(G.ell(0, cy0 + ty, rr, rr).concat([[rr, cy0 + ty]]), S * 0.06 * (1 - p / 0.7) + 0.3, '#fff3b0', { gl: true });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2, d = S * (0.2 + 0.45 * ease.out(p)), r = S * 0.09 * (1 - ease.in(p));
        if (r > 0.3) out.fill(G.star(Math.cos(a) * d, cy0 + ty + Math.sin(a) * d, r, r * 0.35, 4, p * 3), '#fff3b0', { gl: true });
      }
    }
    return out;
  }
  function rv0(i) { return (i % 3) - 1; }
  A.destroy = destroy;

  /* ---------------- sprite sheets ---------------- */
  // rows = states, columns = frames. For pixel style frames are native resolution × scale (crisp integer).
  A.sheet = function (R, P, style, opt = {}) {
    const states = opt.states || A.states(R), view = A.view(R);
    let fw, fh;
    if (style === 'pixel') { const sc = opt.scale || 1; fw = Math.round(view.w / R.px) * sc; fh = Math.round(view.h / R.px) * sc; }
    else { fw = opt.frame || 96; fh = Math.round((fw * view.h) / view.w); }
    const cols = Math.max(...states.map((s) => A.frames(R, s)));
    const c = document.createElement('canvas'); c.width = fw * cols; c.height = fh * states.length;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const meta = { frameWidth: fw, frameHeight: fh, columns: cols, style, recipe: R.id, params: P, states: [] };
    states.forEach((st, row) => {
      const n = A.frames(R, st), dur = A.dur(R, st), loop = A.LOOP[st];
      for (let i = 0; i < n; i++) {
        const t = loop ? (i / n) * dur : (i / (n - 1)) * dur * 0.999;
        const F = A.frame(R, P, st, t, { view });
        LAB.render.canvas(ctx, F, style, { x: i * fw, y: row * fh, w: fw, h: fh });
      }
      meta.states.push({ name: st, row, frames: n, fps: Math.round((n / dur) * 10) / 10, loop });
    });
    return { canvas: c, meta };
  };
})();
