/* Tiny Web Audio sound-effect synth. A sound is a plain object of parameters (oscillator or noise, pitch slide,
   envelope, vibrato, arpeggio, filter sweep, repeats) or a note sequence (jingles). The same graph renders live
   (AudioContext) or offline (OfflineAudioContext → WAV file). No samples: every sound is synthesised. */
(function () {
  'use strict';
  const S = (LAB.sfx = {});
  let ac = null, master = null, noiseBuf = null;
  S.ctx = function () {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  function noise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
    let s = 22222; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    return (noiseBuf = b);
  }
  const pulseCache = new WeakMap();
  function pulse(ctx, duty) { // square with adjustable duty cycle via a PeriodicWave
    let m = pulseCache.get(ctx); if (!m) pulseCache.set(ctx, (m = {}));
    const k = duty.toFixed(2); if (m[k]) return m[k];
    const n = 48, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty); // pulse train: cosine series
    return (m[k] = ctx.createPeriodicWave(re, im));
  }
  const semi = (f, n) => f * Math.pow(2, n / 12);

  // one voice: returns its end time
  function voice(ctx, out, p, t0) {
    const dur = p.dur, end = t0 + dur + (p.release || 0.02);
    const env = ctx.createGain(), peak = p.gain ?? 0.5;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + Math.max(0.002, p.attack || 0.005));
    if (p.sustain != null) { env.gain.setValueAtTime(peak * p.sustain, t0 + (p.attack || 0.005) + 0.01); env.gain.setValueAtTime(peak * p.sustain, t0 + dur); }
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    let src, filt = null;
    if (p.wave === 'noise') {
      src = ctx.createBufferSource(); src.buffer = noise(ctx); src.loop = true;
      filt = ctx.createBiquadFilter(); filt.type = p.band ? 'bandpass' : 'lowpass'; filt.Q.value = p.q ?? (p.band ? 3 : 0.7);
      filt.frequency.setValueAtTime(p.f0, t0); filt.frequency.exponentialRampToValueAtTime(Math.max(30, p.f1 ?? p.f0), t0 + dur);
      src.connect(filt); filt.connect(env);
    } else {
      src = ctx.createOscillator();
      if (p.wave === 'pulse') src.setPeriodicWave(pulse(ctx, p.duty ?? 0.25)); else src.type = p.wave || 'square';
      const f = src.frequency;
      f.setValueAtTime(p.f0, t0);
      if (p.arp) { const step = 1 / (p.arpRate || 16); p.arp.forEach((n, i) => { if (t0 + i * step < t0 + dur) f.setValueAtTime(semi(p.f0, n), t0 + i * step); }); }
      else if (p.f1 && p.f1 !== p.f0) { if (p.curve === 'lin') f.linearRampToValueAtTime(p.f1, t0 + dur); else f.exponentialRampToValueAtTime(Math.max(20, p.f1), t0 + dur); }
      if (p.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = p.vib[0]; lg.gain.value = p.vib[1]; l.connect(lg); lg.connect(f); l.start(t0); l.stop(end); }
      let node = src;
      if (p.lp) { filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.setValueAtTime(p.lp[0], t0); filt.frequency.exponentialRampToValueAtTime(Math.max(40, p.lp[1] ?? p.lp[0]), t0 + dur); node.connect(filt); node = filt; }
      node.connect(env);
    }
    env.connect(out);
    src.start(t0); src.stop(end + 0.01);
    return end;
  }
  // play a sound definition (layers / repeats / sequences) at time t0 on any context
  function schedule(ctx, out, def, t0) {
    let end = t0;
    const layers = def.layers || [def];
    for (const L of layers) {
      if (L.seq) { const bpmStep = 60 / (L.bpm || 480); for (const [n, st, d = 1] of L.seq) end = Math.max(end, voice(ctx, out, Object.assign({}, L, { f0: semi(L.base || 440, n), f1: null, dur: d * bpmStep * 0.9 }), t0 + st * bpmStep)); continue; }
      const reps = L.repeat || 1;
      for (let i = 0; i < reps; i++) end = Math.max(end, voice(ctx, out, Object.assign({}, L, { f0: L.f0 * Math.pow(L.repeatMul || 1, i), f1: L.f1 && L.f1 * Math.pow(L.repeatMul || 1, i) }), t0 + (L.delay || 0) + i * (L.repeatGap || L.dur)));
    }
    return end;
  }
  S.length = (def) => { let e = 0; for (const L of def.layers || [def]) { if (L.seq) { const st = 60 / (L.bpm || 480); for (const [, s, d = 1] of L.seq) e = Math.max(e, (s + d) * st + (L.release || 0.02)); } else e = Math.max(e, (L.delay || 0) + ((L.repeat || 1) - 1) * (L.repeatGap || L.dur) + L.dur + (L.release || 0.02)); } return e + 0.05; };
  S.play = function (def, vol = 1) {
    if (typeof def === 'string') def = S.presets[def];
    const ctx = S.ctx(), g = ctx.createGain(); g.gain.value = vol; g.connect(master);
    schedule(ctx, g, def, ctx.currentTime + 0.01);
  };
  S.render = async function (def, sr = 44100) {
    if (typeof def === 'string') def = S.presets[def];
    const len = S.length(def), oc = new OfflineAudioContext(1, Math.ceil(len * sr), sr), g = oc.createGain(); g.gain.value = 0.9; g.connect(oc.destination);
    schedule(oc, g, def, 0.005);
    return oc.startRendering();
  };
  S.wav = function (buf) { // 16-bit PCM mono
    const d = buf.getChannelData(0), n = d.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    const k = peak > 0.98 ? 0.98 / peak : 1;
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * k)) * 32767, true);
    return new Blob([ab], { type: 'audio/wav' });
  };

  S.presets = {
    coin: { layers: [{ wave: 'pulse', duty: 0.5, f0: 988, dur: 0.07, gain: 0.35 }, { wave: 'pulse', duty: 0.5, f0: 1319, dur: 0.22, delay: 0.07, gain: 0.35, sustain: 0.6 }] },
    jump: { wave: 'pulse', duty: 0.25, f0: 220, f1: 640, dur: 0.18, gain: 0.35, curve: 'exp' },
    laser: { wave: 'sawtooth', f0: 1500, f1: 180, dur: 0.18, gain: 0.3, lp: [6000, 1500] },
    explosion: { layers: [{ wave: 'noise', f0: 3000, f1: 80, dur: 0.7, gain: 0.9, attack: 0.002 }, { wave: 'sine', f0: 120, f1: 35, dur: 0.5, gain: 0.7 }] },
    hit: { layers: [{ wave: 'square', f0: 340, f1: 90, dur: 0.09, gain: 0.35 }, { wave: 'noise', f0: 5000, f1: 900, dur: 0.07, gain: 0.4 }] },
    powerup: { wave: 'pulse', duty: 0.25, f0: 330, dur: 0.48, gain: 0.3, arp: [0, 4, 7, 12, 4, 7, 12, 16, 7, 12, 16, 19], arpRate: 25 },
    click: { wave: 'square', f0: 1800, f1: 1200, dur: 0.03, gain: 0.25, lp: [5000, 2000] },
    countdown: { layers: [{ wave: 'square', f0: 660, dur: 0.12, gain: 0.25, repeat: 3, repeatGap: 0.5, sustain: 0.8 }, { wave: 'square', f0: 1320, dur: 0.45, delay: 1.5, gain: 0.28, sustain: 0.8 }] },
    win: { layers: [{ seq: [[0, 0], [4, 1], [7, 2], [12, 3, 2], [7, 5], [12, 6, 4]], base: 523, wave: 'pulse', duty: 0.25, gain: 0.3, bpm: 600, sustain: 0.7 }, { seq: [[-12, 0, 3], [-5, 3, 3], [0, 6, 4]], base: 523, wave: 'triangle', gain: 0.4, bpm: 600, sustain: 0.8 }] },
    lose: { layers: [{ seq: [[7, 0, 2], [6, 2, 2], [5, 4, 2], [4, 6, 6]], base: 392, wave: 'pulse', duty: 0.5, gain: 0.3, bpm: 380, sustain: 0.8, vib: [7, 6] }] },
    whoosh: { wave: 'noise', band: true, q: 1.6, f0: 400, f1: 3500, dur: 0.35, gain: 0.7, attack: 0.12 },
    pop: { wave: 'sine', f0: 380, f1: 1100, dur: 0.06, gain: 0.5, attack: 0.002 },
    horn: { layers: [{ wave: 'sawtooth', f0: 330, dur: 0.22, gain: 0.25, lp: [2200, 1400], sustain: 0.9 }, { wave: 'sawtooth', f0: 392, dur: 0.22, gain: 0.2, lp: [2200, 1400], sustain: 0.9 }, { wave: 'sawtooth', f0: 330, dur: 0.4, delay: 0.28, gain: 0.25, lp: [2200, 1000], sustain: 0.9 }, { wave: 'sawtooth', f0: 392, dur: 0.4, delay: 0.28, gain: 0.2, lp: [2200, 1000], sustain: 0.9 }] },
    boing: { wave: 'triangle', f0: 180, f1: 420, dur: 0.35, gain: 0.5, vib: [18, 40], curve: 'lin' },
    splat: { layers: [{ wave: 'noise', f0: 1800, f1: 200, dur: 0.22, gain: 0.8 }, { wave: 'sine', f0: 200, f1: 60, dur: 0.15, gain: 0.5 }] },
  };
  S.NAMES = Object.keys(S.presets);

  // variations: nudge numbers so a sound can be re-rolled while keeping its character
  S.mutate = function (def, amt = 0.15, seed = Math.random() * 1e9) {
    const r = LAB.rng(seed | 0), out = JSON.parse(JSON.stringify(def));
    const walk = (o) => { for (const k in o) { const v = o[k]; if (typeof v === 'number' && ['f0', 'f1', 'dur', 'duty', 'base', 'bpm', 'q'].includes(k)) o[k] = +(v * (1 + (r() * 2 - 1) * amt)).toFixed(4); else if (Array.isArray(v) && (k === 'lp' || k === 'vib')) o[k] = v.map((x) => +(x * (1 + (r() * 2 - 1) * amt)).toFixed(2)); else if (v && typeof v === 'object' && k !== 'seq' && k !== 'arp') walk(v); } };
    walk(out); if (out.duty) out.duty = Math.min(0.5, Math.max(0.08, out.duty));
    for (const L of out.layers || []) if (L.duty) L.duty = Math.min(0.5, Math.max(0.08, L.duty));
    return out;
  };
})();
