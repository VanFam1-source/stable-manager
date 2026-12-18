// The race card: which races a horse may enter, the computer fields, and prize money.
// Pure logic, no DOM.

import { RACE_CLASSES, DISTANCES, SURFACES, PURSE_SPLIT, FIELD_SIZE, FEATURE_RACES, FEATURE_CARD,
  RACE, CORE_STATS, SKILLS, HORSE_RANGES as R } from './data.js';
import { makeFoal } from './horse.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function eligible(h, cls) {
  const n = cls.need || {}, c = h.career;
  if (n.maxWins !== undefined && c.wins > n.maxWins) return false;
  if (n.minWins !== undefined && c.wins < n.minWins) return false;
  if (n.minStarts !== undefined && c.starts < n.minStarts) return false;
  if (n.minEarnings !== undefined && c.earnings < n.minEarnings) return false;
  return true;
}

// Today's three races for a horse. day keeps the card steady for the day (same seed, same card).
export function raceCard(h, day, rng) {
  const ok = RACE_CLASSES.filter((c) => eligible(h, c));
  const picks = ok.slice(-3);
  return picks.map((cls) => {
    if (cls.id === 'feature') {
      const i = day % FEATURE_RACES.length;
      return { cls: cls.id, className: cls.name, name: FEATURE_RACES[i], feature: i, ...FEATURE_CARD[i], purse: cls.purse, level: cls.level, handicap: false };
    }
    const distance = DISTANCES[Math.floor(rng.next() * DISTANCES.length)];
    const surface = SURFACES[Math.floor(rng.next() * SURFACES.length)];
    return { cls: cls.id, className: cls.name, name: `${cls.name} ${Math.round(distance / 201.168)}f ${surface}`, feature: -1,
      distance, surface, purse: cls.purse, level: cls.level, handicap: !!cls.handicap };
  });
}

// A computer horse built around a class level.
export function cpuHorse(level, race, rng) {
  const h = makeFoal(rng);
  for (const k of CORE_STATS) {
    h.stats[k] = clamp(Math.round(level + rng.gauss() * 6), 5, R.core);
    h.genes.potential[k] = Math.max(h.genes.potential[k], h.stats[k]);
  }
  for (const k of SKILLS) h.skills[k] = clamp(Math.round(level + rng.gauss() * 9), 0, R.skill);
  h.genes.distance = clamp(Math.round(race.distance / 201.168 + rng.gauss() * 1.5), 5, 12);
  h.condition.fatigue = Math.floor(rng.next() * 30);
  h.condition.bond = 40 + Math.floor(rng.next() * 40);
  return h;
}

// Weight a horse carries in a handicap, as m/s given up.
export const handicapFor = (h) => Math.min(RACE.handicapMax, h.career.earnings / 100000 * RACE.handicapPer100k);

// Entries for the race sim: the player's horse in a random stall plus computer horses.
// guests: extra horse records (friends' codes) that the computer rides; optional.
export function makeField(player, race, rng, guests = []) {
  const others = guests.slice(0, FIELD_SIZE - 1).map((g) => ({ horse: g, rider: 'cpu', jockey: 0.8 }));
  while (others.length < FIELD_SIZE - 1) others.push({ horse: cpuHorse(race.level, race, rng), rider: 'cpu', jockey: 0.45 + rng.next() * 0.45 });
  const stall = Math.floor(rng.next() * FIELD_SIZE);
  const entries = others.slice();
  entries.splice(stall, 0, { horse: player, rider: 'player' });
  if (race.handicap) for (const e of entries) e.handicap = e.rider === 'player' ? handicapFor(e.horse) : rng.next() * RACE.handicapMax * 0.5;
  return { entries, stall };
}

export function prizeFor(race, place) {
  const share = PURSE_SPLIT[place - 1] || 0;
  return Math.round(race.purse * share / 100) * 100;
}
