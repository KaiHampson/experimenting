# Hallow

A real-time god game on one continuous 3D island: you and three computer gods over twelve seasons. Open `index.html` (add `?seed=N` for a particular island). It's made for a desktop browser with a mouse and keyboard.

The first time you play, a tutorial starts on its own island. A coach card teaches one thing at a time, a pulsing ring points at what it means, and a moving dot shows where to tap. While it runs the island keeps living, but the season clock, nature and the computer gods wait until the last lesson starts the clock. After that it explains a wish, a rival's attack, sickness and hunger the first time each happens. The Rules button can replay it.

## How it plays

- **Praise is your only resource.** It pays for every miracle, and whoever holds the most praise after 12 seasons wins. Ties go to whoever has more believers, so there is always one winner.
- **The little people live their own lives.** Stick figures in their god's colour farm, fish, hunt, fetch water, cut wood, build houses, have children, fall sick, flee fires, dance and pray. You never move them directly.
- **Happy people praise more.** Each person has five needs:
  - fed;
  - water;
  - a home (and firewood in winter);
  - safe and well;
  - wonder (a miracle seen lately, or a temple).

  At the end of every season each believer pays praise by how many needs are met: all five gives 2, four gives 1, three gives a half, fewer gives nothing. A temple adds half as much again.
- **Wishes.** A village asks for one thing at a time ("Heal our sick", "Fresh water", "A temple to pray in" and so on), shown in a bubble over it. The god who helped it most recently when it comes true is paid at once (4–6 praise), and that village's unhappy people of other gods may turn to them. A wish only counts if it is really granted: killing the sick doesn't heal them.
- **Everyone acts at once.** A season lasts 60 seconds. You, Kestrel, Sedge and Marrow all act whenever you like. Press Done when you're finished; when every god is done, the rest of the season fast-forwards.
- **You can only act where your believers are:** in any village where some live, around villages that mostly worship you, near your prophets and round your shrine. The map dims everywhere else.
- **Seasons matter.** Spring and summer grow crops, autumn gives the biggest harvest, winter grows nothing and burns firewood. Summer dries the land and fires spread faster.
- **An unhurried pace.** People walk, work and dance slowly enough to follow, fire creeps, and animals amble.

## Three powers

Always in your hand, paid in praise. Each costs 2 more every time you use it in the same season.

| Power | Cost | What it does |
|---|---|---|
| Bless | 4 | Life flourishes in a circle: crops ripen, forests and fields grow back, fires go out and the sick are cured. Struggling people of other gods may turn to you. |
| Curse | 5 | All life in a circle turns to ash: crops, trees and animals. People there fall sick, and the sick die unless someone cures them. |
| Speak | 6 | One person becomes your prophet and preaches your faith in their village. Costs more for each prophet you have, and more for someone who worships another god. |

## The cards

61 cards. You draw 3 each season and hold up to 7; past that, the oldest fade.

| Kind | Cards |
|---|---|
| Village (24) | Fire Festival (the villagers set nearby forest alight and dance at the flames), Harvest Feast, Raise Houses, Granary, Well, Temple, Fishing Dock, Palisade, Outpost (three of your believers walk out to found one), Grow (outpost → village → town), Call of the Faithful, Missionaries, Market Day, Healer's Hut, Windmill, Irrigation, Statue of You, Wedding, Storytellers, Lantern Night, Miracle Child, Road (draw a line), Stone Wall (draw a line), Woodpile |
| Earth (11, each one an earthquake) | Rift (draw a line: a crack opens that nobody can cross, and water can pour into it), Uplift, Sinkhole, Carve River (draw a line), Landslide (across a river it dams a lake), Fire Mountain (a volcano), Earthquake, Level Ground, Land from the Sea, Hot Spring, Great Wave |
| Sky (10) | Rain (also ends a drought), Drought, Thunderstorm, Omen in the Sky, Sunshine, Blizzard, Rainbow, Falling Star, Flood, Gale |
| Life (7) | Herds, Bloom, Fertile Soil, Flock of Sheep, Fish Shoal, Healing Herbs, Sacred Grove |
| Wrath (9) | Wolf Pack, Locusts, Plague, Discord, Spark, Rats, Desecrate, Silence, Dread |

When the ground moves, the island's water is worked out again: rivers find new ways, lakes fill or drain, and the people follow the water.

## The living island

- **Farmland:** fields are part of the ground, not buildings. The soil is tilled brown and wheat grows out of it, green when sown and gold when ripe, and the ground greens and turns to straw with the crop. Each village's farmland spreads outward in patches beside its existing fields, as far as its farmers can work and its size allows. When a village grows, it builds houses over its oldest fields and the farmland moves further out.
- **Levelled sites:** villagers partly level the ground they build on. Every village sits on a gentle terrace, which widens when it grows into a town. The shore, lakes and rivers stay where they are.
- **Ground:** wild land, farmland, ash (rich soil after fire), roads, walls and cracks. Forest regrows on wild land and is cut for houses and firewood.
- **Animals:** rabbits and deer breed and wander; hunters take them. Wolves hunt them, and people when hungry enough.
- **Fire** spreads through forest and crops, faster in summer and drought, and burns out to rich ash.

## Rivals and catch-up

- **The computer gods have ways:** Kestrel is cruel (wrath), Sedge builds (temples and towns) and Marrow is a trickster (harm, then help).
- **Harm, then help:** curse a rival's village, then answer its wish, and its people may turn to you.
- **Shared villages:** four villages between the homes start with believers of every god, so the gods meet from the first season.
- **Never wiped out:** a god left with fewer than 4 believers wins over a few unhappy people near its shrine at the start of each season.

## On screen

- **Top left:** the gods, their praise, believers and the praise each would get if the season ended now.
- **Bottom:** your praise, the three powers and your hand. Pick one, then click the place, village or person it is for. Line cards are press and drag.
- **Click a village, its name or a person** (with nothing picked) to see their needs, mood and what they're doing.
- **Camera:** drag to turn, right-drag to slide, scroll to zoom. Or W A S D (or the arrows) to move, Q and E to turn, R and F to zoom. People are drawn without outlines until you zoom in close.
- **Keys:** 1, 2 and 3 pick the powers, Esc puts a card back, Enter is Done, Space pauses.

## Files

| File | What it is |
|---|---|
| `index.html` | The page, its styles and the rules text. |
| `js/sim.js` | The whole simulation: people, villages, ground, water, fire, animals, wishes, powers, cards and the computer gods. Runs in Node too. |
| `js/view.js` | The 3D scene: stick figures, houses, ground colours, farmland and wheat, trees, animals, weather and effects. |
| `js/game.js` | The interface: score, tray, targeting, info card, labels, messages, camera keys. |
| `js/tutorial.js` | The first-game tutorial and the first-time tips. |
| `js/land.js`, `js/view3d.js`, `js/style-ink.js` | The island generator and the inked map style, carried over from Watershed. |
| `art-kit.js` | The art kit, copied from `art-kit/`. |
| `tools/playtest.js` | Node playtest with computer gods in every seat: `node tools/playtest.js [games] [seed] [--log]`. |

## Playtest numbers

Eight games with computer gods in every seat, on islands 1–8: wins 1/3/1/3, about 152 people and 13 villages at the end, 25 wishes granted and 173 people changing faith per game, and about 12 deaths from hunger per game (mostly after curses). Bless is still by far the most used action; most of the new cards get played a few times a game. These are computer players only.
