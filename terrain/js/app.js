/* app.js: the terrain lab. One island (LAND), three ways to draw it, a brush that reshapes it, and names, regions
   and a place card that work the same in every style. A classic script (so the page also opens from file://):
   index.html imports three.js as a module and calls TERRAIN_APP(THREE, { mergeGeometries, OrbitControls }). */
window.TERRAIN_APP = function (THREE, libs) {
  const { mergeGeometries, OrbitControls } = libs;
'use strict';

const LAND = window.LAND, AK = window.ARTKIT, $ = (s) => document.querySelector(s), esc = AK.esc;
AK.injectUI();

/* ---------- state, remembered between visits where the browser allows ---------- */
const store = { get(k, d) { try { const v = localStorage.getItem('terrain.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('terrain.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const state = { seed: store.get('seed', 7), tool: 'look', size: 6, names: store.get('names', true), regions: store.get('regions', false), style: 'ink' };
let L = LAND.create(state.seed);
const undo = [];

/* ---------- the 3D stage (shared by Inked and Terrace) and the three styles ---------- */
const S = AK.stage(THREE, { mergeGeometries, OrbitControls }, { el: $('#three'), backdrop: 'plain', background: '#28598a', camera: [0, 74, 66], fov: 34 });
for (const o of S.scene.children.slice()) if (o.isLight) S.scene.remove(o);
S.renderer.shadowMap.enabled = true; S.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
S.camera.far = 1200; S.camera.updateProjectionMatrix();
Object.assign(S.controls, { minDistance: 16, maxDistance: 480, screenSpacePanning: false, maxPolarAngle: Math.PI * 0.47, zoomSpeed: 1.1 });
const ctx = { THREE, S, LAND, V: window.TERRAIN3D(THREE), el: $('#chart'), mergeGeometries, tool: () => state.tool, changed: () => (labelsDirty = true) };
const styles = {};
for (const id of ['ink', 'chart', 'terrace']) styles[id] = window.TERRAIN_STYLES[id](ctx);
let cur = null;

function setStyle(id) {
  if (!styles[id]) id = 'ink';
  if (cur) { cur.show(false); cur.cursor(null); }
  cur = styles[id]; state.style = id; document.body.dataset.style = id;
  $('#three').style.display = cur.kind === '3d' ? '' : 'none';
  $('#chart').style.display = cur.kind === '2d' ? '' : 'none';
  if (cur.builtVer !== L.ver) cur.build(L, false);
  cur.overlay({ regions: state.regions });
  cur.show(true);
  for (const b of document.querySelectorAll('[role=tab]')) b.setAttribute('aria-selected', b.dataset.style === id);
  $('#blurb').textContent = cur.blurb;
  if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
  S.resize(); labelsDirty = true;
}
for (const b of document.querySelectorAll('[role=tab]')) b.onclick = () => setStyle(b.dataset.style);
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (styles[id] && id !== state.style) setStyle(id); });

/* ---------- names on the map ---------- */
let labels = [], labelsDirty = true;
function buildLabels() {
  const box = $('#labels'); box.textContent = '';
  labels = [];
  const add = (kind, gx, gy, html, pri, lift) => {
    const el = document.createElement('div'); el.className = 'ml ' + kind; el.innerHTML = html; box.appendChild(el);
    const [x, z] = LAND.toWorld(L, gx, gy);
    labels.push({ el, kind, x, z, pri, lift, w: 0, h: 0, shown: true });
  };
  if (state.regions) for (const g of L.regions) add('region', g.label % L.N, Math.floor(g.label / L.N), esc(g.name), 0, 2.5);
  L.peaks.forEach((p, k) => add('peak', p.x, p.y, `${esc(p.name)}<small>${LAND.metres(L, p.h).toLocaleString()} m</small>`, 1 + k * 0.01, 3.2));
  for (const lk of L.lakes) if (lk.cells >= 14) add('water', lk.cell % L.N, Math.floor(lk.cell / L.N), esc(lk.name), 2, 0.4);
  for (const r of L.rivers) if (r.name) { const dry = r.cells.filter((c) => L.lake[c] < 0); if (!dry.length) continue; const c = dry[Math.floor(dry.length * 0.55)]; add('water', c % L.N, Math.floor(c / L.N), esc(r.name), 3, 0.6); }
  if (state.regions) for (const p of L.passes) add('pass', p.x, p.y, esc(p.name), 4, 1.2);
  for (const l of labels) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
  labels.sort((a, b) => a.pri - b.pri);
  labelsDirty = true;
}
const placed = [];
function placeLabels() {
  const box = $('#labels'); box.style.display = state.names ? '' : 'none';
  if (!state.names) return;
  const W = innerWidth, H = innerHeight; placed.length = 0;
  for (const l of labels) {
    const y = cur.kind === '3d' ? cur.heightAt(l.x, l.z) + l.lift : 0, p = cur.project(l.x, y, l.z);
    let x = p.x - l.w / 2, top = p.y - l.h - (l.kind === 'peak' ? 4 : -l.h / 2);
    let ok = p.on && x > -l.w && x < W && top > -l.h && top < H;
    if (ok) for (const q of placed) if (x < q[2] && x + l.w > q[0] && top < q[3] && top + l.h > q[1]) { ok = false; break; }
    if (ok) placed.push([x - 3, top - 2, x + l.w + 3, top + l.h + 2]);
    if (ok !== l.shown) { l.el.style.visibility = ok ? '' : 'hidden'; l.shown = ok; }
    if (ok) l.el.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }
}

/* ---------- stats, place card ---------- */
function stats() {
  const named = L.rivers.filter((r) => r.name).length;
  $('#stats').textContent = `Island ${state.seed} · ${L.regions.length} regions · ${named} rivers · ${L.peaks.length} peaks · ${L.lakes.length} lakes`;
}
const fmt = (n) => Math.round(n).toLocaleString();
function infoHTML(d) {
  let t = d.biome, sub = d.sea ? (d.h > -0.06 ? 'Shallow water' : 'Open sea') : `${d.biome} · ${fmt(d.m)} m`;
  if (d.peak) { t = d.peak.name; sub = `Peak · ${fmt(LAND.metres(L, d.peak.h))} m · rises ${fmt(LAND.metres(L, d.peak.prom))} m above its saddle`; }
  else if (d.pass) { t = d.pass.name; sub = d.pass.gate ? `Ford · where a river leaves one region for the next · ${fmt(LAND.metres(L, d.pass.h))} m` : `Pass · the lowest way over this border · ${fmt(LAND.metres(L, d.pass.h))} m`; }
  else if (d.lake) { t = d.lake.name; sub = `Lake · ${fmt(LAND.km2(L, d.lake.cells))} km² · surface ${fmt(LAND.metres(L, d.lake.level))} m`; }
  else if (d.stream) { t = d.river ? d.river.name : 'A stream'; sub = `${d.river ? 'River' : 'Stream'} · ${fmt(d.m)} m`; }
  let html = `<b class="t">${esc(t)}</b><div class="k">${esc(sub)}</div>`;
  const g = d.region;
  if (g) {
    const sum = L.peaks.find((p) => p.region === g.id), summit = sum ? `${sum.name} (${fmt(LAND.metres(L, sum.h))} m)` : `${fmt(LAND.metres(L, L.h[g.summit]))} m high point`;
    const out = g.coastal ? (g.rivers.length ? `to the sea by the ${L.rivers[g.rivers[0]].name}` : 'straight to the sea') : `into ${L.regions[L.region[L.rec[g.outflow]]].name}`;
    const ps = g.passes.map((k) => L.passes[k].name);
    html += `<div class="reg"><span class="sw" style="background:${['#ff8aa0', '#6cc0ff', '#ffd23e', '#8fe07e', '#c49cff', '#ffae5e'][g.color]}"></span><b>${esc(g.name)}</b> <span class="k">· ${fmt(LAND.km2(L, g.cells))} km² · ${g.neighbours.length} neighbours</span>`
      + `<div>Summit ${esc(summit)} · drains ${esc(out)}</div>${ps.length ? `<div class="more">Ways in: ${esc(ps.join(', '))}</div>` : ''}</div>`;
  }
  return html;
}
let hover = null, infoKey = '';
function showInfo(pt) {
  const el = $('#info');
  if (!pt || Math.abs(pt.x) > L.size / 2 || Math.abs(pt.z) > L.size / 2) { el.classList.add('hide'); infoKey = ''; return; }
  const i = LAND.cellAt(L, pt.x, pt.z), d = LAND.describe(L, i);
  const key = [d.peak && d.peak.name, d.pass && d.pass.name, d.lake && d.lake.id, d.river && d.river.id, d.region && d.region.id, d.biome, Math.round(d.m / 50)].join('|') + L.ver;
  if (key !== infoKey) { el.innerHTML = infoHTML(d); infoKey = key; }
  el.classList.remove('hide');
}

/* ---------- the brush ---------- */
const view = $('#view'), pointers = new Set();
let painting = false, lastBuild = 0, nextGap = 300, lastPt = null, lastT = 0, strokeDirty = false;
const RATE = { raise: 0.5, lower: 0.5, smooth: 1.6 };
function rebuild(quick) {
  LAND.analyse(L);
  cur.build(L, quick);
  stats(); buildLabels();
}
view.addEventListener('pointerdown', (e) => {
  pointers.add(e.pointerId); hover = { x: e.clientX, y: e.clientY };
  if (pointers.size > 1) { if (painting) endStroke(); return; }
  if (state.tool === 'look' || e.button !== 0) return;
  const pt = cur.pick(e.clientX, e.clientY); if (!pt) return;
  undo.push(L.h.slice()); if (undo.length > 15) undo.shift(); $('#undo').disabled = false;
  painting = true; lastPt = pt; lastT = performance.now(); lastBuild = lastT; nextGap = cur.every || 300; strokeDirty = false;
  view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointermove', (e) => { hover = { x: e.clientX, y: e.clientY }; });
view.addEventListener('pointerleave', () => { hover = null; if (!painting) { cur.cursor(null); $('#info').classList.add('hide'); } });
const lift = (e) => { pointers.delete(e.pointerId); if (painting && !pointers.size) endStroke(); };
view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);
function endStroke() {
  painting = false;
  if (strokeDirty) { rebuild(false); for (const s of Object.values(styles)) if (s !== cur) s.builtVer = -1; }
}
function paintTick(now) {
  if (!painting || !hover) return;
  const pt = cur.pick(hover.x, hover.y) || lastPt; if (!pt) return;
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; lastPt = pt;
  LAND.brush(L, pt.x, pt.z, state.size, RATE[state.tool] * dt, state.tool); strokeDirty = true;
  if (cur.live) cur.live(L);
  // a full rebuild (rivers, borders, names) every so often during the stroke, spaced by how long the last one took
  if (now - lastBuild > nextGap) { const t0 = performance.now(); rebuild(true); lastBuild = performance.now(); nextGap = Math.max(cur.every || 300, (lastBuild - t0) * 3); }
}

/* ---------- controls ---------- */
function setTool(t) {
  state.tool = t;
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === t);
  S.controls.enableRotate = t === 'look';
  view.style.cursor = t === 'look' ? 'grab' : 'crosshair';
  if (t === 'look') cur.cursor(null);
}
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => setTool(b.dataset.tool);
$('#size').oninput = (e) => { state.size = +e.target.value; };
const toggle = (id, key) => {
  const b = $('#' + id); b.setAttribute('aria-pressed', state[key]);
  b.onclick = () => { state[key] = !state[key]; store.set(key, state[key]); b.setAttribute('aria-pressed', state[key]); cur.overlay({ regions: state.regions }); for (const s of Object.values(styles)) if (s !== cur) s.overlay({ regions: state.regions }); buildLabels(); };
};
toggle('names', 'names'); toggle('regions', 'regions');
function loadIsland(seed) {
  state.seed = seed; store.set('seed', seed); undo.length = 0; $('#undo').disabled = true;
  L = LAND.create(seed);
  for (const s of Object.values(styles)) s.builtVer = -1;
  cur.build(L, false); stats(); buildLabels();
}
$('#new').onclick = () => loadIsland(1 + Math.floor(Math.random() * 99998));
$('#reset').onclick = () => loadIsland(state.seed);
$('#undo').onclick = () => {
  const h = undo.pop(); if (!h) return;
  L.h.set(h); rebuild(false); for (const s of Object.values(styles)) if (s !== cur) s.builtVer = -1;
  $('#undo').disabled = !undo.length;
};
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $('#undo').click(); return; }
  const t = { 1: 'look', 2: 'raise', 3: 'lower', 4: 'smooth' }[e.key]; if (t) setTool(t);
});
addEventListener('resize', () => { S.resize(); labelsDirty = true; });

/* ---------- the loop ---------- */
function loop(now) {
  requestAnimationFrame(loop);
  paintTick(now);
  if (hover && !(pointers.size && state.tool === 'look')) {
    const pt = cur.pick(hover.x, hover.y);
    if (state.tool !== 'look') cur.cursor(pt ? pt.x : null, pt ? pt.z : 0, state.size); else cur.cursor(null);
    showInfo(pt);
  }
  cur.frame(now / 1000);
  if (cur.kind === '3d') { S.controls.update(); S.K.render(S.renderer, S.scene, S.camera, now / 1000); }
  placeLabels();
}
for (const s of Object.values(styles)) s.overlay({ regions: state.regions });
setStyle(location.hash.slice(1) || store.get('style', 'ink'));
addEventListener('hashchange', () => store.set('style', state.style));
document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => store.set('style', state.style)));
stats(); buildLabels(); setTool('look');
S.fit(L.size * (innerWidth < innerHeight ? 0.44 : 0.53));
$('#loading').remove();
requestAnimationFrame(loop);
window.LAB = { state, get L() { return L; }, styles, setStyle, setTool, loadIsland, S };
};
