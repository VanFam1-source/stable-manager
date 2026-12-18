// Runs many look-test races headless and checks they behave like races.
// Usage: node tests/race-headless.js [races]
import { makeTrack } from '../js/track.js';
import { HORSES, SIM } from '../js/data.js';
import { runRace } from '../js/race-sim.js';

const n = Number(process.argv[2] || 300);
const track = makeTrack();
const wins = new Array(HORSES.length).fill(0);
let fails = 0, timeSum = 0, marginSum = 0, overlapWorst = 0, widest = 0, changes = 0;
const fail = (m) => { fails++; if (fails < 10) console.log('FAIL', m); };

// Track geometry sanity: path is continuous.
for (let s = 0; s < track.lap; s += 0.5) {
  const a = track.at(s), b = track.at(s + 0.5);
  const step = Math.hypot(b.x - a.x, b.z - a.z);
  if (Math.abs(step - 0.5) > 0.01) { fail(`track jump at s=${s} step=${step}`); break; }
}

for (let seed = 1; seed <= n; seed++) {
  const st = runRace(track, HORSES, seed);
  if (!st.done) { fail(`seed ${seed} did not finish`); continue; }
  const byPlace = st.runners.slice().sort((a, b) => a.place - b.place);
  wins[byPlace[0].id]++;
  timeSum += byPlace[0].finishTime;
  marginSum += byPlace[7].finishTime - byPlace[0].finishTime;
  for (const r of st.runners) widest = Math.max(widest, r.d);
  // lead changes and overlap check by replaying
}

// One replayed race to measure overlap and lead changes.
import { createRace } from '../js/race-sim.js';
for (let seed = 1; seed <= 30; seed++) {
  const race = createRace(track, HORSES, seed);
  let leader = -1;
  while (!race.state.done) {
    const st = race.step();
    const L = st.order[0].id; if (L !== leader && st.t > 5 && !st.order[0].finished) { if (leader >= 0) changes++; leader = L; }
    if (st.t > 4) for (const a of st.runners) for (const b of st.runners) {
      if (a.id >= b.id || a.finished || b.finished) continue;
      if (Math.abs(a.prog - b.prog) < SIM.bodyLength * 0.7 && Math.abs(a.d - b.d) < SIM.bodyWidth * 0.6) overlapWorst++;
    }
  }
}

const avgT = timeSum / n, avgM = marginSum / n;
console.log(`races ${n}  winner time ${avgT.toFixed(1)}s  first-to-last ${avgM.toFixed(1)}s  widest ${widest.toFixed(1)}m  lead changes/race ${(changes / 30).toFixed(1)}  overlap frames ${overlapWorst}`);
console.log('wins', HORSES.map((h, i) => `${h.name}:${wins[i]}`).join('  '));
if (avgT < 70 || avgT > 110) fail(`winner time ${avgT}`);
if (avgM < 1 || avgM > 12) fail(`spread ${avgM}`);
if (widest > track.width) fail('ran off the track');
if (Math.max(...wins) > n * 0.45) fail('one horse wins too often');
if (overlapWorst > 30 * 60 * 2) fail(`horses overlap too much: ${overlapWorst}`);
console.log(fails ? `${fails} FAILED` : 'PASS');
process.exit(fails ? 1 : 0);
