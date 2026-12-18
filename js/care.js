// Caring for a horse between races: feeding, training, resting, talking, and what a race does
// to the record. Pure logic, no DOM. Every function changes the record it is given and returns
// a short report the screen can show. Call touch(horse) from horse.js before saving.

import { HORSE_RANGES as R, SKILLS, CORE_STATS, FOODS, TRAINING, GRADES, TRAIN, TALK, TALK_REACTIONS, CARE,
  FEATURE_RACES } from './data.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Round a fractional gain up or down at random so small gains still add up over time.
const roundRandom = (v, rng) => Math.floor(v) + (rng.next() < v - Math.floor(v) ? 1 : 0);

// Running style comes from training, the way the arcade's leg types did: where the break skill
// ranks among the four pace skills. Ours: 1st = front runner, 2nd = stalker, lower = closer,
// all within 3 points = any.
export function runningStyle(h) {
  const keys = ['break', 'rating', 'fight', 'kick'];
  const vals = keys.map((k) => h.skills[k]);
  if (Math.max(...vals) - Math.min(...vals) <= 3) return 'any';
  const rank = vals.filter((v) => v > h.skills.break).length; // 0 = highest
  return rank === 0 ? 'front' : rank === 1 ? 'stalker' : 'closer';
}
export const STYLE_HINT = {
  front: 'Front runner: whip early to grab the lead, hold through the middle, drive in the last stretch.',
  stalker: 'Stalker: a few whips out of the gate, sit just off the pace, move on the far turn.',
  closer: 'Closer: hold early and save breath, then whip from the far turn home.',
  any: 'All-rounder: whip out of the gate and in the stretch, hold in between.',
};

export const skillCap = (h, k) => Math.min(R.skill, TRAIN.skillCapBase + h.genes.aptitude[k] * TRAIN.skillCapPerApt);
export const favoriteFood = (h) => FOODS[h.id % FOODS.length].id;
export const gradeOf = (score) => GRADES.find((g) => score >= g.min) || GRADES[GRADES.length - 1];

function addSkill(h, k, n) {
  const before = h.skills[k];
  h.skills[k] = clamp(before + n, 0, Math.max(before, skillCap(h, k)));
  return h.skills[k] - before;
}
function addCore(h, k, n) {
  const before = h.stats[k];
  h.stats[k] = clamp(before + n, 0, Math.max(before, h.genes.potential[k]));
  return h.stats[k] - before;
}
const addFatigue = (h, n) => { h.condition.fatigue = clamp(Math.round(h.condition.fatigue + n), 0, R.fatigue); };
const addBond = (h, n) => { h.condition.bond = clamp(Math.round(h.condition.bond + n), 0, R.bond); };

// Early horses learn faster in the first half of the career, late ones in the second.
function growthMul(h) {
  const firstHalf = h.career.starts < R.careerStarts / 2;
  if (h.genes.growth === 'early') return firstHalf ? TRAIN.growthBoost : 1 / TRAIN.growthBoost;
  if (h.genes.growth === 'late') return firstHalf ? 1 / TRAIN.growthBoost : TRAIN.growthBoost;
  return 1;
}

// Feed one food. pantry: { foodId: count } for prize foods (basic foods are free).
export function feed(h, foodId, pantry = {}) {
  const f = FOODS.find((x) => x.id === foodId);
  if (!f) throw new Error(`no food ${foodId}`);
  if (!f.basic) {
    if (!(pantry[foodId] > 0)) throw new Error(`no ${f.name} left`);
    pantry[foodId]--;
  }
  const gains = {};
  for (const [k, n] of Object.entries(f.skills)) { const g = addSkill(h, k, n); if (g) gains[k] = g; }
  const fav = favoriteFood(h) === foodId;
  addFatigue(h, f.fatigue);
  addBond(h, f.bond + (fav ? 3 : 0));
  return { food: f.name, gains, favorite: fav, fatigue: h.condition.fatigue, bond: h.condition.bond };
}

// Apply a training session. score 0..1 from the minigame. Returns grade, gains and any prize food.
export function train(h, trainingId, score, rng) {
  const t = TRAINING.find((x) => x.id === trainingId);
  if (!t) throw new Error(`no training ${trainingId}`);
  const g = gradeOf(clamp(score, 0, 1));
  const tired = 1 - h.condition.fatigue / 200;
  const mul = g.mult * growthMul(h) * tired;
  const gains = {};
  t.skills.forEach((k, i) => {
    const base = i === 0 ? TRAIN.firstSkillGain : TRAIN.secondSkillGain;
    const n = roundRandom(base * mul * (0.5 + h.genes.aptitude[k] / 7), rng);
    const got = addSkill(h, k, n);
    if (got) gains[k] = got;
  });
  const core = addCore(h, t.core, g.core > 0 ? roundRandom(g.core * growthMul(h) * tired, rng) : g.core);
  if (core) gains[t.core] = core;
  addFatigue(h, t.fatigue);
  if (g.grade === 'S' || g.grade === 'A') addBond(h, 1);
  let prize = null;
  if (rng.next() < g.prize) { const pool = FOODS.filter((f) => !f.basic); prize = pool[Math.floor(rng.next() * pool.length)].id; }
  return { grade: g.grade, gains, prize, fatigue: h.condition.fatigue };
}

export function rest(h) {
  addFatigue(h, TRAIN.restFatigue);
  addBond(h, 2);
  return { fatigue: h.condition.fatigue, bond: h.condition.bond };
}

// Talk to the horse after a race. goodRun = finished in the top three.
export function talk(h, option, goodRun, rng) {
  const table = TALK[h.genes.temperament] || TALK.calm;
  const delta = (table[option] || [0, 0])[goodRun ? 0 : 1];
  addBond(h, delta);
  const kind = delta >= 4 ? 'love' : delta >= 1 ? 'like' : delta >= 0 ? 'meh' : 'dislike';
  const lines = TALK_REACTIONS[kind];
  return { delta, kind, reaction: `${h.name} ${lines[Math.floor(rng.next() * lines.length)]}.`, bond: h.condition.bond };
}

// Start of a new day for one horse.
export function newDay(h) { addFatigue(h, -CARE.dailyRecovery); }

export const canRace = (h) => !h.career.retired && h.career.starts < R.careerStarts && h.condition.fatigue < CARE.tooTired;
export const canRetire = (h) => !h.career.retired && h.career.starts >= CARE.minStartsToRetire;

// Write a finished race into the record. result: { place, field, prize, whips, distance, feature (index or -1) }
export function recordRace(h, result, rng) {
  const c = h.career;
  c.starts = Math.min(63, c.starts + 1);
  if (result.place === 1) c.wins++; else if (result.place === 2) c.seconds++; else if (result.place === 3) c.thirds++;
  c.earnings = Math.min(0xFFFFF * R.earningsUnit, c.earnings + Math.floor(result.prize / R.earningsUnit) * R.earningsUnit);
  c.form = [Math.min(15, result.place), ...c.form].slice(0, R.formLength);
  let title = null;
  if (result.place === 1 && result.feature >= 0) { c.titles |= 1 << result.feature; title = FEATURE_RACES[result.feature]; }
  const span = Math.min(1, Math.max(0, (result.distance - 1200) / 1200));
  addFatigue(h, CARE.raceFatigue[0] + (CARE.raceFatigue[1] - CARE.raceFatigue[0]) * span + result.whips * CARE.whipFatigue);
  if (result.place === 1) addBond(h, 2);
  // Racing is training too.
  const learned = rng.next() < 0.5 ? 'speed' : 'stamina';
  addCore(h, learned, CARE.raceCore);
  // Age: past its prime a horse slowly loses a step.
  let declined = null;
  if (c.starts > CARE.declineFrom && rng.next() < CARE.declineChance) {
    declined = CORE_STATS[Math.floor(rng.next() * CORE_STATS.length)];
    h.stats[declined] = Math.max(0, h.stats[declined] - 1);
  }
  const mustRetire = c.starts >= R.careerStarts;
  return { title, declined, mustRetire, fatigue: h.condition.fatigue };
}

export function retire(h) {
  h.career.retired = true;
  h.condition.fatigue = 0;
  return h;
}

// One number for "how good is this horse right now", for the race card and the stable list.
export function rating(h) {
  const core = CORE_STATS.reduce((a, k) => a + h.stats[k], 0) / CORE_STATS.length;
  const sk = SKILLS.reduce((a, k) => a + h.skills[k], 0) / SKILLS.length;
  return Math.round(core * 0.6 + sk * 0.4);
}
