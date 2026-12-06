// Render every asset to reusable files, headlessly, then write export/manifest.json and export/index.html.
//   node tools/export.mjs            (needs Playwright + Chromium; three.js from the CDN or ./.cache/three)
// Output: SVG (flat, neon) + pixel PNG per variant, PNG sprite sheets + JSON metadata, background tiles/layers,
// low-poly GLB models + turntable/baked sprite strips, and WAV sound effects.
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, newPage, fileUrl, ROOT } from './browser.mjs';

const OUT = path.join(ROOT, 'export');
fs.rmSync(OUT, { recursive: true, force: true });
const manifest = { generated: new Date().toISOString(), note: 'Every file here was drawn in code by the Party Asset Lab recipes. Regenerate with: node tools/export.mjs', files: [] };
const write = (rel, data, info = {}) => {
  const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true });
  const buf = typeof data === 'string' && data.startsWith('data:') ? Buffer.from(data.split(',')[1], 'base64') : Buffer.isBuffer(data) ? data : Buffer.from(data);
  fs.writeFileSync(p, buf); manifest.files.push(Object.assign({ path: rel, bytes: buf.length }, info)); return rel;
};
const log = (...a) => console.log('·', ...a);
const STYLES = ['flat', 'pixel', 'neon'];

const browser = await openBrowser();
const page = await newPage(browser, { viewport: { width: 1200, height: 900 } });

/* ---------------- 2D recipes ---------------- */
await page.goto(fileUrl('assets.html'));
await page.waitForFunction(() => window.LAB_READY);
const recipes = await page.evaluate(() => LAB.recipes.map((R) => ({ id: R.id, cat: R.cat, name: R.name, blurb: R.blurb, presets: R.presets ? R.presets.length : 0, states: LAB.anim.states(R) })));
const CATS = await page.evaluate(() => LAB.CATS.map((c) => ({ id: c.id, name: c.name, desc: c.desc })));
const index = { recipes: [], bg: {}, lowpoly: [], sfx: [] };
for (const R of recipes) {
  const data = await page.evaluate(({ id, FRAME }) => {
    const R = LAB.byId[id], out = { variants: [], sheets: [] }, list = [], sc = R.showcase;
    // which variants to save: presets (icons, emotes) all; enum showcases (projectile types, tree types, crate types…)
    // one per value; ships three hulls plus the damage states 1-3 of the first; everything else 3-4 seeded variants.
    if (R.presets) for (let i = 0; i < R.presets.length; i++) { const P = LAB.variant(R, i); list.push({ P, label: R.id === 'emote' ? LAB.EMOTE_NAMES[i] : P.icon || null }); }
    else if (sc && sc.k !== 'damage') sc.v.forEach((v, i) => list.push({ P: Object.assign(LAB.variant(R, i), { [sc.k]: v }), label: String(v) }));
    else {
      const n = R.cat === 'creatures' ? 4 : 3;
      for (let i = 0; i < n; i++) list.push({ P: sc ? Object.assign(LAB.variant(R, i), { damage: 0 }) : LAB.variant(R, i), label: null });
      if (sc) for (const d of [1, 2, 3]) list.push({ P: Object.assign({}, list[0].P, { damage: d }), label: 'damage' + d });
    }
    list.forEach(({ P, label }, i) => {
      const F = LAB.anim.thumb(R, P, { tight: true });
      out.variants.push({ i, P, label, flat: LAB.render.svg(F, 'flat', { size: 256 }), neon: LAB.render.svg(F, 'neon', { size: 256 }), pixel: LAB.render.rasterCanvas(F).toDataURL('image/png') });
    });
    // sprite sheets: rows = animation states; flat/neon at FRAME px, pixel at native resolution
    for (const i of R.presets ? [0] : [0, 1]) for (const st of LAB.STYLES) {
      const sh = LAB.anim.sheet(R, list[i].P, st, st === 'pixel' ? {} : { frame: FRAME });
      out.sheets.push({ i, style: st, png: sh.canvas.toDataURL('image/png'), meta: sh.meta });
    }
    return out;
  }, { id: R.id, FRAME: 80 });
  const entry = { id: R.id, cat: R.cat, name: R.name, blurb: R.blurb, variants: [], sheets: [] };
  for (const v of data.variants) {
    const base = `2d/${R.cat}/${R.id}/${R.id}-${String(v.i + 1).padStart(2, '0')}${v.label ? '-' + v.label : ''}`;
    const files = {
      flat: write(`${base}-flat.svg`, v.flat, { kind: 'svg', recipe: R.id, category: R.cat, style: 'flat', variant: v.i, params: v.P }),
      neon: write(`${base}-neon.svg`, v.neon, { kind: 'svg', recipe: R.id, category: R.cat, style: 'neon', variant: v.i, params: v.P }),
      pixel: write(`${base}-pixel.png`, v.pixel, { kind: 'png', recipe: R.id, category: R.cat, style: 'pixel', variant: v.i, params: v.P }),
    };
    entry.variants.push({ i: v.i, label: v.label, files });
  }
  for (const s of data.sheets) {
    const base = `sheets/${R.cat}/${R.id}-${String(s.i + 1).padStart(2, '0')}-${s.style}`;
    const png = write(`${base}.png`, s.png, { kind: 'spritesheet', recipe: R.id, category: R.cat, style: s.style, variant: s.i, frameWidth: s.meta.frameWidth, frameHeight: s.meta.frameHeight, states: s.meta.states });
    write(`${base}.json`, JSON.stringify(s.meta, null, 1), { kind: 'spritesheet-meta', recipe: R.id, style: s.style, variant: s.i });
    entry.sheets.push({ i: s.i, style: s.style, png, json: `${base}.json`, meta: s.meta });
  }
  index.recipes.push(entry);
  log(R.id, `${data.variants.length} variants × 3 styles, ${data.sheets.length} sheets`);
}

/* ---------------- backgrounds ---------------- */
const bg = await page.evaluate(() => {
  const BG = LAB.bg, o = { tiles: [], space: [], land: [], map: [] };
  for (const st of LAB.STYLES) {
    for (const type of BG.TILES) o.tiles.push({ type, style: st, png: BG.tile(type, st, 7, 0).toDataURL('image/png') });
    const L = BG.spaceLayers(st, 5);
    for (const k of ['far', 'neb', 'near']) o.space.push({ style: st, layer: k, png: L[k].toDataURL('image/png') });
    const c = document.createElement('canvas'); c.width = 960; c.height = 540; BG.drawLandscape(c.getContext('2d'), st, 4, 960, 540, 2);
    o.land.push({ style: st, png: c.toDataURL('image/png') });
    o.map.push({ style: st, png: BG.map(st, 3, 960, 540).toDataURL('image/png') });
  }
  return o;
});
index.bg = { tiles: [], space: [], land: [], map: [] };
for (const t of bg.tiles) index.bg.tiles.push({ ...t, png: write(`backgrounds/tiles/${t.type}-${t.style}.png`, t.png, { kind: 'tile', style: t.style, tile: t.type, seamless: true }) });
for (const s of bg.space) index.bg.space.push({ ...s, png: write(`backgrounds/space/space-${s.style}-${s.layer}.png`, s.png, { kind: 'parallax-layer', style: s.style, layer: s.layer, seamless: true }) });
for (const l of bg.land) index.bg.land.push({ ...l, png: write(`backgrounds/landscape-${l.style}.png`, l.png, { kind: 'background', style: l.style }) });
for (const m of bg.map) index.bg.map.push({ ...m, png: write(`backgrounds/tilemap-${m.style}.png`, m.png, { kind: 'background', style: m.style }) });
log('backgrounds', bg.tiles.length, 'tiles,', bg.space.length, 'space layers, 3 landscapes, 3 maps');

/* ---------------- low-poly 3D ---------------- */
await page.goto(fileUrl('lowpoly.html'));
await page.waitForFunction(() => window.LAB_READY, null, { timeout: 60000 });
const ids = await page.evaluate(() => LPAPI.ids);
for (const id of ids) {
  const d = await page.evaluate(async (id) => {
    const list = [0, 1, 2].map((i) => LPAPI.variant(id, i));
    const glb = LPAPI.toBase64(await LPAPI.exportGLB(id, list));
    const turn = LPAPI.bake(id, list[0], { n: 8, cell: 160, mode: 'flat' }).toDataURL('image/png');
    const toon = LPAPI.bake(id, list[1], { n: 8, cell: 160, mode: 'toon' }).toDataURL('image/png');
    const pix = LPAPI.bake(id, list[0], { n: 8, cell: 56, pixel: true, mode: 'flat' }).toDataURL('image/png');
    return { glb, turn, toon, pix, params: list };
  }, id);
  index.lowpoly.push({
    id,
    glb: write(`lowpoly/${id}-lineup.glb`, Buffer.from(d.glb, 'base64'), { kind: 'glb', recipe: id, variants: d.params }),
    turn: write(`lowpoly/${id}-turntable-flat.png`, d.turn, { kind: 'turntable', recipe: id, angles: 8, style: 'flat' }),
    toon: write(`lowpoly/${id}-turntable-toon.png`, d.toon, { kind: 'turntable', recipe: id, angles: 8, style: 'toon' }),
    pix: write(`lowpoly/${id}-8dir-pixel.png`, d.pix, { kind: 'baked-sprites', recipe: id, directions: 8, style: 'pixel', frameWidth: 56 }),
  });
  log('lowpoly', id);
}

/* ---------------- sounds ---------------- */
await page.goto(fileUrl('techniques/audio.html'));
await page.waitForFunction(() => window.LAB_READY);
const sfx = await page.evaluate(async () => {
  const out = [];
  for (const n of LAB.sfx.NAMES) { const buf = await LAB.sfx.render(n), b = LAB.sfx.wav(buf), ab = await b.arrayBuffer(); let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); out.push({ n, wav: btoa(s), dur: buf.duration, def: LAB.sfx.presets[n] }); }
  return out;
});
for (const s of sfx) index.sfx.push({ n: s.n, dur: s.dur, wav: write(`sfx/${s.n}.wav`, Buffer.from(s.wav, 'base64'), { kind: 'wav', sound: s.n, seconds: +s.dur.toFixed(2), definition: s.def }) });
log('sfx', sfx.length, 'wav files');
await browser.close();

/* ---------------- manifest + index page ---------------- */
const total = manifest.files.reduce((a, f) => a + f.bytes, 0);
manifest.summary = { files: manifest.files.length, megabytes: +(total / 1048576).toFixed(2) };
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const kb = (rel) => { const f = manifest.files.find((x) => x.path === rel); return f ? (f.bytes / 1024).toFixed(f.bytes < 10240 ? 1 : 0) + ' KB' : ''; };
let css = '', ki = 0;
const anim = (sh) => { // CSS sprite-sheet player for the first state row
  const s = sh.meta.states[0], k = `a${ki++}`, scale = sh.style === 'pixel' ? 2 : 1, fw = sh.meta.frameWidth * scale, fh = sh.meta.frameHeight * scale;
  css += `.${k}{width:${fw}px;height:${fh}px;background:url('${sh.png}') 0 0/${sh.meta.columns * fw}px ${sh.meta.states.length * fh}px;animation:${k} ${(s.frames / s.fps).toFixed(2)}s steps(${s.frames}) infinite;${sh.style === 'pixel' ? 'image-rendering:pixelated;' : ''}}@keyframes ${k}{to{background-position:-${s.frames * fw}px 0}}\n`;
  return `<div class="play ${k}" data-rows="${sh.meta.states.length}" data-fh="${fh}" data-fw="${fw}" data-st='${esc(JSON.stringify(sh.meta.states))}' title="click to cycle states"></div>`;
};
let body = '';
for (const C of CATS) {
  const rs = index.recipes.filter((r) => r.cat === C.id);
  if (!rs.length && C.id !== 'terrain') continue;
  body += `<h2 id="${C.id}">${esc(C.name)}</h2><p class="muted">${esc(C.desc)}</p>`;
  if (C.id === 'terrain') {
    body += `<div class="card recipe"><h3>Seamless tiles (repeated 3×3 to show the seams vanish)</h3><div class="row">${index.bg.tiles.map((t) => `<figure><div class="tile ${t.style}" style="background-image:url('${t.png}')"></div><a href="${t.png}">${t.type} · ${t.style}</a></figure>`).join('')}</div></div>`;
    body += `<div class="card recipe"><h3>Parallax space layers (tileable, transparent)</h3><div class="row">${STYLES.map((st) => `<figure><div class="space" style="background-image:${index.bg.space.filter((s) => s.style === st).reverse().map((s) => `url('${s.png}')`).join(',')};${st === 'pixel' ? 'image-rendering:pixelated;background-size:256px' : ''}"></div>${index.bg.space.filter((s) => s.style === st).map((s) => `<a href="${s.png}">${s.layer}</a>`).join(' · ')} (${st})</figure>`).join('')}</div></div>`;
    body += `<div class="card recipe"><h3>Landscapes & tile maps</h3><div class="row">${index.bg.land.concat(index.bg.map).map((l) => `<figure><a href="${l.png}"><img src="${l.png}" width="320" style="${l.style === 'pixel' ? 'image-rendering:pixelated' : ''}"></a><div>${l.png.split('/').pop()}</div></figure>`).join('')}</div></div>`;
  }
  for (const r of rs) {
    body += `<section class="card recipe"><header><h3>${esc(r.name)}</h3><span class="muted">${esc(r.blurb)} · recipe <code>${r.id}</code></span></header><div class="vars">`;
    for (const v of r.variants) body += `<figure class="v"><div class="trio"><a href="${v.files.flat}" class="flat"><img src="${v.files.flat}" loading="lazy"></a><a href="${v.files.neon}" class="neon"><img src="${v.files.neon}" loading="lazy"></a><a href="${v.files.pixel}" class="pixel"><img src="${v.files.pixel}" loading="lazy"></a></div><figcaption>${v.label ? esc(v.label) : '#' + (v.i + 1)}</figcaption></figure>`;
    body += `</div><details><summary>Sprite sheets (${r.sheets.length}) — rows = ${esc(r.sheets[0].meta.states.map((s) => s.name).join(', '))}</summary><div class="sheets">`;
    for (const sh of r.sheets) body += `<figure class="sh ${sh.style}">${anim(sh)}<div><a href="${sh.png}">PNG</a> ${kb(sh.png)} · <a href="${sh.json}">JSON</a> · ${sh.style} · ${sh.meta.frameWidth}×${sh.meta.frameHeight}px × ${sh.meta.columns} cols</div><img class="full" src="${sh.png}" loading="lazy"></figure>`;
    body += `</div></details></section>`;
  }
}
body += `<h2 id="lowpoly">Low-poly 3D</h2><p class="muted">Each GLB holds three variants side by side (separate nodes per part). Strips are 8 turntable angles, plus 8-direction pixel sprites baked from the 3D model.</p>`;
for (const l of index.lowpoly) body += `<section class="card recipe"><header><h3>${l.id}</h3><span class="muted"><a href="${l.glb}">${l.glb.split('/').pop()}</a> (${kb(l.glb)})</span></header><img src="${l.turn}" class="strip"><img src="${l.toon}" class="strip"><img src="${l.pix}" class="strip px"></section>`;
body += `<h2 id="sfx">Sound effects (WAV, 44.1 kHz mono)</h2><div class="sfxs">${index.sfx.map((s) => `<figure class="card"><b>${s.n}</b> <span class="muted">${s.dur.toFixed(2)} s · ${kb(s.wav)}</span><audio controls preload="none" src="${s.wav}"></audio></figure>`).join('')}</div>`;
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Exported files — Party Asset Lab</title><link rel="stylesheet" href="../css/lab.css"><style>
.vars{display:flex;flex-wrap:wrap;gap:10px}.v{margin:0;text-align:center;font-size:12px;color:var(--ink2)}.trio{display:flex;gap:3px}.trio a{display:block;width:72px;height:72px;border-radius:8px;padding:4px}.trio img{width:100%;height:100%;object-fit:contain}
.trio .flat{background:var(--flat)}.trio .neon{background:var(--neon)}.trio .pixel{background:var(--pixel)}.trio .pixel img{image-rendering:pixelated}
.sheets{display:flex;flex-direction:column;gap:14px;margin-top:10px}.sh{margin:0;font-size:12px;color:var(--ink2)}.sh .full{max-width:100%;display:block;margin-top:6px;border-radius:6px}.sh.pixel .full{image-rendering:pixelated;max-width:min(100%,900px);width:auto;zoom:2}
.sh.flat .full,.sh.flat .play{background-color:var(--flat)}.sh.neon .full,.sh.neon .play{background-color:var(--neon)}.sh.pixel .full,.sh.pixel .play{background-color:var(--pixel)}.play{border-radius:8px;cursor:pointer}
.tile{width:144px;height:144px;background-size:48px 48px;border-radius:8px}.tile.pixel{image-rendering:pixelated}.space{width:300px;height:200px;background-color:#0b0820;border-radius:8px;background-size:256px}
.row figure{margin:0;font-size:12px;color:var(--ink2);text-align:center}.strip{max-width:100%;display:block;margin:6px 0;background:#eef2f8;border-radius:8px}.strip.px{image-rendering:pixelated;height:112px;width:auto}
.sfxs{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}.sfxs figure{margin:0}.sfxs audio{width:100%;margin-top:6px}
${css}</style></head><body><script src="../js/site.js"></script><main>
<h1>Exported files</h1><p class="lead">Every asset rendered to files you can reuse: <b>${manifest.summary.files} files, ${manifest.summary.megabytes} MB</b>. For each variant there's an SVG for flat and neon (colour roles are CSS variables inside the file) and a native-resolution pixel PNG. Each recipe also has PNG sprite sheets (rows = animation states) with JSON metadata, plus tiles, backgrounds, GLB models and WAV sounds. <a href="manifest.json">manifest.json</a> lists every file with its recipe and parameters. Regenerate with <code>node tools/export.mjs</code>.</p>
<p class="muted">Jump to: ${CATS.map((c) => `<a href="#${c.id}">${esc(c.name)}</a>`).join(' · ')} · <a href="#lowpoly">Low-poly 3D</a> · <a href="#sfx">Sounds</a></p>
${body}</main><script>document.querySelectorAll('.play').forEach(function(p){var st=JSON.parse(p.dataset.st),r=0;p.addEventListener('click',function(){r=(r+1)%st.length;var s=st[r],fw=+p.dataset.fw;p.style.backgroundPositionY=(-r*+p.dataset.fh)+'px';p.style.animation='none';p.offsetWidth;p.animate([{backgroundPositionX:'0px'},{backgroundPositionX:(-s.frames*fw)+'px'}],{duration:s.frames/s.fps*1000,iterations:Infinity,easing:'steps('+s.frames+')'});p.title=s.name;});});</script></body></html>`;
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log(`\nExported ${manifest.summary.files} files (${manifest.summary.megabytes} MB) to export/`);
