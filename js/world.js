// Static racecourse: ground, track, rails, poles, grandstand, tote, horizon, sky.
import * as THREE from 'three';
import { ART } from './data.js';
import { dirtTexture, grassTexture, crowdTexture, horizonTexture, makeTote, normalFromCanvas, boardTexture } from './textures.js';
import { makeRng } from './rng.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A leafy crown: three lumpy blobs merged, so trees read as trees, not gems.
function treeCrown() {
  const rng = makeRng(77), parts = [];
  for (const [x, y, z, r] of [[0, 0.4, 0, 2.3], [1.3, -0.4, 0.5, 1.7], [-1.1, -0.2, -0.6, 1.8], [0.2, -0.6, 1.2, 1.5]]) {
    const g = new THREE.IcosahedronGeometry(r, 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const k = 1 + (rng.next() - 0.5) * 0.18; p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k + y, p.getZ(i) * k + z); }
    parts.push(g);
  }
  const m = mergeGeometries(parts); m.computeVertexNormals(); return m;
}

export function buildWorld(scene, track) {
  const world = new THREE.Group(); scene.add(world);
  const W = track.width;

  // Horizon ring.
  const hz = new THREE.Mesh(
    new THREE.CylinderGeometry(1300, 1300, 260, 64, 1, true),
    new THREE.MeshBasicMaterial({ map: horizonTexture(), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  hz.position.y = 70; world.add(hz);

  // Ground.
  const gTex = grassTexture(ART.grass, ART.grassDark); gTex.repeat.set(60, 60);
  const gNorm = normalFromCanvas(gTex.userData.canvas, 1.2); gNorm.repeat.set(60, 60);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1300, 64), new THREE.MeshStandardMaterial({ map: gTex, normalMap: gNorm, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.92 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; world.add(ground);

  // Track ribbon, sampled every 2 m along the rail.
  const dTex = dirtTexture(ART.dirt);
  const seg = Math.ceil(track.lap / 2), pos = [], uv = [], idx = [], cols = [];
  for (let i = 0; i <= seg; i++) {
    const s = (i / seg) * track.lap;
    for (const [k, d] of [[0, -1.2], [1, W + 1.2]]) {
      const p = track.place(s, d);
      pos.push(p.x, 0, p.z); uv.push(k * W / 10, s / 10);
      const vary = 0.94 + 0.06 * Math.sin(s / 37) * Math.sin(s / 13 + 1);
      cols.push(vary * (k ? 1.04 : 0.9), vary * (k ? 1.03 : 0.88), vary * (k ? 1.0 : 0.85));
    }
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  tg.setIndex(idx); tg.computeVertexNormals();
  const dNorm = normalFromCanvas(dTex.userData.canvas, 3);
  const trackMesh = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: dTex, vertexColors: true, normalMap: dNorm, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.96 }));
  trackMesh.receiveShadow = true; world.add(trackMesh);

  // Rails: a white tube on posts, inner and outer.
  const railMat = new THREE.MeshPhysicalMaterial({ color: ART.rail, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  for (const [d, h] of [[-0.4, 1.05], [W + 0.4, 1.15]]) {
    const pts = [];
    for (let s = 0; s < track.lap; s += 4) { const p = track.place(s, d); pts.push(new THREE.Vector3(p.x, h, p.z)); }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, 0.07, 6, true), railMat);
    rail.castShadow = true; world.add(rail);
    const count = Math.floor(track.lap / 3.2);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, h, 0.08), railMat, count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const p = track.place(i * 3.2, d);
      // Posts lean out from the rail as on real racecourse running rails.
      m.makeTranslation(p.x + p.nx * (d < 0 ? -0.25 : 0.25), h / 2, p.z + p.nz * (d < 0 ? -0.25 : 0.25));
      posts.setMatrixAt(i, m);
    }
    posts.castShadow = true; world.add(posts);
  }

  // Hedge and sponsor-style boards outside the rail along the home straight.
  {
    const s0 = track.finishS - 260, s1 = track.finishS + 70;
    const a = track.place(s0, W + 1.6), b = track.place(s1, W + 1.6);
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(b.x - a.x, 1.0, 0.9), new THREE.MeshStandardMaterial({ color: '#2e5e26', roughness: 1 }));
    hedge.position.set((a.x + b.x) / 2, 0.5, a.z); hedge.castShadow = hedge.receiveShadow = true; world.add(hedge);
    const boards = [['STABLE MANAGER', '#0b2619', '#e9c46a'], ['LAKEFRONT FEED CO.', '#ffffff', '#1f5fd1'], ['HAYLOFT RADIO', '#d6283a', '#ffffff'], ['NORTH SHORE TACK', '#f5c518', '#111111']];
    const mats = boards.map(([t, bg, fg]) => new THREE.MeshStandardMaterial({ map: boardTexture(t, bg, fg), roughness: 0.6 }));
    const backMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a' }), boardGeo = new THREE.BoxGeometry(12, 1.3, 0.12);
    for (let s = s0 + 8, i = 0; s < s1 - 8; s += 13, i++) {
      const p = track.place(s, W + 2.8);
      // Box face 5 points -z, toward the track on the home straight.
      const board = new THREE.Mesh(boardGeo, [backMat, backMat, backMat, backMat, backMat, mats[i % mats.length]]);
      board.position.set(p.x, 1.25, p.z); board.castShadow = true; world.add(board);
    }
  }

  // Furlong poles on the inner rail (counting down to the finish), red and white.
  const poleTex = (() => {
    const c = document.createElement('canvas'); c.width = 8; c.height = 64; const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#c8242f'; g.fillRect(0, i * 8, 8, 8); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const poleMat = new THREE.MeshStandardMaterial({ map: poleTex });
  for (let f = 1; f * 201.168 < track.raceLength; f++) {
    const p = track.place(track.finishS - f * 201.168, -1.4);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), poleMat);
    pole.position.set(p.x, 1.6, p.z); pole.castShadow = true; world.add(pole);
  }

  // Finish line, finish post and the judge's box.
  {
    const a = track.place(track.finishS, 0), b = track.place(track.finishS, W);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.35, W + 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    line.rotation.x = -Math.PI / 2; line.position.set((a.x + b.x) / 2, 0.02, (a.z + b.z) / 2); world.add(line);
    for (const d of [-1.6, W + 1.6]) {
      const p = track.place(track.finishS, d);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 10), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      post.position.set(p.x, 2.5, p.z); post.castShadow = true; world.add(post);
      (world.userData.finishPosts ||= []).push(post);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 24), new THREE.MeshStandardMaterial({ color: '#c8242f' }));
      disc.rotation.z = Math.PI / 2; disc.position.set(p.x, 5.2, p.z); world.add(disc);
      world.userData.finishPosts.push(disc);
    }
  }

  // Grandstand along the home straight, outside the outer rail.
  {
    const s0 = track.finishS - 230, s1 = track.finishS + 60;
    const len = s1 - s0, cx = -track.L / 2 + (s0 + s1) / 2;
    const z0 = track.R + W + 14;
    const stand = new THREE.Group(); stand.position.set(cx, 0, z0); world.add(stand);
    const concrete = new THREE.MeshStandardMaterial({ color: '#cfcac0', roughness: 0.9 });
    const cTex = crowdTexture(); cTex.repeat.set(len / 40, 1);
    // Apron and lawn in front.
    const apron = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 10), concrete);
    apron.position.set(0, 0.2, -6); apron.receiveShadow = true; stand.add(apron);
    // Seating slope with crowd.
    const slope = new THREE.Mesh(new THREE.PlaneGeometry(len, 30), new THREE.MeshStandardMaterial({ map: cTex, roughness: 1 }));
    // Faces the track, rows rise away from it. No roof shadow, so the crowd reads on TV.
    slope.rotation.x = -Math.PI / 2 - 0.55; cTex.flipY = false;
    slope.position.set(0, 8, 13); stand.add(slope);
    // Back wall, roof and columns.
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, 24, 2), new THREE.MeshStandardMaterial({ color: '#5a5f68', roughness: 1 })); back.position.set(0, 12, 27); stand.add(back);
    // The roof and its trusses are added in dressing.js over both tiers.
    // Ends.
    for (const sx of [-1, 1]) { const end = new THREE.Mesh(new THREE.BoxGeometry(2, 37, 34), concrete); end.position.set(sx * len / 2, 18.5, 17); stand.add(end); }
    // Lawn crowd in front of the stand: little standing people.
    const rng = makeRng(5);
    const n = 700;
    const ppl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.16, 1.35, 6), new THREE.MeshStandardMaterial({ roughness: 1 }), n);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshStandardMaterial({ roughness: 1 }), n);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    const shirts = ['#e8e8e8', '#d6283a', '#1f5fd1', '#f5c518', '#2b2b2b', '#22a35a', '#f2a3b5', '#8a5a3a'];
    const skins = ['#f1c9a5', '#c68c5a', '#8d5524', '#e0ac69'];
    for (let i = 0; i < n; i++) {
      const x = rng.range(-len / 2 + 3, len / 2 - 3), z = rng.range(-10, -2), hgt = rng.range(0.9, 1.08);
      m.makeScale(1, hgt, 1).setPosition(x, 0.4 + 0.68 * hgt, z); ppl.setMatrixAt(i, m);
      ppl.setColorAt(i, col.set(shirts[(rng.next() * shirts.length) | 0]));
      m.makeTranslation(x, 0.4 + 1.35 * hgt + 0.12, z); heads.setMatrixAt(i, m);
      heads.setColorAt(i, col.set(skins[(rng.next() * skins.length) | 0]));
    }
    ppl.castShadow = true; stand.add(ppl, heads);
    world.userData.stand = { group: stand, len, crowd: [ppl, heads] };
  }

  // Infield: pond, tote board, trees and flower beds.
  {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#3d7fa6', roughness: 0.15, metalness: 0.1 }));
    pond.scale.set(70, 26, 1); pond.rotation.x = -Math.PI / 2; pond.position.set(-40, 0.01, -20); world.add(pond);

    const tote = makeTote();
    const board = new THREE.Group(); board.position.set(30, 0, track.R - 42); world.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), new THREE.MeshBasicMaterial({ map: tote.texture }));
    face.position.y = 8; board.add(face);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(17, 9, 0.8), new THREE.MeshStandardMaterial({ color: '#1d2a22' }));
    frame.position.set(0, 8, -0.45); frame.castShadow = true; board.add(frame);
    for (const x of [-5, 5]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4, 0.6), new THREE.MeshStandardMaterial({ color: '#1d2a22' })); leg.position.set(x, 2, -0.4); board.add(leg); }
    world.userData.tote = tote;

    // Trees: inside the infield edges and around the outside of the course.
    const rng = makeRng(9);
    const trunks = [], crowns = [];
    const addTree = (x, z, s) => { trunks.push([x, z, s]); crowns.push([x, z, s]); };
    for (let i = 0; i < 220; i++) {
      const s = rng.next() * track.lap; const p = track.place(s, W + rng.range(30, 160));
      if (p.z > track.R + W && Math.abs(p.x - (-track.L / 2 + track.finishS - 85)) < 175) continue; // keep the stand clear
      addTree(p.x, p.z, rng.range(0.9, 1.6));
    }
    const tMat = new THREE.MeshStandardMaterial({ color: '#5b4330' }), cMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
    const tI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 3, 6), tMat, trunks.length);
    const cI = new THREE.InstancedMesh(treeCrown(), cMat, crowns.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
    trunks.forEach(([x, z, s], i) => { tI.setMatrixAt(i, m.compose(pv.set(x, 1.5 * s, z), q.identity(), sv.set(s, s, s))); });
    crowns.forEach(([x, z, s], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.next() * 6);
      cI.setMatrixAt(i, m.compose(pv.set(x, 4.4 * s, z), q, sv.set(s, s * 1.25, s)));
      cI.setColorAt(i, col.setHSL(0.27 + rng.range(-0.03, 0.03), 0.45, 0.25 + rng.range(-0.05, 0.05)));
    });
    tI.castShadow = cI.castShadow = true; world.add(tI, cI);

  }

  // Starting gate: eight stalls across the track at the start.
  {
    const gate = new THREE.Group();
    const gMat = new THREE.MeshStandardMaterial({ color: '#2a7a3a', roughness: 0.6 });
    const p0 = track.place(track.startS, 0);
    const stalls = 9, gap = 1.5, w = stalls * gap;
    for (let i = 0; i <= stalls; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3, 0.12), gMat);
      bar.position.set(0, 1.5, 0.85 + i * gap); bar.castShadow = true; gate.add(bar);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.6, w + 0.3), gMat); top.position.set(0, 3.2, 0.85 + w / 2); top.castShadow = true; gate.add(top);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4, 1.2), gMat); tower.position.set(0, 2, 0.85 + w + 1.2); gate.add(tower);
    gate.position.set(p0.x, 0, p0.z); // the start is on the home straight, where the track normal is +z
    gate.rotation.y = 0; gate.scale.z = Math.sign(p0.nz) || 1;
    world.add(gate);
    world.userData.gate = gate;
  }

  return world;
}
