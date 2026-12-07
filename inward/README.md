# Inward: playable prototype

A one-player prototype of *Inward*: you and three CPU factions fight the Scourge from the edge of a solar system in to a black hole over three years of game time. It uses the art from [`../inward-kit/`](../inward-kit/) and the rules in the design doc, including its trade and advancement balance section.

Open `index.html` in a browser. It needs the network once to load three.js 0.160.0 from jsDelivr. Everything else is drawn in code, with no build step.

## How a match plays

- Pick a faction. Each home is rich in one resource: Rime has ice, Forge has ore, Corona has light and Archive has relic shards. You need all four, so you trade.
- **Build** Skiffs to mine, Darts to fight, Wardens to guard home, Lanterns to burn Blight, Tenders to claim worlds and Ringwrights to build the Ring.
- **Tech** costs relic shards. Each tech you own makes the next one dearer, and a tech gets cheaper for each rival who already has it.
- **Trade** in two ways:
  - The Exchange is always open but takes a 25% cut.
  - A deal with a rival is better if they accept. A preview tells you what they will say, and "Ask for N instead" sets a fair price.
  - Rivals also send you offers. You answer them in the Trade tab.
- **Worlds:**
  - Strike blighted worlds in reach. Deeper worlds score more: 1 point at the Edge, 5 in the Furnace.
  - Nests are too strong for one fleet. Call or join a joint strike: everyone commits ships, the biggest contributor wins the claim, and helpers earn Favour.
  - Send Ringwrights to light segments of the Lantern Ring.
- **Events:**
  - Raids are on the calendar before they arrive.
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

Example: `index.html?start=1&watch=1&speed=4&seed=7`

## Files

- `js/sim.js` holds the rules: seeded, DOM-free and stepped by month. It also contains the CPU players. The tunables block `C` at the top has a comment on every balance number.
- `js/view.js` holds the three.js scene: the black hole, the Ring, the belt, worlds, Nests, homes and instanced fleets that fly their missions. Ships come from the kit and have no ink outlines until you zoom in.
- `js/game.js` holds the HUD, the panels, the start and end screens, toasts and the auto-pause.
- `tools/playtest.mjs` plays CPU-only matches in Node and reports balance figures:
  ```bash
  node tools/playtest.mjs 200 1
  node tools/playtest.mjs 100 1 --set exchangeCut=0.15
  node tools/playtest.mjs 100 1 --one
  ```

From 200 CPU-only matches:

- 60% end with the Ring lit; 34% are lost to the Hunger. Losses are meant to happen.
- Each faction wins 22–30% of the won matches.
- The richest faction's income at month 24 is 1.33 times the poorest's.
- The leader at month 24 is overtaken by the end in 64% of matches.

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
