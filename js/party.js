// Race night: friends bring horses on their phones, the TV runs the race. This is the room's
// rules only: who is in, which stall, what race, who won what. Pure logic, no DOM, no network,
// runs headless in Node. The TV page (js/tv-main.js) owns the network and the 3D view.
//
// Flow: players join with a horse code -> everyone taps ready (or the TV starts) -> the TV builds
// the field (riders in random stalls, computer horses in the rest) -> the race runs on
// js/stable-race.js with each phone sending whip and hold -> results go back to each phone, which
// writes them into its own copy of the horse. The TV never keeps anyone's horse.

import { PARTY, PARTY_RACES, DISTANCES, SURFACES, FIELD_SIZE } from './data.js';
import { decodeHorse } from './horse-code.js';
import { canRace, rating } from './care.js';
import { cpuHorse, prizeFor } from './races.js';
import { makeRng } from './rng.js';

export function roomCode(rng, cfg = PARTY) {
  let s = '';
  for (let i = 0; i < cfg.codeLength; i++) s += cfg.codeLetters[Math.floor(rng.next() * cfg.codeLetters.length)];
  return s;
}
export const cleanRoomCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').replace(/[IO]/g, '').slice(0, PARTY.codeLength);

export function createParty(seed = Date.now() % 1e9, cfg = PARTY) {
  const rng = makeRng(seed);
  const players = [];        // { pid, owner, horse, ready, connected }
  let race = null, raceNo = 0;

  function pickRace() {
    raceNo++;
    const distance = DISTANCES[Math.floor(rng.next() * DISTANCES.length)];
    const surface = SURFACES[Math.floor(rng.next() * SURFACES.length)];
    const name = PARTY_RACES[Math.floor(rng.next() * PARTY_RACES.length)];
    race = { cls: 'party', className: 'Race Night', name, distance, surface, purse: cfg.purse, feature: -1, handicap: false, level: 40, no: raceNo };
    for (const p of players) p.ready = false;
    return race;
  }
  pickRace();

  // A phone asks to join. Returns { ok: true, player } or { ok: false, error }.
  function join(pid, owner, code) {
    let horse;
    try { horse = decodeHorse(code); } catch (e) { return { ok: false, error: `That horse code didn't read: ${e.message}` }; }
    if (!canRace(horse)) return { ok: false, error: horse.career.retired ? `${horse.name} is retired.` : `${horse.name} is too tired to race. Rest a day first.` };
    const old = players.find((p) => p.pid === pid);
    const clash = players.find((p) => p.pid !== pid && p.horse.id === horse.id);
    if (clash) return { ok: false, error: `${horse.name} is already in the race.` };
    if (old) { old.horse = horse; old.owner = owner || old.owner; old.connected = true; old.ready = false; return { ok: true, player: old }; }
    if (players.length >= cfg.maxPlayers) return { ok: false, error: `The race is full (${cfg.maxPlayers} riders).` };
    const player = { pid, owner: String(owner || 'Rider').slice(0, 12), horse, ready: false, connected: true, seat: players.length };
    players.push(player);
    return { ok: true, player };
  }
  function leave(pid) { const i = players.findIndex((p) => p.pid === pid); if (i >= 0) players.splice(i, 1); players.forEach((p, k) => { p.seat = k; }); }
  function setConnected(pid, on) { const p = players.find((x) => x.pid === pid); if (p) { p.connected = on; if (!on) p.ready = false; } }
  function setReady(pid, on) { const p = players.find((x) => x.pid === pid); if (p) p.ready = !!on; }
  const allReady = () => players.length > 0 && players.every((p) => p.ready || !p.connected) && players.some((p) => p.connected);

  // The field for the current race. Riders draw random stalls; computer horses fill the rest at
  // about the riders' level, so the race is between friends but the field isn't a walkover.
  function buildField() {
    const riders = players.filter((p) => p.connected);
    const avg = riders.length ? riders.reduce((a, p) => a + rating(p.horse), 0) / riders.length : 40;
    race.level = Math.round(avg + cfg.cpuLevelGap);
    const stalls = Array.from({ length: FIELD_SIZE }, (_, i) => i);
    for (let i = stalls.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [stalls[i], stalls[j]] = [stalls[j], stalls[i]]; }
    const entries = new Array(FIELD_SIZE);
    const seats = {};
    riders.forEach((p, k) => { entries[stalls[k]] = { horse: p.horse, rider: 'player', pid: p.pid }; seats[p.pid] = stalls[k]; });
    for (let i = 0; i < FIELD_SIZE; i++) {
      if (!entries[i]) entries[i] = { horse: cpuHorse(race.level, race, rng), rider: 'cpu', jockey: cfg.cpuJockey[0] + rng.next() * (cfg.cpuJockey[1] - cfg.cpuJockey[0]) };
    }
    return { entries, seats, seed: Math.floor(rng.next() * 1e9), race: { ...race } };
  }

  // What each rider gets back after the race. state: the finished stable-race state.
  function results(field, state) {
    const win = state.runners.find((r) => r.place === 1);
    const table = state.runners.slice().sort((a, b) => a.place - b.place)
      .map((r) => ({ stall: r.id, name: r.name, place: r.place, gap: r.place === 1 ? 0 : +(r.finishTime - win.finishTime).toFixed(2), rider: r.rider }));
    const out = {};
    for (const [pid, stall] of Object.entries(field.seats)) {
      const r = state.runners[stall];
      out[pid] = { place: r.place, field: state.runners.length, prize: prizeFor(field.race, r.place), whips: r.whips,
        distance: field.race.distance, feature: -1, time: +r.finishTime.toFixed(2), horseId: field.entries[stall].horse.id, stall, table };
    }
    return { winner: win.id, table, byPlayer: out };
  }

  // What the lobby shows (TV and phones). No horse records, only what a lobby needs.
  function lobby() {
    return { race: { ...race }, players: players.map((p) => ({ pid: p.pid, owner: p.owner, name: p.horse.name, ready: p.ready, connected: p.connected, seat: p.seat, rating: rating(p.horse) })) };
  }

  return { players, get race() { return race; }, pickRace, join, leave, setConnected, setReady, allReady, buildField, results, lobby };
}
