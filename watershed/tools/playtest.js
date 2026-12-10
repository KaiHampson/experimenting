// Node playtest: CPU players for every seat, many games; prints wins by seat, scores, what got played and timings.
// node tools/playtest.js [games] [firstSeed]
const RULES = require('../js/rules.js');
const games = +process.argv[2] || 10, first = +process.argv[3] || 1;
const wins = [0, 0, 0, 0], plays = {}, scores = [], margins = [], blocks = [], yields = [];
let ms = 0, unclaimed = 0, shapeCount = 0, leadChanges = 0, lost = 0, sold = 0, totalPts = 0, plays2 = 0, turns = 0;
for (let g = 0; g < games; g++) {
  const t0 = Date.now(), G = RULES.newGame(first + g, { allCpu: true });
  if (g === 0) for (const p of G.plots) yields.push(p.g + '/' + p.s);
  let leader10 = null;
  while (!G.over) {
    const ps = RULES.cpuTurn(G); turns++; plays2 += ps.length; for (const k of ps) { plays[k] = (plays[k] || 0) + 1; if (RULES.CARDS[k].target === 'point') shapeCount++; }
    const rep = RULES.endTurn(G);
    if (rep) for (const x of rep.players) { lost += x.lostG + x.lostS; sold += x.sold; }
    if (rep && rep.round === 5) leader10 = G.players.map((P, k) => k).sort((a, b) => G.players[b].p - G.players[a].p)[0];
  }
  ms += Date.now() - t0;
  wins[G.winner]++;
  const pts = G.players.map((P) => P.p).sort((a, b) => b - a);
  scores.push(G.players.map((P) => P.p).join('/')); totalPts += G.players.reduce((a, P) => a + P.p, 0); margins.push(pts[0] - pts[1]);
  if (leader10 !== G.winner) leadChanges++;
  const st = RULES.standing(G); blocks.push(st.blocks.join('/'));
  unclaimed += G.plots.filter((p) => p.owner < 0 && p.land >= 15).length;
  console.log(`game ${first + g}: plots ${G.plots.length} winner ${G.players[G.winner].name} scores ${scores[g]} blocks ${blocks[g]} ${Date.now() - t0}ms`);
}
console.log('wins by seat', wins.join(' '), '| mean margin', (margins.reduce((a, b) => a + b, 0) / games).toFixed(1), '| leader at mid-game overtaken', leadChanges + '/' + games);
console.log('unclaimed land blocks at end (avg)', (unclaimed / games).toFixed(1), '| shape plays', shapeCount, '| avg ms/game', Math.round(ms / games));
console.log('plays', JSON.stringify(Object.entries(plays).sort((a, b) => b[1] - a[1])));
console.log('block yields (harvest/stone) game 1', yields.join(' '));console.log(`over the store: ${(lost / games / 4).toFixed(1)} per player per game, sold for ${(sold / games / 4).toFixed(1)} points of ${(totalPts / games / 4).toFixed(1)} average | cards per turn ${(plays2 / turns).toFixed(2)}`);

