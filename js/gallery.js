/* assets.html — category tabs; per recipe: 3 styles animated side by side, state buttons, param sweep,
   variant wall, live recipe editor with SVG / sprite-sheet download. */
(function () {
  'use strict';
  const { STYLES, render: RN, anim: A } = LAB;
  const BGC = { flat: '#f3efe6', pixel: '#d4e5d9', neon: '#0b0820' };
  const NAMES = { flat: 'Flat + outline', pixel: 'Pixel art', neon: 'Neon line' };
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v); }
    for (const k of kids) e.append(k);
    return e;
  };
  LAB.el = el;
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  function sizeCanvas(cv, w, h) { cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); cv.style.width = w + 'px'; cv.style.height = h + 'px'; const ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); return ctx; }
  LAB.sizeCanvas = sizeCanvas;

  /* one RAF loop; things register draw(t) and are paused when offscreen */
  const anims = new Set();
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.target._anim) e.target._anim.visible = e.isIntersecting; }), { rootMargin: '100px' });
  function addAnim(node, draw, fps = 60) { const a = { draw, visible: false, fps, last: 0 }; node._anim = a; io.observe(node); anims.add(a); return a; }
  function loop(now) { const t = now / 1000; for (const a of anims) if (a.visible && t - a.last >= 1 / a.fps - 0.002) { a.last = t; try { a.draw(t); } catch (err) { console.error(err); a.visible = false; } } requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  LAB.addAnim = addAnim;

  function thumb(R, P, style, w, h, t) {
    const c = document.createElement('canvas'), ctx = sizeCanvas(c, w, h);
    ctx.fillStyle = BGC[style]; ctx.fillRect(0, 0, w, h);
    const F = t != null ? A.frame(R, P, A.states(R)[0], t * A.dur(R, A.states(R)[0]), { tight: true }) : A.thumb(R, P, { tight: true });
    RN.canvas(ctx, F, style, { x: 3, y: 3, w: w - 6, h: h - 6 });
    return c;
  }
  LAB.thumb = thumb;
  function download(name, blobOrText, type) { const b = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type }); const a = el('a', { href: URL.createObjectURL(b), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

  /* ---------------- recipe card ---------------- */
  function recipeCard(R) {
    let P = LAB.variant(R, 0), sel = 0, salt = 0, wallStyle = 'flat', mode = 'auto', manual = A.states(R)[0], t0 = performance.now() / 1000;
    const card = el('section', { class: 'recipe card', id: 'r-' + R.id });
    const nParams = R.params.length;
    card.append(el('header', {}, el('h3', {}, R.name), el('span', { class: 'muted', html: `${R.blurb} <b>${nParams} parameters</b> · states: ${A.states(R).map((s) => (R.stateNames && R.stateNames[s]) || s).join(', ')}` })));
    // stage
    const view = A.view(R), W = 236, H = Math.round(Math.min(280, Math.max(150, (W * view.h) / view.w)));
    const stage = el('div', { class: 'stage' }), canv = {};
    for (const st of STYLES) { const c = el('canvas'); canv[st] = { c, ctx: sizeCanvas(c, W, H) }; stage.append(el('figure', {}, c, el('figcaption', {}, NAMES[st]))); }
    card.append(stage);
    const seq = A.states(R).map((s) => [s, A.LOOP[s] ? (s === 'idle' ? 2.6 : 2.2) : A.dur(R, s) + 0.55]), total = seq.reduce((a, b) => a + b[1], 0);
    const stLabel = el('span', { class: 'muted' });
    const ctrl = el('div', { class: 'ctrl' }, el('span', { class: 'lab' }, 'State'));
    const sbtn = {};
    const setMode = (m) => { mode = m === 'auto' ? 'auto' : 'manual'; if (m !== 'auto') manual = m; t0 = performance.now() / 1000; for (const [k, b] of Object.entries(sbtn)) b.classList.toggle('on', k === m); };
    for (const s of ['auto'].concat(A.states(R))) { const b = el('button', { class: 'btn small' + (s === 'auto' ? ' on' : ''), on: { click: () => setMode(s) } }, s === 'auto' ? 'Auto cycle' : (R.stateNames && R.stateNames[s]) || s); sbtn[s] = b; ctrl.append(b); }
    ctrl.append(stLabel);
    card.append(ctrl);
    addAnim(stage, (now) => {
      let st, lt, el2 = now - t0;
      if (mode === 'auto') { let k = el2 % total; for (const [s, d] of seq) { if (k < d) { st = s; lt = k; break; } k -= d; } }
      else { st = manual; const d = A.dur(R, st); lt = A.LOOP[st] ? el2 : Math.min(el2 % (d + 0.6), d * 0.999); }
      if (!A.LOOP[st]) lt = Math.min(lt, A.dur(R, st) * 0.999);
      stLabel.textContent = '▶ ' + ((R.stateNames && R.stateNames[st]) || st);
      const F = A.frame(R, P, st, lt);
      for (const s of STYLES) { const { ctx } = canv[s]; ctx.fillStyle = BGC[s]; ctx.fillRect(0, 0, W, H); RN.canvas(ctx, F, s, { x: 0, y: 0, w: W, h: H }); }
    });
    // sweep (showcase) + wall
    const sweepBox = el('div'), wallBox = el('div', { class: 'wall' });
    const styleChips = el('span', { class: 'chips' });
    for (const s of STYLES) styleChips.append(el('button', { class: 'btn small' + (s === wallStyle ? ' on' : ''), 'data-s': s, on: { click: (e) => { wallStyle = s; styleChips.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.s === s)); refreshStatic(); } } }, NAMES[s]));
    const nWall = R.presets ? Math.min(R.presets.length, 34) : 18;
    card.append(el('div', { class: 'ctrl' }, el('span', { class: 'lab' }, 'Variants'), styleChips,
      el('button', { class: 'btn small', on: { click: () => { salt++; refreshStatic(); } } }, '🎲 Reroll'),
      el('span', { class: 'muted' }, R.presets ? 'presets — click one to load it above' : 'one recipe, random parameters — click one to load it above')));
    card.append(wallBox, sweepBox);
    function refreshStatic() {
      wallBox.innerHTML = '';
      const tw = R.box[0] > R.box[1] * 1.3 ? 104 : 78, th = R.box[0] > R.box[1] * 1.3 ? 66 : 78;
      for (let i = 0; i < nWall; i++) {
        const Pi = LAB.variant(R, i, R.presets ? 0 : salt);
        const c = thumb(R, Pi, wallStyle, tw, th);
        if (i === sel && !salt) c.classList.add('sel');
        c.title = R.presets && LAB.EMOTE_NAMES && R.id === 'emote' ? LAB.EMOTE_NAMES[i] : R.presets ? Pi.icon || '' : 'variant ' + i;
        c.addEventListener('click', () => { P = Object.assign({}, Pi); sel = i; wallBox.querySelectorAll('canvas').forEach((x) => x.classList.remove('sel')); c.classList.add('sel'); buildEditor(); refreshSweep(); });
        wallBox.append(c);
      }
      refreshSweep();
    }
    function refreshSweep() {
      sweepBox.innerHTML = '';
      if (!R.showcase) return;
      const sc = R.showcase, row = el('div', { class: 'sweep' });
      sweepBox.append(el('div', { class: 'ctrl' }, el('span', { class: 'lab' }, sc.label), el('span', { class: 'muted' }, `same variant, only “${sc.k}” changes`)), row);
      for (const v of sc.v) { const Pv = Object.assign({}, P, { [sc.k]: v }); row.append(el('figure', {}, thumb(R, Pv, wallStyle, 92, 92, sc.t), el('div', {}, String(v)))); }
    }
    // editor
    const ed = el('details', { class: 'edit' }, el('summary', {}, 'Edit this recipe (live) · download'));
    const paramsBox = el('div', { class: 'params' }), json = el('pre', { class: 'json' });
    function buildEditor() {
      paramsBox.innerHTML = '';
      for (const p of R.params) {
        const lab = el('label', {}, p.k);
        let input;
        const upd = (v) => { P[p.k] = v; json.textContent = JSON.stringify({ recipe: R.id, params: P }, null, 0); refreshSweep(); };
        if (p.t === 'enum') { input = el('select', { on: { change: (e) => upd(e.target.value) } }); for (const o of [...new Set(p.o)]) { const op = el('option', { value: o }, o); if (o === P[p.k]) op.selected = true; input.append(op); } }
        else if (p.t === 'color') { input = el('div', { class: 'swatches' }); for (const o of p.o || LAB.HUES) { const b = el('button', { title: o, style: `background:${LAB.PAL[o]}`, class: o === P[p.k] ? 'on' : '', on: { click: (e) => { e.preventDefault(); input.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); upd(o); } } }); input.append(b); } }
        else if (p.t === 'bool') { input = el('input', { type: 'checkbox', on: { change: (e) => upd(e.target.checked) } }); input.checked = !!P[p.k]; }
        else if (p.t === 'seed') { input = el('input', { type: 'number', value: P[p.k], on: { input: (e) => upd(+e.target.value || 1) } }); }
        else { const val = el('span', { class: 'muted' }, String(P[p.k])); input = el('div', {}, el('input', { type: 'range', min: p.min, max: p.max, step: p.t === 'int' ? 1 : p.step || 0.01, value: P[p.k], on: { input: (e) => { val.textContent = e.target.value; upd(+e.target.value); } } }), val); }
        lab.append(input); paramsBox.append(lab);
      }
      json.textContent = JSON.stringify({ recipe: R.id, params: P });
    }
    const dl = el('div', { class: 'ctrl' }, el('span', { class: 'lab' }, 'Download this variant'));
    for (const s of ['flat', 'neon']) dl.append(el('button', { class: 'btn small', on: { click: () => download(`${R.id}-${s}.svg`, RN.svg(A.thumb(R, P, { tight: true }), s, { size: 512 }), 'image/svg+xml') } }, `SVG (${s})`));
    for (const s of STYLES) dl.append(el('button', { class: 'btn small', on: { click: () => { const sh = A.sheet(R, P, s, s === 'pixel' ? { scale: 2 } : { frame: 128 }); sh.canvas.toBlob((b) => download(`${R.id}-${s}-sheet.png`, b)); download(`${R.id}-${s}-sheet.json`, JSON.stringify(sh.meta, null, 1), 'application/json'); } } }, `Sprite sheet (${s})`));
    dl.append(el('button', { class: 'btn small', on: { click: () => navigator.clipboard && navigator.clipboard.writeText(json.textContent) } }, 'Copy params JSON'));
    ed.append(paramsBox, dl, json);
    card.append(ed);
    buildEditor(); refreshStatic();
    return card;
  }
  LAB.recipeCard = recipeCard;

  function notesBox(id) {
    const N = LAB.NOTES[id]; if (!N) return el('div');
    return el('div', { class: 'note' },
      el('div', { html: `<b>How good it looks</b>${N.looks}` }), el('div', { class: 'cons', html: `<b>Consistency across variants</b>${N.consistency}` }),
      el('div', { class: 'edit', html: `<b>Recolour · resize · edit</b>${N.editing}` }), el('div', { class: 'cant', html: `<b>What I can't do well</b>${N.cant}` }));
  }

  /* ---------------- terrain & backgrounds panel ---------------- */
  function terrainPanel(box) {
    const BG = LAB.bg;
    // tiles
    const tileCard = el('section', { class: 'recipe card' }, el('header', {}, el('h3', {}, 'Seamless ground tiles'), el('span', { class: 'muted', html: 'Eight tile types × three styles. Each swatch is <b>one tile repeated 3×3</b> to prove it is seamless (periodic noise + wrapped Voronoi). Water and lava animate.' })));
    for (const st of STYLES) {
      const row = el('div', { class: 'sweep' });
      const items = BG.TILES.map((type) => { const c = el('canvas'); const ctx = sizeCanvas(c, 108, 108); row.append(el('figure', {}, c, el('div', {}, type))); return { type, ctx }; });
      const draw = (t) => { for (const it of items) { if (t > 0 && it.type !== 'water' && it.type !== 'lava' && it.done) continue; const T = BG.tile(it.type, st, 7, t); const ctx = it.ctx; ctx.imageSmoothingEnabled = st !== 'pixel'; const s = 36; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) ctx.drawImage(T, i * s, j * s, s, s); it.done = true; } };
      draw(0);
      addAnim(row, (t) => draw(t), 8);
      tileCard.append(el('div', { class: 'ctrl' }, el('span', { class: 'lab' }, NAMES[st])), row);
    }
    box.append(tileCard);
    // map
    const mapCard = el('section', { class: 'recipe card' }, el('header', {}, el('h3', {}, 'Generated tile map'), el('span', { class: 'muted', html: 'One height field → water / sand / grass / dirt / stone, textured with the tiles above. Foam and outlines appear where biomes meet. Trees and rocks are placed from the <i>same recipes</i> in the same style.' })));
    let mapSeed = 3;
    const mapRow = el('div', { class: 'stage' });
    const drawMaps = () => { mapRow.innerHTML = ''; for (const st of STYLES) { const c = BG.map(st, mapSeed, 372, 228); c.style.borderRadius = '12px'; c.style.imageRendering = st === 'pixel' ? 'pixelated' : 'auto'; mapRow.append(el('figure', {}, c, el('figcaption', {}, NAMES[st]))); } };
    mapCard.append(el('div', { class: 'ctrl' }, el('button', { class: 'btn small', on: { click: () => { mapSeed++; drawMaps(); } } }, '🎲 New map')), mapRow);
    drawMaps();
    box.append(mapCard);
    // space
    const spaceCard = el('section', { class: 'recipe card' }, el('header', {}, el('h3', {}, 'Parallax space background'), el('span', { class: 'muted', html: 'Three tileable layers (far stars, nebula, near stars) scrolling at different speeds, plus planets from the planet recipe and a fighter from the ship recipe. The layers are exported as tileable PNGs.' })));
    const spRow = el('div', { class: 'stage' });
    const sp = STYLES.map((st) => { const c = el('canvas'), ctx = sizeCanvas(c, 372, 260); spRow.append(el('figure', {}, c, el('figcaption', {}, NAMES[st]))); return { st, ctx, L: BG.spaceLayers(st, 5) }; });
    const fR = LAB.byId.fighter, fP = Object.assign(LAB.variant(fR, 2), { damage: 0 });
    addAnim(spRow, (t) => { for (const s of sp) { BG.drawSpace(s.ctx, s.L, s.st, 372, 260, t, 5); RN.canvas(s.ctx, A.frame(fR, fP, 'move', t), s.st, { x: 150 + Math.sin(t * 0.9) * 60, y: 150, w: 76, h: 76 }); } }, 30);
    spaceCard.append(spRow);
    box.append(spaceCard);
    // landscape
    const landCard = el('section', { class: 'recipe card' }, el('header', {}, el('h3', {}, 'Side-scrolling landscape'), el('span', { class: 'muted', html: 'Horizontally tileable ridge lines from periodic 1-D noise, with atmospheric colour steps. Pixel uses a dithered sky; neon becomes synthwave (striped sun, wireframe mountains, perspective grid). Trees come from the tree recipe.' })));
    const lRow = el('div', { class: 'stage' });
    const ls = STYLES.map((st) => { const c = el('canvas'), ctx = sizeCanvas(c, 372, 210); lRow.append(el('figure', {}, c, el('figcaption', {}, NAMES[st]))); return { st, ctx }; });
    addAnim(lRow, (t) => { for (const s of ls) BG.drawLandscape(s.ctx, s.st, 4, 372, 210, t * 1.0); }, 30);
    landCard.append(lRow);
    box.append(landCard);
  }

  /* ---------------- page ---------------- */
  const tabs = document.getElementById('tabs'), panel = document.getElementById('panel');
  function show(id) {
    for (const a of anims) a.visible = false;
    anims.clear();
    panel.innerHTML = '';
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    const C = LAB.CATS.find((c) => c.id === id) || LAB.CATS[0];
    panel.append(el('h2', {}, C.name), el('p', { class: 'lead' }, C.desc), notesBox(C.id));
    if (C.id === 'terrain') terrainPanel(panel);
    for (const R of LAB.recipes.filter((r) => r.cat === C.id)) panel.append(recipeCard(R));
    if (location.hash.slice(1) !== C.id) history.replaceState(null, '', '#' + C.id);
  }
  for (const C of LAB.CATS) tabs.append(el('button', { class: 'btn', 'data-id': C.id, on: { click: () => { show(C.id); window.scrollTo({ top: 0 }); } } }, C.name));
  tabs.append(el('a', { class: 'btn', href: 'lowpoly.html', style: 'text-decoration:none' }, 'Low-poly 3D →'));
  show(location.hash.slice(1) || 'creatures');
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (LAB.CATS.some((c) => c.id === id)) show(id); });
  window.LAB_READY = true;
})();
