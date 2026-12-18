// Headless checks for the solo loop rules: the stats-driven race, riding, training, care,
// a whole career, and the stable save. Usage: node tests/solo-test.js [races]
import { TRACK, TRAINING, CARE, HORSE_RANGES as R, FOODS } from '../js/data.js';
import { makeTrack } from '../js/track.js';
import { makeRng } from '../js/rng.js';
import { checkHorse } from '../js/horse.js';
import { encodeHorse, decodeHorse } from '../js/horse-code.js';
import { createStableRace, runStableRace } from '../js/stable-race.js';
import { cpuHorse, makeField, raceCard, prizeFor } from '../js/races.js';
import * as care from '../js/care.js';
import * as S from '../js/stable.js';

const N = Number(process.argv[2] || 150);
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL', m); };
const ok = (c, m) => { if (!c) fail(m); };

// Field of eight around one player horse at a level offset, ridden by `ride`.
function trial(offset, ride, dist = 1600, n = N) {
  let wins = 0, placeSum = 0, timeSum = 0;
  for (let s = 1; s <= n; s++) {
    const rng = makeRng(s * 977);
    const race = { distance: dist, surface: 'dirt', level: 40, purse: 10000 };
    const p = cpuHorse(40 + offset, race, rng); p.condition.fatigue = 0; p.condition.bond = 50;
    const { entries, stall } = makeField(p, race, rng);
    if (ride === 'cpu') { entries[stall].rider = 'cpu'; entries[stall].jockey = 0.7; }
    const track = makeTrack({ ...TRACK, raceLength: dist });
    const st = runStableRace(track, entries, race, s, typeof ride === 'function' ? (rc, t) => ride(rc, t, stall) : null);
    if (!st.done) { fail(`race ${s} did not finish`); continue; }
    const r = st.runners[stall];
    if (r.place === 1) wins++;
    placeSum += r.place; timeSum += st.runners.find((x) => x.place === 1).finishTime;
  }
  return { win: wins / n, place: placeSum / n, time: timeSum / n };
}
const spam = (rc, t, id) => { if (Math.round(t * 60) % 10 === 0) rc.whip(id); };

// 1. Determinism.
{
  const race = { distance: 1400, surface: 'turf', level: 40 };
  const rng1 = makeRng(5), rng2 = makeRng(5);
  const a = makeField(cpuHorse(40, race, rng1), race, rng1), b = makeField(cpuHorse(40, race, rng2), race, rng2);
  const t = makeTrack({ ...TRACK, raceLength: 1400 });
  const s1 = runStableRace(t, a.entries, race, 9), s2 = runStableRace(t, b.entries, race, 9);
  ok(JSON.stringify(s1.runners.map((r) => r.finishTime)) === JSON.stringify(s2.runners.map((r) => r.finishTime)), 'same seed gave a different race');
}

// 2. Stats and riding matter.
const even = trial(0, 'cpu'), better = trial(8, 'cpu'), worse = trial(-8, 'cpu'), idle = trial(0, null), mash = trial(0, spam);
console.log(`even ${(even.win * 100).toFixed(0)}% · +8 ${(better.win * 100).toFixed(0)}% · -8 ${(worse.win * 100).toFixed(0)}% · no riding ${(idle.win * 100).toFixed(0)}% · whip-mashing ${(mash.win * 100).toFixed(0)}% · winner 1600 m in ${even.time.toFixed(1)} s`);
ok(better.win > even.win + 0.2, 'a horse 8 points better should win a lot more');
ok(worse.win < even.win / 2, 'a horse 8 points worse should win much less');
ok(even.win > 0.08 && even.win < 0.45, `an even horse with a fair jockey should win sometimes, not always (${even.win})`);
ok(even.place < idle.place, 'riding well should beat not riding at all');
ok(mash.place > idle.place + 1, 'mashing the whip should be punished');
ok(even.time > 85 && even.time < 115, `1600 m should take about 90-110 s (${even.time})`);
for (const d of [1200, 2400]) { const r = trial(0, 'cpu', d, 40); ok(r.time > d / 18.5 && r.time < d / 14, `${d} m time ${r.time}`); }

// 3. Whip panel: meter wears down and recovers, hold saves breath.
{
  const race = { distance: 1400, surface: 'dirt' };
  const h = cpuHorse(40, race, makeRng(3));
  const t = makeTrack({ ...TRACK, raceLength: 1400 });
  const a = createStableRace(t, [{ horse: h, rider: 'player' }], race, 1), b = createStableRace(t, [{ horse: h, rider: 'player' }], race, 1);
  for (let i = 0; i < 300; i++) { a.step(); b.step(); }
  for (let i = 0; i < 5; i++) a.whip(0);
  ok(a.panel(0).meter < 0.3, 'five quick whips should drain the whip meter');
  b.hold(0, true);
  for (let i = 0; i < 600; i++) { a.step(); b.step(); }
  ok(b.panel(0).breath > a.panel(0).breath, 'holding should save breath');
  ok(a.panel(0).meter > 0.5, 'the whip meter should recover');
}

// 4. Training, feeding and care.
{
  const rng = makeRng(11);
  const h = S.foalChoices(S.newStable('T'))[0];
  const before = JSON.parse(JSON.stringify(h));
  const r = care.train(h, 'pace', 0.95, rng);
  ok(r.grade === 'S', 'score 0.95 should be grade S');
  ok(h.skills.rating > before.skills.rating, 'pace work should raise rating');
  ok(h.stats.stamina > before.stats.stamina, 'pace work should build stamina');
  ok(h.condition.fatigue > before.condition.fatigue, 'training should tire the horse');
  for (let i = 0; i < 200; i++) care.train(h, TRAINING[i % 4].id, 1, rng);
  for (const k of Object.keys(h.stats)) ok(h.stats[k] <= h.genes.potential[k], `${k} trained past its ceiling`);
  for (const k of Object.keys(h.skills)) ok(h.skills[k] <= Math.max(before.skills[k], care.skillCap(h, k)), `${k} trained past its cap`);
  const d = care.train(h, 'gate', 0.1, rng); ok(d.grade === 'D', 'score 0.1 should be grade D');
  h.condition.fatigue = 50; care.rest(h); ok(h.condition.fatigue === 10, 'rest should take 40 fatigue off');
  const pantry = {}; let threw = false; try { care.feed(h, 'honeycake', pantry); } catch { threw = true; }
  ok(threw, 'prize food you do not have should not feed');
  pantry.honeycake = 1; care.feed(h, 'honeycake', pantry); ok(pantry.honeycake === 0, 'feeding prize food should use it up');
  const calm = { ...h, genes: { ...h.genes, temperament: 'nervous' }, condition: { ...h.condition, bond: 50 } };
  ok(care.talk(calm, 'Push', false, rng).delta < 0 && care.talk(calm, 'Pat', false, rng).delta > 0, 'nervous horses dislike Push and like Pat');
  ok(['front', 'stalker', 'closer', 'any'].includes(care.runningStyle(h)), 'running style');
  ok(checkHorse(h).length === 0, 'trained horse must stay a valid record: ' + checkHorse(h)[0]);
}

// 5. A whole career through the stable: every record along the way stays valid and encodable.
{
  const st = S.newStable('Career'); st.seed = 42;
  const h = S.addHorse(st, S.foalChoices(st)[0], 'Long Haul');
  let days = 0, guard = 0, bestClass = 'maiden';
  while (!h.career.retired && guard++ < 200) {
    const rng = S.rngFor(st, 'test', h.id);
    care.feed(h, FOODS[days % 4].id, st.pantry);
    if (h.condition.fatigue > 45) care.rest(h);
    else { const r = care.train(h, TRAINING[days % 4].id, 0.8, rng); S.addPrize(st, r.prize); }
    if (care.canRace(h)) {
      const card = raceCard(h, st.day, rng);
      const race = card.filter((c) => c.level <= care.rating(h) + 2).pop() || card[0];
      const { entries, stall } = makeField(h, race, rng);
      entries[stall].rider = 'cpu'; entries[stall].jockey = 0.8;
      const res = runStableRace(makeTrack({ ...TRACK, raceLength: race.distance }), entries, race, st.day);
      const me = res.runners[stall];
      const rep = care.recordRace(h, { place: me.place, field: 8, prize: prizeFor(race, me.place), whips: me.whips, distance: race.distance, feature: race.feature }, rng);
      bestClass = race.cls;
      if (rep.mustRetire) S.retire(st, h.id);
    }
    const bad = checkHorse(h); if (bad.length) { fail(`day ${st.day}: ${bad[0]}`); break; }
    S.nextDay(st); days++;
  }
  ok(h.career.retired && h.career.starts === R.careerStarts, `career should end in retirement at ${R.careerStarts} starts`);
  ok(h.career.earnings > 0, 'a full career should earn something');
  const back = decodeHorse(encodeHorse(h));
  ok(back.career.starts === h.career.starts && back.name === h.name, 'retired horse code round trip');
  console.log(`career: ${days} days, ${h.career.wins}-${h.career.seconds}-${h.career.thirds} from ${h.career.starts}, $${h.career.earnings}, last class ${bestClass}`);

  // Save and load, import rules.
  const st2 = S.fromJSON(S.toJSON(st));
  ok(st2.horses.length === 1 && st2.horses[0].career.wins === h.career.wins, 'stable save round trip');
  const code = encodeHorse(h);
  const r1 = S.importCode(st2, code); ok(!r1.replaced, 'same horse, same save: nothing replaced');
  const st3 = S.newStable('Other'); S.importCode(st3, code); ok(st3.horses.length === 1, 'import into an empty stable');
  let threw = false; try { S.importCode(st3, code.slice(0, -2) + 'ZZ'); } catch { threw = true; } ok(threw, 'damaged code refused');
  const st4 = S.newStable('Full'); for (let i = 0; i < CARE.stableSize; i++) S.addHorse(st4, S.foalChoices(st4)[i % 3]);
  ok(!S.roomForFoal(st4), 'stable should fill up');
  const broken = JSON.parse(S.toJSON(st)); broken.horses.push({ name: 'Bad', stats: { speed: 999 } });
  ok(S.fromJSON(JSON.stringify(broken)).dropped.length === 1, 'a bad horse in a save is dropped, not fatal');
}

console.log(fails ? `${fails} FAILED` : 'PASS');
process.exit(fails ? 1 : 0);
