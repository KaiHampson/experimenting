// Headless check of the simulation: plays whole rounds with CPU keepers in Node (no browser, no three.js).
//   node tools/simtest.mjs [mode=versus|coop] [players=4] [seed=1] [seconds] [levels, e.g. easy,normal,easy]
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
globalThis.window = globalThis;
for (const f of ['../../party-asset-lab/js/core.js', '../js/data.js', '../js/sim.js', '../js/bots.js']) vm.runInThisContext(fs.readFileSync(path.join(here, f), 'utf8'), { filename: f });
const [mode = 'versus', np = '4', seed = '1', secs] = process.argv.slice(2);
const players = Array.from({ length: +np }, (_, i) => ({ name: 'CPU ' + (i + 1), bot: true }));
const t0 = Date.now();
const S = HG.createSim({ mode, players, seed: +seed, time: secs ? +secs : undefined, ready: 0.1 });
const levels = (process.argv[6] || '').split(',');
const bots = S.keepers.map((k, i) => HG.createBot(S, k, { level: levels[i] || 'normal' }));
const counts = {}; let nanAt = null, steps = 0;
while (S.phase !== 'over' && steps < 60 * 900) {
  S.step(1 / 60, bots.map((b) => b(1 / 60))); steps++;
  for (const e of S.events) counts[e.type] = (counts[e.type] || 0) + 1;
  if (!nanAt) for (const c of S.critters) if (!Number.isFinite(c.x) || !Number.isFinite(c.z)) { nanAt = { t: S.t, c: c.id, state: c.state }; break; }
}
const states = {}; for (const c of S.critters) states[c.state] = (states[c.state] || 0) + 1;
console.log(`map ${S.W}x${S.H}  items ${S.items.length}  crates ${S.crates.length}  camps ${S.camps.length}  ponds ${S.ponds.length} pens ${S.pens.length} pockets ${S.pockets.length} beasts ${S.beasts.length}  goal ${S.goal}/${S.totalValue}`);
console.log('sim time', S.t.toFixed(1), 's in', Date.now() - t0, 'ms real');
console.log('scores', S.teams.map((t) => `${t.name}:${t.score}`).join(' '), 'result', JSON.stringify(S.result));
console.log('keepers', S.keepers.map((k) => `${k.name} crew ${S.crewSize(k)} pts ${k.stats.points.toFixed(0)} rec ${k.stats.recruits} bonk ${k.stats.bonks} lost ${k.stats.lost} throws ${k.stats.throws}`).join('\n         '));
console.log('events', JSON.stringify(counts));
console.log('critter states', JSON.stringify(states), 'NaN', JSON.stringify(nanAt));
console.log('pens open', S.pens.map((p) => p.open).join(','), 'brambles cleared', S.brambles.map((b) => !b.alive).join(','), 'items left', S.items.filter((i) => !i.gone).length);
