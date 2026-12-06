// Headless playtest: whole matches between CPU keepers in Node, no browser.
//   node tools/playtest.mjs                      a sweep: every omen × 2–4 players × co-op, several seeds, summary table
//   node tools/playtest.mjs one 3 tide 7 [levels] one match with its story log (players, omen, seed, e.g. hard,easy,easy)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
globalThis.window = globalThis;
for (const f of ['../../party-asset-lab/js/core.js', '../../herdlings/js/data.js', '../js/rules.js', '../js/ai.js'])
  vm.runInThisContext(fs.readFileSync(path.join(here, f), 'utf8'), { filename: f });
const HT = globalThis.HT;

function play({ n, omen, seed, mode = 'versus', levels = [] }) {
  const G = HT.createGame({ mode, omen, seed, players: Array.from({ length: n }, (_, i) => ({ name: HG.TEAMS[i].name, cpu: true, level: levels[i] || 'hard' })) });
  const counts = {};
  let guard = 0;
  while (!G.result && guard++ < 20) {
    HT.dawn(G);
    for (const pid of G.planOrder) { const err = HT.submit(G, pid, HT.planCPU(G, pid)); if (err) throw new Error(`day ${G.day} P${pid}: ${err}`); }
    for (const step of HT.resolveAll(G)) for (const e of step.events) counts[e.type] = (counts[e.type] || 0) + 1;
    check(G);
  }
  return { G, counts };
}
// invariants: herdling counts never go negative, groups are never empty, items are where groups say
function check(G) {
  for (const P of G.players) {
    for (const v of [...P.followers, ...P.returning]) if (v < 0 || !Number.isInteger(v)) throw new Error(`day ${G.day}: bad follower count for ${P.name}: ${P.followers}`);
  }
  for (const g of G.groups) {
    if (!HT.sum(g.n) || g.n.some((v) => v < 0)) throw new Error(`day ${G.day}: bad group ${JSON.stringify(g)}`);
    if (g.item != null) { const it = G.items.find((i) => i.id === g.item); if (!it || it.gone || it.hex !== g.hex) throw new Error(`day ${G.day}: group ${g.id} points at a missing item`); }
  }
}

const args = process.argv.slice(2);
if (args[0] === 'one') {
  const [, n = '3', omen = 'tide', seed = '1', lv = ''] = args;
  const mode = omen.startsWith('coop') ? 'coop' : 'versus';
  const om = omen.replace(/^coop-?/, '') || undefined;
  const { G, counts } = play({ n: +n, omen: om, seed: +seed, mode, levels: lv.split(',') });
  for (const e of G.log) console.log(`D${String(e.day).padStart(2)} ${e.kind.padEnd(6)} ${e.text}`);
  console.log('\nresult', JSON.stringify(G.result));
  console.log('renown', G.players.map((p) => `${p.name} ${p.renown} (crew ${HT.crew(p, G)}, ${JSON.stringify(p.stats)})`).join('\n       '));
  console.log('events', JSON.stringify(counts));
  console.log('goal', G.goal, 'total value', G.totalValue, 'items left', G.items.filter((i) => !i.gone).map((i) => i.kind).join(' '));
} else {
  const seeds = +(args[0] || 12), t0 = Date.now(), rows = [];
  let errors = 0;
  for (const mode of ['versus', 'coop']) for (const n of mode === 'coop' ? [1, 2, 3, 4] : [2, 3, 4]) for (const omen of HT.OMEN_IDS) {
    const r = { mode, n, omen, games: 0, reasons: {}, wins: Array(n).fill(0), top: [], spread: [], coopWin: 0, days: 0, renown: 0, bonks: 0, helps: 0, kills: 0, pens: 0, brambles: 0 };
    for (let s = 1; s <= seeds; s++) {
      let res;
      try { res = play({ n, omen, seed: s * 97 + n, mode, levels: mode === 'coop' ? Array(n).fill('easy') : [] }); } catch (e) { errors++; console.log(`ERROR ${mode} ${n}p ${omen} seed ${s * 97 + n}:`, e.stack.split('\n').slice(0, 3).join(' | ')); continue; }
      const { G } = res; r.games++;
      r.reasons[G.result.reason] = (r.reasons[G.result.reason] || 0) + 1;
      for (const w of G.result.winners) r.wins[w]++;
      if (G.result.win) r.coopWin++;
      const ren = G.players.map((p) => p.renown).sort((a, b) => b - a);
      r.top.push(ren[0]); r.spread.push(ren[0] - ren[ren.length - 1]); r.days += G.day; r.renown += ren.reduce((a, b) => a + b, 0) / n;
      for (const p of G.players) { r.bonks += p.stats.bonks; r.helps += p.stats.helped ? 1 : 0; r.kills += p.stats.kills; }
      r.pens += G.pens.filter((p) => p.open).length / G.pens.length; r.brambles += G.brambles.filter((b) => b.cleared).length / G.brambles.length;
    }
    rows.push(r);
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0).toFixed(0);
  console.log('mode    n omen   | games days | ends by                        | wins by seat     | top  spread avgRen | bonks helps kills pens bram');
  for (const r of rows) {
    const g = r.games || 1;
    console.log(`${r.mode.padEnd(7)} ${r.n} ${r.omen.padEnd(6)} | ${String(r.games).padStart(5)} ${(r.days / g).toFixed(1).padStart(4)} | ${(r.mode === 'coop' ? `win ${r.coopWin}/${r.games} ` : '') + JSON.stringify(r.reasons).padEnd(r.mode === 'coop' ? 21 : 30)} | ${r.wins.join(',').padEnd(16)} | ${avg(r.top).padStart(4)} ${avg(r.spread).padStart(6)} ${(r.renown / g).toFixed(0).padStart(6)} | ${(r.bonks / g).toFixed(1).padStart(5)} ${(r.helps / g).toFixed(1).padStart(5)} ${(r.kills / g).toFixed(1).padStart(5)} ${(r.pens / g).toFixed(2).padStart(4)} ${(r.brambles / g).toFixed(2).padStart(4)}`);
  }
  console.log(`${errors} errors, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
