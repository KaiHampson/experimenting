/* index.html — hub: live "one recipe, three renderers" hero, page cards, summary table from LAB.SUMMARY. */
(function () {
  'use strict';
  const { render: RN, anim: A, byId } = LAB;
  const BGC = { flat: '#f3efe6', pixel: '#d4e5d9', neon: '#0b0820' };
  const NAMES = { flat: 'Flat vector + outline', pixel: 'Pixel art', neon: 'Neon line art' };
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const $ = (id) => document.getElementById(id);

  /* ---------- hero: the same six sprites, drawn by three renderers ---------- */
  const fighter = Object.assign(LAB.variant(byId.fighter, 2), { damage: 0 });
  const cast = [
    { R: byId.critter, P: LAB.variant(byId.critter, 1), cycle: true },
    { R: byId.fighter, P: fighter, state: 'move' },
    { R: byId.kart, P: LAB.variant(byId.kart, 0), state: 'move' },
    { R: byId.coin, P: LAB.variant(byId.coin, 0) },
    { R: byId.explosion, P: LAB.variant(byId.explosion, 1), gap: 0.2 },
    { R: byId.emote, P: LAB.variant(byId.emote, Math.max(0, LAB.EMOTE_NAMES.indexOf('party'))) },
  ];
  // the critter steps through every animation state so the hero shows idle, move, hit and destroyed
  function pose(c, t) {
    const sts = A.states(c.R);
    if (c.cycle) {
      const seq = sts.map((s) => [s, A.LOOP[s] ? 1.8 : A.dur(c.R, s) + 0.5]), tot = seq.reduce((a, b) => a + b[1], 0);
      let u = t % tot; for (const [s, d] of seq) { if (u < d) return [s, A.LOOP[s] ? u % A.dur(c.R, s) : Math.min(u, A.dur(c.R, s))]; u -= d; }
    }
    const s = c.state && sts.includes(c.state) ? c.state : sts[0], d = A.dur(c.R, s);
    return [s, A.LOOP[s] ? t % d : t % (d + (c.gap || 0))];
  }
  const COLS = 3, ROWS = 2, CELL = 112;
  const panels = LAB.STYLES.map((st) => {
    const fig = document.createElement('figure'), cv = document.createElement('canvas'), w = COLS * CELL, h = ROWS * CELL;
    cv.width = w * DPR; cv.height = h * DPR; cv.style.width = '100%'; cv.style.aspectRatio = `${w} / ${h}`;
    const cap = document.createElement('figcaption'); cap.textContent = NAMES[st];
    fig.append(cv, cap); $('hero').append(fig);
    return { st, cv, ctx: cv.getContext('2d'), w, h };
  });
  let visible = true;
  new IntersectionObserver((es) => (visible = es[0].isIntersecting)).observe($('hero'));
  function draw(now) {
    requestAnimationFrame(draw);
    if (!visible) return;
    const t = now / 1000;
    for (const p of panels) {
      const x = p.ctx; x.setTransform(DPR, 0, 0, DPR, 0, 0); x.fillStyle = BGC[p.st]; x.fillRect(0, 0, p.w, p.h);
      cast.forEach((c, i) => {
        const [s, ts] = pose(c, t + i * 0.37);
        let F = A.frame(c.R, c.P, s, ts, { tight: true });
        const pad = 10, rect = { x: (i % COLS) * CELL + pad, y: Math.floor(i / COLS) * CELL + pad, w: CELL - pad * 2, h: CELL - pad * 2 };
        if (p.st === 'pixel') F = Object.assign({}, F, { px: Math.max(F.view.w / (rect.w / 3 - 3), F.view.h / (rect.h / 3 - 3)) }); // ~3 screen px per art pixel (minus outline padding, so integer scaling still fits)
        RN.canvas(x, F, p.st, rect);
      });
    }
  }
  requestAnimationFrame(draw);

  /* ---------- summary table ---------- */
  const dots = (n) => `<span class="dots" title="${n} of 5">${'●'.repeat(n)}<span class="off">${'●'.repeat(5 - n)}</span></span>`;
  let html = '<thead><tr><th>Asset or technique</th><th>Quality</th><th>Consistency</th><th>Phone perf.</th><th>Ease of editing</th><th>Comment</th></tr></thead><tbody>';
  for (const [grp, rows] of LAB.SUMMARY) {
    html += `<tr class="grp"><td colspan="6">${grp}</td></tr>`;
    for (const [name, q, c, p, e, note] of rows) html += `<tr><td>${name}</td><td>${dots(q)}</td><td>${dots(c)}</td><td>${dots(p)}</td><td>${dots(e)}</td><td class="muted">${note}</td></tr>`;
  }
  $('sum').innerHTML = html + '</tbody>';
  window.LAB_READY = true;
})();
