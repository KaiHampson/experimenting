/* Inward prototype: tutorial.js
   A guided first match. It introduces one rule at a time with a coach card, points at the part of the screen it means,
   and gives a small task for each step; the step completes when the task is done (or you skip it). After the scripted
   steps it stays on in the background and explains things the first time they happen: a joint strike, a raid, an offer.
   It only reads the match and calls the same game functions the buttons do (IW.game). */
(function () {
  'use strict';
  const IW = window.INWARD;
  const $ = (id) => document.getElementById(id);
  const RN = { ice: 'ice', ore: 'ore', light: 'light', shards: 'relic shards' };
  let G = null, T = null, lastCoach = '';

  const phone = () => innerWidth <= 700;
  // the easiest blighted world in reach right now: the strike lesson's target
  function pickTarget(c) {
    const S = G.SIM, s = c.s, p = c.p;
    const ws = s.worlds.filter((w) => !w.nest && w.owner < 0 && w.blight > 0 && (w.burning == null || w.burning === c.me) && S.distTo(s, p, w.id) <= S.range(p) - 0.5 && (!w.rights || w.rights.p === c.me));
    ws.sort((a, b) => S.hostile(s, a) - S.hostile(s, b));
    return ws.length ? ws[0].id : null;
  }

  function steps() {
    const S = G.SIM;
    return [
      { id: 'welcome', title: 'Welcome to Inward', body: (c) => `<p>Four homes, yours and three played by the computer, sit at the Edge of a solar system. At its heart is a black hole, and the <b>Scourge</b> is spreading out of it, world by world.</p><p>You win <b>together</b> by building the Lantern Ring round the black hole before the Scourge's <b>Hunger</b> fills. Then whoever holds the most wins the match.</p><p>The clock is paused. Each step introduces one rule, and most give you a small task.</p>` },
      { id: 'home', title: 'Your home', tab: () => (phone() ? 'you' : null), anchor: () => (phone() ? '#sheet .meb' : '#me'), body: (c) => `<p>You are <b>${c.p.name}</b>, ${S.FACTIONS[c.me].blurb}. Your home makes a lot of <b>${RN[c.p.rich]}</b> every month and a little of everything else.</p><p>This panel shows your stores and, beside each, what you gain a month. Ships and most things cost ice, ore and light; technology costs relic shards.</p>` },
      { id: 'jobs', title: 'Ships do any job', tab: 'fleet', anchor: '[data-k="jobs"]', body: (c) => `<p>You start with <b>2 Ships</b>, and any Ship can do any job. At home it <b>mines</b> (adding to your income every month) or <b>guards</b> (adding 2 to your home's defence against raids). Away from home, Ships fight, burn Blight off worlds and build the Ring.</p><p>Moving Ships between jobs is free and instant. Choosing their jobs well is the heart of the game.</p>`, task: () => 'Put both Ships on mining: press + beside Mining.', check: (c) => c.p.mine >= Math.min(2, c.p.ships.ship) },
      { id: 'time', title: 'Let time run', anchor: '#top .speed', free: true, body: () => `<p>The game runs in months, about 20 seconds each at normal speed, and your stores fill as it runs. Pause any time with ❚❚ or the Space bar; ▶▶ and ▶▶▶ go faster.</p><p>No raids come in this tutorial's first half-year, so mining with both Ships is safe for now.</p>`, task: () => 'Press ▶ and let the clock reach month 2.', check: (c) => c.s.month >= 1 || S.draftWaiting(c.s) },
      { id: 'draft', title: 'The draft', free: true, hideIf: (c) => S.draftWaiting(c.s), body: () => `<p>Every 3 months there is a <b>draft</b>: five cards go face up, the lowest score picks first, and the card nobody takes is thrown away. Each card says exactly what it does.</p><p>Let the clock reach month 2 and the first draft opens. In this one you pick first.</p>`, task: () => 'Take a card in the draft.', check: (c) => c.p.hand.length > 0 || c.p.st.cardsPlayed > 0 },
      { id: 'play', title: 'Playing a card', tab: 'cards', anchor: '.hand .gcard', body: () => `<p>Cards wait in your hand, 4 at most, until you play them. Most work at once; a few last 3 months; some ask for a target, like a world in your reach. Play them when they help most. Your rivals do the same.</p>`, task: () => 'Play the card you took.', check: (c) => c.p.st.cardsPlayed > c.base.cards },
      { id: 'build', title: 'Build a Ship', tab: 'fleet', anchor: '[data-k="build-ship"]', body: () => `<p>More Ships mean more income, a safer home and bigger strikes. A Ship costs ore, light and ice, and each one costs a little more than the last.</p><p><b>Build to mine</b> grows your economy; <b>Build to guard</b> makes your home safer.</p>`, task: () => 'Build a Ship.', check: (c) => S.owned(c.s, c.p, 'ship') > c.base.ships },
      { id: 'trade', title: 'Trade', tab: 'trade', anchor: '#sheet .verdict.good, #sheet .verdict.bad', body: (c) => `<p>You make plenty of ${RN[c.p.rich]}, but Ships need ice, ore and light alike. Trade for what you lack.</p><p>The <b>Exchange</b> always works but keeps a quarter. A <b>deal</b> with a rival costs less, but they must agree. The line under the deal form tells you their answer before you ask, and <b>Ask for N instead</b> sets a price they will take.</p>`, task: () => 'Make one trade, on the Exchange or with a rival.', check: (c) => c.p.st.trades + c.p.st.exchanges > c.base.trades },
      { id: 'tech', title: 'Technology', tab: 'tech', anchor: '#sheet .item:not(.owned) .btn.go', body: () => `<p>Relic shards buy technology. Each one you learn makes the next 20% dearer, but a technology is cheaper for every rival who already knows it.</p><p>Ion engines add reach. Hull plating makes every Ship stronger. Ring geometry lets you build the Ring.</p>`, task: () => 'Learn any technology.', check: (c) => Object.keys(c.p.tech).length > c.base.techs },
      { id: 'raids', title: 'Raids and the guard', tab: 'events', anchor: '#sheet h3', body: () => `<p>Worlds with pink labels are <b>Nests</b>, the Scourge's strongholds. When a Nest passes close to a home, it sends raiders. Your defence is your home's own guns (4) plus 2 for each guarding Ship.</p><p>Lose a fight and your home is damaged; you lose a tenth of your stores and a fifth of your miners. This Events tab shows raids before they arrive. From month 7, they will.</p>`, task: () => 'Put at least one Ship back on guard (Fleet tab).', check: (c) => S.guards(c.p) >= 1 },
      { id: 'strike', title: 'Win back a world', tab: 'worlds', anchor: '[data-k="worldcard"]', onEnter: (c) => { T.target = pickTarget(c); if (T.target != null) G.select(T.target); }, body: (c) => { const w = T.target != null ? c.s.worlds[T.target] : null; return w ? `<p>Blighted worlds can be won back. <b>${w.name}</b> is in your reach. Its Blight fights with strength <b>${S.hostile(c.s, w)}</b>, and each Ship attacks with 2.</p><p>Send enough Ships to win. The winners stay to burn the Blight off (more Ships burn faster), then fly home to their jobs.</p>` : `<p>Blighted worlds can be won back: send Ships whose attack (2 each) beats the Blight's strength. No easy one is in your reach right now, so skip this step and try it later.</p>`; }, task: (c) => (T.target != null ? `Send Ships to ${c.s.worlds[T.target].name}. “Pick a force for me” helps.` : null), check: (c) => T.target != null && (c.s.missions.some((m) => m.owner === c.me && m.target === T.target) || c.s.worlds[T.target].owner === c.me) },
      { id: 'settler', title: 'Settlers', tab: 'fleet', anchor: '[data-k="build-settler"]', body: () => `<p>The <b>Settler</b> is the one special hull. It claims a world that is clean of Blight, and is used up doing it. Each costs more for every world you hold.</p><p>A held world pays you every month and scores its depth: 1 at the Edge, up to 5 in the Furnace beside the black hole.</p>`, task: () => 'Get a Settler: build one, or play Settler Charter if you hold it.', check: (c) => S.owned(c.s, c.p, 'settler') > 0 || c.p.st.claimsEver > 0 },
      { id: 'claim', title: 'Claim the world', tab: 'worlds', anchor: '[data-k="worldcard"]', free: true, onEnter: (c) => { if (T.target != null) G.select(T.target); G.A.launch = { ship: 0, settler: Math.min(1, c.p.ships.settler) }; }, body: (c) => { const w = T.target != null ? c.s.worlds[T.target] : null; return `<p>Send your Settler${w ? ` to <b>${w.name}</b>` : ' to a clean world in reach'}. If your Ships are still burning the Blight off, it waits with them and claims the world the moment it is clean.</p><p>Then let time run (▶) until the claim comes through.</p>`; }, task: () => 'Claim a world.', check: (c) => c.p.st.claimsEver > 0 },
      { id: 'nests', title: 'Nests and joint strikes', tab: 'worlds', anchor: '#sheet h3', body: () => `<p>Nests are too strong for one fleet, because their strength follows everyone's fleets. So anyone may <b>call a joint strike</b> on one. Each faction commits Ships in secret until the muster; if the total is too small, the strike stands down.</p><p>If it wins, the biggest contributor gets the right to claim the world, the others earn <b>Favour</b> points, everyone shares the loot, and the Hunger falls.</p>` },
      { id: 'hunger', title: 'The Hunger', anchor: '#top .meter.hunger', body: () => `<p>Every Nest feeds the <b>Hunger</b> each month, and the Hunger makes Blight grow faster, raids hit harder and orbits sink faster. If it reaches 150, the dark wins and <b>everyone loses</b>, whatever the scores.</p><p>Beating Nests and lighting Ring segments push it back down.</p>` },
      { id: 'ring', title: 'The Lantern Ring', anchor: '#top .meter.ringm', body: () => `<p>This is how the table wins. Learn <b>Ring geometry</b>, then build a segment: pay for it and send a crew of at least 2 Ships to the black hole's edge, from the Worlds tab. Live Nests in the Furnace ambush the crew, so send enough.</p><p>Each segment you light scores you 3, 3, 2, 2, then 1 point. Light all 8 and everyone survives.</p>` },
      { id: 'orbit', title: 'Your orbit', tab: () => (phone() ? 'you' : null), anchor: () => (phone() ? '#sheet .orbit' : '#me .orbit'), body: () => `<p>Every home sinks a little toward the black hole each month, faster as the Hunger grows. Below 6.5 it is lost, and so is the match. Burn ice to climb back, from the Fleet tab.</p>` },
      { id: 'score', title: 'Scores and your secret goal', anchor: '#top .scores', body: (c) => `<p>Points come from worlds you hold, Ring segments you light, Favour, and your <b>secret goal</b>: “${S.DOCTRINES[c.p.doctrine].text}”, worth 4 at the end. Every rival has one too.</p><p>The lowest score picks first in each draft, so falling behind is never hopeless.</p>` },
      { id: 'done', title: 'You know every rule', next: 'Play on', anchor: '.rulesb', body: () => `<p>The match carries on from here. In month 7 raids begin and rivals start calling joint strikes; I'll point things out the first time they happen.</p><p>The <b>Rules</b> button up top has everything, including every card in the deck.</p>` },
    ];
  }
  // the first time each of these happens after the lessons, a short tip
  const TIPS = {
    call: (c, e) => ({ title: 'A joint strike is called', body: `<p>${esc(e.text)}</p><p>Open the <b>Worlds</b> tab to commit Ships before the muster. They wait at home and do no other job until then. The biggest contributor wins the right to claim; the rest earn Favour.</p>` }),
    raidwarn: (c, e) => ({ title: 'Raiders are coming', body: `<p>${esc(e.text)}</p><p>Your defence is ${Math.floor(G.SIM.homeDefence(c.p, c.s))}. If that's short, move miners to guard in the <b>Fleet</b> tab (“Guard just enough” does it for you), or build Ships to guard.</p>` }),
    offer: () => ({ title: 'A rival wants to trade', body: '<p>Offers wait in the <b>Trade</b> tab for a month. The goods are held until you accept or decline.</p>' }),
    nest: (c, e) => ({ title: 'A new Nest', body: `<p>${esc(e.text)} Each Nest feeds the Hunger every month, so the table needs to beat them, usually together.</p>` }),
  };
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const ctx = () => { const s = G.A.s, me = G.A.me; return { s, me, p: s.players[me], base: T.base }; };
  const val = (x, c) => (typeof x === 'function' ? x(c) : x);

  function enter(i) {
    const list = T.list;
    if (i >= list.length) { T.i = list.length; T.finished = true; hide(); if (!G.A.speed) G.A.speed = 1; return; }
    T.i = i; T.doneAt = 0; T.skipped = false; T.pre = false;
    const s = G.A.s, p = s.players[G.A.me], st = list[i];
    T.base = { ships: G.SIM.owned(s, p, 'ship'), trades: p.st.trades + p.st.exchanges, techs: Object.keys(p.tech).length, cards: p.st.cardsPlayed, month: s.month };
    if (st.onEnter) st.onEnter(ctx());
    // a task that is already done when its step opens shows ticked, and waits for Next so the step can still be read
    if (st.check && st.check(ctx())) { T.doneAt = performance.now(); T.pre = true; }
    const tab = val(st.tab, ctx()); if (tab) G.setTab(tab);
    if (!st.free) G.A.speed = 0;
    lastCoach = ''; draw();
  }
  function hide() { const el = $('coach'); el.classList.add('hide'); el.innerHTML = ''; lastCoach = ''; $('toasts').style.bottom = ''; for (const h of document.querySelectorAll('.hl')) h.classList.remove('hl'); }

  function draw() {
    const el = $('coach');
    // the draft has the stage while it is open; the coach waits behind it
    if (!$('draft').classList.contains('hide')) { if (lastCoach) hide(); return; }
    let html;
    if (T.tip) {
      html = `<div class="cstep">Tip</div><h2>${T.tip.title}</h2>${T.tip.body}<div class="cbtns"><span></span><button class="btn small go" data-tq="gotit">Got it</button></div>`;
    } else {
      if (T.finished || T.i < 0) { hide(); return; }
      const st = T.list[T.i], c = ctx();
      if (st.hideIf && st.hideIf(c)) { if (lastCoach) hide(); return; }
      const task = st.task ? st.task(c) : null, done = T.doneAt > 0;
      html = `<div class="cstep">Tutorial · ${T.i + 1} of ${T.list.length}</div><h2>${st.title}</h2>${st.body(c)}
        ${task ? `<div class="task${done ? ' done' : ''}"><span>${done ? '✓' : '→'}</span><span>${task}</span></div>` : ''}
        <div class="cbtns"><button class="btn small" data-tq="end">End tutorial</button><span></span>${task && !done ? '<button class="btn small" data-tq="skip">Skip this step</button>' : `<button class="btn small go" data-tq="next">${st.next || 'Next'}</button>`}</div>`;
    }
    if (html !== lastCoach) { lastCoach = html; el.innerHTML = html; el.classList.remove('hide'); }
    place();
  }
  // the coach sits at the foot of the open board on wide screens, and under the top bar on phones
  function place() {
    const el = $('coach'), fa = G.freeArea();
    if (phone()) { el.style.left = '50%'; el.style.top = fa.top + 6 + 'px'; el.style.bottom = ''; $('toasts').style.bottom = ''; return; }
    el.style.left = (fa.left + fa.right) / 2 + 'px'; el.style.top = ''; el.style.bottom = '12px';
    $('toasts').style.bottom = el.offsetHeight + 24 + 'px';
  }
  function highlight() {
    for (const h of document.querySelectorAll('.hl')) h.classList.remove('hl');
    if (!T || T.tip || T.finished || T.i < 0 || !$('draft').classList.contains('hide')) return;
    const st = T.list[T.i]; if (!st.anchor || (st.hideIf && st.hideIf(ctx()))) return;
    const a = document.querySelector(val(st.anchor, ctx()));
    if (a) { a.classList.add('hl'); if (T.shown !== T.i) { T.shown = T.i; a.scrollIntoView({ block: 'nearest' }); } }
  }

  $('coach').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tq]'); if (!b || !T) return;
    const q = b.dataset.tq;
    if (q === 'end') { T.finished = true; T.tip = null; hide(); G.toast('Tutorial ended. The Rules button has everything.'); return; }
    if (q === 'gotit') { T.tip = null; if (T.resume) { G.A.speed = T.resume; T.resume = 0; } lastCoach = ''; draw(); return; }
    if (q === 'skip' || q === 'next') enter(T.i + 1);
  });

  IW.tutorial = {
    start() { G = IW.game; T = { i: -1, list: steps(), tips: new Set(), finished: false, tip: null }; enter(0); },
    stop() { if (T) { T = null; hide(); } },
    active: () => !!T,
    state: () => T && { step: T.i, id: T.i >= 0 && T.list[T.i] ? T.list[T.i].id : null, doneAt: T.doneAt, pre: T.pre, now: performance.now(), finished: T.finished, tip: !!T.tip },
    tick() {
      if (!T) return;
      if (!T.finished && !T.tip && T.i >= 0) {
        const st = T.list[T.i], c = ctx();
        if (st.check && !T.doneAt && st.check(c)) T.doneAt = performance.now();
        if (T.doneAt && !T.pre && performance.now() - T.doneAt > 1300) { enter(T.i + 1); return; }
      }
      draw(); highlight();
    },
    event(e) {
      if (!T || !T.finished || T.tip) return;
      const c = ctx(), me = c.me;
      const key = e.kind === 'call' && e.p != null && e.p !== me && e.w != null ? 'call' : e.kind === 'raidwarn' && e.p === me ? 'raidwarn' : e.kind === 'offer' ? 'offer' : e.kind === 'nest' ? 'nest' : null;
      if (!key || T.tips.has(key)) return;
      T.tips.add(key); T.tip = TIPS[key](c, e);
      if (G.A.speed) { T.resume = G.A.speed; G.A.speed = 0; }
      lastCoach = ''; draw();
    },
  };
})();
