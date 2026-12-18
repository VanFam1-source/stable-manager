// Horse codes: pack a horse record into a short string you can text or show as a QR code,
// and unpack it again. Pure logic: no DOM. See docs/horse-code.md for the plain-language version.
//
// Layout (bytes):  [magic][format version][scrambled payload ...][check, 4 bytes]
// Text: Crockford base32 (0-9, A-Z without I L O U), in groups of 5 joined by dashes. That alphabet
// also fits a QR code's compact alphanumeric mode. Reading is forgiving: case, spaces, dashes,
// O for 0 and I or L for 1 are all accepted.
//
// The check is a salted 32-bit hash of the unscrambled bytes, and the scramble is seeded from it,
// so changing any one character garbles the whole horse and fails the check. It stops typos and
// casual editing. It is not security: the salt is in this public file, so a determined friend
// can still forge a horse. That is accepted for a private group with no server.

import { HORSE_RANGES as R, CORE_STATS, SKILLS, SEXES, STYLES, TEMPERAMENTS, GROWTH, COATS,
  FACE_MARKS, MANE_TONES, GEAR, SILK_PATTERNS, TRAITS, FEATURE_RACES } from './data.js';
import { NAME_CHARS, checkHorse, withDefaults } from './horse.js';
import { makeRng } from './rng.js';

export const CODE_VERSION = 1;
const MAGIC = 0xB7;
const SALT = 0x5AB1E5ED;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export class HorseCodeError extends Error {
  // kind: 'format' (not a horse code), 'check' (typo or edited), 'newer' (made by a newer game),
  //       'version' (unknown format), 'invalid' (record cannot be saved)
  constructor(kind, message) { super(message); this.kind = kind; }
}

// Field list for each format version. Bit widths leave room for lists to grow.
// Only ever add a NEW version; never change an old one, or old codes stop reading.
// Types: u = unsigned, i = signed (stored with an offset), enum = index into a list,
//        str = name text, list = fixed count of numbers, bool.
const V1 = [
  ['u', 'id', 32], ['str', 'name', R.nameMax], ['str', 'stable', R.stableMax],
  ['enum', 'sex', SEXES, 2], ['u', 'born', 16], ['u', 'generation', 6], ['u', 'rev', 12],
  ['u', 'sire.id', 32], ['str', 'sire.name', R.nameMax], ['u', 'dam.id', 32], ['str', 'dam.name', R.nameMax],
  ['enum', 'look.coat', COATS.map((c) => c.id), 5], ['enum', 'look.face', FACE_MARKS, 3], ['u', 'look.legs', 4],
  ['enum', 'look.mane', MANE_TONES, 2], ['enum', 'look.gear', GEAR, 3],
  ['enum', 'look.silks.pattern', SILK_PATTERNS, 4], ['u', 'look.silks.main', 5], ['u', 'look.silks.accent', 5],
  ...CORE_STATS.map((k) => ['u', `genes.potential.${k}`, 7]),
  ...SKILLS.map((k) => ['u', `genes.aptitude.${k}`, 3]),
  ['i', 'genes.surface', 3, -3], ['u', 'genes.distance', 4],
  ['enum', 'genes.style', STYLES, 2], ['enum', 'genes.temperament', TEMPERAMENTS, 3], ['enum', 'genes.growth', GROWTH, 2],
  ...CORE_STATS.map((k) => ['u', `stats.${k}`, 7]),
  ...SKILLS.map((k) => ['u', `skills.${k}`, 7]),
  ['u', 'condition.fatigue', 7], ['u', 'condition.bond', 7],
  ['u', 'career.starts', 6], ['u', 'career.wins', 6], ['u', 'career.seconds', 6], ['u', 'career.thirds', 6],
  ['money', 'career.earnings', 20], ['u', 'career.titles', 8], ['list', 'career.form', R.formLength, 4],
  ['bool', 'career.retired'], ['u', 'career.foals', 4], ['u', 'traits', 16],
];
const FORMATS = { 1: V1 };
// Upgrades from an older format's record to the next one, keyed by the older version.
// Example for later: MIGRATIONS[1] = (h) => { h.newThing = guessFrom(h); return h; };
const MIGRATIONS = {};

if (FEATURE_RACES.length > 8 || TRAITS.length > 16) throw new Error('horse code v1 has no room for that many titles or traits');

const get = (o, path) => path.split('.').reduce((a, k) => a[k], o);
const set = (o, path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v; };
const lenBits = (max) => Math.ceil(Math.log2(max + 1));

// ---- bits ----
function bitWriter() {
  const bits = [];
  return {
    put(v, n) { for (let i = n - 1; i >= 0; i--) bits.push(Math.floor(v / 2 ** i) % 2); },
    bytes() {
      const out = new Uint8Array(Math.ceil(bits.length / 8));
      bits.forEach((b, i) => { if (b) out[i >> 3] |= 0x80 >> (i & 7); });
      return out;
    },
  };
}
function bitReader(bytes) {
  let pos = 0;
  return {
    get(n) {
      let v = 0;
      for (let i = 0; i < n; i++, pos++) {
        if (pos >= bytes.length * 8) throw new HorseCodeError('format', 'code is too short');
        v = v * 2 + ((bytes[pos >> 3] >> (7 - (pos & 7))) & 1);
      }
      return v;
    },
    rest() { return bytes.length * 8 - pos; },
  };
}

function writeFields(h, fields) {
  const w = bitWriter();
  for (const [type, path, a, b] of fields) {
    const v = get(h, path);
    if (type === 'u') w.put(v, a);
    else if (type === 'i') w.put(v - b, a);
    else if (type === 'money') w.put(Math.floor(v / R.earningsUnit), a);
    else if (type === 'bool') w.put(v ? 1 : 0, 1);
    else if (type === 'enum') w.put(a.indexOf(v), b);
    else if (type === 'list') for (const x of v) w.put(x, b);
    else if (type === 'str') { w.put(v.length, lenBits(a)); for (const ch of v) w.put(NAME_CHARS.indexOf(ch), 6); }
  }
  return w.bytes();
}

function readFields(bytes, fields) {
  const r = bitReader(bytes);
  const h = {};
  for (const [type, path, a, b] of fields) {
    let v;
    if (type === 'u') v = r.get(a);
    else if (type === 'i') v = r.get(a) + b;
    else if (type === 'money') v = r.get(a) * R.earningsUnit;
    else if (type === 'bool') v = r.get(1) === 1;
    else if (type === 'enum') { const i = r.get(b); v = a[i] ?? a[0]; } // unknown entry: fall back to the first
    else if (type === 'list') { v = []; for (let i = 0; i < a; i++) v.push(r.get(b)); }
    else if (type === 'str') {
      const n = r.get(lenBits(a));
      if (n > a) throw new HorseCodeError('format', 'name too long');
      v = ''; for (let i = 0; i < n; i++) v += NAME_CHARS[r.get(6)];
    }
    set(h, path, v);
  }
  if (r.rest() >= 8) throw new HorseCodeError('format', 'code has extra data');
  return h;
}

// ---- check and scramble ----
export function check32(bytes) {
  let h = (0x811C9DC5 ^ SALT) >>> 0;
  for (const b of bytes) { h = Math.imul(h ^ b, 0x01000193); h ^= h >>> 15; }
  h ^= bytes.length;
  h = Math.imul(h ^ (h >>> 16), 0x7FEB352D); h = Math.imul(h ^ (h >>> 15), 0x846CA68B);
  return (h ^ (h >>> 16)) >>> 0;
}
function scramble(bytes, check) {
  const rng = makeRng(check ^ SALT);
  return bytes.map((b) => b ^ Math.floor(rng.next() * 256));
}

// ---- base32 ----
function toBase32(bytes) {
  let s = '', acc = 0, n = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b; n += 8;
    while (n >= 5) { n -= 5; s += ALPHABET[(acc >> n) & 31]; }
    acc &= (1 << n) - 1;
  }
  if (n > 0) s += ALPHABET[(acc << (5 - n)) & 31];
  return s;
}
function fromBase32(text) {
  const clean = String(text).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!clean) throw new HorseCodeError('format', 'empty code');
  const out = []; let acc = 0, n = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new HorseCodeError('format', `"${ch}" is not a horse code character`);
    acc = (acc << 5) | v; n += 5;
    if (n >= 8) { n -= 8; out.push((acc >> n) & 255); }
    acc &= (1 << n) - 1;
  }
  if (acc !== 0) throw new HorseCodeError('format', 'code has a stray character at the end');
  return new Uint8Array(out);
}
const group = (s) => s.match(/.{1,5}/g).join('-');

// ---- public ----

// Record -> code text. Throws HorseCodeError('invalid') listing what is wrong with the record.
// Earnings are rounded down to the nearest earningsUnit (100 coins).
export function encodeHorse(horse, version = CODE_VERSION) {
  const fields = FORMATS[version];
  if (!fields) throw new HorseCodeError('version', `no horse code format ${version}`);
  const problems = checkHorse(horse);
  if (problems.length) throw new HorseCodeError('invalid', problems.join('; '));
  const body = writeFields(horse, fields);
  const plain = new Uint8Array(2 + body.length);
  plain[0] = MAGIC; plain[1] = version; plain.set(body, 2);
  const check = check32(plain);
  const out = new Uint8Array(plain.length + 4);
  out[0] = MAGIC; out[1] = version; out.set(scramble(body, check), 2);
  out.set([check >>> 24, (check >>> 16) & 255, (check >>> 8) & 255, check & 255], plain.length);
  return group(toBase32(out));
}

// Code text -> record (always the newest record shape). Throws HorseCodeError on anything wrong.
export function decodeHorse(text) {
  const bytes = fromBase32(text);
  if (bytes.length < 7 || bytes[0] !== MAGIC) throw new HorseCodeError('format', 'not a horse code');
  const version = bytes[1];
  const n = bytes.length;
  const check = ((bytes[n - 4] << 24) | (bytes[n - 3] << 16) | (bytes[n - 2] << 8) | bytes[n - 1]) >>> 0;
  const body = scramble(bytes.slice(2, n - 4), check);
  const plain = new Uint8Array(n - 4);
  plain[0] = MAGIC; plain[1] = version; plain.set(body, 2);
  if (check32(plain) !== check) throw new HorseCodeError('check', 'this code has a typo or was changed');
  if (version > CODE_VERSION) throw new HorseCodeError('newer', `made by a newer version of the game (format ${version}); refresh the page`);
  const fields = FORMATS[version];
  if (!fields) throw new HorseCodeError('version', `unknown horse code format ${version}`);
  let h = readFields(body, fields);
  for (let v = version; v < CODE_VERSION; v++) if (MIGRATIONS[v]) h = MIGRATIONS[v](h);
  h = withDefaults(h);
  const problems = checkHorse(h);
  if (problems.length) throw new HorseCodeError('invalid', problems.join('; '));
  return h;
}

// For tests: build a correctly checked code around any version byte and body.
export function _rawCode(version, body) {
  const plain = new Uint8Array(2 + body.length);
  plain[0] = MAGIC; plain[1] = version; plain.set(body, 2);
  const check = check32(plain);
  const out = new Uint8Array(plain.length + 4);
  out[0] = MAGIC; out[1] = version; out.set(scramble(body, check), 2);
  out.set([check >>> 24, (check >>> 16) & 255, (check >>> 8) & 255, check & 255], plain.length);
  return group(toBase32(out));
}
