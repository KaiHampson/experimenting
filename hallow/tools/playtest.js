// Node playtest: four computer gods play whole games. Usage: node tools/playtest.js [games] [firstSeed] [--log]
const SIM = require('../js/sim.js');
const games = +process.argv[2] || 4, seed0 = +process.argv[3] || 1, log = process.argv.includes('--log');
const wins = [0, 0, 0, 0], plays = {}, sum = { praise: [0, 0, 0, 0], pop: 0, deaths: {}, villages: 0, granted: 0, converts: 0, births: 0, ms: 0 };
for (let g = 0; g < games; g++) {
  const t0 = Date.now(), W = SIM.newWorld(seed0 + g, { allCpu: true });
  const deaths = {}; let granted = 0, converts = 0, births = 0;
  while (!W.over) {
    SIM.step(W);
    for (const e of W.events) {
      if (e.type === 'cast') plays[e.key] = (plays[e.key] || 0) + 1;
      if (e.type === 'death') deaths[e.why] = (deaths[e.why] || 0) + 1;
      if (e.type === 'granted') granted++;
      if (e.type === 'convert') converts++;
      if (e.type === 'birth') births++;
      if (e.type === 'payout' && log) {
        const bel = SIM.believers(W), vs = W.villages.filter((v) => v.alive);
        console.log(`  phase ${e.phase} ${SIM.SEASONS[e.season]}: pay ${e.tot.join('/')} praise ${W.gods.map((G) => G.praise).join('/')} believers ${bel.join('/')} villages ${vs.length} food ${vs.map((v) => v.food | 0).join(',')} mood ${vs.map((v) => v.mood.toFixed(1)).join(',')} fields ${W.fields.size} animals ${W.animals.length}`);
      }
    }
    W.events.length = 0;
  }
  const ms = Date.now() - t0;
  wins[W.winner]++;
  W.gods.forEach((G, k) => (sum.praise[k] += G.praise));
  sum.pop += W.people.length; sum.villages += W.villages.filter((v) => v.alive).length; sum.granted += granted; sum.converts += converts; sum.births += births; sum.ms += ms;
  for (const [k, v] of Object.entries(deaths)) sum.deaths[k] = (sum.deaths[k] || 0) + v;
  console.log(`island ${seed0 + g}: winner ${W.gods[W.winner].name} praise ${W.gods.map((G) => G.praise).join('/')} people ${W.people.length} villages ${W.villages.filter((v) => v.alive).length} wishes ${granted} converts ${converts} births ${births} deaths ${JSON.stringify(deaths)} ${ms}ms`);
}
console.log('wins', wins.join('/'), 'avg praise', sum.praise.map((p) => (p / games).toFixed(0)).join('/'), 'people', (sum.pop / games).toFixed(0), 'villages', (sum.villages / games).toFixed(1), 'wishes', (sum.granted / games).toFixed(1), 'converts', (sum.converts / games).toFixed(0), 'births', (sum.births / games).toFixed(0), 'ms/game', (sum.ms / games).toFixed(0));
console.log('deaths', JSON.stringify(sum.deaths));
console.log('plays', JSON.stringify(Object.entries(plays).sort((a, b) => b[1] - a[1])));
