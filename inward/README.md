# Inward: playable prototype

A one-player prototype of *Inward*: you and three CPU factions fight the Scourge from the edge of a solar system in to a black hole, over 30 turns. It uses the art from [`../inward-kit/`](../inward-kit/) and the rules in the design doc.

Open `index.html` in a browser. It needs the network once to load three.js 0.160.0 from jsDelivr. Everything else is drawn in code, with no build step.

## Two things to do

There are no menus or side panels. You play on the board with:

1. **Drag from a planet to a planet.** Press on any planet where you have Ships and drag to another planet. A ring shows how far your fleets reach and the planets you can send to light up. On drop, a small popup asks how many Ships (and Settlers) to send and says what will happen, for example "Attack 6 against 4: should win." Your order shows as an arrow; tap its number to cancel it.
2. **Drag a card onto the board.** Your hand sits along the bottom. Each card says what it does, and its last line says where to drag it: onto your planet, a blighted world, a Nest, or anywhere.

Tapping works too: tap a planet, then where to send its Ships; tap a card, then a highlighted planet. Hover or tap any planet to see what's there, its Blight or defence, and any raid coming at it.

## Turns happen at the same time

Everyone plans at once: you can't see your rivals' orders. When you press **End turn** (or Enter), all the moves play out together on the board. Fleets fly, battles are fought, raids land, Blight burns, Settlers claim worlds and everyone earns light. Words float up where things happened, and a few lines report what touched you.

## The tutorial runs the first time

The first time you open the game, the tutorial starts by itself on a fixed map. It has 14 short steps. A coach card explains one rule at a time, a pulsing ring points at the planet or card it means, and a moving dot shows each drag. Most steps have a small task that ticks itself off when done:

- build a Ship with a card;
- send Ships to win back a world;
- end the turn;
- build and send a Settler to claim the world;
- take a card in the draft and play it.

End turn waits while a lesson needs the board as it is. You can skip any step or the whole tutorial. Afterwards it explains things the first time they happen: a raid aimed at you, a rival's joint strike, a new Nest. The start screen can replay it, and the **Rules** button has every rule and every card.

## How a match plays

- **Light** is the only currency. Your home makes 5 a turn and each world you hold makes 2 to 5.
- **Ships.** Everyone starts with **2 Ships**. Every Ship can do anything, and where it is decides what it does.
  - On your planet it guards: 2 defence each, plus the planet's own guns.
  - On a blighted world it fights (2 attack each), then stays to burn the Blight off.
  - At the black hole it builds the Ring.
  - A fleet goes up to 10 per turn, from wherever it is, so you hop inward world by world.
- **Settlers** claim a clean world they reach and are used up doing it.
- **Cards.**
  - Three basic cards are always in your hand: **Build a Ship**, **Build a Settler** and **Rally**. Their light cost shows on the card.
  - Every 2 turns, five cards from a 40-card deck go face up and everyone drafts one. The lowest score picks first.
  - The drafted cards cover fleets, the economy, defence and the Scourge, plus four upgrades that last the whole match. You hold up to 5.
- **Nests and raids.** Nests send raids at nearby planets. A raid is announced a turn ahead with a dashed magenta arrow and its strength, so you can move Ships in.
- **Joint strikes.** Nests are too strong for one fleet. Play **Rally** on a Nest: everyone's Ships that gather there over the next 2 turns fight it together. The CPUs join in. The biggest contributor may claim it, the others earn Favour, and the Hunger falls.
- **The Ring.** Drag Ships onto the black hole. Live Furnace Nests ambush each crew. Survivors do 1 work each and are used up. Whoever does the most work on a segment lights it.
- **Ending.**
  - Light all 8 segments and everyone survives; then the highest score wins.
  - Score counts the depth of worlds you hold, Ring segments, Favour, and 4 points for your secret goal.
  - Everyone loses if the Hunger reaches 150, if two homes fall, or if turn 30 ends first.
- **Factions.** Each has one strength:
  - Rime: fleets reach 4 further.
  - Forge: cheaper Ships.
  - Corona: more light.
  - Archive: more cards.
- **Echoes** are earned at the end of every match. They buy small starting perks, saved in the browser.

## Keys

- Enter ends the turn, or sends from the open popup.
- Esc closes the popup or the rules, or drops a chosen card or planet.
- Drag empty space to turn the camera; scroll or pinch to zoom.

## URL parameters

Handy for testing:

| Parameter | What it does |
|---|---|
| `faction=0..3` | Rime, Forge, Corona or Archive |
| `seed=N` | Fixed map and dice |
| `start=1` | Skip the start screen (and the first-run tutorial) |
| `turn=N` | Fast-forward N turns on start, with a CPU playing your seat |
| `watch=1` | All four factions are CPUs; turns end by themselves |
| `tutorial=1` | Start the tutorial |

Example: `index.html?start=1&watch=1&seed=7`

## Files

- `js/sim.js` holds the rules. They are seeded, DOM-free and resolved a turn at a time. It also has the CPU players and the cards. The tunables block `C` at the top holds every balance number.
- `js/view.js` holds the three.js board: the black hole, the Ring, worlds, Nests and homes. It also draws Ships orbiting the planets they're on, fleets flying their arcs during a turn, raiders, labels with each faction's Ship count, and the highlights for drags.
- `js/game.js` holds everything around the board: the top bar, the hand, drag and tap input, the send popup, order and raid arrows, the turn animation, the draft, the rules, and the start and end screens.
- `js/tutorial.js` holds the tutorial. It only reads the match and uses the same calls as the board.
- `tools/playtest.mjs` plays CPU-only matches in Node and reports balance figures:
  ```bash
  node tools/playtest.mjs 400 1
  node tools/playtest.mjs 200 1 --set segStep=2
  node tools/playtest.mjs 200 1 --set noCards=1
  node tools/playtest.mjs 1 7 --one
  ```

From 400 CPU-only matches:

- 63% end with the Ring lit. 33% run out of time and 4% are lost to the Hunger. Losses are meant to happen.
- Each faction wins 22–28% of the won matches.
- The richest faction's income, over turns 8–20, is 1.7 times the poorest's.
- The leader at turn 20 is overtaken by the end in 30% of matches.
- About 51 cards are played and 1.3 joint strikes are fought per match.

These are CPU-only figures. Human players will find edges the bots don't.

## What changed from the first prototype

- **Real time became turns.** Everyone plans at once and End turn resolves all moves together.
- **The side panels are gone.** Ships live on planets and move by dragging. Building, rallying a joint strike and upgrades are all cards.
- **Four resources became one.** Ice, ore, light and relic shards became light. Trade and the tech tree are gone; upgrade cards take the tech tree's place.

## What the prototype leaves out

These are covered in the design doc but not built here:

- Alloy.
- Table (round) mode.
- Online play.
- The Hollow variant.
- Offline progress.

It also simplifies one thing: each faction gets one secret goal, not a choice of two.
