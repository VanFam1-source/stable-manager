// The TV race scene: course, modelled horses, broadcast cameras, race call, replay, photo finish
// and results. Draws any race object with the shared runner shape (look-test js/race-sim.js or the
// real js/stable-race.js); owns no rules. Used by the look test (js/race-main.js) and race night
// (js/tv-main.js). Expects the overlay markup of race/index.html (ids topbar, order, clock, ...).
import * as THREE from 'three';
import { TRACK, CLOTH, SIM, ART } from './data.js';
import { makeTrack } from './track.js';
import { buildWorld } from './world.js';
import { loadHorseModel, createHorseView, createDust } from './horses.js';
import { createDirector } from './director.js';
import { setupLook } from './look.js';
import { dressCourse } from './dressing.js';
import { createRecorder, createCaller, marginText, finishMargin } from './broadcast.js';
import { grassTexture } from './textures.js';

const $ = (id) => document.getElementById(id);
const ink = (i) => (i === 1 || i === 3 ? '#111' : '#fff');
export const fmtTime = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };

// opts: { params (URLSearchParams), modelUrl, gateUrl, fieldSize }
export async function createRaceScene(opts) {
  const params = opts.params;
  const replayOn = params.get('replay') !== '0';
  const showFps = params.get('fps') === '1';
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Number(params.get('dpr')) || 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 6000);
  const look = setupLook(renderer, scene, camera, params.get('quality') || 'high');

  // One track object for the whole evening. Its shape never changes; only where the start sits
  // (startS, raceLength) moves with the race distance, so setDistance() updates it in place.
  const track = makeTrack(TRACK);
  const world = buildWorld(scene, track);
  const director = createDirector(camera, track);
  const dressing = dressCourse(world, track);
  const fieldSize = opts.fieldSize || 8;
  const dust = createDust(scene, ART.dustPerHorse, fieldSize);

  let recorder = createRecorder(fieldSize, 14, SIM.dt);
  let caller = createCaller(track.raceLength);
  // phase: live -> replay (slow motion of the finish) -> photo (finish-line still) -> results.
  let phase = 'idle', phaseT = 0, replayT = 0, display = null;
  let race = null, cur = null, views = [], viewLooks = null, paused = false, acc = 0, resultsShown = false;
  let chips = [], tagEls = [];

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); look.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  const base = await loadHorseModel(opts.modelUrl);
  await loadGate().catch((e) => console.warn('gate model not loaded, keeping the box gate', e));

  // The course is built as dirt; turf races lay grass on the racing strip (same trick as the phone's 3D race).
  let strip = null, grass = null;
  function setSurface(surface) {
    if (!strip) {
      strip = [];
      world.traverse((o) => { if (o.isMesh && o.material && o.material.vertexColors && o.geometry.attributes.color) strip.push({ m: o.material, map: o.material.map, ns: o.material.normalScale.clone() }); });
    }
    if (surface === 'turf' && !grass) { grass = grassTexture('#4c9a3c', '#438a34'); grass.repeat.set(1, 1); }
    for (const x of strip) {
      x.m.map = surface === 'turf' ? grass : x.map;
      if (surface === 'turf') x.m.normalScale.set(0.4, 0.4); else x.m.normalScale.copy(x.ns);
      x.m.needsUpdate = true;
    }
  }

  function setDistance(m) {
    const t = makeTrack({ ...TRACK, raceLength: m });
    track.startS = t.startS; track.raceLength = t.raceLength;
    placeGate();
  }

  // Chips along the top and name tags over the horses, one per stall.
  function buildOverlay(looks) {
    const orderEl = $('order'), names = $('names');
    orderEl.innerHTML = ''; names.innerHTML = '';
    chips = looks.map((h, i) => {
      const c = document.createElement('div'); c.className = 'chip' + (h.mine ? ' mine' : '');
      c.style.background = CLOTH[i]; c.style.color = ink(i);
      c.innerHTML = `${i + 1}<span class="pos"></span>`; orderEl.appendChild(c); return c;
    });
    tagEls = looks.map((h, i) => {
      const t = document.createElement('div'); t.className = 'tag' + (h.mine ? ' mine' : '');
      t.style.background = CLOTH[i]; t.style.color = ink(i);
      t.textContent = h.tag || `${i + 1} ${h.name}`; names.appendChild(t); return t;
    });
  }

  function buildViews(looks) {
    for (const v of views) {
      scene.remove(v.group);
      v.group.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }); });
    }
    views = looks.map((h, i) => { const v = createHorseView(base, h, i); scene.add(v.group); return v; });
    viewLooks = looks;
  }

  // cfg: { makeRace(track) -> race, looks: [{name, coat, ..., tag?, mine?}], distance, title, meta,
  //        driving(r, idx, t, toGo)?, results(state)? -> html, onResults(state)?, nextIn? seconds }
  function start(cfg) {
    cur = cfg;
    setDistance(cfg.distance || TRACK.raceLength);
    setSurface(cfg.surface || 'dirt');
    race = cfg.makeRace(track);
    if (viewLooks !== cfg.looks) buildViews(cfg.looks);
    buildOverlay(cfg.looks);
    $('title').innerHTML = `<span class="race-name">${cfg.title || ''}</span><span class="race-meta">${cfg.meta || ''}</span>`;
    resultsShown = false; $('results').hidden = true;
    recorder = createRecorder(cfg.looks.length, 14, SIM.dt);
    caller = createCaller(track.raceLength);
    acc = 0; setPhase('live'); say('');
    world.userData.gate.visible = true;
    if (gateOpen) { gateOpen.stop(); gateOpen.reset(); gateOpen.play(); gateOpen.paused = true; }
    director.reset();
    return race;
  }
  // Hold the race in the gate (TV countdown): frames draw but the sim doesn't step.
  let holding = false;
  function hold(on) { holding = !!on; }

  function showResults(st) {
    let html = cur.results ? cur.results(st) : null;
    if (!html) {
      const w = st.runners.find((x) => x.place === 1);
      const rows = st.runners.slice().sort((a, b) => a.place - b.place).map((r) => {
        const gap = r.place === 1 ? fmtTime(r.finishTime) : `+${(r.finishTime - w.finishTime).toFixed(2)}`;
        return `<div class="row"><span class="p">${r.place}</span><span class="n" style="background:${CLOTH[r.id]};color:${ink(r.id)}">${r.id + 1}</span><span class="nm">${r.name}</span><span class="tm">${gap}</span></div>`;
      }).join('');
      html = `<h2>RESULT</h2>${rows}<div id="next"></div>`;
    }
    $('results').innerHTML = html; $('results').hidden = false;
    if (cur.onResults) cur.onResults(st);
  }

  const tmpV = new THREE.Vector3();
  let lastToteDraw = -1;

  function defaultDriving(r, idx, t, toGo) { return toGo < ART.whipFrom && toGo > -20 && (idx + Math.floor(t / 3)) % 3 !== 0; }

  function syncViews(dt, runners) {
    const t = race.state.t;
    for (const v of views) {
      const r = runners[v.idx], live = race.state.runners[v.idx];
      const p = track.place(r.s, r.d);
      v.group.position.set(p.x, 0, p.z);
      v.group.rotation.y = Math.atan2(p.hx, p.hz);
      v.group.rotation.z = p.curve ? -0.05 * Math.min(1, r.speed / 15) : 0; // lean into the turn
      const toGo = track.raceLength - (r.prog ?? live.prog);
      const driving = (cur.driving || defaultDriving)(live, v.idx, t, toGo);
      v.update(r.speed, phase === 'photo' ? 0 : dt, driving);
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
    $('time').textContent = fmtTime(lead.finished ? lead.finishTime : st.t);
    $('shot').textContent = `CAM · ${director.shot.toUpperCase()}${director.auto ? '' : ' (manual)'}${showFps ? `  ·  ${fps.toFixed(0)} FPS` : ''}`;
    if (Math.floor(st.t * 2) !== lastToteDraw) {
      lastToteDraw = Math.floor(st.t * 2);
      world.userData.tote.draw(st.order.map((r) => r.id), CLOTH, fmtTime(lead.finished ? lead.finishTime : st.t));
    }
    // Name tags only on the closer shots, to keep the frame clean.
    const showTags = phase === 'live' && ['side', 'head', 'finish', 'gate'].includes(director.shot) && !lead.finished;
    for (const v of views) {
      const el = tagEls[v.idx];
      if (!showTags) { el.style.display = 'none'; continue; }
      tmpV.set(v.group.position.x, 3.1, v.group.position.z).project(camera);
      const on = tmpV.z < 1 && Math.abs(tmpV.x) < 1 && Math.abs(tmpV.y) < 1;
      el.style.display = on ? 'block' : 'none';
      if (on) { el.style.left = `${(tmpV.x * 0.5 + 0.5) * window.innerWidth}px`; el.style.top = `${(-tmpV.y * 0.5 + 0.5) * window.innerHeight}px`; }
    }
    if (phase === 'results' && !resultsShown) { resultsShown = true; showResults(st); }
    if (phase === 'results' && $('next') && cur.nextIn) $('next').textContent = cur.nextText ? cur.nextText(Math.max(0, Math.ceil(cur.nextIn - phaseT))) : '';
    if (phase === 'photo') {
      const w = winner(), s2 = second();
      $('photo').innerHTML = `<b>PHOTO FINISH</b><span>${w.id + 1} ${w.name} wins by ${marginText(finishMargin(w, s2, track.raceLength))}</span>`;
    }
  }

  // Modelled starting gate (Blender prop). Stalls run along its X at 1.5 m pitch, stall 1 at +X, horses face +Z.
  let gateMixer = null, gateOpen = null, gateModel = null;
  async function loadGate() {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(opts.gateUrl);
    const holder = world.userData.gate;
    holder.clear(); holder.scale.set(1, 1, 1);
    const g = gltf.scene;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.scale.x = SIM.laneGap / 1.5; // match stall pitch to our lane gap (1 when laneGap is 1.5)
    holder.add(g);
    gateModel = g;
    placeGate();
    gateMixer = new THREE.AnimationMixer(g);
    gateOpen = gateMixer.clipAction(gltf.animations.find((a) => a.name === 'open'));
    gateOpen.setLoop(THREE.LoopOnce); gateOpen.clampWhenFinished = true;
  }
  // Stand the gate across the track at the start, centred on the eight starting lanes, facing the running direction.
  function placeGate() {
    if (!gateModel) return;
    const holder = world.userData.gate;
    const centre = SIM.laneStart + SIM.laneGap * (fieldSize - 1) / 2;
    const p = track.place(track.startS, centre);
    holder.position.set(p.x, 0, p.z);
    holder.rotation.y = Math.atan2(p.hx, p.hz);
  }

  function setPhase(p) {
    phase = p; phaseT = 0;
    document.body.classList.toggle('replay', p === 'replay');
    document.body.classList.toggle('photo', p === 'photo');
    for (const post of world.userData.finishPosts || []) post.visible = p !== 'photo'; // keep the line camera's view clear
    if (p === 'replay') { const w = winner(); replayT = w.finishTime - 5.5; stinger(); }
    if (p === 'photo') stinger();
    if (opts.onPhase) opts.onPhase(p);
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
    if (!race) return;
    const live = !paused;
    if (live) {
      if (!holding) {
        acc += dt;
        while (acc >= SIM.dt) {
          race.step(SIM.dt); acc -= SIM.dt;
          if (!race.state.done || race.state.t - race.state.doneAt < 1) recorder.push(race.state.t, race.state.runners);
        }
      }
      if (race.state.t > 4 && director.shot !== 'gate') world.userData.gate.visible = false; // the gate is towed away off camera
      phaseT += dt;
      if (gateMixer) { if (gateOpen.paused && race.state.t > 0.05) gateOpen.paused = false; gateMixer.update(dt); }
      if (!holding) { const line = caller.update(race.state); if (line) say(line); }
      sayTimer -= dt; if (sayTimer < 0 && phase === 'live' && !race.state.order[0].finished) say('');
      if (phase === 'live' && race.state.done && race.state.t - race.state.doneAt > 1) setPhase(replayOn ? 'replay' : 'results');
      else if (phase === 'replay') { replayT += dt * 0.35; if (replayT > winner().finishTime + 0.9) setPhase('photo'); }
      else if (phase === 'photo' && phaseT > 4.5) setPhase('results');
      else if (phase === 'results' && cur.nextIn && phaseT > cur.nextIn && cur.onNext) { const f = cur.onNext; cur.onNext = null; f(); }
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

  let last = performance.now(), frames = 0, fpsT = 0, fps = 0, running = false;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frames++; fpsT += dt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    frame(dt);
    requestAnimationFrame(loop);
  }
  function run() { if (running) return; running = true; requestAnimationFrame((t) => { last = t; loop(t); }); }

  return {
    track, director, renderer, camera, start, hold, run, frame, say,
    get race() { return race; }, get phase() { return phase; }, get fps() { return fps; },
    get paused() { return paused; }, set paused(v) { paused = !!v; },
    advance(seconds, step = 1 / 30) { for (let t = 0; t < seconds; t += step) frame(step, false); frame(0.0001); },
    shot(name) { director.auto = false; director.cut(name); frame(0.001); },
  };
}
