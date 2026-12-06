/* techniques/ui.html — the same five UI pieces (button, panel, scoreboard rows, timer, notification) built once
   as HTML and restyled per art style. Pixel text uses the code-drawn bitmap font; icons and avatars are recipe sprites. */
(function () {
  'use strict';
  const { render: RN, anim: A, byId } = LAB;
  const STY = [
    ['flat', 'Flat + outline', 'Rounded corners, a thick ink outline and a hard drop shadow that disappears when pressed. Matches the flat asset style.'],
    ['pixel', 'Pixel art', 'Square "stair-step" borders made from box-shadows, a 5×7 bitmap font drawn in code, and a limited palette. Text is rendered to canvases at integer scale.'],
    ['neon', 'Neon line', 'Thin glowing outlines (layered box-shadow and text-shadow), uppercase spaced type and a subtle flicker on hover.'],
    ['poly', 'Low-poly 3D', 'Chamfered corners (clip-path), faceted gradients and an extruded button side, plus a slight 3D tilt on hover. Pure CSS, no WebGL.'],
    ['sketch', 'Sketch / storybook', 'Wobbly hand-drawn borders (irregular radii plus an SVG displacement filter), paper tone and a handwriting system font.'],
  ];
  const PLAYERS = [['Pip', 'happy', 'yellow'], ['Mabel', 'cool', 'pink'], ['Zed', 'smug', 'teal'], ['Kiko', 'party', 'purple']];
  const scores = [1240, 1180, 960, 720];
  const emoteR = byId.emote, iconR = byId.icon;
  const ePreset = (name) => { const i = LAB.EMOTE_NAMES.indexOf(name); return LAB.variant(emoteR, Math.max(0, i)); };
  const spr = (R, P, st, px) => { let F = A.thumb(R, P, { tight: true }); const s = Math.min(2, window.devicePixelRatio || 1); const n = st === 'pixel' ? px : Math.round(px * s); if (st === 'pixel') F = Object.assign({}, F, { px: Math.max(F.view.w / n, F.view.h / n) }); const c = RN.toCanvas(F, st === 'poly' || st === 'sketch' ? 'flat' : st, n, n); c.style.width = c.style.height = px + 'px'; if (st === 'pixel') { c.style.width = c.style.height = px * 2 + 'px'; c.style.imageRendering = 'pixelated'; } return c; };
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) e.append(k); return e; };
  const T = (s) => { const e = el('span', 't'); e.dataset.t = s; e.textContent = s; return e; };
  const PIXCOL = { 't-btn': '#1d1726', 't-btnp': '#ffffff', 't-title': '#ffd23e', 't-body': '#e9f3ff', 't-name': '#e9f3ff', 't-score': '#ffd23e', 't-num': '#ffffff', 't-toast': '#1d1726' };
  function pixify(root) { // swap text for bitmap-font canvases
    root.querySelectorAll('.t').forEach((e) => {
      const scale = +(e.dataset.scale || 2), colr = e.dataset.col || PIXCOL[e.dataset.role] || '#fff';
      e.textContent = ''; const c = LAB.pixfont.canvas(e.dataset.t, scale, colr, e.dataset.role === 't-title' ? { shadow: '#1d1726' } : {}); c.style.display = 'block'; e.append(c);
    });
  }
  const role = (e, r, scale) => { e.dataset.role = r; if (scale) e.dataset.scale = scale; return e; };

  function kit(st) {
    const root = el('div', 'kit ui-' + st);
    // 1 buttons
    const b1 = el('button', 'u-btn primary', role(T('PLAY'), 't-btnp', 3)), b2 = el('button', 'u-btn', role(T('Options'), 't-btn')), b3 = el('button', 'u-btn icon', spr(iconR, Object.assign(LAB.variant(iconR, 0), { icon: 'sound', color: 'sky' }), st, 22));
    for (const b of [b1, b2, b3]) b.addEventListener('click', () => LAB.sfx && LAB.sfx.play('click', 0.4));
    root.append(el('div', 'c c-btn', el('div', 'lab', 'Button'), el('div', 'btnrow', b1, b2, b3)));
    // 2 panel
    const panel = el('div', 'u-panel', el('div', 'u-title', role(T('Round 2'), 't-title', 3)), el('p', 'u-body', role(T('First to 10 coins wins!'), 't-body')), el('div', 'u-actions', el('button', 'u-btn small primary', role(T('Ready'), 't-btnp')), el('button', 'u-btn small', role(T('Leave'), 't-btn'))));
    root.append(el('div', 'c c-panel', el('div', 'lab', 'Panel'), panel));
    // 3 scoreboard
    const board = el('div', 'u-board');
    PLAYERS.forEach(([name, emo], i) => {
      const row = el('div', 'u-row', el('span', 'rank', role(T(String(i + 1)), 't-num')), spr(emoteR, ePreset(emo), st, 26), el('span', 'name', role(T(name), 't-name')), el('span', 'score', role(T(String(scores[i])), 't-score')));
      row.dataset.i = i; board.append(row);
    });
    root.append(el('div', 'c c-board', el('div', 'lab', 'Scoreboard rows'), board));
    // 4 timer
    const ring = st === 'pixel' ? document.createElement('canvas') : document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    if (st !== 'pixel') { ring.setAttribute('viewBox', '0 0 100 100'); ring.innerHTML = st === 'poly' ? Array.from({ length: 12 }, (_, k) => { const a0 = (k / 12) * Math.PI * 2 - Math.PI / 2 + 0.04, a1 = ((k + 1) / 12) * Math.PI * 2 - Math.PI / 2 - 0.04, p = (r, a) => `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`; return `<polygon class="seg" data-k="${k}" points="${p(46, a0)} ${p(46, a1)} ${p(34, a1)} ${p(34, a0)}"/>`; }).join('') : '<circle class="track" cx="50" cy="50" r="40"/><circle class="bar" cx="50" cy="50" r="40" pathLength="100" stroke-dasharray="100" transform="rotate(-90 50 50)"/>'; }
    else { ring.width = ring.height = 40; ring.style.width = ring.style.height = '96px'; ring.style.imageRendering = 'pixelated'; }
    const num = el('span', 'num', role(T('10'), 't-num', 4));
    const timer = el('div', 'u-timer', ring, num);
    root.append(el('div', 'c c-timer', el('div', 'lab', 'Timer'), timer));
    // 5 notification
    const toast = el('div', 'u-toast', spr(iconR, Object.assign(LAB.variant(iconR, 0), { icon: 'users', color: 'green' }), st, st === 'pixel' ? 13 : 24), el('span', 'msg', role(T('Kiko joined!'), 't-toast')));
    root.append(el('div', 'c c-toast', el('div', 'lab', 'Notification'), el('div', 'toastbox', toast)));
    if (st === 'pixel') pixify(root);
    return { root, board, ring, num, toast, st };
  }

  const kits = [];
  const host = document.getElementById('kits');
  for (const [id, name, desc] of STY) {
    const k = kit(id);
    host.append(el('section', 'card recipe', el('header', '', el('h3', '', name), el('span', 'muted', desc)), k.root));
    kits.push(k);
  }

  /* ---------- live behaviour shared by all kits ---------- */
  function setText(span, s) { span.dataset.t = s; if (span.closest('.ui-pixel')) { span.textContent = ''; const c = LAB.pixfont.canvas(s, +(span.dataset.scale || 2), span.dataset.col || PIXCOL[span.dataset.role] || '#fff'); c.style.display = 'block'; span.append(c); } else span.textContent = s; }
  // scoreboard: someone scores, rows re-sort with a FLIP animation
  setInterval(() => {
    const i = Math.floor(Math.random() * 4); scores[i] += 60 + Math.floor(Math.random() * 6) * 40;
    const order = [0, 1, 2, 3].sort((a, b) => scores[b] - scores[a]);
    for (const k of kits) {
      const rows = [...k.board.children], before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]));
      order.forEach((pi, rank) => { const r = rows.find((x) => +x.dataset.i === pi); k.board.append(r); setText(r.querySelector('.rank .t'), String(rank + 1)); setText(r.querySelector('.score .t'), String(scores[pi])); r.classList.toggle('lead', rank === 0); if (pi === i) { r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump'); } });
      for (const r of rows) { const dy = before.get(r) - r.getBoundingClientRect().top; if (dy) { r.style.transition = 'none'; r.style.transform = `translateY(${dy}px)`; requestAnimationFrame(() => { r.style.transition = 'transform .45s cubic-bezier(.3,1.4,.5,1)'; r.style.transform = ''; }); } }
    }
  }, 2600);
  // timer
  let t0 = performance.now();
  function tick(now) {
    const T = 10, el2 = ((now - t0) / 1000) % (T + 1.2), left = Math.max(0, T - el2), frac = left / T, secs = Math.ceil(left);
    for (const k of kits) {
      const urgent = left <= 3 && left > 0;
      k.ring.parentElement.classList.toggle('urgent', urgent);
      if (k.num.dataset.last !== String(secs)) { k.num.dataset.last = String(secs); setText(k.num.querySelector('.t'), secs ? String(secs) : 'GO!'); k.num.classList.remove('tickpop'); void k.num.offsetWidth; k.num.classList.add('tickpop'); }
      if (k.st === 'pixel') { // pixel ring: 24 chunky segments on a 40×40 canvas
        const x = k.ring.getContext('2d'); x.clearRect(0, 0, 40, 40);
        for (let s = 0; s < 24; s++) { const a = (s / 24) * Math.PI * 2 - Math.PI / 2, on = s / 24 < frac; x.fillStyle = on ? (urgent ? '#ec4d5c' : '#ffd23e') : '#3a3150'; const cx = Math.round(20 + Math.cos(a) * 16), cy = Math.round(20 + Math.sin(a) * 16); x.fillRect(cx - 2, cy - 2, 4, 4); }
      } else if (k.st === 'poly') k.ring.querySelectorAll('.seg').forEach((p) => p.classList.toggle('off', +p.dataset.k / 12 >= frac));
      else k.ring.querySelector('.bar').style.strokeDashoffset = String(100 - frac * 100);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  // notifications
  const names = ['Kiko joined!', 'Zed got a combo!', 'Mabel found a gem!', 'Pip leads!'];
  let ni = 0;
  function notify() { const msg = names[ni++ % names.length]; for (const k of kits) { setText(k.toast.querySelector('.msg .t'), msg); k.toast.classList.remove('show'); void k.toast.offsetWidth; k.toast.classList.add('show'); } if (LAB.sfx && notify.sound) LAB.sfx.play('pop', 0.4); }
  setInterval(notify, 3800); notify();
  document.getElementById('notifyBtn').onclick = () => { notify.sound = true; notify(); };
  window.LAB_READY = true;
})();
