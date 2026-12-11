/* view.js: Hallow on screen. Draws the world the simulation (SIM) keeps, over the Inked island: fields that sprout,
   ripen gold and are cut; forests that grow back, burn and turn to ash; houses whose roofs take the colour of the god
   most of their family worships; temples, wells, granaries, docks and palisades; little stick-figure people who walk,
   work, dance round bonfires, kneel to pray, preach, fall sick and lie down; rabbits, deer and wolves; and the gods'
   work: rain, storms and lightning, locust swarms, earthquakes with dust and a shaking camera, rifts, omens in the sky
   and motes of praise rising from the faithful. Classic script: HALLOW_VIEW(ctx, ink) once three.js has loaded. */
window.HALLOW_VIEW = function (ctx, ink) {
  'use strict';
  const { THREE, S, LAND, V } = ctx, K = S.K, SIM = window.SIM, B = LAND.B;
  const root = new THREE.Group(); S.scene.add(root);
  const C = (c) => new THREE.Color(c);
  const GODC = SIM.GODS.map((g) => C(g.color)), NEUTRAL = C('#b9a88f');
  const heightAt = (x, z) => ink.heightAt(x, z);
  const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const hash = (a, b) => (LAND.hash(a, b) % 10000) / 10000;
  let W = null;

  /* ---------- the ground's colour: ash, rifts, snow, drought, rich soil, and the dimming outside your reach ---------- */
  const SOIL = C('#93673f'), SOIL_RICH = C('#6b4a2b'), SOIL_DRY = C('#b89262'), SHOOT = C('#7f9a3c'), STRAW = C('#d6a944');
  const TC = { fld: C('#8a6140'), ash: C('#5d5853'), crack: C('#17110d'), snow: C('#f3f6fb'), drought: C('#cfa65a'), rich: C('#4d7a2c'), dim: C('#14202e'), mix: C('#ffffff'), wall: C('#8f877d'), flood: C('#4f9fe0'), road: C('#c9a878') };
  let dimMask = null, drought = null, blizzard = null, flooded = null;
  const tint = (i) => {
    if (!W) return null;
    const g = W.ground[i];
    let col = null, a = 0;
    if (g === SIM.CRACK) { col = TC.crack; a = 0.95; }
    else if (g === SIM.WALL) { col = TC.wall; a = 0.9; }
    else if (flooded && flooded[i]) { col = TC.flood; a = 0.6; }
    else if (blizzard && blizzard[i] && !W.L.sea[i]) { col = TC.snow; a = 0.7; }
    else if (g === SIM.ASH) { col = TC.ash; a = 0.72; }
    else if (W.season === 3 && !W.L.sea[i]) { col = TC.snow; a = 0.55; }
    else if (g === SIM.FIELD) {
      // farmland: tilled earth, darker where the soil is rich, pale and cracked in a drought; each plot a shade of its own
      TC.fld.copy(drought && drought[i] ? SOIL_DRY : W.fert[i] > 0 ? SOIL_RICH : SOIL).offsetHSL(0, (hash(i, 23) - 0.5) * 0.1, (hash(i, 24) - 0.5) * 0.07);
      // under the crop the field greens, then turns to straw as it ripens, so a whole field reads from far off
      const gr = W.grow[i];
      if (gr >= 1) TC.fld.lerp(STRAW, 0.62); else if (gr > 0.25) TC.fld.lerp(SHOOT, Math.min(0.55, (gr - 0.25) * 0.9));
      col = TC.fld; a = 0.9;
    }
    else if (drought && drought[i]) { col = TC.drought; a = 0.42; }
    else if (W.fert[i] > 0) { col = TC.rich; a = 0.3; }
    if (dimMask && !dimMask[i] && !W.L.sea[i]) {
      if (col) { TC.mix.copy(col).lerp(TC.dim, 0.55); col = TC.mix; a = a + (1 - a) * 0.55; } else { col = TC.dim; a = 0.55; }
    }
    return col ? [col, a] : null;
  };
  // the ground under droughts, blizzards and floods
  function effectMask(kind, near) {
    const ds = W.effects.filter((x) => x.kind === kind);
    if (!ds.length) return null;
    const m = new Uint8Array(W.n);
    for (const d of ds) for (let i = 0; i < W.n; i++) if (Math.hypot(W.CX[i] - d.x, W.CZ[i] - d.z) <= d.r && (!near || near(i))) m[i] = 1;
    return m;
  }
  const byWater = (i) => { const N = W.N, x = i % N, y = (i / N) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = (y + dy) * N + x + dx; if (j >= 0 && j < W.n && (W.L.riverOf[j] >= 0 || W.L.lake[j] >= 0)) return true; } return false; };
  function droughtMask() { drought = effectMask('drought'); blizzard = effectMask('blizzard'); flooded = effectMask('flood', byWater); }

  /* ---------- models ---------- */
  const conifer = K.model((g) => {
    K.part(g, K.geo.cyl(0.06, 0.09, 0.4, 5), '#6e4a30', { p: [0, 0.2, 0] });
    K.part(g, K.geo.cone(0.44, 0.8, 6), '#2f7d4c', { p: [0, 0.75, 0] });
    K.part(g, K.geo.cone(0.31, 0.6, 6), '#3b9156', { p: [0, 1.12, 0] });
  });
  const broad = K.model((g) => {
    K.part(g, K.geo.cyl(0.07, 0.1, 0.5, 5), '#6e4a30', { p: [0, 0.25, 0] });
    K.part(g, K.geo.ico(0.46, 0), '#4c9a3b', { p: [0, 0.82, 0] });
    K.part(g, K.geo.ico(0.32, 0), '#64b04a', { p: [0.2, 1.02, 0.1] });
  });
  // wheat: a tuft of stalks with ears, spread across one ground cell so tufts run together into a field.
  // It stands in the ground itself (no plot under it); the soil is the ground's own colour.
  const crop = K.model((g) => {
    // a jittered 4 by 4 grid, so neighbouring tufts close up into one standing crop
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const k = a * 4 + b, x = -0.24 + a * 0.16 + (((k * 29) % 7) - 3) * 0.012, z = -0.24 + b * 0.16 + (((k * 41) % 7) - 3) * 0.012;
      const h = 0.36 + ((k * 37) % 9) * 0.012, lean = (((k * 53) % 7) - 3) * 0.03;
      K.part(g, K.geo.cone(0.03, h, 3), '#c4c4c4', { p: [x, h / 2 - 0.05, z], r: [lean, k, 0], noOutline: true });
      K.part(g, K.geo.cone(0.055, 0.17, 4), '#ffffff', { p: [x + lean * h * 0.5, h - 0.02, z], r: [lean, k * 0.7, 0], noOutline: true });
    }
  });
  const flame = K.model((g) => {
    K.part(g, K.geo.cone(0.24, 0.7, 5), '#ff7a1e', { p: [0, 0.35, 0], add: true });
    K.part(g, K.geo.cone(0.14, 0.5, 5), '#ffd84a', { p: [0.05, 0.28, 0.03], add: true });
  });
  const rabbit = K.model((g) => {
    K.part(g, K.geo.ico(0.13, 0), '#e8ddd0', { p: [0, 0.12, 0], s: [0.9, 0.8, 1.2] });
    K.part(g, K.geo.ico(0.08, 0), '#e8ddd0', { p: [0, 0.2, 0.13] });
    K.part(g, K.geo.box(0.03, 0.12, 0.02), '#e8ddd0', { p: [-0.03, 0.3, 0.11] });
    K.part(g, K.geo.box(0.03, 0.12, 0.02), '#e8ddd0', { p: [0.03, 0.3, 0.11] });
    K.part(g, K.geo.ico(0.04, 0), '#ffffff', { p: [0, 0.14, -0.14] });
  });
  const deer = K.model((g) => {
    K.part(g, K.geo.box(0.2, 0.2, 0.46), '#a8703f', { p: [0, 0.4, 0] });
    for (const [x, z] of [[-0.07, 0.17], [0.07, 0.17], [-0.07, -0.17], [0.07, -0.17]]) K.part(g, K.geo.cyl(0.025, 0.02, 0.3, 4), '#6e4a30', { p: [x, 0.15, z] });
    K.part(g, K.geo.box(0.09, 0.22, 0.09), '#a8703f', { p: [0, 0.56, 0.22], r: [0.4, 0, 0] });
    K.part(g, K.geo.box(0.11, 0.1, 0.17), '#a8703f', { p: [0, 0.67, 0.3] });
    K.part(g, K.geo.box(0.02, 0.16, 0.02), '#e6d3a8', { p: [-0.05, 0.8, 0.26], r: [0, 0, 0.4] });
    K.part(g, K.geo.box(0.02, 0.16, 0.02), '#e6d3a8', { p: [0.05, 0.8, 0.26], r: [0, 0, -0.4] });
    K.part(g, K.geo.ico(0.05, 0), '#f4ead8', { p: [0, 0.46, -0.24] });
  });
  const wolf = K.model((g) => {
    K.part(g, K.geo.box(0.17, 0.17, 0.42), '#6c6a76', { p: [0, 0.3, 0] });
    for (const [x, z] of [[-0.06, 0.15], [0.06, 0.15], [-0.06, -0.15], [0.06, -0.15]]) K.part(g, K.geo.cyl(0.025, 0.02, 0.22, 4), '#4a4852', { p: [x, 0.11, z] });
    K.part(g, K.geo.box(0.14, 0.13, 0.16), '#6c6a76', { p: [0, 0.38, 0.27] });
    K.part(g, K.geo.box(0.07, 0.07, 0.12), '#4a4852', { p: [0, 0.35, 0.39] });
    K.part(g, K.geo.cone(0.035, 0.08, 4), '#4a4852', { p: [-0.04, 0.48, 0.25] });
    K.part(g, K.geo.cone(0.035, 0.08, 4), '#4a4852', { p: [0.04, 0.48, 0.25] });
    K.part(g, K.geo.cyl(0.03, 0.015, 0.26, 4), '#6c6a76', { p: [0, 0.35, -0.3], r: [-0.9, 0, 0] });
  });
  const sheep = K.model((g) => {
    K.part(g, K.geo.ico(0.17, 0), '#f4f1ea', { p: [0, 0.26, 0], s: [1, 0.85, 1.3] });
    K.part(g, K.geo.box(0.1, 0.11, 0.13), '#3a3430', { p: [0, 0.3, 0.22] });
    for (const [x, z] of [[-0.07, 0.1], [0.07, 0.1], [-0.07, -0.1], [0.07, -0.1]]) K.part(g, K.geo.cyl(0.02, 0.02, 0.16, 4), '#3a3430', { p: [x, 0.08, z] });
  });
  const rat = K.model((g) => {
    K.part(g, K.geo.ico(0.07, 0), '#6e6a66', { p: [0, 0.06, 0], s: [0.8, 0.65, 1.4] });
    K.part(g, K.geo.cyl(0.01, 0.005, 0.18, 3), '#b48d84', { p: [0, 0.05, -0.15], r: [1.4, 0, 0] });
  });
  const stone = K.model((g) => { K.part(g, K.geo.box(0.44, 0.5, 0.34), '#a49c92', { p: [0, 0.25, 0] }); K.part(g, K.geo.box(0.36, 0.12, 0.3), '#b9b2a8', { p: [0.03, 0.56, 0] }); });
  const bigTree = K.model((g) => {
    K.part(g, K.geo.cyl(0.18, 0.3, 1.7, 7), '#6e4a30', { p: [0, 0.85, 0] });
    K.part(g, K.geo.ico(1.15, 0), '#3f8f45', { p: [0, 2.2, 0] });
    K.part(g, K.geo.ico(0.8, 0), '#58a84d', { p: [0.6, 2.7, 0.3] });
    K.part(g, K.geo.ico(0.75, 0), '#4c9a3b', { p: [-0.6, 2.5, -0.35] });
    for (const [x, y, z] of [[0.7, 1.9, 0.6], [-0.8, 2.1, 0.2], [0.1, 2.9, -0.7]]) K.part(g, K.geo.ico(0.12, 0), '#ffe79a', { p: [x, y, z], glow: true });
  });
  const pool = K.model((g) => {
    K.part(g, K.geo.cyl(0.9, 0.95, 0.12, 12), '#9e958c', { p: [0, 0.02, 0] });
    K.part(g, K.geo.cyl(0.72, 0.72, 0.06, 12), '#6cc8f5', { p: [0, 0.1, 0], noOutline: true });
  });
  const grave = K.model((g) => { K.part(g, K.geo.box(0.18, 0.24, 0.06), '#b9b4ad', { p: [0, 0.12, 0] }); K.part(g, K.geo.box(0.16, 0.03, 0.26), '#7a6a52', { p: [0, 0.015, 0.1] }); });
  // a house, with its roof in the colour of the god its family worships
  const houseModels = new Map();
  function houseModel(ci) {
    if (houseModels.has(ci)) return houseModels.get(ci);
    const roof = ci < 0 ? '#a08f78' : SIM.GODS[ci].color;
    const b = K.model((g) => {
      K.part(g, K.geo.box(0.72, 0.46, 0.6), '#eadcc0', { p: [0, 0.23, 0] });
      K.part(g, K.geo.prism([[-0.46, 0], [0.46, 0], [0, 0.38]], 0.72), roof, { p: [0, 0.45, 0] });
      K.part(g, K.geo.box(0.16, 0.26, 0.04), '#6e4a30', { p: [0, 0.13, 0.31] });
      K.part(g, K.geo.box(0.1, 0.28, 0.1), '#9a8f86', { p: [0.22, 0.72, -0.12] });
    });
    houseModels.set(ci, b);
    return b;
  }
  const buildModels = {};
  function buildModel(kind, ci) {
    const key = kind + ci; if (buildModels[key]) return buildModels[key];
    const col = ci >= 0 ? SIM.GODS[ci].color : '#cfc2a8';
    const b = K.model((g) => {
      if (kind === 'temple') {
        K.part(g, K.geo.box(1.3, 0.22, 1.3), '#d9d0c2', { p: [0, 0.11, 0] });
        K.part(g, K.geo.box(0.95, 0.22, 0.95), '#e6dfd3', { p: [0, 0.33, 0] });
        for (const [x, z] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) K.part(g, K.geo.cyl(0.06, 0.06, 0.6, 6), '#f2ece2', { p: [x, 0.74, z] });
        K.part(g, K.geo.cone(0.68, 0.5, 4), col, { p: [0, 1.28, 0], r: [0, Math.PI / 4, 0] });
        K.part(g, K.geo.ico(0.13, 0), col, { p: [0, 1.65, 0], glow: true });
      } else if (kind === 'well') {
        K.part(g, K.geo.cyl(0.26, 0.28, 0.3, 8), '#9e958c', { p: [0, 0.15, 0] });
        K.part(g, K.geo.cyl(0.2, 0.2, 0.02, 8), '#3fa0e6', { p: [0, 0.29, 0] });
        K.part(g, K.geo.box(0.04, 0.5, 0.04), '#6e4a30', { p: [-0.22, 0.5, 0] });
        K.part(g, K.geo.box(0.04, 0.5, 0.04), '#6e4a30', { p: [0.22, 0.5, 0] });
        K.part(g, K.geo.cone(0.36, 0.22, 4), '#a0512f', { p: [0, 0.86, 0], r: [0, Math.PI / 4, 0] });
      } else if (kind === 'granary') {
        K.part(g, K.geo.cyl(0.34, 0.36, 0.7, 8), '#d8b878', { p: [0, 0.35, 0] });
        K.part(g, K.geo.cone(0.44, 0.42, 8), '#b05a34', { p: [0, 0.9, 0] });
        K.part(g, K.geo.box(0.14, 0.24, 0.04), '#6e4a30', { p: [0, 0.12, 0.35] });
      } else if (kind === 'dock') {
        K.part(g, K.geo.box(0.5, 0.06, 1.6), '#9a7048', { p: [0, 0.22, 0.6] });
        for (const z of [0.1, 0.7, 1.3]) for (const x of [-0.2, 0.2]) K.part(g, K.geo.cyl(0.04, 0.04, 0.5, 4), '#6e4a30', { p: [x, 0.05, z] });
        K.part(g, K.geo.box(0.3, 0.1, 0.6), '#c49a6c', { p: [0.42, 0.06, 1.1] });
      } else if (kind === 'stake') {
        K.part(g, K.geo.cyl(0.05, 0.06, 0.6, 4), '#8a6440', { p: [0, 0.3, 0] });
        K.part(g, K.geo.cone(0.06, 0.12, 4), '#8a6440', { p: [0, 0.66, 0] });
      } else if (kind === 'healer') {
        K.part(g, K.geo.box(0.62, 0.42, 0.52), '#efe4cf', { p: [0, 0.21, 0] });
        K.part(g, K.geo.cone(0.52, 0.42, 4), '#6fbf73', { p: [0, 0.63, 0], r: [0, Math.PI / 4, 0] });
        K.part(g, K.geo.box(0.22, 0.07, 0.03), '#e05a5a', { p: [0, 0.3, 0.27] });
        K.part(g, K.geo.box(0.07, 0.22, 0.03), '#e05a5a', { p: [0, 0.3, 0.27] });
      } else if (kind === 'mill') {
        K.part(g, K.geo.cyl(0.22, 0.34, 1.15, 8), '#e8dcc4', { p: [0, 0.57, 0] });
        K.part(g, K.geo.cone(0.32, 0.36, 8), '#a0512f', { p: [0, 1.32, 0] });
        K.part(g, K.geo.box(0.14, 0.26, 0.04), '#6e4a30', { p: [0, 0.13, 0.31] });
      } else if (kind === 'blades') {
        for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; K.part(g, K.geo.box(0.1, 0.62, 0.02), '#f2ece2', { p: [Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0], r: [0, 0, -a] }); }
        K.part(g, K.geo.ico(0.07, 0), '#6e4a30', { p: [0, 0, 0.02] });
      } else if (kind === 'irrigation') {
        K.part(g, K.geo.box(1.1, 0.12, 0.22), '#8a6440', { p: [0, 0.06, 0] });
        K.part(g, K.geo.box(1.0, 0.03, 0.14), '#4fb0ff', { p: [0, 0.13, 0], noOutline: true });
        K.part(g, K.geo.cyl(0.3, 0.3, 0.08, 10), '#9a7048', { p: [0.6, 0.3, 0], r: [Math.PI / 2, 0, 0] });
      } else if (kind === 'statue') {
        K.part(g, K.geo.box(0.6, 0.36, 0.6), '#b8b0a6', { p: [0, 0.18, 0] });
        K.part(g, K.geo.cyl(0.1, 0.14, 0.7, 6), col, { p: [0, 0.71, 0] });
        K.part(g, K.geo.ico(0.16, 0), col, { p: [0, 1.18, 0] });
        K.part(g, K.geo.box(0.07, 0.5, 0.07), col, { p: [-0.2, 1.15, 0], r: [0, 0, 0.5] });
        K.part(g, K.geo.box(0.07, 0.5, 0.07), col, { p: [0.2, 1.15, 0], r: [0, 0, -0.5] });
        K.part(g, K.geo.ico(0.08, 0), col, { p: [0, 1.48, 0], glow: true });
      } else if (kind === 'banner') {
        K.part(g, K.geo.cyl(0.03, 0.035, 1.6, 5), '#5a4030', { p: [0, 0.8, 0] });
        K.part(g, K.geo.slab([[0, 0], [0.62, 0.18], [0, 0.36]], 0.03), col, { p: [0.03, 1.2, 0], r: [Math.PI / 2, 0, 0] });
        K.part(g, K.geo.cyl(0.34, 0.4, 0.08, 8), '#a59a8e', { p: [0, 0.04, 0] });
        K.part(g, K.geo.ico(0.1, 0), '#ff9a3a', { p: [0.0, 0.12, 0.0], glow: true });
      }
    });
    buildModels[key] = b;
    return b;
  }

  /* ---------- instanced things: trees, fields, flames, animals, graves ---------- */
  const fx = (f) => { f.group.traverse((o) => o.layers.set(K.LAYER_FX)); return f; };
  const MAXT = 7000, trees = [fx(K.fleet(broad, MAXT)), fx(K.fleet(conifer, MAXT))];
  const crops = K.fleet(crop, 4500), flames = K.fleet(flame, 2500);
  const AN = { rabbit: K.fleet(rabbit, 320), deer: K.fleet(deer, 160), wolf: K.fleet(wolf, 60), sheep: K.fleet(sheep, 160), rat: K.fleet(rat, 120) };
  const stones = K.fleet(stone, 1600), groves = K.fleet(bigTree, 40), pools = K.fleet(pool, 60);
  for (const f of [stones, groves, pools]) { f.show(0); root.add(f.group); }
  const graves = K.fleet(grave, 200);
  for (const f of [...trees, crops, flames, ...Object.values(AN), graves]) { f.show(0); root.add(f.group); }
  // small animals skip the edge pass, which would ink them into black specks from afar (their own hull fades in up close)
  for (const f of Object.values(AN)) fx(f);
  crops.group.traverse((o) => o.layers.set(K.LAYER_FX));

  /* ---------- the little people: stick figures, all instanced ---------- */
  const MAXP = 1000, SEG = 5;
  const stickGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 4, 1).translate(0, -0.5, 0);
  const inkMat = new THREE.MeshBasicMaterial({ color: K.PAL.ink });
  const sticks = new THREE.InstancedMesh(stickGeo, inkMat, MAXP * SEG); sticks.frustumCulled = false; sticks.count = 0;
  const headMat = K.toon({ vertexColors: false, color: '#ffffff' });
  const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.125, 1), headMat, MAXP); heads.frustumCulled = false; heads.count = 0;
  const carryMat = K.toon({ vertexColors: false, color: '#ffffff' });
  const carries = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.13, 0.13), carryMat, MAXP); carries.frustumCulled = false; carries.count = 0;
  const haloMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const halos = new THREE.InstancedMesh(new THREE.TorusGeometry(0.14, 0.03, 4, 14).rotateX(Math.PI / 2), haloMat, 200); halos.frustumCulled = false; halos.count = 0;
  // a little red or amber diamond floats over your own believers who are sick or hungry, bigger the further you are
  const markMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true });
  const marks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.15, 0).scale(1, 1.5, 1), markMat, 300); marks.frustumCulled = false; marks.count = 0; marks.renderOrder = 30;
  for (const m of [heads, carries, halos, sticks, marks]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); }
  halos.layers.set(K.LAYER_FX); marks.layers.set(K.LAYER_FX); marks.setColorAt(0, C('#fff'));
  const MARK_SICK = C('#ff3d55'), MARK_HUNGRY = C('#ffa41c');
  heads.setColorAt(0, C('#fff')); carries.setColorAt(0, C('#fff')); halos.setColorAt(0, C('#fff'));
  const CARRY = { food: C('#f2c94c'), wood: C('#8a5a32'), water: C('#4fb0ff') }, SICK = C('#9bc45a'), hc = new THREE.Color();
  const rootM = new THREE.Matrix4(), segM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  let nStick = 0;
  function seg(px, py, pz, ax, az, len) {
    tmpE.set(ax, 0, az); tmpQ.setFromEuler(tmpE); tmpP.set(px, py, pz); tmpS.set(1, len, 1);
    segM.compose(tmpP, tmpQ, tmpS); m4.multiplyMatrices(rootM, segM); sticks.setMatrixAt(nStick++, m4);
  }
  // one person's pose, from what they are doing
  function pose(p, x, y, z, t, n) {
    const ph = t * 0.62 + p.id * 1.7;
    let bob = 0, lean = 0, lie = 0, side = 0, yaw = p.yaw;
    let lL = 0, lR = 0, aL = 0.12, aR = -0.12, fL = 0, fR = 0, hip = 0.33, kneel = false;
    switch (p.anim) {
      case 'walk': { const s = Math.sin(ph * 9); lL = s * 0.55; lR = -s * 0.55; fL = -s * 0.5; fR = s * 0.5; bob = Math.abs(s) * 0.035; break; }
      case 'run': { const s = Math.sin(ph * 14); lL = s * 0.85; lR = -s * 0.85; fL = -s * 0.8; fR = s * 0.8; bob = Math.abs(s) * 0.06; lean = 0.25; break; }
      case 'work': { const s = Math.sin(ph * 6); fL = fR = -1.1 + s * 0.8; lean = 0.32 + s * 0.08; aL = 0.15; aR = -0.15; break; }
      case 'dance': { const s = Math.sin(ph * 7); aL = 2.5 + s * 0.35; aR = -2.5 + s * 0.35; bob = Math.abs(s) * 0.13; lL = s * 0.3; lR = -s * 0.3; yaw += Math.sin(ph * 1.3) * 1.2; break; }
      case 'pray': { kneel = true; fL = fR = -2.6 + Math.sin(ph * 2) * 0.12; aL = 0.3; aR = -0.3; break; }
      case 'preach': { fR = -2.8 + Math.sin(ph * 3) * 0.2; fL = -0.6 + Math.sin(ph * 2.3) * 0.4; aL = 0.35; bob = Math.abs(Math.sin(ph * 3)) * 0.03; break; }
      case 'lie': { lie = 1; aL = 0.4; aR = -0.4; break; }
      case 'fall': { side = 1.35; aL = 1.2; aR = -1.2; break; }
      default: { const s = Math.sin(ph * 1.4); aL = 0.15 + s * 0.04; aR = -0.15 - s * 0.04; break; }
    }
    tmpE.set(0, yaw, 0); q.setFromEuler(tmpE);
    pv.set(x, y + bob + (lie ? 0.07 : 0), z); sv.set(1, 1, 1);
    rootM.compose(pv, q, sv);
    if (lie) { m5.makeRotationX(-Math.PI / 2); rootM.multiply(m5); }
    if (side) { m5.makeRotationZ(side); rootM.multiply(m5); }
    if (lean) { m5.makeRotationX(lean); rootM.multiply(m5); }
    const legY = kneel ? 0.18 : hip;
    // legs (kneeling: thighs forward), body, arms
    if (kneel) { seg(-0.06, legY, 0, -1.5, 0, 0.2); seg(0.06, legY, 0, -1.5, 0, 0.2); }
    else { seg(-0.055, hip, 0, lL, 0.04, 0.33); seg(0.055, hip, 0, lR, -0.04, 0.33); }
    const neck = legY + 0.34;
    tmpE.set(0, 0, 0); tmpQ.setFromEuler(tmpE); tmpP.set(0, neck, 0); tmpS.set(1, 0.34, 1); segM.compose(tmpP, tmpQ, tmpS); m4.multiplyMatrices(rootM, segM); sticks.setMatrixAt(nStick++, m4);
    seg(-0.035, neck - 0.03, 0, fL, aL, 0.28); seg(0.035, neck - 0.03, 0, fR, aR, 0.28);
    // head
    pv.set(0, neck + 0.13, 0); q.identity(); sv.set(1, 1, 1); segM.compose(pv, q, sv); m4.multiplyMatrices(rootM, segM); heads.setMatrixAt(n, m4);
    hc.copy(GODC[p.god] || NEUTRAL); if (p.sick > 0) hc.lerp(SICK, 0.65); heads.setColorAt(n, hc);
    return neck;
  }

  /* ---------- effects ---------- */
  // praise motes and other small glowing specks
  const MAXM = 700, moteMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false });
  const motesM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11, 0), moteMat, MAXM); motesM.frustumCulled = false; motesM.count = 0; motesM.layers.set(K.LAYER_FX); motesM.setColorAt(0, C('#fff'));
  motesM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(motesM);
  const motes = [];
  function mote(x, y, z, c, o = {}) { if (motes.length >= MAXM) motes.shift(); motes.push({ x, y, z, c: c.clone ? c : C(c), t: 0, life: o.life || 2.4, rise: o.rise || 3.2, s: o.s || 1, vx: o.vx || (Math.random() - 0.5) * 0.4, vz: o.vz || (Math.random() - 0.5) * 0.4, ph: Math.random() * 6 }); }
  // dust puffs, smoke and the like: soft grey balls that grow and fade
  const MAXD = 400, dustMat = K.toon({ vertexColors: false, color: '#ffffff', transparent: true, opacity: 0.85 });
  const dustM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0), dustMat, MAXD); dustM.frustumCulled = false; dustM.count = 0; dustM.layers.set(K.LAYER_FX); dustM.setColorAt(0, C('#fff'));
  dustM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(dustM);
  const dust = [];
  function puff(x, y, z, c, o = {}) { if (dust.length >= MAXD) dust.shift(); dust.push({ x, y, z, c: C(c), t: 0, life: o.life || 1.6, grow: o.grow || 2.2, rise: o.rise || 0.6, vx: o.vx || 0, vz: o.vz || 0 }); }
  // rain streaks and locust specks, placed fresh each frame
  const MAXR = 900, rainM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.55, 0.03), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.7, depthWrite: false }), MAXR);
  rainM.frustumCulled = false; rainM.count = 0; rainM.layers.set(K.LAYER_FX); root.add(rainM);
  const snowM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }), 700);
  snowM.frustumCulled = false; snowM.count = 0; snowM.layers.set(K.LAYER_FX); root.add(snowM);
  const bugM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.04, 0.09), new THREE.MeshBasicMaterial({ color: '#2b2a18' }), 600);
  bugM.frustumCulled = false; bugM.count = 0; root.add(bugM);
  // clouds over rain and storms
  const cloudMat = K.toon({ vertexColors: false, color: '#ffffff', transparent: true, opacity: 0.62, depthWrite: false }), stormMat = K.toon({ vertexColors: false, color: '#5c6170', transparent: true, opacity: 0.72, depthWrite: false });
  const snowCloudMat = K.toon({ vertexColors: false, color: '#c9d3df', transparent: true, opacity: 0.7, depthWrite: false });
  const gatherMat = K.toon({ vertexColors: false, color: '#2b2234', transparent: true, opacity: 0.82, depthWrite: false });
  const gathers = new Map();
  function syncGathers(t, dt) {
    const seen = new Set();
    for (const P of W.pending) {
      seen.add(P.id);
      let g = gathers.get(P.id);
      if (!g) {
        g = new THREE.Group(); g.userData.mat = gatherMat.clone();
        const r = Math.max(2.5, Math.min(9, P.r));
        for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.28 + Math.random() * 0.4, d = (0.35 + Math.random() * 0.6) * r, m = new THREE.Mesh(cloudGeo, g.userData.mat); m.position.set(Math.cos(a) * d, Math.random() * 0.8, Math.sin(a) * d); m.scale.set(1 + Math.random() * 0.8, 0.5 + Math.random() * 0.4, 1 + Math.random() * 0.8); m.userData.keepGeo = true; m.layers.set(K.LAYER_FX); m.renderOrder = 13; g.add(m); }
        g.userData.r = r; g.position.set(P.x, heightAt(P.x, P.z) + 7, P.z); root.add(g); gathers.set(P.id, g);
      }
      const k = Math.min(1, (W.t - P.born) / SIM.GATHER);
      g.scale.setScalar(0.35 + 0.65 * k); g.rotation.y += dt * (0.4 + k * 1.6);
      g.position.y = heightAt(P.x, P.z) + 7 - k * 2;
      if (Math.random() < dt * (3 + k * 10)) { const a = Math.random() * 6.28, d = Math.random() * g.userData.r * 0.8, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; puff(x, g.position.y - 0.5, z, '#3a2f44', { life: 1.2, grow: 1.2, rise: -2.5 }); }
      if (Math.random() < dt * 1.2) ringPulse(P.x, P.z, g.userData.r, SIM.GODS[P.g].color, 1, 0.22);
    }
    for (const [id, g] of gathers) if (!seen.has(id)) { g.scale.multiplyScalar(0.86); if (g.scale.x < 0.05) { root.remove(g); gathers.delete(id); } }
  }
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const clouds = new Map();
  // short-lived meshes: expanding rings, lightning, omens
  const temps = [];
  function temp(obj, life, tick) { root.add(obj); temps.push({ obj, t: 0, life, tick }); }
  function ringPulse(x, z, r, color, life = 1.1, w = 0.35) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const g = V.ribbon(V.ring(0, 0, 1, () => 0, w, 0), { closed: true });
    const m = new THREE.Mesh(g, mat); m.layers.set(K.LAYER_FX); m.renderOrder = 30;
    const y = heightAt(x, z) + 0.25;
    m.position.set(x, y, z);
    temp(m, life, (k) => { const s = r * (0.35 + 0.65 * Math.min(1, k * 1.6)); m.scale.set(s, 1, s); mat.opacity = 0.95 * (1 - k); });
  }
  function bolt(x, z) {
    const y0 = heightAt(x, z), pts = [];
    let px = x, pz = z;
    for (let k = 0; k <= 8; k++) { pts.push(new THREE.Vector3(px, y0 + 18 - k * 2.25, pz)); px = x + (Math.random() - 0.5) * 1.6 * (1 - k / 8); pz = z + (Math.random() - 0.5) * 1.6 * (1 - k / 8); }
    pts[pts.length - 1].set(x, y0, z);
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#fffbe0', transparent: true, opacity: 1 });
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], len = a.distanceTo(b), mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 4), mat);
      mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      mesh.layers.set(K.LAYER_FX); g.add(mesh);
    }
    temp(g, 0.45, (k) => { mat.opacity = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7; });
    flash = 0.35;
    for (let k = 0; k < 6; k++) puff(x + (Math.random() - 0.5), y0 + 0.2, z + (Math.random() - 0.5), '#ffcf7a', { life: 0.7, grow: 1.6 });
  }
  function omenSign(x, z, color) {
    const g = new THREE.Group(), y = heightAt(x, z) + 15, mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.16, 6, 48).rotateX(Math.PI / 2), mat), ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.1, 6, 40).rotateX(Math.PI / 2), mat);
    const star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, r = k % 2 ? 0.8 : 1.9; k ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const starM = new THREE.Mesh(new THREE.ShapeGeometry(star).rotateX(-Math.PI / 2), mat);
    g.add(ringM, ring2, starM); g.position.set(x, y, z); g.traverse((o) => o.layers.set(K.LAYER_FX));
    temp(g, 9, (k, dt) => { mat.opacity = Math.min(1, k * 6, (1 - k) * 4) * 0.9; g.rotation.y += dt * 0.6; ring2.rotation.y -= dt * 1.4; g.position.y = y + Math.sin(k * 8) * 0.3; });
  }
  // a rainbow: bands of colour arching over the land, facing the camera
  function rainbow(x, z, r) {
    const g = new THREE.Group(), cols = ['#ff5d5d', '#ffa64d', '#ffe066', '#7ddc6a', '#5fb4ff', '#9a7bff'], mats = [];
    cols.forEach((c, k) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }); mats.push(m); const mesh = new THREE.Mesh(new THREE.TorusGeometry(r * 0.85 - k * 0.32, 0.17, 4, 40, Math.PI), m); mesh.layers.set(K.LAYER_FX); mesh.renderOrder = 14; g.add(mesh); });
    g.position.set(x, heightAt(x, z) - 0.5, z);
    g.rotation.y = Math.atan2(S.camera.position.x - x, S.camera.position.z - z);
    temp(g, 7, (k) => { for (const m of mats) m.opacity = Math.min(1, k * 5, (1 - k) * 3) * 0.75; });
  }
  // a falling star: a bright streak down out of the sky, then a flash where it lands
  function starFall(x, z) {
    const y0 = heightAt(x, z), from = new THREE.Vector3(x + 26, y0 + 40, z - 14), to = new THREE.Vector3(x, y0, z);
    const mat = new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 1 }), head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mat);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.34, 7, 5), mat);
    const g = new THREE.Group(); g.add(head, tail); g.traverse((o) => o.layers.set(K.LAYER_FX));
    tail.quaternion.setFromUnitVectors(up, from.clone().sub(to).normalize());
    let landed = false;
    temp(g, 1.3, (k) => {
      const kk = Math.min(1, k / 0.55); head.position.lerpVectors(from, to, kk); tail.position.copy(head.position).add(from.clone().sub(to).normalize().multiplyScalar(3.5));
      if (kk >= 1 && !landed) { landed = true; flash = 0.4; for (let i = 0; i < 18; i++) mote(x, y0 + 0.4, z, '#fff3b0', { life: 1.6, rise: 3, vx: (Math.random() - 0.5) * 5, vz: (Math.random() - 0.5) * 5 }); }
      mat.opacity = kk >= 1 ? Math.max(0, 1 - (k - 0.55) * 3) : 1;
    });
  }
  let flash = 0, shake = 0, shakeOff = new THREE.Vector3();

  /* ---------- villages: houses, buildings, banners ---------- */
  const vGroups = new Map();
  function villageSig(v) {
    if (!v.alive) return 'dead';
    const roofs = v.houses.map((h) => { const c = SIM.GODS.map(() => 0); for (const p of h.people) if (!p.dead) c[p.god]++; let b = -1, bv = 0; c.forEach((k, g) => { if (k > bv) { bv = k; b = g; } }); return h.cell + ':' + b; });
    const b = v.builds, t = Object.keys(b.temple).map((g) => g + '@' + b.temple[g].cell).join(',');
    const extra = ['healer', 'mill', 'irrigation'].map((k) => (b[k] ? b[k].cell : 0)).join(',') + ':' + (b.statue ? Object.keys(b.statue).map((g) => g + '@' + b.statue[g].cell).join(',') : '');
    return [v.level, SIM.majority(W, v), roofs.join(','), t, b.well ? 1 : 0, b.granary ? b.granary.cell : 0, b.dock ? b.dock.cell : 0, b.palisade ? 1 : 0, extra].join('|');
  }
  function place(model, x, z, rot, s = 1) { const g = K.meshes(model); g.position.set(x, heightAt(x, z) - 0.04, z); g.rotation.y = rot; g.scale.setScalar(s); g.traverse((o) => { o.userData.keepGeo = true; }); return g; }
  function buildVillage(v) {
    const g = new THREE.Group();
    if (!v.alive) return g;
    const maj = SIM.majority(W, v);
    for (const h of v.houses) {
      const c = SIM.GODS.map(() => 0); for (const p of h.people) if (!p.dead) c[p.god]++;
      let b = -1, bv = 0; c.forEach((k, gi) => { if (k > bv) { bv = k; b = gi; } });
      g.add(place(houseModel(b), h.x, h.z, Math.atan2(v.x - h.x, v.z - h.z), 1.4));
    }
    g.add(place(buildModel('banner', maj), v.x, v.z, 0.6, 1.1 + v.level * 0.3));
    const b = v.builds;
    for (const gi of Object.keys(b.temple)) { const cl = b.temple[gi].cell; g.add(place(buildModel('temple', +gi), W.CX[cl], W.CZ[cl], Math.atan2(v.x - W.CX[cl], v.z - W.CZ[cl]), 1.35)); }
    if (b.well) g.add(place(buildModel('well', -1), v.x + 1.3, v.z + 0.9, 0, 1.3));
    if (b.granary) { const cl = b.granary.cell; g.add(place(buildModel('granary', -1), W.CX[cl], W.CZ[cl], 0, 1.35)); }
    if (b.dock) { const cl = b.dock.cell; let wx = 0, wz = 0; for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const j = cl + dz * W.N + dx; if (j >= 0 && j < W.n && (W.L.sea[j] || W.L.lake[j] >= 0)) { wx += dx; wz += dz; } } g.add(place(buildModel('dock', -1), W.CX[cl], W.CZ[cl], Math.atan2(wx, wz))); }
    const at = (k) => [W.CX[b[k].cell], W.CZ[b[k].cell], Math.atan2(v.x - W.CX[b[k].cell], v.z - W.CZ[b[k].cell])];
    if (b.healer) { const [x, z, r] = at('healer'); g.add(place(buildModel('healer', -1), x, z, r, 1.35)); }
    if (b.irrigation) { const [x, z, r] = at('irrigation'); g.add(place(buildModel('irrigation', -1), x, z, r, 1.3)); }
    if (b.mill) {
      const [x, z, r] = at('mill'); g.add(place(buildModel('mill', -1), x, z, r, 1.4));
      // the sails turn in the wind
      const hub = new THREE.Group(); hub.position.set(x, heightAt(x, z) - 0.04, z); hub.rotation.y = r; hub.scale.setScalar(1.4);
      const bl = K.meshes(buildModel('blades', -1)); bl.position.set(0, 1.1, 0.33); bl.traverse((o) => { o.userData.keepGeo = true; }); hub.add(bl); g.add(hub);
      g.userData.spin = (g.userData.spin || []).concat([bl]);
    }
    if (b.statue) for (const gi of Object.keys(b.statue)) { const cl = b.statue[gi].cell; g.add(place(buildModel('statue', +gi), W.CX[cl], W.CZ[cl], Math.atan2(v.x - W.CX[cl], v.z - W.CZ[cl]) + Math.PI, 1.3)); }
    if (b.palisade) {
      let r = 3.5; for (const h of v.houses) r = Math.max(r, Math.hypot(h.x - v.x, h.z - v.z) + 1.4);
      const n = Math.round((Math.PI * 2 * r) / 0.55);
      for (let k = 0; k < n; k++) { if (k % 9 === 0) continue; const a = (k / n) * Math.PI * 2, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; if (!SIM.walkable(W, SIM.cellAt(W, x, z))) continue; g.add(place(buildModel('stake', -1), x, z, a)); }
    }
    return g;
  }
  function syncVillages(force) {
    for (const v of W.villages) {
      let rec = vGroups.get(v.id);
      if (!rec) { rec = { sig: '', g: null }; vGroups.set(v.id, rec); }
      const sig = villageSig(v);
      if (!force && sig === rec.sig) continue;
      rec.sig = sig;
      if (rec.g) root.remove(rec.g);
      rec.g = buildVillage(v); root.add(rec.g);
    }
  }

  /* ---------- per-frame and throttled updates ---------- */
  let lastLines = -1, lastGround = -1, lastSeason = -1, lastTerrain = -1, lastEff = '', lastMask = null, tGround = 0, tTrees = 0, tFields = 0, tVill = 0, lastTreeVer = -1;
  const tc = new THREE.Color(), WHITE = C('#ffffff'), AUTUMN = C('#ffa95a'), FROST = C('#e9eef5'), CHAR = C('#3b2c22'), SUMMER = C('#d8f0b0');
  function syncTrees() {
    const counts = [0, 0], s = W.season;
    for (let c = 0; c < W.n; c++) {
      const w = W.wood[c]; if (w < 0.12) continue;
      const hz = hash(c, 11), k = W.L.h[c] > 0.42 || hz < 0.3 ? 1 : 0, f = trees[k], i = counts[k]; if (i >= MAXT) continue;
      const x = W.CX[c] + (hash(c, 3) - 0.5) * 0.45, z = W.CZ[c] + (hash(c, 4) - 0.5) * 0.45;
      q.setFromAxisAngle(up, hz * 6.28); pv.set(x, heightAt(x, z) - 0.05, z); sv.setScalar(0.42 + 0.5 * w);
      f.set(i, m4.compose(pv, q, sv));
      tc.copy(WHITE);
      if (W.fire[c] > 0) tc.lerp(CHAR, 0.6);
      else if (s === 3) tc.lerp(FROST, 0.55);
      else if (s === 2 && !k) tc.lerp(AUTUMN, 0.55 + hz * 0.3);
      else if (s === 1) tc.lerp(SUMMER, 0.15);
      if (dimMask && !dimMask[c]) tc.multiplyScalar(0.55);
      f.color(i, tc);
      counts[k]++;
    }
    trees.forEach((f, k) => { f.show(counts[k]); f.commit(); });
  }
  const SPROUT = C('#7cc648'), RIPE = C('#f2c440'), DRY = C('#b39a5a');
  // the wheat in every field: short and green when sown, tall and gold when ripe, gone when harvested
  function syncFields() {
    let nc = 0;
    for (const c of W.fields) {
      if (nc >= 4500) break;
      const gr = W.grow[c];
      if (gr <= 0.04 || W.season === 3) continue;
      const x = W.CX[c], z = W.CZ[c];
      q.setFromAxisAngle(up, (LAND.hash(c, 7) % 4) * (Math.PI / 2) + (hash(c, 8) - 0.5) * 0.3);
      const s = 0.12 + Math.min(1, gr) * 0.95;
      pv.set(x, heightAt(x, z) - 0.03, z); sv.set(1, s * (0.92 + hash(c, 9) * 0.16), 1);
      crops.set(nc, m4.compose(pv, q, sv));
      tc.copy(SPROUT).lerp(RIPE, gr >= 1 ? 1 : Math.max(0, gr - 0.5) * 1.6).offsetHSL(0, 0, (hash(c, 10) - 0.5) * 0.08);
      if (drought && drought[c]) tc.lerp(DRY, 0.5);
      crops.color(nc, tc); nc++;
    }
    crops.show(nc); crops.commit();
  }
  function syncFlames(t) {
    let n = 0;
    for (const c of W.burning) {
      if (n >= 2500) break;
      const x = W.CX[c] + (hash(c, 7) - 0.5) * 0.3, z = W.CZ[c] + (hash(c, 8) - 0.5) * 0.3, f = 0.75 + 0.3 * Math.sin(t * 13 + c) + 0.6 * Math.min(1, W.fire[c] / 6);
      q.setFromAxisAngle(up, t * 2 + c); pv.set(x, heightAt(x, z), z); sv.set(f, f * (1 + 0.25 * Math.sin(t * 17 + c * 3)), f);
      flames.set(n++, m4.compose(pv, q, sv));
      if (Math.random() < 0.012) puff(x, heightAt(x, z) + 1, z, '#6a6460', { life: 2.4, grow: 1.8, rise: 2.4 });
    }
    flames.show(n); flames.commit();
  }
  function syncAnimals(t, a) {
    const n = { rabbit: 0, deer: 0, wolf: 0, sheep: 0, rat: 0 };
    for (const an of W.animals) {
      const f = AN[an.k], i = n[an.k]; if (i >= f.count) continue;
      const x = an.px + (an.x - an.px) * a, z = an.pz + (an.z - an.pz) * a, moving = Math.abs(an.x - an.px) + Math.abs(an.z - an.pz) > 1e-4;
      const hop = moving ? (an.k === 'rabbit' || an.k === 'rat' ? Math.abs(Math.sin(t * 5.5 + an.id)) * 0.16 : Math.abs(Math.sin(t * 5 + an.id)) * 0.04) : 0;
      q.setFromAxisAngle(up, an.yaw); pv.set(x, heightAt(x, z) + hop, z); sv.setScalar(an.k === 'deer' ? 0.8 : an.k === 'wolf' ? 0.9 : an.k === 'sheep' ? 1.1 : 0.95);
      f.set(i, m4.compose(pv, q, sv)); n[an.k]++;
    }
    for (const k in AN) { AN[k].show(n[k]); AN[k].commit(); }
  }
  const graveList = [];
  function syncGraves(dt) {
    let n = 0;
    for (const g of graveList) { g.t += dt; }
    while (graveList.length && graveList[0].t > 50) graveList.shift();
    for (const g of graveList) { const sink = Math.max(0, g.t - 44) * 0.05; q.setFromAxisAngle(up, g.r); pv.set(g.x, heightAt(g.x, g.z) - sink, g.z); sv.setScalar(1.2); graves.set(n++, m4.compose(pv, q, sv)); if (n >= 200) break; }
    graves.show(n); graves.commit();
  }
  // the edge pass outlines the little people only up close; from further off they would blot into black specks
  let peopleInked = null;
  function inkPeople() {
    const d = S.camera.position.distanceTo(S.controls.target), on = peopleInked ? d < 24 : d < 20;
    if (on === peopleInked) return;
    peopleInked = on;
    for (const m of [heads, sticks, carries]) m.layers.set(on ? 0 : K.LAYER_FX);
  }
  function syncPeople(t, a) {
    inkPeople();
    nStick = 0; let n = 0, nc = 0, nh = 0, nm = 0;
    const camD = S.camera.position.distanceTo(S.controls.target), ms = Math.min(4, Math.max(1, camD / 28));
    for (const p of W.people) {
      if (p.dead || n >= MAXP) continue;
      const x = p.px + (p.x - p.px) * a, z = p.pz + (p.z - p.pz) * a, y = heightAt(x, z);
      const neck = pose(p, x, y, z, t, n);
      if (p.carry && p.anim !== 'lie') { pv.set(0, neck - 0.14, 0.17); q.identity(); sv.set(1, 1, 1); segM.compose(pv, q, sv); m4.multiplyMatrices(rootM, segM); carries.setMatrixAt(nc, m4); carries.setColorAt(nc, CARRY[p.carry] || WHITE); nc++; }
      if (p.god === 0 && nm < 300 && (p.sick > 0 || (!p.need[0] && p.hunger > 0.75))) {
        pv.set(x, y + 1.05 + 0.25 * ms + Math.sin(t * 3 + p.id) * 0.06 * ms, z); q.setFromAxisAngle(up, t * 2 + p.id); sv.setScalar(ms);
        marks.setMatrixAt(nm, m4.compose(pv, q, sv)); marks.setColorAt(nm, p.sick > 0 ? MARK_SICK : MARK_HUNGRY); nm++;
      }
      if (p.prophet && nh < 200) { pv.set(0, neck + 0.33 + Math.sin(t * 3 + p.id) * 0.03, 0); q.identity(); sv.set(1, 1, 1); segM.compose(pv, q, sv); m4.multiplyMatrices(rootM, segM); halos.setMatrixAt(nh, m4); halos.setColorAt(nh, GODC[p.god]); nh++; }
      n++;
    }
    heads.count = n; sticks.count = nStick; carries.count = nc; halos.count = nh; marks.count = nm;
    for (const m of [heads, sticks, carries, halos, marks]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  function syncMotes(dt) {
    let n = 0;
    for (let k = motes.length - 1; k >= 0; k--) { const m = motes[k]; m.t += dt; if (m.t >= m.life) motes.splice(k, 1); }
    for (const m of motes) {
      const k = m.t / m.life, s = m.s * (k < 0.15 ? k / 0.15 : 1 - Math.max(0, k - 0.6) / 0.4);
      pv.set(m.x + m.vx * m.t + Math.sin(m.t * 3 + m.ph) * 0.15, m.y + m.rise * k, m.z + m.vz * m.t); q.setFromAxisAngle(up, m.t * 4); sv.setScalar(Math.max(0.01, s));
      motesM.setMatrixAt(n, m4.compose(pv, q, sv)); motesM.setColorAt(n, m.c); n++;
    }
    motesM.count = n; motesM.instanceMatrix.needsUpdate = true; if (motesM.instanceColor) motesM.instanceColor.needsUpdate = true;
    n = 0;
    for (let k = dust.length - 1; k >= 0; k--) { const d = dust[k]; d.t += dt; if (d.t >= d.life) dust.splice(k, 1); }
    for (const d of dust) {
      const k = d.t / d.life; pv.set(d.x + d.vx * d.t, d.y + d.rise * k, d.z + d.vz * d.t); q.identity(); sv.setScalar(0.3 + d.grow * Math.sqrt(k) * (1 - k * 0.4));
      dustM.setMatrixAt(n, m4.compose(pv, q, sv)); tc.copy(d.c).lerp(WHITE, k * 0.4); dustM.setColorAt(n, tc); n++;
    }
    dustM.count = n; dustM.instanceMatrix.needsUpdate = true; if (dustM.instanceColor) dustM.instanceColor.needsUpdate = true;
  }
  function syncWeather(t, dt) {
    // clouds follow the rain and storm effects; rain falls under them; locusts swarm
    const seen = new Set();
    let nr = 0, nb = 0, ns = 0;
    const inR = (ef) => { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * ef.r; return [ef.x + Math.cos(a) * d, ef.z + Math.sin(a) * d]; };
    for (const ef of W.effects) {
      // gentler weather: warm light, wind, herbs, fish, flood water
      if (ef.kind === 'sun' && Math.random() < dt * 7) { const [x, z] = inR(ef); mote(x, heightAt(x, z) + 0.2, z, '#ffe27a', { life: 2.6, rise: 2.2, s: 0.8 }); }
      else if (ef.kind === 'herbs' && Math.random() < dt * 5) { const [x, z] = inR(ef); mote(x, heightAt(x, z) + 0.1, z, '#9fe07a', { life: 2.2, rise: 1.4, s: 0.7 }); }
      else if (ef.kind === 'gale' && Math.random() < dt * 14) { const [x, z] = inR(ef), wa = (ef.x * 7 + ef.z * 3) % 6.28; puff(x, heightAt(x, z) + 0.4 + Math.random(), z, '#d9cdb5', { life: 1.4, grow: 1.4, rise: 0.4, vx: Math.cos(wa) * 6, vz: Math.sin(wa) * 6 }); }
      else if (ef.kind === 'shoal' && Math.random() < dt * 6) { const [x, z] = inR(ef), c = SIM.cellAt(W, x, z); if (W.L.sea[c] || W.L.lake[c] >= 0) { puff(x, 0.1, z, '#eaf6ff', { life: 0.8, grow: 0.8, rise: 0.4 }); mote(x, 0.2, z, '#c9d6e3', { life: 0.9, rise: 1.2, s: 0.7 }); } }
      else if (ef.kind === 'flood' && Math.random() < dt * 10) { const [x, z] = inR(ef); if (flooded && flooded[SIM.cellAt(W, x, z)]) puff(x, heightAt(x, z) + 0.1, z, '#cfe8ff', { life: 1, grow: 1, rise: 0.3 }); }
      if (ef.kind === 'blizzard') {
        seen.add(ef);
        let cg = clouds.get(ef);
        if (!cg) {
          cg = new THREE.Group(); const mat = snowCloudMat.clone(); cg.userData.mat = mat; cg.userData.base = mat.opacity;
          for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * ef.r * 0.85, m = new THREE.Mesh(cloudGeo, mat); m.position.set(Math.cos(a) * d, Math.random() * 0.6, Math.sin(a) * d); m.scale.set(1 + Math.random() * 0.9, 0.45 + Math.random() * 0.35, 1 + Math.random() * 0.9); m.userData.keepGeo = true; m.layers.set(K.LAYER_FX); m.renderOrder = 12; cg.add(m); }
          cg.position.set(ef.x, heightAt(ef.x, ef.z) + 9, ef.z); root.add(cg); clouds.set(ef, cg);
        }
        cg.scale.setScalar(Math.min(1, ef.t / 2, (ef.age = (ef.age || 0) + dt) * 1.5 + 0.1));
        const above = S.camera.position.y - cg.position.y, near = Math.hypot(S.camera.position.x - cg.position.x, S.camera.position.z - cg.position.z);
        cg.userData.mat.opacity = cg.userData.base * Math.max(0.12, Math.min(1, (above - 2) / 10, (near - ef.r * 0.6) / 8 + (above > 12 ? 1 : 0)));
        const y0 = cg.position.y;
        for (let k = 0; k < 260 && ns < 700; k++) {
          const a = hash(k, 51) * 6.28, d = Math.sqrt(hash(k, 52)) * ef.r * 0.9, x0 = ef.x + Math.cos(a) * d, z0 = ef.z + Math.sin(a) * d, gy = heightAt(x0, z0);
          const fall = ((t * 2.2 + hash(k, 53) * 40) % (y0 - gy)), y = y0 - fall, x = x0 + Math.sin(t * 1.3 + k) * 0.5;
          pv.set(x, y, z0); q.setFromAxisAngle(up, t + k); sv.set(1, 1, 1); snowM.setMatrixAt(ns++, m4.compose(pv, q, sv));
        }
        continue;
      }
      if (ef.kind === 'rain' || ef.kind === 'storm') {
        seen.add(ef);
        let cg = clouds.get(ef);
        if (!cg) {
          cg = new THREE.Group(); const mat = (ef.kind === 'storm' ? stormMat : cloudMat).clone(); cg.userData.mat = mat; cg.userData.base = mat.opacity;
          for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * ef.r * 0.85, m = new THREE.Mesh(cloudGeo, mat); m.position.set(Math.cos(a) * d, Math.random() * 0.6, Math.sin(a) * d); m.scale.set(1 + Math.random() * 0.9, 0.45 + Math.random() * 0.35, 1 + Math.random() * 0.9); m.userData.keepGeo = true; m.layers.set(K.LAYER_FX); m.renderOrder = 12; cg.add(m); }
          cg.position.set(ef.x, heightAt(ef.x, ef.z) + 9, ef.z); root.add(cg); clouds.set(ef, cg);
        }
        cg.scale.setScalar(Math.min(1, ef.t / 2, (ef.age = (ef.age || 0) + dt) * 1.5 + 0.1));
        // thin the cloud out when the camera comes down close to it, so it never hides the village
        const above = S.camera.position.y - cg.position.y, near = Math.hypot(S.camera.position.x - cg.position.x, S.camera.position.z - cg.position.z);
        cg.userData.mat.opacity = cg.userData.base * Math.max(0.12, Math.min(1, (above - 2) / 10, (near - ef.r * 0.6) / 8 + (above > 12 ? 1 : 0)));
        const y0 = cg.position.y, per = Math.min(220, Math.round(ef.r * 26));
        for (let k = 0; k < per && nr < MAXR; k++) {
          const a = hash(k, 31) * 6.28, d = Math.sqrt(hash(k, 32)) * ef.r * 0.85, x = ef.x + Math.cos(a) * d, z = ef.z + Math.sin(a) * d, gy = heightAt(x, z);
          const fall = ((t * 16 + hash(k, 33) * 40) % (y0 - gy)), y = y0 - fall;
          pv.set(x, y, z); q.identity(); sv.set(1, 1, 1); rainM.setMatrixAt(nr++, m4.compose(pv, q, sv));
        }
      } else if (ef.kind === 'locusts') {
        for (let k = 0; k < 140 && nb < 600; k++) {
          const a = t * (1.5 + hash(k, 41)) + hash(k, 42) * 6.28, r = 0.5 + hash(k, 43) * 2.8, x = ef.x + Math.cos(a) * r, z = ef.z + Math.sin(a * 1.3) * r;
          pv.set(x, heightAt(x, z) + 0.6 + hash(k, 44) * 1.6 + Math.sin(t * 7 + k) * 0.2, z); q.setFromAxisAngle(up, a); sv.set(1, 1, 1); bugM.setMatrixAt(nb++, m4.compose(pv, q, sv));
        }
      }
    }
    for (const [ef, cg] of clouds) if (!seen.has(ef)) { cg.scale.multiplyScalar(0.94); if (cg.scale.x < 0.05) { root.remove(cg); clouds.delete(ef); } }
    rainM.count = nr; rainM.instanceMatrix.needsUpdate = true; bugM.count = nb; bugM.instanceMatrix.needsUpdate = true; snowM.count = ns; snowM.instanceMatrix.needsUpdate = true;
  }
  // rifts and carved channels, drawn as lines on the ground
  function syncLines() {
    const rifts = [], chans = [];
    let ns = 0;
    const roads = [];
    for (const l of W.lines) {
      if (l.kind === 'road') { const [a, b] = l.pts, n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)), pts = []; for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; pts.push(x, heightAt(x, z) + 0.05, z, 0.62); } roads.push(pts); continue; }
      if (l.kind === 'wall') {
        const [a, b] = l.pts, len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(2, Math.ceil(len / 0.42)), ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
        for (let i = 0; i <= k && ns < 1600; i++) { const x = a[0] + ((b[0] - a[0]) * i) / k, z = a[1] + ((b[1] - a[1]) * i) / k; q.setFromAxisAngle(up, ang + Math.PI / 2 + (hash(i, ns) - 0.5) * 0.2); pv.set(x, heightAt(x, z) - 0.05, z); sv.setScalar(0.9 + hash(ns, 5) * 0.25); stones.set(ns++, m4.compose(pv, q, sv)); }
        continue;
      }
      const pts = [];
      for (const [x, z] of l.pts) pts.push(x, heightAt(x, z) + 0.06, z, l.kind === 'rift' ? 1.05 : 0.5);
      (l.kind === 'rift' ? rifts : chans).push(pts);
    }
    stones.show(ns); stones.commit();
    let ng = 0, np = 0;
    for (const w of W.wonders) if (w.kind === 'grove' && ng < 40) { q.setFromAxisAngle(up, hash(ng, 9) * 6.28); pv.set(w.x, heightAt(w.x, w.z) - 0.1, w.z); sv.setScalar(1); groves.set(ng++, m4.compose(pv, q, sv)); }
    for (const sp of W.springs) if (np < 60) { q.identity(); pv.set(sp.x, heightAt(sp.x, sp.z) - 0.02, sp.z); sv.setScalar(1); pools.set(np++, m4.compose(pv, q, sv)); }
    groves.show(ng); groves.commit(); pools.show(np); pools.commit();
    const g = new THREE.Group(), a = V.ribbons(rifts), b = V.ribbons(chans), rd = V.ribbons(roads);
    if (rd) { const m = new THREE.Mesh(rd, V.basic('#cfb48c', { polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); m.layers.set(K.LAYER_FX); m.renderOrder = 7; g.add(m); }
    if (a) { const m = new THREE.Mesh(a, V.basic('#0d0907', { polygonOffsetFactor: -5, polygonOffsetUnits: -10 })); m.layers.set(K.LAYER_FX); m.renderOrder = 8; g.add(m); }
    if (b) { const m = new THREE.Mesh(b, V.basic('#5a4a3a', { transparent: true, opacity: 0.5, polygonOffsetFactor: -5, polygonOffsetUnits: -10 })); m.layers.set(K.LAYER_FX); m.renderOrder = 8; g.add(m); }
    V.swap(root, 'lines', g);
  }

  /* ---------- reacting to what happened ---------- */
  function onEvents(list) {
    for (const ev of list) {
      switch (ev.type) {
        case 'mote': mote(ev.x, heightAt(ev.x, ev.z) + 0.9, ev.z, GODC[ev.g], { life: 2.2, rise: 2.6 }); break;
        case 'death': graveList.push({ x: ev.x, z: ev.z, t: 0, r: Math.random() * 6.28 }); for (let k = 0; k < 4; k++) mote(ev.x, heightAt(ev.x, ev.z) + 0.5, ev.z, '#ffffff', { life: 1.6, rise: 2, s: 0.6 }); break;
        case 'birth': for (let k = 0; k < 3; k++) mote(ev.x, heightAt(ev.x, ev.z) + 0.8, ev.z, '#ffb3c8', { life: 1.4, rise: 1.4, s: 0.7 }); break;
        case 'convert': { const y = heightAt(ev.x, ev.z) + 1; for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28; mote(ev.x, y, ev.z, GODC[ev.to], { life: 1.2, rise: 0.8, vx: Math.cos(a) * 1.3, vz: Math.sin(a) * 1.3, s: 0.8 }); } break; }
        case 'quake': {
          shake = Math.max(shake, 0.25 + 0.25 * ev.s);
          for (let k = 0; k < 26 * Math.min(1.5, ev.s + 0.4); k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * ev.r, x = ev.x + Math.cos(a) * d, z = ev.z + Math.sin(a) * d; puff(x, heightAt(x, z) + 0.2, z, '#c8b48f', { life: 1.4 + Math.random(), grow: 1.6 + Math.random() * 1.4, rise: 0.5 }); }
          break;
        }
        case 'bolt': bolt(ev.x, ev.z); break;
        case 'omen': omenSign(ev.x, ev.z, SIM.GODS[ev.g].color); break;
        case 'volcano': for (let k = 0; k < 40; k++) puff(ev.x + (Math.random() - 0.5) * 2, heightAt(ev.x, ev.z) + 1 + Math.random() * 2, ev.z + (Math.random() - 0.5) * 2, k % 3 ? '#57514c' : '#ff8a3a', { life: 3 + Math.random() * 2, grow: 3, rise: 6 + Math.random() * 4 }); break;
        case 'cast': {
          const col = SIM.GODS[ev.g].color;
          if (ev.line) { const [a, b] = ev.line; for (let k = 0; k <= 8; k++) { const x = a[0] + ((b[0] - a[0]) * k) / 8, z = a[1] + ((b[1] - a[1]) * k) / 8; mote(x, heightAt(x, z) + 0.4, z, col, { life: 1.2, rise: 1.5 }); } }
          else if (ev.person != null) { const p = W.people.find((x) => x.id === ev.person); if (p) { ringPulse(p.x, p.z, 1.4, col, 1.2, 0.18); for (let k = 0; k < 10; k++) mote(p.x, heightAt(p.x, p.z) + 1.2, p.z, col, { life: 1.6, rise: 2.2, s: 0.9 }); } }
          else { ringPulse(ev.x, ev.z, Math.max(2.2, ev.r || 3), col, 1.2); for (let k = 0; k < 12; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * (ev.r || 2.5); const x = ev.x + Math.cos(a) * d, z = ev.z + Math.sin(a) * d; mote(x, heightAt(x, z) + 0.3, z, col, { life: 1.5, rise: 2 }); } }
          if (ev.key === 'bless') for (let k = 0; k < 18; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 4.5, x = ev.x + Math.cos(a) * d, z = ev.z + Math.sin(a) * d; mote(x, heightAt(x, z) + 0.2, z, '#fff3b0', { life: 2, rise: 2.6, s: 0.8 }); }
          if (ev.key === 'curse') for (let k = 0; k < 22; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 3.5, x = ev.x + Math.cos(a) * d, z = ev.z + Math.sin(a) * d; puff(x, heightAt(x, z) + 0.2, z, '#3a3440', { life: 1.8, grow: 1.4, rise: 1.2 }); }
          break;
        }
        case 'payout': for (const pay of ev.list) { const v = W.villages[pay.v]; if (!v) continue; for (let k = 0; k < Math.min(16, pay.amount); k++) mote(v.x + (Math.random() - 0.5) * 3, heightAt(v.x, v.z) + 0.8, v.z + (Math.random() - 0.5) * 3, GODC[pay.g], { life: 2.8 + Math.random(), rise: 9, s: 1.3 }); } break;
        case 'rainbow': rainbow(ev.x, ev.z, ev.r); break;
        case 'broken': { const y = heightAt(ev.x, ev.z) + 5; for (let k = 0; k < 30; k++) { const a = Math.random() * 6.28; mote(ev.x, y, ev.z, k % 3 ? '#fff3b0' : SIM.GODS[ev.by].color, { life: 1.6, rise: 2, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, s: 1.1 }); } ringPulse(ev.x, ev.z, 5, '#fff3b0', 1.2); break; }
        case 'fizzle': for (let k = 0; k < 10; k++) puff(ev.x + (Math.random() - 0.5) * 3, heightAt(ev.x, ev.z) + 4, ev.z + (Math.random() - 0.5) * 3, '#8a8296', { life: 1.4, grow: 1.6, rise: 0.8 }); break;
        case 'star': starFall(ev.x, ev.z); break;
        case 'wave': { shake = Math.max(shake, 0.25); for (const c of ev.cells) if (Math.random() < 0.35) { const x = W.CX[c], z = W.CZ[c]; puff(x, heightAt(x, z) + 0.2, z, '#e8f4ff', { life: 1.4 + Math.random(), grow: 1.8, rise: 0.6 }); } break; }
        case 'lanterns': for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, d = Math.random() * 4; mote(ev.x + Math.cos(a) * d, heightAt(ev.x, ev.z) + 0.6, ev.z + Math.sin(a) * d, k % 4 ? '#ffb347' : '#ffe08a', { life: 5 + Math.random() * 3, rise: 9 + Math.random() * 5, s: 1.2, vx: 0.3, vz: 0.1 }); } break;
        case 'market': { const v = W.villages[ev.v]; for (let k = 0; k < 14; k++) mote(v.x + (Math.random() - 0.5) * 3, heightAt(v.x, v.z) + 0.6, v.z + (Math.random() - 0.5) * 3, k % 2 ? '#f2c94c' : '#8a5a32', { life: 1.8, rise: 1.8, s: 0.9 }); break; }
        case 'dread': { const v = W.villages[ev.v]; for (let k = 0; k < 16; k++) puff(v.x + (Math.random() - 0.5) * 6, heightAt(v.x, v.z) + 1 + Math.random(), v.z + (Math.random() - 0.5) * 6, '#2a2430', { life: 2.4, grow: 1.6, rise: 1.2 }); break; }
        case 'ruin': for (let k = 0; k < 6; k++) puff(ev.x + (Math.random() - 0.5), heightAt(ev.x, ev.z) + 0.3, ev.z + (Math.random() - 0.5), '#bfae95', { life: 1.4, grow: 1.4 }); break;
        default: break;
      }
    }
  }

  /* ---------- the API ---------- */
  let preview = null;
  const api = {
    root, heightAt,
    setWorld(w) {
      W = w; dimMask = null; drought = null; lastGround = lastSeason = lastTerrain = lastTreeVer = -1; lastEff = '';
      for (const [, rec] of vGroups) if (rec.g) root.remove(rec.g);
      vGroups.clear(); motes.length = 0; dust.length = 0; graveList.length = 0;
      for (const t of temps) root.remove(t.obj); temps.length = 0;
      for (const [, cg] of clouds) root.remove(cg); clouds.clear();
      for (const [, g] of gathers) root.remove(g); gathers.clear();
      ink.overlay({ tint });
      ink.build(W.L, true);
      lastTerrain = W.terrainVer; lastLines = W.lineVer;
      syncLines(); syncVillages(true); syncTrees(); syncFields();
    },
    // cells where you can act (null: no dimming)
    setMask(mask) { if (mask === dimMask) return; dimMask = mask; ink.recolour(); syncTrees(); },
    onEvents,
    // dt: real seconds since the last frame; a: how far between the last two ticks; t: seconds of game time
    frame(dt, a, t) {
      if (!W) return;
      const now = performance.now();
      if (W.terrainVer !== lastTerrain) { lastTerrain = W.terrainVer; lastLines = W.lineVer; ink.build(W.L, true); syncLines(); syncVillages(true); syncTrees(); syncFields(); lastGround = W.groundVer; }
      if (W.lineVer !== lastLines) { lastLines = W.lineVer; syncLines(); ink.recolour(); syncTrees(); }
      for (const [, rec] of vGroups) if (rec.g && rec.g.userData.spin) for (const b of rec.g.userData.spin) b.rotation.z += dt * 1.4;
      for (const sp of W.springs) if (Math.random() < dt * 1.5) puff(sp.x + (Math.random() - 0.5) * 0.8, heightAt(sp.x, sp.z) + 0.3, sp.z + (Math.random() - 0.5) * 0.8, '#f4f7fb', { life: 2.2, grow: 1.2, rise: 1.6 });
      const effKey = W.effects.map((x) => x.kind + x.x.toFixed(1)).join(',');
      if (effKey !== lastEff) { lastEff = effKey; droughtMask(); lastGround = -1; }
      if ((W.groundVer !== lastGround && now - tGround > 450) || W.season !== lastSeason) {
        tGround = now; lastGround = W.groundVer; ink.recolour();
        if (W.season !== lastSeason) { lastSeason = W.season; syncTrees(); }
      }
      if (now - tTrees > 900 && lastTreeVer !== W.groundVer) { tTrees = now; lastTreeVer = W.groundVer; syncTrees(); }
      if (now - tFields > 300) { tFields = now; syncFields(); }
      // the fields' ground follows the crop as it grows
      if (now - tGround > 2500 && W.fields.size) { tGround = now; ink.recolour(); }
      if (now - tVill > 400) { tVill = now; syncVillages(false); }
      syncFlames(t); syncAnimals(t, a); syncPeople(t, a); syncMotes(dt); syncWeather(t, dt); syncGathers(t, dt); syncGraves(dt);
      for (let k = temps.length - 1; k >= 0; k--) { const tp = temps[k]; tp.t += dt; const kk = tp.t / tp.life; if (kk >= 1) { root.remove(tp.obj); tp.obj.traverse((o) => { if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); }); temps.splice(k, 1); continue; } tp.tick(kk, dt); }
      if (preview && preview.person != null) { const p = W.people.find((x) => x.id === preview.person); if (p) ink.cursor(p.x, p.z, 0.7); }
    },
    // camera shake and lightning flash, applied just before rendering and taken off again after
    preRender(dt) {
      if (shake > 0) { shake = Math.max(0, shake - dt * 0.5); const s = shake * 0.6; shakeOff.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.5, (Math.random() - 0.5) * s); S.camera.position.add(shakeOff); } else shakeOff.set(0, 0, 0);
      if (flash > 0) { flash = Math.max(0, flash - dt); S.scene.background.setRGB(0.16 + flash * 2, 0.35 + flash * 1.6, 0.54 + flash * 1.2); } else S.scene.background.set('#28598a');
    },
    postRender() { S.camera.position.sub(shakeOff); },
    // targeting previews: { area: [x, z, r] } | { line: [[x, z], [x, z], ok] } | { village: id } | { person: id } | null
    preview(o) {
      preview = o;
      ink.cursor(null);
      V.swap(root, 'pline', null);
      if (!o) return;
      if (o.area) ink.cursor(o.area[0], o.area[1], o.area[2]);
      if (o.village != null) { const v = W.villages[o.village]; if (v) ink.cursor(v.x, v.z, 6.5); }
      if (o.person != null) { const p = W.people.find((x) => x.id === o.person); if (p) ink.cursor(p.x, p.z, 0.7); }
      if (o.line) {
        const [a, b, ok] = o.line, pts = [], n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4));
        for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; pts.push(x, heightAt(x, z) + 0.3, z, 0.45); }
        const g = V.ribbon(pts), m = new THREE.Mesh(g, V.basic(ok ? '#ffffff' : '#ff5d6a', { depthTest: false, transparent: true, opacity: 0.9 }));
        m.layers.set(K.LAYER_FX); m.renderOrder = 22; V.swap(root, 'pline', m);
      }
    },
    // screen positions for labels
    project(x, y, z) { return S.toScreen([x, y, z]); },
  };
  return api;
};
