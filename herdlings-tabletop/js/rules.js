/* Herdlings Tabletop — rules engine. The whole game as plain data and functions, no rendering, deterministic for a
   seed. A match is 10 days: dawn (story beat, event card), plan (every player secretly), then the day resolves in
   steps that the board animates one by one: keepers → whistles → throws → scuffles → beasts → work → carry → dusk.
   Runs in the browser and in Node (tools/playtest.mjs). Everything hangs off window.HT. */
(function () {
  'use strict';
  const HT = (window.HT = window.HT || {});

  /* ---------- hex grid (axial, pointy-top) ---------- */
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const K = (q, r) => q + ',' + r;
  const hdist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  const SQ3 = Math.sqrt(3);
  HT.DIRS = DIRS; HT.K = K; HT.hdist = hdist;
  HT.hexXZ = (q, r) => [SQ3 * (q + r / 2), 1.5 * r];

  /* ---------- tuning ---------- */
  // per species (same order as HG.SPECIES: chomper, bouncer, hauler, floatie)
  HT.UNIT = [
    { carry: 1, range: 2, fight: 2 },
    { carry: 1, range: 3, fight: 1 },
    { carry: 3, range: 1, fight: 1 },
    { carry: 1, range: 2, fight: 1 },
  ];
  HT.LOOT = {
    berry: { name: 'Berry', w: 1, v: 1 }, coin: { name: 'Coin', w: 2, v: 3 }, gem: { name: 'Gem', w: 3, v: 6 },
    shell: { name: 'Beast shell', w: 5, v: 10 }, biggem: { name: 'Giant gem', w: 6, v: 14 }, trophy: { name: 'Golden trophy', w: 10, v: 25 },
    acorn: { name: 'Golden Acorn', w: 12, v: 0 }, ember: { name: 'Ember', w: 2, v: 3 },
  };
  HT.RULES = { days: 10, move: 2, whistle: 2, hatchCost: 5, decoys: 2, beastHp: 6, queenSpeed: 2, queenDrain: 10, queenBlow: 15, bramble: 3, leverNeed: 2, embersToWin: 3, start: [2, 2, 1, 1] };
  // two hexes a day when one side lifts comfortably
  HT.fastAt = (w) => (w <= 3 ? 2 * w : w + 3);

  HT.SEASON = {
    spring: { name: 'Spring', sub: 'The Waking', days: '1–3' },
    summer: { name: 'Summer', sub: 'The Plenty', days: '4–6' },
    autumn: { name: 'Autumn', sub: 'The Turning', days: '7–9' },
    eve: { name: "Winter's Eve", sub: 'The Finale', days: '10' },
  };
  HT.seasonOf = (d) => (d <= 3 ? 'spring' : d <= 6 ? 'summer' : d <= 9 ? 'autumn' : 'eve');
  const INTRO = {
    1: 'Spring. Fog lies thick over the island and the Hearthstump at its heart has gone cold again. Somewhere under the fog, wild herdlings are waking.',
    4: 'Summer. The fog burns off. Treasure glints in the hollows and pens, and the Grumblebugs come out to bask.',
    7: 'Autumn. The wind turns, and the Omen shows itself.',
    10: "Winter's Eve. One last day before the Hearthstump chooses its keeper.",
  };

  HT.OMENS = {
    tide: {
      name: 'The Great Tide', icon: '≈',
      clue: 'Frogs are climbing the hill, and the shore smells of salt.',
      reveal: 'The sea is rising. Each dawn it swallows another ring of the island. Only the causeways and the high hill around the Hearthstump stay dry.',
      rule: 'Each dawn the water rises one ring (causeways stay dry). Loot on flooded ground is lost. On Winter\'s Eve every two herdlings on the high hill add 1 Renown (a Floatie counts as two). Most Renown wins.',
    },
    acorn: {
      name: 'The Golden Acorn', icon: '◆',
      clue: 'Something golden glints under the roots of the Hearthstump.',
      reveal: 'A Golden Acorn has pushed up from the roots of the Hearthstump. It weighs 12, more than one crew can easily lift. Whoever gets it home wins at once.',
      rule: 'The Acorn (weight 12) rolls two hexes a day once lifted. Bring it to your nest to win outright. Otherwise most Renown wins.',
    },
    queen: {
      name: 'Queen Grumble', icon: '♛',
      clue: 'The Grumblebugs have started bowing toward the Hearthstump.',
      reveal: 'Queen Grumble bursts out from under the Hearthstump and marches on the richest nest, eating every bit of loot in her path.',
      rule: 'The Queen ({queenHp} health) moves two hexes a day toward the Renown leader, eats loot she walks over and takes 10 Renown a day from a nest she reaches. Drive her off and most Renown wins (+15 to whoever hits hardest that day). If she survives, the clan with the most herdlings wins.',
    },
    ember: {
      name: 'The Last Ember', icon: '✦',
      clue: 'Sparks are drifting in on the wind from the shore.',
      reveal: '{embers} embers have washed up near the shore. The first clan to carry three of them to the Hearthstump relights it and wins.',
      rule: 'Embers (weight 2) are carried to the Hearthstump, credited to the strongest side carrying. Three embers wins outright. Otherwise most Renown wins.',
    },
  };
  HT.OMEN_IDS = Object.keys(HT.OMENS);
  HT.emberCount = (G) => 2 * G.players.length + 2;
  const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  // omen text with this table's numbers filled in
  HT.omenText = (G, field, id) => HT.OMENS[id || G.omen.id][field].replace('{queenHp}', HT.queenHp(G)).replace('{embers}', (s) => { const w = NUM[HT.emberCount(G)]; return w[0].toUpperCase() + w.slice(1); });
  HT.queenHp = (G) => 4 + 4 * G.players.length;

  HT.EVENTS = {
    dew: { name: 'Morning dew', text: 'Berries sprout in the meadows.' },
    moon: { name: 'Hatching moon', text: 'Every clan hatches one herdling of its chosen kind.' },
    camp: { name: 'Restless camp', text: 'A new camp of wild herdlings wakes near the hill.' },
    thin: { name: 'Thin fog', text: 'The fog lifts around the Hearthstump.' },
    find: { name: 'Lucky find', text: 'A coin turns up near every nest.' },
    shimmer: { name: 'Heat shimmer', text: 'A giant gem surfaces in the open.' },
    swarm: { name: 'Swarm', text: 'Another Grumblebug crawls out of the woods.' },
    bounty: { name: 'Bountiful shore', text: 'Gems wash up along the coast.' },
    trophy: { name: 'Buried trophy', text: 'A golden trophy is dug up in the open.' },
    longday: { name: 'Long day', text: 'The sun lingers. Keepers may walk 3 hexes today.' },
  };
  const DECK = { spring: ['dew', 'moon', 'camp', 'thin', 'find'], summer: ['shimmer', 'swarm', 'bounty', 'trophy', 'longday'] };

  /* ---------- terrain helpers ---------- */
  const BLOCK = new Set(['woods', 'rock', 'bramble']);
  const LANDWALK = new Set(['meadow', 'hill', 'nest', 'hearth', 'pen', 'hollow', 'island']);
  const closed = (h) => h.region !== 'main' && h.region !== 'water';

  /* ======================================================================== */
  HT.createGame = function (opt) {
    const seed = opt.seed || 1, rnd = LAB.rng(seed);
    const nP = opt.players.length, coop = opt.mode === 'coop';
    const R = nP <= 2 ? 5 : 6;
    const G = {
      seed, rnd, mode: coop ? 'coop' : 'versus', coop, R, hexes: new Map(), list: [], players: [], groups: [], items: [], camps: [], beasts: [], brambles: [], pens: [], nests: [], lairs: [],
      day: 0, phase: 'setup', order: [], planOrder: [], plans: {}, tokens: [], omen: { id: opt.omen && HT.OMENS[opt.omen] ? opt.omen : rnd.pick(HT.OMEN_IDS), clue: false, revealed: false },
      event: null, log: [], events: [], nextId: 1, result: null, flooded: 0, longDay: false, goal: 0, step: null, decks: {},
      stepNames: ['keepers', 'whistles', 'throws', 'scuffles', 'beasts', 'work', 'carry', 'dusk'],
    };
    G.H = (q, r) => G.hexes.get(K(q, r));
    G.at = (k) => G.hexes.get(k);
    G.genTries = 0;
    for (let tries = 0; tries < 80; tries++) { G.genTries++; if (genMap(G, nP, LAB.rng(seed * 101 + tries))) { G.genFail = null; break; } }
    G.decks = { spring: rnd.shuffle(DECK.spring), summer: rnd.shuffle(DECK.summer) };

    opt.players.forEach((pl, i) => {
      const T = HG.TEAMS[i], nest = G.nests[i];
      G.players.push({
        id: i, name: pl.name || T.name, cpu: !!pl.cpu, level: pl.level || 'easy', color: T.color, dark: T.dark, mark: T.mark, team: coop ? 0 : i, nest,
        keeper: nest, renown: 0, gained: 0, hatchBank: 0, hatch: 3, followers: HT.RULES.start.slice(), ko: [], returning: [0, 0, 0, 0], embers: 0,
        stats: { delivered: 0, helped: 0, bonks: 0, lost: 0, recruits: 0, hatched: 0, kills: 0 },
      });
    });
    G.order = rnd.shuffle(G.players.map((p) => p.id));
    G.totalValue = G.items.reduce((s, it) => s + it.v, 0) + G.lairs.length * 10;
    G.goal = Math.round((G.totalValue * [0.42, 0.42, 0.72, 0.62, 0.84][nP]) / 5) * 5; // co-op target, tuned with easy CPUs
    refog(G);
    return G;
  };

  /* ---------- map generation: a symmetric hex island ---------- */
  function genMap(G, nP, rnd) {
    const R = G.R;
    G.hexes.clear(); G.list.length = 0; G.items.length = 0; G.camps.length = 0; G.brambles.length = 0; G.pens.length = 0; G.nests.length = 0; G.lairs.length = 0; G.nextId = 1;
    for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) {
      const h = { q, r, key: K(q, r), ring: hdist({ q, r }, { q: 0, r: 0 }), terrain: 'meadow', region: 'main', fog: false, flooded: false, causeway: false, reserved: false, owner: -1, seed: rnd.i(1, 99999) };
      G.hexes.set(h.key, h); G.list.push(h);
    }
    const id = ([q, r]) => [q, r], rot60 = ([q, r]) => [-r, q + r], rot120 = (p) => rot60(rot60(p)), rot180 = ([q, r]) => [-q, -r], rot240 = (p) => rot120(rot120(p)), refl = ([q, r]) => [q, -q - r];
    const T = nP <= 1 ? [id] : nP === 2 ? [id, rot180] : nP === 3 ? [id, rot120, rot240] : [id, refl, rot180, (p) => refl(rot180(p))];
    const corner = [R, 0];
    // nests, causeways, the hill and the Hearthstump
    const hearth = G.H(0, 0); hearth.terrain = 'hearth'; hearth.reserved = true;
    for (const h of G.list) if (h.ring === 1) { h.terrain = 'hill'; h.reserved = true; }
    T.forEach((t, i) => {
      const [q, r] = t(corner), n = G.H(q, r); n.terrain = 'nest'; n.owner = i; n.reserved = true; G.nests.push(n.key);
      const len = Math.max(1, R), dq = q / len, dr = r / len;
      for (let k = 1; k < len; k++) { const c = G.H(dq * k, dr * k); c.causeway = true; c.reserved = true; }
      for (const [a, b] of DIRS) { const m = G.H(q + a, r + b); if (m) m.reserved = true; }
    });
    const nestHexes = G.nests.map((k) => G.at(k));
    const near0 = (h) => { const d = nestHexes.map((n) => hdist(h, n)); const m = Math.min(...d); return d[0] === m && d.filter((x) => x === m).length === 1; };
    const dom = rnd.shuffle(G.list.filter((h) => near0(h)));
    const taken = new Set();
    // place a stamp (cells relative to a seed hex) in player 0's area and copy it to every other player's area
    function stamp(cands, build) {
      for (const h of cands) {
        const cells = build(h); if (!cells) continue;
        const all = [], seen = new Map(); let ok = true;
        const plain = (c) => c.t === 'water' || c.t === 'rock' || c.t == null;
        T.forEach((t, ti) => {
          for (const c of cells) {
            const [q, r] = t([c.q, c.r]), x = G.H(q, r);
            if (!x || x.reserved || x.terrain !== 'meadow' || taken.has(x.key)) { ok = false; return; }
            if (seen.has(x.key)) { if (plain(c) && plain(seen.get(x.key)) && (c.t ?? 'w') === (seen.get(x.key).t ?? 'w')) continue; ok = false; return; } // two players may share plain water or rock
            seen.set(x.key, c); all.push({ x, c, ti });
          }
        });
        if (!ok) continue;
        for (const a of all) taken.add(a.x.key);
        return all;
      }
      return null;
    }
    const nbrs = (h) => DIRS.map(([a, b]) => G.H(h.q + a, h.r + b)).filter(Boolean);
    const free = (h) => h && !h.reserved && h.terrain === 'meadow' && !taken.has(h.key);
    const farNest = (h) => nestHexes.every((n) => hdist(h, n) >= 2);
    const addItem = (kind, key) => { const L = HT.LOOT[kind]; const it = { id: G.nextId++, kind, hex: key, w: L.w, v: L.v, gone: false, dest: kind === 'ember' ? 'hearth' : 'nest' }; G.items.push(it); return it; };

    // rocky hollow on the coast, sealed by a bramble wall
    const hol = stamp(dom.filter((h) => h.ring === R && farNest(h)), (h) => {
      if (!free(h)) return null;
      const ns = nbrs(h); if (!ns.every(free)) return null;
      const inward = ns.filter((n) => n.ring === R - 1);
      if (inward.length < 1) return null;
      const br = inward[0];
      return [{ q: h.q, r: h.r, t: 'hollow' }, ...ns.map((n) => ({ q: n.q, r: n.r, t: n === br ? 'bramble' : 'rock' }))];
    });
    if (!hol) return fail(G, 'hollow');
    for (const { x, c, ti } of hol) {
      if (c.t === 'hollow') { x.terrain = 'hollow'; x.region = 'hollow:' + ti; addItem('biggem', x.key); }
      else if (c.t === 'bramble') { x.terrain = 'bramble'; x.region = 'block'; G.brambles.push({ id: G.brambles.length, hex: x.key, hp: HT.RULES.bramble, max: HT.RULES.bramble, region: 'hollow:' + ti, cleared: false }); }
      else { x.terrain = 'rock'; x.region = 'block'; }
    }
    // hedge pen: three hexes in a triangle, a lever, a trophy and a coin inside
    const pen = stamp(dom.filter((h) => h.ring >= 2 && h.ring <= R - 1), (h) => {
      for (let d = 0; d < 6; d++) {
        const a = G.H(h.q + DIRS[d][0], h.r + DIRS[d][1]), b = G.H(h.q + DIRS[(d + 1) % 6][0], h.r + DIRS[(d + 1) % 6][1]);
        if (free(h) && free(a) && free(b) && h.causeway === false) return [{ q: h.q, r: h.r, t: 'lever' }, { q: a.q, r: a.r, t: 'trophy' }, { q: b.q, r: b.r, t: 'coin' }];
      }
      return null;
    });
    if (!pen) return fail(G, 'pen');
    T.forEach((t, ti) => {
      const cells = pen.filter((p) => p.ti === ti), P = { id: G.pens.length, cells: cells.map((p) => p.x.key), lever: null, open: false, region: 'pen:' + ti, gate: null };
      for (const { x, c } of cells) { x.terrain = 'pen'; x.region = P.region; if (c.t === 'lever') P.lever = x.key; else addItem(c.t, x.key); }
      G.pens.push(P);
    });

    // pond with an island (inland) or a coastal islet
    const pondAt = (coast) => (h) => {
      const ns = nbrs(h); if (!ns.every(free) || !free(h)) return null;
      const okShape = coast ? h.ring === R && ns.length === 4 : h.ring < R && ns.length === 6 && ns.every((n) => n.ring >= 2);
      return okShape ? [{ q: h.q, r: h.r, t: 'island' }, ...ns.map((n) => ({ q: n.q, r: n.r, t: 'water' }))] : null;
    };
    const pondC = dom.filter((h) => h.ring >= 2 && farNest(h));
    const pond = stamp(pondC, pondAt(false)) || stamp(pondC, pondAt(true));
    if (!pond) return fail(G, 'pond');
    for (const { x, c, ti } of pond) { x.terrain = c.t; x.region = c.t === 'water' ? 'water' : 'island:' + ti; if (c.t === 'island') addItem('gem', x.key); }

    // a few woods
    for (let i = 0; i < (nP <= 2 ? 3 : nP === 3 ? 2 : 1); i++) {
      const w = stamp(dom.filter((h) => h.ring >= 2 && !h.causeway), (h) => (free(h) ? [{ q: h.q, r: h.r }] : null));
      if (w) for (const { x } of w) { x.terrain = 'woods'; x.region = 'block'; }
    }
    // everything walkable must hang together; stray meadow becomes woods
    const reach = new Set([hearth.key]), qu = [hearth];
    while (qu.length) { const h = qu.shift(); for (const n of nbrs(h)) if (!reach.has(n.key) && n.region === 'main' && LANDWALK.has(n.terrain)) { reach.add(n.key); qu.push(n); } }
    for (const h of G.list) if (h.region === 'main' && LANDWALK.has(h.terrain) && !reach.has(h.key)) { h.terrain = 'woods'; h.region = 'block'; }
    if (!nestHexes.every((n) => reach.has(n.key))) return fail(G, 'nest cut off');
    for (const b of G.brambles) if (!nbrs(G.at(b.hex)).some((n) => reach.has(n.key))) return fail(G, 'bramble cut off');
    for (const P of G.pens) if (!P.cells.some((k) => nbrs(G.at(k)).some((n) => reach.has(n.key)))) return fail(G, 'pen cut off');
    for (const P of G.pens) { // gate faces the hill
      let best = null;
      for (const k of P.cells) for (const n of nbrs(G.at(k))) if (reach.has(n.key) && (!best || n.ring < best.n.ring)) best = { a: k, n };
      P.gate = best ? { a: best.a, b: best.n.key } : null;
    }
    // camps, loot and lairs may also sit on causeways
    const ok = (h) => h.terrain === 'meadow' && !taken.has(h.key) && reach.has(h.key) && farNest(h) && h.ring >= 2;
    const near = rnd.shuffle(G.list.filter((h) => { const d = nestHexes.map((n) => hdist(h, n)); return d[0] === Math.min(...d); }));
    const stampSpot = (f) => {
      for (const h of near) {
        if (!f(h)) continue;
        const cells = [...new Map(T.map((t) => G.H(...t([h.q, h.r]))).filter(Boolean).map((x) => [x.key, x])).values()];
        if (cells.length && cells.every((x) => ok(x))) { for (const x of cells) taken.add(x.key); return cells; }
      }
      return null;
    };
    // wild camps: one fighter/bouncer camp and one hauler/floatie camp per player
    const campSp = [rnd.pick([0, 1]), rnd.pick([2, 3])];
    for (const sp of campSp) {
      const c = stampSpot((h) => ok(h) && h.ring <= R - 1 && G.camps.every((o) => hdist(G.at(o.hex), h) >= 2));
      if (!c) return fail(G, 'camp');
      for (const x of c) G.camps.push({ id: G.camps.length, hex: x.key, sp, n: 3 });
    }
    // loose loot
    for (const [kind, n] of [['gem', 1], ['coin', 2], ['berry', 4]]) for (let i = 0; i < n; i++) {
      const s = stampSpot((h) => ok(h) && (kind === 'berry' || hdist(h, nestHexes[0]) >= 3));
      if (s) for (const x of s) addItem(kind, x.key); else if (kind !== 'berry') return fail(G, 'loot');
    }
    // Grumblebug lairs (they wake in summer)
    const lair = stampSpot((h) => ok(h) && h.ring <= R - 1 && hdist(h, nestHexes[0]) >= 3);
    if (!lair) return fail(G, 'lair');
    for (const x of lair) G.lairs.push(x.key);
    return true;
  }

  function fail(G, why) { G.genFail = why; return false; }

  /* ---------- queries ---------- */
  const nbrsOf = (G, h) => DIRS.map(([a, b]) => G.H(h.q + a, h.r + b)).filter(Boolean);
  HT.nbrs = nbrsOf;
  HT.itemAt = (G, key) => G.items.find((it) => !it.gone && it.hex === key);
  HT.itemsAt = (G, key) => G.items.filter((it) => !it.gone && it.hex === key);
  // the piece a throw grabs when loot shares a hex: the one named, else one your side already carries, else the richest
  HT.throwItem = function (G, key, pid, want) {
    const its = HT.itemsAt(G, key); if (!its.length) return null;
    if (want != null) { const w = its.find((it) => it.id === want); if (w) return w; }
    const side = G.players[pid].team;
    const mine = its.find((it) => G.groups.some((g) => g.item === it.id && HT.sideOf(G, g) === side));
    return mine || its.slice().sort((a, b) => b.v - a.v || b.w - a.w)[0];
  };
  HT.beastAt = (G, key) => G.beasts.find((b) => b.alive && b.hex === key);
  HT.campAt = (G, key) => G.camps.find((c) => c.n > 0 && c.hex === key);
  HT.groupsAt = (G, key) => G.groups.filter((g) => g.hex === key);
  // a group doing nothing useful: not carrying, not fighting, not chewing, not pulling
  HT.isIdle = (G, g) => g.item == null && !HT.beastAt(G, g.hex) && !G.brambles.some((b) => !b.cleared && b.hex === g.hex) && !G.pens.some((p) => !p.open && p.lever === g.hex);
  HT.sideOf = (G, g) => (g.help != null ? G.players[g.help].team : G.players[g.owner].team);
  HT.crew = (P, G) => { const n = P.followers.reduce((a, b) => a + b, 0) + P.returning.reduce((a, b) => a + b, 0) + P.ko.length; return n + G.groups.filter((g) => g.owner === P.id).reduce((s, g) => s + sum(g.n), 0); };
  HT.crewBySp = (P, G) => { const c = P.followers.slice(); for (let i = 0; i < 4; i++) c[i] += P.returning[i]; for (const k of P.ko) c[k.sp]++; for (const g of G.groups) if (g.owner === P.id) for (let i = 0; i < 4; i++) c[i] += g.n[i]; return c; };
  HT.teamRenown = (G, team) => G.players.filter((p) => p.team === team).reduce((s, p) => s + p.renown, 0);
  const sum = (a) => a[0] + a[1] + a[2] + a[3];
  HT.sum = sum;

  // where a keeper can walk today: hex key → steps
  HT.keeperReach = function (G, pid, range) {
    const P = G.players[pid], start = G.at(P.keeper), out = new Map([[start.key, 0]]), qu = [start];
    range = range ?? (G.longDay ? 3 : HT.RULES.move);
    while (qu.length) {
      const h = qu.shift(), d = out.get(h.key); if (d >= range) continue;
      for (const n of nbrsOf(G, h)) if (!out.has(n.key) && n.region === 'main' && LANDWALK.has(n.terrain) && !n.flooded) { out.set(n.key, d + 1); qu.push(n); }
    }
    return out;
  };
  // can herdlings of species `sp` be thrown onto hex `h`?
  HT.canLand = function (G, sp, h) {
    if (!h || h.terrain === 'woods' || h.terrain === 'rock' || h.terrain === 'water' || h.terrain === 'nest') return false;
    if (h.flooded) return sp === 3;
    if (h.terrain === 'bramble') return true;
    if (h.region.startsWith('pen:') || h.region.startsWith('hollow:')) return sp === 1;
    if (h.region.startsWith('island:')) return sp === 3;
    return true;
  };
  // hexes a throw of these counts can reach from hex `from`
  HT.throwTargets = function (G, from, n) {
    const f = G.at(from), out = [];
    const sps = [0, 1, 2, 3].filter((s) => n[s] > 0); if (!sps.length) return out;
    const rng = Math.min(...sps.map((s) => HT.UNIT[s].range));
    for (const h of G.list) { const d = hdist(f, h); if (d < 1 || d > rng) continue; if (sps.every((s) => HT.canLand(G, s, h))) out.push(h.key); }
    return out;
  };
  // step between two hexes for an item carried by a side (floatieOnly = every carrier on that side is a Floatie)
  function passItem(G, a, b, floatieOnly, dest) {
    if (BLOCK.has(b.terrain)) return false;
    const wet = (h) => h.terrain === 'water' || h.flooded;
    if (wet(a) || wet(b)) { if (!floatieOnly) return false; if (b.key === dest) return true; return !closed(b) || b.region === a.region || b.region.startsWith('island:') || wet(b); }
    if (b.terrain === 'nest' && b.key !== dest) return false;
    if (a.region === b.region) return true;
    return false;
  }
  // shortest item path from `from` to `dest`; returns list of keys after `from`, or null. Loot in transit may share hexes.
  HT.itemPath = function (G, from, dest, floatieOnly) {
    if (from === dest) return [];
    const prev = new Map([[from, null]]), qu = [G.at(from)];
    while (qu.length) {
      const h = qu.shift();
      for (const n of nbrsOf(G, h)) {
        if (prev.has(n.key) || !passItem(G, h, n, floatieOnly, dest)) continue;
        prev.set(n.key, h.key);
        if (n.key === dest) { const path = []; let k = dest; while (k !== from) { path.unshift(k); k = prev.get(k); } return path; }
        qu.push(n);
      }
    }
    return null;
  };
  HT.destFor = function (G, it, side, floatieOnly) {
    if (it.dest === 'hearth') return K(0, 0);
    if (!G.coop) return G.players.find((p) => p.team === side).nest;
    let best = null, bl = Infinity; // co-op: any nest
    for (const k of G.nests) { const p = HT.itemPath(G, it.hex, k, floatieOnly); if (p && p.length < bl) { bl = p.length; best = k; } }
    return best || G.nests[0];
  };
  // side strengths on an item: [{side, str, floatieOnly, owners}]
  HT.sides = function (G, it) {
    const m = new Map();
    for (const g of G.groups) {
      if (g.item !== it.id) continue;
      const s = HT.sideOf(G, g), busy = g.busy || 0;
      const e = m.get(s) || { side: s, str: 0, nonFloat: 0, owners: new Set(), n: 0 };
      e.str += (g.n[0] - busy) * HT.UNIT[0].carry + g.n[1] * HT.UNIT[1].carry + g.n[2] * HT.UNIT[2].carry + g.n[3] * HT.UNIT[3].carry;
      e.nonFloat += g.n[0] + g.n[1] + g.n[2]; e.n += sum(g.n); e.owners.add(g.owner);
      m.set(s, e);
    }
    return [...m.values()].map((e) => Object.assign(e, { floatieOnly: e.nonFloat === 0 })).sort((a, b) => b.str - a.str);
  };

  /* ---------- fog ---------- */
  function refog(G) {
    if (HT.seasonOf(Math.max(1, G.day)) !== 'spring') { for (const h of G.list) h.fog = false; return; }
    if (G.day <= 1 && !G._fogInit) {
      G._fogInit = true;
      for (const h of G.list) h.fog = h.ring >= 2 && G.nests.every((k) => hdist(G.at(k), h) > 2);
    }
  }
  function reveal(G, key, r) { const c = G.at(key); if (!c) return; for (const h of G.list) if (h.fog && hdist(h, c) <= r) h.fog = false; }
  HT.reveal = reveal;

  /* ---------- log ---------- */
  function log(G, kind, text, extra) { const e = Object.assign({ day: G.day, kind, text }, extra || {}); G.log.push(e); return e; }
  const nm = (G, pid) => G.players[pid].name;
  const spName = (sp, n) => HG.SPECIES[sp].name + (n === 1 ? '' : 's');
  HT.describe = (n) => [0, 1, 2, 3].filter((s) => n[s]).map((s) => `${n[s]} ${spName(s, n[s])}`).join(', ');

  /* ---------- dawn ---------- */
  HT.dawn = function (G) {
    const evs = (G.events = []), rnd = G.rnd;
    G.day++; G.longDay = false; G.plans = {}; G.tokens = []; G.event = null;
    for (const p of G.players) p.gained = 0;
    const season = HT.seasonOf(G.day);
    if (INTRO[G.day]) {
      log(G, 'story', INTRO[G.day]);
      if (G.day > 1) { // turn order: the trailing clan goes first in each new season
        const prev = G.order.slice();
        G.order = prev.slice().sort((a, b) => (G.coop ? 0 : G.players[a].renown - G.players[b].renown) || prev.indexOf(a) - prev.indexOf(b));
      }
      evs.push({ type: 'season', season });
    }
    refog(G);
    if (G.day === 4) {
      for (const h of G.list) h.fog = false;
      for (const k of G.lairs) spawnBeast(G, k, false);
      if (G.lairs.length) log(G, 'event', `${G.lairs.length === 1 ? 'A Grumblebug wakes' : G.lairs.length + ' Grumblebugs wake'} in the meadows.`);
    }
    // the season's event card
    if (season === 'spring' || season === 'summer') {
      const id = G.decks[season].shift() || 'dew', E = HT.EVENTS[id];
      G.event = { id, name: E.name, text: E.text };
      applyEvent(G, id);
      log(G, 'event', `${E.name}: ${E.text}`);
    }
    // the Omen
    const O = HT.OMENS[G.omen.id];
    if (G.day === 7) {
      G.omen.revealed = true; G.omen.clue = true;
      log(G, 'omen', `The Omen is revealed: ${O.name}. ${HT.omenText(G, 'reveal')}`);
      evs.push({ type: 'omen', id: G.omen.id });
      setupOmen(G);
    } else if (G.day > 7) stepOmen(G);
    if (G.omen.revealed) G.event = { id: 'omen', name: O.name, text: omenBeat(G) };
    else if (season === 'eve') G.event = { id: 'eve', name: "Winter's Eve", text: 'The last day. Make it count.' };
    // beasts wander
    for (const b of G.beasts) {
      if (!b.alive || b.queen || !rnd.chance(0.5)) continue;
      const opts = nbrsOf(G, G.at(b.hex)).filter((n) => n.region === 'main' && (n.terrain === 'meadow' || n.terrain === 'hill' || n.terrain === 'pen' || n.terrain === 'hollow') && !n.flooded && !HT.beastAt(G, n.key));
      if (opts.length) { const to = rnd.pick(opts); evs.push({ type: 'beastMove', bid: b.id, from: b.hex, to: to.key }); b.hex = to.key; }
    }
    G.planOrder = G.order.slice().reverse(); // the leader plans first
    G.phase = 'plan';
    return evs;
  };
  function omenBeat(G) {
    const id = G.omen.id;
    if (id === 'tide') return G.day >= 10 ? 'Only the hill is dry. Herdlings on it count at dusk.' : `The water has risen ${G.flooded} ring${G.flooded === 1 ? '' : 's'}.`;
    if (id === 'acorn') { const a = G.items.find((i) => i.kind === 'acorn'); return a && !a.gone ? 'The Golden Acorn waits to be carried home.' : 'The Acorn has found a home.'; }
    if (id === 'queen') { const q = G.beasts.find((b) => b.queen); return q && q.alive ? `Queen Grumble has ${q.hp} health left.` : 'The Queen has been driven off.'; }
    if (id === 'ember') return 'Embers glow on the shore. Three relight the Hearthstump.';
    return '';
  }
  function freeHexes(G, f) { return G.list.filter((h) => h.region === 'main' && h.terrain === 'meadow' && !h.flooded && !HT.itemAt(G, h.key) && !HT.campAt(G, h.key) && !HT.beastAt(G, h.key) && f(h)); }
  function addItem(G, kind, key) { const L = HT.LOOT[kind]; const it = { id: G.nextId++, kind, hex: key, w: L.w, v: L.v, gone: false, dest: kind === 'ember' ? 'hearth' : 'nest' }; G.items.push(it); G.events.push({ type: 'spawnItem', iid: it.id, hex: key }); return it; }
  HT.addItem = addItem;
  function spawnBeast(G, key, queen) {
    const hp = queen ? HT.queenHp(G) : HT.RULES.beastHp;
    const b = { id: G.beasts.length, hex: key, hp, max: hp, alive: true, queen, dmg: {}, target: null };
    G.beasts.push(b); G.events.push({ type: 'beastSpawn', bid: b.id, hex: key }); return b;
  }
  function applyEvent(G, id) {
    const rnd = G.rnd, nP = G.players.length;
    const pickFree = (f) => { const c = freeHexes(G, f); return c.length ? rnd.pick(c) : null; };
    if (id === 'dew') for (let i = 0; i < nP + 1; i++) { const h = pickFree((h) => h.ring >= 2); if (h) addItem(G, 'berry', h.key); }
    if (id === 'moon') for (const p of G.players) { p.followers[p.hatch]++; p.stats.hatched++; G.events.push({ type: 'hatch', pid: p.id, sp: p.hatch, hex: p.keeper }); }
    if (id === 'camp') { const h = pickFree((h) => h.ring === 2); if (h) { G.camps.push({ id: G.camps.length, hex: h.key, sp: rnd.i(0, 3), n: 3 }); G.events.push({ type: 'campSpawn', hex: h.key }); } }
    if (id === 'thin') reveal(G, K(0, 0), 3);
    if (id === 'find') for (const p of G.players) { const n = G.at(p.nest); const h = pickFree((h) => { const d = hdist(h, n); return d >= 2 && d <= 3; }); if (h) addItem(G, 'coin', h.key); }
    if (id === 'shimmer') { const h = pickFree((h) => h.ring === 2 || h.ring === 3); if (h) addItem(G, 'biggem', h.key); }
    if (id === 'swarm') { const h = pickFree((h) => h.ring >= 2 && G.nests.every((k) => hdist(G.at(k), h) >= 3)); if (h) spawnBeast(G, h.key, false); }
    if (id === 'bounty') for (let i = 0; i < nP; i++) { const h = pickFree((h) => h.ring === G.R && G.nests.every((k) => hdist(G.at(k), h) >= 2)); if (h) addItem(G, 'gem', h.key); }
    if (id === 'trophy') { const h = pickFree((h) => h.ring === 2); if (h) addItem(G, 'trophy', h.key); }
    if (id === 'longday') G.longDay = true;
  }
  function setupOmen(G) {
    const id = G.omen.id, rnd = G.rnd;
    if (id === 'acorn') { const it = addItem(G, 'acorn', K(0, 0)); it.rolls = true; }
    if (id === 'ember') {
      const c = rnd.shuffle(freeHexes(G, (h) => h.ring >= G.R - 2 && h.ring <= G.R - 1 && G.nests.every((k) => hdist(G.at(k), h) >= 2)));
      const picked = [], want = HT.emberCount(G);
      for (const h of c) { if (picked.length >= want) break; if (picked.every((p) => hdist(p, h) >= 2)) picked.push(h); }
      for (const h of picked) addItem(G, 'ember', h.key);
    }
    if (id === 'queen') { const q = spawnBeast(G, K(0, 0), true); q.target = leader(G); }
    if (id === 'tide') flood(G);
  }
  function stepOmen(G) {
    const id = G.omen.id;
    if (id === 'tide') flood(G);
    if (id === 'queen') {
      const q = G.beasts.find((b) => b.queen); if (!q || !q.alive) return;
      q.target = leader(G);
      const dest = G.at(G.players[q.target].nest);
      for (let s = 0; s < HT.RULES.queenSpeed; s++) {
        const h = G.at(q.hex); if (h.key === dest.key) break;
        const opts = nbrsOf(G, h).filter((n) => !BLOCK.has(n.terrain) && n.terrain !== 'water' && !n.flooded).sort((a, b) => hdist(a, dest) - hdist(b, dest));
        if (!opts.length || hdist(opts[0], dest) >= hdist(h, dest)) break;
        G.events.push({ type: 'beastMove', bid: q.id, from: q.hex, to: opts[0].key }); q.hex = opts[0].key;
        for (const it of HT.itemsAt(G, q.hex)) if (it.kind !== 'acorn') { loseItem(G, it); log(G, 'omen', `Queen Grumble eats a ${HT.LOOT[it.kind].name.toLowerCase()}.`); }
      }
      if (q.hex === dest.key) {
        const P = G.players[q.target], take = Math.min(P.renown, HT.RULES.queenDrain);
        P.renown -= take; G.events.push({ type: 'drain', pid: P.id, n: take });
        log(G, 'omen', `Queen Grumble raids ${P.name}'s nest and eats ${take} Renown of treasure.`, { pid: P.id });
      }
    }
  }
  function leader(G) { let best = G.players[0]; for (const p of G.players) if (p.renown > best.renown) best = p; return best.id; }
  function flood(G) {
    const maxRings = Math.min(4, G.R - 1);
    if (G.flooded >= maxRings) return;
    const ring = G.R - G.flooded; G.flooded++;
    const keys = [];
    for (const h of G.list) {
      if (h.ring !== ring || h.causeway || h.terrain === 'nest' || h.terrain === 'water' || h.flooded) continue;
      h.flooded = true; keys.push(h.key);
      for (const it of HT.itemsAt(G, h.key)) if (it.kind !== 'acorn') loseItem(G, it);
      const c = HT.campAt(G, h.key); if (c) c.n = 0;
      for (const g of HT.groupsAt(G, h.key)) { // only Floaties stay afloat
        const keep = [0, 0, 0, g.n[3]], back = [g.n[0], g.n[1], g.n[2], 0];
        if (sum(back)) { const P = G.players[g.owner]; for (let i = 0; i < 4; i++) P.returning[i] += back[i]; G.events.push({ type: 'recall', pid: g.owner, gid: g.id, hex: g.hex, n: back }); }
        g.n = keep; if (!sum(g.n)) removeGroup(G, g);
      }
      for (const b of G.beasts) if (b.alive && b.hex === h.key && !b.queen) { b.alive = false; G.events.push({ type: 'beastGone', bid: b.id }); }
      for (const p of G.players) if (p.keeper === h.key) { const dry = nbrsOf(G, h).filter((n) => n.ring < h.ring && !n.flooded && LANDWALK.has(n.terrain) && n.region === 'main'); const to = dry[0] || G.at(p.nest); G.events.push({ type: 'move', pid: p.id, from: p.keeper, to: to.key }); p.keeper = to.key; }
    }
    G.events.push({ type: 'flood', ring, keys });
    log(G, 'omen', `The tide swallows the ${ring === G.R ? 'shore' : 'next ring of the island'}.`);
  }
  function loseItem(G, it) {
    it.gone = true; G.events.push({ type: 'itemLost', iid: it.id, hex: it.hex });
    for (const g of G.groups) if (g.item === it.id) g.item = null;
  }
  function removeGroup(G, g) { const i = G.groups.indexOf(g); if (i >= 0) G.groups.splice(i, 1); G.events.push({ type: 'groupGone', gid: g.id }); }

  /* ---------- planning ---------- */
  HT.emptyPlan = (G, pid) => ({ move: G.players[pid].keeper, whistle: 'idle', throws: [], decoys: [], hatch: G.players[pid].hatch });
  HT.validate = function (G, pid, plan) {
    const P = G.players[pid];
    if (!HT.keeperReach(G, pid).has(plan.move)) return 'Your keeper cannot walk there today.';
    const used = [0, 0, 0, 0];
    for (const t of plan.throws) {
      for (let i = 0; i < 4; i++) { if (t.n[i] < 0) return 'Bad count.'; used[i] += t.n[i]; }
      if (!sum(t.n)) return 'An order with no herdlings.';
      if (!HT.throwTargets(G, plan.move, t.n).includes(t.hex)) return 'A target is out of reach.';
      if (t.help != null && (G.coop || t.help === pid || !G.players[t.help])) return 'You can only help a rival.';
    }
    for (let i = 0; i < 4; i++) if (used[i] > P.followers[i]) return `Not enough ${spName(i, 2)} with your keeper.`;
    if ((plan.decoys || []).length > HT.RULES.decoys) return 'Too many decoys.';
    return null;
  };
  HT.submit = function (G, pid, plan) {
    const err = HT.validate(G, pid, plan); if (err) return err;
    G.plans[pid] = JSON.parse(JSON.stringify(plan));
    G.players[pid].hatch = plan.hatch ?? G.players[pid].hatch;
    return null;
  };
  // face-down tokens visible to the table while others plan (location only)
  HT.facedown = (G) => G.planOrder.filter((pid) => G.plans[pid]).flatMap((pid) => [...G.plans[pid].throws.map((t) => ({ pid, hex: t.hex })), ...(G.plans[pid].decoys || []).map((hex) => ({ pid, hex }))]);
  HT.allPlanned = (G) => G.players.every((p) => G.plans[p.id]);

  /* ---------- resolution ---------- */
  HT.reveal = reveal;
  HT.beginResolve = function (G) {
    G.phase = 'resolve'; G.step = 0;
    G.tokens = G.order.flatMap((pid) => [...G.plans[pid].throws.map((t) => ({ pid, hex: t.hex, n: t.n.slice(), help: t.help ?? null, item: t.item ?? null })), ...(G.plans[pid].decoys || []).map((hex) => ({ pid, hex, n: null, decoy: true }))]);
    for (const g of G.groups) g.busy = 0;
    G.dayDmg = {};
  };
  HT.stepResolve = function (G) {
    const name = G.stepNames[G.step++]; G.events = [];
    STEPS[name](G);
    if (G.step >= G.stepNames.length) G.phase = G.result ? 'over' : 'dusk';
    return { name, events: G.events };
  };
  HT.resolveAll = function (G) { HT.beginResolve(G); const out = []; while (G.phase === 'resolve') out.push(HT.stepResolve(G)); return out; };

  const STEPS = {
    keepers(G) {
      for (const pid of G.order) {
        const P = G.players[pid], to = G.plans[pid].move;
        if (to !== P.keeper) { G.events.push({ type: 'move', pid, from: P.keeper, to }); P.keeper = to; }
        reveal(G, to, 1);
      }
    },
    whistles(G) {
      for (const pid of G.order) {
        const P = G.players[pid], mode = G.plans[pid].whistle; if (mode === 'none') continue;
        const k = G.at(P.keeper); G.events.push({ type: 'whistle', pid, hex: P.keeper });
        for (const c of G.camps) {
          if (c.n <= 0 || hdist(G.at(c.hex), k) > HT.RULES.whistle) continue;
          P.followers[c.sp] += c.n; P.stats.recruits += c.n;
          G.events.push({ type: 'recruit', pid, cid: c.id, hex: c.hex, sp: c.sp, n: c.n });
          log(G, 'action', `${P.name} whistles up ${c.n} wild ${spName(c.sp, c.n)}.`, { pid });
          c.n = 0;
        }
        for (const g of G.groups.slice()) {
          if (g.owner !== pid || hdist(G.at(g.hex), k) > HT.RULES.whistle) continue;
          if (mode === 'idle' && !HT.isIdle(G, g)) continue;
          for (let i = 0; i < 4; i++) P.followers[i] += g.n[i];
          G.events.push({ type: 'recall', pid, gid: g.id, hex: g.hex, n: g.n.slice() });
          removeGroup(G, g);
        }
      }
    },
    throws(G) {
      for (const pid of G.order) {
        const P = G.players[pid];
        for (const t of G.plans[pid].throws) {
          for (let i = 0; i < 4; i++) P.followers[i] -= t.n[i];
          const h = G.at(t.hex), beast = HT.beastAt(G, t.hex), it = beast ? null : HT.throwItem(G, t.hex, pid, t.item);
          const help = t.help != null && it ? t.help : null;
          let g = G.groups.find((o) => o.owner === pid && o.hex === t.hex && o.item === (it ? it.id : null) && (o.help ?? null) === help);
          if (g) for (let i = 0; i < 4; i++) g.n[i] += t.n[i];
          else { g = { id: G.nextId++, owner: pid, hex: t.hex, n: t.n.slice(), item: it ? it.id : null, help, busy: 0 }; G.groups.push(g); }
          G.events.push({ type: 'throw', pid, gid: g.id, from: P.keeper, to: t.hex, n: t.n.slice() });
          reveal(G, t.hex, t.n[1] ? 2 : 1);
          if (help != null) log(G, 'action', `${P.name} sends ${HT.describe(t.n)} to help ${nm(G, help)} carry the ${HT.LOOT[it.kind].name.toLowerCase()}.`, { pid });
          if (h.terrain === 'bramble' && !t.n[0]) G.events.push({ type: 'hint', hex: t.hex, text: 'Only Chompers chew' });
        }
        for (const hex of G.plans[pid].decoys || []) G.events.push({ type: 'decoy', pid, hex });
      }
    },
    scuffles(G) {
      const rnd = G.rnd, kos = [];
      const hexes = new Set(G.groups.map((g) => g.hex));
      for (const key of hexes) {
        if (HT.beastAt(G, key)) continue;
        const gs = HT.groupsAt(G, key), sides = new Set(gs.map((g) => HT.sideOf(G, g)));
        if (sides.size < 2) continue;
        for (const g of gs) {
          if (!g.n[0]) continue;
          const mine = HT.sideOf(G, g), rivals = gs.filter((o) => HT.sideOf(G, o) !== mine);
          const pool = []; for (const o of rivals) for (let s = 0; s < 4; s++) for (let k = 0; k < o.n[s]; k++) pool.push([o, s]);
          const hits = Math.min(g.n[0], pool.length); g.busy = g.n[0];
          for (const [o, s] of rnd.shuffle(pool).slice(0, hits)) kos.push({ by: g.owner, g: o, sp: s, hex: key });
        }
      }
      for (const k of kos) {
        if (k.g.n[k.sp] <= 0) continue;
        knockOut(G, k.g, k.sp, 'bonk', k.by);
        G.players[k.by].stats.bonks++;
      }
      const tally = {};
      for (const k of kos) { const key = k.by + '>' + k.g.owner; tally[key] = (tally[key] || 0) + 1; }
      for (const [key, n] of Object.entries(tally)) { const [a, b] = key.split('>').map(Number); log(G, 'action', `${nm(G, a)}'s Chompers bonk ${n} of ${nm(G, b)}'s herdlings.`, { pid: a }); }
      for (const g of G.groups.slice()) if (!sum(g.n)) removeGroup(G, g);
    },
    beasts(G) {
      const rnd = G.rnd;
      for (const b of G.beasts) {
        if (!b.alive) continue;
        const gs = HT.groupsAt(G, b.hex).filter((g) => g.item == null), dmg = {};
        let total = 0;
        for (const g of gs) { const d = g.n[0] * HT.UNIT[0].fight + g.n[1] + g.n[2] + g.n[3]; const s = HT.sideOf(G, g); dmg[s] = (dmg[s] || 0) + d; total += d; }
        if (total) { b.hp -= total; G.events.push({ type: 'hit', bid: b.id, hex: b.hex, n: total }); for (const s in dmg) b.dmg[s] = (b.dmg[s] || 0) + dmg[s]; }
        if (b.hp <= 0) {
          b.alive = false; b.hp = 0;
          const top = Object.entries(dmg).sort((x, y) => y[1] - x[1])[0][0] | 0;
          const owner = G.players.find((p) => p.team === top);
          owner.stats.kills++;
          G.events.push({ type: 'beastDie', bid: b.id, hex: b.hex, side: top });
          if (b.queen) {
            if (G.coop) { for (const p of G.players) p.renown += Math.round(HT.RULES.queenBlow / G.players.length); }
            else { owner.renown += HT.RULES.queenBlow; owner.gained += HT.RULES.queenBlow; }
            log(G, 'omen', `Queen Grumble is driven off! ${G.coop ? 'The island cheers.' : `${owner.name} struck hardest and earns ${HT.RULES.queenBlow} Renown.`}`);
            for (const g of gs) g.item = null;
          } else {
            const sh = addItem(G, 'shell', b.hex); for (const g of gs) g.item = sh.id;
            log(G, 'action', `The Grumblebug is beaten${gs.length > 1 ? `, ${owner.name} hitting hardest` : ` by ${owner.name}`}. Its shell is up for grabs.`, { pid: owner.id });
          }
          continue;
        }
        if (!total) b.hp = Math.min(b.max, b.hp + 2);
        // bite whatever stands on its hex
        const all = HT.groupsAt(G, b.hex), pool = [];
        for (const g of all) for (let s = 0; s < 4; s++) for (let k = 0; k < g.n[s]; k++) pool.push([g, s]);
        const bites = Math.min(pool.length, b.queen ? 2 : 1);
        for (const [g, s] of rnd.shuffle(pool).slice(0, bites)) { if (g.n[s] > 0) { knockOut(G, g, s, 'bite'); } }
        if (bites) G.events.push({ type: 'bite', bid: b.id, hex: b.hex, n: bites });
        for (const g of G.groups.slice()) if (!sum(g.n)) removeGroup(G, g);
      }
    },
    work(G) {
      for (const br of G.brambles) {
        if (br.cleared) continue;
        const gs = HT.groupsAt(G, br.hex), chew = gs.reduce((s, g) => s + g.n[0] - (g.busy || 0), 0);
        if (!chew) continue;
        br.hp -= chew; G.events.push({ type: 'chew', hex: br.hex, n: chew, hp: Math.max(0, br.hp) });
        if (br.hp <= 0) {
          br.cleared = true; const h = G.at(br.hex); h.terrain = 'meadow'; h.region = 'main';
          for (const x of G.list) if (x.region === br.region) x.region = 'main';
          const who = [...new Set(gs.filter((g) => g.n[0]).map((g) => g.owner))];
          G.events.push({ type: 'bramble', hex: br.hex, by: who });
          log(G, 'action', `${who.map((p) => nm(G, p)).join(' and ')} chew${who.length > 1 ? '' : 's'} through a bramble wall. The hollow behind it is open to everyone.`, { pid: who[0] });
        }
      }
      for (const P of G.pens) {
        if (P.open) continue;
        const gs = HT.groupsAt(G, P.lever), pull = gs.reduce((s, g) => s + g.n[1], 0);
        if (!pull) continue;
        if (pull < HT.RULES.leverNeed) { G.events.push({ type: 'hint', hex: P.lever, text: `Needs ${HT.RULES.leverNeed} Bouncers` }); continue; }
        P.open = true; for (const k of P.cells) G.at(k).region = 'main';
        const who = [...new Set(gs.filter((g) => g.n[1]).map((g) => g.owner))];
        G.events.push({ type: 'gate', pen: P.id, hex: P.lever, by: who });
        log(G, 'action', `${who.map((p) => nm(G, p)).join(' and ')} pull${who.length > 1 ? '' : 's'} a lever. A hedge gate swings open for everyone.`, { pid: who[0] });
      }
    },
    carry(G) {
      for (const it of G.items.slice()) {
        if (it.gone) continue;
        const sides = HT.sides(G, it); if (!sides.length) continue;
        const top = sides[0], second = sides[1];
        it.stall = (it.stall || 0) + 1; // reset below once it moves
        if (second && second.str === top.str) { G.events.push({ type: 'hint', hex: it.hex, iid: it.id, text: 'Tug-of-war: tied' }); continue; }
        if (top.str < it.w) { G.events.push({ type: 'hint', hex: it.hex, iid: it.id, text: `Needs ${it.w - top.str} more` }); continue; }
        const dest = HT.destFor(G, it, top.side, top.floatieOnly), path = HT.itemPath(G, it.hex, dest, top.floatieOnly);
        if (!path) { const h = G.at(it.hex); G.events.push({ type: 'hint', hex: it.hex, iid: it.id, text: h.region.startsWith('island:') ? 'Only Floaties can cross water' : closed(h) ? 'Sealed in: open the way first' : 'No way home' }); continue; }
        const steps = it.rolls ? 2 : !second && top.str >= HT.fastAt(it.w) ? 2 : 1;
        const from = it.hex, moved = [];
        for (let s = 0; s < steps && s < path.length; s++) { it.hex = path[s]; moved.push(path[s]); reveal(G, path[s], 1); }
        it.stall = 0;
        for (const g of G.groups) if (g.item === it.id) g.hex = it.hex;
        G.events.push({ type: 'carry', iid: it.id, from, to: it.hex, path: moved, side: top.side, contested: !!second });
        if (second) {
          const winners = [...top.owners].map((p) => nm(G, p)).join(' and ');
          log(G, 'action', `Tug-of-war over the ${HT.LOOT[it.kind].name.toLowerCase()}: ${winners} pull${top.owners.size > 1 ? '' : 's'} it ${top.str}–${second.str}.`, { pid: [...top.owners][0] });
        }
        if (it.hex === dest) deliver(G, it, top);
      }
    },
    dusk(G) {
      for (const P of G.players) {
        for (let i = 0; i < 4; i++) { P.followers[i] += P.returning[i]; P.returning[i] = 0; }
        const back = P.ko.filter((k) => k.back <= G.day); P.ko = P.ko.filter((k) => k.back > G.day);
        for (const k of back) P.followers[k.sp]++;
        if (back.length) G.events.push({ type: 'koBack', pid: P.id, n: back.length });
        P.hatchBank += Math.max(0, P.gained);
        while (P.hatchBank >= HT.RULES.hatchCost) {
          P.hatchBank -= HT.RULES.hatchCost; P.followers[P.hatch]++; P.stats.hatched++;
          G.events.push({ type: 'hatch', pid: P.id, sp: P.hatch, hex: P.keeper });
        }
      }
      if (G.day === 3) { G.omen.clue = true; log(G, 'omen', `An omen: ${HT.OMENS[G.omen.id].clue}`); G.events.push({ type: 'clue' }); }
      for (const g of G.groups) g.busy = 0;
      checkEnd(G);
      G.phase = G.result ? 'over' : 'dawn';
    },
  };
  HT.STEP_LABEL = { keepers: 'Keepers walk', whistles: 'Whistles', throws: 'Herdlings fly', scuffles: 'Scuffles', beasts: 'Beasts', work: 'Brambles and levers', carry: 'Hauling home', dusk: 'Dusk' };

  function knockOut(G, g, sp, why, by) {
    g.n[sp]--; const P = G.players[g.owner];
    P.ko.push({ sp, back: G.day + 1 }); P.stats.lost++;
    G.events.push({ type: 'ko', pid: g.owner, gid: g.id, hex: g.hex, sp, why, by });
  }
  function deliver(G, it, top) {
    it.gone = true;
    const carriers = G.groups.filter((g) => g.item === it.id);
    const owner = G.coop ? null : G.players.find((p) => p.team === top.side);
    const name = HT.LOOT[it.kind].name;
    if (it.kind === 'acorn') {
      const who = owner || G.players[[...top.owners][0]];
      G.acornBy = who.id;
      log(G, 'omen', `${G.coop ? 'The clans roll' : who.name + ' rolls'} the Golden Acorn home!`, { pid: who.id });
    } else if (it.kind === 'ember') {
      const who = owner || G.players[[...top.owners][0]];
      if (G.coop) G.teamEmbers = (G.teamEmbers || 0) + 1; else who.embers++;
      who.renown += it.v; who.gained += it.v;
      log(G, 'omen', `${G.coop ? 'An ember reaches' : who.name + ' brings an ember to'} the Hearthstump (${G.coop ? G.teamEmbers : who.embers} of ${G.coop ? HT.coopEmbers(G) : HT.RULES.embersToWin}).`, { pid: who.id });
    } else if (G.coop) {
      // co-op: split the credit by who lifted
      const per = new Map(); let tot = 0;
      for (const g of carriers) { const s = g.n[0] + g.n[1] + g.n[2] * 3 + g.n[3]; per.set(g.owner, (per.get(g.owner) || 0) + s); tot += s; }
      let left = it.v; const arr = [...per.entries()];
      arr.forEach(([pid, s], i) => { const P = G.players[pid]; const v = i === arr.length - 1 ? left : Math.round((it.v * s) / tot); left -= v; P.renown += v; P.gained += v; P.stats.delivered += v; });
      log(G, 'score', `The team brings home a ${name.toLowerCase()} (+${it.v}).`);
    } else {
      owner.renown += it.v; owner.gained += it.v; owner.stats.delivered += it.v;
      const helpers = [...new Set(carriers.filter((g) => g.help != null && g.owner !== owner.id).map((g) => g.owner))];
      const share = Math.max(1, Math.floor(it.v / 3));
      for (const pid of helpers) { const H = G.players[pid]; H.renown += share; H.gained += share; H.stats.helped += share; }
      log(G, 'score', `${owner.name} brings home a ${name.toLowerCase()} (+${it.v})${helpers.length ? `, with help from ${helpers.map((p) => nm(G, p)).join(' and ')} (+${share} each)` : ''}.`, { pid: owner.id });
    }
    G.events.push({ type: 'deliver', iid: it.id, hex: it.hex, side: top.side, v: it.v, kind: it.kind });
    for (const g of carriers) { const P = G.players[g.owner]; for (let i = 0; i < 4; i++) P.returning[i] += g.n[i]; removeGroup(G, g); }
  }

  // co-op: the clans share one goal, and must also beat the Omen
  HT.coopEmbers = (G) => G.players.length + 1;
  HT.coopHill = (G) => 3 * G.players.length;
  HT.hillCount = (G, pid) => { let n = 0; for (const g of G.groups) if ((pid == null || g.owner === pid) && G.at(g.hex).ring <= 1) n += sum(g.n); return n; };
  HT.coopStatus = function (G) {
    const id = G.omen.id, queen = G.beasts.find((b) => b.queen);
    const score = HT.teamRenown(G, 0), goalMet = score >= G.goal;
    let omen = { done: false, text: '' };
    if (!G.omen.revealed) omen.text = 'The Omen shows itself on day 7.';
    else if (id === 'acorn') omen = { done: G.acornBy != null, text: G.acornBy != null ? 'The Golden Acorn is home.' : 'Roll the Golden Acorn into any nest.' };
    else if (id === 'ember') { const n = G.teamEmbers || 0, need = HT.coopEmbers(G); omen = { done: n >= need, text: `Embers lit: ${n} of ${need}.` }; }
    else if (id === 'queen') omen = { done: !!queen && !queen.alive, text: queen && queen.alive ? `Drive off Queen Grumble (${queen.hp} health left).` : 'Queen Grumble has been driven off.' };
    else if (id === 'tide') { const n = HT.hillCount(G), need = HT.coopHill(G); omen = { done: G.day >= HT.RULES.days && n >= need, text: `On Winter's Eve, ${need} herdlings must stand on the high hill (now ${n}).` }; }
    return { score, goal: G.goal, goalMet, omen };
  };

  function coopWinText(G) {
    return { acorn: 'The Golden Acorn is home and the Hearthstump blazes.', ember: 'The embers relight the Hearthstump.', queen: 'Queen Grumble is gone for good.', tide: 'The clans ride out the Tide together on the high hill.' }[G.omen.id];
  }
  function coopFailText(G) {
    return { acorn: 'The Golden Acorn never made it home.', ember: 'Too few embers reached the Hearthstump.', queen: 'Queen Grumble still prowls the island.', tide: 'Too few herdlings reached the high hill before the Tide.' }[G.omen.id];
  }
  function checkEnd(G) {
    const R = (o) => { G.result = o; log(G, 'end', o.text); };
    const all = G.players.map((p) => p.id);
    if (G.day >= HT.RULES.days && G.omen.id === 'tide') { // Winter's Eve on the hill
      for (const P of G.players) {
        const n = Math.floor((HT.hillCount(G, P.id) + G.groups.filter((g) => g.owner === P.id && G.at(g.hex).ring <= 1).reduce((s, g) => s + g.n[3], 0)) / 2);
        if (n) { P.renown += n; P.gained += n; G.events.push({ type: 'hill', pid: P.id, n }); log(G, 'omen', `${P.name}'s herdlings on the high hill add ${n} Renown.`, { pid: P.id }); }
      }
    }
    if (G.coop) {
      const st = HT.coopStatus(G);
      if (st.goalMet && st.omen.done) return R({ win: true, winners: all, reason: G.omen.id, score: st.score, text: `${coopWinText(G)} With ${st.score} Renown brought home, every clan shares the hearth this winter.` });
      if (G.day < HT.RULES.days) return;
      const why = !st.omen.done ? coopFailText(G) : `The clans brought home ${st.score} of the ${G.goal} Renown the Hearthstump needed.`;
      return R({ win: false, winners: [], reason: G.omen.id, score: st.score, text: `${why} The Hearthstump stays cold this winter.` });
    }
    if (G.acornBy != null) return R({ winners: [G.acornBy], reason: 'acorn', text: `${nm(G, G.acornBy)} carried the Golden Acorn home and keeps the Hearthstump this winter.` });
    if (G.omen.id === 'ember') {
      const lit = G.players.filter((p) => p.embers >= HT.RULES.embersToWin);
      if (lit.length) {
        const best = Math.max(...lit.map((p) => p.renown)), w = lit.filter((p) => p.renown === best);
        return R({ winners: w.map((p) => p.id), reason: 'ember', text: `${w.map((p) => p.name).join(' and ')} relit the Hearthstump with three embers.` });
      }
    }
    if (G.day < HT.RULES.days) return;
    // Winter's Eve
    const queen = G.beasts.find((b) => b.queen);
    if (queen && queen.alive) {
      const crew = G.players.map((p) => HT.crew(p, G)), best = Math.max(...crew);
      const w = G.players.filter((p, i) => crew[i] === best);
      return R({ winners: w.map((p) => p.id), reason: 'queen', text: `Queen Grumble survived the autumn. ${w.map((p) => p.name).join(' and ')} kept the biggest crew safe (${best} herdlings) and keep${w.length > 1 ? '' : 's'} the Hearthstump.` });
    }
    const best = Math.max(...G.players.map((p) => p.renown));
    let w = G.players.filter((p) => p.renown === best);
    if (w.length > 1) { const c = Math.max(...w.map((p) => HT.crew(p, G))); w = w.filter((p) => HT.crew(p, G) === c); }
    R({ winners: w.map((p) => p.id), reason: 'renown', text: `${w.map((p) => p.name).join(' and ')} ${w.length > 1 ? 'share' : 'becomes'} Keeper of the Hearth with ${best} Renown.` });
  }
})();
