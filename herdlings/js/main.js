/* Herdlings — boot and game loop. Owns the lobby state, runs the simulation at a fixed 60 Hz, feeds its events to
   the view, sound and HUD, and moves between lobby → round → results. While the lobby is open a CPU-only round
   plays behind it as an attract mode.
   URL options (handy for testing): ?auto=versus|coop  &p=kb1,cpu,cpu  &time=240  &seed=7  &cpu=easy|hard  &speed=1  &names=1 */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});
  const STEP = 1 / 60;

  HG.boot = function (THREE, libs) {
    const qs = new URLSearchParams(location.search);
    const host = document.getElementById('stage');
    const LP = LAB.makeLowpoly(THREE);
    const view = HG.createView(THREE, libs.mergeGeometries, LP, host);
    const input = HG.createInput(), audio = HG.createAudio();
    const icons = view.icons();
    const speed = Math.max(0.1, Math.min(20, +qs.get('speed') || 1));

    const L = { slots: [{ bot: true }, { bot: true }], mode: 'versus', time: 240, cpu: qs.get('cpu') === 'hard' ? 'hard' : 'easy' }; // lobby
    const G = { mode: 'lobby', S: null, bots: [], devs: [], cfg: null, acc: 0, overT: 0, goT: -1, A: null, Abots: [], touchEl: null };

    const ui = HG.createUI({
      icons,
      on: {
        slot(act, i) {
          if (act === 'cpu' && L.slots.length < 4) L.slots.push({ bot: true });
          else if (act === 'touch') join({ type: 'touch' });
          else if (act === 'remove' && L.slots[i]) L.slots.splice(i, 1);
          else if (act === 'ready' && L.slots[i]) L.slots[i].ready = true;
          else if (act === 'unready' && L.slots[i]) L.slots[i].ready = false;
          ui.renderLobby(L);
        },
        mode(m) { L.mode = m; ui.renderLobby(L); },
        time(t) { L.time = t; ui.renderLobby(L); },
        cpu(c) { L.cpu = c; ui.renderLobby(L); },
        start: () => startFromLobby(),
        how(open) { G.mode = open ? 'how' : 'lobby'; ui.show(open ? 'how' : 'lobby'); },
        pause: () => setPaused(true),
        resume: () => setPaused(false),
        restart: () => newRound(G.cfg),
        again: () => newRound(Object.assign({}, G.cfg, { seed: (Math.random() * 1e9) | 0 })),
        quit: () => toLobby(),
        sound(v) { audio.enabled = v; },
      },
    });

    /* ---------- lobby ---------- */
    function join(dev) {
      if (L.slots.some((s) => !s.bot && input.sameDev(s.dev, dev))) return;
      const humans = L.slots.filter((s) => !s.bot).length;
      if (L.slots.length >= 4) { const c = L.slots.map((s) => s.bot).lastIndexOf(true); if (c < 0) return; L.slots.splice(c, 1); }
      L.slots.splice(humans, 0, { bot: false, dev, ready: false }); // humans sit before CPUs
      audio.play('wake', 0.8, 0);
    }
    function lobbyInput(presses) {
      let changed = false;
      for (const p of presses) {
        if (G.mode === 'how') { G.mode = 'lobby'; ui.show('lobby'); continue; }
        const i = L.slots.findIndex((s) => !s.bot && input.sameDev(s.dev, p.dev));
        if (p.act === 'ok') { if (i < 0) join(p.dev); else if (!L.slots[i].ready) { L.slots[i].ready = true; audio.play('click', 0.6, 0); } }
        else if (i >= 0) { if (L.slots[i].ready) L.slots[i].ready = false; else L.slots.splice(i, 1); }
        changed = true;
      }
      if (changed) ui.renderLobby(L);
      const humans = L.slots.filter((s) => !s.bot);
      if (humans.length && humans.every((s) => s.ready)) { if (G.goT < 0) G.goT = 0.45; }
      else G.goT = -1;
    }
    function startFromLobby() {
      if (!L.slots.some((s) => !s.bot)) join({ type: 'kb1' });
      if (L.mode === 'versus' && L.slots.length < 2) L.slots.push({ bot: true });
      const kb2 = L.slots.some((s) => s.dev && s.dev.type === 'kb2');
      const players = L.slots.map((s, i) => {
        const dev = s.bot ? null : Object.assign({}, s.dev, s.dev.type === 'kb1' ? { solo: !kb2 } : {});
        return { name: s.bot ? HG.TEAMS[i].name + ' CPU' : 'P' + (i + 1), bot: !!s.bot, dev };
      });
      L.slots.forEach((s) => { if (!s.bot) s.ready = false; });
      newRound({ mode: L.mode, time: L.mode === 'coop' ? Math.round(L.time * 1.25) : L.time, players, cpu: L.cpu, seed: (Math.random() * 1e9) | 0 });
    }
    function toLobby() {
      G.mode = 'lobby'; G.S = null; G.goT = -1;
      ui.hideHud(); ui.renderLobby(L); ui.show('lobby');
      if (G.touchEl) G.touchEl.hidden = true;
      document.body.classList.remove('touching');
      newAttract();
    }

    /* ---------- attract mode: CPUs play behind the lobby ---------- */
    function newAttract() {
      const n = 4;
      G.A = HG.createSim({ mode: 'versus', players: Array.from({ length: n }, (_, i) => ({ name: 'CPU ' + (i + 1), bot: true })), seed: (Math.random() * 1e9) | 0, time: 150, ready: 0 });
      G.Abots = G.A.keepers.map((k) => HG.createBot(G.A, k));
      view.build(G.A);
    }

    /* ---------- rounds ---------- */
    function newRound(cfg) {
      G.cfg = cfg;
      const S = HG.createSim({ mode: cfg.mode, players: cfg.players.map((p) => ({ name: p.name, bot: p.bot })), seed: cfg.seed, time: cfg.time });
      G.S = S; G.devs = cfg.players.map((p) => p.dev); G.bots = S.keepers.map((k) => (k.bot ? HG.createBot(S, k, { level: cfg.cpu === 'hard' ? 'normal' : 'easy' }) : null));
      G.acc = 0; G.overT = 0; G.mode = 'play'; G.A = null;
      view.build(S); audio.setFocus(view.world.camT);
      ui.show(null); ui.buildHud(S); ui.updateHud(S);
      const touch = G.devs.some((d) => d && d.type === 'touch');
      if (touch) { G.touchEl = input.buildTouch(document.body); G.touchEl.hidden = false; }
      else if (G.touchEl) G.touchEl.hidden = true;
      document.body.classList.toggle('touching', touch);
    }
    function setPaused(p) {
      if (p && G.mode === 'play' && G.S.phase !== 'over') { G.mode = 'paused'; ui.show('pause'); }
      else if (!p && G.mode === 'paused') { G.mode = 'play'; ui.show(null); G.acc = 0; }
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

    function stepRound(dt) {
      const S = G.S;
      G.acc = Math.min(G.acc + dt * speed, STEP * 8 * speed);
      let wantPause = false;
      while (G.acc >= STEP) {
        G.acc -= STEP;
        const inputs = S.keepers.map((k, i) => {
          if (G.bots[i]) return G.bots[i](STEP);
          const r = input.get(G.devs[i], STEP); if (r.pause) wantPause = true; return r;
        });
        S.step(STEP, inputs);
        if (S.events.length) { view.onEvents(S, S.events); audio.onEvents(S.events); ui.onEvents(S, S.events); }
        if (S.phase === 'over') break;
      }
      return wantPause;
    }
    function stepAttract(dt) {
      const A = G.A; if (!A) return;
      for (let n = 0, steps = Math.min(4, Math.round(dt / STEP) || 1); n < steps; n++) {
        A.step(STEP, G.Abots.map((b) => b(STEP)));
        if (A.events.length) view.onEvents(A, A.events);
      }
      if (A.phase === 'over') newAttract();
    }

    /* ---------- main loop ---------- */
    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      const presses = input.lobbyPresses(), pausePress = input.anyPause();
      try {
        if (G.mode === 'lobby' || G.mode === 'how') {
          lobbyInput(presses);
          if (G.goT >= 0) { G.goT -= dt; if (G.goT < 0) startFromLobby(); }
          stepAttract(dt);
          if (G.A) view.render(G.A, dt, { attract: true, reticles: false });
        } else if (G.mode === 'play') {
          const S = G.S, pad = stepRound(dt);
          if ((pausePress || pad || (input.touch.pause)) && S.phase !== 'over') setPaused(true);
          input.touch.pause = false;
          ui.updateHud(S);
          if (S.phase === 'over') {
            G.overT += dt;
            if (G.overT > 1.8 && G.mode === 'play') {
              G.mode = 'results';
              const humanTeams = S.keepers.filter((k) => !k.bot).map((k) => k.team);
              audio.result(S.coop ? S.result.win : humanTeams.some((t) => S.result.winners.includes(t)));
              ui.showResults(S);
            }
          }
          view.render(S, dt, { humansOnly: true, names: qs.get('names') === '1' });
          audio.setFocus(view.world.camT);
        } else if (G.mode === 'paused') {
          if (presses.some((p) => p.act === 'ok')) setPaused(false);
          if (pausePress) setPaused(false);
          view.render(G.S, 0, { humansOnly: true });
        } else if (G.mode === 'results') {
          for (const p of presses) { if (p.act === 'ok') newRound(Object.assign({}, G.cfg, { seed: (Math.random() * 1e9) | 0 })); else toLobby(); break; }
          view.render(G.S, dt * 0.5, { humansOnly: true });
        }
      } catch (err) {
        console.error(err);
        G.error = err;
      }
      input.endFrame();
    }

    /* ---------- start ---------- */
    document.getElementById('loading').hidden = true;
    const auto = qs.get('auto');
    if (auto === 'versus' || auto === 'coop') {
      const list = (qs.get('p') || 'kb1,cpu,cpu,cpu').split(',').slice(0, 4);
      L.mode = auto; L.slots = list.map((d) => (d === 'cpu' ? { bot: true } : { bot: false, dev: d.startsWith('pad') ? { type: 'pad', index: +d.slice(3) || 0 } : { type: d } }));
      const kb2 = list.includes('kb2');
      const players = L.slots.map((s, i) => ({ name: s.bot ? HG.TEAMS[i].name + ' CPU' : 'P' + (i + 1), bot: !!s.bot, dev: s.bot ? null : Object.assign({}, s.dev, s.dev.type === 'kb1' ? { solo: !kb2 } : {}) }));
      if (auto === 'versus' && players.length < 2) players.push({ name: HG.TEAMS[players.length].name + ' CPU', bot: true, dev: null });
      newRound({ mode: auto, time: +qs.get('time') || undefined, players, cpu: L.cpu, seed: +qs.get('seed') || 1 });
    } else {
      ui.renderLobby(L); ui.show('lobby'); newAttract();
    }
    requestAnimationFrame(frame);

    // debug handle for the console and automated checks
    HG.game = { G, L, view, input, audio, ui, get S() { return G.S || G.A; }, start: startFromLobby, newRound, toLobby };
  };
})();
