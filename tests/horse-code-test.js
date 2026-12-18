// Horse record and horse code tests. Usage: node tests/horse-code-test.js [foals]
import { makeRng } from '../js/rng.js';
import { makeFoal, blankHorse, checkHorse, cleanName, withDefaults, toRunner, touch, newerOf, bondShoes } from '../js/horse.js';
import { encodeHorse, decodeHorse, HorseCodeError, CODE_VERSION, _rawCode } from '../js/horse-code.js';
import { HORSE_RANGES as R } from '../js/data.js';

const n = Number(process.argv[2] || 2000);
let fails = 0, passes = 0;
const fail = (m) => { fails++; if (fails < 15) console.log('FAIL', m); };
const ok = (cond, m) => (cond ? passes++ : fail(m));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kindOf = (fn) => { try { fn(); return 'none'; } catch (e) { return e instanceof HorseCodeError ? e.kind : `crash: ${e.message}`; } };

// A well-raced veteran to exercise big values.
function veteran(rng) {
  const h = makeFoal(rng, { name: "Kenny's Comet", stable: 'Brandon', sex: 'gelding', born: 4321 });
  Object.assign(h.career, { starts: 38, wins: 12, seconds: 9, thirds: 6, earnings: 1234500, titles: 0b10100101,
    form: [1, 3, 12, 2, 1], retired: true, foals: 4 });
  for (const k in h.stats) h.stats[k] = h.genes.potential[k];
  for (const k in h.skills) h.skills[k] = 100;
  Object.assign(h.condition, { fatigue: 100, bond: 100 });
  h.traits = 0b1010000011; h.rev = 4095; h.generation = 63;
  return h;
}

// 1. Round trip: many random foals plus edge cases come back identical.
let longest = 0, total = 0;
const rng = makeRng(20261218);
const samples = [blankHorse(), veteran(rng)];
for (let i = 0; i < n; i++) samples.push(makeFoal(rng, { born: i % 2000 }));
for (const h of samples) {
  ok(checkHorse(h).length === 0, `generated horse invalid: ${checkHorse(h)}`);
  const code = encodeHorse(h);
  longest = Math.max(longest, code.length); total += code.length;
  ok(/^[0-9A-HJKMNP-TV-Z]{1,5}(-[0-9A-HJKMNP-TV-Z]{1,5})*$/.test(code), `bad characters in ${code}`);
  let back; try { back = decodeHorse(code); } catch (e) { fail(`decode threw ${e.message}`); continue; }
  ok(same(back, h), `round trip changed ${h.name}`);
  ok(decodeHorse(code.toLowerCase().replace(/-/g, ' ')).id === h.id, 'lower case with spaces should read');
}
// Forgiving reading: O for 0, I/L for 1.
{
  const code = encodeHorse(samples[1]);
  const fuzzy = code.replace(/0/g, 'O').replace(/1/g, 'l');
  ok(decodeHorse(fuzzy).id === samples[1].id, 'O/l look-alikes should read');
}

// 2. Corrupted codes are rejected: every single-character change, swaps, cuts and junk.
{
  const codes = samples.slice(0, 40).map((h) => encodeHorse(h));
  const alpha = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let tried = 0, accepted = 0;
  for (const code of codes) {
    const flat = code.replace(/-/g, '');
    for (let i = 0; i < flat.length; i++) {
      for (const c of [alpha[(alpha.indexOf(flat[i]) + 1) % 32], alpha[(alpha.indexOf(flat[i]) + 17) % 32]]) {
        const bad = flat.slice(0, i) + c + flat.slice(i + 1);
        tried++; const k = kindOf(() => decodeHorse(bad));
        if (k === 'none') accepted++; else if (k.startsWith('crash')) fail(`crash on corrupted code: ${k}`);
      }
      if (i + 1 < flat.length && flat[i] !== flat[i + 1]) {
        const sw = flat.slice(0, i) + flat[i + 1] + flat[i] + flat.slice(i + 2);
        tried++; if (kindOf(() => decodeHorse(sw)) === 'none') accepted++;
      }
    }
    for (const cut of [1, 2, 5, Math.floor(flat.length / 2)]) {
      tried++; if (kindOf(() => decodeHorse(flat.slice(0, -cut))) === 'none') accepted++;
    }
    tried++; if (kindOf(() => decodeHorse(flat + 'Q7')) === 'none') accepted++;
  }
  ok(accepted === 0, `${accepted} of ${tried} corrupted codes were accepted`);
  console.log(`corruption: ${tried} damaged codes tried, ${accepted} accepted`);
  for (const junk of ['', 'hello world', 'UUUU', '!!!', '0000000000000000', 'ABCDE-FGHJK-MNPQR']) {
    const k = kindOf(() => decodeHorse(junk));
    ok(k === 'format' || k === 'check', `junk "${junk}" gave ${k}`);
  }
}

// 3. Editing a stat and re-encoding with a hand-made check is the only way in (casual edits fail).
{
  const code = encodeHorse(samples[2]);
  ok(kindOf(() => decodeHorse(code.replace(/.$/, (c) => (c === '0' ? '1' : '0')))) === 'check', 'last-char edit should fail the check');
}

// 4. Version handling.
{
  ok(CODE_VERSION === 1, 'current format is 1');
  ok(kindOf(() => decodeHorse(_rawCode(CODE_VERSION + 1, new Uint8Array(40)))) === 'newer', 'newer format should say newer');
  ok(kindOf(() => decodeHorse(_rawCode(0, new Uint8Array(40)))) === 'version', 'format 0 should be unknown');
  ok(kindOf(() => encodeHorse(samples[0], 9)) === 'version', 'encoding an unknown format should fail');
  // Defaults fill fields a future older record lacks.
  const partial = JSON.parse(JSON.stringify(samples[3])); delete partial.traits; delete partial.genes.growth; delete partial.career.form;
  const filled = withDefaults(partial);
  ok(checkHorse(filled).length === 0 && filled.traits === 0 && filled.genes.growth === 'steady' && filled.career.form.length === R.formLength, 'withDefaults should fill gaps');
}

// 5. Invalid records refuse to encode with a readable reason.
{
  const bad = makeFoal(makeRng(5)); bad.stats.speed = 140; bad.name = 'Bad-Name!';
  const k = kindOf(() => encodeHorse(bad));
  ok(k === 'invalid', `invalid record should not encode (${k})`);
  const odd = makeFoal(makeRng(6)); odd.career.wins = 5; odd.career.starts = 2;
  ok(kindOf(() => encodeHorse(odd)) === 'invalid', 'more wins than starts should not encode');
  ok(cleanName('Éclair-du-Nord!!') === 'Eclair du Nord', `cleanName gave "${cleanName('Éclair-du-Nord!!')}"`);
  ok(cleanName('A very very long horse name indeed').length <= R.nameMax, 'cleanName trims length');
}

// 6. Foal generator: deterministic, varied, sensible.
{
  ok(same(makeFoal(makeRng(42)), makeFoal(makeRng(42))), 'same seed should make the same foal');
  const foals = samples.slice(2);
  const ids = new Set(foals.map((h) => h.id));
  ok(ids.size === foals.length, 'foal ids should not collide in this batch');
  const names = new Set(foals.map((h) => h.name));
  ok(names.size > 300, `only ${names.size} distinct names`);
  const coats = new Set(foals.map((h) => h.look.coat));
  ok(coats.size >= 10, 'coats should vary');
  let potSum = 0, potN = 0, over = 0;
  for (const h of foals) for (const k in h.stats) {
    potSum += h.genes.potential[k]; potN++;
    if (h.stats[k] > h.genes.potential[k]) over++;
  }
  ok(over === 0, 'a foal should start below its potential');
  const mean = potSum / potN;
  ok(mean > 55 && mean < 70, `average potential ${mean.toFixed(1)}`);
  const parentFoal = makeFoal(makeRng(7), { sire: samples[1], dam: samples[2] });
  ok(parentFoal.sire.id === samples[1].id && parentFoal.dam.name === samples[2].name && parentFoal.generation === 63, 'parents recorded');
  console.log(`foals: ${foals.length}, ${names.size} names, ${coats.size} coats, mean potential ${mean.toFixed(1)}`);
}

// 7. Helpers.
{
  const h = makeFoal(makeRng(9));
  const r = toRunner(h);
  ok(['name', 'coat', 'mane', 'face', 'silks', 'cap', 'sleeve', 'pattern'].every((k) => typeof r[k] === 'string'), 'toRunner shape');
  const a = JSON.parse(JSON.stringify(h)); const b = touch(JSON.parse(JSON.stringify(h)));
  ok(newerOf(a, b) === b && newerOf(b, a) === b, 'newerOf picks the later save');
  const w1 = { ...h, rev: 4095 }, w2 = { ...h, rev: 0 };
  ok(newerOf(w1, w2) === w2, 'newerOf handles the counter wrapping');
  ok(bondShoes(samples[1]) === 5 && bondShoes(blankHorse()) === 0, 'bond shoes');
}

console.log(`code length: longest ${longest} chars, average ${(total / samples.length).toFixed(0)} (with dashes)`);
console.log('example:', encodeHorse(samples[2]));
ok(longest <= 200, `codes too long: ${longest}`);
console.log(fails ? `${fails} FAILED (${passes} passed)` : `PASS (${passes} checks)`);
process.exit(fails ? 1 : 0);
