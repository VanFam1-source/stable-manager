// The 3D paddock on the phone: the player's horse, in its own coat and markings, standing in a
// paddock in front of the barn. One WebGL renderer is shared by every screen; mount() moves its
// canvas into the screen's stage box. The horse reacts: eat, love, dislike, meh, sleep, proud.
// thumb(h) renders a still of any horse for list cards.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadHorseModel, tintCoat } from '../horses.js';
import { toRunner } from '../horse.js';

const MODEL = new URL('../../assets/models/racehorse.glb', import.meta.url).href;
let renderer = null, scene = null, camera = null, base = null, loading = null;
let current = null;           // { el, view, h }
let raf = 0, last = 0;
const views = new Map();      // horse id -> view
const thumbs = new Map();     // `${id}:${rev}` -> dataURL

// ---------- scene ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function buildPaddock() {
  scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2a63c9'); gr.addColorStop(0.55, '#86c6ef'); gr.addColorStop(1, '#e3f2fb');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog('#cfe7f6', 30, 90);
  scene.add(new THREE.HemisphereLight('#cfe8ff', '#4a6b2a', 1.4));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.6);
  sun.position.set(6, 12, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 40 });
  sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
  scene.add(sun);

  // Grass with mown stripes, and a sand ring the horse stands on.
  const grass = canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#4f9a3a' : '#5aa844'; g.fillRect(0, i * 32, w, 32); }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${20 + Math.random() * 40},${80 + Math.random() * 60},20,0.25)`; g.fillRect(Math.random() * w, Math.random() * h, 1, 3); }
  });
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(12, 12);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const sand = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c9a477'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${90 + Math.random() * 80},${60 + Math.random() * 50},30,0.25)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  sand.wrapS = sand.wrapT = THREE.RepeatWrapping; sand.repeat.set(6, 6);
  const ring = new THREE.Mesh(new THREE.CircleGeometry(7.5, 64), new THREE.MeshStandardMaterial({ map: sand, roughness: 1 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; ring.receiveShadow = true; scene.add(ring);

  // White post-and-rail fence around the ring.
  const white = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.6 });
  const R = 8.2, n = 36;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.4, 0.14), white, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; m.makeTranslation(Math.cos(a) * R, 0.7, Math.sin(a) * R); posts.setMatrixAt(i, m); }
  posts.castShadow = true; scene.add(posts);
  for (const y of [0.65, 1.2]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 6, 96), white);
    rail.rotation.x = Math.PI / 2; rail.position.y = y; rail.castShadow = true; scene.add(rail);
  }

  // The barn behind, red with white trim, and a hayloft door.
  const barn = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#a3262a', roughness: 0.8 });
  const roofM = new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 8), red); body.position.y = 3; barn.add(body);
  const roofShape = new THREE.Shape(); roofShape.moveTo(-7.6, 0); roofShape.lineTo(0, 4); roofShape.lineTo(7.6, 0); roofShape.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 8.6, bevelEnabled: false }), roofM); roof.position.set(0, 6, -4.3); barn.add(roof);
  const gable = new THREE.Mesh(new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-7, 0); s.lineTo(0, 3.7); s.lineTo(7, 0); s.closePath(); return s; })()), red); gable.position.set(0, 6, 4.01); barn.add(gable);
  const trim = (w, h, x, y) => { const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), white); t.position.set(x, y, 4.05); barn.add(t); };
  trim(4.2, 0.2, 0, 4.4); trim(0.2, 4.4, -2.1, 2.2); trim(0.2, 4.4, 2.1, 2.2); trim(14, 0.2, 0, 6);
  const door = new THREE.Mesh(new THREE.BoxGeometry(4, 4.2, 0.08), new THREE.MeshStandardMaterial({ color: '#7c1b1f', roughness: 0.9 })); door.position.set(0, 2.1, 4.02); barn.add(door);
  for (const s of [-1, 1]) { const x = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 0.06), white); x.position.set(0, 2.1, 4.08); x.rotation.z = s * 0.81; barn.add(x); }
  trim(1.6, 1.4, 0, 7.4); const loft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 0.08), new THREE.MeshStandardMaterial({ color: '#2a1a12' })); loft.position.set(0, 7.4, 4.08); barn.add(loft);
  barn.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  barn.position.set(-5, 0, -26); barn.rotation.y = 0.12; scene.add(barn);

  // Trees and hay bales.
  const trunkM = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ color: '#2f7a2f', roughness: 1, flatShading: true });
  for (const [x, z, s] of [[11, -20, 1.3], [16, -15, 1], [-16, -20, 1.4], [-21, -12, 1.1], [22, -26, 1.6], [4, -28, 1.2]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 3 * s, 7), trunkM); t.position.set(x, 1.5 * s, z);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 * s, 0), leafM); c.position.set(x, 4 * s, z);
    t.castShadow = c.castShadow = true; scene.add(t, c);
  }
  const hay = new THREE.MeshStandardMaterial({ color: '#d9b45a', roughness: 1 });
  for (const [x, z, r] of [[5.5, -10, 0.2], [6.7, -10.4, -0.1], [6.1, -10.2, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.7), hay); b.position.set(x, r === 0 ? 0.9 : 0.3, z); b.rotation.y = r; b.castShadow = true; scene.add(b);
  }

  // Feed bucket (shown while eating) and hearts (shown on love).
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.36, 18), new THREE.MeshStandardMaterial({ color: '#2b6fd6', roughness: 0.4, metalness: 0.2 }));
  bucket.position.set(1.55, 0.18, 0.15); bucket.castShadow = true; bucket.visible = false; scene.add(bucket);
  scene.userData.bucket = bucket;
  const heartTex = canvasTex(64, 64, (g) => { g.font = '52px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff3d6e'; g.fillText('♥', 32, 36); });
  const hearts = [];
  for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); s.scale.setScalar(0.45); s.visible = false; scene.add(s); hearts.push(s); }
  scene.userData.hearts = hearts;
  const zTex = canvasTex(64, 64, (g) => { g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('z', 32, 34); });
  const zs = [];
  for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false })); s.scale.setScalar(0.4); s.visible = false; scene.add(s); zs.push(s); }
  scene.userData.zs = zs;

  camera = new THREE.PerspectiveCamera(30, 16 / 10, 0.1, 200);
}

function ensure() {
  if (loading) return loading;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'stage3d';
  buildPaddock();
  loading = loadHorseModel(MODEL).then((b) => { base = b; return true; });
  return loading;
}

// ---------- the horse ----------
function makeView(h) {
  const look = toRunner(h);
  const model = cloneSkinned(base.scene);
  const bones = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    const mats = [].concat(o.material).map((m0) => {
      const c = m0.clone();
      if (c.name === 'Coat') { tintCoat(c, look.coat, look.marks); c.roughness = 0.5; }
      if (c.name === 'ManeTail') { c.color.set(look.mane); c.alphaTest = 0.4; c.transparent = false; c.side = THREE.DoubleSide; }
      return c;
    });
    o.material = Array.isArray(o.material) ? mats : mats[0];
  });
  // A saddle cloth in the stable colours so it reads as "ours".
  const group = new THREE.Group(); group.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const acts = {};
  for (const name of Object.keys(base.clips)) { const a = mixer.clipAction(base.clips[name]); a.play(); a.setEffectiveWeight(name === 'idle' ? 1 : 0); acts[name] = a; }
  const rest = {}; for (const k of ['Neck', 'Head', 'Tail', 'TailBase', 'Ear_L', 'Ear_R']) if (bones[k]) rest[k] = bones[k].quaternion.clone();
  return { h, rev: h.rev, group, model, mixer, acts, bones, weights: { idle: 1 }, state: 'idle', t: 0, pos: new THREE.Vector3(), heading: 0, ear: 0 };
}

const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();
function bend(bone, x, y = 0, z = 0) { if (!bone) return; eTmp.set(x, y, z); qTmp.setFromEuler(eTmp); bone.quaternion.multiply(qTmp); }

// Blend toward one gait clip.
function gait(v, name, dt, speedScale = 1) {
  for (const [k, a] of Object.entries(v.acts)) {
    const w = v.weights[k] ?? 0, target = k === name ? 1 : 0;
    v.weights[k] = w + (target - w) * Math.min(1, dt * 4);
    a.setEffectiveWeight(v.weights[k]);
    a.timeScale = k === name ? speedScale : 1;
  }
}

const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

function animate(v, dt) {
  v.t += dt;
  const s = v.state, t = v.t, ud = scene.userData;
  let neck = 0, head = 0, tail = 0;
  ud.bucket.visible = s === 'eat';
  if (s === 'love' || s === 'proud') {
    // Trot a lap of the ring and come back to the middle.
    const dur = s === 'proud' ? 5.5 : 4.2, k = Math.min(1, t / dur);
    const a = k * Math.PI * 2, r = 2.6 * Math.sin(k * Math.PI);
    v.pos.set(Math.sin(a) * r, 0, -(1 - Math.cos(a)) * r * 0.6);
    const ahead = Math.min(1, k + 0.01), a2 = ahead * Math.PI * 2, r2 = 2.6 * Math.sin(ahead * Math.PI);
    const nx = Math.sin(a2) * r2, nz = -(1 - Math.cos(a2)) * r2 * 0.6;
    if (k < 0.98) v.heading = Math.atan2(nx - v.pos.x, nz - v.pos.z);
    gait(v, k < 0.95 ? (s === 'proud' ? 'canter' : 'trot') : 'idle', dt);
    neck = -0.12; tail = 0.3;
    ud.hearts.forEach((hs, i) => {
      hs.visible = s === 'love' && t < 3.2;
      const p = (t * 0.6 + i / ud.hearts.length) % 1;
      hs.position.set(v.pos.x + Math.sin(i * 2.3 + t) * 0.6, 2.4 + p * 1.6, v.pos.z + 0.4);
      hs.material.opacity = 1 - p;
    });
    if (k >= 1) { v.state = 'idle'; v.t = 0; ud.hearts.forEach((hs) => { hs.visible = false; }); }
  } else {
    v.pos.multiplyScalar(Math.max(0, 1 - dt * 3));
    v.heading += (Math.PI / 2 - v.heading) * Math.min(1, dt * 3);
    gait(v, 'idle', dt, s === 'sleep' ? 0.5 : 1);
    if (s === 'eat') {
      const k = ease(Math.min(1, t / 0.6)) * ease(Math.min(1, (3.2 - t) / 0.6));
      neck = 0.75 * k; head = 0.35 * k + Math.sin(t * 9) * 0.05 * k;
      if (t > 3.2) { v.state = 'idle'; v.t = 0; }
    } else if (s === 'dislike') {
      const k = Math.sin(Math.min(1, t / 1.2) * Math.PI);
      neck = -0.45 * k + Math.sin(t * 18) * 0.08 * k; head = -0.3 * k;
      if (t > 1.6) { v.state = 'idle'; v.t = 0; }
    } else if (s === 'meh') {
      tail = Math.sin(t * 6) * 0.5; neck = 0.15 * Math.sin(Math.min(1, t / 1.5) * Math.PI);
      if (t > 2) { v.state = 'idle'; v.t = 0; }
    } else if (s === 'sleep') {
      neck = 0.55 * ease(Math.min(1, t / 1.5)); head = 0.2;
      ud.zs.forEach((z, i) => {
        z.visible = true; const p = (t * 0.35 + i / 3) % 1;
        z.position.set(v.pos.x + 1.3 + p * 0.6, 1.7 + p * 1.2, v.pos.z + 0.3); z.material.opacity = 1 - p; z.scale.setScalar(0.25 + p * 0.3);
      });
    }
  }
  if (s !== 'sleep') ud.zs.forEach((z) => { z.visible = false; });
  if (s !== 'love') ud.hearts.forEach((hs) => { hs.visible = false; });
  v.mixer.update(dt);
  // Bone touches on top of the clip: neck and head down or up, tail swish, ear flicks.
  bend(v.bones.Neck, neck); bend(v.bones.Head, head); bend(v.bones.TailBase, 0, tail);
  v.ear -= dt; if (v.ear < -0.25) v.ear = 2 + Math.random() * 4;
  if (v.ear < 0) bend(v.bones.Ear_L, Math.sin((v.ear + 0.25) * Math.PI * 4) * 0.4);
  v.group.position.copy(v.pos); v.group.rotation.y = v.heading;
}

function frameCamera(w, h) {
  camera.aspect = w / h;
  // Wider screens see more; keep the whole horse in frame on a phone.
  camera.fov = w / h < 1.2 ? 40 : 30;
  camera.updateProjectionMatrix();
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (!current || !current.el.isConnected) { stop(); return; }
  const v = current.view;
  animate(v, dt);
  const sway = Math.sin(now / 4000) * 0.35;
  const look = new THREE.Vector3(0.15 + v.pos.x * 0.6, 1.05, v.pos.z * 0.4);
  camera.position.set(1.1 + sway + v.pos.x * 0.3, 1.75, 7.8 + v.pos.z * 0.2);
  camera.lookAt(look);
  renderer.render(scene, camera);
}
function stop() { cancelAnimationFrame(raf); raf = 0; current = null; }

// Show horse h in stage element el. Returns a promise that resolves once it is showing.
export async function mount(el, h, state = 'idle') {
  const myEl = el;
  current = { el: myEl, pending: true };
  try { await ensure(); } catch (e) { console.warn('3D stage unavailable', e); return false; }
  if (!myEl.isConnected || current.el !== myEl) return false;
  let v = views.get(h.id);
  if (!v || v.rev !== h.rev) { if (v) scene.remove(v.group); v = makeView(h); views.set(h.id, v); }
  for (const o of views.values()) { if (o !== v) scene.remove(o.group); }
  scene.add(v.group);
  v.h = h; v.state = state; v.t = 0; v.heading = Math.PI / 2;
  const r = myEl.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
  frameCamera(r.width, r.height);
  myEl.querySelectorAll('canvas:not(.stage3d)').forEach((c) => c.remove());
  myEl.prepend(renderer.domElement);
  current = { el: myEl, view: v, h };
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  return true;
}
export function react(state) { if (current && current.view) { current.view.state = state; current.view.t = 0; } }
export function unmount() { stop(); }
export const ready = () => !!base;

// A still picture of a horse for list cards (rendered once per save of that horse).
export async function thumb(h, w = 208, hgt = 156) {
  const key = `${h.id}:${h.rev}:${w}`;
  if (thumbs.has(key)) return thumbs.get(key);
  await ensure();
  const v = makeView(h);
  v.mixer.update(0.8);
  v.group.rotation.y = Math.PI / 2;
  for (const o of views.values()) o.group.visible = false;
  scene.add(v.group);
  const cam = new THREE.PerspectiveCamera(26, w / hgt, 0.1, 200);
  cam.position.set(1.0, 1.5, 7.4); cam.lookAt(0.1, 1.0, 0);
  const size = renderer.getSize(new THREE.Vector2()); const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(2); renderer.setSize(w, hgt, false);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.85);
  scene.remove(v.group);
  for (const o of views.values()) o.group.visible = true;
  renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
  thumbs.set(key, url);
  return url;
}

// For the drill scenes (js/solo/drill3d.js): the same renderer and horse builder, used with their own scene.
export function shared() {
  return { ensure, makeView, gait, bend, canvasTex, stopPaddock: stop, get renderer() { return renderer; } };
}
