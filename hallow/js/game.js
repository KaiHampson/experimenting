/* game.js: Hallow's page. The island runs in real time; you are the golden god and three computer gods act at the
   same moment. Each season is a 60-second phase: when it ends, every village pays its gods praise by how happy their
   believers are. Use the three powers (Bless, Curse, Speak) and the cards in your hand, but only where your believers
   live: the map dims everywhere else. Press Done when you have nothing more to do; when every god is done, the season
   hurries to its end. The clock waits for you: every season opens stopped, with a report on the last one, and it
   stops by itself when something needs you (harm gathering over your people, a wish, sickness, hunger, nature).
   The prayer list down the left keeps what your people need most in order. A classic script (so the page also opens from file://): index.html imports three.js as a module
   and calls HALLOW_APP(THREE, { mergeGeometries, OrbitControls }). */
window.HALLOW_APP = function (THREE, libs) {
  'use strict';
  const { mergeGeometries, OrbitControls } = libs;
  const LAND = window.LAND, SIM = window.SIM, AK = window.ARTKIT, esc = AK.esc, $ = (s) => document.querySelector(s);
  AK.injectUI();
  const store = { get(k, d) { try { const v = localStorage.getItem('hallow.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('hallow.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
  const ME = 0;

  /* ---------- the stage ---------- */
  const S = AK.stage(THREE, { mergeGeometries, OrbitControls }, { el: $('#three'), backdrop: 'plain', background: '#28598a', camera: [0, 40, 36], fov: 34 });
  for (const o of S.scene.children.slice()) if (o.isLight) S.scene.remove(o);
  S.camera.far = 1200; S.camera.updateProjectionMatrix();
  Object.assign(S.controls, { minDistance: 7, maxDistance: 240, screenSpacePanning: false, maxPolarAngle: Math.PI * 0.46, zoomSpeed: 1.1 });
  const ctx = { THREE, S, LAND, V: window.TERRAIN3D(THREE), mergeGeometries, inkPx: 1.1, noTrees: true, noFlags: true, tool: () => 'look', changed() {} };
  const ink = window.TERRAIN_STYLES.ink(ctx), view = window.HALLOW_VIEW(ctx, ink);

  /* ---------- words and icons ---------- */
  const P = (d, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = {
    praise: P('M12 1.8 14.6 8.6 21.8 9.2 16.2 13.9 18 21 12 17.1 6 21 7.8 13.9 2.2 9.2 9.4 8.6Z', 'pr'),
    food: P('M11.2 23V8h1.6v15ZM12 1.5c1.6 1.4 2.3 3.2 0 5.6-2.3-2.4-1.6-4.2 0-5.6ZM7.5 6.8c2.1.3 3.6 1.6 3.8 4.3-2.4-.2-3.8-1.6-3.8-4.3ZM16.5 6.8c-2.1.3-3.6 1.6-3.8 4.3 2.4-.2 3.8-1.6 3.8-4.3ZM7.5 12.3c2.1.3 3.6 1.6 3.8 4.3-2.4-.2-3.8-1.6-3.8-4.3ZM16.5 12.3c-2.1.3-3.6 1.6-3.8 4.3 2.4-.2 3.8-1.6 3.8-4.3Z', 'fo'),
    water: P('M12 2.5C8 8 5.5 11.4 5.5 14.6a6.5 6.5 0 0 0 13 0C18.5 11.4 16 8 12 2.5Z', 'wa'),
    home: P('M12 2.8 21.5 11h-3v9.5h-13V11h-3Z', 'ho'),
    safe: P('M12 2.5 20 5.5V12c0 5-3.6 8.2-8 9.5C7.6 20.2 4 17 4 12V5.5Z', 'sa'),
    wonder: P('M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8ZM19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9Z', 'wo'),
    wood: P('M3 9.5h15a3 3 0 0 1 0 6H3a3 3 0 0 1 0-6ZM18 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'wd'),
    people: P('M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM6 21v-5a6 6 0 0 1 12 0v5Z', 'pe'),
  };
  const NEEDS = [['food', 'Fed'], ['water', 'Water'], ['home', 'A home'], ['safe', 'Safe and well'], ['wonder', 'Wonder']];
  const pr = (n) => `${n}${ICON.praise}<span class="sr"> praise</span>`;
  const GODS = SIM.GODS, gname = (g) => (g === ME ? 'You' : GODS[g].name), gdot = (g) => `<i class="dot" style="--c:${GODS[g].color}"></i>`;
  const KIND = {
    Power: { color: '#fff1a8', glyph: 'M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8Z' },
    Village: { color: '#ffcf6e', glyph: 'M12 2.8 21.5 11h-3v9.5h-13V11h-3Z' },
    Earth: { color: '#d7b48a', glyph: 'M1.5 20.5 8.5 7l4 6.5 3-4.5 7 11.5Z' },
    Sky: { color: '#9fd3ff', glyph: 'M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 18.5Z' },
    Life: { color: '#a6e88f', glyph: 'M20.5 3.5C11 3.5 4.5 8 4.5 15c0 1.6.4 3.2 1.2 4.6L3.5 21.8l1.4 1.4 2.3-2.3c1.3.7 2.7 1 4.3 1 6.9 0 9-8.4 9-18.4Z' },
    Wrath: { color: '#ff9aa8', glyph: 'M12 2 14 8.5 20.5 6 16.5 11.5 22 15 15.2 15.4 15 22 12 16.4 9 22 8.8 15.4 2 15 7.5 11.5 3.5 6 10 8.5Z' },
  };
  const TGT = { area: 'Tap a place near your believers.', point: 'Tap a place near your believers.', village: 'Tap a village where your believers live.', person: 'Tap one of the little people.', line: 'Drag a line across the land.' };
  const defOf = (key) => SIM.POWERS[key] || SIM.CARDS[key];
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + 's'}`;
  const seasonName = (ph) => `${SIM.SEASONS[ph % 4]}, year ${Math.floor(ph / 4) + 1}`;

  /* ---------- game state ---------- */
  let W = null, acc = 0, ff = false, paused = false, sel = null, hoverPt = null, hoverKey = '', tapPend = null, lineDraw = null, focus = null, lastFocusDraw = 0;
  let labels = new Map(), gLabels = new Map(), msgs = { conv: [0, 0], lost: {}, t: 0 }, banner = null, maskSum = -1, lastHUD = 0;
  // the clock waits for you: stop holds a card (the season's report, or alerts) and keeps the clock stopped until Play
  let spd = store.get('spd', 1), stops = store.get('stops', 1), stop = null, rep = null, lastPay = null, lastHand = [], alerted = null, lastWatch = 0, lastPray = 0, praySig = '';
  const TUT_SEED = 5, TUT = window.HALLOW_TUT;
  function newGame(seed, tut) {
    W = SIM.newWorld(tut ? TUT_SEED : seed);
    if (tut) {
      // the tutorial's island: a fixed map, a fixed hand, a little more praise, and the clock held until the lessons end
      const me = W.gods[ME], v = W.villages[me.shrine.v];
      W.discard.push(...me.hand.filter((k) => k !== 'outpost'));
      me.hand = ['harvest_feast', 'road', 'rain', 'outpost']; me.praise = 16; v.food = Math.max(v.food, 12);
      W.hold = true;
    }
    acc = 0; ff = false; sel = null; focus = null; tapPend = null; lineDraw = null; stop = null; paused = false; lastPay = null; praySig = '';
    for (const [, l] of labels) l.el.remove(); labels.clear();
    for (const [, l] of gLabels) l.remove(); gLabels.clear();
    $('#stop').classList.add('hide');
    newSeason();
    view.setWorld(W); view.setMask(null); view.preview(null);
    $('#loading').classList.add('hide');
    goHome(true);
    renderHand(); renderHUD(true); hint();
    W.events.length = 0;
    if (TUT) { if (tut) TUT.start(window.HALLOW); else TUT.stop(); }
    if (tut) showBanner(seasonName(0), 'Season 1 of ' + SIM.PHASES);
    else openingCard();
    renderPrayers(true);
  }
  const home = () => { const sh = W.gods[ME].shrine; const v = W.villages[sh.v]; return v && v.alive ? v : sh; };
  // look at a place from a little behind it, so it sits low on the screen, clear of the cards along the top
  function lookAt(x, z, off) {
    const t = S.controls.target, f = new THREE.Vector3(-off.x, 0, -off.z).normalize().multiplyScalar(Math.min(6, off.length() * 0.14));
    t.set(x + f.x, view.heightAt(x + f.x, z + f.z), z + f.z); S.camera.position.copy(t).add(off); S.controls.update();
  }
  function goHome(snap) {
    const h = home(), t = S.controls.target;
    const off = snap ? new THREE.Vector3(0, 30, 27) : S.camera.position.clone().sub(t).setLength(Math.min(30, S.camera.position.distanceTo(t)));
    lookAt(h.x, h.z, off);
  }
  function wholeIsland() { const t = S.controls.target; t.set(0, 0, 0); S.camera.position.set(0, 120, 96); S.controls.update(); }

  /* ---------- the scores, the clock and the season banner ---------- */
  function renderHUD(force) {
    const now = performance.now(); if (!force && now - lastHUD < 250) return; lastHUD = now;
    const bel = SIM.believers(W), fc = SIM.forecast(W);
    $('#season').textContent = `${SIM.SEASONS[W.season]} · ${Math.min(W.phase + 1, SIM.PHASES)} of ${SIM.PHASES}`;
    const left = Math.max(0, SIM.PHASE - W.phaseT);
    $('#clock').style.width = (100 * left) / SIM.PHASE + '%';
    $('#secs').textContent = W.over ? 'over' : W.hold ? 'waiting' : paused ? 'stopped' : ff ? 'hurrying on…' : Math.ceil(left) + 's';
    $('#rows').innerHTML = W.gods.map((G, g) => `<div class="prow ${g === ME ? 'me' : ''}" style="--c:${G.color}">${gdot(g)}<span class="nm">${esc(gname(g))}${g === ME ? '' : `<small>${G.done ? 'done' : 'acting'}</small>`}</span><span class="pts">${pr(Math.round(G.praise))}</span><span class="res">${ICON.people}${bel[g]} believers${W.over ? "" : ` · +${fc[g]} due`}</span></div>`).join('');
    const me = W.gods[ME];
    $('#me').innerHTML = `<span class="big">${pr(Math.round(me.praise))}</span><span class="inc">${W.over ? 'final praise' : `+${fc[ME]} due at season's end`}</span>`;
    const done = $('#done');
    done.textContent = W.over ? 'Game over' : me.done ? (ff ? 'Hurrying…' : 'Not done yet') : 'Done';
    done.classList.toggle('ready', !me.done && !W.over);
    done.title = me.done ? 'Take back Done and keep acting' : 'Done for this season: when every god is done, the season hurries to its end (Enter)';
    $('#pause').innerHTML = paused ? `${PLAYI}Play` : `${PAUSEI}Pause`;
    $('#pause').classList.toggle('go', paused);
    for (const b of document.querySelectorAll('#speed [data-spd]')) b.classList.toggle('on', +b.dataset.spd === spd);
    $('#stopsBtn').classList.toggle('on', !!stops); $('#stopsBtn').setAttribute('aria-pressed', stops ? 'true' : 'false');
    if (stop) drawStop();
    // the powers' prices change as you use them
    for (const b of document.querySelectorAll('#powers .pw')) { const k = b.dataset.key, c = SIM.costOf(W, ME, k, null); b.querySelector('em').innerHTML = pr(c); const off = me.praise < c || W.over; b.classList.toggle('off', off); }
    for (const b of document.querySelectorAll('#hand .gcard')) { const k = b.dataset.key, off = me.praise < defOf(k).cost || W.over; b.classList.toggle('off', off); const w = b.querySelector('.why'); if (w) w.textContent = off && !W.over ? `Needs ${defOf(k).cost} praise` : ''; }
  }
  function showBanner(title, sub) {
    const el = $('#banner'); el.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(banner); banner = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /* ---------- the hand: three powers and your cards ---------- */
  function cardHTML(key, power) {
    const d = defOf(key), k = KIND[power ? 'Power' : d.kind];
    return AK.cardHTML({ cls: power ? 'pw' : '', color: k.color, glyph: k.glyph, kind: power ? '' : d.kind, cost: '', title: d.name, text: power ? d.short : d.text, attrs: `data-key="${key}" role="button" tabindex="0" aria-pressed="${sel && sel.key === key ? 'true' : 'false'}"` })
      .replace('<em></em>', `<em>${pr(power ? SIM.costOf(W, ME, key, null) : d.cost)}</em>`)
      .replace('</p>', '</p><small class="why"></small>');
  }
  function renderHand() {
    $('#powers').innerHTML = ['bless', 'curse', 'speak'].map((k) => cardHTML(k, true)).join('');
    const hand = W.gods[ME].hand;
    $('#hand').innerHTML = hand.length ? hand.map((k) => cardHTML(k, false)).join('') : '<p class="empty">No cards. You draw 3 at the start of each season.</p>';
    for (const el of document.querySelectorAll('#powers .gcard, #hand .gcard')) {
      el.title = defOf(el.dataset.key).text; el.addEventListener('click', () => choose(el.dataset.key));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(el.dataset.key); } });
    }
    renderHUD(true); layout();
  }
  function choose(key) {
    if (!W || W.over) return;
    if (sel && sel.key === key) return cancel();
    const d = defOf(key);
    const cost = SIM.costOf(W, ME, key, null);
    if (W.gods[ME].praise < cost) { AK.toast(`${d.name} needs ${cost} praise. Happy believers give more at the end of each season.`, 'bad', 3500); return; }
    if (!d.target) { act(key, null); return; }
    sel = { key, d };
    S.controls.enableRotate = d.target !== 'line'; S.controls.enablePan = d.target !== 'line';
    maskSum = -1; refreshMask();
    for (const el of document.querySelectorAll('#powers .gcard, #hand .gcard')) el.setAttribute('aria-pressed', el.dataset.key === key ? 'true' : 'false');
    hint(); updatePreview();
  }
  function cancel() {
    sel = null; tapPend = null; lineDraw = null;
    S.controls.enableRotate = true; S.controls.enablePan = true;
    view.setMask(null); view.preview(null);
    for (const el of document.querySelectorAll('#powers .gcard, #hand .gcard')) el.setAttribute('aria-pressed', 'false');
    hint();
  }
  // keep the dimming in step with where you can act (it changes as people move and convert)
  function refreshMask() {
    if (!sel) return;
    const m = W.infl[ME]; let s = 0; for (let i = 0; i < m.length; i += 7) s += m[i] * (i % 97);
    if (s === maskSum) return; maskSum = s;
    view.setMask(Uint8Array.from(m));
  }
  function act(key, target) {
    const r = SIM.cast(W, ME, key, target);
    if (!r.ok) { AK.toast(r.why, 'bad', 3500); return false; }
    const d = defOf(key);
    if (SIM.CARDS[key]) cancel(); else { tapPend = null; view.preview(null); updatePreview(); }
    if (W.gods[ME].done) W.gods[ME].done = false;
    renderHand(); hint();
    void d;
    return true;
  }
  /* ---------- the clock waits for you: the stop card ---------- */
  const PLAYI = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5Z" style="fill:var(--ink);stroke:none"/></svg>';
  const PAUSEI = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4ZM13.5 4.5h4v15h-4Z" style="fill:var(--ink);stroke:none"/></svg>';
  const tutOn = () => !!(TUT && TUT.active());
  function newSeason() {
    rep = { lines: [], conv: [0, 0], died: {}, born: 0, bel: W ? SIM.believers(W)[ME] : 0 };
    alerted = { sick: new Set(), food: new Set() };
    lastHand = W ? W.gods[ME].hand.slice() : [];
  }
  // note something for the season's report: the same line twice is counted, not repeated
  function note(text, cls, at) {
    const l = rep.lines.find((x) => x.text === text);
    if (l) l.n++; else if (rep.lines.length < 40) rep.lines.push({ text, cls: cls || '', at, n: 1 });
  }
  // stop the clock and show (or add to) the card
  function hold(card) {
    if (stop && stop.kind === 'alert' && card.kind === 'alert') { for (const it of card.items) if (!stop.items.some((x) => x.key && x.key === it.key)) stop.items.push(it); stop.title = `${stop.items.length} things need you`; }
    else stop = card;
    paused = true; cancelHover(); drawStop(true); renderHUD(true);
  }
  const HEAD = { gather: 'Harm is gathering', sick: 'Sickness', food: 'Hunger', wish: 'A wish', nature: 'Nature strikes' };
  function alertMe(key, text, cls, at, extra) {
    if (!stops || !W || W.over || tutOn()) return false;
    hold({ kind: 'alert', kicker: 'The clock has stopped', title: HEAD[key.replace(/[^a-z].*$/, '').replace(/^nature.*/, 'nature')] || 'Something needs you', items: [{ key, text, cls, at, extra }] });
    return true;
  }
  function playOn() {
    if (!W) return;
    stop = null; paused = false;
    $('#stop').classList.add('hide');
    renderHUD(true);
  }
  let stopSig = '';
  function drawStop(force) {
    const el = $('#stop');
    if (!stop) { el.classList.add('hide'); return; }
    const items = stop.items.slice(0, 9).map((it, i) => {
      const text = typeof it.text === 'function' ? it.text() : it.text;
      return `<li class="${it.cls || ''}"><span>${text}${it.n > 1 ? ` <b class="x">×${it.n}</b>` : ''}${it.extra ? `<small>${it.extra}</small>` : ''}</span>${it.at ? `<button class="btn small" data-show="${i}">Show me</button>` : ''}</li>`;
    }).join('');
    const html = `<div class="sk">${esc(stop.kicker || 'Stopped')}</div><h2>${esc(stop.title)}</h2>${stop.sub ? `<p class="sub">${stop.sub}</p>` : ''}${items ? `<ul>${items}</ul>` : ''}
      <div class="sbtns"><span class="muted">${stop.foot || 'You can act while the clock is stopped.'}</span><button class="btn go" id="playOn">${PLAYI}Play <kbd>Space</kbd></button></div>`;
    if (html === stopSig && !force) return;
    stopSig = html; el.innerHTML = html; el.classList.remove('hide');
  }
  $('#stop').addEventListener('click', (e) => {
    if (e.target.closest('#playOn')) { playOn(); return; }
    const b = e.target.closest('[data-show]'); if (!b || !stop) return;
    const it = stop.items[+b.dataset.show]; if (it && it.at) flyTo(it.at);
  });
  // fly the camera to a place (and show the village there)
  function flyTo(at) {
    const v = at.v != null ? W.villages[at.v] : null, x = at.x != null ? at.x : v.x, z = at.z != null ? at.z : v.z;
    offV.copy(S.camera.position).sub(S.controls.target); if (offV.length() > 46) offV.setLength(34);
    lookAt(x, z, offV.clone());
    if (v && v.alive && !sel) setFocus({ village: v.id });
  }
  function cancelHover() { hoverKey = ''; }
  const placeName = (x, z, vid) => { const v = vid != null ? W.villages[vid] : SIM.villageNear(W, x, z, 14); return v ? v.name : 'the wilds'; };
  const at = (x, z, vid) => ({ x, z, v: vid != null ? vid : (SIM.villageNear(W, x, z, 14) || {}).id });
  function openingCard() {
    const v = home();
    hold({ kind: 'season', kicker: `Season 1 of ${SIM.PHASES}`, title: seasonName(0),
      sub: `Your believers live in <b>${esc(v.name || 'your village')}</b> (gold heads, gold roofs). Look around, then press Play.`,
      items: [
        { text: 'The clock waits for you: it stops when something needs you, and at each new season.', cls: '' },
        { text: 'The <b>prayer list</b> on the left shows what your people need most.', cls: '' },
        { text: `Rival harm <b>gathers as a dark cloud</b> for ${SIM.GATHER} seconds: <b>Bless</b> the spot to break it.`, cls: '' },
      ], foot: 'Space plays and pauses. ½× 1× 2× set the pace.' });
  }
  function seasonCard(ph) {
    const items = [], pay = lastPay, bel = SIM.believers(W)[ME], d = bel - rep.bel;
    if (pay) items.push({ text: `Praise paid: <b>you +${pay.tot[ME]}</b>, ${W.gods.slice(1).map((G, k) => `${esc(G.name)} +${pay.tot[k + 1]}`).join(', ')}.`, cls: 'good' });
    const dead = Object.entries(rep.died).map(([w, n]) => `${n} ${w}`).join(', ');
    items.push({ text: `Your believers: <b>${bel}</b> (${d >= 0 ? '+' : ''}${d}).${rep.born ? ` ${plural(rep.born, 'child', 'children')} born.` : ''}${rep.conv[0] ? ` ${plural(rep.conv[0], 'person', 'people')} turned to you.` : ''}${rep.conv[1] ? ` ${rep.conv[1]} left you for other gods.` : ''}${dead ? ` Died: ${dead}.` : ''}`, cls: d < 0 ? 'bad' : '' });
    for (const l of rep.lines.slice(0, 6)) items.push(l);
    if (rep.lines.length > 6) items.push({ text: `…and ${plural(rep.lines.length - 6, 'more thing', 'more things')}.`, cls: 'muted' });
    const drawn = W.gods[ME].hand.slice(); for (const k of lastHand) { const i = drawn.indexOf(k); if (i >= 0) drawn.splice(i, 1); }
    if (drawn.length) items.push({ text: `You drew <b>${drawn.map((k) => esc(defOf(k).name)).join('</b>, <b>')}</b>.`, cls: '' });
    const sign = W.natural.find((e) => e.ph === ph && !e.done);
    if (sign) items.push({ text: `The sky warns of ${SIGN[sign.kind]} this season.`, cls: 'bad' });
    hold({ kind: 'season', kicker: `Season ${ph + 1} of ${SIM.PHASES}${ph === SIM.PHASES - 1 ? ' · the last' : ''}`, title: seasonName(ph),
      sub: ph === SIM.PHASES - 1 ? 'The last season: the praise you hold when it ends is your score.' : 'Here is how the last season went.', items,
      foot: 'The clock waits for you. Press Play when you are ready.' });
  }
  const SIGN = { drought: 'a drought', thunderstorm: 'a thunderstorm', wolves: 'wolves', plague: 'sickness' };
  // the things the clock stops for that are not events: sickness and hunger among your own people
  function watch() {
    if (!stops || tutOn() || W.over) return;
    for (const v of W.villages) {
      if (!v.alive) continue;
      const mine = SIM.peopleOf(W, v).filter((p) => p.god === ME); if (!mine.length) continue;
      const sick = mine.filter((p) => p.sick > 0);
      if (sick.length && !alerted.sick.has(v.id)) {
        alerted.sick.add(v.id);
        const left = Math.max(1, Math.round(SIM.SICK_DIE - Math.max(...sick.map((p) => p.sick))));
        alertMe('sick' + v.id, `${sick.length === 1 ? 'One of your believers is' : `${sick.length} of your believers are`} sick in <b>${esc(v.name)}</b>.`, 'bad', at(v.x, v.z, v.id), `They die in about ${left} seconds unless you Bless them.`);
      }
      if (v.food < 1 && SIM.majority(W, v) === ME && mine.length >= 2 && !alerted.food.has(v.id)) {
        alerted.food.add(v.id);
        alertMe('food' + v.id, `<b>${esc(v.name)}</b> has run out of food.`, 'bad', at(v.x, v.z, v.id), 'Hungry people stop praying. Bless ripens its fields at once; a Harvest Feast needs food in store.');
      }
    }
  }

  /* ---------- the prayer list: what your people need most, most urgent first ---------- */
  const PICON = { safe: 'safe', food: 'food', water: 'water', home: 'home', wonder: 'wonder', people: 'people' };
  function prayers() {
    const out = [];
    for (const P of W.pending) {
      if (P.g === ME) continue;
      const v = P.village != null ? W.villages[P.village] : null;
      const n = W.people.filter((p) => !p.dead && p.god === ME && (v ? p.v === v.id : Math.hypot(p.x - P.x, p.z - P.z) < P.r + 3)).length;
      if (!n) continue;
      out.push({ u: 100, cls: 'bad', ic: 'safe', text: `${esc(GODS[P.g].name)}'s ${esc(defOf(P.key).name)} over ${esc(placeName(P.x, P.z, P.village))}`, sub: `falls in ${Math.max(0, Math.ceil(P.at - W.t))}s on ${plural(n, 'of yours', 'of yours')}: Bless it to break it`, at: at(P.x, P.z, P.village) });
    }
    for (const v of W.villages) {
      if (!v.alive) continue;
      const ps = SIM.peopleOf(W, v), mine = ps.filter((p) => p.god === ME); if (!mine.length) continue;
      const here = at(v.x, v.z, v.id), name = esc(v.name), own = SIM.majority(W, v) === ME;
      const sick = mine.filter((p) => p.sick > 0);
      if (sick.length) { const left = Math.max(1, Math.round(SIM.SICK_DIE - Math.max(...sick.map((p) => p.sick)))); out.push({ u: 95 - left * 0.1, cls: 'bad', ic: 'safe', text: `${name}: ${sick.length} sick`, sub: `about ${left}s to save them: Bless`, at: here }); }
      const hungry = mine.filter((p) => !p.need[0]).length;
      if (hungry && v.food < 2) out.push({ u: 75 + hungry, cls: 'bad', ic: 'food', text: `${name}: ${hungry} hungry`, sub: v.food < 1 ? 'no food left: Bless the fields' : 'food is running low', at: here });
      if (v.wish) out.push({ u: 55 + v.wish.reward + (own ? 5 : 0), cls: 'wish', ic: WISHICON[v.wish.kind] || 'wonder', text: `${name} wishes: ${esc(v.wish.text.toLowerCase())}`, sub: `+${v.wish.reward} praise · ${WISHHOW[v.wish.kind] || ''}`, at: here });
      const lack = (i) => mine.filter((p) => !p.need[i]).length, few = Math.max(2, Math.ceil(mine.length * 0.4));
      if (lack(1) >= few) out.push({ u: 45, cls: '', ic: 'water', text: `${name}: ${lack(1)} thirsty`, sub: 'a Well, a Spring or Rain', at: here });
      if (lack(2) >= few) out.push({ u: 42, cls: '', ic: 'home', text: `${name}: ${lack(2)} without a warm home`, sub: W.season === 3 ? 'winter needs firewood: a Woodpile' : 'Raise Houses, or Grow the village', at: here });
      if (lack(3) >= few && !sick.length) out.push({ u: 40, cls: '', ic: 'safe', text: `${name}: ${lack(3)} feel unsafe`, sub: 'wolves or wrath nearby: a Palisade', at: here });
      if (lack(4) >= few) out.push({ u: 30, cls: '', ic: 'wonder', text: `${name}: ${lack(4)} long for a miracle`, sub: 'any miracle there, or a Temple', at: here });
      // a chance: unhappy people of other gods where you can reach
      const shaky = ps.filter((p) => p.god !== ME && p.mood <= 3).length;
      if (shaky >= 2 && W.infl[ME][v.cell]) out.push({ u: 25 + shaky, cls: 'good', ic: 'people', text: `${name}: ${shaky} unhappy people of other gods`, sub: 'Bless them or grant a wish to win them', at: here });
    }
    return out.sort((a, b) => b.u - a.u).slice(0, 6);
  }
  function renderPrayers(force) {
    const now = performance.now(); if (!force && now - lastPray < 500) return; lastPray = now;
    if (!W) return;
    const list = prayers(), box = $('#plist');
    const html = list.length ? list.map((it, i) => `<li class="${it.cls}" data-i="${i}" role="button" tabindex="0" title="Fly there">${ICON[PICON[it.ic]] || ''}<span><b>${it.text}</b><small>${it.sub}</small></span></li>`).join('')
      : '<li class="calm"><span><b>All is quiet.</b><small>Your people want for nothing just now.</small></span></li>';
    box._list = list;
    if (html !== praySig || force) { praySig = html; box.innerHTML = html; }
  }
  $('#plist').addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (!li) return; const it = $('#plist')._list[+li.dataset.i]; if (it) flyTo(it.at); });
  $('#plist').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const li = e.target.closest('li[data-i]'); if (!li) return; const it = $('#plist')._list[+li.dataset.i]; if (it) flyTo(it.at); });

  function hint(extra) {
    const el = $('#hint');
    if (W && W.over) { el.innerHTML = 'The game is over.'; return; }
    if (!sel) { el.innerHTML = extra || 'Pick a power or a card, then the place, village or person it is for. <b>Tap a village or person</b> to see how they are doing.'; return; }
    el.innerHTML = `<b>${esc(sel.d.name)}:</b> ${esc(TGT[sel.d.target])} ${extra ? esc(extra) : ''} <span class="muted">Esc or tap the card again to put it back.</span>`;
  }

  /* ---------- pointing at the island ---------- */
  const villageAt = (pt, r = 7) => (pt ? SIM.villageNear(W, pt.x, pt.z, r) : null);
  function personAtScreen(cx, cy, px = 16) {
    let best = null, bd = px;
    for (const p of W.people) {
      if (p.dead) continue;
      const s = view.project(p.x, view.heightAt(p.x, p.z) + 0.6, p.z); if (!s.on) continue;
      const d = Math.hypot(s.x - cx, s.y - cy); if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function targetAt(pt, cx, cy) {
    const t = sel.d.target;
    if (t === 'area' || t === 'point') return pt ? { x: pt.x, z: pt.z } : null;
    if (t === 'village') { const v = villageAt(pt, 9); return v ? { village: v.id } : null; }
    if (t === 'person') { const p = personAtScreen(cx, cy, 22); return p ? { person: p.id } : null; }
    return null;
  }
  function previewFor(target) {
    if (!target) return null;
    if (target.village != null) return { village: target.village };
    if (target.person != null) return { person: target.person };
    if (target.line) return { line: [target.line[0], target.line[1], SIM.check(W, ME, sel.key, target).ok] };
    return { area: [target.x, target.z, sel.d.r || 1.2] };
  }
  function updatePreview() {
    if (!sel || !W) return;
    if (lineDraw) return;
    const t = hoverPt ? targetAt(hoverPt.pt, hoverPt.cx, hoverPt.cy) : null;
    view.preview(previewFor(t));
    if (t) { const r = SIM.check(W, ME, sel.key, t); hint(r.ok ? (touchy ? 'Tap again to do it.' : 'Click to do it.') : r.why); }
  }
  let touchy = false, downAt = null;
  const el3 = $('#three');
  el3.addEventListener('pointerdown', (e) => {
    touchy = e.pointerType === 'touch';
    downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (sel && sel.d.target === 'line' && e.button === 0) {
      const pt = ink.pick(e.clientX, e.clientY); if (!pt) return;
      lineDraw = { a: [pt.x, pt.z], b: [pt.x, pt.z] }; el3.setPointerCapture(e.pointerId);
    }
  });
  el3.addEventListener('pointermove', (e) => {
    if (!W) return;
    if (lineDraw) {
      const pt = ink.pick(e.clientX, e.clientY); if (!pt) return;
      lineDraw.b = [pt.x, pt.z];
      const t = { line: [lineDraw.a, lineDraw.b] }, r = SIM.check(W, ME, sel.key, t);
      view.preview({ line: [lineDraw.a, lineDraw.b, r.ok] }); hint(r.ok ? 'Let go to do it.' : r.why);
      return;
    }
    if (e.pointerType === 'touch') return;
    hoverPt = { pt: ink.pick(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY };
    if (sel) updatePreview();
    else { const p = personAtScreen(e.clientX, e.clientY, 12); const v = p ? null : villageAt(hoverPt.pt, 6); const k = p ? 'p' + p.id : v ? 'v' + v.id : ''; if (k !== hoverKey) { hoverKey = k; if (!focus || focus.hover) setFocus(p ? { person: p.id, hover: true } : v ? { village: v.id, hover: true } : null); } }
  });
  el3.addEventListener('pointerup', (e) => {
    if (!W) return;
    if (lineDraw) {
      const t = { line: [lineDraw.a, lineDraw.b] }; lineDraw = null;
      try { el3.releasePointerCapture(e.pointerId); } catch (x) { /* already released */ }
      if (Math.hypot(t.line[1][0] - t.line[0][0], t.line[1][1] - t.line[0][1]) < 0.5) { view.preview(null); hint('Press and drag to draw the line.'); return; }
      act(sel.key, t); if (sel) view.preview(null);
      return;
    }
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8 || performance.now() - downAt.t > 600) return; // a drag turns the camera
    const pt = ink.pick(e.clientX, e.clientY);
    if (!sel) {
      // right on a village's square or banner, the village wins over the people standing there
      const v0 = villageAt(pt, 2.4), p = v0 ? null : personAtScreen(e.clientX, e.clientY, touchy ? 22 : 14), v = p ? null : v0 || villageAt(pt, 8);
      setFocus(p ? { person: p.id } : v ? { village: v.id } : null);
      return;
    }
    const t = targetAt(pt, e.clientX, e.clientY);
    if (!t) { hint(sel.d.target === 'village' ? 'That is not a village.' : sel.d.target === 'person' ? 'Nobody there: tap right on a little person.' : 'Tap the land.'); return; }
    if (touchy) {
      // on a touch screen the first tap shows what would happen; a second tap in the same place does it
      const same = tapPend && JSON.stringify(tapPend.t) === JSON.stringify(t) || (tapPend && t.x != null && tapPend.t.x != null && Math.hypot(t.x - tapPend.t.x, t.z - tapPend.t.z) < 1.5);
      if (!same) { tapPend = { t }; view.preview(previewFor(t)); const r = SIM.check(W, ME, sel.key, t); hint(r.ok ? 'Tap again to do it.' : r.why); return; }
      act(sel.key, tapPend.t); tapPend = null; return;
    }
    act(sel.key, t);
  });
  // a village's name can be tapped too
  $('#labels').addEventListener('click', (e) => {
    const b = e.target.closest('.vl'); if (!b || !W) return;
    const id = +b.dataset.v;
    if (sel && sel.d.target === 'village') { const t = { village: id }; if (touchy && !(tapPend && tapPend.t.village === id)) { tapPend = { t }; view.preview(previewFor(t)); const r = SIM.check(W, ME, sel.key, t); hint(r.ok ? 'Tap again to do it.' : r.why); return; } tapPend = null; act(sel.key, t); return; }
    if (!sel) setFocus({ village: id });
  });
  el3.addEventListener('contextmenu', (e) => { if (sel) { e.preventDefault(); cancel(); } });
  // WASD or the arrow keys glide over the island; Q and E turn round; R and F zoom
  const held = new Set(), MOVE_KEYS = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, KeyQ: 1, KeyE: 1, KeyR: 1, KeyF: 1 };
  addEventListener('keydown', (e) => { if (MOVE_KEYS[e.code] && !e.target.closest('input, textarea') && !e.metaKey && !e.ctrlKey) { held.add(e.code); e.preventDefault(); } });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  const fwd = new THREE.Vector3(), side = new THREE.Vector3(), offV = new THREE.Vector3();
  function keyMove(dt) {
    if (!held.size) return;
    const k = (c) => (held.has(c) ? 1 : 0), t = S.controls.target, cam = S.camera.position;
    const f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), r = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    const turn = k('KeyE') - k('KeyQ'), zoom = k('KeyF') - k('KeyR');
    offV.copy(cam).sub(t);
    const dist = offV.length();
    if (f || r) {
      fwd.set(-offV.x, 0, -offV.z).normalize(); side.set(-fwd.z, 0, fwd.x);
      const sp = Math.max(8, dist * 0.9) * dt;
      const mx = (fwd.x * f + side.x * r) * sp, mz = (fwd.z * f + side.z * r) * sp;
      const nx = Math.max(-62, Math.min(62, t.x + mx)), nz = Math.max(-62, Math.min(62, t.z + mz));
      cam.x += nx - t.x; cam.z += nz - t.z; t.x = nx; t.z = nz;
      const gy = view.heightAt(t.x, t.z); cam.y += gy - t.y; t.y = gy;
    }
    if (turn) { offV.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -turn * 1.6 * dt); cam.copy(t).add(offV); }
    if (zoom) { const nd = Math.max(S.controls.minDistance, Math.min(S.controls.maxDistance, dist * (1 + zoom * 1.4 * dt))); offV.setLength(nd); cam.copy(t).add(offV); }
  }
  addEventListener('keydown', (e) => {
    if (!W || e.target.closest('input, textarea')) return;
    if (e.key === 'Escape') { if (!$('#rules').classList.contains('hide')) closeRules(); else cancel(); }
    else if (e.key === 'Enter' && !e.target.closest('button, .gcard')) toggleDone();
    else if (e.key === ' ' && !e.target.closest('button, .gcard')) { e.preventDefault(); togglePause(); }
    else if (e.key === '1') choose('bless'); else if (e.key === '2') choose('curse'); else if (e.key === '3') choose('speak');
    else if (e.key === '-' || e.key === '_') setSpeed(spd === 2 ? 1 : 0.5); else if (e.key === '=' || e.key === '+') setSpeed(spd === 0.5 ? 1 : 2);
  });

  /* ---------- the info card: a village or a person ---------- */
  function setFocus(f) { focus = f; lastFocusDraw = 0; drawFocus(); }
  const moodWord = (m) => (m >= 4.5 ? 'joyful' : m >= 3.5 ? 'content' : m >= 2.5 ? 'uneasy' : m >= 1.5 ? 'unhappy' : 'miserable');
  const JOB = { farm: 'farming', wood: 'cutting wood', water: 'fetching water', build: 'building', fish: 'fishing', hunt: 'hunting' };
  function doing(p) {
    if (p.sick > 0) return 'lying sick';
    if (p.flee) return 'running away';
    if (p.task && p.task.k === 'journey') return p.task.found != null ? 'walking off to found a new outpost' : `walking to ${W.villages[p.task.to].name}`;
    if (p.anim === 'dance') return 'dancing';
    if (p.prophet) return 'preaching';
    if (p.task && p.task.k === 'pray') return 'praying';
    if (p.task && p.task.k === 'wander') return 'idling';
    if (p.task && p.task.k === 'home') return `carrying ${p.carry || 'things'} home`;
    return JOB[p.job] || 'working';
  }
  function drawFocus() {
    const box = $('#info');
    if (!focus || !W) { box.classList.add('hide'); return; }
    if (focus.person != null) {
      const p = W.people.find((x) => x.id === focus.person);
      if (!p) { box.innerHTML = '<b class="t">Gone</b><p>This person has died.</p>'; return; }
      const v = W.villages[p.v];
      box.innerHTML = `<b class="t">${esc(p.name)}${p.prophet ? ' <span class="chip">prophet</span>' : ''}</b>
        <div>${gdot(p.god)} worships <b>${esc(p.god === ME ? 'you' : GODS[p.god].name)}</b> · lives in ${esc(v.name)}</div>
        <div class="needs">${NEEDS.map(([k, w], i) => `<span class="${p.need[i] ? 'on' : 'off'}" title="${w}: ${p.need[i] ? 'yes' : 'no'}">${ICON[k]}<span class="sr">${w}: ${p.need[i] ? 'yes' : 'no'}</span></span>`).join('')}</div>
        <div>Feels <b>${moodWord(p.mood)}</b> (${p.mood} of 5 needs met), so prays for about ${pr(SIM.praiseOf(p.mood))} a season. Now ${esc(doing(p))}.</div>
        ${p.sick > 0 ? `<div class="verdict bad">Sick: dies in about ${Math.max(1, Math.round(SIM.SICK_DIE - p.sick))}s unless someone blesses them.</div>` : ''}
        ${p.god !== ME && !p.prophet ? `<div class="more muted">${p.mood <= 3 ? 'Unhappy people are easy to win over: bless them, answer their village\'s wish, or send a prophet.' : 'Happy people rarely change their god.'}</div>` : ''}`;
    } else {
      const v = W.villages[focus.village];
      if (!v || !v.alive) { box.innerHTML = '<b class="t">Abandoned</b><p>Nobody lives here any more.</p>'; box.classList.remove('hide'); return; }
      const ps = SIM.peopleOf(W, v), sick = ps.filter((p) => p.sick > 0).length, homeless = ps.filter((p) => !p.house).length;
      const faith = W.gods.map((G, g) => ps.filter((p) => p.god === g).length);
      const needMet = NEEDS.map((n, i) => ps.length ? Math.round((100 * ps.filter((p) => p.need[i]).length) / ps.length) : 0);
      const { n: fields, ripe } = SIM.farmsOf(W, v);
      const builds = [v.builds.well && 'well', v.builds.granary && 'granary', v.builds.dock && 'dock', v.builds.palisade && 'palisade', v.builds.healer && "healer's hut", v.builds.mill && 'windmill', v.builds.irrigation && 'irrigation ditch', ...Object.keys(v.builds.temple).map((g) => `temple to ${+g === ME ? 'you' : GODS[g].name}`), ...Object.keys(v.builds.statue || {}).map((g) => `statue of ${+g === ME ? 'you' : GODS[g].name}`)].filter(Boolean);
      const reach = W.infl[ME][v.cell];
      box.innerHTML = `<b class="t">${esc(v.name)} <small class="muted">${SIM.LEVELS[v.level].name.toLowerCase()}</small></b>
        <div class="faith">${faith.map((k, g) => (k ? `<span>${gdot(g)}${k}</span>` : '')).join('')}<span class="muted">${plural(ps.length, 'person', 'people')}</span></div>
        <div class="needs">${NEEDS.map(([k, w], i) => `<span class="${needMet[i] >= 70 ? 'on' : needMet[i] >= 40 ? 'mid' : 'off'}" title="${w}: ${needMet[i]}% of them">${ICON[k]}<small>${needMet[i]}%</small></span>`).join('')}</div>
        <div class="stock"><span>${ICON.food}${Math.floor(v.food)}/${v.foodCap} food</span><span>${ICON.wood}${Math.floor(v.wood)} wood</span><span>${plural(v.houses.length, 'house')}</span><span title="Farmland: patches of field the village works, and how much of it is ripe">${fields ? `${fields} plots of field${ripe ? `, ${Math.round((100 * ripe) / fields)}% ripe` : ''}` : 'no fields yet'}</span></div>
        ${sick || homeless ? `<div>${sick ? `<b class="bad">${sick} sick</b> ` : ''}${homeless ? `<b class="bad">${homeless} without a home</b>` : ''}</div>` : ''}
        ${builds.length ? `<div class="muted">Has a ${builds.join(', a ')}.</div>` : ''}
        ${v.wish ? `<div class="verdict">Wishes for: <b>${esc(v.wish.text)}</b>. Whoever makes it happen gets ${pr(v.wish.reward)} and wins over its unhappy people.</div>` : ''}
        <div class="more ${reach ? 'muted' : 'bad'}">${reach ? 'Your believers are here: you can act on this village.' : 'Beyond your reach: none of your believers are near.'}</div>`;
    }
    box.classList.remove('hide');
  }

  /* ---------- village names, faith bars and wishes on the map ---------- */
  const WISHICON = { heal: 'safe', water: 'water', food: 'food', homes: 'home', wolves: 'safe', fire: 'safe', rain: 'water', festival: 'wonder', temple: 'wonder' };
  function syncLabels() {
    const box = $('#labels'), dist = S.camera.position.distanceTo(S.controls.target);
    for (const v of W.villages) {
      let l = labels.get(v.id);
      if (!v.alive) { if (l) { l.el.remove(); labels.delete(v.id); } continue; }
      if (!l) { l = { el: document.createElement('div'), sig: '' }; l.el.className = 'vl'; l.el.dataset.v = v.id; box.appendChild(l.el); labels.set(v.id, l); }
      const ps = SIM.peopleOf(W, v), faith = W.gods.map((G, g) => ps.filter((p) => p.god === g).length), n = ps.length || 1;
      // the village's mood as a face, and the need most of its people lack
      const mood = v.mood >= 3.5 ? 2 : v.mood >= 2.5 ? 1 : 0;
      let worst = -1, wl = 0.3; for (let i = 0; i < 5; i++) { const lack = ps.filter((p) => !p.need[i]).length / n; if (lack >= wl) { wl = lack; worst = i; } }
      const sig = `${faith.join(',')}|${v.wish ? v.wish.kind : ''}|${v.level}|${mood}|${worst}`;
      if (sig !== l.sig) {
        l.sig = sig;
        const bar = faith.map((k, g) => (k ? `<i style="--c:${GODS[g].color};flex:${k}"></i>` : '')).join('');
        const lacks = worst >= 0 ? `<span class="lack" title="${Math.round(wl * 100)}% lack: ${NEEDS[worst][1].toLowerCase()}">${ICON[NEEDS[worst][0]]}</span>` : '';
        l.el.innerHTML = `${v.wish ? `<div class="wish">${ICON[WISHICON[v.wish.kind]] || ''}<span>${esc(v.wish.text)}</span><em>+${pr(v.wish.reward)}</em></div>` : ''}<b>${FACE[mood]}${esc(v.name)}${lacks}</b><div class="fb" title="${faith.map((k, g) => (k ? `${GODS[g].name}: ${k}` : '')).filter(Boolean).join(', ')}">${bar}</div><small>${ps.length} · ${MOODW[mood]}</small>`;
        l.el.classList.toggle('mine', SIM.majority(W, v) === ME);
      }
      const s = view.project(v.x, view.heightAt(v.x, v.z) + 3.2, v.z);
      const show = s.on && dist < 170;
      l.el.style.display = show ? '' : 'none';
      if (show) { l.el.style.transform = `translate(${s.x | 0}px, ${s.y | 0}px) translate(-50%, -100%)`; l.el.classList.toggle('far', dist > 90); l.el.classList.toggle('hl', !!(sel && sel.d.target === 'village' && W.infl[ME][v.cell])); }
    }
    // harm gathering: whose, what, and how long until it falls
    const live = new Set();
    for (const P of W.pending) {
      live.add(P.id);
      let el = gLabels.get(P.id);
      if (!el) { el = document.createElement('div'); el.className = 'gl'; el.style.setProperty('--c', GODS[P.g].color); box.appendChild(el); gLabels.set(P.id, el); }
      el.innerHTML = `<i class="dot"></i>${esc(defOf(P.key).name)} <b>${Math.max(0, Math.ceil(P.at - W.t))}s</b>`;
      const s = view.project(P.x, view.heightAt(P.x, P.z) + 8.5, P.z);
      el.style.display = s.on ? '' : 'none';
      if (s.on) el.style.transform = `translate(${s.x | 0}px, ${s.y | 0}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of gLabels) if (!live.has(id)) { el.remove(); gLabels.delete(id); }
  }
  const FACEC = ['#ff6b6b', '#ffd23e', '#7fd36b'], MOODW = ['unhappy', 'uneasy', 'content'];
  const FACE = [0, 1, 2].map((m) => `<svg class="face" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="${FACEC[m]}"/><circle cx="8.6" cy="10" r="1.4" fill="#0e0a16" stroke="none"/><circle cx="15.4" cy="10" r="1.4" fill="#0e0a16" stroke="none"/><path d="${['M7.5 17.2q4.5-3.6 9 0', 'M8 15.6h8', 'M7.5 14.2q4.5 3.8 9 0'][m]}" fill="none"/></svg>`);

  /* ---------- what happened: messages and floating words ---------- */
  const nearMine = (x, z, r = 6) => W.villages.some((v) => v.alive && Math.hypot(v.x - x, v.z - z) < r + 5 && SIM.peopleOf(W, v).some((p) => p.god === ME));
  const CASTWORD = { quake: 'shook the ground under', great_wave: 'sent a great wave at', blizzard: 'sent a blizzard over', flood: 'flooded the land near', gale: 'sent a gale over', spark: 'set a fire near', rats: 'sent rats into', desecrate: 'desecrated the temples of', silence: 'silenced the prophets of', dread: 'brought nightmares to', miracle_child: 'sent a miracle child to', statue: 'raised a statue in', curse: 'cursed the land near', plague: 'sent a plague to', discord: 'sowed discord in', locusts: 'sent locusts to', drought: 'brought drought to', wolves: 'set wolves on', thunderstorm: 'sent a storm over', volcano: 'raised a fire mountain near', rift: 'split the ground near', bless: 'blessed', speak: 'raised a prophet in', fire_festival: 'lit a fire festival in', temple: 'built a temple in', outpost: 'sent settlers out from', omen: 'showed an omen over' };
  const NATURE = { drought: 'A drought settles near', thunderstorm: 'A thunderstorm rolls over', wolves: 'Wolves come down from the hills near', plague: 'A sickness breaks out in' };
  function floatAt(x, z, text, cls, lift = 2.6) { const s = view.project(x, view.heightAt(x, z) + lift, z); if (s.on) AK.floatText(s.x, s.y, text, cls); }
  const HARMED = (key) => !!SIM.HARM[key];
  const WISHHOW = { heal: 'Bless the sick.', water: 'A Well, a Hot Spring or Rain.', food: 'Bless its fields to ripen them.', homes: 'Raise Houses.', wolves: 'Curse the wolves, or put up a Palisade.', fire: 'Bless the flames, or bring Rain.', rain: 'Play Rain over it.', festival: 'A Fire Festival or a Harvest Feast.', temple: 'Build a Temple there.' };
  const ADVICE = { drought: 'Rain ends it.', thunderstorm: 'Lightning starts fires: Bless puts them out.', wolves: 'Curse the wolves, or build a Palisade.', plague: 'Bless the sick before they die and it spreads.' };
  function onEvents(list) {
    for (const ev of list) {
      switch (ev.type) {
        case 'gather': {
          const name = defOf(ev.key).name, where = placeName(ev.x, ev.z, ev.village);
          if (ev.g === ME) { AK.toast(`Your ${name} gathers over ${where}. It falls in ${SIM.GATHER} seconds, unless another god blesses the place first.`, '', 4500); break; }
          if (!ev.who.includes(ME)) { if (nearMine(ev.x, ev.z)) note(`${esc(GODS[ev.g].name)} aimed ${esc(name)} at ${esc(where)}.`, '', at(ev.x, ev.z, ev.village)); break; }
          const id = ev.id;
          const live = () => { const P = W.pending.find((x) => x.id === id); return P ? `<b>${esc(GODS[ev.g].name)}'s ${esc(name)}</b> is gathering over <b>${esc(where)}</b>, where your people are. It falls in ${Math.max(0, Math.ceil(P.at - W.t))} seconds.` : `${esc(GODS[ev.g].name)}'s ${esc(name)} over ${esc(where)} has passed.`; };
          if (!alertMe('gather' + id, live, 'bad', at(ev.x, ev.z, ev.village), `Bless the place before then to break it (Bless costs ${SIM.costOf(W, ME, 'bless', null)}).`)) AK.toast(`${GODS[ev.g].name}'s ${name} is gathering over ${where}. Bless it to break it.`, 'bad', 6000);
          break;
        }
        case 'broken': {
          const name = defOf(ev.key).name, where = placeName(ev.x, ev.z, ev.village);
          if (ev.by === ME) { AK.toast(`You broke ${GODS[ev.g].name}'s ${name} over ${where}.`, 'good', 5000); note(`You broke ${esc(GODS[ev.g].name)}'s ${esc(name)} over ${esc(where)}.`, 'good', at(ev.x, ev.z, ev.village)); floatAt(ev.x, ev.z, 'Broken!', 'good', 5); }
          else if (ev.g === ME) { AK.toast(`${GODS[ev.by].name} broke your ${name} over ${where}.`, 'bad', 5000); note(`${esc(GODS[ev.by].name)} broke your ${esc(name)} over ${esc(where)}.`, 'bad', at(ev.x, ev.z, ev.village)); }
          else if (nearMine(ev.x, ev.z)) note(`${esc(GODS[ev.by].name)} broke ${esc(GODS[ev.g].name)}'s ${esc(name)} over ${esc(where)}.`, '', at(ev.x, ev.z, ev.village));
          break;
        }
        case 'fizzle': if (ev.g === ME) AK.toast(`Your ${defOf(ev.key).name} came to nothing: ${ev.why || 'there was nothing left to strike'}`, '', 4500); break;
        case 'cast': {
          if (ev.g === ME) break;
          const v = ev.village != null ? W.villages[ev.village] : SIM.villageNear(W, ev.x, ev.z, 10);
          if (!v || !CASTWORD[ev.key] || !nearMine(ev.x, ev.z)) break;
          const harm = HARMED(ev.key) && W.people.some((p) => !p.dead && p.god === ME && (ev.village != null ? p.v === ev.village : Math.hypot(p.x - ev.x, p.z - ev.z) < (ev.r || 2) + 3));
          if (harm) AK.toast(`${GODS[ev.g].name} ${CASTWORD[ev.key]} ${v.name}.`, 'bad', 5000);
          note(`${esc(GODS[ev.g].name)} ${CASTWORD[ev.key]} ${esc(v.name)}.`, harm ? 'bad' : '', at(ev.x, ev.z, v.id));
          break;
        }
        case 'granted': {
          const v = W.villages[ev.v];
          if (ev.g === ME) { floatAt(v.x, v.z, `Wish granted +${ev.reward}`, 'good', 3.4); AK.toast(`${v.name}'s wish came true thanks to you: +${ev.reward} praise.`, 'good', 5000); note(`You granted ${esc(v.name)}'s wish: +${ev.reward} praise.`, 'good', at(v.x, v.z, v.id)); }
          else if (SIM.peopleOf(W, v).some((p) => p.god === ME)) note(`${esc(GODS[ev.g].name)} answered ${esc(v.name)}'s wish and won its unhappy people.`, 'bad', at(v.x, v.z, v.id));
          break;
        }
        case 'rainbow': case 'dread': if (ev.g === ME && ev.gain) { const v = ev.v != null ? W.villages[ev.v] : null; floatAt(v ? v.x : ev.x, v ? v.z : ev.z, `+${ev.gain} praise`, 'good', 3.2); } break;
        case 'convert': if (ev.to === ME) { msgs.conv[0]++; rep.conv[0]++; } else if (ev.from === ME) { msgs.conv[1]++; rep.conv[1]++; } break;
        case 'death': if (ev.god === ME) { msgs.lost[ev.why] = (msgs.lost[ev.why] || 0) + 1; rep.died[ev.why] = (rep.died[ev.why] || 0) + 1; } break;
        case 'birth': if (ev.god === ME) rep.born++; break;
        case 'found': { const v = W.villages[ev.v]; if (ev.god === ME) { AK.toast(`Your settlers founded ${v.name}.`, 'good'); note(`Your settlers founded ${esc(v.name)}.`, 'good', at(v.x, v.z, v.id)); } else if (nearMine(v.x, v.z, 14)) note(`${esc(GODS[ev.god].name)}'s settlers founded ${esc(v.name)}.`, '', at(v.x, v.z, v.id)); break; }
        case 'wish': {
          const v = W.villages[ev.v];
          if (SIM.majority(W, v) === ME && !alertMe('wish' + v.id, `<b>${esc(v.name)}</b> prays: ${esc(WISHTEXT(ev.kind))}.`, 'wish', at(v.x, v.z, v.id), `${WISHHOW[ev.kind] || ''} Grant it before another god does for +${SIM.WISHES[ev.kind].reward} praise, and its unhappy people turn to you.`)) AK.toast(`${v.name} prays: ${WISHTEXT(ev.kind)}.`, '', 4500);
          break;
        }
        case 'nature': {
          const v = W.villages[ev.v];
          if (!nearMine(ev.x, ev.z, 10)) break;
          note(`${NATURE[ev.kind]} ${esc(v.name)}.`, 'bad', at(ev.x, ev.z, v.id));
          if (!alertMe('nature' + ev.kind + v.id, `${NATURE[ev.kind]} <b>${esc(v.name)}</b>.`, 'bad', at(ev.x, ev.z, v.id), ADVICE[ev.kind])) AK.toast(`${NATURE[ev.kind]} ${v.name}.`, 'bad', 5000);
          break;
        }
        case 'abandon': if (W.villages[ev.v].faith[ME]) { AK.toast(`${W.villages[ev.v].name} was abandoned.`, 'bad'); note(`${esc(W.villages[ev.v].name)} was abandoned.`, 'bad'); } break;
        case 'remnant': if (ev.g === ME) AK.toast(`Near your shrine, ${plural(ev.n, 'person', 'people')} still remember you.`, 'good'); break;
        case 'payout': {
          lastPay = ev;
          for (const p of ev.list) if (p.g === ME && p.amount > 0) { const v = W.villages[p.v]; floatAt(v.x, v.z, `+${p.amount}`, 'good'); }
          if (tutOn()) AK.toast(`The season's praise: you +${ev.tot[ME]}, ${W.gods.slice(1).map((G, k) => `${G.name} +${ev.tot[k + 1]}`).join(', ')}.`, 'good', 6000);
          break;
        }
        case 'phase': {
          ff = false;
          renderHand(); hint();
          if (tutOn() || !stops) showBanner(seasonName(ev.phase), `Season ${ev.phase + 1} of ${SIM.PHASES}${ev.phase === SIM.PHASES - 1 ? ': the last' : ''} · you drew ${SIM.DRAW} cards`);
          if (!tutOn()) { if (stops) seasonCard(ev.phase); else { const l = rep.lines.filter((x) => x.cls === 'bad').length; if (l) AK.toast(`Last season: ${plural(l, 'blow', 'blows')} against your people.`, 'bad', 4000); } }
          newSeason();
          break;
        }
        case 'over': ff = false; stop = null; $('#stop').classList.add('hide'); setTimeout(endScreen, 1200); break;
        default: break;
      }
    }
    if (performance.now() - msgs.t > 6000) {
      msgs.t = performance.now();
      if (msgs.conv[0]) AK.toast(`${plural(msgs.conv[0], 'person', 'people')} turned to you.`, 'good', 4000);
      if (msgs.conv[1]) AK.toast(`${plural(msgs.conv[1], 'of your believers', 'of your believers')} turned to other gods.`, 'bad', 4000);
      const lost = Object.entries(msgs.lost); if (lost.length) AK.toast(`Your believers died: ${lost.map(([w, n]) => `${n} ${w}`).join(', ')}.`, 'bad', 5000);
      msgs.conv = [0, 0]; msgs.lost = {};
    }
  }
  const WISHTEXT = (k) => SIM.WISHES[k].text.toLowerCase();

  /* ---------- the end ---------- */
  function endScreen() {
    const bel = SIM.believers(W), won = W.winner === ME;
    $('#endBox').innerHTML = `<h2 style="font-size:24px;margin:2px 0 6px">${won ? 'You are the most praised god on the island!' : `${esc(GODS[W.winner].name)} is the most praised god on the island.`}</h2>
      <p>After ${SIM.PHASES} seasons, praise held at the end decides it (ties go to more believers).</p>
      <div class="rank">${W.rank.map((g, k) => `<div class="${k === 0 ? 'win' : ''}"><b>${k + 1}.</b>${gdot(g)}<span>${esc(gname(g))}</span><span>${pr(Math.round(W.gods[g].praise))}</span><small>${bel[g]} believers</small></div>`).join('')}</div>
      <p class="muted">You spent ${Math.round(W.gods[ME].spent)} praise and made ${plural(W.gods[ME].wishes, 'wish', 'wishes')} come true.</p>
      <div class="go-row"><button class="btn go big" id="again">Play again on a new island</button></div>`;
    $('#endWrap').classList.remove('hide');
    $('#again').addEventListener('click', () => { $('#endWrap').classList.add('hide'); newGame((Math.random() * 1e6) | 0); });
  }

  /* ---------- buttons ---------- */
  function toggleDone() {
    if (!W || W.over) return;
    const block = TUT && TUT.blockDone(); if (block) { AK.toast(block, '', 3500); return; }
    const me = W.gods[ME]; me.done = !me.done; if (me.done) cancel();
    // in the tutorial's first season the computer gods wait for you
    if (me.done && TUT && TUT.active()) for (const G of W.gods) G.done = true;
    renderHUD(true); hint(me.done ? 'Done. When every god is done, the season hurries on. Pick a card or power to keep acting.' : undefined);
  }
  function togglePause() { if (!W || W.over) return; if (paused) playOn(); else { paused = true; renderHUD(true); } }
  function setSpeed(v) { spd = v; store.set('spd', v); renderHUD(true); }
  $('#done').addEventListener('click', toggleDone);
  $('#pause').addEventListener('click', togglePause);
  $('#speed').addEventListener('click', (e) => { const b = e.target.closest('[data-spd]'); if (b) setSpeed(+b.dataset.spd); });
  $('#stopsBtn').addEventListener('click', () => { stops = stops ? 0 : 1; store.set('stops', stops); AK.toast(stops ? 'The clock will stop when something needs you, and at the start of each season.' : 'The clock will only stop when you pause it.', '', 3500); renderHUD(true); });
  $('#homeBtn').addEventListener('click', () => goHome(false));
  $('#islandBtn').addEventListener('click', wholeIsland);
  $('#newBtn').addEventListener('click', () => { if (confirm('Start a new game on a new island?')) newGame((Math.random() * 1e6) | 0); });
  let pausedBeforeRules = false;
  function openRules() { pausedBeforeRules = paused; $('#rules').classList.remove('hide'); paused = true; renderHUD(true); }
  function closeRules() { $('#rules').classList.add('hide'); store.set('seen', 1); paused = pausedBeforeRules || !!stop; renderHUD(true); }
  $('#rulesBtn').addEventListener('click', openRules);
  $('#rulesGo').addEventListener('click', closeRules);
  $('#rulesTut').addEventListener('click', () => {
    if (W && !W.over && (W.phase > 0 || W.gods[ME].spent > 0) && !confirm('Start the tutorial? This game will end.')) return;
    closeRules(); newGame(0, true);
  });
  // keep the toasts and info card clear of the score card and the tray
  function layout() {
    document.documentElement.style.setProperty('--topH', $('#score').getBoundingClientRect().bottom + 'px');
    document.documentElement.style.setProperty('--trayH', $('#tray').getBoundingClientRect().height + 'px');
  }
  addEventListener('resize', layout);

  /* ---------- the loop ---------- */
  let last = performance.now(), t0 = last;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (W && !W.over && !paused) {
      if (!ff && W.gods.every((G) => G.done)) ff = true;
      const speed = ff ? 8 : spd;
      acc += dt * speed;
      let steps = 0;
      // events are read after every tick, so an alert stops the clock right there
      while (acc >= SIM.DT && steps < 12 && !W.over && !paused) { SIM.step(W); acc -= SIM.DT; steps++; if (W.events.length) flush(); }
      if (steps >= 12) acc = 0;
      if (paused) acc = 0;
      if (!paused && now - lastWatch > 400) { lastWatch = now; watch(); }
    }
    // what you do while the clock is stopped shows at once
    if (W && W.events.length) flush();
    if (W) {
      view.frame(dt, Math.min(1, acc / SIM.DT), (now - t0) / 1000);
      if (sel) { refreshMask(); if (!lineDraw && !touchy) updatePreview(); }
      syncLabels(); renderHUD(false); renderPrayers(false);
      if (focus && now - lastFocusDraw > 500) { lastFocusDraw = now; drawFocus(); }
    }
    keyMove(dt);
    S.controls.update();
    view.preRender(dt);
    S.K.render(S.renderer, S.scene, S.camera, now / 1000);
    view.postRender();
  }
  function flush() { const evs = W.events.slice(); W.events.length = 0; view.onEvents(evs); onEvents(evs); if (TUT) for (const e of evs) TUT.event(e); }
  ink.show(true);
  S.K.set({ method: 'both', px: 1.1, bands: 3, lod: [9, 20] });
  layout();
  requestAnimationFrame(loop);
  setTimeout(() => {
    const seed = +(new URLSearchParams(location.search).get('seed')) || (Math.random() * 1e6) | 0;
    // the first time you play, the tutorial starts on its own island
    const tut = !store.get('tut', 0);
    newGame(seed, tut); layout();
  }, 30);
  window.HALLOW = { get W() { return W; }, S, view, ink, store, layout, newGame, choose, cancel, act, setFocus, toggleDone, togglePause, playOn, setSpeed, flyTo, goHome, toast: AK.toast,
    get focus() { return focus; }, get sel() { return sel; }, get drawing() { return !!lineDraw; }, get paused() { return paused; }, get stop() { return stop; }, get speed() { return spd; }, set ff(v) { ff = v; } };
};
