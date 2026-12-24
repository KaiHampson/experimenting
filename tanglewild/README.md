# Tanglewild

A real-time multiplayer strategy game in one open 3D valley. You are a lantern keeper: you walk anywhere, light lanterns, plant, and the animals decide where to live.

Play it: https://claude.ai/artifact/SZiZDDDFdGixHdZqMM6ccf (private until its owner shares it), or open `index.html` in a desktop browser. It needs the internet once for three.js 0.160.0 and two fonts.

## The rules

1. **Light a lantern.** The land in its light is yours. The first is free.
2. **Plant what animals want:** meadows, berries, groves, willows and dens. You never place animals. They move in when a home has what they want, or you call one (hold E) and lead it home.
3. **At dusk every happy animal pays its points**, and in winter it pays double.
4. **Rivals can call your animals away**, but not while you stand near. Clap (Space) to stop them.
5. **Choose a dream**, a goal of your own such as fox country, three dams or a career of stealing. Reach it for its points, then choose another.

The rest follows from those: beavers dam real streams and flood low ground, so every valley makes different ponds; ponds bring herons, otters and bears; foxes need rabbits; wolves need deer and scare your rivals' animals; summer needs water and winter needs shelter.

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
| `js/sim.js` | All the rules, ten steps a second, no drawing |
| `js/ai.js` | Computer keepers. They only walk, hold and plant, exactly like a person |
| `js/net.js` | Playing together: the host shares the valley in messages under 4 KB |
| `js/view.js` | Drawing with three.js: ground, water, light, seasons, effects |
| `js/game.js`, `index.html` | Controls, HUD, menus |
| `js/tutorial.js` | The guided first walk |
| `js/audio.js` | Every sound and the music, made in code |
| `blender/build.py` | Builds all models in Blender from code, and writes `js/models.js` and `blender/tanglewild.glb` |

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

`brains` pits two careful planners with slow hands against two quick hands that plan badly. The planners should win a bit more than half.

To rebuild the models: `python blender/build.py` with the `bpy` package installed.
