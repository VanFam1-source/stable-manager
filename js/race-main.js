// Race look test: wires the sim, the world, the horses and the director together.
import * as THREE from 'three';
import { TRACK, HORSES, CLOTH, SIM, ART } from './data.js';
import { makeTrack } from './track.js';
import { createRace } from './race-sim.js';
import { buildWorld } from './world.js';
import { loadHorseModel, createHorseView, createDust } from './horses.js';
import { createDirector } from './director.js';
import { setupLook } from './look.js';
import { dressCourse } from './dressing.js';
import { createRecorder, createCaller, marginText, finishMargin } from './broadcast.js';

const params = new URLSearchParams(location.search);
const replayOn = params.get('replay') !== '0';
const showFps = params.get('fps') === '1';
const $ = (id) => document.getElementById(id);

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Number(params.get('dpr')) || 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 6000);
const look = setupLook(renderer, scene, camera, params.get('quality') || 'high');

const track = makeTrack(TRACK);
const world = buildWorld(scene, track);
const director = createDirector(camera, track);
const dressing = dressCourse(world, track);
const dust = createDust(scene, ART.dustPerHorse, HORSES.length);

const recorder = createRecorder(HORSES.length, 14, SIM.dt);
const caller = createCaller(TRACK.raceLength);
// phase: live -> replay (slow motion of the finish) -> photo (finish-line still) -> results -> next race.
let phase = 'live', phaseT = 0, replayT = 0, display = null, callTimer = 0;
let race, views = [], seed = Number(params.get('seed')) || (Date.now() % 100000), paused = false, acc = 0, resultsShown = false;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); look.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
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
  recorder.clear(); caller.reset(); setPhase('live'); say('');
  world.userData.gate.visible = true;
  if (gateOpen) { gateOpen.stop(); gateOpen.reset(); gateOpen.play(); gateOpen.paused = true; }
  director.reset();
  const u = new URL(location.href); u.searchParams.set('seed', seed); history.replaceState(null, '', u);
}

function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }

function showResults(st) {
  const rows = st.runners.slice().sort((a, b) => a.place - b.place).map((r) => {
    const gap = r.place === 1 ? fmt(r.finishTime) : `+${(r.finishTime - st.runners.find((x) => x.place === 1).finishTime).toFixed(2)}`;
    return `<div class="row"><span class="p">${r.place}</span><span class="n" style="background:${CLOTH[r.id]};color:${r.id === 1 || r.id === 3 ? '#111' : '#fff'}">${r.id + 1}</span><span class="nm">${r.name}</span><span class="tm">${gap}</span></div>`;
  }).join('');
  $('results').innerHTML = `<h2>RESULT</h2>${rows}<div id="next"></div>`; $('results').hidden = false;
}

const tmpV = new THREE.Vector3();
let lastToteDraw = -1;

function syncViews(dt, runners) {
  for (const v of views) {
    const r = runners[v.idx];
    const p = track.place(r.s, r.d);
    v.group.position.set(p.x, 0, p.z);
    v.group.rotation.y = Math.atan2(p.hx, p.hz);
    v.group.rotation.z = p.curve ? -0.05 * Math.min(1, r.speed / 15) : 0; // lean into the turn
    // Leg speed follows ground speed; standing horses idle in the first frame.
    const toGo = track.raceLength - (r.prog ?? race.state.runners[v.idx].prog);
    v.update(r.speed, phase === 'photo' ? 0 : dt, toGo < ART.whipFrom && toGo > -20 && (v.idx + Math.floor(race.state.t / 3)) % 3 !== 0);
    if (phase !== 'photo' && r.speed > 6 && Math.random() < dt * r.speed * 0.9) dust.emit(p.x, p.z, p.hx, p.hz, r.speed);
  }
  dust.update(dt);
}

function updateHud() {
  const st = race.state;
  st.order.forEach((r, i) => {
    const c = chips[r.id]; c.style.transform = `translateX(${i * 5.4}vh)`; c.querySelector('.pos').textContent = i + 1;
  });
  const lead = st.order[0];
  const toGo = Math.max(0, track.raceLength - lead.prog);
  $('togo').textContent = lead.finished ? 'FINISH' : `${Math.ceil(toGo / 10) * 10}m`;
  $('time').textContent = fmt(lead.finished ? lead.finishTime : st.t);
  $('shot').textContent = `CAM · ${director.shot.toUpperCase()}${director.auto ? '' : ' (manual)'}${showFps ? `  ·  ${fps.toFixed(0)} FPS` : ''}`;
  if (Math.floor(st.t * 2) !== lastToteDraw) {
    lastToteDraw = Math.floor(st.t * 2);
    world.userData.tote.draw(st.order.map((r) => r.id), CLOTH, fmt(lead.finished ? lead.finishTime : st.t));
  }
  // Name tags only on the closer shots, to keep the frame clean.
  const showTags = phase === 'live' && ['side', 'head', 'finish'].includes(director.shot) && !lead.finished;
  for (const v of views) {
    const el = tagEls[v.idx];
    if (!showTags) { el.style.display = 'none'; continue; }
    tmpV.set(v.group.position.x, 3.1, v.group.position.z).project(camera);
    const on = tmpV.z < 1 && Math.abs(tmpV.x) < 1 && Math.abs(tmpV.y) < 1;
    el.style.display = on ? 'block' : 'none';
    if (on) { el.style.left = `${(tmpV.x * 0.5 + 0.5) * window.innerWidth}px`; el.style.top = `${(-tmpV.y * 0.5 + 0.5) * window.innerHeight}px`; }
  }
  if (phase === 'results' && !resultsShown) { resultsShown = true; showResults(st); }
  if (phase === 'results' && $('next')) $('next').textContent = `Next race in ${Math.max(0, Math.ceil(12 - phaseT))}  ·  press R for a new one now`;
  if (phase === 'photo') {
    const w = winner(), s2 = second();
    $('photo').innerHTML = `<b>PHOTO FINISH</b><span>${w.id + 1} ${w.name} wins by ${marginText(finishMargin(w, s2, track.raceLength))}</span>`;
  }
}

// Modelled starting gate (Blender prop). Stalls run along its X at 1 m pitch, horses face +Z.
let gateMixer = null, gateOpen = null;
async function loadGate() {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync('../assets/models/starting_gate.glb');
  const holder = world.userData.gate;
  holder.clear(); holder.scale.set(1, 1, 1);
  const g = gltf.scene;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Stand it across the track at the start, centred on the eight starting lanes.
  const centre = SIM.laneStart + SIM.laneGap * (HORSES.length - 1) / 2;
  const p = track.place(track.startS, centre);
  holder.position.set(p.x, 0, p.z);
  // Face the running direction; the model's stall 1 sits at -X, which we put on the rail side.
  holder.rotation.y = Math.atan2(p.hx, p.hz);
  g.scale.x = -1; // mirror so stall 1 is nearest the inside rail
  g.scale.x *= SIM.laneGap / 1.0; // stretch stall pitch to our lane gap
  holder.add(g);
  gateMixer = new THREE.AnimationMixer(g);
  gateOpen = gateMixer.clipAction(gltf.animations.find((a) => a.name === 'open'));
  gateOpen.setLoop(THREE.LoopOnce); gateOpen.clampWhenFinished = true;
}

function setPhase(p) {
  phase = p; phaseT = 0;
  document.body.classList.toggle('replay', p === 'replay');
  document.body.classList.toggle('photo', p === 'photo');
  for (const post of world.userData.finishPosts || []) post.visible = p !== 'photo'; // keep the line camera's view clear
  if (p === 'replay') { const w = winner(); replayT = w.finishTime - 5.5; stinger(); }
  if (p === 'photo') stinger();
}
function winner() { return race.state.runners.find((r) => r.place === 1); }
function second() { return race.state.runners.find((r) => r.place === 2); }

let sayTimer = 0;
function say(text) { const el = $('call'); if (!text) { el.classList.remove('on'); return; } el.textContent = text; el.classList.add('on'); sayTimer = 6; }
function stinger() { const el = $('stinger'); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); }

const camTmp = new THREE.Vector3();
// Manual cameras for the replay and the photo.
function replayCamera(runners) {
  const w = winner(), r = runners[w.id];
  const p = track.place(r.s, r.d);
  const a = track.place(r.s + 3, -9);
  camera.position.lerp(camTmp.set(a.x, 1.7, a.z), phaseT < 0.05 ? 1 : 0.08);
  camera.lookAt(p.x + p.hx * 2, 1.3, p.z + p.hz * 2);
  if (camera.fov !== 30) { camera.fov = 30; camera.updateProjectionMatrix(); }
  return p;
}
function photoCamera() {
  const a = track.place(track.finishS, -7), b = track.place(track.finishS, track.width * 0.35);
  camera.position.set(a.x, 1.5, a.z); camera.lookAt(b.x, 1.1, b.z);
  if (camera.fov !== 24) { camera.fov = 24; camera.updateProjectionMatrix(); }
  return b;
}

function frame(dt, draw = true) {
  const live = !paused;
  if (live) {
    acc += dt;
    while (acc >= SIM.dt) {
      race.step(SIM.dt); acc -= SIM.dt;
      if (!race.state.done || race.state.t - race.state.doneAt < 1) recorder.push(race.state.t, race.state.runners);
    }
    if (race.state.t > 4 && director.shot !== 'gate') world.userData.gate.visible = false; // the gate is towed away off camera
    phaseT += dt;
    if (gateMixer) { if (gateOpen.paused && race.state.t > 0.05) gateOpen.paused = false; gateMixer.update(dt); }
    const line = caller.update(race.state); if (line) say(line);
    sayTimer -= dt; if (sayTimer < 0 && phase === 'live' && !race.state.order[0].finished) say('');
    if (phase === 'live' && race.state.done && race.state.t - race.state.doneAt > 1) setPhase(replayOn ? 'replay' : 'results');
    else if (phase === 'replay') { replayT += dt * 0.35; if (replayT > winner().finishTime + 0.9) setPhase('photo'); }
    else if (phase === 'photo' && phaseT > 4.5) setPhase('results');
    else if (phase === 'results' && phaseT > 12) newRace((seed * 7 + 13) % 100000);
  }
  let focus;
  if (phase === 'replay' || phase === 'photo') {
    display = recorder.at(phase === 'photo' ? winner().finishTime : replayT);
    focus = phase === 'photo' ? photoCamera() : replayCamera(display);
  } else {
    display = race.state.runners;
    const pk = director.update(race.state, paused ? 0 : dt);
    focus = pk.mid;
  }
  // The sun's shadow box follows the action.
  look.follow(focus.x, focus.z);
  const toGo = track.raceLength - race.state.order[0].prog;
  dressing.tick(performance.now() / 1000, race.state.order[0].finished ? 0.6 : Math.max(0, Math.min(1, 1 - toGo / 450)));
  syncViews(paused ? 0 : (phase === 'replay' ? dt * 0.35 : dt), display);
  if (!draw) return;
  updateHud();
  look.render();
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
  get state() { return race.state; }, director, get fps() { return fps; }, get phase() { return phase; },
  advance(seconds, step = 1 / 30) { for (let t = 0; t < seconds; t += step) frame(step, false); frame(0.0001); },
  shot(name) { director.auto = false; director.cut(name); frame(0.001); },
  renderer,
};

(async () => {
  const base = await loadHorseModel('../assets/models/racehorse_jockey.glb');
  await loadGate().catch((e) => console.warn('gate model not loaded, keeping the box gate', e));
  views = HORSES.map((h, i) => { const v = createHorseView(base, h, i); scene.add(v.group); return v; });
  newRace(seed);
  $('loading').remove();
  if (params.get('t')) window.__race.advance(Number(params.get('t')));
  if (params.get('cam')) window.__race.shot(params.get('cam'));
  window.__race.ready = true;
  requestAnimationFrame((t) => { last = t; loop(t); });
})().catch((err) => { $('loading').textContent = `Could not load: ${err.message}`; console.error(err); });
