// 2D horse drawing for the phone: a side-on galloping horse with jockey, in the horse's own
// coat, markings and silks. Our own simple shapes, drawn in code.
import { toRunner } from '../horse.js';

// Colours for a record, cached on the record object's id.
const cache = new Map();
export function colorsOf(h) {
  const key = `${h.id}:${h.rev}`;
  if (!cache.has(key)) cache.set(key, { ...toRunner(h), legs: h.look.legs, faceMark: h.look.face });
  return cache.get(key);
}

// Draw a horse facing right. x,y = ground point under the belly. s = metres to pixels scale
// (the horse is about 2.6 m long). phase = gallop cycle 0..1. rider = draw a jockey.
export function drawHorse(ctx, c, x, y, s, phase = 0, rider = true, cloth = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const a = phase * Math.PI * 2;
  const bob = Math.sin(a * 2) * 0.04;
  // Legs: two pairs, each swinging. Far legs darker.
  const leg = (hipX, hipY, swing, far, i) => {
    const len = 0.95;
    const ang = swing;
    const kx = hipX + Math.sin(ang) * len * 0.5, ky = hipY + Math.cos(ang) * len * 0.5;
    const fx = kx + Math.sin(ang * 0.4 - 0.2) * len * 0.5, fy = ky + Math.cos(ang * 0.4 - 0.2) * len * 0.5;
    ctx.strokeStyle = far ? shade(c.mane, -0.25) : c.mane;
    ctx.lineWidth = 0.17;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    if (c.legs & (1 << i)) { ctx.strokeStyle = '#f2ece2'; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo((kx + fx) / 2, (ky + fy) / 2); ctx.lineTo(fx, fy); ctx.stroke(); }
  };
  const by = -1.35 + bob;
  leg(-0.75, by + 0.2, Math.sin(a + 0.6) * 0.75, true, 2);
  leg(0.7, by + 0.2, Math.sin(a + 2.4) * 0.75, true, 0);
  // Tail
  ctx.strokeStyle = c.mane; ctx.lineWidth = 0.16;
  ctx.beginPath(); ctx.moveTo(-1.05, by - 0.15); ctx.quadraticCurveTo(-1.5, by - 0.1 + Math.sin(a) * 0.1, -1.6, by + 0.45); ctx.stroke();
  // Body
  ctx.fillStyle = c.coat;
  ctx.beginPath(); ctx.ellipse(0, by, 1.1, 0.42, 0, 0, Math.PI * 2); ctx.fill();
  // Neck and head
  ctx.beginPath();
  ctx.moveTo(0.65, by - 0.25); ctx.lineTo(1.25, by - 0.95); ctx.lineTo(1.5, by - 0.85); ctx.lineTo(1.05, by + 0.1); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(1.42, by - 0.92); ctx.rotate(0.55);
  ctx.beginPath(); ctx.ellipse(0.22, 0, 0.36, 0.15, 0, 0, Math.PI * 2); ctx.fill();
  if (['strip', 'blaze', 'bald', 'star', 'snip'].includes(c.faceMark)) {
    ctx.fillStyle = '#f2ece2';
    if (c.faceMark === 'star') { ctx.beginPath(); ctx.arc(0.02, -0.08, 0.05, 0, Math.PI * 2); ctx.fill(); }
    else if (c.faceMark === 'snip') { ctx.beginPath(); ctx.arc(0.5, -0.04, 0.05, 0, Math.PI * 2); ctx.fill(); }
    else ctx.fillRect(0, -0.14, 0.55, c.faceMark === 'strip' ? 0.05 : 0.09);
  }
  ctx.fillStyle = c.coat; ctx.beginPath(); ctx.moveTo(-0.08, -0.1); ctx.lineTo(-0.02, -0.3); ctx.lineTo(0.06, -0.1); ctx.fill(); // ear
  ctx.restore();
  // Mane
  ctx.strokeStyle = c.mane; ctx.lineWidth = 0.1;
  ctx.beginPath(); ctx.moveTo(0.7, by - 0.38); ctx.lineTo(1.25, by - 1.0); ctx.stroke();
  // Near legs
  leg(-0.65, by + 0.2, Math.sin(a) * 0.75, false, 3);
  leg(0.8, by + 0.2, Math.sin(a + 1.8) * 0.75, false, 1);
  // Saddle cloth
  if (cloth) { ctx.fillStyle = cloth.bg; ctx.fillRect(-0.35, by - 0.3, 0.6, 0.5); ctx.fillStyle = cloth.fg; ctx.font = 'bold 0.36px Arial'; ctx.textAlign = 'center'; ctx.fillText(cloth.n, -0.05, by + 0.08); }
  if (rider) {
    const jy = by - 0.45 + Math.sin(a * 2 + 1) * 0.03;
    ctx.fillStyle = '#f4f1ea'; // breeches
    ctx.beginPath(); ctx.ellipse(-0.05, jy + 0.05, 0.28, 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.silks; // body, leaning forward
    ctx.save(); ctx.translate(0.05, jy - 0.25); ctx.rotate(0.9);
    ctx.fillRect(-0.3, -0.16, 0.6, 0.32);
    if (c.pattern === 'hoops' || c.pattern === 'stripes') { ctx.fillStyle = c.sleeve; ctx.fillRect(-0.1, -0.16, 0.1, 0.32); ctx.fillRect(0.12, -0.16, 0.08, 0.32); }
    else if (c.pattern === 'sash') { ctx.strokeStyle = c.sleeve; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(-0.3, -0.16); ctx.lineTo(0.3, 0.16); ctx.stroke(); }
    else if (c.pattern !== 'plain') { ctx.fillStyle = c.sleeve; ctx.beginPath(); ctx.arc(0, 0, 0.08, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = c.cap; ctx.beginPath(); ctx.arc(0.38, jy - 0.5, 0.13, 0, Math.PI * 2); ctx.fill(); // cap
    ctx.strokeStyle = c.sleeve; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(0.2, jy - 0.35); ctx.lineTo(0.7, jy - 0.15); ctx.stroke(); // arm to reins
  }
  ctx.restore();
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// A small canvas with the horse standing still, for cards and lists.
export function portrait(h, w = 120, hgt = 90, rider = false) {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = hgt * dpr; cv.style.width = `${w}px`; cv.style.height = `${hgt}px`;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  drawHorse(ctx, colorsOf(h), w * 0.42, hgt * 0.97, hgt / 3.3, 0.1, rider);
  return cv;
}
