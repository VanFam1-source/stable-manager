// The horse record: what a horse remembers about itself, plus a random-foal generator.
// Pure logic: no DOM, no three.js. Runs in Node, on the phone and on the TV.
// Turning a record into a shareable code lives in js/horse-code.js.
//
// Shape of a record (every field is always present; blankHorse() shows the defaults):
//   id, name, stable, sex, born, generation, rev
//   sire {id, name}, dam {id, name}
//   look   {coat, face, legs, mane, gear, silks {pattern, main, accent}}
//   genes  {potential {speed..}, aptitude {break..}, surface, distance, style, temperament, growth}
//   stats  {speed, stamina, grit, agility}          current hidden core values
//   skills {break, rating, cornering, fight, kick}   visible race skills
//   condition {fatigue, bond}
//   career {starts, wins, seconds, thirds, earnings, titles, form[], retired, foals}
//   traits  bitmask into TRAITS
//
// Seams for later work (not built yet):
//   training: change stats/skills/condition, then call touch(horse) before saving.
//   breeding: read genes of sire and dam to make a foal; makeFoal(rng, {sire, dam}) already
//             records the parents, and genes are kept apart from trained values for this.
//   race sim: will read stats, skills, genes and condition. toRunner() gives the renderer its look.

import {
  HORSE_RANGES as R, FOAL, CORE_STATS, SKILLS, SEXES, STYLES, TEMPERAMENTS, GROWTH,
  COATS, FACE_MARKS, MANE_TONES, GEAR, SILK_PATTERNS, SILK_COLORS, TRAITS, FEATURE_RACES,
} from './data.js';

// Characters a name may use. Exactly 64, so each fits in 6 bits in a code.
export const NAME_CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'";

const EPOCH = Date.UTC(2026, 0, 1);
// Whole days since 2026-01-01. A record stores birthdays this way.
export function dayNumber(date = new Date()) {
  return Math.max(0, Math.floor((date.getTime() - EPOCH) / 86400000));
}

const perKey = (keys, v) => Object.fromEntries(keys.map((k) => [k, typeof v === 'function' ? v(k) : v]));

export function blankHorse() {
  return {
    id: 0, name: '', stable: '', sex: SEXES[0], born: 0, generation: 0, rev: 0,
    sire: { id: 0, name: '' }, dam: { id: 0, name: '' },
    look: { coat: COATS[0].id, face: FACE_MARKS[0], legs: 0, mane: MANE_TONES[0], gear: GEAR[0],
      silks: { pattern: SILK_PATTERNS[0], main: 0, accent: 4 } },
    genes: { potential: perKey(CORE_STATS, 50), aptitude: perKey(SKILLS, 3), surface: 0, distance: 7,
      style: STYLES[3], temperament: TEMPERAMENTS[0], growth: GROWTH[1] },
    stats: perKey(CORE_STATS, 20),
    skills: perKey(SKILLS, 0),
    condition: { fatigue: 0, bond: 0 },
    career: { starts: 0, wins: 0, seconds: 0, thirds: 0, earnings: 0, titles: 0,
      form: new Array(R.formLength).fill(0), retired: false, foals: 0 },
    traits: 0,
  };
}

// Fill anything missing from a (possibly older) record with defaults. Does not change values that exist.
export function withDefaults(h) {
  const fill = (base, src) => {
    if (src === undefined) return base;
    if (Array.isArray(base)) return Array.isArray(src) ? src.slice() : base;
    if (base && typeof base === 'object') {
      const out = {};
      for (const k of Object.keys(base)) out[k] = fill(base[k], src[k]);
      return out;
    }
    return src;
  };
  return fill(blankHorse(), h || {});
}

// Make a name safe for a code: drop accents, turn other symbols into spaces, trim to length.
export function cleanName(s, max = R.nameMax) {
  const plain = String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
  let out = '';
  for (const ch of plain) out += NAME_CHARS.includes(ch) ? ch : ' ';
  return out.replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

// List every problem with a record. An empty list means it can be saved as a code.
export function checkHorse(h) {
  const bad = [];
  const int = (v, lo, hi, what) => {
    if (!Number.isInteger(v) || v < lo || v > hi) bad.push(`${what} must be a whole number ${lo}..${hi} (got ${v})`);
  };
  const oneOf = (v, list, what) => { if (!list.includes(v)) bad.push(`${what} "${v}" is not one of ${list.join(', ')}`); };
  const name = (v, max, what) => {
    if (typeof v !== 'string' || v.length > max || [...v].some((c) => !NAME_CHARS.includes(c))) bad.push(`${what} "${v}" needs cleanName()`);
  };
  int(h.id, 0, 0xFFFFFFFF, 'id'); name(h.name, R.nameMax, 'name'); name(h.stable, R.stableMax, 'stable');
  oneOf(h.sex, SEXES, 'sex'); int(h.born, 0, 0xFFFF, 'born'); int(h.generation, 0, 63, 'generation'); int(h.rev, 0, 4095, 'rev');
  for (const p of ['sire', 'dam']) { int(h[p].id, 0, 0xFFFFFFFF, `${p}.id`); name(h[p].name, R.nameMax, `${p}.name`); }
  oneOf(h.look.coat, COATS.map((c) => c.id), 'coat'); oneOf(h.look.face, FACE_MARKS, 'face');
  int(h.look.legs, 0, 15, 'legs'); oneOf(h.look.mane, MANE_TONES, 'mane'); oneOf(h.look.gear, GEAR, 'gear');
  oneOf(h.look.silks.pattern, SILK_PATTERNS, 'silk pattern');
  int(h.look.silks.main, 0, SILK_COLORS.length - 1, 'silk main'); int(h.look.silks.accent, 0, SILK_COLORS.length - 1, 'silk accent');
  for (const k of CORE_STATS) { int(h.genes.potential[k], 0, R.core, `potential.${k}`); int(h.stats[k], 0, R.core, `stats.${k}`); }
  for (const k of SKILLS) { int(h.genes.aptitude[k], 0, R.aptitude, `aptitude.${k}`); int(h.skills[k], 0, R.skill, `skills.${k}`); }
  int(h.genes.surface, -3, 3, 'surface'); int(h.genes.distance, 5, 12, 'distance');
  oneOf(h.genes.style, STYLES, 'style'); oneOf(h.genes.temperament, TEMPERAMENTS, 'temperament'); oneOf(h.genes.growth, GROWTH, 'growth');
  int(h.condition.fatigue, 0, R.fatigue, 'fatigue'); int(h.condition.bond, 0, R.bond, 'bond');
  const c = h.career;
  int(c.starts, 0, 63, 'starts'); int(c.wins, 0, 63, 'wins'); int(c.seconds, 0, 63, 'seconds'); int(c.thirds, 0, 63, 'thirds');
  if (c.wins + c.seconds + c.thirds > c.starts) bad.push('more top-three finishes than starts');
  int(c.earnings, 0, 0xFFFFF * R.earningsUnit, 'earnings');
  int(c.titles, 0, (1 << FEATURE_RACES.length) - 1, 'titles');
  if (!Array.isArray(c.form) || c.form.length !== R.formLength) bad.push(`form must list ${R.formLength} finishes`);
  else c.form.forEach((p, i) => int(p, 0, 15, `form[${i}]`));
  if (typeof c.retired !== 'boolean') bad.push('retired must be true or false');
  int(c.foals, 0, 15, 'foals');
  int(h.traits, 0, (1 << TRAITS.length) - 1, 'traits');
  return bad;
}

// ---- small helpers the phone and TV will want ----

export const coatOf = (h) => COATS.find((c) => c.id === h.look.coat) || COATS[0];
export const bondShoes = (h) => Math.min(5, Math.floor(h.condition.bond / 20));       // 0..5 horseshoes
export const mustRetire = (h) => h.career.starts >= R.careerStarts;
export const traitNames = (h) => TRAITS.filter((_, i) => h.traits & (1 << i));
export const titleNames = (h) => FEATURE_RACES.filter((_, i) => h.career.titles & (1 << i));
// Call after any change you are about to save, so the newest code for a horse can be told apart.
export function touch(h) { h.rev = (h.rev + 1) % 4096; return h; }
// Of two records for the same horse, the one saved later. Handles the counter wrapping.
export function newerOf(a, b) { return ((b.rev - a.rev + 4096) % 4096) < 2048 && b.rev !== a.rev ? b : a; }

// Turn a record into the look the race renderer uses (same shape as HORSES in data.js).
export function toRunner(h) {
  const c = coatOf(h);
  const white = '#f2ece2';
  const mane = h.look.mane === 'flaxen' ? '#e8d6b0' : h.look.mane === 'dark' ? '#0d0806' : c.mane;
  const face = ['strip', 'blaze', 'bald'].includes(h.look.face) ? white : c.face;
  const main = SILK_COLORS[h.look.silks.main], accent = SILK_COLORS[h.look.silks.accent];
  // marks: the 3D coat shader's markings (face 0 none, 1 star, 2 stripe, 3 blaze; sock heights FL FR HL HR in metres).
  const faceMark = { none: 0, star: 1, snip: 1, strip: 2, blaze: 3, bald: 3 }[h.look.face] ?? 0;
  const socks = [0, 1, 2, 3].map((i) => (h.look.legs & (1 << i) ? 0.18 + ((h.id >>> (i * 3)) & 3) * 0.06 : 0));
  return { name: h.name, coat: c.coat, mane, face, silks: main, cap: accent, sleeve: accent, pattern: h.look.silks.pattern, marks: { face: faceMark, socks } };
}

// ---- random foal ----

const FIRST = ['Midnight', 'Copper', 'Prairie', 'Iron', 'Velvet', 'Lucky', 'Silver', 'Northern', 'Quiet',
  'Rapid', 'Harbor', 'Brass', 'Golden', 'Thunder', 'Little', 'Morning', 'Wild', 'Lake', 'Neon', 'Maple',
  'Rusty', 'Sunday', 'Paper', 'Hidden', 'Windy', 'Union', 'Cobalt', 'Second'];
const SECOND = ['Ledger', 'Kettle', 'Signal', 'Comet', 'Rumor', 'Pilot', 'Anthem', 'Shift', 'Ember', 'Drive',
  'Avenue', 'Promise', 'Lantern', 'Ticket', 'Echo', 'Arrow', 'Ballad', 'Parade', 'Bridge', 'Station',
  'Jackpot', 'Whistle', 'Sparrow', 'Engine', 'Banner', 'Forecast', 'Mile', 'Chance'];

export function randomName(rng, max = R.nameMax) {
  const pick = (a) => a[Math.floor(rng.next() * a.length)];
  for (;;) { const n = `${pick(FIRST)} ${pick(SECOND)}`; if (n.length <= max) return n; }
}

// Make a brand-new foal. rng is from makeRng(seed). opts may set name, stable, sex, born,
// and sire/dam records (their ids and names are copied; breeding rules for genes come later).
export function makeFoal(rng, opts = {}) {
  const int = (lo, hi) => lo + Math.floor(rng.next() * (hi - lo + 1));
  const pick = (a) => a[Math.floor(rng.next() * a.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const h = blankHorse();
  h.id = Math.floor(rng.next() * 0x100000000) >>> 0 || 1;
  h.name = cleanName(opts.name || randomName(rng));
  h.stable = cleanName(opts.stable || '', R.stableMax);
  h.sex = opts.sex || (rng.next() < 0.5 ? 'colt' : 'filly');
  h.born = opts.born ?? 0;
  const parent = (p) => p ? { id: p.id >>> 0, name: cleanName(p.name) } : { id: Math.floor(rng.next() * 0x100000000) >>> 0, name: randomName(rng) };
  h.sire = parent(opts.sire);
  h.dam = parent(opts.dam);
  h.generation = opts.sire || opts.dam
    ? Math.min(63, 1 + Math.max(opts.sire?.generation ?? 0, opts.dam?.generation ?? 0)) : 0;

  h.look.coat = pick(COATS).id;
  h.look.face = rng.next() < 0.45 ? FACE_MARKS[0] : pick(FACE_MARKS.slice(1));
  h.look.legs = rng.next() < 0.5 ? 0 : int(1, 15);
  h.look.mane = rng.next() < 0.7 ? 'coat' : pick(MANE_TONES.slice(1));
  h.look.gear = rng.next() < 0.75 ? 'none' : pick(GEAR.slice(1));
  const main = int(0, SILK_COLORS.length - 1);
  let accent = int(0, SILK_COLORS.length - 2); if (accent >= main) accent++;
  h.look.silks = { pattern: pick(SILK_PATTERNS), main, accent };

  for (const k of CORE_STATS) {
    const pot = clamp(Math.round(FOAL.potentialMean + FOAL.potentialSpread * rng.gauss()), 20, R.core);
    h.genes.potential[k] = pot;
    h.stats[k] = Math.round(pot * (FOAL.startFrac[0] + (FOAL.startFrac[1] - FOAL.startFrac[0]) * rng.next()));
  }
  for (const k of SKILLS) {
    const apt = int(1, R.aptitude - 1);
    h.genes.aptitude[k] = apt;
    h.skills[k] = clamp(int(FOAL.skillStart[0], FOAL.skillStart[1]) + apt, 0, R.skill);
  }
  h.genes.surface = int(-3, 3);
  h.genes.distance = int(5, 12);
  h.genes.style = pick(STYLES);
  h.genes.temperament = pick(TEMPERAMENTS);
  h.genes.growth = pick(GROWTH);
  h.condition.bond = FOAL.bondStart;
  return h;
}
