/* Herdlings Tabletop — CPU keepers. A greedy planner: for every hex the keeper could walk to, it lists the jobs in
   throwing range (carry loot home, fight a beast, chew a bramble, pull a lever, steal or help, crowd the hill on the
   Tide's last day), fills them with the cheapest herdlings that can do them, and keeps the walk that scores best.
   Easy CPUs skip jobs at random and never steal; hard ones also read the face-down tokens already on the table. */
(function () {
  'use strict';
  const HT = window.HT;
  const sum = (a) => a[0] + a[1] + a[2] + a[3];
  const CARRY = (n) => n[0] * HT.UNIT[0].carry + n[1] * HT.UNIT[1].carry + n[2] * HT.UNIT[2].carry + n[3] * HT.UNIT[3].carry;
  const canThrow = (G, sp, from, hex) => { const d = HT.hdist(G.at(from), G.at(hex)); return d >= 1 && d <= HT.UNIT[sp].range && HT.canLand(G, sp, G.at(hex)); };

  HT.planCPU = function (G, pid) {
    const P = G.players[pid], hard = P.level === 'hard';
    const rnd = LAB.rng(((G.seed * 7919) ^ (G.day * 131 + pid * 977 + 13)) >>> 0);
    const tasks = listTasks(G, pid, hard, rnd);
    const reach = HT.keeperReach(G, pid);
    let best = null;
    for (const [pos] of reach) {
      const r = allocate(G, pid, pos, tasks, hard);
      r.score += positional(G, pid, pos, tasks, hard);
      if (!hard) r.score += rnd.f(0, 2);
      if (!best || r.score > best.score) best = Object.assign(r, { pos });
    }
    const eveTide = G.omen.revealed && G.omen.id === 'tide' && G.day >= HT.RULES.days;
    // call everyone back when the crews in reach are stuck (loot that hasn't moved for two days and nobody is fighting over)
    const near = G.groups.filter((g) => g.owner === pid && HT.hdist(G.at(g.hex), G.at(best.pos)) <= HT.RULES.whistle);
    const stuck = (g) => { const it = g.item != null && G.items.find((i) => i.id === g.item); return it && (it.stall || 0) >= 2 && HT.sides(G, it).length === 1; };
    const recallAll = near.some(stuck) && near.every((g) => HT.isIdle(G, g) || stuck(g));
    const plan = { move: best.pos, whistle: eveTide ? 'none' : recallAll ? 'all' : 'idle', throws: best.throws, decoys: [], hatch: pickHatch(G, P) };
    // decoys: face-down tokens on loot the CPU is not going for
    const used = new Set(plan.throws.map((t) => t.hex));
    const spots = G.items.filter((it) => !it.gone && !used.has(it.hex) && HT.hdist(G.at(best.pos), G.at(it.hex)) <= 3).sort((a, b) => b.v - a.v);
    for (const it of hard ? spots : rnd.shuffle(spots)) { if (plan.decoys.length >= HT.RULES.decoys) break; if (!hard && rnd.chance(0.5)) continue; plan.decoys.push(it.hex); }
    const err = HT.validate(G, pid, plan);
    if (err) { console.warn('CPU plan rejected:', err, plan); return HT.emptyPlan(G, pid); }
    return plan;
  };

  /* ---------- jobs on the board ---------- */
  function listTasks(G, pid, hard, rnd) {
    const P = G.players[pid], side = P.team, out = [];
    const daysLeft = HT.RULES.days - G.day + 1; // today included
    const lead = Math.max(...G.players.filter((p) => p.team !== side).map((p) => p.renown), -1);
    const omen = G.omen.revealed ? G.omen.id : null;
    // strength on a hex promised by plans already made: teammates' in co-op, a guess from rivals' face-down tokens
    const promised = {}, threat = {};
    for (const q of G.planOrder) {
      const pl = G.plans[q]; if (!pl || q === pid) continue;
      if (G.players[q].team === side) for (const t of pl.throws) promised[t.hex] = (promised[t.hex] || 0) + CARRY(t.n);
      else if (hard) for (const t of [...pl.throws.map((x) => x.hex), ...(pl.decoys || [])]) threat[t] = (threat[t] || 0) + 2;
    }
    const tideRisk = (h) => omen === 'tide' && !h.causeway && h.terrain !== 'nest' && h.ring >= G.R - G.flooded - 1;

    for (const it of G.items) {
      if (it.gone || HT.beastAt(G, it.hex)) continue;
      const h = G.at(it.hex), sides = HT.sides(G, it);
      const own = (sides.find((s) => s.side === side) || { str: 0 }).str + (promised[it.hex] || 0);
      const rivals = sides.filter((s) => s.side !== side), rivalStr = rivals.length ? rivals[0].str : 0;
      const floatOnly = h.region.startsWith('island:');
      if (h.region !== 'main' && !floatOnly) continue; // still sealed in a pen or hollow
      const dest = HT.destFor(G, it, side, floatOnly), path = HT.itemPath(G, it.hex, dest, floatOnly);
      if (!path) continue;
      let v = it.v;
      if (it.kind === 'acorn') v = 80;
      if (it.kind === 'ember') { const have = G.coop ? G.teamEmbers || 0 : P.embers; v = 20 + have * 15; }
      if (G.coop && G.day >= HT.RULES.days - 2) v *= 1.3;
      const fast = it.rolls || (it.w <= 3 && path.length >= 3), speed = fast ? 2 : 1, days = Math.ceil(path.length / speed);
      if (days > daysLeft + (it.rolls ? 0 : 1) && !(omen === 'tide' && G.day >= HT.RULES.days)) continue; // won't get home in time
      if (days > daysLeft) v *= 0.4;
      if (tideRisk(h)) v *= 0.3;
      const want = Math.max(it.w, rivalStr + 1 + (threat[it.hex] || 0)) - own;
      const value = v / (1 + days * 0.35);
      if (rivalStr > 0) { // someone else is already on it
        if (!hard) continue;
        const rivalOwners = rivals.flatMap((s) => [...s.owners]);
        const deny = rivalOwners.some((o) => G.players[o].renown >= lead) ? 1.3 : 1;
        out.push({ kind: 'steal', hex: it.hex, it, need: want, rivalN: rivals.reduce((s, r) => s + r.n, 0), value: value * 0.8 * deny, floatOnly });
        continue;
      }
      if (want <= 0) { // already moving; top it up to the fast pace if it is worth it
        if (!it.rolls && own < HT.fastAt(it.w) && it.v >= 6) out.push({ kind: 'carry', hex: it.hex, it, need: HT.fastAt(it.w) - own, value: value * 0.35, floatOnly, optional: true });
        continue;
      }
      out.push({ kind: 'carry', hex: it.hex, it, need: want, value, floatOnly, fast: fast && !it.rolls ? HT.fastAt(it.w) - own : 0, partial: it.w >= 5 && !rivalStr });
    }
    // help a trailing rival who is stuck (versus only)
    if (!G.coop) for (const it of G.items) {
      if (it.gone || it.kind === 'acorn' || it.kind === 'ember' || HT.beastAt(G, it.hex)) continue;
      const sides = HT.sides(G, it); if (sides.length !== 1 || sides[0].side === side) continue;
      const owner = G.players.find((p) => p.team === sides[0].side);
      if (owner.renown >= P.renown || owner.renown >= lead) continue;
      const need = it.w - sides[0].str; if (need <= 0 || need > 4) continue;
      out.push({ kind: 'help', hex: it.hex, it, need, value: Math.max(1, Math.floor(it.v / 3)) * 0.8, help: owner.id, floatOnly: G.at(it.hex).region.startsWith('island:') });
    }
    for (const b of G.beasts) {
      if (!b.alive) continue;
      const own = HT.groupsAt(G, b.hex).filter((g) => HT.sideOf(G, g) === side).reduce((s, g) => s + g.n[0] * 2 + g.n[1] + g.n[2] + g.n[3], 0);
      const reward = b.queen ? (G.coop ? 60 : HT.RULES.queenBlow + 6) : 10;
      if (b.queen && !G.coop && G.players[b.target] && G.players[b.target].id !== pid && !hard) continue;
      out.push({ kind: 'fight', hex: b.hex, beast: b, need: Math.max(1, b.hp - own), value: reward * (b.queen ? 0.6 : 0.55), queen: b.queen });
    }
    for (const br of G.brambles) {
      if (br.cleared) continue;
      const inside = G.items.filter((it) => !it.gone && G.at(it.hex).region === br.region).reduce((s, it) => s + it.v, 0);
      if (!inside) continue;
      const own = HT.groupsAt(G, br.hex).reduce((s, g) => s + g.n[0], 0);
      out.push({ kind: 'chew', hex: br.hex, need: Math.max(1, br.hp - own), value: inside * 0.4 });
    }
    for (const pen of G.pens) {
      if (pen.open) continue;
      const inside = G.items.filter((it) => !it.gone && G.at(it.hex).region === pen.region).reduce((s, it) => s + it.v, 0);
      if (!inside) continue;
      const own = HT.groupsAt(G, pen.lever).reduce((s, g) => s + g.n[1], 0);
      out.push({ kind: 'lever', hex: pen.lever, need: Math.max(0, HT.RULES.leverNeed - own), value: inside * 0.4 });
    }
    if (omen === 'tide' && G.day >= HT.RULES.days) for (const h of G.list) if (h.ring <= 1 && h.terrain !== 'hearth') out.push({ kind: 'hill', hex: h.key, need: 99, value: 1 });
    // easy CPUs overlook things
    if (!hard) for (const t of out) { t.value *= rnd.f(0.6, 1.4); if (rnd.chance(0.25)) t.value = 0; }
    return out.filter((t) => t.value > 0).sort((a, b) => b.value - a.value);
  }

  /* ---------- fill the jobs from one keeper position ---------- */
  function allocate(G, pid, pos, tasks, hard) {
    const P = G.players[pid], avail = P.followers.slice(), throws = [];
    let score = 0;
    // one throw per hex and species, so each is checked against its own range
    const take = (hex, sp, k, help, item) => { if (k <= 0) return; avail[sp] -= k; let t = throws.find((x) => x.hex === hex && x.help === help && x.sp === sp && x.item === item); if (!t) { t = { hex, n: [0, 0, 0, 0], help, sp, item }; throws.push(t); } t.n[sp] += k; };
    const reachable = (sp, hex) => canThrow(G, sp, pos, hex);
    for (const t of tasks) {
      if (!sum(avail)) break;
      if (t.kind === 'carry' || t.kind === 'help' || t.kind === 'steal') {
        const order = t.floatOnly ? [3] : [2, 3, 1, 0];
        const pick = [0, 0, 0, 0]; let str = 0, bonk = 0;
        if (t.kind === 'steal' && reachable(0, t.hex)) { bonk = Math.min(avail[0], t.rivalN, 3); pick[0] = bonk; } // Chompers bonk first
        const need = t.kind === 'steal' ? Math.max(t.it.w, t.need - bonk * 1.5) : t.need;
        for (const sp of order) {
          if (!reachable(sp, t.hex)) continue;
          while (str < need && avail[sp] - pick[sp] > 0) { pick[sp]++; str += HT.UNIT[sp].carry; }
        }
        let gain = t.value;
        if (str < need) {
          if (t.optional && str > 0) gain = t.value * (str / need);
          else if (t.partial && str >= need / 2) gain = t.value * 0.45 * (str / need); // wait on it; more come tomorrow
          else continue;
        } else if (t.fast) { // light loot on a long road: send enough to run it home at double pace
          for (const sp of order) { if (!reachable(sp, t.hex)) continue; while (str < t.fast && avail[sp] - pick[sp] > 0 && sp !== 0) { pick[sp]++; str += HT.UNIT[sp].carry; } }
        }
        if (t.kind === 'steal' && !hard) continue;
        for (let sp = 0; sp < 4; sp++) take(t.hex, sp, pick[sp], t.kind === 'help' ? t.help : undefined, t.it.id);
        score += gain;
      } else if (t.kind === 'fight') {
        let dmg = 0; const pick = [0, 0, 0, 0];
        for (const sp of [0, 2, 1, 3]) { if (!reachable(sp, t.hex)) continue; while (dmg < t.need && avail[sp] - pick[sp] > 0) { pick[sp]++; dmg += sp === 0 ? 2 : 1; } }
        if (dmg < Math.min(t.need, t.queen ? 6 : 4)) continue;
        for (let sp = 0; sp < 4; sp++) take(t.hex, sp, pick[sp]);
        score += t.value * Math.min(1, dmg / t.need) - sum(pick) * 0.4; // each fighter risks a bite
      } else if (t.kind === 'chew') {
        if (!reachable(0, t.hex)) continue;
        const k = Math.min(avail[0], t.need); if (!k) continue;
        take(t.hex, 0, k); score += t.value * (k / t.need) * (k >= t.need ? 1 : 0.6);
      } else if (t.kind === 'lever') {
        if (!t.need || !reachable(1, t.hex) || avail[1] < t.need) continue;
        take(t.hex, 1, t.need); score += t.value;
      } else if (t.kind === 'hill') {
        for (const sp of [3, 0, 1, 2]) if (reachable(sp, t.hex) && avail[sp] > 0) { score += avail[sp] * (sp === 3 ? 2 : 1); take(t.hex, sp, avail[sp]); }
      }
    }
    for (const t of throws) { delete t.sp; if (t.help === undefined) delete t.help; if (t.item === undefined) delete t.item; }
    return { throws: throws.filter((t) => sum(t.n) > 0), score };
  }

  /* ---------- where it is good to stand ---------- */
  function positional(G, pid, pos, tasks, hard) {
    const P = G.players[pid], here = G.at(pos), daysLeft = HT.RULES.days - G.day;
    let s = 0;
    for (const c of G.camps) if (c.n > 0 && HT.hdist(G.at(c.hex), here) <= HT.RULES.whistle) s += c.n * (daysLeft >= 3 ? 3 : 1.2);
    for (const g of G.groups) {
      if (g.owner !== pid || HT.hdist(G.at(g.hex), here) > HT.RULES.whistle) continue;
      const it = g.item != null && G.items.find((i) => i.id === g.item);
      if (HT.isIdle(G, g) || (it && (it.stall || 0) >= 2)) s += sum(g.n) * 0.8;
    }
    // drift toward what is still worth doing tomorrow: being in throwing range of it
    for (const t of tasks.slice(0, 8)) s += (t.value * 0.3) / (1 + Math.max(0, HT.hdist(G.at(t.hex), here) - 2));
    // standing on the hill when the Tide is due
    if (G.omen.revealed && G.omen.id === 'tide' && daysLeft <= 1 && here.ring <= 3) s += 3 - here.ring * 0.5;
    if (hard && G.omen.revealed && G.omen.id === 'queen') { const q = G.beasts.find((b) => b.queen && b.alive); if (q) s += 2 / (1 + HT.hdist(G.at(q.hex), here)); }
    return s;
  }

  /* ---------- what to hatch next ---------- */
  function pickHatch(G, P) {
    const crew = HT.crewBySp(P, G);
    const islandLoot = G.items.some((it) => !it.gone && G.at(it.hex).region.startsWith('island:'));
    const closedPen = G.pens.some((p) => !p.open);
    const beasts = G.beasts.some((b) => b.alive) || (G.day >= 3 && G.day < 7);
    if (islandLoot && crew[3] < 3) return 3;
    if (closedPen && crew[1] < 3) return 1;
    if ((beasts || G.brambles.some((b) => !b.cleared)) && crew[0] < 3) return 0;
    if (G.omen.revealed && G.omen.id === 'tide') return 3;
    return 2;
  }
})();
