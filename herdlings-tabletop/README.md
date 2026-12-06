# Herdlings: The Hearthstump

A strategy board game for 1–4 keepers, built on the same low-poly kit and creatures as [`../herdlings`](../herdlings/). The real-time game is about quick hands. This one is about reading the table. Every day everyone plans their throws in secret, then all the orders are revealed and play out at once. Most of the fun comes from guessing what the others will do: racing them to loot, tugging against them, bonking their crews, helping them carry for a cut, and opening doors that let everyone in.

Everything is drawn in code: the island, herdlings, keepers, beasts, loot and Hearthstump come from the lab's low-poly builders and the Herdlings models, and the sounds from its Web Audio synth. Plain HTML, CSS and JavaScript, no build step. The only library is three.js **0.160.0**, pinned, from jsDelivr.

## Playing

Open `index.html`. If your browser blocks the three.js import from `file://`, serve the **repository root**, because the game loads scripts from `../party-asset-lab/js/` and `../herdlings/js/`:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/herdlings-tabletop/.

In setup, choose **Versus** or **Co-op**, then set each seat to a person, an easy CPU or a hard CPU. You can also pick the Omen (or leave it secret) and the playback speed. With more than one person at the table, the game is pass-and-play: a curtain hides each player's plans until the next player taps in.

**Controls.** Click or tap a hex to see what's there and to place orders on it. Drag to turn the board; use the wheel or pinch to zoom; right-drag, shift-drag or two fingers to pan. The rules are in the **?** button, the story so far is in 📜, and the Omen chip shows what's known about the Omen.

## The story of a match

Ten days on a foggy island, across Spring, Summer and Autumn, ending on Winter's Eve. The Hearthstump at the centre has gone cold. Each clan gathers treasure for it, and on Winter's Eve it chooses a keeper.

- **Dawn.** A story beat and an event card for the season (morning dew, a lucky find, a long day, a swarm...).
- **Plan in secret.** Walk your keeper up to 2 hexes. Place face-down orders, each one a number of herdlings of each kind thrown at a hex. Choose your whistle and up to 2 bluff tokens, and pick which kind hatches next. The leader plans first; later players see where earlier tokens went, but not what they are.
- **Reveal and resolve,** in order: keepers walk → whistles → herdlings fly → scuffles → beasts → brambles and levers → hauling home → dusk.
- **Dusk.** Every 5 Renown brought home hatches a herdling. Turn order goes to the trailing clan each season.

**The Omen** is secret at the start, hinted on day 3 and revealed on day 7. It can end the match differently:

| Omen | What happens | How it can end |
|---|---|---|
| The Great Tide | The sea swallows a ring of the island each dawn. Only causeways and the hill stay dry. | On Winter's Eve, every 2 herdlings standing on the hill score 1 Renown. A Floatie counts as 2. |
| The Golden Acorn | A weight-12 acorn appears at the Hearthstump and rolls 2 hexes a day. | Whoever gets it home wins outright. |
| Queen Grumble | A beast with 4 + 4×players health marches 2 hexes a day on the leader, eats loot and raids nests. | Whoever hits her hardest when she falls gets +15. If she survives, the clan with the most herdlings wins. |
| The Last Ember | 2×players + 2 embers wash up near the shore. | The first clan to carry 3 to the Hearthstump wins. |

Otherwise, most Renown wins. In **co-op** all clans share one goal. To win they must reach a Renown target set from the island's treasure **and** beat the Omen. That means getting the Acorn to any nest, driving off the Queen, bringing in players + 1 embers, or getting 3×players herdlings onto the hill.

## The four herdlings

| | Carry | Throw | Good at |
|---|---|---|---|
| Chomper | 1 | 2 | Fights beasts (2 damage), chews brambles. Bonks rivals on a contested hex instead of carrying. |
| Bouncer | 1 | 3 | Lands inside pens and hollows; two pull a lever. |
| Hauler | 3 | 1 | Heavy loot. |
| Floatie | 1 | 2 | Lands on islets and flooded hexes, carries over water. |

## Files

- `js/rules.js` — the rules engine. It's pure and deterministic for a given seed, with no DOM. It covers the symmetric map generator (2–4 players), the day sequence, resolution steps, omens, events and scoring.
- `js/ai.js` — the CPU keepers, a greedy planner. Easy CPUs add noise and skip some tasks; hard CPUs also steal.
- `js/board.js` — the three.js table: instanced hex tiles, sea shader, figures, labels, order tokens, camera and picking. Animation is done by syncing to the game state with tweens.
- `js/app.js` — setup screen, cards, planning panel, curtain, playback of the resolve steps, story log and end screen.
- `css/table.css` — the table's look. Desktop puts the panels at the sides; on phones the panel becomes a bottom sheet.
- `tools/playtest.mjs` — headless playtests in Node:

```bash
node tools/playtest.mjs
```

That runs a sweep of every omen × 2–4 players in versus and 1–4 in co-op. For one match with its story log:

```bash
node tools/playtest.mjs one 3 tide 7 hard,easy,easy
```

**URL options** for quick tests: `?auto=1&seats=human,easy,hard&mode=coop&omen=queen&seed=7&speed=3` skips setup.

## Notes and limits

- **Pass-and-play only.** There is no online play. Several people share one screen and take turns behind the curtain.
- **Balance comes from CPU-vs-CPU playtests only.** A sweep of 8 seeds per setup gives these results:
  - Wins by seat look even, though 8 seeds is a small sample.
  - In versus, the Acorn or the Embers end the match outright in roughly a third of games.
  - The Queen is usually driven off, so most versus matches still end on Renown.
  - Co-op tables of easy CPUs win roughly half to three-quarters of the time. Four players against the Queen look too easy.

  Real players will find things the CPUs don't, so expect to adjust the numbers in `rules.js`: `HT.RULES`, the goal fractions, Queen health and ember counts.
- **Rule calls made while building**, beyond the design doc:
  - Loot can share a hex in transit.
  - Fog hides what's on a hex, not the terrain.
  - The tide never floods causeways.
  - Chompers on a contested hex bonk instead of carrying.
- The CPU is a one-day greedy planner. It does not bluff back or plan several days ahead. Hard CPUs are a decent challenge; experienced players should beat them.
