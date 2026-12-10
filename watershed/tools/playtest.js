// Node playtest: CPU players for every seat, many games; prints wins by seat, scores, what got played and timings.
// node tools/playtest.js [games] [firstSeed]
const RULES = require('../js/rules.js');
const games = +process.argv[2] || 10, first = +process.argv[3] || 1;
const wins = [0, 0, 0, 0], plays = {}, margins = [], incomes = {};
let ms = 0, wild = 0, leadChanges = 0, lost = 0, sold = 0, totalPts = 0, nPlays = 0, turns = 0, towns = 0, seized = 0;
for (let g = 0; g < games; g++) {
  const t0 = Date.now(), G = RULES.newGame(first + g, { allCpu: true });
  let mid = null;
  while (!G.over) {
    const r0 = G.round;
    const ps = RULES.cpuTurn(G); turns++; nPlays += ps.length; for (const k of ps) plays[k] = (plays[k] || 0) + 1;
    const rep = RULES.endTurn(G);
    if (rep) {
      for (const x of rep.players) { lost += x.lostG + x.lostS; sold += x.sold; (incomes[r0] = incomes[r0] || []).push(x.g + x.s); }
      if (rep.round === 5) mid = G.players.map((P, k) => k).sort((a, b) => G.players[b].p - G.players[a].p)[0];
    }
  }
  ms += Date.now() - t0;
  wins[G.winner]++;
  const pts = G.players.map((P) => P.p).sort((a, b) => b - a);
  totalPts += pts.reduce((a, b) => a + b, 0); margins.push(pts[0] - pts[1]);
  if (mid !== G.winner) leadChanges++;
  const st = RULES.standing(G), land = st.land.reduce((a, b) => a + b, 0);
  wild += 1 - land / G.L.nLand; towns += G.towns.length;
  seized += G.log.filter((e) => e.key === 'seize').length;
  const regions = st.lead.map((w) => (w < 0 ? '-' : w)).join('');
  console.log(`game ${first + g}: winner ${G.players[G.winner].name} scores ${G.players.map((P) => P.p).join('/')} ground ${st.land.join('/')} towns ${G.towns.length} region leads ${regions} ${Date.now() - t0}ms`);
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log('wins by seat', wins.join(' '), '| mean margin', avg(margins), '| leader at mid-game overtaken', leadChanges + '/' + games);
console.log('wild ground at end', Math.round((wild / games) * 100) + '%', '| towns per game', (towns / games).toFixed(1), '| seized', seized, '| avg ms/game', Math.round(ms / games));
console.log('income (harvest+stone) by season', Object.keys(incomes).map((r) => r + ':' + avg(incomes[r])).join(' '));
console.log('plays', JSON.stringify(Object.entries(plays).sort((a, b) => b[1] - a[1])));
console.log(`over the store: ${(lost / games / 4).toFixed(1)} per player per game, sold for ${(sold / games / 4).toFixed(1)} points of ${(totalPts / games / 4).toFixed(1)} average | cards per turn ${(nPlays / turns).toFixed(2)}`);
