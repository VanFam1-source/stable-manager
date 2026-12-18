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
  horseScale: 0.0082,   // GUESS model units to metres (model is ~320 units long)
  strideLength: 6.4,    // GUESS metres per gallop cycle, sets leg speed vs ground speed
  clipStrides: 1,       // the model's gallop clip holds one stride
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
