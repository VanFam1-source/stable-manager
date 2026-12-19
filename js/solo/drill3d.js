// The drill scenes: the player's own 3D horse on a training straight. The world scrolls past a horse
// that stays near the origin (a treadmill), so a drill can run as long as it likes.
// Each minigame keeps its rules and draws its gauges on a 2D canvas laid over this one.
// mount(el, horse, kind) -> a controller, or null when 3D is unavailable (the drill then draws in 2D).
import * as THREE from 'three';
import { shared } from './stage3d.js';
import { ART } from '../data.js';

const L = 160;                       // length of the scrolling strip, metres
let scene = null, camera = null, parts = null;

function build(S) {
  scene = new THREE.Scene();
  scene.background = S.canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#1f55bd'); gr.addColorStop(0.5, '#7fbfee'); gr.addColorStop(1, '#e6f3fb');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog('#d4eaf7', 35, 120);
  scene.add(new THREE.HemisphereLight('#d2e9ff', '#4a6b2a', 1.35));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.7);
  sun.position.set(-5, 12, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const world = new THREE.Group(); scene.add(world);
  const grassT = S.canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#4c9638' : '#58a643'; g.fillRect(i * 32, 0, 32, h); }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${20 + Math.random() * 40},${80 + Math.random() * 60},20,0.25)`; g.fillRect(Math.random() * w, Math.random() * h, 1, 3); }
  });
  grassT.wrapS = grassT.wrapT = THREE.RepeatWrapping; grassT.repeat.set(20, 20);   // 10 m a tile
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: grassT, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
  const dirtT = S.canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#b48858'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${80 + Math.random() * 90},${55 + Math.random() * 50},30,0.3)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 4; y < h; y += 9) g.fillRect(0, y, w, 1);   // harrow lines
  });
  dirtT.wrapS = dirtT.wrapT = THREE.RepeatWrapping; dirtT.repeat.set(L / 8, 1);              // 8 m a tile
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(L, 16), new THREE.MeshStandardMaterial({ map: dirtT, roughness: 1 }));
  dirt.rotation.x = -Math.PI / 2; dirt.position.set(0, 0.02, 2.4); dirt.receiveShadow = true; world.add(dirt);

  // Inside rail on the far side: white posts that scroll, a top bar that does not need to.
  const white = new THREE.MeshStandardMaterial({ color: '#f5f3ee', roughness: 0.5 });
  const NP = 64, postGap = L / NP;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.15, 0.12), white, NP);
  posts.castShadow = true; world.add(posts);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.2), white); bar.position.set(0, 1.12, -5.6); bar.castShadow = true; world.add(bar);
  // Furlong poles, red and white, for a sense of speed.
  const poleM = new THREE.MeshStandardMaterial({ map: S.canvasTex(8, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d22' : '#fff'; g.fillRect(0, i * 8, 8, 8); } }) });
  const poles = []; for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 8), poleM); p.castShadow = true; world.add(p); poles.push(p); }
  // Trees and hedges along the back.
  const trunkM = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ color: '#2f7a2f', roughness: 1, flatShading: true });
  const trees = [];
  for (let i = 0; i < 14; i++) {
    const s = 0.9 + ((i * 37) % 7) / 10, t = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 3 * s, 7), trunkM); tr.position.y = 1.5 * s;
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3 * s, 0), leafM); c.position.y = 4 * s;
    t.add(tr, c); t.userData = { x0: (i / 14) * L + ((i * 53) % 9), z: -14 - ((i * 29) % 16) };
    world.add(t); trees.push(t);
  }
  // The guide line and moving rail for Turn School (hidden in other drills).
  const NL = 44;
  const line = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.03, 0.14), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }), NL);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), white, NL);
  const railBar = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.12, 0.16), white, NL);
  rail.castShadow = railBar.castShadow = true; world.add(line, rail, railBar);
  // The starting stall for Gate Drill.
  const gate = buildGate(); world.add(gate);
  // A little dirt kicked up behind the hooves.
  const clodT = S.canvasTex(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(150,110,70,0.9)'); r.addColorStop(1, 'rgba(150,110,70,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
  const clods = []; for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: clodT, transparent: true, depthWrite: false })); s.visible = false; world.add(s); clods.push({ s, life: 0, v: new THREE.Vector3() }); }

  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
  parts = { world, grassT, dirtT, posts, bar, poles, trees, line, rail, railBar, gate, clods, sun };
}

function buildGate() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.35, metalness: 0.6 });
  const pad = new THREE.MeshStandardMaterial({ color: '#1d3f9a', roughness: 0.7 });
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  for (const z of [-0.8, 0.8]) {
    box(3.2, 0.1, 0.08, steel, 0, 2.5, z); box(3.2, 0.1, 0.08, steel, 0, 0.35, z);
    if (z < 0) box(3.0, 1.2, 0.06, pad, 0, 1.35, z);   // padding on the far side only, so the camera sees in
    for (const x of [-1.55, 1.55]) box(0.12, 2.6, 0.12, steel, x, 1.3, z);
  }
  box(0.14, 0.14, 1.8, steel, 1.55, 2.6, 0); box(0.14, 0.14, 1.8, steel, -1.55, 2.6, 0);
  // Number board and the lamp that turns green.
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff2a2a', emissiveIntensity: 2 }));
  lamp.position.set(1.6, 2.95, 0); g.add(lamp);
  // Front doors, hinged on each side, swing outward.
  const doors = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(1.62, 0, s * 0.78);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.76), new THREE.MeshStandardMaterial({ color: '#e2e6ec', roughness: 0.4, metalness: 0.5 }));
    d.position.set(0, 1.25, -s * 0.38); d.castShadow = true; hinge.add(d);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.76), new THREE.MeshStandardMaterial({ color: '#ffc93c', roughness: 0.5 }));
    stripe.position.set(0, 1.6, -s * 0.38); hinge.add(stripe);
    g.add(hinge); doors.push({ hinge, s });
  }
  g.userData = { doors, lamp };
  return g;
}

const wrap = (x) => ((((x + L / 2) % L) + L) % L) - L / 2;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

function pickGait(speed) {
  const gs = ART.gaits;
  let g = gs[0];
  for (const x of gs) if (speed >= x.speed * 0.7) g = x;
  return { name: g.clip, scale: g.speed ? Math.max(0.6, Math.min(1.6, speed / g.speed)) : 1 };
}

export async function mount(el, horse, kind) {
  const S = shared();
  try { await S.ensure(); } catch (e) { console.warn('3D drill unavailable', e); return null; }
  if (!el.isConnected) return null;
  S.stopPaddock();
  if (!scene) build(S);
  const R = S.renderer;
  const v = S.makeView(horse);
  v.group.rotation.y = Math.PI / 2;          // face +x, down the straight
  parts.world.add(v.group);
  const r = el.getBoundingClientRect();
  R.setSize(r.width, r.height, false);
  R.domElement.style.width = '100%'; R.domElement.style.height = '100%';
  camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  el.prepend(R.domElement);

  const P = parts;
  const turns = kind === 'turns';
  P.posts.visible = P.bar.visible = !turns;
  P.line.visible = P.rail.visible = P.railBar.visible = turns;
  P.gate.visible = kind === 'gate';
  P.world.rotation.z = kind === 'hill' ? 0.24 : 0;
  P.world.position.y = 0;
  P.clods.forEach((c) => { c.s.visible = false; c.life = 0; });

  const ctl = {
    dist: 0,          // metres run
    speed: 0,         // m/s, set by the drill
    lane: 0,          // sideways position, metres (+ is toward the camera)
    neck: 0, head: 0, // bone touches, radians (+ is down)
    doors: 0,         // 0 shut .. 1 open
    lamp: false,      // green when true
    lineAt: null,     // Turn School: (metresAhead) -> lane of the guide line
    railGap: 1,       // metres between the line and the rail
    shot: kind,       // camera
    t: 0,
    render(dt) {
      this.t += dt; const t = this.t;
      this.dist += this.speed * dt;
      const d = this.dist;
      // Scroll the world.
      P.grassT.offset.x = d / 10; P.dirtT.offset.x = d / 8;
      if (P.posts.visible) for (let i = 0; i < P.posts.count; i++) { m4.makeTranslation(wrap(i * (L / P.posts.count) - d), 0.58, -5.6); P.posts.setMatrixAt(i, m4); }
      P.posts.instanceMatrix.needsUpdate = true;
      P.poles.forEach((p, i) => { p.position.set(wrap(i * 40 + 12 - d), 1.2, -6.1); });
      P.trees.forEach((tr) => { tr.position.set(wrap(tr.userData.x0 - d), 0, tr.userData.z); });
      if (turns && this.lineAt) {
        const n = P.line.count;
        for (let i = 0; i < n; i++) {
          const ax = -8 + i * 1.6 - (d % 1.6), z = this.lineAt(ax), z2 = this.lineAt(ax + 0.8);
          q.setFromAxisAngle(v3.set(0, 1, 0), -Math.atan2(z2 - z, 0.8));
          m4.compose(v3.set(ax, 0.04, z), q, one); P.line.setMatrixAt(i, m4);
          m4.compose(v3.set(ax, 0.5, z - this.railGap), q, one); P.rail.setMatrixAt(i, m4);
          m4.compose(v3.set(ax + 0.6, 1.0, z - this.railGap), q, v3.clone().set(1.6, 1, 1)); P.railBar.setMatrixAt(i, m4);
        }
        P.line.instanceMatrix.needsUpdate = P.rail.instanceMatrix.needsUpdate = P.railBar.instanceMatrix.needsUpdate = true;
      }
      // The gate stays where it was built and the horse leaves it behind.
      if (P.gate.visible) {
        P.gate.position.x = -d;
        P.gate.userData.doors.forEach(({ hinge, s }) => { hinge.rotation.y = s * this.doors * 1.7; });
        P.gate.userData.lamp.material.color.set(this.lamp ? '#2aff6a' : '#ff2a2a');
        P.gate.userData.lamp.material.emissive.set(this.lamp ? '#2aff6a' : '#ff2a2a');
      }
      // The horse.
      const g = pickGait(this.speed);
      S.gait(v, g.name, dt, g.scale);
      v.mixer.update(dt);
      S.bend(v.bones.Neck, this.neck); S.bend(v.bones.Head, this.head);
      v.ear -= dt; if (v.ear < -0.25) v.ear = 2 + Math.random() * 4;
      if (v.ear < 0) S.bend(v.bones.Ear_L, Math.sin((v.ear + 0.25) * Math.PI * 4) * 0.4);
      const prevLane = v.group.position.z;
      v.group.position.set(0, 0, this.lane);
      const dz = this.lane - prevLane;
      v.group.rotation.y = Math.PI / 2 - (this.speed > 0.5 ? Math.atan2(dz, this.speed * dt + 1e-6) * 0.8 : 0);
      // Dirt behind the hooves at speed.
      const kick = this.speed > 6 ? (this.speed - 6) / 8 : 0;
      for (const c of P.clods) {
        if (c.life <= 0 && Math.random() < kick * dt * 30) {
          c.life = 0.5 + Math.random() * 0.4; c.s.visible = true; c.s.scale.setScalar(0.25 + Math.random() * 0.3);
          c.s.position.set(-1.1 + Math.random() * 0.4, 0.15, this.lane + (Math.random() - 0.5) * 0.5);
          c.v.set(-this.speed * 0.35 - Math.random() * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 1.2);
        }
        if (c.life > 0) {
          c.life -= dt; c.v.y -= 9 * dt; c.s.position.addScaledVector(c.v, dt);
          c.s.position.x -= this.speed * dt * 0.5;
          c.s.material.opacity = Math.min(1, c.life * 2.5);
          if (c.life <= 0 || c.s.position.y < 0) { c.life = 0; c.s.visible = false; }
        }
      }
      // Camera.
      const sp = this.speed;
      if (this.shot === 'gate-front') {
        camera.fov = 40; camera.position.set(3.6 + Math.sin(t * 0.4) * 0.3, 2.9, 7.2); camera.lookAt(0.2, 1.1, 0);
      } else if (this.shot === 'turns') {
        camera.fov = 52 + sp * 0.6;
        const ahead = this.lineAt ? this.lineAt(10) : 0;
        camera.position.set(-6.5, 3.1, this.lane * 0.7); camera.lookAt(8, 0.9, (this.lane + ahead) * 0.5);
      } else {
        // Side-on, a little behind, pushing in as the pace rises.
        const hill = kind === 'hill';
        camera.fov = 36 + sp * 0.5;
        const sway = Math.sin(t * 0.5) * 0.25;
        camera.position.set(0.6 - sp * 0.05 + sway, hill ? 1.6 : 1.7, (hill ? 10 : 8.2) + sp * 0.1);
        camera.lookAt(0.1 + sp * 0.04, hill ? 1.4 : 1.0, 0);
      }
      camera.updateProjectionMatrix();
      P.sun.target.position.set(0, 0, this.lane); P.sun.position.set(-5, 12, 9 + this.lane);
      R.render(scene, camera);
    },
    dispose() { parts.world.remove(v.group); },
  };
  ctl.render(0);
  return ctl;
}
