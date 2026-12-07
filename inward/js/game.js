/* Inward prototype: game.js
   The match around the orrery: start screen, top bar, your board, the Build / Tech / Trade / Worlds / Events panel,
   toasts, the end screen and Echoes. Every action goes through the rules engine (INWARD_SIM), the same calls the CPUs use.
   URL options for testing: ?faction=0..3&seed=N&speed=1..64&month=N (fast-forward)&watch=1 (a CPU plays your seat)&start=1 */
(function () {
  'use strict';
  const IW = window.INWARD, SIM = window.INWARD_SIM;
  const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
  const RN = { ice: 'ice', ore: 'ore', light: 'light', shards: 'relic shards' };
  const r1 = (x) => Math.round(x * 10) / 10, fl = Math.floor;
  const monthName = (t) => `month ${fl(t) + 1}`;
  const res = (r, n, short) => `<span class="res${short ? ' short' : ''}"><i class="${r}"></i>${n}</span>`;
  const costHTML = (p, cost) => `<span class="costs">${SIM.RES.filter((r) => cost[r]).map((r) => res(r, cost[r], p.res[r] < cost[r])).join('')}</span>`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem('inward.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('inward.' + k, JSON.stringify(v)); } catch (e) { /* storage may be off in a sandbox */ } } };

  const PERKS = [
    { id: 'warden', name: 'Start with a Warden', cost: 3 },
    { id: 'skiff', name: 'Start with two extra Skiffs', cost: 4 },
    { id: 'lantern', name: 'Lanterns cost 20% less', cost: 4 },
    { id: 'decay', name: 'Your orbit sinks 15% slower', cost: 6 },
  ];
  const SHIP_ORDER = ['skiff', 'dart', 'warden', 'lantern', 'tender', 'sunbreaker', 'ringwright'];
  const STRIKE = ['dart', 'sunbreaker', 'warden', 'lantern', 'tender'];

  IW.boot = function (THREE, libs) {
    const A = { s: null, me: +(qs.get('faction') || 0) % 4, speed: 0, tab: 'build', sel: null, launch: {}, commit: {}, ring: {}, ex: { give: 'ice', amount: 10, get: 'ore' }, deal: { to: 1, give: 'ice', amount: 10, get: 'ore', ask: 8 }, autoPause: !qs.get('watch'), playing: false, seenLog: new WeakSet(), seenOffers: new Set(), badge: {}, ended: false, myStrikes: new Set() };
    const secPerMonth = 20;
    let lastHTML = '', lastTabs = '', lastTop = '', lastMe = '', held = false; // what the UI last drew, and whether a press is under way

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
        return { w: right - left, h: h - top, dx: w / 2 - (left + right) / 2, dy: h / 2 - (top + h) / 2 };
      }
      const bot = $('panel').getBoundingClientRect().top - 4;
      return { w, h: Math.max(80, bot - top), dx: 0, dy: h / 2 - (top + bot) / 2 };
    }

    /* ---------- start screen ---------- */
    function startScreen() {
      A.playing = false;
      for (const id of ['top', 'me', 'panel']) $(id).classList.add('hide');
      const ech = store.get('echoes', 0), un = store.get('unlocked', []);
      const o = $('overlay'); o.classList.remove('hide');
      o.innerHTML = `<div class="card" role="dialog" aria-labelledby="t1">
        <h1 id="t1">Inward</h1>
        <p><b>Hold the line.</b> Four homes wake at the Edge of a system the Scourge is eating from the inside. You compete to claim the most worlds, but the Scourge is everyone's problem: if its Hunger fills, or the Lantern Ring around the black hole isn't lit by the end of the third year, everybody loses.</p>
        <h2>Choose your home</h2>
        <div class="factions" role="radiogroup" aria-label="Your home">${SIM.FACTIONS.map((f, i) => `<button class="fac${i === A.me ? ' on' : ''}" role="radio" aria-checked="${i === A.me}" data-fac="${i}"><b><span class="dot" style="background:${f.color}"></span>${f.name}</b><small>${f.blurb}</small></button>`).join('')}</div>
        <h2>How to play</h2>
        <ol class="how">
          <li><b>Build</b> Skiffs to mine, Darts to fight and Wardens to guard home. Your home makes a lot of one resource; <b>trade</b> for the rest.</li>
          <li><b>Strike</b> blighted worlds in reach. Bring Lanterns to burn the Blight off and a Tender to claim the world. Deeper worlds score more (1 at the Edge, 5 in the Furnace).</li>
          <li><b>Nests</b> are too strong for one fleet. Call a <b>joint strike</b>: everyone commits ships in secret, the biggest contributor wins the claim, and helpers earn Favour.</li>
          <li>Every Nest feeds the <b>Hunger</b>. Learn Ring geometry, build <b>Ringwrights</b> and light all 8 segments of the <b>Lantern Ring</b> to win together. Then the highest score wins.</li>
          <li>Your orbit sinks toward the black hole every month. Watch the <b>Events</b> tab: raids are on the calendar before they arrive.</li>
        </ol>
        <h2>Echoes <small class="muted">(${ech} to spend, kept between matches)</small></h2>
        <div class="perks">${PERKS.map((k) => `<div class="perk"><span>${k.name}</span>${un.includes(k.id) ? '<b class="muted">owned</b>' : `<button class="btn small" data-perk="${k.id}" ${ech < k.cost ? 'disabled' : ''}>Buy for ${k.cost}</button>`}</div>`).join('')}</div>
        <p style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap; align-items:center"><button class="btn go" id="go" style="font-size:16px; padding:6px 18px">Start the match</button><span class="muted">About 12 minutes at normal speed. You can pause any time.</span></p>
      </div>`;
      o.onclick = (e) => {
        const f = e.target.closest('[data-fac]'); if (f) { A.me = +f.dataset.fac; startScreen(); return; }
        const k = e.target.closest('[data-perk]'); if (k) { const P = PERKS.find((x) => x.id === k.dataset.perk), e0 = store.get('echoes', 0); if (e0 >= P.cost) { store.set('echoes', e0 - P.cost); store.set('unlocked', [...store.get('unlocked', []), P.id]); } startScreen(); return; }
        if (e.target.id === 'go') start();
      };
      $('go').focus();
    }

    function start() {
      const perks = {}; for (const id of store.get('unlocked', [])) perks[id] = true;
      seed = +(qs.get('seed') || 0) || 1 + Math.floor(Math.random() * 99999);
      A.s = SIM.create({ seed, humans: qs.get('watch') ? [] : [A.me], perks });
      if (qs.get('watch')) A.s.players[A.me].perks = perks;
      Object.assign(A, { playing: true, ended: false, sel: null, launch: {}, commit: {}, ring: {}, seenLog: new WeakSet(), seenOffers: new Set(), myStrikes: new Set(), badge: {}, tab: innerWidth <= 700 ? 'you' : 'build' });
      A.deal.to = (A.me + 1) % 4; A.deal.give = A.s.players[A.me].rich === 'shards' ? 'shards' : A.s.players[A.me].rich; A.deal.get = A.deal.give === 'ore' ? 'ice' : 'ore';
      A.ex.give = A.deal.give; A.ex.get = A.deal.get; A.ex.amount = A.deal.give === 'shards' ? 3 : 10;
      for (const e of A.s.log) A.seenLog.add(e);
      view.setState(A.s, A.me);
      $('overlay').classList.add('hide'); $('overlay').innerHTML = '';
      for (const id of ['top', 'me', 'panel']) $(id).classList.remove('hide');
      const ff = +(qs.get('month') || 0); if (ff > 0) { SIM.step(A.s, ff); for (const e of A.s.log) A.seenLog.add(e); }
      A.speed = +(qs.get('speed') || 1);
      renderAll(true); view.resize(); view.frame();
      toast(`You are ${A.s.players[A.me].name}. Your secret goal: ${SIM.DOCTRINES[A.s.players[A.me].doctrine].text}.`);
    }

    /* ---------- top bar ---------- */
    function renderTop() {
      const s = A.s, p = s.players[A.me], H = s.hunger / SIM.C.hungerMax, L = SIM.leader(s);
      const hc = H > 0.75 ? '#d23c5a' : H > 0.5 ? '#ff8a3d' : '#b45cff';
      const r = SIM.rates(s, p);
      const top = `<h1>Inward</h1>
        <div class="clock">Month ${Math.min(SIM.C.months, s.month + 1)} <span class="muted">of ${SIM.C.months}</span><small>Year ${fl(s.month / 12) + 1}${A.speed === 0 ? ' · paused' : ''}</small></div>
        <div class="speed" role="group" aria-label="Game speed">${[[0, '❚❚', 'Pause'], [1, '▶', 'Normal speed'], [2, '▶▶', 'Double speed'], [4, '▶▶▶', 'Four times speed']].map(([v, t, l]) => `<button data-speed="${v}" class="${A.speed === v ? 'on' : ''}" aria-label="${l}" aria-pressed="${A.speed === v}" title="${l}">${t}</button>`).join('')}</div>
        <div class="meter"><b><span>Hunger</span><span>${fl(s.hunger)} / ${SIM.C.hungerMax}</span></b><div class="bar" role="meter" aria-label="Hunger" aria-valuenow="${fl(s.hunger)}" aria-valuemax="${SIM.C.hungerMax}"><div style="width:${Math.min(100, H * 100)}%;background:${hc}"></div></div></div>
        <div class="meter"><b><span>Lantern Ring</span><span>${s.segments} / ${SIM.C.segments}</span></b><div class="bar" role="meter" aria-label="Lantern Ring segments" aria-valuenow="${s.segments}" aria-valuemax="${SIM.C.segments}"><div style="width:${(s.segments / SIM.C.segments) * 100}%;background:var(--accent)"></div></div></div>
        <div class="scores" aria-label="Scores">${s.players.map((q) => `<span class="chip${q.id === A.me ? ' me' : ''}" style="border-color:${q.color}" title="${q.name}: ${SIM.score(s, q).total} points${q.id === L ? ', leading' : ''}"><span class="dot" style="background:${q.color}"></span> ${q.name} ${SIM.score(s, q).total}${q.id === L ? ' ★' : ''}</span>`).join('')}</div>
        <div class="strip" style="display:none">${SIM.RES.map((k) => `${res(k, fl(p.res[k]))}<span class="muted" style="font-size:11px">+${r1(r[k])}</span>`).join(' ')}</div>`;
      if (top !== lastTop && !held) { lastTop = top; $('top').innerHTML = top; }
    }

    /* ---------- your board ---------- */
    function meHTML() {
      const s = A.s, p = s.players[A.me], r = SIM.rates(s, p), sc = SIM.score(s, p), D = SIM.DOCTRINES[p.doctrine], met = SIM.doctrineMet(s, p);
      const decay = (SIM.C.decayBase + SIM.C.decayHunger * s.hunger) * (1 - 0.08 * s.segments) * (p.tech.thrusters ? 0.7 : 1) * (p.perks.decay ? 0.85 : 1);
      return `<h2><span class="dot" style="background:${p.color}"></span> ${p.name}</h2>
        <div class="muted" style="font-size:12.5px">${SIM.FACTIONS[A.me].blurb}</div>
        <h3>Stores <span style="float:right">per month</span></h3>
        ${SIM.RES.map((k) => `<div class="rrow">${res(k, RN[k])}<span>${fl(p.res[k])}</span><span>+${r1(r[k])}</span></div>`).join('')}
        <h3>Home</h3>
        <p>Integrity ${Math.round(p.integrity)}%${p.fallen ? ' · <b style="color:var(--bad)">fallen</b>' : ''}</p>
        <div class="bar" aria-hidden="true"><div style="width:${p.integrity}%;background:${p.integrity < 50 ? 'var(--bad)' : 'var(--good)'}"></div></div>
        <p>Defence ${fl(SIM.homeDefence(p))} · reach ${SIM.range(p)}</p>
        <p>Orbit ${r1(SIM.homeR(p))}, sinking ${Math.round(decay * 100) / 100} a month. Below ${SIM.C.horizonLoss} it is lost.</p>
        <h3>Score ${sc.total}</h3>
        <p>Worlds ${sc.claims} · Ring ${sc.ring} · Favour ${sc.favour}</p>
        <div class="goal"><b>Secret goal: ${D.name}</b> ${met ? '<span style="color:var(--good)">✓ on track</span>' : '<span class="muted">not yet</span>'}<br>${D.text}. Worth ${SIM.C.doctrinePoints} points at the end.</div>`;
    }
    function renderMe() { if (innerWidth <= 700) return; const h = `<div class="meb">${meHTML()}</div>`; if (h !== lastMe) { lastMe = h; $('me').innerHTML = h; } }

    /* ---------- the panel ---------- */
    const TABS = [['you', 'You'], ['build', 'Build'], ['tech', 'Tech'], ['trade', 'Trade'], ['worlds', 'Worlds'], ['events', 'Events']];
    function renderTabs() {
      const small = innerWidth <= 700;
      $('tabs').innerHTML = TABS.filter(([k]) => k !== 'you' || small).map(([k, t]) => `<button role="tab" aria-selected="${A.tab === k}" class="${A.tab === k ? 'on' : ''}" data-tab="${k}">${t}${A.badge[k] ? `<span class="badge">${A.badge[k]}</span>` : ''}</button>`).join('');
      if (!small && A.tab === 'you') A.tab = 'build';
    }
    function buildHTML() {
      const s = A.s, p = s.players[A.me];
      const away = (k) => SIM.owned(s, p, k) - p.ships[k];
      let h = `<h3>Shipyard</h3><p class="muted">Each ship you own makes the next of its kind dearer. Ships out on missions still count.</p>`;
      for (const k of SHIP_ORDER) {
        const d = SIM.SHIPS[k], c = SIM.shipCost(s, p, k), lock = d.needs && !p.tech[d.needs], ok = !lock && SIM.afford(p, c), tier = SIM.tierOf(p, k);
        h += `<div class="item"><div class="hd"><b>${d.name} ${tier > 1 ? `<span class="tier">tier ${tier}</span>` : ''}</b><span class="muted" style="font-weight:800">${p.ships[k]} home${away(k) ? ` · ${away(k)} away` : ''}</span></div>
          <div class="sub">${d.role}${d.atk ? ` · attack ${r1(d.atk * SIM.TIER[tier])}` : ''}${d.def >= 1 ? ` · defence ${r1(d.def * SIM.TIER[tier])}` : ''}</div>
          <div class="ft">${lock ? `<span class="muted">Needs ${SIM.TECH[d.needs].name}</span>` : costHTML(p, c)}<button class="btn small${ok ? ' go' : ''}" data-buy="${k}" data-k="buy-${k}" ${ok ? '' : 'disabled'}>Build</button></div></div>`;
      }
      const bc = SIM.boostCost(p);
      h += `<h3>Orbit</h3><div class="item"><div class="hd"><b>Lift your orbit</b><span class="muted">now ${r1(SIM.homeR(p))}</span></div><div class="sub">Burn ice to climb 1 unit away from the black hole. Each burn costs 30% more.</div>
        <div class="ft">${costHTML(p, { ice: bc })}<button class="btn small" data-act="boost" data-k="boost" ${p.res.ice >= bc ? '' : 'disabled'}>Burn</button></div></div>`;
      return h;
    }
    function techHTML() {
      const s = A.s, p = s.players[A.me];
      let h = `<h3>Technology</h3><p class="muted">Each technology you learn makes the next one 20% dearer. Each rival who already knows one makes it 20% cheaper for you (up to 60%).</p>`;
      for (const id in SIM.TECH) {
        const d = SIM.TECH[id], own = p.tech[id] != null, req = d.req && !p.tech[d.req], c = SIM.techCost(s, p, id), ok = !own && !req && SIM.afford(p, c);
        const rivals = s.players.filter((q) => q !== p && q.tech[id] != null).map((q) => q.name);
        h += `<div class="item${own ? ' owned' : ''}"><div class="hd"><b>${d.name}</b>${own ? `<span class="muted">learned ${monthName(p.tech[id])}</span>` : ''}</div><div class="sub">${d.desc}${rivals.length && !own ? ` · known by ${rivals.join(', ')}` : ''}</div>
          ${own ? '' : `<div class="ft">${req ? `<span class="muted">Needs ${SIM.TECH[d.req].name}</span>` : costHTML(p, c)}<button class="btn small${ok ? ' go' : ''}" data-tech="${id}" data-k="tech-${id}" ${ok ? '' : 'disabled'}>Learn</button></div>`}</div>`;
      }
      return h;
    }
    const resSel = (f, v, k) => `<select data-f="${f}" data-k="${k}" aria-label="${k}">${SIM.RES.map((r) => `<option value="${r}" ${r === v ? 'selected' : ''}>${RN[r]}</option>`).join('')}</select>`;
    function tradeHTML() {
      const s = A.s, p = s.players[A.me], X = A.ex, D = A.deal;
      const q = SIM.exchangeQuote(s, X.give, X.amount, X.get);
      let h = `<h3>The Exchange</h3><p class="muted">Always open, to anyone. It keeps a 25% cut.</p>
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
      if (w.burning != null) return `being burned by ${s.players[w.burning].name}`;
      if (w.blight > 0) return `Blight ${Math.round(w.blight * 100)}%${SIM.hostile(s, w) ? `, defenders ${SIM.hostile(s, w)}` : ''}`;
      return 'clean, ready to claim';
    }
    function reachText(s, p, w) {
      const win = SIM.window(s, p, w.id);
      if (win.inReach) return { short: 'in reach', long: `In reach now (distance ${r1(win.now)}, your reach ${SIM.range(p)})`, ok: true };
      if (win.nextOpen != null) return { short: `in ${Math.max(1, Math.round(win.nextOpen))} mo`, long: `Out of reach now. In reach in about ${Math.max(1, Math.round(win.nextOpen))} month${Math.round(win.nextOpen) > 1 ? 's' : ''}`, ok: false };
      return { short: '—', long: 'Out of reach for the coming year. Ion engines add reach.', ok: false };
    }
    function steppers(group, src, max, keys) {
      return keys.filter((k) => max[k] > 0 || src[k] > 0).map((k) => `<div class="step"><span>${SIM.SHIPS[k].name} <span class="muted">(${max[k]})</span></span><button data-step="${group}:${k}:-1" data-k="${group}-${k}-m" aria-label="One fewer ${SIM.SHIPS[k].name}">−</button><output>${src[k] || 0}</output><button data-step="${group}:${k}:1" data-k="${group}-${k}-p" aria-label="One more ${SIM.SHIPS[k].name}">+</button></div>`).join('') || '<p class="muted">No ships at home to send.</p>';
    }
    function worldCard(s, p, w) {
      const L = A.launch, R = reachText(s, p, w), E = SIM.hostile(s, w), ships = {};
      for (const k of STRIKE) ships[k] = Math.min(L[k] || 0, p.ships[k]);
      const att = SIM.attackOf(p, ships, w.nest), fuel = SIM.fuelFor(s, p, ships, w.id), y = SIM.YIELD[w.type], ring = SIM.RINGS.find((r) => r.key === w.ring);
      const rights = w.rights && w.rights.p !== A.me && w.rights.until > s.t ? `${s.players[w.rights.p].name} has the right to claim it until ${monthName(w.rights.until)}.` : w.rights && w.rights.p === A.me && w.rights.until > s.t ? `You have the right to claim it until ${monthName(w.rights.until)}.` : '';
      let h = `<div class="item sel"><div class="hd"><b>${w.name}</b><span class="muted">${ring.name} · worth ${w.depth}</span></div>
        <div class="sub">${w.type} world · makes ${Object.entries(y).map(([r, n]) => res(r, r1(n * SIM.C.depthMult(w.depth)))).join(' ')} a month once claimed</div>
        <p><b>${status(s, w)}</b>${rights ? `<br>${rights}` : ''}</p><p>${R.long}.</p>`;
      if (w.owner >= 0) return h + '</div>';
      const call = s.calls.find((c) => c.target === w.id);
      if (w.nest) {
        h += `<p class="muted">A Nest is set against the whole table's fleets: one fleet rarely beats it. Call a joint strike and everyone in reach may commit ships in secret before the muster.</p>`;
        h += call ? `<p><b>A joint strike is already called: muster ${monthName(call.muster)}.</b></p>` : `<div class="ft"><span></span><button class="btn small go" data-act="call" data-k="call" ${SIM.distTo(s, p, w.id, Math.ceil(s.t + 1.5)) <= SIM.range(p) ? '' : 'disabled'}>Call a joint strike</button></div>`;
      }
      const burnMonths = w.blight > 0 && ships.lantern ? (w.blight * (0.6 + 0.2 * w.depth)) / (ships.lantern * SIM.C.burn * SIM.TIER[SIM.tierOf(p, 'lantern')]) : 0;
      h += `<h3>Send a fleet</h3>${steppers('launch', L, p.ships, STRIKE)}`;
      let verdict = '';
      if (E > 0) verdict = att >= E * 1.12 ? `<div class="verdict good">Attack ${r1(att)} against ${E}: should win.</div>` : att >= E * 0.9 ? `<div class="verdict">Attack ${r1(att)} against ${E}: a coin toss. Battles swing by ±10%.</div>` : `<div class="verdict bad">Attack ${r1(att)} against ${E}: you would be thrown back.</div>`;
      h += verdict;
      const notes = [];
      if (w.blight > 0) notes.push(ships.lantern ? `${ships.lantern} Lantern${ships.lantern > 1 ? 's' : ''} burn it clean in about ${r1(burnMonths)} months.` : 'Bring Lanterns to burn the Blight off, or it grows back.');
      notes.push(ships.tender ? 'Your Tender builds the outpost that claims it.' : 'Bring a Tender to claim it.');
      notes.push(`Fuel: ${fuel} ice.`);
      h += `<p class="muted">${notes.join(' ')}</p><div class="ft"><button class="btn small" data-act="autopick" data-k="autopick">Pick a force for me</button><button class="btn small go" data-act="launch" data-k="launch" ${R.ok && SIM.count(ships) && p.res.ice >= fuel ? '' : 'disabled'}>Launch</button></div></div>`;
      return h;
    }
    function callHTML(s, p, c) {
      const w = s.worlds[c.target], C = A.commit[c.id] || (A.commit[c.id] = {}), mine = c.commits[A.me];
      const others = s.players.filter((q) => q.id !== A.me && c.said[q.id]).map((q) => `${q.name}: “${c.said[q.id]}”`);
      const max = {}; for (const k of STRIKE) max[k] = p.ships[k];
      const E = SIM.nestStrength(s, w), inReach = SIM.distTo(s, p, c.target, c.muster) <= SIM.range(p);
      let h = `<div class="item"><div class="hd"><b>${w.name}</b><span class="muted">muster ${monthName(c.muster)}</span></div>
        <div class="sub">Called by ${c.caller === A.me ? 'you' : s.players[c.caller].name} · Nest strength ${E} now · ${inReach ? 'in your reach at the muster' : 'out of your reach at the muster'}</div>`;
      if (c.launched) return h + `<p>Launched. The fleets are on their way.</p></div>`;
      h += `<p class="muted">${others.length ? 'Word from the others: ' + others.join(' · ') : 'Nobody has said anything yet.'} The table only sees the total at the muster. Under 85% of the Nest and it stands down.</p>`;
      if (mine) h += `<p>You committed: ${SIM.describe(mine)} (attack ${r1(SIM.attackOf(p, mine, true))}).</p><div class="ft"><span></span><button class="btn small" data-withdraw="${c.id}" data-k="wd-${c.id}">Withdraw</button></div>`;
      else if (inReach) h += steppers('commit-' + c.id, C, max, STRIKE) + `<div class="ft"><span class="muted">Attack ${r1(SIM.attackOf(p, C, true))}. The biggest contributor wins the claim; helpers earn Favour.</span><button class="btn small go" data-commit="${c.id}" data-k="cm-${c.id}" ${SIM.count(C) ? '' : 'disabled'}>Commit</button></div>`;
      return h + '</div>';
    }
    function ringHTML(s, p) {
      if (!p.tech.ring) return `<h3>The Lantern Ring</h3><p class="muted">${s.segments} of ${SIM.C.segments} segments lit. Learn Ring geometry (Tech) to build Ringwrights.</p>`;
      const amb = Math.round(s.worlds.filter((w) => w.ring === 'furnace' && w.nest).reduce((x, w) => x + 0.25 * SIM.nestStrength(s, w), 0));
      const R = A.ring, max = { ringwright: p.ships.ringwright, dart: p.ships.dart, warden: p.ships.warden, sunbreaker: p.ships.sunbreaker };
      const ships = {}; for (const k in max) ships[k] = Math.min(R[k] || 0, max[k]);
      const P = SIM.attackOf(p, ships) + SIM.defenceOf(p, ships), d = SIM.distTo(s, p, 'horizon'), fuel = SIM.fuelFor(s, p, ships, 'horizon');
      return `<h3>The Lantern Ring</h3><div class="item"><div class="sub">${s.segments} of ${SIM.C.segments} segments lit · each Ringwright you deliver lights one (3, 3, 2, 2, then 1 point each for you). Live Furnace Nests ambush the convoy with ${amb}: your escort's attack plus defence must match it.</div>
        ${steppers('ring', R, max, ['ringwright', 'dart', 'warden', 'sunbreaker'])}
        ${amb ? `<div class="verdict ${P >= amb ? 'good' : 'bad'}">Escort ${r1(P)} against an ambush of ${amb}.</div>` : ''}
        <p class="muted">${d <= SIM.range(p) ? `The Horizon is in reach (${r1(d)}).` : `The Horizon is out of reach (${r1(d)} of ${SIM.range(p)}).`} Fuel: ${fuel} ice.</p>
        <div class="ft"><span></span><button class="btn small go" data-act="ring" data-k="ring" ${ships.ringwright > 0 && d <= SIM.range(p) && p.res.ice >= fuel ? '' : 'disabled'}>Send to the Horizon</button></div></div>`;
    }
    function worldsHTML() {
      const s = A.s, p = s.players[A.me];
      let h = '';
      if (A.sel != null) h += worldCard(s, p, s.worlds[A.sel]);
      else h += `<p class="muted">Tap a world on the board or in the list. The coloured circle round your home shows your reach.</p>`;
      const open = s.calls;
      h += `<h3>Joint strikes</h3>` + (open.length ? open.map((c) => callHTML(s, p, c)).join('') : '<p class="muted">None called.</p>');
      h += ringHTML(s, p);
      h += `<h3>All worlds</h3><div class="list">`;
      for (const ring of SIM.RINGS.slice().reverse()) {
        h += `<div class="ring-hd">${ring.name} · worth ${ring.depth}</div>`;
        for (const w of s.worlds.filter((x) => x.ring === ring.key)) { const R = reachText(s, p, w); h += `<button class="trow${A.sel === w.id ? ' on' : ''}" data-sel="${w.id}" data-k="sel-${w.id}"><span><b>${w.name}</b><small>${status(s, w)}</small></span><span class="muted" style="font-weight:800">${R.short}</span></button>`; }
      }
      return h + '</div>';
    }
    function eventsHTML() {
      const s = A.s, p = s.players[A.me], D = SIM.homeDefence(p);
      const fc = SIM.forecast(s, p, 6);
      let h = `<h3>Coming up</h3>`;
      h += fc.length ? fc.map((e) => e.kind === 'raid' ? `<p>${e.certain ? '⚠️' : '·'} <b>${monthName(e.t)}</b>: ${e.certain ? 'raiders on their way' : 'a raid is likely'} from ${s.worlds[e.from].name}, strength ${e.strength}. Your defence is ${fl(D)}${D >= e.strength ? ' <span style="color:var(--good)">(enough)</span>' : ' <b style="color:var(--bad)">(not enough: build Wardens)</b>'}.</p>` : `<p>· <b>${monthName(e.t)}</b>: muster for the joint strike on ${s.worlds[e.target].name}.</p>`).join('') : '<p class="muted">Nothing on the calendar for six months.</p>';
      h += `<label class="check"><input type="checkbox" data-f="autoPause" data-k="autopause" ${A.autoPause ? 'checked' : ''}><span>Pause when a rival calls a joint strike, or raiders are coming that my defence can't hold</span></label>`;
      h += `<h3>Story</h3><div class="log">${s.log.slice(-90).reverse().filter((e) => e.kind !== 'launch' || e.p === A.me).map((e) => `<div class="k-${e.kind}"><time>${fl(e.t) + 1}</time>${esc(e.text)}</div>`).join('')}</div>`;
      return h;
    }
    function panelHTML() {
      switch (A.tab) {
        case 'you': return `<div class="meb">${meHTML()}</div>`;
        case 'build': return buildHTML();
        case 'tech': return techHTML();
        case 'trade': return tradeHTML();
        case 'worlds': return worldsHTML();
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
      sheet.innerHTML = html;
      sheet.scrollTop = top;
      if (key) { const el = sheet.querySelector(`[data-k="${key}"]`) || $('tabs').querySelector(`[data-k="${key}"]`); if (el && !el.disabled) el.focus(); }
    }
    function renderAll(force) { renderTop(); renderMe(); renderPanel(force); }

    /* ---------- actions ---------- */
    function result(r, okText) { if (r.ok) { if (okText) toast(okText, 'good'); } else toast(r.why ? cap(r.why) : 'Not possible right now.', 'bad'); renderAll(true); }
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    function autopick() {
      const s = A.s, p = s.players[A.me], w = s.worlds[A.sel], E = SIM.hostile(s, w), L = {};
      let a = 0;
      for (const k of ['sunbreaker', 'dart']) { const per = SIM.SHIPS[k].atk * SIM.TIER[SIM.tierOf(p, k)] * (w.nest && k === 'sunbreaker' ? 1.5 : 1); while (a < E * 1.2 && (L[k] || 0) < p.ships[k]) { L[k] = (L[k] || 0) + 1; a += per; } }
      if (w.blight > 0) L.lantern = Math.min(p.ships.lantern, Math.max(1, Math.ceil((w.blight * (0.6 + 0.2 * w.depth)) / (SIM.C.burn * SIM.TIER[SIM.tierOf(p, 'lantern')] * 3))));
      if (p.ships.tender) L.tender = 1;
      A.launch = L;
    }
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !A.playing || A.ended) return;
      const s = A.s, me = A.me, d = b.dataset;
      if (b.id === 'fold') { const f = $('panel').classList.toggle('folded'); b.textContent = f ? 'Show panel ▴' : 'Hide panel ▾'; b.setAttribute('aria-expanded', String(!f)); view.resize(); return; }
      if (d.tab) { A.tab = d.tab; A.badge[d.tab] = 0; renderPanel(true); $('sheet').scrollTop = 0; return; }
      if (d.buy) return result(SIM.buy(s, me, d.buy));
      if (d.tech) return result(SIM.buyTech(s, me, d.tech), `You learn ${SIM.TECH[d.tech].name}.`);
      if (d.sel) { select(+d.sel); return; }
      if (d.step) { const [g, k, dd] = d.step.split(':'); const src = g === 'launch' ? A.launch : g === 'ring' ? A.ring : (A.commit[g.slice(7)] = A.commit[g.slice(7)] || {}); const max = s.players[me].ships[k]; src[k] = Math.max(0, Math.min(max, (src[k] || 0) + +dd)); renderPanel(true); return; }
      if (d.commit) { const C = A.commit[d.commit] || {}; const cl = s.calls.find((x) => x.id === +d.commit); if (cl) A.myStrikes.add(cl.target); const r = SIM.commit(s, me, +d.commit, C); A.commit[d.commit] = {}; return result(r, 'Ships committed. They wait at home until the muster.'); }
      if (d.withdraw) { SIM.uncommit(s, me, +d.withdraw); return result({ ok: true }, 'Your ships stand down.'); }
      if (d.accept) return result(SIM.answerOffer(s, me, +d.accept, true), 'Deal accepted. The convoys are on their way.');
      if (d.decline) return result(SIM.answerOffer(s, me, +d.decline, false));
      switch (d.act) {
        case 'boost': return result(SIM.boost(s, me), 'Your home climbs away from the dark.');
        case 'autopick': autopick(); return renderPanel(true);
        case 'launch': { const r = SIM.launch(s, me, A.sel, A.launch); if (r.ok) A.launch = {}; return result(r, `Fleet away to ${s.worlds[A.sel].name}.`); }
        case 'call': { const r = SIM.callJoint(s, me, A.sel); if (r.ok) A.myStrikes.add(A.sel); return result(r, r.ok ? `Joint strike called on ${s.worlds[A.sel].name}. Commit your own ships below, then wait for the muster.` : ''); }
        case 'ring': { const r = SIM.launch(s, me, 'horizon', A.ring); if (r.ok) A.ring = {}; return result(r, 'Ringwrights away to the Horizon.'); }
        case 'exchange': { const X = A.ex, r = SIM.exchange(s, me, X.give, X.amount, X.get); return result(r, r.ok ? `The Exchange gives you ${r.got} ${RN[X.get]}.` : ''); }
        case 'deal': { const D = A.deal, r = SIM.propose(s, me, D.to, D.give, D.amount, D.get, D.ask); return result(r, `${s.players[D.to].name} agrees. The convoys are on their way.`); }
        case 'deal-fair': A.deal.ask = +d.fair; return renderPanel(true);
      }
    });
    $('panel').addEventListener('change', (e) => {
      const f = e.target.dataset.f; if (!f) return;
      if (f === 'autoPause') { A.autoPause = e.target.checked; return; }
      const [o, k] = f.split('.'), v = e.target.tagName === 'SELECT' && k !== 'to' ? e.target.value : Math.max(0, Math.floor(+e.target.value || 0));
      A[o][k] = v; renderPanel(true);
    });
    $('top').addEventListener('click', (e) => { const b = e.target.closest('[data-speed]'); if (b) { A.speed = +b.dataset.speed; renderTop(); } });
    addEventListener('keydown', (e) => {
      if (!A.playing || A.ended || e.target.closest('input, select')) return;
      if (e.key === ' ') { e.preventDefault(); A.speed = A.speed ? 0 : 1; renderTop(); }
      if (e.key >= '1' && e.key <= '3') A.speed = [1, 2, 4][+e.key - 1], renderTop();
    });
    function select(id) {
      A.sel = id; A.launch = {}; view.select(id); A.tab = 'worlds';
      if ($('panel').classList.contains('folded')) $('fold').click();
      renderPanel(true);
      const it = $('sheet').querySelector('.item.sel'); if (it) $('sheet').scrollTop = 0;
    }
    // tap the board: a world opens its card; a rival's home opens a deal with them
    let down = null;
    view.renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    view.renderer.domElement.addEventListener('pointerup', (e) => {
      if (!down || !A.playing || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const hit = view.pick(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.kind === 'world') select(hit.id);
      else if (hit.id !== A.me) { A.deal.to = hit.id; A.tab = 'trade'; renderPanel(true); }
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
        switch (e.kind) {
          case 'battle': view.flash(e.w != null ? { world: e.w } : { home: e.p }, e.won ? '#fff2c4' : '#ff3fb4'); if (mine) toast(e.text, e.won ? 'good' : 'bad'); break;
          case 'raid': view.flash({ home: e.p }, e.won ? '#7ff3ff' : '#ff3fb4', 3.4); if (e.p === me) toast(e.text, e.won ? 'good' : 'bad'); break;
          case 'raidwarn': if (e.p === me) { const m = s.missions.find((x) => x.raid && x.victim === me && x.from === e.w && x.t0 >= s.t - 1); if (m && SIM.homeDefence(p) < m.strength) { toast(e.text + ' Your defence is too low.', 'bad'); pause('raiders are coming and your defence is too low. Build Wardens.'); } } break;
          case 'claim': view.flash({ world: e.w }, s.players[e.p].color, 3); if (e.p === me) toast(e.text, 'good'); break;
          case 'burn': view.flash({ world: e.w }, '#ffe27a', 3); if (e.p === me) toast(e.text, 'good'); break;
          case 'call': if (e.p != null && e.p !== me && e.w != null) { toast(e.text, ''); A.badge.worlds = (A.badge.worlds || 0) + 1; pause(`${s.players[e.p].name} calls a joint strike on ${s.worlds[e.w].name}. Commit ships in the Worlds tab.`); } else if (mine || (e.w != null && A.myStrikes.has(e.w))) toast(e.text); break;
          case 'nest': toast(e.text + ' The Hunger grows faster.', 'bad'); break;
          case 'ring': toast(e.text, 'good'); break;
          case 'fall': toast(e.text, 'bad'); break;
          case 'lost': if (e.p === me) toast(e.text, 'bad'); break;
          case 'trade': if (mine) toast(e.text); break;
        }
      }
      for (const o of s.offers) if (o.to === me && !A.seenOffers.has(o.id)) { A.seenOffers.add(o.id); A.badge.trade = (A.badge.trade || 0) + 1; toast(`${s.players[o.from].name} offers ${o.amount} ${RN[o.give]} for ${o.ask} of your ${RN[o.get]} (Trade tab).`); }
    }

    /* ---------- the end ---------- */
    function endScreen() {
      A.ended = true; A.speed = 0;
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
        ${o.scores.slice().sort((a, b) => b.total - a.total).map((x) => { const p = s.players[x.id]; return `<tr${x.id === me ? ' style="background:var(--paper2)"' : ''}><td><span class="dot" style="background:${p.color}"></span> ${p.name}${x.id === me ? ' (you)' : ''}</td><td>${x.claims}</td><td>${x.ring}</td><td>${x.favour}</td><td title="${SIM.DOCTRINES[p.doctrine].text}">${x.doctrine ? '✓ ' : ''}${SIM.DOCTRINES[p.doctrine].name}</td><td><b>${x.total}</b></td></tr>`; }).join('')}</table>
        <p>${o.won ? `You placed ${['first', 'second', 'third', 'fourth'][rank - 1]}.` : 'When the Scourge wins, nobody wins, whatever the scores.'} You earn <b>${earned} Echoes</b> for the next match.</p>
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
        if (s.month !== month || uiT > 0.35) { month = s.month; uiT = 0; renderTop(); renderMe(); renderPanel(false); }
      }
      view.update((now - t0) / 1000, dt, now);
    }
    view.resize(); view.frame();
    $('loading').remove();
    if (qs.get('start')) start(); else startScreen();
    requestAnimationFrame(loop);
    IW.game = { A, view, SIM };
  };
})();
