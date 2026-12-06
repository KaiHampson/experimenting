# Herdlings

A couch party game for 1–4 players. Each player is a keeper with a crew of little creatures called herdlings. You throw them at loot, they carry it back to your nest, and every 5 points brought home hatches another herdling. Play **co-op** (one shared nest, beat the target before sundown) or **versus** (own nests, most loot wins, and fights over the same loot become a tug-of-war).

Everything is drawn in code: the creatures, keepers, beasts, loot and island are built by the low-poly builders from [`../party-asset-lab`](../party-asset-lab/), and the sounds come from its Web Audio synth. Plain HTML, CSS and JavaScript, no build step. The only library is three.js **0.160.0**, pinned, from jsDelivr.

## Playing

Open `index.html`. If your browser blocks the three.js import from `file://`, serve the **repository root** instead, because the game loads scripts from `../party-asset-lab/js/`:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/herdlings/.

In the lobby, each person presses their join button, presses it again when ready, and the round starts once every human is ready. Empty seats can go to CPUs (easy or hard). Up to four people can play together on one screen, using any mix of:

| | Keyboard left | Keyboard right | Gamepad | Touch |
|---|---|---|---|---|
| Join / ready | Space | Enter | A | Join button in a slot |
| Move | WASD | Arrows | Left stick / d-pad | Left thumb |
| Throw (hold to repeat) | Space | Enter | A / RT | Throw |
| Call: whistle (hold) | E | Right Shift | B / LT | Call |
| Swap species | Q | / | X / RB (LB back) | Swap |
| Rush whole crew | R | . | Y | Rush |
| Pause | Esc / P | Esc / P | Start | II |

A lone keyboard player can use WASD or the arrows.

## The herdlings

| | Good at |
|---|---|
| **Chomper** (orange, horns) | Fighting. Bites beasts hard, chews through bramble walls, and in versus knocks out rival herdlings it lands on |
| **Bouncer** (lime, long ears) | Thrown furthest. Sails over hedges and rock walls and pulls gate levers |
| **Hauler** (purple, three eyes) | Carries as much as three others, but walks slowly and is thrown short |
| **Floatie** (teal, one eye) | Hovers over water, so it can fetch loot from pond islands |

The island is generated fresh every round from a seed. It has sleeping wild herdlings to recruit, hedge pens that only Bouncers can get into, bramble-sealed hollows for Chompers, ponds with loot on islands for Floaties, Grumblebugs that bite (and drop a shell worth 10 when beaten), and crates full of coins. Heavy loot needs several carriers: the number over each item shows *lifting / weight*.

## How it's built

| File | Job |
|---|---|
| `js/data.js` | Species, teams, loot values, tuning numbers, control schemes |
| `js/sim.js` | The whole game as a deterministic simulation with no rendering: map generation, keepers, herdling states (follow, thrown, carry, attack, chew, swim, KO…), carrying and tug-of-war, beasts, scoring, round flow. Pathfinding uses Dijkstra flow fields on the map grid |
| `js/bots.js` | CPU keepers. They pick tasks (recruit, loot, brambles, levers, crates, beasts), walk into throwing range and throw the right species |
| `js/models.js` | Builds and bakes every model from the lab's low-poly builders into merged vertex-coloured meshes with ink outlines |
| `js/view.js` | three.js scene: instanced herdlings and loot, toon lighting with dusk at the end of the round, water shader, particles, floating labels, a camera that frames every human player |
| `js/input.js` | Keyboard halves, gamepads and touch, all read into the same input shape |
| `js/audio.js` | Simulation events → synthesised sounds, quieter further from the camera |
| `js/ui.js`, `css/game.css` | Lobby, how-to-play, HUD, pause and results screens |
| `js/main.js` | Boot, fixed 60 Hz loop, lobby state and the CPU attract mode behind the lobby |

The simulation runs without a browser, which is how it's balanced and tested:

```bash
node tools/simtest.mjs versus 4 7                        # mode, players, seed
node tools/simtest.mjs coop 2 5 "" easy,easy             # optional seconds, then CPU levels
```

Test URLs skip the lobby: `index.html?auto=versus&p=kb1,cpu,cpu,cpu&seed=3` (also `&cpu=hard`, `&time=60`, `&speed=4`, and `p` entries `kb1`, `kb2`, `pad0`, `touch`, `cpu`).

## Not there yet

- Multiplayer is local only: everyone shares one screen. Online play would need a small relay server; the simulation is deterministic and driven only by per-player inputs, so input relaying (lockstep) is a natural fit.
- The camera frames all human players together, so players who split up far apart see a zoomed-out view. Split-screen would be the fix.
- Balance comes from CPU-vs-CPU runs, not from people playing it.
- Gamepad support uses the browser's standard mapping. It's written to spec but hasn't been tried with a real pad here.
