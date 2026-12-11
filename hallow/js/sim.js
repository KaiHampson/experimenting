/* sim.js: Hallow's world. Four gods share one island. Their little people live in villages: they plant and harvest
   fields, chop wood, fetch water, hunt, fish, build houses, have children, fall sick and die, wander off to happier
   villages, and pray. How happy they are (fed, watered, housed, safe and full of wonder) decides how much praise they
   give their god. Praise is the only resource: it pays for every miracle, and whoever holds the most at the end wins.
   Everyone acts at once: each season is a 60-second phase. Pure JavaScript (UMD): window.SIM in a page (after
   land.js), require('./sim.js') in Node. The world steps in fixed ticks of DT seconds, so a game replays the same way. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./land.js'));
  else root.SIM = factory(root.LAND);
})(typeof self !== 'undefined' ? self : this, function (LAND) {
  'use strict';
  const B = LAND.B;
  const DT = 0.1, PHASE = 60, PHASES = 12;
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const GROW_S = [1, 1.15, 0.8, 0], BIRTH_S = [1, 0.7, 0.3, 0];
  // the world moves at an easy pace: people stroll, work takes a while, fires creep
  const SPEED = 0.85, HOUSE_CAP = 4, GAP = 16, SICK_DIE = 60, HAND_MAX = 7, DRAW = 3;
  // fields are 3 by 3 patches of ground, planted and harvested together
  const FB = 3;
  const WILD = 0, FIELD = 1, ASH = 2, CRACK = 3, WALL = 4;
  const LEVELS = [
    { name: 'Outpost', reach: 22, power: 1, houses: 3, site: 8, farms: 4 },
    { name: 'Village', reach: 32, power: 1.45, houses: 6, site: 12, farms: 8 },
    { name: 'Town', reach: 42, power: 2, houses: 10, site: 16, farms: 12 },
  ];
  const GODS = [
    { name: 'You', color: '#ffd23e', way: 'kind' },
    { name: 'Kestrel', color: '#ff5d8f', way: 'cruel' },
    { name: 'Sedge', color: '#9a6bff', way: 'builder' },
    { name: 'Marrow', color: '#2fd0c0', way: 'trickster' },
  ];
  const NAMES = ('Wren Ash Bram Ida Tam Rook Fen Moss Pip Lark Hob Nell Cob Elm Sage Tib Bryn Odo Rue Hazel Finch Dell Gil Mab Nim Olf Pell '
    + 'Quill Rana Sorrel Tansy Ulf Vetch Wyn Yew Alder Bree Cress Dorn Eda Fern Gorse Holt Iris Jory Kit Lin Mire Nettle Orrin Poppy Reed '
    + 'Sloe Thrush Umber Vale Willow Yarrow Bea Corin Dunn Ebb Flick Hale Juno Kell Lom Merry Noll Oona Pim Ros Sib Teg').split(' ');
  // what one praying person gives each season, by their average mood (0-5 needs met)
  const praiseOf = (m) => (m >= 4.5 ? 2 : m >= 3.5 ? 1 : m >= 2.5 ? 0.5 : 0);
  // the three powers every god has, paid in praise
  const POWERS = {
    bless: { name: 'Bless', cost: 4, target: 'area', r: 6, short: 'Crops ripen, the sick are cured, wonder for your people. Unhappy people of other gods may turn to you.', text: 'Life flourishes: crops ripen, forests and fields grow back, fires go out and the sick are cured. People of other gods who are struggling may turn to you.' },
    curse: { name: 'Curse', cost: 5, target: 'area', r: 4.5, short: 'Crops, trees and animals turn to ash; people fall sick and die unless cured.', text: 'All life in the circle turns to ash: crops, trees and animals. People there fall sick, and the sick die if nobody cures them.' },
    speak: { name: 'Speak', cost: 6, target: 'person', short: 'One person becomes your prophet and preaches your faith.', text: 'Speak to one person: they become your prophet and preach your faith in their village. Costs more for someone who worships another god.' },
  };
  // the cards. kind: Village, Earth, Sky, Life, Wrath. target: village, area (r), point, line.
  const CARDS = {
    fire_festival: { name: 'Fire Festival', kind: 'Village', cost: 5, target: 'village', text: 'The villagers set the nearest wood ablaze and dance at the flames: joy and wonder for all of them. The forest burns to fertile ash, and the fire may spread.' },
    harvest_feast: { name: 'Harvest Feast', kind: 'Village', cost: 3, target: 'village', text: 'The village feasts from its stores: everyone is fed and full of wonder, and they dance in the square.' },
    raise_houses: { name: 'Raise Houses', kind: 'Village', cost: 5, target: 'village', text: 'Three new houses go up at once, no wood needed.' },
    granary: { name: 'Granary', kind: 'Village', cost: 5, target: 'village', text: 'The village can store 30 more food, and gets 10 food now. Ready for winter.' },
    well: { name: 'Well', kind: 'Village', cost: 3, target: 'village', text: 'A well in the square: fresh water whatever the rivers do.' },
    temple: { name: 'Temple', kind: 'Village', cost: 8, target: 'village', text: 'A temple to you. Your believers in this village are always full of wonder, and give half as much praise again.' },
    dock: { name: 'Fishing Dock', kind: 'Village', cost: 4, target: 'village', text: 'A dock on the shore. Fishers catch twice as much.' },
    palisade: { name: 'Palisade', kind: 'Village', cost: 4, target: 'village', text: 'A ring of stakes: wolves keep out and the villagers feel safe.' },
    outpost: { name: 'Outpost', kind: 'Village', cost: 6, target: 'point', r: 1.2, text: 'Three of your believers leave your nearest village and walk to found an outpost here.' },
    grow: { name: 'Grow', kind: 'Village', cost: 7, target: 'village', text: 'An outpost becomes a village, a village a town: more room for houses and more land to farm. Most people there must worship you.' },
    call: { name: 'Call of the Faithful', kind: 'Village', cost: 4, target: null, text: 'Your believers living in villages that mostly worship others walk home to your nearest village.' },
    missionaries: { name: 'Missionaries', kind: 'Village', cost: 5, target: 'village', text: 'Two of your believers walk to this village and preach there for a season.' },
    rift: { name: 'Rift', kind: 'Earth', cost: 6, target: 'line', text: 'Draw a line: the ground cracks open along it. Nobody can cross, trees and houses fall in, and water may pour into it.' },
    uplift: { name: 'Uplift', kind: 'Earth', cost: 5, target: 'area', r: 6, text: 'An earthquake pushes the ground up into a hill. Rivers find new ways round it.' },
    sink: { name: 'Sinkhole', kind: 'Earth', cost: 5, target: 'area', r: 5, text: 'An earthquake drops the ground into a hollow. Water gathers there.' },
    channel: { name: 'Carve River', kind: 'Earth', cost: 5, target: 'line', text: 'Draw a line: a channel is carved along it. Downhill, water follows it to new fields.' },
    landslide: { name: 'Landslide', kind: 'Earth', cost: 4, target: 'area', r: 3.2, text: 'A hillside slumps into a mound. Across a river, it dams the water into a lake.' },
    volcano: { name: 'Fire Mountain', kind: 'Earth', cost: 11, target: 'area', r: 5, text: 'A volcano bursts up. Everything around it burns, then the ash makes rich fields.' },
    rain: { name: 'Rain', kind: 'Sky', cost: 4, target: 'area', r: 9, text: 'Rain for a while: crops grow three times as fast, droughts and fires end, and villages fill their water.' },
    drought: { name: 'Drought', kind: 'Sky', cost: 6, target: 'area', r: 10, text: 'A long dry spell: crops wither, streams are no use for water, and fires spread fast.' },
    thunderstorm: { name: 'Thunderstorm', kind: 'Sky', cost: 5, target: 'area', r: 9, text: 'Lightning strikes again and again: trees and fields catch fire.' },
    omen: { name: 'Omen in the Sky', kind: 'Sky', cost: 5, target: 'area', r: 14, text: 'A sign in the sky. Your believers who see it are full of wonder; unhappy people of other gods may turn to you.' },
    herds: { name: 'Herds', kind: 'Life', cost: 3, target: 'area', r: 6, text: 'Deer and rabbits come to the land: meat for hunters.' },
    bloom: { name: 'Bloom', kind: 'Life', cost: 4, target: 'area', r: 7, text: 'Forest springs up on open ground and ash: wood for building and warmth.' },
    fertile: { name: 'Fertile Soil', kind: 'Life', cost: 4, target: 'area', r: 8, text: 'For a while, crops here grow twice and a half as fast.' },
    wolves: { name: 'Wolf Pack', kind: 'Wrath', cost: 5, target: 'point', r: 1.5, text: 'Three hungry wolves appear. They hunt deer and rabbits, and people when they are hungry enough.' },
    locusts: { name: 'Locusts', kind: 'Wrath', cost: 5, target: 'area', r: 6, text: 'A swarm eats every crop it passes over.' },
    plague: { name: 'Plague', kind: 'Wrath', cost: 7, target: 'village', text: 'Three people fall sick, and the sickness spreads to those near them. The sick die unless they are cured.' },
    discord: { name: 'Discord', kind: 'Wrath', cost: 5, target: 'village', text: 'People who do not worship you quarrel: they feel unsafe and lose their wonder, and some leave.' },
    // more for the villages
    market: { name: 'Market Day', kind: 'Village', cost: 4, target: 'village', text: 'Traders come to the square: the village gains 8 food and 8 wood, and everyone there is full of wonder.' },
    healer: { name: "Healer's Hut", kind: 'Village', cost: 5, target: 'village', text: 'A healer settles here: the sick get well by themselves, and sickness does not spread from them.' },
    mill: { name: 'Windmill', kind: 'Village', cost: 6, target: 'village', text: 'A windmill grinds the grain: every harvest here brings half as much food again.' },
    irrigation: { name: 'Irrigation', kind: 'Village', cost: 4, target: 'village', text: "Ditches from the nearest water: this village's crops grow as fast as if they stood by a river." },
    statue: { name: 'Statue of You', kind: 'Village', cost: 7, target: 'village', text: 'A statue of you in the square: your believers in and around this village are always full of wonder.' },
    wedding: { name: 'Wedding', kind: 'Village', cost: 4, target: 'village', text: 'Two families join: the whole village dances, and two children are born.' },
    storytellers: { name: 'Storytellers', kind: 'Village', cost: 4, target: 'village', text: 'Old stories of you are told: your believers here are full of wonder, and unhappy people of other gods here may turn to you.' },
    lanterns: { name: 'Lantern Night', kind: 'Village', cost: 5, target: 'village', text: 'Lanterns float up into the dark: wonder for everyone here, and unhappy people in the villages round about may turn to you.' },
    miracle_child: { name: 'Miracle Child', kind: 'Village', cost: 7, target: 'village', text: 'A child is born here who is your prophet from the first day.' },
    road: { name: 'Road', kind: 'Village', cost: 3, target: 'line', text: 'Draw a road: people walk twice as fast along it, and cross rivers on it.' },
    wall: { name: 'Stone Wall', kind: 'Village', cost: 5, target: 'line', text: 'Draw a wall: nobody can cross it, not people and not wolves.' },
    woodpile: { name: 'Woodpile', kind: 'Village', cost: 2, target: 'village', text: '12 wood for the village: for new houses and warm hearths in winter.' },
    // more for the land
    quake: { name: 'Earthquake', kind: 'Earth', cost: 6, target: 'area', r: 7, text: 'The ground shakes: houses fall, and people are thrown down and afraid for a long while.' },
    level: { name: 'Level Ground', kind: 'Earth', cost: 4, target: 'area', r: 7, text: 'The ground here is smoothed flat: easier walking, and good farming.' },
    raise_land: { name: 'Land from the Sea', kind: 'Earth', cost: 7, target: 'area', r: 6, text: 'New ground rises from the sea along the shore here.' },
    spring: { name: 'Hot Spring', kind: 'Earth', cost: 4, target: 'point', r: 1.5, text: 'Warm water bubbles up: fresh water, and wonder for everyone who lives near it.' },
    great_wave: { name: 'Great Wave', kind: 'Earth', cost: 7, target: 'area', r: 8, text: 'A wave sweeps in from the sea: fields and houses near the shore are washed away.' },
    // more weather
    sunshine: { name: 'Sunshine', kind: 'Sky', cost: 3, target: 'area', r: 9, text: 'Long warm days: crops grow twice as fast for a while, and your believers are cheerful.' },
    blizzard: { name: 'Blizzard', kind: 'Sky', cost: 6, target: 'area', r: 10, text: 'A freezing storm: crops stop growing, hearths burn wood fast, and people without warm homes fall sick.' },
    rainbow: { name: 'Rainbow', kind: 'Sky', cost: 4, target: 'area', r: 10, text: 'Everyone under it is full of wonder, and you gain 1 praise now for every 2 of your believers there.' },
    star_fall: { name: 'Falling Star', kind: 'Sky', cost: 5, target: 'point', r: 2, text: 'A star falls here: a small crater and a fire, and wonder for everyone who sees it, of every faith.' },
    flood: { name: 'Flood', kind: 'Sky', cost: 6, target: 'area', r: 7, text: 'The rivers burst their banks: fields near the water are ruined, and houses beside it washed away.' },
    gale: { name: 'Gale', kind: 'Sky', cost: 5, target: 'area', r: 9, text: 'A great wind: people are knocked down, roofs blow off, fires leap, and fallen trees give wood.' },
    // more living things
    flock: { name: 'Flock of Sheep', kind: 'Life', cost: 4, target: 'point', r: 3, text: 'Six sheep graze here: the nearest village gets milk and wool from them every day. Wolves love them.' },
    shoal: { name: 'Fish Shoal', kind: 'Life', cost: 3, target: 'area', r: 10, text: 'Fish crowd the water: fishers here catch three times as much for a while.' },
    herbs: { name: 'Healing Herbs', kind: 'Life', cost: 4, target: 'area', r: 6, text: 'Herbs spring up: for a while, the sick here get well by themselves.' },
    grove: { name: 'Sacred Grove', kind: 'Life', cost: 6, target: 'point', r: 2, text: 'A great tree grows here: your believers who live near it are always full of wonder.' },
    // more wrath
    spark: { name: 'Spark', kind: 'Wrath', cost: 3, target: 'point', r: 1, text: 'A fire starts here.' },
    rats: { name: 'Rats', kind: 'Wrath', cost: 5, target: 'village', text: "Rats swarm the stores: the village's food is eaten away over half a season." },
    desecrate: { name: 'Desecrate', kind: 'Wrath', cost: 7, target: 'village', text: 'The temples of other gods here crumble.' },
    silence: { name: 'Silence', kind: 'Wrath', cost: 4, target: 'village', text: 'Prophets of other gods here lose their voice.' },
    dread: { name: 'Dread', kind: 'Wrath', cost: 4, target: 'village', text: 'Nightmares: your believers here pray out of fear (1 praise each, now), but everyone here feels unsafe for a while.' },
  };
  const DECK = { fire_festival: 3, harvest_feast: 3, raise_houses: 4, granary: 2, well: 3, temple: 3, dock: 2, palisade: 2, outpost: 4, grow: 3, call: 1, missionaries: 2, rift: 3, uplift: 2, sink: 2, channel: 2, landslide: 2, volcano: 1, rain: 4, drought: 2, thunderstorm: 2, omen: 2, herds: 3, bloom: 3, fertile: 3, wolves: 2, locusts: 2, plague: 2, discord: 2,
    market: 3, healer: 2, mill: 2, irrigation: 2, statue: 1, wedding: 2, storytellers: 2, lanterns: 2, miracle_child: 1, road: 3, wall: 2, woodpile: 2,
    quake: 2, level: 2, raise_land: 1, spring: 2, great_wave: 1, sunshine: 3, blizzard: 2, rainbow: 2, star_fall: 2, flood: 2, gale: 2,
    flock: 3, shoal: 2, herbs: 2, grove: 1, spark: 3, rats: 2, desecrate: 1, silence: 2, dread: 2 };
  // harm aimed at other gods' people gathers for a few seconds before it falls: long enough to see it coming and break it with a Bless
  const GATHER = 6, BREAK_R = 2;
  const WRATH = { curse: 1, wolves: 1, locusts: 1, plague: 1, discord: 1, drought: 1, thunderstorm: 1, quake: 1, great_wave: 1, blizzard: 1, flood: 1, gale: 1, spark: 1, rats: 1, desecrate: 1, silence: 1, dread: 1 };
  const HARM = Object.assign({ volcano: 1, rift: 1, sink: 1, landslide: 1 }, WRATH);
  const WISHES = {
    heal: { text: 'Heal our sick', reward: 6 },
    water: { text: 'Fresh water', reward: 6 },
    food: { text: 'Bread for the hungry', reward: 5 },
    homes: { text: 'Homes for our children', reward: 5 },
    wolves: { text: 'Drive off the wolves', reward: 6 },
    fire: { text: 'Put out the fire', reward: 5 },
    rain: { text: 'Rain for our fields', reward: 4 },
    festival: { text: 'A festival!', reward: 4 },
    temple: { text: 'A temple to pray in', reward: 5 },
  };
  const TF = []; TF[B.MEADOW] = 1; TF[B.BEACH] = 1; TF[B.HEATH] = 1.1; TF[B.FOREST] = 1.25; TF[B.MARSH] = 1.5; TF[B.ROCK] = 1.35; TF[B.SNOW] = 1.8;
  const UP = 70, DOWN = 18;
  const SQ2 = Math.SQRT2, NX = [1, -1, 0, 0, 1, 1, -1, -1], NY = [0, 0, 1, -1, 1, -1, 1, -1], ND = [1, 1, 1, 1, SQ2, SQ2, SQ2, SQ2];

  /* ---------- a new world ---------- */
  function newWorld(seed, o = {}) {
    const L = LAND.create(seed), N = L.N, n = N * N;
    const W = { seed, L, N, n, t: 0, phase: 0, phaseT: 0, season: 0, over: false, rng: LAND.rng(LAND.hash(seed, 4242)), names: LAND.namer(seed), events: [], ver: 0, groundVer: 0, terrainVer: 0, fieldVer: 0 };
    W.ground = new Uint8Array(n); W.grow = new Float32Array(n); W.wood = new Float32Array(n); W.forest = new Uint8Array(n);
    W.fire = new Float32Array(n); W.fert = new Float32Array(n); W.ashT = new Float32Array(n); W.claim = new Int32Array(n).fill(-1);
    W.vown = new Int16Array(n).fill(-1); W.vbest = new Float32Array(n); W.wet = new Uint8Array(n); W.site = new Uint8Array(n);
    W.CX = new Float32Array(n); W.CZ = new Float32Array(n);
    for (let i = 0; i < n; i++) { const [x, z] = LAND.toWorld(L, i % N, (i / N) | 0); W.CX[i] = x; W.CZ[i] = z; }
    // woods: the most forested 30% of the land, leaving open meadow for fields
    const fq = []; for (let i = 0; i < n; i++) if (!L.sea[i] && L.lake[i] < 0) fq.push(L.forest[i]);
    fq.sort((a, b) => a - b);
    const fcut = Math.max(0.2, fq[Math.floor(fq.length * 0.7)] || 0.4);
    for (let i = 0; i < n; i++) {
      if (L.sea[i] || L.lake[i] >= 0) continue;
      const f = L.forest[i];
      if (f > fcut) { W.forest[i] = 1; W.wood[i] = Math.min(1, 0.45 + f * 0.6); }
    }
    W.fields = new Set(); W.burning = new Set(); W.ash = new Set(); W.lines = []; W.lineVer = 0;
    W.road = new Uint8Array(n); W.spring = new Uint8Array(n); W.springs = []; W.wonders = [];
    W.gods = GODS.slice(0, o.gods || 4).map((g, k) => ({ id: k, name: g.name, color: g.color, way: g.way, cpu: k > 0 || !!o.allCpu, praise: 10, hand: [], uses: {}, done: false, slots: null, spent: 0, earned: 0, wishes: 0 }));
    W.infl = W.gods.map(() => new Uint8Array(n));
    W.villages = []; W.people = []; W.animals = []; W.effects = []; W.pending = []; W.nextId = 1;
    W.deck = []; W.discard = [];
    for (const [k, c] of Object.entries(DECK)) for (let i = 0; i < c; i++) W.deck.push(k);
    shuffle(W.deck, W.rng);
    wetMap(W);
    homes(W);
    // a little wildlife to start with
    spawnAnimals(W, 'rabbit', 34); spawnAnimals(W, 'deer', 16); spawnAnimals(W, 'wolf', 3);
    for (const g of W.gods) { g.hand.push('outpost'); draw(W, g, 3); }
    influence(W);
    W.natural = planNature(W);
    return W;
  }
  function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // draw k cards; past the hand limit the oldest cards fade away
  function draw(W, g, k) {
    for (let i = 0; i < k; i++) {
      if (!W.deck.length) { W.deck = shuffle(W.discard, W.rng); W.discard = []; }
      if (!W.deck.length) return;
      g.hand.push(W.deck.pop());
    }
    while (g.hand.length > HAND_MAX) W.discard.push(g.hand.shift());
  }
  const walkable = (W, i) => i >= 0 && !W.L.sea[i] && W.L.lake[i] < 0 && W.ground[i] < CRACK;
  const cellAt = (W, x, z) => LAND.cellAt(W.L, x, z);
  const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  const ev = (W, e) => { W.events.push(e); };
  const freshWater = (W, i) => W.L.riverOf[i] >= 0 || W.L.lake[i] >= 0 || W.spring[i] === 1;
  // which cells are close to fresh water (crops there grow faster)
  function wetMap(W) {
    const { L, N, n } = W, d = new Uint8Array(n).fill(255), q = [];
    for (let i = 0; i < n; i++) if (!L.sea[i] && freshWater(W, i) && !inEffect(W, 'drought', i)) { d[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h]; if (d[i] >= 4) continue; const x = i % N, y = (i / N) | 0;
      for (let k = 0; k < 4; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (d[j] <= d[i] + 1) continue; d[j] = d[i] + 1; q.push(j); }
    }
    for (let i = 0; i < n; i++) W.wet[i] = d[i] <= 4 ? 1 : 0;
  }

  /* ---------- walking: costs, the field around each village, and long trips ---------- */
  let SDIST = null, SMARK = null, SGEN = 0, HC = new Float64Array(1 << 14), HK = new Int32Array(1 << 14);
  function dijkstra(W, cell, reach, par, cost) {
    const { L, N, n } = W, cells = [];
    if (!walkable(W, cell)) return cells;
    if (!SDIST || SDIST.length !== n) { SDIST = new Float64Array(n); SMARK = new Uint32Array(n); SGEN = 0; }
    const gen = ++SGEN, h = L.h, biome = L.biome, riv = L.riverOf;
    let hn = 0;
    const push = (c, k) => {
      if (hn >= HC.length) { const c2 = new Float64Array(HC.length * 2), k2 = new Int32Array(HK.length * 2); c2.set(HC); k2.set(HK); HC = c2; HK = k2; }
      let i = hn++;
      while (i > 0) { const p = (i - 1) >> 1; if (HC[p] <= c) break; HC[i] = HC[p]; HK[i] = HK[p]; i = p; }
      HC[i] = c; HK[i] = k;
    };
    SDIST[cell] = 0; SMARK[cell] = gen; push(0, cell); if (par) par[cell] = -1;
    while (hn) {
      const d = HC[0], i = HK[0], lc = HC[--hn], lk = HK[hn];
      if (hn) { let a = 0; for (;;) { const l = 2 * a + 1; if (l >= hn) break; const m = l + 1 < hn && HC[l + 1] < HC[l] ? l + 1 : l; if (HC[m] >= lc) break; HC[a] = HC[m]; HK[a] = HK[m]; a = m; } HC[a] = lc; HK[a] = lk; }
      if (d > SDIST[i]) continue;
      cells.push(i); if (cost) cost[i] = d;
      const x = i % N, y = (i / N) | 0, hi = h[i];
      for (let k = 0; k < 8; k++) {
        const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx; if (!walkable(W, j)) continue;
        const dh = h[j] - hi;
        let c = ND[k] + (dh > 0 ? UP * dh : -DOWN * dh);
        c *= TF[biome[j]] || 1;
        if (W.road[j]) c *= 0.5; else if (riv[j] >= 0) c *= 1.6;
        if (W.fire[j] > 0) c *= 4;
        const nd = d + c; if (nd > reach) continue;
        if (SMARK[j] !== gen || nd < SDIST[j]) { SMARK[j] = gen; SDIST[j] = nd; push(nd, j); if (par) par[j] = i; }
      }
    }
    return cells;
  }
  let RPAR = null;
  // a walking route between any two places (null: no way through)
  function routeTo(W, from, to) {
    if (!walkable(W, to)) return null;
    if (!RPAR || RPAR.length !== W.n) RPAR = new Int32Array(W.n);
    RPAR.fill(-2);
    dijkstra(W, to, 900, RPAR, null);
    if (RPAR[from] === -2) return null;
    const path = []; let c = from;
    while (c >= 0 && path.length < 2000) { path.push(c); c = RPAR[c]; }
    return path;
  }
  // a route inside one village's land, using the paths that lead to its square
  function pathIn(W, v, from, to) {
    const par = v.par; if (!par || par[from] === -2 || par[to] === -2) return null;
    const up = [], seen = new Map(); let c = to;
    while (c >= 0 && up.length < 600) { seen.set(c, up.length); up.push(c); c = par[c]; }
    const path = []; c = from;
    while (c >= 0 && !seen.has(c) && path.length < 600) { path.push(c); c = par[c]; }
    if (c < 0 || !seen.has(c)) return null;
    path.push(c);
    for (let i = seen.get(c) - 1; i >= 0; i--) path.push(up[i]);
    return path;
  }
  // who farms what: each village reaches out over the land; a place belongs to the one that reaches it most easily
  function layout(W) {
    const { n } = W;
    W.vown.fill(-1); W.vbest.fill(Infinity); W.site.fill(0);
    const live = W.villages.filter((v) => v.alive);
    for (const v of live) {
      if (!v.par) { v.par = new Int32Array(n); v.cost = new Float32Array(n); }
      v.par.fill(-2);
      const lv = LEVELS[v.level], cells = dijkstra(W, v.cell, lv.reach, v.par, v.cost);
      for (const c of cells) { const e = v.cost[c] / lv.power; if (e < W.vbest[c]) { W.vbest[c] = e; W.vown[c] = v.id; } }
    }
    for (const v of live) {
      v.land = []; for (let c = 0; c < n; c++) if (W.vown[c] === v.id) v.land.push(c);
      v.land.sort((a, b) => v.cost[a] - v.cost[b]);
      v.waterCell = -1; v.shoreCell = -1;
      for (const c of v.land) {
        if (v.waterCell < 0 && freshWater(W, c) && !inEffect(W, 'drought', c)) v.waterCell = c;
        if (v.waterCell < 0 && nextToLake(W, c) && !inEffect(W, 'drought', c)) v.waterCell = c;
        if (v.shoreCell < 0 && nextToWater(W, c)) v.shoreCell = c;
        if (v.waterCell >= 0 && v.shoreCell >= 0) break;
      }
      for (const h of v.houses) W.site[h.cell] = 1;
      W.site[v.cell] = 1;
      // land fit for fields: patches of open ground in a ring outside the houses, near enough to walk to
      const lv = LEVELS[v.level], N = W.N;
      v.plots = v.land.filter((c) => {
        if ((c % N) % FB !== 1 && (c % N) !== N - 1 || ((c / N) | 0) % FB !== 1 && ((c / N) | 0) !== N - 1) return false;
        if (v.cost[c] > lv.reach * 0.85 || v.cost[c] < lv.site * 0.7) return false;
        let ok = 0; for (const j of blockCells(W, c)) { if (W.site[j] === 1) return false; if (plotOK(W, j) && walkable(W, j)) ok++; }
        return ok >= 6;
      });
    }
  }
  const plotOK = (W, c) => { const b = W.L.biome[c]; return (b === B.MEADOW || b === B.HEATH || b === B.MARSH || b === B.FOREST) && W.L.riverOf[c] < 0 && W.ground[c] !== CRACK; };
  function nextTo(W, c, test) { const N = W.N, x = c % N, y = (c / N) | 0; for (let k = 0; k < 8; k++) { const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; if (test(ny * N + nx)) return true; } return false; }
  const nextToWater = (W, c) => nextTo(W, c, (j) => W.L.sea[j] || W.L.lake[j] >= 0);
  const nextToLake = (W, c) => nextTo(W, c, (j) => W.L.lake[j] >= 0);
  // fields: the island is ruled into 3 by 3 patches; a field is a patch that has been planted
  function blockOf(W, c) { const N = W.N, x = c % N, y = (c / N) | 0; return Math.min(N - 1, Math.floor(y / FB) * FB + 1) * N + Math.min(N - 1, Math.floor(x / FB) * FB + 1); }
  function blockCells(W, k) {
    const N = W.N, x = k % N, y = (k / N) | 0, out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N) out.push(ny * N + nx); }
    return out;
  }
  // every planted patch, with its cells (rebuilt only when a field is planted or lost)
  function farms(W) {
    if (W._fb && W._fbVer === W.fieldVer) return W._fb;
    const m = new Map();
    for (const c of W.fields) { const k = blockOf(W, c); let a = m.get(k); if (!a) { a = []; m.set(k, a); } a.push(c); }
    W._fb = m; W._fbVer = W.fieldVer;
    return m;
  }
  const farmOwner = (W, k, cells) => (W.vown[k] >= 0 ? W.vown[k] : W.vown[cells[0]]);
  const ripeShare = (W, cells) => { let r = 0; for (const c of cells) if (W.grow[c] >= 1) r++; return r / cells.length; };
  const meanGrow = (W, cells) => { let g = 0; for (const c of cells) g += W.grow[c]; return g / cells.length; };
  const sowable = (W, v, c) => (W.ground[c] === WILD || W.ground[c] === ASH) && W.wood[c] < 0.25 && !W.site[c] && W.fire[c] <= 0 && W.vown[c] === v.id && plotOK(W, c) && walkable(W, c);
  // where a village's farmland grows next: open ground beside its own fields, else the best ground past its houses.
  // Cached a few seconds, since it walks the village's land.
  function sowSpot(W, v) {
    if (W.t - (v.sowAt ?? -99) < 3 && v.sowList) { for (const c of v.sowList) if (W.claim[c] < 0 && sowable(W, v, c)) return c; }
    const lv = LEVELS[v.level], lo = lv.site * 0.9, hi = lv.reach * 0.8, best = [];
    for (const c of v.land) {
      const k = v.cost[c]; if (k > hi) break; if (k < lo || !sowable(W, v, c)) continue;
      const by = nextTo(W, c, (j) => W.ground[j] === FIELD && W.vown[j] === v.id);
      best.push([k - (by ? 8 : 0) - (W.fert[c] > 0 ? 3 : 0) + (Math.abs(W.L.h[c + 1] - W.L.h[c - 1]) + Math.abs(W.L.h[c + W.N] - W.L.h[c - W.N])) * 60, c]);
    }
    best.sort((a, b) => a[0] - b[0]);
    v.sowList = best.slice(0, 10).map((b) => b[1]); v.sowAt = W.t;
    for (const c of v.sowList) if (W.claim[c] < 0) return c;
    return -1;
  }
  // up to n of this village's field cells closest to c that pass the test: what one farmer works in one go
  function fieldNear(W, v, c, n, test) {
    const N = W.N, x = c % N, y = (c / N) | 0, out = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (W.ground[j] === FIELD && W.vown[j] === v.id && test(j)) out.push([dx * dx + dy * dy, j]);
    }
    out.sort((a, b) => a[0] - b[0]);
    return out.slice(0, n).map((o) => o[1]);
  }
  // a patch of up to n cells grown out from c over open ground, hugging the fields already there
  function sowPatch(W, v, c, n) {
    if (!sowable(W, v, c)) return [];
    const N = W.N, out = [c], seen = new Set([c]), lo = LEVELS[v.level].site * 0.9;
    while (out.length < n) {
      let best = -1, bs = -1e9;
      for (const a of out) {
        const x = a % N, y = (a / N) | 0;
        for (let k = 0; k < 4; k++) {
          const nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const j = ny * N + nx; if (seen.has(j)) continue;
          if (!sowable(W, v, j) || v.cost[j] < lo) { seen.add(j); continue; }
          let sc = 0; for (let q = 0; q < 8; q++) { const mx = nx + NX[q], my = ny + NY[q]; if (mx >= 0 && my >= 0 && mx < N && my < N) { const m = my * N + mx; if (W.ground[m] === FIELD || seen.has(m) && out.includes(m)) sc++; } }
          sc -= Math.hypot(W.CX[j] - W.CX[c], W.CZ[j] - W.CZ[c]) * 0.5; sc += LAND.hash(j, 31) % 100 / 300;
          if (sc > bs) { bs = sc; best = j; }
        }
      }
      if (best < 0) break;
      seen.add(best); out.push(best);
    }
    return out;
  }
  // how many fields a village has, and how many are ripe
  function farmsOf(W, v) { let n = 0, ripe = 0; for (const [k, cells] of farms(W)) { if (farmOwner(W, k, cells) !== v.id) continue; n += cells.length; for (const c of cells) if (W.grow[c] >= 1) ripe++; } return { n, ripe, cap: LEVELS[v.level].farms * 9 }; }

  /* ---------- villages ---------- */
  function homes(W) {
    const { L, N } = W, cand = [];
    for (let i = 0; i < W.n; i++) {
      if (!walkable(W, i) || L.riverOf[i] >= 0) continue;
      const d = L.distSea[i]; if (d < 4 || d > 14 || L.h[i] > 0.4) continue;
      // fresh water close by
      let wet = false; const x = i % N, y = (i / N) | 0;
      for (let dy = -6; dy <= 6 && !wet; dy++) for (let dx = -6; dx <= 6; dx++) { const j = (y + dy) * N + x + dx; if (j >= 0 && j < W.n && freshWater(W, j)) { wet = true; break; } }
      if (wet) cand.push(i);
    }
    const xy = (i) => [i % N, (i / N) | 0], gd = (a, b) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return Math.hypot(ax - bx, ay - by); };
    // each god's home: spread round the island, but near enough to meet (at most about 34 units apart counts as far enough)
    const chosen = [cand[Math.floor(W.rng() * cand.length)]];
    while (chosen.length < W.gods.length) {
      let best = -1, bd = -1;
      for (let k = 0; k < cand.length; k += 2) { const c = cand[k], d = Math.min(55, ...chosen.map((q) => gd(c, q))) + W.rng() * 2; if (d > bd) { bd = d; best = c; } }
      chosen.push(best);
    }
    shuffle(chosen, W.rng);
    const start = (v) => {
      v.food = 16; v.water = 12; v.wood = 10;
      layout(W);
      for (let h = 0; h < 2; h++) addHouse(W, v);
      // some farmland already in the ground: a few patches grown out from the good ground beyond the houses
      for (let k = 0; k < 3; k++) {
        v.sowAt = -99; const c = sowSpot(W, v); if (c < 0) break;
        const g0 = 0.15 + W.rng() * 0.7;
        for (const j of sowPatch(W, v, c, 7)) { plant(W, j); W.grow[j] = g0; W.forest[j] = 0; }
      }
    };
    const made = [];
    chosen.forEach((c, k) => {
      const v = addVillage(W, c, 1);
      W.gods[k].shrine = { x: W.CX[c], z: W.CZ[c], v: v.id };
      for (let p = 0; p < 6; p++) addPerson(W, v, k, W.CX[c] + (W.rng() - 0.5) * 3, W.CZ[c] + (W.rng() - 0.5) * 3);
      made.push(v);
    });
    // villages between the homes where every god has a few believers: the ground everyone fights over
    const shared = [];
    for (let s = 0; s < 2; s++) {
      let best = -1, bs = 1e9;
      for (let k = 0; k < cand.length; k += 2) {
        const c = cand[k], dh = chosen.map((q) => gd(c, q)).sort((a, b) => a - b), dmin = Math.min(dh[0], ...shared.map((q) => gd(c, q)));
        if (dmin < 28) continue;
        const sc = dh[0] + dh[1] + Math.abs(dh[0] - dh[1]) * 0.6 + W.rng() * 4;
        if (sc < bs) { bs = sc; best = c; }
      }
      if (best < 0) break;
      shared.push(best);
      const v = addVillage(W, best, 1);
      const faiths = W.gods.map((G, k) => k); shuffle(faiths, W.rng);
      faiths.forEach((g, k) => { for (let p = 0; p < (k === 0 ? 2 : 1); p++) addPerson(W, v, g, W.CX[best] + (W.rng() - 0.5) * 3, W.CZ[best] + (W.rng() - 0.5) * 3); });
      made.push(v);
    }
    // the ground under every village is partly levelled before anyone builds on it
    for (const v of made) levelSite(W, v, true);
    LAND.analyse(W.L); wetMap(W);
    for (const v of made) start(v);
    layout(W);
  }
  // villagers level the ground they build on, partly: a gentle terrace round the square that grows with the village.
  // The shore, lakes and rivers stay where they are.
  function levelSite(W, v, quiet) {
    const L = W.L, mask = new Uint8Array(W.n);
    for (let i = 0; i < W.n; i++) if (L.sea[i] || L.lake[i] >= 0 || L.riverOf[i] >= 0 || L.h[i] < 0.04) mask[i] = 1;
    const r = (LEVELS[v.level].site + 3) * L.cell;
    LAND.brush(L, v.x, v.z, r, 0.085, 'flatten', mask);
    LAND.brush(L, v.x, v.z, r * 1.2, 0.03, 'smooth', mask);
    if (quiet) return;
    LAND.analyse(L); W.terrainVer++; W.groundVer++; W.fieldVer++; wetMap(W);
  }
  function addVillage(W, cell, level) {
    const v = { id: W.villages.length, name: W.names.get('town', LAND.hash(W.seed, cell)), cell, x: W.CX[cell], z: W.CZ[cell], level, alive: true, houses: [], builds: { temple: {} }, food: 4, wood: 4, water: 4, foodCap: 30, ver: 0, wish: null, wishT: 0, help: W.gods.map(() => -99), festival: null, feast: 0, emptyT: 0, born: W.t, pop: 0, faith: W.gods.map(() => 0), mood: 4, jobs: {}, par: null, cost: null, land: [], plots: [] };
    W.villages.push(v);
    return v;
  }
  // the next free spot for a house: near the square, on dry open ground, spaced out
  function houseSite(W, v) {
    const lim = LEVELS[v.level].site, N = W.N;
    for (const c of v.land) {
      if (v.cost[c] > lim) break;
      // a growing village builds over its oldest fields, which move further out
      if (v.cost[c] < 2.6 || W.site[c] || W.ground[c] !== WILD && W.ground[c] !== ASH && W.ground[c] !== FIELD || W.L.riverOf[c] >= 0 || W.fire[c] > 0) continue;
      let ok = true; const x = c % N, y = (c / N) | 0;
      for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) { const j = (y + dy) * N + x + dx; if (j >= 0 && j < W.n && W.site[j]) { ok = false; break; } }
      if (ok) return c;
    }
    return -1;
  }
  function addHouse(W, v, cell) {
    const c = cell != null ? cell : houseSite(W, v); if (c < 0) return null;
    if (v.houses.length >= LEVELS[v.level].houses) return null;
    W.site[c] = 1; if (W.ground[c] === FIELD) { W.ground[c] = WILD; W.fields.delete(c); W.fieldVer++; }
    clearAround(W, c, 1); clearAround(W, v.cell, 3);
    const h = { cell: c, x: W.CX[c], z: W.CZ[c], rot: (LAND.hash(c, 3) % 628) / 100, people: [] };
    v.houses.push(h); v.ver++; W.groundVer++;
    return h;
  }
  // the trees right round a house or a square are cut down when it is built
  function clearAround(W, c, r) {
    const N = W.N, x = c % N, y = (c / N) | 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const j = (y + dy) * N + x + dx; if (j >= 0 && j < W.n) { W.wood[j] = 0; W.forest[j] = 0; } }
  }
  function removeHouse(W, v, h, why) {
    const i = v.houses.indexOf(h); if (i < 0) return;
    v.houses.splice(i, 1); W.site[h.cell] = 0;
    for (const p of W.people) if (p.house === h) p.house = null;
    v.ver++;
    ev(W, { type: 'ruin', x: h.x, z: h.z, why });
  }
  function addPerson(W, v, god, x, z) {
    const p = { id: W.nextId++, name: NAMES[Math.floor(W.rng() * NAMES.length)], v: v.id, god, x, z, px: x, pz: z, yaw: W.rng() * 6.28, jx: (W.rng() - 0.5) * 0.4, jz: (W.rng() - 0.5) * 0.4,
      house: null, job: 'farm', task: null, path: null, pi: 0, carry: null, amount: 0, hunger: W.rng() * 0.3, thirst: W.rng() * 0.3, sick: 0, plague: false, starveT: 0, dryT: 0,
      wonderT: 20, fearT: 0, fallT: 0, prophet: false, prophetT: 0, mood: 4, need: [1, 1, 1, 1, 1], acc: 0, accT: 0, anim: 'idle', animT: W.rng() * 10, dead: false, speedK: 0.85 + W.rng() * 0.3 };
    W.people.push(p);
    return p;
  }
  const peopleOf = (W, v) => W.people.filter((p) => !p.dead && p.v === v.id);
  // the god most people in a village worship (-1 if nobody leads)
  function majority(W, v) { let best = -1, bv = 0, tie = false; v.faith.forEach((c, g) => { if (c > bv) { bv = c; best = g; tie = false; } else if (c === bv && c > 0) tie = true; }); return tie ? -1 : best; }

  /* ---------- the ground: fields, forest, fire, ash ---------- */
  function plant(W, c) { W.ground[c] = FIELD; W.grow[c] = 0.02; W.wood[c] = 0; W.fields.add(c); W.ash.delete(c); W.groundVer++; W.fieldVer++; }
  function ignite(W, c, t = 11) { if (!walkable(W, c) || W.fire[c] > 0) return; W.fire[c] = t + W.rng() * 6; W.burning.add(c); W.groundVer++; }
  function toAsh(W, c) {
    if (W.ground[c] === FIELD) W.fieldVer++;
    W.ground[c] = ASH; W.grow[c] = 0; W.wood[c] = 0; W.ashT[c] = 0; W.fields.delete(c); W.ash.add(c); W.groundVer++;
  }
  const fuel = (W, c) => {
    if (!walkable(W, c) || W.ground[c] === ASH) return 0;
    if (W.wood[c] > 0.15) return W.wood[c];
    if (W.ground[c] === FIELD) return W.grow[c] > 0.5 ? 0.45 : 0.1;
    const b = W.L.biome[c]; return b === B.HEATH ? 0.12 : b === B.MEADOW ? 0.06 : 0;
  };
  // every half second: crops grow, forest regrows, fire spreads and burns out, ash turns back into rich ground
  function groundStep(W, dt) {
    const s = W.season, gs = GROW_S[s];
    for (const c of W.fields) {
      if (W.ground[c] !== FIELD) { W.fields.delete(c); W.fieldVer++; continue; }
      const vo = W.vown[c], wet = W.wet[c] || (vo >= 0 && W.villages[vo].builds.irrigation);
      let g = (1 / 55) * gs * (wet ? 1.25 : 0.75) * (W.fert[c] > 0 ? 2.5 : 1);
      if (W.effects.length && inEffect(W, 'sun', c)) g *= 2;
      if (inEffect(W, 'rain', c)) g *= 3;
      if (inEffect(W, 'drought', c)) g = -0.012;
      if (W.effects.length && inEffect(W, 'blizzard', c)) g = -0.004;
      W.grow[c] = Math.max(0, Math.min(1, W.grow[c] + g * dt));
    }
    if (W.fertCells) for (const c of W.fertCells) { W.fert[c] -= dt; if (W.fert[c] <= 0) { W.fert[c] = 0; W.fertCells.delete(c); } }
    if (s !== 3 && (Math.round(W.t * 2) % 4 === 0)) {
      for (let c = 0; c < W.n; c++) if (W.forest[c] && W.ground[c] === WILD && W.wood[c] < 1 && !W.site[c]) W.wood[c] = Math.min(1, W.wood[c] + 0.006 * dt * 4);
    }
    const dry = s === 1 ? 1.6 : s === 3 ? 0.3 : 1;
    for (const c of [...W.burning]) {
      W.fire[c] -= dt;
      if (W.fire[c] <= 0 || inEffect(W, 'rain', c)) { W.fire[c] = 0; W.burning.delete(c); toAsh(W, c); continue; }
      const N = W.N, x = c % N, y = (c / N) | 0, k0 = W.rng() * 8 | 0;
      for (let kk = 0; kk < 8; kk++) {
        const k = (kk + k0) % 8, nx = x + NX[k], ny = y + NY[k]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx; if (W.fire[j] > 0) continue;
        const f = fuel(W, j); if (!f) continue;
        const p = 0.011 * f * dry * (inEffect(W, 'drought', j) ? 2.5 : 1) * (inEffect(W, 'gale', j) ? 3 : 1) * dt;
        if (W.rng() < p) ignite(W, j);
      }
    }
    for (const c of [...W.ash]) {
      if (W.ground[c] !== ASH) { W.ash.delete(c); continue; }
      W.ashT[c] += dt;
      if (W.ashT[c] > 70 && W.fire[c] <= 0) { W.ground[c] = WILD; W.ash.delete(c); setFert(W, c, 50); W.groundVer++; }
    }
    W.groundVer++;
  }
  const shoalAt = (W, v) => (v.shoreCell >= 0 && inEffect(W, 'shoal', v.shoreCell) ? 3 : 1);
  function setFert(W, c, t) { if (!W.fertCells) W.fertCells = new Set(); W.fert[c] = Math.max(W.fert[c], t); W.fertCells.add(c); }

  /* ---------- effects that last a while: rain, drought, storms, locust swarms ---------- */
  function inEffect(W, kind, c) {
    if (!W.effects) return false;
    for (const e of W.effects) if (e.kind === kind && dist(W.CX[c], W.CZ[c], e.x, e.z) <= e.r) return true;
    return false;
  }
  function addEffect(W, e) { W.effects.push(e); if (e.kind === 'drought') { wetMap(W); layout(W); } }
  function effectsStep(W, dt) {
    for (const e of W.effects) {
      e.t -= dt;
      if (e.kind === 'rain') {
        for (const v of W.villages) if (v.alive && dist(v.x, v.z, e.x, e.z) < e.r) v.water = Math.max(v.water, waterCap(W, v));
      } else if (e.kind === 'storm') {
        e.next = (e.next || 0) - dt;
        if (e.next <= 0) {
          e.next = 2.6 + W.rng() * 3;
          const a = W.rng() * 6.28, d = Math.sqrt(W.rng()) * e.r, x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d, c = cellAt(W, x, z);
          ev(W, { type: 'bolt', x, z });
          if (walkable(W, c) && fuel(W, c) > 0.1) ignite(W, c);
          for (const p of W.people) if (!p.dead && dist(p.x, p.z, x, z) < 0.7) die(W, p, 'struck by lightning');
          for (const p of W.people) if (!p.dead && dist(p.x, p.z, x, z) < 5) p.fearT = Math.max(p.fearT, 10);
        }
      } else if (e.kind === 'locusts') {
        e.a = (e.a || W.rng() * 6.28) + (W.rng() - 0.5) * 0.8;
        const nx = e.x + Math.cos(e.a) * 0.8 * dt, nz = e.z + Math.sin(e.a) * 0.8 * dt;
        if (dist(nx, nz, e.ox, e.oz) < e.r) { e.x = nx; e.z = nz; } else e.a += Math.PI * 0.7;
        const c0 = cellAt(W, e.x, e.z), N = W.N, x0 = c0 % N, y0 = (c0 / N) | 0;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = (y0 + dy) * N + x0 + dx; if (j >= 0 && j < W.n && W.ground[j] === FIELD) W.grow[j] = Math.max(0, W.grow[j] - 0.6 * dt); }
      }
    }
    const before = W.effects.length;
    W.effects = W.effects.filter((e) => e.t > 0);
    if (W.effects.length !== before) { wetMap(W); layout(W); }
  }

  /* ---------- animals ---------- */
  function spawnAnimals(W, k, count, x, z, r) {
    const { L } = W;
    for (let i = 0, tries = 0; i < count && tries < count * 60; tries++) {
      let c;
      if (x != null) { const a = W.rng() * 6.28, d = Math.sqrt(W.rng()) * r; c = cellAt(W, x + Math.cos(a) * d, z + Math.sin(a) * d); }
      else c = Math.floor(W.rng() * W.n);
      if (!walkable(W, c)) continue;
      if (x == null) {
        const b = L.biome[c];
        if (k === 'rabbit' && b !== B.MEADOW && b !== B.HEATH) continue;
        if (k !== 'rabbit' && W.wood[c] < 0.3) continue;
        if (W.vown[c] >= 0 && k === 'wolf') continue;
      }
      W.animals.push({ id: W.nextId++, k, x: W.CX[c], z: W.CZ[c], px: W.CX[c], pz: W.CZ[c], yaw: W.rng() * 6.28, tx: W.CX[c], tz: W.CZ[c], hunger: k === 'wolf' ? 0.5 : 0, starveT: 0, dead: false, t: W.rng() * 5 });
      i++;
    }
  }
  const ASPEED = { rabbit: 0.7, deer: 0.8, wolf: 0.65, sheep: 0.4, rat: 0.6 };
  function animalStep(W, a, dt) {
    a.px = a.x; a.pz = a.z; a.t += dt;
    if (a.life != null) { a.life -= dt; if (a.life <= 0) { a.dead = true; return; } }
    let speed = ASPEED[a.k];
    if (a.k === 'wolf') {
      a.hunger = Math.min(1, a.hunger + dt / 100);
      if (a.hunger >= 1) { a.starveT += dt; if (a.starveT > 60) { a.dead = true; return; } } else a.starveT = 0;
      if (a.hunger > 0.4) {
        // hunt: the nearest prey; people only when starving, and never inside a palisade
        let prey = null, pd = 12;
        for (const b of W.animals) { if (b.dead || b.k === 'wolf' || b.k === 'rat') continue; const d = dist(a.x, a.z, b.x, b.z); if (d < pd) { pd = d; prey = b; } }
        if (a.hunger > 0.75) for (const p of W.people) {
          if (p.dead) continue; const d = dist(a.x, a.z, p.x, p.z); if (d >= Math.min(pd, 7)) continue;
          const v = W.villages[p.v]; if (v.builds.palisade && dist(p.x, p.z, v.x, v.z) < 9) continue;
          pd = d; prey = p;
        }
        if (prey) {
          a.tx = prey.x; a.tz = prey.z; speed = 1.25;
          if (pd < 0.5) {
            if (prey.k) prey.dead = true; else die(W, prey, 'killed by wolves');
            a.hunger = 0;
          }
        }
      }
    } else {
      // flee from wolves and people
      for (const b of W.animals) if (b.k === 'wolf' && !b.dead && dist(a.x, a.z, b.x, b.z) < 4) { a.tx = a.x + (a.x - b.x) * 2; a.tz = a.z + (a.z - b.z) * 2; speed *= 1.8; break; }
      // breed in spring and summer (sheep and rats do not breed here)
      const cap = a.k === 'rabbit' ? 90 : 40, rate = a.k === 'rabbit' ? 1 / 70 : 1 / 160;
      if ((a.k === 'rabbit' || a.k === 'deer') && W.season < 2 && W.rng() < rate * dt && W.animals.length < 220 && W.animals.filter((b) => b.k === a.k).length < cap) spawnAnimals(W, a.k, 1, a.x, a.z, 1);
      // rabbits nibble crops
      if (a.k === 'rabbit') { const c = cellAt(W, a.x, a.z); if (W.ground[c] === FIELD) W.grow[c] = Math.max(0, W.grow[c] - 0.02 * dt); }
    }
    if (a.k === 'wolf' && W.season === 0 && a.hunger < 0.3 && W.rng() < dt / 400 && W.animals.filter((b) => b.k === 'wolf').length < 9) spawnAnimals(W, 'wolf', 1, a.x, a.z, 1);
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.2 || W.rng() < dt / 10) {
      const ang = W.rng() * 6.28, r = 1.5 + W.rng() * 4; a.tx = a.x + Math.cos(ang) * r; a.tz = a.z + Math.sin(ang) * r;
      // sheep keep to their pasture, rats to the village stores
      if (a.hx != null && dist(a.tx, a.tz, a.hx, a.hz) > (a.k === 'rat' ? 3 : 5)) { const r2 = W.rng() * (a.k === 'rat' ? 2.5 : 4); a.tx = a.hx + Math.cos(ang) * r2; a.tz = a.hz + Math.sin(ang) * r2; }
      if (a.k === 'rabbit' && W.rng() < 0.4) { a.tx = a.x; a.tz = a.z; } // sit a while
      return;
    }
    const step = Math.min(d, speed * dt), nx = a.x + (dx / d) * step, nz = a.z + (dz / d) * step;
    if (!walkable(W, cellAt(W, nx, nz))) { a.tx = a.x - dx; a.tz = a.z - dz; return; }
    a.x = nx; a.z = nz; a.yaw = Math.atan2(dx, dz);
  }

  /* ---------- people ---------- */
  function die(W, p, why) {
    if (p.dead) return;
    p.dead = true;
    if (p.house) { const i = p.house.people.indexOf(p); if (i >= 0) p.house.people.splice(i, 1); p.house = null; }
    releaseClaim(W, p);
    ev(W, { type: 'death', x: p.x, z: p.z, god: p.god, name: p.name, why, v: p.v });
    W.villages[p.v].deaths = (W.villages[p.v].deaths || 0) + 1;
    W.villages[p.v].ver++;
  }
  function releaseClaim(W, p) { if (p.task && p.task.cell >= 0 && W.claim[p.task.cell] === p.id) W.claim[p.task.cell] = -1; }
  function setPath(W, p, to) {
    const v = W.villages[p.v], from = cellAt(W, p.x, p.z);
    let path = v.alive ? pathIn(W, v, from, to) : null;
    if (!path) path = routeTo(W, from, to);
    p.path = path; p.pi = 0;
    return !!path;
  }
  // step along the path; true when it ends (or breaks)
  function walk(W, p, dt) {
    if (!p.path) return true;
    if (p.pi >= p.path.length) { p.path = null; return true; }
    const c = p.path[p.pi];
    if (!walkable(W, c)) { p.path = null; return true; }
    // never walk into flames (unless already standing in them)
    if (W.fire[c] > 0 && !p.flee && W.fire[cellAt(W, p.x, p.z)] <= 0) { p.path = null; return true; }
    const ex = W.CX[c] + p.jx, ez = W.CZ[c] + p.jz, dx = ex - p.x, dz = ez - p.z, d = Math.hypot(dx, dz);
    const here = cellAt(W, p.x, p.z), slow = (W.road[here] ? 2 : W.L.riverOf[here] >= 0 ? 0.55 : 1) * (p.sick > 0 ? 0.5 : 1) * (p.carry ? 0.85 : 1);
    const sp = SPEED * p.speedK * slow * dt;
    p.anim = 'walk';
    if (d <= sp) { p.x = ex; p.z = ez; p.pi++; if (p.pi >= p.path.length) { p.path = null; return true; } return false; }
    p.x += (dx / d) * sp; p.z += (dz / d) * sp; p.yaw = Math.atan2(dx, dz);
    return false;
  }
  const homeCell = (W, p) => (p.house ? p.house.cell : W.villages[p.v].cell);
  function task(W, p, k, o = {}) { releaseClaim(W, p); p.task = Object.assign({ k, stage: 'go', t: 0, cell: -1 }, o); p.path = null; if (p.task.cell >= 0 && o.claim) W.claim[p.task.cell] = p.id; }
  function goHome(W, p, then) { p.task = { k: 'home', stage: 'go', t: 0, cell: -1, then }; setPath(W, p, homeCell(W, p)); }
  function deposit(W, p) {
    const v = W.villages[p.v];
    if (p.carry === 'food') v.food = Math.min(v.foodCap, v.food + p.amount);
    else if (p.carry === 'wood') v.wood = Math.min(40, v.wood + p.amount);
    else if (p.carry === 'water') v.water = Math.min(waterCap(W, v), v.water + p.amount);
    p.carry = null; p.amount = 0;
  }
  const waterCap = (W, v) => 10 + v.pop * 2;
  // pick something to do
  function think(W, p, v) {
    p.task = null;
    if (p.prophet) return task(W, p, 'preach');
    if (p.mood >= 3 && W.rng() < 0.1) { task(W, p, 'pray'); return setPath(W, p, prayCell(W, v, p.god)); }
    const j = p.job;
    if (j === 'water' && v.waterCell >= 0 && !v.builds.well) { task(W, p, 'water', { cell: v.waterCell }); return setPath(W, p, v.waterCell); }
    if (j === 'build') { const c = houseSite(W, v); if (c >= 0 && v.wood >= 4) { task(W, p, 'build', { cell: c }); W.site[c] = 2; return setPath(W, p, c); } }
    if (j === 'wood') { const c = nearest(W, v, (c) => W.wood[c] >= 0.35 && W.ground[c] === WILD && W.claim[c] < 0 && !W.site[c] && W.fire[c] <= 0); if (c >= 0) { task(W, p, 'chop', { cell: c, claim: true }); return setPath(W, p, c); } }
    if (j === 'hunt') {
      let best = null, bd = 18;
      for (const a of W.animals) { if (a.dead || a.k === 'wolf' || a.k === 'sheep' || a.k === 'rat' || W.vown[cellAt(W, a.x, a.z)] !== v.id) continue; const d = dist(a.x, a.z, p.x, p.z); if (d < bd) { bd = d; best = a; } }
      if (best) return task(W, p, 'hunt', { prey: best.id });
    }
    if (j === 'fish' && v.shoreCell >= 0) { task(W, p, 'fish', { cell: v.shoreCell }); return setPath(W, p, v.shoreCell); }
    // farming: harvest a ripe field, else plant a new one, else tend one that is growing
    const fm = farms(W), mine = [];
    for (const [k, cells] of fm) if (farmOwner(W, k, cells) === v.id) mine.push([k, cells]);
    const costOf = (k, cells) => { const c = v.par && v.par[k] !== -2 ? k : cells[0]; return v.par && v.par[c] !== -2 ? v.cost[c] : 99; };
    const pick = (test) => { let best = null, bc = 1e9; for (const [k, cells] of mine) { if (W.claim[k] >= 0 || !test(cells)) continue; const cc = costOf(k, cells); if (cc < bc) { bc = cc; best = [k, cells]; } } return best; };
    const goTo = (k, cells) => (walkable(W, k) && W.fire[k] <= 0 ? k : cells.find((c) => walkable(W, c)) ?? k);
    let f = pick((cells) => ripeShare(W, cells) >= 0.6);
    if (f) { task(W, p, 'harvest', { cell: f[0], claim: true }); return setPath(W, p, goTo(f[0], f[1])); }
    // the farmland grows as the village does: as much as its farmers can work, up to what its size allows
    let area = 0; for (const [, cells] of mine) area += cells.length;
    if (area < Math.min(LEVELS[v.level].farms, Math.ceil((v.jobs.farm || 1) * 0.8) + 1) * 9 && W.season !== 3) {
      const c = sowSpot(W, v);
      if (c >= 0) { v.sowAt = -99; task(W, p, 'plant', { cell: c, claim: true }); return setPath(W, p, c); }
    }
    if (mine.length && W.season !== 3 && W.rng() < 0.5) {
      f = pick((cells) => meanGrow(W, cells) < 0.85);
      if (f) { task(W, p, 'tend', { cell: f[0], claim: true }); return setPath(W, p, goTo(f[0], f[1])); }
    }
    // nothing to do: wander near the square
    task(W, p, 'wander');
    const a = W.rng() * 6.28, r = 2 + W.rng() * 5;
    setPath(W, p, cellAt(W, v.x + Math.cos(a) * r, v.z + Math.sin(a) * r));
  }
  function nearest(W, v, test, fieldsOnly) {
    if (fieldsOnly) { let best = -1, bc = 1e9; for (const c of W.fields) if (W.vown[c] === v.id && test(c) && v.cost[c] < bc) { bc = v.cost[c]; best = c; } return best; }
    for (const c of v.land) if (test(c)) return c;
    return -1;
  }
  function prayCell(W, v, g) { const t = v.builds.temple[g]; return t ? t.cell : v.cell; }
  function personStep(W, p, dt) {
    const v = W.villages[p.v];
    p.px = p.x; p.pz = p.z; p.animT += dt;
    // needs
    const winter = W.season === 3;
    p.hunger = Math.min(1, p.hunger + dt / (winter ? 50 : 85));
    p.thirst = Math.min(1, p.thirst + dt / 70);
    if (p.hunger > 0.5 && v.food >= 1) { v.food -= 1; p.hunger = 0; }
    if (p.thirst > 0.5) { if (v.builds.well) p.thirst = 0; else if (v.water >= 1) { v.water -= 1; p.thirst = 0; } }
    if (p.hunger >= 1) { p.starveT += dt; if (p.starveT > 40) return die(W, p, 'starved'); } else p.starveT = 0;
    if (p.thirst >= 1) { p.dryT += dt; if (p.dryT > 30 && p.sick <= 0) p.sick = 0.01; } else p.dryT = 0;
    if (p.sick > 0) {
      if (v.builds.healer || (W.effects.length && inEffect(W, 'herbs', cellAt(W, p.x, p.z)))) {
        p.heal = (p.heal || 0) + dt; p.plague = false;
        if (p.heal > 12) { p.sick = 0; p.heal = 0; }
      }
      p.sick += dt;
      if (p.sick > SICK_DIE) return die(W, p, 'sickness');
      if (p.plague && W.rng() < dt / 5) for (const q of W.people) if (!q.dead && q !== p && q.sick <= 0 && dist(p.x, p.z, q.x, q.z) < 1.2) { q.sick = 0.01; q.plague = true; break; }
    }
    p.wonderT -= dt; p.fearT -= dt; p.fallT -= dt;
    if (p.prophetT > 0) { p.prophetT -= dt; if (p.prophetT <= 0) p.prophet = false; }
    // mood: how many of the five needs are met
    let wonder = p.wonderT > 0 || !!v.builds.temple[p.god];
    if (!wonder) for (const w of W.wonders) if ((w.g < 0 || w.g === p.god) && dist(p.x, p.z, w.x, w.z) < w.r) { wonder = true; break; }
    const fed = p.hunger < 0.75, wet = p.thirst < 0.75, home = !!p.house && (!winter || v.wood > 0.5), safe = p.sick <= 0 && p.fearT <= 0;
    p.need[0] = fed; p.need[1] = wet; p.need[2] = home; p.need[3] = safe; p.need[4] = wonder;
    p.mood = fed + wet + home + safe + wonder;
    p.acc += p.mood * dt; p.accT += dt;
    // behaviour
    if (p.fallT > 0) { p.anim = 'fall'; return; }
    const here = cellAt(W, p.x, p.z);
    if (W.fire[here] > 0) {
      p.burnT = (p.burnT || 0) + dt; if (p.burnT > 5) return die(W, p, 'burned');
      if (!p.flee) { const c = safeFrom(W, here); releaseClaim(W, p); if (p.carry) deposit(W, p); p.task = null; p.flee = true; p.path = c >= 0 ? [c] : null; p.pi = 0; p.fearT = Math.max(p.fearT, 8); }
    } else p.burnT = 0;
    if (!walkable(W, here)) { const c = rescue(W, here); if (c >= 0) { p.x = W.CX[c]; p.z = W.CZ[c]; } }
    if (p.flee) {
      if (walk(W, p, dt) || !p.path) { p.flee = null; p.task = null; }
      p.anim = 'run'; return;
    }
    if (p.task && p.task.k === 'journey') return journeyStep(W, p, dt);
    if (p.sick > 0) return sickStep(W, p, v, dt);
    if (v.festival && !p.prophet) return danceStep(W, p, v.festival, dt);
    if (v.feast > 0 && !p.prophet) return danceStep(W, p, { x: v.x, z: v.z, r: 2.4 }, dt);
    if (!p.task) return think(W, p, v);
    taskStep(W, p, v, dt);
  }
  // somewhere dry to stand, near a place that just went under water or cracked open
  function rescue(W, c) {
    const N = W.N, x = c % N, y = (c / N) | 0;
    for (let r = 1; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const j = (y + dy) * N + x + dx; if (j >= 0 && j < W.n && walkable(W, j)) return j; }
    return -1;
  }
  // the nearest cell that is not burning and has no fire next to it
  function safeFrom(W, c) {
    const N = W.N, x = c % N, y = (c / N) | 0;
    for (let r = 1; r < 10; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const j = (y + dy) * N + x + dx;
      if (j < 0 || j >= W.n || !walkable(W, j) || W.fire[j] > 0 || nextTo(W, j, (k) => W.fire[k] > 0)) continue;
      return j;
    }
    return -1;
  }
  function sickStep(W, p, v, dt) {
    if (!p.task || p.task.k !== 'lie') { releaseClaim(W, p); p.task = { k: 'lie', stage: 'go', cell: -1 }; setPath(W, p, homeCell(W, p)); }
    if (p.path) { walk(W, p, dt); return; }
    p.anim = 'lie';
  }
  function danceStep(W, p, f, dt) {
    if (p.task && p.task.k !== 'dance') { releaseClaim(W, p); p.task = null; p.carry && deposit(W, p); }
    if (!p.task) { p.task = { k: 'dance', stage: 'go', cell: -1, a: W.rng() * 6.28 }; setPath(W, p, cellAt(W, f.x, f.z)); }
    const t = p.task;
    if (t.stage === 'go') { const d = dist(p.x, p.z, f.x, f.z); if (d > (f.r || 2) + 0.8 && p.path) { walk(W, p, dt); return; } t.stage = 'dance'; p.path = null; }
    t.a += dt * 0.32;
    const r = (f.r || 2.2) + Math.sin(p.animT * 2 + p.id) * 0.2, tx = f.x + Math.cos(t.a + p.id) * r, tz = f.z + Math.sin(t.a + p.id) * r;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), step = Math.min(d, 0.8 * dt);
    if (d > 0.01) { const nx = p.x + (dx / d) * step, nz = p.z + (dz / d) * step, nc = cellAt(W, nx, nz); if (walkable(W, nc) && W.fire[nc] <= 0) { p.x = nx; p.z = nz; } else t.a -= dt * 1.2; p.yaw = Math.atan2(f.x - p.x, f.z - p.z); }
    p.anim = 'dance';
  }
  function journeyStep(W, p, dt) {
    const t = p.task;
    if (!p.path) {
      // arrived (or the way was blocked)
      const at = cellAt(W, p.x, p.z);
      if (t.found != null && dist(p.x, p.z, W.CX[t.found], W.CZ[t.found]) < 2.5) return arriveOutpost(W, p, t);
      if (t.to != null && W.villages[t.to].alive) {
        const d = W.villages[t.to];
        if (dist(p.x, p.z, d.x, d.z) < 5) { join(W, p, d); if (t.preach) { p.prophet = true; p.prophetT = 60; } p.task = null; return; }
        if (setPath(W, p, d.cell)) return;
      }
      if (t.found != null && setPath(W, p, t.found)) return;
      void at; p.task = null; return;
    }
    walk(W, p, dt);
  }
  function join(W, p, v) {
    const old = W.villages[p.v];
    if (p.house) { const i = p.house.people.indexOf(p); if (i >= 0) p.house.people.splice(i, 1); p.house = null; }
    p.v = v.id; old.ver++; v.ver++;
  }
  function arriveOutpost(W, p, t) {
    let v = W.villages.find((x) => x.alive && x.foundCell === t.found);
    if (!v) {
      if (W.villages.some((x) => x.alive && dist(x.x, x.z, W.CX[t.found], W.CZ[t.found]) < GAP * W.L.cell * 0.8)) { p.task = null; return; }
      v = addVillage(W, t.found, 0); v.foundCell = t.found; v.food = 6; v.water = 4; v.wood = 6;
      levelSite(W, v); layout(W);
      addHouse(W, v); addHouse(W, v);
      ev(W, { type: 'found', v: v.id, god: p.god });
    }
    join(W, p, v); p.task = null;
    layout(W);
  }
  function taskStep(W, p, v, dt) {
    const t = p.task;
    if (t.k === 'preach') return preachStep(W, p, v, dt);
    if (t.k === 'hunt') return huntStep(W, p, v, dt);
    if (t.k === 'home') { if (walk(W, p, dt)) { deposit(W, p); p.task = null; } return; }
    if (t.stage === 'go') {
      const near = t.k === 'plant' || t.k === 'harvest' || t.k === 'tend' ? 1.6 : 0.6;
      if (!p.path && t.cell >= 0 && dist(p.x, p.z, W.CX[t.cell], W.CZ[t.cell]) > near) { if (!setPath(W, p, t.cell)) { releaseClaim(W, p); p.task = null; return; } }
      if (!walk(W, p, dt)) return;
      t.stage = 'work'; t.t = { plant: 5, harvest: 5, tend: 4, chop: 5, water: 2.4, build: 9, fish: 11, pray: 5, wander: 3 + W.rng() * 5 }[t.k] || 2;
    }
    if (t.stage === 'work') {
      t.t -= dt;
      p.anim = t.k === 'pray' ? 'pray' : t.k === 'wander' ? 'idle' : 'work';
      if (t.t > 0) return;
      const c = t.cell;
      switch (t.k) {
        case 'plant': for (const j of sowPatch(W, v, c, 7)) { plant(W, j); W.forest[j] = 0; } break;
        case 'tend': for (const j of fieldNear(W, v, c, 9, (j) => W.grow[j] < 1)) W.grow[j] = Math.min(1, W.grow[j] + 0.06); break;
        case 'harvest': {
          let food = 0;
          for (const j of fieldNear(W, v, c, 9, (j) => W.grow[j] >= 0.95)) { food += (W.season === 2 ? 1 : 0.7) * (W.fert[j] > 0 ? 1.3 : 1); W.grow[j] = 0.02; }
          if (food > 0) { p.carry = 'food'; p.amount = food * (v.builds.mill ? 1.5 : 1); W.groundVer++; }
          break;
        }
        case 'chop': if (W.wood[c] >= 0.3) { W.wood[c] -= 0.34; p.carry = 'wood'; p.amount = 2; W.groundVer++; } break;
        case 'water': p.carry = 'water'; p.amount = 7; break;
        case 'fish': p.carry = 'food'; p.amount = (v.builds.dock ? 3 : 1.6) * shoalAt(W, v); break;
        case 'build': if (v.wood >= 4 && W.site[c] === 2) { W.site[c] = 0; if (addHouse(W, v, c)) v.wood -= 4; } else if (W.site[c] === 2) W.site[c] = 0; break;
        case 'pray': ev(W, { type: 'mote', x: p.x, z: p.z, g: p.god }); break;
        default: break;
      }
      releaseClaim(W, p);
      if (p.carry) return goHome(W, p);
      p.task = null;
    }
  }
  function huntStep(W, p, v, dt) {
    const a = W.animals.find((x) => x.id === p.task.prey);
    if (!a || a.dead || dist(a.x, a.z, v.x, v.z) > 24) { p.task = null; return; }
    const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.55) { a.dead = true; p.carry = 'food'; p.amount = a.k === 'deer' ? 5 : 1.5; return goHome(W, p); }
    const step = SPEED * 1.15 * dt, nx = p.x + (dx / d) * step, nz = p.z + (dz / d) * step;
    if (!walkable(W, cellAt(W, nx, nz))) { p.task = null; return; }
    p.x = nx; p.z = nz; p.yaw = Math.atan2(dx, dz); p.anim = 'run';
  }
  // a prophet walks among the villagers and preaches; the unhappy listen most
  function preachStep(W, p, v, dt) {
    const t = p.task;
    if (t.stage === 'go') {
      if (!p.path) {
        const others = W.people.filter((q) => !q.dead && q.v === v.id && q !== p);
        const q = others.length ? others[Math.floor(W.rng() * others.length)] : null;
        if (!q) { const a = W.rng() * 6.28; setPath(W, p, cellAt(W, v.x + Math.cos(a) * 3, v.z + Math.sin(a) * 3)); }
        else setPath(W, p, cellAt(W, q.x, q.z));
        if (!p.path) { t.stage = 'preach'; t.t = 5; }
      }
      if (p.path && !walk(W, p, dt)) return;
      t.stage = 'preach'; t.t = 5;
    }
    p.anim = 'preach'; t.t -= dt;
    if (t.t > 0) return;
    for (const q of W.people) {
      if (q.dead || q === p || dist(p.x, p.z, q.x, q.z) > 4.5) continue;
      if (q.god === p.god) { q.wonderT = Math.max(q.wonderT, 25); continue; }
      const chance = [0.55, 0.55, 0.4, 0.22, 0.08, 0.03][q.mood];
      if (W.rng() < chance * 0.6) convert(W, q, p.god);
    }
    t.stage = 'go';
  }
  function convert(W, q, g) {
    if (q.god === g || q.dead) return;
    ev(W, { type: 'convert', x: q.x, z: q.z, from: q.god, to: g, name: q.name, v: q.v });
    q.god = g; q.wonderT = Math.max(q.wonderT, 30);
    if (q.prophet) { q.prophet = false; q.prophetT = 0; if (q.task && q.task.k === 'preach') q.task = null; }
    W.villages[q.v].ver++;
  }

  /* ---------- each second, for every village: houses, jobs, births, warmth, wishes ---------- */
  function villageStep(W, v, dt) {
    const ps = W.people.filter((p) => !p.dead && p.v === v.id && !(p.task && p.task.k === 'journey'));
    v.pop = ps.length; v.faith = W.gods.map(() => 0);
    v.sheep = 0; for (const a of W.animals) if (a.k === 'sheep' && !a.dead && a.home === v.id) v.sheep++;
    for (const p of ps) v.faith[p.god]++;
    if (!v.pop) { v.emptyT += dt; if (v.emptyT > 25 && !W.people.some((p) => !p.dead && p.task && p.task.k === 'journey' && (p.task.to === v.id || p.task.found === v.foundCell))) abandon(W, v); return; }
    v.emptyT = 0;
    // houses: everyone without one moves into one with room
    for (const h of v.houses) h.people = h.people.filter((p) => !p.dead && p.v === v.id);
    for (const p of ps) if (!p.house || !v.houses.includes(p.house)) { p.house = null; const h = v.houses.find((x) => x.people.length < HOUSE_CAP); if (h) { h.people.push(p); p.house = h; } }
    const homeless = ps.filter((p) => !p.house).length;
    v.homeless = homeless;
    // winter: fires in every hearth
    const freezing = W.effects.length && inEffect(W, 'blizzard', v.cell);
    if (W.season === 3 || freezing) v.wood = Math.max(0, v.wood - (v.pop / (freezing ? 25 : 55)) * dt);
    if (freezing) for (const p of ps) if ((!p.house || v.wood < 1) && p.sick <= 0 && W.rng() < 0.02 * dt) p.sick = 0.01;
    if (v.rats > 0) { v.rats -= dt; v.food = Math.max(0, v.food - 0.6 * dt); }
    if (v.sheep) v.food = Math.min(v.foodCap, v.food + v.sheep * 0.035 * dt);
    // jobs
    const able = ps.filter((p) => p.sick <= 0 && !p.prophet);
    const want = {};
    want.water = !v.builds.well && v.waterCell >= 0 ? (v.water < v.pop * 1.5 ? 2 : 1) : 0;
    want.build = homeless > 0 && v.wood >= 4 && v.houses.length < LEVELS[v.level].houses ? 1 : 0;
    const woodGoal = 6 + v.pop * (W.season >= 2 ? 1.2 : 0.5) + homeless * 4;
    want.wood = v.wood < woodGoal ? Math.max(1, Math.round(able.length * 0.22)) : 0;
    want.fish = v.shoreCell >= 0 ? (v.builds.dock ? 2 : 1) : 0;
    want.hunt = v.food < v.pop * 1.5 && W.animals.some((a) => !a.dead && a.k !== 'wolf' && W.vown[cellAt(W, a.x, a.z)] === v.id) ? 1 : 0;
    const jobs = {}; let k = 0;
    for (const j of ['water', 'build', 'wood', 'fish', 'hunt']) for (let i = 0; i < want[j] && k < able.length - 1; i++) { able[k].job = j; k++; jobs[j] = (jobs[j] || 0) + 1; }
    for (; k < able.length; k++) able[k].job = 'farm';
    jobs.farm = able.length - Object.values(jobs).reduce((a, b) => a + b, 0);
    v.jobs = jobs;
    // children, when there is food, room and good cheer
    let ms = 0; for (const p of ps) ms += p.mood; v.mood = ms / ps.length;
    const room = v.houses.length * HOUSE_CAP + 2 - v.pop;
    if (room > 0 && v.food >= v.pop * 0.5 && v.mood >= 3 && W.rng() < BIRTH_S[W.season] * dt * (0.008 + v.pop * 0.0012)) {
      const parent = ps[Math.floor(W.rng() * ps.length)];
      addPerson(W, v, parent.god, parent.x, parent.z).hunger = 0.2;
      v.ver++; ev(W, { type: 'birth', v: v.id, god: parent.god, x: parent.x, z: parent.z });
    }
    // the unhappy drift away to happier villages
    for (const p of ps) {
      if (p.mood > 1 || p.prophet || p.sick > 0 || W.rng() > dt / 25) continue;
      const to = W.villages.filter((u) => u.alive && u !== v && u.mood >= 3.5 && u.houses.length * HOUSE_CAP > u.pop && dist(u.x, u.z, v.x, v.z) < 40).sort((a, b) => dist(a.x, a.z, v.x, v.z) - dist(b.x, b.z, v.x, v.z))[0];
      if (to) { releaseClaim(W, p); p.task = { k: 'journey', to: to.id }; setPath(W, p, to.cell); ev(W, { type: 'leave', v: v.id, to: to.id, name: p.name, god: p.god }); }
    }
    if (v.feast > 0) v.feast -= dt;
    if (v.festival) { v.festival.t -= dt; if (v.festival.t <= 0) v.festival = null; }
    wishStep(W, v, ps, dt);
  }
  function abandon(W, v) {
    v.alive = false;
    W.wonders = W.wonders.filter((w) => w.v !== v.id);
    for (const h of v.houses.slice()) removeHouse(W, v, h, 'abandoned');
    ev(W, { type: 'abandon', v: v.id });
    layout(W);
  }
  // what a village asks for, and whether it has it yet
  function wishNeed(W, v, ps, kind) {
    const sick = ps.filter((p) => p.sick > 0).length;
    switch (kind) {
      case 'heal': return sick >= 2;
      case 'water': return !v.builds.well && v.waterCell < 0 && v.water < v.pop;
      case 'food': return v.food < 2 && ps.filter((p) => p.hunger > 0.7).length >= 2;
      case 'homes': return v.homeless >= 2;
      case 'wolves': return W.animals.some((a) => !a.dead && a.k === 'wolf' && W.vown[cellAt(W, a.x, a.z)] === v.id);
      case 'fire': { if (v.festival) return false; for (const c of W.burning) if (W.vown[c] === v.id && v.cost[c] < 18) return true; return false; }
      case 'rain': return W.effects.some((e) => e.kind === 'drought' && dist(e.x, e.z, v.x, v.z) < e.r + 3);
      case 'festival': return W.season === 2 && v.mood >= 3 && v.pop >= 5 && !v.festival && v.feast <= 0;
      case 'temple': return v.pop >= 8 && !Object.keys(v.builds.temple).length;
      default: return false;
    }
  }
  const WISH_ORDER = ['fire', 'heal', 'wolves', 'water', 'food', 'rain', 'homes', 'temple', 'festival'];
  function wishStep(W, v, ps, dt) {
    v.wishT -= dt;
    if (v.wish) {
      v.wish.t += dt;
      const k = v.wish.kind, still = k === 'festival' ? !v.wish.met : wishNeed(W, v, ps, k);
      const real = k === 'heal' ? (v.deaths || 0) === v.wish.deaths : k === 'homes' ? v.houses.length > v.wish.houses : k === 'temple' ? Object.keys(v.builds.temple).length > 0 : true;
      if (!still && !real) { ev(W, { type: 'faded', v: v.id, kind: k }); v.wish = null; v.wishT = 8; v.ver++; return; }
      if (!still) {
        // granted: whoever helped this village most recently gets the reward, and wins over its unhappy
        let g = -1, bt = W.t - 30;
        v.help.forEach((t, k) => { if (t > bt) { bt = t; g = k; } });
        if (g >= 0) {
          const r = WISHES[v.wish.kind].reward, G = W.gods[g];
          G.praise += r; G.earned += r; G.wishes++;
          ev(W, { type: 'granted', v: v.id, g, kind: v.wish.kind, reward: r });
          for (const p of ps) { p.wonderT = Math.max(p.wonderT, 30); if (p.god !== g && (p.mood <= 3 || (p.mood === 4 && W.rng() < 0.15))) convert(W, p, g); }
        } else ev(W, { type: 'faded', v: v.id, kind: v.wish.kind });
        v.wish = null; v.wishT = 8; v.ver++;
      } else if (v.wish.t > 80) { v.wish = null; v.wishT = 10; v.ver++; }
      return;
    }
    if (v.wishT > 0) return;
    v.wishT = 3;
    for (const k of WISH_ORDER) if (wishNeed(W, v, ps, k) && (k !== 'festival' || W.rng() < 0.15)) { v.wish = { kind: k, t: 0, text: WISHES[k].text, reward: WISHES[k].reward, houses: v.houses.length, deaths: v.deaths || 0 }; v.ver++; ev(W, { type: 'wish', v: v.id, kind: k }); break; }
  }

  /* ---------- influence: where each god can act ---------- */
  function influence(W) {
    const { N, n } = W;
    for (const m of W.infl) m.fill(0);
    for (const v of W.villages) {
      if (!v.alive) continue;
      const cnt = W.gods.map(() => 0);
      for (const p of W.people) if (!p.dead && p.v === v.id) cnt[p.god]++;
      const tot = cnt.reduce((a, b) => a + b, 0);
      cnt.forEach((k, g) => {
        if (!k) return;
        const m = W.infl[g];
        for (const c of v.land) m[c] = 1;
        m[v.cell] = 1;
        if (k * 2 < tot) return;
        // a band round villages where most people believe in you
        const q = v.land.slice(), d = new Uint8Array(n); for (const c of q) d[c] = 1;
        for (let h = 0; h < q.length; h++) {
          const i = q[h]; if (d[i] > 13) continue; const x = i % N, y = (i / N) | 0;
          for (let kk = 0; kk < 4; kk++) { const nx = x + NX[kk], ny = y + NY[kk]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (d[j] || W.L.sea[j]) continue; d[j] = d[i] + 1; m[j] = 1; q.push(j); }
        }
      });
    }
    // every god can always reach the land round its shrine, where it was first worshipped
    for (const G of W.gods) {
      if (!G.shrine) continue;
      const c0 = cellAt(W, G.shrine.x, G.shrine.z), x0 = c0 % N, y0 = (c0 / N) | 0, m = W.infl[G.id], R = 18;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { if (dx * dx + dy * dy > R * R) continue; const j = (y0 + dy) * N + x0 + dx; if (j >= 0 && j < n && !W.L.sea[j]) m[j] = 1; }
    }
    // and a ring round each prophet
    for (const p of W.people) {
      if (p.dead || !p.prophet) continue;
      const c0 = cellAt(W, p.x, p.z), x0 = c0 % N, y0 = (c0 / N) | 0, m = W.infl[p.god];
      for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { if (dx * dx + dy * dy > 81) continue; const j = (y0 + dy) * N + x0 + dx; if (j >= 0 && j < n && !W.L.sea[j]) m[j] = 1; }
    }
  }
  const inInflG = (W, g, x, z) => { const c = cellAt(W, x, z); return !W.L.sea[c] && W.infl[g][c] === 1; };

  /* ---------- the land moves: earthquakes, rifts, new hills and hollows ---------- */
  function quake(W, x, z, r, s) {
    ev(W, { type: 'quake', x, z, r, s });
    for (const p of W.people) if (!p.dead && dist(p.x, p.z, x, z) < r + 4) { p.fallT = 1.2 + W.rng() * 1.5; p.fearT = Math.max(p.fearT, 20); }
    for (const v of W.villages) if (v.alive) for (const h of v.houses.slice()) if (dist(h.x, h.z, x, z) < r * 0.8 && W.rng() < 0.25 * s) removeHouse(W, v, h, 'quake');
    for (const a of W.animals) if (dist(a.x, a.z, x, z) < r + 3) { a.tx = a.x + (a.x - x) * 3; a.tz = a.z + (a.z - z) * 3; }
  }
  // after the ground has moved: water is worked out again, and everything that was standing in it is dealt with
  function afterTerrain(W) {
    LAND.analyse(W.L);
    W.terrainVer++; W.groundVer++;
    for (let c = 0; c < W.n; c++) {
      if (W.L.sea[c] || W.L.lake[c] >= 0) {
        if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; }
        if (W.ground[c] !== CRACK) W.ground[c] = WILD;
        W.wood[c] = 0; W.fire[c] = 0; W.burning.delete(c);
      }
    }
    for (const v of W.villages) {
      if (!v.alive) continue;
      for (const h of v.houses.slice()) if (!walkable(W, h.cell)) removeHouse(W, v, h, 'flooded');
      if (!walkable(W, v.cell)) { const c = rescue(W, v.cell); if (c >= 0) { v.cell = c; v.x = W.CX[c]; v.z = W.CZ[c]; v.ver++; } }
    }
    for (const p of W.people) { if (p.dead) continue; const c = cellAt(W, p.x, p.z); if (!walkable(W, c)) { const r = rescue(W, c); if (r >= 0) { p.x = W.CX[r]; p.z = W.CZ[r]; } } p.path = null; if (p.task && p.task.k !== 'journey') { releaseClaim(W, p); p.task = null; } }
    for (const a of W.animals) { const c = cellAt(W, a.x, a.z); if (!walkable(W, c)) { const r = rescue(W, c); if (r >= 0) { a.x = W.CX[r]; a.z = W.CZ[r]; a.tx = a.x; a.tz = a.z; } } }
    for (const p of W.people) if (!p.dead && p.task && p.task.k === 'journey') { const t = p.task; setPath(W, p, t.found != null ? t.found : W.villages[t.to].cell); }
    wetMap(W); layout(W);
  }
  function lineCells(W, pts, w) {
    const out = new Set(), [a, b] = pts, len = dist(a[0], a[1], b[0], b[1]), steps = Math.max(2, Math.ceil(len / 0.25));
    for (let k = 0; k <= steps; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / steps, z = a[1] + ((b[1] - a[1]) * k) / steps, c0 = cellAt(W, x, z), N = W.N, x0 = c0 % N, y0 = (c0 / N) | 0, r = Math.ceil(w / W.L.cell);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const j = (y0 + dy) * N + x0 + dx; if (j >= 0 && j < W.n && dist(W.CX[j], W.CZ[j], x, z) <= w) out.add(j); }
    }
    return out;
  }
  function rift(W, pts) {
    const [a, b] = pts, len = dist(a[0], a[1], b[0], b[1]), steps = Math.ceil(len / 0.45);
    // a jagged line
    const jag = [];
    for (let k = 0; k <= steps; k++) { const t = k / steps, off = k && k < steps ? (W.rng() - 0.5) * 0.9 : 0, nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len; jag.push([a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + nz * off]); }
    for (const [x, z] of jag) LAND.brush(W.L, x, z, 1.1, 0.14, 'lower');
    const cells = new Set(); for (let k = 0; k < jag.length - 1; k++) for (const c of lineCells(W, [jag[k], jag[k + 1]], 0.55)) cells.add(c);
    for (const c of cells) { if (W.L.sea[c]) continue; if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; } W.ground[c] = CRACK; W.wood[c] = 0; W.grow[c] = 0; W.forest[c] = 0; W.fire[c] = 0; W.burning.delete(c); }
    for (const p of W.people) if (!p.dead && cells.has(cellAt(W, p.x, p.z))) { if (W.rng() < 0.4) die(W, p, 'fell into the rift'); else { const c = rescue(W, cellAt(W, p.x, p.z)); if (c >= 0) { p.x = W.CX[c]; p.z = W.CZ[c]; } } }
    for (const an of W.animals) if (cells.has(cellAt(W, an.x, an.z))) an.dead = true;
    for (const v of W.villages) if (v.alive) for (const h of v.houses.slice()) if (cells.has(h.cell)) removeHouse(W, v, h, 'rift');
    W.lines.push({ kind: 'rift', pts: jag });
    quake(W, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len / 2 + 3, 1);
    afterTerrain(W);
  }
  function shape(W, mode, x, z, r, amt, s) {
    LAND.brush(W.L, x, z, r, amt, mode);
    quake(W, x, z, r, s);
    afterTerrain(W);
  }

  /* ---------- casting: the three powers and the cards ---------- */
  const no = (why) => ({ ok: false, why });
  function costOf(W, g, key, target) {
    if (key === 'speak') { const p = target && target.person != null ? W.people.find((q) => q.id === target.person) : null; const n = W.people.filter((q) => !q.dead && q.prophet && q.god === g).length; return 6 + n * 2 + (p && p.god !== g ? 4 : 0) + 2 * (W.gods[g].uses.speak || 0); }
    if (POWERS[key]) return POWERS[key].cost + 2 * (W.gods[g].uses[key] || 0);
    return CARDS[key].cost;
  }
  const defOf = (key) => POWERS[key] || CARDS[key];
  function villageNear(W, x, z, r) { let best = null, bd = r; for (const v of W.villages) { if (!v.alive) continue; const d = dist(v.x, v.z, x, z); if (d < bd) { bd = d; best = v; } } return best; }
  function personNear(W, x, z, r) { let best = null, bd = r; for (const p of W.people) { if (p.dead) continue; const d = dist(p.x, p.z, x, z); if (d < bd) { bd = d; best = p; } } return best; }
  // the village a god's settlers leave from: the nearest one where most worship them, with people to spare
  function sourceVillage(W, g, x, z, min) {
    let best = null, bd = 1e9;
    for (const v of W.villages) {
      if (!v.alive || majority(W, v) !== g) continue;
      const k = W.people.filter((p) => !p.dead && p.v === v.id && p.god === g && p.sick <= 0 && !p.prophet && !(p.task && p.task.k === 'journey')).length;
      if (k < min) continue;
      const d = dist(v.x, v.z, x, z); if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  function fireSpot(W, v) {
    for (const c of v.land) {
      if (W.wood[c] < 0.4 || W.ground[c] !== WILD) continue;
      if (v.houses.some((h) => dist(h.x, h.z, W.CX[c], W.CZ[c]) < 4) || dist(v.x, v.z, W.CX[c], W.CZ[c]) < 5 || W.ground[c] === FIELD) continue;
      return c;
    }
    return -1;
  }
  // can god g use `key` on `target`? target: { x, z } | { village } | { person } | { line: [[x, z], [x, z]] }
  function check(W, g, key, target, landing) {
    const G = W.gods[g], d = defOf(key);
    if (!d) return no('No such power.');
    if (W.over) return no('The game is over.');
    // a gathered harm landing was paid for when it was cast: only the ground itself is checked again
    const inInfl = landing ? () => true : inInflG;
    if (!landing) {
      if (CARDS[key] && !G.hand.includes(key)) return no('That card is not in your hand.');
      const cost = costOf(W, g, key, target);
      if (G.praise < cost) return no(`Needs ${cost} praise.`);
    }
    if (!d.target) {
      if (key === 'call' && !W.people.some((p) => !p.dead && p.god === g && majority(W, W.villages[p.v]) !== g)) return no('None of your believers live among other faiths.');
      return { ok: true };
    }
    if (!target) return no(d.target === 'village' ? 'Choose a village.' : d.target === 'person' ? 'Choose a person.' : d.target === 'line' ? 'Draw a line.' : 'Choose a place.');
    if (d.target === 'area' || d.target === 'point') {
      if (target.x == null) return no('Choose a place.');
      const c = cellAt(W, target.x, target.z);
      if (W.L.sea[c]) return no('That is the sea.');
      if (!inInfl(W, g, target.x, target.z)) return no('Too far from your believers: you can only act where your people live, around villages that worship you, and near your prophets.');
      const near = cellsIn(W, target.x, target.z, (d.r || 1) + 3);
      if ((key === 'raise_land' || key === 'great_wave') && !near.some((j) => W.L.sea[j])) return no('That needs the sea close by.');
      if (key === 'raise_land' && !near.some((j) => !W.L.sea[j])) return no('Choose a place on the shore.');
      if (key === 'flood' && !cellsIn(W, target.x, target.z, d.r).some((j) => W.L.riverOf[j] >= 0 || W.L.lake[j] >= 0)) return no('There is no river or lake there to flood.');
      if ((key === 'spring' || key === 'grove' || key === 'flock') && !walkable(W, c)) return no('Choose open ground.');
      if (key === 'spring' && W.L.riverOf[c] >= 0) return no('There is a river there already.');
      if (key === 'flock' && !villageNear(W, target.x, target.z, 24)) return no('Sheep need a village nearby to look after them.');
      if (key === 'outpost') {
        if (!walkable(W, c)) return no('Nobody can live there.');
        const v = villageNear(W, target.x, target.z, GAP * W.L.cell); if (v) return no(`Too close to ${v.name}.`);
        if (!sourceVillage(W, g, target.x, target.z, 5)) return no('You need a village of your own with 5 healthy believers to spare settlers.');
      }
      return { ok: true };
    }
    if (d.target === 'line') {
      const l = target.line; if (!l || l.length < 2) return no('Draw a line.');
      const len = dist(l[0][0], l[0][1], l[1][0], l[1][1]);
      if (len < 2.5) return no('Draw a longer line.');
      if (len > (key === 'road' || key === 'wall' ? 24 : 18)) return no('That line is too long.');
      if (!inInfl(W, g, l[0][0], l[0][1])) return no('Start the line where your believers are.');
      return { ok: true };
    }
    if (d.target === 'village') {
      const v = W.villages[target.village]; if (!v || !v.alive) return no('Choose a village.');
      if (!landing && !W.infl[g][v.cell]) return no(`${v.name} is beyond your reach.`);
      const pop = peopleOf(W, v).length;
      switch (key) {
        case 'fire_festival': if (fireSpot(W, v) < 0) return no(`No forest near ${v.name} to burn.`); if (pop < 2) return no('Nobody there to dance.'); break;
        case 'harvest_feast': if (v.food < 4) return no(`${v.name} has too little food stored for a feast.`); break;
        case 'raise_houses': if (v.houses.length >= LEVELS[v.level].houses) return no(`${v.name} has no room for more houses: grow it first.`); break;
        case 'granary': if (v.builds.granary) return no(`${v.name} already has a granary.`); break;
        case 'well': if (v.builds.well) return no(`${v.name} already has a well.`); break;
        case 'dock': if (v.builds.dock) return no(`${v.name} already has a dock.`); if (v.shoreCell < 0) return no(`${v.name} is not on a shore.`); break;
        case 'palisade': if (v.builds.palisade) return no(`${v.name} already has a palisade.`); break;
        case 'temple': if (v.builds.temple[g]) return no(`${v.name} already has a temple to you.`); break;
        case 'grow': if (v.level >= 2) return no(`${v.name} is already a town.`); if (majority(W, v) !== g) return no(`Most people in ${v.name} must worship you.`); break;
        case 'missionaries': if (!sourceVillage(W, g, v.x, v.z, 4) || sourceVillage(W, g, v.x, v.z, 4) === v) return no('You need another village of your own to send them from.'); break;
        case 'plague': case 'discord': case 'wedding': case 'lanterns': case 'storytellers': case 'rats': if (pop < (key === 'wedding' ? 2 : 1)) return no('Nobody lives there.'); break;
        case 'healer': case 'mill': if (v.builds[key]) return no(`${v.name} already has ${key === 'mill' ? 'a windmill' : "a healer's hut"}.`); break;
        case 'irrigation': if (v.builds.irrigation) return no(`${v.name} is already irrigated.`); break;
        case 'statue': if (v.builds.statue && v.builds.statue[g]) return no(`${v.name} already has a statue of you.`); break;
        case 'miracle_child': if (!peopleOf(W, v).some((p) => p.god === g)) return no(`None of your believers live in ${v.name}.`); break;
        case 'desecrate': if (!Object.keys(v.builds.temple).some((k) => +k !== g)) return no(`There are no temples to other gods in ${v.name}.`); break;
        case 'silence': if (!peopleOf(W, v).some((p) => p.prophet && p.god !== g)) return no(`No prophets of other gods preach in ${v.name}.`); break;
        case 'dread': if (!peopleOf(W, v).some((p) => p.god === g)) return no(`None of your believers live in ${v.name}.`); break;
        default: break;
      }
      return { ok: true };
    }
    if (d.target === 'person') {
      const p = W.people.find((q) => q.id === target.person && !q.dead); if (!p) return no('Choose a person.');
      if (!inInfl(W, g, p.x, p.z)) return no(`${p.name} is beyond your reach.`);
      if (p.prophet && p.god === g) return no(`${p.name} is already your prophet.`);
      return { ok: true };
    }
    return { ok: true };
  }
  // record that god g helped the villages around (x, z): a granted wish pays whoever helped last
  function helped(W, g, x, z, r) { for (const v of W.villages) if (v.alive && dist(v.x, v.z, x, z) < r + 5) v.help[g] = W.t; }
  function cast(W, g, key, target) {
    const v0 = check(W, g, key, target); if (!v0.ok) return v0;
    const G = W.gods[g], d = defOf(key), cost = costOf(W, g, key, target);
    G.praise -= cost; G.spent += cost;
    if (POWERS[key]) G.uses[key] = (G.uses[key] || 0) + 1;
    if (CARDS[key]) { G.hand.splice(G.hand.indexOf(key), 1); W.discard.push(key); }
    const t = target || {}, v = t.village != null ? W.villages[t.village] : null;
    const x = v ? v.x : t.x != null ? t.x : t.line ? (t.line[0][0] + t.line[1][0]) / 2 : 0, z = v ? v.z : t.z != null ? t.z : t.line ? (t.line[0][1] + t.line[1][1]) / 2 : 0;
    const r = v ? 5 : t.line ? dist(t.line[0][0], t.line[0][1], t.line[1][0], t.line[1][1]) / 2 + 1 : d.r || 1.5;
    if (HARM[key] && victims(W, g, x, z, r + 3, v).length) {
      // it gathers as a dark cloud: everyone can see it coming, and a Bless there breaks it
      const P = { id: W.nextId++, g, key, t, x, z, r, village: v ? v.id : null, born: W.t, at: W.t + GATHER, seen: {} };
      W.pending.push(P);
      ev(W, { type: 'gather', id: P.id, g, key, x, z, r, line: t.line, village: P.village, at: P.at, who: victimGods(W, g, x, z, r + 3, v) });
      W.ver++;
      return { ok: true, gathering: P.id };
    }
    land(W, g, key, t, v, x, z);
    if (key === 'bless') breakHarm(W, g, x, z);
    return { ok: true };
  }
  function land(W, g, key, t, v, x, z) {
    const d = defOf(key);
    if (!WRATH[key] && d.target) helped(W, g, x, z, d.r || 2);
    if (v && !WRATH[key]) v.help[g] = W.t;
    apply(W, g, key, t, v);
    ev(W, { type: 'cast', g, key, x, z, r: d.r || 0, line: t.line, village: v ? v.id : null, person: t.person });
    W.ver++;
  }
  // the people of other gods a harm at (x, z) would fall on
  function victims(W, g, x, z, r, v) { return W.people.filter((p) => !p.dead && p.god !== g && (v ? p.v === v.id : dist(p.x, p.z, x, z) < r)); }
  function victimGods(W, g, x, z, r, v) { const s = new Set(); for (const p of victims(W, g, x, z, r, v)) s.add(p.god); return [...s]; }
  // a Bless breaks any harm still gathering over the place, unless it is the blesser's own
  function breakHarm(W, g, x, z) {
    for (const P of W.pending.slice()) {
      if (P.g === g || dist(P.x, P.z, x, z) > POWERS.bless.r + BREAK_R) continue;
      W.pending.splice(W.pending.indexOf(P), 1);
      ev(W, { type: 'broken', id: P.id, by: g, g: P.g, key: P.key, x: P.x, z: P.z, village: P.village });
    }
  }
  function landHarm(W) {
    for (const P of W.pending.slice()) {
      if (W.t < P.at) continue;
      W.pending.splice(W.pending.indexOf(P), 1);
      const v = P.village != null ? W.villages[P.village] : null, ok = check(W, P.g, P.key, P.t, true);
      if (!ok.ok || (v && !v.alive)) { ev(W, { type: 'fizzle', id: P.id, g: P.g, key: P.key, x: P.x, z: P.z, village: P.village, why: ok.why }); continue; }
      land(W, P.g, P.key, P.t, v, P.x, P.z);
    }
  }
  function cellsIn(W, x, z, r) {
    const out = [], c0 = cellAt(W, x, z), N = W.N, x0 = c0 % N, y0 = (c0 / N) | 0, rc = Math.ceil(r / W.L.cell);
    for (let dy = -rc; dy <= rc; dy++) for (let dx = -rc; dx <= rc; dx++) { const j = (y0 + dy) * N + x0 + dx; if (j < 0 || j >= W.n || x0 + dx < 0 || x0 + dx >= N) continue; if (dist(W.CX[j], W.CZ[j], x, z) <= r) out.push(j); }
    return out;
  }
  function wonderAround(W, g, x, z, r, t) { for (const p of W.people) if (!p.dead && p.god === g && dist(p.x, p.z, x, z) < r) p.wonderT = Math.max(p.wonderT, t); }
  function sendSettlers(W, src, g, n, o) {
    const ps = W.people.filter((p) => !p.dead && p.v === src.id && p.god === g && p.sick <= 0 && !p.prophet && !(p.task && p.task.k === 'journey')).slice(0, n);
    for (const p of ps) { releaseClaim(W, p); if (p.carry) deposit(W, p); p.task = Object.assign({ k: 'journey' }, o); setPath(W, p, o.found != null ? o.found : W.villages[o.to].cell); if (o.found != null) { src.food = Math.max(0, src.food - 2); } }
    return ps.length;
  }
  function apply(W, g, key, t, v) {
    const d = defOf(key);
    switch (key) {
      case 'bless': {
        for (const c of cellsIn(W, t.x, t.z, d.r)) {
          if (W.ground[c] === FIELD) W.grow[c] = 1;
          else if (W.ground[c] === ASH) { W.ground[c] = WILD; W.ash.delete(c); setFert(W, c, 40); }
          if (W.forest[c] && W.ground[c] === WILD && !W.site[c]) W.wood[c] = Math.min(1, W.wood[c] + 0.5);
          if (W.fire[c] > 0) { W.fire[c] = 0; W.burning.delete(c); }
        }
        for (const p of W.people) {
          if (p.dead || dist(p.x, p.z, t.x, t.z) > d.r + 0.5) continue;
          p.sick = 0; p.plague = false; p.hunger = Math.min(p.hunger, 0.4);
          if (p.god === g) p.wonderT = Math.max(p.wonderT, 45);
          else if (W.rng() < [0.7, 0.7, 0.6, 0.35, 0.05, 0][p.mood]) convert(W, p, g);
        }
        W.groundVer++; break;
      }
      case 'curse': {
        for (const c of cellsIn(W, t.x, t.z, d.r)) if (walkable(W, c) && (W.ground[c] === FIELD || W.wood[c] > 0.05 || W.L.biome[c] === B.MEADOW || W.L.biome[c] === B.HEATH)) toAsh(W, c);
        for (const a of W.animals) if (!a.dead && dist(a.x, a.z, t.x, t.z) < d.r) {
          a.dead = true;
          if (a.k === 'wolf') for (const vv of W.villages) if (vv.alive && W.vown[cellAt(W, a.x, a.z)] === vv.id) vv.help[g] = W.t;
        }
        for (const p of W.people) {
          if (p.dead) continue; const dd = dist(p.x, p.z, t.x, t.z);
          if (dd < d.r && p.sick <= 0) p.sick = 0.01;
          if (dd < d.r + 6) p.fearT = Math.max(p.fearT, 15);
        }
        break;
      }
      case 'speak': {
        const p = W.people.find((q) => q.id === t.person);
        if (p.god !== g) convert(W, p, g);
        p.prophet = true; p.prophetT = 0; p.sick = 0; p.wonderT = 999; releaseClaim(W, p); p.task = null; p.path = null;
        W.villages[p.v].ver++;
        break;
      }
      case 'fire_festival': {
        // a bonfire: the nearest stand of trees goes up together
        const c = fireSpot(W, v), N = W.N, x0 = c % N, y0 = (c / N) | 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = (y0 + dy) * N + x0 + dx; if (j >= 0 && j < W.n && dx * dx + dy * dy <= 5 && (W.wood[j] > 0.1 || W.rng() < 0.4)) ignite(W, j, 20 + W.rng() * 6); }
        v.festival = { x: W.CX[c], z: W.CZ[c], r: 3.6, t: 28 };
        for (const p of peopleOf(W, v)) { p.wonderT = Math.max(p.wonderT, 70); p.fearT = 0; }
        break;
      }
      case 'harvest_feast': {
        const ps = peopleOf(W, v); let food = v.food;
        for (const p of ps) { if (food >= 1) { food -= 1; p.hunger = 0; } p.wonderT = Math.max(p.wonderT, 50); }
        v.food = food; v.feast = 12;
        if (v.wish && v.wish.kind === 'festival') v.wish.met = true;
        break;
      }
      case 'raise_houses': { for (let k = 0; k < 3; k++) addHouse(W, v); break; }
      case 'granary': v.builds.granary = { cell: buildCell(W, v) }; v.foodCap += 30; v.food = Math.min(v.foodCap, v.food + 10); v.ver++; break;
      case 'well': v.builds.well = { cell: v.cell }; v.ver++; break;
      case 'dock': v.builds.dock = { cell: v.shoreCell }; v.ver++; break;
      case 'palisade': v.builds.palisade = true; v.ver++; for (const p of peopleOf(W, v)) p.fearT = 0; break;
      case 'temple': v.builds.temple[g] = { cell: buildCell(W, v) }; v.ver++; break;
      case 'outpost': { const c = cellAt(W, t.x, t.z), src = sourceVillage(W, g, t.x, t.z, 5); sendSettlers(W, src, g, 3, { found: c }); break; }
      case 'grow': v.level++; levelSite(W, v); layout(W); addHouse(W, v); addHouse(W, v); v.ver++; break;
      case 'call': {
        let k = 0;
        for (const p of W.people) {
          if (p.dead || p.god !== g || k >= 8) continue; const pv = W.villages[p.v]; if (majority(W, pv) === g) continue;
          const to = sourceVillage(W, g, p.x, p.z, 1); if (!to || to === pv) continue;
          releaseClaim(W, p); p.task = { k: 'journey', to: to.id }; setPath(W, p, to.cell); k++;
        }
        break;
      }
      case 'missionaries': { const src = sourceVillage(W, g, v.x, v.z, 4); sendSettlers(W, src, g, 2, { to: v.id, preach: true }); break; }
      case 'plague': { const ps = peopleOf(W, v); shuffle(ps, W.rng); for (const p of ps.slice(0, 3)) { p.sick = 0.01; p.plague = true; } break; }
      case 'discord': {
        for (const p of peopleOf(W, v)) {
          if (p.god === g) continue;
          p.fearT = Math.max(p.fearT, 35); p.wonderT = 0;
          if (W.rng() < 0.3) { const to = sourceVillage(W, p.god, p.x, p.z, 1); if (to && to !== v) { releaseClaim(W, p); p.task = { k: 'journey', to: to.id }; setPath(W, p, to.cell); } }
        }
        break;
      }
      case 'rift': rift(W, t.line); break;
      case 'channel': {
        const [a, b] = t.line, len = dist(a[0], a[1], b[0], b[1]), steps = Math.ceil(len / 0.5);
        for (let k = 0; k <= steps; k++) LAND.brush(W.L, a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps, 1.5, 0.05, 'lower');
        W.lines.push({ kind: 'channel', pts: [a, b] });
        quake(W, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len / 2, 0.3); afterTerrain(W); break;
      }
      case 'uplift': shape(W, 'raise', t.x, t.z, d.r, 0.1, 1); break;
      case 'sink': shape(W, 'lower', t.x, t.z, d.r, 0.13, 1); break;
      case 'landslide': shape(W, 'raise', t.x, t.z, d.r, 0.13, 0.6); break;
      case 'volcano': {
        LAND.brush(W.L, t.x, t.z, d.r, 0.3, 'raise'); LAND.brush(W.L, t.x, t.z, 1.2, 0.08, 'lower');
        quake(W, t.x, t.z, d.r + 3, 1.6); afterTerrain(W);
        for (const c of cellsIn(W, t.x, t.z, d.r)) { if (!walkable(W, c)) continue; if (fuel(W, c) > 0 || W.rng() < 0.5) ignite(W, c, 6 + W.rng() * 8); else toAsh(W, c); }
        ev(W, { type: 'volcano', x: t.x, z: t.z });
        break;
      }
      case 'rain': { const n0 = W.effects.length; W.effects = W.effects.filter((e) => !(e.kind === 'drought' && dist(e.x, e.z, t.x, t.z) < e.r + d.r * 0.5)); if (W.effects.length !== n0) { wetMap(W); layout(W); } }
        addEffect(W, { kind: 'rain', x: t.x, z: t.z, r: d.r, t: 30 }); for (const c of cellsIn(W, t.x, t.z, d.r)) if (W.fire[c] > 0) { W.fire[c] = 0; W.burning.delete(c); toAsh(W, c); } break;
      case 'drought': W.effects = W.effects.filter((e) => !(e.kind === 'rain' && dist(e.x, e.z, t.x, t.z) < e.r + d.r)); addEffect(W, { kind: 'drought', x: t.x, z: t.z, r: d.r, t: 55 }); break;
      case 'thunderstorm': addEffect(W, { kind: 'storm', x: t.x, z: t.z, r: d.r, t: 20 }); break;
      case 'omen': {
        for (const p of W.people) {
          if (p.dead || dist(p.x, p.z, t.x, t.z) > d.r) continue;
          if (p.god === g) p.wonderT = Math.max(p.wonderT, 60); else if (W.rng() < [0.5, 0.5, 0.45, 0.25, 0.03, 0][p.mood]) convert(W, p, g);
        }
        ev(W, { type: 'omen', x: t.x, z: t.z, g }); break;
      }
      case 'herds': spawnAnimals(W, 'deer', 3, t.x, t.z, d.r); spawnAnimals(W, 'rabbit', 6, t.x, t.z, d.r); break;
      case 'bloom': for (const c of cellsIn(W, t.x, t.z, d.r)) { if (!walkable(W, c) || W.ground[c] === FIELD || W.site[c] || W.L.riverOf[c] >= 0) continue; if (W.ground[c] === ASH) { W.ground[c] = WILD; W.ash.delete(c); } W.forest[c] = 1; W.wood[c] = Math.min(1, W.wood[c] + 0.75); } W.groundVer++; break;
      case 'fertile': for (const c of cellsIn(W, t.x, t.z, d.r)) setFert(W, c, 60); W.groundVer++; break;
      case 'wolves': spawnAnimals(W, 'wolf', 3, t.x, t.z, d.r); for (const a of W.animals.slice(-3)) a.hunger = 0.7; break;
      case 'locusts': addEffect(W, { kind: 'locusts', x: t.x, z: t.z, ox: t.x, oz: t.z, r: d.r, t: 22 }); break;
      // villages
      case 'market': v.food = Math.min(v.foodCap, v.food + 8); v.wood = Math.min(40, v.wood + 8); v.feast = Math.max(v.feast, 8); for (const p of peopleOf(W, v)) p.wonderT = Math.max(p.wonderT, 45); ev(W, { type: 'market', v: v.id }); break;
      case 'healer': v.builds.healer = { cell: buildCell(W, v) }; v.ver++; break;
      case 'mill': v.builds.mill = { cell: buildCell(W, v) }; v.ver++; break;
      case 'irrigation': v.builds.irrigation = { cell: buildCell(W, v) }; v.ver++; break;
      case 'statue': { if (!v.builds.statue) v.builds.statue = {}; const c = buildCell(W, v); v.builds.statue[g] = { cell: c }; W.wonders.push({ x: W.CX[c], z: W.CZ[c], g, r: 14, kind: 'statue', v: v.id }); v.ver++; break; }
      case 'wedding': {
        const ps = peopleOf(W, v), mine = ps.filter((p) => p.god === g), par = mine.length ? mine : ps;
        for (let k = 0; k < 2; k++) { const q0 = par[Math.floor(W.rng() * par.length)]; const kid = addPerson(W, v, q0.god, q0.x, q0.z); kid.hunger = 0.2; ev(W, { type: 'birth', v: v.id, god: q0.god, x: q0.x, z: q0.z }); }
        v.feast = Math.max(v.feast, 14); for (const p of ps) p.wonderT = Math.max(p.wonderT, 50); v.ver++; break;
      }
      case 'storytellers': for (const p of peopleOf(W, v)) { if (p.god === g) p.wonderT = Math.max(p.wonderT, 70); else if (W.rng() < [0.55, 0.55, 0.45, 0.3, 0.06, 0][p.mood]) convert(W, p, g); } break;
      case 'lanterns': {
        for (const p of peopleOf(W, v)) p.wonderT = Math.max(p.wonderT, 50);
        v.feast = Math.max(v.feast, 6);
        for (const u of W.villages) { if (!u.alive || u === v || dist(u.x, u.z, v.x, v.z) > 22) continue; for (const p of peopleOf(W, u)) if (p.god !== g && p.mood <= 3 && W.rng() < 0.3) convert(W, p, g); }
        ev(W, { type: 'lanterns', x: v.x, z: v.z, g }); break;
      }
      case 'miracle_child': { const par = peopleOf(W, v).find((p) => p.god === g); const kid = addPerson(W, v, g, par.x, par.z); kid.prophet = true; kid.prophetT = 0; kid.wonderT = 999; kid.hunger = 0; ev(W, { type: 'birth', v: v.id, god: g, x: par.x, z: par.z }); v.ver++; break; }
      case 'woodpile': v.wood = Math.min(40, v.wood + 12); break;
      case 'road': {
        const [a, b] = t.line;
        for (const c of lineCells(W, [a, b], 0.45)) if (!W.L.sea[c] && W.L.lake[c] < 0) { W.road[c] = 1; if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; W.ground[c] = WILD; } W.wood[c] = 0; W.forest[c] = 0; }
        W.lines.push({ kind: 'road', pts: [a, b] }); W.lineVer++; W.groundVer++;
        rethink(W); break;
      }
      case 'wall': {
        const [a, b] = t.line, cells = lineCells(W, [a, b], 0.36);
        for (const c of cells) { if (W.L.sea[c] || W.L.lake[c] >= 0) continue; if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; } W.ground[c] = WALL; W.wood[c] = 0; W.forest[c] = 0; W.fire[c] = 0; W.burning.delete(c); W.road[c] = 0; }
        for (const vv of W.villages) if (vv.alive) for (const h of vv.houses.slice()) if (cells.has(h.cell)) removeHouse(W, vv, h, 'wall');
        W.lines.push({ kind: 'wall', pts: [a, b] }); W.lineVer++; W.groundVer++;
        rethink(W); break;
      }
      // the land
      case 'quake': {
        quake(W, t.x, t.z, d.r, 1.6);
        for (const p of W.people) if (!p.dead && dist(p.x, p.z, t.x, t.z) < d.r + 2) p.fearT = Math.max(p.fearT, 40);
        break;
      }
      case 'level': LAND.brush(W.L, t.x, t.z, d.r, 0.09, 'flatten'); quake(W, t.x, t.z, d.r, 0.25); afterTerrain(W); break;
      case 'raise_land': {
        const mask = new Uint8Array(W.n); for (let i = 0; i < W.n; i++) if (W.L.h[i] > 0.03) mask[i] = 1;
        LAND.brush(W.L, t.x, t.z, d.r, 0.26, 'raise', mask); quake(W, t.x, t.z, d.r, 0.6); afterTerrain(W); break;
      }
      case 'spring': {
        const c0 = cellAt(W, t.x, t.z);
        for (const c of cellsIn(W, t.x, t.z, 0.7)) if (walkable(W, c)) W.spring[c] = 1;
        W.spring[c0] = 1; W.springs.push({ x: W.CX[c0], z: W.CZ[c0] }); W.wonders.push({ x: W.CX[c0], z: W.CZ[c0], g: -1, r: 6, kind: 'spring' });
        W.lineVer++; wetMap(W); layout(W); break;
      }
      case 'great_wave': {
        const cells = cellsIn(W, t.x, t.z, d.r).filter((c) => !W.L.sea[c] && W.L.distSea[c] <= 5);
        const set = new Set(cells);
        for (const c of cells) { if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; W.ground[c] = WILD; } if (W.fire[c] > 0) { W.fire[c] = 0; W.burning.delete(c); } W.wood[c] *= 0.3; }
        for (const vv of W.villages) if (vv.alive) for (const h of vv.houses.slice()) if (set.has(h.cell) && W.rng() < 0.7) removeHouse(W, vv, h, 'wave');
        for (const p of W.people) if (!p.dead && set.has(cellAt(W, p.x, p.z))) { if (W.rng() < 0.12) die(W, p, 'swept away by the wave'); else { p.fallT = 2; p.fearT = Math.max(p.fearT, 30); } }
        for (const a of W.animals) if (set.has(cellAt(W, a.x, a.z)) && W.rng() < 0.5) a.dead = true;
        W.groundVer++; ev(W, { type: 'wave', x: t.x, z: t.z, r: d.r, cells: cells.slice(0, 400) }); break;
      }
      // the sky
      case 'sunshine': addEffect(W, { kind: 'sun', x: t.x, z: t.z, r: d.r, t: 30 }); wonderAround(W, g, t.x, t.z, d.r, 30); break;
      case 'blizzard': addEffect(W, { kind: 'blizzard', x: t.x, z: t.z, r: d.r, t: 30 }); break;
      case 'rainbow': {
        let k = 0; for (const p of W.people) { if (p.dead || dist(p.x, p.z, t.x, t.z) > d.r) continue; p.wonderT = Math.max(p.wonderT, 40); if (p.god === g) k++; }
        const gain = Math.floor(k / 2); G0(W, g).praise += gain; G0(W, g).earned += gain;
        ev(W, { type: 'rainbow', x: t.x, z: t.z, r: d.r, g, gain }); break;
      }
      case 'star_fall': {
        LAND.brush(W.L, t.x, t.z, 1.8, 0.05, 'lower');
        for (const p of W.people) { if (p.dead) continue; const dd = dist(p.x, p.z, t.x, t.z); if (dd < 1) die(W, p, 'struck by a falling star'); else if (dd < 16) p.wonderT = Math.max(p.wonderT, 60); }
        quake(W, t.x, t.z, 2.5, 0.5); afterTerrain(W);
        for (const c of cellsIn(W, t.x, t.z, 1.6)) if (walkable(W, c)) { if (fuel(W, c) > 0.05) ignite(W, c, 8); else toAsh(W, c); }
        ev(W, { type: 'star', x: t.x, z: t.z }); break;
      }
      case 'flood': {
        const cells = cellsIn(W, t.x, t.z, d.r).filter((c) => walkable(W, c) && nextTo(W, c, (j) => W.L.riverOf[j] >= 0 || W.L.lake[j] >= 0 || nextTo(W, j, (k) => W.L.riverOf[k] >= 0 || W.L.lake[k] >= 0)));
        const set = new Set(cells);
        for (const c of cells) { if (W.ground[c] === FIELD) W.grow[c] = 0; if (W.fire[c] > 0) { W.fire[c] = 0; W.burning.delete(c); } }
        for (const vv of W.villages) if (vv.alive) for (const h of vv.houses.slice()) if (set.has(h.cell) && W.rng() < 0.5) removeHouse(W, vv, h, 'flood');
        for (const p of W.people) if (!p.dead && set.has(cellAt(W, p.x, p.z))) { if (W.rng() < 0.05) die(W, p, 'drowned'); else { p.fallT = 1.5; p.fearT = Math.max(p.fearT, 20); } }
        addEffect(W, { kind: 'flood', x: t.x, z: t.z, r: d.r, t: 12 }); W.groundVer++; break;
      }
      case 'gale': {
        for (const p of W.people) if (!p.dead && dist(p.x, p.z, t.x, t.z) < d.r) { p.fallT = 1.5 + W.rng(); p.fearT = Math.max(p.fearT, 20); }
        for (const vv of W.villages) {
          if (!vv.alive) continue;
          for (const h of vv.houses.slice()) if (dist(h.x, h.z, t.x, t.z) < d.r && W.rng() < 0.15) removeHouse(W, vv, h, 'gale');
          if (dist(vv.x, vv.z, t.x, t.z) < d.r + 4) vv.wood = Math.min(40, vv.wood + 6);
        }
        for (const c of cellsIn(W, t.x, t.z, d.r)) if (W.wood[c] > 0.2 && W.rng() < 0.3) W.wood[c] *= 0.4;
        addEffect(W, { kind: 'gale', x: t.x, z: t.z, r: d.r, t: 20 }); W.groundVer++; break;
      }
      // living things
      case 'flock': {
        const home = villageNear(W, t.x, t.z, 24);
        spawnAnimals(W, 'sheep', 6, t.x, t.z, d.r);
        for (const a of W.animals.slice(-6)) if (a.k === 'sheep') { a.home = home.id; a.hx = t.x; a.hz = t.z; }
        break;
      }
      case 'shoal': addEffect(W, { kind: 'shoal', x: t.x, z: t.z, r: d.r, t: 60 }); break;
      case 'herbs': addEffect(W, { kind: 'herbs', x: t.x, z: t.z, r: d.r, t: 45 }); break;
      case 'grove': {
        const c0 = cellAt(W, t.x, t.z);
        for (const c of cellsIn(W, t.x, t.z, 1.4)) { if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; W.ground[c] = WILD; } W.wood[c] = 0; W.site[c] = 1; }
        W.wonders.push({ x: W.CX[c0], z: W.CZ[c0], g, r: 9, kind: 'grove' }); W.lineVer++; W.groundVer++; layout(W); break;
      }
      // wrath
      case 'spark': for (const c of cellsIn(W, t.x, t.z, d.r + 0.3)) if (walkable(W, c) && fuel(W, c) > 0) ignite(W, c, 12); break;
      case 'rats': {
        v.rats = 30; spawnAnimals(W, 'rat', 7, v.x, v.z, 2.5);
        for (const a of W.animals.slice(-7)) if (a.k === 'rat') { a.life = 30; a.hx = v.x; a.hz = v.z; }
        break;
      }
      case 'desecrate': for (const k of Object.keys(v.builds.temple)) if (+k !== g) { const tc = v.builds.temple[k].cell; delete v.builds.temple[k]; W.site[tc] = 0; ev(W, { type: 'ruin', x: W.CX[tc], z: W.CZ[tc], why: 'desecrated' }); } v.ver++; break;
      case 'silence': for (const p of peopleOf(W, v)) if (p.prophet && p.god !== g) { p.prophet = false; p.prophetT = 0; if (p.task && p.task.k === 'preach') p.task = null; } v.ver++; break;
      case 'dread': {
        let k = 0;
        for (const p of peopleOf(W, v)) { p.fearT = Math.max(p.fearT, 30); if (p.god === g) { k++; ev(W, { type: 'mote', x: p.x, z: p.z, g }); } }
        G0(W, g).praise += k; G0(W, g).earned += k; ev(W, { type: 'dread', v: v.id, g, gain: k }); break;
      }
      default: break;
    }
  }
  const G0 = (W, g) => W.gods[g];
  // after a road or a wall: everyone works out their way again
  function rethink(W) {
    for (const p of W.people) {
      if (p.dead) continue;
      const c = cellAt(W, p.x, p.z); if (!walkable(W, c)) { const r = rescue(W, c); if (r >= 0) { p.x = W.CX[r]; p.z = W.CZ[r]; } }
      if (p.task && p.task.k === 'journey') { const t = p.task; setPath(W, p, t.found != null ? t.found : W.villages[t.to].cell); continue; }
      p.path = null; if (p.task) { releaseClaim(W, p); p.task = null; }
    }
    for (const a of W.animals) { const c = cellAt(W, a.x, a.z); if (!walkable(W, c)) { const r = rescue(W, c); if (r >= 0) { a.x = W.CX[r]; a.z = W.CZ[r]; a.tx = a.x; a.tz = a.z; } } }
    layout(W);
  }
  // a spot for a building: like a house plot but allowed a little closer in or further out; never on the square itself
  function buildCell(W, v) {
    let c = houseSite(W, v);
    if (c < 0) {
      const N = W.N, lim = LEVELS[v.level].site * 1.5;
      for (const j of v.land) {
        if (v.cost[j] > lim) break;
        if (v.cost[j] < 2 || W.site[j] || W.ground[j] !== WILD && W.ground[j] !== ASH || W.L.riverOf[j] >= 0 || W.fire[j] > 0) continue;
        let ok = true; const x = j % N, y = (j / N) | 0;
        for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2; dx++) { const k = (y + dy) * N + x + dx; if (k >= 0 && k < W.n && W.site[k]) { ok = false; break; } }
        if (ok) { c = j; break; }
      }
    }
    if (c < 0) for (const j of v.land) if (v.cost[j] >= 2 && !W.site[j] && walkable(W, j) && W.L.riverOf[j] < 0) { c = j; break; }
    if (c < 0) return v.cell;
    if (W.ground[c] === FIELD) { W.fields.delete(c); W.fieldVer++; W.ground[c] = WILD; }
    W.site[c] = 1; clearAround(W, c, 1); W.groundVer++;
    return c;
  }

  /* ---------- nature acts too: a few events each year, announced when the season starts ---------- */
  function planNature(W) {
    const plan = [];
    for (let ph = 0; ph < PHASES; ph++) {
      const s = ph % 4, r = W.rng(), at = 12 + W.rng() * 30;
      if (s === 1 && r < 0.6) plan.push({ ph, at, kind: r < 0.35 ? 'drought' : 'thunderstorm' });
      else if (s === 2 && r < 0.3) plan.push({ ph, at, kind: 'thunderstorm' });
      else if (s === 3 && r < 0.6) plan.push({ ph, at, kind: 'wolves' });
      else if (s === 0 && r < 0.2 && ph > 0) plan.push({ ph, at, kind: 'plague' });
    }
    return plan;
  }
  function natureStep(W) {
    for (const e of W.natural) {
      if (e.ph !== W.phase || e.done || W.phaseT < e.at) continue;
      e.done = true;
      const vs = W.villages.filter((v) => v.alive); if (!vs.length) continue;
      const v = vs[Math.floor(W.rng() * vs.length)], a = W.rng() * 6.28, x = v.x + Math.cos(a) * 7, z = v.z + Math.sin(a) * 7;
      if (e.kind === 'drought') addEffect(W, { kind: 'drought', x, z, r: 10, t: 45 });
      else if (e.kind === 'thunderstorm') addEffect(W, { kind: 'storm', x, z, r: 8, t: 16 });
      else if (e.kind === 'wolves') { spawnAnimals(W, 'wolf', 2, v.x + Math.cos(a) * 18, v.z + Math.sin(a) * 18, 3); for (const w of W.animals.slice(-2)) w.hunger = 0.6; }
      else if (e.kind === 'plague') { const ps = peopleOf(W, v); if (ps.length) { const p = ps[Math.floor(W.rng() * ps.length)]; p.sick = 0.01; p.plague = true; } }
      ev(W, { type: 'nature', kind: e.kind, x, z, v: v.id });
    }
  }

  /* ---------- the clock: ticks, phases, praise ---------- */
  function step(W) {
    if (W.over) return;
    const dt = DT;
    // W.hold (the tutorial's lessons): the island lives on, but the season clock, nature's events and the computer gods wait
    W.t += dt; if (!W.hold) W.phaseT += dt;
    for (const p of W.people) if (!p.dead) personStep(W, p, dt);
    for (const a of W.animals) if (!a.dead) animalStep(W, a, dt);
    effectsStep(W, dt);
    if (W.pending.length) landHarm(W);
    const tick = Math.round(W.t / dt);
    if (tick % 5 === 0) groundStep(W, dt * 5);
    if (tick % 10 === 0) {
      for (const v of W.villages) if (v.alive) villageStep(W, v, 1);
      W.people = W.people.filter((p) => !p.dead);
      W.animals = W.animals.filter((a) => !a.dead);
      influence(W);
      natureStep(W);
      // wolves near people frighten them
      for (const a of W.animals) if (a.k === 'wolf') for (const p of W.people) if (dist(a.x, a.z, p.x, p.z) < 4) { p.fearT = Math.max(p.fearT, 12); if (!p.flee && p.sick <= 0 && !(p.task && p.task.k === 'journey')) { const v = W.villages[p.v]; releaseClaim(W, p); p.task = null; p.flee = true; setPath(W, p, v.cell); } }
    }
    if (!W.hold) for (const G of W.gods) if (G.cpu) cpuStep(W, G);
    if (W.phaseT >= PHASE) endPhase(W);
  }
  function payout(W) {
    const list = [], tot = W.gods.map(() => 0);
    for (const v of W.villages) {
      if (!v.alive) continue;
      const per = W.gods.map(() => 0);
      for (const p of W.people) {
        if (p.dead || p.v !== v.id || p.accT <= 0) continue;
        let pr = praiseOf(p.acc / p.accT);
        if (v.builds.temple[p.god]) pr *= 1.5;
        if (p.prophet) pr += 1;
        per[p.god] += pr;
        p.acc = 0; p.accT = 0;
      }
      per.forEach((a, g) => { if (a > 0) { const r = Math.round(a); list.push({ v: v.id, g, amount: r }); tot[g] += r; } });
    }
    tot.forEach((a, g) => { W.gods[g].praise += a; W.gods[g].earned += a; });
    return { list, tot };
  }
  function endPhase(W) {
    const pay = payout(W);
    ev(W, { type: 'payout', phase: W.phase, season: W.season, list: pay.list, tot: pay.tot });
    W.phase++; W.phaseT = 0;
    if (W.phase >= PHASES) {
      // the last festival: every believer worships once more, by how they feel right now
      const fin = W.gods.map(() => 0);
      for (const p of W.people) if (!p.dead) fin[p.god] += praiseOf(p.mood);
      fin.forEach((a, g) => { fin[g] = Math.round(a); W.gods[g].praise += fin[g]; });
      W.over = true;
      const bel = believers(W);
      W.rank = W.gods.map((G, k) => k).sort((a, b) => W.gods[b].praise - W.gods[a].praise || bel[b] - bel[a] || a - b);
      W.winner = W.rank[0];
      ev(W, { type: 'over', fin });
      return;
    }
    W.season = W.phase % 4;
    for (const G of W.gods) { G.done = false; G.uses = {}; G.slots = null; draw(W, G, DRAW); }
    // a forgotten god is never quite forgotten: a few people near its shrine remember it
    const bel = believers(W);
    for (const G of W.gods) {
      if (bel[G.id] >= 4 || !G.shrine) continue;
      const near = W.people.filter((p) => p.god !== G.id && !p.prophet && dist(p.x, p.z, G.shrine.x, G.shrine.z) < 16).sort((a, b) => a.mood - b.mood).slice(0, 3);
      for (const p of near) convert(W, p, G.id);
      if (near.length) ev(W, { type: 'remnant', g: G.id, n: near.length });
    }
    ev(W, { type: 'phase', phase: W.phase, season: W.season });
  }
  const believers = (W) => { const b = W.gods.map(() => 0); for (const p of W.people) if (!p.dead) b[p.god]++; return b; };
  // what each god would be paid if the season ended now
  function forecast(W) {
    const tot = W.gods.map(() => 0);
    for (const p of W.people) { if (p.dead) continue; const v = W.villages[p.v]; let pr = praiseOf(p.accT > 0 ? p.acc / p.accT : p.mood); if (v.builds.temple[p.god]) pr *= 1.5; if (p.prophet) pr += 1; tot[p.god] += pr; }
    return tot.map(Math.round);
  }

  /* ---------- the computer gods ---------- */
  const WAYS = { kind: { wrath: 0.4, help: 1.3, build: 1 }, cruel: { wrath: 1.6, help: 0.9, build: 0.9 }, builder: { wrath: 0.6, help: 1, build: 1.5 }, trickster: { wrath: 1.1, help: 1.1, build: 0.9 } };
  // a rival acts two or three times a season, at moments spread through it, and can make two moves at once
  function cpuSlots(W) { const n = W.rng() < 0.5 ? 2 : 3, out = []; for (let i = 0; i < n; i++) out.push(6 + (i + 0.1 + W.rng() * 0.7) * (40 / n)); return out; }
  function cpuStep(W, G) {
    if (W.pending.length) cpuGuard(W, G);
    if (G.done) return;
    if (!G.slots) G.slots = cpuSlots(W);
    if (W.phaseT < G.slots[0]) return;
    G.slots.shift();
    // praise held at the end is the score: spend freely early, carefully late
    const left = PHASES - W.phase, bar = left <= 1 ? 1.1 : left <= 3 ? 0.8 : left <= 6 ? 0.6 : 0.45;
    for (let k = 0; k < 2; k++) {
      if (k && G.praise < 16) break;
      const best = cpuChoose(W, G.id);
      if (!best || best.v <= best.cost * (bar + k * 0.25) || !cast(W, G.id, best.key, best.target).ok) break;
    }
    if (!G.slots.length) G.done = true;
  }
  // a rival sees harm gathering over its own believers, and sometimes breaks it with a Bless
  function cpuGuard(W, G) {
    for (const P of W.pending.slice()) {
      if (P.g === G.id || P.seen[G.id] || W.t < P.born + 1.5 + (G.id % 3) * 0.8) continue;
      P.seen[G.id] = 1;
      const v = P.village != null ? W.villages[P.village] : null;
      const mine = W.people.filter((p) => !p.dead && p.god === G.id && (v ? p.v === v.id : dist(p.x, p.z, P.x, P.z) < P.r + 3)).length;
      if (mine < 3 || W.rng() > 0.3 * (WAYS[G.way] || WAYS.kind).help) continue;
      const t = { x: P.x, z: P.z };
      if (G.praise >= costOf(W, G.id, 'bless', t) + 3) cast(W, G.id, 'bless', t);
    }
  }
  function cpuChoose(W, g) {
    const G = W.gods[g], way = WAYS[G.way] || WAYS.kind, left = PHASES - W.phase, opts = [];
    const praiseLead = W.gods.reduce((a, b) => (b.praise > a.praise ? b : a)).id;
    const add = (key, target, v) => { if (v <= 0) return; const r = check(W, g, key, target); if (!r.ok) return; opts.push({ key, target, v, cost: costOf(W, g, key, target) }); };
    const has = (k) => G.hand.includes(k);
    const late = Math.min(1, left / 4);
    for (const v of W.villages) {
      if (!v.alive || !W.infl[g][v.cell]) continue;
      const ps = peopleOf(W, v); if (!ps.length) continue;
      const mineP = ps.filter((p) => p.god === g), share = mineP.length / ps.length, own = majority(W, v) === g;
      const others = ps.filter((p) => p.god !== g), shaky = others.filter((p) => p.mood <= 3).length;
      const sick = mineP.filter((p) => p.sick > 0).length, dull = mineP.filter((p) => p.wonderT <= 0 && !v.builds.temple[g]).length;
      let unripe = 0, fields = 0, fx = 0, fz = 0;
      for (const c of W.fields) if (W.vown[c] === v.id) { fields++; fx += W.CX[c]; fz += W.CZ[c]; if (W.grow[c] < 0.8) unripe++; }
      const fires = Math.min(8, [...W.burning].filter((c) => W.vown[c] === v.id && v.cost[c] < 20).length);
      const wishV = v.wish ? v.wish.reward + shaky * 0.8 : 0, wk = v.wish ? v.wish.kind : '';
      const trick = G.way === 'trickster' ? 1.5 : 1;
      // help: worth more the more of the village is yours, plus whoever you might win over
      const R = POWERS.bless.r + 0.5, inR = (p) => dist(p.x, p.z, v.x, v.z) < R;
      const bSick = mineP.filter((p) => p.sick > 0 && inR(p)).length, bDull = mineP.filter((p) => p.wonderT <= 5 && !v.builds.temple[g] && inR(p)).length, bShaky = others.filter((p) => p.mood <= 3 && inR(p)).length;
      add('bless', { x: v.x, z: v.z }, way.help * (bSick * 2 + bDull * 0.6 + (v.food < v.pop ? unripe * 0.05 * share : 0) + fires * 0.3 * share + bShaky * 0.5 * Math.min(3, left) * trick + (['heal', 'fire', 'food'].includes(wk) ? wishV : 0)));
      if (wk === 'water' && has('well')) add('well', { village: v.id }, wishV + 5 * share);
      if (wk === 'homes' && has('raise_houses')) add('raise_houses', { village: v.id }, wishV + 4 * share);
      if (wk === 'temple' && has('temple')) add('temple', { village: v.id }, wishV + 8 * share);
      if (wk === 'festival') { if (has('harvest_feast')) add('harvest_feast', { village: v.id }, wishV + 2); if (has('fire_festival')) add('fire_festival', { village: v.id }, wishV + 3); }
      if (wk === 'rain' && has('rain')) add('rain', { x: v.x, z: v.z }, wishV + 2);
      if (wk === 'wolves') { const wf = W.animals.find((a) => !a.dead && a.k === 'wolf' && W.vown[cellAt(W, a.x, a.z)] === v.id); if (wf && dist(wf.x, wf.z, v.x, v.z) > 3) add('curse', { x: wf.x, z: wf.z }, wishV + 1); }
      if (!ps.some((p) => p.prophet && p.god === g) && v.pop >= 5) {
        const p = mineP.find((q) => q.sick <= 0) || others.find((q) => q.sick <= 0 && q.mood <= 3);
        if (p) add('speak', { person: p.id }, way.help * (2 + v.pop * 0.25 + (1 - share) * v.pop * 0.3) * late);
      }
      if (has('temple') && mineP.length >= 4 && left >= 3) add('temple', { village: v.id }, way.build * mineP.length * 0.25 * Math.min(left, 6));
      if (has('omen')) add('omen', { x: v.x, z: v.z }, dull * 0.35 + shaky * 0.6 + 1);
      if (has('missionaries') && !own && shaky >= 2) add('missionaries', { village: v.id }, shaky * 1.3);
      // new village cards that work wherever your believers are
      if (has('storytellers')) add('storytellers', { village: v.id }, shaky * 1.1 + dull * 0.3);
      if (has('lanterns')) { let far = 0; for (const u of W.villages) if (u.alive && u !== v && dist(u.x, u.z, v.x, v.z) < 22) for (const p of peopleOf(W, u)) if (p.god !== g && p.mood <= 3) far++; add('lanterns', { village: v.id }, far * 0.35 + dull * 0.3 + shaky * 0.2); }
      if (has('rainbow') && mineP.length >= 6) add('rainbow', { x: v.x, z: v.z }, Math.floor(mineP.filter((p) => dist(p.x, p.z, v.x, v.z) < 10).length / 2) * 1.1 + dull * 0.2);
      if (has('dread') && mineP.length >= 4) add('dread', { village: v.id }, mineP.length * (G.way === 'cruel' ? 1 : 0.6) * (left <= 4 ? 1.2 : 0.8));
      if (has('miracle_child') && mineP.length && !ps.some((p) => p.prophet && p.god === g) && v.pop >= 5) add('miracle_child', { village: v.id }, way.help * (3 + (1 - share) * v.pop * 0.3) * late);
      if (has('herbs') && sick >= 2) add('herbs', { x: v.x, z: v.z }, sick * 1.4);
      if (has('healer') && share >= 0.5 && (sick >= 1 || v.pop >= 9)) add('healer', { village: v.id }, way.build * (1.5 + sick * 1.8));
      if (has('star_fall') && share >= 0.7 && dull >= 3) add('star_fall', { x: v.x + 6, z: v.z + 4 }, dull * 0.35 + 0.5);
      if ((has('fire_festival') || has('harvest_feast')) && v.mood < 3.8 && v.pop >= 5) { if (has('harvest_feast')) add('harvest_feast', { village: v.id }, mineP.length * 0.5); if (has('fire_festival')) add('fire_festival', { village: v.id }, mineP.length * 0.55); }
      if (own) {
        if (has('raise_houses')) add('raise_houses', { village: v.id }, way.build * (v.homeless ? v.homeless * 1.6 : v.pop >= v.houses.length * HOUSE_CAP - 3 ? 3 : 0));
        if (has('well')) add('well', { village: v.id }, way.build * (v.waterCell < 0 ? 9 : v.cost[v.waterCell] > 6 ? 4 : 1.5));
        if (has('granary')) add('granary', { village: v.id }, way.build * (v.pop >= 9 ? 3 : W.season >= 1 && W.season <= 2 ? 2.5 : 0));
        if (has('palisade')) add('palisade', { village: v.id }, way.build * (W.animals.some((a) => a.k === 'wolf' && !a.dead && dist(a.x, a.z, v.x, v.z) < 14) ? 5 : v.pop >= 8 ? 1.6 : 0));
        if (has('grow') && v.level < 2 && v.pop >= v.houses.length * HOUSE_CAP - 2 && left >= 3) add('grow', { village: v.id }, way.build * 8);
        if (has('dock') && v.shoreCell >= 0 && v.food < v.pop * 2) add('dock', { village: v.id }, way.build * 4);
        if (has('market') && (v.food < v.pop || v.wood < 8)) add('market', { village: v.id }, way.build * (3 + dull * 0.3));
        if (has('woodpile') && v.wood < 6) add('woodpile', { village: v.id }, W.season >= 2 ? 5 : 3);
        if (has('mill') && fields >= 18 && left >= 3) add('mill', { village: v.id }, way.build * (2 + fields * 0.07));
        if (has('irrigation') && fields >= 18 && left >= 3) add('irrigation', { village: v.id }, way.build * (1.5 + fields * 0.05));
        if (has('statue') && mineP.length >= 6 && left >= 3) add('statue', { village: v.id }, way.build * (3 + dull * 0.4) * Math.min(1, left / 5));
        if (has('wedding') && v.houses.length * HOUSE_CAP + 2 - v.pop > 0 && v.pop >= 4) add('wedding', { village: v.id }, mineP.length * 0.25 + 2.5);
        if (has('flock') && v.food < v.pop * 1.5) for (let k = 0; k < 4; k++) { const a = W.rng() * 6.28, x = v.x + Math.cos(a) * 7, z = v.z + Math.sin(a) * 7; if (check(W, g, 'flock', { x, z }).ok) { add('flock', { x, z }, 4); break; } }
        if (has('shoal') && v.shoreCell >= 0 && (v.jobs.fish || 0) >= 1) add('shoal', { x: W.CX[v.shoreCell], z: W.CZ[v.shoreCell] }, 3 * (v.jobs.fish || 1));
        if (has('sunshine') && W.season < 2 && unripe > 8) add('sunshine', { x: v.x, z: v.z }, unripe * 0.1 + dull * 0.2);
        if (has('grove') && mineP.length >= 6 && dull >= 2) for (let k = 0; k < 4; k++) { const a = W.rng() * 6.28, x = v.x + Math.cos(a) * 3.5, z = v.z + Math.sin(a) * 3.5; if (check(W, g, 'grove', { x, z }).ok) { add('grove', { x, z }, 2.5 + dull * 0.5); break; } }
        if (has('spring') && (v.waterCell < 0 || v.cost[v.waterCell] > 10)) for (let k = 0; k < 4; k++) { const a = W.rng() * 6.28, x = v.x + Math.cos(a) * 3, z = v.z + Math.sin(a) * 3; if (check(W, g, 'spring', { x, z }).ok) { add('spring', { x, z }, 5); break; } }
        if (has('rain') && v.food < v.pop && unripe > 8 && W.season < 3) add('rain', { x: v.x, z: v.z }, unripe * 0.2);
        if (has('fertile') && W.season < 2) add('fertile', { x: v.x, z: v.z }, way.build * (2 + unripe * 0.06));
        if (has('herds') && v.food < v.pop) add('herds', { x: v.x + 6, z: v.z }, 3.5);
        if (has('bloom') && v.wood < 10) add('bloom', { x: v.x + 10, z: v.z + 5 }, 3.5);
        if (has('outpost') && v.pop >= 7 && left >= 4) {
          for (let k = 0; k < 6; k++) { const a = W.rng() * 6.28, r = 12 + W.rng() * 8, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; if (check(W, g, 'outpost', { x, z }).ok) { add('outpost', { x, z }, way.build * 7); break; } }
        }
      }
      // harm: worth more the less of the village is yours, and more against whoever leads
      if (share < 0.5 && left >= 1) {
        const m = majority(W, v), k = way.wrath * (m === praiseLead ? 1.5 : 1) * (1 - share) * (share > 0 ? 0.6 : 1);
        if (fields >= 12) add('curse', { x: fx / fields, z: fz / fields }, k * fields * 0.15);
        if (has('plague') && v.pop >= 4) add('plague', { village: v.id }, k * 6);
        if (has('discord')) add('discord', { village: v.id }, k * others.length * 0.4);
        if (has('locusts') && fields >= 14) add('locusts', { x: fx / fields, z: fz / fields }, k * fields * 0.17);
        if (has('drought') && fields >= 14) add('drought', { x: v.x, z: v.z }, k * fields * 0.15);
        if (has('wolves')) add('wolves', { x: v.x + 5, z: v.z + 5 }, k * 3.5 * (v.builds.palisade ? 0.2 : 1));
        if (has('thunderstorm')) add('thunderstorm', { x: v.x, z: v.z }, k * 4);
        if (has('volcano') && G.praise > 18) add('volcano', { x: v.x + 5, z: v.z + 3 }, k * 9);
        if (has('quake') && v.houses.length >= 4) add('quake', { x: v.x, z: v.z }, k * v.houses.length * 0.5);
        if (has('gale')) add('gale', { x: v.x, z: v.z }, k * v.pop * 0.22);
        if (has('blizzard') && fields >= 10) add('blizzard', { x: v.x, z: v.z }, k * (fields * 0.08 + v.pop * 0.15));
        if (has('flood') && fields >= 10) add('flood', { x: v.x, z: v.z }, k * fields * 0.1);
        if (has('great_wave') && v.shoreCell >= 0) add('great_wave', { x: W.CX[v.shoreCell], z: W.CZ[v.shoreCell] }, k * (3 + fields * 0.06));
        if (has('rats') && v.food >= 8) add('rats', { village: v.id }, k * Math.min(v.food, 20) * 0.25);
        if (has('spark')) { const c = fireSpot(W, v); if (c >= 0) add('spark', { x: W.CX[c], z: W.CZ[c] }, k * 3); }
        if (has('desecrate') && Object.keys(v.builds.temple).some((t) => +t !== g)) add('desecrate', { village: v.id }, k * 8);
        if (has('silence')) { const pr = ps.filter((p) => p.prophet && p.god !== g).length; if (pr) add('silence', { village: v.id }, k * pr * 4); }
        if (has('rift') && fields >= 10) add('rift', { line: [[v.x - 6, v.z - 3], [v.x + 6, v.z + 3]] }, k * 5);
      }
    }
    if (has('call')) add('call', null, 3);
    opts.sort((a, b) => b.v - b.cost * 0.5 - (a.v - a.cost * 0.5));
    return opts[0] || null;
  }

  return { newWorld, step, cast, check, costOf, forecast, believers, majority, peopleOf, villageNear, personNear, inInfl: inInflG, cellAt, walkable, fireSpot, farms, farmsOf, blockCells, FB,
    DT, PHASE, PHASES, DRAW, HAND_MAX, SEASONS, LEVELS, GODS, POWERS, CARDS, DECK, WISHES, WRATH, HARM, GATHER, BREAK_R, HOUSE_CAP, GAP, WILD, FIELD, ASH, CRACK, WALL, SICK_DIE, praiseOf };
});
