// The player's stable on this device: horses in training, retired horses, prize foods, and
// what each horse has done today. Pure logic, no DOM: the phone page stores toJSON() in
// localStorage and gives it back to fromJSON(). Horse codes are the export and the backup.

import { CARE, FOODS } from './data.js';
import { makeFoal, checkHorse, withDefaults, cleanName, touch, newerOf, dayNumber } from './horse.js';
import { encodeHorse, decodeHorse } from './horse-code.js';
import { newDay, retire as retireHorse } from './care.js';
import { makeRng } from './rng.js';

export const SAVE_VERSION = 1;

export function newStable(owner = '') {
  return { v: SAVE_VERSION, owner: cleanName(owner, 12), day: 1, pantry: {}, horses: [], today: {}, seed: (Date.now() % 1e9) >>> 0 };
}

export const active = (st) => st.horses.filter((h) => !h.career.retired);
export const retired = (st) => st.horses.filter((h) => h.career.retired);
export const byId = (st, id) => st.horses.find((h) => h.id === id);
export const roomForFoal = (st) => active(st).length < CARE.stableSize;
// What this horse has done today: { fed, trained, raced, talked, lastRace }.
export const todayOf = (st, id) => (st.today[id] ??= { fed: false, trained: false, raced: false, talked: true, lastRace: null });

// A steady random stream for one purpose on one day, so reloading the page doesn't reroll.
export function rngFor(st, what, id = 0) {
  let h = (st.seed ^ Math.imul(st.day, 0x9E3779B1) ^ Math.imul(id >>> 0, 0x85EBCA6B)) >>> 0;
  for (const ch of what) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return makeRng(h);
}

// Three foals to choose from. They change each day.
export function foalChoices(st, n = 3) {
  const rng = rngFor(st, `foals-${st.horses.length}`);
  return Array.from({ length: n }, () => makeFoal(rng, { stable: st.owner, born: dayNumber() }));
}

export function addHorse(st, h, name) {
  if (!roomForFoal(st)) throw new Error('the stable is full');
  if (name !== undefined) h.name = cleanName(name) || h.name;
  h.stable = st.owner;
  st.horses.push(touch(h));
  todayOf(st, h.id);
  return h;
}

export function nextDay(st) {
  st.day++;
  st.today = {};
  for (const h of active(st)) { newDay(h); touch(h); }
}

export function retire(st, id) { const h = byId(st, id); retireHorse(h); touch(h); return h; }

export function addPrize(st, foodId) { if (foodId) st.pantry[foodId] = (st.pantry[foodId] || 0) + 1; }
export const pantryList = (st) => FOODS.map((f) => ({ ...f, count: f.basic ? Infinity : (st.pantry[f.id] || 0) })).filter((f) => f.count > 0);

// Bring a horse in from a code (a backup, or a horse moved from another phone).
// Returns { horse, replaced } or throws HorseCodeError.
export function importCode(st, text) {
  const h = decodeHorse(text);
  const old = byId(st, h.id);
  if (old) {
    const keep = newerOf(old, h);
    if (keep === old) return { horse: old, replaced: false, older: true };
    st.horses[st.horses.indexOf(old)] = h;
    return { horse: h, replaced: true };
  }
  if (!h.career.retired && !roomForFoal(st)) throw new Error('the stable is full: retire a horse first');
  st.horses.push(h);
  return { horse: h, replaced: false };
}

export const codeOf = (h) => encodeHorse(h);

export function toJSON(st) { return JSON.stringify(st); }

// Read a saved stable. Bad horses are dropped (and listed) rather than losing the whole stable.
export function fromJSON(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.v !== SAVE_VERSION || !Array.isArray(raw.horses)) throw new Error('not a stable save');
  const st = { ...newStable(raw.owner), ...raw, horses: [], dropped: [] };
  for (const h0 of raw.horses) {
    const h = withDefaults(h0);
    const bad = checkHorse(h);
    if (bad.length) st.dropped.push(`${h.name || '?'}: ${bad[0]}`); else st.horses.push(h);
  }
  return st;
}
