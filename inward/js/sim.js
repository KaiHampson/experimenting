/* Inward: the rules engine.
   Turn-based and concurrent: every turn all four factions plan at once (moves between planets and cards), then
   End turn resolves everything together. Pure JavaScript, seeded and DOM-free, so the same file runs the browser game
   (window.INWARD_SIM) and the Node bot playtests (module.exports).
   Mode: "Hold the line". Factions compete for claims, but the Scourge is shared: if it wins, everyone loses.
   Ships live on planets. Every Ship can do anything; where you put it is what it does: at home or on a world you hold
   it defends against raids, on a blighted world it fights and then burns the Blight off, at the Horizon it builds
   the Ring. The Settler is the one special hull: it claims a clean world. Everything else is a card. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- tunables (tuned with inward/tools/playtest.mjs: four CPUs, hundreds of games per change) ---------- */
  const C = {
    turns: 30, lap: 30, // a match is 30 turns; the Edge (and every home) goes round once in 30
    startShips: 2, startLight: 10,
    homeIncome: 5, worldIncome: [0, 2, 3, 3, 4, 5], // light a turn: your home, and a held world by depth
    shipCost: 5, shipGrow: 1.03, settlerCost: 9, settlerGrow: 1.3, // each Ship costs 3% more than the last; each Settler 30% more per world held
    atk: 2, def: 2, homeGuns: 4, worldGuns: 1,
    reach: 10, ringR: 4.2, // how far a fleet can go in one turn, from any planet; the Horizon is the Ring's edge
    // the Scourge: Nests feed the Hunger every turn; beating one, or lighting a segment, takes some away
    hungerMax: 150, hungerPerNest: 1.2, hungerClear: 10, hungerSegment: 6,
    blightGrow: 0.02, spore: 0.05, sporeRange: 7, beatenBlight: 0.6, burnShip: 0.11,
    nestBase: 8, nestDepth: 3, nestGrow: 0.04, nestHunger: 200,
    raidFrac: 0.3, raidRange: 9, raidCd: [3, 5], raidStart: 3, raidDamage: 25, raidLightLoss: 0.2,
    // the Lantern Ring: each segment needs this many Ships of work at the Horizon; live Furnace Nests ambush every crew
    segments: 8, segBase: 6, segStep: 1.5, ambushFrac: 0.3,
    // cards: a draft every 2 turns from turn 2; the lowest score picks first; a hand holds 5
    draftEvery: 2, draftRow: 5, handMax: 5, fxTurns: 3, rallyIn: 2, musterMin: 0.8,
    favourShare: 1 / 3, doctrinePoints: 4,
    noCards: 0, // test switch for the playtests: no drafts
  };

  const RINGS = [
    { key: 'furnace', name: 'the Furnace', r: 7, depth: 5 },
    { key: 'inner', name: 'the Inner Worlds', r: 10.5, depth: 4 },
    { key: 'belt', name: 'the Belt', r: 14, depth: 3 },
    { key: 'giants', name: 'the Giants', r: 18, depth: 2 },
    { key: 'edge', name: 'the Edge', r: 22, depth: 1 },
  ];
  const period = (r) => C.lap * Math.pow(r / 22, 1.5); // turns per lap
  // per ring: world types, names and starting Blight (1 = a Nest)
  const LAYOUT = {
    edge: { types: ['ice', 'ice', 'ice', 'ice'], names: ['Hoar', 'Sleet', 'Glim', 'Tallow'], blight: [0, 0.1, 0.15, 0.25] },
    giants: { types: ['gas', 'gas', 'moon', 'moon'], names: ['Bellows', 'Halo', 'Murk', 'Vane'], blight: [1, 0.25, 0.1, 0] },
    belt: { types: ['moon', 'moon', 'moon', 'moon'], names: ['Shale', 'Vesk', 'Cinder', 'Gravel'], blight: [1, 0.2, 0.3, 0.15] },
    inner: { types: ['garden', 'ruins', 'garden', 'ruins'], names: ['Old Mere', 'Tessel', 'Ashgarden', 'Lumen'], blight: [1, 0.5, 0.4, 0.2] },
    furnace: { types: ['lava', 'lava', 'lava'], names: ['Scorch', 'Ember', 'Crucible'], blight: [1, 1, 0.6] },
  };
  const FACTIONS = [
    { name: 'Rime', color: '#5ec8ff', world: 'ice', perk: 'reach', blurb: 'an ice world', perkText: 'Your fleets reach 4 further.' },
    { name: 'Forge', color: '#ff8a3d', world: 'moon', perk: 'cheap', blurb: 'a mining moon', perkText: 'Your Ships cost 20% less.' },
    { name: 'Corona', color: '#ffd23e', world: 'lava', perk: 'bright', blurb: 'a burning world', perkText: 'Your home makes 2 more light a turn.' },
    { name: 'Archive', color: '#59d98e', world: 'ruins', perk: 'lore', blurb: 'a ruin world', perkText: 'You start with a card, can hold 6, and draw an extra card every 6 turns.' },
  ];
  const DOCTRINES = {
    deep: { name: 'Deep reach', text: 'Hold a world in the Inner Worlds or the Furnace at the end' },
    lamp: { name: 'Lamplighter', text: 'Light 2 segments of the Lantern Ring' },
    neighbour: { name: 'Good neighbour', text: 'Help beat 2 Nests that someone else claims' },
    path: { name: 'Pathfinder', text: 'Hold worlds in 3 different rings at the end' },
    iron: { name: 'Iron home', text: 'Never let your home fall below half integrity' },
    wide: { name: 'Wide', text: 'Hold 4 worlds at the end' },
  };
  // the deck: 40 cards of 17 kinds. Each says exactly what it does. `need` is what you drag it onto:
  // mine = one of your planets, world = a blighted world in reach, nest = a Nest in reach; none = anywhere on the board
  const CARDS = {
    shipwrights: { name: 'Shipwrights', n: 3, kind: 'fleet', need: 'mine', text: 'Gain 3 Ships on one of your planets.' },
    charter: { name: 'Settler Charter', n: 3, kind: 'fleet', need: 'mine', text: 'Gain 1 Settler on one of your planets.' },
    hymn: { name: 'Battle Hymn', n: 3, kind: 'fleet', text: 'This turn, your Ships fight at +50%: in battles, against raids and at the Horizon.' },
    tailwind: { name: 'Tailwind', n: 2, kind: 'fleet', text: 'This turn, your fleets reach 6 further.' },
    windfall: { name: 'Windfall', n: 3, kind: 'economy', text: 'Gain 15 light.' },
    tribute: { name: 'Tribute', n: 2, kind: 'economy', text: 'Each rival gives you 4 light.' },
    seam: { name: 'Rich Seam', n: 3, kind: 'economy', text: 'For 3 turns, your planets make 50% more light.' },
    shield: { name: 'Shield Wall', n: 3, kind: 'defence', text: 'For 3 turns, your Ships count double when they defend against raids.' },
    beacon: { name: 'False Beacon', n: 2, kind: 'defence', text: 'Every raid aimed at you this turn turns back.' },
    flare: { name: 'Flare', n: 2, kind: 'scourge', need: 'world', text: 'Burn all Blight off a world in your reach (not a Nest, not held). Only you may claim it for 3 turns.' },
    sappers: { name: 'Sappers', n: 2, kind: 'scourge', need: 'nest', text: 'A Nest in your reach loses half its strength. It heals 10% a turn.' },
    eclipse: { name: 'Eclipse', n: 2, kind: 'scourge', text: 'The Hunger falls by 12.' },
    ringplans: { name: 'Ring Plans', n: 2, kind: 'scourge', text: 'This turn, each of your Ships that reaches the Horizon does the work of 2.' },
    plating: { name: 'Hull Plating', n: 2, kind: 'tech', up: true, text: 'Upgrade: your Ships attack and defend at +50% for the rest of the match.' },
    engines: { name: 'Ion Engines', n: 2, kind: 'tech', up: true, text: 'Upgrade: your fleets reach 4 further for the rest of the match.' },
    lens: { name: 'Lens Arrays', n: 2, kind: 'tech', up: true, text: 'Upgrade: your Ships burn Blight twice as fast for the rest of the match.' },
    drydock: { name: 'Drydock', n: 2, kind: 'tech', up: true, text: 'Upgrade: Ships and Settlers cost you 25% less for the rest of the match.' },
  };
  // the three basic cards every player always holds; they are never used up
  const BASICS = {
    build: { name: 'Build a Ship', kind: 'basic', need: 'mine', text: 'A new Ship on one of your planets. It can move this turn.' },
    settle: { name: 'Build a Settler', kind: 'basic', need: 'mine', text: 'A new Settler on one of your planets. It claims a clean world it reaches.' },
    rally: { name: 'Rally', kind: 'basic', need: 'nest', text: 'Call a joint strike on a Nest in your reach. Ships that reach it in the next 2 turns fight it together.' },
  };
  const TUTORIAL_ROW = ['shipwrights', 'windfall', 'charter', 'hymn', 'seam'];

  /* ---------- setup ---------- */
  function create(o = {}) {
    const seed = o.seed == null ? 1 : o.seed, R = rng(seed * 7919 + 13);
    const s = { seed, R, C, t: 0, over: null, worlds: [], players: [], raids: [], rallies: [], log: [], hunger: 0, segments: 0, ring: { prog: 0, by: {} }, segOwner: [], nextId: 1,
      tutorial: !!o.tutorial, deck: [], discard: [], draft: null, report: null,
      stats: { battles: 0, battlesWon: 0, joint: 0, jointWon: 0, raids: 0, raidsHeld: 0, nestsBeaten: 0, nestsBorn: 0, claims: 0, cards: 0, drafts: 0, rallies: 0, leaderAt20: -1, shipsBuilt: 0, ringShips: 0 } };
    const rot = R() * TAU;
    const humans = new Set(o.humans || []);
    const docs = shuffle(s, Object.keys(DOCTRINES)); // Fisher-Yates: a random sort comparator differs between browsers
    FACTIONS.forEach((f, i) => {
      const p = {
        id: i, key: 'h' + i, name: f.name, color: f.color, world: f.world, perk: f.perk, human: humans.has(i),
        th0: rot + (i * TAU) / 4, a: 24, integrity: 100, fallen: false,
        light: C.startLight, at: { ['h' + i]: { ship: C.startShips, settler: 0 } }, orders: [],
        up: {}, fx: {}, hand: [], favour: 0, segments: 0, doctrine: docs[i], built: 0,
        st: { helps: 0, minIntegrity: 100, claimsEver: 0, cardsPlayed: 0, battlesWon: 0, ringShips: 0 }, perks: {},
      };
      s.players.push(p);
    });
    for (const ring of RINGS) {
      const L = LAYOUT[ring.key], n = L.types.length, off = ring.key === 'edge' ? rot + 0.36 : R() * TAU;
      const order = shuffle(s, L.blight.slice());
      for (let k = 0; k < n; k++) {
        const b = order[k];
        s.worlds.push({ id: s.worlds.length, key: 'w' + s.worlds.length, name: L.names[k], type: L.types[k], ring: ring.key, depth: ring.depth, r: ring.r, T: period(ring.r),
          th0: off + (k * TAU) / n + (ring.key === 'edge' ? 0 : (R() - 0.5) * 0.3), blight: b, nest: b >= 1, beaten: false, wound: 0, owner: -1, rights: null,
          raidCd: C.raidStart + Math.floor(R() * 3) });
      }
    }
    if (s.tutorial) for (const w of s.worlds) w.raidCd = Math.max(w.raidCd, 6); // a quiet start to learn in
    for (const id in CARDS) for (let k = 0; k < CARDS[id].n; k++) s.deck.push(id);
    shuffle(s, s.deck);
    for (const p of s.players) {
      if (p.perk === 'lore') { const c = drawCard(s); if (c) p.hand.push(c); }
      if (p.human && o.perks) applyPerks(s, p, o.perks);
    }
    log(s, 'story', 'The four homes wake at the Edge. Something in the dark at the centre is feeding.');
    return s;
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(s.R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function applyPerks(s, p, k) {
    p.perks = Object.assign({}, k);
    if (k.ship) add(p, p.key, 'ship', 1);
    if (k.settler) add(p, p.key, 'settler', 1);
    if (k.card) { const c = drawCard(s); if (c) p.hand.push(c); }
    if (k.light) p.light += 6;
  }
  const log = (s, kind, text, extra) => { const e = Object.assign({ t: s.t, kind, text }, extra || {}); s.log.push(e); if (s.log.length > 500) s.log.shift(); if (s.report) s.report.events.push(e); return e; };

  /* ---------- places: worlds ('w3'), homes ('h1') and the Horizon ('hz') ---------- */
  function place(s, key) {
    if (key === 'hz') return { key, kind: 'horizon', name: 'the Horizon' };
    const n = +key.slice(1);
    return key[0] === 'h' ? s.players[n] : s.worlds[n];
  }
  const isHome = (key) => key[0] === 'h' && key !== 'hz';
  function posOf(s, key, t = s.t) {
    if (key === 'hz') return [0, 0];
    const x = place(s, key);
    if (isHome(key)) { const th = x.th0 + (TAU * t) / C.lap; return [Math.cos(th) * x.a, Math.sin(th) * x.a]; }
    const th = x.th0 + (TAU * t) / x.T; return [Math.cos(th) * x.r, Math.sin(th) * x.r];
  }
  function distBetween(s, a, b, t = s.t) {
    if (a === 'hz' || b === 'hz') { const o = a === 'hz' ? b : a, q = posOf(s, o, t); return Math.max(0, Math.hypot(q[0], q[1]) - C.ringR); }
    const p = posOf(s, a, t), q = posOf(s, b, t); return Math.hypot(p[0] - q[0], p[1] - q[1]);
  }
  // the turn being planned or resolved: one-turn cards count while their turn resolves, and lasting ones run 3 resolutions
  const nowT = (s) => (s.report ? s.report.t : s.t);
  const fxOn = (s, p, k) => (p.fx[k] || 0) > nowT(s);
  const reachOf = (s, p) => C.reach + (p.perk === 'reach' ? 4 : 0) + (p.up.engines ? 4 : 0) + (p.fx.tailwind === nowT(s) ? 6 : 0);
  const placeName = (s, key) => place(s, key).name + (isHome(key) ? "'s home" : '');
  // your planets: your home (unless it has fallen) and the worlds you hold
  function planetsOf(s, p) { const out = []; if (!p.fallen) out.push(p.key); for (const w of s.worlds) if (w.owner === p.id) out.push(w.key); return out; }
  const held = (s, p) => s.worlds.filter((w) => w.owner === p.id).length;

  /* ---------- ships on planets ---------- */
  const KINDS = ['ship', 'settler'];
  function add(p, key, k, n) { const a = (p.at[key] = p.at[key] || { ship: 0, settler: 0 }); a[k] += n; if (!a.ship && !a.settler) delete p.at[key]; }
  const at = (p, key) => p.at[key] || { ship: 0, settler: 0 };
  // what is still free to move from a place this turn, after the orders already given
  function free(p, key) { const a = at(p, key), o = { ship: a.ship, settler: a.settler }; for (const x of p.orders) if (x.from === key) { o.ship -= x.ship; o.settler -= x.settler; } return o; }
  function ownedShips(p) { let n = 0; for (const k in p.at) n += p.at[k].ship; return n; }
  function ownedSettlers(p) { let n = 0; for (const k in p.at) n += p.at[k].settler; return n; }
  const shipAtk = (p) => C.atk * (p.up.plating ? 1.5 : 1), shipDef = (p) => C.def * (p.up.plating ? 1.5 : 1);
  const hymn = (s, p) => (p.fx.hymn === nowT(s) ? 1.5 : 1);
  function shipCost(s, p) { return Math.ceil(C.shipCost * Math.pow(C.shipGrow, ownedShips(p)) * (p.perk === 'cheap' ? 0.8 : 1) * (p.up.drydock ? 0.75 : 1)); }
  function settlerCost(s, p) { return Math.ceil(C.settlerCost * Math.pow(C.settlerGrow, held(s, p) + ownedSettlers(p)) * (p.up.drydock ? 0.75 : 1)); }
  function income(s, p) {
    const ps = planetsOf(s, p);
    let x = 0; for (const k of ps) x += isHome(k) ? C.homeIncome : C.worldIncome[place(s, k).depth];
    if (p.perk === 'bright' && !p.fallen) x += 2;
    if (fxOn(s, p, 'seam')) x *= 1.5;
    return Math.round(x);
  }
  // defence of one of your planets against a raid: its guns plus every Ship of yours on it
  function defenceAt(s, p, key, extra = 0) {
    const guns = isHome(key) ? C.homeGuns : C.worldGuns;
    return guns + (at(p, key).ship + extra) * shipDef(p) * (fxOn(s, p, 'shield') ? 2 : 1) * hymn(s, p);
  }

  /* ---------- the Scourge's numbers ---------- */
  function nestStrength(s, w) { return Math.round((C.nestBase + C.nestDepth * w.depth) * (1 + C.nestGrow * s.t) * (1 + s.hunger / C.nestHunger) * (1 - w.wound)); }
  function hostile(s, w) {
    if (!w || w.kind === 'horizon' || w.owner == null) return 0;
    if (w.nest) return nestStrength(s, w);
    if (w.blight > 0 && !w.beaten && w.owner < 0) return Math.max(1, Math.round(w.blight * (6 + 8 * w.depth) * (1 + s.hunger / 300)));
    return 0;
  }
  const ambush = (s) => Math.round(s.worlds.filter((w) => w.ring === 'furnace' && w.nest).reduce((x, w) => x + C.ambushFrac * nestStrength(s, w), 0));
  const segCost = (k) => Math.round(C.segBase + C.segStep * k); // 6, 8, 9, 11, 12, 14, 15, 17

  /* ---------- score ---------- */
  const ringPoints = (n) => { let x = 0; for (let k = 0; k < n; k++) x += k < 2 ? 3 : k < 4 ? 2 : 1; return x; };
  function score(s, p) {
    let claims = 0; for (const w of s.worlds) if (w.owner === p.id) claims += w.depth;
    const doc = s.over && doctrineMet(s, p) ? C.doctrinePoints : 0, ring = ringPoints(p.segments);
    return { claims, favour: Math.round(p.favour * 10) / 10, ring, doctrine: doc, total: Math.round((claims + p.favour + ring + doc) * 10) / 10 };
  }
  function leader(s) { let best = -1, bs = -1, tie = false; for (const p of s.players) { const v = score(s, p).total; if (v > bs) { bs = v; best = p.id; tie = false; } else if (v === bs) tie = true; } return tie || bs <= 0 ? -1 : best; }
  function doctrineMet(s, p) {
    const hw = s.worlds.filter((w) => w.owner === p.id);
    switch (p.doctrine) {
      case 'deep': return hw.some((w) => w.depth >= 4);
      case 'lamp': return p.segments >= 2;
      case 'neighbour': return p.st.helps >= 2;
      case 'path': return new Set(hw.map((w) => w.ring)).size >= 3;
      case 'iron': return p.st.minIntegrity >= 50;
      case 'wide': return hw.length >= 4;
    }
    return false;
  }

  /* ---------- orders: moves between planets (people and CPUs use the same calls) ---------- */
  // why a move from one place to another is not allowed, or '' if it is
  function moveBlock(s, p, from, to) {
    if (s.over) return 'the match is over';
    if (from === to) return 'pick another planet';
    if (to !== 'hz') { const x = place(s, to); if (isHome(to) && x.id !== p.id) return `you can't land on ${x.name}'s home`; if (isHome(to) && x.fallen) return 'your home has fallen'; if (!isHome(to) && x.owner >= 0 && x.owner !== p.id) return `${x.name} is held by ${s.players[x.owner].name}`; }
    const d = distBetween(s, from, to), r = reachOf(s, p);
    if (d > r) return `out of reach: ${Math.round(d)} away, your fleets reach ${r}`;
    return '';
  }
  function order(s, pid, from, to, shipsIn) {
    const p = s.players[pid], ships = { ship: Math.max(0, Math.floor(shipsIn.ship || 0)), settler: Math.max(0, Math.floor(shipsIn.settler || 0)) };
    if (!ships.ship && !ships.settler) return { ok: false, why: 'send at least one' };
    if (to === 'hz' && ships.settler) return { ok: false, why: 'Settlers cannot build the Ring' };
    const why = moveBlock(s, p, from, to); if (why) return { ok: false, why };
    const f = free(p, from); if (ships.ship > f.ship || ships.settler > f.settler) return { ok: false, why: 'not that many there' };
    const o = p.orders.find((x) => x.from === from && x.to === to);
    if (o) { o.ship += ships.ship; o.settler += ships.settler; } else p.orders.push({ from, to, ship: ships.ship, settler: ships.settler });
    return { ok: true };
  }
  function cancelOrder(s, pid, i) { const p = s.players[pid]; if (i < 0 || i >= p.orders.length) return { ok: false }; p.orders.splice(i, 1); return { ok: true }; }
  // what a strike on a place would face, counting ships already there and your other orders to it
  function preview(s, pid, to, ships) {
    const p = s.players[pid], x = to === 'hz' ? null : place(s, to);
    if (to === 'hz') {
      const amb = ambush(s), mine = (ships.ship || 0) + p.orders.filter((o) => o.to === 'hz').reduce((a, o) => a + o.ship, 0);
      const P = mine * (shipAtk(p) + shipDef(p)) * hymn(s, p);
      return { kind: 'ring', E: amb, A: Math.round(P), win: P >= amb, work: mine * (p.fx.ringplans === nowT(s) ? 2 : 1), need: segCost(s.segments) - s.ring.prog };
    }
    const E = hostile(s, x);
    if (!E) return { kind: isHome(to) || (x.owner === p.id) ? 'home' : x.blight > 0 ? 'burn' : 'clean', E: 0 };
    let A = ((ships.ship || 0) + at(p, to).ship + p.orders.filter((o) => o.to === to).reduce((a, o) => a + o.ship, 0)) * shipAtk(p) * hymn(s, p);
    let others = 0; for (const q of s.players) if (q !== p) others += at(q, to).ship * shipAtk(q);
    const rally = s.rallies.find((r) => r.key === to);
    return { kind: x.nest ? 'nest' : 'strike', E, A: Math.round(A), others: Math.round(others), rally: rally ? rally.muster : null, win: A + others >= E };
  }

  /* ---------- cards ---------- */
  function drawCard(s) {
    if (!s.deck.length) { s.deck = shuffle(s, s.discard); s.discard = []; }
    return s.deck.pop() || null;
  }
  const handMax = (p) => C.handMax + (p.perk === 'lore' ? 1 : 0);
  // the places a card can be dragged onto right now (null when it needs none)
  function cardTargets(s, p, id) {
    const need = (CARDS[id] || BASICS[id]).need;
    const inReach = (key) => Object.keys(p.at).some((k) => k !== key && at(p, k).ship + at(p, k).settler > 0 && distBetween(s, k, key) <= reachOf(s, p)) || planetsOf(s, p).some((k) => k !== key && distBetween(s, k, key) <= reachOf(s, p));
    if (need === 'mine') return planetsOf(s, p);
    if (need === 'world') return s.worlds.filter((w) => !w.nest && w.owner < 0 && w.blight > 0 && inReach(w.key)).map((w) => w.key);
    if (need === 'nest') return s.worlds.filter((w) => w.nest && inReach(w.key)).map((w) => w.key);
    return null;
  }
  function canPlay(s, p, id, target) {
    if (s.over) return { ok: false, why: 'the match is over' };
    if (s.draft) return { ok: false, why: 'finish the draft first' };
    const c = CARDS[id] || BASICS[id];
    if (c.up && p.up[id]) return { ok: false, why: 'you already have this upgrade' };
    if (id === 'build' && p.light < shipCost(s, p)) return { ok: false, why: `needs ${shipCost(s, p)} light` };
    if (id === 'settle' && p.light < settlerCost(s, p)) return { ok: false, why: `needs ${settlerCost(s, p)} light` };
    if (id === 'rally' && s.rallies.some((r) => r.by === p.id)) return { ok: false, why: 'you already have a joint strike called' };
    if (id === 'rally' && target != null && s.rallies.some((r) => r.key === target)) return { ok: false, why: 'a joint strike is already called there' };
    if (id === 'beacon' && !s.raids.some((r) => r.pid === p.id)) return { ok: false, why: 'no raid is aimed at you' };
    if (c.need) {
      const T = cardTargets(s, p, id);
      if (!T.length) return { ok: false, why: { mine: 'you have no planet', world: 'no blighted world is in your reach', nest: 'no Nest is in your reach' }[c.need] };
      if (target != null && !T.includes(target)) return { ok: false, why: { mine: 'drop it on your home or a world you hold', world: 'drop it on a blighted world in your reach (not a Nest, not held)', nest: 'drop it on a Nest in your reach' }[c.need] };
    }
    return { ok: true };
  }
  function playBasic(s, pid, id, target) {
    const p = s.players[pid], can = canPlay(s, p, id, target); if (!can.ok) return can;
    if (target == null && BASICS[id].need === 'mine') target = p.fallen ? planetsOf(s, p)[0] : p.key;
    if (target == null) return { ok: false, why: 'drop it on a Nest in your reach' };
    if (id === 'build') { const c = shipCost(s, p); p.light -= c; add(p, target, 'ship', 1); p.built++; s.stats.shipsBuilt++; return { ok: true, cost: c }; }
    if (id === 'settle') { const c = settlerCost(s, p); p.light -= c; add(p, target, 'settler', 1); return { ok: true, cost: c }; }
    if (id === 'rally') {
      const w = place(s, target);
      s.rallies.push({ key: target, by: pid, muster: s.t + C.rallyIn }); s.stats.rallies++;
      log(s, 'rally', `${p.name} calls a joint strike on the Nest at ${w.name}. Ships that reach it by the end of turn ${s.t + C.rallyIn + 1} fight it together.`, { p: pid, key: target });
      return { ok: true };
    }
    return { ok: false, why: 'no such card' };
  }
  function playCard(s, pid, handIdx, target) {
    const p = s.players[pid], id = p.hand[handIdx];
    if (!id) return { ok: false, why: 'no such card' };
    const can = canPlay(s, p, id, target); if (!can.ok) return can;
    const c = CARDS[id];
    if (c.need && target == null) { if (c.need === 'mine') target = p.fallen ? planetsOf(s, p)[0] : p.key; else return { ok: false, why: c.need === 'nest' ? 'drop it on a Nest in your reach' : 'drop it on a blighted world in your reach' }; }
    p.hand.splice(handIdx, 1); s.discard.push(id); p.st.cardsPlayed++; s.stats.cards++;
    let note = '';
    switch (id) {
      case 'shipwrights': add(p, target, 'ship', 3); break;
      case 'charter': add(p, target, 'settler', 1); break;
      case 'hymn': p.fx.hymn = s.t; break;
      case 'tailwind': p.fx.tailwind = s.t; break;
      case 'windfall': p.light += 15; break;
      case 'tribute': for (const q of s.players) if (q !== p) { const n = Math.min(Math.floor(q.light), 4); q.light -= n; p.light += n; } break;
      case 'seam': p.fx.seam = s.t + C.fxTurns; break;
      case 'shield': p.fx.shield = s.t + C.fxTurns; break;
      case 'beacon': { const rs = s.raids.filter((r) => r.pid === pid); s.raids = s.raids.filter((r) => r.pid !== pid); note = ` ${rs.length} raid${rs.length > 1 ? 's turn' : ' turns'} back.`; break; }
      case 'flare': { const w = place(s, target); w.blight = 0; w.beaten = false; w.rights = { p: pid, until: s.t + 3 }; note = ` ${w.name} burns clean.`; break; }
      case 'sappers': { const w = place(s, target); w.wound = Math.max(w.wound, 0.5); note = ` The Nest at ${w.name} is weakened.`; break; }
      case 'eclipse': s.hunger = Math.max(0, s.hunger - 12); break;
      case 'ringplans': p.fx.ringplans = s.t; break;
      default: if (c.up) p.up[id] = true;
    }
    log(s, 'card', `${p.name} plays ${c.name}.${note}`, { p: pid, card: id, key: target });
    return { ok: true };
  }
  // the draft: five cards face up; the lowest score picks first (ties take turns); the card nobody takes is thrown away
  function startDraft(s, o = {}) {
    if (s.draft || C.noCards) return;
    const row = o.row ? o.row.slice() : []; while (row.length < C.draftRow) { const c = drawCard(s); if (!c) break; row.push(c); }
    if (o.row) for (const id of o.row) { const k = s.deck.indexOf(id); if (k >= 0) s.deck.splice(k, 1); }
    const rot = Math.floor(s.t / C.draftEvery) % 4;
    const order = s.players.map((p) => p.id).sort((a, b) => score(s, s.players[a]).total - score(s, s.players[b]).total || ((a - rot + 4) % 4) - ((b - rot + 4) % 4));
    if (o.first != null && o.first >= 0) { order.splice(order.indexOf(o.first), 1); order.unshift(o.first); }
    s.draft = { row, order, i: 0, picks: {}, t: s.t };
    s.stats.drafts++;
    log(s, 'draft', `The draft: ${row.length} cards face up. ${s.players[order[0]].name} picks first.`);
    draftAdvance(s);
  }
  const draftWaiting = (s) => !!(s.draft && s.players[s.draft.order[s.draft.i]].human);
  function draftAdvance(s) {
    const D = s.draft;
    while (D && D.i < D.order.length) { const p = s.players[D.order[D.i]]; if (p.human) return; takeCard(s, p, cpuPick(s, p, D.row)); }
    if (D) { for (const c of D.row) s.discard.push(c); s.draft = null; }
  }
  function takeCard(s, p, idx) {
    const D = s.draft, id = D.row.splice(idx, 1)[0];
    p.hand.push(id); D.picks[p.id] = id; D.i++;
    if (p.hand.length > handMax(p)) { const out = p.hand.shift(); s.discard.push(out); log(s, 'card', `${p.name}'s hand is full: ${CARDS[out].name} is let go.`, { p: p.id }); }
    log(s, 'draft', `${p.name} takes ${CARDS[id].name}.`, { p: p.id, card: id });
  }
  function draftPick(s, pid, idx) {
    const D = s.draft; if (!D || D.order[D.i] !== pid || idx < 0 || idx >= D.row.length) return { ok: false, why: 'not your pick' };
    takeCard(s, s.players[pid], idx); draftAdvance(s); return { ok: true };
  }
  const nextDraft = (s) => { if (C.noCards) return null; let t = s.t + 1; while (t % C.draftEvery !== 0) t++; return t < C.turns ? t : null; };

  /* ---------- battles ---------- */
  // the share of a force lost: small when it wins big, most of it when it loses
  function lossFrac(P, E) { return P >= E ? 0.4 * Math.pow(E / Math.max(P, 1e-6), 1.5) : clamp(0.55 + 0.35 * (E / Math.max(P, 1e-6) - 1), 0.55, 0.95); }
  function loseShips(s, n, f) { let x = Math.floor(n * f); if (s.R() < n * f - x) x++; return Math.min(n, x); }
  // all Ships present at a hostile world fight it together
  function battle(s, w, arrivals) {
    const E = hostile(s, w), wasNest = w.nest;
    const cont = s.players.filter((p) => at(p, w.key).ship > 0);
    if (!cont.length) return null;
    let A = 0; const parts = cont.map((p) => { const a = at(p, w.key).ship * shipAtk(p) * hymn(s, p) * (0.9 + 0.2 * s.R()); A += a; return a; });
    const won = A >= E, f = lossFrac(A, E);
    s.stats.battles++; if (cont.length > 1) s.stats.joint++;
    const lost = {};
    cont.forEach((p) => { const n = loseShips(s, at(p, w.key).ship, f); lost[p.id] = n; add(p, w.key, 'ship', -n); });
    const names = cont.map((p) => p.name).join(' + ');
    if (won) {
      s.stats.battlesWon++; if (cont.length > 1) s.stats.jointWon++;
      let best = 0; parts.forEach((a, i) => { if (a > parts[best]) best = i; });
      const winner = cont[best]; winner.st.battlesWon++;
      w.nest = false; w.beaten = true; w.wound = 0; w.blight = Math.min(w.blight, C.beatenBlight);
      w.rights = { p: winner.id, until: s.t + 4 };
      s.raids = s.raids.filter((r) => r.from !== w.key);
      if (wasNest) {
        s.hunger = Math.max(0, s.hunger - C.hungerClear); s.stats.nestsBeaten++;
        cont.forEach((p, i) => { p.light += Math.round((4 * w.depth * parts[i]) / Math.max(A, 1)); if (i !== best && parts[i] > 0) { p.favour += w.depth * C.favourShare; p.st.helps++; } });
      }
      log(s, 'battle', `${names} beat ${wasNest ? 'the Nest at ' : ''}${w.name} (${Math.round(A)} against ${E}). ${cont.length > 1 ? `${winner.name} sent the most and may claim it; the others earn Favour.` : 'The Ships stay to burn the Blight off.'}`, { key: w.key, won: true, p: winner.id, ps: cont.map((p) => p.id), A: Math.round(A), E, lost, nest: wasNest });
    } else {
      if (w.nest) w.wound = Math.min(0.5, w.wound + (0.3 * A) / Math.max(E, 1));
      // survivors fall back to where they came from (or home); a Settler goes with them
      for (const p of cont) retreat(s, p, w.key, arrivals);
      log(s, 'battle', `${names} ${cont.length > 1 ? 'are' : 'is'} thrown back from ${w.name} (${Math.round(A)} against ${E}).`, { key: w.key, won: false, ps: cont.map((p) => p.id), A: Math.round(A), E, lost, nest: wasNest });
    }
    return won;
  }
  function retreat(s, p, key, arrivals) {
    const a = at(p, key); if (!a.ship && !a.settler) return;
    const src = (arrivals[key] || []).filter((x) => x.p === p.id);
    let ship = a.ship, settler = a.settler;
    for (const x of src) {
      if (!ship && !settler) break;
      const back = isHome(x.from) && place(s, x.from).fallen ? null : x.from;
      const dest = back && (isHome(back) || place(s, back).owner === p.id || place(s, back).owner < 0) ? back : p.key;
      const ns = Math.min(ship, x.ship), nt = Math.min(settler, x.settler);
      if (ns) { add(p, dest, 'ship', ns); ship -= ns; } if (nt) { add(p, dest, 'settler', nt); settler -= nt; }
      s.report.retreats.push({ p: p.id, from: key, to: dest, ship: ns, settler: nt });
    }
    const home = p.fallen ? (planetsOf(s, p)[0] || null) : p.key;
    if ((ship || settler) && home) { add(p, home, 'ship', ship); add(p, home, 'settler', settler); s.report.retreats.push({ p: p.id, from: key, to: home, ship, settler }); }
    delete p.at[key];
  }

  /* ---------- the turn ---------- */
  function endTurn(s) {
    if (s.over) return { ok: false, why: 'the match is over' };
    if (s.draft) return { ok: false, why: 'finish the draft first' };
    s.report = { t: s.t, moves: [], retreats: [], events: [], ring: [] };
    // everyone plans at once: the CPUs decide now, without seeing anyone's orders
    for (const p of s.players) if (!p.human && !p.fallen) cpuPlan(s, p);
    const t0 = s.t;
    // 1. every fleet flies at once
    const arrivals = {};
    for (const p of s.players) {
      for (const o of p.orders) {
        const f = { ship: Math.min(o.ship, at(p, o.from).ship), settler: Math.min(o.settler, at(p, o.from).settler) };
        if (!f.ship && !f.settler) continue;
        add(p, o.from, 'ship', -f.ship); add(p, o.from, 'settler', -f.settler);
        s.report.moves.push({ p: p.id, from: o.from, to: o.to, ship: f.ship, settler: f.settler });
        (arrivals[o.to] = arrivals[o.to] || []).push({ p: p.id, from: o.from, ship: f.ship, settler: f.settler });
      }
      p.orders = [];
    }
    s.t = t0 + 1;
    // 2. the Horizon: every crew arriving this turn faces the Furnace ambush together, then builds
    if (arrivals.hz) ringArrive(s, arrivals.hz);
    for (const key in arrivals) if (key !== 'hz') for (const x of arrivals[key]) { const p = s.players[x.p]; add(p, key, 'ship', x.ship); add(p, key, 'settler', x.settler); }
    if (s.over) { const rep = s.report; s.report = null; return { ok: true, report: rep }; }
    // 3. battles: everyone at a hostile world fights it together; a called Nest waits for its muster
    for (const w of s.worlds) {
      if (!hostile(s, w)) continue;
      const rally = s.rallies.find((r) => r.key === w.key);
      if (rally && rally.muster > t0) continue;
      if (rally) {
        s.rallies.splice(s.rallies.indexOf(rally), 1);
        let A = 0; for (const p of s.players) A += at(p, w.key).ship * shipAtk(p) * hymn(s, p);
        if (A < C.musterMin * hostile(s, w)) {
          for (const p of s.players) if (at(p, w.key).ship || at(p, w.key).settler) retreat(s, p, w.key, {});
          log(s, 'rally', `The joint strike on ${w.name} stands down: ${Math.round(A)} against ${hostile(s, w)} is too few. The Ships go home.`, { key: w.key, won: false });
          continue;
        }
      }
      if (s.players.some((p) => at(p, w.key).ship > 0)) battle(s, w, arrivals);
      else for (const p of s.players) if (at(p, w.key).settler) retreat(s, p, w.key, arrivals); // a Settler alone can't land on a blighted world
    }
    for (const r of s.rallies.slice()) if (r.muster <= t0) s.rallies.splice(s.rallies.indexOf(r), 1);
    // 4. raids announced last turn land now
    for (const r of s.raids.filter((x) => x.arrive <= s.t)) raidLand(s, r);
    s.raids = s.raids.filter((x) => x.arrive > s.t);
    // 5. Ships on beaten worlds burn the Blight off; a Settler claims a clean world; an empty beaten world is retaken
    for (const w of s.worlds) {
      if (w.owner >= 0 || w.nest) continue;
      const here = s.players.filter((p) => at(p, w.key).ship + at(p, w.key).settler > 0);
      if (w.beaten && w.blight > 0) {
        if (!here.length) { w.beaten = false; continue; }
        let burn = 0; for (const p of here) burn += (at(p, w.key).ship + at(p, w.key).settler) * C.burnShip * (p.up.lens ? 2 : 1);
        w.blight = Math.max(0, w.blight - burn / (0.6 + 0.2 * w.depth));
        if (w.blight <= 0) { w.beaten = false; log(s, 'burn', `${w.name} burns clean.`, { key: w.key }); }
      }
      if (w.blight <= 0) {
        const rights = w.rights && w.rights.until > s.t ? w.rights.p : -1;
        const cands = here.filter((p) => at(p, w.key).settler > 0 && (rights < 0 || rights === p.id)).sort((a, b) => (b.id === rights) - (a.id === rights) || at(b, w.key).ship - at(a, w.key).ship);
        if (cands.length) claim(s, cands[0], w);
      }
    }
    // 6. income
    for (const p of s.players) p.light += income(s, p);
    // 7. the Scourge grows, spreads, feeds and sends raids
    scourge(s);
    for (const w of s.worlds) { if (w.rights && w.rights.until <= s.t) w.rights = null; if (w.wound > 0 && w.nest) w.wound = Math.max(0, w.wound - 0.1); }
    for (const p of s.players) { if (!p.fallen) p.st.minIntegrity = Math.min(p.st.minIntegrity, p.integrity); }
    if (s.t === 20) s.stats.leaderAt20 = leader(s);
    // 8. the end, or the next turn (with a draft every 2 turns)
    if (s.hunger >= C.hungerMax) end(s, 'hunger');
    else if (s.players.filter((p) => p.fallen).length >= 2) end(s, 'homes');
    else if (s.t >= C.turns) end(s, 'time');
    if (!s.over && !C.noCards && s.t % 6 === 0) for (const p of s.players) if (p.perk === 'lore' && !p.fallen) { const c = drawCard(s); if (c) { p.hand.push(c); if (p.hand.length > handMax(p)) s.discard.push(p.hand.shift()); log(s, 'draft', `${p.name} draws an extra card.`, { p: p.id }); } }
    if (!s.over && !C.noCards && s.t % C.draftEvery === 0) startDraft(s, s.tutorial && s.stats.drafts === 0 ? { row: TUTORIAL_ROW, first: s.players.findIndex((p) => p.human) } : {});
    const rep = s.report; s.report = null;
    return { ok: true, report: rep };
  }
  function ringArrive(s, list) {
    const amb = ambush(s);
    let P = 0; for (const x of list) { const p = s.players[x.p]; P += x.ship * (shipAtk(p) + shipDef(p)) * hymn(s, p); }
    const ok = P >= amb, f = amb > 0 ? lossFrac(P, amb) : 0;
    if (amb > 0) log(s, 'ring', ok ? `Ring crews fight off a Furnace ambush (${Math.round(P)} against ${amb}).` : `A Furnace ambush throws the Ring crews back (${Math.round(P)} against ${amb}).`, { key: 'hz', won: ok });
    // work goes in, the biggest crew first; a segment lights when its work is done, credited to whoever did most of it
    const crews = list.map((x) => ({ x, p: s.players[x.p], n: x.ship - loseShips(s, x.ship, f) })).sort((a, b) => b.n - a.n);
    for (const c of crews) {
      if (!ok) { if (c.n) { add(c.p, c.x.from, 'ship', c.n); s.report.retreats.push({ p: c.p.id, from: 'hz', to: c.x.from, ship: c.n, settler: 0 }); } continue; }
      let work = c.n * (c.p.fx.ringplans === nowT(s) ? 2 : 1);
      c.p.st.ringShips += c.n; s.stats.ringShips += c.n;
      s.report.ring.push({ p: c.p.id, ships: c.n, work });
      while (work > 0 && s.segments < C.segments) {
        const need = segCost(s.segments) - s.ring.prog, put = Math.min(need, work);
        s.ring.prog += put; s.ring.by[c.p.id] = (s.ring.by[c.p.id] || 0) + put; work -= put;
        if (s.ring.prog >= segCost(s.segments)) {
          let best = c.p.id; for (const id in s.ring.by) if (s.ring.by[id] > s.ring.by[best]) best = +id;
          const q = s.players[best];
          s.segments++; q.segments++; s.segOwner.push(best); s.hunger = Math.max(0, s.hunger - C.hungerSegment);
          s.ring = { prog: 0, by: {} };
          log(s, 'ring', `${q.name} lights segment ${s.segments} of the Lantern Ring.`, { p: best, key: 'hz' });
          if (s.segments >= C.segments) { end(s, 'ring'); return; }
        }
      }
    }
  }
  function raidLand(s, r) {
    const p = s.players[r.pid], key = r.to, x = place(s, key);
    if (p.fallen && isHome(key)) return;
    if (!isHome(key) && x.owner !== p.id) return;
    s.stats.raids++;
    const D = defenceAt(s, p, key), R = r.strength, held = D >= R;
    const n = at(p, key).ship, lost = loseShips(s, n, held ? lossFrac(D, R) * 0.6 : lossFrac(D, R)); add(p, key, 'ship', -lost);
    if (held) { s.stats.raidsHeld++; log(s, 'raid', `${p.name} holds ${isHome(key) ? 'home' : x.name} against a raid (${Math.round(D)} against ${R}).${lost ? ` ${lost} Ship${lost > 1 ? 's' : ''} lost.` : ''}`, { p: p.id, key, won: true, from: r.from }); return; }
    if (isHome(key)) {
      const dmg = Math.round(C.raidDamage * clamp(1 - D / R, 0.4, 1)); p.integrity = Math.max(0, p.integrity - dmg);
      const lostLight = Math.floor(p.light * C.raidLightLoss); p.light -= lostLight;
      log(s, 'raid', `Raiders break through at ${p.name}'s home (${Math.round(D)} against ${R}): ${dmg}% damage, ${lostLight} light lost.`, { p: p.id, key, won: false, from: r.from });
      if (p.integrity <= 0 && !p.fallen) { p.fallen = true; delete p.at[key]; log(s, 'fall', `${p.name}'s home falls to the Scourge.`, { p: p.id, key }); }
    } else {
      x.owner = -1; x.blight = 0.5; x.beaten = false; delete p.at[key];
      log(s, 'raid', `Raiders overrun ${x.name} (${Math.round(D)} against ${R}). ${p.name} loses it to the Blight.`, { p: p.id, key, won: false, from: r.from });
    }
  }
  function claim(s, p, w) {
    add(p, w.key, 'settler', -1); w.owner = p.id; w.rights = null; w.beaten = false; w.blight = 0; p.st.claimsEver++; s.stats.claims++;
    s.raids = s.raids.filter((r) => !(r.to === w.key && r.pid !== p.id));
    log(s, 'claim', `${p.name} claims ${w.name} in ${RINGS.find((r) => r.key === w.ring).name} (+${w.depth}).`, { p: p.id, key: w.key });
  }
  function scourge(s) {
    const nests = s.worlds.filter((w) => w.nest);
    s.hunger += C.hungerPerNest * nests.length;
    for (const w of s.worlds) {
      if (w.nest || w.owner >= 0 || w.beaten || w.blight <= 0) continue;
      w.blight += C.blightGrow * (1 + s.hunger / 100);
      if (w.blight >= 1) { w.blight = 1; w.nest = true; w.wound = 0; w.raidCd = 2; s.stats.nestsBorn++; log(s, 'nest', `${w.name} becomes a Nest.`, { key: w.key }); }
    }
    // spores: each Nest seeds Blight on one clean, unclaimed world near it
    for (const w of nests) {
      const near = s.worlds.filter((x) => !x.nest && x.owner < 0 && !x.beaten && x.blight < 0.5 && distBetween(s, w.key, x.key) <= C.sporeRange && !s.players.some((p) => at(p, x.key).ship > 0));
      if (near.length && s.R() < 0.5) { const x = near[Math.floor(s.R() * near.length)]; x.blight += C.spore; }
    }
    // raids: a Nest with a target in range announces a raid; it lands at the end of the next turn
    for (const w of s.worlds) {
      if (!w.nest) continue;
      if (w.raidCd > 0) { w.raidCd--; continue; }
      let best = null;
      for (const p of s.players) for (const k of planetsOf(s, p)) {
        const d = distBetween(s, w.key, k, s.t + 1); if (d > C.raidRange) continue;
        if (s.raids.some((r) => r.to === k)) continue;
        const v = (isHome(k) ? 2 : 1) / (1 + d);
        if (!best || v > best.v) best = { p, k, v };
      }
      if (!best) continue;
      const strength = Math.round(nestStrength(s, w) * C.raidFrac * (0.85 + 0.3 * s.R()));
      s.raids.push({ id: s.nextId++, from: w.key, to: best.k, pid: best.p.id, strength, arrive: s.t + 1 });
      w.raidCd = C.raidCd[0] + Math.floor(s.R() * (C.raidCd[1] - C.raidCd[0] + 1));
      log(s, 'raidwarn', `Raiders gather at ${w.name}: strength ${strength}, aimed at ${placeName(s, best.k)}. They land at the end of next turn.`, { p: best.p.id, key: best.k, from: w.key });
    }
  }
  function end(s, why) {
    if (s.over) return;
    const won = why === 'ring';
    s.over = { won, why, t: s.t };
    const sc = s.players.map((p) => ({ id: p.id, ...score(s, p) }));
    s.over.scores = sc;
    s.over.winner = won ? sc.slice().sort((a, b) => b.total - a.total)[0].id : -1;
    log(s, 'end', won ? `The last segment lights. The Lantern Ring closes around the Horizon, and the Scourge burns away. ${s.players[s.over.winner].name} holds the most of the system.` : { hunger: "The Scourge's Hunger fills. The dark swallows the system, and nobody wins.", homes: 'Two homes have fallen. The others cannot hold alone, and nobody wins.', time: 'The last turn ends with the Ring unfinished. The dark closes, and nobody wins.' }[why]);
  }

  /* ---------- CPU players: they plan with the same calls a person makes ---------- */
  // ships a planet should keep against the raid aimed at it now, or the one a nearby Nest could send next
  function guardNeed(s, p, key) {
    const r = s.raids.find((x) => x.to === key && x.pid === p.id);
    const per = shipDef(p) * (fxOn(s, p, 'shield') ? 2 : 1), guns = isHome(key) ? C.homeGuns : C.worldGuns;
    if (r) return Math.max(0, Math.ceil((r.strength * 1.15 - guns) / per));
    let th = 0; for (const w of s.worlds) if (w.nest && distBetween(s, w.key, key, s.t + 2) <= C.raidRange + 2) th = Math.max(th, nestStrength(s, w) * C.raidFrac * 0.8);
    return Math.max(isHome(key) ? 1 : 0, Math.ceil((th - guns) / per));
  }
  function cpuPlan(s, p) {
    cpuCards(s, p, 0);
    const R = reachOf(s, p), atk = shipAtk(p) * hymn(s, p);
    const spare = (key) => Math.max(0, free(p, key).ship - (planetsOf(s, p).includes(key) ? guardNeed(s, p, key) : 0));
    const placesWithShips = () => Object.keys(p.at).filter((k) => free(p, k).ship > 0 || free(p, k).settler > 0);
    // a target a Settler could claim: clean, unclaimed, not promised to someone else, and not already being claimed by us
    const claimable = (w) => !w.nest && w.owner < 0 && (!w.rights || w.rights.p === p.id || w.rights.until <= s.t) && (w.blight <= 0 || (w.beaten && s.players.some((q) => at(q, w.key).ship > 0)));
    const settlerBound = (w) => at(p, w.key).settler > 0 || p.orders.some((o) => o.to === w.key && o.settler > 0);
    // 1. defend: move spare ships to planets under a raid that can't hold
    for (const r of s.raids.filter((x) => x.pid === p.id)) {
      let need = guardNeed(s, p, r.to) - at(p, r.to).ship - p.orders.filter((o) => o.to === r.to).reduce((a, o) => a + o.ship, 0);
      for (const k of placesWithShips()) { if (need <= 0) break; if (k === r.to || moveBlock(s, p, k, r.to)) continue; const n = Math.min(need, spare(k)); if (n > 0 && order(s, p.id, k, r.to, { ship: n }).ok) need -= n; }
      while (need > 0 && p.light >= shipCost(s, p) && playBasic(s, p.id, 'build', r.to).ok) need--;
    }
    // 2. Settlers to clean worlds we may claim
    for (const k of placesWithShips()) {
      let n = free(p, k).settler;
      while (n > 0) {
        const t = s.worlds.filter((w) => claimable(w) && !settlerBound(w) && !moveBlock(s, p, k, w.key)).sort((a, b) => b.depth - a.depth)[0];
        if (!t) break; order(s, p.id, k, t.key, { settler: 1 }); n--;
      }
    }
    // 3. spend light: a Settler when there is something to claim and none spare; Ships with the rest
    const wantSettler = s.worlds.some((w) => claimable(w) && !settlerBound(w) && planetsOf(s, p).some((k) => !moveBlock(s, p, k, w.key)));
    if (wantSettler && ownedSettlers(p) - p.orders.reduce((a, o) => a + o.settler, 0) <= 0) {
      if (p.light >= settlerCost(s, p)) {
        const t = s.worlds.filter((w) => claimable(w) && !settlerBound(w)).map((w) => ({ w, k: planetsOf(s, p).find((k) => !moveBlock(s, p, k, w.key)) })).filter((x) => x.k).sort((a, b) => b.w.depth - a.w.depth)[0];
        if (t && playBasic(s, p.id, 'settle', t.k).ok) order(s, p.id, t.k, t.w.key, { settler: 1 });
      }
    } else {
      let guard = 0; while (guard++ < 12 && p.light >= shipCost(s, p) + (wantSettler ? settlerCost(s, p) : 0)) { const k = cpuBuildAt(s, p); if (!playBasic(s, p.id, 'build', k).ok) break; }
    }
    // 4. strikes on blighted worlds in reach: the best value we can win
    for (let tries = 0; tries < 4; tries++) {
      let best = null;
      for (const k of placesWithShips()) {
        const sp = spare(k); if (!sp) continue;
        for (const w of s.worlds) {
          if (w.nest || w.owner >= 0 || w.blight <= 0 || w.beaten || moveBlock(s, p, k, w.key)) continue;
          if (p.orders.some((o) => o.to === w.key)) continue;
          if (w.rights && w.rights.p !== p.id && w.rights.until > s.t) continue;
          const E = hostile(s, w), need = Math.ceil((E * 1.3) / atk) + 1;
          if (need > sp) continue;
          const v = (w.depth + 1) / (need + 2);
          if (!best || v > best.v) best = { k, w, n: Math.min(sp, need + (w.depth > 2 ? 1 : 0)), v };
        }
      }
      if (!best) break;
      order(s, p.id, best.k, best.w.key, { ship: best.n });
    }
    // 5. joint strikes: fill the gap on called ones in reach (all of it on the last turn); call one when the table can win it
    for (const r of s.rallies) {
      if (r.muster < s.t) continue;
      const w = place(s, r.key), E = hostile(s, w);
      let there = 0; for (const q of s.players) there += at(q, r.key).ship * shipAtk(q);
      there += p.orders.filter((o) => o.to === r.key).reduce((a, o) => a + o.ship, 0) * atk;
      const last = r.muster === s.t, gap = E * 1.25 - there;
      if (gap <= 0) continue;
      const mineIn = placesWithShips().filter((k) => !moveBlock(s, p, k, r.key)).reduce((a, k) => a + spare(k), 0);
      if (last && mineIn * atk + there < E * 0.85) continue; // can't be filled: don't send Ships just to bring them home
      let need = Math.ceil(gap / atk / (last ? 1 : r.by === p.id ? 1.5 : 2));
      for (const k of placesWithShips()) { if (need <= 0) break; if (moveBlock(s, p, k, r.key)) continue; const n = Math.min(need, spare(k)); if (n > 0 && order(s, p.id, k, r.key, { ship: n }).ok) need -= n; }
    }
    if (!s.rallies.some((r) => r.by === p.id) && s.t >= 4) {
      // the attack the whole table could bring within reach of a Nest now
      const potential = (key) => s.players.filter((q) => !q.fallen).reduce((a, q) => a + Object.keys(q.at).filter((k) => distBetween(s, k, key) <= reachOf(s, q)).reduce((b, k) => b + Math.max(0, at(q, k).ship - (planetsOf(s, q).includes(k) ? guardNeed(s, q, k) : 0)), 0) * shipAtk(q), 0);
      const t = cardTargets(s, p, 'rally').map((k) => place(s, k)).filter((w) => !s.rallies.some((r) => r.key === w.key) && potential(w.key) >= hostile(s, w) * 1.1).sort((a, b) => b.depth - a.depth || hostile(s, a) - hostile(s, b))[0];
      if (t) playBasic(s, p.id, 'rally', t.key);
    }
    // 6. the Ring: crews from anywhere in reach of the Horizon, big enough to beat the ambush
    if (s.t >= 5) {
      const amb = ambush(s), per = (shipAtk(p) + shipDef(p)) * hymn(s, p);
      const srcs = placesWithShips().filter((k) => !moveBlock(s, p, k, 'hz')).map((k) => ({ k, n: spare(k) })).filter((x) => x.n > 0);
      const total = srcs.reduce((a, x) => a + x.n, 0), needAmb = Math.ceil((amb * 1.25) / per);
      if (total >= Math.max(3, needAmb)) for (const x of srcs) order(s, p.id, x.k, 'hz', { ship: x.n });
    }
    // 7. staging: spare Ships move toward the Horizon, onto our deepest planet or a beaten world in reach
    for (const k of placesWithShips()) {
      const sp = spare(k); if (sp < 2) continue;
      const here = k === 'hz' ? 0 : Math.hypot(...posOf(s, k));
      const next = Object.keys(p.at).filter((x) => !hostile(s, place(s, x))).concat(planetsOf(s, p)).filter((x) => x !== k && !moveBlock(s, p, k, x) && Math.hypot(...posOf(s, x)) < here - 2).sort((a, b) => Math.hypot(...posOf(s, a)) - Math.hypot(...posOf(s, b)))[0];
      if (next && s.t >= 4) order(s, p.id, k, next, { ship: Math.floor(sp * 0.7) });
    }
    cpuCards(s, p, 1);
  }
  function cpuBuildAt(s, p) {
    const r = s.raids.find((x) => x.pid === p.id && defenceAt(s, p, x.to) < x.strength); if (r) return r.to;
    // build where the work is: the planet we hold nearest the Horizon once there is one
    const ps = planetsOf(s, p).sort((a, b) => Math.hypot(...posOf(s, a)) - Math.hypot(...posOf(s, b)));
    return s.t >= 6 && ps.length ? ps[0] : (p.fallen ? ps[0] : p.key);
  }
  function cpuCardValue(s, p, id) {
    switch (id) {
      case 'shipwrights': return 8;
      case 'charter': return ownedSettlers(p) ? 4 : 7;
      case 'hymn': return 4 + (s.rallies.length ? 2 : 0);
      case 'tailwind': return 2;
      case 'windfall': return 7;
      case 'tribute': return 5;
      case 'seam': return 3 + planetsOf(s, p).length * 0.8;
      case 'shield': return 2 + (s.raids.some((r) => r.pid === p.id) ? 4 : 0);
      case 'beacon': return 2 + (s.raids.some((r) => r.pid === p.id && r.strength > defenceAt(s, p, r.to)) ? 5 : 0);
      case 'flare': return 5;
      case 'sappers': return s.rallies.length ? 6 : 3;
      case 'eclipse': return 3 + s.hunger / 20;
      case 'ringplans': return s.t > 8 ? 5 : 2;
      default: return CARDS[id] && CARDS[id].up ? (p.up[id] ? 0 : 7) : 1;
    }
  }
  function cpuPick(s, p, row) { let best = 0, bv = -1; row.forEach((id, i) => { const v = cpuCardValue(s, p, id) + s.R() * 2; if (v > bv) { bv = v; best = i; } }); return best; }
  function cpuCards(s, p, late) {
    for (let i = p.hand.length - 1; i >= 0; i--) {
      const id = p.hand[i]; let play = false, target;
      switch (id) {
        case 'shipwrights': case 'windfall': case 'tribute': case 'seam': case 'plating': case 'engines': case 'lens': case 'drydock': play = !late; break;
        case 'charter': play = !late; target = cpuBuildAt(s, p); break;
        case 'hymn': play = late && (p.orders.some((o) => o.to !== 'hz' && hostile(s, place(s, o.to)) > 0) || s.rallies.some((r) => r.muster === s.t && at(p, r.key).ship > 0)); break;
        case 'tailwind': play = !late && s.t > 3 && s.R() < 0.3; break;
        case 'shield': play = s.raids.some((r) => r.pid === p.id && defenceAt(s, p, r.to) < r.strength * 1.1); break;
        case 'beacon': play = s.raids.some((r) => r.pid === p.id && defenceAt(s, p, r.to) < r.strength); break;
        case 'eclipse': play = s.hunger > 45; break;
        case 'ringplans': play = late && p.orders.some((o) => o.to === 'hz'); break;
        case 'flare': { const t = (cardTargets(s, p, id) || []).map((k) => place(s, k)).sort((a, b) => b.depth - a.depth || b.blight - a.blight)[0]; if (t && t.blight > 0.15 && !late) { play = true; target = t.key; } break; }
        case 'sappers': { const t = (cardTargets(s, p, id) || []).find((k) => s.rallies.some((r) => r.key === k)); if (t != null) { play = true; target = t; } break; }
      }
      if (play && canPlay(s, p, id, target).ok) playCard(s, p.id, i, target);
    }
  }

  const api = { C, RINGS, FACTIONS, DOCTRINES, CARDS, BASICS, KINDS, TUTORIAL_ROW, period, rng, create, place, isHome, posOf, distBetween, reachOf, placeName, planetsOf, held, at, free, ownedShips, ownedSettlers,
    shipAtk, shipDef, shipCost, settlerCost, income, defenceAt, nestStrength, hostile, ambush, segCost, ringPoints, score, leader, doctrineMet, moveBlock, order, cancelOrder, preview,
    cardTargets, canPlay, playBasic, playCard, startDraft, draftWaiting, draftPick, nextDraft, handMax, endTurn, fxOn, guardNeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.INWARD_SIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
