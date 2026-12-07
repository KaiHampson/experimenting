/* Inward: the rules engine.
   One simulation, stepped forward in months (fractions allowed). It is pure JavaScript, seeded and DOM-free,
   so the same file runs the browser game (window.INWARD_SIM) and the Node bot playtests (module.exports).
   Mode: "Hold the line". Four factions compete for claims, but the Scourge is shared: if it wins, everyone loses. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- tunables (the balance section of the design doc refers to these) ----------
     Tuned with inward/tools/playtest.mjs: four CPUs, 2,000 games per change. Each switch below was turned off in turn
     to measure what it does; the doc's balance section has the table. */
  const C = {
    months: 36,
    // orbits: every home sinks a little each month, faster as the Hunger grows; a boost lifts it back
    a0: 24, ecc: 0.08, decayBase: 0.13, decayHunger: 0.0022, horizonLoss: 6.5, boostIce: 20, boostGrowth: 1.3,
    // the shared clock: each Nest adds Hunger each month; beating a Nest or lighting a segment takes some away
    hungerMax: 150, hungerPerNest: 0.67, hungerClear: 10, hungerSegment: 6,
    segments: 8, ringR: 4.2, segmentPoints: 3,
    segCurve: 1, // Ring points fall off: 3, 3, 2, 2, then 1 per further segment one player lights (0 = a flat 3 each)
    // advancement: each tech you own makes the next one 20% dearer; each rival who owns one makes it 20% cheaper for you
    techGrowth: 1.2, techDiffusion: 0.2, techDiffusionMax: 0.6,
    shipGrowth: 1, // scales each class's per-ship price growth (Dart 5% .. Sunbreaker 15%); 0 = flat prices
    // Nests are set against the average strike force, so they stay a job for more than one player all game
    nestAvgMult: 1.0, nestDepthK: [0, 0.7, 0.8, 0.9, 1.05, 1.2], nestFloor: 8, nestHunger: 500,
    musterMin: 0.85, // a joint strike stands down at the muster if it has less than this share of the Nest's strength
    raidFrac: 0.28, raidRange0: 5, raidRangeDepth: 1.2, raidCooldown: 4, raidSpeed: 7,
    speed: 8, range0: 20, fuelK: 0.07,
    // trade: the Exchange takes a 25% cut; a CPU wants a 6% margin on a deal, plus 15% from the leader
    spread: 0.25, dealMargin: 0.06, leaderPremium: 0.15,
    scarcity: 0, // 0 = fixed reference prices. 0.5 prices by what the table holds: tested, and it made games less fair
    depthMult: (d) => 1 + 0.3 * (d - 1),
    favourShare: 1 / 3, doctrinePoints: 4,
    // a home's rich resource, per month and per Skiff: equal in worth, not in units (ice and ore are cheap, relics dear)
    homeRich: { ice: 9.5, ore: 8.5, light: 10, shards: 2.7 }, skiffRich: { ice: 1.9, ore: 1.9, light: 1.8, shards: 0.5 },
    homeMinor: 2.5, minorShards: 0.45, skiffMinor: 0.5,
    burn: 0.15, blightGrow: 0.016, spore: 0.03, sporeRange: 5, claimLoss: 0.6, raidDamage: 30,
    // test switches for the playtests only: a player nobody will deal with, a player with 40% more income
    embargo: -1, headStart: -1,
  };

  const RES = ['ice', 'ore', 'light', 'shards'];
  const VALUE = { ice: 1, ore: 1, light: 1, shards: 3.5 }; // reference worth before scarcity
  const RINGS = [
    { key: 'furnace', name: 'the Furnace', r: 7, depth: 5 },
    { key: 'inner', name: 'the Inner Worlds', r: 10.5, depth: 4 },
    { key: 'belt', name: 'the Belt', r: 14, depth: 3 },
    { key: 'giants', name: 'the Giants', r: 18, depth: 2 },
    { key: 'edge', name: 'the Edge', r: 22, depth: 1 },
  ];
  const period = (r) => 12 * Math.pow(r / 22, 1.5); // months per lap; the Edge takes a year
  const YIELD = { ice: { ice: 3 }, gas: { ice: 2, light: 1 }, moon: { ore: 3 }, garden: { ice: 1, ore: 1, light: 1 }, ruins: { shards: 1, ore: 1 }, lava: { light: 3, ore: 1 } };
  // per ring: world types, names and starting Blight (1 = a Nest)
  const LAYOUT = {
    edge: { types: ['ice', 'ice', 'ice', 'ice'], names: ['Hoar', 'Sleet', 'Glim', 'Tallow'], blight: [0, 0, 0.15, 0.25] },
    giants: { types: ['gas', 'gas', 'moon', 'moon'], names: ['Bellows', 'Halo', 'Murk', 'Vane'], blight: [1, 0.25, 0.1, 0] },
    belt: { types: ['moon', 'moon', 'moon', 'moon'], names: ['Shale', 'Vesk', 'Cinder', 'Gravel'], blight: [1, 1, 0.3, 0.15] },
    inner: { types: ['garden', 'ruins', 'garden', 'ruins'], names: ['Old Mere', 'Tessel', 'Ashgarden', 'Lumen'], blight: [1, 1, 0.4, 0.2] },
    furnace: { types: ['lava', 'lava', 'lava'], names: ['Scorch', 'Ember', 'Crucible'], blight: [1, 1, 1] },
  };
  const FACTIONS = [
    { name: 'Rime', rich: 'ice', color: '#5ec8ff', world: 'ice', blurb: 'an ice world: rich in ice, the fuel for every launch' },
    { name: 'Forge', rich: 'ore', color: '#ff8a3d', world: 'moon', blurb: 'a mining moon: rich in ore, for every hull' },
    { name: 'Corona', rich: 'light', color: '#ffd23e', world: 'lava', blurb: 'a burning world: rich in light, for weapons and Lanterns' },
    { name: 'Archive', rich: 'shards', color: '#59d98e', world: 'ruins', blurb: 'a ruin world: rich in relics, the shards that buy technology' },
  ];
  const SHIPS = {
    skiff: { name: 'Skiff', cost: { ore: 3, ice: 2, light: 1 }, atk: 0, def: 0.2, grow: 1.08, mass: 1, role: 'Mines at home: more of your rich resource, a little of the rest' },
    dart: { name: 'Dart', cost: { ore: 2, light: 3, ice: 2 }, atk: 2, def: 1, grow: 1.05, mass: 1, role: 'Cheap fighter' },
    warden: { name: 'Warden', cost: { ore: 4, light: 2, ice: 3 }, atk: 1, def: 5, grow: 1.08, mass: 2, role: 'Guards home against raids; shields a strike' },
    lantern: { name: 'Lantern', cost: { light: 6, ore: 2, ice: 1 }, atk: 0.5, def: 0.5, grow: 1.1, mass: 2, role: 'Burns Blight off a world after a win' },
    tender: { name: 'Tender', cost: { ice: 6, ore: 4, light: 2 }, atk: 0, def: 1, grow: 1.12, mass: 3, role: 'Builds the outpost that claims a clean world (used up)' },
    sunbreaker: { name: 'Sunbreaker', cost: { ore: 20, light: 14, ice: 6, shards: 5 }, atk: 12, def: 4, grow: 1.15, mass: 6, needs: 'yard', role: 'Capital ship, 50% stronger against Nests' },
    ringwright: { name: 'Ringwright', cost: { ore: 14, light: 12, ice: 14, shards: 5 }, atk: 0, def: 2, grow: 1.08, mass: 4, needs: 'ring', role: 'Lights one segment of the Lantern Ring (used up)' },
  };
  const KINDS = Object.keys(SHIPS);
  const TECH = {
    engines: { name: 'Ion engines', cost: { shards: 4, ice: 12 }, desc: 'Reach +6 and fuel −15%' },
    mining: { name: 'Deep drills', cost: { shards: 4, ore: 12 }, desc: 'Skiffs mine 50% more' },
    lenses: { name: 'Lens arrays', cost: { shards: 5, light: 20 }, desc: 'Lanterns to tier 2: burn 50% faster' },
    plating: { name: 'Hull plating', cost: { shards: 5, ore: 20 }, desc: 'Darts and Wardens to tier 2: +50%' },
    wings: { name: 'Solar wings', cost: { shards: 5, light: 15 }, desc: 'Light +40%' },
    yard: { name: 'Sunbreaker yard', cost: { shards: 8, ore: 30 }, desc: 'Unlocks the Sunbreaker' },
    ring: { name: 'Ring geometry', cost: { shards: 8, light: 30 }, flat: true, desc: 'Unlocks the Ringwright. Its price does not climb with your other techs' },
    engines2: { name: 'Fusion torches', cost: { shards: 7, ice: 25 }, req: 'engines', desc: 'Reach +6 and fuel −15% more' },
    thrusters: { name: 'Orbit thrusters', cost: { shards: 6, ice: 30 }, desc: 'Your orbit decays 30% slower' },
    forge3: { name: 'Star-forged hulls', cost: { shards: 9, ore: 40 }, req: 'plating', desc: 'Darts and Wardens to tier 3: ×2.2' },
    autoMine: { name: 'Standing order: mine', cost: { shards: 4, ore: 10 }, desc: 'Buys Skiffs by itself when you can spare it', auto: true },
    autoGuard: { name: 'Standing order: guard', cost: { shards: 4, light: 10 }, desc: 'Builds Wardens by itself when a coming raid would beat your defence', auto: true },
  };
  const TIER = [1, 1, 1.5, 2.2];
  const DOCTRINES = {
    deep: { name: 'Deep reach', text: 'Hold a world in the Inner Worlds or the Furnace at the end' },
    lamp: { name: 'Lamplighter', text: 'Light 3 segments of the Lantern Ring' },
    neighbour: { name: 'Good neighbour', text: 'Help win 3 joint strikes that someone else claims' },
    merchant: { name: 'Merchant', text: 'Complete 8 deals with rivals' },
    iron: { name: 'Iron home', text: 'Never let your home fall below half integrity' },
    wide: { name: 'Wide', text: 'Hold 5 worlds at the end' },
  };

  /* ---------- setup ---------- */
  function create(o = {}) {
    const seed = o.seed == null ? 1 : o.seed, R = rng(seed * 7919 + 13);
    const s = { seed, R, C, t: 0, month: 0, over: null, worlds: [], players: [], missions: [], calls: [], offers: [], convoys: [], log: [], hunger: 0, segments: 0, segOwner: [], nextId: 1, stats: { trades: 0, tradeValue: 0, exchange: 0, joint: 0, jointWon: 0, solo: 0, raids: 0, raidsWon: 0, nestsBeaten: 0, leaderAt24: -1, spent: { ice: 0, ore: 0, light: 0, shards: 0 }, spentOn: {} } };
    const rot = R() * TAU, peri = R() * TAU;
    const humans = new Set(o.humans || []);
    const docs = Object.keys(DOCTRINES).sort(() => R() - 0.5);
    const moods = [0.45, 0.6, 0.7, 0.85].sort(() => R() - 0.5);
    FACTIONS.forEach((f, i) => {
      const coop = o.coop && o.coop[i] != null ? o.coop[i] : moods[i] + (R() - 0.5) * 0.1;
      const p = {
        id: i, name: f.name, rich: f.rich, color: f.color, world: f.world, human: humans.has(i), coop,
        a: C.a0, th: rot + (i * TAU) / 4, peri, integrity: 100, fallen: false, boosts: 0,
        res: { ice: 20, ore: 20, light: 20, shards: 4 }, ships: { skiff: 3, dart: 2, warden: 0, lantern: 0, tender: 0, sunbreaker: 0, ringwright: 0 },
        tech: {}, favour: 0, segments: 0, doctrine: docs[i], st: { trades: 0, helps: 0, minIntegrity: 100, claimsEver: 0 }, perks: {},
      };
      p.res[f.rich] += f.rich === 'shards' ? 10 : 30;
      if (p.human && o.perks) applyPerks(p, o.perks);
      s.players.push(p);
    });
    for (const ring of RINGS) {
      const L = LAYOUT[ring.key], n = L.types.length, off = ring.key === 'edge' ? rot + 0.7 : R() * TAU;
      const order = L.blight.map((b) => b).sort(() => R() - 0.5);
      for (let k = 0; k < n; k++) {
        const b = order[k];
        s.worlds.push({ id: s.worlds.length, name: L.names[k], type: L.types[k], ring: ring.key, depth: ring.depth, r: ring.r, T: period(ring.r), th0: off + (k * TAU) / n + (R() - 0.5) * 0.3,
          blight: b, nest: b >= 1, beaten: false, stun: 0, wound: 0, owner: -1, rights: null, raidCd: 1 + Math.floor(R() * 3), burning: null });
      }
    }
    log(s, 'story', 'The four homes wake at the Edge. Something in the dark is feeding, and every orbit is sinking toward it.');
    return s;
  }
  function applyPerks(p, k) {
    p.perks = Object.assign({}, k);
    if (k.warden) p.ships.warden += 1;
    if (k.skiff) p.ships.skiff += 2;
  }
  const log = (s, kind, text, extra) => { s.log.push(Object.assign({ t: s.t, kind, text }, extra || {})); if (s.log.length > 400) s.log.shift(); };

  /* ---------- geometry ---------- */
  function worldPos(w, t) { const th = w.th0 + (TAU * t) / w.T; return [Math.cos(th) * w.r, Math.sin(th) * w.r]; }
  const homeR = (p, th = p.th) => p.a * (1 - C.ecc * Math.cos(th - p.peri));
  function homePos(p, t, s) {
    let th = p.th;
    if (s && t !== s.t) th += (TAU * (t - s.t)) / period(p.a);
    const r = homeR(p, th); return [Math.cos(th) * r, Math.sin(th) * r];
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function targetPos(s, target, t) { if (target === 'horizon') return [0, 0]; if (typeof target === 'object' && target.home != null) return homePos(s.players[target.home], t, s); return worldPos(s.worlds[target], t); }
  function distTo(s, p, target, t = s.t) { const d = dist(homePos(p, t, s), targetPos(s, target, t)); return target === 'horizon' ? Math.max(0, d - C.ringR) : d; }
  const range = (p) => C.range0 + (p.tech.engines ? 6 : 0) + (p.tech.engines2 ? 6 : 0);
  const speed = (p) => C.speed + (p.tech.engines ? 2 : 0) + (p.tech.engines2 ? 2 : 0);
  const fuelMult = (p) => (p.tech.engines ? 0.85 : 1) * (p.tech.engines2 ? 0.85 : 1);
  function mass(ships) { let m = 0; for (const k in ships) m += (ships[k] || 0) * SHIPS[k].mass; return m; }
  function fuelFor(s, p, ships, target, t = s.t) { return Math.ceil(C.fuelK * mass(ships) * distTo(s, p, target, t) * fuelMult(p)); }
  // the next time in the coming year that a target is in reach and cheapest
  function window(s, p, target) {
    let best = null;
    for (let dt = 0; dt <= 12; dt += 0.25) {
      const d = distTo(s, p, target, s.t + dt);
      if (!best || d < best.d - 0.01) best = { dt, d };
    }
    const now = distTo(s, p, target);
    let open = null; for (let dt = 0; dt <= 12; dt += 0.25) if (distTo(s, p, target, s.t + dt) <= range(p)) { open = dt; break; }
    return { now, inReach: now <= range(p), nextOpen: open, best };
  }

  /* ---------- economy ---------- */
  const tierOf = (p, k) => (k === 'dart' || k === 'warden' ? (p.tech.forge3 ? 3 : p.tech.plating ? 2 : 1) : k === 'lantern' ? (p.tech.lenses ? 2 : 1) : k === 'skiff' ? (p.tech.mining ? 2 : 1) : 1);
  function owned(s, p, k) { let n = p.ships[k]; for (const m of s.missions) if (m.owner === p.id) n += m.ships[k] || 0; for (const c of s.calls) if (c.commits[p.id]) n += c.commits[p.id][k] || 0; return n; }
  function shipCost(s, p, k) {
    const m = Math.pow(1 + (SHIPS[k].grow - 1) * C.shipGrowth, owned(s, p, k)) * (k === 'lantern' && p.perks.lantern ? 0.8 : 1), out = {};
    for (const r in SHIPS[k].cost) out[r] = Math.ceil(SHIPS[k].cost[r] * m);
    return out;
  }
  function techCost(s, p, id) {
    const n = Object.keys(p.tech).length, rivals = s.players.filter((q) => q !== p && q.tech[id]).length;
    const m = (TECH[id].flat ? 1 : Math.pow(C.techGrowth, n)) * (1 - Math.min(C.techDiffusionMax, rivals * C.techDiffusion)), out = {};
    for (const r in TECH[id].cost) out[r] = Math.ceil(TECH[id].cost[r] * m);
    return out;
  }
  const afford = (p, cost) => RES.every((r) => (p.res[r] || 0) >= (cost[r] || 0) - 1e-9);
  const pay = (p, cost, s, what) => { for (const r in cost) { p.res[r] -= cost[r]; if (s) { s.stats.spent[r] += cost[r]; const o = (s.stats.spentOn[what] = s.stats.spentOn[what] || {}); o[r] = (o[r] || 0) + cost[r]; } } };
  function deficit(p, cost) { const d = {}; let any = false; for (const r in cost) { const x = cost[r] - p.res[r]; if (x > 0) { d[r] = Math.ceil(x); any = true; } } return any ? d : null; }
  const lightFactor = (p) => 1 + Math.max(0, C.a0 - homeR(p)) / 30;
  function rates(s, p) {
    const out = { ice: 0, ore: 0, light: 0, shards: 0 };
    const sk = p.ships.skiff * (p.tech.mining ? 1.5 : 1);
    for (const r of RES) {
      if (r === p.rich) out[r] += C.homeRich[r] + sk * C.skiffRich[r];
      else out[r] += (r === 'shards' ? C.minorShards : C.homeMinor) + sk * (r === 'shards' ? 0.05 : C.skiffMinor);
    }
    for (const w of s.worlds) if (w.owner === p.id) for (const r in YIELD[w.type]) out[r] += YIELD[w.type][r] * C.depthMult(w.depth);
    out.light *= lightFactor(p) * (p.tech.wings ? 1.4 : 1);
    if (p.fallen) for (const r of RES) out[r] *= 0.4;
    if (C.headStart === p.id) for (const r of RES) out[r] *= 1.4; // test switch: one runaway economy
    return out;
  }
  function attackOf(p, ships, vsNest) { let a = 0; for (const k in ships) a += (ships[k] || 0) * SHIPS[k].atk * TIER[tierOf(p, k)] * (vsNest && k === 'sunbreaker' ? 1.5 : 1); return a; }
  function defenceOf(p, ships) { let d = 0; for (const k in ships) d += (ships[k] || 0) * SHIPS[k].def * TIER[tierOf(p, k)]; return d; }
  const homeDefence = (p) => 4 + defenceOf(p, p.ships);
  function totalAttack(s, p) { let a = attackOf(p, p.ships); for (const m of s.missions) if (m.owner === p.id) a += attackOf(p, m.ships); for (const c of s.calls) if (c.commits[p.id]) a += attackOf(p, c.commits[p.id]); return a; }
  function strikeForce(s, p) { const pick = (o) => ({ dart: o.dart || 0, sunbreaker: o.sunbreaker || 0 }); let a = attackOf(p, pick(p.ships), true); for (const m of s.missions) if (m.owner === p.id) a += attackOf(p, pick(m.ships), true); for (const c of s.calls) if (c.commits[p.id]) a += attackOf(p, pick(c.commits[p.id]), true); return a; }
  function avgAttack(s) { const ps = s.players.filter((p) => !p.fallen); return ps.reduce((x, p) => x + strikeForce(s, p), 0) / Math.max(1, ps.length); }
  // a Nest is set against the average fleet, so it stays a job for more than one player all game
  function nestStrength(s, w) { return Math.round(Math.max(C.nestFloor * w.depth, C.nestAvgMult * avgAttack(s) * C.nestDepthK[w.depth]) * (1 + s.hunger / C.nestHunger) * (1 - w.wound)); }
  function hostile(s, w) {
    if (w.nest) return nestStrength(s, w);
    if (w.blight > 0 && !w.beaten && w.owner < 0) return Math.round(w.blight * (6 + 8 * w.depth) * (1 + s.hunger / C.nestHunger));
    return 0;
  }
  // worth of each resource: the fixed reference prices (with C.scarcity > 0, adjusted by what the whole table holds)
  function values(s) {
    const tot = {}; let mean = 0;
    for (const r of RES) { tot[r] = s.players.reduce((x, p) => x + p.res[r] / VALUE[r], 0); mean += tot[r] / RES.length; }
    const v = {}; for (const r of RES) v[r] = VALUE[r] * clamp(Math.pow((mean + 40) / (tot[r] + 40), C.scarcity), 0.6, 2.2);
    return v;
  }
  // Ring points: segmentPoints each, or with segCurve on, 3, 3, 2, 2, then 1 for each further segment one player lights
  const ringPoints = (n) => { if (!C.segCurve) return n * C.segmentPoints; let x = 0; for (let k = 0; k < n; k++) x += k < 2 ? 3 : k < 4 ? 2 : 1; return x; };
  function score(s, p) {
    let claims = 0; for (const w of s.worlds) if (w.owner === p.id) claims += w.depth;
    const doc = s.over && doctrineMet(s, p) ? C.doctrinePoints : 0;
    const ring = ringPoints(p.segments);
    return { claims, favour: Math.round(p.favour * 10) / 10, ring, doctrine: doc, total: Math.round((claims + p.favour + ring + doc) * 10) / 10 };
  }
  function leader(s) { let best = -1, bs = -1, tie = false; for (const p of s.players) { const v = score(s, p).total; if (v > bs) { bs = v; best = p.id; tie = false; } else if (v === bs) tie = true; } return tie || bs <= 0 ? -1 : best; }
  function doctrineMet(s, p) {
    const held = s.worlds.filter((w) => w.owner === p.id);
    switch (p.doctrine) {
      case 'deep': return held.some((w) => w.depth >= 4);
      case 'lamp': return p.segments >= 3;
      case 'neighbour': return p.st.helps >= 3;
      case 'merchant': return p.st.trades >= 8;
      case 'iron': return p.st.minIntegrity >= 50;
      case 'wide': return held.length >= 5;
    }
    return false;
  }

  /* ---------- actions (people and CPUs use the same ones) ---------- */
  function buy(s, pid, k) {
    const p = s.players[pid], d = SHIPS[k];
    if (!d || s.over) return { ok: false, why: 'no' };
    if (d.needs && !p.tech[d.needs]) return { ok: false, why: `needs ${TECH[d.needs].name}` };
    const c = shipCost(s, p, k); if (!afford(p, c)) return { ok: false, why: 'not enough', need: deficit(p, c) };
    pay(p, c, s, k); p.ships[k]++; return { ok: true };
  }
  function buyTech(s, pid, id) {
    const p = s.players[pid], d = TECH[id];
    if (!d || p.tech[id] || s.over) return { ok: false, why: 'no' };
    if (d.req && !p.tech[d.req]) return { ok: false, why: `needs ${TECH[d.req].name}` };
    const c = techCost(s, p, id); if (!afford(p, c)) return { ok: false, why: 'not enough', need: deficit(p, c) };
    pay(p, c, s, 'tech'); p.tech[id] = s.t; log(s, 'tech', `${p.name} learns ${d.name}.`, { p: pid });
    return { ok: true };
  }
  function boost(s, pid) {
    const p = s.players[pid], c = Math.ceil(C.boostIce * Math.pow(C.boostGrowth, p.boosts));
    if (p.res.ice < c) return { ok: false, why: 'not enough ice', cost: c };
    pay(p, { ice: c }, s, 'boost'); p.boosts++; p.a += 1; log(s, 'orbit', `${p.name} burns ${c} ice to lift its orbit.`, { p: pid }); return { ok: true };
  }
  const boostCost = (p) => Math.ceil(C.boostIce * Math.pow(C.boostGrowth, p.boosts));
  function takeShips(p, ships) { for (const k in ships) if ((ships[k] || 0) > p.ships[k]) return false; for (const k in ships) p.ships[k] -= ships[k] || 0; return true; }
  const clean = (ships) => { const o = {}; for (const k of KINDS) if (ships[k] > 0) o[k] = Math.floor(ships[k]); return o; };
  const count = (ships) => Object.values(ships).reduce((a, b) => a + (b || 0), 0);
  // send ships from home to a world (fight, burn, claim) or to the Horizon (light Ring segments)
  function launch(s, pid, target, shipsIn, o = {}) {
    const p = s.players[pid], ships = clean(shipsIn);
    if (s.over || !count(ships)) return { ok: false, why: 'no ships' };
    if (target !== 'horizon') { const w = s.worlds[target]; if (w.owner >= 0) return { ok: false, why: `${w.name} is already held` }; if (w.rights && w.rights.p !== pid && w.rights.until > s.t) return { ok: false, why: `${s.players[w.rights.p].name} holds the rights to ${w.name}` }; }
    const d = distTo(s, p, target); if (d > range(p)) return { ok: false, why: 'out of reach now' };
    const fuel = fuelFor(s, p, ships, target);
    if (p.res.ice < fuel) return { ok: false, why: `needs ${fuel} ice for fuel` };
    if (!o.fromCall && !takeShips(p, ships)) return { ok: false, why: 'not enough ships at home' };
    pay(p, { ice: fuel }, s, 'fuel');
    const t1 = s.t + Math.max(0.25, d / speed(p));
    const m = { id: s.nextId++, owner: pid, target, ships, t0: s.t, t1, from: homePos(p, s.t, s), to: targetPos(s, target, t1), phase: 'out', joint: o.joint || null };
    s.missions.push(m);
    if (!o.joint) log(s, 'launch', `${p.name} launches ${describe(ships)} toward ${target === 'horizon' ? 'the Horizon' : s.worlds[target].name}.`, { p: pid });
    return { ok: true, mission: m, fuel };
  }
  function describe(ships) { return KINDS.filter((k) => ships[k]).map((k) => `${ships[k]} ${SHIPS[k].name}${ships[k] > 1 ? 's' : ''}`).join(', ') || 'nothing'; }
  // a joint strike: the caller names a Nest and a muster date; everyone may commit ships in secret until then
  function callJoint(s, pid, wid) {
    const w = s.worlds[wid];
    if (!w.nest) return { ok: false, why: 'only Nests need a joint strike' };
    if (s.calls.some((c) => c.target === wid)) return { ok: false, why: 'already called' };
    const c = { id: s.nextId++, target: wid, caller: pid, muster: Math.ceil(s.t + 1.5), commits: {}, said: {} };
    s.calls.push(c); log(s, 'call', `${s.players[pid].name} calls a joint strike on ${w.name}. Muster in month ${c.muster + 1}.`, { p: pid, w: wid, call: c.id });
    return { ok: true, call: c };
  }
  function commit(s, pid, callId, shipsIn) {
    const c = s.calls.find((x) => x.id === callId), p = s.players[pid], ships = clean(shipsIn);
    if (!c) return { ok: false, why: 'gone' };
    if (!takeShips(p, ships)) return { ok: false, why: 'not enough ships at home' };
    const prev = c.commits[pid] || {}; for (const k in ships) prev[k] = (prev[k] || 0) + ships[k]; c.commits[pid] = prev;
    const a = attackOf(p, prev, true), word = a <= 0 ? 'only support ships' : a < 12 ? 'a few ships' : a < 40 ? 'a strong wing' : 'everything we can spare';
    c.said[pid] = word; return { ok: true };
  }
  function uncommit(s, pid, callId) { const c = s.calls.find((x) => x.id === callId); if (!c || !c.commits[pid]) return; const p = s.players[pid]; for (const k in c.commits[pid]) p.ships[k] += c.commits[pid][k]; delete c.commits[pid]; delete c.said[pid]; }
  // trade: the Exchange is always open but takes a 25% cut; deals with rivals are cheaper but go by convoy
  function exchange(s, pid, give, amount, get) {
    const p = s.players[pid]; amount = Math.floor(amount);
    if (give === get || amount <= 0 || p.res[give] < amount) return { ok: false, why: 'not enough' };
    const v = values(s), got = Math.floor((amount * v[give]) / v[get] * (1 - C.spread));
    if (got <= 0) return { ok: false, why: 'too small' };
    p.res[give] -= amount; p.res[get] += got; s.stats.exchange += amount * v[give];
    return { ok: true, got };
  }
  function exchangeQuote(s, give, amount, get) { const v = values(s); return Math.floor((amount * v[give]) / v[get] * (1 - C.spread)); }
  // would `to` accept giving `ask` of `get` for `amount` of `give`? The same rule for every CPU, with the reasons it gives
  function judge(s, from, to, give, amount, get, ask) {
    const P = s.players[from], Q = s.players[to], v = values(s);
    if (C.embargo === from || C.embargo === to) return { ok: false, why: `${Q.name} won't deal with ${P.name}` }; // test switch: the table shuns one player
    if (Q.res[get] - ask < reserveOf(s, Q, get)) return { ok: false, why: `${Q.name} can't spare that much ${get}` };
    let m = C.dealMargin; const L = leader(s);
    if (L === from) m += C.leaderPremium;
    m -= Math.min(0.1, (Q.owes && Q.owes[from] ? Q.owes[from] : 0) * 0.05);
    const gain = amount * v[give], loss = ask * v[get] * (1 + m);
    if (gain + 1e-9 < loss) return { ok: false, why: L === from ? `${Q.name}: "You're ahead. Make it worth our while."` : `${Q.name}: "Not at that price."`, fair: Math.floor((amount * v[give]) / (v[get] * (1 + m))) };
    return { ok: true };
  }
  function reserveOf(s, Q, r) { return r === Q.rich ? 8 : r === 'ice' ? 8 : 4; }
  function propose(s, from, to, give, amount, get, ask) {
    const P = s.players[from], Q = s.players[to]; amount = Math.floor(amount); ask = Math.floor(ask);
    if (from === to || amount <= 0 || ask <= 0 || P.res[give] < amount) return { ok: false, why: 'not enough' };
    if (Q.human) { // a person answers in their inbox
      P.res[give] -= amount;
      const o = { id: s.nextId++, from, to, give, amount, get, ask, until: s.t + 1 };
      s.offers.push(o); return { ok: true, pending: true, offer: o };
    }
    const j = judge(s, from, to, give, amount, get, ask);
    if (!j.ok) return j;
    P.res[give] -= amount; Q.res[get] -= ask; settle(s, P, Q, give, amount, get, ask); return { ok: true };
  }
  function answerOffer(s, pid, offerId, yes) {
    const i = s.offers.findIndex((o) => o.id === offerId && o.to === pid); if (i < 0) return { ok: false };
    const o = s.offers[i], P = s.players[o.from], Q = s.players[o.to]; s.offers.splice(i, 1);
    if (yes && Q.res[o.get] >= o.ask) { Q.res[o.get] -= o.ask; settle(s, P, Q, o.give, o.amount, o.get, o.ask); return { ok: true }; }
    P.res[o.give] += o.amount; return { ok: true, declined: true };
  }
  // both halves travel by convoy between the two homes
  function settle(s, P, Q, give, amount, get, ask) {
    const d = dist(homePos(P, s.t, s), homePos(Q, s.t, s)), t1 = s.t + Math.max(0.3, d / 12);
    s.convoys.push({ id: s.nextId++, from: P.id, to: Q.id, res: give, amount, t0: s.t, t1 });
    s.convoys.push({ id: s.nextId++, from: Q.id, to: P.id, res: get, amount: ask, t0: s.t, t1 });
    P.st.trades++; Q.st.trades++; s.stats.trades++; const v = values(s); s.stats.tradeValue += amount * v[give];
    log(s, 'trade', `${P.name} trades ${amount} ${give} for ${Q.name}'s ${ask} ${get}.`, { p: P.id, q: Q.id });
  }

  /* ---------- battles ---------- */
  // fraction of a force lost: small when it wins big, most of it when it loses; Wardens shield their side
  function lossFrac(P, E, wardens) { const f = P >= E ? 0.4 * Math.pow(E / Math.max(P, 1e-6), 1.5) : clamp(0.55 + 0.35 * (E / Math.max(P, 1e-6) - 1), 0.55, 0.95); return f * (1 - Math.min(0.4, 0.06 * wardens)); }
  function lose(s, ships, f, keep) { const lost = {}; for (const k in ships) { if (keep && keep[k]) continue; const n = ships[k]; let x = Math.floor(n * f); if (s.R() < n * f - x) x++; if (x) { ships[k] -= x; lost[k] = x; } } return lost; }
  function resolveStrike(s, w, contingents) { // contingents: [{p, m}]
    const E = hostile(s, w), wasNest = w.nest;
    let A = 0; const parts = contingents.map(({ p, m }) => { const a = attackOf(p, m.ships, wasNest) * (0.9 + 0.2 * s.R()); A += a; return a; });
    const totalW = contingents.reduce((x, { m }) => x + (m.ships.warden || 0), 0);
    const won = A >= E, f = lossFrac(A, E, totalW);
    contingents.forEach(({ m }) => lose(s, m.ships, f, won ? { tender: 1, ringwright: 1 } : null));
    const names = contingents.map(({ p }) => p.name).join(' + ');
    if (won) {
      let best = 0; parts.forEach((a, i) => { if (a > parts[best]) best = i; });
      const winner = contingents[best].p;
      w.nest = false; w.beaten = true; w.stun = 3; w.wound = 0; w.blight = Math.min(w.blight, 0.8);
      w.rights = { p: winner.id, until: s.t + 6 };
      if (wasNest) {
        s.hunger = Math.max(0, s.hunger - C.hungerClear); s.stats.nestsBeaten++;
        const loot = 3 * w.depth; contingents.forEach(({ p }, i) => { p.res.shards += Math.round((loot * parts[i]) / Math.max(A, 1)); });
        contingents.forEach(({ p }, i) => { if (i !== best && parts[i] > 0) { p.favour += (w.depth * C.favourShare); p.st.helps++; const o = (winner.owes = winner.owes || {}); o[p.id] = (o[p.id] || 0) + 1; } });
      }
      log(s, 'battle', `${names} beat ${wasNest ? 'the Nest on ' : ''}${w.name} (${Math.round(A)} against ${E}). ${winner.name} wins the right to claim it${contingents.length > 1 ? '; the others earn Favour' : ''}.`, { w: w.id, won: true, p: winner.id });
    } else {
      if (w.nest) w.wound = Math.min(0.5, w.wound + (0.35 * A) / Math.max(E, 1));
      log(s, 'battle', `${names} ${contingents.length > 1 ? 'are' : 'is'} thrown back from ${w.name} (${Math.round(A)} against ${E}).`, { w: w.id, won: false });
    }
    return { won, A, E };
  }

  /* ---------- the month ---------- */
  function step(s, dt) {
    if (s.over) return;
    let left = dt;
    while (left > 1e-9 && !s.over) {
      const toMonth = s.month + 1 - s.t, h = Math.min(left, toMonth, 0.25);
      advance(s, h); left -= h;
      if (s.t >= s.month + 1 - 1e-9) { s.t = s.month + 1; s.month++; monthly(s); }
    }
  }
  function advance(s, h) {
    for (const p of s.players) {
      const r = rates(s, p); for (const k of RES) p.res[k] += r[k] * h;
      p.th += (TAU * h) / period(p.a);
    }
    s.t += h;
    // missions
    for (const m of s.missions.slice()) {
      if (m.phase === 'out' && s.t >= m.t1) arrive(s, m);
      else if (m.phase === 'burn') burnStep(s, m, h);
      else if (m.phase === 'back' && s.t >= m.t1) { const p = s.players[m.owner]; for (const k in m.ships) p.ships[k] += m.ships[k]; s.missions.splice(s.missions.indexOf(m), 1); }
    }
    for (const c of s.convoys.slice()) if (s.t >= c.t1) { s.players[c.to].res[c.res] += c.amount; s.convoys.splice(s.convoys.indexOf(c), 1); }
  }
  function sendHome(s, m) {
    const p = s.players[m.owner];
    if (!count(m.ships)) { s.missions.splice(s.missions.indexOf(m), 1); return; }
    const from = m.target === 'horizon' ? [Math.cos(m.t1) * C.ringR, Math.sin(m.t1) * C.ringR] : worldPos(s.worlds[m.target], s.t);
    const d = dist(from, homePos(p, s.t, s)), t1 = s.t + Math.max(0.25, d / speed(p));
    Object.assign(m, { phase: 'back', from, t0: s.t, t1, to: homePos(p, t1, s) });
  }
  function arrive(s, m) {
    const p = s.players[m.owner];
    if (m.raid) { raidArrive(s, m); return; }
    if (m.target === 'horizon') { ringArrive(s, m); return; }
    const w = s.worlds[m.target];
    if (m.joint) {
      m.phase = 'wait';
      const c = s.calls.find((x) => x.id === m.joint), all = s.missions.filter((x) => x.joint === m.joint);
      if (all.some((x) => x.phase === 'out')) return;
      if (c) s.calls.splice(s.calls.indexOf(c), 1); s.stats.joint++;
      const res = w.nest ? resolveStrike(s, w, all.map((x) => ({ p: s.players[x.owner], m: x }))) : { won: true };
      if (res.won) s.stats.jointWon++;
      for (const x of all) { x.joint = null; afterFight(s, x, res.won); }
      return;
    }
    if (w.owner >= 0 || (w.rights && w.rights.p !== p.id && w.rights.until > s.t)) { log(s, 'launch', `${p.name}'s fleet finds ${w.name} already taken and turns home.`, { p: p.id }); sendHome(s, m); return; }
    let won = true;
    if (hostile(s, w) > 0) {
      if (attackOf(p, m.ships) <= 0) { log(s, 'launch', `${p.name}'s ships find ${w.name} infested and turn home.`, { p: p.id }); sendHome(s, m); return; }
      s.stats.solo++; won = resolveStrike(s, w, [{ p, m }]).won;
    }
    afterFight(s, m, won);
  }
  function afterFight(s, m, won) {
    const w = s.worlds[m.target], p = s.players[m.owner];
    const mine = !w.rights || w.rights.p === p.id || w.rights.until <= s.t;
    if (won && mine && w.owner < 0 && w.blight > 0 && m.ships.lantern > 0) { m.phase = 'burn'; w.burning = p.id; return; }
    if (won && mine && w.owner < 0 && w.blight <= 0 && m.ships.tender > 0) claim(s, m, w);
    sendHome(s, m);
  }
  function burnStep(s, m, h) {
    const w = s.worlds[m.target], p = s.players[m.owner];
    w.blight = Math.max(0, w.blight - ((m.ships.lantern * C.burn * TIER[tierOf(p, 'lantern')]) / (0.6 + 0.2 * w.depth)) * h);
    if (w.blight <= 0) {
      w.burning = null; w.beaten = false; log(s, 'burn', `${p.name}'s Lanterns burn ${w.name} clean.`, { p: p.id, w: w.id });
      if (m.ships.tender > 0 && w.owner < 0) claim(s, m, w);
      sendHome(s, m);
    }
  }
  function claim(s, m, w) {
    const p = s.players[m.owner]; m.ships.tender--; w.owner = p.id; w.rights = null; w.beaten = false; w.blight = 0; p.st.claimsEver++;
    log(s, 'claim', `${p.name} claims ${w.name} in ${RINGS.find((r) => r.key === w.ring).name} (+${w.depth}).`, { p: p.id, w: w.id });
  }
  function ringArrive(s, m) {
    const p = s.players[m.owner];
    const live = s.worlds.filter((w) => w.ring === 'furnace' && w.nest);
    const amb = Math.round(live.reduce((x, w) => x + 0.25 * nestStrength(s, w), 0));
    let ok = true;
    if (amb > 0) {
      const P = attackOf(p, m.ships) + defenceOf(p, m.ships);
      ok = P >= amb; lose(s, m.ships, lossFrac(P, amb, m.ships.warden || 0), ok ? { ringwright: 1 } : null);
      if (!ok) m.ships.ringwright = 0;
      log(s, 'battle', ok ? `${p.name}'s escort fights off a Furnace ambush (${Math.round(P)} against ${amb}).` : `A Furnace ambush destroys ${p.name}'s Ringwrights (${Math.round(P)} against ${amb}).`, { p: p.id, won: ok });
    }
    let n = Math.min(m.ships.ringwright || 0, C.segments - s.segments);
    for (; n > 0; n--) { m.ships.ringwright--; s.segments++; p.segments++; s.segOwner.push(p.id); s.hunger = Math.max(0, s.hunger - C.hungerSegment); log(s, 'ring', `${p.name} lights segment ${s.segments} of the Lantern Ring.`, { p: p.id }); }
    m.ships.ringwright = 0;
    sendHome(s, m);
    if (s.segments >= C.segments) end(s, 'ring');
  }
  function raidArrive(s, m) {
    const p = s.players[m.victim], D = homeDefence(p), R = m.strength;
    s.stats.raids++;
    const home = p.ships, wards = home.warden || 0;
    if (D >= R) { lose(s, home, lossFrac(D, R, wards), { skiff: 1, tender: 1, ringwright: 1 }); s.stats.raidsWon++; log(s, 'raid', `${p.name} beats off a raid from ${s.worlds[m.from].name} (${Math.round(D)} against ${R}).`, { p: p.id, won: true }); }
    else {
      lose(s, home, lossFrac(D, R, wards), { ringwright: 1 });
      const dmg = Math.round(Math.min(C.raidDamage, (40 * (R - D)) / R)); p.integrity = Math.max(0, p.integrity - dmg); p.st.minIntegrity = Math.min(p.st.minIntegrity, p.integrity);
      for (const r of RES) p.res[r] *= 0.9;
      log(s, 'raid', `A raid from ${s.worlds[m.from].name} breaks through at ${p.name} (${Math.round(D)} against ${R}): −${dmg} integrity.`, { p: p.id, won: false });
      if (p.integrity <= 0 && !p.fallen) { p.fallen = true; log(s, 'fall', `${p.name} has fallen. Its people hold on, but it makes a fraction of what it did.`, { p: p.id }); }
    }
    s.missions.splice(s.missions.indexOf(m), 1);
  }
  function monthly(s) {
    const T = s.t;
    // the Scourge: Blight grows, spores spread along close passes, worlds at full Blight become Nests
    for (const w of s.worlds) {
      if (w.stun > 0) { w.stun--; continue; }
      if (w.owner < 0 && w.blight > 0 && !w.nest && w.burning == null) w.blight = Math.min(1, w.blight + C.blightGrow * w.depth * (0.4 + s.hunger / 150));
      if (w.owner >= 0) w.blight = Math.max(0, w.blight - 0.05);
      if (w.wound > 0) w.wound = Math.max(0, w.wound - 0.1);
    }
    const pos = s.worlds.map((w) => worldPos(w, T));
    for (const a of s.worlds) if (a.blight > 0.5) for (const b of s.worlds) {
      if (a === b || b.nest || b.burning != null) continue;
      if (dist(pos[a.id], pos[b.id]) < C.sporeRange) b.blight = Math.min(1, b.blight + C.spore * (b.owner >= 0 ? 0.5 : 1));
    }
    for (const w of s.worlds) {
      if (w.owner >= 0 && w.blight >= C.claimLoss) { log(s, 'lost', `${s.players[w.owner].name} loses ${w.name} to the Blight.`, { p: w.owner, w: w.id }); w.owner = -1; w.beaten = false; }
      if (!w.nest && w.blight >= 1 && w.burning == null && w.stun <= 0) { w.nest = true; w.beaten = false; w.rights = null; log(s, 'nest', `${w.name} becomes a Nest.`, { w: w.id }); }
      if (w.rights && w.rights.until <= T) w.rights = null;
    }
    const nests = s.worlds.filter((w) => w.nest);
    s.hunger += nests.length * C.hungerPerNest;
    // raids launch at close passes, at a home in reach (the nearest if two are)
    for (const w of nests) {
      if (--w.raidCd > 0) continue;
      const rr = C.raidRange0 + C.raidRangeDepth * w.depth, cands = [];
      for (const p of s.players) if (!p.fallen) { const d = dist(pos[w.id], homePos(p, T, s)); if (d < rr) cands.push({ p, d }); }
      if (!cands.length) continue;
      const pick = cands.sort((a, b) => a.d - b.d)[0];
      const strength = Math.round(nestStrength(s, w) * C.raidFrac * (1 + s.hunger / 120)), t1 = T + Math.max(0.4, pick.d / C.raidSpeed);
      s.missions.push({ id: s.nextId++, raid: true, owner: -1, from: w.id, victim: pick.p.id, strength, ships: {}, t0: T, t1, phase: 'out', fromPos: pos[w.id], to: homePos(pick.p, t1, s) });
      w.raidCd = C.raidCooldown;
      log(s, 'raidwarn', `Raiders leave ${w.name} for ${pick.p.name} (strength ${strength}, arriving in ${((m) => m === 1 ? '1 month' : m + ' months')(Math.max(1, Math.round((t1 - T) * 4) / 4))}).`, { p: pick.p.id, w: w.id });
    }
    // orbits sink; the Scourge's Hunger pulls harder, lit Ring segments ease it
    for (const p of s.players) {
      const rate = (C.decayBase + C.decayHunger * s.hunger) * (1 - 0.08 * s.segments) * (p.tech.thrusters ? 0.7 : 1) * (p.perks.decay ? 0.85 : 1);
      p.a -= rate; p.integrity = Math.min(100, p.integrity + (p.fallen ? 0 : 4));
    }
    // joint strikes muster
    for (const c of s.calls.slice()) if (T >= c.muster && !c.launched) muster(s, c);
    // offers to people expire; the CPU that made one takes its goods back
    for (const o of s.offers.slice()) if (T >= o.until) answerOffer(s, o.to, o.id, false);
    if (s.month === 24) s.stats.leaderAt24 = leader(s);
    // CPUs and standing orders
    for (let k = 0; k < 4; k++) { const p = s.players[(s.month + k) % 4]; if (!p.human) cpuThink(s, p); else standing(s, p); } // turns rotate, so nobody always trades first
    // shared loss
    if (s.hunger >= C.hungerMax) end(s, 'hunger');
    else if (s.players.filter((p) => p.fallen).length >= 2) end(s, 'homes');
    else if (s.players.some((p) => homeR(p) < C.horizonLoss)) end(s, 'horizon');
    else if (s.month >= C.months) end(s, 'time');
  }
  function muster(s, c) {
    s.calls.splice(s.calls.indexOf(c), 1);
    const w = s.worlds[c.target], ids = Object.keys(c.commits).map(Number);
    if (!w.nest) { for (const id of ids) uncommitTo(s, id, c); log(s, 'call', `The strike on ${w.name} is called off: it is no longer a Nest.`); return; }
    // the table sees the total at the muster (never who brought what): a strike well short of the Nest stands down
    const total = ids.reduce((a, id) => a + attackOf(s.players[id], c.commits[id], true), 0), E = nestStrength(s, w);
    if (total < C.musterMin * E) { for (const id of ids) uncommitTo(s, id, c); log(s, 'call', `The strike on ${w.name} stands down: ${Math.round(total)} mustered against a Nest of ${E}.`, { w: w.id }); return; }
    const launched = [];
    for (const id of ids) {
      const p = s.players[id], ships = c.commits[id];
      const r = distTo(s, p, c.target) <= range(p) && p.res.ice >= fuelFor(s, p, ships, c.target) ? launch(s, id, c.target, ships, { joint: c.id, fromCall: true }) : { ok: false };
      if (r.ok) launched.push(id); else { for (const k in ships) p.ships[k] += ships[k]; log(s, 'call', `${p.name} can't reach ${w.name} at the muster (out of reach or short of fuel).`, { p: id }); }
    }
    if (!launched.length) { log(s, 'call', `Nobody launches against ${w.name}.`); return; }
    s.calls.push(c); c.commits = {}; c.launched = true; // stays listed until the battle, so arrivals can find it
    log(s, 'call', `The strike on ${w.name} launches: ${launched.map((id) => s.players[id].name).join(', ')}.`, { w: w.id });
  }
  function uncommitTo(s, id, c) { const p = s.players[id]; for (const k in c.commits[id]) p.ships[k] += c.commits[id][k]; }
  function end(s, why) {
    if (s.over) return;
    const won = why === 'ring';
    s.over = { won, why, month: s.month };
    const sc = s.players.map((p) => ({ id: p.id, ...score(s, p) }));
    s.over.scores = sc;
    s.over.winner = won ? sc.slice().sort((a, b) => b.total - a.total)[0].id : -1;
    log(s, 'end', won ? `The last segment lights. The Lantern Ring closes around the Horizon, and the Scourge burns away. ${s.players[s.over.winner].name} holds the most of the system.` : { hunger: 'The Scourge\'s Hunger fills. The dark swallows the system, and nobody wins.', homes: 'Two homes have fallen. The others cannot hold alone, and nobody wins.', horizon: 'A home sinks past the Furnace into the dark. Nobody wins.', time: 'The third year ends with the Ring unfinished. The dark closes, and nobody wins.' }[why]);
  }

  /* ---------- forecasts (for the calendar and for CPUs) ---------- */
  function forecast(s, p, months = 4) {
    const out = [];
    for (const m of s.missions) if (m.raid && m.victim === p.id) out.push({ kind: 'raid', t: m.t1, strength: m.strength, from: m.from, certain: true });
    for (const w of s.worlds) if (w.nest) {
      const rr = C.raidRange0 + C.raidRangeDepth * w.depth;
      for (let k = Math.max(1, w.raidCd); k <= months; k++) {
        const t = s.month + k, d = dist(worldPos(w, t), homePos(p, t, s));
        if (d < rr) { out.push({ kind: 'raid', t: t + d / C.raidSpeed, strength: Math.round(nestStrength(s, w) * C.raidFrac * (1 + (s.hunger + k * 4) / 120)), from: w.id, certain: false }); break; }
      }
    }
    for (const c of s.calls) if (c.commits && Object.keys(c.commits).length + 1) out.push({ kind: 'muster', t: c.muster, call: c.id, target: c.target });
    return out.sort((a, b) => a.t - b.t);
  }
  const threatWithin = (s, p, months) => forecast(s, p, months).filter((e) => e.kind === 'raid' && e.t <= s.t + months).reduce((a, e) => Math.max(a, e.strength), 0);

  /* ---------- standing orders for a person ---------- */
  function standing(s, p) {
    if (p.tech.autoGuard) { const th = threatWithin(s, p, 2); let n = 0; while (homeDefence(p) < th && n++ < 6 && buy(s, p.id, 'warden').ok); }
    if (p.tech.autoMine) { let n = 0; while (n++ < 3) { const c = shipCost(s, p, 'skiff'); if (RES.every((r) => p.res[r] - (c[r] || 0) >= 25) && buy(s, p.id, 'skiff').ok) continue; break; } }
  }

  /* ---------- CPU ---------- */
  const TECH_ORDER = ['engines', 'ring', 'plating', 'lenses', 'yard', 'mining', 'wings', 'engines2', 'thrusters', 'forge3'];
  // CPUs split what they hold into budgets (economy, fleet, technology), so no part of the empire starves the rest
  function budgets(s, p) {
    const m = s.month, b = m < 8 ? { eco: 0.42, mil: 0.33, tech: 0.25, ring: 0 } : m < 22 ? { eco: 0.27, mil: 0.36, tech: 0.17, ring: 0.2 } : { eco: 0.1, mil: 0.4, tech: 0.15, ring: 0.35 };
    if (!p.tech.ring) { b.tech += b.ring; b.ring = 0; } // until it can build Ringwrights, the Ring's share saves for Ring geometry
    return b;
  }
  function cpuThink(s, p) {
    if (s.over) return;
    const garrison = Math.max(threatWithin(s, p, 3) * 1.1, 4 + s.month * 0.6);
    // 1. defence first, from everything held: Wardens (or Darts) until the coming raid is covered
    for (let n = 0; homeDefence(p) < garrison && n < 6; n++) {
      if (buy(s, p.id, 'warden').ok || buy(s, p.id, 'dart').ok) continue;
      const need = deficit(p, shipCost(s, p, 'warden')); if (need) cpuTrade(s, p, need); break;
    }
    // 2. answer joint calls
    for (const c of s.calls) if (c.caller !== p.id && !c.commits[p.id] && s.month < c.muster && !c.said[p.id]) cpuCommit(s, p, c, garrison);
    // 3. strikes and claims
    const targets = cpuTargets(s, p, garrison);
    for (const g of targets) if (g.go) launch(s, p.id, g.w.id, g.ships);
    const plan = targets.find((g) => !g.go);
    // 4. shopping by budget
    const B = budgets(s, p), skiffGoal = Math.min(24, 6 + Math.floor(s.month * 0.6));
    const wardDef = homeDefence(p) - defenceOf(p, { dart: p.ships.dart, sunbreaker: p.ships.sunbreaker });
    const lists = {
      mil: [...(wardDef < garrison ? ['warden'] : []), ...(plan ? plan.need : []), ...(p.tech.yard && p.ships.sunbreaker < 1 + Math.floor(s.month / 8) ? ['sunbreaker'] : []), ...(p.ships.tender < 1 && s.month > 2 ? ['tender'] : []), ...(p.ships.lantern < 2 + Math.floor(s.month / 10) && s.month > 5 ? ['lantern'] : []), 'dart', 'dart', 'dart', 'dart', 'dart', 'dart'],
      eco: p.ships.skiff < skiffGoal ? ['skiff', 'skiff', 'skiff'] : [],
      tech: [], ring: [],
    };
    // technology and the Ring share a budget: a CPU behind a steady pace of learning saves for the tech first
    const ringWant = cpuRing(s, p, garrison);
    const tech = TECH_ORDER.find((id) => !p.tech[id] && (!TECH[id].req || p.tech[TECH[id].req]) && !(id === 'ring' && s.month < 8) && !(id === 'yard' && s.month < 5));
    if (tech) lists.tech.push({ tech });
    if (ringWant) lists.ring.push(ringWant, ringWant);
    if (!lists.eco.length) B.mil += B.eco;
    // each budget is a share of what the stock is worth; an item it can pay for but lacks one good for is traded for
    // wallets: each month's income is split between the budgets and saved, so a dear technology can be saved for
    let traded = 0;
    const v = values(s), worth = (o) => RES.reduce((a, r) => a + (o[r] || 0) * v[r], 0), total = worth(p.res);
    const W = p.wallet || (p.wallet = { eco: total * 0.45, mil: total * 0.35, tech: total * 0.2, ring: 0 }), inc = worth(rates(s, p));
    for (const b in W) W[b] += inc * B[b];
    const sum = W.eco + W.mil + W.tech + W.ring; if (sum > total) for (const b in W) W[b] *= total / sum;
    for (const b of ['ring', 'tech', 'mil', 'eco']) {
      for (const x of lists[b]) {
        const isTech = typeof x === 'object', cost = isTech ? techCost(s, p, x.tech) : shipCost(s, p, x), cw = worth(cost);
        if (cw > W[b] + 1e-9) break;
        if (afford(p, cost)) { const r = isTech ? buyTech(s, p.id, x.tech) : buy(s, p.id, x); if (r.ok) { W[b] -= cw; continue; } }
        const need = deficit(p, cost);
        if (need && traded < 2) { cpuTrade(s, p, need); traded++; }
        break;
      }
    }
    // 5. call joint strikes on Nests that threaten or pay
    cpuCalls(s, p, garrison);
    // 6. lift the orbit when it gets deep
    if (homeR(p) < 10 && p.res.ice > boostCost(p) + 30) boost(s, p.id);
  }
  function spare(s, p, garrison) { // ships that can leave: Darts and Sunbreakers stay home only to fill a gap the Wardens leave
    const out = { lantern: p.ships.lantern, tender: p.ships.tender, ringwright: 0 };
    let gap = garrison - (homeDefence(p) - defenceOf(p, { dart: p.ships.dart, sunbreaker: p.ships.sunbreaker }));
    for (const k of ['dart', 'sunbreaker']) { const d = SHIPS[k].def * TIER[tierOf(p, k)]; let keep = 0; while (gap > 0 && keep < p.ships[k]) { keep++; gap -= d; } out[k] = p.ships[k] - keep; }
    return out;
  }
  function cpuTargets(s, p, garrison) {
    const sp = spare(s, p, garrison), myA = attackOf(p, sp), res = [];
    const busy = new Set(s.missions.filter((m) => m.owner === p.id && !m.raid).map((m) => m.target));
    for (const w of s.worlds) {
      if (w.owner >= 0 || busy.has(w.id) || (w.rights && w.rights.p !== p.id && w.rights.until > s.t) || s.calls.some((c) => c.target === w.id)) continue;
      const d = distTo(s, p, w.id); if (d > range(p) + 3) continue;
      const E = hostile(s, w), needA = E * 1.25;
      if (w.nest && myA < needA) continue; // Nests that need help are called, not attempted
      const burnNeed = w.blight > 0 ? Math.max(1, Math.ceil((w.blight * (0.6 + 0.2 * w.depth)) / (C.burn * TIER[tierOf(p, 'lantern')] * 3))) : 0;
      const value = w.depth * 3 + Object.values(YIELD[w.type]).reduce((a, b) => a + b, 0) * C.depthMult(w.depth) - d * 0.15 - E * 0.05;
      res.push({ w, d, E, needA, burnNeed, value });
    }
    res.sort((a, b) => b.value - a.value);
    const out = [];
    for (const g of res.slice(0, 2)) {
      const ships = {}; let a = 0;
      for (const k of ['sunbreaker', 'dart']) { while ((sp[k] || 0) > (ships[k] || 0) && a < g.needA) { ships[k] = (ships[k] || 0) + 1; a += SHIPS[k].atk * TIER[tierOf(p, k)] * (g.w.nest && k === 'sunbreaker' ? 1.5 : 1); } }
      const need = [];
      if (a < g.needA) need.push('dart', 'dart');
      if (g.burnNeed) { if ((sp.lantern || 0) >= g.burnNeed) ships.lantern = g.burnNeed; else need.push('lantern'); }
      if (sp.tender >= 1) ships.tender = 1; else need.push('tender');
      const inReach = g.d <= range(p), fuel = fuelFor(s, p, ships, g.w.id);
      const go = !need.length && inReach && p.res.ice >= fuel;
      if (go) for (const k in ships) sp[k] -= ships[k];
      out.push({ ...g, ships, need, go });
      if (!go) break;
    }
    return out;
  }
  // what the rest of the table could plausibly bring to a strike, judged from what anyone can see: fleets and reach
  function expectedHelp(s, p, wid, t) { let x = 0; for (const q of s.players) if (q !== p && !q.fallen && distTo(s, q, wid, t) <= range(q) - 1) x += strikeForce(s, q) * 0.55 * (0.6 + q.coop * 0.5); return x; }
  function cpuCommit(s, p, c, garrison) {
    const w = s.worlds[c.target], E = nestStrength(s, w);
    if (distTo(s, p, c.target, c.muster) > range(p) - 1) { c.said[p.id] = 'out of reach'; return; }
    const threat = forecast(s, p, 6).some((e) => e.kind === 'raid' && e.from === w.id) ? 0.35 : 0;
    const urgency = (s.hunger / C.hungerMax) * 0.6 + threat + 0.15;
    const share = clamp(p.coop * (0.9 + urgency), 0.5, 1);
    const sp = spare(s, p, garrison * 0.8), ships = {};
    for (const k of ['sunbreaker', 'dart']) ships[k] = Math.round((sp[k] || 0) * share);
    if (p.coop > 0.6 && p.ships.warden > 2) ships.warden = 1;
    const myA = attackOf(p, ships, true);
    if (myA + expectedHelp(s, p, c.target, c.muster) < E * 0.85 && urgency < 0.7) { c.said[p.id] = 'too strong for us'; return; }
    // a CPU that could be the biggest contributor brings Lanterns and a Tender to finish the job
    if (myA > E * 0.35 && sp.lantern) ships.lantern = Math.min(sp.lantern, 3);
    if (myA > E * 0.35 && sp.tender) ships.tender = 1;
    if (!count(ships) || myA <= 0) { c.said[p.id] = 'nothing to spare'; return; }
    if (p.res.ice < fuelFor(s, p, ships, c.target, c.muster) + 4) { c.said[p.id] = 'short of fuel'; return; }
    commit(s, p.id, c.id, ships);
  }
  function cpuCalls(s, p, garrison) {
    if (s.calls.filter((c) => c.caller === p.id).length || s.calls.filter((c) => !c.launched).length >= 2) return;
    const sp = spare(s, p, garrison), myA = attackOf(p, { dart: Math.floor((sp.dart || 0) * 0.85), sunbreaker: sp.sunbreaker || 0 }, true);
    const tMuster = Math.ceil(s.t + 1.5);
    let best = null;
    for (const w of s.worlds) {
      if (!w.nest || s.calls.some((c) => c.target === w.id)) continue;
      if (distTo(s, p, w.id, tMuster) > range(p) - 2) continue;
      const E = nestStrength(s, w); if (myA < E * 0.25 || myA + expectedHelp(s, p, w.id, tMuster) < E * 0.95) continue;
      const threat = forecast(s, p, 6).some((e) => e.kind === 'raid' && e.from === w.id) ? 6 : 0;
      const v = w.depth * 2 + threat + (w.ring === 'furnace' && s.month > 16 ? 8 : 0) - (2 * E) / Math.max(myA, 1);
      if (!best || v > best.v) best = { w, v };
    }
    if (best) {
      const r = callJoint(s, p.id, best.w.id);
      if (r.ok) { const ships = {}; for (const k of ['sunbreaker', 'dart']) ships[k] = Math.floor((sp[k] || 0) * 0.85); if (sp.lantern) ships.lantern = Math.min(sp.lantern, 3); if (sp.tender) ships.tender = 1; if (count(ships)) commit(s, p.id, r.call.id, ships); }
    }
  }
  function cpuRing(s, p, garrison) {
    if (!p.tech.ring) return null;
    const left = C.segments - s.segments - s.missions.filter((m) => m.target === 'horizon').reduce((a, m) => a + (m.ships.ringwright || 0), 0);
    if (left <= 0) return null;
    const mine = p.segments + s.missions.filter((m) => m.owner === p.id && m.target === 'horizon').reduce((a, m) => a + (m.ships.ringwright || 0), 0);
    const late = s.month >= 26, fair = Math.ceil((C.segments * (0.15 + 0.25 * p.coop)) + (late ? 2 : 0));
    // send the Ringwrights waiting at home, with an escort big enough for the Furnace ambush
    if (p.ships.ringwright > 0) {
      const amb = s.worlds.filter((w) => w.ring === 'furnace' && w.nest).reduce((x, w) => x + 0.25 * nestStrength(s, w), 0);
      const sp = spare(s, p, garrison * 0.7), ships = { ringwright: Math.min(p.ships.ringwright, left) }; let P = defenceOf(p, ships);
      for (const k of ['sunbreaker', 'dart', 'warden']) { const avail = k === 'warden' ? Math.max(0, p.ships.warden - 2) : sp[k] || 0; let n = 0; while (n < avail && P < amb * 1.2) { n++; P += (SHIPS[k].atk + SHIPS[k].def) * TIER[tierOf(p, k)]; } if (n) ships[k] = n; }
      if (P >= amb * 1.1 || amb === 0 || (late && s.month >= 33)) launch(s, p.id, 'horizon', ships);
    }
    if (mine < fair || late) return s.month >= 10 ? 'ringwright' : null;
    return null;
  }
  function cpuTrade(s, p, need) {
    const v = values(s);
    for (const r in need) {
      const amt = Math.ceil(need[r] * 1.5 + 6);
      const pay = bestPayment(s, p, r);
      if (!pay) continue;
      const give = Math.ceil((amt * v[r] * (1 + C.dealMargin + (leader(s) === p.id ? C.leaderPremium : 0) + 0.02)) / v[pay]);
      if (p.res[pay] - give < reserveOf(s, p, pay) * 0.5) continue;
      // ask whoever has the most to spare first (usually the faction rich in it), then the next; the Exchange if nobody will
      const asks = s.players.filter((q) => q !== p && !q.fallen && !(q.human && s.offers.some((o) => o.from === p.id)) && q.res[r] - reserveOf(s, q, r) - amt > 0).sort((a, b) => b.res[r] - a.res[r]);
      let r1 = { ok: false };
      for (const q of asks) { r1 = propose(s, p.id, q.id, pay, give, r, amt); if (r1.ok) break; }
      if (!r1.ok) exchange(s, p.id, pay, Math.min(give, Math.floor(p.res[pay] - reserveOf(s, p, pay))), r);
    }
  }
  function bestPayment(s, p, not) { let best = null, bv = 0; const v = values(s); for (const r of RES) { if (r === not) continue; const x = (p.res[r] - reserveOf(s, p, r) * 1.5) * v[r]; if (x > bv) { bv = x; best = r; } } return best; }

  const api = { C, RES, VALUE, RINGS, FACTIONS, SHIPS, KINDS, TECH, TIER, DOCTRINES, YIELD, period, rng, create, step, buy, buyTech, boost, boostCost, launch, callJoint, commit, uncommit, exchange, exchangeQuote, propose, judge, answerOffer, rates, shipCost, techCost, owned, attackOf, defenceOf, homeDefence, totalAttack, nestStrength, hostile, values, score, leader, doctrineMet, worldPos, homePos, homeR, targetPos, distTo, range, speed, fuelFor, window, forecast, threatWithin, tierOf, describe, count, afford, lightFactor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.INWARD_SIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
