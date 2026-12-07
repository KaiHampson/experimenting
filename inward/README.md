# Inward: playable prototype

A one-player prototype of *Inward*: you and three CPU factions fight the Scourge from the edge of a solar system in to a black hole over three years of game time. It uses the art from [`../inward-kit/`](../inward-kit/) and the rules in the design doc, including its trade and advancement balance section.

Open `index.html` in a browser. It needs the network once to load three.js 0.160.0 from jsDelivr. Everything else is drawn in code, with no build step.

## New here? Play the tutorial

The start screen has a **Play the tutorial** button (or open `index.html?tutorial=1`). It plays a real match on a fixed map, with the clock paused, and introduces one rule at a time in 19 short steps. Most steps give you a small task, such as putting both Ships on mining, taking a card in the draft, or winning back a world, and a step ticks itself off when you've done it. Each step points at the part of the screen it's talking about. You can skip any step or end the tutorial. After it finishes, it explains a few things the first time they happen: a rival calling a joint strike, raiders you can't hold, a trade offer, a new Nest. The **Rules** button in the top bar has every rule and every card at any time.

## How a match plays

- **Factions.** Pick a faction. Each home is rich in one resource: Rime has ice, Forge has ore, Corona has light and Archive has relic shards. You need all four, so you trade.
- **Ships.** Everyone starts with **2 Ships**, and there is one kind of Ship that can do any job.
  - At home a Ship **mines** (adds income) or **guards** (adds 2 to your home's defence).
  - Away from home, Ships fight, burn Blight off worlds and carry Ring segments.
  - Moving Ships between jobs is free; the Fleet tab has a stepper for it. Choosing jobs is the heart of the game.
  - Fleets leave from your miners first, so the guard stays put, and Ships come home to the jobs they left.
  - Each Ship costs a little more than the last.
- **Settlers.** The one special hull. A Settler claims a world that is clean of Blight and is used up doing it. Each one costs 25% more for every world you hold.
- **Cards.**
  - A 40-card deck of 17 kinds. Every 3 months, five cards go face up and everyone drafts one. The lowest score picks first (ties take turns), and the card nobody takes is thrown away.
  - Each card says exactly what it does, for example "Gain 2 Ships at home. They start on guard." or "One Nest in your reach loses half its strength."
  - You can hold 4. Most work at once; a few last 3 months; some ask for a target.
  - The CPUs draft and play cards too, and you see what they play.
- **Tech** costs relic shards. Each tech you own makes the next one dearer, and a tech gets cheaper for each rival who already has it.
- **Trade** in two ways:
  - The Exchange is always open but takes a 25% cut.
  - A deal with a rival is better if they accept. A preview tells you what they will say, and "Ask for N instead" sets a fair price.
  - Rivals also send you offers. You answer them in the Trade tab.
- **Worlds:**
  - Strike blighted worlds in reach. Winners stay to burn the Blight off (more Ships burn faster), then come home. Bring a Settler to claim the world, or send one later. A Settler sent after your strike fleet waits with it.
  - Deeper worlds score more: 1 point at the Edge, 5 in the Furnace.
  - Nests are too strong for one fleet. Call or join a joint strike: everyone commits Ships, the biggest contributor wins the claim, and helpers earn Favour.
- **The Ring.** With Ring geometry, pay for a segment and send a crew of at least 2 Ships to the Horizon. Live Nests in the Furnace ambush the crew.
- **Events:**
  - Raids are on the calendar before they arrive. The Fleet tab says whether your guard can hold, and "Guard just enough" sets it.
  - The game pauses (you can turn this off) when a rival calls a joint strike, or when raiders are coming that your defence can't hold.
- **Ending:**
  - Light all 8 Ring segments and everyone survives; then the highest score wins. Score counts claimed worlds, Ring segments, Favour, and 4 points for your secret goal if you met it.
  - Everyone loses if the Hunger reaches 150, if two homes fall, if a home sinks past the Furnace, or if month 36 ends with the Ring unfinished.
- **Echoes:** you earn them at the end of every match, win or lose. They unlock small starting perks for the next match, saved in the browser.

## Controls

- Click or tap a world to select it. Click a rival's home to open a deal with them. Drag to orbit the camera; scroll or pinch to zoom.
- Space pauses; 1, 2 and 3 set the speed.
- On a phone, the panel is a bottom sheet. Your stores are in the top strip and the You tab.

## URL parameters

Handy for testing:

| Parameter | What it does |
|---|---|
| `faction=0..3` | Rime, Forge, Corona or Archive |
| `seed=N` | Fixed map and dice |
| `start=1` | Skip the start screen |
| `month=N` | Fast-forward N months on start |
| `speed=N` | Starting speed (0 is paused) |
| `watch=1` | All four factions are CPUs; you only watch |
| `tutorial=1` | Start the tutorial |

Example: `index.html?start=1&watch=1&speed=4&seed=7`

## Files

- `js/sim.js` holds the rules: seeded, DOM-free and stepped by month. It also contains the CPU players. The tunables block `C` at the top has a comment on every balance number.
- `js/view.js` holds the three.js scene: the black hole, the Ring, the belt, worlds, Nests, homes and instanced fleets that fly their missions. Ships come from the kit and have no ink outlines until you zoom in.
- `js/game.js` holds the HUD, the panels, the draft, the cards, the rules sheet, the start and end screens, toasts and the auto-pause.
- `js/tutorial.js` holds the tutorial. It only reads the match and calls the same functions the buttons do.
- `tools/playtest.mjs` plays CPU-only matches in Node and reports balance figures:
  ```bash
  node tools/playtest.mjs 200 1
  node tools/playtest.mjs 100 1 --set exchangeCut=0.15
  node tools/playtest.mjs 100 1 --set noCards=1
  node tools/playtest.mjs 100 1 --one
  ```

From 800 CPU-only matches:

- 63% end with the Ring lit; 22% are lost to the Hunger and 15% run out of time. Losses are meant to happen.
- Each faction wins 21–26% of the won matches.
- The richest faction's income, averaged over months 12–30, is 1.5 times the poorest's.
- The leader at month 24 is overtaken by the end in 44% of matches.
- About 43 cards are played per match.
- The cards carry real weight: with `--set noCards=1` the CPUs never light the Ring in time.

These are CPU-only figures. Human players will find edges the bots don't.

## What the prototype leaves out

These are covered in the design doc but not built here:

- Alloy.
- Table (round) mode.
- Online play.
- The Hollow variant.
- Offline progress.

It also simplifies two things:

- Each faction gets one secret goal, not a choice of two.
- Convoys arrive after a delay based on distance rather than waiting for alignment windows.
