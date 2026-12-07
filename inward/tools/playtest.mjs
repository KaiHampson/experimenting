// Bot playtests: four CPUs play whole matches of Inward with no person, and we report how the balance holds.
// node inward/tools/playtest.mjs [games=200] [seed0=1] [--one]   (--one prints the story of a single match)
// --set key=value changes a tunable for the run (repeatable); --set noCards=1 plays without the draft
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SIM = require('../js/sim.js');

const args = process.argv.slice(2), one = args.includes('--one');
for (let i = 0; i < args.length; i++) if (args[i] === '--set') { const [k, v] = args[i + 1].split('='); if (!(k in SIM.C)) throw new Error(`no tunable ${k}`); SIM.C[k] = +v; args.splice(i, 2); i--; }
const nums = args.filter((a) => /^\d+$/.test(a)), N = +(nums[0] || 200), seed0 = +(nums[1] || 1);

function play(seed, verbose) {
  const s = SIM.create({ seed });
  const inc = [0, 0, 0, 0], snap = [];
  while (!s.over) {
    const r = SIM.endTurn(s); if (!r.ok) throw new Error(r.why);
    if (s.t >= 8 && s.t <= 20) s.players.forEach((p, i) => { inc[i] += SIM.income(s, p); });
    if (s.t % 5 === 0) snap.push({ t: s.t, h: Math.round(s.hunger), seg: s.segments, nests: s.worlds.filter((w) => w.nest).length, claims: s.worlds.filter((w) => w.owner >= 0).length, ships: s.players.map((p) => SIM.ownedShips(p)), light: s.players.map((p) => Math.round(p.light)) });
  }
  if (verbose) { for (const e of s.log) console.log(`t${String(e.t).padStart(2)} ${e.text}`); console.log(snap); }
  s.gap = Math.max(...inc) / Math.max(1e-9, Math.min(...inc));
  return s;
}

if (one) { const s = play(seed0, true); console.log(s.over.why, s.over.t, s.stats); console.log(s.players.map((p) => ({ n: p.name, ships: SIM.ownedShips(p), light: Math.round(p.light), held: SIM.held(s, p), up: Object.keys(p.up), int: p.integrity, score: SIM.score(s, p) }))); process.exit(0); }

const agg = { won: 0, why: {}, turns: [], winners: [0, 0, 0, 0], margins: [], scores: [[], [], [], []], parts: [0, 1, 2, 3].map(() => ({ claims: 0, ring: 0, favour: 0, doctrine: 0 })), gap: [], hunger: [], comeback: 0, comebackN: 0, st: {} };
for (let i = 0; i < N; i++) {
  const s = play(seed0 + i, false), o = s.over;
  agg.why[o.why] = (agg.why[o.why] || 0) + 1; agg.turns.push(o.t); agg.gap.push(s.gap); agg.hunger.push(s.hunger);
  for (const k in s.stats) agg.st[k] = (agg.st[k] || 0) + s.stats[k];
  o.scores.forEach((x, j) => { agg.scores[j].push(x.total); for (const k of ['claims', 'ring', 'favour', 'doctrine']) agg.parts[j][k] += x[k]; });
  if (o.won) {
    agg.won++; agg.winners[o.winner]++;
    const t = o.scores.map((x) => x.total).sort((a, b) => b - a); agg.margins.push(t[0] - t[1]);
    if (s.stats.leaderAt20 >= 0) { agg.comebackN++; if (s.stats.leaderAt20 !== o.winner) agg.comeback++; }
  }
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), pc = (x) => (100 * x).toFixed(1) + '%', f1 = (x) => (Math.round(x * 10) / 10).toString();
const names = SIM.FACTIONS.map((f) => f.name);
console.log(`games ${N}  shared win ${pc(agg.won / N)}  ends: ${JSON.stringify(agg.why)}  avg end turn ${f1(avg(agg.turns))}`);
console.log(`winners by faction (of wins): ${names.map((n, i) => `${n} ${pc(agg.winners[i] / Math.max(1, agg.won))}`).join('  ')}`);
console.log(`avg score: ${names.map((n, i) => `${n} ${f1(avg(agg.scores[i]))}`).join('  ')}   winning margin ${f1(avg(agg.margins))}   leader at turn 20 overtaken: ${pc(agg.comeback / Math.max(1, agg.comebackN))}`);
console.log(`points (claims / ring / favour / doctrine): ${names.map((n, i) => `${n} ${['claims', 'ring', 'favour', 'doctrine'].map((k) => f1(agg.parts[i][k] / N)).join('/')}`).join('  ')}`);
console.log(`richest / poorest income (turns 8-20): ${f1(avg(agg.gap) * 100 / 100)}   final hunger ${f1(avg(agg.hunger))}`);
console.log(`per game: ${Object.entries(agg.st).filter(([k]) => k !== 'leaderAt20').map(([k, v]) => `${k} ${f1(v / N)}`).join(', ')}`);
