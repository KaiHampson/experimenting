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
  rabbit: K('Tufthare', 'meadow', 1, 1, 1, { meadow: 1 }, 'One ear up, one ear down. It hears twice as much gossip that way.'),
  bumble: K('Bumblewump', 'meadow', 1, 2, .9, { bells: 1 }, 'Far too round to fly. Nobody has had the heart to tell it.'),
  pig: K('Trufflesnout', 'meadow', 2, 0, .95, { meadow: 1, thicket: 1 }, 'Can smell a truffle through a metre of soil and a closed door.'),
  deer: K('Dapplehart', 'meadow', 2, 0, 1, { meadow: 1, grove: 1 }, 'Freezes when it hears a twig snap. It is usually its own twig.'),
  hedgeling: K('Hedgeling', 'meadow', 2, 0, .95, { thicket: 1, clover: 15 }, 'Rolls into a ball when shy, then forgets which end is the front.'),
  fernwing: K('Fernwing', 'meadow', 2, 2, .95, { grove: 1, moss: 12 }, 'Sings the same four notes every dawn and changes one on birthdays.'),
  cobble: K('Cobblesnail', 'meadow', 3, 4, .9, { den: 1, moss: 12 }, 'Left home once. Took the home along.'),
  caplet: K('Caplet', 'meadow', 3, 0, .9, { grove: 2 }, 'Buries one acorn a day and remembers none of them, which is how forests happen.'),
  lampbeetle: K('Spotterling', 'meadow', 3, 0, .85, { grove: 1, bells: 1 }, 'Walks the same path every evening, counting its own spots.', { night: 1 }),
  petalwing: K('Petalwing', 'meadow', 3, 2, 1, { bells: 2 }, 'Tastes with its feet. Lands on people it likes.'),
  raccoon: K('Banditail', 'meadow', 3, 0, .95, { thicket: 1, pool: 12 }, 'Washes everything it steals, out of politeness.', { night: 1 }),
  skunk: K('Whiffle', 'meadow', 3, 0, .9, { thicket: 2 }, 'Perfectly friendly. Stand in front of it, not behind.'),
  cow: K('Mellowmoo', 'meadow', 3, 0, 1.1, { meadow: 2, clover: 20 }, 'Chews every mouthful thirty times and every thought forty.'),
  stiltwick: K('Stiltwick', 'meadow', 4, 0, 1, { willow: 1, bells: 1 }, 'A wolf on stilts, mostly so that it can see over the flowers.'),
  dibbler: K('Dibbler', 'meadow', 4, 0, .95, { den: 1, clover: 25 }, 'Sees with the star on its nose. It says the world is mostly tickly.'),
  badger: K('Brockle', 'meadow', 4, 0, 1, { den: 1, grove: 1 }, 'Sweeps its hallway every night. Will not discuss it.', { night: 1 }),
  pony: K('Cantertuft', 'meadow', 4, 0, 1.05, { meadow: 2, clover: 40 }, 'Gallops in circles and arrives somewhere new every time.'),
  koala: K('Drowsel', 'meadow', 4, 0, .95, { grove: 3 }, 'Sleeps twenty hours a day and spends the other four yawning.'),
  fox: K('Rustbrush', 'meadow', 5, 0, 1, { thicket: 1, rabbit: 2 }, 'Follows the Tufthares about and calls it friendship.'),
  trumpalo: K('Trumpalo', 'meadow', 6, 0, 1.15, { meadow: 2, clover: 50 }, 'Snorts a single deep note at sunrise. It is always slightly flat.'),
  bear: K('Honeyback', 'meadow', 8, 0, 1.15, { den: 1, thicket: 1, pool: 30 }, 'Sleeps all winter and snores in tune. Keeps wolves away.', { guard: 1 }),
  panda: K('Bamboodle', 'meadow', 8, 0, 1.1, { grove: 2, willow: 1, clover: 30 }, 'Has fallen out of every tree it has climbed, and is not discouraged.'),
  gorilla: K('Thumperling', 'meadow', 9, 0, 1.15, { grove: 2, thicket: 2 }, 'Beats its chest, then checks that nobody was frightened.', { guard: 1 }),
  wolf: K('Briarwolf', 'meadow', 9, 0, 1.05, { den: 1, deer: 2 }, 'At dusk it slips out to chase small creatures from rival lights.', { guard: 1 }),
  tiger: K('Bramblestripe', 'meadow', 10, 0, 1.1, { grove: 2, pool: 30, deer: 2 }, 'Thinks nobody can see it. Everybody can see it.', { guard: 1, night: 1 }),
  stag: K('Moonstag', 'meadow', 10, 0, 1.15, { meadow: 2, grove: 2 }, 'Comes to the valley only twice. Walk to it slowly.', { rare: 1 }),
  glimmerfin: K('Glimmerfin', 'water', 1, 3, .8, { pool: 12 }, 'A handful of sunset that learned to swim.'),
  beaver: K('Logsnout', 'water', 2, 0, 1, { willow: 1 }, 'Dams the nearest stream and floods the low ground. It has a plan. It will not show you.'),
  floatle: K('Floatle', 'water', 2, 5, .9, { pool: 18, meadow: 1 }, 'Calm on top. Paddling like mad underneath.'),
  reefclaw: K('Reefclaw', 'water', 2, 0, .85, { pool: 12, sand: 18 }, 'Walks sideways so that it can keep an eye on where it has been.'),
  pufflet: K('Pufflet', 'water', 3, 3, .8, { pool: 18, coral: 1 }, 'Goes round when surprised. Is always surprised.'),
  frillaxo: K('Frillaxo', 'water', 3, 3, .9, { pool: 18, moss: 18 }, 'Smiles in its sleep. Smiles awake. Has never been caught not smiling.'),
  capybara: K('Loungebara', 'water', 4, 0, 1, { pool: 28, clover: 20 }, 'Everyone’s friend. Small birds queue up to sit on it.'),
  heron: K('Stiltbill', 'water', 4, 0, 1, { pool: 25, willow: 1 }, 'Stands on one leg because if it lifted the other it would fall over.'),
  umbrelly: K('Umbrelly', 'water', 4, 5, .95, { pool: 32, lily: 1 }, 'Drifts just above the water, trailing its ribbons to feel for stories.', { night: 1 }),
  ribbonel: K('Ribbonel', 'water', 4, 3, .9, { pool: 30, coral: 1 }, 'Ties itself in a knot to remember things, then forgets which knot.'),
  otter: K('Rippletail', 'water', 5, 3, .95, { pool: 40, glimmerfin: 1 }, 'Races Glimmerfins and always lets them win at the end.'),
  kelpony: K('Kelpony', 'water', 5, 3, .85, { pool: 25, lily: 1, coral: 1 }, 'Gallops standing perfectly still.'),
  skimray: K('Skimray', 'water', 6, 3, 1, { pool: 60, sand: 25 }, 'Flies, as far as it is concerned. The water is only very thick air.'),
  octopom: K('Octopom', 'water', 6, 3, .85, { deep: 15, coral: 1, reefclaw: 1 }, 'Eight arms, eight opinions, one very patient head.'),
  isleback: K('Isleback', 'water', 8, 3, 1.15, { pool: 90, lily: 2 }, 'Often mistaken for a small island with somewhere to be.'),
  lanternjaw: K('Lanternjaw', 'water', 8, 3, .95, { deep: 28, glimmerfin: 2 }, 'All those teeth, and it only wants somebody to read to.', { night: 1 }),
  hippo: K('Wallowump', 'water', 8, 0, 1.15, { pool: 70, meadow: 2 }, 'Dances beautifully, but only below the surface.', { guard: 1 }),
  whalet: K('Whalet', 'water', 10, 3, 1.15, { deep: 70, glimmerfin: 3 }, 'Breathes out its own small cloud. On good days it rains fish.'),
  bogling: K('Bogling', 'marsh', 1, 0, .85, { moss: 22 }, 'Part duck, part beaver. Nobody has told it that it is unlikely.'),
  croakus: K('Croakus', 'marsh', 3, 1, .95, { moss: 18, pool: 15 }, 'Believes the moon rises because it croaks. The moon has not denied it.'),
  newtlet: K('Newtlet', 'marsh', 3, 4, .95, { moss: 18, willow: 1 }, 'Wears its warning colours to parties. It is the life of them.'),
  dragonskim: K('Dragonskim', 'marsh', 3, 2, .95, { pool: 14, lily: 1 }, 'Beats its wings so fast that you hear it yesterday.'),
  willowisp: K('Willowisp', 'marsh', 5, 2, .9, { moss: 22, willow: 1, caps: 1 }, 'A moon moth. Lost travellers follow its long tails home.', { night: 1 }),
  tapir: K('Twotone', 'marsh', 5, 0, 1.05, { moss: 25, grove: 1, pool: 12 }, 'Could not decide on a colour, so it wears both.'),
  moose: K('Broadcrown', 'marsh', 7, 0, 1.2, { moss: 35, pool: 25, grove: 1 }, 'Has to plan its route between trees about a day ahead.'),
  mudhorn: K('Mudhorn', 'marsh', 7, 0, 1.2, { moss: 60, pool: 25, meadow: 1 }, 'Charges at anything it does not recognise, then apologises.', { guard: 1 }),
  reedneck: K('Reedneck', 'marsh', 9, 0, 1.25, { moss: 45, pool: 55, willow: 2 }, 'A very old sort of animal. Birds use it as a landmark.'),
  crocodile: K('Grinlog', 'marsh', 9, 0, 1.1, { pool: 60, moss: 30, croakus: 1 }, 'Lies so still that ducks picnic on it. It enjoys the company.', { guard: 1 }),
  dunepip: K('Dunepip', 'sand', 1, 1, .85, { sand: 22 }, 'Hears a seed land from three dunes away.'),
  prickler: K('Prickler', 'sand', 2, 0, .9, { sand: 12, spike: 1 }, 'Loves hugs. Nobody is sure how to bring this up.'),
  meerkat: K('Lookout', 'sand', 2, 0, .9, { sand: 18, den: 1 }, 'Takes turns standing guard. It is always, somehow, its turn.'),
  scuttlepot: K('Scuttlepot', 'sand', 3, 0, .9, { sand: 25, pool: 12 }, 'Found the shell, polished the shell, will fight you for the shell.'),
  sunscale: K('Sunscale', 'sand', 4, 4, 1, { sand: 40, den: 1 }, 'Opens its ruff to the morning and drinks the light.'),
  kangaroo: K('Springpouch', 'sand', 4, 1, 1.05, { sand: 25, meadow: 1 }, 'The pouch is full of snacks. It says that they are for later.'),
  ostrich: K('Dashplume', 'sand', 4, 0, 1.1, { sand: 35, thicket: 1 }, 'Gave up flying because running was funnier.'),
  bloomsting: K('Bloomsting', 'sand', 5, 0, .95, { sand: 28, spike: 1, bells: 1 }, 'Holds its tail very high so as not to frighten anyone. It frightens everyone.', { night: 1 }),
  zebra: K('Stripling', 'sand', 5, 0, 1.05, { sand: 20, meadow: 2 }, 'Black with white stripes, or the other way round. Ask twice, get both.'),
  duneworm: K('Hoodwinder', 'sand', 8, 4, 1.1, { sand: 85, dunepip: 2 }, 'Rises up with its hood wide open. It is not angry. It heard music.', { guard: 1 }),
  oasis: K('Twohump', 'sand', 8, 0, 1.15, { sand: 55, pool: 25, spike: 2 }, 'One hump for water and one for grudges.'),
  giraffe: K('Skygrazer', 'sand', 9, 0, 1.25, { sand: 35, grove: 3 }, 'Knows tomorrow’s weather, because it can already see it.'),
  lion: K('Goldmane', 'sand', 10, 0, 1.1, { sand: 45, den: 1, zebra: 2 }, 'Combs its mane for an hour, then takes a nap to protect it.', { guard: 1 }),
  snowpuff: K('Snowpuff', 'frost', 1, 1, .85, { frost: 22 }, 'Mostly ears and tail. The rest is worry.'),
  shiverpede: K('Shiverpede', 'frost', 3, 4, .9, { frost: 18, crystal: 1 }, 'Shivers on purpose. It is how they sing.'),
  waddlecap: K('Waddlecrest', 'frost', 3, 0, .9, { frost: 25, pool: 14 }, 'Combs its yellow crest before every swim. The swim undoes it.'),
  glasshorn: K('Curlhorn', 'frost', 5, 0, 1.05, { frost: 38, crystal: 1, meadow: 1 }, 'Stands on ledges no wider than its own opinion of ledges.'),
  hushwing: K('Hushwing', 'frost', 5, 2, .95, { frost: 24, grove: 1, snowpuff: 1 }, 'Where it flies, sound stops. Snowpuffs find this restful.', { night: 1 }),
  walrus: K('Tuskerflop', 'frost', 7, 0, 1.15, { frost: 40, pool: 40 }, 'Moves like a sack of wet laundry and swims like a rumour.'),
  mammoo: K('Mammoo', 'frost', 9, 0, 1.25, { frost: 80, grove: 1, crystal: 1 }, 'Remembers the last ice age and thought it was rather nice.', { guard: 1 }),
  borealynx: K('Tuftlynx', 'frost', 10, 0, 1.05, { frost: 45, crystal: 2, snowpuff: 2, hill: 4 }, 'Paws as wide as snowshoes. It has never once been heard arriving.', { night: 1 }),
  cindermite: K('Cinderant', 'ember', 1, 0, .8, { ember: 18 }, 'Carries ten times its own weight, and mentions it.'),
  charhog: K('Bristlewick', 'ember', 4, 0, 1, { ember: 28, thicket: 1 }, 'Digs a warm hollow, turns round three times and falls in.'),
  kettletoise: K('Kettletoise', 'ember', 5, 0, 1.05, { ember: 40, vent: 1 }, 'Two hundred years old and still early for everything.'),
  anteater: K('Slurpaloo', 'ember', 5, 0, 1.1, { cindermite: 2, meadow: 1 }, 'Its tongue is longer than most conversations.'),
  flarewing: K('Fanfare', 'ember', 8, 2, 1, { ember: 28, vent: 1, hill: 4 }, 'Opens its tail for an audience. The audience can be a stone.'),
  salamandrake: K('Scalawag', 'ember', 10, 4, 1.15, { ember: 60, vent: 2, cindermite: 2 }, 'Thinks it is a dragon. It is wrong by about nine metres.', { guard: 1 }),
  sporeling: K('Rollypeg', 'gloam', 1, 0, .8, { gloam: 18 }, 'Rolls into a ball at the first sign of a Monday.'),
  peeper: K('Peeper', 'gloam', 3, 0, .95, { gloam: 24, caps: 1 }, 'One eye for you and one for the way out.'),
  umbrabat: K('Flittercape', 'gloam', 4, 2, .95, { gloam: 20, den: 1 }, 'Hangs upside down so that the world looks up to it.', { night: 1 }),
  pangolin: K('Shinglesnoot', 'gloam', 5, 0, .95, { gloam: 16, den: 1, cindermite: 1 }, 'Dressed for battle, and terribly shy about it.', { night: 1 }),
  squiggle: K('Squiggle', 'gloam', 6, 0, .95, { gloam: 28, caps: 1, pool: 22 }, 'A squid that went for a walk and liked it.'),
  gloamcat: K('Midnip', 'gloam', 6, 0, 1, { gloam: 34, sporeling: 2 }, 'Knocks things off ledges to be sure that gravity still works.', { night: 1 }),
  cloudlamb: K('Woolliwump', 'sky', 4, 0, 1, { hill: 4, meadow: 1, clover: 15 }, 'The higher the hill, the fluffier it gets.'),
  redpanda: K('Russetail', 'sky', 6, 0, .95, { hill: 3, grove: 2, moss: 15 }, 'Stands up tall with both arms raised to look fierce. It does not look fierce.'),
  myceliphant: K('Tromble', 'sky', 10, 0, 1.25, { hill: 3, meadow: 2, pool: 40 }, 'Never forgets, and never lets you forget that.', { guard: 1 }),
};
for (const k in KINDS) { const q = KINDS[k]; q.sp = q.way === 2 ? 7 : q.way === 3 ? 4.6 : q.way === 4 ? 4.2 : q.way === 5 ? 4 : q.pts > 6 ? 4.6 : 5.6; q.w = q.rare ? 0 : 5 / (1 + q.pts * .55); if (q.g === 'frost') q.no = 'ember'; if (q.g === 'ember') q.no = 'frost'; if (q.g === 'sand') q.no = 'moss'; if (q.g === 'marsh') q.no = 'sand'; if (q.want[q.no] || k === 'reefclaw' || k === 'skimray') q.no = null; }
/* an element is a gift you give later: stand by one of your own creatures with the matching plant grown in its light. One gift a plant. */
const ELEM = {
  bloom: { n: 'Bloom', from: ['bells'], c: '#ff8fb8' }, tide: { n: 'Tide', from: ['lily', 'coral'], c: '#3fc4ff' }, sun: { n: 'Sun', from: ['spike'], c: '#ffc53d' },
  frost: { n: 'Frost', from: ['crystal'], c: '#a8e6ff' }, ember: { n: 'Ember', from: ['vent'], c: '#ff6a2a' }, gloam: { n: 'Gloam', from: ['caps'], c: '#b07aff' },
};
/* the eight lands. Each creature lives wild in the land of its group */
const LANDS = [['Heartmeadow', 'Soft clover and easy company'], ['The Mirrors', 'A hundred ways to get wet'], ['Mossmire', 'Every step squelches'], ['Sunpan', 'Warm sand, long shadows'], ['The Hush', 'Snow that never melts'], ['Emberfold', 'Mind the cracks'], ['Duskhollow', 'It glows when you look away'], ['High Shelf', 'Hills with their heads up']], LG = ['meadow', 'water', 'marsh', 'sand', 'frost', 'ember', 'gloam', 'sky'];
const GUESTS = { sky: ['glasshorn', 'fernwing', 'pony', 'caplet', 'hushwing', 'deer'], ember: ['prickler', 'badger'], gloam: ['raccoon', 'lampbeetle', 'badger'], marsh: ['heron', 'raccoon', 'beaver'], sand: ['trumpalo', 'rabbit'], frost: ['caplet', 'badger'], water: ['croakus', 'dragonskim'], meadow: ['redpanda', 'capybara'] };
const NATIVES = LG.map((g) => Object.keys(KINDS).filter((k) => KINDS[k].g === g && !KINDS[k].rare).map((k) => [k, 1]).concat((GUESTS[g] || []).map((k) => [k, .4])));
const PET = 'Pim Biscuit Tully Moss Clover Pebble Fidget Nutmeg Waffle Juno Pickle Button Marlow Sprig Dumpling Otis Fern Poppy Tango Ziggy Mabel Crumpet Bean Olive Rolo Hazel Twig Muffin Bramble Pip Noodle Saffron Teddy Maple Gizmo Plum Dot Barnaby Sorrel Tofu Willow Peanut Magpie Rusty Figgy Lupin Doodle Basil Honey Skipper Ember Truffle Winnie Acorn Mango Bubbles Thistle Ginger Nugget Percy Daisy Sage Bumble Cricket Oats Penny Radish Toast Flick Cocoa Banjo Turnip Misty Jasper Pudding Kipper Tansy Hopper Quill Rhubarb Merry Snug Tumble Freckle Ollie Pippin Socks Wren Bingo Chutney Fennel Goose Ivy Jelly Kiki Lark'.split(' ');
const petName = (id) => PET[((id % 8000) * 37 + 11) % PET.length], hitsFor = (k) => { const p = KINDS[k].pts; return p < 4 ? 1 : p < 8 ? 2 : 3; };
const wantName = (n, v) => WORKS[n] ? (v > 1 ? v + ' × ' : '') + WORKS[n].n : KINDS[n] ? (v > 1 ? v + ' ' : 'a ') + KINDS[n].n + (v > 1 ? 's' : '') : n === 'hill' ? 'Ground ' + v + ' m above the lantern' : n === 'room' ? 'Room for one more' : RES[n][0] + ' ' + v + ' m²';
const api = { LANDS, LG, NATIVES, petName, hitsFor, WORKS, WK: Object.keys(WORKS), GROUND, TOOLS, TOOL, RES, GROUPS, ELEM, EK: Object.keys(ELEM), KINDS, KK: Object.keys(KINDS), wantName };
root.TWKinds = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
