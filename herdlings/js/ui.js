/* Herdlings — DOM screens: lobby (slots, mode, species), how-to-play, HUD (timer, goal, player cards), countdown,
   pause and results. Pure presentation: it reports clicks through the `on` callbacks and is told what to show. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  HG.devName = function (dev) {
    if (!dev) return 'CPU';
    if (dev.type === 'kb1') return dev.solo ? 'Keyboard' : 'Keyboard left';
    if (dev.type === 'kb2') return 'Keyboard right';
    if (dev.type === 'pad') return 'Gamepad ' + (dev.index + 1);
    return 'Touch';
  };
  const devHelp = (dev) => (dev.type === 'kb1' ? (dev.solo ? 'WASD or arrows · Space throw · E call' : HG.SCHEMES.kb1.label) : HG.SCHEMES[dev.type].label);
  const readyKey = (dev) => ({ kb1: 'Space', kb2: 'Enter', pad: 'A', touch: 'Ready' }[dev.type]);

  HG.createUI = function (opt) {
    const { icons, on } = opt, SPECIES = HG.SPECIES, TEAMS = HG.TEAMS;
    const coarse = matchMedia('(pointer: coarse)').matches;
    const screens = ['lobby', 'how', 'pause', 'results'];
    function show(name) { for (const s of screens) $(s).hidden = s !== name; }
    const click = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(e); });

    /* ---------- static content ---------- */
    const spCard = (sp, i) => `<div class="spc" style="--c:${sp.color}"><img src="${icons[i]}" alt=""><div><b>${sp.name}</b>${esc(sp.job)}</div></div>`;
    $('speciesCards').innerHTML = SPECIES.map(spCard).join('');
    $('speciesHow').innerHTML = SPECIES.map(spCard).join('');
    const K = (s) => s.split(' / ').map((k) => `<kbd>${esc(k)}</kbd>`).join(' ');
    const rows = [
      ['Move', 'W A S D', 'Arrows', 'Left stick / d-pad', 'Left thumb'],
      ['Throw (hold to keep throwing)', 'Space', 'Enter', 'A / RT', 'Throw'],
      ['Call: whistle (hold)', 'E', 'Right Shift', 'B / LT', 'Call'],
      ['Swap species', 'Q', '/', 'X / RB (LB back)', 'Swap'],
      ['Rush whole crew', 'R', '.', 'Y', 'Rush'],
      ['Pause', 'Esc / P', 'Esc / P', 'Start', 'II'],
    ];
    $('keysTable').innerHTML = '<tr><th></th><th>Keyboard left</th><th>Keyboard right</th><th>Gamepad</th><th>Touch</th></tr>' +
      rows.map((r) => `<tr><th>${r[0]}</th>${r.slice(1).map((c) => `<td>${K(c)}</td>`).join('')}</tr>`).join('');
    $('joinHelp').innerHTML = 'Join with <b>Space</b> (keyboard left, WASD), <b>Enter</b> (keyboard right, arrows) or <b>A</b> on a gamepad' + (coarse ? ', or tap <b>Join</b> in a slot' : '') +
      '. Press it again when ready. <b>E</b> / <b>Right Shift</b> / <b>B</b> leaves. Empty seats can be given to CPUs.';

    /* ---------- lobby ---------- */
    function renderLobby(L) {
      document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === L.mode));
      document.querySelectorAll('#timeSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.v === L.time));
      document.querySelectorAll('#cpuSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === L.cpu));
      $('modeInfo').textContent = L.mode === 'coop'
        ? 'Co-op: everyone shares one nest. Bring home the target amount of loot before sundown. CPUs join in as helpers.'
        : 'Versus: everyone has their own nest. Most loot home by sundown wins. Grab the same loot as a rival and it becomes a tug-of-war.';
      const html = [];
      for (let i = 0; i < 4; i++) {
        const s = L.slots[i], t = TEAMS[i];
        if (!s) {
          html.push(`<div class="slot empty" style="--c:${t.color}"><div class="st"><span>${t.mark} P${i + 1}</span><span>open</span></div><div class="bd">
            <span>Press <b>Space</b>, <b>Enter</b> or <b>A</b> to join</span>
            <span><button class="join" data-act="cpu">+ CPU</button>${coarse && !L.slots.some((x) => x.dev && x.dev.type === 'touch') ? ' <button class="join" data-act="touch">Join (touch)</button>' : ''}</span></div></div>`);
        } else if (s.bot) {
          html.push(`<div class="slot cpu" style="--c:${t.color}"><div class="st"><span>${t.mark} P${i + 1}</span><span>CPU</span></div><div class="bd">
            <b>CPU</b><small>Plays on its own${L.mode === 'coop' ? ' and helps the team' : ''}.</small><span><button class="join" data-act="remove" data-i="${i}">Remove</button></span></div></div>`);
        } else {
          html.push(`<div class="slot human" style="--c:${t.color}"><div class="st"><span>${t.mark} P${i + 1}</span><span>${esc(HG.devName(s.dev))}</span></div><div class="bd">
            <b>Player ${i + 1}</b><small>${esc(devHelp(s.dev))}</small>
            ${s.ready ? '<span class="ready yes">Ready!</span>' : s.dev.type === 'touch' ? '' : `<span class="ready">Press ${readyKey(s.dev)} when ready</span>`}
            ${s.dev.type === 'touch' ? `<span><button class="join" data-act="${s.ready ? 'unready' : 'ready'}" data-i="${i}">${s.ready ? 'Not ready' : 'Ready'}</button> <button class="join" data-act="remove" data-i="${i}">Leave</button></span>` : ''}</div></div>`);
        }
      }
      $('slots').innerHTML = html.join('');
      const humans = L.slots.filter((s) => !s.bot).length;
      $('startBtn').textContent = humans ? 'Start' : 'Play';
    }
    $('slots').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      on.slot(b.dataset.act, b.dataset.i != null ? +b.dataset.i : -1);
    });
    $('modeSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { b.blur(); on.mode(b.dataset.v); } });
    $('cpuSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { b.blur(); on.cpu(b.dataset.v); } });
    $('timeSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { b.blur(); on.time(+b.dataset.v); } });
    click('startBtn', () => on.start());
    click('howBtn', () => on.how(true));
    click('howBack', () => on.how(false));
    click('resumeBtn', () => on.resume());
    click('restartBtn', () => on.restart());
    click('quitBtn', () => on.quit());
    click('againBtn', () => on.again());
    click('lobbyBtn', () => on.quit());
    click('pauseBtn', () => on.pause());
    $('soundChk').addEventListener('change', (e) => on.sound(e.target.checked));

    /* ---------- HUD ---------- */
    let cards = [], cache = [];
    function buildHud(S) {
      const host = $('cards'); host.innerHTML = ''; cards = []; cache = [];
      S.keepers.forEach((k, i) => {
        const el = document.createElement('div');
        el.className = `card p${i}${k.bot ? ' bot' : ''}`; el.style.setProperty('--c', k.color);
        el.innerHTML = `<div class="hd"><b>${k.mark} ${esc(k.name)}</b><span class="score">0</span></div><div class="crew">` +
          SPECIES.map((sp, j) => `<div class="sp" title="${sp.name}"><img src="${icons[j]}" alt="${sp.name}"><em>0</em><small>/0</small></div>`).join('') + '</div>';
        host.appendChild(el);
        cards.push({ el, score: el.querySelector('.score'), sp: [...el.querySelectorAll('.sp')].map((d) => ({ d, em: d.querySelector('em'), sm: d.querySelector('small') })), last: -1 });
      });
      $('goal').hidden = !S.coop;
      $('timer').classList.remove('urgent');
      $('hud').hidden = false;
    }
    function updateHud(S) {
      const left = S.phase === 'ready' ? S.limit : S.limit - S.t;
      const tt = fmt(left); if ($('timer').textContent !== tt) $('timer').textContent = tt;
      $('timer').classList.toggle('urgent', S.phase === 'play' && left <= 10);
      if (S.coop) {
        const sc = S.teams[0].score, txt = `${sc} / ${S.goal}`, g = $('goal');
        if (g._t !== txt) { g._t = txt; g.querySelector('span').textContent = txt; g.querySelector('i').style.width = Math.min(100, (sc / S.goal) * 100) + '%'; }
      }
      S.keepers.forEach((k, i) => {
        const c = cards[i]; if (!c) return;
        const score = S.coop ? Math.round(k.stats.points) : S.teams[k.team].score;
        if (score !== c.last) {
          if (c.last >= 0 && score > c.last) { c.score.classList.remove('bump'); void c.score.offsetWidth; c.score.classList.add('bump'); }
          c.last = score; c.score.textContent = score;
        }
        const n = S.counts(k), key = n.f.join() + '|' + n.all.join() + '|' + k.sel;
        if (cache[i] === key) return; cache[i] = key;
        c.sp.forEach((s, j) => { s.em.textContent = n.f[j]; s.sm.textContent = '/' + n.all[j]; s.d.classList.toggle('sel', j === k.sel); s.d.classList.toggle('none', n.all[j] === 0); });
      });
    }
    function hideHud() { $('hud').hidden = true; }

    /* ---------- countdown ---------- */
    function flash(text) { const el = $('count'); el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
    function onEvents(S, evs) {
      for (const e of evs) {
        if (e.type === 'count' && e.n > 0) flash(String(e.n));
        else if (e.type === 'go') flash('Go!');
        else if (e.type === 'end') flash(S.coop ? (S.result.win ? 'Done!' : 'Sundown!') : 'Sundown!');
      }
    }

    /* ---------- results ---------- */
    function showResults(S) {
      const R = S.result, panel = document.querySelector('#results .panel');
      let title, sub, color;
      if (S.coop) {
        const sc = S.teams[0].score;
        title = R.win ? 'Island cleared!' : 'Out of daylight'; color = R.win ? '#3fbb6c' : '#f7b98a';
        sub = `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < R.stars ? '' : 'off'}">★</span>`).join('')}</div>` +
          (R.win ? `Brought home ${sc} of ${S.goal} with ${fmt(R.timeLeft)} to spare.` : `Brought home ${sc} of ${S.goal}. So close.`);
      } else {
        const win = R.winners.map((i) => S.teams[i]);
        if (win.length === 1) { title = `${win[0].mark} ${S.keepers.find((k) => k.team === win[0].id).name} wins!`; color = win[0].color; }
        else { title = 'Draw!'; color = '#ffc533'; }
        sub = 'Most loot brought home before sundown.';
      }
      panel.style.setProperty('--c', color);
      $('resTitle').textContent = title; $('resSub').innerHTML = sub;
      const ks = S.keepers.slice().sort((a, b) => (S.coop ? b.stats.points - a.stats.points : S.teams[b.team].score - S.teams[a.team].score));
      const won = (k) => (S.coop ? R.win : R.winners.includes(k.team));
      $('resTable').innerHTML = '<tr><th>Player</th><th class="num">Points</th><th class="num">Recruited</th><th class="num">Bonks</th><th class="num">Lost</th><th class="num">Throws</th></tr>' +
        ks.map((k) => `<tr class="${won(k) && !S.coop ? 'win' : ''}"><td><span class="dot" style="--c:${k.color}"></span>${esc(k.name)}</td>
          <td class="num"><b>${S.coop ? Math.round(k.stats.points) : S.teams[k.team].score}</b></td><td class="num">${k.stats.recruits}</td><td class="num">${k.stats.bonks}</td><td class="num">${k.stats.lost}</td><td class="num">${k.stats.throws}</td></tr>`).join('');
      show('results');
    }

    return { show, renderLobby, buildHud, updateHud, hideHud, onEvents, showResults, flash };
  };
})();
