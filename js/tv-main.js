// Race night on the TV: opens a room, shows the code and a QR, takes riders' horses from their
// phones, runs the real race (js/stable-race.js) in the 3D scene (js/race-scene.js), relays each
// phone's whip and hold, and sends every rider their result. Rules for the room: js/party.js.
import { PARTY, CLOTH } from './data.js';
import { toRunner } from './horse.js';
import { createStableRace } from './stable-race.js';
import { createRaceScene, fmtTime } from './race-scene.js';
import { createParty, roomCode } from './party.js';
import { hostRoom, transport, NetError } from './net.js';
import { makeRng } from './rng.js';
import qrcode from '../vendor/qrcode/qrcode.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ink = (i) => (i === 1 || i === 3 ? '#111' : '#fff');
const money = (n) => `$${n.toLocaleString('en-US')}`;
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

const party = createParty(Number(params.get('seed')) || (Date.now() % 1e9));
const conns = new Map();   // conn.id -> { conn, pid }
let rs = null, room = null, code = '';
let mode = 'lobby';        // lobby | gate | race | results
let field = null, rc = null, countdown = 0, panelClock = 0, startTimer = null;

// ---------- network ----------
function send(pid, msg) { for (const c of conns.values()) if (c.pid === pid) c.conn.send(msg); }
function sendAll(msg) { for (const c of conns.values()) if (c.pid) c.conn.send(msg); }
const lobbyMsg = () => ({ t: 'lobby', mode, code, ...party.lobby() });

function onData(conn, m) {
  const c = conns.get(conn.id);
  if (!c || !m || typeof m !== 'object') return;
  c.seen = performance.now();
  if (m.t === 'ping') { conn.send({ t: 'pong' }); return; }
  if (m.t === 'hello') {
    const r = party.join(String(m.pid || conn.id), m.owner, m.code);
    if (!r.ok) { conn.send({ t: 'refused', error: r.error }); return; }
    c.pid = r.player.pid;
    conn.send({ t: 'joined', pid: c.pid, seat: r.player.seat, horse: r.player.horse.name });
    if (mode === 'race' || mode === 'gate') conn.send({ t: 'wait', race: field.race });
    changed();
    return;
  }
  if (!c.pid) return;
  if (m.t === 'ready') { party.setReady(c.pid, !!m.on); changed(); maybeStart(); }
  else if (m.t === 'leave') { party.leave(c.pid); c.pid = null; changed(); }
  else if ((m.t === 'whip' || m.t === 'hold') && rc && mode === 'race') {
    const stall = field.seats[c.pid];
    if (stall === undefined) return;
    if (m.t === 'whip') conn.send({ t: 'whipped', eff: +rc.whip(stall).toFixed(2) });
    else rc.hold(stall, !!m.on);
  }
}
function onOpen(conn) { conns.set(conn.id, { conn, pid: null, seen: performance.now() }); }
// Phones ping every couple of seconds. A closed phone doesn't always close its link cleanly, so
// one that goes quiet is treated as gone (its horse gets a computer jockey if a race is on).
function sweep() {
  const now = performance.now();
  for (const c of [...conns.values()]) if (now - c.seen > PARTY.quietSeconds * 1000) onClose(c.conn);
}
function onClose(conn) {
  const c = conns.get(conn.id); conns.delete(conn.id);
  if (!c || !c.pid) return;
  if ([...conns.values()].some((x) => x.pid === c.pid)) return; // they're back on another link
  party.setConnected(c.pid, false);
  // A rider who drops mid-race gets a computer jockey for the rest of it.
  if (rc && field && field.seats[c.pid] !== undefined) { const r = rc.state.runners[field.seats[c.pid]]; r.rider = 'cpu'; r.held = false; }
  changed();
}

async function openRoom() {
  const rng = makeRng(Date.now() % 1e9);
  for (let tries = 0; tries < 6; tries++) {
    code = params.get('room') && tries === 0 ? params.get('room').toUpperCase() : roomCode(rng);
    try { room = await hostRoom(code, { open: onOpen, data: onData, close: onClose }); return; }
    catch (e) { if (!(e instanceof NetError) || e.message !== 'taken') throw e; }
  }
  throw new Error('Could not find a free room code');
}

// ---------- lobby ----------
function joinUrl() {
  const u = new URL('../play/', location.href);
  u.searchParams.set('join', code);
  for (const k of ['net', 'peer']) if (params.get(k)) u.searchParams.set(k, params.get(k));
  return u.href;
}
function drawQr() {
  const q = qrcode(0, 'M'); q.addData(joinUrl()); q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  $('lbUrl').textContent = joinUrl().replace(/^https?:\/\//, '').replace(/\?.*$/, '');
  $('lbCode').textContent = code;
  $('lbNet').textContent = transport() === 'local' ? 'Test mode: phones are tabs in this browser' : '';
}
function drawLobby() {
  const L = party.lobby(), r = L.race;
  $('lbRace').innerHTML = `<small>NEXT RACE</small><b>${esc(r.name)}</b><span>${r.distance} m · ${r.surface.toUpperCase()} · ${money(r.purse)}</span>`;
  const seats = [];
  for (let i = 0; i < PARTY.maxPlayers; i++) {
    const p = L.players[i];
    seats.push(p ? `<div class="seat sm-panel ${p.ready ? 'ready' : ''} ${p.connected ? '' : 'gone'}"><div class="who">${esc(p.owner)}</div>
      <div class="horse">${esc(p.name)}</div><div class="state">${!p.connected ? 'DISCONNECTED' : p.ready ? 'READY' : 'GETTING READY'}</div></div>`
      : `<div class="seat sm-panel empty"><div class="who">Seat ${i + 1}</div><div class="horse">Open</div><div class="state">Scan to ride</div></div>`);
  }
  $('lbSeats').innerHTML = seats.join('');
  const n = L.players.filter((p) => p.connected).length;
  $('lbFoot').innerHTML = !n ? 'Waiting for riders · Computer horses fill the empty stalls'
    : party.allReady() ? '<b>All riders ready!</b> Going to the gate…'
    : `<b>ENTER</b> start now · <b>N</b> another race · Starts when every rider taps READY`;
}
function changed() { if (mode === 'lobby') drawLobby(); sendAll(lobbyMsg()); }
function maybeStart() {
  clearTimeout(startTimer);
  if (mode === 'lobby' && party.allReady()) startTimer = setTimeout(() => { if (mode === 'lobby' && party.allReady()) startRace(); }, 1500);
}
function showLobby() {
  mode = 'lobby'; field = null; rc = null;
  party.pickRace();
  $('lobby').hidden = false; $('results').hidden = true;
  drawLobby(); sendAll(lobbyMsg());
}

// ---------- race ----------
function startRace() {
  if (mode !== 'lobby' || !party.players.some((p) => p.connected)) return;
  clearTimeout(startTimer);
  const f = field = party.buildField();
  const riders = new Map(Object.entries(field.seats).map(([pid, stall]) => [stall, party.players.find((p) => p.pid === pid)]));
  const looks = field.entries.map((e, i) => {
    const look = toRunner(e.horse);
    const p = riders.get(i);
    if (p) { look.mine = true; look.tag = `${i + 1} ${e.horse.name} · ${p.owner}`; }
    return look;
  });
  const race = field.race;
  rc = rs.start({
    makeRace: (track) => createStableRace(track, field.entries, race, field.seed),
    looks, distance: race.distance, surface: race.surface,
    title: race.name.toUpperCase(), meta: `${race.distance} M · ${race.surface.toUpperCase()} · RACE NIGHT`,
    driving: (r, idx, t, toGo) => (r.rider === 'player' ? t - r.lastWhip < 0.9 : toGo < 380 && toGo > -20 && (idx + Math.floor(t / 3)) % 3 !== 0),
    results: (st) => resultsHtml(st, f),
    nextIn: PARTY.resultsSeconds, nextText: (n) => `Back to the paddock in ${n} · ENTER now`,
    onNext: () => { if (mode === 'results') showLobby(); },
  });
  rs.hold(true); rs.shot('gate'); rs.director.auto = true;
  mode = 'gate'; countdown = PARTY.countdown;
  $('lobby').hidden = true;
  for (const [pid, stall] of Object.entries(field.seats)) {
    send(pid, { t: 'start', stall, cloth: CLOTH[stall], ink: ink(stall), race, countdown, field: field.entries.map((e, i) => ({ stall: i, name: e.horse.name, rider: e.rider })) });
  }
}

function resultsHtml(st, field) {
  const w = st.runners.find((x) => x.place === 1);
  const owners = new Map(Object.entries(field.seats).map(([pid, stall]) => [stall, party.players.find((p) => p.pid === pid)]));
  const rows = st.runners.slice().sort((a, b) => a.place - b.place).map((r) => {
    const p = owners.get(r.id);
    const gap = r.place === 1 ? fmtTime(r.finishTime) : `+${(r.finishTime - w.finishTime).toFixed(2)}`;
    return `<div class="row ${p ? 'rider' : ''}"><span class="p">${r.place}</span><span class="n" style="background:${CLOTH[r.id]};color:${ink(r.id)}">${r.id + 1}</span>
      <span class="nm">${esc(r.name)}${p ? `<em>${esc(p.owner)}</em>` : ''}</span><span class="tm">${gap}</span></div>`;
  }).join('');
  const wp = owners.get(w.id);
  return `<h2>${wp ? `${esc(wp.owner.toUpperCase())} WINS!` : 'RESULT'}</h2>${rows}<div id="next"></div>`;
}

function sendResults(st) {
  mode = 'results';
  const res = party.results(field, st);
  for (const [pid, r] of Object.entries(res.byPlayer)) send(pid, { t: 'result', ...r, race: field.race });
}

let sweepClock = 1;
function tick(dt) {
  sweepClock -= dt; if (sweepClock <= 0) { sweepClock = 1; sweep(); }
  if (mode === 'gate') {
    countdown -= dt;
    const el = $('countdown');
    el.hidden = false; el.textContent = countdown > PARTY.countdown - 1 ? 'IN THE GATE' : countdown > 0 ? Math.ceil(countdown) : 'GO!';
    if (countdown <= 0) {
      rs.hold(false); mode = 'race'; sendAll({ t: 'go' });
      setTimeout(() => { $('countdown').hidden = true; }, 700);
    }
  }
  if (mode === 'race' && rc && rc.state.done) sendResults(rc.state);
  if (mode === 'race' && rc) {
    panelClock -= dt;
    if (panelClock <= 0) {
      panelClock = 1 / PARTY.panelHz;
      const map = rc.state.runners.map((r) => [Math.round(r.s * 10) / 10, Math.round(r.d * 10) / 10]);
      for (const [pid, stall] of Object.entries(field.seats)) {
        const p = rc.panel(stall), r = rc.state.runners[stall];
        send(pid, { t: 'panel', breath: +p.breath.toFixed(3), meter: +p.meter.toFixed(3), strength: +p.strength.toFixed(3), inZone: p.inZone, held: p.held,
          position: p.position, toGo: Math.round(p.toGo), finished: r.finished, place: r.place, map, startS: rs.track.startS });
      }
    }
  }
}

// ---------- keys and clicks ----------
window.addEventListener('keydown', (e) => {
  if (!rs) return;
  if (e.key === 'Enter') { if (mode === 'lobby') startRace(); else if (mode === 'results') showLobby(); }
  else if ((e.key === 'n' || e.key === 'N') && mode === 'lobby') { party.pickRace(); changed(); }
  else if (e.key === 'c' || e.key === 'C') rs.director.next();
  else if (e.key === 'a' || e.key === 'A') rs.director.auto = !rs.director.auto;
  else if (e.key === 'h' || e.key === 'H') $('hud').classList.toggle('hidden');
});
$('view').addEventListener('click', () => rs && rs.director.next());
$('lbRace').addEventListener('click', () => { if (mode === 'lobby') { party.pickRace(); changed(); } });
$('lbFoot').addEventListener('click', () => { if (mode === 'lobby') startRace(); });

// ---------- start ----------
(async () => {
  rs = await createRaceScene({ params, modelUrl: '../assets/models/racehorse_jockey.glb', gateUrl: '../assets/models/starting_gate.glb', fieldSize: 8 });
  await openRoom();
  $('loading').remove();
  drawQr(); showLobby();
  let last = performance.now();
  const loop = (now) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; tick(dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  rs.run();
  window.__tv = { party, get mode() { return mode; }, get code() { return code; }, get race() { return rc; }, get field() { return field; }, scene: rs, startRace, showLobby,
    advance(seconds, step = 1 / 30) { for (let t = 0; t < seconds; t += step) { tick(step); rs.frame(step, false); } rs.frame(0.0001); } };
  window.__tv.ready = true;
})().catch((err) => { const l = $('loading'); if (l) l.textContent = `Could not open race night: ${err.message}`; console.error(err); });
