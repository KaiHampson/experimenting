/* Herdlings — sound. Maps simulation events to synthesised effects from the party-asset-lab synth (LAB.sfx),
   plus a few game-specific ones. Sounds are throttled and quieter the further they are from the camera's focus. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});

  HG.createAudio = function () {
    const X = LAB.sfx, P = X.presets;
    const D = {
      whistle: { wave: 'sine', f0: 1250, f1: 1850, dur: 0.32, gain: 0.22, vib: [16, 55], curve: 'lin' },
      throw: { wave: 'triangle', f0: 330, f1: 760, dur: 0.11, gain: 0.16, curve: 'exp' },
      land: { wave: 'sine', f0: 320, f1: 150, dur: 0.06, gain: 0.22 },
      grab: { wave: 'square', f0: 900, f1: 1300, dur: 0.035, gain: 0.08, lp: [3000, 2000] },
      wake: { wave: 'pulse', duty: 0.25, f0: 660, f1: 990, dur: 0.08, gain: 0.12 },
      ko: { wave: 'square', f0: 620, f1: 160, dur: 0.2, gain: 0.12, lp: [2500, 900] },
      roar: { wave: 'sawtooth', f0: 125, f1: 70, dur: 0.45, gain: 0.22, lp: [900, 380], vib: [11, 18] },
      chew: { layers: [{ wave: 'noise', f0: 2400, f1: 900, dur: 0.06, gain: 0.25 }, { wave: 'square', f0: 180, f1: 120, dur: 0.05, gain: 0.12 }] },
      gate: { layers: [{ wave: 'noise', f0: 600, f1: 200, dur: 0.5, gain: 0.4 }, { wave: 'pulse', duty: 0.25, f0: 392, dur: 0.4, gain: 0.25, arp: [0, 4, 7, 12], arpRate: 14 }] },
      tick: { wave: 'square', f0: 880, dur: 0.06, gain: 0.14 },
      go: { wave: 'pulse', duty: 0.25, f0: 523, dur: 0.4, gain: 0.25, arp: [0, 4, 7, 12, 16, 19], arpRate: 22 },
      beep: { wave: 'square', f0: 660, dur: 0.12, gain: 0.18, sustain: 0.8 },
      hatch: { wave: 'sine', f0: 500, f1: 1400, dur: 0.12, gain: 0.25 },
    };
    const SPECIES_PITCH = [0.85, 1.25, 0.7, 1.05];
    const last = new Map(); let on = true, focus = null, master = 1;
    function play(name, vol = 1, gap = 0.05, pitch = 1) {
      if (!on) return;
      const now = performance.now() / 1000; if (now - (last.get(name) || 0) < gap) return; last.set(name, now);
      let def = D[name] || P[name]; if (!def) return;
      if (pitch !== 1) { def = JSON.parse(JSON.stringify(def)); const walk = (o) => { for (const k of ['f0', 'f1', 'base']) if (o[k]) o[k] *= pitch; (o.layers || []).forEach(walk); }; walk(def); }
      try { X.play(def, vol * master); } catch (e) { /* audio not started yet */ }
    }
    const near = (x, z) => { if (!focus || x == null) return 1; const d = Math.hypot(x - focus.x, z - focus.z); return Math.max(0.15, Math.min(1, 1.3 - d / 45)); };
    function onEvents(evs) {
      for (const e of evs) {
        const x = e.x ?? (e.c && e.c.x) ?? (e.k && e.k.x) ?? (e.b && e.b.x), z = e.z ?? (e.c && e.c.z) ?? (e.k && e.k.z) ?? (e.b && e.b.z), v = near(x, z);
        switch (e.type) {
          case 'throw': play('throw', v * 0.9, 0.04, SPECIES_PITCH[e.c.sp] * (0.95 + Math.random() * 0.1)); break;
          case 'land': play('land', v * 0.7, 0.05); break;
          case 'whistle': play('whistle', v, 0.15); break;
          case 'wake': play('wake', v, 0.07, 0.9 + Math.random() * 0.3); break;
          case 'grab': play('grab', v * 0.7, 0.06); break;
          case 'deliver': play('coin', Math.max(0.5, v)); if (e.v >= 10) setTimeout(() => play('powerup', 0.6, 0), 120); break;
          case 'hatch': play('hatch', v, 0.08); break;
          case 'ko': play('ko', v, 0.06); break;
          case 'bonk': play('boing', v, 0.08); break;
          case 'bite': play('hit', v); break;
          case 'roar': play('roar', v * 0.8, 0.5); break;
          case 'latch': play('chew', v * 0.6, 0.1); break;
          case 'crate': play('hit', v); play('splat', v * 0.5, 0); break;
          case 'bramble': play('whoosh', v); play('splat', v * 0.7, 0); break;
          case 'gate': play('gate', v); break;
          case 'beastDie': play('explosion', v * 0.6); break;
          case 'splash': play('splat', v * 0.5, 0.1); break;
          case 'thud': play('hit', v * 0.4, 0.1); break;
          case 'count': play('beep', 0.8, 0.2); break;
          case 'go': play('go', 0.9, 0.2); break;
          case 'tick': play('tick', 0.8, 0.3); break;
          case 'swap': play('click', 0.35, 0.05); break;
        }
      }
    }
    function result(win) { play(win ? 'win' : 'lose', 0.9, 0); }
    function unlock() { try { X.ctx(); } catch (e) { /* ignore */ } }
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));
    return { play, onEvents, result, setFocus(f) { focus = f; }, set enabled(v) { on = v; }, get enabled() { return on; }, set volume(v) { master = v; } };
  };
})();
