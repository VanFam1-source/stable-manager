// Race look test: wires the sim, the world, the horses and the director together.
import * as THREE from 'three';
import { TRACK, HORSES, CLOTH, SIM, ART } from './data.js';
import { makeTrack } from './track.js';
import { createRace } from './race-sim.js';
import { buildWorld } from './world.js';
import { loadHorseModel, createHorseView, createDust } from './horses.js';
import { createDirector } from './director.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Number(params.get('dpr')) || 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#cfe2ee', 220, 1250);
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 4000);

// Light: warm afternoon sun with a sky fill.
scene.add(new THREE.HemisphereLight('#dcecff', '#5b6b3a', 1.1));
const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(ART.shadowMapSize, ART.shadowMapSize);
const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 260;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(-0.55, 0.75, 0.38).normalize(); // sun behind the stand's left shoulder

const track = makeTrack(TRACK);
const world = buildWorld(scene, track);
const director = createDirector(camera, track);
const dust = createDust(scene, ART.dustPerHorse, HORSES.length);

let race, views = [], seed = Number(params.get('seed')) || (Date.now() % 100000), paused = false, acc = 0, resultsShown = false;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// Running-order chips along the top.
const orderEl = $('order');
const chips = HORSES.map((h, i) => {
  const c = document.createElement('div'); c.className = 'chip';
  c.style.background = CLOTH[i]; c.style.color = (i === 1 || i === 3) ? '#111' : '#fff';
  c.innerHTML = `${i + 1}<span class="pos"></span>`; orderEl.appendChild(c); return c;
});

// Name tags that float above the horses in some shots.
const tagEls = HORSES.map((h, i) => {
  const t = document.createElement('div'); t.className = 'tag';
  t.style.background = CLOTH[i]; t.style.color = (i === 1 || i === 3) ? '#111' : '#fff';
  t.textContent = `${i + 1} ${h.name}`; $('names').appendChild(t); return t;
});

function newRace(s) {
  seed = s; race = createRace(track, HORSES, seed, SIM);
  resultsShown = false; $('results').hidden = true;
  world.userData.gate.visible = true;
  director.reset();
  for (const v of views) v.action.time = (v.idx * 0.37) % v.clipDuration;
  const u = new URL(location.href); u.searchParams.set('seed', seed); history.replaceState(null, '', u);
}

function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }

function showResults(st) {
  const rows = st.runners.slice().sort((a, b) => a.place - b.place).map((r) => {
    const gap = r.place === 1 ? fmt(r.finishTime) : `+${(r.finishTime - st.runners.find((x) => x.place === 1).finishTime).toFixed(2)}`;
    return `<div class="row"><span class="p">${r.place}</span><span class="n" style="background:${CLOTH[r.id]};color:${r.id === 1 || r.id === 3 ? '#111' : '#fff'}">${r.id + 1}</span><span class="nm">${r.name}</span><span class="tm">${gap}</span></div>`;
  }).join('');
  $('results').innerHTML = `<h2>RESULT</h2>${rows}`; $('results').hidden = false;
}

const tmpV = new THREE.Vector3();
let lastToteDraw = -1;

function syncViews(dt) {
  const st = race.state;
  for (const v of views) {
    const r = st.runners[v.idx];
    const p = track.place(r.s, r.d);
    v.group.position.set(p.x, 0, p.z);
    v.group.rotation.y = Math.atan2(p.hx, p.hz);
    v.group.rotation.z = p.curve ? -0.05 * Math.min(1, r.speed / 15) : 0; // lean into the turn
    // Leg speed follows ground speed; standing horses idle in the first frame.
    v.action.timeScale = r.speed > 0.5 ? (r.speed / ART.strideLength) * v.clipDuration / ART.clipStrides : 0;
    v.mixer.update(dt);
    const phase = (v.action.time / v.clipDuration) * Math.PI * 2 * ART.clipStrides;
    v.jockey.position.y = 1.28 + Math.sin(phase * 2) * 0.035 * Math.min(1, r.speed / 10);
    v.jockey.rotation.x = Math.sin(phase * 2 + 1) * 0.04;
    if (r.speed > 6 && Math.random() < dt * r.speed * 0.9) dust.emit(p.x, p.z, p.hx, p.hz, r.speed);
  }
  dust.update(dt);
}

function updateHud() {
  const st = race.state;
  st.order.forEach((r, i) => {
    const c = chips[r.id]; c.style.order = i; c.querySelector('.pos').textContent = i + 1;
  });
  const lead = st.order[0];
  const toGo = Math.max(0, track.raceLength - lead.prog);
  $('togo').textContent = lead.finished ? 'FINISH' : `${Math.ceil(toGo / 10) * 10}m`;
  $('time').textContent = fmt(lead.finished ? lead.finishTime : st.t);
  $('shot').textContent = `CAM · ${director.shot.toUpperCase()}${director.auto ? '' : ' (manual)'}`;
  if (Math.floor(st.t * 2) !== lastToteDraw) {
    lastToteDraw = Math.floor(st.t * 2);
    world.userData.tote.draw(st.order.map((r) => r.id), CLOTH, fmt(lead.finished ? lead.finishTime : st.t));
  }
  // Name tags only on the closer shots, to keep the frame clean.
  const showTags = ['side', 'head', 'finish'].includes(director.shot) && !lead.finished;
  for (const v of views) {
    const el = tagEls[v.idx];
    if (!showTags) { el.style.display = 'none'; continue; }
    tmpV.set(v.group.position.x, 3.1, v.group.position.z).project(camera);
    const on = tmpV.z < 1 && Math.abs(tmpV.x) < 1 && Math.abs(tmpV.y) < 1;
    el.style.display = on ? 'block' : 'none';
    if (on) { el.style.left = `${(tmpV.x * 0.5 + 0.5) * window.innerWidth}px`; el.style.top = `${(-tmpV.y * 0.5 + 0.5) * window.innerHeight}px`; }
  }
  if (st.done && !resultsShown && st.t - st.doneAt > 1.5) { resultsShown = true; showResults(st); }
}

function frame(dt, draw = true) {
  if (!paused) {
    acc += dt;
    while (acc >= SIM.dt) { race.step(SIM.dt); acc -= SIM.dt; }
    if (race.state.t > 4 && director.shot !== 'gate') world.userData.gate.visible = false; // the gate is towed away off camera
    if (race.state.done && race.state.t - race.state.doneAt > SIM.runOut) newRace((seed * 7 + 13) % 100000);
  }
  const pk = director.update(race.state, paused ? 0 : dt);
  // The sun's shadow box follows the action.
  sun.target.position.set(pk.mid.x, 0, pk.mid.z);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 150);
  syncViews(paused ? 0 : dt);
  if (!draw) return;
  updateHud();
  renderer.render(scene, camera);
}

let last = performance.now(), frames = 0, fpsT = 0, fps = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  frames++; fpsT += dt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  frame(dt);
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'c' || e.key === 'C') director.next();
  else if (e.key === 'a' || e.key === 'A') director.auto = !director.auto;
  else if (e.key === 'r' || e.key === 'R') newRace((Math.random() * 100000) | 0);
  else if (e.key === ' ') paused = !paused;
  else if (e.key === 'h' || e.key === 'H') { $('hud').classList.toggle('hidden'); $('help').hidden = !$('help').hidden; }
});
// Tap or click anywhere: next camera (handy on a TV remote or phone).
canvas.addEventListener('click', () => director.next());

// Test hooks: fast-forward and inspect without the DOM driving anything.
window.__race = {
  get state() { return race.state; }, director, get fps() { return fps; },
  advance(seconds, step = 1 / 30) { for (let t = 0; t < seconds; t += step) frame(step, false); frame(0.0001); },
  shot(name) { director.auto = false; director.cut(name); frame(0.001); },
  renderer,
};

(async () => {
  const base = await loadHorseModel('../assets/models/horse.glb');
  views = HORSES.map((h, i) => { const v = createHorseView(base, h, i); scene.add(v.group); return v; });
  newRace(seed);
  $('loading').remove();
  if (params.get('t')) window.__race.advance(Number(params.get('t')));
  if (params.get('cam')) window.__race.shot(params.get('cam'));
  window.__race.ready = true;
  requestAnimationFrame((t) => { last = t; loop(t); });
})().catch((err) => { $('loading').textContent = `Could not load: ${err.message}`; console.error(err); });
