// Horse + jockey visuals. One skinned racehorse (built in Blender from a CC0 base),
// cloned and recoloured per horse, blending idle, walk, trot, canter and gallop by speed.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ART, CLOTH } from './data.js';
import { numberTexture, silksTexture, dustSprite } from './textures.js';

export async function loadHorseModel(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const clips = {};
  for (const c of gltf.animations) clips[c.name] = c;
  return { scene: gltf.scene, clips };
}

// Coat shader patch. The grey coat texture is multiplied by the coat colour (lifted by
// ART.coatGain so darker coats don't go black), pale texels stay white, and white markings
// are painted from the model's rest pose: a face marking and up to four socks.
// marks: { face: 0 none | 1 star | 2 stripe | 3 blaze, socks: [FL, FR, HL, HR] heights in metres }.
export function tintCoat(material, hex, marks = {}) {
  material.color.set(hex).multiplyScalar(ART.coatGain);
  const socks = marks.socks || [0, 0, 0, 0];
  const uniforms = {
    uFace: { value: marks.face || 0 },
    uSocks: { value: new THREE.Vector4(...socks) },
  };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uFace; uniform vec4 uSocks;')
      .replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        float marking = smoothstep( 0.78, 0.92, sampledDiffuseColor.r );
        vec3 coat = min( diffuseColor.rgb * sampledDiffuseColor.rgb, vec3( 1.0 ) );
        // Socks: lower legs, chosen per leg by side (x) and end (z).
        float sockH = vRest.z > 0.0 ? ( vRest.x > 0.0 ? uSocks.x : uSocks.y ) : ( vRest.x > 0.0 ? uSocks.z : uSocks.w );
        marking = max( marking, ( 1.0 - smoothstep( sockH - 0.04, sockH + 0.02, vRest.y ) ) * step( 0.09, vRest.y ) ); // hooves stay dark
        // Face: a narrow strip down the front of the head.
        if ( uFace > 0.5 && vRest.z > 1.2 && vRest.y > 1.35 ) {
          float w = uFace < 1.5 ? 0.035 : ( uFace < 2.5 ? 0.025 : 0.06 );
          float top = uFace < 1.5 ? 1.88 : 2.02;
          float bot = uFace < 1.5 ? 1.8 : 1.45;
          float m = ( 1.0 - smoothstep( w, w + 0.015, abs( vRest.x ) ) ) * step( bot, vRest.y ) * step( vRest.y, top );
          marking = max( marking, m );
        }
        diffuseColor.rgb = mix( coat, vec3( 0.93, 0.92, 0.89 ), marking );
      #endif`);
  };
  material.customProgramCacheKey = () => 'coat-tint-2';
  material.needsUpdate = true;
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
  const model = cloneSkinned(base.scene);
  let back = null, whip = null, rider = false;
  const silksMap = silksTexture(h);
  const clothMap = numberTexture(idx + 1, CLOTH[idx], idx === 1 || idx === 3 ? '#111' : '#fff');
  model.traverse((o) => {
    if (o.isBone && o.name === 'Back') back = o;
    if (o.name === 'Jockey') rider = true;
    if (o.name === 'Whip') whip = o;
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false; // skinned bounds don't follow the animation
    const mats = [].concat(o.material).map((m) => {
      const c = m.clone();
      if (c.name === 'Coat') { tintCoat(c, h.coat, h.marks); c.roughness = 0.5; }
      if (c.name === 'ManeTail') { c.color.set(h.mane).multiplyScalar(ART.coatGain); c.alphaTest = 0.4; c.transparent = false; c.side = THREE.DoubleSide; }
      // Modelled jockey and tack (racehorse_jockey.glb): silks, sleeves, cap and the number cloth.
      if (c.name === 'Silks') { c.map = silksMap; c.color.set('#ffffff'); c.roughness = 0.38; }
      if (c.name === 'Sleeves') { c.color.set(h.sleeve); c.roughness = 0.38; }
      if (c.name === 'Cap') { c.color.set(h.cap); c.roughness = 0.25; }
      if (c.name === 'SaddleCloth') { c.map = clothMap; c.color.set('#ffffff'); }
      return c;
    });
    o.material = Array.isArray(o.material) ? mats : mats[0];
  });
  group.add(model);

  // One action per gait; weights are set every frame from ground speed.
  const mixer = new THREE.AnimationMixer(model);
  const gaits = ART.gaits.map((g) => {
    const action = mixer.clipAction(base.clips[g.clip]);
    action.play(); action.setEffectiveWeight(0);
    action.time = ((idx * 0.37) % 1) * action.getClip().duration; // stagger so legs aren't in sync
    return { ...g, action, duration: action.getClip().duration };
  });

  // The modelled file carries a gallop_whip clip: used in the drive to the line.
  const whipClip = base.clips.gallop_whip;
  const drive = whipClip ? { action: mixer.clipAction(whipClip), w: 0 } : null;
  if (drive) { drive.action.play(); drive.action.setEffectiveWeight(0); }
  if (whip) whip.visible = false;

  // Code-built saddle cloth and jockey, only when the model has no rider of its own.
  const cloth = new THREE.MeshStandardMaterial({ map: numberTexture(idx + 1, CLOTH[idx], idx === 1 || idx === 3 ? '#111' : '#fff'), roughness: 0.8, side: THREE.DoubleSide });
  const saddle = new THREE.Group();
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.4), cloth);
    p.position.set(sx * ART.clothHalfWidth, -0.2, 0); p.rotation.y = sx * Math.PI / 2; saddle.add(p);
  }
  const jockey = buildJockey(h, idx);
  jockey.scale.setScalar(ART.jockeyScale);
  if (!rider) group.add(saddle, jockey);

  const tmp = new THREE.Vector3();
  let backRest = null;

  // speed in m/s; dt in seconds; driving = jockey is using the whip.
  function update(speed, dt, driving = false) {
    // Blend weights: full weight on the gait band speed sits in, fading into the next.
    let total = 0;
    for (let i = 0; i < gaits.length; i++) {
      const g = gaits[i], next = gaits[i + 1], prev = gaits[i - 1];
      let w = 0;
      if (speed >= g.speed && (!next || speed < next.speed)) w = next ? 1 - (speed - g.speed) / (next.speed - g.speed) : 1;
      else if (prev && speed >= prev.speed && speed < g.speed) w = (speed - prev.speed) / (g.speed - prev.speed);
      g.w = w; total += w;
    }
    // Crossfade the gallop into the whip gallop while driving.
    let gallopShare = 1;
    if (drive) {
      drive.w += ((driving && speed > 10 ? 1 : 0) - drive.w) * Math.min(1, dt * 4);
      const g = gaits[gaits.length - 1];
      drive.action.setEffectiveWeight(total ? (g.w / total) * drive.w : 0);
      drive.action.timeScale = speed / (g.stride * 2 / whipClip.duration);
      gallopShare = 1 - drive.w;
      if (whip) whip.visible = drive.w > 0.05 || driving;
    }
    for (const g of gaits) {
      g.action.setEffectiveWeight(total ? (g.w / total) * (g === gaits[gaits.length - 1] ? gallopShare : 1) : 0);
      // Leg speed follows ground speed: one clip loop covers one stride.
      g.action.timeScale = g.stride ? Math.max(0.5, speed / (g.stride / g.duration)) : 1;
    }
    mixer.update(dt);
    // Ride the Back bone so the jockey and cloth bob with the horse.
    group.updateMatrixWorld(true);
    back.getWorldPosition(tmp); group.worldToLocal(tmp);
    if (!backRest) backRest = tmp.clone();
    const bob = tmp.y - backRest.y;
    jockey.position.set(0, ART.saddleY + bob * 0.8, ART.saddleZ);
    saddle.position.set(0, ART.saddleY + bob, ART.saddleZ - 0.05);
  }
  // Settle the pose at rest once so the saddle height is measured standing.
  update(0, 0);

  return { group, mixer, jockey, update, idx, gaits };
}

// Dust kicked up behind each runner: a soft cloud plus small dirt clods thrown off the hooves.
export function createDust(scene, perHorse, count) {
  const cloud = particles(scene, perHorse * count, { size: 2.6, alpha: 0.24, tint: new THREE.Color(ART.dirt).lerp(new THREE.Color('#e8d8c0'), 0.25), fade: 0.7, sprite: dustSprite() });
  const clods = particles(scene, perHorse * count * 2, { size: 0.22, alpha: 0.95, tint: new THREE.Color(ART.dirt).multiplyScalar(0.55), fade: 1.6, gravity: 9.8, sprite: dustSprite(true) });
  function emit(x, z, hx, hz, speed) {
    const j = () => (Math.random() - 0.5);
    cloud.emit(x - hx * 1.4 + j() * 0.8, 0.25, z - hz * 1.4 + j() * 0.8, -hx * speed * 0.12 + j(), 0.6 + Math.random() * 0.8, -hz * speed * 0.12 + j());
    for (let k = 0; k < 2; k++) {
      clods.emit(x - hx * 0.9 + j() * 0.6, 0.15, z - hz * 0.9 + j() * 0.6, -hx * speed * (0.25 + Math.random() * 0.2) + j() * 1.5, 1.5 + Math.random() * 2.5, -hz * speed * (0.25 + Math.random() * 0.2) + j() * 1.5);
    }
  }
  function update(dt) { cloud.update(dt); clods.update(dt); }
  return { emit, update };
}

function particles(scene, n, o) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.PointsMaterial({ size: o.size, map: o.sprite, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; scene.add(points);
  const life = new Float32Array(n), vel = new Float32Array(n * 3);
  let cursor = 0;
  return {
    emit(x, y, z, vx, vy, vz) {
      const i = cursor; cursor = (cursor + 1) % n;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; life[i] = 1;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
        life[i] -= dt * o.fade;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (o.gravity) { vel[i * 3 + 1] -= o.gravity * dt; if (pos[i * 3 + 1] < 0.03) { pos[i * 3 + 1] = 0.03; vel[i * 3] *= 0.3; vel[i * 3 + 1] = 0; vel[i * 3 + 2] *= 0.3; } }
        else vel[i * 3 + 1] *= 0.97;
        col[i * 4] = o.tint.r; col[i * 4 + 1] = o.tint.g; col[i * 4 + 2] = o.tint.b;
        col[i * 4 + 3] = Math.pow(Math.max(0, life[i]), 1.5) * o.alpha;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}
