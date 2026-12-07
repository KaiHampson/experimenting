// Bot playtests: four CPUs play whole matches of Inward with no person, and we report how the balance holds.
// node inward/tools/playtest.mjs [games=200] [seed0=1] [--one]   (--one prints the story of a single match)
// --set key=value changes a tunable for the run; --set noCards=1 plays without the draft
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SIM = require('../js/sim.js');

const args = process.argv.slice(2), one = args.includes('--one');
// --set key=value (repeatable) changes a tunable in SIM.C for this run, e.g. --set techDiffusion=0
for (let i = 0; i < args.length; i++) if (args[i] === '--set') { const [k, v] = args[i + 1].split('='); if (!(k in SIM.C)) throw new Error(`no tunable ${k}`); SIM.C[k] = +v; args.splice(i, 2); i--; }
const N = +(args.find((a) => /^\d+$/.test(a)) || 200), seed0 = +(args.filter((a) => /^\d+$/.test(a))[1] || 1);

function play(seed, verbose) {
  const s = SIM.create({ seed });
  const snap = [], inc = [0, 0, 0, 0]; let gap = 0;
  while (!s.over) {
    SIM.step(s, 0.5);
    // income, averaged over months 12 to 30 (a single month swings with how many miners are away)
    if (s.t >= 12 && s.t <= 30 && s.t % 1 === 0) { const v = SIM.values(s); s.players.forEach((p, i) => { const r = SIM.rates(s, p); inc[i] += SIM.RES.reduce((a, k) => a + r[k] * v[k], 0); }); gap = Math.max(...inc) / Math.max(1e-9, Math.min(...inc)); }
    if (s.t % 6 === 0) snap.push({ m: s.month, h: Math.round(s.hunger), seg: s.segments, nests: s.worlds.filter((w) => w.nest).length, claims: s.worlds.filter((w) => w.owner >= 0).length, atk: s.players.map((p) => Math.round(SIM.totalAttack(s, p))), a: s.players.map((p) => +SIM.homeR(p).toFixed(1)) });
  }
  if (verbose) { for (const e of s.log) if (e.kind !== 'raidwarn' && e.kind !== 'launch') console.log(`m${String(Math.floor(e.t)).padStart(2)} ${e.text}`); console.log(snap); }
  s.gap = gap; return s;
}

if (one) { const s = play(seed0, true); console.log(s.over, s.stats, s.players.map((p) => ({ n: p.name, res: Object.fromEntries(Object.entries(p.res).map(([k, v]) => [k, Math.round(v)])), ships: p.ships, tech: Object.keys(p.tech), int: p.integrity }))); process.exit(0); }

const agg = { won: 0, why: {}, months: [], winners: [0, 0, 0, 0], margins: [], scores: [[], [], [], []], trades: [], tradeValue: [], exchange: [], joint: [], jointWon: [], solo: [], raids: [], raidsWon: [], cards: [], nests: [], segs: [], comeback: 0, comebackN: 0, parts: [0, 1, 2, 3].map(() => ({ claims: 0, ring: 0, favour: 0, doctrine: 0, ships: 0, firstRingTech: 0 })), techs: [[], [], [], []], hunger: [], claims: [], fav: [], gap: [], embargoed: [] };
for (let i = 0; i < N; i++) {
  const s = play(seed0 + i, false), o = s.over;
  agg.why[o.why] = (agg.why[o.why] || 0) + 1; agg.months.push(o.month);
  if (o.won) { agg.won++; agg.winners[o.winner]++; const t = o.scores.map((x) => x.total).sort((a, b) => b - a); agg.margins.push(t[0] - t[1]); if (s.stats.leaderAt24 >= 0) { agg.comebackN++; if (s.stats.leaderAt24 !== o.winner) agg.comeback++; } }
  o.scores.forEach((x, j) => { agg.scores[j].push(x.total); const q = agg.parts[j]; q.claims += x.claims / N; q.ring += x.ring / N; q.favour += x.favour / N; q.doctrine += x.doctrine / N; });
  s.players.forEach((p, j) => { agg.parts[j].ships += SIM.totalAttack(s, p) / N; agg.parts[j].firstRingTech += (p.tech.ring != null ? p.tech.ring : 40) / N; });
  s.players.forEach((p, j) => agg.techs[j].push(Object.keys(p.tech).length));
  for (const k of ['trades', 'tradeValue', 'exchange', 'joint', 'jointWon', 'solo', 'raids', 'raidsWon', 'cards']) agg[k].push(s.stats[k]);
  if (s.gap) agg.gap.push(s.gap); const odd = SIM.C.embargo >= 0 ? SIM.C.embargo : SIM.C.headStart; if (odd >= 0) agg.embargoed.push(o.scores[odd].total / (o.scores.reduce((a, x) => a + x.total, 0) / 4 || 1));
  agg.nests.push(s.stats.nestsBeaten); agg.segs.push(s.segments); agg.hunger.push(s.hunger);
  agg.claims.push(s.worlds.filter((w) => w.owner >= 0).length); agg.fav.push(s.players.reduce((a, p) => a + p.favour, 0));
}
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), f1 = (x) => Math.round(x * 10) / 10;
console.log(`games ${N}  shared win ${f1((100 * agg.won) / N)}%  ends: ${JSON.stringify(agg.why)}  avg end month ${f1(avg(agg.months))}`);
console.log(`winners by faction (of wins): ${SIM.FACTIONS.map((f, i) => `${f.name} ${f1((100 * agg.winners[i]) / Math.max(1, agg.won))}%`).join('  ')}`);
console.log(`avg score: ${SIM.FACTIONS.map((f, i) => `${f.name} ${f1(avg(agg.scores[i]))}`).join('  ')}   winning margin ${f1(avg(agg.margins))}   leader at month 24 overtaken: ${f1((100 * agg.comeback) / Math.max(1, agg.comebackN))}%`);
console.log(`points by faction (claims / ring / favour / doctrine, attack at end, month Ring tech): ${SIM.FACTIONS.map((f, i) => { const q = agg.parts[i]; return `${f.name} ${f1(q.claims)}/${f1(q.ring)}/${f1(q.favour)}/${f1(q.doctrine)} atk ${Math.round(q.ships)} m${f1(q.firstRingTech)}`; }).join('  ')}`);
console.log(`richest / poorest income (months 12-30): ${(avg(agg.gap)).toFixed(2)}${agg.embargoed.length ? `   the odd player's score vs the table average: ${avg(agg.embargoed).toFixed(2)}` : ''}`);
console.log(`techs: ${SIM.FACTIONS.map((f, i) => `${f.name} ${f1(avg(agg.techs[i]))}`).join('  ')}`);
console.log(`per game: deals ${f1(avg(agg.trades))} (worth ${Math.round(avg(agg.tradeValue))}), exchange worth ${Math.round(avg(agg.exchange))}, joint strikes ${f1(avg(agg.joint))} (won ${f1(avg(agg.jointWon))}), solo fights ${f1(avg(agg.solo))}, raids ${f1(avg(agg.raids))} (held ${f1(avg(agg.raidsWon))}), Nests beaten ${f1(avg(agg.nests))}, segments ${f1(avg(agg.segs))}, claims ${f1(avg(agg.claims))}, favour ${f1(avg(agg.fav))}, cards played ${f1(avg(agg.cards))}, final hunger ${f1(avg(agg.hunger))}`);
