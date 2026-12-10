# Watershed

A turn-based card game on one continuous 3D island: you against three computer players over ten seasons. Open `index.html`. The terrain lab it grew from is `lab.html`.

## How it plays

- **Everything is a card.** Each card has a cost and does one thing, and many pay something back. Pick a card, then tap where it goes, or drag it onto the island. On a touch screen, the first tap shows what would happen and a second tap on the same place plays it.
- **Two cards a turn at normal cost, up to four if you can pay.** Each card after the second costs 1 harvest and 1 stone more than the one before, so richer land means more actions. Claiming also gets dearer as you grow: Stake, Pioneer and Seize cost 1 more harvest for every 4 blocks you hold.
- **The island is cut into blocks** (about 45). Blocks sit inside the island's watershed regions, so ridges and rivers are the borders that matter.
- **Production comes from the ground.** At the end of every season each block you hold produces:
  - harvest, from fields, forest and rivers (a bigger river gives more);
  - stone, from bare rock and high ground.

  A block makes at most 2 in all, mostly of its main product. Mills and quarries add 2 more. Your stores hold 15 of each; at the harvest, whatever doesn't fit is sold for 1 point per 5.
- **Scoring, every season:**
  - lead a region (hold more of its blocks than anyone else): +2;
  - hold its summit, the block with its highest ground: +1.

  Many cards also pay points when played.
- **Always a winner.** Most points after ten seasons wins. A tie goes to whoever holds more blocks, then to whoever holds the highest ground.
- **Turn order:** the player furthest behind goes first each season. You go first in season 1.

## The cards

| Kind | Cards | What they do |
|---|---|---|
| Claim | Stake (always in your hand, once a turn), Pioneer, Beacon, Seize, Fence | Take empty land next to yours or anywhere; take a named peak; take a rival's block next to yours; lock a block so nobody can take it or move its ground. |
| Build | Mill, Quarry, Monument | +2 harvest on a river block, +2 stone on a rock block, or points and a lock. |
| Shape | Upheaval, Dig, Dam, Cut, Landslide | Raise, lower, bank or flatten the ground in or next to your land. The island's water is worked out again: rivers re-route, lakes fill or drain, and a region's summit can move to a different block. |
| Gain | Feast, Survey, Barter | Harvest, two more cards, or harvest turned into stone. |

Homes, fenced blocks and monuments are locked.

## On screen

- **Scores (top left):** season, points (with what you'd score if the season ended now), stores and blocks for every player.
- **Block card (top right):** hover over or tap a block to see:
  - who holds it and what it makes;
  - who leads its region;
  - whether it has the summit;
  - with a card chosen, whether the card can go there and, if not, why.
- **The hand (bottom):** a card you can't play is greyed out and says why.
- **Choosing a card:** the blocks it can go on light up and the rest of the land dims. Shape cards show a ring for the ground they move.
- **When a card is played:** shape cards animate the ground, then rivers and borders redraw. Messages on the left say what each player did, and when a summit moves or you gain or lose a region.
- **On the map:**
  - each player's land is tinted and outlined in their colour;
  - region names carry a dot in the leader's colour;
  - ▲ marks each region's summit, coloured by whoever holds it;
  - homes, mills, quarries, monuments and fences stand on their blocks.

## Balance (computer players only)

`node tools/playtest.js 12 1` plays 12 games with the computer on every seat. It prints wins by seat, scores, margins, how often the mid-game leader was overtaken, which cards were played, cards per turn, and how much harvest and stone went over the store.

The last run (24 games, islands 1–24):
- Wins by seat 7/7/7/3.
- Mean winning margin 15–17 points, on scores averaging about 76.
- The leader at mid-game was overtaken in 11 of 24 games.
- Players played about 2.2 cards a turn, and selling spare harvest and stone made up about a fifth of a score.

People will play differently.

## Files

- `js/rules.js`: the rules and the computer players. Pure JavaScript with no page, so it runs in Node (`require('./js/rules.js').newGame(5)`).
- `js/land.js`: island generation, water, regions, peaks, biomes and the brush that shape cards use.
- `js/board.js`: the game's pieces on the map: block and region lines, owner tints and outlines, buildings, and the highlights while you choose where to play.
- `js/game.js`: the page: scores, hand, block card, card play and drag, computer turns, harvest messages, rules and the end screen.
- `js/style-ink.js`, `js/view3d.js`: the Inked map style (with thinner lines than in the lab) and shared 3D helpers.
- `lab.html`, `js/app.js`, `js/style-chart.js`, `js/style-terrace.js`: the terrain lab, with the brush and all three map styles.
- `art-kit.js`: a copy of `../art-kit/art-kit.js`.
- `tools/playtest.js`: the computer-only playtest.

Plain HTML, CSS and JavaScript with no build step. three.js 0.160.0 comes from jsDelivr. Everything is drawn in code.
