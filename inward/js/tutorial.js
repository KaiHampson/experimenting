/* Inward prototype: tutorial.js
   Runs by itself the first time you play (and again from the start screen). A coach card introduces one rule at a time,
   a pulsing ring points at the planet or card it means, and a moving dot shows each drag: from a card to a planet, or
   from planet to planet. Most steps have a small task and finish when it is done. After the lessons it stays on and
   explains things the first time they happen: a raid aimed at you, a rival's joint strike, a new Nest.
   It only reads the match and uses the same calls the board does (IW.game). */
(function () {
  'use strict';
  const IW = window.INWARD;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  let G = null, T = null, lastCoach = '';
  const phone = () => innerWidth <= 700;
  const ctx = () => { const s = G.A.s, me = G.A.me; return { s, me, p: s.players[me], S: G.SIM, base: T.base, W: T.W }; };
  const val = (x, c) => (typeof x === 'function' ? x(c) : x);
  const wname = (c) => (c.W ? c.s.worlds[+c.W.slice(1)].name : 'a blighted world');

  // the easiest blighted world in reach of your home: the first strike's target
  function pickTarget(c) {
    const S = c.S, s = c.s, p = c.p, r = S.reachOf(s, p);
    const ws = s.worlds.filter((w) => !w.nest && w.owner < 0 && w.blight > 0 && S.distBetween(s, p.key, w.key) <= r - 0.5 && S.distBetween(s, p.key, w.key, s.t + 1) <= r - 0.5);
    ws.sort((a, b) => S.hostile(s, a) - S.hostile(s, b) || S.distBetween(s, p.key, a.key) - S.distBetween(s, p.key, b.key));
    return ws.length ? ws[0].key : null;
  }
  const nearestNest = (c) => { const ws = c.s.worlds.filter((w) => w.nest).sort((a, b) => c.S.distBetween(c.s, c.p.key, a.key) - c.S.distBetween(c.s, c.p.key, b.key)); return ws.length ? ws[0].key : null; };
  const ordersTo = (c, key, k) => c.p.orders.filter((o) => o.to === key).reduce((a, o) => a + o[k], 0);

  function steps() {
    return [
      { id: 'welcome', title: 'Welcome to Inward', point: (c) => 'key:' + c.p.key,
        body: (c) => `<p>Four homes sit at the Edge of a solar system: yours, <b>${c.p.name}</b>, and three played by the computer. At its heart is a black hole, and the <b>Scourge</b> is spreading out of it.</p><p>You compete to hold the most worlds, but you also win or lose <b>together</b>: build the Lantern Ring round the black hole before the Scourge's Hunger fills.</p><p>There are only two things to do: <b>drag Ships</b> from planet to planet, and <b>drag cards</b> from your hand.</p>` },
      { id: 'home', title: 'Your home and your Ships', point: (c) => 'key:' + c.p.key,
        body: (c) => `<p>This is your home. The chip under its name shows your <b>2 Ships</b>. Every Ship can do anything: where it is decides what it does. On a planet of yours it guards; on a blighted world it fights; at the black hole it builds the Ring.</p><p>Top left is your <b>light</b> (<b>${Math.floor(c.p.light)}</b>), the only currency. Your planets make more every turn.</p>` },
      { id: 'build', title: 'Play a card: build a Ship', anchor: '[data-k="b:build"]', guide: (c) => ['[data-k="b:build"]', 'key:' + c.p.key], blockEnd: true,
        body: (c) => `<p>Your hand is along the bottom. The first three cards are always there. <b>Build a Ship</b> costs ${c.S.shipCost(c.s, c.p)} light; each Ship you own makes the next one cost a little more.</p>`,
        task: () => 'Drag “Build a Ship” onto your home. (Or tap it, then tap your home.)', check: (c) => c.S.ownedShips(c.p) > c.base.ships },
      { id: 'strike', title: 'Send Ships: win a world back', point: (c) => (c.W ? 'key:' + c.W : null), guide: (c) => (c.W ? ['key:' + c.p.key, 'key:' + c.W] : null), blockEnd: true,
        onEnter: (c) => { T.W = pickTarget(c); },
        body: (c) => { if (!c.W) return '<p>Blighted worlds can be won back with Ships. None is in reach right now, so skip this step and try it later.</p>'; const w = c.s.worlds[+c.W.slice(1)]; return `<p><b>${w.name}</b> is blighted: its label says <b>Blight ${c.S.hostile(c.s, w)}</b>. Each Ship attacks with ${c.S.shipAtk(c.p)}. Send more attack than the Blight and you win it back.</p><p>When you drag, a ring shows how far your fleets reach, and the planets you can send to light up.</p>`; },
        task: (c) => (c.W ? `Drag from your home to ${wname(c)}, then press Send.` : null),
        check: (c) => !!c.W && (ordersTo(c, c.W, 'ship') > 0 || c.S.at(c.p, c.W).ship > 0) },
      { id: 'end1', title: 'End the turn', anchor: '#endbtn',
        body: () => '<p>The arrow is your order; tap its number to cancel it. Your rivals plan at the same time and you can\'t see their orders.</p><p>When you press <b>End turn</b>, everyone\'s moves happen at once: fleets fly, battles are fought, and everyone earns light.</p>',
        task: () => 'Press End turn.', check: (c) => c.s.t > c.base.t && !G.A.anim },
      { id: 'settler', title: 'Settlers claim worlds', anchor: '[data-k="b:settle"]', guide: (c) => ['[data-k="b:settle"]', 'key:' + c.p.key], blockEnd: true,
        body: (c) => { const w = c.W && c.s.worlds[+c.W.slice(1)]; const won = w && (w.beaten || w.blight === 0); return `<p>${won ? `You won ${w.name} back! Your Ships stay there and burn the Blight off; more Ships burn faster.` : 'Sometimes a strike is thrown back; send more next time.'}</p><p>To make a world yours you need a <b>Settler</b>. It claims a clean world it reaches, and is used up doing it. A world you hold makes light every turn and scores points.</p>`; },
        task: () => 'Drag “Build a Settler” onto your home.', check: (c) => c.S.ownedSettlers(c.p) > 0 || c.p.st.claimsEver > 0 },
      { id: 'send', title: 'Send the Settler', point: (c) => (c.W ? 'key:' + c.W : null), guide: (c) => (c.W ? ['key:' + c.p.key, 'key:' + c.W] : null), blockEnd: true,
        body: (c) => `<p>Drag from your home to ${wname(c)} again. The popup has a row for Settlers: send 1. If the Blight isn't gone yet, the Settler waits with your Ships and claims the world as soon as it's clean.</p>`,
        task: (c) => `Send the Settler to ${wname(c)}.`, check: (c) => c.p.st.claimsEver > 0 || (c.W && (ordersTo(c, c.W, 'settler') > 0 || c.S.at(c.p, c.W).settler > 0)) || (!c.W && c.p.orders.some((o) => o.settler > 0)) },
      { id: 'claim', title: 'Claim it', anchor: '#endbtn',
        body: () => '<p>End turns until the world is yours. Its label turns your colour.</p><p>Every 2 turns there is a <b>draft</b>: cards go face up and everyone takes one. This first time you pick first.</p>',
        task: () => 'End turns until you hold a world.', check: (c) => c.p.st.claimsEver > 0 && !G.A.anim },
      { id: 'card', title: 'Play your card', anchor: '[data-k="h:0"]',
        guide: (c) => { const id = c.p.hand[0], need = id && c.S.CARDS[id].need, to = need ? c.S.cardTargets(c.s, c.p, id) : null; return id ? ['[data-k="h:0"]', to && to.length ? 'key:' + (to.includes(c.p.key) ? c.p.key : to[0]) : 'board'] : null; },
        skipIf: (c) => !c.p.hand.length && c.p.st.cardsPlayed === 0 && !c.S.draftWaiting(c.s) && c.s.stats.drafts > 0,
        body: () => '<p>Drafted cards wait in your hand (5 at most) until you play them. Each says exactly what it does, and the bottom line says where to drag it: onto one of your planets, a blighted world, a Nest, or anywhere on the board.</p><p>Greyed-out cards say why they can\'t be played yet.</p>',
        task: () => 'Play a card from your hand.', check: (c) => c.p.st.cardsPlayed > c.base.cards },
      { id: 'raids', title: 'Nests and raids', point: (c) => { const k = nearestNest(c); return k ? 'key:' + k : null; },
        body: () => '<p>Worlds with magenta labels are <b>Nests</b>, the Scourge\'s strongholds. Every few turns a Nest sends a <b>raid</b> at a planet near it. You see it a turn ahead: a dashed magenta arrow with its strength.</p><p>To hold, keep Ships on the planet: each defends with 2, plus the planet\'s own guns. Hover or tap a planet to see its defence. A raid that breaks through damages your home or takes your world.</p>' },
      { id: 'rally', title: 'Joint strikes', anchor: '[data-k="b:rally"]', point: (c) => { const k = nearestNest(c); return k ? 'key:' + k : null; },
        body: () => '<p>Nests are too strong for one fleet. Drag <b>Rally</b> onto a Nest to call a joint strike: everyone\'s Ships that gather there over the next 2 turns fight it together. The CPUs join in.</p><p>Beat a Nest and the biggest contributor may claim it, the others earn Favour points, and the Hunger falls.</p>' },
      { id: 'ring', title: 'The Hunger and the Ring', anchor: '#top .ringm', point: () => 'key:hz',
        body: (c) => `<p>Every Nest feeds the <b>Hunger</b> (top bar). If it reaches ${c.S.C.hungerMax}, everyone loses. Beating Nests and lighting the Ring push it back.</p><p><b>Drag Ships onto the black hole</b> to build the Lantern Ring: each Ship does 1 work and is used up. Whoever does the most on a segment lights it, for points. Light all ${c.S.C.segments} by turn ${c.S.C.turns} and everyone survives.</p>` },
      { id: 'score', title: 'Scores and your secret goal', anchor: '#top .scores',
        body: (c) => `<p>Points come from worlds you hold (1 at the Edge up to 5 near the black hole), Ring segments, Favour, and your <b>secret goal</b>: “${c.S.DOCTRINES[c.p.doctrine].text}”, worth ${c.S.C.doctrinePoints} at the end.</p><p>The lowest score picks first in each draft, so falling behind is never hopeless.</p>` },
      { id: 'done', title: 'That\'s every rule', next: 'Play on', anchor: '.rulesb',
        body: () => '<p>The match carries on from here. I\'ll point things out the first time they happen.</p><p>The <b>Rules</b> button up top has everything, including every card in the deck.</p>' },
    ];
  }
  // the first time each of these happens after the lessons, a short tip
  const TIPS = {
    raidwarn: (c, e) => ({ title: 'A raid is coming', point: 'key:' + e.key, body: `<p>${esc(e.text)}</p><p>Follow the magenta arrow. Your defence there is <b>${Math.round(c.S.defenceAt(c.s, c.p, e.key))}</b>. Drag Ships onto that planet before you end the turn, or play Build a Ship on it.</p>` }),
    rally: (c, e) => ({ title: 'A rival calls a joint strike', point: 'key:' + e.key, body: `<p>${esc(e.text)}</p><p>Drag Ships there to join. Everyone who joins fights together; the biggest contributor may claim the world, and the others earn Favour points.</p>` }),
    nest: (c, e) => ({ title: 'A new Nest', point: 'key:' + e.key, body: `<p>${esc(e.text)} Each Nest feeds the Hunger every turn, so the table needs to beat them, usually together.</p>` }),
  };

  function enter(i) {
    const list = T.list;
    if (i >= list.length) { finish(); return; }
    T.i = i; T.doneAt = 0; T.pre = false;
    const s = G.A.s, p = s.players[G.A.me], st = list[i];
    T.base = { ships: G.SIM.ownedShips(p), cards: p.st.cardsPlayed, t: s.t };
    if (st.onEnter) st.onEnter(ctx());
    if (st.skipIf && st.skipIf(ctx())) { enter(i + 1); return; }
    // a task already done when its step opens shows ticked and waits for Next, so the step can still be read
    if (st.check && st.check(ctx())) { T.doneAt = performance.now(); T.pre = true; }
    lastCoach = ''; draw();
  }
  function finish() { if (!T) return; T.finished = true; T.i = T.list.length; G.store.set('tutorialDone', true); hide(); }
  function hide() { const el = $('coach'); el.classList.add('hide'); document.body.classList.remove('coaching'); el.innerHTML = ''; lastCoach = ''; for (const h of document.querySelectorAll('.hl')) h.classList.remove('hl'); T && (T.point = null, T.guide = null); }
  const covered = () => (phone() && !!G.A.send) || !$('draft').classList.contains('hide') || !$('rules').classList.contains('hide') || !$('overlay').classList.contains('hide');

  function draw() {
    const el = $('coach');
    if (covered()) { if (lastCoach) hide(); return; }
    let html, c = ctx();
    if (T.tip) {
      html = `<div class="cstep">Tip</div><h2>${T.tip.title}</h2>${T.tip.body}<div class="cbtns"><span></span><button class="btn small go" data-tq="gotit">Got it</button></div>`;
      T.point = T.tip.point || null; T.guide = null; T.anchor = null;
    } else {
      if (T.finished || T.i < 0) { hide(); return; }
      const st = T.list[T.i], task = st.task ? st.task(c) : null, done = T.doneAt > 0;
      html = `<div class="cstep">Tutorial · ${T.i + 1} of ${T.list.length}</div><h2>${st.title}</h2>${st.body(c)}
        ${task ? `<div class="task${done ? ' done' : ''}"><span>${done ? '✓' : '→'}</span><span>${task}</span></div>` : ''}
        <div class="cbtns"><button class="btn small" data-tq="end">Skip tutorial</button><span></span>${task && !done ? '<button class="btn small" data-tq="skip">Skip this step</button>' : `<button class="btn small go" data-tq="next">${st.next || 'Next'}</button>`}</div>`;
      T.point = val(st.point, c) || null; T.guide = done ? null : val(st.guide, c) || null; T.anchor = val(st.anchor, c) || null;
    }
    if (html !== lastCoach) { lastCoach = html; el.innerHTML = html; el.classList.remove('hide'); document.body.classList.add('coaching'); }
    place();
    highlight();
  }
  // the coach sits under the top bar on wide screens, and just above the hand on phones
  function place() {
    const el = $('coach');
    if (phone()) { el.style.top = 'auto'; el.style.bottom = innerHeight - $('dock').getBoundingClientRect().top + 6 + 'px'; }
    else { el.style.bottom = ''; el.style.top = $('top').getBoundingClientRect().bottom + 10 + 'px'; }
  }
  function highlight() {
    for (const h of document.querySelectorAll('.hl')) if (!T.anchor || !h.matches(T.anchor)) h.classList.remove('hl');
    if (!T.anchor || covered()) return;
    const a = document.querySelector(T.anchor);
    if (a && !a.classList.contains('hl')) { a.classList.add('hl'); if (a.closest('#hand')) a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  // where a pointer target is on screen: a planet ('key:w3'), the open board ('board'), or an element (a selector)
  function spot(x) {
    if (!x) return null;
    if (x === 'board') { const fa = G.freeArea(); return { x: (fa.left + fa.right) / 2 + 60, y: (fa.top + fa.bottom) / 2 + 40 }; }
    if (x.startsWith('key:')) { const r = G.view.screenOf(x.slice(4)); return r.on ? r : null; }
    const el = document.querySelector(x); if (!el) return null;
    const b = el.getBoundingClientRect(); if (!b.width) return null;
    return { x: b.left + b.width / 2, y: b.top + Math.min(40, b.height / 2) };
  }
  // the pulsing ring and the drag guide follow the board every frame
  const dot = document.createElement('div'); dot.id = 'guide'; dot.className = 'hide'; dot.setAttribute('aria-hidden', 'true'); document.body.appendChild(dot);
  function frame(now) {
    requestAnimationFrame(frame);
    const ring = $('pointer');
    const busy = !T || T.finished && !T.tip || covered() || G.A.anim || G.A.send || G.A.drag && G.A.drag.moved || G.A.cdrag;
    const pt = busy ? null : spot(T.point);
    if (pt) { ring.classList.remove('hide'); ring.style.left = pt.x + 'px'; ring.style.top = pt.y + 'px'; } else ring.classList.add('hide');
    const g = busy || !T.guide ? null : [spot(T.guide[0]), spot(T.guide[1])];
    if (g && g[0] && g[1]) {
      const u = ((now / 1600) % 1), k = Math.min(1, u / 0.75), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      dot.classList.remove('hide'); dot.style.left = g[0].x + (g[1].x - g[0].x) * e + 'px'; dot.style.top = g[0].y + (g[1].y - g[0].y) * e + 'px';
      dot.style.opacity = String(u < 0.08 ? u / 0.08 : u > 0.85 ? Math.max(0, 1 - (u - 0.85) / 0.15) : 1);
    } else dot.classList.add('hide');
  }

  $('coach').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tq]'); if (!b || !T) return;
    const q = b.dataset.tq;
    if (q === 'end') { finish(); G.toast('Tutorial skipped. The Rules button has everything, and the start screen can replay it.'); return; }
    if (q === 'gotit') { T.tip = null; lastCoach = ''; draw(); return; }
    if (q === 'skip' || q === 'next') enter(T.i + 1);
  });

  IW.tutorial = {
    start() { G = IW.game; T = { i: -1, list: steps(), tips: new Set(), finished: false, tip: null, W: null }; enter(0); if (!T.raf) { T.raf = 1; requestAnimationFrame(frame); } },
    stop() { if (T) { T.finished = true; T.tip = null; hide(); T = null; } },
    active: () => !!T && !T.finished,
    state: () => T && { step: T.i, id: T.i >= 0 && T.list[T.i] ? T.list[T.i].id : null, doneAt: T.doneAt, pre: T.pre, finished: T.finished, tip: !!T.tip, W: T.W },
    // End turn waits while a lesson needs the board as it is
    blockEnd() { if (!T || T.finished || T.tip || T.i < 0) return ''; const st = T.list[T.i]; return st.blockEnd && !T.doneAt ? 'Do this step first, or press “Skip this step”' : ''; },
    poke() { if (T) this.tick(); },
    tick() {
      if (!T) return;
      if (!T.finished && !T.tip && T.i >= 0) {
        const st = T.list[T.i], c = ctx();
        if (st.check && !T.doneAt && st.check(c)) T.doneAt = performance.now();
        if (T.doneAt && !T.pre && performance.now() - T.doneAt > 1100) { enter(T.i + 1); return; }
      }
      draw();
    },
    event(e) {
      if (!T || !T.finished || T.tip) return;
      const c = ctx(), me = c.me;
      const key = e.kind === 'raidwarn' && e.p === me ? 'raidwarn' : e.kind === 'rally' && e.p != null && e.p !== me ? 'rally' : e.kind === 'nest' ? 'nest' : null;
      if (!key || T.tips.has(key) || !e.key) return;
      T.tips.add(key); T.tip = TIPS[key](c, e);
      lastCoach = ''; draw();
    },
  };
})();
