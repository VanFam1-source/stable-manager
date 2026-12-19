// Race look test: eight placeholder horses on the look-test sim, round after round.
// The scene itself (course, horses, cameras, broadcast) is js/race-scene.js, shared with race night.
import { HORSES, SIM, TRACK } from './data.js';
import { createRace } from './race-sim.js';
import { createRaceScene } from './race-scene.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
let seed = Number(params.get('seed')) || (Date.now() % 100000);
let rs = null;

function newRace(s) {
  seed = s;
  rs.start({
    makeRace: (track) => createRace(track, HORSES, seed, SIM),
    looks: HORSES, distance: TRACK.raceLength,
    title: 'LAKEFRONT STAKES', meta: '7 FURLONGS · DIRT · LOOK TEST',
    nextIn: 12, nextText: (n) => `Next race in ${n}  ·  press R for a new one now`,
    onNext: () => newRace((seed * 7 + 13) % 100000),
  });
  const u = new URL(location.href); u.searchParams.set('seed', seed); history.replaceState(null, '', u);
}

window.addEventListener('keydown', (e) => {
  if (!rs) return;
  if (e.key === 'c' || e.key === 'C') rs.director.next();
  else if (e.key === 'a' || e.key === 'A') rs.director.auto = !rs.director.auto;
  else if (e.key === 'r' || e.key === 'R') newRace((Math.random() * 100000) | 0);
  else if (e.key === ' ') rs.paused = !rs.paused;
  else if (e.key === 'h' || e.key === 'H') { $('hud').classList.toggle('hidden'); $('help').hidden = !$('help').hidden; }
});
// Tap or click anywhere: next camera (handy on a TV remote or phone).
$('view').addEventListener('click', () => rs && rs.director.next());

(async () => {
  rs = await createRaceScene({
    params,
    modelUrl: '../assets/models/racehorse_jockey.glb',
    gateUrl: '../assets/models/starting_gate.glb',
    fieldSize: HORSES.length,
  });
  // Test hooks: fast-forward and inspect without the DOM driving anything.
  window.__race = {
    get state() { return rs.race.state; }, director: rs.director, get fps() { return rs.fps; }, get phase() { return rs.phase; },
    advance: rs.advance, shot: rs.shot, renderer: rs.renderer,
  };
  newRace(seed);
  $('loading').remove();
  if (params.get('t')) rs.advance(Number(params.get('t')));
  if (params.get('cam')) rs.shot(params.get('cam'));
  window.__race.ready = true;
  rs.run();
})().catch((err) => { $('loading').textContent = `Could not load: ${err.message}`; console.error(err); });
