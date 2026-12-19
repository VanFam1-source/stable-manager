// Extra course dressing that makes the place feel alive: a second stand tier and press box,
// roof flags that wave, a lawn crowd that bounces as the field comes home, infield gardens.
// Everything is built in code. call tick(t, excite) every frame; excite is 0..1.
import * as THREE from 'three';
import { makeRng } from './rng.js';
import { crowdTexture } from './textures.js';

export function dressCourse(world, track) {
  const stand = world.userData.stand;
  const time = { value: 0 }, excite = { value: 0 };
  const rng = makeRng(41);
  const W = track.width;

  if (stand) {
    const { group, len } = stand;
    const concrete = new THREE.MeshStandardMaterial({ color: '#d6d1c6', roughness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({ color: '#203040', roughness: 0.15, metalness: 0.4, emissive: '#2a3a48', emissiveIntensity: 0.25 });

    // Upper tier: a second crowd slope above the first, set back under a taller roof.
    const cTex = crowdTexture(); cTex.repeat.set(len / 40, 1); cTex.flipY = false;
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(len - 30, 16), new THREE.MeshStandardMaterial({ map: cTex, roughness: 1 }));
    upper.rotation.x = -Math.PI / 2 - 0.62; upper.position.set(0, 23, 24); group.add(upper);
    const upperBack = new THREE.Mesh(new THREE.BoxGeometry(len - 30, 14, 1.5), new THREE.MeshStandardMaterial({ color: '#4d535c', roughness: 1 }));
    upperBack.position.set(0, 30, 32); group.add(upperBack);
    // Balcony front between the tiers, with a cream fascia band.
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(len - 30, 1.6, 1), concrete);
    balcony.position.set(0, 17.2, 17.2); balcony.castShadow = true; group.add(balcony);

    // High roof on trusses.
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2d5a3d', roughness: 0.55, metalness: 0.2 });
    const roof2 = new THREE.Mesh(new THREE.BoxGeometry(len - 6, 0.7, 34), roofMat);
    roof2.position.set(0, 37, 17); roof2.rotation.x = -0.1; roof2.castShadow = true; group.add(roof2);
    const trussMat = new THREE.MeshStandardMaterial({ color: '#e8e6e0', roughness: 0.4, metalness: 0.3 });
    for (let x = -len / 2 + 18; x < len / 2 - 14; x += 22) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 34), trussMat);
      t.position.set(x, 38, 17); t.rotation.x = -0.1; group.add(t);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 38, 0.6), trussMat); leg.position.set(x, 19, 33); group.add(leg);
    }

    // Press box and judges' glass at the finish end of the upper tier.
    const fx = (track.finishS - (track.finishS - 230 + track.finishS + 60) / 2);
    const press = new THREE.Mesh(new THREE.BoxGeometry(34, 5, 6), glass);
    press.position.set(fx, 33.5, 12); group.add(press);
    const pressFrame = new THREE.Mesh(new THREE.BoxGeometry(35, 0.6, 6.6), concrete); pressFrame.position.set(fx, 36.2, 12); group.add(pressFrame);
    const pressBase = new THREE.Mesh(new THREE.BoxGeometry(35, 0.6, 6.6), concrete); pressBase.position.set(fx, 30.8, 12); group.add(pressBase);

    // Big clock above the finish.
    const clockC = document.createElement('canvas'); clockC.width = clockC.height = 128;
    const g = clockC.getContext('2d');
    g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1d2a22'; g.lineWidth = 6; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.fillStyle = '#1d2a22'; g.fillRect(64 + Math.cos(a) * 48 - 3, 64 + Math.sin(a) * 48 - 3, 6, 6); }
    g.lineWidth = 7; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 26); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(96, 70); g.stroke();
    const clockTex = new THREE.CanvasTexture(clockC); clockTex.colorSpace = THREE.SRGBColorSpace;
    const clock = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.5 }));
    clock.position.set(fx, 41.5, 8.4); clock.rotation.y = Math.PI; group.add(clock);
    const clockBack = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.6, 32), new THREE.MeshStandardMaterial({ color: '#1d2a22' }));
    clockBack.rotation.x = Math.PI / 2; clockBack.position.set(fx, 41.5, 8.8); group.add(clockBack);

    // Flags along the roof edge, waving in the vertex shader.
    const flagGeo = new THREE.PlaneGeometry(3, 1.8, 8, 2); flagGeo.translate(1.5, 0, 0);
    const flagCols = ['#d6283a', '#1f5fd1', '#f5c518', '#22a35a', '#ffffff', '#e9c46a'];
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    flagMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = uTime * 6.0 + position.x * 1.7 + float(gl_InstanceID) * 1.3;
          transformed.z += sin(ph) * 0.25 * (position.x / 3.0);
          transformed.y += cos(ph * 0.7) * 0.06 * (position.x / 3.0);`);
    };
    const nFlags = Math.floor((len - 30) / 20);
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, nFlags);
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 5, 6);
    const poles = new THREE.InstancedMesh(poleGeo, trussMat, nFlags);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < nFlags; i++) {
      const x = -len / 2 + 25 + i * 20;
      poles.setMatrixAt(i, m.makeTranslation(x, 40, 8.5));
      flags.setMatrixAt(i, m.makeTranslation(x, 41.5, 8.5).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 + 0.6)));
      flags.setColorAt(i, c.set(flagCols[i % flagCols.length]));
    }
    group.add(flags, poles);

    // Lawn crowd bounce: phase per instance, stronger as the field comes home.
    for (const mesh of stand.crowd) {
      mesh.material.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = time; sh.uniforms.uExcite = excite;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uExcite;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float id = float(gl_InstanceID);
            float rate = 2.0 + fract(id * 0.618) * 3.0;
            float hop = max(0.0, sin(uTime * rate * (1.0 + uExcite * 1.6) + id * 2.39));
            transformed.y += hop * (0.02 + uExcite * 0.22);`);
      };
      mesh.material.customProgramCacheKey = () => 'crowd-bounce';
    }
  }

  // Infield gardens near the tote and a ring of shrubs, well inside the camera lines.
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  const shrubGeo = new THREE.IcosahedronGeometry(1, 1);
  const n = 90, shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, n);
  const bloomCols = ['#d83a5a', '#f2c230', '#f5f2ea', '#8a4fd1', '#ff8a3c'];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, rx = 36 + rng.range(-2, 2), rz = 14 + rng.range(-1, 1);
    const big = i % 3 === 0;
    pv.set(-40 + Math.cos(a) * rx, big ? 0.5 : 0.35, -20 + Math.sin(a) * rz);
    const sc = big ? rng.range(0.9, 1.3) : rng.range(0.5, 0.7);
    m.compose(pv, q.identity(), sv.set(sc, sc * 0.75, sc));
    shrubs.setMatrixAt(i, m);
    shrubs.setColorAt(i, big ? c.setHSL(0.29, 0.45, 0.24 + rng.range(-0.04, 0.04)) : c.set(bloomCols[(rng.next() * bloomCols.length) | 0]));
  }
  shrubs.castShadow = true; world.add(shrubs);

  // A fountain jet in the pond.
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.8, 7, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.55, roughness: 0.1 }));
  jet.position.set(-40, 3.5, -20); world.add(jet);

  return {
    tick(t, e) { time.value = t; excite.value += (e - excite.value) * 0.05; jet.scale.y = 1 + Math.sin(t * 3) * 0.05; },
  };
}
