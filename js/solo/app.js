// Solo mode on the phone: the stable, the daily routine (feed, train, race, talk), and horse codes.
// Screens are plain DOM. All rules live in the pure modules (care, races, stable, stable-race).
import { FOODS, TRAINING, SKILLS, CORE_STATS, TALK, CARE, HORSE_RANGES, SILK_PATTERNS, SILK_COLORS, FIELD_SIZE, TRAIN } from '../data.js';
import { cleanName, bondShoes, titleNames, touch } from '../horse.js';
import * as care from '../care.js';
import { raceCard, makeField, prizeFor } from '../races.js';
import * as S from '../stable.js';
import { portrait } from './draw.js';
import { playMinigame } from './minigames.js';
import { runRaceView } from './race-view.js';

const KEY = 'stable-manager.solo';
const params = new URLSearchParams(location.search);
const raceSpeed = Number(params.get('speed')) || 1;
const app = document.getElementById('app');
let st = null;

// ---------- save and load ----------
function load() {
  try { const t = localStorage.getItem(KEY); if (t) { st = S.fromJSON(t); return; } } catch (e) { console.warn('save unreadable', e); }
  st = null;
}
function save() { localStorage.setItem(KEY, S.toJSON(st)); }

// ---------- little helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `$${n.toLocaleString('en-US')}`;
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const word = (v) => v < 25 ? 'raw' : v < 40 ? 'fair' : v < 55 ? 'good' : v < 70 ? 'strong' : 'elite';
const furlongs = (h) => `${h.genes.distance}f`;
const surfaceWord = (h) => h.genes.surface > 0 ? 'likes dirt' : h.genes.surface < 0 ? 'likes turf' : 'any surface';
const shoes = (h) => '<span class="shoes">' + '♥'.repeat(bondShoes(h)) + '<i>' + '♥'.repeat(5 - bondShoes(h)) + '</i></span>';
const bar = (v, max = 100, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.round(v / max * 100)}%"></i></div>`;
const record = (h) => `${h.career.starts} starts · ${h.career.wins}-${h.career.seconds}-${h.career.thirds}`;

function screen(html, back) {
  app.innerHTML = `${back ? `<button class="back" data-act="back">‹ ${esc(back.label)}</button>` : ''}${html}`;
  if (back) app.querySelector('[data-act="back"]').onclick = back.go;
  app.scrollTop = 0; window.scrollTo(0, 0);
}
const on = (sel, fn) => app.querySelectorAll(sel).forEach((el) => { el.onclick = (e) => fn(el, e); });

function confirmBox(text, yes, no = 'Cancel') {
  return new Promise((ok) => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="box"><p>${text}</p><div class="row2"><button class="ghost">${no}</button><button class="go">${yes}</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector('.ghost').onclick = () => { d.remove(); ok(false); };
    d.querySelector('.go').onclick = () => { d.remove(); ok(true); };
  });
}
function toast(text) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// ---------- screens ----------
function welcome() {
  screen(`<div class="hero"><h1>STABLE<br>MANAGER</h1><p>Raise a racehorse, train it, ride it, and keep its code for race night with friends.</p></div>
    <label class="field">Your stable name<input id="owner" maxlength="12" placeholder="e.g. Van Farms" autocomplete="off"></label>
    <button class="go big" id="start">OPEN MY STABLE</button>
    <button class="ghost" id="restore">I have a horse code</button>`);
  app.querySelector('#start').onclick = () => {
    st = S.newStable(app.querySelector('#owner').value || 'My Stable'); save(); pickFoal();
  };
  app.querySelector('#restore').onclick = () => { st = S.newStable('My Stable'); save(); importScreen(); };
}

function stableScreen() {
  const act = S.active(st), ret = S.retired(st);
  const cards = act.map((h) => {
    const d = S.todayOf(st, h.id);
    const done = [d.fed && 'fed', d.trained && 'trained', d.raced && 'raced'].filter(Boolean);
    return `<button class="hcard" data-id="${h.id}"><span class="pic" data-pic="${h.id}"></span>
      <span class="hc-body"><b>${esc(h.name)}</b><small>${h.sex} · ${care.runningStyle(h)} · ${record(h)}</small>
      <small>Earned ${money(h.career.earnings)}</small>
      <span class="mini"><em>Tired</em>${bar(h.condition.fatigue, 100, 'tired')}</span>
      <span class="mini"><em>Bond</em>${shoes(h)}</span>
      <small class="today">${done.length ? `Today: ${done.join(', ')}` : 'Ready for today'}</small></span></button>`;
  }).join('');
  screen(`<header class="top"><div><h2>${esc(st.owner || 'My Stable')}</h2><small>Day ${st.day}</small></div>
      <button class="ghost small" id="menu">Codes</button></header>
    ${cards || '<p class="empty">No horses in training.</p>'}
    ${S.roomForFoal(st) ? '<button class="go" id="foal">+ New foal</button>' : ''}
    ${ret.length ? `<button class="ghost" id="paddock">Retired horses (${ret.length})</button>` : ''}
    <button class="go big" id="next">NEXT DAY ›</button>
    <p class="note">Each day a horse can eat once, train once and race once. Tired horses recover ${CARE.dailyRecovery} a day.</p>`);
  app.querySelectorAll('[data-pic]').forEach((el) => el.appendChild(portrait(S.byId(st, Number(el.dataset.pic)), 96, 72)));
  on('.hcard', (el) => horseScreen(Number(el.dataset.id)));
  const f = app.querySelector('#foal'); if (f) f.onclick = pickFoal;
  const p = app.querySelector('#paddock'); if (p) p.onclick = paddock;
  app.querySelector('#menu').onclick = importScreen;
  app.querySelector('#next').onclick = () => { S.nextDay(st); save(); toast(`Day ${st.day}. Everyone rested a little.`); stableScreen(); };
}

function pickFoal() {
  const foals = S.foalChoices(st);
  const stars = (h) => { const p = CORE_STATS.reduce((a, k) => a + h.genes.potential[k], 0) / 4; return p > 70 ? '★★★' : p > 60 ? '★★' : '★'; };
  screen(`<h2>Pick a foal</h2><p class="note">Three foals were born at the farm today. Stars hint at how far each could go.</p>
    ${foals.map((h, i) => `<button class="hcard" data-i="${i}"><span class="pic" data-fi="${i}"></span><span class="hc-body">
      <b>${esc(h.name)}</b><small>${h.sex} · ${h.look.coat} · ${stars(h)}</small><small>by ${esc(h.sire.name)} out of ${esc(h.dam.name)}</small>
      <small>${h.genes.temperament} · ${surfaceWord(h)} · best near ${furlongs(h)}</small></span></button>`).join('')}`,
  { label: 'Stable', go: stableScreen });
  app.querySelectorAll('[data-fi]').forEach((el) => el.appendChild(portrait(foals[Number(el.dataset.fi)], 96, 72)));
  on('.hcard', (el) => nameFoal(foals[Number(el.dataset.i)]));
}

function nameFoal(h) {
  const draw = () => {
    screen(`<h2>Name your foal</h2><div class="center" id="pic"></div>
      <label class="field">Name (up to ${HORSE_RANGES.nameMax})<input id="nm" maxlength="${HORSE_RANGES.nameMax}" value="${esc(h.name)}" autocomplete="off"></label>
      <div class="silks"><span>Silks</span>
        <button class="ghost small" id="pat">${h.look.silks.pattern}</button>
        <button class="swatch" id="main" style="background:${SILK_COLORS[h.look.silks.main]}"></button>
        <button class="swatch" id="acc" style="background:${SILK_COLORS[h.look.silks.accent]}"></button></div>
      <button class="go big" id="ok">WELCOME HOME</button>`, { label: 'Foals', go: pickFoal });
    app.querySelector('#pic').appendChild(portrait(h, 200, 150, true));
    const keepName = () => { h.name = app.querySelector('#nm').value; };
    app.querySelector('#pat').onclick = () => { keepName(); h.look.silks.pattern = SILK_PATTERNS[(SILK_PATTERNS.indexOf(h.look.silks.pattern) + 1) % SILK_PATTERNS.length]; h.rev++; draw(); };
    app.querySelector('#main').onclick = () => { keepName(); h.look.silks.main = (h.look.silks.main + 1) % SILK_COLORS.length; h.rev++; draw(); };
    app.querySelector('#acc').onclick = () => { keepName(); h.look.silks.accent = (h.look.silks.accent + 1) % SILK_COLORS.length; h.rev++; draw(); };
    app.querySelector('#ok').onclick = () => {
      const name = cleanName(app.querySelector('#nm').value);
      if (!name) return toast('Give your foal a name');
      if (st.horses.some((x) => x.name.toLowerCase() === name.toLowerCase())) return toast('You already have a horse with that name');
      h.rev = 0; S.addHorse(st, h, name); save(); toast(`${name} has arrived!`); horseScreen(h.id);
    };
  };
  draw();
}

function horseScreen(id) {
  const h = S.byId(st, id); const d = S.todayOf(st, id);
  const style = care.runningStyle(h);
  const canRace = care.canRace(h) && !d.raced;
  const raceNote = h.career.retired ? 'Retired' : d.raced ? 'Raced today' : h.condition.fatigue >= CARE.tooTired ? 'Too tired to race. Rest or wait a day.' : '';
  screen(`<div class="hhead"><div id="pic"></div><div><h2>${esc(h.name)}</h2>
      <small>${h.sex} · ${h.look.coat} · ${h.genes.temperament} · ${h.genes.growth} developer</small>
      <small>${record(h)} · ${money(h.career.earnings)}</small>
      ${titleNames(h).length ? `<small class="gold">🏆 ${titleNames(h).join(', ')}</small>` : ''}</div></div>
    <div class="cond"><span><em>Tired</em>${bar(h.condition.fatigue, 100, 'tired')}</span><span><em>Bond</em>${shoes(h)}</span></div>
    <div class="todo">
      <button class="go" id="feed" ${d.fed || h.career.retired ? 'disabled' : ''}>${d.fed ? '✓ Fed' : 'Feed'}</button>
      <button class="go" id="train" ${d.trained || h.career.retired ? 'disabled' : ''}>${d.trained ? '✓ Trained' : 'Train'}</button>
      <button class="go hot" id="race" ${canRace ? '' : 'disabled'}>${d.raced ? '✓ Raced' : 'Race'}</button>
    </div>${raceNote ? `<p class="note">${raceNote}</p>` : ''}
    <h3>Race skills</h3>
    ${SKILLS.map((k) => `<div class="stat"><span>${k}</span>${bar(h.skills[k])}<b>${h.skills[k]}</b></div>`).join('')}
    <h3>Build <small>(hidden numbers, trainer's read)</small></h3>
    <div class="words">${CORE_STATS.map((k) => `<span><em>${k}</em>${word(h.stats[k])}</span>`).join('')}</div>
    <p class="note"><b>${style.toUpperCase()}</b>. ${care.STYLE_HINT[style]}<br>Best distance near ${furlongs(h)}, ${surfaceWord(h)}.
      Form: ${h.career.form.filter((x) => x).join('-') || 'unraced'}. Career ${h.career.starts}/${HORSE_RANGES.careerStarts} races.</p>
    <div class="row2"><button class="ghost" id="code">Horse code</button>
      ${care.canRetire(h) ? '<button class="ghost" id="retire">Retire</button>' : ''}</div>`,
  { label: 'Stable', go: stableScreen });
  app.querySelector('#pic').appendChild(portrait(h, 130, 100, true));
  const b = (id2, fn) => { const el = app.querySelector(`#${id2}`); if (el) el.onclick = fn; };
  b('feed', () => feedScreen(h)); b('train', () => trainScreen(h)); b('race', () => raceCardScreen(h)); b('code', () => codeScreen(h));
  b('retire', async () => {
    if (await confirmBox(`Retire ${esc(h.name)}? Retired horses stop racing and wait for breeding, which comes in a later build.`, 'Retire')) {
      S.retire(st, h.id); save(); toast(`${h.name} retired to the paddock`); stableScreen();
    }
  });
}

function feedScreen(h) {
  const list = S.pantryList(st);
  const eff = (f) => [...Object.entries(f.skills).map(([k, v]) => `${k} +${v}`), f.fatigue ? `tired ${f.fatigue}` : '', f.bond ? `bond +${f.bond}` : ''].filter(Boolean).join(' · ');
  screen(`<h2>Feed ${esc(h.name)}</h2><p class="note">Basic feed is always in the bin. Prize foods come from great training and big races.</p>
    ${list.map((f) => `<button class="food" data-f="${f.id}"><b>${f.name}</b>${f.basic ? '' : `<span class="count">×${f.count}</span>`}<small>${eff(f) || 'a good meal'}</small></button>`).join('')}`,
  { label: h.name, go: () => horseScreen(h.id) });
  on('.food', (el) => {
    const r = care.feed(h, el.dataset.f, st.pantry);
    S.todayOf(st, h.id).fed = true; touch(h); save();
    toast(r.favorite ? `${h.name} LOVED the ${r.food}! Favourite food.` : `${h.name} ate the ${r.food}.`);
    horseScreen(h.id);
  });
}

function trainScreen(h) {
  screen(`<h2>Train ${esc(h.name)}</h2><p class="note">Each drill works two race skills and part of the build. Better play, bigger gains. Tired horses learn less.</p>
    ${TRAINING.map((t) => `<button class="food" data-t="${t.id}"><b>${t.name}</b><small>${t.blurb}</small><small>Works ${t.skills.join(' + ')} · builds ${t.core} · tired +${t.fatigue}</small></button>`).join('')}
    <button class="food" data-t="rest"><b>Rest day</b><small>No drill. Tired ${TRAIN.restFatigue}, bond +2.</small></button>`,
  { label: h.name, go: () => horseScreen(h.id) });
  on('.food', async (el) => {
    const id = el.dataset.t;
    if (id === 'rest') { care.rest(h); S.todayOf(st, h.id).trained = true; touch(h); save(); toast(`${h.name} had a lazy day in the paddock.`); return horseScreen(h.id); }
    app.innerHTML = '<div id="mg"></div>';
    const score = await playMinigame(id, app.querySelector('#mg'), h);
    const r = care.train(h, id, score, S.rngFor(st, `train-${id}`, h.id));
    S.addPrize(st, r.prize);
    S.todayOf(st, h.id).trained = true; touch(h); save();
    const gains = Object.entries(r.gains).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ') || 'no change';
    screen(`<div class="grade g${r.grade}">${r.grade}</div><h2 class="center">${TRAINING.find((t) => t.id === id).name}</h2>
      <p class="center">${esc(gains)}</p>${r.prize ? `<p class="center gold">Prize: ${FOODS.find((f) => f.id === r.prize).name}!</p>` : ''}
      <button class="go big" id="ok">OK</button>`);
    app.querySelector('#ok').onclick = () => horseScreen(h.id);
  });
}

function raceCardScreen(h) {
  const card = raceCard(h, st.day, S.rngFor(st, 'card', h.id));
  const fit = (r) => {
    const notes = [];
    const fl = Math.round(r.distance / 201.168);
    notes.push(Math.abs(fl - h.genes.distance) <= 1 ? 'good trip' : fl > h.genes.distance ? 'a bit far' : 'a bit short');
    if (h.genes.surface !== 0) notes.push((r.surface === 'dirt') === (h.genes.surface > 0) ? `suits ${r.surface}` : `not keen on ${r.surface}`);
    const gap = care.rating(h) - r.level;
    notes.push(gap > 6 ? 'soft field' : gap > -3 ? 'fair field' : gap > -10 ? 'tough field' : 'very tough field');
    return notes.join(' · ');
  };
  screen(`<h2>Race card</h2><p class="note">Pick today's race for ${esc(h.name)}. ${h.condition.fatigue > 50 ? 'Your horse is tired and will run slower.' : ''}</p>
    ${card.map((r, i) => `<button class="food race" data-i="${i}"><b>${esc(r.name)}</b><span class="count">${money(r.purse)}</span>
      <small>${r.className} · ${r.distance} m · ${r.surface}${r.handicap ? ' · weights by earnings' : ''}</small><small>${fit(r)}</small></button>`).join('')}`,
  { label: h.name, go: () => horseScreen(h.id) });
  on('.race', (el) => runRace(h, card[Number(el.dataset.i)]));
}

async function runRace(h, race) {
  const rng = S.rngFor(st, `field-${race.cls}`, h.id);
  const { entries, stall } = makeField(h, race, rng);
  const seed = Math.floor(rng.next() * 1e9);
  // Lock the day in before the race so a reload can't re-run it.
  S.todayOf(st, h.id).raced = true; save();
  const res = await runRaceView(app, { race, entries, stall, seed, speed: raceSpeed });
  const me = res.runners[stall];
  const prize = prizeFor(race, me.place);
  const rep = care.recordRace(h, { place: me.place, field: FIELD_SIZE, prize, whips: me.whips, distance: race.distance, feature: race.feature }, S.rngFor(st, 'after', h.id));
  let food = null;
  const prng = S.rngFor(st, 'prize', h.id);
  if ((race.cls === 'feature' && me.place <= 3) || (race.cls === 'stakes' && me.place === 1) || (me.place === 1 && prng.next() < 0.35)) {
    const pool = FOODS.filter((f) => !f.basic); food = pool[Math.floor(prng.next() * pool.length)].id; S.addPrize(st, food);
  }
  const today = S.todayOf(st, h.id); today.talked = false;
  today.lastRace = { place: me.place, name: race.name, prize };
  if (rep.mustRetire) S.retire(st, h.id);
  touch(h); save();
  const win = res.runners.find((r) => r.place === 1);
  const rows = res.runners.slice().sort((a, b) => a.place - b.place).map((r) => `<div class="res ${r.id === stall ? 'me' : ''}"><b>${r.place}</b><span>${esc(r.name)}</span><small>${r.place === 1 ? fmt(r.finishTime) : `+${(r.finishTime - win.finishTime).toFixed(2)}`}</small></div>`).join('');
  screen(`<h2 class="center">${me.place === 1 ? 'WINNER!' : `${ord(me.place)} place`}</h2><p class="center">${esc(race.name)}</p>
    ${rows}
    <p class="center">${prize ? `Prize ${money(prize)}` : 'No prize money'}${rep.title ? ` · 🏆 ${esc(rep.title)} title!` : ''}${food ? ` · ${FOODS.find((f) => f.id === food).name} won` : ''}</p>
    <p class="note center">${me.whips} whips. ${rep.declined ? `${h.name} is getting older and lost a little ${rep.declined}. ` : ''}${rep.mustRetire ? `That was race ${HORSE_RANGES.careerStarts}: ${h.name} retires a champion of the stable.` : ''}</p>
    <button class="go big" id="talk">GO SEE ${esc(h.name.toUpperCase())}</button>`);
  app.querySelector('#talk').onclick = () => talkScreen(h, me.place <= 3);
}
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

function talkScreen(h, good) {
  screen(`<h2 class="center">After the race</h2><div class="center" id="pic"></div>
    <p class="center">${esc(h.name)} is back at the barn, ${good ? 'head held high' : 'blowing hard'}. What do you say?</p>
    <div class="talk">${TALK.options.map((o) => `<button class="go" data-o="${o}">${o}</button>`).join('')}</div>`);
  app.querySelector('#pic').appendChild(portrait(h, 200, 150, false));
  on('[data-o]', (el) => {
    const r = care.talk(h, el.dataset.o, good, S.rngFor(st, 'talk', h.id));
    S.todayOf(st, h.id).talked = true; touch(h); save();
    screen(`<h2 class="center">${el.dataset.o}</h2><div class="center" id="pic"></div><p class="center big">${esc(r.reaction)}</p>
      <p class="center">${shoes(h)}</p><button class="go big" id="ok">BACK TO ${esc(h.name.toUpperCase())}</button>
      <p class="note center">Tip: save ${esc(h.name)}'s horse code now and then. It's your backup.</p>`);
    app.querySelector('#pic').appendChild(portrait(h, 200, 150, false));
    app.querySelector('#ok').onclick = () => horseScreen(h.id);
  });
}

function codeScreen(h) {
  const code = S.codeOf(h);
  screen(`<h2>${esc(h.name)}'s code</h2><p class="note">This code is the whole horse: looks, bloodline, skills, record. Keep it somewhere safe.
    Paste it on another phone to bring the horse there, or bring it to race night.</p>
    <div class="code" id="codeText">${code}</div>
    <div class="row2"><button class="go" id="copy">Copy</button>${navigator.share ? '<button class="go" id="share">Share</button>' : ''}</div>`,
  { label: h.name, go: () => (h.career.retired ? paddock() : horseScreen(h.id)) });
  app.querySelector('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(code); toast('Copied'); } catch { const r = document.createRange(); r.selectNodeContents(app.querySelector('#codeText')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Selected: copy it from here'); }
  };
  const sh = app.querySelector('#share'); if (sh) sh.onclick = () => navigator.share({ title: h.name, text: code }).catch(() => {});
}

function importScreen() {
  screen(`<h2>Horse codes</h2><p class="note">Paste a horse code to bring that horse into this stable: a backup, or a horse from your other phone.
    Every horse's own code is on its page.</p>
    <textarea id="code" rows="5" placeholder="XXXXX-XXXXX-..." autocapitalize="characters" spellcheck="false"></textarea>
    <button class="go big" id="add">BRING IN HORSE</button>
    <div id="err" class="err"></div>`, { label: 'Stable', go: () => (st.horses.length ? stableScreen() : pickFoal()) });
  app.querySelector('#add').onclick = () => {
    try {
      const r = S.importCode(st, app.querySelector('#code').value);
      save();
      if (r.older) toast(`You already have a newer save of ${r.horse.name}`);
      else toast(r.replaced ? `${r.horse.name} updated from code` : `${r.horse.name} joined the stable`);
      r.horse.career.retired ? paddock() : horseScreen(r.horse.id);
    } catch (e) { app.querySelector('#err').textContent = e.message; }
  };
}

function paddock() {
  const ret = S.retired(st);
  screen(`<h2>Retired horses</h2><p class="note">They're enjoying the grass. Breeding them comes in the next build; their codes are kept.</p>
    ${ret.map((h) => `<button class="hcard" data-id="${h.id}"><span class="pic" data-pic="${h.id}"></span><span class="hc-body"><b>${esc(h.name)}</b>
      <small>${h.sex} · ${record(h)}</small><small>${money(h.career.earnings)}${titleNames(h).length ? ` · 🏆 ${titleNames(h).length}` : ''}</small></span></button>`).join('')}`,
  { label: 'Stable', go: stableScreen });
  app.querySelectorAll('[data-pic]').forEach((el) => el.appendChild(portrait(S.byId(st, Number(el.dataset.pic)), 96, 72)));
  on('.hcard', (el) => codeScreen(S.byId(st, Number(el.dataset.id))));
}

// ---------- start ----------
load();
if (params.has('reset')) { localStorage.removeItem(KEY); st = null; }
if (!st) welcome();
else {
  if (st.dropped && st.dropped.length) toast(`Could not read ${st.dropped.length} horse(s) from the save`);
  // A race was started but never finished (page closed mid-race): it counts as raced.
  st.horses.length ? stableScreen() : pickFoal();
}
window.__solo = window.__solo || {};
Object.defineProperty(window.__solo, 'stable', { get: () => st, configurable: true });
Object.assign(window.__solo, { save, go: { stableScreen, horseScreen } });
