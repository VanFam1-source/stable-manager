// Look at the racehorse model: play each clip, try coat colours, drag to turn.
// Also the reference for recolouring: see tintCoat().
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9cc3e6');
scene.fog = new THREE.Fog('#9cc3e6', 12, 40);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight('#dfefff', '#7a6046', 1.6));
const sun = new THREE.DirectionalLight('#fff4e0', 2.6);
sun.position.set(4, 7, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: '#b39268', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// Coats: [coat colour, mane/tail colour]. Markings in the texture stay white.
const COATS = {
  bay: ['#7f3a16', '#2a1a12'], chestnut: ['#a4521f', '#8a4a22'], black: ['#2b2420', '#1a1512'],
  grey: ['#b9b6b0', '#d8d4cc'], palomino: ['#d9a55a', '#f2e4c4'], brown: ['#4f2a17', '#1f140e'],
};

// Recolour: multiply the grey coat texture by the coat colour, but keep pale texels (blaze, socks) white.
export function tintCoat(material, hex) {
  material.color.set(hex);
  if (material.userData.marked) return;
  material.userData.marked = true;
  material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        float marking = smoothstep( 0.78, 0.92, sampledDiffuseColor.r );
        diffuseColor.rgb = mix( diffuseColor.rgb * sampledDiffuseColor.rgb, sampledDiffuseColor.rgb, marking );
      #endif`);
  };
  material.needsUpdate = true;
}

let mixer, actions = {}, current, coat, hair, pivot;
const params = new URLSearchParams(location.search);
const MODEL = params.get('model') === 'horse' ? 'racehorse.glb' : 'racehorse_jockey.glb';
const gltf = await new GLTFLoader().loadAsync('../assets/models/' + MODEL);
const silks = {};
pivot = new THREE.Group(); pivot.add(gltf.scene); scene.add(pivot);
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  o.castShadow = true;
  for (const m of [].concat(o.material)) {
    if (m.name === 'Coat') coat = m;
    if (['Silks', 'Sleeves', 'Cap'].includes(m.name)) silks[m.name] = m;
    if (m.name === 'ManeTail') { hair = m; m.alphaTest = 0.4; m.transparent = false; m.side = THREE.DoubleSide; }
  }
});
mixer = new THREE.AnimationMixer(gltf.scene);
const clipBox = document.getElementById('clips');
for (const clip of gltf.animations) {
  actions[clip.name] = mixer.clipAction(clip);
  const b = document.createElement('button'); b.textContent = clip.name; b.onclick = () => play(clip.name); b.id = 'clip-' + clip.name;
  clipBox.appendChild(b);
}
const coatBox = document.getElementById('coats');
for (const [name, [c, m]] of Object.entries(COATS)) {
  const b = document.createElement('button'); b.className = 'sw'; b.title = name; b.style.background = c;
  b.onclick = () => { tintCoat(coat, c); hair.color.set(m); };
  coatBox.appendChild(b);
}
// Silks: [body, sleeves, cap]
const SILKS = [['#c8102e', '#ffd100', '#c8102e'], ['#0b3d91', '#ffffff', '#0b3d91'], ['#006747', '#f2a900', '#f2a900'], ['#111111', '#e03c31', '#e03c31']];
if (silks.Silks) for (const [b, sl, cp] of SILKS) {
  const el = document.createElement('button'); el.className = 'sw'; el.title = 'silks';
  el.style.background = `linear-gradient(90deg, ${b} 60%, ${sl} 60%)`;
  el.onclick = () => { silks.Silks.color.set(b); silks.Sleeves.color.set(sl); silks.Cap.color.set(cp); };
  coatBox.appendChild(el);
}
function play(name) {
  const next = actions[name]; if (!next || next === current) return;
  next.reset().play(); if (current) next.crossFadeFrom(current, 0.3, true);
  current = next;
  document.querySelectorAll('#clips button').forEach((b) => b.classList.toggle('on', b.id === 'clip-' + name));
}
tintCoat(coat, COATS.bay[0]); hair.color.set(COATS.bay[1]);
play(params.get('clip') || 'gallop');
document.getElementById('msg').textContent = 'Drag to turn';

// drag to orbit
let yaw = 0.9, pitch = 0.18, dist = 6.5, drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  yaw = drag[2] - (e.clientX - drag[0]) * 0.008;
  pitch = Math.max(-0.05, Math.min(1.2, drag[3] + (e.clientY - drag[1]) * 0.006));
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { dist = Math.max(3, Math.min(14, dist * (1 + e.deltaY * 0.001))); }, { passive: true });

const clock = new THREE.Clock();
function frame() {
  const w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  mixer.update(Math.min(clock.getDelta(), 0.05));
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, 1.1 + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(0, 1.05, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
window.__viewer = { ready: true, play, clips: Object.keys(actions), tint: (n) => document.querySelector(`[title=${n}]`).click() };
