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
  { name: 'Midnight Ledger', coat: '#2a1a12', mane: '#0d0806', face: '#3a2a20', silks: '#d6283a', cap: '#ffffff', pattern: 'sash',   sleeve: '#ffffff', marks: { face: 1, socks: [0, 0, 0, 0.2] } },
  { name: 'Copper Kettle',   coat: '#8a3b16', mane: '#2b1208', face: '#f2ece2', silks: '#1f5fd1', cap: '#ffd23c', pattern: 'hoops',  sleeve: '#ffd23c', marks: { face: 3, socks: [0.25, 0.25, 0, 0] } },
  { name: 'Lake Effect',     coat: '#8c8f94', mane: '#3c3e42', face: '#b8bbc0', silks: '#22a35a', cap: '#22a35a', pattern: 'plain',  sleeve: '#ffffff', marks: { face: 0, socks: [0, 0, 0, 0] } },
  { name: 'Deep Dish',       coat: '#5a2a14', mane: '#140805', face: '#5a2a14', silks: '#f5c518', cap: '#111111', pattern: 'diamond',sleeve: '#111111', marks: { face: 2, socks: [0, 0.18, 0.3, 0] } },
  { name: 'Clark Street',   coat: '#b0662c', mane: '#e8d6b0', face: '#f2ece2', silks: '#ffffff', cap: '#d6283a', pattern: 'star',   sleeve: '#d6283a', marks: { face: 3, socks: [0.4, 0.4, 0.4, 0.4] } },
  { name: 'Night Shift',     coat: '#141110', mane: '#060504', face: '#141110', silks: '#7a2fbf', cap: '#ffffff', pattern: 'hoops',  sleeve: '#7a2fbf', marks: { face: 1, socks: [0, 0, 0, 0] } },
  { name: 'Lakeshore Drive', coat: '#6b3a1e', mane: '#1a0c06', face: '#f2ece2', silks: '#ff7a1a', cap: '#1f5fd1', pattern: 'sash',   sleeve: '#1f5fd1', marks: { face: 2, socks: [0, 0, 0.22, 0.22] } },
  { name: 'Snow Route',      coat: '#d8d4cc', mane: '#9a958c', face: '#e8e4dc', silks: '#e83e8c', cap: '#e83e8c', pattern: 'plain',  sleeve: '#111111', marks: { face: 0, socks: [0, 0, 0, 0] } },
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
  coatGain: 1.8,        // GUESS lift on coat colour, since the grey texture darkens it
  whipFrom: 380,        // GUESS metres from home where jockeys go for the whip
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

// ---------------------------------------------------------------------------
// Solo stable loop: race rules, care, training, race card. Used by js/stable-race.js,
// js/care.js and js/races.js. None of these lists are stored in horse codes, so they can be
// reordered freely (except where a comment says otherwise). All numbers are GUESS.
// ---------------------------------------------------------------------------

// The stats-driven race. Speeds in m/s, energy in "breath" units (100 = an average full tank).
export const RACE = {
  dt: 1 / 60,
  cruise: 17.0,          // GUESS m/s for a horse whose speed stat is 50 (1200 m in about 72 s)
  speedPerPoint: 0.035,  // GUESS m/s per speed point away from 50
  skillPerPoint: 0.006,  // GUESS m/s per race-skill point away from 50 where that skill applies
  noise: 0.22,           // GUESS m/s of wandering pace noise
  noiseTime: 2.2,
  gateDelay: [0.15, 0.75], // GUESS seconds slow to react at the gate: best break skill .. worst
  breakTime: 2.4,        // seconds to reach pace after leaving the gate
  tank: 100,             // breath a stamina-50 horse starts with at 1400 m
  tankPerStamina: 0.9,   // GUESS extra breath per stamina point above 50
  burnShare: 0.72,       // GUESS share of a stamina-50 tank used running the whole race at cruise; faster burns more (squared)
  burnHeld: 0.45,        // share of the burn while held (rating skill improves it)
  emptySlow: 3.4,        // GUESS m/s lost when breath is gone
  holdSlow: 0.03,        // share of speed given up while held
  whipBoost: 1.8,        // GUESS m/s a fresh whip adds at full effect
  whipFade: 1.4,         // seconds a whip's push lasts
  whipCost: 1.6,         // breath per whip
  whipSpend: 0.17,       // effect meter lost per whip (1 = full); recovers over time
  whipRecover: 0.06,     // effect meter regained per second, doubled while held
  whipMaxStack: 2.2,     // whips stack up to this many m/s
  bondWhip: [0.75, 1.15], // whip response at bond 0 .. 100
  kickAt: 400,           // metres from home where the closing kick opens
  kickGain: 1.6,         // GUESS m/s at kick skill 100 (scaled by breath left)
  fightGain: 0.5,        // GUESS m/s from fight skill when head to head late
  cornerLoss: 0.05,      // share of speed lost on a turn at cornering 0 (none at 100)
  fatigueLoss: 0.05,     // share of speed lost at fatigue 100
  surfaceGain: 0.08,     // m/s per point of surface lean that matches (turf -3 .. dirt +3)
  distanceLoss: 0.11,    // m/s lost per furlong away from the horse's best distance
  handicapPer100k: 0.08, // m/s carried per 100k earnings in a handicap
  handicapMax: 0.6,
  // Whip sweet spots by running style: [from, to] as a share of the race run. Outside them a
  // whip still works, at offZone strength. Ours, in the spirit of the arcade's leg types.
  zones: { front: [[0, 0.4], [0.85, 1]], stalker: [[0, 0.15], [0.45, 0.75], [0.85, 1]], closer: [[0.6, 1]], any: [[0, 0.2], [0.7, 1]] },
  offZone: 0.45,
  // Lanes and traffic (same idea as the look test).
  laneStart: 1.6, laneGap: 1.5, laneDrift: 0.45, bodyLength: 2.6, bodyWidth: 1.25,
};

// Race distances on offer, metres. 1 furlong ~ 201 m.
export const DISTANCES = [1200, 1400, 1600, 1800, 2000, 2400];
export const SURFACES = ['turf', 'dirt'];

// Race classes, easiest first. level = average stat of the computer field.
// need: what a horse must have to enter. purse: total prize money.
export const RACE_CLASSES = [
  { id: 'maiden',    name: 'Maiden',        level: 22, purse: 8000,   need: { maxWins: 0 } },
  { id: 'novice',    name: 'Novice',        level: 30, purse: 14000,  need: { maxWins: 2 } },
  { id: 'handicap',  name: 'Handicap',      level: 36, purse: 24000,  need: { minStarts: 1 }, handicap: true },
  { id: 'allowance', name: 'Allowance',     level: 42, purse: 36000,  need: { minWins: 1 } },
  { id: 'stakes',    name: 'Stakes',        level: 50, purse: 80000,  need: { minEarnings: 100000 } },
  { id: 'feature',   name: 'Feature',       level: 58, purse: 250000, need: { minEarnings: 300000 } },
];
// Prize share by finishing place (1st..5th).
export const PURSE_SPLIT = [0.55, 0.2, 0.12, 0.08, 0.05];
export const FIELD_SIZE = 8;
// One distance and surface per feature race, same order as FEATURE_RACES.
export const FEATURE_CARD = [
  { distance: 1600, surface: 'turf' }, { distance: 1600, surface: 'dirt' }, { distance: 2400, surface: 'turf' },
  { distance: 2000, surface: 'turf' }, { distance: 2400, surface: 'dirt' }, { distance: 1200, surface: 'dirt' },
  { distance: 2000, surface: 'dirt' }, { distance: 1800, surface: 'turf' },
];

// Care: what each day costs and restores.
export const CARE = {
  dailyRecovery: 25,     // fatigue that goes away by itself each new day
  raceFatigue: [16, 30], // fatigue from a race, shortest .. longest distance
  whipFatigue: 0.35,     // extra fatigue per whip
  tooTired: 85,          // at or above this the vet says no racing today
  minStartsToRetire: 8,  // a horse may retire by choice after this many starts
  raceCore: 1,           // core points a race teaches (to speed or stamina, at random)
  declineFrom: 30,       // after this many starts a horse slowly loses core stats
  declineChance: 0.5,    // chance per race after that of losing a point from one core stat
  stableSize: 4,         // horses in training at once
};

// Foods. Basic foods are always in the bin; prize foods are earned and counted.
// skills: points added to each race skill; fatigue: change; bond: change.
export const FOODS = [
  { id: 'hay',      name: 'Hay',            basic: true, skills: {},                       fatigue: -4,  bond: 1 },
  { id: 'carrot',   name: 'Carrots',        basic: true, skills: { break: 1 },             fatigue: 0,   bond: 3 },
  { id: 'oats',     name: 'Oats',           basic: true, skills: { rating: 1, fight: 1 },  fatigue: 0,   bond: 1 },
  { id: 'apple',    name: 'Apples',         basic: true, skills: { kick: 1 },              fatigue: 0,   bond: 2 },
  { id: 'mash',     name: 'Warm Mash',      skills: { },                                   fatigue: -18, bond: 3 },
  { id: 'clover',   name: 'Clover Bundle',  skills: { cornering: 2, rating: 1 },            fatigue: -4,  bond: 2 },
  { id: 'honeycake',name: 'Honey Cake',     skills: { kick: 2, fight: 2 },                 fatigue: 0,   bond: 5 },
  { id: 'rootmix',  name: 'Golden Root Mix', skills: { break: 3, rating: 3, cornering: 3, fight: 3, kick: 3 }, fatigue: -8, bond: 4 },
];

// Training. Each minigame works two race skills and one core stat.
// gains: skill points at grade A for an average-talent horse; core: core stat points at grade A.
export const TRAINING = [
  { id: 'gate',  name: 'Gate Drill',  blurb: 'Tap the instant the gate opens.',             skills: ['break', 'fight'],      core: 'grit', fatigue: 9 },
  { id: 'pace',  name: 'Pace Work',   blurb: 'Hold the horse inside the green band.',       skills: ['rating', 'kick'],      core: 'stamina', fatigue: 12 },
  { id: 'turns', name: 'Turn School', blurb: 'Steer along the rail through the bends.',     skills: ['cornering', 'rating'], core: 'agility', fatigue: 10 },
  { id: 'hill',  name: 'Hill Sprints',blurb: 'Tap on the beat to drive up the hill.',       skills: ['kick', 'fight'],       core: 'speed',   fatigue: 14 },
];
// Grade from a 0..1 score. mult scales skill gains; core = core points; prize = chance of a prize food.
export const GRADES = [
  { grade: 'S', min: 0.9,  mult: 1.4, core: 5, prize: 0.5 },
  { grade: 'A', min: 0.75, mult: 1.0, core: 4, prize: 0.25 },
  { grade: 'B', min: 0.55, mult: 0.7, core: 2, prize: 0.08 },
  { grade: 'C', min: 0.3,  mult: 0.4, core: 1, prize: 0 },
  { grade: 'D', min: 0,    mult: 0.15, core: -1, prize: 0 },
];
export const TRAIN = {
  firstSkillGain: 6,     // GUESS points to the first skill at grade A, average talent
  secondSkillGain: 3,
  skillCapBase: 40,      // a skill can be trained up to skillCapBase + talent * skillCapPerApt
  skillCapPerApt: 8,
  restFatigue: -40,      // a rest day
  growthBoost: 1.3,      // early horses train faster in their first half, late ones in their second
};

// Talking to the horse after a race. Each temperament likes some words more than others.
// Values are bond change; [after a good run, after a bad run]. A good run = top three.
export const TALK = {
  options: ['Praise', 'Pat', 'Push', 'Leave'],
  calm:    { Praise: [4, 2],  Pat: [3, 3],  Push: [-3, -2], Leave: [0, 1] },
  keen:    { Praise: [5, 1],  Pat: [2, 2],  Push: [-1, 3],  Leave: [-2, -1] },
  lazy:    { Praise: [2, -1], Pat: [3, 2],  Push: [1, 4],   Leave: [1, -2] },
  bold:    { Praise: [3, 0],  Pat: [1, 1],  Push: [2, 3],   Leave: [-1, 0] },
  nervous: { Praise: [3, 3],  Pat: [5, 5],  Push: [-5, -6], Leave: [0, -1] },
  showoff: { Praise: [6, 3],  Pat: [1, 0],  Push: [-2, 1],  Leave: [-4, -3] },
};
// What the horse does when it hears each word, by how much it liked it.
export const TALK_REACTIONS = {
  love: ['nuzzles your shoulder', 'prances in a little circle', 'whinnies and bobs its head'],
  like: ['flicks its ears forward', 'lets out a soft snort', 'leans into your hand'],
  meh:  ['looks at the hay net instead', 'swishes its tail', 'stares into the distance'],
  dislike: ['pins its ears back', 'stamps a hoof', 'turns its back on you'],
};

// ---------------------------------------------------------------------------
// Race night (play together): the TV hosts, phones ride. Used by js/party.js. All GUESS.
// ---------------------------------------------------------------------------
export const PARTY = {
  maxPlayers: 4,          // GUESS riders per race (the rest of the eight stalls are computer horses)
  codeLetters: 'ABCDEFGHJKLMNPQRSTUVWXYZ', // room code letters (no I or O, they read like 1 and 0)
  codeLength: 4,
  purse: 40000,           // GUESS prize money per race night race, split like any other race
  cpuLevelGap: -2,        // GUESS computer horses sit this far from the riders' average rating
  cpuJockey: [0.5, 0.85], // GUESS computer jockey skill range
  countdown: 4,           // seconds of "in the gate" on the TV before the off
  panelHz: 10,
  pingSeconds: 2,         // phones say "still here" this often
  quietSeconds: 7,        // a phone silent this long is treated as gone            // rider panel updates per second sent to each phone
  resultsSeconds: 20,     // GUESS how long the TV shows results before going back to the lobby
};
// Race night race names. Ours; order doesn't matter (not stored in codes).
export const PARTY_RACES = [
  'Porch Light Cup', 'Back Forty Derby', 'Kitchen Table Classic', 'Late Show Sprint', 'Couch Cushion Stakes',
  'Streetlight Mile', 'Last Call Handicap', 'Snack Run Trophy', 'Basement Oaks', 'Rematch Stakes',
];
