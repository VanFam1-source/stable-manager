// Procedural canvas textures, so the look test ships with no image files.
import * as THREE from 'three';
import { makeRng } from './rng.js';

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

export function dirtTexture(base) {
  const [c, g] = canvas(512, 512);
  const rng = makeRng(7);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  // Speckle.
  for (let i = 0; i < 26000; i++) {
    const v = rng.range(-28, 22);
    g.fillStyle = `rgba(${v > 0 ? 255 : 40},${v > 0 ? 235 : 25},${v > 0 ? 200 : 10},${Math.abs(v) / 260})`;
    const s = rng.range(1, 3);
    g.fillRect(rng.next() * 512, rng.next() * 512, s, s);
  }
  // Harrow lines run along the track (texture v axis).
  for (let x = 0; x < 512; x += 6) {
    g.fillStyle = `rgba(60,35,15,${0.06 + rng.next() * 0.06})`;
    g.fillRect(x + rng.range(-1, 1), 0, 2, 512);
  }
  // Hoof scuffs and small clods.
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${rng.next() < 0.5 ? '70,42,20' : '200,160,120'},${rng.range(0.15, 0.35)})`;
    g.beginPath(); g.ellipse(rng.next() * 512, rng.next() * 512, rng.range(1.5, 4), rng.range(2, 6), 0, 0, Math.PI * 2); g.fill();
  }
  const t = tex(c, true); t.userData.canvas = c; return t;
}

export function grassTexture(a, b) {
  const [c, g] = canvas(512, 512);
  const rng = makeRng(11);
  // Mowing stripes.
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 64, 0, 64, 512); }
  for (let i = 0; i < 30000; i++) {
    const l = rng.next();
    g.fillStyle = `rgba(${l > 0.5 ? 120 : 20},${l > 0.5 ? 170 : 60},${l > 0.5 ? 80 : 20},0.10)`;
    g.fillRect(rng.next() * 512, rng.next() * 512, 1.5, 3);
  }
  const t = tex(c, true); t.userData.canvas = c; return t;
}

export function crowdTexture() {
  const [c, g] = canvas(1024, 256);
  const rng = makeRng(23);
  g.fillStyle = '#7d8593'; g.fillRect(0, 0, 1024, 256);
  const shirts = ['#e8e8e8', '#d6283a', '#1f5fd1', '#f5c518', '#2b2b2b', '#22a35a', '#f2a3b5', '#8a5a3a', '#ffffff', '#6b6bd6'];
  for (let row = 0; row < 16; row++) {
    const y = row * 16 + 4;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y + 10, 1024, 3); // seat row shadow
    for (let x = 0; x < 1024; x += 7) {
      if (rng.next() < 0.12) continue;
      const px = x + rng.range(-1.5, 1.5);
      g.fillStyle = shirts[(rng.next() * shirts.length) | 0];
      g.fillRect(px, y + 5, 5, 7);
      g.fillStyle = ['#f1c9a5', '#c68c5a', '#8d5524', '#e0ac69'][(rng.next() * 4) | 0];
      g.fillRect(px + 1, y + 1, 3, 4);
    }
  }
  return tex(c, true);
}

// Distant horizon: hills, tree line and a city skyline on a transparent canvas.
export function horizonTexture() {
  const [c, g] = canvas(4096, 512);
  const rng = makeRng(31);
  // Far hills.
  g.fillStyle = '#8fa9b8';
  g.beginPath(); g.moveTo(0, 512);
  for (let x = 0; x <= 4096; x += 32) g.lineTo(x, 330 - 40 * Math.sin(x / 300) - 25 * Math.sin(x / 97 + 1) );
  g.lineTo(4096, 512); g.fill();
  // City skyline, in two clusters.
  for (const [cx, span] of [[900, 700], [2900, 500]]) {
    for (let i = 0; i < 46; i++) {
      const w = rng.range(18, 60), h = rng.range(40, 200) * (1 - Math.abs(i - 23) / 30);
      const x = cx - span / 2 + rng.next() * span;
      g.fillStyle = `rgb(${110 + rng.next() * 20},${130 + rng.next() * 20},${150 + rng.next() * 20})`;
      g.fillRect(x, 360 - h, w, h + 160);
    }
  }
  // Near tree line.
  g.fillStyle = '#2f5a2c';
  g.beginPath(); g.moveTo(0, 512);
  for (let x = 0; x <= 4096; x += 12) g.lineTo(x, 380 - rng.range(0, 26));
  g.lineTo(4096, 512); g.fill();
  g.fillStyle = '#284d26'; g.fillRect(0, 395, 4096, 117);
  return tex(c);
}

export function numberTexture(num, bg, fg) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  g.fillStyle = fg; g.font = 'bold 92px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 64, 70);
  return tex(c);
}

// Jockey silks: base colour with a pattern.
export function silksTexture(h) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = h.silks; g.fillRect(0, 0, 128, 128);
  g.fillStyle = h.sleeve;
  if (h.pattern === 'hoops') { for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 14); }
  else if (h.pattern === 'sash') { g.save(); g.translate(64, 64); g.rotate(-0.8); g.fillRect(-100, -14, 200, 28); g.restore(); }
  else if (h.pattern === 'diamond') { g.beginPath(); g.moveTo(64, 14); g.lineTo(108, 64); g.lineTo(64, 114); g.lineTo(20, 64); g.fill(); }
  else if (h.pattern === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 18 : 42, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a)); }
    g.fill();
  }
  return tex(c);
}

export function dustSprite(hard = false) {
  const [c, g] = canvas(64, 64);
  if (hard) { g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill(); return new THREE.CanvasTexture(c); }
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}

// Tote board face: redrawn live with the running order.
export function makeTote() {
  const [c, g] = canvas(512, 256);
  const t = tex(c);
  function draw(order, cloth, timeText) {
    g.fillStyle = '#0c1a12'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#e9c46a'; g.lineWidth = 6; g.strokeRect(4, 4, 504, 248);
    g.fillStyle = '#e9c46a'; g.font = 'bold 34px Arial'; g.textAlign = 'left'; g.fillText('ORDER', 22, 48);
    g.textAlign = 'right'; g.fillText(timeText, 490, 48);
    order.slice(0, 8).forEach((id, i) => {
      const x = 26 + i * 60, y = 90;
      g.fillStyle = cloth[id]; g.fillRect(x, y, 50, 70);
      g.fillStyle = id === 1 || id === 3 ? '#111' : '#fff';
      g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.fillText(String(id + 1), x + 25, y + 52);
      g.fillStyle = '#e9c46a'; g.font = 'bold 26px Arial'; g.fillText(String(i + 1), x + 25, y + 110);
    });
    t.needsUpdate = true;
  }
  return { texture: t, draw };
}

// Turns a canvas's brightness into a tangent-space normal map, so flat ground catches light.
export function normalFromCanvas(src, strength = 2) {
  const w = src.width, h = src.height;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h); const out = g.createImageData(w, h);
  const H = (x, y) => { x = (x + w) % w; y = (y + h) % h; const i = (y * w + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 765; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// Sponsor-style boards along the rail: our own made-up names only.
export function boardTexture(text, bg, fg) {
  const [c, g] = canvas(512, 64);
  g.fillStyle = bg; g.fillRect(0, 0, 512, 64);
  g.fillStyle = fg; g.font = 'bold 40px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 34);
  return tex(c);
}
