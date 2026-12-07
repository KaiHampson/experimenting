/* Inward prototype: game.js
   The match around the orrery. There are no menus: you have a hand of cards along the bottom and the board.
   Two things to do: drag from any planet with your Ships on it to another planet to send them, and drag a card onto
   a planet (or onto the board) to play it. Tapping works too: tap a planet, then where to send; tap a card, then where.
   Turns are concurrent: you and the CPUs plan at once, End turn resolves everyone's moves together, with an animation.
   Also here: the top bar, planet tooltips, the send popup, the draft, the rules, the start and end screens, Echoes.
   URL options for testing: ?faction=0..3&seed=N&start=1&tutorial=1&watch=1&turn=N (fast-forward N turns) */
(function () {
  'use strict';
  const IW = window.INWARD, SIM = window.INWARD_SIM;
  const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sun = (n) => `<span class="lt"><i class="sun"></i>${n}</span>`;
  const store = { get(k, d) { try { const v = localStorage.getItem('inward.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('inward.' + k, JSON.stringify(v)); } catch (e) { /* storage may be off in a sandbox */ } } };
  const PERKS = [
    { id: 'ship', name: 'Start with a third Ship', cost: 3 },
    { id: 'light', name: 'Start with 6 more light', cost: 3 },
    { id: 'settler', name: 'Start with a Settler', cost: 4 },
    { id: 'card', name: 'Start with a card in hand', cost: 4 },
  ];
  // card kinds: a colour band and a small glyph, drawn as SVG paths
  const KIND = {
    basic: { name: 'Basic', color: '#d8d0e6', path: 'M4 4h16v16H4ZM8 8v8h8V8Z' },
    fleet: { name: 'Fleet', color: '#ff8a3d', path: 'M3 12 21 4 15.5 12 21 20Z' },
    economy: { name: 'Economy', color: '#59d98e', path: 'M12 2.5 20.5 12 12 21.5 3.5 12Z' },
    defence: { name: 'Defence', color: '#5ec8ff', path: 'M12 2.5 20 5.5V12c0 5-3.6 8.2-8 9.5C7.6 20.2 4 17 4 12V5.5Z' },
    scourge: { name: 'Scourge', color: '#ff3fb4', path: 'M12 2 14 8.5 20.5 6 16.5 11.5 22 15 15.2 15.4 15 22 12 16.4 9 22 8.8 15.4 2 15 7.5 11.5 3.5 6 10 8.5Z' },
    tech: { name: 'Upgrade', color: '#ffd23e', path: 'M12 2 20.7 7v10L12 22l-8.7-5V7ZM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Z' },
  };
  const glyph = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${KIND[k].path}" fill-rule="evenodd"/></svg>`;
  const cardOf = (id) => SIM.CARDS[id] || SIM.BASICS[id];
  const SHORT = { mine: 'Drag onto your planet', world: 'Drag onto a blighted world', nest: 'Drag onto a Nest', none: 'Drag onto the board' };
  const cap = (t) => (t ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : '');
  const NEED = { mine: 'Drag onto your home or a world you hold.', world: 'Drag onto a blighted world in your reach.', nest: 'Drag onto a Nest in your reach.' };
  function cardHTML(id, o = {}) {
    const c = cardOf(id), k = KIND[c.kind];
    return `<div class="gcard ${o.cls || ''}" style="--kc:${k.color}" ${o.attrs || ''}><div class="band">${glyph(c.kind)}<span>${k.name}</span>${o.cost != null ? `<em>${sun(o.cost)}</em>` : ''}</div><b>${c.name}</b><p>${c.text}</p>${o.foot || ''}</div>`;
  }

  IW.boot = function (THREE, libs) {
    const A = { s: null, me: +(qs.get('faction') || 0) % 4, playing: false, ended: false, tutorial: false, anim: null, drag: null, cdrag: null, armed: null, src: null, tip: null, hover: null, send: null, floats: [], watch: !!qs.get('watch'), seen: new WeakSet() };
    let lastTop = '', lastHand = '', lastEnd = '', lastDraft = '', arrowSig = '';

    /* ---------- the view starts on a preview system that turns slowly behind the start screen ---------- */
    let seed = +(qs.get('seed') || 0) || 1 + Math.floor(Math.random() * 99999);
    A.s = SIM.create({ seed, humans: [] });
    let previewT = 0;
    const view = IW.makeView(THREE, libs, SIM, A.s, { me: A.me, freeArea, display });
    addEventListener('resize', () => { view.resize(); });

    function freeArea() {
      const w = innerWidth, h = innerHeight;
      if (!A.playing) return { w, h, dx: 0, dy: 0, left: 0, right: w, top: 0, bottom: h };
      const top = $('top').getBoundingClientRect().bottom + 4, bot = Math.min($('dock').getBoundingClientRect().top, h) - 4;
      return { w, h: Math.max(80, bot - top), dx: 0, dy: h / 2 - (top + bot) / 2, left: 0, right: w, top, bottom: bot };
    }
    // what the board shows: the live match, or a turn being played out
    function display() {
      if (!A.playing) return { t: previewT, stacks: null, movers: [], raidsFly: [] };
      if (A.anim) return A.anim.disp;
      return { t: A.s.t, stacks: null, movers: [], raidsFly: [] };
    }

    /* ---------- start screen ---------- */
    function startScreen() {
      A.playing = false;
      for (const id of ['top', 'dock']) $(id).classList.add('hide');
      const ech = store.get('echoes', 0), un = store.get('unlocked', []).filter((id) => PERKS.some((k) => k.id === id));
      const o = $('overlay'); o.classList.remove('hide');
      o.innerHTML = `<div class="card" role="dialog" aria-labelledby="t1">
        <h1 id="t1">Inward</h1>
        <p><b>Hold the line.</b> Four homes wake at the Edge of a system the Scourge is eating from the inside. You compete to claim the most worlds, but the Scourge is everyone's problem: if its Hunger fills, or the Lantern Ring round the black hole isn't lit by turn ${SIM.C.turns}, everybody loses.</p>
        <ol class="how">
          <li><b>Drag from a planet</b> with your Ships to another planet to send them. They fight Blight, guard your planets, or build the Ring.</li>
          <li><b>Drag a card</b> onto a planet to play it. You always hold three: Build a Ship, Build a Settler and Rally. You draft more every 2 turns.</li>
          <li><b>End turn.</b> Everyone plans at the same time; then all the moves happen together.</li>
        </ol>
        <h2>Choose your home</h2>
        <div class="factions" role="radiogroup" aria-label="Your home">${SIM.FACTIONS.map((f, i) => `<button class="fac${i === A.me ? ' on' : ''}" role="radio" aria-checked="${i === A.me}" data-fac="${i}"><b><span class="dot" style="background:${f.color}"></span>${f.name}</b><small>${f.blurb}. ${f.perkText}</small></button>`).join('')}</div>
        <p class="row"><button class="btn go big" id="go">Start the match</button><button class="btn" id="tut">Play the tutorial again</button><button class="btn" id="rules1">Rules</button></p>
        <h2>Echoes <small class="muted">(${ech} to spend, kept between matches)</small></h2>
        <div class="perks">${PERKS.map((k) => `<div class="perk"><span>${k.name}</span>${un.includes(k.id) ? '<b class="muted">owned</b>' : `<button class="btn small" data-perk="${k.id}" ${ech < k.cost ? 'disabled' : ''}>Buy for ${k.cost}</button>`}</div>`).join('')}</div>
      </div>`;
      o.onclick = (e) => {
        const f = e.target.closest('[data-fac]'); if (f) { A.me = +f.dataset.fac; startScreen(); return; }
        const k = e.target.closest('[data-perk]'); if (k) { const P = PERKS.find((x) => x.id === k.dataset.perk), e0 = store.get('echoes', 0); if (e0 >= P.cost) { store.set('echoes', e0 - P.cost); store.set('unlocked', [...store.get('unlocked', []), P.id]); } startScreen(); return; }
        if (e.target.id === 'go') start(false);
        if (e.target.id === 'tut') start(true);
        if (e.target.id === 'rules1') rules(true);
      };
      $('go').focus();
    }

    function start(tutorial) {
      const perks = {}; if (!tutorial) for (const id of store.get('unlocked', [])) perks[id] = true;
      if (tutorial) A.me = 0;
      seed = tutorial ? 7 : +(qs.get('seed') || 0) || 1 + Math.floor(Math.random() * 99999);
      A.s = SIM.create({ seed, humans: A.watch ? [] : [A.me], perks, tutorial });
      Object.assign(A, { playing: true, ended: false, tutorial, anim: null, drag: null, cdrag: null, armed: null, src: null, tip: null, send: null, seen: new WeakSet() });
      for (const e of A.s.log) A.seen.add(e);
      const ff = +(qs.get('turn') || 0);
      if (ff > 0 && !tutorial) { const p = A.s.players[A.me], hu = p.human; p.human = false; for (let i = 0; i < ff && !A.s.over; i++) { SIM.endTurn(A.s); while (A.s.draft) SIM.draftPick(A.s, A.s.draft.order[A.s.draft.i], 0); } p.human = hu; for (const e of A.s.log) A.seen.add(e); }
      view.setState(A.s, A.watch ? -1 : A.me);
      $('overlay').classList.add('hide'); $('overlay').innerHTML = '';
      for (const id of ['top', 'dock']) $(id).classList.remove('hide');
      closeSend(); hideTip();
      renderAll(true); view.resize(); view.frame();
      if (tutorial && IW.tutorial) IW.tutorial.start();
      else if (!A.watch) toast(`You are ${A.s.players[A.me].name}. Your secret goal: ${SIM.DOCTRINES[A.s.players[A.me].doctrine].text}.`);
    }

    /* ---------- the rules sheet ---------- */
    function rulesHTML() {
      const C = SIM.C, cards = Object.keys(SIM.CARDS);
      return `<div class="card rules" role="dialog" aria-labelledby="tr"><div class="hd"><h1 id="tr">The rules</h1><button class="btn small" data-close="1">Close</button></div>
        <h2>The goal</h2><p>Four factions share a system the Scourge is eating from the black hole outward. You win <b>together</b> by lighting all ${C.segments} segments of the Lantern Ring round the black hole; then the highest score wins. Everyone loses if the Hunger reaches ${C.hungerMax}, if two homes fall, or if turn ${C.turns} ends with the Ring unfinished.</p>
        <h2>Turns</h2><p>Everyone plans at the same time: you can't see your rivals' moves until the turn plays out. Give your orders, then press <b>End turn</b>. All fleets fly at once, battles are fought, raids land, Blight burns, Settlers claim, and everyone earns light.</p>
        <h2>Ships</h2><p>You start with ${C.startShips} Ships at home. Every Ship can do anything; where it is decides what it does. On your home or a world you hold, it <b>defends</b> against raids (${C.def} each, plus the planet's own guns: ${C.homeGuns} at home, ${C.worldGuns} on a world). On a blighted world it <b>fights</b> (attack ${C.atk} each), then stays to <b>burn the Blight off</b>. At the Horizon it <b>builds the Ring</b>.</p>
        <p><b>To move Ships,</b> drag from any planet where you have some to another planet in reach (or tap one, then the other). A popup asks how many. A fleet goes up to ${C.reach} in one turn, from wherever it is, so you hop inward world by world. You can't land on a rival's home or a world a rival holds.</p>
        <h2>Light</h2><p>The only currency. Your home makes ${C.homeIncome} a turn and each world you hold makes ${C.worldIncome.slice(1).join(', ')} (Edge to Furnace). A Ship costs ${C.shipCost} light and ${Math.round((C.shipGrow - 1) * 100)}% more for each you own. Each faction has one strength (see the start screen).</p>
        <h2>Worlds</h2><p>A blighted world fights back with its Blight's strength (shown on its label). If your Ships' attack beats it (battles swing about 10%), they win and stay to burn the Blight off; more Ships burn faster. Leave before it's clean and the Blight takes it back. If they lose, the survivors fly back. The winner (the one who sent the most) may claim the world first for a few turns.</p>
        <p>A <b>Settler</b> claims a clean world it reaches, and is used up doing it. Build one with its card; each costs ${Math.round((C.settlerGrow - 1) * 100)}% more for every world you hold. A held world makes light every turn and scores its depth: 1 at the Edge up to 5 in the Furnace. Unchecked Blight grows, and a world at full Blight becomes a Nest.</p>
        <h2>Nests, raids and joint strikes</h2><p>Nests are strong and feed the Hunger. Ships from several factions that arrive in the same turn fight together. To plan that, play the <b>Rally</b> card on a Nest: Ships that gather there wait, and everyone fights together at the end of the turn shown. If the total is under ${Math.round(C.musterMin * 100)}% of the Nest's strength, the strike stands down and the Ships go home. Win, and the biggest contributor may claim it, the others earn Favour, everyone shares light, and the Hunger falls by ${C.hungerClear}.</p>
        <p>Nests send <b>raids</b> at nearby planets. A raid is announced a turn ahead with a red arrow and its strength, so you can move Ships in to defend. A raid that breaks through damages your home and takes some of your light, or takes a world you hold. A home at 0 falls.</p>
        <h2>The Hunger</h2><p>Every Nest adds ${C.hungerPerNest} Hunger a turn. The Hunger makes Blight grow faster and Nests stronger. Beating a Nest takes ${C.hungerClear} off; each Ring segment takes ${C.hungerSegment} off.</p>
        <h2>The Lantern Ring</h2><p>Drag Ships onto the black hole to send them to the Horizon. Live Nests in the Furnace ambush every crew with ${Math.round(C.ambushFrac * 100)}% of their strength; the crews arriving that turn fight it together with attack plus defence. Survivors are used up building: each Ship is 1 work, and segments need ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => SIM.segCost(k)).join(', ')} work. Whoever did the most work on a segment lights it, for 3, 3, 2, 2, then 1 point each.</p>
        <h2>Cards</h2><p>You always hold three basic cards: <b>Build a Ship</b>, <b>Build a Settler</b> and <b>Rally</b>. Every ${C.draftEvery} turns, ${C.draftRow} cards from a shuffled deck of ${cards.reduce((a, id) => a + SIM.CARDS[id].n, 0)} go face up and everyone drafts one; the lowest score picks first, and the card nobody takes is thrown away. You hold up to ${C.handMax}. Drag a card onto the planet it names, or onto the board if it names none. It does exactly what it says.</p>
        <details><summary>Every card in the deck</summary><div class="deck">${cards.map((id) => cardHTML(id, { foot: `<small class="muted">${SIM.CARDS[id].n} in the deck</small>` })).join('')}</div></details>
        <h2>Scoring</h2><p>Worlds you hold (their depth), Ring segments you lit, Favour from helping, and ${C.doctrinePoints} points if you meet your secret goal. Your rivals have secret goals too.</p>
        <p><button class="btn go" data-close="1">Back to the game</button></p></div>`;
    }
    function rules(show) {
      const r = $('rules'); if (!show) { r.classList.add('hide'); r.innerHTML = ''; return; }
      r.innerHTML = rulesHTML(); r.classList.remove('hide'); r.querySelector('[data-close]').focus();
    }
    $('rules').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === $('rules')) rules(false); });

    /* ---------- the top bar ---------- */
    function renderTop() {
      const s = A.s, me = A.me, p = s.players[me], C = SIM.C;
      const orders = p.orders.length, segNeed = SIM.segCost(s.segments);
      const phase = s.over ? 'over' : A.anim ? 'the turn plays out…' : SIM.draftWaiting(s) ? 'the draft' : orders ? `planning · ${plural(orders, 'order')}` : 'planning';
      const html = `<div class="brand">Inward</div>
        <div class="turn"><b>Turn ${Math.min(s.t + 1, C.turns)}</b> <span class="muted">of ${C.turns}</span><small>${phase}</small></div>
        ${A.watch ? '' : `<div class="light" title="Light: what everything costs"><i class="sun big"></i><b>${Math.floor(p.light)}</b><small>+${SIM.income(s, p)} a turn</small></div>`}
        <div class="meter hunger" title="When the Hunger reaches ${C.hungerMax}, everyone loses"><span>Hunger <b>${Math.round(s.hunger)}</b>/${C.hungerMax}</span><div class="bar"><i style="width:${Math.min(100, (s.hunger / C.hungerMax) * 100)}%"></i></div></div>
        <div class="meter ringm" title="Light all ${C.segments} segments and everyone survives"><span>Ring <b>${s.segments}</b>/${C.segments}${s.segments < C.segments ? ` · next ${s.ring.prog}/${segNeed}` : ''}</span><div class="bar segs">${Array.from({ length: C.segments }, (_, k) => `<i class="${k < s.segments ? 'on' : k === s.segments ? 'part' : ''}" ${k === s.segments ? `style="--f:${(s.ring.prog / segNeed) * 100}%"` : ''}></i>`).join('')}</div></div>
        <div class="scores">${s.players.map((q) => `<span class="sc${q.id === me ? ' me' : ''}" style="--c:${q.color}" title="${q.name}: ${SIM.score(s, q).total} points${q.id === me ? ' (you)' : ''}"><i></i>${q.name} <b>${SIM.score(s, q).total}</b></span>`).join('')}</div>
        <button class="btn small rulesb" data-rules="1">Rules</button>`;
      if (html !== lastTop) { lastTop = html; $('top').innerHTML = html; }
    }
    $('top').addEventListener('click', (e) => { if (e.target.closest('[data-rules]')) rules(true); });

    /* ---------- the hand ---------- */
    function renderHand() {
      if (A.cdrag) return; // keep the hand still while a card is being dragged out of it
      const s = A.s, p = s.players[A.me];
      if (A.watch) { $('hand').innerHTML = '<div class="watching">Watching four CPUs play.</div>'; return; }
      const basics = [['build', SIM.shipCost(s, p)], ['settle', SIM.settlerCost(s, p)], ['rally', null]];
      const armed = (k) => A.armed && A.armed.k === k;
      const foot = (id, k, ok, why) => {
        const c = cardOf(id);
        if (!armed(k)) return `<small class="cf${ok ? '' : ' why'}">${ok ? SHORT[c.need || 'none'] : esc(cap(why))}</small>`;
        return `<div class="cf armed">${c.need ? `<small>Tap a highlighted planet.</small>${c.need === 'mine' ? `<button class="btn small go" data-playhome="1">${id === 'build' || id === 'settle' ? 'Build at home' : 'Play at home'}</button>` : ''}` : '<button class="btn small go" data-playnow="1">Play it</button>'}<button class="btn small" data-disarm="1">Cancel</button></div>`;
      };
      let h = '<div class="cards" role="list">';
      for (const [id, cost] of basics) {
        const r = SIM.canPlay(s, p, id), ok = r.ok && !A.anim && !s.over, k = 'b:' + id;
        h += `<div class="slot" role="listitem">${cardHTML(id, { cls: `basic${ok ? '' : ' off'}${armed(k) ? ' armed' : ''}`, cost, attrs: `data-k="${k}" tabindex="0" role="button" aria-label="${SIM.BASICS[id].name}"`, foot: foot(id, k, ok, r.ok ? 'Wait for the turn to finish' : r.why) })}</div>`;
      }
      if (p.hand.length) h += '<div class="sep" aria-hidden="true"></div>';
      p.hand.forEach((id, i) => {
        const r = SIM.canPlay(s, p, id), ok = r.ok && !A.anim && !s.over, k = 'h:' + i;
        h += `<div class="slot" role="listitem">${cardHTML(id, { cls: `${ok ? '' : 'off'}${armed(k) ? ' armed' : ''}`, attrs: `data-k="${k}" tabindex="0" role="button" aria-label="${SIM.CARDS[id].name}"`, foot: foot(id, k, ok, r.ok ? 'Wait for the turn to finish' : r.why) })}</div>`;
      });
      const nd = SIM.nextDraft(s);
      h += `</div><div class="handinfo"><b>${p.hand.length}/${SIM.handMax(p)}</b> cards<small>${nd != null ? `draft after turn ${nd}` : 'no more drafts'}</small></div>`;
      if (h !== lastHand) { lastHand = h; $('hand').innerHTML = h; }
    }
    function renderEnd() {
      const s = A.s, p = s.players[A.me];
      const n = p.orders.length, dis = !!A.anim || s.over || SIM.draftWaiting(s) || A.watch;
      const html = `<button class="btn go" id="endbtn" ${dis ? 'disabled' : ''}>${A.anim ? 'Playing out…' : 'End turn'} <small>${A.anim ? '' : n ? plural(n, 'order') : 'no orders'}</small></button><small class="rivals">${A.anim ? 'All moves at once' : 'Rivals are ready'}</small>`;
      if (html !== lastEnd) { lastEnd = html; $('endturn').innerHTML = html; }
    }
    // a line of help above the hand that says what you can do right now
    function renderHint() {
      const s = A.s; let t;
      if (A.watch) t = 'Watching. Turns end by themselves.';
      else if (s.over) t = 'The match is over.';
      else if (A.anim) t = 'Everyone\'s moves play out together…';
      else if (A.cdrag || A.armed) { const id = A.cdrag ? A.cdrag.id : A.armed.id, c = cardOf(id); t = c.need ? `${c.name}: ${NEED[c.need].replace('Drag', 'Drop it')}` : `${c.name}: drop it anywhere on the board.`; }
      else if (A.drag && A.drag.moved) t = 'Drop on a highlighted planet. The ring shows how far your fleet reaches.';
      else if (A.src) t = `Now tap where to send Ships from ${SIM.placeName(s, A.src)}, or tap it again to stop.`;
      else t = 'Drag from a planet with your Ships to send them. Drag a card onto the board to play it. Then End turn.';
      if ($('hint').textContent !== t) $('hint').textContent = t;
    }
    function renderAll() { renderTop(); renderHand(); renderEnd(); renderHint(); renderDraft(); marks(); }

    /* ---------- highlights: where a drag or an armed card can go ---------- */
    function marks() {
      const s = A.s, p = s.players[A.me], m = {};
      if (A.drag && A.drag.moved || A.src) {
        const from = A.drag ? A.drag.key : A.src; m[from] = 'source';
        for (const key of allKeys()) if (key !== from) m[key] = SIM.moveBlock(s, p, from, key) ? 'dim' : 'target';
        view.setReach({ key: from, r: SIM.reachOf(s, p), color: p.color });
      } else {
        view.setReach(null);
        // worlds your fleets can reach keep their labels on, so you can read their Blight at a glance
        if (!A.watch) { const r = SIM.reachOf(s, p), from = Object.keys(p.at); for (const w of s.worlds) if (from.some((k) => SIM.distBetween(s, k, w.key) <= r)) m[w.key] = 'near'; }
      }
      const card = A.cdrag ? A.cdrag.id : A.armed ? A.armed.id : null;
      if (card) { const T = SIM.cardTargets(s, p, card); if (T) for (const key of allKeys()) m[key] = T.includes(key) ? 'target' : 'dim'; }
      view.setMarks(m);
    }
    const allKeys = () => [...A.s.players.map((p) => p.key), ...A.s.worlds.map((w) => w.key), 'hz'];

    /* ---------- planet tooltip: what is here, and what you can do with it ---------- */
    function tipHTML(key) {
      const s = A.s, me = A.me, p = s.players[me], C = SIM.C;
      let h;
      if (key === 'hz') {
        h = `<h3>The Horizon</h3><p>Send Ships here to build the Lantern Ring. Segment ${s.segments + 1} needs ${SIM.segCost(s.segments) - s.ring.prog} more work (1 per Ship).</p><p>Furnace ambush: <b>${SIM.ambush(s)}</b>. A crew's attack plus defence (4 a Ship) must beat it.</p>`;
      } else if (SIM.isHome(key)) {
        const q = s.players[+key.slice(1)];
        h = `<h3><span class="dot" style="background:${q.color}"></span>${q.id === me ? 'Your home' : `${q.name}'s home`}</h3><p>${q.fallen ? 'Fallen to the Scourge.' : `Integrity ${Math.round(q.integrity)}%. Makes ${C.homeIncome}${q.perk === 'bright' ? '+2' : ''} light a turn. Guns ${C.homeGuns}.`}</p>`;
        if (q.id !== me) h += `<p class="muted">Secret goal unknown. ${SIM.FACTIONS[q.id].perkText.replace('Your', 'Its').replace('You ', 'It ')}</p>`;
      } else {
        const w = s.worlds[+key.slice(1)], ring = SIM.RINGS.find((r) => r.key === w.ring);
        h = `<h3>${w.name}</h3><p class="muted">${ring.name} · worth ${w.depth} · makes ${C.worldIncome[w.depth]} light a turn once held</p>`;
        if (w.nest) h += `<p><b class="nest">Nest, strength ${SIM.hostile(s, w)}.</b> It feeds the Hunger and raids nearby planets. Too strong for one fleet: call a joint strike with Rally.</p>`;
        else if (w.owner >= 0) h += `<p>Held by <b>${s.players[w.owner].name}</b>.</p>`;
        else if (w.beaten && w.blight > 0) h += `<p><b>Burning:</b> ${Math.round(w.blight * 100)}% Blight left. Ships here burn it off; leave and the Blight takes it back.</p>`;
        else if (w.blight > 0) h += `<p><b class="bl">Blighted:</b> defenders ${SIM.hostile(s, w)}. Beat them with Ships (attack ${SIM.shipAtk(p)} each).</p>`;
        else h += '<p><b>Clean.</b> A Settler that lands here claims it.</p>';
        if (w.rights && w.rights.until > s.t) h += `<p class="muted">${s.players[w.rights.p].name} may claim it first until turn ${w.rights.until + 1}.</p>`;
        const rally = s.rallies.find((r) => r.key === key);
        if (rally) { let g = 0; for (const q of s.players) g += SIM.at(q, key).ship * SIM.shipAtk(q); h += `<p class="rallyp">Joint strike called by ${s.players[rally.by].name}: everyone here fights at the end of turn ${rally.muster + 1}. Gathered ${Math.round(g)} of ${SIM.hostile(s, w)}.</p>`; }
      }
      const here = s.players.filter((q) => SIM.at(q, key).ship + SIM.at(q, key).settler > 0);
      if (here.length) h += `<p class="here">${here.map((q) => { const a = SIM.at(q, key); return `<span class="chip" style="--c:${q.color}"><i></i>${q.id === me ? 'You' : q.name}: ${a.ship} Ship${a.ship === 1 ? '' : 's'}${a.settler ? `, ${a.settler} Settler${a.settler > 1 ? 's' : ''}` : ''}</span>`; }).join('')}</p>`;
      for (const r of s.raids.filter((x) => x.to === key)) { const q = s.players[r.pid], D = Math.round(SIM.defenceAt(s, q, key)); h += `<p class="warnp">Raid of <b>${r.strength}</b> from ${s.worlds[+r.from.slice(1)].name} lands at the end of this turn. ${q.id === me ? `Your defence here: <b>${D}</b>${D < r.strength ? ` · ${Math.ceil((r.strength - D) / SIM.shipDef(p))} more Ships would hold it` : ' · it holds'}.` : `${q.name}'s defence: ${D}.`}</p>`; }
      const f = SIM.free(p, key);
      if (!A.watch && (f.ship > 0 || f.settler > 0)) h += '<p class="tiphint">Drag from here to send your Ships.</p>';
      return h;
    }
    function showTip(key, pinned) {
      if (!key || A.send) { hideTip(); return; }
      A.tip = { key, pinned }; const el = $('tip'); el.innerHTML = tipHTML(key); el.classList.remove('hide'); placeTip();
    }
    function hideTip() { A.tip = null; $('tip').classList.add('hide'); }
    function placeTip() {
      if (!A.tip) return;
      const el = $('tip'), sp = view.screenOf(A.tip.key), w = el.offsetWidth, h = el.offsetHeight, fa = freeArea();
      if (innerWidth <= 700) { el.style.left = '8px'; el.style.top = fa.top + 4 + 'px'; return; }
      let x = sp.x + 34, y = sp.y - h / 2;
      if (x + w > innerWidth - 8) x = sp.x - 34 - w;
      y = Math.max(fa.top + 4, Math.min(fa.bottom - h - 4, y));
      el.style.left = Math.max(8, x) + 'px'; el.style.top = y + 'px';
    }

    /* ---------- the send popup: how many go ---------- */
    function defaultSend(from, to) {
      const s = A.s, p = s.players[A.me], f = SIM.free(p, from), x = to === 'hz' ? null : SIM.place(s, to);
      let ship = f.ship, settler = 0;
      if (x && !SIM.isHome(to)) {
        const E = SIM.hostile(s, x);
        if (E > 0) {
          let others = 0; for (const q of s.players) if (q.id !== A.me) others += SIM.at(q, to).ship * SIM.shipAtk(q);
          const rally = s.rallies.find((r) => r.key === to);
          const need = Math.ceil(Math.max(0, E * 1.25 - others - SIM.at(p, to).ship * SIM.shipAtk(p)) / SIM.shipAtk(p)) + (x.nest ? 0 : 1);
          ship = rally ? Math.min(f.ship, Math.max(1, need)) : Math.min(f.ship, Math.max(1, need));
        }
        if (!x.nest && x.owner < 0 && f.settler > 0 && (!x.rights || x.rights.p === A.me || x.rights.until <= s.t)) settler = 1;
      }
      if (to === 'hz') settler = 0;
      if (!ship && !settler) ship = Math.min(1, f.ship);
      return { ship, settler };
    }
    function verdict(from, to, n) {
      const s = A.s, p = s.players[A.me], pv = SIM.preview(s, A.me, to, n), C = SIM.C;
      if (!n.ship && !n.settler) return '<div class="verdict">Pick how many to send.</div>';
      if (pv.kind === 'ring') {
        if (!n.ship) return '<div class="verdict bad">Settlers can\'t build the Ring.</div>';
        return pv.win || !pv.E ? `<div class="verdict good">Crew ${pv.A} against a Furnace ambush of ${pv.E}: they get through and do about ${pv.work} work (segment ${s.segments + 1} needs ${pv.need} more). The Ships are used up.</div>` : `<div class="verdict bad">Crew ${pv.A} against a Furnace ambush of ${pv.E}: thrown back unless rivals send crews this turn too. Send more, or beat Furnace Nests first.</div>`;
      }
      const x = SIM.place(s, to);
      if (pv.kind === 'home') { const r = s.raids.find((q) => q.to === to && q.pid === A.me); const D0 = Math.round(SIM.defenceAt(s, p, to)), D1 = Math.round(SIM.defenceAt(s, p, to, n.ship + p.orders.filter((o) => o.to === to).reduce((a, o) => a + o.ship, 0))); return `<div class="verdict ${r ? (D1 >= r.strength ? 'good' : 'bad') : ''}">They guard ${SIM.isHome(to) ? 'your home' : x.name}: defence ${D0} → ${D1}${r ? ` against a raid of ${r.strength}` : ''}.</div>`; }
      if (pv.kind === 'clean') return `<div class="verdict ${n.settler ? 'good' : ''}">${n.settler ? `The Settler claims ${x.name} at the end of the turn (+${x.depth} points, +${C.worldIncome[x.depth]} light a turn).` : `A clean world. Bring a Settler to claim it.`}</div>`;
      if (pv.kind === 'burn') return `<div class="verdict good">They help burn the Blight off ${x.name}.${n.settler ? ' The Settler waits and claims it once it is clean.' : ''}</div>`;
      const tot = pv.A + pv.others;
      if (pv.rally != null) return `<div class="verdict ${tot >= pv.E ? 'good' : ''}">They join the joint strike: everyone there fights at the end of turn ${pv.rally + 1}. With yours: ${tot} against ${pv.E}${tot < pv.E ? '. More are needed' : ''}.</div>`;
      if (!n.ship) return '<div class="verdict bad">A Settler alone can\'t land on a blighted world. Send Ships with it.</div>';
      const cls = tot >= pv.E * 1.12 ? 'good' : tot >= pv.E * 0.9 ? '' : 'bad';
      const word = tot >= pv.E * 1.12 ? 'should win' : tot >= pv.E * 0.9 ? 'a coin toss (battles swing about 10%)' : x.nest ? 'too few: a Nest needs a joint strike (play Rally on it)' : 'would be thrown back';
      return `<div class="verdict ${cls}">Attack ${tot} against ${pv.E}: ${word}.${pv.others ? ' Counts rivals\' Ships already there.' : ''}${tot >= pv.E && !x.nest ? ' The winners stay to burn the Blight off.' : ''}</div>`;
    }
    function openSend(from, to) {
      const s = A.s, p = s.players[A.me];
      hideTip(); A.src = null;
      A.send = { from, to, n: defaultSend(from, to) };
      drawSend(); marks();
      const sp = view.screenOf(to), el = $('send');
      if (innerWidth <= 700) { el.style.left = '50%'; el.style.top = ''; el.style.bottom = innerHeight - $('dock').getBoundingClientRect().top + 8 + 'px'; el.classList.add('phone'); }
      else { el.classList.remove('phone'); el.style.bottom = ''; const w = 320; let x = sp.x + 30; if (x + w > innerWidth - 10) x = sp.x - 30 - w; el.style.left = Math.max(10, x) + 'px'; el.style.top = Math.max(freeArea().top + 6, Math.min(freeArea().bottom - 260, sp.y - 90)) + 'px'; }
      const go = el.querySelector('[data-send="go"]'); if (go) go.focus();
    }
    function drawSend() {
      const s = A.s, p = s.players[A.me], S = A.send, f = SIM.free(p, S.from), el = $('send');
      const step = (k, label) => `<div class="srow"><span>${label}<small>${f[k]} here</small></span><button class="btn" data-sn="${k}:-1" aria-label="Fewer ${label}">−</button><output>${S.n[k]}</output><button class="btn" data-sn="${k}:1" aria-label="More ${label}">+</button><button class="btn small" data-sn="${k}:all">All</button></div>`;
      el.innerHTML = `<h3>${S.from === p.key ? 'Your home' : SIM.placeName(s, S.from)} → ${S.to === 'hz' ? 'the Horizon' : S.to === p.key ? 'your home' : SIM.placeName(s, S.to)}</h3>
        ${f.ship ? step('ship', 'Ships') : ''}${f.settler && S.to !== 'hz' ? step('settler', 'Settlers') : ''}
        ${verdict(S.from, S.to, S.n)}
        <div class="sbtns"><button class="btn" data-send="cancel">Cancel</button><button class="btn go" data-send="go" ${S.n.ship + S.n.settler ? '' : 'disabled'}>Send</button></div>`;
      el.classList.remove('hide');
    }
    function closeSend() { A.send = null; $('send').classList.add('hide'); }
    $('send').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !A.send) return;
      const S = A.send, f = SIM.free(A.s.players[A.me], S.from);
      if (b.dataset.sn) { const [k, d] = b.dataset.sn.split(':'); S.n[k] = d === 'all' ? f[k] : Math.max(0, Math.min(f[k], S.n[k] + +d)); drawSend(); return; }
      if (b.dataset.send === 'cancel') { closeSend(); renderAll(); return; }
      if (b.dataset.send === 'go') sendNow();
    });
    function sendNow() {
      const S = A.send; if (!S) return;
      const r = SIM.order(A.s, A.me, S.from, S.to, S.n);
      if (!r.ok) { toast(cap(r.why) + '.', 'bad'); return; }
      closeSend(); renderAll(); if (IW.tutorial) IW.tutorial.poke();
    }

    /* ---------- order arrows and raid arrows, drawn over the board ---------- */
    const SVGNS = 'http://www.w3.org/2000/svg';
    function arrowItems() {
      const s = A.s, p = s.players[A.me], out = [];
      if (A.anim) return out;
      p.orders.forEach((o, i) => out.push({ id: 'o' + i, from: o.from, to: o.to, color: p.color, cls: 'order', label: `${o.ship ? o.ship : ''}${o.settler ? ` ⚑${o.settler}` : ''}`, i }));
      for (const r of s.raids) { const q = s.players[r.pid]; out.push({ id: 'r' + r.id, from: r.from, to: r.to, color: '#ff3fb4', cls: 'raid', label: `raid ${r.strength}${r.pid === A.me ? ` · you ${Math.round(SIM.defenceAt(s, q, r.to))}` : ''}` }); }
      if (A.drag && A.drag.moved) out.push({ id: 'drag', from: A.drag.key, toXY: [A.drag.x, A.drag.y], color: '#ffffff', cls: 'drag', label: '' });
      return out;
    }
    function drawArrows() {
      const items = arrowItems(), sig = items.map((x) => x.id + x.label + x.cls).join('|'), svg = $('arrows'), lay = $('badges');
      if (sig !== arrowSig) {
        arrowSig = sig; svg.innerHTML = ''; lay.innerHTML = '';
        for (const it of items) {
          const path = document.createElementNS(SVGNS, 'path'); path.setAttribute('class', 'arr ' + it.cls); path.style.stroke = it.color; path.dataset.id = it.id; svg.appendChild(path);
          const head = document.createElementNS(SVGNS, 'path'); head.setAttribute('class', 'head ' + it.cls); head.style.fill = it.color; head.dataset.id = it.id + 'h'; svg.appendChild(head);
          if (it.label) { const b = document.createElement(it.cls === 'order' ? 'button' : 'div'); b.className = 'badge ' + it.cls; b.dataset.id = it.id; b.style.setProperty('--c', it.color); b.innerHTML = esc(it.label) + (it.cls === 'order' ? '<span aria-hidden="true">×</span>' : ''); if (it.cls === 'order') { b.dataset.cancel = it.i; b.setAttribute('aria-label', `Cancel order: ${it.label} to ${SIM.placeName(A.s, it.to)}`); } lay.appendChild(b); }
        }
      }
      for (const it of items) {
        const a = view.screenOf(it.from), b = it.toXY ? { x: it.toXY[0], y: it.toXY[1], on: true } : view.screenOf(it.to);
        const path = svg.querySelector(`[data-id="${it.id}"]`), head = svg.querySelector(`[data-id="${it.id}h"]`), badge = lay.querySelector(`[data-id="${it.id}"]`);
        if (!path) continue;
        if (!a.on || !b.on) { path.setAttribute('d', ''); head.setAttribute('d', ''); if (badge) badge.style.display = 'none'; continue; }
        const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, bend = Math.min(60, L * 0.18) * (it.cls === 'raid' ? -1 : 1);
        const cx = (a.x + b.x) / 2 + nx * bend, cy = (a.y + b.y) / 2 + ny * bend;
        const trim = it.toXY ? 0 : 16, ex = b.x - (dx / L) * trim, ey = b.y - (dy / L) * trim;
        path.setAttribute('d', `M${a.x},${a.y} Q${cx},${cy} ${ex},${ey}`);
        const tx = ex - cx, ty = ey - cy, tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl, s1 = 11;
        head.setAttribute('d', `M${ex},${ey} L${ex - ux * s1 - uy * s1 * 0.6},${ey - uy * s1 + ux * s1 * 0.6} L${ex - ux * s1 + uy * s1 * 0.6},${ey - uy * s1 - ux * s1 * 0.6}Z`);
        if (badge) { badge.style.display = ''; badge.style.left = 0.25 * a.x + 0.5 * cx + 0.25 * ex + 'px'; badge.style.top = 0.25 * a.y + 0.5 * cy + 0.25 * ey + 'px'; }
      }
    }
    $('badges').addEventListener('click', (e) => { const b = e.target.closest('[data-cancel]'); if (!b) return; SIM.cancelOrder(A.s, A.me, +b.dataset.cancel); toast('Order cancelled. The Ships stay where they were.'); renderAll(); });

    /* ---------- pointer: drags from planets, taps, hover ---------- */
    const stage = $('stage');
    const canSendFrom = (key) => { if (!key || key === 'hz' || A.watch) return false; const f = SIM.free(A.s.players[A.me], key); return f.ship > 0 || f.settler > 0; };
    const busy = () => !A.playing || A.ended || A.anim || A.watch || A.s.over || SIM.draftWaiting(A.s) || !$('rules').classList.contains('hide');
    stage.addEventListener('pointerdown', (e) => {
      if (busy() || e.button > 0) return;
      const key = view.pick(e.clientX, e.clientY);
      A.down = { x: e.clientX, y: e.clientY, key, t: performance.now() };
      if (canSendFrom(key) && !A.armed) {
        // a press on a planet with your Ships starts a send; the camera stays put
        e.stopPropagation(); e.preventDefault();
        A.drag = { key, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
        closeSend();
      }
    }, true);
    addEventListener('pointermove', (e) => {
      if (A.drag && e.pointerId === A.drag.id) {
        A.drag.x = e.clientX; A.drag.y = e.clientY;
        if (!A.drag.moved && Math.hypot(e.clientX - A.down.x, e.clientY - A.down.y) > 8) { A.drag.moved = true; A.src = null; hideTip(); renderHint(); marks(); }
        if (A.drag.moved) { const k = view.pick(e.clientX, e.clientY); const ok = k && k !== A.drag.key && !SIM.moveBlock(A.s, A.s.players[A.me], A.drag.key, k); view.setHover(ok ? k : null); }
        return;
      }
      if (A.cdrag) { cardMove(e); return; }
      if (e.pointerType === 'mouse' && A.playing && !A.send && !(A.tip && A.tip.pinned) && e.target.closest && (e.target.closest('#stage') || e.target.closest('#labels'))) {
        const k = view.pick(e.clientX, e.clientY); view.setHover(k);
        if (k !== (A.tip && A.tip.key)) { if (k) showTip(k, false); else hideTip(); }
      }
    });
    addEventListener('pointerup', (e) => {
      if (A.cdrag) { cardUp(e); return; }
      const down = A.down; A.down = null;
      if (A.drag && e.pointerId === A.drag.id) {
        const d = A.drag; A.drag = null; view.setHover(null);
        if (d.moved) {
          const to = view.pick(e.clientX, e.clientY);
          if (to && to !== d.key) { const why = SIM.moveBlock(A.s, A.s.players[A.me], d.key, to); if (why) toast(cap(why) + '.', 'bad'); else openSend(d.key, to); }
          renderAll(); return;
        }
        tapPlanet(d.key); return;
      }
      if (!down || busy() || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || !e.target.closest || !(e.target.closest('#stage') || e.target.closest('#labels'))) return;
      tapPlanet(view.pick(e.clientX, e.clientY));
    });
    // a tap: play an armed card here, send from the chosen planet to here, or choose this planet
    function tapPlanet(key) {
      const s = A.s, p = s.players[A.me];
      if (A.armed) {
        if (!key) { disarm(); return; }
        playArmed(key); return;
      }
      if (A.src) {
        if (!key || key === A.src) { A.src = null; renderAll(); showTip(key, true); return; }
        const why = SIM.moveBlock(s, p, A.src, key);
        if (why) { toast(cap(why) + '.', 'bad'); return; }
        openSend(A.src, key); return;
      }
      if (!key) { hideTip(); closeSend(); return; }
      if (canSendFrom(key)) { A.src = key; showTip(key, true); renderAll(); return; }
      showTip(key, true);
    }

    /* ---------- cards: drag one out of the hand onto the board, or tap it and then a planet ---------- */
    const cardKey = (k) => { const [t, v] = k.split(':'); return t === 'b' ? { k, id: v, basic: true } : { k, id: A.s.players[A.me].hand[+v], i: +v, basic: false }; };
    $('hand').addEventListener('pointerdown', (e) => {
      if (busy()) return;
      if (e.target.closest('button')) return;
      const el = e.target.closest('[data-k]'); if (!el) return;
      const c = cardKey(el.dataset.k); if (!c.id) return;
      A.cdown = { x: e.clientX, y: e.clientY, c, el, id: e.pointerId };
    });
    function cardMove(e) {
      const d = A.cdrag;
      d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px';
      const overHand = e.clientY > $('dock').getBoundingClientRect().top + 20;
      d.ghost.classList.toggle('back', overHand);
      const k = overHand ? null : view.pick(e.clientX, e.clientY), T = SIM.cardTargets(A.s, A.s.players[A.me], d.id);
      view.setHover(k && (!T || T.includes(k)) ? k : null);
    }
    addEventListener('pointermove', (e) => {
      const d = A.cdown; if (!d || A.cdrag || e.pointerId !== d.id) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) return;
      if (!SIM.canPlay(A.s, A.s.players[A.me], d.c.id).ok) { A.cdown = null; return; }
      const ghost = d.el.cloneNode(true); ghost.classList.add('ghost'); ghost.removeAttribute('tabindex'); document.body.appendChild(ghost);
      A.cdrag = { ...d.c, ghost }; A.cdown = null; disarm(true); hideTip(); closeSend();
      d.el.classList.add('lifted'); cardMove(e); renderHint(); marks();
    });
    function cardUp(e) {
      const d = A.cdrag; A.cdrag = null; d.ghost.remove(); view.setHover(null);
      const overHand = e.clientY > $('dock').getBoundingClientRect().top + 20;
      lastHand = ''; renderAll();
      if (overHand) return;
      const key = view.pick(e.clientX, e.clientY);
      play(d, key);
    }
    addEventListener('pointerup', (e) => {
      const d = A.cdown; A.cdown = null;
      if (!d || e.pointerId !== d.id || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
      // a tap on a card arms it (or disarms it)
      if (A.armed && A.armed.k === d.c.k) { disarm(); return; }
      A.armed = d.c; A.src = null; closeSend(); lastHand = ''; renderAll();
    });
    $('hand').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !A.armed) return;
      if (b.dataset.disarm) disarm();
      else if (b.dataset.playnow) playArmed(null);
      else if (b.dataset.playhome) playArmed(A.s.players[A.me].key);
    });
    $('hand').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target.closest('[data-k]'); if (!el || e.target !== el) return;
      e.preventDefault(); const c = cardKey(el.dataset.k);
      if (A.armed && A.armed.k === c.k) disarm(); else { A.armed = c; lastHand = ''; renderAll(); }
    });
    function disarm(quiet) { A.armed = null; lastHand = ''; if (!quiet) renderAll(); }
    function playArmed(key) { const c = A.armed; A.armed = null; lastHand = ''; play(c, key); }
    function play(c, key) {
      const s = A.s, p = s.players[A.me], card = cardOf(c.id);
      if (card.need && !key) { toast(NEED[card.need].replace('Drag onto', 'Drop it on'), 'bad'); renderAll(); return; }
      const target = card.need ? key : undefined;
      const r = c.basic ? SIM.playBasic(s, A.me, c.id, target) : SIM.playCard(s, A.me, c.i, target);
      if (!r.ok) { toast(cap(r.why) + '.', 'bad'); renderAll(); return; }
      const where = target ? SIM.placeName(s, target).replace(`${p.name}'s home`, 'your home') : '';
      toast(c.id === 'build' ? `A new Ship at ${where} (${r.cost} light). It can move this turn.` : c.id === 'settle' ? `A new Settler at ${where} (${r.cost} light). Send it to a clean world.` : c.id === 'rally' ? `Joint strike called on ${where}. Send Ships there; everyone fights at the end of turn ${s.t + SIM.C.rallyIn + 1}.` : `You play ${card.name}.`, 'good');
      if (target) view.flash(target, p.color, 2);
      renderAll(); if (IW.tutorial) IW.tutorial.poke();
    }

    /* ---------- End turn: everyone's moves at once, played out on the board ---------- */
    $('endturn').addEventListener('click', (e) => { if (e.target.closest('#endbtn')) endTurn(); });
    function endTurn() {
      const s = A.s; if (A.anim || s.over || SIM.draftWaiting(s) || !A.playing) return;
      const wait = IW.tutorial && IW.tutorial.blockEnd && IW.tutorial.blockEnd(); if (wait) { toast(wait + '.', 'bad'); return; }
      closeSend(); hideTip(); A.src = null; A.armed = null; lastHand = '';
      const before = s.players.map((p) => JSON.parse(JSON.stringify(p.at)));
      const t0 = s.t, r = SIM.endTurn(s);
      if (!r.ok) { toast(cap(r.why) + '.', 'bad'); return; }
      const rep = r.report;
      for (const m of rep.moves) { const a = before[m.p][m.from]; if (a) { a.ship = Math.max(0, a.ship - m.ship); a.settler = Math.max(0, a.settler - m.settler); } }
      const after = s.players.map((p) => JSON.parse(JSON.stringify(p.at)));
      for (const m of rep.retreats) { const a = after[m.p][m.to]; if (a) { a.ship = Math.max(0, a.ship - m.ship); a.settler = Math.max(0, a.settler - m.settler); } }
      const landed = rep.events.filter((e) => e.kind === 'raid' && e.from);
      A.anim = { t0, u: 0, dur: A.tutorial ? 3400 : A.watch ? 1600 : 2700, start: performance.now(), rep, before, after, flashed: false, disp: { t: t0, stacks: before, movers: [], raidsFly: [] }, landed };
      renderAll();
    }
    function stepAnim(now) {
      const a = A.anim; if (!a) return;
      const u = Math.min(1, (now - a.start) / a.dur), ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const d = a.disp; d.t = a.t0 + ease;
      const k = u / 0.6;
      if (u < 0.62) { d.stacks = a.before; d.movers = a.rep.moves.map((m) => ({ ...m, k })); d.raidsFly = a.landed.map((e) => ({ from: e.from, to: e.key, strength: 12, k: (u - 0.25) / 0.35 })); }
      else {
        if (!a.flashed) { a.flashed = true; boardEvents(a.rep); }
        d.stacks = a.after; d.raidsFly = [];
        d.movers = u < 0.96 ? a.rep.retreats.map((m) => ({ p: m.p, from: m.from, to: m.to, ship: m.ship, settler: m.settler, k: (u - 0.66) / 0.3 })) : [];
      }
      if (u >= 1) finishTurn();
    }
    function finishTurn() {
      A.anim = null; lastHand = '';
      turnToasts();
      renderAll();
      if (A.s.over && !A.ended) { endScreen(); return; }
      if (IW.tutorial) IW.tutorial.poke();
    }
    // flashes and floating words on the board where things happened
    function boardEvents(rep) {
      const s = A.s;
      for (const e of rep.events) {
        if (!e.key) continue;
        const col = e.p != null ? s.players[e.p].color : '#fff';
        switch (e.kind) {
          case 'battle': view.flash(e.key, e.won ? '#fff2c4' : '#ff3fb4', 3); floatAt(e.key, e.won ? `Won ${e.A}–${e.E}` : `Thrown back ${e.A}–${e.E}`, e.won ? 'good' : 'bad'); break;
          case 'claim': view.flash(e.key, col, 3.2); floatAt(e.key, `${s.players[e.p].name} claims it`, 'good'); break;
          case 'raid': view.flash(e.key, e.won ? '#7ff3ff' : '#ff3fb4', 3.4); floatAt(e.key, e.won ? 'Raid held' : 'Raid breaks through', e.won ? 'good' : 'bad'); break;
          case 'burn': view.flash(e.key, '#ffe27a', 2.4); floatAt(e.key, 'Burned clean', 'good'); break;
          case 'ring': view.flash('hz', e.won === false ? '#ff3fb4' : '#ffe27a', 4); if (e.p != null) floatAt('hz', `Segment lit by ${s.players[e.p].name}`, 'good'); break;
          case 'nest': view.flash(e.key, '#ff3fb4', 3); floatAt(e.key, 'A new Nest', 'bad'); break;
          case 'rally': floatAt(e.key, 'Strike stands down', 'bad'); break;
          case 'fall': floatAt(e.key, 'Fallen', 'bad'); break;
        }
      }
      for (const m of rep.ring) if (m.p === A.me) floatAt('hz', `+${m.work} work`, 'good');
    }
    function floatAt(key, text, cls) {
      const el = document.createElement('div'); el.className = 'float ' + (cls || ''); el.textContent = text; $('floats').appendChild(el);
      const f = { key, el, t0: performance.now(), dy: 0 };
      for (const o of A.floats) if (o.key === key) f.dy -= 26;
      A.floats.push(f);
    }
    function drawFloats(now) {
      A.floats = A.floats.filter((f) => { const age = (now - f.t0) / 1000; if (age > 3.2) { f.el.remove(); return false; } const sp = view.screenOf(f.key, 1); f.el.style.left = sp.x + 'px'; f.el.style.top = sp.y - 40 + f.dy - age * 10 + 'px'; f.el.style.opacity = String(Math.min(1, 3.2 - age)); return true; });
    }
    // a short report of the turn: what touched you, and the big news
    function turnToasts() {
      const s = A.s, me = A.me; let n = 0;
      for (const e of s.log) {
        if (A.seen.has(e)) continue; A.seen.add(e);
        if (IW.tutorial) IW.tutorial.event(e);
        const mine = e.p === me || (e.ps && e.ps.includes(me));
        let kind = null;
        switch (e.kind) {
          case 'battle': if (mine) kind = e.won ? 'good' : 'bad'; break;
          case 'claim': kind = e.p === me ? 'good' : ''; break;
          case 'raid': if (e.p === me) kind = e.won ? 'good' : 'bad'; break;
          case 'raidwarn': if (e.p === me) { const r = s.raids.find((x) => x.to === e.key && x.pid === me); const D = r ? Math.round(SIM.defenceAt(s, s.players[me], r.to)) : 0; if (r && D < r.strength) { toastText(`${e.text} Your defence there is ${D}: move Ships in.`, 'bad'); n++; } } break;
          case 'ring': if (e.p != null || !e.won) kind = e.p === me ? 'good' : ''; break;
          case 'nest': kind = 'bad'; break;
          case 'rally': kind = e.p === me ? '' : 'call'; break;
          case 'fall': kind = 'bad'; break;
          case 'card': if (e.p !== me && ['tribute', 'eclipse', 'flare', 'sappers'].includes(e.card)) kind = ''; break;
        }
        if (kind != null && n < 5) { toastText(e.text, kind === 'call' ? '' : kind); n++; }
      }
    }
    function toast(text, kind) { toastText(text, kind); }
    function toastText(text, kind) {
      const el = document.createElement('div'); el.className = 'card toast' + (kind ? ' ' + kind : ''); el.textContent = text;
      const box = $('toasts'); box.appendChild(el); while (box.children.length > 4) box.firstChild.remove();
      setTimeout(() => el.remove(), 6500);
    }

    /* ---------- the draft ---------- */
    function renderDraft() {
      const s = A.s, D = s.draft, me = A.me, mine = SIM.draftWaiting(s) && D.order[D.i] === me && !A.anim;
      const el = $('draft');
      if (!mine) { if (lastDraft) { lastDraft = ''; el.classList.add('hide'); el.innerHTML = ''; } return; }
      const p = s.players[me], before = D.order.slice(0, D.i).map((id) => `${s.players[id].name} took <b>${SIM.CARDS[D.picks[id]].name}</b>`);
      const after = D.order.slice(D.i + 1).map((id) => s.players[id].name);
      const html = `<div class="card draftc" role="dialog" aria-labelledby="td"><h1 id="td">The draft</h1>
        <p class="muted">Every ${SIM.C.draftEvery} turns, ${SIM.C.draftRow} cards go face up. The lowest score picks first (ties take turns), and the card nobody takes is thrown away. Each card does exactly what it says.</p>
        <p><b>Your pick.</b> ${before.length ? before.join(' · ') + '. ' : 'You pick first. '}${after.length ? `Still to pick: ${after.join(', ')}.` : 'You pick last.'}</p>
        ${A.tutorial && s.stats.drafts <= 1 ? '<div class="verdict good">Tutorial: any card is fine. Shipwrights, for one, gives you 3 Ships at once.</div>' : ''}
        ${p.hand.length >= SIM.handMax(p) ? `<div class="verdict bad">Your hand is full (${SIM.handMax(p)}). Taking a card lets go of your oldest: ${SIM.CARDS[p.hand[0]].name}.</div>` : ''}
        <div class="row">${D.row.map((id, i) => `<button class="pick" data-pick="${i}">${cardHTML(id, { foot: '<span class="take">Take this card</span>' })}</button>`).join('')}</div></div>`;
      if (html !== lastDraft) { lastDraft = html; el.innerHTML = html; el.classList.remove('hide'); const b = el.querySelector('[data-pick]'); if (b) b.focus(); }
    }
    $('draft').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      const s = A.s, id = s.draft && s.draft.row[+b.dataset.pick], r = SIM.draftPick(s, A.me, +b.dataset.pick);
      if (r.ok) toast(`You take ${SIM.CARDS[id].name}. It's in your hand.`, 'good');
      lastHand = ''; renderAll(); if (IW.tutorial) IW.tutorial.poke();
    });

    /* ---------- keys ---------- */
    addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, select, textarea')) return;
      if (e.key === 'Escape') {
        if (!$('rules').classList.contains('hide')) { rules(false); return; }
        if (A.send) { closeSend(); renderAll(); return; }
        if (A.armed || A.src) { A.armed = null; A.src = null; lastHand = ''; renderAll(); hideTip(); return; }
        hideTip(); return;
      }
      if (e.key === 'Enter' && A.send && !e.target.closest('#hand')) { e.preventDefault(); sendNow(); return; }
      if (e.key === 'Enter' && A.playing && !A.send && !e.target.closest('button, [data-k]') && $('draft').classList.contains('hide')) { e.preventDefault(); endTurn(); }
    });

    /* ---------- the end ---------- */
    function endScreen() {
      A.ended = true;
      if (IW.tutorial) IW.tutorial.stop();
      const s = A.s, o = s.over, me = A.me, mine = o.scores.find((x) => x.id === me);
      const rank = o.scores.slice().sort((a, b) => b.total - a.total).findIndex((x) => x.id === me) + 1;
      const earned = Math.max(1, Math.round(mine.total / 2)) + (o.won ? 3 : 0) + (o.won && o.winner === me ? 2 : 0);
      if (!A.watch) store.set('echoes', store.get('echoes', 0) + earned);
      const endText = (s.log.filter((e) => e.kind === 'end').pop() || {}).text || '';
      const recap = s.log.filter((e) => ['claim', 'fall', 'nest'].includes(e.kind) || (e.kind === 'ring' && e.p != null) || (e.kind === 'battle' && e.won && e.nest)).slice(-9);
      const head = o.won ? (o.winner === me ? 'You hold the most of the system' : `${s.players[o.winner].name} holds the most of the system`) : 'The dark closes';
      const ov = $('overlay'); ov.classList.remove('hide');
      ov.innerHTML = `<div class="card" role="dialog" aria-labelledby="t2"><h1 id="t2">${head}</h1><p>${esc(endText)}</p>
        <table class="scoret"><tr><th>Home</th><th>Worlds</th><th>Ring</th><th>Favour</th><th>Secret goal</th><th>Total</th></tr>
        ${o.scores.slice().sort((a, b) => b.total - a.total).map((x) => { const q = s.players[x.id]; return `<tr${x.id === me ? ' class="me"' : ''}><td><span class="dot" style="background:${q.color}"></span> ${q.name}${x.id === me ? ' (you)' : ''}</td><td>${x.claims}</td><td>${x.ring}</td><td>${x.favour}</td><td title="${SIM.DOCTRINES[q.doctrine].text}">${x.doctrine ? '✓ ' : ''}${SIM.DOCTRINES[q.doctrine].name}</td><td><b>${x.total}</b></td></tr>`; }).join('')}</table>
        <p>${o.won ? `You placed ${['first', 'second', 'third', 'fourth'][rank - 1]}.` : 'When the Scourge wins, nobody wins, whatever the scores.'} You earn <b>${earned} ${earned === 1 ? 'Echo' : 'Echoes'}</b> for the next match.</p>
        <h2>How it went</h2><div class="log">${recap.map((e) => `<div class="k-${e.kind}"><time>${e.t}</time>${esc(e.text)}</div>`).join('')}</div>
        <p style="margin-top:12px"><button class="btn go" id="again">Play again</button></p></div>`;
      $('again').onclick = () => { ov.classList.add('hide'); startScreen(); };
      $('again').focus();
    }

    /* ---------- the loop ---------- */
    let last = performance.now(), uiT = 0, watchT = 0;
    const T0 = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!A.playing) previewT += dt / 4;
      if (A.playing) {
        stepAnim(now);
        if (A.watch && !A.anim && !A.s.over) { watchT += dt; if (watchT > 0.6) { watchT = 0; endTurn(); } }
        uiT += dt;
        if (uiT > 0.25) { uiT = 0; renderAll(); if (IW.tutorial) IW.tutorial.tick(); }
        if (A.s.over && !A.ended && !A.anim) endScreen();
      }
      view.update((now - T0) / 1000, dt, now);
      if (A.playing) { drawArrows(); drawFloats(now); if (A.tip) { if (A.tip.pinned || A.anim) { if (A.anim) hideTip(); else placeTip(); } else placeTip(); } }
    }
    view.resize(); view.frame();
    $('loading').remove();
    IW.game = { A, view, SIM, toast, renderAll, freeArea, rules, cardHTML, showTip, hideTip, endTurn, openSend, store };
    const first = !store.get('tutorialDone', false);
    if (qs.get('tutorial') || (first && !qs.get('start') && !A.watch)) start(true);
    else if (qs.get('start') || A.watch) start(false);
    else startScreen();
    requestAnimationFrame(loop);
  };
})();
