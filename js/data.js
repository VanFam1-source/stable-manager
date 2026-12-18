// All tuning numbers live here. Nothing in this file touches the DOM.
// Every value marked GUESS was picked by Claude for the look test and is up for review.

export const TRACK = {
  straight: 320,        // GUESS metres per straight
  radius: 110,          // GUESS inner-rail radius of each turn, metres
  width: 26,            // GUESS track width, inner rail to outer rail, metres
  finishFrac: 0.78,     // GUESS where the finish post sits along the home straight (0..1)
  raceLength: 1400,     // GUESS race distance in metres (about 7 furlongs)
  furlong: 201.168,
};

export const SIM = {
  dt: 1 / 60,
  cruise: 16.2,          // GUESS m/s mid-race pace for an average horse
  spread: 0.3,           // GUESS m/s spread of ability between horses
  noise: 0.3,            // GUESS m/s of wandering pace noise
  noiseTime: 2.5,        // GUESS seconds for pace noise to drift
  breakTime: 2.2,        // GUESS seconds to reach cruise from the gate
  kickAt: 420,           // GUESS metres from home where horses start their kick
  kickGain: 1.4,         // GUESS extra m/s at full kick for a strong closer
  fadeGain: 1.0,         // GUESS m/s lost late by a weak finisher
  laneStart: 1.6,        // GUESS metres from rail of the gate's stall 1
  laneGap: 1.5,          // GUESS metres between stalls
  laneDrift: 0.45,       // GUESS m/s sideways when moving toward the rail or around a horse
  bodyLength: 2.6,       // metres nose to tail, used for traffic checks
  bodyWidth: 1.25,       // metres, used for traffic checks
  runOut: 9,             // seconds the race keeps rolling after the last horse finishes
};

// Eight look-test runners. Names, coats and silks are placeholders, all original.
// coat: body colour. mane: mane, tail and lower legs. face: muzzle (white = blaze look).
export const HORSES = [
  { name: 'Midnight Ledger', coat: '#2a1a12', mane: '#0d0806', face: '#3a2a20', silks: '#d6283a', cap: '#ffffff', pattern: 'sash',   sleeve: '#ffffff' },
  { name: 'Copper Kettle',   coat: '#8a3b16', mane: '#2b1208', face: '#f2ece2', silks: '#1f5fd1', cap: '#ffd23c', pattern: 'hoops',  sleeve: '#ffd23c' },
  { name: 'Lake Effect',     coat: '#8c8f94', mane: '#3c3e42', face: '#b8bbc0', silks: '#22a35a', cap: '#22a35a', pattern: 'plain',  sleeve: '#ffffff' },
  { name: 'Deep Dish',       coat: '#5a2a14', mane: '#140805', face: '#5a2a14', silks: '#f5c518', cap: '#111111', pattern: 'diamond',sleeve: '#111111' },
  { name: 'Clark Street',   coat: '#b0662c', mane: '#e8d6b0', face: '#f2ece2', silks: '#ffffff', cap: '#d6283a', pattern: 'star',   sleeve: '#d6283a' },
  { name: 'Night Shift',     coat: '#141110', mane: '#060504', face: '#141110', silks: '#7a2fbf', cap: '#ffffff', pattern: 'hoops',  sleeve: '#7a2fbf' },
  { name: 'Lakeshore Drive', coat: '#6b3a1e', mane: '#1a0c06', face: '#f2ece2', silks: '#ff7a1a', cap: '#1f5fd1', pattern: 'sash',   sleeve: '#1f5fd1' },
  { name: 'Snow Route',      coat: '#d8d4cc', mane: '#9a958c', face: '#e8e4dc', silks: '#e83e8c', cap: '#e83e8c', pattern: 'plain',  sleeve: '#111111' },
];

// Saddle cloth colours by post position (our own scheme).
export const CLOTH = ['#e23b3b', '#f4f4f4', '#2f6de0', '#f2d22e', '#2fa04f', '#151515', '#f08a24', '#e05aa8'];

export const ART = {
  // Gaits by ground speed (m/s). stride = metres covered by one loop of the clip. GUESS values.
  gaits: [
    { clip: 'idle', speed: 0, stride: 0 },
    { clip: 'walk', speed: 1.2, stride: 1.8 },
    { clip: 'trot', speed: 3.5, stride: 2.8 },
    { clip: 'canter', speed: 7, stride: 4.2 },
    { clip: 'gallop', speed: 12, stride: 6.6 },
  ],
  saddleY: 1.66,        // GUESS jockey seat height above the ground, metres
  saddleZ: -0.05,        // GUESS seat position along the horse (+ is toward the head)
  clothHalfWidth: 0.28,
  jockeyScale: 1.15,     // GUESS jockey size relative to the code-built default // GUESS half the horse's width at the saddle cloth
  dustPerHorse: 26,     // GUESS dust puffs alive per horse
  shadowMapSize: 2048,
  sky: ['#6fa8dc', '#cfe6f7'],
  dirt: '#a87a4f',
  grass: '#4f8f3a',
  grassDark: '#447f31',
  rail: '#f4f4f0',
};

// Broadcast director. Seconds a shot holds before a cut (min, max).
export const DIRECTOR = {
  holdMin: 4.5,         // GUESS
  holdMax: 7.5,         // GUESS
  finishCamFrom: 260,   // GUESS metres from home when the director locks to the finish shots
  followLerp: 3.0,      // GUESS how quickly cameras chase the pack (per second)
};

// Light, sky and post-processing. All GUESS.
export const LOOK = {
  sunElevation: 38,     // degrees above the horizon
  sunAzimuth: 215,      // compass-ish angle; puts the sun behind the camera on the home straight
  turbidity: 2.0,       // haze in the sky model
  rayleigh: 2.4,        // blue-ness of the sky
  exposure: 0.62,
  envIntensity: 0.3,    // sky reflections on coats, silks and rails
  hemi: 0.55,
  sun: 2.8,
  fog: "#b9cfe0",
  vignette: 0.32,
  saturation: 1.12,
  contrast: 1.06,
  warmth: 0.025,
};

// ---------------------------------------------------------------------------
// Horse record. Lists and ranges for js/horse.js and js/horse-code.js.
// Order matters: a horse code stores the index into each list, so only ever ADD to the end
// of a list. Reordering or removing an entry changes every saved horse.
// ---------------------------------------------------------------------------

// Ranges. 0..100 scales keep the numbers readable on a phone.
export const HORSE_RANGES = {
  nameMax: 18,          // GUESS longest horse name
  stableMax: 12,        // GUESS longest stable (owner) name
  core: 100,            // GUESS hidden core attributes run 0..100
  skill: 100,           // GUESS visible race skills run 0..100
  aptitude: 7,          // GUESS inherited talent per skill, 0..7, sets how fast training takes
  fatigue: 100,         // 0 fresh .. 100 exhausted
  bond: 100,            // GUESS shown as 0..5 horseshoes (bond / 20, rounded down)
  careerStarts: 40,     // GUESS races before a horse must retire
  foalsMax: 10,         // GUESS foals a retired horse can have
  formLength: 5,        // last finishes remembered
  earningsUnit: 100,    // earnings are stored in units of 100 coins
};

// Foal generator (js/horse.js makeFoal). All GUESS.
export const FOAL = {
  potentialMean: 62,    // average genetic ceiling for a core attribute
  potentialSpread: 12,  // standard deviation of that ceiling
  startFrac: [0.30, 0.45], // a foal's current core value as a share of its ceiling
  skillStart: [4, 16],  // starting race skill, before aptitude
  bondStart: 20,
};

// Hidden core attributes. Each has a genetic ceiling (potential) and a current value.
export const CORE_STATS = ['speed', 'stamina', 'grit', 'agility'];
// Visible race skills, raised by training minigames.
export const SKILLS = ['break', 'rating', 'cornering', 'fight', 'kick'];

export const SEXES = ['colt', 'filly', 'gelding'];
export const STYLES = ['front', 'stalker', 'closer', 'any'];      // running style the horse prefers
export const TEMPERAMENTS = ['calm', 'keen', 'lazy', 'bold', 'nervous', 'showoff'];
export const GROWTH = ['early', 'steady', 'late'];                 // when the horse peaks

// Coats: our own palette. coat = body, mane = mane/tail/lower legs, face = muzzle.
export const COATS = [
  { id: 'bay',        coat: '#6b3a1e', mane: '#1a0c06', face: '#6b3a1e' },
  { id: 'dark bay',   coat: '#3a1f10', mane: '#0d0806', face: '#3a2a20' },
  { id: 'black',      coat: '#141110', mane: '#060504', face: '#141110' },
  { id: 'chestnut',   coat: '#8a3b16', mane: '#5a2410', face: '#8a3b16' },
  { id: 'liver',      coat: '#5a2a14', mane: '#2b1208', face: '#5a2a14' },
  { id: 'sorrel',     coat: '#b0662c', mane: '#e8d6b0', face: '#b0662c' },
  { id: 'gray',       coat: '#8c8f94', mane: '#3c3e42', face: '#b8bbc0' },
  { id: 'dapple',     coat: '#a7aaae', mane: '#55585c', face: '#c8cacd' },
  { id: 'white',      coat: '#d8d4cc', mane: '#9a958c', face: '#e8e4dc' },
  { id: 'palomino',   coat: '#c9a04a', mane: '#f1e6c8', face: '#c9a04a' },
  { id: 'buckskin',   coat: '#b8894a', mane: '#140a05', face: '#b8894a' },
  { id: 'dun',        coat: '#a58a60', mane: '#2a1d10', face: '#a58a60' },
  { id: 'roan',       coat: '#7a5a52', mane: '#2a1810', face: '#5a3a32' },
];
export const FACE_MARKS = ['none', 'star', 'strip', 'blaze', 'snip', 'bald'];
export const MANE_TONES = ['coat', 'dark', 'flaxen'];
export const GEAR = ['none', 'blinkers', 'hood', 'visor', 'shadow roll'];

// Silks. Patterns the renderer does not draw yet fall back to plain.
export const SILK_PATTERNS = ['plain', 'hoops', 'sash', 'diamond', 'star', 'halves', 'stripes', 'quarters'];
export const SILK_COLORS = [
  '#d6283a', '#1f5fd1', '#22a35a', '#f5c518', '#ffffff', '#111111', '#7a2fbf', '#ff7a1a',
  '#e83e8c', '#3cc4d8', '#7a1f2a', '#8fd14f', '#0e2a5c', '#c0c4c8', '#c99a2e', '#5a3a1e',
];

// Learned traits (special abilities). Bit i in the record = TRAITS[i]. Effects come later.
export const TRAITS = [
  'Rail Hugger', 'Mudlark', 'Fast Gate', 'Crowd Lover', 'Iron Legs', 'Late Bloom',
  'Second Wind', 'Gap Finder', 'Front Runner', 'Big Heart',
];

// Feature races a horse can win. Bit i in the record = FEATURE_RACES[i]. Names are placeholders.
export const FEATURE_RACES = [
  'Lantern Cup', 'Lakefront Mile', 'Iron Oaks', 'Harvest Stakes',
  'Prairie Derby', 'Night Train Sprint', 'Skyline Classic', 'Founders Gold',
];
