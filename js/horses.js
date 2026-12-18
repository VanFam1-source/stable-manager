// Horse + jockey visuals. One licensed gallop model, recoloured per horse.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ART, CLOTH } from './data.js';
import { numberTexture, silksTexture, dustSprite } from './textures.js';

export async function loadHorseModel(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  let mesh = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  // The source is faceted (no normals). Weld shared corners and compute smooth normals.
  const g = mesh.geometry;
  g.deleteAttribute('uv');
  const welded = mergeVertices(g, 1e-3);
  welded.computeVertexNormals();
  mesh.geometry = welded;
  return { mesh, clip: gltf.animations[0] };
}

// The model's vertex colours use six tones. Map each tone to a per-horse role.
// Body tone -> coat, light tone -> face/muzzle, dark tones -> mane, tail, hooves.
function recolour(geo, h) {
  const src = geo.getAttribute('color');
  const out = new Float32Array(src.count * 3);
  const coat = new THREE.Color(h.coat), mane = new THREE.Color(h.mane), face = new THREE.Color(h.face);
  const c = new THREE.Color();
  for (let i = 0; i < src.count; i++) {
    const r = src.getX(i), g = src.getY(i);
    if (r > 0.45) c.copy(face);           // (0.52,0.28,0.15) muzzle and face
    else if (r > 0.3) c.copy(coat);       // (0.38,0.11,0.04) body
    else c.copy(mane).lerp(coat, g > 0.03 ? 0.25 : 0); // the dark tones
    out[i * 3] = c.r; out[i * 3 + 1] = c.g; out[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
}

function buildJockey(h, idx) {
  const j = new THREE.Group();
  const silks = new THREE.MeshPhysicalMaterial({ map: silksTexture(h), roughness: 0.38, sheen: 0.8, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffffff') });
  const sleeve = new THREE.MeshPhysicalMaterial({ color: h.sleeve, roughness: 0.38, sheen: 0.8, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffffff') });
  const white = new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.8 });
  const boot = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.5 });
  const cap = new THREE.MeshPhysicalMaterial({ color: h.cap, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  const skin = new THREE.MeshStandardMaterial({ color: '#d9a47c', roughness: 0.8 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; j.add(m); return m;
  };
  // Units: metres; +z is forward (toward the horse's head), +y up. Rounded capsules read better than boxes.
  const cap4 = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 12);
  add(cap4(0.15, 0.36), silks, 0, 0.42, 0.06, Math.PI / 2 - 0.3);                  // crouched torso
  add(new THREE.SphereGeometry(0.16, 16, 12), silks, 0, 0.48, 0.28);               // shoulders
  add(new THREE.SphereGeometry(0.12, 16, 12), skin, 0, 0.6, 0.42);                  // head
  add(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), cap, 0, 0.62, 0.42); // helmet cap
  add(new THREE.CylinderGeometry(0.008, 0.06, 0.04, 12, 1, false, 0, Math.PI), cap, 0, 0.635, 0.54, Math.PI / 2, 0, Math.PI / 2); // peak
  add(new THREE.TorusGeometry(0.118, 0.018, 6, 16, Math.PI), boot, 0, 0.6, 0.47, 0, 0, 0).scale.set(1, 0.4, 1); // goggles strap
  for (const sx of [-1, 1]) {
    add(cap4(0.048, 0.18), sleeve, sx * 0.17, 0.48, 0.36, 1.05, 0, -sx * 0.15);     // upper arm
    add(cap4(0.042, 0.16), sleeve, sx * 0.12, 0.36, 0.55, 1.9, 0, -sx * 0.1);       // forearm toward the reins
    add(new THREE.SphereGeometry(0.045, 8, 6), white, sx * 0.09, 0.27, 0.64);       // glove
    add(cap4(0.07, 0.26), white, sx * 0.19, 0.26, -0.02, 1.1, 0, sx * 0.12);        // thigh
    add(cap4(0.055, 0.22), boot, sx * 0.24, 0.05, 0.08, -0.35, 0, sx * 0.08);        // shin and boot
  }
  // Reins from the hands toward the bit.
  const reinMat = new THREE.MeshStandardMaterial({ color: '#3a2414', roughness: 0.7 });
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), reinMat, 0, 0.17, 0.86, 1.95);
  return j;
}

export function createHorseView(base, h, idx) {
  const group = new THREE.Group();
  const geo = base.mesh.geometry.clone();
  recolour(geo, h);
  // A groomed coat: soft sheen plus a faint clear coat catching the sky.
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.5, metalness: 0.0,
    sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(h.coat).lerp(new THREE.Color('#ffffff'), 0.25),
    clearcoat: 0.12, clearcoatRoughness: 0.5,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.morphTargetInfluences = base.mesh.morphTargetInfluences.slice();
  mesh.morphTargetDictionary = base.mesh.morphTargetDictionary;
  mesh.castShadow = true;
  mesh.scale.setScalar(ART.horseScale);
  group.add(mesh);

  const mixer = new THREE.AnimationMixer(mesh);
  const action = mixer.clipAction(base.clip);
  action.play();
  action.time = (idx * 0.37) % base.clip.duration; // stagger strides so legs don't move in sync

  // Saddle cloth with the post number, both sides.
  const cloth = new THREE.MeshStandardMaterial({ map: numberTexture(idx + 1, CLOTH[idx], idx === 1 || idx === 3 ? '#111' : '#fff'), roughness: 0.8, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), cloth);
    p.position.set(sx * 0.2, 1.05, -0.05); p.rotation.y = sx * Math.PI / 2; group.add(p);
  }
  const jockey = buildJockey(h, idx);
  jockey.position.set(0, 1.28, 0.05);
  group.add(jockey);

  return { group, mesh, mixer, action, jockey, clipDuration: base.clip.duration, idx };
}

// Dust kicked up behind each runner. One shared Points cloud.
export function createDust(scene, perHorse, count) {
  const n = perHorse * count;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.PointsMaterial({ size: 2.4, map: dustSprite(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; scene.add(points);
  const life = new Float32Array(n), vel = new Float32Array(n * 3);
  let cursor = 0;
  const tint = new THREE.Color(ART.dirt).lerp(new THREE.Color('#e8d8c0'), 0.2);
  function emit(x, z, hx, hz, speed) {
    const i = cursor; cursor = (cursor + 1) % n;
    pos[i * 3] = x - hx * 1.4 + (Math.random() - 0.5) * 0.8;
    pos[i * 3 + 1] = 0.25;
    pos[i * 3 + 2] = z - hz * 1.4 + (Math.random() - 0.5) * 0.8;
    vel[i * 3] = -hx * speed * 0.12 + (Math.random() - 0.5); vel[i * 3 + 1] = 0.6 + Math.random() * 0.8; vel[i * 3 + 2] = -hz * speed * 0.12 + (Math.random() - 0.5);
    life[i] = 1;
  }
  function update(dt) {
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
      life[i] -= dt * 0.7;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3 + 1] *= 0.97;
      col[i * 4] = tint.r; col[i * 4 + 1] = tint.g; col[i * 4 + 2] = tint.b;
      col[i * 4 + 3] = Math.pow(Math.max(0, life[i]), 1.5) * 0.22;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  }
  return { emit, update };
}
