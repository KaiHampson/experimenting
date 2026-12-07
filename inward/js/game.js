/* Inward prototype: game.js
   The match around the orrery: start screen, top bar, your board, the Fleet / Tech / Trade / Worlds / Cards / Events panel,
   the draft, the rules sheet, toasts, the end screen and Echoes. Every action goes through the rules engine (INWARD_SIM),
   the same calls the CPUs use. The guided tutorial lives in tutorial.js and drives this file through IW.game.
   URL options for testing: ?faction=0..3&seed=N&speed=1..64&month=N (fast-forward)&watch=1 (a CPU plays your seat)&start=1&tutorial=1 */
(function () {
  'use strict';
  const IW = window.INWARD, SIM = window.INWARD_SIM;
  const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
  const RN = { ice: 'ice', ore: 'ore', light: 'light', shards: 'relic shards' };
  const r1 = (x) => Math.round(x * 10) / 10, fl = Math.floor;
  const monthName = (t) => `month ${fl(t) + 1}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const res = (r, n, short) => `<span class="res${short ? ' short' : ''}"><i class="${r}"></i>${n}</span>`;
  const costHTML = (p, cost) => `<span class="costs">${SIM.RES.filter((r) => cost[r]).map((r) => res(r, cost[r], p.res[r] < cost[r])).join('')}</span>`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem('inward.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('inward.' + k, JSON.stringify(v)); } catch (e) { /* storage may be off in a sandbox */ } } };

  const PERKS = [
    { id: 'ship', name: 'Start with a third Ship', cost: 3 },
    { id: 'settler', name: 'Start with a Settler', cost: 4 },
    { id: 'card', name: 'Start with a card in hand', cost: 4 },
    { id: 'decay', name: 'Your orbit sinks 15% slower', cost: 6 },
  ];
  // card kinds: a colour band and a small glyph, drawn as SVG paths
  const KIND = {
    fleet: { name: 'Fleet', color: '#ff8a3d', path: 'M3 12 21 4 15.5 12 21 20Z' },
    economy: { name: 'Economy', color: '#59d98e', path: 'M12 2.5 20.5 12 12 21.5 3.5 12Z' },
    defence: { name: 'Defence', color: '#5ec8ff', path: 'M12 2.5 20 5.5V12c0 5-3.6 8.2-8 9.5C7.6 20.2 4 17 4 12V5.5Z' },
    scourge: { name: 'Scourge', color: '#ff3fb4', path: 'M12 2 14 8.5 20.5 6 16.5 11.5 22 15 15.2 15.4 15 22 12 16.4 9 22 8.8 15.4 2 15 7.5 11.5 3.5 6 10 8.5Z' },
    tech: { name: 'Technology', color: '#ffd23e', path: 'M12 2 20.7 7v10L12 22l-8.7-5V7ZM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Z' },
  };
  const glyph = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${KIND[k].path}" fill-rule="evenodd"/></svg>`;
  function cardHTML(id, foot, cls) {
    const c = SIM.CARDS[id], k = KIND[c.kind];
    return `<div class="gcard ${cls || ''}" style="--kc:${k.color}"><div class="band">${glyph(c.kind)}<span>${k.name}</span></div><b>${c.name}</b><p>${c.text}</p>${foot || ''}</div>`;
  }

  IW.boot = function (THREE, libs) {
    const A = { s: null, me: +(qs.get('faction') || 0) % 4, speed: 0, tab: 'fleet', sel: null, launch: {}, commit: {}, ring: { ship: 2 }, cardT: {}, ex: { give: 'ice', amount: 10, get: 'ore' }, deal: { to: 1, give: 'ice', amount: 10, get: 'ore', ask: 8 }, autoPause: !qs.get('watch'), playing: false, seenLog: new WeakSet(), seenOffers: new Set(), badge: {}, ended: false, myStrikes: new Set(), tutorial: false };
    const secPerMonth = 20;
    let lastHTML = '', lastTabs = '', lastTop = '', lastMe = '', lastDraft = '', held = false; // what the UI last drew, and whether a press is under way

    /* ---------- the view starts on a preview system that turns slowly behind the start screen ---------- */
    let seed = +(qs.get('seed') || 0) || 1 + Math.floor(Math.random() * 99999);
    A.s = SIM.create({ seed, humans: [] });
    const view = IW.makeView(THREE, libs, SIM, A.s, { me: A.me, freeArea, showReach: () => A.playing && A.tab === 'worlds' });
    addEventListener('resize', () => { view.resize(); });

    function freeArea() {
      const w = innerWidth, h = innerHeight, top = A.playing ? $('top').getBoundingClientRect().bottom + 4 : 0;
      if (!A.playing) return { w, h, dx: 0, dy: 0 };
      if (w > 700) {
        const left = $('me').getBoundingClientRect().right + 4, right = $('panel').getBoundingClientRect().left - 4;
        return { w: right - left, h: h - top, dx: w / 2 - (left + right) / 2, dy: h / 2 - (top + h) / 2, left, right, top, bottom: h };
      }
      const bot = $('panel').getBoundingClientRect().top - 4;
      return { w, h: Math.max(80, bot - top), dx: 0, dy: h / 2 - (top + bot) / 2, left: 0, right: w, top, bottom: bot };
    }

    /* ---------- start screen ---------- */
    function startScreen() {
      A.playing = false;
      for (const id of ['top', 'me', 'panel']) $(id).classList.add('hide');
      const ech = store.get('echoes', 0), un = store.get('unlocked', []).filter((id) => PERKS.some((k) => k.id === id));
      const o = $('overlay'); o.classList.remove('hide');
      o.innerHTML = `<div class="card" role="dialog" aria-labelledby="t1">
        <h1 id="t1">Inward</h1>
        <p><b>Hold the line.</b> Four homes wake at the Edge of a system the Scourge is eating from the inside. You compete to claim the most worlds, but the Scourge is everyone's problem: if its Hunger fills, or the Lantern Ring around the black hole isn't lit by the end of the third year, everybody loses.</p>
        <div class="tutbox"><button class="btn go" id="tut">Play the tutorial</button><span>New here? It walks you through every rule inside a real match, one step at a time. About 10 minutes.</span></div>
        <h2>Choose your home</h2>
        <div class="factions" role="radiogroup" aria-label="Your home">${SIM.FACTIONS.map((f, i) => `<button class="fac${i === A.me ? ' on' : ''}" role="radio" aria-checked="${i === A.me}" data-fac="${i}"><b><span class="dot" style="background:${f.color}"></span>${f.name}</b><small>${f.blurb}</small></button>`).join('')}</div>
        <h2>The short version</h2>
        <ol class="how">
          <li><b>Ships do any job.</b> At home a Ship mines or guards; away it fights, burns Blight and builds the Ring. You start with 2. Choosing their jobs is the game.</li>
          <li><b>Trade</b> for what your home lacks. A <b>Settler</b> claims a world once your Ships have won it and burned it clean. Deeper worlds score more.</li>
          <li><b>Draft cards</b> every 3 months: five go face up and the lowest score picks first. Each card says exactly what it does.</li>
          <li><b>Nests</b> feed the Hunger and raid homes. Beat them together in <b>joint strikes</b>. Light all 8 segments of the <b>Lantern Ring</b> to win together, then the highest score wins.</li>
        </ol>
        <p><button class="btn small" id="rules1">Read all the rules</button></p>
        <h2>Echoes <small class="muted">(${ech} to spend, kept between matches)</small></h2>
        <div class="perks">${PERKS.map((k) => `<div class="perk"><span>${k.name}</span>${un.includes(k.id) ? '<b class="muted">owned</b>' : `<button class="btn small" data-perk="${k.id}" ${ech < k.cost ? 'disabled' : ''}>Buy for ${k.cost}</button>`}</div>`).join('')}</div>
        <p style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap; align-items:center"><button class="btn go" id="go" style="font-size:16px; padding:6px 18px">Start the match</button><span class="muted">About 12 minutes at normal speed. You can pause any time.</span></p>
      </div>`;
      o.onclick = (e) => {
        const f = e.target.closest('[data-fac]'); if (f) { A.me = +f.dataset.fac; startScreen(); return; }
        const k = e.target.closest('[data-perk]'); if (k) { const P = PERKS.find((x) => x.id === k.dataset.perk), e0 = store.get('echoes', 0); if (e0 >= P.cost) { store.set('echoes', e0 - P.cost); store.set('unlocked', [...store.get('unlocked', []), P.id]); } startScreen(); return; }
        if (e.target.id === 'go') start(false);
        if (e.target.id === 'tut') start(true);
        if (e.target.id === 'rules1') rules(true);
      };
      $('tut').focus();
    }

    function start(tutorial) {
      const perks = {}; if (!tutorial) for (const id of store.get('unlocked', [])) perks[id] = true;
      seed = tutorial ? 7 : +(qs.get('seed') || 0) || 1 + Math.floor(Math.random() * 99999);
      A.s = SIM.create({ seed, humans: qs.get('watch') ? [] : [A.me], perks, tutorial });
      Object.assign(A, { playing: true, ended: false, sel: null, launch: {}, commit: {}, ring: { ship: 2 }, cardT: {}, seenLog: new WeakSet(), seenOffers: new Set(), myStrikes: new Set(), badge: {}, tab: innerWidth <= 700 ? 'you' : 'fleet', tutorial });
      A.deal.to = (A.me + 1) % 4; A.deal.give = A.s.players[A.me].rich; A.deal.get = A.deal.give === 'ore' ? 'light' : 'ore'; A.deal.amount = A.deal.give === 'shards' ? 3 : 10; A.deal.ask = 8;
      A.ex.give = A.deal.give; A.ex.get = A.deal.get; A.ex.amount = A.deal.give === 'shards' ? 3 : 10;
      for (const e of A.s.log) A.seenLog.add(e);
      view.setState(A.s, A.me);
      $('overlay').classList.add('hide'); $('overlay').innerHTML = '';
      for (const id of ['top', 'me', 'panel']) $(id).classList.remove('hide');
      const ff = +(qs.get('month') || 0); if (ff > 0) { SIM.step(A.s, ff); for (const e of A.s.log) A.seenLog.add(e); }
      A.speed = tutorial ? 0 : +(qs.get('speed') || 1);
      renderAll(true); view.resize(); view.frame();
      if (tutorial && IW.tutorial) IW.tutorial.start();
      else toast(`You are ${A.s.players[A.me].name}. Your secret goal: ${SIM.DOCTRINES[A.s.players[A.me].doctrine].text}.`);
    }

    /* ---------- the rules sheet ---------- */
    function rulesHTML() {
      const C = SIM.C, cards = Object.keys(SIM.CARDS);
      return `<div class="card rules" role="dialog" aria-labelledby="tr"><div class="hd"><h1 id="tr">The rules</h1><button class="btn small" data-close="1">Close</button></div>
        <h2>The goal</h2><p>Four factions share a system the Scourge is eating from the black hole outward. You win <b>together</b> by lighting all ${C.segments} segments of the Lantern Ring round the black hole. Then the highest score wins. Everyone loses if the Hunger reaches ${C.hungerMax}, if two homes fall, if any home sinks past ${C.horizonLoss} from the centre, or if month ${C.months} ends with the Ring unfinished.</p>
        <h2>Time</h2><p>A match runs ${C.months} months, about ${secPerMonth} seconds each at normal speed. Pause any time (Space). Everything you do happens at once; months pass only while the clock runs.</p>
        <h2>Resources</h2><p>Ice, ore, light and relic shards. Your home makes a lot of one and a little of the rest; worlds you hold add more. Light is stronger the deeper your orbit.</p>
        <h2>Ships and jobs</h2><p>You start with ${C.startShips} Ships. Every Ship can do any job. At home it <b>mines</b> (more of your home's rich resource and a little of each other) or <b>guards</b> (adds ${SIM.SHIPS.ship.def} to your home's defence; the home itself has ${C.homeGuns}). Away, Ships fight (attack ${SIM.SHIPS.ship.atk} each), burn Blight and carry Ring segments. Moving Ships between jobs is free. Fleets leave from your miners first, so the guard stays put, and Ships come home to the jobs they left. Each Ship costs a little more than the last.</p>
        <p>The <b>Settler</b> is the one special hull: it claims a clean world, and is used up doing it. Each Settler costs ${Math.round((C.settlerGrow - 1) * 100)}% more for every world you hold.</p>
        <h2>Trade</h2><p>The <b>Exchange</b> always trades, with anyone, and keeps a ${Math.round(C.spread * 100)}% cut. A <b>deal</b> with a rival costs less, but they must agree: they want a small profit, and more from whoever leads. Both halves travel by convoy.</p>
        <h2>Technology</h2><p>Bought mostly with relic shards. Each technology you learn makes the next ${Math.round((C.techGrowth - 1) * 100)}% dearer; each rival who already knows one makes it ${Math.round(C.techDiffusion * 100)}% cheaper for you (up to ${Math.round(C.techDiffusionMax * 100)}%). Ring geometry keeps a flat price.</p>
        <h2>Worlds</h2><p>A blighted world has defenders: its Blight's strength. Send Ships in reach (the circle round your home) whose attack beats it; battles swing by about 10%. Winners earn the right to claim the world for 6 months. The rights holder's Ships stay to burn the Blight off (faster with more Ships), then fly home. A Settler with them, or sent later, claims the world once it is clean. A held world pays every month and scores its depth: 1 at the Edge, 2 in the Giants, 3 in the Belt, 4 in the Inner Worlds, 5 in the Furnace. Unchecked Blight grows and spreads, and a world at full Blight becomes a Nest. A held world that reaches ${Math.round(C.claimLoss * 100)}% Blight is lost.</p>
        <h2>Nests, raids and joint strikes</h2><p>Nests are the Scourge's strongholds. Their strength follows the size of everyone's fleets, so one faction rarely beats one alone. Anyone may <b>call a joint strike</b>: every faction in reach can commit Ships in secret until the muster. If the total is under ${Math.round(C.musterMin * 100)}% of the Nest's strength it stands down. If it wins, the biggest contributor gets the right to claim the world, the others earn Favour (a third of its depth each), everyone shares the relic loot, and the Hunger falls by ${C.hungerClear}.</p>
        <p>When a Nest passes close to a home it sends <b>raiders</b>; the Events tab shows them coming. Guards that beat a raid lose a few Ships. A raid that breaks through damages your home, takes a tenth of your stores and destroys a fifth of your miners. A home at 0 integrity falls.</p>
        <h2>The Hunger</h2><p>Every Nest adds ${C.hungerPerNest} Hunger a month. The Hunger makes Blight grow faster, raids stronger and orbits sink faster. Beating a Nest takes ${C.hungerClear} off; each Ring segment takes ${C.hungerSegment} off.</p>
        <h2>The Lantern Ring</h2><p>Learn Ring geometry, then build a segment: pay for it and send a crew of at least ${C.ringCrew} Ships to the Horizon. Live Nests in the Furnace ambush the crew with ${Math.round(C.ambushFrac * 100)}% of their strength; the crew's attack plus defence must beat it, or the segment is wrecked. Each segment you light scores 3, 3, 2, 2, then 1 point, and every lit segment slows every orbit's sinking.</p>
        <h2>Orbit</h2><p>Every home sinks toward the black hole a little each month, faster as the Hunger grows. Burn ice to climb 1 (each burn costs 30% more).</p>
        <h2>Cards and the draft</h2><p>In month 2 and every 3 months after, ${C.draftRow} cards from a shuffled deck of ${cards.reduce((a, id) => a + SIM.CARDS[id].n, 0)} go face up. The lowest score picks first (ties take turns), and the card nobody takes is thrown away. You hold up to ${C.handMax}; a fifth pushes out your oldest. Play a card any time; it does exactly what it says. Lasting effects run 3 months.</p>
        <details><summary>Every card in the deck</summary><div class="deck">${cards.map((id) => cardHTML(id, `<small class="muted">${SIM.CARDS[id].n} in the deck</small>`)).join('')}</div></details>
        <h2>Scoring</h2><p>Worlds you hold (their depth), Ring segments you lit, Favour from helping, and ${C.doctrinePoints} points if you meet your secret goal. Your rivals have secret goals too.</p>
        <p><button class="btn go" data-close="1">Back to the game</button></p></div>`;
    }
    function rules(show) {
      const r = $('rules'); if (!show) { r.classList.add('hide'); r.innerHTML = ''; return; }
      if (A.playing && !A.ended) { A.wasSpeed = A.speed; A.speed = 0; }
      r.innerHTML = rulesHTML(); r.classList.remove('hide'); r.querySelector('[data-close]').focus();
    }
    $('rules').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === $('rules')) { rules(false); if (A.playing && A.wasSpeed) { A.speed = A.wasSpeed; A.wasSpeed = 0; } renderTop(); } });

    /* ---------- top bar ---------- */
    function renderTop() {
      const s = A.s, p = s.players[A.me], H = s.hunger / SIM.C.hungerMax, L = SIM.leader(s);
      const hc = H > 0.75 ? '#d23c5a' : H > 0.5 ? '#ff8a3d' : '#b45cff';
      const r = SIM.rates(s, p);
      const top = `<h1>Inward</h1>
        <div class="clock">Month ${Math.min(SIM.C.months, s.month + 1)} <span class="muted">of ${SIM.C.months}</span><small>Year ${fl(s.month / 12) + 1}${SIM.draftWaiting(s) ? ' · drafting' : A.speed === 0 ? ' · paused' : ''}</small></div>
        <div class="speed" role="group" aria-label="Game speed">${[[0, '❚❚', 'Pause'], [1, '▶', 'Normal speed'], [2, '▶▶', 'Double speed'], [4, '▶▶▶', 'Four times speed']].map(([v, t, l]) => `<button data-speed="${v}" class="${A.speed === v ? 'on' : ''}" aria-label="${l}" aria-pressed="${A.speed === v}" title="${l}">${t}</button>`).join('')}</div>
        <div class="meter hunger"><b><span>Hunger</span><span>${fl(s.hunger)} / ${SIM.C.hungerMax}</span></b><div class="bar" role="meter" aria-label="Hunger" aria-valuenow="${fl(s.hunger)}" aria-valuemax="${SIM.C.hungerMax}"><div style="width:${Math.min(100, H * 100)}%;background:${hc}"></div></div></div>
        <div class="meter ringm"><b><span>Lantern Ring</span><span>${s.segments} / ${SIM.C.segments}</span></b><div class="bar" role="meter" aria-label="Lantern Ring segments" aria-valuenow="${s.segments}" aria-valuemax="${SIM.C.segments}"><div style="width:${(s.segments / SIM.C.segments) * 100}%;background:var(--accent)"></div></div></div>
        <div class="scores" aria-label="Scores">${s.players.map((q) => `<span class="chip${q.id === A.me ? ' me' : ''}" style="border-color:${q.color}" title="${q.name}: ${SIM.score(s, q).total} points${q.id === L ? ', leading' : ''}"><span class="dot" style="background:${q.color}"></span> ${q.name} ${SIM.score(s, q).total}${q.id === L ? ' ★' : ''}</span>`).join('')}</div>
        <button class="btn small rulesb" data-rules="1">Rules</button>
        <div class="strip" style="display:none">${SIM.RES.map((k) => `${res(k, fl(p.res[k]))}<span class="muted" style="font-size:11px">+${r1(r[k])}</span>`).join(' ')}<span class="muted" style="font-size:11px">· ${SIM.guards(p)} guard, ${p.mine} mine</span></div>`;
      if (top !== lastTop && !held) { lastTop = top; $('top').innerHTML = top; }
    }

    /* ---------- your board ---------- */
    function fxList(s, p) {
      const out = [], left = (k) => r1(p.fx[k] - s.t);
      if (SIM.fxOn(s, p, 'seam')) out.push(`Rich Seam: mining ×2, ${left('seam')} months left`);
      if (SIM.fxOn(s, p, 'shield')) out.push(`Shield Wall: guards ×2, ${left('shield')} months left`);
      if (SIM.fxOn(s, p, 'market')) out.push(`Free Market: no Exchange cut, ${left('market')} months left`);
      if (SIM.fxOn(s, p, 'tailwind')) out.push(`Tailwind: fleets ×2 speed, no fuel, ${left('tailwind')} months left`);
      if (p.fx.hymn > 0) out.push(`Battle Hymn: +50% in your next battle`);
      if (p.fx.ringHalf) out.push('Ring Plans: your next segment costs half');
      return out;
    }
    function meHTML() {
      const s = A.s, p = s.players[A.me], r = SIM.rates(s, p), sc = SIM.score(s, p), D = SIM.DOCTRINES[p.doctrine], met = SIM.doctrineMet(s, p);
      const away = SIM.owned(s, p, 'ship') - p.ships.ship, fx = fxList(s, p);
      return `<h2><span class="dot" style="background:${p.color}"></span> ${p.name}</h2>
        <div class="muted" style="font-size:12.5px">${SIM.FACTIONS[A.me].blurb}</div>
        <h3>Stores <span style="float:right">per month</span></h3>
        ${SIM.RES.map((k) => `<div class="rrow">${res(k, RN[k])}<span>${fl(p.res[k])}</span><span>+${r1(r[k])}</span></div>`).join('')}
        <h3>Ships</h3>
        <p><b>${p.mine}</b> mining · <b>${SIM.guards(p)}</b> guarding${away ? ` · <b>${away}</b> away` : ''}${p.ships.settler ? ` · <b>${p.ships.settler}</b> Settler${p.ships.settler > 1 ? 's' : ''}` : ''}</p>
        <p>Defence ${fl(SIM.homeDefence(p, s))} · reach ${SIM.range(p)} · ${plural(p.hand.length, 'card')} in hand</p>
        ${fx.length ? `<div class="fx">${fx.map((t) => `<div>${t}</div>`).join('')}</div>` : ''}
        <h3>Home</h3>
        <p>Integrity ${Math.round(p.integrity)}%${p.fallen ? ' · <b style="color:var(--bad)">fallen</b>' : ''}</p>
        <div class="bar" aria-hidden="true"><div style="width:${p.integrity}%;background:${p.integrity < 50 ? 'var(--bad)' : 'var(--good)'}"></div></div>
        <p class="orbit">Orbit ${r1(SIM.homeR(p))}, sinking ${Math.round(SIM.decayRate(s, p) * 100) / 100} a month. Below ${SIM.C.horizonLoss} it is lost.</p>
        <h3>Score ${sc.total}</h3>
        <p>Worlds ${sc.claims} · Ring ${sc.ring} · Favour ${sc.favour}</p>
        <div class="goal"><b>Secret goal: ${D.name}</b> ${met ? '<span style="color:var(--good)">✓ on track</span>' : '<span class="muted">not yet</span>'}<br>${D.text}. Worth ${SIM.C.doctrinePoints} points at the end.</div>`;
    }
    function renderMe() { if (innerWidth <= 700) return; const h = `<div class="meb">${meHTML()}</div>`; if (h !== lastMe) { lastMe = h; $('me').innerHTML = h; } }

    /* ---------- the panel ---------- */
    const TABS = [['you', 'You'], ['fleet', 'Fleet'], ['tech', 'Tech'], ['trade', 'Trade'], ['worlds', 'Worlds'], ['cards', 'Cards'], ['events', 'Events']];
    function renderTabs() {
      const small = innerWidth <= 700;
      $('tabs').innerHTML = TABS.filter(([k]) => k !== 'you' || small).map(([k, t]) => `<button role="tab" aria-selected="${A.tab === k}" class="${A.tab === k ? 'on' : ''}" data-tab="${k}">${t}${A.badge[k] ? `<span class="badge">${A.badge[k]}</span>` : ''}</button>`).join('');
      if (!small && A.tab === 'you') A.tab = 'fleet';
    }
    function fleetHTML() {
      const s = A.s, p = s.players[A.me], g = SIM.guards(p), C = SIM.C;
      const away = SIM.owned(s, p, 'ship') - p.ships.ship, mm = SIM.mineMult(s, p), D = SIM.homeDefence(p, s);
      const per = SIM.shipDef(p) * (SIM.fxOn(s, p, 'shield') ? 2 : 1), th = SIM.threatWithin(s, p, 3);
      const rich = r1(C.mineRich[p.rich] * mm * (p.rich === 'light' ? SIM.lightFactor(p) * (p.tech.wings != null ? 1.4 : 1) : 1)), minor = r1(C.mineMinor * mm);
      const need = th ? Math.max(0, Math.ceil((th - C.homeGuns) / per)) : 0;
      let h = `<h3>Your Ships</h3><div class="item jobs" data-k="jobs"><div class="hd"><b>${plural(p.ships.ship, 'Ship')} at home</b><span class="muted" style="font-weight:800">${away ? `${away} away` : ''}</span></div>
        <div class="job"><div><b>Mining</b><small>each adds ${res(p.rich, '+' + rich)} and +${minor} of each other a month</small></div><button data-job="-1" data-k="mine-m" aria-label="One fewer Ship mining" ${p.mine > 0 ? '' : 'disabled'}>−</button><output>${p.mine}</output><button data-job="1" data-k="mine-p" aria-label="One more Ship mining" ${g > 0 ? '' : 'disabled'}>+</button></div>
        <div class="job"><div><b>Guarding</b><small>each adds ${r1(per)} defence · home guns ${C.homeGuns} · total ${fl(D)}</small></div><button data-job="1" data-k="guard-m" aria-label="One fewer Ship guarding" ${g > 0 ? '' : 'disabled'}>−</button><output>${g}</output><button data-job="-1" data-k="guard-p" aria-label="One more Ship guarding" ${p.mine > 0 ? '' : 'disabled'}>+</button></div>
        ${th ? `<div class="verdict ${D >= th ? 'good' : 'bad'}">The next raid in 3 months has strength ${th}. Your defence is ${fl(D)}: ${D >= th ? 'enough.' : `put ${Math.min(need, p.ships.ship) - g > 0 ? Math.min(need, p.ships.ship) - g : 'more'} more on guard, or build Ships.`}</div>` : '<p class="muted">No raid on the calendar for the next 3 months.</p>'}
        <div class="ft"><button class="btn small" data-act="guardfit" data-k="guardfit" ${th ? '' : 'disabled'}>Guard just enough</button><button class="btn small" data-act="allmine" data-k="allmine">Everyone mining</button></div>
        <p class="muted">Fleets leave from your miners first, so the guard stays put. Ships come home to the jobs they left.</p></div>`;
      const sc = SIM.shipCost(s, p, 'ship'), ok = SIM.afford(p, sc), tier = SIM.tierOf(p, 'ship'), st = SIM.shipCost(s, p, 'settler'), ok2 = SIM.afford(p, st);
      h += `<h3>Shipyard</h3>
        <div class="item" data-k="build-ship"><div class="hd"><b>Ship ${tier > 1 ? `<span class="tier">tier ${tier}</span>` : ''}</b><span class="muted" style="font-weight:800">${SIM.owned(s, p, 'ship')} owned</span></div>
          <div class="sub">${SIM.SHIPS.ship.role}. Attack ${r1(SIM.shipAtk(p))}, defence ${r1(SIM.shipDef(p))}. Each one costs a little more than the last.</div>
          <div class="ft">${costHTML(p, sc)}<span><button class="btn small${ok ? ' go' : ''}" data-buy="ship" data-to="mine" data-k="buy-mine" ${ok ? '' : 'disabled'}>Build to mine</button> <button class="btn small${ok ? ' go' : ''}" data-buy="ship" data-to="guard" data-k="buy-guard" ${ok ? '' : 'disabled'}>Build to guard</button></span></div></div>
        <div class="item" data-k="build-settler"><div class="hd"><b>Settler</b><span class="muted" style="font-weight:800">${p.ships.settler} at home</span></div>
          <div class="sub">${SIM.SHIPS.settler.role}. It costs ${Math.round((C.settlerGrow - 1) * 100)}% more for every world you hold.</div>
          <div class="ft">${costHTML(p, st)}<button class="btn small${ok2 ? ' go' : ''}" data-buy="settler" data-k="buy-settler" ${ok2 ? '' : 'disabled'}>Build</button></div></div>`;
      const bc = SIM.boostCost(p);
      h += `<h3>Orbit</h3><div class="item" data-k="orbit"><div class="hd"><b>Lift your orbit</b><span class="muted">now ${r1(SIM.homeR(p))}</span></div><div class="sub">Burn ice to climb 1 away from the black hole. Each burn costs 30% more.</div>
        <div class="ft">${costHTML(p, { ice: bc })}<button class="btn small" data-act="boost" data-k="boost" ${p.res.ice >= bc ? '' : 'disabled'}>Burn</button></div></div>`;
      return h;
    }
    function techHTML() {
      const s = A.s, p = s.players[A.me];
      let h = `<h3>Technology</h3><p class="muted">Each technology you learn makes the next one 20% dearer. Each rival who already knows one makes it 20% cheaper for you (up to 60%).</p>`;
      for (const id in SIM.TECH) {
        const d = SIM.TECH[id], own = p.tech[id] != null, req = d.req && p.tech[d.req] == null, c = SIM.techCost(s, p, id), ok = !own && !req && SIM.afford(p, c);
        const rivals = s.players.filter((q) => q !== p && q.tech[id] != null).map((q) => q.name);
        h += `<div class="item${own ? ' owned' : ''}"><div class="hd"><b>${d.name}</b>${own ? `<span class="muted">learned ${monthName(p.tech[id])}</span>` : ''}</div><div class="sub">${d.desc}${rivals.length && !own ? ` · known by ${rivals.join(', ')}` : ''}</div>
          ${own ? '' : `<div class="ft">${req ? `<span class="muted">Needs ${SIM.TECH[d.req].name}</span>` : costHTML(p, c)}<button class="btn small${ok ? ' go' : ''}" data-tech="${id}" data-k="tech-${id}" ${ok ? '' : 'disabled'}>Learn</button></div>`}</div>`;
      }
      return h;
    }
    const resSel = (f, v, k) => `<select data-f="${f}" data-k="${k}" aria-label="${k}">${SIM.RES.map((r) => `<option value="${r}" ${r === v ? 'selected' : ''}>${RN[r]}</option>`).join('')}</select>`;
    function tradeHTML() {
      const s = A.s, p = s.players[A.me], X = A.ex, D = A.deal, free = SIM.fxOn(s, p, 'market');
      const q = SIM.exchangeQuote(s, X.give, X.amount, X.get, p);
      let h = `<h3>The Exchange</h3><p class="muted">Always open, to anyone. ${free ? '<b>Free Market: no cut for you right now.</b>' : 'It keeps a 25% cut.'}</p>
        <div class="form">Give <input type="number" min="1" data-f="ex.amount" data-k="ex-amount" value="${X.amount}" aria-label="Amount to give"> ${resSel('ex.give', X.give, 'ex-give')} for ${resSel('ex.get', X.get, 'ex-get')}</div>
        <div class="form"><span class="verdict">You get ${q > 0 ? res(X.get, q) : 'nothing'}</span><button class="btn small go" data-act="exchange" data-k="exchange" ${q > 0 && p.res[X.give] >= X.amount && X.give !== X.get ? '' : 'disabled'}>Exchange</button></div>
        <h3>Deal with a rival</h3><p class="muted">Cheaper than the Exchange. Both halves travel by convoy and arrive in a month or two. Rivals want a small profit, and more from whoever leads.</p>
        <div class="form">With <select data-f="deal.to" data-k="deal-to" aria-label="Rival">${s.players.filter((x) => x.id !== A.me).map((x) => `<option value="${x.id}" ${x.id === D.to ? 'selected' : ''}>${x.name}${x.fallen ? ' (fallen)' : ''}</option>`).join('')}</select></div>
        <div class="form">Give <input type="number" min="1" data-f="deal.amount" data-k="deal-amount" value="${D.amount}" aria-label="Amount to give"> ${resSel('deal.give', D.give, 'deal-give')}</div>
        <div class="form">For <input type="number" min="1" data-f="deal.ask" data-k="deal-ask" value="${D.ask}" aria-label="Amount to ask for"> ${resSel('deal.get', D.get, 'deal-get')}</div>`;
      const Q = s.players[D.to];
      let v;
      if (D.give === D.get) v = { ok: false, why: 'Pick two different goods.' };
      else if (p.res[D.give] < D.amount) v = { ok: false, why: `You only have ${fl(p.res[D.give])} ${RN[D.give]}.` };
      else if (Q.human) v = { ok: true };
      else v = SIM.judge(s, A.me, D.to, D.give, D.amount, D.get, D.ask);
      h += `<div class="verdict ${v.ok ? 'good' : 'bad'}">${v.ok ? `${Q.name} would take this deal.` : esc(v.why)}${!v.ok && v.fair > 0 ? ` They would give ${v.fair} for it.` : ''}</div>
        <div class="form"><button class="btn small go" data-act="deal" data-k="deal" ${v.ok ? '' : 'disabled'}>Propose</button>${!v.ok && v.fair > 0 ? `<button class="btn small" data-act="deal-fair" data-k="deal-fair" data-fair="${v.fair}">Ask for ${v.fair} instead</button>` : ''}</div>`;
      const inbox = s.offers.filter((o) => o.to === A.me);
      h += `<h3>Offers to you</h3>` + (inbox.length ? inbox.map((o) => `<div class="item"><b>${s.players[o.from].name}</b> offers ${res(o.give, o.amount)} for your ${res(o.get, o.ask)}<div class="sub">Expires in ${r1(Math.max(0, o.until - s.t))} months. The goods are held until you answer.</div>
          <div class="ft"><span></span><span><button class="btn small" data-decline="${o.id}" data-k="no-${o.id}">Decline</button> <button class="btn small go" data-accept="${o.id}" data-k="yes-${o.id}" ${p.res[o.get] >= o.ask ? '' : 'disabled'}>Accept</button></span></div></div>`).join('') : '<p class="muted">None right now.</p>');
      const mine = s.convoys.filter((c) => c.to === A.me);
      if (mine.length) h += `<h3>On the way to you</h3>` + mine.map((c) => `<p>${res(c.res, c.amount)} from ${s.players[c.from].name}, arriving ${monthName(c.t1)}</p>`).join('');
      h += `<h3>What everyone holds</h3><table class="sc"><tr><th></th>${SIM.RES.map((r) => `<th>${res(r, '')}</th>`).join('')}</tr>${s.players.map((x) => `<tr><td><span class="dot" style="background:${x.color}"></span> ${x.name}</td>${SIM.RES.map((r) => `<td>${fl(x.res[r])}</td>`).join('')}</tr>`).join('')}</table>`;
      return h;
    }

    /* ---------- worlds: targets, launches, joint strikes and the Ring ---------- */
    function status(s, w) {
      if (w.nest) return `Nest, strength ${SIM.nestStrength(s, w)}`;
      if (w.owner >= 0) return `held by ${s.players[w.owner].name}`;
      if (w.burning != null) return `${s.players[w.burning].name} is burning it clean (${Math.round(w.blight * 100)}%)`;
      if (w.blight > 0) return `Blight ${Math.round(w.blight * 100)}%${SIM.hostile(s, w) ? `, defenders ${SIM.hostile(s, w)}` : ', beaten'}`;
      return 'clean, ready to claim';
    }
    function reachText(s, p, w) {
      const win = SIM.window(s, p, w.id);
      if (win.inReach) return { short: 'in reach', long: `In reach now (distance ${r1(win.now)}, your reach ${SIM.range(p)})`, ok: true };
      if (win.nextOpen != null) return { short: `in ${Math.max(1, Math.round(win.nextOpen))} mo`, long: `Out of reach now. In reach in about ${plural(Math.max(1, Math.round(win.nextOpen)), 'month')}`, ok: false };
      return { short: '—', long: 'Out of reach for the coming year. Ion engines add reach', ok: false };
    }
    function steppers(group, src, max, keys) {
      return keys.filter((k) => max[k] > 0 || src[k] > 0).map((k) => `<div class="step"><span>${SIM.SHIPS[k].name}s <span class="muted">(${max[k]} at home)</span></span><button data-step="${group}:${k}:-1" data-k="${group}-${k}-m" aria-label="One fewer ${SIM.SHIPS[k].name}">−</button><output>${src[k] || 0}</output><button data-step="${group}:${k}:1" data-k="${group}-${k}-p" aria-label="One more ${SIM.SHIPS[k].name}">+</button></div>`).join('') || '<p class="muted">No ships at home to send.</p>';
    }
    const burnMonths = (s, p, w, crew) => (crew ? (w.blight * (0.6 + 0.2 * w.depth)) / (crew * SIM.C.burnShip * (p.tech.lenses != null ? 1.5 : 1)) : 0);
    function worldCard(s, p, w) {
      const L = A.launch, R = reachText(s, p, w), E = SIM.hostile(s, w), ships = { ship: Math.min(L.ship || 0, p.ships.ship), settler: Math.min(L.settler || 0, p.ships.settler) };
      const att = SIM.attackOf(p, ships) * (p.fx.hymn > 0 ? 1.5 : 1), fuel = SIM.fuelFor(s, p, ships, w.id), y = SIM.YIELD[w.type], ring = SIM.RINGS.find((r) => r.key === w.ring);
      const rights = w.rights && w.rights.p !== A.me && w.rights.until > s.t ? `${s.players[w.rights.p].name} has the right to claim it until ${monthName(w.rights.until)}.` : w.rights && w.rights.p === A.me && w.rights.until > s.t ? `You have the right to claim it until ${monthName(w.rights.until)}.` : '';
      let h = `<div class="item sel" data-k="worldcard"><div class="hd"><b>${w.name}</b><span class="muted">${ring.name} · worth ${w.depth}</span></div>
        <div class="sub">${w.type} world · makes ${Object.entries(y).map(([r, n]) => res(r, r1(n * SIM.C.depthMult(w.depth)))).join(' ')} a month once claimed</div>
        <p><b>${status(s, w)}</b>${rights ? `<br>${rights}` : ''}</p><p>${R.long}.</p>`;
      if (w.owner >= 0) return h + '</div>';
      const call = s.calls.find((c) => c.target === w.id);
      if (w.nest) {
        h += `<p class="muted">A Nest is set against the whole table's fleets: one fleet rarely beats it. Call a joint strike and everyone in reach may commit Ships in secret before the muster.</p>`;
        h += call ? `<p><b>A joint strike is already called: muster ${monthName(call.muster)}.</b></p>` : `<div class="ft"><span></span><button class="btn small go" data-act="call" data-k="call" ${SIM.distTo(s, p, w.id, Math.ceil(s.t + 1.5)) <= SIM.range(p) ? '' : 'disabled'}>Call a joint strike</button></div>`;
      }
      h += `<h3>Send a fleet</h3>${steppers('launch', L, p.ships, SIM.KINDS)}`;
      const ally = s.missions.find((m) => m.owner === A.me && m.target === w.id && !m.joint && (m.phase === 'out' || m.phase === 'burn'));
      if (ally) h += `<p class="muted">Your Ships are ${ally.phase === 'burn' ? 'there now, burning the Blight off' : 'on their way'}. A Settler sent now joins them.</p>`;
      if (E > 0 && ally && !ships.ship && ships.settler) h += `<div class="verdict good">The Settler waits with your Ships and claims ${w.name} once it is clean.</div>`;
      else if (E > 0) h += att >= E * 1.12 ? `<div class="verdict good">Attack ${r1(att)} against ${E}: should win.</div>` : att >= E * 0.9 ? `<div class="verdict">Attack ${r1(att)} against ${E}: a coin toss. Battles swing by ±10%.</div>` : `<div class="verdict bad">Attack ${r1(att)} against ${E}: ${ships.ship ? 'you would be thrown back' : ships.settler ? 'Settlers cannot fight. Add Ships' : 'add Ships with +'}.</div>`;
      const notes = [], crew = (ships.ship || 0) + (ships.settler || 0);
      if (w.blight > 0 && !ally && (w.burning == null || w.burning === A.me)) notes.push(crew ? `${plural(crew, 'ship')} ${crew === 1 ? 'burns' : 'burn'} the Blight off in about ${plural(Math.max(1, Math.round(burnMonths(s, p, w, crew))), 'month')} after ${E > 0 ? 'winning' : 'arriving'}, then come home.` : 'Ships that win stay to burn the Blight off, then come home.');
      notes.push(ships.settler ? 'Your Settler claims it once it is clean.' : 'Bring a Settler to claim it, or send one later.');
      notes.push(`Fuel: ${fuel} ice.`);
      if (ships.ship && p.mine) notes.push(`Ships leave from mining first (${Math.min(ships.ship, p.mine)} of ${p.mine} miners).`);
      h += `<p class="muted">${notes.join(' ')}</p><div class="ft"><button class="btn small" data-act="autopick" data-k="autopick">Pick a force for me</button><button class="btn small go" data-act="launch" data-k="launch" ${R.ok && SIM.count(ships) && p.res.ice >= fuel ? '' : 'disabled'}>Launch</button></div></div>`;
      return h;
    }
    function callHTML(s, p, c) {
      const w = s.worlds[c.target], Cm = A.commit[c.id] || (A.commit[c.id] = {}), mine = c.commits[A.me];
      const others = s.players.filter((q) => q.id !== A.me && c.said[q.id]).map((q) => `${q.name}: “${c.said[q.id]}”`);
      const E = SIM.nestStrength(s, w), inReach = SIM.distTo(s, p, c.target, c.muster) <= SIM.range(p);
      let h = `<div class="item" data-k="call-${c.id}"><div class="hd"><b>${w.name}</b><span class="muted">muster ${monthName(c.muster)}</span></div>
        <div class="sub">Called by ${c.caller === A.me ? 'you' : s.players[c.caller].name} · Nest strength ${E} now · ${inReach ? 'in your reach at the muster' : 'out of your reach at the muster'}</div>`;
      if (c.launched) return h + `<p>Launched. The fleets are on their way.</p></div>`;
      h += `<p class="muted">${others.length ? 'Word from the others: ' + others.join(' · ') : 'Nobody has said anything yet.'} The table only sees the total at the muster. Under 85% of the Nest and it stands down.</p>`;
      if (mine) h += `<p>You committed: ${SIM.describe(mine)} (attack ${r1(SIM.attackOf(p, mine))}). They wait at home and do no other job until the muster.</p><div class="ft"><span></span><button class="btn small" data-withdraw="${c.id}" data-k="wd-${c.id}">Withdraw</button></div>`;
      else if (inReach) h += steppers('commit-' + c.id, Cm, p.ships, SIM.KINDS) + `<div class="ft"><span class="muted">Attack ${r1(SIM.attackOf(p, Cm))}. The biggest contributor wins the claim; helpers earn Favour.</span><button class="btn small go" data-commit="${c.id}" data-k="cm-${c.id}" ${SIM.count(Cm) ? '' : 'disabled'}>Commit</button></div>`;
      return h + '</div>';
    }
    function ringHTML(s, p) {
      if (p.tech.ring == null) return `<h3>The Lantern Ring</h3><p class="muted">${s.segments} of ${SIM.C.segments} segments lit. Learn Ring geometry (Tech) to build segments.</p>`;
      const amb = SIM.ambush(s), n = Math.min(A.ring.ship || 0, p.ships.ship), cost = SIM.segmentCost(s, p);
      const P = n * (SIM.shipAtk(p) + SIM.shipDef(p)) * (p.fx.hymn > 0 ? 1.5 : 1), d = SIM.distTo(s, p, 'horizon'), fuel = SIM.fuelFor(s, p, { ship: n }, 'horizon');
      const ok = n >= SIM.C.ringCrew && SIM.afford(p, cost) && d <= SIM.range(p) && p.res.ice >= fuel + (cost.ice || 0);
      return `<h3>The Lantern Ring</h3><div class="item" data-k="ring"><div class="sub">${s.segments} of ${SIM.C.segments} segments lit. Pay for a segment and send a crew of at least ${SIM.C.ringCrew} Ships to fit it at the Horizon. You score 3, 3, 2, 2, then 1 point for each one you light. Live Furnace Nests ambush the crew with ${amb}: its attack plus defence must beat that.</div>
        <div class="step"><span>Crew <span class="muted">(${p.ships.ship} at home)</span></span><button data-step="ring:ship:-1" data-k="ring-m" aria-label="One fewer in the crew">−</button><output>${n}</output><button data-step="ring:ship:1" data-k="ring-p" aria-label="One more in the crew">+</button></div>
        ${amb ? `<div class="verdict ${P >= amb ? 'good' : 'bad'}">Crew ${r1(P)} against an ambush of ${amb}.</div>` : '<div class="verdict good">No Furnace Nests: no ambush.</div>'}
        <p class="muted">${d <= SIM.range(p) ? `The Horizon is in reach (${r1(d)}).` : `The Horizon is out of reach (${r1(d)} of ${SIM.range(p)}).`} Fuel: ${fuel} ice.</p>
        <div class="ft">${costHTML(p, cost)}<button class="btn small go" data-act="ring" data-k="ringgo" ${ok ? '' : 'disabled'}>Build and send</button></div></div>`;
    }
    function worldsHTML() {
      const s = A.s, p = s.players[A.me];
      let h = '';
      if (A.sel != null) h += worldCard(s, p, s.worlds[A.sel]);
      else h += `<p class="muted">Tap a world on the board or in the list. The coloured circle round your home shows your reach.</p>`;
      h += `<h3>Joint strikes</h3>` + (s.calls.length ? s.calls.map((c) => callHTML(s, p, c)).join('') : '<p class="muted">None called.</p>');
      h += ringHTML(s, p);
      h += `<h3>All worlds</h3><div class="list">`;
      for (const ring of SIM.RINGS.slice().reverse()) {
        h += `<div class="ring-hd">${ring.name} · worth ${ring.depth}</div>`;
        for (const w of s.worlds.filter((x) => x.ring === ring.key)) { const R = reachText(s, p, w); h += `<button class="trow${A.sel === w.id ? ' on' : ''}" data-sel="${w.id}" data-k="sel-${w.id}"><span><b>${w.name}</b><small>${status(s, w)}</small></span><span class="muted" style="font-weight:800">${R.short}</span></button>`; }
      }
      return h + '</div>';
    }

    /* ---------- cards ---------- */
    function cardsHTML() {
      const s = A.s, p = s.players[A.me], nd = SIM.nextDraft(s);
      let h = `<h3>Your hand <span class="muted">(${p.hand.length} of ${SIM.C.handMax})</span></h3>`;
      if (!p.hand.length) h += `<p class="muted">No cards yet. You draft one every 3 months.</p>`;
      h += `<div class="hand">` + p.hand.map((id, i) => {
        const can = SIM.canPlay(s, p, id), need = SIM.CARDS[id].need;
        let sel = '';
        if (can.ok && (need === 'world' || need === 'nest')) {
          const T = SIM.cardTargets(s, p, id); if (!T.includes(A.cardT[i])) A.cardT[i] = T[0];
          sel = `<select data-f="cardT.${i}" data-k="ct-${i}" aria-label="Target for ${SIM.CARDS[id].name}">${T.map((wid) => `<option value="${wid}" ${wid === A.cardT[i] ? 'selected' : ''}>${s.worlds[wid].name} (${status(s, s.worlds[wid])})</option>`).join('')}</select>`;
        }
        return cardHTML(id, `<div class="cf">${sel}${can.ok ? '' : `<small class="muted">Not now: ${esc(can.why)}.</small>`}<button class="btn small go" data-play="${i}" data-k="play-${i}" ${can.ok ? '' : 'disabled'}>Play</button></div>`, 'inhand');
      }).join('') + `</div>`;
      h += `<h3>The draft</h3><p>${nd != null ? `Next draft: <b>${monthName(nd)}</b>.` : 'No more drafts this match.'} ${SIM.C.draftRow} cards go face up and the lowest score picks first; the card nobody takes is thrown away. A fifth card in your hand pushes out your oldest.</p>`;
      h += `<h3>Rivals</h3>` + s.players.filter((q) => q.id !== A.me).map((q) => `<p><span class="dot" style="background:${q.color}"></span> ${q.name}: ${plural(q.hand.length, 'card')} in hand</p>`).join('');
      const plays = s.lastPlays.slice().reverse().slice(0, 8);
      h += `<h3>Played lately</h3>` + (plays.length ? `<div class="log">${plays.map((e) => `<div><time>${fl(e.t) + 1}</time>${s.players[e.p].name}: ${SIM.CARDS[e.card].name}</div>`).join('')}</div>` : '<p class="muted">Nothing yet.</p>');
      h += `<details><summary>Every card in the deck</summary><div class="deck">${Object.keys(SIM.CARDS).map((id) => cardHTML(id, `<small class="muted">${SIM.CARDS[id].n} in the deck</small>`)).join('')}</div></details>`;
      return h;
    }
    function eventsHTML() {
      const s = A.s, p = s.players[A.me], D = SIM.homeDefence(p, s);
      const fc = SIM.forecast(s, p, 6);
      let h = `<h3>Coming up</h3>`;
      h += fc.length ? fc.map((e) => e.kind === 'raid' ? `<p>${e.certain ? '⚠️' : '·'} <b>${monthName(e.t)}</b>: ${e.certain ? 'raiders on their way' : 'a raid is likely'} from ${s.worlds[e.from].name}, strength ${e.strength}. Your defence is ${fl(D)}${D >= e.strength ? ' <span style="color:var(--good)">(enough)</span>' : ' <b style="color:var(--bad)">(not enough: put more Ships on guard)</b>'}.</p>` : e.kind === 'draft' ? `<p>· <b>${monthName(e.t)}</b>: the draft.</p>` : `<p>· <b>${monthName(e.t)}</b>: muster for the joint strike on ${s.worlds[e.target].name}.</p>`).join('') : '<p class="muted">Nothing on the calendar for six months.</p>';
      h += `<label class="check"><input type="checkbox" data-f="autoPause" data-k="autopause" ${A.autoPause ? 'checked' : ''}><span>Pause when a rival calls a joint strike, or raiders are coming that my guard can't hold</span></label>`;
      h += `<h3>Story</h3><div class="log">${s.log.slice(-90).reverse().filter((e) => (e.kind !== 'launch' && e.kind !== 'draft') || e.p === A.me).map((e) => `<div class="k-${e.kind}"><time>${fl(e.t) + 1}</time>${esc(e.text)}</div>`).join('')}</div>`;
      return h;
    }
    function panelHTML() {
      switch (A.tab) {
        case 'you': return `<div class="meb">${meHTML()}</div>`;
        case 'fleet': return fleetHTML();
        case 'tech': return techHTML();
        case 'trade': return tradeHTML();
        case 'worlds': return worldsHTML();
        case 'cards': return cardsHTML();
        default: return eventsHTML();
      }
    }
    // the panel is rebuilt only when its text changes, and never while a finger or mouse button is down on it,
    // so a click always lands on the button it started on
    $('panel').addEventListener('pointerdown', () => { held = true; });
    $('top').addEventListener('pointerdown', () => { held = true; });
    addEventListener('pointerup', () => { held = false; }); addEventListener('pointercancel', () => { held = false; });
    function renderPanel(force) {
      const ae = document.activeElement, inPanel = ae && $('panel').contains(ae);
      if (!force && (held || (inPanel && (ae.tagName === 'SELECT' || ae.tagName === 'INPUT')))) return; // don't yank a control someone is using
      const html = panelHTML(), tabs = JSON.stringify([A.tab, A.badge, innerWidth <= 700]);
      if (tabs !== lastTabs) { lastTabs = tabs; renderTabs(); }
      if (html === lastHTML) return;
      lastHTML = html;
      const key = inPanel && ae.dataset ? ae.dataset.k : null, sheet = $('sheet'), top = sheet.scrollTop;
      const open = [...sheet.querySelectorAll('details')].map((d) => d.open);
      sheet.innerHTML = html;
      sheet.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
      sheet.scrollTop = top;
      if (key) { const el = sheet.querySelector(`[data-k="${key}"]`) || $('tabs').querySelector(`[data-k="${key}"]`); if (el && !el.disabled) el.focus(); }
    }
    function renderAll(force) { renderTop(); renderMe(); renderPanel(force); renderDraft(); }

    /* ---------- the draft: when it is your pick, the row comes up over the board and the clock waits ---------- */
    function renderDraft() {
      const s = A.s, D = s.draft, me = A.me, mine = A.playing && !A.ended && D && SIM.draftWaiting(s) && D.order[D.i] === me;
      const el = $('draft');
      if (!mine) { if (lastDraft) { lastDraft = ''; el.classList.add('hide'); el.innerHTML = ''; } return; }
      const p = s.players[me], before = D.order.slice(0, D.i).map((id) => `${s.players[id].name} took <b>${SIM.CARDS[D.picks[id]].name}</b>`);
      const after = D.order.slice(D.i + 1).map((id) => s.players[id].name);
      const html = `<div class="card draftc" role="dialog" aria-labelledby="td"><h1 id="td">The draft</h1>
        <p class="muted">Five cards go face up every 3 months. The lowest score picks first (ties take turns), and the card nobody takes is thrown away. Each card does exactly what it says.</p>
        <p><b>Your pick.</b> ${before.length ? before.join(' · ') + '. ' : 'You pick first. '}${after.length ? `Still to pick: ${after.join(', ')}.` : 'You pick last.'}</p>
        ${p.hand.length >= SIM.C.handMax ? `<div class="verdict bad">Your hand is full (${SIM.C.handMax}). Taking a card lets go of your oldest: ${SIM.CARDS[p.hand[0]].name}.</div>` : ''}
        <div class="row">${D.row.map((id, i) => `<button class="pick" data-pick="${i}">${cardHTML(id, '<span class="take">Take this card</span>')}</button>`).join('')}</div></div>`;
      if (html !== lastDraft) { lastDraft = html; el.innerHTML = html; el.classList.remove('hide'); const b = el.querySelector('[data-pick]'); if (b) b.focus(); }
    }
    $('draft').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      const s = A.s, id = s.draft && s.draft.row[+b.dataset.pick], r = SIM.draftPick(s, A.me, +b.dataset.pick);
      if (r.ok) { toast(`You take ${SIM.CARDS[id].name}. It's in your hand (Cards tab).`, 'good'); A.badge.cards = (A.badge.cards || 0) + 1; }
      renderAll(true);
    });

    /* ---------- actions ---------- */
    function result(r, okText) { if (r.ok) { if (okText) toast(okText, 'good'); } else toast(r.why ? cap(r.why) + '.' : 'Not possible right now.', 'bad'); renderAll(true); }
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    function autopick() {
      const s = A.s, p = s.players[A.me], w = s.worlds[A.sel], E = SIM.hostile(s, w), per = SIM.shipAtk(p) * (p.fx.hymn > 0 ? 1.5 : 1);
      let n = E > 0 ? Math.ceil((E * 1.2) / per) : 0;
      if (w.blight > 0) n = Math.max(n, Math.min(4, p.ships.ship)); // a few more burn the Blight off faster
      A.launch = { ship: Math.min(p.ships.ship, n), settler: Math.min(1, p.ships.settler) };
    }
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !A.playing || A.ended) return;
      const s = A.s, me = A.me, p = s.players[me], d = b.dataset;
      if (b.id === 'fold') { const f = $('panel').classList.toggle('folded'); b.textContent = f ? 'Show panel ▴' : 'Hide panel ▾'; b.setAttribute('aria-expanded', String(!f)); view.resize(); return; }
      if (d.tab) { setTab(d.tab); return; }
      if (d.buy) return result(SIM.buy(s, me, d.buy, d.to === 'mine' ? 'mine' : 'guard'), d.buy === 'settler' ? 'A Settler is ready at home.' : `A new Ship joins your ${d.to === 'mine' ? 'miners' : 'guard'}.`);
      if (d.job) { SIM.setJobs(s, me, p.mine + +d.job); return renderAll(true); }
      if (d.tech) return result(SIM.buyTech(s, me, d.tech), `You learn ${SIM.TECH[d.tech].name}.`);
      if (d.play != null) { const i = +d.play, id = p.hand[i], r = SIM.playCard(s, me, i, A.cardT[i] != null ? +A.cardT[i] : undefined); A.cardT = {}; return result(r, `You play ${SIM.CARDS[id].name}.`); }
      if (d.sel) { select(+d.sel); return; }
      if (d.step) {
        const [g, k, dd] = d.step.split(':'); const src = g === 'launch' ? A.launch : g === 'ring' ? A.ring : (A.commit[g.slice(7)] = A.commit[g.slice(7)] || {});
        src[k] = Math.max(0, Math.min(p.ships[k], (src[k] || 0) + +dd)); renderPanel(true); return;
      }
      if (d.commit) { const Cm = A.commit[d.commit] || {}; const cl = s.calls.find((x) => x.id === +d.commit); if (cl) A.myStrikes.add(cl.target); const r = SIM.commit(s, me, +d.commit, Cm); A.commit[d.commit] = {}; return result(r, 'Ships committed. They wait at home until the muster.'); }
      if (d.withdraw) { SIM.uncommit(s, me, +d.withdraw); return result({ ok: true }, 'Your ships stand down and go back to their jobs.'); }
      if (d.accept) return result(SIM.answerOffer(s, me, +d.accept, true), 'Deal accepted. The convoys are on their way.');
      if (d.decline) return result(SIM.answerOffer(s, me, +d.decline, false));
      switch (d.act) {
        case 'boost': return result(SIM.boost(s, me), 'Your home climbs away from the dark.');
        case 'guardfit': { const th = SIM.threatWithin(s, p, 3), per = SIM.shipDef(p) * (SIM.fxOn(s, p, 'shield') ? 2 : 1), need = Math.min(p.ships.ship, Math.max(0, Math.ceil((th - SIM.C.homeGuns) / per))); SIM.setJobs(s, me, p.ships.ship - need); return result({ ok: true }, `${plural(need, 'Ship')} on guard; the rest mining.`); }
        case 'allmine': SIM.setJobs(s, me, p.ships.ship); return renderAll(true);
        case 'autopick': autopick(); return renderPanel(true);
        case 'launch': { const r = SIM.launch(s, me, A.sel, A.launch); if (r.ok) A.launch = {}; return result(r, `Fleet away to ${s.worlds[A.sel].name}.`); }
        case 'call': { const r = SIM.callJoint(s, me, A.sel); if (r.ok) A.myStrikes.add(A.sel); return result(r, r.ok ? `Joint strike called on ${s.worlds[A.sel].name}. Commit your own Ships below, then wait for the muster.` : ''); }
        case 'ring': { const r = SIM.ringRun(s, me, A.ring.ship || 0); return result(r, 'The segment is built. Its crew is away to the Horizon.'); }
        case 'exchange': { const X = A.ex, r = SIM.exchange(s, me, X.give, X.amount, X.get); return result(r, r.ok ? `The Exchange gives you ${r.got} ${RN[X.get]}.` : ''); }
        case 'deal': { const D = A.deal, r = SIM.propose(s, me, D.to, D.give, D.amount, D.get, D.ask); return result(r, `${s.players[D.to].name} agrees. The convoys are on their way.`); }
        case 'deal-fair': A.deal.ask = +d.fair; return renderPanel(true);
      }
    });
    $('panel').addEventListener('change', (e) => {
      const f = e.target.dataset.f; if (!f) return;
      if (f === 'autoPause') { A.autoPause = e.target.checked; return; }
      const [o, k] = f.split('.'), v = e.target.tagName === 'SELECT' && k !== 'to' && o !== 'cardT' ? e.target.value : Math.max(0, Math.floor(+e.target.value || 0));
      A[o][k] = v; renderPanel(true);
    });
    $('top').addEventListener('click', (e) => { const b = e.target.closest('[data-speed]'); if (b) { A.speed = +b.dataset.speed; renderTop(); } if (e.target.closest('[data-rules]')) rules(true); });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('rules').classList.contains('hide')) { $('rules').querySelector('[data-close]').click(); return; }
      if (!A.playing || A.ended || e.target.closest('input, select')) return;
      if (e.key === ' ') { e.preventDefault(); A.speed = A.speed ? 0 : 1; renderTop(); }
      if (e.key >= '1' && e.key <= '3') A.speed = [1, 2, 4][+e.key - 1], renderTop();
    });
    function setTab(t) {
      A.tab = t; A.badge[t] = 0;
      if ($('panel').classList.contains('folded')) $('fold').click();
      renderPanel(true); $('sheet').scrollTop = 0;
    }
    function select(id) {
      A.sel = id; A.launch = {}; view.select(id); A.tab = 'worlds';
      if ($('panel').classList.contains('folded')) $('fold').click();
      renderPanel(true); $('sheet').scrollTop = 0;
    }
    // tap the board: a world opens its card; a rival's home opens a deal with them; your own home opens the Fleet tab
    let down = null;
    view.renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    view.renderer.domElement.addEventListener('pointerup', (e) => {
      if (!down || !A.playing || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const hit = view.pick(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.kind === 'world') select(hit.id);
      else if (hit.id !== A.me) { A.deal.to = hit.id; setTab('trade'); }
      else setTab('fleet');
    });

    /* ---------- toasts, flashes and pauses from what happens ---------- */
    function toast(text, kind) {
      const el = document.createElement('div'); el.className = 'card toast' + (kind ? ' ' + kind : ''); el.textContent = text;
      const box = $('toasts'); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
      setTimeout(() => el.remove(), 6500);
    }
    function pause(why) { if (A.autoPause && A.speed) { A.speed = 0; toast(`Paused: ${why}`); renderTop(); } }
    function watchEvents() {
      const s = A.s, me = A.me, p = s.players[me], name = p.name;
      for (let i = Math.max(0, s.log.length - 30); i < s.log.length; i++) {
        const e = s.log[i]; if (A.seenLog.has(e)) continue; A.seenLog.add(e);
        const mine = e.p === me || e.q === me || e.text.includes(name);
        if (IW.tutorial) IW.tutorial.event(e);
        switch (e.kind) {
          case 'battle': view.flash(e.w != null ? { world: e.w } : { home: e.p }, e.won ? '#fff2c4' : '#ff3fb4'); if (mine) toast(e.text, e.won ? 'good' : 'bad'); break;
          case 'raid': view.flash({ home: e.p }, e.won ? '#7ff3ff' : '#ff3fb4', 3.4); if (e.p === me) toast(e.text, e.won ? 'good' : 'bad'); break;
          case 'raidwarn': if (e.p === me) { const m = s.missions.find((x) => x.raid && x.victim === me && x.from === e.w && x.t0 >= s.t - 1); if (m && SIM.homeDefence(p, s) < m.strength) { toast(e.text + ' Your guard is too small.', 'bad'); A.badge.fleet = (A.badge.fleet || 0) + 1; pause('raiders are coming and your guard is too small. Move Ships to guard in the Fleet tab.'); } } break;
          case 'claim': view.flash({ world: e.w }, s.players[e.p].color, 3); if (e.p === me) toast(e.text, 'good'); break;
          case 'burn': view.flash({ world: e.w }, '#ffe27a', 3); if (e.p === me) toast(e.text, 'good'); break;
          case 'call': if (e.p != null && e.p !== me && e.w != null) { toast(e.text, ''); A.badge.worlds = (A.badge.worlds || 0) + 1; pause(`${s.players[e.p].name} calls a joint strike on ${s.worlds[e.w].name}. Commit Ships in the Worlds tab.`); } else if (mine || (e.w != null && A.myStrikes.has(e.w))) toast(e.text); break;
          case 'card': if (e.p !== me && (e.card === 'tribute' || e.card === 'eclipse' || e.card === 'flare' || e.card === 'sappers')) toast(e.text + (e.card === 'tribute' ? ` You give ${p.rich === 'shards' ? 1 : 4} ${RN[p.rich]}.` : '')); if (e.w != null) view.flash({ world: e.w }, e.card === 'flare' ? '#ffe27a' : '#ff3fb4', 3); break;
          case 'nest': toast(e.text + ' The Hunger grows faster.', 'bad'); break;
          case 'ring': toast(e.text, 'good'); break;
          case 'fall': toast(e.text, 'bad'); break;
          case 'lost': if (e.p === me) toast(e.text, 'bad'); break;
          case 'trade': if (mine) toast(e.text); break;
        }
      }
      for (const o of s.offers) if (o.to === me && !A.seenOffers.has(o.id)) { A.seenOffers.add(o.id); A.badge.trade = (A.badge.trade || 0) + 1; toast(`${s.players[o.from].name} offers ${o.amount} ${RN[o.give]} for ${o.ask} of your ${RN[o.get]} (Trade tab).`); if (IW.tutorial) IW.tutorial.event({ kind: 'offer' }); }
    }

    /* ---------- the end ---------- */
    function endScreen() {
      A.ended = true; A.speed = 0;
      if (IW.tutorial) IW.tutorial.stop();
      const s = A.s, o = s.over, me = A.me, mine = o.scores.find((x) => x.id === me);
      const rank = o.scores.slice().sort((a, b) => b.total - a.total).findIndex((x) => x.id === me) + 1;
      const earned = Math.max(1, Math.round(mine.total / 2)) + (o.won ? 3 : 0) + (o.won && o.winner === me ? 2 : 0);
      store.set('echoes', store.get('echoes', 0) + earned);
      const endText = (s.log.filter((e) => e.kind === 'end').pop() || {}).text || '';
      const recap = s.log.filter((e) => ['claim', 'ring', 'fall', 'nest'].includes(e.kind) || (e.kind === 'battle' && e.won)).slice(-8);
      const head = o.won ? (o.winner === me ? 'You hold the most of the system' : `${s.players[o.winner].name} holds the most of the system`) : 'The dark closes';
      const ov = $('overlay'); ov.classList.remove('hide');
      ov.innerHTML = `<div class="card" role="dialog" aria-labelledby="t2"><h1 id="t2">${head}</h1><p>${esc(endText)}</p>
        <table class="sc"><tr><th>Home</th><th>Worlds</th><th>Ring</th><th>Favour</th><th>Secret goal</th><th>Total</th></tr>
        ${o.scores.slice().sort((a, b) => b.total - a.total).map((x) => { const q = s.players[x.id]; return `<tr${x.id === me ? ' style="background:var(--paper2)"' : ''}><td><span class="dot" style="background:${q.color}"></span> ${q.name}${x.id === me ? ' (you)' : ''}</td><td>${x.claims}</td><td>${x.ring}</td><td>${x.favour}</td><td title="${SIM.DOCTRINES[q.doctrine].text}">${x.doctrine ? '✓ ' : ''}${SIM.DOCTRINES[q.doctrine].name}</td><td><b>${x.total}</b></td></tr>`; }).join('')}</table>
        <p>${o.won ? `You placed ${['first', 'second', 'third', 'fourth'][rank - 1]}.` : 'When the Scourge wins, nobody wins, whatever the scores.'} You earn <b>${earned} ${earned === 1 ? 'Echo' : 'Echoes'}</b> for the next match.</p>
        <h2>How it went</h2><div class="log">${recap.map((e) => `<div class="k-${e.kind}"><time>${fl(e.t) + 1}</time>${esc(e.text)}</div>`).join('')}</div>
        <p style="margin-top:12px"><button class="btn go" id="again">Play again</button></p></div>`;
      $('again').onclick = () => { ov.classList.add('hide'); startScreen(); };
      $('again').focus();
    }

    /* ---------- the loop ---------- */
    let last = performance.now(), uiT = 0, month = -1;
    const t0 = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const s = A.s;
      if (!A.playing) SIM.step(s, dt / 6); // the preview system turns behind the start screen
      else if (!A.ended && A.speed > 0 && !s.over) SIM.step(s, (dt * A.speed) / secPerMonth);
      if (A.playing) {
        watchEvents();
        if (s.over && !A.ended) { renderAll(true); endScreen(); }
        uiT += dt;
        if (s.month !== month || uiT > 0.35) { month = s.month; uiT = 0; renderTop(); renderMe(); renderPanel(false); renderDraft(); if (IW.tutorial) IW.tutorial.tick(); }
      }
      view.update((now - t0) / 1000, dt, now);
    }
    view.resize(); view.frame();
    $('loading').remove();
    IW.game = { A, view, SIM, toast, renderAll, setTab, select, freeArea, rules, cardHTML };
    if (qs.get('tutorial')) start(true); else if (qs.get('start')) start(false); else startScreen();
    requestAnimationFrame(loop);
  };
})();
