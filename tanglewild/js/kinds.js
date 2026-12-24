/* Tanglewild: every creature, everything they can want, and every brush and plant.
   way: 0 walks, 1 hops, 2 flies, 3 swims, 4 slithers, 5 floats.  want: all of it must be the creature's own. */
(function (root) {
'use strict';
const WORKS = {
  meadow:  { n: 'Meadow',  cost: 8,  grow: 7,  r: 3.3, tab: 0, d: 'Food for grazers' },
  thicket: { n: 'Berry thicket', cost: 9, grow: 9, r: 3.1, tab: 0, d: 'Berries, and a little winter shelter' },
  grove:   { n: 'Grove',   cost: 11, grow: 13, r: 3.4, tab: 0, d: 'Trees, and good winter shelter' },
  willow:  { n: 'Willows', cost: 12, grow: 9,  r: 3.0, tab: 0, d: 'Beside a stream or pool, for dam builders' },
  den:     { n: 'Rock den', cost: 16, grow: 5, r: 3.2, tab: 0, d: 'A cave to sleep in, the best shelter' },
  bells:   { n: 'Nectar bells', cost: 9, grow: 8, r: 2.6, tab: 1, d: 'Sweet flowers for anything with wings' },
  lily:    { n: 'Lily pads', cost: 8,  grow: 7, r: 2.0, tab: 1, on: 'water', d: 'Grow on pools and beaver ponds' },
  coral:   { n: 'Coral',   cost: 11, grow: 10, r: 2.0, tab: 1, on: 'water', d: 'Grows on the bed of a pool' },
  spike:   { n: 'Cactus',  cost: 10, grow: 9,  r: 2.4, tab: 1, on: ['sand'], d: 'Grows on sand' },
  caps:    { n: 'Glowcaps', cost: 10, grow: 9, r: 2.5, tab: 1, on: ['gloam', 'moss'], d: 'Mushrooms, on gloam or moss' },
  crystal: { n: 'Ice crystals', cost: 14, grow: 10, r: 2.5, tab: 1, on: ['frost'], d: 'Grow on frost' },
  vent:    { n: 'Fire vent', cost: 16, grow: 8, r: 2.6, tab: 1, on: ['ember'], d: 'Opens in ember ground' },
};
const GROUND = [null, 'clover', 'sand', 'moss', 'frost', 'ember', 'gloam'];
const TOOLS = ['raise', 'lower', 'smooth', 'level', 'water', 'dry', 'clover', 'sand', 'moss', 'frost', 'ember', 'gloam', 'wild'];
const TOOL = {
  raise: { n: 'Raise', d: 'Lift the land into hills' }, lower: { n: 'Lower', d: 'Press the land down' }, smooth: { n: 'Smooth', d: 'Soften bumps and cliffs' }, level: { n: 'Flatten', d: 'Bring all of it to the height you start on' },
  water: { n: 'Dig a pool', d: 'Wide pools are deep in the middle' }, dry: { n: 'Fill in', d: 'Turn a pool back into land' },
  clover: { n: 'Clover', d: 'Soft and full of flowers' }, sand: { n: 'Sand', d: 'Warm and dry, for desert folk' }, moss: { n: 'Moss', d: 'Damp and springy, for bog folk' }, frost: { n: 'Frost', d: 'Snow that never melts' }, ember: { n: 'Ember', d: 'Cracked, glowing rock' }, gloam: { n: 'Gloam', d: 'Dark soil that shines at night' }, wild: { n: 'Wild grass', d: 'Back to how it was' },
};
/* things a creature can want besides plants and other creatures */
const RES = { clover: ['Clover', 1], sand: ['Sand', 1], moss: ['Moss', 1], frost: ['Frost', 1], ember: ['Ember', 1], gloam: ['Gloam', 1], pool: ['Pool water', 1], deep: ['Deep water', 1], hill: ['High ground', 0], room: ['Room for one more', 0] };
const GROUPS = { meadow: ['Meadow and wood', '#7cb648'], water: ['Water', '#2f9fd8'], marsh: ['Marsh', '#6f8f3a'], sand: ['Sand', '#e0a040'], frost: ['Frost', '#7fb4ea'], ember: ['Ember', '#e8602a'], gloam: ['Gloam', '#8a5ae0'], sky: ['High ground', '#6f8fd8'] };
const K = (n, g, pts, way, sz, want, l, o) => Object.assign({ n, g, pts, way, sz, want, l }, o);
const KINDS = {
  rabbit: K('Tufthare', 'meadow', 1, 1, 1, { meadow: 1 }, 'Its ears are real leaves. In autumn they turn, and it is very proud of them.'),
  bumble: K('Bumblewump', 'meadow', 1, 2, .9, { bells: 1 }, 'Far too round to fly. Nobody has had the heart to tell it.'),
  deer: K('Bloomdeer', 'meadow', 2, 0, 1, { meadow: 1, grove: 1 }, 'Blossom opens on its antlers wherever it has slept well.'),
  hedgeling: K('Hedgeling', 'meadow', 2, 0, .95, { thicket: 1, clover: 15 }, 'Once a hedge, or once a hedgehog. It will not say which.'),
  cobble: K('Cobblesnail', 'meadow', 3, 4, .9, { den: 1, moss: 12 }, 'Adds one cobble to its shell a year. The light in the window is always on.'),
  fernwing: K('Fernwing', 'meadow', 2, 2, .95, { grove: 1, moss: 12 }, 'Folds its wings and becomes a perfectly ordinary fern.'),
  caplet: K('Caplet', 'meadow', 3, 0, .9, { grove: 2 }, 'Buries one acorn a day and remembers none of them, which is how forests happen.'),
  lampbeetle: K('Lampbeetle', 'meadow', 3, 0, .85, { grove: 1, bells: 1 }, 'Walks the same path every night so that others can find theirs.', { night: 1 }),
  petalwing: K('Petalwing', 'meadow', 3, 2, 1, { bells: 2 }, 'Tastes with its feet. Lands on people it likes.'),
  stiltwick: K('Stiltwick', 'meadow', 4, 0, 1, { willow: 1, bells: 1 }, 'A wolf on stilts with a mane of dandelion clocks. It hates sneezing.'),
  dibbler: K('Dibbler', 'meadow', 4, 0, .95, { den: 1, clover: 25 }, 'Sees with the star on its nose. It says the world is mostly tickly.'),
  fox: K('Twintail', 'meadow', 5, 0, 1, { thicket: 1, rabbit: 2 }, 'Two tails, two opinions. It follows the Tufthares about and calls it friendship.'),
  trumpalo: K('Trumpalo', 'meadow', 6, 0, 1.15, { meadow: 2, clover: 50 }, 'Its horns sound a note at sunrise. The note is always slightly wrong.'),
  bear: K('Mossback', 'meadow', 8, 0, 1.15, { den: 1, thicket: 1, pool: 30 }, 'Sleeps so long that a garden grows on it. Keeps wolves away.', { guard: 1 }),
  wolf: K('Briarwolf', 'meadow', 9, 0, 1.05, { den: 1, deer: 2 }, 'At dusk it slips out to chase small creatures from rival lights.', { guard: 1 }),
  stag: K('Moonstag', 'meadow', 10, 0, 1.15, { meadow: 2, grove: 2 }, 'Comes to the valley only twice. Walk to it slowly.', { rare: 1 }),
  glimmerfin: K('Glimmerfin', 'water', 1, 3, .8, { pool: 12 }, 'A handful of sunset that learned to swim.'),
  beaver: K('Logsnout', 'water', 2, 0, 1, { willow: 1 }, 'Dams the nearest stream and floods the low ground. It has a plan. It will not show you.'),
  floatle: K('Floatle', 'water', 2, 5, .9, { pool: 18, meadow: 1 }, 'The hat is a lily pad. The lily pad is alive. They have an understanding.'),
  reefclaw: K('Reefclaw', 'water', 2, 0, .85, { pool: 12, sand: 18 }, 'Carries a garden of coral and waves it at anyone who visits.'),
  pufflet: K('Pufflet', 'water', 3, 3, .8, { pool: 18, coral: 1 }, 'Goes round when surprised. Is always surprised.'),
  frillaxo: K('Frillaxo', 'water', 3, 3, .9, { pool: 18, moss: 18 }, 'Smiles in its sleep. Smiles awake. Has never been caught not smiling.'),
  heron: K('Lampbill', 'water', 4, 0, 1, { pool: 25, willow: 1 }, 'Fishes by its own lantern and never catches a thing. It likes the company.'),
  umbrelly: K('Umbrelly', 'water', 4, 5, .95, { pool: 32, lily: 1 }, 'Drifts just above the water, trailing its ribbons to feel for stories.', { night: 1 }),
  ribbonel: K('Ribbonel', 'water', 4, 3, .9, { pool: 30, coral: 1 }, 'Ties itself in a knot to remember things, then forgets which knot.'),
  otter: K('Rippletail', 'water', 5, 3, .95, { pool: 40, glimmerfin: 1 }, 'Races Glimmerfins and always lets them win at the end.'),
  kelpony: K('Kelpony', 'water', 5, 3, .85, { pool: 25, lily: 1, coral: 1 }, 'Gallops standing perfectly still.'),
  skimray: K('Skimray', 'water', 6, 3, 1, { pool: 60, sand: 25 }, 'The spots on its back are a map of the sky, one night out of date.'),
  octopom: K('Octopom', 'water', 6, 3, .85, { deep: 15, coral: 1, reefclaw: 1 }, 'The rings flash blue when it is cross. It is hardly ever cross.'),
  isleback: K('Isleback', 'water', 8, 3, 1.15, { pool: 90, lily: 2 }, 'A small island with somewhere to be.'),
  lanternjaw: K('Lanternjaw', 'water', 8, 3, .95, { deep: 28, glimmerfin: 2 }, 'All those teeth, and it only eats moonlight.', { night: 1 }),
  whalet: K('Whalet', 'water', 10, 3, 1.15, { deep: 70, glimmerfin: 3 }, 'Breathes out its own small cloud. On good days it rains fish.'),
  bogling: K('Bogling', 'marsh', 1, 0, .85, { moss: 22 }, 'Part duck, part beaver, part moss. Nobody has told it that it is unlikely.'),
  croakus: K('Croakus', 'marsh', 3, 1, .95, { moss: 18, pool: 15 }, 'Its croak makes mushrooms grow. It takes this very seriously.'),
  newtlet: K('Newtlet', 'marsh', 3, 4, .95, { moss: 18, willow: 1 }, 'Wears its warning colours to parties. It is the life of them.'),
  dragonskim: K('Dragonskim', 'marsh', 3, 2, .95, { pool: 14, lily: 1 }, 'Beats its wings so fast that you hear it yesterday.'),
  willowisp: K('Willowisp', 'marsh', 5, 2, .9, { moss: 22, willow: 1, caps: 1 }, 'A moon moth. Lost travellers follow its long tails home.', { night: 1 }),
  mudhorn: K('Mudhorn', 'marsh', 7, 0, 1.2, { moss: 60, pool: 25, meadow: 1 }, 'The horn is a tree that never noticed. It still grows a leaf each spring.', { guard: 1 }),
  reedneck: K('Reedneck', 'marsh', 9, 0, 1.25, { moss: 45, pool: 55, willow: 2 }, 'So gentle that reeds took root on it. Birds use it as a landmark.'),
  dunepip: K('Dunepip', 'sand', 1, 1, .85, { sand: 22 }, 'Hears a seed land from three dunes away.'),
  prickler: K('Prickler', 'sand', 2, 0, .9, { sand: 12, spike: 1 }, 'Loves hugs. Nobody is sure how to bring this up.'),
  scuttlepot: K('Scuttlepot', 'sand', 3, 0, .9, { sand: 25, pool: 12 }, 'Found the pot, painted the pot, will fight you for the pot.'),
  sunscale: K('Sunscale', 'sand', 4, 4, 1, { sand: 40, den: 1 }, 'Opens its ruff to the morning and drinks the light.'),
  bloomsting: K('Bloomsting', 'sand', 5, 0, .95, { sand: 28, spike: 1, bells: 1 }, 'The sting smells of honey and makes you sneeze for a week.', { night: 1 }),
  duneworm: K('Hoodwinder', 'sand', 8, 4, 1.1, { sand: 85, dunepip: 2 }, 'Rises up with its hood wide open. It is not angry. It heard music.', { guard: 1 }),
  oasis: K('Oasim', 'sand', 8, 0, 1.15, { sand: 55, pool: 25, spike: 2 }, 'Carries its own oasis. Let it drink from yours and it may share.'),
  snowpuff: K('Snowpuff', 'frost', 1, 1, .85, { frost: 22 }, 'Mostly ears and tail. The rest is worry.'),
  shiverpede: K('Shiverpede', 'frost', 3, 4, .9, { frost: 18, crystal: 1 }, 'Shivers on purpose. It is how they sing.'),
  waddlecap: K('Waddlecrest', 'frost', 3, 0, .9, { frost: 25, pool: 14 }, 'Combs its yellow crest before every swim. The swim undoes it.'),
  glasshorn: K('Glasshorn', 'frost', 5, 0, 1.05, { frost: 38, crystal: 1, meadow: 1 }, 'Its horns ring when snow is coming.'),
  hushwing: K('Hushwing', 'frost', 5, 2, .95, { frost: 24, grove: 1, snowpuff: 1 }, 'Where it flies, sound stops. Snowpuffs find this restful.', { night: 1 }),
  mammoo: K('Mammoo', 'frost', 9, 0, 1.25, { frost: 80, grove: 1, crystal: 1 }, 'Remembers the last ice age and thought it was rather nice.', { guard: 1 }),
  borealynx: K('Borealynx', 'frost', 10, 0, 1.05, { frost: 45, crystal: 2, snowpuff: 2, hill: 4 }, 'It climbs up high and shakes the northern lights out of its tail.', { night: 1 }),
  cindermite: K('Cindermite', 'ember', 1, 0, .8, { ember: 18 }, 'An ant with a fire to look after. Please do not blow on it.'),
  charhog: K('Charhog', 'ember', 4, 0, 1, { ember: 28, thicket: 1 }, 'Roasts its own berries by standing near them.'),
  kettletoise: K('Kettletoise', 'ember', 5, 0, 1.05, { ember: 40, vent: 1 }, 'Erupts at four each afternoon, then offers everybody tea.'),
  flarewing: K('Flarewing', 'ember', 8, 2, 1, { ember: 28, vent: 1, hill: 4 }, 'Nests as near to the sun as it can get.'),
  salamandrake: K('Salamandrake', 'ember', 10, 4, 1.15, { ember: 60, vent: 2, cindermite: 2 }, 'Thinks it is a dragon. It is wrong by about nine metres.', { guard: 1 }),
  sporeling: K('Sporeling', 'gloam', 1, 0, .8, { gloam: 18 }, 'Rolls into a ball and becomes a toadstool. Badly.'),
  peeper: K('Peeper', 'gloam', 3, 0, .95, { gloam: 24, caps: 1 }, 'One eye for you, one for snacks, and a small third one for the way out.'),
  umbrabat: K('Umbrabat', 'gloam', 4, 2, .95, { gloam: 20, den: 1 }, 'Opens at the first drop of rain and lends itself out.', { night: 1 }),
  squiggle: K('Squiggle', 'gloam', 6, 0, .95, { gloam: 28, caps: 1, pool: 22 }, 'A squid that went for a walk and liked it.'),
  gloamcat: K('Gloamcat', 'gloam', 6, 0, 1, { gloam: 34, sporeling: 2 }, 'Four tails that disagree. Purrs in a chord.', { night: 1 }),
  myceliphant: K('Myceliphant', 'gloam', 10, 0, 1.25, { gloam: 70, caps: 3 }, 'Never forgets, because the mushrooms write it all down.', { guard: 1 }),
  cloudlamb: K('Cloudlamb', 'sky', 4, 5, 1, { hill: 4, meadow: 1, clover: 15 }, 'Grazes on hilltops. Must be held down by a flower on windy days.'),
};
for (const k in KINDS) { const q = KINDS[k]; q.sp = q.way === 2 ? 7 : q.way === 3 ? 4.6 : q.way === 4 ? 4.2 : q.way === 5 ? 4 : q.pts > 6 ? 4.6 : 5.6; q.w = q.rare ? 0 : 5 / (1 + q.pts * .55); if (q.g === 'frost') q.no = 'ember'; if (q.g === 'ember') q.no = 'frost'; if (q.g === 'sand') q.no = 'moss'; if (q.g === 'marsh') q.no = 'sand'; if (k === 'reefclaw' || k === 'skimray') q.no = null; }
const wantName = (n, v) => WORKS[n] ? (v > 1 ? v + ' × ' : '') + WORKS[n].n : KINDS[n] ? (v > 1 ? v + ' ' : 'a ') + KINDS[n].n + (v > 1 ? 's' : '') : n === 'hill' ? 'Ground ' + v + ' m above the lantern' : n === 'room' ? 'Room for one more' : RES[n][0] + ' ' + v + ' m²';
const api = { WORKS, WK: Object.keys(WORKS), GROUND, TOOLS, TOOL, RES, GROUPS, KINDS, KK: Object.keys(KINDS), wantName };
root.TWKinds = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
