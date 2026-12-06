/* techniques/juice.html — a tiny auto-playing arena. Every "juice" effect can be toggled to compare.
   Sprites come from the asset recipes, pre-rendered per style (no per-frame vector rendering). */
(function () {
  'use strict';
  const { render: RN, anim: A, byId } = LAB;
  const W = 960, H = 540, TAU = Math.PI * 2;
  const cv = document.getElementById('arena'), view = cv.getContext('2d');
  const J = { particles: true, trails: true, shake: true, flash: true, hitstop: true, pops: true, squash: true, glow: true, crt: false, sound: false };
  const LABELS = { particles: 'Particles & confetti', trails: 'Trails', shake: 'Screen shake', flash: 'Hit flash', hitstop: 'Hit-stop (freeze frames)', pops: 'Score pops & bumps', squash: 'Squash & stretch', glow: 'Glow', crt: 'CRT scanlines', sound: 'Sound' };
  let style = 'flat', DPR = Math.min(2, window.devicePixelRatio || 1);

  /* ---------- sprites ---------- */
  function sprite(R, P, st, t, w, h, sty) {
    const s = sty === 'pixel' ? 1 / 3 : DPR, tw = Math.max(1, Math.round(w * s)), th = Math.max(1, Math.round(h * s));
    let F = A.frame(R, P, st, t);
    if (sty === 'pixel') F = Object.assign({}, F, { px: Math.max(F.view.w / tw, F.view.h / th) });
    const c = RN.toCanvas(F, sty, tw, th); c.lw = w; c.lh = h;
    return c;
  }
  function whiteOf(c) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d'); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); o.lw = c.lw; o.lh = c.lh; return o; }
  const KINDS = [
    { R: 'critter', P: { color: 'red', ears: 'horns', mouth: 'fang' }, size: 58, hp: 3, col: '#ec4d5c' },
    { R: 'critter', P: { color: 'purple', ears: 'antennae', mouth: 'open', eyes: 3 }, size: 54, hp: 2, col: '#8f5cf2' },
    { R: 'critter', P: { color: 'green', ears: 'leaf', mouth: 'smile', eyes: 1 }, size: 50, hp: 2, col: '#3fbb6c' },
    { R: 'flyer', P: { type: 'bat', color: 'pink' }, size: 62, hp: 1, col: '#ff6fb5' },
  ];
  const sets = {};
  function buildSprites(sty) {
    if (sets[sty]) return sets[sty];
    const S = {};
    const frames = (R, P, w, h, n = 4, st = 'idle') => Array.from({ length: n }, (_, i) => sprite(R, P, st, (i / n) * A.dur(R, st), w, h, sty));
    const pP = Object.assign(LAB.variant(byId.critter, 3), { color: 'yellow', ears: 'cat', mouth: 'smile', eyes: 2, pattern: 'belly', tail: 'none', feet: true, cheeks: true, eyeSize: 1.1 });
    S.player = frames(byId.critter, pP, 66, 66);
    S.enemies = KINDS.map((k, i) => { const P = Object.assign(LAB.variant(byId[k.R], 10 + i), k.P); const f = frames(byId[k.R], P, k.R === 'flyer' ? k.size * 1.4 : k.size, k.size); return { f, white: f.map(whiteOf) }; });
    S.coin = frames(byId.coin, Object.assign(LAB.variant(byId.coin, 0), { metal: 'gold' }), 26, 26, 8);
    const pr = Object.assign(LAB.variant(byId.projectile, 0), { type: 'plasma', color: sty === 'neon' ? 'pink' : sty === 'pixel' ? 'yellow' : 'sky', size: 1 });
    S.shot = sprite(byId.projectile, pr, 'idle', 0, 30, 30, sty);
    S.bg = background(sty);
    return (sets[sty] = S);
  }
  function background(sty) {
    const k = sty === 'pixel' ? 1 / 3 : DPR, c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
    const x = c.getContext('2d');
    if (sty === 'neon') {
      x.fillStyle = '#0b0820'; x.fillRect(0, 0, c.width, c.height);
      x.strokeStyle = '#2a1f5c'; x.lineWidth = 1 * k; x.shadowColor = '#5b3fd6'; x.shadowBlur = 6 * k;
      for (let gx = 0; gx <= W; gx += 48) { x.beginPath(); x.moveTo(gx * k, 0); x.lineTo(gx * k, c.height); x.stroke(); }
      for (let gy = 0; gy <= H; gy += 48) { x.beginPath(); x.moveTo(0, gy * k); x.lineTo(c.width, gy * k); x.stroke(); }
    } else {
      const ts = sty === 'pixel' ? 16 : 64, T = LAB.bg.tile('grass', sty, 4, 0, ts);
      x.imageSmoothingEnabled = sty !== 'pixel';
      if (sty === 'flat') { x.fillStyle = '#86cf6e'; x.fillRect(0, 0, c.width, c.height); x.globalAlpha = 0.28; }
      const step = sty === 'pixel' ? 16 : 128 * k;
      for (let i = 0; i < c.width; i += step) for (let j = 0; j < c.height; j += step) x.drawImage(T, i, j, step, step);
      x.globalAlpha = 1;
    }
    // decor from the plant / rock recipes
    const r = LAB.rng(9);
    for (let i = 0; i < 16; i++) {
      const R = r.chance(0.7) ? byId.plant : byId.rock, P = LAB.variant(R, r.i(0, 40)), s = R === byId.plant ? 40 : 34;
      const spr = sprite(R, P, 'idle', 0, s, s, sty);
      x.globalAlpha = sty === 'neon' ? 0.55 : 1;
      x.drawImage(spr, Math.round(r.f(20, W - 50) * k), Math.round(r.f(20, H - 50) * k));
    }
    x.globalAlpha = 1;
    return c;
  }
  const glowCache = {};
  function glow(col) {
    if (glowCache[col]) return glowCache[col];
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, LAB.col.rgba(col, 0.9)); g.addColorStop(0.35, LAB.col.rgba(col, 0.35)); g.addColorStop(1, LAB.col.rgba(col, 0)); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (glowCache[col] = c);
  }

  /* ---------- world ---------- */
  const W0 = () => ({ player: { x: W / 2, y: H / 2, vx: 0, vy: 0, sq: 0, fire: 0, face: 1 }, enemies: [], shots: [], parts: [], pops: [], coins: [], score: 0, shown: 0, bump: 0, trauma: 0, freeze: 0, spawn: 0, combo: 0, comboT: 0, t: 0, pointer: null });
  let G = W0();
  const rnd = LAB.rng(12345);
  const sfx = (n, v = 0.35) => { if (J.sound && LAB.sfx) LAB.sfx.play(n, v); };
  function spawnEnemy() {
    const side = rnd.i(0, 3), k = rnd.i(0, KINDS.length - 1);
    const x = side === 0 ? -30 : side === 1 ? W + 30 : rnd.f(40, W - 40), y = side === 2 ? -30 : side === 3 ? H + 30 : rnd.f(40, H - 40);
    G.enemies.push({ x, y, vx: 0, vy: 0, k, hp: KINDS[k].hp, flash: 0, sq: 0, ph: rnd.f(0, 6), r: KINDS[k].size * 0.42 });
  }
  function burst(x, y, col, big) {
    if (!J.particles) return;
    const n = big ? 18 : 6;
    for (let i = 0; i < n; i++) { const a = rnd.f(0, TAU), s = rnd.f(120, big ? 520 : 300); G.parts.push({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd.f(0.25, 0.5), max: 0.5, col: rnd.chance(0.5) ? col : '#fff6c8', w: rnd.f(2, 4) }); }
    if (big) {
      for (let i = 0; i < 7; i++) { const a = rnd.f(0, TAU), s = rnd.f(20, 90); G.parts.push({ type: 'puff', x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: rnd.f(0.45, 0.8), max: 0.8, col, r: rnd.f(10, 20) }); }
      for (let i = 0; i < 16; i++) { const a = rnd.f(0, TAU), s = rnd.f(150, 420); G.parts.push({ type: 'confetti', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 160, life: rnd.f(0.8, 1.4), max: 1.4, col: rnd.pick(['#ec4d5c', '#ffd23e', '#3fbb6c', '#48b4f2', '#8f5cf2', '#ff6fb5']), rot: rnd.f(0, 6), vr: rnd.f(-14, 14) }); }
      G.parts.push({ type: 'ring', x, y, life: 0.35, max: 0.35, col: '#ffffff', r: 8 });
    }
  }
  function pop(x, y, text, col = '#ffd23e', big = false) { if (!J.pops) return; if (big) G.pops = G.pops.filter((q) => !q.big); G.pops.push({ x, y, text, col, life: big ? 1.3 : 0.9, max: big ? 1.3 : 0.9, big }); }
  function shake(a) { if (J.shake) G.trauma = Math.min(1, G.trauma + a); }
  function freeze(s) { if (J.hitstop) G.freeze = Math.max(G.freeze, s); }

  function update(dt) {
    G.t += dt;
    const p = G.player;
    // movement: follow the pointer when it is over the arena, otherwise autopilot
    let tx, ty;
    if (G.pointer && G.t - G.pointer.t < 2) { tx = G.pointer.x; ty = G.pointer.y; }
    else { tx = W / 2 + Math.sin(G.t * 0.55) * 300 + Math.sin(G.t * 1.3) * 60; ty = H / 2 + Math.sin(G.t * 0.83) * 150; }
    p.vx += (tx - p.x) * 6 * dt - p.vx * 4 * dt; p.vy += (ty - p.y) * 6 * dt - p.vy * 4 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; if (Math.abs(p.vx) > 20) p.face = Math.sign(p.vx);
    p.sq *= Math.pow(0.002, dt);
    // fire at the nearest enemy
    p.fire -= dt;
    let near = null, nd = 1e9; for (const e of G.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < nd && e.x > 0 && e.x < W && e.y > 0 && e.y < H) { nd = d; near = e; } }
    if (near && p.fire <= 0) {
      p.fire = 0.2; const a = Math.atan2(near.y - p.y, near.x - p.x) + rnd.f(-0.06, 0.06);
      G.shots.push({ x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 26, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, a, trail: [], life: 1.2 });
      if (J.squash) p.sq = 1; sfx('laser', 0.12);
    }
    // enemies
    G.spawn -= dt; if (G.spawn <= 0 && G.enemies.length < 9) { spawnEnemy(); G.spawn = rnd.f(0.45, 0.9); }
    for (const e of G.enemies) {
      const a = Math.atan2(p.y - e.y, p.x - e.x), sp = KINDS[e.k].R === 'flyer' ? 95 : 60;
      e.vx += (Math.cos(a) * sp - e.vx) * 2 * dt; e.vy += (Math.sin(a) * sp - e.vy) * 2 * dt;
      if (Math.hypot(p.x - e.x, p.y - e.y) < 90) { e.vx -= Math.cos(a) * 300 * dt; e.vy -= Math.sin(a) * 300 * dt; }
      e.x += e.vx * dt; e.y += e.vy * dt + (KINDS[e.k].R === 'flyer' ? Math.sin(G.t * 5 + e.ph) * 30 * dt : 0);
      e.flash -= dt; e.sq *= Math.pow(0.001, dt);
    }
    // shots
    for (const s of G.shots) {
      s.trail.unshift([s.x, s.y]); if (s.trail.length > 7) s.trail.pop();
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      for (const e of G.enemies) if (e.hp > 0 && Math.hypot(e.x - s.x, e.y - s.y) < e.r + 8) {
        s.life = 0; e.hp--; e.vx += s.vx * 0.35; e.vy += s.vy * 0.35;
        if (J.flash) e.flash = 0.09; if (J.squash) e.sq = 1;
        burst(s.x, s.y, KINDS[e.k].col, false); shake(0.12); freeze(0.035); sfx('hit', 0.25);
        if (e.hp <= 0) {
          burst(e.x, e.y, KINDS[e.k].col, true); shake(0.45); freeze(0.09); sfx('explosion', 0.3);
          G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 1.4;
          const pts = 100 * G.combo;
          pop(e.x, e.y - 20, '+' + pts); if (G.combo >= 3) pop(W / 2, 90, G.combo + 'x COMBO!', '#ff6fb5', true);
          for (let i = 0; i < 3; i++) G.coins.push({ x: e.x, y: e.y, vx: rnd.f(-160, 160), vy: rnd.f(-260, -120), t: 0, v: pts / 3 });
        }
        break;
      }
    }
    G.shots = G.shots.filter((s) => s.life > 0);
    G.enemies = G.enemies.filter((e) => e.hp > 0 && e.x > -120 && e.x < W + 120 && e.y > -120 && e.y < H + 120);
    G.comboT -= dt;
    // coins: pop out, then home in on the score counter
    for (const c of G.coins) {
      c.t += dt;
      if (c.t < 0.45) { c.vy += 700 * dt; c.x += c.vx * dt; c.y += c.vy * dt; }
      else { const k = Math.min(1, (c.t - 0.45) / 0.4); c.x += (60 - c.x) * k * 0.35; c.y += (34 - c.y) * k * 0.35; if (k >= 1 || Math.hypot(c.x - 60, c.y - 34) < 14) { c.done = true; G.score += c.v; if (J.pops) G.bump = 1; sfx('coin', 0.15); } }
    }
    G.coins = G.coins.filter((c) => !c.done);
    for (const q of G.parts) { q.life -= dt; if (q.type === 'ring') q.r += 520 * dt; else { q.x += q.vx * dt; q.y += q.vy * dt; if (q.type === 'confetti') { q.vy += 500 * dt; q.vx *= 0.985; q.rot += q.vr * dt; } else if (q.type === 'puff') { q.vx *= 0.95; q.vy *= 0.95; } else { q.vx *= 0.9; q.vy *= 0.9; } } }
    G.parts = G.parts.filter((q) => q.life > 0);
    for (const q of G.pops) { q.life -= dt; q.y -= (q.big ? 10 : 50) * dt; }
    G.pops = G.pops.filter((q) => q.life > 0);
    G.shown += (G.score - G.shown) * (J.pops ? Math.min(1, dt * 8) : 1);
    G.bump *= Math.pow(0.004, dt);
  }

  /* ---------- draw ---------- */
  let buf = null, bctx = null, bufStyle = '';
  function ensureBuf() {
    const k = style === 'pixel' ? 1 / 3 : DPR;
    if (!buf || bufStyle !== style) { buf = document.createElement('canvas'); bufStyle = style; }
    if (buf.width !== Math.round(W * k)) { buf.width = Math.round(W * k); buf.height = Math.round(H * k); }
    bctx = buf.getContext('2d'); bctx.setTransform(k, 0, 0, k, 0, 0); bctx.imageSmoothingEnabled = style !== 'pixel';
    return k;
  }
  const font = (px) => `800 ${px}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`;
  function text(x, str, X, Y, size, col, align = 'left', alpha = 1, scale = 1) {
    x.save(); x.globalAlpha = alpha;
    if (style === 'pixel') { const sc = 3 * Math.max(1, Math.round((size * scale) / 21)); x.translate(Math.round(X / 3) * 3, Math.round(Y / 3) * 3); LAB.pixfont.draw(x, str, 0, -Math.round(3.5 * sc / 3) * 3, sc, col, { align, outline: '#1d1726' }); x.restore(); return; }
    x.translate(X, Y); x.scale(scale, scale);
    x.font = font(size); x.textAlign = align; x.textBaseline = 'middle';
    if (style === 'neon') { x.shadowColor = col; x.shadowBlur = 12; x.fillStyle = '#ffffff'; x.fillText(str, 0, 0); x.shadowBlur = 0; x.strokeStyle = col; x.lineWidth = 1.5; x.strokeText(str, 0, 0); }
    else { x.lineJoin = 'round'; x.strokeStyle = '#1d1726'; x.lineWidth = size * 0.22; x.strokeText(str, 0, 0); x.fillStyle = col; x.fillText(str, 0, 0); }
    x.restore();
  }
  function draw() {
    const S = buildSprites(style), k = ensureBuf(), x = bctx, px = style === 'pixel';
    const R = (v) => (px ? Math.round(v * k) / k : v);
    x.save();
    // shake: offset + slight rotation from trauma²
    if (J.shake && G.trauma > 0) { const s = G.trauma * G.trauma, n = (f) => Math.sin(G.t * f) * Math.cos(G.t * f * 0.71); x.translate(W / 2 + n(53) * 16 * s, H / 2 + n(61) * 16 * s); x.rotate(n(37) * 0.035 * s); x.translate(-W / 2, -H / 2); }
    x.drawImage(S.bg, -20, -20, W + 40, H + 40);
    const shadow = (X, Y, w) => { if (style === 'neon') return; x.fillStyle = 'rgba(29,23,38,.22)'; x.beginPath(); x.ellipse(R(X), R(Y), w, w * 0.32, 0, 0, TAU); x.fill(); };
    const fr = (arr, ph = 0) => { const n = arr.length, i = Math.floor(G.t * 6 + ph) % n; return arr[(i + n) % n] || arr[0]; }; // phase can go negative
    const blit = (img, X, Y, sx = 1, sy = 1, rot = 0) => { const w = img.lw, h = img.lh; x.save(); x.translate(R(X), R(Y)); if (rot) x.rotate(rot); x.scale(sx, sy); x.drawImage(img, -w / 2, -h, w, h); x.restore(); };
    // coins under everything else
    for (const c of G.coins) { if (J.glow) { x.globalCompositeOperation = 'lighter'; x.drawImage(glow('#ffc533'), c.x - 22, c.y - 22, 44, 44); x.globalCompositeOperation = 'source-over'; } blit(fr(S.coin, c.t * 10), c.x, c.y + 13); }
    // enemies & player sorted by y
    const ents = G.enemies.map((e) => ({ y: e.y, e })).concat([{ y: G.player.y, p: true }]).sort((a, b) => a.y - b.y);
    for (const it of ents) {
      if (it.p) { const p = G.player, sq = J.squash ? p.sq : 0, bob = J.squash ? Math.sin(G.t * 12) * 0.04 * Math.min(1, Math.hypot(p.vx, p.vy) / 200) : 0; shadow(p.x, p.y + 4, 24); blit(fr(S.player), p.x, p.y + 6, p.face * (1 + sq * 0.18 - bob), 1 - sq * 0.15 + bob); continue; }
      const e = it.e, set = S.enemies[e.k], sq = J.squash ? e.sq : 0;
      shadow(e.x, e.y + 4, e.r * 0.85);
      blit(e.flash > 0 ? fr(set.white, e.ph) : fr(set.f, e.ph), e.x, e.y + e.r * 0.9, (1 + sq * 0.3) * (e.vx < 0 ? -1 : 1), 1 - sq * 0.25);
    }
    // shots with trails
    for (const s of G.shots) {
      if (J.trails && s.trail.length > 1) { x.lineCap = 'round'; for (let i = 0; i < s.trail.length - 1; i++) { const q = 1 - i / s.trail.length; x.strokeStyle = style === 'neon' ? `rgba(255,90,200,${q * 0.8})` : style === 'pixel' ? `rgba(255,232,120,${q})` : `rgba(140,220,255,${q * 0.85})`; x.lineWidth = (px ? 3 : 7) * q; x.beginPath(); x.moveTo(R(s.trail[i][0]), R(s.trail[i][1])); x.lineTo(R(s.trail[i + 1][0]), R(s.trail[i + 1][1])); x.stroke(); } }
      if (J.glow) { x.globalCompositeOperation = 'lighter'; x.drawImage(glow(style === 'neon' ? '#ff4fd0' : '#8fdcff'), s.x - 26, s.y - 26, 52, 52); x.globalCompositeOperation = 'source-over'; }
      x.save(); x.translate(R(s.x), R(s.y)); x.rotate(s.a); x.drawImage(S.shot, -15, -15, 30, 30); x.restore();
    }
    // particles
    for (const q of G.parts) {
      const a = Math.max(0, q.life / q.max);
      if (q.type === 'spark') { x.strokeStyle = q.col; x.globalAlpha = a; x.lineWidth = px ? 3 : q.w; x.lineCap = px ? 'butt' : 'round'; if (px) { x.fillStyle = q.col; x.fillRect(R(q.x), R(q.y), 3, 3); } else { x.beginPath(); x.moveTo(q.x, q.y); x.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); x.stroke(); } if (J.glow) { x.globalCompositeOperation = 'lighter'; x.drawImage(glow(q.col), q.x - 10, q.y - 10, 20, 20); x.globalCompositeOperation = 'source-over'; } }
      else if (q.type === 'puff') { const r = q.r * (1.6 - a * 0.6); x.globalAlpha = a * 0.9; x.fillStyle = style === 'neon' ? LAB.col.mix(q.col, '#0b0820', 0.5) : LAB.col.mix(q.col, '#ffffff', 0.45); if (px) { const rr = Math.max(1, Math.round(r / 3)), cx = Math.round(q.x / 3) * 3, cy = Math.round(q.y / 3) * 3; for (let j = -rr; j <= rr; j++) { const w = Math.floor(Math.sqrt(rr * rr - j * j + rr * 0.6)); x.fillRect(cx - w * 3, cy + j * 3, w * 6, 3); } } else { x.beginPath(); x.arc(q.x, q.y, r, 0, TAU); x.fill(); if (style === 'flat') { x.strokeStyle = 'rgba(29,23,38,.5)'; x.lineWidth = 2; x.stroke(); } else { x.strokeStyle = q.col; x.lineWidth = 1.5; x.stroke(); } } }
      else if (q.type === 'confetti') { x.globalAlpha = Math.min(1, a * 2); x.fillStyle = q.col; x.save(); x.translate(R(q.x), R(q.y)); if (!px) x.rotate(q.rot); x.scale(1, px ? 1 : Math.cos(q.rot * 1.7)); x.fillRect(-4, -2.5, px ? 3 : 8, px ? 3 : 5); x.restore(); }
      else if (q.type === 'ring') { x.globalAlpha = a; x.strokeStyle = style === 'neon' ? '#ff9ae6' : '#ffffff'; x.lineWidth = (px ? 3 : 6) * a + 1; x.beginPath(); x.arc(R(q.x), R(q.y), q.r, 0, TAU); x.stroke(); }
    }
    x.globalAlpha = 1;
    // score pops
    for (const q of G.pops) { const age = 1 - q.life / q.max, s = age < 0.18 ? LAB.ease.back(age / 0.18) : 1; text(x, q.text, q.x, q.y, q.big ? 40 : 26, q.col, 'center', Math.min(1, q.life * 3), s); }
    x.restore();
    // HUD (not shaken)
    text(x, 'SCORE ' + String(Math.round(G.shown)).padStart(6, '0'), 26, 36, 26, '#ffd23e', 'left', 1, 1 + G.bump * 0.25);
    if (G.combo > 1 && G.comboT > 0) text(x, G.combo + 'x', W - 30, 36, 26, '#ff6fb5', 'right');
    // CRT: scanlines + vignette + flicker
    if (J.crt) {
      x.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1);
      const g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.015})`; x.fillRect(0, 0, W, H);
    }
    // blit to the visible canvas
    const cw = cv.width, ch = cv.height;
    view.setTransform(1, 0, 0, 1, 0, 0); view.imageSmoothingEnabled = !px;
    if (J.crt && !px) { view.drawImage(buf, 0, 0, cw, ch); view.globalCompositeOperation = 'lighter'; view.globalAlpha = 0.18; view.drawImage(buf, 2, 0, cw, ch); view.globalAlpha = 1; view.globalCompositeOperation = 'source-over'; }
    else view.drawImage(buf, 0, 0, cw, ch);
  }

  /* ---------- loop & UI ---------- */
  function fit() { const w = Math.min(cv.parentElement.clientWidth, 960); cv.style.width = w + 'px'; cv.style.height = (w * H) / W + 'px'; cv.width = Math.round(w * DPR); cv.height = Math.round(((w * H) / W) * DPR); }
  window.addEventListener('resize', fit); fit();
  cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); G.pointer = { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, t: G.t }; });
  cv.addEventListener('pointerleave', () => (G.pointer = null));
  let last = performance.now(), fpsT = 0, frames = 0, paused = false;
  const stat = document.getElementById('stat');
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) {
      G.trauma = Math.max(0, G.trauma - dt * 1.6);
      if (G.freeze > 0) G.freeze -= dt; else update(dt);
      draw();
    }
    frames++; fpsT += dt; if (fpsT > 0.5) { stat.textContent = `${Math.round(frames / fpsT)} fps · ${G.parts.length} particles · ${G.enemies.length} enemies · style: ${style}`; frames = 0; fpsT = 0; }
    requestAnimationFrame(loop);
  }
  // controls
  const tg = document.getElementById('toggles');
  for (const k of Object.keys(J)) { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = J[k]; i.dataset.k = k; i.addEventListener('change', () => { J[k] = i.checked; if (k === 'sound' && i.checked) LAB.sfx.ctx(); }); const l = document.createElement('label'); l.append(i, LABELS[k]); tg.append(l); }
  const setAll = (v) => { for (const k of Object.keys(J)) if (k !== 'crt' && k !== 'sound') { J[k] = v; tg.querySelector(`[data-k=${k}]`).checked = v; } };
  document.getElementById('allOn').onclick = () => setAll(true);
  document.getElementById('allOff').onclick = () => setAll(false);
  document.getElementById('pause').onclick = (e) => { paused = !paused; e.target.textContent = paused ? '▶ Resume' : '❚❚ Pause'; };
  const chips = document.getElementById('styles');
  for (const s of LAB.STYLES) { const b = document.createElement('button'); b.className = 'btn small' + (s === style ? ' on' : ''); b.textContent = LAB.STYLE_NAMES[s]; b.onclick = () => { style = s; chips.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }; chips.append(b); }
  window.JUICE = { J, setStyle: (s) => (style = s), G: () => G, setAll };
  buildSprites('flat');
  requestAnimationFrame(loop);
  window.LAB_READY = true;
})();
