/* game.js: Watershed's page. The Inked island as the board, the rules (RULES) underneath, three computer players, and
   a hand of cards along the bottom: pick a card, then tap (or drag it to) the block or place it goes. Everything you
   do is a card with a cost and often a reward. A classic script (so the page also opens from file://): index.html
   imports three.js as a module and calls WATERSHED_APP(THREE, { mergeGeometries, OrbitControls }). */
window.WATERSHED_APP = function (THREE, libs) {
  const { mergeGeometries, OrbitControls } = libs;
  const LAND = window.LAND, R = window.RULES, AK = window.ARTKIT, esc = AK.esc, $ = (s) => document.querySelector(s);
  AK.injectUI();
  const store = { get(k, d) { try { const v = localStorage.getItem('watershed.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('watershed.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
  const ME = 0, pace = { k: 1 }, sleep = (ms) => new Promise((r) => setTimeout(r, ms * pace.k));

  /* ---------- the stage, the Inked island and the pieces on it ---------- */
  const S = AK.stage(THREE, { mergeGeometries, OrbitControls }, { el: $('#three'), backdrop: 'plain', background: '#28598a', camera: [0, 74, 66], fov: 34 });
  for (const o of S.scene.children.slice()) if (o.isLight) S.scene.remove(o);
  S.camera.far = 1200; S.camera.updateProjectionMatrix();
  Object.assign(S.controls, { minDistance: 16, maxDistance: 420, screenSpacePanning: false, maxPolarAngle: Math.PI * 0.47, zoomSpeed: 1.1 });
  const ctx = { THREE, S, LAND, V: window.TERRAIN3D(THREE), mergeGeometries, inkPx: 1.1, tool: () => 'look', changed() {} };
  const ink = window.TERRAIN_STYLES.ink(ctx), board = window.WATERSHED_BOARD(ctx, ink);

  /* ---------- words and icons ---------- */
  const ICON = {
    h: '<svg class="ic h" viewBox="0 0 24 24" aria-hidden="true"><path d="M11.2 23V8h1.6v15Z"/><ellipse cx="12" cy="5.2" rx="2.6" ry="3.8"/><ellipse cx="8.3" cy="11" rx="2.3" ry="3.4" transform="rotate(-35 8.3 11)"/><ellipse cx="15.7" cy="11" rx="2.3" ry="3.4" transform="rotate(35 15.7 11)"/><ellipse cx="8.3" cy="17" rx="2.3" ry="3.4" transform="rotate(-35 8.3 17)"/><ellipse cx="15.7" cy="17" rx="2.3" ry="3.4" transform="rotate(35 15.7 17)"/></svg>',
    s: '<svg class="ic s" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 18.5 5.5 9 11 4.5l7.5 2.5 3 10-7.5 4.5Z"/><path d="M5.5 9 11.5 12.5 18.5 7M11.5 12.5 14 21.5" fill="none"/></svg>',
    p: '<svg class="ic p" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 14.8 9h6.9l-5.6 4.2 2.1 6.8L12 15.9 5.8 20l2.1-6.8L2.3 9h6.9Z"/></svg>',
  };
  const WORD = { h: 'harvest', s: 'stone', p: 'points' };
  const sr = (t) => `<span class="sr">${t}</span>`;
  const amt = (n, k) => `${n}${ICON[k]}${sr(' ' + WORD[k])}`;
  const costHTML = (c) => [c.g ? amt(c.g, 'h') : '', c.s ? amt(c.s, 's') : ''].filter(Boolean).join(' ') || 'Free';
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const KIND = {
    Claim: { color: '#ffd23e', glyph: 'M5 2h2.2v20H5ZM7.2 3H19l-3.4 4.6L19 12.2H7.2Z' },
    Build: { color: '#ffae5e', glyph: 'M12 2.8 21.5 11h-3v9.5h-13V11h-3Z' },
    Shape: { color: '#6cc0ff', glyph: 'M1.5 20.5 8.5 7l4 6.5 3-4.5 7 11.5Z' },
    Gain: { color: '#8fe07e', glyph: 'star' },
  };
  const metres = (h) => LAND.metres(G.L, h).toLocaleString();

  /* ---------- game state ---------- */
  let G = null, runId = 0, busy = false, sel = null, pending = null, hoverScreen = null, focusPt = null, focusPlot = -1, tapped = null;
  let labels = [], drag = null, ghost = null, suppressClick = false;
  const keyOf = (ref) => (ref === 'stake' ? 'stake' : G.players[ME].hand[ref]);
  const myTurn = () => G && !G.over && R.current(G) === ME;
  function blockName(p) { const g = G.regions[p.region], k = g.plots.indexOf(p.id); return g.plots.length > 1 ? `${g.name} ${k + 1}` : g.name; }
  const plotAtPt = (pt) => { const { p } = R.plotAt(G, pt.x, pt.z); return p; };
  const targetFor = (key, pt) => { const c = R.CARDS[key]; if (c.target === 'plot') { const p = plotAtPt(pt); return p ? p.id : -1; } return c.target === 'point' ? { x: pt.x, z: pt.z } : null; };
  // the blocks a card can go on (for shape cards: ground you may move)
  function targets(key) {
    const c = R.CARDS[key];
    if (c.target === 'plot') return G.plots.filter((p) => R.check(G, ME, key, p.id).ok).map((p) => p.id);
    if (c.target === 'point') return G.plots.filter((p) => !p.locked && p.land > 0 && (p.owner === ME || [...p.adj].some((a) => G.plots[a].owner === ME))).map((p) => p.id);
    return [];
  }
  const NONE = {
    stake: 'No empty block next to your land.', pioneer: 'No empty blocks are left.', beacon: 'No empty block has a named peak.',
    seize: 'No rival block next to yours can be taken.', fence: 'All your blocks are locked.', mill: 'None of your free blocks has a river.',
    quarry: 'None of your free blocks has bare rock.', monument: 'Every block of yours already has a building.',
  };
  function cardState(key) {
    if (!G || G.over) return { ok: false, why: 'The game is over.' };
    if (!myTurn()) return { ok: false, why: 'Wait for your turn.' };
    const c = R.CARDS[key], v = R.check(G, ME, key, undefined);
    if (!v.ok && v.why !== 'Choose a block.' && v.why !== 'Choose a place.') return v;
    if (c.target && !targets(key).length) return { ok: false, why: NONE[key] || 'No ground near you can move.' };
    return { ok: true };
  }

  /* ---------- drawing the scores, the hand and the hint ---------- */
  function renderScore() {
    $('#season').textContent = G.over ? 'Final scores' : `Season ${G.round} of ${G.rounds}`;
    const st = R.standing(G), cur = G.over ? -1 : R.current(G);
    $('#rows').innerHTML = G.players.map((P, k) => {
      const inc = R.income(G, k);
      return `<div class="prow${k === cur ? ' now' : ''}" data-p="${k}"><i class="dot" style="--c:${P.color}"></i><span>${esc(P.name)}${k === cur && P.cpu ? ' <span class="think">is playing…</span>' : ''}</span>`
        + `<span class="pts" title="${P.p} points; +${st.pts[k]} at the end of this season">${amt(P.p, 'p')}<small>+${st.pts[k]}</small></span>`
        + `<span class="res"><span title="Harvest now, and +${inc.g} each season">${amt(P.g, 'h')}</span><span title="Stone now, and +${inc.s} each season">${amt(P.s, 's')}</span><span>${plural(st.blocks[k], 'block')}</span></span></div>`;
    }).join('');
  }
  function cardHTML(ref, key, st) {
    const c = R.CARDS[key], k = KIND[c.kind], r = c.reward || {}, extra = myTurn() ? R.surcharge(G) : 0, cost = R.costOf(G, key, ME);
    const grow = R.GROWS[key] ? Math.floor(R.standing(G).blocks[ME] / R.GROW) : 0;
    const pay = [r.p ? `+${amt(r.p, 'p')}` : '', r.g ? `+${amt(r.g, 'h')}` : '', r.s ? `+${amt(r.s, 's')}` : '', r.cards ? `draw ${r.cards}` : ''].filter(Boolean).join(' ');
    const foot = [grow ? `+${grow} harvest for your ${R.standing(G).blocks[ME]} blocks` : '', key === 'stake' ? 'Always in your hand' : pay ? `Pays back ${pay}` : ''].filter(Boolean).join(' · ');
    return `<button class="gcard${st.ok ? '' : ' off'}" data-ref="${ref}" aria-pressed="${!!sel && sel.ref === ref}" style="--kc:${k.color}">`
      + `<div class="band">${AK.glyph(k.glyph)}<span>${c.kind}</span><em${extra ? ' class="extra" title="Extra card: costs more"' : ''}>${costHTML(cost)}</em></div><b>${esc(c.name)}</b><p>${esc(c.text)}</p>`
      + `${st.ok ? '' : `<small class="why">${esc(st.why)}</small>`}${foot ? `<small class="cf">${foot}</small>` : ''}</button>`;
  }
  function renderTray() {
    const P = G.players[ME], inc = R.income(G, ME), n = myTurn() ? G.plays : 0, x = myTurn() ? R.surcharge(G) : 0;
    const full = (n) => (n >= R.STORE ? ' class="full"' : '');
    $('#me').innerHTML = `<div class="big"><span title="Harvest (you can store ${R.STORE})"${full(P.g)}>${amt(P.g, 'h')}</span><span title="Stone (you can store ${R.STORE})"${full(P.s)}>${amt(P.s, 's')}</span></div>`
      + `<div class="plays">Cards ${'<i class="used"></i>'.repeat(Math.min(n, R.PLAYS))}${'<i></i>'.repeat(Math.max(0, R.PLAYS - n))}${x && n < R.MAX_PLAYS ? ` <span class="xtra">next +${amt(x, 'h')} +${amt(x, 's')}</span>` : ''}</div>`
      + `<div class="plays inc">Each season +${amt(inc.g, 'h')} +${amt(inc.s, 's')} · store ${R.STORE}</div>`;
    const refs = ['stake'].concat(P.hand.map((k, i) => i));
    $('#hand').innerHTML = refs.map((ref) => { const key = keyOf(ref); return cardHTML(ref, key, cardState(key)); }).join('');
    const any = myTurn() && refs.some((ref) => cardState(keyOf(ref)).ok);
    const end = $('#end'); end.disabled = !myTurn() || busy; end.classList.toggle('ready', myTurn() && !busy && (!any || G.plays >= R.PLAYS));
    $('#toss').disabled = !myTurn() || busy || !sel || sel.ref === 'stake' || G.tossed;
    $('#toss').textContent = G.tossed && myTurn() ? 'Tossed' : 'Toss card';
  }
  function hint() {
    let h;
    if (G.over) h = 'The game is over.';
    else if (!myTurn()) h = `<b>${esc(G.players[R.current(G)].name)}</b> is playing. Hover over or tap the island to look around.`;
    else if (busy) h = '…';
    else if (!sel && G.plays >= R.MAX_PLAYS) h = `That's the most cards in one turn. Press <b>End turn</b>.`;
    else if (!sel && G.plays >= R.PLAYS) { const x = R.surcharge(G); h = `You can keep going: your next card costs <b>${x} harvest and ${x} stone more</b> than it says. Or press <b>End turn</b>.`; }
    else if (!sel) {
      const n = R.PLAYS - G.plays, stake = cardState('stake').ok;
      h = `Your turn: ${plural(n, 'card')} at normal cost. Pick a card, then tap where it goes${stake ? '. <b>Stake</b> claims an empty block next to yours' : ''}.`;
    } else {
      const c = R.CARDS[sel.key], touch = !matchMedia('(hover: hover)').matches;
      if (c.target === 'plot') h = pending ? `Tap the same block again to play <b>${esc(c.name)}</b> there.` : `Tap a <b>lit block</b> to play ${esc(c.name)}${touch ? '' : ', or drag the card onto it'}. Tap the card again to put it back.`;
      else if (c.target === 'point') h = pending ? `Tap the same place again to play <b>${esc(c.name)}</b> there.` : `Tap the ground in or next to your land: the ring shows what ${esc(c.name)} moves. Rivers and summits follow the new ground.`;
      else h = `Tap <b>${esc(c.name)}</b> again to play it.`;
    }
    $('#hint').innerHTML = h;
  }
  function renderAll() { if (!G) return; renderScore(); renderTray(); hint(); updateFocus(true); layoutVars(); }

  /* ---------- the block card (hover, or tap on a touch screen) ---------- */
  function infoHTML(p, pt) {
    const L = G.L, y = R.plotYield(p), own = p.owner >= 0 ? G.players[p.owner] : null, st = R.standing(G);
    const tags = [p.home ? 'home' : '', p.locked && !p.home ? 'locked' : '', p.build && p.build !== 'home' ? `${R.CARDS[p.build].name.toLowerCase()}` : ''].filter(Boolean);
    let html = `<b class="t">${esc(blockName(p))}</b><div class="k">${own ? `Held by ${p.owner === ME ? 'you' : esc(own.name)}` : p.land < 15 ? 'Under water' : 'Empty block'}${tags.length ? ' · ' + esc(tags.join(', ')) : ''}</div>`;
    html += `<div class="yl"><span>${amt(y.g, 'h')}</span><span>${amt(y.s, 's')}</span><span class="k" style="font-size:12px">each season</span></div>`;
    const from = [p.river >= 3 ? 'a river' : '', p.rock >= 6 ? 'bare rock' : '', p.top >= 0 ? `ground up to ${metres(L.h[p.top])} m` : '', p.lake ? 'a lake' : ''].filter(Boolean);
    if (from.length) html += `<div class="more">Has ${esc(from.join(', '))}.</div>`;
    const g = G.regions[p.region], counts = G.players.map((P, k) => g.plots.filter((id) => G.plots[id].owner === k).length), lead = st.lead[p.region];
    html += `<div class="sub"><b>${esc(g.name)}</b>: ${plural(g.plots.length, 'block')}. ${lead >= 0 ? `${lead === ME ? 'You lead' : esc(G.players[lead].name) + ' leads'} it with ${counts[lead]} (+${R.LEAD} a season).` : counts.some((v) => v) ? 'Nobody leads it: a tie.' : 'Nobody holds any of it yet.'}`;
    if (G.summit[p.region] === p.id) html += ` <b>This block has its summit</b> (${metres(L.h[p.top])} m): +${R.SUMMIT} a season to whoever holds it.`;
    if (p.peak) html += ` Named peak: ${esc(p.peak.name)} (Beacon can claim it).`;
    html += '</div>';
    if (sel && R.CARDS[sel.key].target) {
      const c = R.CARDS[sel.key], t = c.target === 'plot' ? p.id : { x: pt.x, z: pt.z }, v = R.check(G, ME, sel.key, t);
      html += `<div class="verdict ${v.ok ? 'good' : 'bad'}">${esc(c.name)}: ${v.ok ? (matchMedia('(hover: hover)').matches ? 'click to play it here.' : pending ? 'tap again to play it here.' : 'tap to choose this spot.') : esc(v.why)}</div>`;
    }
    return html;
  }
  let lastInfo = '';
  function updateFocus(force) {
    const pt = focusPt, p = pt ? plotAtPt(pt) : null, id = p ? p.id : -1, c = sel ? R.CARDS[sel.key] : null;
    if (!force && id === focusPlot && !(c && c.target === 'point')) return;
    focusPlot = id;
    const el = $('#info');
    if (p && G.L.sea[LAND.cellAt(G.L, pt.x, pt.z)]) { el.classList.add('hide'); lastInfo = ''; }
    else if (p) { const h = infoHTML(p, pt); if (h !== lastInfo) { el.innerHTML = h; lastInfo = h; } el.classList.remove('hide'); }
    else { el.classList.add('hide'); lastInfo = ''; }
    if (c && c.target && myTurn() && !busy) {
      const t = c.target === 'plot' ? id : pt ? { x: pt.x, z: pt.z } : null, ok = t != null && t !== -1 && R.check(G, ME, sel.key, t).ok;
      const ids = targets(sel.key); board.candidates(ids);
      board.highlight(ids, c.target === 'plot' && id >= 0 ? id : null, ok);
      if (c.target === 'point' && pt) board.ring(pt.x, pt.z, c.brush[1], ok); else board.ring(null);
    } else { board.candidates(null); board.highlight(null); board.ring(null); }
  }

  /* ---------- names on the map: regions (with who leads them), summits, named peaks ---------- */
  const TRI = (c) => `<svg viewBox="0 0 17 15"><path d="M8.5 1.5 15.5 13.5h-14Z" fill="${c}" stroke="#0e0a16" stroke-width="2" stroke-linejoin="round"/></svg>`;
  function buildLabels() {
    const box = $('#labels'), L = G.L, N = L.N, st = R.standing(G); box.textContent = ''; labels = [];
    const add = (kind, cell, html, pri, lift, title) => {
      const el = document.createElement('div'); el.className = 'ml ' + kind; el.innerHTML = html; if (title) el.title = title; box.appendChild(el);
      const [x, z] = LAND.toWorld(L, cell % N, Math.floor(cell / N));
      labels.push({ el, kind, x, z, pri, lift, w: el.offsetWidth, h: el.offsetHeight, shown: true });
    };
    G.regions.forEach((g, r) => {
      if (!g.plots.length) return;
      const lead = st.lead[r];
      add('region', g.label, `${esc(g.name)}${lead >= 0 ? `<i style="--c:${G.players[lead].color}" title="${esc(G.players[lead].name)} leads"></i>` : ''}`, 0, 2.2);
      const s = G.summit[r]; if (s >= 0) { const p = G.plots[s]; add('sum', p.top, TRI(p.owner >= 0 ? G.players[p.owner].color : '#ffffff'), 1, 0.7); }
    });
    for (const pk of L.peaks) add('peak', pk.cell, esc(pk.name), 2, 3.3);
    labels.sort((a, b) => a.pri - b.pri);
  }
  const placed = [];
  function placeLabels() {
    const W = innerWidth, H = innerHeight; placed.length = 0;
    for (const l of labels) {
      const p = S.toScreen([l.x, ink.heightAt(l.x, l.z) + l.lift, l.z]);
      const x = p.x - l.w / 2, top = p.y - (l.kind === 'region' ? l.h / 2 : l.h);
      let ok = p.on && x > -l.w && x < W && top > -l.h && top < H;
      if (ok) for (const q of placed) if (x < q[2] && x + l.w > q[0] && top < q[3] && top + l.h > q[1]) { ok = false; break; }
      if (ok) placed.push([x - 3, top - 2, x + l.w + 3, top + l.h + 2]);
      if (ok !== l.shown) { l.el.style.visibility = ok ? '' : 'hidden'; l.shown = ok; }
      if (ok) l.el.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`;
    }
  }

  /* ---------- playing a card, and showing what it did ---------- */
  function worldOf(ev) {
    const c = R.CARDS[ev.key];
    if (c.target === 'plot') { const p = G.plots[ev.target], [x, z] = LAND.toWorld(G.L, p.cx, p.cy); return [x, ink.heightAt(x, z) + 2, z]; }
    if (c.target === 'point') return [ev.target.x, ink.heightAt(ev.target.x, ev.target.z) + 2, ev.target.z];
    return null;
  }
  function floatAtWorld(w, text, kind) { const s = S.toScreen(w); if (s.on) AK.floatText(s.x, s.y, text, kind); }
  function floatAtRow(pi, text, kind) { const el = document.querySelector(`.prow[data-p="${pi}"]`); if (!el) return; const r = el.getBoundingClientRect(); AK.floatText(r.right - 30, r.top + r.height / 2, text, kind); }
  function rewardWords(r) { return [r.p ? `+${plural(r.p, 'point')}` : '', r.g ? `+${r.g} harvest` : '', r.s ? `+${r.s} stone` : '', r.cards ? `+${r.cards} cards` : ''].filter(Boolean).join(', '); }
  function describe(ev) {
    const c = R.CARDS[ev.key], who = ev.pi === ME ? 'You' : G.players[ev.pi].name, r = rewardWords(ev.reward || {});
    let t;
    if (c.target === 'plot') {
      const nm = blockName(G.plots[ev.target]);
      if (ev.key === 'seize') t = `${who} took ${nm} from ${ev.from === ME ? 'you' : G.players[ev.from].name}`;
      else if (ev.key === 'fence') t = `${who} fenced ${nm}: it is locked now`;
      else if (c.kind === 'Build') t = `${who} built a ${c.name.toLowerCase()} on ${nm}`;
      else t = `${who} claimed ${nm}${ev.key === 'stake' ? '' : ` with ${c.name}`}`;
    } else if (c.target === 'point') { const p = plotAtPt(ev.target); t = `${who} played ${c.name}${p ? ` in ${blockName(p)}` : ''}`; }
    else t = `${who} played ${c.name}`;
    return t + (r ? ` (${r})` : '') + '.';
  }
  // a shape card: the ground rises or sinks over a moment, then rivers, lakes and borders are redrawn
  function animateGround(before, token) {
    const L = G.L, after = L.h.slice(), idx = [];
    for (let i = 0; i < after.length; i++) if (before[i] !== after[i]) idx.push(i);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, D = reduce ? 1 : 850 * pace.k + 1, t0 = performance.now();
    return new Promise((res) => {
      const step = (now) => {
        if (token !== runId) return res();
        const t = Math.min(1, (now - t0) / D), e = t * t * (3 - 2 * t);
        for (const i of idx) L.h[i] = before[i] + (after[i] - before[i]) * e;
        ink.live(L);
        if (t < 1) requestAnimationFrame(step); else { L.h.set(after); res(); }
      };
      requestAnimationFrame(step);
    });
  }
  async function playAndShow(pi, ref, target, token) {
    const sum0 = G.summit.map((s) => (s >= 0 ? G.plots[s].owner : -1)), sumBlock = G.summit.slice(), inc0 = R.income(G, ME), lead0 = R.standing(G).lead;
    const res = R.play(G, pi, ref, target); if (!res.ok) return res;
    const ev = res.ev, c = R.CARDS[ev.key];
    if (c.target === 'point') { await animateGround(ev.before, token); if (token !== runId) return res; ink.build(G.L, false); }
    board.refresh(G); buildLabels(); renderAll();
    const w = worldOf(ev), r = rewardWords(ev.reward || {});
    if (w) floatAtWorld(w, c.name + (r ? ` ${r}` : ''), pi === ME ? 'good' : ev.key === 'seize' && ev.from === ME ? 'bad' : '');
    else floatAtRow(pi, `${c.name}: ${r}`, pi === ME ? 'good' : '');
    if (pi !== ME) AK.toast(describe(ev), ev.key === 'seize' && ev.from === ME ? 'bad' : '', 5000);
    // what moved because of it: summits that changed hands, regions that changed leader, and your income
    G.summit.forEach((s, k) => {
      const o = s >= 0 ? G.plots[s].owner : -1;
      if (s !== sumBlock[k] && c.target === 'point') AK.toast(`The summit of ${G.regions[k].name} moved to ${blockName(G.plots[s])}${o >= 0 ? `, held by ${o === ME ? 'you' : G.players[o].name}` : ''}.`, o === ME ? 'good' : sum0[k] === ME ? 'bad' : '', 6000);
    });
    const lead1 = R.standing(G).lead;
    lead1.forEach((l, k) => { if (l !== lead0[k] && (l === ME || lead0[k] === ME)) AK.toast(l === ME ? `You lead ${G.regions[k].name} now (+${R.LEAD} a season).` : `You no longer lead ${G.regions[k].name}.`, l === ME ? 'good' : 'bad', 6000); });
    const inc1 = R.income(G, ME);
    if (c.target === 'point' && (inc1.g !== inc0.g || inc1.s !== inc0.s)) AK.toast(`Your land now makes ${inc1.g} harvest and ${inc1.s} stone a season (was ${inc0.g} and ${inc0.s}).`, inc1.g + inc1.s >= inc0.g + inc0.s ? 'good' : 'bad', 6000);
    return res;
  }
  async function tryPlay(ref, target) {
    if (busy || !myTurn()) return;
    const key = keyOf(ref), v = R.check(G, ME, key, target);
    if (!v.ok) { AK.toast(v.why, 'bad', 3500); return; }
    busy = true; select(null);
    await playAndShow(ME, ref, target, runId);
    busy = false; renderAll();
  }

  /* ---------- whose turn: the computer players play one card at a time so you can watch ---------- */
  async function run() {
    const token = runId;
    while (G && !G.over && token === runId) {
      const pi = R.current(G);
      if (!G.players[pi].cpu) { busy = false; renderAll(); AK.toast(`Season ${G.round}: your turn.`, '', 3000); return; }
      busy = true; renderAll();
      await sleep(450); if (token !== runId) return;
      for (let k = 0; k < R.MAX_PLAYS; k++) {
        const ch = R.cpuChoose(G, pi); if (!ch) break;
        const r = await playAndShow(pi, ch.ref, ch.target, token); if (token !== runId) return; if (!r.ok) break;
        await sleep(600); if (token !== runId) return;
      }
      R.cpuToss(G, pi);
      await endTurn(token);
    }
    if (G && G.over && token === runId) { busy = false; renderAll(); finishScreen(); }
  }
  async function endTurn(token) {
    const rep = R.endTurn(G);
    if (!rep) return;
    board.refresh(G); buildLabels(); renderAll();
    rep.players.forEach((x) => floatAtRow(x.pi, `+${x.p} points`, x.pi === ME ? 'good' : ''));
    const me = rep.players[ME], leads = rep.lead.filter((v) => v === ME).length, sums = rep.summit.filter((v) => v === ME).length;
    const over = [me.lostG ? `${me.lostG} harvest` : '', me.lostS ? `${me.lostS} stone` : ''].filter(Boolean).join(' and ');
    const sold = over ? ` Your stores were full: ${over} ${me.sold ? `sold for ${plural(me.sold, 'point')}` : `didn't fit (${R.SELL} sell for a point)`}.` : '';
    AK.toast(`End of season ${rep.round}. You lead ${plural(leads, 'region')} and hold ${plural(sums, 'summit')}. Your land made ${me.g} harvest and ${me.s} stone.${sold} +${plural(me.p, 'point')} in all.`, 'good', 8000);
    await sleep(1700); void token;
  }
  async function humanEnd() {
    if (!myTurn() || busy) return;
    select(null); busy = true;
    const token = runId;
    await endTurn(token); if (token !== runId) return;
    run();
  }

  /* ---------- picking cards and places ---------- */
  function select(ref) {
    pending = null;
    sel = ref == null ? null : { ref, key: keyOf(ref) };
    renderTray(); hint(); updateFocus(true);
  }
  function clickCard(ref) {
    if (!myTurn() || busy) { AK.toast(G.over ? 'The game is over.' : 'Wait for your turn.', 'bad', 2500); return; }
    const key = keyOf(ref), st = cardState(key);
    if (!st.ok) { AK.toast(st.why, 'bad', 3500); return; }
    if (sel && sel.ref === ref) { if (!R.CARDS[key].target) { tryPlay(ref, null); return; } select(null); return; }
    select(ref);
  }
  const hand = $('#hand'), view = $('#view');
  hand.addEventListener('click', (e) => {
    const b = e.target.closest('.gcard'); if (!b || suppressClick) return;
    const ref = b.dataset.ref === 'stake' ? 'stake' : +b.dataset.ref; clickCard(ref);
  });
  // drag a card onto the map
  hand.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.gcard'); if (!b || busy || !myTurn()) return;
    drag = { ref: b.dataset.ref === 'stake' ? 'stake' : +b.dataset.ref, x: e.clientX, y: e.clientY, el: b, on: false, id: e.pointerId };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 14 || drag.y - e.clientY < 8) return;
      const key = keyOf(drag.ref); if (!R.CARDS[key].target || !cardState(key).ok) { drag = null; return; }
      drag.on = true; if (!sel || sel.ref !== drag.ref) select(drag.ref);
      ghost = drag.el.cloneNode(true); ghost.classList.add('ghost'); ghost.removeAttribute('aria-pressed'); document.body.appendChild(ghost);
    }
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    hoverScreen = { x: e.clientX, y: e.clientY - 30 };
  });
  const dropEnd = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on) return;
    if (ghost) { ghost.remove(); ghost = null; }
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
    const over = document.elementFromPoint(e.clientX, e.clientY);
    if (e.type === 'pointerup' && over && view.contains(over)) { const pt = ink.pick(e.clientX, e.clientY - 30); if (pt) tryPlay(d.ref, targetFor(keyOf(d.ref), pt)); }
    if (e.pointerType !== 'mouse') hoverScreen = null;
  };
  addEventListener('pointerup', dropEnd); addEventListener('pointercancel', dropEnd);
  // taps on the island: with no card chosen they show the block card; with one they play it (twice on a touch screen)
  const ptrs = new Set(); let down = null;
  view.addEventListener('pointerdown', (e) => { ptrs.add(e.pointerId); down = ptrs.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  view.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !drag) hoverScreen = { x: e.clientX, y: e.clientY }; });
  view.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !drag) hoverScreen = null; });
  const lift = (e) => {
    ptrs.delete(e.pointerId);
    if (e.type !== 'pointerup' || !down) return;
    const d = down; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 700) return;
    tap(e.clientX, e.clientY, e.pointerType === 'mouse');
  };
  view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);
  function tap(x, y, mouse) {
    const pt = ink.pick(x, y);
    if (!mouse) tapped = pt;
    if (!pt || !sel || !myTurn() || busy) { pending = null; hint(); updateFocus(true); return; }
    const c = R.CARDS[sel.key]; if (!c.target) return;
    const target = targetFor(sel.key, pt);
    if (!mouse) {
      const same = pending && (c.target === 'plot' ? pending.target === target : Math.hypot(pending.target.x - pt.x, pending.target.z - pt.z) < c.brush[1] * 0.6);
      if (!same) { pending = { target, pt }; tapped = pt; hint(); updateFocus(true); return; }
    }
    const t = !mouse && c.target === 'point' ? pending.target : target;
    pending = null; tapped = null;
    tryPlay(sel.ref, t);
  }
  $('#end').onclick = humanEnd;
  $('#toss').onclick = () => {
    if (!sel || sel.ref === 'stake') return;
    const name = R.CARDS[sel.key].name, r = R.toss(G, ME, sel.ref);
    if (!r.ok) { AK.toast(r.why, 'bad', 3000); return; }
    AK.toast(`You tossed ${name}. You draw back up to ${R.HAND} cards at the end of your turn.`, '', 4000);
    select(null);
  };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (document.querySelector('.overlay')) return; select(null); }
  });

  /* ---------- rules, new game, the end ---------- */
  function overlay(html, onClose) {
    const o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(o);
    const close = () => { o.remove(); if (onClose) onClose(); };
    o.addEventListener('click', (e) => { if (e.target === o) close(); });
    o.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    const first = o.querySelector('button'); if (first) first.focus();
    return { el: o, close };
  }
  function rulesHTML() {
    const k = (kind, text) => `<div style="--kc:${KIND[kind].color}"><b>${kind}</b>${text}</div>`;
    return `<h1>Watershed</h1>
      <p>Ten seasons on one island against three rivals. Claim land, build on it, and move the ground itself. Most points at the end wins; a tie goes to whoever holds more blocks, then the highest ground. There is always one winner.</p>
      <h2>Your turn</h2>
      <ul><li>Play <b>2 cards</b> at their normal cost. Pick a card, then tap where it goes, or drag it onto the island.</li>
      <li>You can play more, up to ${R.MAX_PLAYS}, if you can pay: each extra card costs ${R.EXTRA} harvest and ${R.EXTRA} stone more than the one before. Rich land means more actions.</li>
      <li>Claiming gets dearer as you grow: Stake, Pioneer and Seize cost 1 more harvest for every ${R.GROW} blocks you hold.</li>
      <li><b>Stake</b> is always in your hand: claim an empty block next to yours, once a turn.</li>
      <li>You can toss one card a turn. You draw back up to ${R.HAND} cards when your turn ends.</li></ul>
      <h2>Paying for cards</h2>
      <p>Cards cost harvest ${ICON.h} and stone ${ICON.s}. At the end of every season your blocks produce them: fields, forest and <b>rivers</b> give harvest; <b>bare rock</b> and high ground give stone. Mills and quarries add more. You can store ${R.STORE} of each; at the harvest, whatever doesn't fit is sold, 1 point for every ${R.SELL}. Hover over or tap a block to see what it makes.</p>
      <h2>Scoring, every season</h2>
      <ul><li><b>Lead a region</b> (hold more of its blocks than anyone else): +${R.LEAD} points.</li>
      <li><b>Hold its summit</b>, the block with its highest ground (the ▲ on the map): +${R.SUMMIT} point.</li>
      <li>Many cards also pay points straight away, and spare harvest and stone sell for points.</li></ul>
      <div class="kinds">${k('Claim', 'Take empty land, seize a rival’s block next to yours, or fence your own so nobody can take it.')}${k('Build', 'Mills on rivers, quarries on rock, monuments for points. A monument locks its block.')}${k('Shape', 'Raise, dig, dam, cut or level the ground in or next to your land. Rivers re-route, lakes fill, summits move.')}${k('Gain', 'Harvest, stone or more cards.')}</div>
      <p>Homes, fenced blocks and monuments are <b>locked</b>: they can't be taken and their ground can't move.</p>
      <div class="go-row"><button class="btn go big" data-close>Play</button></div>`;
  }
  function showRules() { const o = overlay(rulesHTML()); o.el.querySelector('[data-close]').onclick = o.close; }
  function finishScreen() {
    const st = R.standing(G), w = G.players[G.winner], tie = G.players[G.rank[0]].p === G.players[G.rank[1]].p;
    const rows = G.rank.map((k, n) => `<div class="${n ? '' : 'win'}"><span>${n + 1}.</span><i class="dot" style="--c:${G.players[k].color}"></i><span>${esc(G.players[k].name)}</span><span>${amt(G.players[k].p, 'p')}</span><small>${plural(st.blocks[k], 'block')}</small></div>`).join('');
    const o = overlay(`<h1>${G.winner === ME ? 'You win!' : `${esc(w.name)} wins`}</h1>
      <p>${tie ? 'Level on points: the tie went to whoever held more blocks, then the highest ground.' : `${G.winner === ME ? 'You' : esc(w.name)} finished ${G.players[G.rank[0]].p - G.players[G.rank[1]].p} points ahead.`}</p>
      <div class="rank">${rows}</div>
      <div class="go-row"><button class="btn go big" data-new>New island</button><button class="btn big" data-same>Play this island again</button><button class="btn big" data-look>Look at the island</button></div>`);
    o.el.querySelector('[data-new]').onclick = () => { o.close(); startGame(randomSeed()); };
    o.el.querySelector('[data-same]').onclick = () => { o.close(); startGame(G.seed); };
    o.el.querySelector('[data-look]').onclick = o.close;
  }
  const randomSeed = () => 1 + Math.floor(Math.random() * 99998);
  $('#rulesBtn').onclick = showRules;
  $('#newBtn').onclick = () => {
    if (G && G.over) { startGame(randomSeed()); return; }
    const o = overlay(`<h1>New game?</h1><p>This game ends and a new island rises.</p><div class="go-row"><button class="btn go big" data-yes>New island</button><button class="btn big" data-same>Restart this island</button><button class="btn big" data-no>Keep playing</button></div>`);
    o.el.querySelector('[data-yes]').onclick = () => { o.close(); startGame(randomSeed()); };
    o.el.querySelector('[data-same]').onclick = () => { o.close(); startGame(G.seed); };
    o.el.querySelector('[data-no]').onclick = o.close;
  };

  /* ---------- start, layout and the frame loop ---------- */
  function layoutVars() {
    const r = $('#tray').getBoundingClientRect(), t = $('#score').getBoundingClientRect();
    document.body.style.setProperty('--trayH', Math.round(r.height) + 'px');
    document.body.style.setProperty('--topH', Math.round(t.bottom) + 'px');
  }
  function frame() {
    const portrait = innerWidth < innerHeight;
    S.controls.target.set(0, 0, 0); S.camera.position.set(0, 74, 66); // the same view every game
    S.fit(G.L.size * (portrait ? 0.43 : 0.54));
    // nudge the island up so the hand along the bottom covers less of it
    const off = portrait ? 10 : 12; S.controls.target.z += off; S.camera.position.z += off; S.controls.update();
  }
  function startGame(seed) {
    runId++; busy = false; sel = null; pending = null; tapped = null;
    store.set('seed', seed);
    G = R.newGame(seed);
    ink.build(G.L, false); board.refresh(G);
    buildLabels(); renderAll(); frame();
    if (!store.get('seen', false)) { store.set('seen', true); const o = overlay(rulesHTML(), () => run()); o.el.querySelector('[data-close]').onclick = o.close; }
    else run();
  }
  addEventListener('resize', () => { S.resize(); layoutVars(); });
  function loop(now) {
    requestAnimationFrame(loop);
    const scr = hoverScreen;
    const pt = scr ? ink.pick(scr.x, scr.y) : pending ? pending.pt : tapped;
    const moved = (pt && !focusPt) || (!pt && focusPt) || (pt && focusPt && Math.hypot(pt.x - focusPt.x, pt.z - focusPt.z) > 0.15);
    if (moved) { focusPt = pt; updateFocus(false); }
    board.pulse(now / 1000);
    S.controls.update(); S.K.render(S.renderer, S.scene, S.camera, now / 1000);
    placeLabels();
  }
  ink.show(true);
  S.scene.fog = new THREE.Fog('#28598a', 300, 900); // the whole island stays clear even when a narrow screen pulls the camera back
  startGame(store.get('seed', 7));
  $('#loading').remove();
  requestAnimationFrame(loop);
  window.WS = { pace, get G() { return G; }, S, ink, board, startGame, select, tryPlay, clickCard, humanEnd, targets, cardState, get busy() { return busy; } };
};
