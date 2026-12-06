/* Herdlings — shared data: species, teams, loot and tuning. Plain script; everything hangs off window.HG. */
(function () {
  'use strict';
  const HG = (window.HG = window.HG || {});

  // Four herdling species. `model` feeds the party-asset-lab low-poly critter builder.
  HG.SPECIES = [
    {
      id: 'chomper', name: 'Chomper', color: '#f88a3a',
      job: 'Fighter. Bites beasts hard, chews through bramble walls, and in versus knocks out rival herdlings it lands on.',
      model: { color: 'orange', shape: 'wide', eyes: 2, ears: 'horns', mouth: 'teeth', belly: true, spots: false, seed: 4141 },
      size: 0.34, speed: 5.4, carry: 1, dps: 9, chew: 14, range: 8, arc: 2.4, swim: false, vault: false, bonk: 2,
    },
    {
      id: 'bouncer', name: 'Bouncer', color: '#a6d94b',
      job: 'Springy. Thrown furthest, sails over hedges and rock walls, and pulls gate levers.',
      model: { color: 'lime', shape: 'tall', eyes: 2, ears: 'bunny', mouth: 'smile', belly: true, spots: false, seed: 2323 },
      size: 0.31, speed: 6.2, carry: 1, dps: 2.5, chew: 2, range: 11.5, arc: 5, swim: false, vault: true, bonk: 0,
    },
    {
      id: 'hauler', name: 'Hauler', color: '#8f5cf2',
      job: 'Strongman. Carries as much as three others, but walks slowly and is thrown short.',
      model: { color: 'purple', shape: 'round', eyes: 3, ears: 'round', mouth: 'open', belly: true, spots: true, seed: 5757 },
      size: 0.43, speed: 4.2, carry: 3, dps: 4, chew: 3, range: 6, arc: 1.8, swim: false, vault: false, bonk: 0,
    },
    {
      id: 'floatie', name: 'Floatie', color: '#2cc3b1',
      job: 'Hovers over water, so it can fetch loot from ponds and carry it across.',
      model: { color: 'teal', shape: 'pear', eyes: 1, ears: 'antenna', mouth: 'smile', belly: false, spots: false, seed: 9191 },
      size: 0.32, speed: 5.7, carry: 1, dps: 2.5, chew: 2, range: 8.5, arc: 2.8, swim: true, vault: false, bonk: 0,
    },
  ];
  HG.SP = Object.fromEntries(HG.SPECIES.map((s, i) => [s.id, i]));

  HG.TEAMS = [
    { name: 'Red', color: '#ec4d5c', dark: '#a82838', mark: '●' },
    { name: 'Blue', color: '#3d74f2', dark: '#2443a8', mark: '▲' },
    { name: 'Gold', color: '#ffc533', dark: '#b8860b', mark: '■' },
    { name: 'Pink', color: '#f566b4', dark: '#a8337a', mark: '◆' },
  ];

  // w = carry strength needed to lift, v = points when delivered, r = radius
  HG.LOOT = {
    berry: { name: 'Berry', w: 1, v: 1, r: 0.32 },
    coin: { name: 'Coin', w: 2, v: 3, r: 0.48 },
    gem: { name: 'Gem', w: 3, v: 6, r: 0.5 },
    shell: { name: 'Beast shell', w: 5, v: 10, r: 0.85 },
    biggem: { name: 'Giant gem', w: 6, v: 14, r: 0.85 },
    trophy: { name: 'Golden trophy', w: 10, v: 25, r: 1.0 },
  };

  HG.TUNE = {
    keeperSpeed: 6.6,
    crewMax: 30,
    whistleMax: 7,
    hatchCost: 5, // points delivered per new herdling
    koTime: 7,
    throwCooldown: 0.16,
    beastHp: 110,
    beastRespawn: 40,
    carryBase: 2.0,
    starter: [0, 0, 1, 1, 2, 3], // species of each keeper's first crew
  };

  // Default controls. Codes are physical keys (KeyboardEvent.code), so they work on any layout.
  HG.SCHEMES = {
    kb1: { name: 'Keyboard left', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', throw: 'Space', call: 'KeyE', swap: 'KeyQ', rush: 'KeyR', label: 'WASD move · Space throw · E call · Q swap · R rush' },
    kb2: { name: 'Keyboard right', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', throw: 'Enter', call: 'ShiftRight', swap: 'Slash', rush: 'Period', label: 'Arrows move · Enter throw · Right Shift call · / swap · . rush' },
    pad: { name: 'Gamepad', label: 'Stick move · A throw · B call · X / bumpers swap · Y rush' },
    touch: { name: 'Touch', label: 'Left thumb move · buttons on the right' },
    cpu: { name: 'CPU', label: 'Computer player' },
  };
})();
