/* Honest notes per asset category + the ratings used by the hub's summary table.
   Ratings are 1–5 and are my own judgement after looking at the output, not a benchmark. */
(function () {
  'use strict';
  const LAB = window.LAB;
  LAB.CATS = [
    { id: 'creatures', name: 'Creatures', desc: 'Small critters, a boss monster, flyers and swimmers. Each recipe is a set of parts (body, eyes, ears, mouth, limbs, pattern) driven by parameters.' },
    { id: 'ships', name: 'Spaceships', desc: 'Top-down fighter, freighter and mothership with flickering thrusters and damage levels 0–3.' },
    { id: 'vehicles', name: 'Vehicles', desc: 'A top-down kart, a side-view car built from a body profile, and boats on animated water.' },
    { id: 'buildings', name: 'Buildings', desc: 'Front-view houses and shops, plus landmarks (castle tower, lighthouse, spire, windmill).' },
    { id: 'nature', name: 'Nature', desc: 'Trees, rocks and crystals, flowers, bushes and mushrooms. Sway is a skew anchored at the ground.' },
    { id: 'terrain', name: 'Terrain & backgrounds', desc: 'Seamless tiles, a generated tile map, a parallax space background and a side-scrolling landscape — all from periodic noise.' },
    { id: 'items', name: 'Items & pickups', desc: 'Coins, gems, power-ups and breakable crates.' },
    { id: 'combat', name: 'Weapons & FX', desc: 'Projectiles, weapons with attack animations, and explosion effects as sprite sheets.' },
    { id: 'icons', name: 'Icons & emotes', desc: 'A UI icon set and an emote system (eyes × mouth × extra).' },
  ];

  LAB.NOTES = {
    creatures: {
      looks: 'Flat + outline is the strongest: it reads like a polished casual mobile game from 48px up to full screen. Pixel art looks authentic because each pixel is point-sampled onto palette ramps, with real 1px outlines. But faces get crowded on the smallest critters (~22px). Neon is striking, but faces read less clearly than in flat.',
      consistency: 'High. Every variant comes from the same parts, palette, outline width and light direction, so 100 critters look like one cast. The weak spot is odd combinations (3 eyes + mask + spikes) that look busy; tweak() biases against some of them.',
      editing: 'Recolour = pick another palette name. Resize = one number. A new ear or mouth type is ~5–15 lines. Exported SVGs expose each colour role as a CSS variable (--body, --belly, …), so recolouring a file is a one-line edit.',
      cant: 'No hand-drawn acting: expressive poses, foreshortening, turnarounds, real walk cycles with weight shift. Animation is procedural: squash, bob, blink, wing rotation. A side view of a front-facing critter would need a separate recipe.',
    },
    ships: {
      looks: 'Top-down ships read well in every style, and neon is a natural fit for space. Flames are three layered glowing tongues that flicker every frame. The saucer mothership, with its chasing lights, is the showpiece.',
      consistency: 'High. Hull and wing curves come from a few control points pushed through the same spline, and damage is an overlay, so one ship can go from 0 to 3.',
      editing: 'Hull, wing type, span, engines, cockpit, fins, guns and damage are all single parameters. Adding a new hull is a list of 5–6 points.',
      cant: 'Damage is decals plus one wing cut, not real deformation. Explosions break the ship into its own parts, so the hull flies off in one piece. No pre-rotated sprites: the game rotates the image. Heavily detailed capital ships ("greebles") stop reading clearly when generated.',
    },
    vehicles: {
      looks: 'Clean, toy-like and readable. Hitting the kart spins it out, which suits a party game. Boats bob and roll convincingly on a moving water strip.',
      consistency: 'Car bodies all come from one profile function, so a van, a sports car and a bus share the same wheel, light and window language.',
      editing: 'Body type, colours, wheel size, stripes and roof extras (rack, siren, surfboard) are parameters.',
      cant: 'One fixed view per recipe (top-down kart OR side-view car). No 8- or 16-direction rotated sprites; for that, render the low-poly 3D models from several angles (see the 3D page). Suspension and drifting belong in game code, not in the sprite.',
    },
    buildings: {
      looks: 'Charming storybook front views. Shops with striped awnings and signs build a town quickly. The castle flag, lighthouse beam and windmill sails animate.',
      consistency: 'Every variant shares the same window, door and roof language. Walls and roofs come from curated pastel lists, so streets look like one place.',
      editing: 'Floors, width, roof type, windows, shutters, chimney and shop are parameters. Shop signs use a built-in stroke font (A–Z, 0–9).',
      cant: 'No isometric or perspective buildings in 2D (the low-poly 3D page does real 3D). No interiors, ornate architecture, or believable structural collapse; "destroyed" scatters the parts.',
    },
    nature: {
      looks: 'The most forgiving category: procedural variation just looks natural. Crystal clusters, with their sparkles, look especially good in neon.',
      consistency: 'Very high. Foliage comes from a curated colour list, including autumn and blossom colours.',
      editing: 'One tree recipe gives round, pine, palm, cactus and spooky trees. One rock recipe goes from boulder to crystal cluster.',
      cant: 'No realistic foliage, leaf-level detail or wind physics. Sway is a simple skew.',
    },
    terrain: {
      looks: 'Pixel tiles look the most like a real game, and the biome map with foam edges reads instantly. The parallax space and the synthwave landscape are strong mood pieces.',
      consistency: 'Everything is periodic noise, so it tiles seamlessly, and one height field drives every biome. Trees and rocks on the map come from the same recipes, in the same style.',
      editing: 'Change the seed, palette ramps and thresholds. A new tile type is one field function.',
      cant: 'No hand-authored 47-piece autotile sets with artistic corner pieces, and no painterly matte backgrounds. The map is a demo, not a level editor.',
    },
    items: {
      looks: 'Small, symmetric, iconic objects are what procedural art does best. Coins, gems and power-ups look shippable in all three styles.',
      consistency: 'Excellent. Power-ups reuse the UI icon library, so pickups and HUD icons match.',
      editing: 'Metal, gem cut, icon, container and colour are single parameters. Seven crate types come from one recipe.',
      cant: 'No rich material rendering: realistic metal reflections, refraction in gems, wood grain at close range.',
    },
    combat: {
      looks: 'Explosions work well as sprite sheets in every style, and the comic "POW" burst suits a party game. Projectiles read well. The blaster is the weakest asset here (a generic silhouette); the hammer, pie and water balloon fit a party game better.',
      consistency: 'Explosions share five-colour palettes per type, and projectiles use the same outline and glow rules as everything else.',
      editing: 'Palette, puff count, shockwave, sparks, debris, smoke and size are parameters. The weapon attack animation is a parameterised swing or recoil.',
      cant: 'No hand-animated anime-style smear frames, volumetric smoke or fluid simulation. No realistic firearms (not attempted, and not right for the tone anyway).',
    },
    icons: {
      looks: 'One of the strongest categories: the 32px pixel icons look hand-made, and the emote faces have real personality.',
      consistency: 'All 33 icons share one outline width, palette and corner language. Emotes share one face, so players can mix and match.',
      editing: 'Any icon recolours with one parameter. Emotes are eyes × mouth × extra (1,540 combinations), and new presets are one line.',
      cant: 'No detailed illustrative icons, and no proper typography: the stroke font is chunky caps and digits only, and real UI text should use system fonts.',
    },
  };

  // Summary ratings: q = quality, c = consistency across variants, p = phone performance, e = ease of editing (1–5)
  LAB.SUMMARY = [
    ['Assets — 2D (flat / pixel / neon)', [
      ['Creatures', 5, 5, 5, 4, 'Best player-character material; flat strongest.'],
      ['Spaceships', 4, 5, 5, 5, 'Neon shines here; damage is overlay-only.'],
      ['Vehicles', 4, 4, 5, 4, 'One view per recipe; spin-out hit is fun.'],
      ['Buildings', 4, 4, 5, 4, 'Front view only; great for a town backdrop.'],
      ['Nature', 5, 5, 5, 5, 'Most forgiving category.'],
      ['Terrain tiles & map', 4, 5, 4, 4, 'Pixel tiles best; per-pixel generation, so pre-render on phones.'],
      ['Parallax space / landscape', 4, 5, 4, 4, 'Pre-render layers to PNG for phones.'],
      ['Items & pickups', 5, 5, 5, 5, 'Shippable today.'],
      ['Projectiles & weapons', 4, 4, 5, 4, 'Blaster is generic; party throwables are better.'],
      ['Explosions', 4, 4, 5, 5, 'Export to sprite sheets; cheap to play.'],
      ['Icons & emotes', 5, 5, 5, 5, 'Strongest UI material.'],
    ]],
    ['Assets — low-poly 3D (three.js)', [
      ['Low-poly models (critters, trees, rocks, karts, ships, items)', 4, 4, 3, 4, 'Real 3D and GLB export; phones fine at modest counts.'],
    ]],
    ['Techniques', [
      ['Particles, trails, hit flash, score pops', 5, 5, 4, 5, 'Biggest "fun per line of code".'],
      ['Screen shake & hit-stop', 5, 5, 5, 5, 'Trivial and very effective.'],
      ['Glow / bloom (2D additive)', 4, 4, 3, 4, 'Additive passes; watch overdraw on low-end phones.'],
      ['CRT scanlines / vignette', 4, 5, 4, 5, 'Cheap overlay; a style choice.'],
      ['2D lighting & shadow casting', 4, 4, 3, 3, 'Fine for a few lights; heavy with many.'],
      ['Generative textures & dithering', 4, 5, 3, 4, 'Generate once at load, not per frame.'],
      ['SVG filter textures (paper, ink)', 4, 4, 2, 4, 'Lovely static; slow if animated on phones.'],
      ['three.js scene', 4, 4, 3, 3, 'Good with low-poly + few lights.'],
      ['Shaders (water, fire)', 4, 4, 3, 3, 'Small shaders are fast; tuning takes iteration.'],
      ['UI kit per style', 4, 5, 5, 5, 'CSS-first; pixel UI uses a code-drawn bitmap font.'],
      ['Web Audio SFX', 4, 4, 5, 4, 'Retro synth sounds; no real recorded audio.'],
    ]],
  ];
})();
