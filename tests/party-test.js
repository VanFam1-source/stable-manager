// Race night room rules, headless: joining with codes, refusals, the field, results, and a whole
// race with two scripted riders. Usage: node tests/party-test.js [races]
import { createParty, roomCode, cleanRoomCode } from '../js/party.js';
import { makeFoal } from '../js/horse.js';
import { encodeHorse } from '../js/horse-code.js';
import { makeTrack } from '../js/track.js';
import { createStableRace } from '../js/stable-race.js';
import { makeRng } from '../js/rng.js';
import { TRACK, PARTY, FIELD_SIZE } from '../js/data.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log(`FAIL ${msg}`); } };
const rng = makeRng(7);
const foal = (name) => { const h = makeFoal(rng); h.name = name; return h; };

// Room codes
const codes = new Set(Array.from({ length: 200 }, () => roomCode(rng)));
ok([...codes].every((c) => /^[A-HJ-NP-Z]{4}$/.test(c)), 'room codes are 4 letters without I or O');
ok(cleanRoomCode(' ab-cd ') === 'ABCD' && cleanRoomCode('xyzwq') === 'XYZW', 'room code typing is forgiving');

// Joining
const p = createParty(11);
const a = foal('Porch Light'), b = foal('Back Forty'), c = foal('Late Show');
ok(p.join('pa', 'Brandon', encodeHorse(a)).ok, 'first rider joins');
ok(p.join('pb', 'Sam', encodeHorse(b)).ok, 'second rider joins');
ok(!p.join('pc', 'Jo', 'NOT-A-CODE').ok, 'a bad code is refused');
ok(!p.join('pc', 'Jo', encodeHorse(a)).ok, 'the same horse twice is refused');
const tired = foal('Sleepy'); tired.condition.fatigue = 95;
ok(!p.join('pc', 'Jo', encodeHorse(tired)).ok, 'a horse too tired to race is refused');
const old = foal('Old Timer'); old.career.retired = true;
ok(!p.join('pc', 'Jo', encodeHorse(old)).ok, 'a retired horse is refused');
ok(p.join('pa', 'Brandon', encodeHorse(c)).ok && p.players.length === 2 && p.players[0].horse.name === 'Late Show', 'rejoining swaps the horse, keeps the seat');
for (let i = 0; i < PARTY.maxPlayers; i++) p.join(`x${i}`, `X${i}`, encodeHorse(foal(`Extra ${i}`)));
ok(p.players.length === PARTY.maxPlayers, `room holds at most ${PARTY.maxPlayers}`);
for (let i = 0; i < PARTY.maxPlayers; i++) p.leave(`x${i}`);
ok(p.players.length === 2, 'leaving frees seats');

// Ready
ok(!p.allReady(), 'nobody ready yet');
p.setReady('pa', true); ok(!p.allReady(), 'one of two ready');
p.setReady('pb', true); ok(p.allReady(), 'all ready');
p.setConnected('pb', false); ok(p.allReady(), 'a dropped rider does not block the start');
p.setConnected('pb', true); ok(!p.allReady(), 'a returning rider has to ready again');
p.setReady('pb', true);

// Field and results, then many races with scripted riding.
const n = Number(process.argv[2]) || 40;
let riderWins = 0, riderPlaces = 0, starts = 0;
for (let k = 0; k < n; k++) {
  const f = p.buildField();
  ok(f.entries.length === FIELD_SIZE, 'eight runners');
  ok(f.entries.filter((e) => e.rider === 'player').length === 2, 'two riders in the field');
  ok(new Set(Object.values(f.seats)).size === 2, 'riders in different stalls');
  const track = makeTrack({ ...TRACK, raceLength: f.race.distance });
  const rc = createStableRace(track, f.entries, f.race, f.seed);
  const seats = Object.values(f.seats);
  // Rider A rides sensibly, rider B mashes the whip.
  let clock = 0;
  while (!rc.state.done && rc.state.t < 400) {
    clock += rc.state.t > 0 ? 1 : 0;
    const ra = rc.state.runners[seats[0]], frac = ra.prog / f.race.distance;
    const pa = rc.panel(seats[0]);
    rc.hold(seats[0], frac > 0.15 && frac < 0.7 && pa.breath < 0.9);
    if (clock % 50 === 0 && pa.inZone && pa.meter > 0.5) rc.whip(seats[0]);
    if (clock % 8 === 0) rc.whip(seats[1]);
    rc.step();
  }
  ok(rc.state.done, 'race finishes');
  const res = p.results(f, rc.state);
  ok(Object.keys(res.byPlayer).length === 2, 'a result for each rider');
  for (const r of Object.values(res.byPlayer)) {
    ok(r.place >= 1 && r.place <= 8 && r.table.length === 8 && r.distance === f.race.distance, 'result has place, table, distance');
    ok(r.prize === 0 || r.place <= 5, 'prize only for the top five');
    starts++; if (r.place === 1) riderWins++; if (r.place <= 3) riderPlaces++;
  }
  const mash = res.byPlayer[Object.keys(f.seats)[1]];
  ok(mash.whips > 30, 'mashing rider whipped a lot');
  p.pickRace(); p.setReady('pa', true); p.setReady('pb', true);
}
console.log(`riders: ${riderWins}/${starts} wins, ${riderPlaces}/${starts} top three (fresh foals against a field near their level)`);
console.log(fails ? `${fails} FAILED` : 'PASS');
process.exit(fails ? 1 : 0);
