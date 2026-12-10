/* tutorial.js: Hallow's first game. It starts by itself the first time you play (and again from the Rules).
   A coach card teaches one thing at a time, a pulsing ring points at what it means (a person, a village, a card or a
   button) and a moving dot shows where to tap next. While the lessons run the island lives on, but the season clock,
   nature and the computer gods wait (W.hold), so nothing is missed. The last lesson starts the clock. After that it
   stays on and explains a few things the first time they happen: a wish, a rival's wrath, sickness and hunger.
   It only reads the game and uses the same calls the page does (window.HALLOW). */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  let A = null, T = null, lastHTML = '';
  const ME = 0;
  const phone = () => innerWidth <= 760;
  const SIM = () => window.SIM;
  const me = () => A.W.gods[ME];
  const homeV = () => { const W = A.W, v = W.villages[W.gods[ME].shrine.v]; return v && v.alive ? v : null; };
  const val = (x) => (typeof x === 'function' ? x() : x);
  const card = (k) => `#hand .gcard[data-key="${k}"]`, power = (k) => `#powers .gcard[data-key="${k}"]`;
  const has = (k) => me().hand.includes(k);

  // one of your own people in your home village, followed by id so the ring walks with them
  function pickPerson() {
    const W = A.W, v = homeV();
    const ps = W.people.filter((p) => !p.dead && p.god === ME && (!v || p.v === v.id) && !(p.task && p.task.k === 'journey'));
    // someone near the village but off its square, where a tap would pick the village instead
    const d = (p) => (v ? Math.abs(Math.hypot(p.x - v.x, p.z - v.z) - 6) : 0);
    ps.sort((a, b) => d(a) - d(b));
    return ps.length ? ps[0].id : null;
  }
  // the middle of your village's biggest field
  function bestField() {
    const W = A.W, v = homeV(); if (!v) return null;
    let best = null, bn = 0;
    for (const [k, cells] of SIM().farms(W)) { const o = W.vown[k] >= 0 ? W.vown[k] : W.vown[cells[0]]; if (o === v.id && cells.length > bn) { bn = cells.length; best = k; } }
    return best == null ? { x: v.x + 5, z: v.z } : { x: W.CX[best], z: W.CZ[best] };
  }
  const vSpot = () => { const v = homeV(); return v ? { x: v.x, z: v.z, lift: 1.2 } : null; };

  function steps() {
    return [
      { id: 'welcome', title: 'You are a god', point: vSpot,
        body: () => `<p>The little people on this island choose which god to worship. The ones in <b>gold</b> worship you, and this is their village, <b>${esc(homeV() ? homeV().name : 'your home')}</b>.</p><p>At the end of every season, each village pays its gods <b>praise</b>, and happy people pray more. Praise is the only thing you spend, and the god with the most praise after ${SIM().PHASES} seasons wins.</p><p>The season clock waits while I show you round.</p>` },
      { id: 'person', title: 'Your people and their needs', point: () => (T.pid != null ? 'person' : vSpot()), onEnter: () => { T.pid = pickPerson(); },
        body: () => `<p>Every little person has five needs: <b>food</b>, <b>water</b>, <b>a home</b>, to be <b>safe and well</b>, and some <b>wonder</b> (a miracle seen lately, or a temple). The more of them are met, the happier they are and the more they pray.</p>`,
        task: () => 'Tap one of your gold people to see how they are doing.',
        check: () => { const f = A.focus; if (!f || f.person == null) return false; const p = A.W.people.find((x) => x.id === f.person); return !!p && p.god === ME; } },
      { id: 'village', title: 'Your village', point: vSpot,
        body: () => '<p>The card shows how a village is doing: how many of its people have each need met, its food and wood, its houses and fields, and which gods its people worship. The bar under each village\'s name shows the same faiths in colour.</p>',
        task: () => 'Tap the village (its name, banner or houses).',
        check: () => { const f = A.focus, v = homeV(); return !!f && !!v && f.village === v.id; } },
      { id: 'look', title: 'Look around', onEnter: () => { const c = A.S.camera.position; T.cam0 = [c.x, c.y, c.z]; },
        body: () => (phone()
          ? '<p>Drag to turn the view, and pinch to zoom or move. <b>Home</b> brings you back to your village, and <b>Island</b> shows the whole island.</p>'
          : '<p>Drag to turn the view, right-drag to slide it, and scroll to zoom. Or use the keys: <b>W A S D</b> to move, <b>Q</b> and <b>E</b> to turn, <b>R</b> and <b>F</b> to zoom.</p><p><b>Home</b> brings you back to your village, and <b>Island</b> shows the whole island.</p>'),
        task: () => (phone() ? 'Drag or pinch to move the view.' : 'Move the view: try W A S D.'),
        check: () => { const c = A.S.camera.position, o = T.cam0; return Math.hypot(c.x - o[0], c.y - o[1], c.z - o[2]) > 6; } },
      { id: 'bless', title: 'Bless: your first power', anchor: power('bless'), guide: () => [power('bless'), bestField()], block: true,
        onEnter: () => { A.goHome(false); A.setFocus(null); },
        body: () => `<p>Your three <b>powers</b> sit on the left of the tray and cost only praise. <b>Bless</b> makes life flourish where you touch: crops ripen, the sick get well, and your people see a miracle.</p><p>When you pick a power or card, the land dims where you <b>can't</b> act. You can only act near your own believers.</p>`,
        task: () => (phone() ? 'Tap Bless, then tap your fields twice.' : 'Pick Bless, then click your fields.'),
        check: () => (me().uses.bless || 0) > 0,
        after: '<p>The crops are ripe. Your farmers will bring in the harvest.</p>' },
      { id: 'feast', title: 'Play a card', anchor: card('harvest_feast'), guide: () => [card('harvest_feast'), vSpot()], block: true,
        onEnter: () => A.cancel(),
        body: () => `<p>Cards along the bottom are used once. Each shows its price and says what it does. You draw ${SIM().DRAW} more at the start of every season.</p><p><b>Harvest Feast</b> is a village card: the village eats from its stores, everyone is fed, and they dance in the square.</p>`,
        task: () => 'Pick Harvest Feast, then tap your village.',
        check: () => !has('harvest_feast') },
      { id: 'road', title: 'Draw a line', anchor: card('road'), guide: () => [card('road'), vSpot()], block: true,
        body: () => '<p>Some cards are drawn as a line across the land: roads, walls, rifts and rivers.</p><p>People walk twice as fast on a <b>Road</b>, and cross rivers on it. Lay one from your village towards its fields or the next village.</p>',
        task: () => (phone() ? 'Tap Road, then press on your village and drag outwards.' : 'Pick Road, then press on your village and drag outwards.'),
        check: () => !has('road') },
      { id: 'wish', title: 'Wishes', anchor: card('rain'), guide: () => (homeV() && homeV().wish ? [card('rain'), vSpot()] : null), point: () => (homeV() && homeV().wish ? null : vSpot()), block: true,
        onEnter: () => {
          // a dry spell comes, so the village has something to wish for
          const v = homeV(); if (!v) return;
          A.W.effects.push({ kind: 'drought', x: v.x + 4, z: v.z + 3, r: 10, t: 240 }); A.W.ver++; v.wish = null; v.wishT = 0.5; v.ver++;
          A.toast('A dry spell settles over ' + v.name + '.', 'bad', 4500);
        },
        body: () => { const v = homeV(), w = v && v.wish; return `<p>Villages pray for what they lack: rain, a well, healing, new homes, a temple. The wish floats over the village with the praise it pays.</p><p>${w ? `${esc(v.name)} wishes for <b>${esc(w.text.toLowerCase())}</b>. ` : 'A dry spell is coming, and your village will soon wish for rain. '}Whoever makes a wish come true earns its praise, and the village's unhappy people turn to them, even another god's.</p>`; },
        task: () => 'Play Rain over your village to end the drought.',
        check: () => T.granted || !has('rain') },
      { id: 'rivals', title: 'The other gods', anchor: '#score',
        body: () => `<p>Top left are the four gods: you, and ${SIM().GODS.slice(1).map((g) => `<b>${esc(g.name)}</b>`).join(', ')}, played by the computer. They act at the same moment you do.</p><p>Use <b>Curse</b> and <b>Speak</b> on their villages. Curse turns life to ash and makes people sick, and the sick die unless someone blesses them. Speak turns one person into your prophet, who preaches to their neighbours. Unhappy people change gods easily: trouble a rival's village, then be the one who helps.</p><p>Careful: a curse hits everyone in its circle, your own people too.</p>` },
      { id: 'season', title: 'The season clock', anchor: '#done',
        onEnter: () => { A.W.hold = false; },
        body: () => `<p>Now the clock runs. A season lasts ${SIM().PHASE} seconds and everyone acts at once. When it ends, every village pays its gods praise for how happy their believers were.</p><p>Press <b>Done</b> when you have nothing more to do. When every god is done, the season hurries to its end.</p>`,
        task: () => 'Press Done and watch the season end.',
        check: () => A.W.phase > 0 },
      { id: 'payout', title: 'Praise', anchor: '#me',
        body: () => { const p = T.paid; return `<p>${p != null ? `Your villages paid you <b>${p} praise</b> this season.` : 'Your villages paid you their praise.'} You drew ${SIM().DRAW} new cards, and the powers are back to their first price.</p><p>Keep your people fed, watered, housed, safe and full of wonder, and they'll pay more every season.</p>`; } },
      { id: 'done', title: 'That\'s the basics', next: 'Play on', anchor: '#rulesBtn',
        body: () => `<p>${SIM().PHASES} seasons, and the most praise at the end wins. Grant wishes, help your own people, and trouble your rivals'.</p><p>I'll point things out the first time they happen. The <b>Rules</b> button has everything, and can replay this tutorial.</p>` },
    ];
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // the first time each of these happens after the lessons, a short tip
  const TIPS = {
    wish: (v) => ({ title: 'A village is wishing', point: { x: v.x, z: v.z, lift: 1.2 }, body: `<p>${esc(v.name)} wishes for <b>${esc(v.wish ? v.wish.text.toLowerCase() : 'help')}</b>. Grant it before another god does: you earn the praise on its bubble, and its unhappy people turn to you.</p><p>Tap the village to see what it lacks.</p>` }),
    wrath: (v, who) => ({ title: 'A rival strikes', point: { x: v.x, z: v.z, lift: 1.2 }, body: `<p>${esc(who)} has turned on ${esc(v.name)}. Rivals will curse your fields and send plagues to make your people unhappy, then try to win them over.</p><p><b>Bless</b> cures the sick and regrows the land, and cards like Palisade and Healer's Hut protect a village.</p>` }),
    sick: (p) => ({ title: 'Sickness', point: { x: p.x, z: p.z, lift: 0.8 }, body: `<p>${esc(p.name)} is sick, and the sick die after about a minute unless someone helps. <b>Bless</b> cures everyone in its circle.</p>` }),
    hunger: (v) => ({ title: 'Hunger', point: { x: v.x, z: v.z, lift: 1.2 }, body: `<p>${esc(v.name)} has run out of food, and hungry people stop praying. <b>Bless</b> ripens its fields at once, <b>Rain</b> makes crops grow faster, and a Granary or Dock keeps food coming.</p>` }),
  };

  function enter(i) {
    if (!T) return;
    if (i >= T.list.length) { finish(); return; }
    T.i = i; T.doneAt = 0; T.pre = false;
    const st = T.list[i];
    if (st.onEnter) st.onEnter();
    if (st.check && st.check()) { T.doneAt = performance.now(); T.pre = true; }
    lastHTML = ''; draw();
  }
  function finish(skipped) {
    if (!T) return;
    T.finished = true; T.tip = null; T.finishedAt = performance.now();
    if (A.W) A.W.hold = false;
    A.store.set('tut', 1);
    hide();
    if (skipped) A.toast('Tutorial skipped. The Rules button has everything, and can replay it.', '', 4500);
  }
  function hide() {
    const el = $('#coach'); el.classList.add('hide'); el.innerHTML = ''; lastHTML = '';
    if (document.body.classList.contains('coaching')) { document.body.classList.remove('coaching'); if (A) A.layout(); }
    for (const h of document.querySelectorAll('.tut-hl')) h.classList.remove('tut-hl');
    if (T) { T.point = null; T.guide = null; T.anchor = null; }
  }
  const covered = () => !$('#rules').classList.contains('hide') || !$('#endWrap').classList.contains('hide');

  function draw() {
    if (!T) return;
    const el = $('#coach');
    if (covered()) { if (lastHTML) hide(); return; }
    let html;
    if (T.tip) {
      html = `<div class="cstep">Tip</div><h2>${T.tip.title}</h2>${T.tip.body}<div class="cbtns">${T.tip.point ? '<button class="btn small" data-tq="show">Show me</button>' : ''}<span></span><button class="btn small go" data-tq="gotit">Got it</button></div>`;
      T.point = T.tip.point || null; T.guide = null; T.anchor = null;
    } else {
      if (T.finished) { if (lastHTML) hide(); return; }
      const st = T.list[T.i], task = st.task ? st.task() : null, done = T.doneAt > 0;
      html = `<div class="cstep">Tutorial · ${T.i + 1} of ${T.list.length}</div><h2>${st.title}</h2>${st.body()}${done && st.after ? st.after : ''}
        ${task ? `<div class="task${done ? ' done' : ''}"><span>${done ? '✓' : '→'}</span><span>${task}</span></div>` : ''}
        <div class="cbtns"><button class="btn small" data-tq="end">Skip tutorial</button><span></span>${task && !done ? '<button class="btn small" data-tq="skip">Skip this step</button>' : `<button class="btn small go" data-tq="next">${st.next || 'Next'}</button>`}</div>`;
      T.point = val(st.point) || null; T.guide = done ? null : val(st.guide) || null; T.anchor = val(st.anchor) || null;
    }
    if (html !== lastHTML) { lastHTML = html; el.innerHTML = html; el.classList.remove('hide'); if (!document.body.classList.contains('coaching')) { document.body.classList.add('coaching'); A.layout(); } }
    place(); highlight();
  }
  // under the score card on wide screens; just above the buttons over the tray on phones
  function place() {
    const el = $('#coach'), root = document.documentElement.style;
    // on a phone it covers the score card at the top, unless that is what it is talking about
    if (phone()) { const low = T && !T.tip && T.anchor === '#score'; el.style.maxHeight = ''; if (low) { el.style.top = 'auto'; el.style.bottom = innerHeight - $('.corner').getBoundingClientRect().top + 6 + 'px'; } else { el.style.bottom = 'auto'; el.style.top = '6px'; } }
    else { const top = $('#score').getBoundingClientRect().bottom + 10; el.style.bottom = ''; el.style.top = top + 'px'; el.style.maxHeight = Math.max(160, $('#tray').getBoundingClientRect().top - top - 12) + 'px'; }
    root.setProperty('--coachB', el.getBoundingClientRect().bottom + 'px');
  }
  function highlight() {
    for (const h of document.querySelectorAll('.tut-hl')) if (!T.anchor || !h.matches(T.anchor)) h.classList.remove('tut-hl');
    if (!T.anchor || covered()) return;
    const a = document.querySelector(T.anchor);
    if (a && !a.classList.contains('tut-hl')) { a.classList.add('tut-hl'); if (a.closest('#hand, #powers')) a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  // where a target is on screen: a spot on the island {x, z, lift}, the followed person, or an element (a selector)
  function spot(x) {
    if (!x) return null;
    if (x === 'person') {
      const p = A.W.people.find((q) => q.id === T.pid && !q.dead); if (!p) { T.pid = pickPerson(); return null; }
      const s = A.view.project(p.x, A.view.heightAt(p.x, p.z) + 0.7, p.z); return s.on ? s : null;
    }
    if (typeof x === 'object') { const s = A.view.project(x.x, A.view.heightAt(x.x, x.z) + (x.lift || 0.4), x.z); return s.on ? s : null; }
    const el = document.querySelector(x); if (!el) return null;
    const b = el.getBoundingClientRect(); if (!b.width) return null;
    return { x: b.left + b.width / 2, y: b.top + Math.min(40, b.height / 2) };
  }
  // the ring and the guide dot follow the view every frame; the lessons are checked a few times a second
  const ring = document.createElement('div'); ring.id = 'tpoint'; ring.className = 'hide'; ring.setAttribute('aria-hidden', 'true');
  const dot = document.createElement('div'); dot.id = 'tguide'; dot.className = 'hide'; dot.setAttribute('aria-hidden', 'true');
  let lastTick = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!T || !A.W) { ring.classList.add('hide'); dot.classList.add('hide'); return; }
    if (now - lastTick > 200) { lastTick = now; tick(); }
    const busy = (T.finished && !T.tip) || covered() || A.drawing;
    const sel = A.sel;
    // once the card is picked, the guide points at where to use it
    let g = busy || !T.guide ? null : T.guide;
    let pt = busy ? null : spot(T.point);
    if (g && sel && document.querySelector(g[0]) && document.querySelector(g[0]).getAttribute('aria-pressed') === 'true') { pt = spot(g[1]); g = null; }
    if (pt) { ring.classList.remove('hide'); ring.style.left = pt.x + 'px'; ring.style.top = pt.y + 'px'; } else ring.classList.add('hide');
    const ends = g ? [spot(g[0]), spot(g[1])] : null;
    if (ends && ends[0] && ends[1]) {
      const u = (now / 1600) % 1, k = Math.min(1, u / 0.75), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      dot.classList.remove('hide'); dot.style.left = ends[0].x + (ends[1].x - ends[0].x) * e + 'px'; dot.style.top = ends[0].y + (ends[1].y - ends[0].y) * e + 'px';
      dot.style.opacity = String(u < 0.08 ? u / 0.08 : u > 0.85 ? Math.max(0, 1 - (u - 0.85) / 0.15) : 1);
    } else dot.classList.add('hide');
  }
  function tick() {
    if (!T) return;
    if (!T.finished && !T.tip && T.i >= 0) {
      const st = T.list[T.i];
      if (st.check && !T.doneAt && st.check()) T.doneAt = performance.now();
      if (T.doneAt && !T.pre && performance.now() - T.doneAt > (st.after ? 2600 : 1200)) { enter(T.i + 1); return; }
    }
    // after the lessons: sickness and hunger among your own people get a tip the first time
    if (T.finished && !T.tip && A.W && !A.W.over && performance.now() - T.finishedAt > 12000) {
      const W = A.W;
      if (!T.tips.has('sick')) { const p = W.people.find((q) => !q.dead && q.god === ME && q.sick > 0); if (p) tip('sick', p); }
      if (!T.tip && !T.tips.has('hunger')) { const v = W.villages.find((x) => x.alive && SIM().majority(W, x) === ME && x.food < 0.5 && x.pop >= 3); if (v) tip('hunger', v); }
    }
    draw();
  }
  function tip(key, ...a) { T.tips.add(key); T.tip = TIPS[key](...a); lastHTML = ''; draw(); }

  $('#coach').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tq]'); if (!b || !T) return;
    const q = b.dataset.tq;
    if (q === 'end') { finish(true); return; }
    if (q === 'gotit') { T.tip = null; lastHTML = ''; draw(); return; }
    if (q === 'show' && T.tip && T.tip.point) { const t = A.S.controls.target, c = A.S.camera.position, x = T.tip.point.x, z = T.tip.point.z, y = A.view.heightAt(x, z); c.x += x - t.x; c.y += y - t.y; c.z += z - t.z; t.set(x, y, z); A.S.controls.update(); return; }
    if (q === 'skip' || q === 'next') enter(T.i + 1);
  });

  window.HALLOW_TUT = {
    // api: the page's own calls and state (window.HALLOW)
    start(api) {
      A = api; T = { i: -1, list: steps(), tips: new Set(), finished: false, tip: null, pid: null, granted: false, paid: null };
      if (!ring.parentNode) { document.body.appendChild(ring); document.body.appendChild(dot); requestAnimationFrame(frame); }
      enter(0);
    },
    stop() { if (T) { T.finished = true; T.tip = null; hide(); } T = null; },
    active: () => !!T && !T.finished,
    state: () => T && { step: T.i, id: T.list[T.i] ? T.list[T.i].id : null, doneAt: T.doneAt, finished: T.finished, tip: T.tip && T.tip.title },
    // Done waits while a lesson needs this season as it is
    blockDone() { if (!T || T.finished) return ''; return T.i < T.list.findIndex((s) => s.id === 'season') ? 'The clock starts in a moment: finish this step first, or press “Skip tutorial”.' : ''; },
    event(ev) {
      if (!T || !A.W) return;
      const W = A.W;
      if (ev.type === 'granted' && ev.g === ME) T.granted = true;
      if (ev.type === 'payout' && T.paid == null) T.paid = ev.tot[ME];
      if (!T.finished || T.tip || performance.now() - T.finishedAt < 12000) return;
      if (ev.type === 'wish' && !T.tips.has('wish')) { const v = W.villages[ev.v]; if (v && v.wish && SIM().peopleOf(W, v).some((p) => p.god === ME)) tip('wish', v); }
      else if (ev.type === 'cast' && ev.g !== ME && SIM().WRATH[ev.key] && !T.tips.has('wrath')) {
        const v = SIM().villageNear(W, ev.x, ev.z, 12);
        if (v && SIM().peopleOf(W, v).some((p) => p.god === ME)) tip('wrath', v, SIM().GODS[ev.g].name);
      }
    },
  };
})();
