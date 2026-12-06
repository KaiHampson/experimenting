/* Herdlings Tabletop — the table: setup, the day loop (dawn → secret plans → reveal → step-by-step resolution →
   dusk), the planning panel, pass-and-play curtains between people sharing a device, the story log and the end.
   URL options for testing: ?auto=1&seats=human,easy,hard&mode=versus|coop&omen=tide&seed=7&speed=3 */
(function () {
  'use strict';
  const HT = window.HT;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const SP = HG.SPECIES;
  const spn = (s, n) => SP[s].name + (n === 1 ? '' : 's');
  const TERRAIN = { meadow: 'Meadow', hill: 'High hill', hearth: 'The Hearthstump', nest: 'Nest', water: 'Pond', island: 'Islet', pen: 'Hedge pen', hollow: 'Rocky hollow', rock: 'Rocks', woods: 'Woods', bramble: 'Bramble wall' };
  const LOOTICON = { acorn: '◆', ember: '✦' };

  HT.boot = function (THREE, libs) {
    const qs = new URLSearchParams(location.search);
    const board = HT.createBoard(THREE, libs.mergeGeometries, $('stage'));
    const audio = HG.createAudio();
    const IC = board.icons();
    const spImg = (s, cls = '') => `<img class="spi ${cls}" src="${IC.species[s]}" alt="${SP[s].name}">`;
    const lootImg = (k) => `<img class="li" src="${IC.loot[k]}" alt="">`;
    // keep the board centred in the part of the screen the UI leaves free
    function fitView() {
      const W = innerWidth, H = innerHeight, phone = W <= 700, ins = { top: 0, right: 0, bottom: 0, left: 0 };
      const r = (id) => { const el = $(id); return el && !el.hidden ? el.getBoundingClientRect() : null; };
      const top = r('top'), panel = r('panel'), pl = r('players');
      if (phone) {
        if (top) ins.top = top.bottom;
        const low = Math.min(panel ? panel.top : H, pl ? pl.top : H);
        ins.bottom = Math.max(0, H - low);
      } else if (panel) ins.right = W - panel.left;
      board.inset(ins);
    }
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => fitView()); for (const id of ['top', 'panel', 'players']) ro.observe($(id)); }
    window.addEventListener('resize', fitView);

    const A = {
      G: null, mode: 'versus', omen: '', speed: 1, token: 0, cur: null, draft: null, sel: null, finish: null, skip: false, phase: 'setup',
      seats: [{ name: 'Red', type: 'human' }, { name: 'Blue', type: 'easy' }, { name: 'Gold', type: 'easy' }],
    };
    const humans = () => A.G.players.filter((p) => !p.cpu);
    const sleep = async (ms, tok) => { await wait(ms / A.speed); if (tok !== A.token) throw new Error('stale'); };

    /* ================= setup ================= */
    function renderSetup() {
      const box = $('seats');
      box.innerHTML = A.seats.map((s, i) => {
        const T = HG.TEAMS[i];
        return `<div class="seat" style="--c:${T.color}">
          <span class="mark">${T.mark}</span>
          <input data-i="${i}" value="${esc(s.name)}" maxlength="14" aria-label="Name">
          <div class="seg small">${['human', 'easy', 'hard'].map((t) => `<button data-i="${i}" data-t="${t}" class="${s.type === t ? 'on' : ''}">${t === 'human' ? 'Person' : t === 'easy' ? 'CPU easy' : 'CPU hard'}</button>`).join('')}</div>
          ${A.seats.length > 1 ? `<button class="x" data-rm="${i}" title="Remove seat">×</button>` : ''}
        </div>`;
      }).join('') + (A.seats.length < 4 ? `<button class="btn small add" id="addSeat">+ Add a seat</button>` : '');
      $('modeInfo').textContent = A.mode === 'versus'
        ? 'Every clan for itself. Most Renown on Winter\'s Eve wins, unless the Omen ends it sooner.'
        : 'All clans share one goal: bring home enough Renown together and beat the Omen before Winter\'s Eve.';
      document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === A.mode));
      const tooFew = A.mode === 'versus' && A.seats.length < 2;
      $('startBtn').disabled = tooFew; $('startBtn').textContent = tooFew ? 'Versus needs 2 seats' : 'Start the match';
    }
    $('seats').addEventListener('input', (e) => { const i = e.target.dataset.i; if (i != null) A.seats[i].name = e.target.value; });
    $('seats').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'addSeat') A.seats.push({ name: HG.TEAMS[A.seats.length].name, type: 'easy' });
      else if (b.dataset.rm != null) { A.seats.splice(+b.dataset.rm, 1); A.seats.forEach((s, i) => { if (HG.TEAMS.some((T) => T.name === s.name)) s.name = HG.TEAMS[i].name; }); }
      else if (b.dataset.t) A.seats[+b.dataset.i].type = b.dataset.t;
      audio.play('click', 0.4); renderSetup();
    });
    $('modeSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { A.mode = b.dataset.v; renderSetup(); } });
    for (const id of HT.OMEN_IDS) $('omenSel').insertAdjacentHTML('beforeend', `<option value="${id}">${HT.OMENS[id].icon} ${HT.OMENS[id].name} (spoils the surprise)</option>`);
    $('omenSel').addEventListener('change', (e) => { A.omen = e.target.value; });
    $('speedSel').addEventListener('change', (e) => { A.speed = +e.target.value; });
    $('startBtn').addEventListener('click', () => start());
    $('howBtn').addEventListener('click', () => show('rules', true));
    $('rulesBtn').addEventListener('click', () => show('rules', true));
    $('rules').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.id === 'rules') show('rules', false); });
    function show(id, on) { $(id).hidden = !on; }

    function attract() {
      A.phase = 'setup';
      const G = HT.createGame({ players: [{ cpu: true }, { cpu: true }, { cpu: true }], seed: (Math.random() * 1e9) | 0 });
      HT.dawn(G); G.list.forEach((h) => (h.fog = false));
      board.build(G); board.overlay({}); board.spin(0.06);
      for (const id of ['top', 'players', 'panel', 'caption', 'ticker', 'coopBar']) show(id, false);
      show('setup', true); renderSetup();
    }

    /* ================= match ================= */
    function start(opts) {
      const o = opts || { players: A.seats.map((s) => ({ name: (s.name || '').trim() || 'Clan', cpu: s.type !== 'human', level: s.type === 'hard' ? 'hard' : 'easy' })), mode: A.mode, omen: A.omen || undefined, seed: +qs.get('seed') || (Math.random() * 1e9) | 0 };
      A.last = o;
      A.G = HT.createGame(o); A.token++; A.phase = 'play'; document.body.classList.toggle('coop', A.G.coop);
      board.spin(0); board.build(A.G);
      show('setup', false); show('card', false); show('top', true); show('players', true); show('coopBar', A.G.coop);
      $('ticker').hidden = true;
      audio.play('go', 0.6);
      renderChrome();
      runMatch(A.token).catch((e) => { if (e.message !== 'stale') { console.error(e); toast('Something went wrong: ' + e.message); } });
    }

    async function runMatch(tok) {
      const G = A.G;
      if (G.day === 0) await intro(tok);
      while (!G.result) {
        await dawn(tok);
        await planning(tok);
        await resolve(tok);
        if (!G.result) await dusk(tok);
      }
      await sleep(900, tok);
      ending();
    }

    /* ---------- cards ---------- */
    function card(html, opts = {}) {
      return new Promise((resolve) => {
        const sec = $('card'), sh = sec.querySelector('.sheet');
        sh.className = 'sheet card ' + (opts.cls || '');
        sh.innerHTML = html + `<div class="actions">${(opts.buttons || [['ok', opts.ok || 'Continue']]).map(([v, t], i) => `<button class="btn ${i === (opts.buttons || []).length - 1 || !opts.buttons ? 'primary' : ''}" data-v="${v}">${t}</button>`).join('')}</div>`;
        sec.hidden = false;
        let timer = null;
        const done = (v) => { if (timer) clearTimeout(timer); sec.hidden = true; sh.onclick = null; resolve(v); };
        sh.onclick = (e) => { const b = e.target.closest('button[data-v]'); if (b) { audio.play('click', 0.4); done(b.dataset.v); } };
        if (opts.auto) timer = setTimeout(() => done('ok'), opts.auto / A.speed);
        sh.querySelector('.btn.primary')?.focus({ preventScroll: true });
      });
    }
    const noHumans = () => !humans().length;
    async function intro(tok) {
      const G = A.G;
      await card(`<p class="kicker">A new island</p><h2>The Hearthstump has gone cold</h2>
        <p>${G.coop ? 'Your clans have agreed to work together this year.' : 'Each clan wants to be the one it chooses.'} For ten days you will gather treasure from a foggy island and haul it home. Something else is stirring, though. On the third day you will get a hint of it, and on the seventh it shows itself.</p>
        <div class="who">${G.players.map((p) => `<span class="tag" style="--c:${p.color}">${p.mark} ${esc(p.name)}${p.cpu ? ' <small>CPU</small>' : ''}</span>`).join('')}</div>`, { ok: 'Begin', auto: noHumans() ? 2500 : 0 });
      if (tok !== A.token) throw new Error('stale');
    }

    async function dawn(tok) {
      const G = A.G, evs = HT.dawn(G);
      board.fx(evs, G); board.sync(G); renderChrome();
      const today = G.log.filter((e) => e.day === G.day);
      const story = today.filter((e) => e.kind === 'story').map((e) => `<p class="story">${esc(e.text)}</p>`).join('');
      const omen = today.filter((e) => e.kind === 'omen').map((e) => `<p class="omenline">${esc(e.text)}</p>`).join('');
      const ev = G.event && G.event.id !== 'omen' && G.event.id !== 'eve' ? `<div class="event"><b>${esc(G.event.name)}</b><span>${esc(G.event.text)}</span></div>` : '';
      const extra = today.filter((e) => e.kind === 'event' && !(G.event && e.text.startsWith(G.event.name))).map((e) => `<p>${esc(e.text)}</p>`).join('');
      const season = HT.SEASON[HT.seasonOf(G.day)];
      if (evs.some((e) => e.type === 'season')) audio.play('go', 0.5); else audio.play('wake', 0.5);
      if (evs.some((e) => e.type === 'omen')) audio.play('roar', 0.7);
      const order = `<p class="order">Turn order: ${G.order.map((pid) => `<span style="color:${G.players[pid].color}">${G.players[pid].mark} ${esc(G.players[pid].name)}</span>`).join(' → ')}. ${G.players.length > 1 ? 'The leader plans first.' : ''}</p>`;
      await card(`<p class="kicker">Day ${G.day} of ${HT.RULES.days} · ${season.name} · ${season.sub}</p><h2>${dawnTitle(G)}</h2>${story}${ev}${extra}${omen}${G.omen.revealed ? omenBox(G) : ''}${G.players.length > 1 ? order : ''}`, { cls: 'dawn ' + HT.seasonOf(G.day), ok: 'Plan the day', auto: noHumans() ? 2600 : 0 });
      if (tok !== A.token) throw new Error('stale');
    }
    const dawnTitle = (G) => (G.day === 1 ? 'Dawn on the island' : G.day === 7 ? 'The Omen' : G.day === HT.RULES.days ? 'The last day' : HT.seasonOf(G.day) === 'summer' && G.day === 4 ? 'The fog lifts' : 'Morning');
    const omenBox = (G) => { const O = HT.OMENS[G.omen.id]; return `<div class="omenbox"><b>${O.icon} ${O.name}</b><span>${esc(HT.omenText(G, 'rule'))}</span>${G.coop ? `<em>${esc(HT.coopStatus(G).omen.text)}</em>` : ''}</div>`; };

    /* ---------- planning ---------- */
    async function planning(tok) {
      const G = A.G, many = humans().length > 1;
      for (const pid of G.planOrder) {
        const P = G.players[pid];
        renderPlayers(pid);
        if (P.cpu) {
          caption(`${P.name} is planning…`, '', P.color);
          await sleep(noHumans() ? 350 : 650, tok);
          const err = HT.submit(G, pid, HT.planCPU(G, pid)); if (err) HT.submit(G, pid, HT.emptyPlan(G, pid));
          board.overlay({ tokens: publicTokens(G, null) });
          audio.play('click', 0.3);
          continue;
        }
        caption(null);
        if (many) await curtain(pid, tok);
        await humanPlan(pid, tok);
        audio.play('beep', 0.4);
      }
      A.cur = null; renderPlayers(); caption(null); show('panel', false);
    }
    function publicTokens(G, viewer) { return HT.facedown(G).filter((t) => t.pid !== viewer).map((t) => ({ hex: t.hex, pid: t.pid })); }
    function curtain(pid, tok) {
      return new Promise((resolve) => {
        const G = A.G, P = G.players[pid], sec = $('curtain'), sh = sec.querySelector('.sheet');
        board.overlay({ tokens: publicTokens(G, null) }); show('panel', false);
        sh.style.setProperty('--c', P.color);
        sh.innerHTML = `<div class="bigmark">${P.mark}</div><h2>${esc(P.name)}'s turn to plan</h2><p>Pass the device to ${esc(P.name)}. Everyone else, no peeking at the panel.</p><button class="btn primary">I'm ${esc(P.name)}: show my plans</button>`;
        sec.hidden = false;
        sh.querySelector('button').onclick = () => { sec.hidden = true; audio.play('click', 0.4); resolve(); };
      }).then(() => { if (tok !== A.token) throw new Error('stale'); });
    }
    function humanPlan(pid, tok) {
      const G = A.G;
      A.cur = pid; A.draft = HT.emptyPlan(G, pid); A.sel = null; A.bluff = false;
      board.view(pid); board.focus(G.players[pid].keeper);
      show('panel', true); renderPanel(); refreshOverlay(); renderPlayers(pid);
      return new Promise((resolve) => { A.finish = resolve; }).then(() => { if (tok !== A.token) throw new Error('stale'); });
    }

    // what this player's herdlings could do from the planned walk
    const canThrow = (G, sp, from, key) => { const d = HT.hdist(G.at(from), G.at(key)); return d >= 1 && d <= HT.UNIT[sp].range && HT.canLand(G, sp, G.at(key)); };
    function spare(G, pid, draft, exceptHex) {
      const a = G.players[pid].followers.slice();
      for (const t of draft.throws) if (t.hex !== exceptHex) for (let i = 0; i < 4; i++) a[i] -= t.n[i];
      return a;
    }
    function targetsFor(G, pid, draft) {
      const out = new Set(), have = G.players[pid].followers;
      for (const h of G.list) for (let s = 0; s < 4; s++) if (have[s] && canThrow(G, s, draft.move, h.key)) { out.add(h.key); break; }
      return out;
    }
    function refreshOverlay() {
      const G = A.G, pid = A.cur; if (pid == null) return;
      const P = G.players[pid], d = A.draft, fills = new Map(), rings = new Map();
      for (const [k] of HT.keeperReach(G, pid)) fills.set(k, P.color);
      for (const k of targetsFor(G, pid, d)) if (!fills.has(k)) rings.set(k, '#ffffff');
      for (const c of G.camps) if (c.n > 0 && !G.at(c.hex).fog && HT.hdist(G.at(c.hex), G.at(d.move)) <= HT.RULES.whistle && d.whistle !== 'none') rings.set(c.hex, '#ffd23e');
      rings.set(d.move, P.color);
      const tokens = publicTokens(G, pid).concat(d.throws.map((t) => ({ hex: t.hex, pid, n: t.n, help: t.help, lift: true })), d.decoys.map((h) => ({ hex: h, pid, decoy: true, mine: true, lift: true })));
      board.overlay({ fills, rings, tokens, sel: A.sel, selColor: '#ffffff' });
    }
    function setWalk(key) {
      const G = A.G, d = A.draft; d.move = key;
      let dropped = false;
      for (const t of d.throws) for (let s = 0; s < 4; s++) if (t.n[s] && !canThrow(G, s, key, t.hex)) { t.n[s] = 0; dropped = true; }
      d.throws = d.throws.filter((t) => HT.sum(t.n));
      if (dropped) toast('Some orders were out of reach from there and came back to you.');
      audio.play('click', 0.4);
    }

    /* ---------- the planning panel ---------- */
    function renderPanel() {
      const G = A.G, pid = A.cur, P = G.players[pid], d = A.draft;
      const left = spare(G, pid, d), here = G.at(d.move);
      const camps = G.camps.filter((c) => c.n > 0 && !G.at(c.hex).fog && HT.hdist(G.at(c.hex), here) <= HT.RULES.whistle);
      const idleNear = G.groups.filter((g) => g.owner === pid && HT.hdist(G.at(g.hex), here) <= HT.RULES.whistle);
      const out = G.groups.filter((g) => g.owner === pid).reduce((s, g) => s + HT.sum(g.n), 0), ko = P.ko.length;
      const walked = d.move !== P.keeper;
      const whistleInfo = d.whistle === 'none' ? 'No whistle today: nobody comes back and camps stay asleep.'
        : `${camps.length ? `Wakes ${camps.map((c) => `${c.n} ${spn(c.sp, c.n)}`).join(' and ')} (if nobody earlier in turn order gets there first). ` : 'No sleeping camp within 2 hexes of where you\'ll stand. '}${idleNear.length ? `Calls back ${d.whistle === 'all' ? 'all' : 'the idle ones of'} your ${idleNear.reduce((s, g) => s + HT.sum(g.n), 0)} herdlings in reach.` : ''}`;
      $('panel').innerHTML = `
        <div class="ph" style="--c:${P.color}"><b>${P.mark} ${esc(P.name)}</b><span>Day ${G.day}: plan in secret</span><button class="fold" data-act="fold" title="Fold the panel">▾</button></div>
        <div class="pbody">
          <div class="crew">${[0, 1, 2, 3].map((s) => `<span class="${left[s] ? '' : 'none'}" title="${SP[s].name}: ${left[s]} of ${P.followers[s]} still with you">${spImg(s)}<em>${left[s]}</em><small>/${P.followers[s]}</small></span>`).join('')}</div>
          <p class="sub">${out ? `${out} out on the island. ` : ''}${ko ? `${ko} knocked out (back tomorrow). ` : ''}Tap any hex to see what's there and what you can do.</p>
          <ol class="steps">
            <li><b>Walk</b> ${walked ? `to the <span class="hl">${esc(hexName(G, d.move))}</span> <button class="link" data-act="stay">stay instead</button>` : '<span class="muted">Staying put. Coloured hexes are in reach (up to ' + (G.longDay ? 3 : HT.RULES.move) + ').</span>'}</li>
            <li><b>Orders</b> ${d.throws.length ? `<ul class="orders">${d.throws.map((t) => `<li><button class="link" data-sel="${t.hex}">${esc(hexName(G, t.hex))}</button> ${[0, 1, 2, 3].filter((s) => t.n[s]).map((s) => `${t.n[s]}${spImg(s, 'xs')}`).join(' ')}${t.help != null ? ` <span class="help">helping ${esc(G.players[t.help].name)}</span>` : ''} <button class="x" data-unorder="${t.hex}" title="Take back">×</button></li>`).join('')}</ul>` : '<span class="muted">None yet. White rings are in throwing range.</span>'}</li>
            <li><b>Whistle</b> <div class="seg small">${[['idle', 'Idle ones'], ['all', 'Everyone'], ['none', 'Nobody']].map(([v, t]) => `<button data-wh="${v}" class="${d.whistle === v ? 'on' : ''}">${t}</button>`).join('')}</div><span class="muted wi">${esc(whistleInfo)}</span></li>
            <li><b>Bluffs</b> <span class="muted">${d.decoys.length}/${HT.RULES.decoys} placed. A bluff looks like an order but does nothing.</span></li>
            <li><b>Hatch next</b> <div class="hatch">${[0, 1, 2, 3].map((s) => `<button data-hatch="${s}" class="${d.hatch === s ? 'on' : ''}" title="${SP[s].name}">${spImg(s)}</button>`).join('')}</div><span class="muted">${P.hatchBank}/${HT.RULES.hatchCost} toward the next one</span></li>
          </ol>
          <div id="hexCard" class="hexcard">${A.sel ? hexCard(G, A.sel, true) : '<p class="muted">Nothing selected.</p>'}</div>
          <button class="btn primary wide" data-act="finish">Done planning</button>
        </div>`;
    }
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || A.cur == null) return;
      const G = A.G, d = A.draft, ds = b.dataset;
      if (ds.act === 'fold') { $('panel').classList.toggle('folded'); return; }
      if (ds.act === 'finish') {
        const err = HT.submit(G, A.cur, d); if (err) { toast(err); return; }
        show('panel', false); A.sel = null; const f = A.finish; A.finish = null; if (f) f(); return;
      }
      if (ds.act === 'stay') setWalk(G.players[A.cur].keeper);
      else if (ds.act === 'walk') setWalk(A.sel);
      else if (ds.wh) d.whistle = ds.wh;
      else if (ds.hatch != null) d.hatch = +ds.hatch;
      else if (ds.unorder) d.throws = d.throws.filter((t) => t.hex !== ds.unorder);
      else if (ds.sel) { A.sel = ds.sel; board.focus(ds.sel); }
      else if (ds.act === 'bluff') { const i = d.decoys.indexOf(A.sel); if (i >= 0) d.decoys.splice(i, 1); else if (d.decoys.length < HT.RULES.decoys) d.decoys.push(A.sel); }
      else if (ds.step) { // +/- on the order editor
        const s = +ds.step, dir = +ds.dir, key = A.sel; let t = d.throws.find((x) => x.hex === key);
        if (!t) { t = { hex: key, n: [0, 0, 0, 0] }; d.throws.push(t); }
        const max = spare(G, A.cur, d, key)[s];
        t.n[s] = Math.max(0, Math.min(max, t.n[s] + dir));
        if (dir > 0) audio.play('throw', 0.3, 0.03, [0.85, 1.25, 0.7, 1.05][s]);
        if (!HT.sum(t.n)) d.throws = d.throws.filter((x) => x !== t);
      } else if (ds.all != null) {
        const key = A.sel; let t = d.throws.find((x) => x.hex === key); if (!t) { t = { hex: key, n: [0, 0, 0, 0] }; d.throws.push(t); }
        const sp = spare(G, A.cur, d, key); for (let s = 0; s < 4; s++) if (canThrow(G, s, d.move, key)) t.n[s] = sp[s];
        if (!HT.sum(t.n)) d.throws = d.throws.filter((x) => x !== t);
      } else if (ds.help != null) { const t = d.throws.find((x) => x.hex === A.sel); if (t) { if (ds.help === '') delete t.help; else t.help = +ds.help; } }
      else if (ds.item != null) { const t = d.throws.find((x) => x.hex === A.sel); if (t) t.item = +ds.item; else d.throws.push({ hex: A.sel, n: [0, 0, 0, 0], item: +ds.item }); d.throws = d.throws.filter((x) => HT.sum(x.n) || x.hex === A.sel); A.pickItem = +ds.item; }
      else return;
      renderPanel(); refreshOverlay();
    });
    function hexName(G, key) {
      const h = G.at(key), it = !h.fog && HT.throwItem(G, key, A.cur ?? 0), b = !h.fog && HT.beastAt(G, key);
      if (b) return b.queen ? 'Queen Grumble' : 'Grumblebug';
      if (it) return HT.LOOT[it.kind].name.toLowerCase();
      if (h.terrain === 'nest') return G.players.find((p) => p.nest === key).name + "'s nest";
      if (G.pens.some((p) => p.lever === key && !p.open)) return 'lever';
      return (h.causeway && h.terrain === 'meadow' ? 'causeway' : TERRAIN[h.terrain] || h.terrain).toLowerCase();
    }

    // everything about one hex, plus (while planning) what you can do there
    function hexCard(G, key, planning) {
      const h = G.at(key), pid = A.cur, rows = [];
      let title = h.causeway && h.terrain === 'meadow' ? 'Causeway' : TERRAIN[h.terrain] || h.terrain;
      if (h.terrain === 'nest') { const o = G.players.find((p) => p.nest === key); title = `${o.mark} ${o.name}'s nest`; }
      if (h.terrain === 'pen') title += h.region === 'main' ? ' (gate open)' : ' (closed)';
      if (h.terrain === 'hollow') title += h.region === 'main' ? ' (open)' : ' (sealed)';
      if (h.flooded) title = 'Flooded ' + title.toLowerCase();
      if (h.fog) rows.push('<p class="fog">Fog hides whatever is here. A throw or a keeper walking next to it will clear it.</p>');
      else {
        for (const it of HT.itemsAt(G, key)) {
          const sides = HT.sides(G, it), worth = it.kind === 'acorn' ? 'wins outright' : it.kind === 'ember' ? `worth ${it.v}, goes to the Hearthstump` : `worth ${it.v}`;
          rows.push(`<p class="item">${lootImg(it.kind)}<b>${HT.LOOT[it.kind].name}</b> weight ${it.w}, ${worth}${sides.length ? '<br>' + sides.map((s) => `<span class="tag" style="--c:${G.coop ? '#ffd23e' : G.players.find((p) => p.team === s.side).color}">lifting ${s.str}</span>`).join(' ') : ''}</p>`);
        }
        const b = HT.beastAt(G, key); if (b) rows.push(`<p>${b.queen ? '♛ <b>Queen Grumble</b>' : '<b>Grumblebug</b>'}: ${b.hp} of ${b.max} health. Bites ${b.queen ? 2 : 1} herdling a day. Chompers hit for 2, others for 1.${b.queen ? '' : ' Its shell (10) goes to the hardest hitters.'}</p>`);
        const c = HT.campAt(G, key); if (c) rows.push(`<p>${spImg(c.sp, 'xs')} <b>${c.n} wild ${spn(c.sp, c.n)}</b> asleep. Whistle within 2 hexes to wake them.</p>`);
        const br = G.brambles.find((x) => x.hex === key && !x.cleared); if (br) rows.push(`<p><b>Bramble</b> ${br.hp} of ${br.max}. Each Chomper chews 1 a day. Once through, the hollow is open to everyone.</p>`);
        const pen = G.pens.find((x) => x.lever === key && !x.open); if (pen) rows.push(`<p><b>Lever</b>. ${HT.RULES.leverNeed} Bouncers on it at once swing the gate open for everyone.</p>`);
        if (G.lairs.includes(key) && G.day < 4) rows.push('<p class="muted">Something is snoring under the grass.</p>');
        for (const g of HT.groupsAt(G, key)) {
          const o = G.players[g.owner], it = g.item != null && G.items.find((i) => i.id === g.item);
          const doing = it ? (g.help != null ? `helping ${G.players[g.help].name} carry the ${HT.LOOT[it.kind].name.toLowerCase()}` : `carrying the ${HT.LOOT[it.kind].name.toLowerCase()}`) : HT.beastAt(G, key) ? 'fighting' : br ? 'chewing' : pen ? 'pulling' : 'waiting';
          rows.push(`<p class="grp" style="--c:${o.color}">${o.mark} <b>${esc(o.name)}</b>: ${[0, 1, 2, 3].filter((s) => g.n[s]).map((s) => `${g.n[s]}${spImg(s, 'xs')}`).join(' ')} ${doing}</p>`);
        }
        const ks = G.players.filter((p) => p.keeper === key); if (ks.length) rows.push(`<p class="muted">${ks.map((p) => esc(p.name)).join(', ')}'s keeper stands here.</p>`);
      }
      let land = '';
      if (['woods', 'rock', 'water', 'nest'].includes(h.terrain)) land = 'Nothing can be thrown here.';
      else if (h.flooded) land = 'Under water: only Floaties land here.';
      else if (h.region.startsWith('pen:') || h.region.startsWith('hollow:')) land = 'Closed in: only Bouncers can be thrown here.';
      else if (h.region.startsWith('island:')) land = 'Across the water: only Floaties land here, and only Floaties can carry loot off.';
      if (land) rows.push(`<p class="muted">${land}</p>`);
      let act = '';
      if (planning && pid != null) {
        const d = A.draft, P = G.players[pid], reach = HT.keeperReach(G, pid);
        if (reach.has(key) && key !== d.move) act += `<button class="btn small" data-act="walk">Walk here</button> `;
        const sp = spare(G, pid, d, key), t = d.throws.find((x) => x.hex === key) || { n: [0, 0, 0, 0] };
        const ok = [0, 1, 2, 3].map((s) => canThrow(G, s, d.move, key));
        if (ok.some((v, s) => v && (P.followers[s] || t.n[s]))) {
          const dist = HT.hdist(G.at(d.move), h);
          act += `<div class="order"><p class="oh">Send herdlings here <button class="link" data-all="1">send all that can</button></p>${[0, 1, 2, 3].map((s) => {
            const why = !P.followers[s] && !t.n[s] ? 'none with you' : ok[s] ? '' : dist > HT.UNIT[s].range ? `throws only ${HT.UNIT[s].range}` : "can't land here";
            return `<div class="stp ${why ? 'off' : ''}">${spImg(s)}<span>${SP[s].name}${why ? `<small>${why}</small>` : ''}</span>${why ? '' : `<button data-step="${s}" data-dir="-1">−</button><em>${t.n[s]}</em><button data-step="${s}" data-dir="1">+</button><small>of ${sp[s]}</small>`}</div>`;
          }).join('')}`;
          const its = h.fog ? [] : HT.itemsAt(G, key);
          if (its.length > 1) { const cur = t.item ?? HT.throwItem(G, key, pid).id; act += `<p class="oh">Grab</p><div class="seg small">${its.map((it) => `<button data-item="${it.id}" class="${cur === it.id ? 'on' : ''}">${HT.LOOT[it.kind].name}</button>`).join('')}</div>`; }
          if (!G.coop && its.length && HT.sum(t.n)) {
            const it = its.find((i) => i.id === (t.item ?? HT.throwItem(G, key, pid).id));
            const rivals = G.players.filter((p) => p.id !== pid && (G.groups.some((g) => g.item === it.id && g.owner === p.id) || HT.facedown(G).some((x) => x.pid === p.id && x.hex === key)));
            if (rivals.length && it.kind !== 'acorn' && it.kind !== 'ember') act += `<p class="oh">Whose side?</p><div class="seg small"><button data-help="" class="${t.help == null ? 'on' : ''}">Mine</button>${rivals.map((p) => `<button data-help="${p.id}" class="${t.help === p.id ? 'on' : ''}">Help ${esc(p.name)} (+${Math.max(1, Math.floor(it.v / 3))})</button>`).join('')}</div>`;
          }
          act += '</div>';
        }
        if (h.terrain !== 'water' && HT.hdist(G.at(d.move), h) <= 3 && key !== d.move) { const on = d.decoys.includes(key); if (on || d.decoys.length < HT.RULES.decoys) act += `<button class="btn small ${on ? 'on' : ''}" data-act="bluff">${on ? 'Remove bluff' : 'Put a bluff token here'}</button>`; }
      }
      return `<h4>${esc(title)}</h4>${rows.join('')}${act ? `<div class="acts">${act}</div>` : ''}`;
    }

    board.onTap = (key) => {
      if (!A.G || !key) { if (A.cur != null) { A.sel = null; renderPanel(); refreshOverlay(); } return; }
      audio.play('click', 0.25);
      if (A.cur != null) {
        A.sel = key; $('panel').classList.remove('folded'); renderPanel(); refreshOverlay();
        const hc = $('hexCard'); if (hc) hc.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else { A.inspect = A.inspect === key ? null : key; showTip(A.inspect, null); }
    };
    board.onHover = (key, x, y) => {
      if (!A.G || A.phase === 'setup') return;
      if (A.cur != null) { if (A.hover !== key) { A.hover = key; const o = board.world && board.world.overlay; if (o) { o.hover = key; } } }
      showTip(key, x != null ? [x, y] : null);
    };
    function showTip(key, at) {
      const tip = $('tip');
      if (!key || (A.cur != null && key === A.sel)) { tip.hidden = true; return; }
      tip.innerHTML = hexCard(A.G, key, false); tip.hidden = false;
      const p = at || board.screenOf(key, 0.5) || [innerWidth / 2, innerHeight / 2];
      const w = tip.offsetWidth, hh = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, p[0] + 16)) + 'px';
      tip.style.top = Math.max(8, Math.min(innerHeight - hh - 8, p[1] + 16)) + 'px';
    }

    /* ---------- resolution ---------- */
    async function resolve(tok) {
      const G = A.G;
      HT.beginResolve(G);
      A.skip = false;
      board.view(null);
      board.overlay({ tokens: G.tokens.map((t) => ({ hex: t.hex, pid: t.pid, n: t.n, help: t.help, decoy: t.decoy, mine: true, lift: true })) });
      caption('Orders revealed', `${G.tokens.filter((t) => !t.decoy).length} orders, ${G.tokens.filter((t) => t.decoy).length} bluffs`);
      audio.play('powerup', 0.35);
      await sleep(1500, tok);
      let seen = G.log.length;
      while (G.phase === 'resolve') {
        const st = HT.stepResolve(G), evs = st.events;
        caption(HT.STEP_LABEL[st.name], stepNote(G, st));
        board.fx(evs, G); board.sync(G); sounds(evs);
        if (st.name === 'throws') board.overlay({ tokens: [] });
        renderChrome();
        const fresh = G.log.slice(seen); seen = G.log.length;
        if (fresh.length) ticker(fresh);
        const quiet = !evs.filter((e) => e.type !== 'decoy').length;
        if (A.skip) { await sleep(60, tok); continue; }
        await sleep(quiet ? 280 : 1100, tok);
        for (let i = 0; i < 30 && board.busy() && !A.skip; i++) await sleep(100, tok);
        if (fresh.length > 2 && !A.skip) await sleep(fresh.length * 260, tok);
      }
      caption(null);
    }
    function stepNote(G, st) {
      const n = (t) => st.events.filter((e) => e.type === t).length;
      switch (st.name) {
        case 'keepers': return n('move') ? `${n('move')} keeper${n('move') > 1 ? 's' : ''} on the move` : 'Everyone stays put';
        case 'whistles': return n('recruit') ? `${n('recruit')} camp${n('recruit') > 1 ? 's' : ''} woken` : n('recall') ? 'Herdlings called home' : '';
        case 'throws': return `${n('throw')} throw${n('throw') === 1 ? '' : 's'}`;
        case 'scuffles': return n('ko') ? `${n('ko')} bonked` : 'No scuffles';
        case 'beasts': return n('beastDie') ? 'A beast goes down!' : n('hit') ? 'Fighting the beasts' : '';
        case 'work': return n('bramble') || n('gate') ? 'Something opens up' : n('chew') ? 'Chewing' : '';
        case 'carry': return n('deliver') ? `${n('deliver')} brought home` : n('carry') ? 'Loot on the move' : '';
        case 'dusk': return n('hatch') ? `${n('hatch')} hatched` : '';
      }
      return '';
    }
    function sounds(evs) {
      const c = (t) => evs.some((e) => e.type === t);
      if (c('whistle')) audio.play('whistle', 0.6);
      if (c('recruit')) setTimeout(() => audio.play('wake', 0.6), 200);
      evs.filter((e) => e.type === 'throw').slice(0, 6).forEach((e, i) => setTimeout(() => audio.play('throw', 0.5, 0.02, 0.8 + Math.random() * 0.5), i * 90));
      if (c('ko')) audio.play(evs.some((e) => e.type === 'ko' && e.why === 'bonk') ? 'boing' : 'ko', 0.6);
      if (c('hit')) audio.play('hit', 0.5);
      if (c('beastDie')) audio.play('explosion', 0.4);
      if (c('chew')) audio.play('chew', 0.6);
      if (c('bramble')) audio.play('whoosh', 0.6);
      if (c('gate')) audio.play('gate', 0.6);
      evs.filter((e) => e.type === 'deliver').forEach((e, i) => setTimeout(() => { audio.play('coin', 0.6, 0); if (e.v >= 10) audio.play('powerup', 0.4, 0); }, 300 + i * 220));
      if (c('hatch')) audio.play('hatch', 0.5);
      if (c('flood')) audio.play('whoosh', 0.7);
      if (c('drain')) audio.play('roar', 0.7);
    }
    $('skipBtn').addEventListener('click', () => { A.skip = true; });

    async function dusk(tok) {
      const G = A.G, today = G.log.filter((e) => e.day === G.day && (e.kind === 'score' || e.kind === 'action' || e.kind === 'omen'));
      const rows = G.players.map((p) => `<tr style="--c:${p.color}"><td>${p.mark} ${esc(p.name)}</td><td class="num">${p.gained > 0 ? '+' + p.gained : p.gained < 0 ? p.gained : '–'}</td><td class="num b">${p.renown}</td><td class="num">${HT.crew(p, G)}</td>${G.omen.id === 'ember' && G.omen.revealed && !G.coop ? `<td class="num">${p.embers}✦</td>` : ''}</tr>`).join('');
      await card(`<p class="kicker">Dusk · day ${G.day} of ${HT.RULES.days}</p><h2>${G.day === HT.RULES.days - 1 ? 'One day left' : 'The day ends'}</h2>
        <table class="score"><tr><th></th><th>Today</th><th>Renown</th><th>Crew</th>${G.omen.id === 'ember' && G.omen.revealed && !G.coop ? '<th>Embers</th>' : ''}</tr>${rows}</table>
        ${G.coop ? coopLine(G) : ''}
        ${today.length ? `<ul class="daylog">${today.map((e) => `<li style="--c:${e.pid != null ? G.players[e.pid].color : '#ffd23e'}">${esc(e.text)}</li>`).join('')}</ul>` : '<p class="muted">A quiet day on the island.</p>'}`, { cls: 'dusk', ok: 'Next morning', auto: noHumans() ? 2200 : 0 });
      if (tok !== A.token) throw new Error('stale');
    }
    const coopLine = (G) => { const st = HT.coopStatus(G); return `<p class="coopline">Together: <b>${st.score}</b> of ${st.goal} Renown ${st.goalMet ? '✓' : ''}. ${esc(st.omen.text)} ${st.omen.done ? '✓' : ''}</p>`; };

    function ending() {
      const G = A.G, r = G.result, win = G.coop ? r.win : r.winners.some((w) => !G.players[w].cpu);
      audio.result(G.coop ? r.win : humans().length ? win : true);
      board.view(r.winners.length === 1 ? r.winners[0] : null); board.spin(0.05);
      const head = G.coop ? (r.win ? 'The Hearthstump is lit!' : 'The Hearthstump stays cold') : r.winners.length > 1 ? 'A shared hearth' : `${G.players[r.winners[0]].name} keeps the Hearthstump`;
      const table = G.players.slice().sort((a, b) => b.renown - a.renown).map((p) => `<tr style="--c:${p.color}" class="${r.winners.includes(p.id) ? 'won' : ''}"><td>${p.mark} ${esc(p.name)}${r.winners.includes(p.id) ? ' 👑' : ''}</td><td class="num b">${p.renown}</td><td class="num">${p.stats.delivered}</td><td class="num">${p.stats.helped}</td><td class="num">${p.stats.bonks}</td><td class="num">${p.stats.recruits}</td><td class="num">${HT.crew(p, G)}</td></tr>`).join('');
      const recap = recapHtml(G);
      card(`<p class="kicker">Winter's Eve · ${esc(HT.OMENS[G.omen.id].name)}</p><h2>${esc(head)}</h2><p class="result">${esc(r.text)}</p>
        <table class="score"><tr><th></th><th>Renown</th><th>Hauled</th><th>Helped</th><th>Bonks</th><th>Woken</th><th>Crew</th></tr>${table}</table>
        <h3>The story of this island</h3>${recap}`, { cls: 'end', buttons: [['setup', 'New table'], ['again', 'Rematch']] }).then((v) => {
        board.spin(0);
        if (v === 'again') start(Object.assign({}, A.last, { seed: (Math.random() * 1e9) | 0 }));
        else { A.token++; A.G = null; attract(); }
      });
    }
    function recapHtml(G) {
      const pick = (d) => G.log.filter((e) => e.day === d && (e.kind === 'story' || e.kind === 'omen' || (e.kind === 'score' && /trophy|giant|shell|Acorn/i.test(e.text)) || (e.kind === 'action' && /lever|bramble|beaten|Tug/i.test(e.text))));
      let out = '';
      for (const [s, days] of [['spring', [1, 2, 3]], ['summer', [4, 5, 6]], ['autumn', [7, 8, 9]], ['eve', [10]]]) {
        const lines = days.flatMap(pick).filter((e) => e.kind !== 'story').slice(0, 6);
        if (!lines.length && !days.some((d) => d <= G.day)) continue;
        out += `<div class="season ${s}"><b>${HT.SEASON[s].name}</b><ul>${lines.map((e) => `<li>${esc(e.text)}</li>`).join('') || '<li class="muted">Quiet days.</li>'}</ul></div>`;
      }
      return `<div class="recap">${out}</div>`;
    }

    /* ---------- always-on chrome ---------- */
    function renderChrome() {
      const G = A.G; if (!G) return;
      const s = HT.SEASON[HT.seasonOf(Math.max(1, G.day))];
      $('dayNum').textContent = `Day ${Math.max(1, G.day)}/${HT.RULES.days}`;
      $('season').textContent = `${s.name} · ${s.sub}`;
      const O = HT.OMENS[G.omen.id], chip = $('omenChip');
      chip.innerHTML = G.omen.revealed ? `${O.icon} ${O.name}` : G.omen.clue ? '? A clue' : '? The Omen';
      chip.classList.toggle('lit', G.omen.revealed);
      if (G.coop) { const st = HT.coopStatus(G); $('coopBar').querySelector('i').style.width = Math.min(100, (st.score / st.goal) * 100) + '%'; $('coopBar').querySelector('span').textContent = `${st.score}/${st.goal}${G.omen.revealed ? ' · ' + (st.omen.done ? '✓ ' : '') + st.omen.text : ''}`; }
      renderPlayers(A.cur);
    }
    $('omenChip').addEventListener('click', () => {
      const G = A.G; if (!G) return; const O = HT.OMENS[G.omen.id];
      const body = G.omen.revealed ? `<h2>${O.icon} ${O.name}</h2><p>${esc(HT.omenText(G, 'reveal'))}</p><div class="omenbox"><span>${esc(HT.omenText(G, 'rule'))}</span>${G.coop ? `<em>${esc(HT.coopStatus(G).omen.text)}</em>` : ''}</div>`
        : G.omen.clue ? `<h2>An omen</h2><p class="story">${esc(O.clue)}</p><p class="muted">It shows itself on day 7. Four things could be coming: a great tide, a golden acorn, a queen of the Grumblebugs, or the last ember of the Hearthstump.</p>`
          : `<h2>The Omen</h2><p>Something is stirring on the island. A clue comes at dusk on day 3, and on day 7 it shows itself.</p><p class="muted">It could be a great tide, a golden acorn, a queen of the Grumblebugs, or the last ember of the Hearthstump.</p>`;
      card(body, { ok: 'Close' });
    });
    function renderPlayers(planning) {
      const G = A.G; if (!G) return;
      const omenEmber = G.omen.revealed && G.omen.id === 'ember' && !G.coop;
      $('players').innerHTML = G.order.map((pid, i) => {
        const p = G.players[pid], out = G.groups.filter((g) => g.owner === pid).reduce((s, g) => s + HT.sum(g.n), 0);
        const status = G.phase === 'plan' ? (G.plans[pid] ? '<span class="st ok">ready</span>' : pid === planning ? '<span class="st now">planning</span>' : '<span class="st">waiting</span>') : '';
        return `<div class="pl ${pid === planning ? 'now' : ''}" style="--c:${p.color}"><div class="hd"><span class="ord">${i + 1}</span><b>${p.mark} ${esc(p.name)}</b>${p.cpu ? '<small>CPU</small>' : ''}<span class="rn">${p.renown}</span></div>
          <div class="cr">${[0, 1, 2, 3].map((s) => `<span class="${p.followers[s] ? '' : 'none'}">${spImg(s, 'xs')}${p.followers[s]}</span>`).join('')}${out ? `<span class="out" title="out on the island">+${out}</span>` : ''}${p.ko.length ? `<span class="ko" title="knocked out">✕${p.ko.length}</span>` : ''}${omenEmber ? `<span class="em">✦${p.embers}</span>` : ''}${status}</div></div>`;
      }).join('');
    }
    function caption(title, sub, color) {
      const c = $('caption');
      if (!title) { c.hidden = true; return; }
      c.hidden = false; c.querySelector('b').textContent = title; c.querySelector('span').textContent = sub || '';
      c.style.setProperty('--c', color || '#ffc533');
      $('skipBtn').hidden = A.G == null || A.G.phase !== 'resolve';
    }
    let tickT = null;
    function ticker(entries) {
      const G = A.G, t = $('ticker');
      t.innerHTML = entries.slice(-3).map((e) => `<p style="--c:${e.pid != null ? G.players[e.pid].color : '#ffd23e'}">${esc(e.text)}</p>`).join('');
      t.hidden = false; clearTimeout(tickT); tickT = setTimeout(() => (t.hidden = true), 4200 / A.speed + 1500);
    }
    function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600); }

    // the story so far
    $('logBtn').addEventListener('click', () => {
      const G = A.G, d = $('drawer'); if (!G) return;
      if (!d.hidden) { d.hidden = true; return; }
      let html = '<button class="x" data-close>×</button><h2>The story so far</h2>', day = 0;
      for (const e of G.log) {
        if (e.day !== day) { day = e.day; const s = HT.SEASON[HT.seasonOf(day)]; html += `<h4>Day ${day} <small>${s.name}</small></h4>`; }
        html += `<p class="k-${e.kind}" style="--c:${e.pid != null ? G.players[e.pid].color : 'transparent'}">${esc(e.text)}</p>`;
      }
      d.querySelector('.sheet').innerHTML = html; d.hidden = false;
      d.querySelector('.sheet').scrollTop = 1e6;
    });
    $('drawer').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) $('drawer').hidden = true; });
    $('menuBtn').addEventListener('click', async () => {
      const v = await card('<h2>Paused</h2><p>The table waits for you.</p>', { buttons: [['quit', 'Leave this match'], ['rules', 'How to play'], ['ok', 'Back to the table']] });
      if (v === 'rules') show('rules', true);
      if (v === 'quit') { A.token++; A.G = null; A.cur = null; show('panel', false); show('curtain', false); caption(null); attract(); }
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { for (const id of ['rules', 'drawer']) if (!$(id).hidden) { show(id, false); return; } $('tip').hidden = true; }
      if (e.key === ' ' && A.G && A.G.phase === 'resolve') { A.skip = true; e.preventDefault(); }
    });

    /* ---------- go ---------- */
    $('loading').hidden = true;
    if (qs.get('auto')) {
      const seats = (qs.get('seats') || 'human,easy,easy').split(',').slice(0, 4);
      A.speed = +qs.get('speed') || 1;
      start({ players: seats.map((t, i) => ({ name: HG.TEAMS[i].name, cpu: t !== 'human', level: t === 'hard' ? 'hard' : 'easy' })), mode: qs.get('mode') === 'coop' ? 'coop' : 'versus', omen: qs.get('omen') || undefined, seed: +qs.get('seed') || 1 });
    } else attract();

    // debug handle for the console and automated checks
    HT.app = { A, board, audio, start, get G() { return A.G; } };
  };
})();
