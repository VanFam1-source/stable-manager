// The phone's 3D race: the TV course and modelled horses and jockeys, filmed by a camera that
// rides with your horse. Draws a js/stable-race.js race; owns no rules.
import * as THREE from 'three';
import { ART } from '../data.js';
import { toRunner } from '../horse.js';
import { buildWorld } from '../world.js';
import { loadHorseModel, createHorseView, createDust } from '../horses.js';
import { setupLook } from '../look.js';
import { grassTexture } from '../textures.js';

const MODEL = new URL('../../assets/models/racehorse_jockey.glb', import.meta.url).href;
let baseP = null;

export async function createRace3D(canvas, track, rc, me) {
  baseP ||= loadHorseModel(MODEL);
  const base = await baseP;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);
  const look = setupLook(renderer, scene, camera, 'low');
  const world = buildWorld(scene, track);
  // The course's gate assumes a start on the home straight; turn it to face down the track wherever we start.
  const gate = world.userData.gate;
  if (gate) { const p0 = track.place(track.startS, 0); gate.position.set(p0.x, 0, p0.z); gate.rotation.y = Math.atan2(p0.nx, p0.nz); gate.scale.z = 1; }
  // Turf races: lay grass on the racing strip (the course is built as dirt).
  if (rc.state.race.surface === 'turf') {
    world.traverse((o) => {
      if (o.isMesh && o.material && o.material.vertexColors && o.geometry.attributes.color) {
        const t = grassTexture('#4c9a3c', '#438a34'); t.repeat.set(1, 1);
        o.material.map = t; o.material.normalScale.set(0.4, 0.4); o.material.needsUpdate = true;
      }
    });
  }
  const st = rc.state;
  const views = st.runners.map((r) => { const v = createHorseView(base, toRunner(r.horse), r.id); scene.add(v.group); return v; });
  const dust = createDust(scene, 18, st.runners.length);

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), want = new THREE.Vector3(), wantLook = new THREE.Vector3();
  let first = true, shake = 0, fovKick = 0;
  function size(w, h) { renderer.setSize(w, h, false); look.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  function update(dt) {
    const t = st.t;
    for (const v of views) {
      const r = st.runners[v.idx];
      const p = track.place(r.s, r.d);
      v.group.position.set(p.x, 0, p.z);
      v.group.rotation.y = Math.atan2(p.hx, p.hz);
      v.group.rotation.z = p.curve ? -0.05 * Math.min(1, r.speed / 15) : 0;
      const driving = t - r.lastWhip < 0.9 || (r.rider === 'cpu' && rc.state.race.distance - r.prog < ART.whipFrom && !r.finished && (v.idx + Math.floor(t / 3)) % 3 !== 0);
      v.update(r.speed, dt, driving);
      if (r.speed > 6 && Math.random() < dt * r.speed * 0.6) dust.emit(p.x, p.z, p.hx, p.hz, r.speed);
    }
    dust.update(dt);
    if (gate) gate.visible = t < 6;

    // Camera: low and close behind-outside your horse, swinging alongside for the stretch.
    const r = st.runners[me];
    const p = track.place(r.s, r.d);
    const toGo = st.race.distance - r.prog;
    const side = r.finished ? 1 : toGo < 220 ? Math.min(1, (220 - toGo) / 120) : t < 2.5 ? 1 : 0;
    const back = 8.5 - side * 6.5, out = 3.2 + side * 5.5, up = 3.2 - side * 1.2;
    want.set(p.x - p.hx * back + p.nx * out, up, p.z - p.hz * back + p.nz * out);
    wantLook.set(p.x + p.hx * (5 - side * 3), 1.4, p.z + p.hz * (5 - side * 3));
    if (first) { camPos.copy(want); camLook.copy(wantLook); first = false; }
    const k = Math.min(1, dt * 3.2);
    camPos.lerp(want, k); camLook.lerp(wantLook, Math.min(1, dt * 5));
    camera.position.copy(camPos);
    if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.5); }
    camera.lookAt(camLook);
    fovKick = Math.max(0, fovKick - dt * 12);
    const fov = 50 + Math.min(8, Math.max(0, r.speed - 15) * 1.6) + fovKick;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    look.follow(p.x, p.z);
    look.render();
  }
  // A whip: small camera jolt and a speed punch in the field of view.
  function whipFx(eff) { shake = 0.12 + eff * 0.18; fovKick = 2 + eff * 4; }
  function dispose() { renderer.dispose(); }
  return { size, update, whipFx, dispose };
}
