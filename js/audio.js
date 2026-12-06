/* techniques/audio.html — play, mutate, generate and download the synthesised sound effects (LAB.sfx). */
(function () {
  'use strict';
  const S = LAB.sfx, $ = (id) => document.getElementById(id);
  const DESC = { coin: 'Two-note pulse chime', jump: 'Pulse wave, rising exponential slide', laser: 'Saw wave falling, low-pass closing', explosion: 'Filtered noise sweep + sine thump', hit: 'Square drop + noise crack', powerup: 'Fast rising arpeggio', click: 'Tiny filtered square tick', countdown: 'Three beeps then a high GO', win: 'Pulse melody over a triangle bass', lose: 'Sad descending notes with vibrato', whoosh: 'Band-passed noise sweeping up', pop: 'Short sine chirp', horn: 'Two detuned saws: party horn', boing: 'Triangle slide with fast vibrato', splat: 'Noise burst + low thud (pie hit!)' };
  async function wave(def, cv) {
    const buf = await S.render(def, 22050), d = buf.getChannelData(0), x = cv.getContext('2d'), w = cv.width, h = cv.height;
    x.clearRect(0, 0, w, h); x.fillStyle = '#f0eadf'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#e3dccf'; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
    let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const k = peak > 0 ? (h * 0.46) / peak : 0, step = d.length / w;
    x.fillStyle = '#4e6ff0';
    for (let i = 0; i < w; i++) { let mn = 0, mx = 0; for (let j = Math.floor(i * step); j < Math.floor((i + 1) * step); j++) { mn = Math.min(mn, d[j]); mx = Math.max(mx, d[j]); } x.fillRect(i, h / 2 - mx * k, 1, Math.max(1, (mx - mn) * k)); }
    x.font = '11px system-ui'; const lab = buf.duration.toFixed(2) + ' s', lw = x.measureText(lab).width; x.fillStyle = '#f0eadfe6'; x.fillRect(2, 2, lw + 8, 15); x.fillStyle = '#4a4258'; x.fillText(lab, 6, 13);
    return buf;
  }
  const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  const btn = (txt, fn, cls = 'btn small') => { const b = document.createElement('button'); b.className = cls; b.textContent = txt; b.onclick = fn; return b; };

  function card(name, def0, desc) {
    let def = JSON.parse(JSON.stringify(def0)), seed = 1;
    const c = document.createElement('div'); c.className = 'card sfx';
    const cv = document.createElement('canvas'); cv.width = 300; cv.height = 64;
    const h = document.createElement('h3'); h.textContent = name;
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = desc || '';
    const row = document.createElement('div'); row.className = 'ctrl';
    const redraw = () => wave(def, cv);
    row.append(btn('▶ Play', () => S.play(def), 'btn small on'), btn('🎲 Mutate', () => { def = S.mutate(def0, 0.22, seed++ * 7919); redraw(); S.play(def); }), btn('Reset', () => { def = JSON.parse(JSON.stringify(def0)); redraw(); }), btn('⬇ WAV', async () => download(name + '.wav', S.wav(await S.render(def)))));
    cv.onclick = () => S.play(def);
    c.append(h, p, cv, row); redraw();
    return c;
  }
  const grid = $('sfxGrid');
  for (const n of S.NAMES) grid.append(card(n, S.presets[n], DESC[n]));

  // random generator by category
  const GEN = {
    pickup: (r) => ({ layers: [{ wave: 'pulse', duty: r.pick([0.125, 0.25, 0.5]), f0: r.f(600, 1200), dur: r.f(0.05, 0.09), gain: 0.35 }, { wave: 'pulse', duty: 0.5, f0: 0, dur: r.f(0.12, 0.3), delay: 0.07, gain: 0.35, sustain: 0.6 }] }),
    laser: (r) => ({ wave: r.pick(['sawtooth', 'square', 'pulse']), duty: r.f(0.1, 0.5), f0: r.f(800, 2200), f1: r.f(80, 400), dur: r.f(0.1, 0.32), gain: 0.3, lp: [r.f(3000, 9000), r.f(600, 2000)], vib: r.chance(0.3) ? [r.f(20, 50), r.f(20, 120)] : undefined }),
    explosion: (r) => ({ layers: [{ wave: 'noise', f0: r.f(1500, 6000), f1: r.f(50, 200), dur: r.f(0.4, 1.1), gain: 0.9, attack: 0.002 }, { wave: 'sine', f0: r.f(80, 160), f1: r.f(25, 50), dur: r.f(0.3, 0.6), gain: 0.7 }] }),
    jump: (r) => ({ wave: r.pick(['pulse', 'triangle', 'square']), duty: r.f(0.1, 0.5), f0: r.f(140, 320), f1: r.f(420, 950), dur: r.f(0.12, 0.3), gain: 0.35 }),
    hit: (r) => ({ layers: [{ wave: r.pick(['square', 'sawtooth']), f0: r.f(220, 520), f1: r.f(50, 120), dur: r.f(0.05, 0.13), gain: 0.35 }, { wave: 'noise', f0: r.f(3000, 8000), f1: r.f(500, 1500), dur: r.f(0.04, 0.1), gain: 0.4 }] }),
    powerup: (r) => { const sc = r.pick([[0, 4, 7], [0, 5, 7], [0, 3, 7], [0, 4, 7, 11]]), arp = []; for (let o = 0; o < 3; o++) for (const s of sc) arp.push(s + o * 12); return { wave: r.pick(['pulse', 'square', 'triangle']), duty: 0.25, f0: r.f(220, 440), dur: r.f(0.35, 0.6), gain: 0.3, arp, arpRate: r.f(18, 30) }; },
    blip: (r) => ({ wave: r.pick(['square', 'pulse', 'sine']), duty: 0.5, f0: r.f(400, 1400), dur: r.f(0.03, 0.09), gain: 0.3 }),
  };
  let genSeed = 100, last = null;
  const out = $('genOut');
  for (const k of Object.keys(GEN)) $('gen').append(btn(k, () => { const r = LAB.rng(genSeed++ * 104729), d = GEN[k](r); if (d.layers && d.layers[1] && d.layers[1].f0 === 0) d.layers[1].f0 = d.layers[0].f0 * Math.pow(2, r.pick([4, 5, 7, 12]) / 12); last = { k, d }; S.play(d); wave(d, $('genWave')); out.textContent = JSON.stringify(d, (key, v) => (typeof v === 'number' ? +v.toFixed(3) : v)); }));
  $('genDl').onclick = async () => { if (last) download(`random-${last.k}.wav`, S.wav(await S.render(last.d))); };
  $('vol').oninput = (e) => { S.ctx(); };
  window.LAB_READY = true;
})();
