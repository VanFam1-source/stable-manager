// Solo mode on the phone: the stable, the daily routine (feed, train, race, talk, next day), and
// horse codes. Screens are plain DOM styled by css/theme.css + play/play.css. All rules live in the
// pure modules (care, races, stable, stable-race).
import { FOODS, TRAINING, SKILLS, CORE_STATS, TALK, CARE, HORSE_RANGES, SILK_PATTERNS, SILK_COLORS, FIELD_SIZE, TRAIN, CLOTH } from '../data.js';
import { cleanName, bondShoes, titleNames, touch } from '../horse.js';
import * as care from '../care.js';
import { raceCard, makeField, prizeFor } from '../races.js';
import * as S from '../stable.js';
import { portrait } from './draw.js';
import { playMinigame } from './minigames.js';
import { runRaceView } from './race-view.js';
import * as sfx from './sfx.js';
import * as stage3d from './stage3d.js';
import { createTogether } from './together.js';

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

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `$${n.toLocaleString('en-US')}`;
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const word = (v) => v < 25 ? 'raw' : v < 40 ? 'fair' : v < 55 ? 'good' : v < 70 ? 'strong' : 'elite';
const surfaceWord = (h) => h.genes.surface > 0 ? 'likes dirt' : h.genes.surface < 0 ? 'likes turf' : 'any surface';
const hearts = (h) => `<span class="hearts">${'♥'.repeat(bondShoes(h))}<i>${'♥'.repeat(5 - bondShoes(h))}</i></span>`;
const meter = (v, max = 100, cls = '') => `<div class="sm-meter ${cls}"><i style="width:${Math.round(Math.min(1, v / max) * 100)}%"></i></div>`;
const record = (h) => `${h.career.starts} starts · ${h.career.wins}-${h.career.seconds}-${h.career.thirds}`;
const FOOD_ICON = { hay: '🌾', carrot: '🥕', oats: '🥣', apple: '🍎', mash: '🍲', clover: '☘️', honeycake: '🍯', rootmix: '✨' };
const DRILL_ICON = { gate: '🚪', pace: '⏱️', turns: '↪️', hill: '⛰️' };

// Every screen: a sticky top bar (back, title, sound) and a body that slides in.
function screen(title, html, back) {
  app.innerHTML = `<div class="bar-top">${back ? '<button class="back" data-act="back">‹</button>' : '<span style="width:34px"></span>'}
    <div class="ttl">${title}</div><button class="mute" data-act="mute">${sfx.muted ? '🔇' : '🔊'}</button></div>
    <div class="sm-enter">${html}</div>`;
  const b = app.querySelector('[data-act="back"]'); if (b) b.onclick = () => { sfx.play('tap'); back(); };
  app.querySelector('[data-act="mute"]').onclick = (e) => { sfx.setMuted(!sfx.muted); e.target.textContent = sfx.muted ? '🔇' : '🔊'; };
  window.scrollTo(0, 0);
}
const on = (sel, fn) => app.querySelectorAll(sel).forEach((el) => { el.onclick = (e) => { sfx.play('tap'); fn(el, e); }; });
const $ = (sel) => app.querySelector(sel);

function confirmBox(text, yes, no = 'Cancel') {
  return new Promise((ok) => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="sm-panel sm-pop"><p>${text}</p><div class="row2"><button class="sm-btn ghost"><span>${no}</span></button><button class="sm-btn red"><span>${yes}</span></button></div></div>`;
    document.body.appendChild(d);
    d.querySelector('.ghost').onclick = () => { d.remove(); ok(false); };
    d.querySelector('.red').onclick = () => { d.remove(); ok(true); };
  });
}
function toast(text) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// What the horse should do next today: 'feed' | 'train' | 'race' | 'next'.
function nextStep(h) {
  const d = S.todayOf(st, h.id);
  if (h.career.retired) return null;
  if (!d.fed) return 'feed';
  if (!d.trained) return 'train';
  if (!d.raced && care.canRace(h)) return 'race';
  return 'next';
}

function goNextDay(h) {
  S.nextDay(st); save(); sfx.play('ok');
  toast(`Day ${st.day}. Rested and ready.`);
  if (h && !h.career.retired) horseScreen(h.id); else stableScreen();
}

// The horse's spot at the top of a screen. 2D for now; the 3D paddock replaces it.
function stage(h, { bubble = '', rider = true, plate = true } = {}) {
  return `<div class="stage" data-stage="${h.id}">${bubble ? `<div class="bubble sm-pop">${esc(bubble)}</div>` : ''}
    ${plate ? `<div class="nameplate"><span class="sm-title">${esc(h.name)}</span><small>${h.sex} · ${h.look.coat} · ${h.genes.temperament}</small></div>` : ''}</div>`;
}
// Fill the stage: a 2D stand-in at once, then the 3D paddock when the model has loaded.
// state: what the horse is doing ('idle', 'eat', 'love', 'meh', 'dislike', 'sleep', 'proud').
function fillStages(rider = true, state = 'idle', horse = null) {
  const el = app.querySelector('[data-stage]');
  if (!el) return;
  const h = horse || S.byId(st, Number(el.dataset.stage));
  if (!h) return;
  if (!stage3d.ready()) el.appendChild(portrait(h, 260, 190, rider));
  if (no3d) return;
  stage3d.mount(el, h, state).then((ok) => { if (ok) el.classList.add('is3d'); });
}
const no3d = params.has('no3d');
// List thumbnails: 2D at once, swapped for a 3D still when ready.
function fillThumbs(sel, find) {
  app.querySelectorAll(sel).forEach((el) => {
    const h = find(el); if (!h) return;
    el.appendChild(portrait(h, 104, 78));
    if (no3d) return;
    stage3d.thumb(h, 208, 156).then((url) => {
      if (!el.isConnected) return;
      const img = new Image(); img.src = url; img.width = 104; img.height = 78; img.className = 'thumb3d';
      el.replaceChildren(img);
    }).catch(() => {});
  });
}

// ---------- screens ----------
function welcome() {
  app.innerHTML = `<div class="sm-enter"><div class="hero"><span class="sm-title">STABLE<br>MANAGER</span><div class="stripe"></div>
    <p class="tag">Raise a racehorse. Train it. Ride it.<br>Keep its code for race night.</p></div>
    <label class="field">Your stable name<input id="owner" maxlength="12" placeholder="Van Farms" autocomplete="off"></label>
    <button class="sm-btn red" id="start"><span>Open my stable</span></button>
    <button class="sm-btn ghost" id="restore"><span>I have a horse code</span></button></div>`;
  $('#start').onclick = () => { sfx.play('ok'); st = S.newStable($('#owner').value || 'My Stable'); save(); pickFoal(); };
  $('#restore').onclick = () => { st = S.newStable('My Stable'); save(); importScreen(); };
}

function stableScreen() {
  const act = S.active(st), ret = S.retired(st);
  const ready = act.filter((h) => nextStep(h) !== 'next');
  const cards = act.map((h) => {
    const step = nextStep(h);
    const tag = step === 'next' ? 'Done for today' : step === 'race' ? 'Ready to race' : step === 'train' ? 'Ready to train' : 'Hungry';
    return `<button class="card sm-panel" data-id="${h.id}"><span class="pic" data-pic="${h.id}"></span>
      <span class="body"><b>${esc(h.name)}</b><small>${care.runningStyle(h)} · ${record(h)} · ${money(h.career.earnings)}</small>
      <span class="mini"><span>Tired</span>${meter(h.condition.fatigue, 100, 'hot')}</span>
      <span class="mini"><span>Bond</span>${hearts(h)}</span>
      <small class="tagline">${tag} ›</small></span></button>`;
  }).join('');
  screen(`${esc(st.owner || 'My Stable')} <span class="sm-chip gold">Day ${st.day}</span>`, `
    ${cards || '<p class="empty">No horses in training.</p>'}
    ${S.roomForFoal(st) ? '<button class="sm-btn turf" id="foal"><span>+ New foal</span></button>' : ''}
    <button class="sm-btn ${ready.length ? 'ghost' : 'red pulse'}" id="next"><span>Next day ›</span></button>
    <p class="note center">${ready.length ? `${ready.map((h) => esc(h.name)).join(', ')} still ${ready.length > 1 ? 'have' : 'has'} things to do today.` : 'Everyone is done for today.'}</p>
    <button class="sm-btn blue rn-entry" id="night"><span>📺 Race night with friends</span></button>
    <div class="row2"><button class="sm-btn ghost" id="codes"><span>Horse codes</span></button>
    ${ret.length ? `<button class="sm-btn ghost" id="paddock"><span>Retired (${ret.length})</span></button>` : ''}</div>`);
  fillThumbs('[data-pic]', (el) => S.byId(st, Number(el.dataset.pic)));
  on('.card', (el) => horseScreen(Number(el.dataset.id)));
  const f = $('#foal'); if (f) f.onclick = () => { sfx.play('tap'); pickFoal(); };
  const p = $('#paddock'); if (p) p.onclick = () => { sfx.play('tap'); paddock(); };
  $('#codes').onclick = () => { sfx.play('tap'); importScreen(); };
  $('#night').onclick = () => { sfx.play('tap'); together.joinScreen(params.get('join') || ''); };
  $('#next').onclick = () => goNextDay(null);
}

function pickFoal() {
  const foals = S.foalChoices(st);
  const stars = (h) => { const p = CORE_STATS.reduce((a, k) => a + h.genes.potential[k], 0) / 4; const n = p > 70 ? 3 : p > 60 ? 2 : 1; return `${'★'.repeat(n)}<span style="opacity:.25">${'★'.repeat(3 - n)}</span>`; };
  screen('Pick a foal', `<h3><span class="sm-banner">Born today</span></h3><p class="note">Three foals were born at the farm. Stars hint at how far each could go.</p>
    ${foals.map((h, i) => `<button class="card sm-panel" data-i="${i}"><span class="pic" data-fi="${i}"></span><span class="body">
      <b>${esc(h.name)}</b><small class="gold">${stars(h)} · ${h.sex} · ${h.look.coat}</small><small>by ${esc(h.sire.name)}<br>out of ${esc(h.dam.name)}</small>
      <small>${h.genes.temperament} · ${surfaceWord(h)} · best near ${h.genes.distance}f</small></span></button>`).join('')}
    <button class="sm-btn ghost" id="codes"><span>Bring in a horse code</span></button>`,
  st.horses.length ? stableScreen : null);
  $('#codes').onclick = () => { sfx.play('tap'); importScreen(); };
  fillThumbs('[data-fi]', (el) => foals[Number(el.dataset.fi)]);
  on('.card', (el) => nameFoal(foals[Number(el.dataset.i)]));
}

function nameFoal(h) {
  const draw = () => {
    screen('Name your foal', `${stage(h, { plate: false })}
      <label class="field">Name (up to ${HORSE_RANGES.nameMax})<input id="nm" maxlength="${HORSE_RANGES.nameMax}" value="${esc(h.name)}" autocomplete="off"></label>
      <div class="silks"><span>Silks</span>
        <button class="sm-chip" id="pat">${h.look.silks.pattern} ↻</button>
        <button class="swatch" id="main" style="background:${SILK_COLORS[h.look.silks.main]}"></button>
        <button class="swatch" id="acc" style="background:${SILK_COLORS[h.look.silks.accent]}"></button></div>
      <button class="sm-btn red" id="ok"><span>Welcome home</span></button>`, pickFoal);
    fillStages(true, 'idle', h);
    const keepName = () => { h.name = $('#nm').value; };
    const cyc = (fn) => () => { sfx.play('tap'); keepName(); fn(); h.rev++; draw(); };
    $('#pat').onclick = cyc(() => { h.look.silks.pattern = SILK_PATTERNS[(SILK_PATTERNS.indexOf(h.look.silks.pattern) + 1) % SILK_PATTERNS.length]; });
    $('#main').onclick = cyc(() => { h.look.silks.main = (h.look.silks.main + 1) % SILK_COLORS.length; });
    $('#acc').onclick = cyc(() => { h.look.silks.accent = (h.look.silks.accent + 1) % SILK_COLORS.length; });
    $('#ok').onclick = () => {
      const name = cleanName($('#nm').value);
      if (!name) return toast('Give your foal a name');
      if (st.horses.some((x) => x.name.toLowerCase() === name.toLowerCase())) return toast('You already have a horse with that name');
      h.rev = 0; S.addHorse(st, h, name); save(); sfx.play('fanfare'); toast(`${name} has arrived!`); horseScreen(h.id, '', 'proud');
    };
  };
  draw();
}

function horseScreen(id, bubble = '', mood = 'idle') {
  const h = S.byId(st, id); const d = S.todayOf(st, id);
  const style = care.runningStyle(h);
  const step = nextStep(h);
  const tooTired = !d.raced && h.condition.fatigue >= CARE.tooTired;
  const stepBtn = (key, ico, label, done, disabled = false) =>
    `<button class="step ${key} ${step === key ? 'now' : ''} ${done ? 'done' : ''}" data-step="${key}" ${disabled || done || h.career.retired ? 'disabled' : ''}><span><span class="ico">${ico}</span>${label}</span></button>`;
  const hint = h.career.retired ? 'Retired. Enjoying the grass.'
    : step === 'feed' ? 'Start the day with a meal.' : step === 'train' ? 'Pick a drill, or give a rest day.'
    : step === 'race' ? 'Ready to race. Pick from today\'s card.' : tooTired ? 'Too tired to race today. Next day lets it recover.' : 'All done today. Tap NEXT DAY.';
  screen(esc(h.name), `${stage(h, { bubble })}
    <div class="cond"><label>Tired ${meter(h.condition.fatigue, 100, 'hot')}</label><label>Bond<br>${hearts(h)}</label></div>
    <div class="steps">
      ${stepBtn('feed', '🥕', 'FEED', d.fed)}${stepBtn('train', '🏋️', 'TRAIN', d.trained)}
      ${stepBtn('race', '🏁', 'RACE', d.raced, !care.canRace(h))}${stepBtn('next', '🌙', 'NEXT DAY', false, h.career.retired)}
    </div><p class="steps-note">${hint}</p>
    <div class="sm-panel"><h3 style="margin-top:2px"><span class="sm-banner">Race skills</span></h3>
      ${SKILLS.map((k) => `<div class="stat"><span>${k}</span>${meter(h.skills[k], 100, 'gold')}<b>${h.skills[k]}</b></div>`).join('')}</div>
    <div class="sm-panel" style="margin-top:12px"><h3 style="margin-top:2px"><span class="sm-banner">Trainer's read</span></h3>
      <div class="words">${CORE_STATS.map((k) => `<span class="w-${word(h.stats[k])}"><em>${k}</em>${word(h.stats[k])}</span>`).join('')}</div>
      <p class="note"><b class="gold">${style.toUpperCase()}.</b> ${care.STYLE_HINT[style]}</p>
      <p class="note">Best trip near ${h.genes.distance}f, ${surfaceWord(h)}, ${h.genes.growth} developer. ${record(h)}, ${money(h.career.earnings)}.
        Form ${h.career.form.filter((x) => x).join('-') || 'unraced'}. Race ${h.career.starts} of ${HORSE_RANGES.careerStarts}.</p>
      ${titleNames(h).length ? `<p class="gold">🏆 ${titleNames(h).join(', ')}</p>` : ''}</div>
    <div class="row2"><button class="sm-btn ghost" id="code"><span>Horse code</span></button>
      ${care.canRetire(h) ? '<button class="sm-btn ghost" id="retire"><span>Retire</span></button>' : ''}</div>`,
  stableScreen);
  fillStages(true, mood);
  on('[data-step]', (el) => {
    const k = el.dataset.step;
    if (k === 'feed') feedScreen(h); else if (k === 'train') trainScreen(h); else if (k === 'race') raceCardScreen(h); else goNextDay(h);
  });
  const b = (sel, fn) => { const el = $(sel); if (el) el.onclick = () => { sfx.play('tap'); fn(); }; };
  b('#code', () => codeScreen(h));
  b('#retire', async () => {
    if (await confirmBox(`Retire <b>${esc(h.name)}</b>? Retired horses stop racing and wait in the paddock for breeding.`, 'Retire')) {
      S.retire(st, h.id); save(); toast(`${h.name} retired to the paddock`); stableScreen();
    }
  });
}

function feedScreen(h) {
  const list = S.pantryList(st);
  const eff = (f) => [...Object.entries(f.skills).map(([k, v]) => `${k} +${v}`), f.fatigue ? `tired ${f.fatigue}` : '', f.bond ? `bond +${f.bond}` : ''].filter(Boolean).join(' · ');
  screen(`Feed ${esc(h.name)}`, `<p class="note">Basic feed is always in the bin. Prize foods come from top grades and big races. Every horse has a favourite.</p>
    ${list.map((f) => `<button class="pick sm-panel" data-f="${f.id}"><span class="ico">${FOOD_ICON[f.id] || '🍽️'}</span>${f.basic ? '' : `<span class="right">×${f.count}</span>`}<b>${f.name}</b><small>${eff(f) || 'a good meal'}</small></button>`).join('')}`,
  () => horseScreen(h.id));
  on('.pick', (el) => {
    const r = care.feed(h, el.dataset.f, st.pantry);
    S.todayOf(st, h.id).fed = true; touch(h); save();
    sfx.play(r.favorite ? 'love' : 'eat');
    horseScreen(h.id, r.favorite ? `♥ Loves ${r.food}!` : `Munch munch. ${r.food}.`, 'eat');
    if (r.favorite) setTimeout(() => stage3d.react('love'), 3300);
  });
}

function trainScreen(h) {
  screen(`Train ${esc(h.name)}`, `<p class="note">Each drill works two race skills and part of the build. Play well for a better grade. Tired horses learn less.</p>
    ${TRAINING.map((t) => `<button class="pick sm-panel" data-t="${t.id}"><span class="ico">${DRILL_ICON[t.id]}</span><span class="right">+${t.fatigue} tired</span><b>${t.name}</b><small>${t.blurb}</small><small class="gold">${t.skills.join(' + ')} · builds ${t.core}</small></button>`).join('')}
    <button class="pick sm-panel" data-t="rest"><span class="ico">💤</span><span class="right">${TRAIN.restFatigue} tired</span><b>Rest day</b><small>No drill. A lazy day in the paddock, bond +2.</small></button>`,
  () => horseScreen(h.id));
  on('.pick', async (el) => {
    const id = el.dataset.t;
    if (id === 'rest') { care.rest(h); S.todayOf(st, h.id).trained = true; touch(h); save(); sfx.play('love'); return horseScreen(h.id, 'Zzz... a lovely lazy day.', 'sleep'); }
    app.innerHTML = '<div id="mg" class="sm-enter"></div>';
    const score = await playMinigame(id, $('#mg'), h);
    const r = care.train(h, id, score, S.rngFor(st, `train-${id}`, h.id));
    S.addPrize(st, r.prize);
    S.todayOf(st, h.id).trained = true; touch(h); save();
    sfx.play(r.grade === 'D' || r.grade === 'C' ? 'meh' : 'grade');
    const gains = Object.entries(r.gains).map(([k, v]) => `<span class="sm-chip ${v > 0 ? 'gold' : ''}">${k} ${v > 0 ? '+' : ''}${v}</span>`).join('') || '<span class="sm-chip">no change</span>';
    screen(TRAINING.find((t) => t.id === id).name, `<div class="grade sm-pop"><span class="sm-title">${r.grade}</span></div>
      <p class="center note">${{ S: 'Superb!', A: 'Great work.', B: 'Solid.', C: 'Getting there.', D: 'Rough day.' }[r.grade]}</p>
      <div class="gains">${gains}</div>${r.prize ? `<p class="center gold">Prize: ${FOOD_ICON[r.prize]} ${FOODS.find((f) => f.id === r.prize).name}!</p>` : ''}
      <button class="sm-btn red pulse" id="ok"><span>${nextStep(h) === 'race' ? 'On to the races ›' : 'Back to the barn ›'}</span></button>`);
    $('#ok').onclick = () => { sfx.play('tap'); nextStep(h) === 'race' ? raceCardScreen(h) : horseScreen(h.id); };
  });
}

function raceCardScreen(h) {
  const card = raceCard(h, st.day, S.rngFor(st, 'card', h.id));
  const fit = (r) => {
    const out = [];
    const fl = Math.round(r.distance / 201.168);
    out.push(Math.abs(fl - h.genes.distance) <= 1 ? ['good', 'good trip'] : fl > h.genes.distance ? ['bad', 'a bit far'] : ['bad', 'a bit short']);
    if (h.genes.surface !== 0) out.push((r.surface === 'dirt') === (h.genes.surface > 0) ? ['good', `suits ${r.surface}`] : ['bad', `not keen on ${r.surface}`]);
    const gap = care.rating(h) - r.level;
    out.push(gap > 6 ? ['good', 'soft field'] : gap > -3 ? ['', 'fair field'] : gap > -10 ? ['bad', 'tough field'] : ['bad', 'very tough']);
    return out.map(([c, t]) => `<span class="sm-chip ${c}">${t}</span>`).join('');
  };
  screen("Today's races", `<p class="note">Pick a race for ${esc(h.name)}. ${h.condition.fatigue > 50 ? '<b class="gold">Tired horses run slower.</b>' : ''}</p>
    ${card.map((r, i) => `<button class="pick sm-panel race" data-i="${i}"><span class="right">${money(r.purse)}</span><b>${esc(r.name)}</b>
      <small>${r.className} · ${r.distance} m · ${r.surface}${r.handicap ? ' · weights by earnings' : ''}</small><div class="fits">${fit(r)}</div></button>`).join('')}`,
  () => horseScreen(h.id));
  on('.race', (el) => runRace(h, card[Number(el.dataset.i)]));
}

async function runRace(h, race) {
  const rng = S.rngFor(st, `field-${race.cls}`, h.id);
  const { entries, stall } = makeField(h, race, rng);
  const seed = Math.floor(rng.next() * 1e9);
  S.todayOf(st, h.id).raced = true; save(); // a reload can't re-run the race
  const res = await runRaceView(app, { race, entries, stall, seed, speed: raceSpeed });
  const me = res.runners[stall];
  const prize = prizeFor(race, me.place);
  const rep = care.recordRace(h, { place: me.place, field: FIELD_SIZE, prize, whips: me.whips, distance: race.distance, feature: race.feature }, S.rngFor(st, 'after', h.id));
  let food = null;
  const prng = S.rngFor(st, 'prize', h.id);
  if ((race.cls === 'feature' && me.place <= 3) || (race.cls === 'stakes' && me.place === 1) || (me.place === 1 && prng.next() < 0.35)) {
    const pool = FOODS.filter((f) => !f.basic); food = pool[Math.floor(prng.next() * pool.length)].id; S.addPrize(st, food);
  }
  S.todayOf(st, h.id).talked = false;
  if (rep.mustRetire) S.retire(st, h.id);
  touch(h); save();
  sfx.play(me.place === 1 ? 'fanfare' : me.place <= 3 ? 'coin' : 'sad');
  const win = res.runners.find((r) => r.place === 1);
  const rows = res.runners.slice().sort((a, b) => a.place - b.place).map((r) => `<div class="res ${r.id === stall ? 'me' : ''}"><span class="p">${r.place}</span>
    <span class="n" style="background:${CLOTH[r.id]};color:${r.id === 1 || r.id === 3 ? '#111' : '#fff'}">${r.id + 1}</span><span class="nm">${esc(r.name)}</span>
    <span class="tm">${r.place === 1 ? fmt(r.finishTime) : `+${(r.finishTime - win.finishTime).toFixed(2)}`}</span></div>`).join('');
  screen(esc(race.name), `<div class="big-result ${me.place === 1 ? 'win' : ''}"><span class="sm-title">${me.place === 1 ? 'WINNER!' : ord(me.place).toUpperCase()}</span></div>
    <div class="payout"><div><b>${prize ? money(prize) : '-'}</b><small>Prize</small></div><div><b>${me.whips}</b><small>Whips</small></div><div><b>${h.career.wins}-${h.career.seconds}-${h.career.thirds}</b><small>Record</small></div></div>
    ${rep.title ? `<p class="center gold">🏆 ${esc(rep.title)} title!</p>` : ''}${food ? `<p class="center gold">Won: ${FOOD_ICON[food]} ${FOODS.find((f) => f.id === food).name}</p>` : ''}
    <div class="sm-panel">${rows}</div>
    <p class="note center">${rep.declined ? `${esc(h.name)} is getting older and lost a little ${rep.declined}. ` : ''}${rep.mustRetire ? `That was race ${HORSE_RANGES.careerStarts}: ${esc(h.name)} retires a champion of the stable.` : ''}</p>
    <button class="sm-btn red pulse" id="talk"><span>Go see ${esc(h.name)} ›</span></button>`);
  $('#talk').onclick = () => { sfx.play('tap'); talkScreen(h, me.place <= 3); };
}
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

function talkScreen(h, good) {
  screen('After the race', `${stage(h, { plate: false })}
    <p class="center big">${esc(h.name)} is back at the barn, ${good ? 'head held high' : 'blowing hard'}.</p><p class="center note">What do you say?</p>
    <div class="talk">${TALK.options.map((o, i) => `<button class="sm-btn ${['turf', 'blue', 'red', 'ghost'][i]}" data-o="${o}"><span>${o}</span></button>`).join('')}</div>`);
  fillStages(false, good ? 'idle' : 'meh');
  on('[data-o]', (el) => {
    const r = care.talk(h, el.dataset.o, good, S.rngFor(st, 'talk', h.id));
    S.todayOf(st, h.id).talked = true; touch(h); save();
    sfx.play(r.kind === 'love' || r.kind === 'like' ? 'love' : r.kind === 'meh' ? 'meh' : 'sad');
    const retired = h.career.retired;
    screen(el.dataset.o, `${stage(h, { plate: false, bubble: { love: '♥ ♥ ♥', like: '♥', meh: '...', dislike: '💢' }[r.kind] })}
      <p class="center big">${esc(r.reaction)}</p><p class="center">${hearts(h)}</p>
      ${retired ? '<button class="sm-btn red pulse" id="stable"><span>Back to the stable ›</span></button>'
        : `<button class="sm-btn red pulse" id="next"><span>Next day ›</span></button><button class="sm-btn ghost" id="stable"><span>Stable</span></button>`}
      <p class="note center">Tip: copy ${esc(h.name)}'s horse code now and then. It's your backup.</p>`);
    fillStages(false, { love: 'love', like: 'love', meh: 'meh', dislike: 'dislike' }[r.kind]);
    const n = $('#next'); if (n) n.onclick = () => goNextDay(h);
    $('#stable').onclick = () => { sfx.play('tap'); stableScreen(); };
  });
}

function codeScreen(h) {
  const code = S.codeOf(h);
  screen(`${esc(h.name)}'s code`, `<p class="note">This code is the whole horse: looks, bloodline, skills, record. Keep it safe.
    Paste it on another phone to bring the horse there, or bring it to race night.</p>
    <div class="code" id="codeText">${code}</div>
    <div class="row2"><button class="sm-btn" id="copy"><span>Copy</span></button>${navigator.share ? '<button class="sm-btn blue" id="share"><span>Share</span></button>' : ''}</div>`,
  () => (h.career.retired ? paddock() : horseScreen(h.id)));
  $('#copy').onclick = async () => {
    sfx.play('ok');
    try { await navigator.clipboard.writeText(code); toast('Copied'); } catch { const r = document.createRange(); r.selectNodeContents($('#codeText')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Selected: copy it from here'); }
  };
  const sh = $('#share'); if (sh) sh.onclick = () => navigator.share({ title: h.name, text: code }).catch(() => {});
}

function importScreen() {
  screen('Horse codes', `<p class="note">Paste a horse code to bring that horse into this stable: a backup, or a horse from your other phone.
    Each horse's own code is on its page.</p>
    <textarea id="code" rows="5" placeholder="XXXXX-XXXXX-..." autocapitalize="characters" spellcheck="false"></textarea>
    <button class="sm-btn red" id="add"><span>Bring in horse</span></button>
    <div id="err" class="err"></div>`, () => (st.horses.length ? stableScreen() : pickFoal()));
  $('#add').onclick = () => {
    try {
      const r = S.importCode(st, $('#code').value);
      save(); sfx.play('fanfare');
      if (r.older) toast(`You already have a newer save of ${r.horse.name}`);
      else toast(r.replaced ? `${r.horse.name} updated from code` : `${r.horse.name} joined the stable`);
      r.horse.career.retired ? paddock() : horseScreen(r.horse.id);
    } catch (e) { sfx.play('meh'); $('#err').textContent = e.message; }
  };
}

function paddock() {
  const ret = S.retired(st);
  screen('Retired horses', `<p class="note">Enjoying the grass. Breeding them comes next; their codes are kept.</p>
    ${ret.map((h) => `<button class="card sm-panel" data-id="${h.id}"><span class="pic" data-pic="${h.id}"></span><span class="body"><b>${esc(h.name)}</b>
      <small>${h.sex} · ${record(h)}</small><small>${money(h.career.earnings)}${titleNames(h).length ? ` · 🏆 ${titleNames(h).length}` : ''}</small></span></button>`).join('')}`,
  stableScreen);
  fillThumbs('[data-pic]', (el) => S.byId(st, Number(el.dataset.pic)));
  on('.card', (el) => codeScreen(S.byId(st, Number(el.dataset.id))));
}

// Race night: the phone as the reins for a race on the TV (js/solo/together.js).
const together = createTogether({ app, getStable: () => st, save, screen, esc, toast, stableScreen, fillThumbs, record });

// ---------- start ----------
document.body.classList.add('sm-bg');
window.addEventListener('pointerdown', sfx.unlock, { once: false, passive: true });
load();
if (params.has('reset')) { localStorage.removeItem(KEY); st = null; }
if (!st) welcome();
else {
  if (st.dropped && st.dropped.length) toast(`Could not read ${st.dropped.length} horse(s) from the save`);
  if (params.get('join') && S.active(st).length) together.joinScreen(params.get('join'));
  else st.horses.length ? stableScreen() : pickFoal();
}
window.__solo = window.__solo || {};
Object.defineProperty(window.__solo, 'stable', { get: () => st, configurable: true });
Object.assign(window.__solo, { save, together, go: { stableScreen, horseScreen } });
