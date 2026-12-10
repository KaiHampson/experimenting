# Watershed

A turn-based card game on one continuous 3D island: you against three computer players over ten seasons. Open `index.html`. The terrain lab it grew from is `lab.html`.

## How it plays

- **Towns hold the ground.** Nothing is cut up in advance. Each town's people spread out over the land around it:
  - climbing is slow, and so are forest, marsh, rock and snow;
  - going downhill and along rivers is quick;
  - lakes and the sea stop them.

  Every place belongs to whichever town reaches it most easily. Bigger towns count for more: a town beats an outpost and a city beats a town, and a wall makes any of them hold harder. So borders settle along ridges, and they move when a town grows or the ground is reshaped.
- **Everything is a card.** Each card has a cost and does one thing, and many pay something back. Pick a card, then tap where it goes, or drag it onto the island. While you choose, the places it can go light up, the rest of the land dims, and a white line shows the ground it would win. On a touch screen, the first tap shows what would happen and a second tap on the same place plays it.
- **Two cards a turn at normal cost, up to four if you can pay.** Each card after the second costs 1 harvest and 1 stone more than the one before. New towns also get dearer as you grow: Outpost and Pioneer cost 1 more harvest for every 3 towns you have past your first.
- **Production comes from the ground you hold.** At the end of every season it produces:
  - harvest, from fields, forest and rivers (a bigger river gives more);
  - stone, from bare rock and high ground.

  Mills and quarries add 2 more each, to whoever holds the ground they stand on. Your stores hold 15 of each; at the harvest, whatever doesn't fit is sold for 1 point per 5.
- **Scoring, every season:**
  - lead a region (hold more of it than anyone else, and at least a third of it): 1 point in seasons 1–3, 2 in seasons 4–7, 3 in seasons 8–10;
  - hold its summit, its highest ground: +1.

  Many cards also pay points when played.
- **Always a winner.** Most points after ten seasons wins. A tie goes to whoever holds more ground, then to whoever holds the highest ground.
- **Turn order:** the player furthest behind goes first each season. You go first in season 1; whoever goes later in the first season starts with a little more harvest.

## The cards

| Kind | Cards | What they do |
|---|---|---|
| Settle | Outpost (always in your hand, once a turn), Pioneer, Beacon, Grow, Wall, Seize | Found an outpost on your ground or just past its edge, on wild ground anywhere, or on a named peak; grow an outpost into a town and a town into a city; wall a town; take a rival's outpost where your ground meets theirs. |
| Build | Mill, Quarry, Monument | +2 harvest by a river, +2 stone on bare rock, or points. A building pays whoever holds its ground. |
| Shape | Upheaval, Dig, Dam, Cut, Landslide | Raise, lower, bank, notch or level the ground in or next to yours. The island's water is worked out again: rivers re-route, lakes fill or drain, summits move, and borders follow. |
| Gain | Feast, Survey, Barter | Harvest, two more cards, or harvest turned into stone. |

Homes and walled towns can't be seized, and the ground near them and near monuments can't be reshaped.

## On screen

- **Scores (top left):** season, points (with what you'd score if the season ended now), stores and share of the island for every player.
- **Place card (top right):** hover over or tap the island to see:
  - which region it is in, who holds the spot and from which town;
  - what the ground is good for;
  - each player's share of the region, who leads it and who holds its summit;
  - with a card chosen, whether the card can go there (and, if not, why) and how much ground it would win, and from whom.
- **The hand (bottom):** a card you can't play is greyed out and says why.
- **When a card is played:** shape cards animate the ground, then rivers and borders redraw. Messages on the left say what each player did and how much ground it won, and tell you when you lose ground, a summit or a region.
- **On the map:**
  - each player's ground is tinted (trees too) and outlined in their colour, with dashed lines where one town's ground meets another's;
  - region names carry a dot in the leader's colour;
  - ▲ marks each region's summit, coloured by whoever holds it;
  - towns grow from a hut to a cluster of houses and a tower; homes fly a big flag, and walled towns have a ring of wall.

## Balance (computer players only)

`node tools/playtest.js 12 1` plays 12 games with the computer on every seat. It prints wins by seat, scores, margins, how often the mid-game leader was overtaken, how much land was left wild, income by season, which cards were played, cards per turn, and how much harvest and stone went over the store.

The last runs (48 games, islands 1–48):
- Wins by seat 12/10/11/15.
- Mean winning margin about 18 points, on scores averaging about 66.
- The leader at mid-game was overtaken in 13 of 48 games.
- Income (harvest plus stone) grew from about 6 a season to about 18 by the end.
- Players played about 2.2 cards a turn and founded about 33 towns a game between them; about a sixth of the island was still wild at the end.

People will play differently.

## Files

- `js/rules.js`: the rules and the computer players: how towns spread, who holds what, income, scoring, cards. Pure JavaScript with no page, so it runs in Node (`require('./js/rules.js').newGame(5)`).
- `js/land.js`: island generation, water, regions, peaks, biomes, place names and the brush that shape cards use.
- `js/board.js`: the game's pieces on the map: territory tints and outlines, region and town lines, town and building models, and the previews while you choose where to play.
- `js/game.js`: the page: scores, hand, place card, card play and drag, computer turns, harvest messages, rules and the end screen.
- `js/style-ink.js`, `js/view3d.js`: the Inked map style (with thinner lines than in the lab) and shared 3D helpers.
- `lab.html`, `js/app.js`, `js/style-chart.js`, `js/style-terrace.js`: the terrain lab, with the brush and all three map styles.
- `art-kit.js`: a copy of `../art-kit/art-kit.js`.
- `tools/playtest.js`: the computer-only playtest.

Plain HTML, CSS and JavaScript with no build step. three.js 0.160.0 comes from jsDelivr. Everything is drawn in code.
