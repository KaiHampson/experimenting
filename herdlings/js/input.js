/* Herdlings — input. Two players can share a keyboard (left/right halves), gamepads join with A, and phones get a
   thumb joystick plus buttons. Every device is read into the same shape: {mx, mz, throw, call, swap, rush, pause}.
   Movement is screen-relative: up on the stick or W/↑ walks away from the camera. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});

  HG.createInput = function () {
    const SC = HG.SCHEMES, keys = new Set(), hits = new Set();
    const gameKeys = new Set(); for (const s of [SC.kb1, SC.kb2]) for (const k of ['up', 'down', 'left', 'right', 'throw', 'call', 'swap', 'rush']) gameKeys.add(s[k]);
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (gameKeys.has(e.code) || e.code === 'Escape') e.preventDefault();
      if (!e.repeat) hits.add(e.code);
      keys.add(e.code);
    }, { passive: false });
    addEventListener('keyup', (e) => keys.delete(e.code));
    addEventListener('blur', () => keys.clear());

    /* ---------- touch controls ---------- */
    const T = { mx: 0, mz: 0, throw: false, call: false, swap: false, rush: false, pause: false, active: false };
    let stickId = null, sx = 0, sy = 0, el = null;
    function buildTouch(host) {
      if (el) return el;
      el = document.createElement('div'); el.id = 'touch';
      el.innerHTML = '<div class="stick"><i></i></div><div class="tbtns"><button data-b="swap">Swap</button><button data-b="rush">Rush</button><button data-b="call">Call</button><button data-b="throw" class="big">Throw</button></div><button class="tpause" data-b="pause">II</button>';
      host.appendChild(el);
      const stick = el.querySelector('.stick'), nub = stick.querySelector('i');
      el.addEventListener('touchstart', (e) => {
        for (const t of e.changedTouches) {
          const b = t.target.closest && t.target.closest('[data-b]');
          if (b) { T[b.dataset.b] = true; b.classList.add('on'); b._tid = t.identifier; continue; }
          if (stickId === null && t.clientX < innerWidth * 0.55) { stickId = t.identifier; sx = t.clientX; sy = t.clientY; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on'); }
        }
        e.preventDefault();
      }, { passive: false });
      el.addEventListener('touchmove', (e) => {
        for (const t of e.changedTouches) if (t.identifier === stickId) {
          let dx = (t.clientX - sx) / 55, dy = (t.clientY - sy) / 55; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
          T.mx = dx; T.mz = dy; nub.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
        }
        e.preventDefault();
      }, { passive: false });
      const end = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === stickId) { stickId = null; T.mx = T.mz = 0; nub.style.transform = ''; stick.classList.remove('on'); }
          el.querySelectorAll('[data-b]').forEach((b) => { if (b._tid === t.identifier) { b._tid = null; b.classList.remove('on'); if (b.dataset.b === 'call') T.call = false; } });
        }
      };
      el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
      return el;
    }

    /* ---------- raw device reads ---------- */
    const dz = (v) => (Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8);
    function raw(dev) {
      if (dev.type === 'kb1' || dev.type === 'kb2') {
        const s = SC[dev.type], k = (c) => keys.has(c), alt = dev.solo && dev.type === 'kb1' ? SC.kb2 : null;
        let mx = (k(s.right) || (alt && k(alt.right)) ? 1 : 0) - (k(s.left) || (alt && k(alt.left)) ? 1 : 0);
        let mz = (k(s.down) || (alt && k(alt.down)) ? 1 : 0) - (k(s.up) || (alt && k(alt.up)) ? 1 : 0);
        return { mx, mz, throw: k(s.throw) || (alt && k(alt.throw)), call: k(s.call) || (alt && k(alt.call)), swap: k(s.swap) || (alt && k(alt.swap)), rush: k(s.rush) || (alt && k(alt.rush)), pause: k('Escape') && dev.type === 'kb1' };
      }
      if (dev.type === 'pad') {
        const p = (navigator.getGamepads ? navigator.getGamepads() : [])[dev.index];
        if (!p) return { mx: 0, mz: 0 };
        const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
        let mx = dz(p.axes[0] || 0), mz = dz(p.axes[1] || 0);
        if (b(14)) mx = -1; if (b(15)) mx = 1; if (b(12)) mz = -1; if (b(13)) mz = 1;
        return { mx, mz, throw: b(0) || b(7), call: b(1) || b(6), swap: b(2) || b(5), swapBack: b(4), rush: b(3), pause: b(9) };
      }
      if (dev.type === 'touch') return Object.assign({}, T);
      return { mx: 0, mz: 0 };
    }

    // edges and hold-to-repeat throwing, per device
    const prev = new Map();
    function get(dev, dt) {
      const r = raw(dev), id = dev.type + (dev.index ?? ''), p = prev.get(id) || { throwT: 0 };
      const out = { mx: r.mx, mz: r.mz, call: !!r.call };
      out.throw = !!r.throw && !p.throw;
      if (r.throw) { p.throwT += dt; if (p.throwT > 0.32) { out.throw = true; p.throwT -= 0.13; } } else p.throwT = 0;
      out.swap = r.swap && !p.swap ? 1 : r.swapBack && !p.swapBack ? -1 : 0;
      out.rush = !!r.rush && !p.rush;
      out.pause = !!r.pause && !p.pause;
      Object.assign(p, { throw: r.throw, swap: r.swap, swapBack: r.swapBack, rush: r.rush, pause: r.pause });
      prev.set(id, p);
      if (dev.type === 'touch') { T.swap = T.rush = T.pause = false; if (!el || !el.querySelector('[data-b="throw"].on')) T.throw = false; }
      return out;
    }

    // which devices pressed "join/ready" (or "leave") this frame — used by the lobby
    const padPrev = new Map();
    function lobbyPresses() {
      const out = [];
      if (hits.has(SC.kb1.throw)) out.push({ dev: { type: 'kb1' }, act: 'ok' });
      if (hits.has(SC.kb1.call)) out.push({ dev: { type: 'kb1' }, act: 'back' });
      if (hits.has(SC.kb2.throw)) out.push({ dev: { type: 'kb2' }, act: 'ok' });
      if (hits.has(SC.kb2.call)) out.push({ dev: { type: 'kb2' }, act: 'back' });
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) {
        if (!p) continue;
        const was = padPrev.get(p.index) || {}, a = !!(p.buttons[0] && p.buttons[0].pressed), b = !!(p.buttons[1] && p.buttons[1].pressed), st = !!(p.buttons[9] && p.buttons[9].pressed);
        if ((a && !was.a) || (st && !was.st)) out.push({ dev: { type: 'pad', index: p.index }, act: 'ok' });
        if (b && !was.b) out.push({ dev: { type: 'pad', index: p.index }, act: 'back' });
        padPrev.set(p.index, { a, b, st });
      }
      return out;
    }
    function anyPause() { const r = hits.has('Escape') || hits.has('KeyP'); return r; }
    function endFrame() { hits.clear(); }
    const sameDev = (a, b) => a && b && a.type === b.type && (a.index ?? -1) === (b.index ?? -1);

    return { get, lobbyPresses, anyPause, endFrame, sameDev, buildTouch, touch: T, keys };
  };
})();
