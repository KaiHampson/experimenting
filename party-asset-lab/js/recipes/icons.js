/* Icons (UI glyphs) and emotes. LAB.icon(d, name, size) is shared with power-ups and the UI kit.
   Icons are drawn in a [-1,1] box with roles: icon, icon2, white, dark. */
(function () {
  'use strict';
  const { geo: G, col, PAL, TAU, rng } = LAB;
  const heartPts = (cx = 0, cy = 0, s = 1, n = 36) => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU; return [cx + ((16 * Math.pow(Math.sin(t), 3)) / 17) * s, cy - ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17) * s - 0.1 * s]; });
  G.heart = heartPts;

  const ICONS = {
    heart(d) { d.fill(heartPts(0, 0.05, 1.05), 'icon'); d.ell(-0.45, -0.35, 0.2, 0.13, '#fff', { hl: true }, -0.6); },
    star(d) { d.fill(G.roundPoly(G.star(0, 0.08, 1.05, 0.48, 5), 0.08), 'icon'); d.ell(-0.25, -0.2, 0.14, 0.09, '#fff', { hl: true }, -0.6); },
    bolt(d) { d.fill([[0.22, -1], [-0.62, 0.14], [-0.06, 0.14], [-0.3, 1], [0.62, -0.24], [0.06, -0.24], [0.36, -1]], 'icon'); },
    shield(d) { const S = G.roundPoly([[0, -1], [0.85, -0.68], [0.78, 0.2], [0, 1], [-0.78, 0.2], [-0.85, -0.68]], 0.12); d.fill(S, 'icon'); d.fill(G.clip(S, G.box(0, -2, 2, 2)), 'icon2', { ol: false }); },
    crown(d) { d.fill([[-0.9, 0.55], [-0.98, -0.55], [-0.45, -0.05], [0, -0.78], [0.45, -0.05], [0.98, -0.55], [0.9, 0.55]], 'icon'); d.rect(-0.92, 0.45, 1.84, 0.4, 'icon2', {}, 0.1); for (const x of [-0.5, 0, 0.5]) d.circ(x, 0.65, 0.11, PAL.red, { sh: false }); },
    trophy(d) { for (const s of [-1, 1]) d.line(G.arc(s * 0.62, -0.38, 0.32, 0.36, s > 0 ? -Math.PI / 2 : Math.PI * 1.5, s > 0 ? Math.PI / 2 : Math.PI / 2, 8), 0.16, 'icon'); d.fill([[-0.7, -0.9], [0.7, -0.9], [0.6, -0.2], [0.25, 0.25], [-0.25, 0.25], [-0.6, -0.2]], 'icon'); d.rect(-0.12, 0.2, 0.24, 0.4, 'icon2'); d.rect(-0.55, 0.55, 1.1, 0.35, 'icon2', {}, 0.08); d.fill(G.star(0, -0.42, 0.25, 0.11, 5), '#fff', { sh: false, ol: false }); },
    skull(d) { d.circ(0, -0.2, 0.82, 'icon'); d.fill(G.rrect(-0.48, 0.25, 0.96, 0.62, 0.15), 'icon'); for (const s of [-1, 1]) d.circ(s * 0.33, -0.15, 0.22, 'dark', { sh: false, ol: false }); d.fill([[0, 0.12], [-0.1, 0.32], [0.1, 0.32]], 'dark', { ol: false }); for (const x of [-0.2, 0, 0.2]) d.line([[x, 0.55], [x, 0.85]], 0.06, 'dark', { ol: false }); },
    gear(d) { const pts = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, rr = Math.floor((i + 1) / 2) % 2 ? 1 : 0.74; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } d.fill(pts, 'icon'); d.circ(0, 0, 0.32, 'icon2'); },
    home(d) { d.fill([[0, -0.95], [1, 0.02], [0.72, 0.02], [0.72, 0.95], [-0.72, 0.95], [-0.72, 0.02], [-1, 0.02]], 'icon'); d.rect(-0.2, 0.35, 0.4, 0.6, 'icon2', {}, 0.08); },
    play(d) { d.fill(G.roundPoly([[-0.62, -0.88], [0.9, 0], [-0.62, 0.88]], 0.14), 'icon'); },
    pause(d) { d.rect(-0.7, -0.85, 0.5, 1.7, 'icon', {}, 0.12); d.rect(0.2, -0.85, 0.5, 1.7, 'icon', {}, 0.12); },
    sound(d) { d.fill([[-0.95, -0.35], [-0.45, -0.35], [0.1, -0.85], [0.1, 0.85], [-0.45, 0.35], [-0.95, 0.35]], 'icon'); d.line(G.arc(0.15, 0, 0.4, 0.42, -0.9, 0.9, 6), 0.14, 'icon'); d.line(G.arc(0.15, 0, 0.75, 0.75, -0.9, 0.9, 8), 0.14, 'icon'); },
    mute(d) { d.fill([[-0.95, -0.35], [-0.45, -0.35], [0.1, -0.85], [0.1, 0.85], [-0.45, 0.35], [-0.95, 0.35]], 'icon'); d.line([[0.35, -0.35], [0.95, 0.35]], 0.16, PAL.red); d.line([[0.95, -0.35], [0.35, 0.35]], 0.16, PAL.red); },
    lock(d) { d.line([[-0.45, 0], [-0.45, -0.4]].concat(G.arc(0, -0.4, 0.45, 0.48, Math.PI, TAU, 8), [[0.45, 0]]), 0.2, 'icon2'); d.fill(G.rrect(-0.75, -0.1, 1.5, 1.05, 0.18), 'icon'); d.circ(0, 0.3, 0.15, 'dark', { ol: false, sh: false }); d.rect(-0.06, 0.32, 0.12, 0.3, 'dark', { ol: false, sh: false }); },
    clock(d) { d.circ(0, 0, 0.95, 'icon'); d.circ(0, 0, 0.72, 'white'); d.line([[0, 0], [0, -0.5]], 0.13, 'dark', { ol: false }); d.line([[0, 0], [0.38, 0.2]], 0.13, 'dark', { ol: false }); d.circ(0, 0, 0.1, 'dark', { ol: false }); },
    flag(d) { d.line([[-0.7, -0.95], [-0.7, 0.95]], 0.14, 'icon2'); d.fill([[-0.65, -0.9]].concat(G.smooth([[-0.65, -0.9], [0, -0.75], [0.4, -0.95], [0.9, -0.8]], false, 3).slice(1), [[0.9, 0.05]], G.smooth([[0.9, 0.05], [0.4, -0.1], [0, 0.08], [-0.65, -0.05]], false, 3).slice(1)), 'icon'); },
    sword(d) { d.save(); d.rotate(Math.PI / 4); d.fill([[-0.15, 0.4], [-0.15, -0.78], [0, -1.05], [0.15, -0.78], [0.15, 0.4]], 'white'); d.rect(-0.45, 0.35, 0.9, 0.16, 'icon2', {}, 0.06); d.rect(-0.1, 0.5, 0.2, 0.42, 'icon', {}, 0.05); d.circ(0, 1, 0.12, 'icon2'); d.restore(); },
    controller(d) { d.fill(G.smooth([[-0.6, -0.5], [0.6, -0.5], [0.95, -0.2], [1, 0.55], [0.7, 0.7], [0.4, 0.3], [-0.4, 0.3], [-0.7, 0.7], [-1, 0.55], [-0.95, -0.2]], true, 3), 'icon'); d.rect(-0.62, -0.17, 0.4, 0.12, 'dark', { ol: false }); d.rect(-0.48, -0.31, 0.12, 0.4, 'dark', { ol: false }); d.circ(0.4, -0.2, 0.1, PAL.red, { sh: false }); d.circ(0.6, -0.02, 0.1, PAL.yellow, { sh: false }); },
    chat(d) { d.fill(G.rrect(-0.95, -0.8, 1.9, 1.3, 0.35), 'icon'); d.fill([[-0.4, 0.4], [-0.55, 0.95], [0.05, 0.4]], 'icon', { ol: false }); for (const x of [-0.45, 0, 0.45]) d.circ(x, -0.15, 0.13, 'white', { ol: false, sh: false }); },
    check(d) { d.line([[-0.7, 0.02], [-0.2, 0.52], [0.75, -0.55]], 0.36, 'icon'); },
    cross(d) { d.line([[-0.6, -0.6], [0.6, 0.6]], 0.36, 'icon'); d.line([[0.6, -0.6], [-0.6, 0.6]], 0.36, 'icon'); },
    plus(d) { d.fill(G.roundPoly([[-0.25, -0.85], [0.25, -0.85], [0.25, -0.25], [0.85, -0.25], [0.85, 0.25], [0.25, 0.25], [0.25, 0.85], [-0.25, 0.85], [-0.25, 0.25], [-0.85, 0.25], [-0.85, -0.25], [-0.25, -0.25]], 0.1), 'icon'); },
    coin(d) { d.circ(0, 0, 0.95, 'icon'); d.circ(0, 0, 0.68, 'icon2'); d.fill(G.star(0, 0.03, 0.45, 0.2, 5), 'icon', { sh: false }); },
    pin(d) { d.fill([[0, 1]].concat(G.arc(0, -0.25, 0.68, 0.68, Math.PI * 0.82, Math.PI * 2.18, 16)), 'icon'); d.circ(0, -0.25, 0.27, 'white', { sh: false }); },
    users(d) { d.circ(0.35, -0.4, 0.32, 'icon2'); d.fill(G.arc(0.35, 0.55, 0.55, 0.55, Math.PI, TAU, 10), 'icon2'); d.circ(-0.25, -0.3, 0.38, 'icon'); d.fill(G.arc(-0.25, 0.8, 0.68, 0.7, Math.PI, TAU, 10), 'icon'); },
    refresh(d) { d.line(G.arc(0, 0, 0.7, 0.7, -0.6, Math.PI * 1.6, 14), 0.22, 'icon'); d.fill([[0.45, -0.95], [0.95, -0.35], [0.25, -0.25]], 'icon'); },
    magnet(d) { const U = G.arc(0, 0.05, 0.7, 0.7, 0, Math.PI, 12); d.fill(G.ribbon([[0.7, -0.75]].concat(U, [[-0.7, -0.75]]), 0.45, 0.45, false), PAL.red); for (const s of [-1, 1]) d.rect(s * 0.7 - 0.23, -0.95, 0.46, 0.35, 'white', {}, 0.05); },
    bomb(d) { d.circ(-0.08, 0.15, 0.78, 'dark'); d.rect(0.15, -0.72, 0.38, 0.3, 'icon2', {}, 0.05); d.line(G.quad([0.35, -0.72], [0.45, -1], [0.75, -0.95]), 0.1, PAL.tan, { ol: false }); d.fill(G.star(0.8, -0.95, 0.28, 0.1, 6), PAL.yellow, { gl: true }); d.ell(-0.38, -0.12, 0.2, 0.13, '#fff', { hl: true }, -0.6); },
    speed(d) { d.line([[-0.75, -0.7], [-0.05, 0], [-0.75, 0.7]], 0.34, 'icon'); d.line([[0.05, -0.7], [0.75, 0], [0.05, 0.7]], 0.34, 'icon'); },
    x2(d) { d.text('X2', 0, 0.02, 1.15, 0.3, 'icon'); },
    dice(d) { d.fill(G.rrect(-0.85, -0.85, 1.7, 1.7, 0.32), 'white'); for (const [x, y] of [[-0.42, -0.42], [0.42, -0.42], [0, 0], [-0.42, 0.42], [0.42, 0.42]]) d.circ(x, y, 0.15, 'icon', { ol: false, sh: false }); },
    gift(d) { d.rect(-0.85, -0.3, 1.7, 1.2, 'icon'); d.rect(-0.95, -0.55, 1.9, 0.4, 'icon'); d.rect(-0.14, -0.55, 0.28, 1.45, 'icon2', { ol: false }); for (const s of [-1, 1]) d.ell(s * 0.32, -0.72, 0.3, 0.18, 'icon2', {}, s * 0.5); },
    music(d) { d.line([[-0.25, 0.6], [-0.25, -0.75], [0.7, -0.95], [0.7, 0.4]], 0.16, 'icon'); d.ell(-0.48, 0.62, 0.3, 0.24, 'icon', {}, -0.3); d.ell(0.47, 0.42, 0.3, 0.24, 'icon', {}, -0.3); },
    hourglass(d) { d.rect(-0.75, -0.98, 1.5, 0.22, 'icon2', {}, 0.08); d.rect(-0.75, 0.76, 1.5, 0.22, 'icon2', {}, 0.08); d.fill([[-0.6, -0.76], [0.6, -0.76], [0.08, 0], [0.6, 0.76], [-0.6, 0.76], [-0.08, 0]], 'white'); d.fill([[-0.4, 0.76], [0.4, 0.76], [0, 0.3]], 'icon', { ol: false }); d.fill([[-0.35, -0.5], [0.35, -0.5], [0, -0.1]], 'icon', { ol: false }); },
  };
  LAB.ICONS = Object.keys(ICONS);
  LAB.icon = function (d, name, s) { d.save(); d.scale(s); (ICONS[name] || ICONS.star)(d); d.restore(); };

  const ICON_COLORS = { heart: 'red', star: 'yellow', bolt: 'yellow', shield: 'sky', crown: 'gold', trophy: 'gold', skull: 'white', gear: 'grey', home: 'orange', play: 'green', pause: 'blue', sound: 'teal', mute: 'grey', lock: 'gold', clock: 'sky', flag: 'red', sword: 'purple', controller: 'purple', chat: 'sky', check: 'green', cross: 'red', plus: 'green', coin: 'gold', pin: 'red', users: 'blue', refresh: 'teal', magnet: 'red', bomb: 'grey', speed: 'orange', x2: 'pink', dice: 'red', gift: 'pink', music: 'purple', hourglass: 'tan' };
  LAB.def({
    id: 'icon', cat: 'icons', name: 'UI icon set', box: [32, 32], px: 1, lw: 1.5, states: ['idle'], pad: 0.18,
    blurb: `${LAB.ICONS.length} UI icons built from primitives; one colour param recolours each.`,
    presets: LAB.ICONS.map((k) => ({ icon: k, color: ICON_COLORS[k] })),
    params: [{ k: 'icon', t: 'enum', o: LAB.ICONS }, { k: 'color', t: 'color', o: LAB.HUES.concat(['gold', 'grey', 'white', 'tan']) }],
    build(P, A, d) {
      const c = PAL[P.color];
      d.pal = { icon: c, icon2: col.shift(c, -0.18), white: '#fffaf0', dark: PAL.ink };
      const pulse = 1 + Math.sin((A.t / 1.6) * TAU) * 0.03;
      LAB.icon(d, P.icon, 13 * pulse);
    },
  });

  /* ======================= EMOTES ======================= */
  const EYES = ['dot', 'happy', 'wide', 'angry', 'closed', 'heart', 'star', 'x', 'shades', 'spiral', 'wink', 'cry', 'sad', 'side'];
  const MOUTHS = ['smile', 'grin', 'laugh', 'frown', 'o', 'wavy', 'tongue', 'flat', 'smirk', 'teeth'];
  const EXTRAS = ['none', 'blush', 'tears', 'sweat', 'anger', 'zzz', 'hearts', 'steam', 'question', 'sparkle', 'confetti'];
  const PRESETS = [
    { name: 'happy', eyes: 'happy', mouth: 'smile', extra: 'blush' }, { name: 'laugh', eyes: 'happy', mouth: 'laugh', extra: 'tears' },
    { name: 'love', eyes: 'heart', mouth: 'smile', extra: 'hearts' }, { name: 'angry', eyes: 'angry', mouth: 'teeth', extra: 'anger', face: 'orange' },
    { name: 'sad', eyes: 'sad', mouth: 'frown', extra: 'none' }, { name: 'cry', eyes: 'cry', mouth: 'wavy', extra: 'tears' },
    { name: 'shock', eyes: 'wide', mouth: 'o', extra: 'sweat' }, { name: 'cool', eyes: 'shades', mouth: 'smirk', extra: 'sparkle' },
    { name: 'sleepy', eyes: 'closed', mouth: 'o', extra: 'zzz' }, { name: 'dizzy', eyes: 'spiral', mouth: 'wavy', extra: 'none' },
    { name: 'smug', eyes: 'side', mouth: 'smirk', extra: 'none' }, { name: 'wink', eyes: 'wink', mouth: 'tongue', extra: 'blush' },
    { name: 'party', eyes: 'happy', mouth: 'grin', extra: 'confetti' }, { name: 'think', eyes: 'side', mouth: 'flat', extra: 'question' },
    { name: 'fuming', eyes: 'angry', mouth: 'frown', extra: 'steam', face: 'red' }, { name: 'gg', eyes: 'star', mouth: 'grin', extra: 'sparkle' },
    { name: 'ko', eyes: 'x', mouth: 'wavy', extra: 'none', face: 'lime' },
  ];
  LAB.def({
    id: 'emote', cat: 'icons', name: 'Emote', box: [48, 48], px: 1.2, lw: 1.8, states: ['idle'], pad: 0.22, dur: { idle: 1.6 },
    blurb: 'Emote wheel faces: eyes × mouth × extra (14 × 10 × 11 combos); presets shown first.',
    presets: PRESETS.map((p) => ({ face: p.face || 'yellow', eyes: p.eyes, mouth: p.mouth, extra: p.extra })),
    params: [{ k: 'face', t: 'color', o: ['yellow', 'orange', 'pink', 'sky', 'lime', 'purple', 'red', 'teal'] }, { k: 'eyes', t: 'enum', o: EYES }, { k: 'mouth', t: 'enum', o: MOUTHS }, { k: 'extra', t: 'enum', o: EXTRAS }],
    build(P, A, d) {
      const t = A.t, T = A.T, fc = PAL[P.face];
      d.pal = { face: fc, face2: col.shift(fc, -0.12), eye: PAL.ink, white: '#ffffff', mouth: '#5b2333', tongue: '#ff6f8e', tear: '#6fd0ff', blush: '#ff7f9e', heart: PAL.red, star: PAL.yellow, shades: PAL.ink, anger: PAL.red, steam: '#ffffff' };
      const bounce = Math.abs(Math.sin(T * TAU)) * 2.4, shake = P.extra === 'anger' || P.extra === 'steam' ? Math.sin(t * 40) * 0.8 : 0;
      const rot = P.eyes === 'spiral' ? Math.sin(T * TAU) * 0.15 : 0;
      d.save(); d.translate(shake, -bounce + 2); d.rotate(rot); d.scale(1 + bounce * 0.012, 1 - bounce * 0.012);
      const R = 19;
      if (P.extra === 'steam') for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const q = (T * 2 + k * 0.5) % 1; d.circ(s * (R * 0.55 + q * 9), -R * 0.95 - q * 12, 2 + q * 3.5, 'steam', { sh: false }); }
      d.circ(0, 0, R, 'face');
      d.ell(-R * 0.45, -R * 0.55, R * 0.25, R * 0.14, '#fff', { hl: true }, -0.6);
      const ey = -4, ex = 7.2, no = { ol: false };
      // eyes
      const E = P.eyes;
      for (const s of [-1, 1]) {
        const x = s * ex;
        if (E === 'dot' || (E === 'wink' && s < 0)) d.ell(x, ey, 2.4, 3.2, 'eye', { sh: false });
        else if (E === 'happy' || (E === 'wink' && s > 0)) d.line(G.arc(x, ey + 1.5, 3.4, 3.4, Math.PI * 1.15, Math.PI * 1.85, 6), 2, 'eye', no);
        else if (E === 'closed') d.line([[x - 3.4, ey + 1], [x + 3.4, ey + 1]], 2, 'eye', no);
        else if (E === 'cry') d.line(G.arc(x, ey - 1, 3.4, 3, Math.PI * 0.15, Math.PI * 0.85, 6), 2, 'eye', no);
        else if (E === 'wide') { d.ell(x, ey, 4.6, 5.4, 'white'); d.circ(x, ey + 0.5, 1.8, 'eye', { ol: false, sh: false }); }
        else if (E === 'angry' || E === 'sad') { d.ell(x, ey + 1, 2.3, 2.9, 'eye', { sh: false }); const inner = E === 'angry' ? 2 : -2; d.line([[x - s * 4.5, ey - 5 + (E === 'angry' ? -1 : 1.5)], [x + s * 1.5, ey - 5 + inner]].map((p) => p), 1.8, 'eye', no); }
        else if (E === 'heart') { const k = 1 + Math.sin(t * 8) * 0.12; d.fill(heartPts(x, ey, 4.6 * k), 'heart'); }
        else if (E === 'star') d.fill(G.star(x, ey, 5, 2.3, 5, -Math.PI / 2 + t), 'star');
        else if (E === 'x') { d.line([[x - 3, ey - 3], [x + 3, ey + 3]], 2, 'eye', no); d.line([[x + 3, ey - 3], [x - 3, ey + 3]], 2, 'eye', no); }
        else if (E === 'spiral') { const sp = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU * 2 + t * 6 * s, rr = (i / 24) * 4.2; sp.push([x + Math.cos(a) * rr, ey + Math.sin(a) * rr]); } d.line(sp, 1.4, 'eye', no); }
        else if (E === 'side') { d.ell(x, ey, 4.4, 3.4, 'white'); d.circ(x + 2, ey + 0.4, 1.8, 'eye', { ol: false, sh: false }); d.line([[x - 4, ey - 2.6], [x + 4, ey - 2.6]], 1.8, 'face2', no); }
      }
      if (E === 'shades') { d.fill(G.roundPoly([[-13, ey - 4], [-1.5, ey - 4], [-2.5, ey + 3], [-11, ey + 3]], 2), 'shades'); d.fill(G.roundPoly([[13, ey - 4], [1.5, ey - 4], [2.5, ey + 3], [11, ey + 3]], 2), 'shades'); d.line([[-2, ey - 3], [2, ey - 3]], 1.6, 'shades', no); d.line([[-10, ey - 2], [-7, ey + 1]], 1.2, '#fff', no); }
      // mouth
      const my = 8, M = P.mouth;
      if (M === 'smile') d.line(G.arc(0, my - 3, 6, 4.5, 0.15 * Math.PI, 0.85 * Math.PI, 8), 2, 'mouth', no);
      else if (M === 'grin' || M === 'laugh') { const h = M === 'laugh' ? 8 : 5.5; const m = [[-7, my - 1]].concat(G.arc(0, my - 1, 7, h, 0, Math.PI, 10).reverse().slice(1, -1), [[7, my - 1]]); d.fill(m, 'mouth', { sh: false }); if (M === 'grin') d.fill(G.clip(G.box(-8, my - 1, 8, my + 1.4), m), 'white', { ol: false, sh: false }); else d.fill(G.clip(G.ell(0, my + h - 1, 4.5, 3), m), 'tongue', { ol: false, sh: false }); }
      else if (M === 'frown') d.line(G.arc(0, my + 4, 5.5, 4, 1.15 * Math.PI, 1.85 * Math.PI, 8), 2, 'mouth', no);
      else if (M === 'o') d.ell(0, my + 1, 2.8 + Math.sin(t * 3) * 0.4, 3.4, 'mouth', { sh: false });
      else if (M === 'wavy') { const w = []; for (let i = 0; i <= 10; i++) w.push([-6 + i * 1.2, my + 1 + Math.sin(i * 1.4 + t * 6) * 1.2]); d.line(w, 1.8, 'mouth', no); }
      else if (M === 'tongue') { d.line(G.arc(0, my - 3, 6, 4.5, 0.15 * Math.PI, 0.85 * Math.PI, 8), 2, 'mouth', no); d.fill(G.arc(2.2, my + 1.2, 2.6, 3.2 + Math.sin(t * 5) * 0.4, 0, Math.PI, 8), 'tongue'); }
      else if (M === 'flat') d.line([[-4.5, my + 1], [4.5, my + 1]], 2, 'mouth', no);
      else if (M === 'smirk') d.line(G.quad([-5, my + 1.5], [1, my + 2.5], [6, my - 1.5]), 2, 'mouth', no);
      else { const m = G.rrect(-7, my - 2, 14, 6.5, 2.5); d.fill(m, 'white'); d.line([[-7, my + 1.2], [7, my + 1.2]], 1, 'mouth', no); for (const x of [-3.5, 0, 3.5]) d.line([[x, my - 2], [x, my + 4.5]], 1, 'mouth', no); }
      // extras
      const X = P.extra;
      if (X === 'blush') for (const s of [-1, 1]) d.ell(s * 12, 4, 3.6, 2.2, 'blush', { ol: false, sh: false, a: 0.75 });
      else if (X === 'tears') for (const s of [-1, 1]) { const q = (T * 1.5 + (s > 0 ? 0.5 : 0)) % 1; d.fill(G.smooth([[0, -3], [2, 0], [1.4, 2], [0, 2.6], [-1.4, 2], [-2, 0]], true, 3).map(([x, y]) => [s * (ex + 3) + x, ey + 4 + q * 16 + y]), 'tear'); }
      else if (X === 'sweat') { const q = (T * 1) % 1; d.fill(G.smooth([[0, -4], [2.6, 0], [1.8, 2.6], [0, 3.4], [-1.8, 2.6], [-2.6, 0]], true, 3).map(([x, y]) => [14 + x, -12 + q * 6 + y]), 'tear'); }
      else if (X === 'anger') { const k = 1 + Math.sin(t * 10) * 0.15; d.save(); d.translate(11, -12); d.scale(k); for (let i = 0; i < 4; i++) { d.save(); d.rotate((i * Math.PI) / 2 + Math.PI / 4); d.line(G.arc(3.4, 0, 2.2, 2.2, Math.PI * 0.6, Math.PI * 1.4, 4), 1.6, 'anger', no); d.restore(); } d.restore(); }
      else if (X === 'zzz') for (let i = 0; i < 3; i++) { const q = (T + i / 3) % 1; d.text('Z', 13 + q * 8, -10 - q * 16, 4 + q * 4, 1.2, 'eye', no); }
      else if (X === 'hearts') for (let i = 0; i < 3; i++) { const q = (T + i / 3) % 1, k = Math.sin(q * Math.PI); d.fill(heartPts(-14 + i * 14 + Math.sin(q * 6 + i) * 3, -16 - q * 12, 3.2 * k + 0.2), 'heart'); }
      else if (X === 'question') { const b = Math.abs(Math.sin(T * TAU * 1.5)) * 3; d.text('?', 13, -20 - b, 9, 2, PAL.sky); }
      else if (X === 'sparkle') for (let i = 0; i < 3; i++) { const q = (T * 1.2 + i / 3) % 1, k = Math.sin(q * Math.PI) * 4; if (k > 0.4) d.fill(G.star([-17, 18, 14][i], [-14, -10, 14][i], k, k * 0.3, 4), 'star', { gl: true }); }
      else if (X === 'confetti') { const cc = ['#ec4d5c', '#48b4f2', '#ffd23e', '#3fbb6c', '#f566b4']; for (let i = 0; i < 9; i++) { const q = (T + i * 0.37) % 1, x = -22 + ((i * 11) % 44), y = -26 + q * 30; d.save(); d.translate(x + Math.sin(q * 8 + i) * 2, y); d.rotate(q * 9 + i); d.fill(G.box(-1.6, -1, 1.6, 1), cc[i % 5], { sh: false }); d.restore(); } }
      d.restore();
    },
  });
  LAB.EMOTE_NAMES = PRESETS.map((p) => p.name);
})();
