# Tanglewild

A real-time multiplayer strategy game in one open 3D valley. You are a lantern keeper: you walk anywhere, light lanterns, plant, and the animals decide where to live.

Play it: https://claude.ai/artifact/SZiZDDDFdGixHdZqMM6ccf (private until its owner shares it), or open `index.html` in a desktop browser. It needs the internet once for three.js 0.160.0 and two fonts.

## The rules

1. **Light a lantern.** The land in its light is yours to plant, dig and paint. The first is free.
2. **Every creature wants something:** plants, a kind of ground, water, high ground or friends. Each needs its own share. Small ones find a good home by themselves. Fetch the rest: throw bubbles (E), then walk them home on a string or send them by balloon (G).
3. **A welcome makes a creature yours for good.** Press E as each of three rings closes to start it off happier. Residents never leave and nobody can take them.
4. **At dusk every grown resident pays its points**, 1 to 10, scaled by its satisfaction: its wants, comfort, company and play (V). Winter pays double.
5. **Clap (Space) to pop rivals' bubbles, balloons and welcomes.** They can pop yours. A creature popped loose is anyone's.
6. **Choose a dream**, a goal of your own. Reach it for its points, then choose another.

**Shaping the land.** Dig pools, raise, lower, smooth or flatten ground, and paint clover, sand, moss, frost, ember or gloam. Each ground has its own plants and creatures.

**Eight lands.** Heartmeadow lies in the middle and seven others lie around it in a new order each game: the Mirrors, Mossmire, Sunpan, the Hush, Emberfold, Duskhollow and High Shelf. Each has its own ground and its own wild creatures, about 120 in all, and the best ones live far out. Press M for the map.

**Growing.** Two satisfied residents in a bright home may raise young. A grown creature can be given one of six elements from a special plant, which changes how it looks for good. None has an element to begin with.

**The valley book** (B) lists all 90 creatures with their wants, a turning model you can animate, and what each element would look like. Click Follow to keep one's wants on your home panel.

Beavers (Logsnouts) dam real streams and flood low ground, so every valley makes different ponds. Summer needs water and winter needs shelter.

A game is 12 days of a minute each, in four seasons. There is also an 8 and a 20 minute game, and Free roam with no rivals or end.

## Playing together

Up to four keepers. Computer keepers fill empty seats, a friend can join a game that has started, and if the host leaves another player's page carries the valley on.

- **On claude.ai:** share the page, then use Play with friends. It uses the page's live room.
- **Your own computer:** `node tools/server.js`, then everyone opens the address it prints. No packages needed.
- **Opened as a file:** only tabs in the same browser can meet.

## How it is made

| File | What |
|---|---|
| `js/land.js` | The valley from a seed: hills, river, streams, fords, and where a dam would flood |
| `js/kinds.js` | The 90 creatures: what each wants, what it pays, how it moves |
| `js/sim.js` | All the rules, ten steps a second, no drawing |
| `js/ai.js` | Computer keepers. They only walk, hold and plant, exactly like a person |
| `js/net.js` | Playing together: the host shares the valley in messages under 4 KB |
| `js/view.js` | Drawing with three.js: ground, water, light, seasons, effects |
| `js/game.js`, `index.html` | Controls, HUD, menus |
| `js/tutorial.js` | The guided first walk |
| `js/beast.js`, `js/anim.js` | Drawing and moving the creatures: gaits, eating, sleeping, blinking, elements |
| `js/beasts/` | One model file per creature, loaded when first needed |
| `js/faces.js` | The creature pictures, photographed by `tools/faces.html` |
| `js/audio.js` | Every sound and the music, made in code |
| `blender/build.py` | Builds the plants, props and keepers in Blender from code, and writes `js/models.js` and `blender/tanglewild.glb` |
| `blender/make.py`, `blender/real.py`, `blender/c_*.py` | Build the creatures in Blender from code: one smooth skin each, with real eyes, lids, jaws, teeth, tongues, noses and ears |

Everything is drawn in code. No downloaded or stock assets.

## Checks

```bash
node tools/land-check.js
```
```bash
node tools/playtest.js 48 styles
```
```bash
node tools/playtest.js 60 brains
```
```bash
node tools/net-check.js
```
```bash
node tools/motion-check.js
```
```bash
node tools/newcomer.js 16
```

`brains` pits two careful planners with slow hands against two quick hands that plan badly. The planners should win a bit more than half.

To rebuild the models: `python blender/build.py` with the `bpy` package installed.
