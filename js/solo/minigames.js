// The four training minigames. Each takes over a container, plays, and resolves to a score 0..1.
// Scores become grades in js/care.js. Tests can set window.__solo.autoScore to skip play.
import { drawHorse, colorsOf } from './draw.js';

const now = () => performance.now() / 1000;

function stage(root, title, hint) {
  root.innerHTML = `<div class="mg"><div class="mg-top"><b>${title}</b><span class="mg-info"></span></div>
    <canvas class="mg-cv"></canvas><div class="mg-hint">${hint}</div></div>`;
  const cv = root.querySelector('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(root.clientWidth || 360, 520), h = Math.round(w * 1.05);
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  return { cv, ctx, w, h, info: root.querySelector('.mg-info'), hint: root.querySelector('.mg-hint') };
}

function loop(fn) {
  let last = now(), stop = false;
  const tick = () => { if (stop) return; const t = now(); const dt = Math.min(0.05, t - last); last = t; if (fn(dt) === false) stop = true; else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return () => { stop = true; };
}

function grass(ctx, w, h, top = 0.55) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#8cc4ec'); g.addColorStop(top, '#d6ecf8'); g.addColorStop(top, '#4f8f3a'); g.addColorStop(1, '#3b6e2b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

// ---------- Gate Drill: tap the moment the gate opens. Five tries. ----------
function gateDrill(root, horse) {
  return new Promise((done) => {
    const S = stage(root, 'Gate Drill', 'Wait for green, then tap fast. Tapping early is a false start.');
    const c = colorsOf(horse);
    const tries = 5; let n = 0, scores = [], state = 'wait', openAt = 0, shownAt = 0, msg = 'Get ready', phase = 0, runX = 0;
    const arm = () => { state = 'wait'; openAt = now() + 1.2 + Math.random() * 2.3; msg = 'Steady...'; runX = 0; };
    arm();
    const tap = (e) => {
      e.preventDefault();
      if (state === 'wait') { scores.push(0); msg = 'False start!'; state = 'result'; shownAt = now(); }
      else if (state === 'open') {
        const rt = now() - openAt;
        const sc = Math.max(0, Math.min(1, (0.75 - rt) / 0.5));
        scores.push(sc); msg = `${Math.round(rt * 1000)} ms ${sc > 0.85 ? 'Rocket!' : sc > 0.5 ? 'Good' : 'Slow'}`; state = 'result'; shownAt = now();
      }
    };
    S.cv.addEventListener('pointerdown', tap);
    const stop = loop((dt) => {
      const t = now();
      if (state === 'wait' && t >= openAt) state = 'open';
      if (state === 'open' && t - openAt > 1.2) { scores.push(0); msg = 'Too slow'; state = 'result'; shownAt = t; }
      if (state === 'result' && t - shownAt > 1.1) { n++; if (n >= tries) { stop(); S.cv.removeEventListener('pointerdown', tap); return done(scores.reduce((a, b) => a + b, 0) / tries); } arm(); }
      const { ctx, w, h } = S;
      grass(ctx, w, h);
      // Gate
      const gx = w * 0.42, gy = h * 0.62;
      const opened = state !== 'wait';
      if (state === 'result' && scores[scores.length - 1] > 0) { runX += dt * 260; phase = (phase + dt * 2.2) % 1; }
      drawHorse(ctx, c, gx - 20 + runX, gy + 40, 34, phase, true);
      ctx.fillStyle = '#c9ccd1'; ctx.fillRect(gx - 90, gy - 110, 12, 160); ctx.fillRect(gx + 60, gy - 110, 12, 160);
      ctx.fillStyle = '#e9c46a'; ctx.fillRect(gx - 90, gy - 120, 162, 14);
      ctx.fillStyle = opened ? 'rgba(80,220,120,0.9)' : 'rgba(220,60,60,0.9)';
      if (!opened) { ctx.fillRect(gx + 48, gy - 100, 14, 140); }
      ctx.beginPath(); ctx.arc(w / 2, h * 0.14, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 24px Arial'; ctx.textAlign = 'center'; ctx.fillText(msg, w / 2, h * 0.27);
      S.info.textContent = `Try ${Math.min(n + 1, tries)} of ${tries}`;
    });
  });
}

// ---------- Pace Work: hold to push, let go to ease. Stay in the green band. ----------
function paceWork(root, horse) {
  return new Promise((done) => {
    const S = stage(root, 'Pace Work', 'Press and hold to push on, let go to ease off. Keep the needle in the green.');
    const c = colorsOf(horse);
    const len = 14; let t = 0, v = 0.4, inBand = 0, pressing = false, phase = 0, scroll = 0;
    const down = (e) => { e.preventDefault(); pressing = true; }, up = () => { pressing = false; };
    S.cv.addEventListener('pointerdown', down); window.addEventListener('pointerup', up); S.cv.addEventListener('pointercancel', up);
    const stop = loop((dt) => {
      t += dt;
      const band = 0.5 + 0.22 * Math.sin(t * 0.55) + 0.08 * Math.sin(t * 1.7);
      const halfW = 0.09;
      v += (pressing ? 0.55 : -0.42) * dt + (Math.random() - 0.5) * 0.25 * dt;
      v = Math.max(0, Math.min(1, v));
      if (Math.abs(v - band) < halfW) inBand += dt;
      phase = (phase + dt * (0.8 + v * 2)) % 1; scroll += dt * (60 + v * 260);
      const { ctx, w, h } = S;
      grass(ctx, w, h, 0.45);
      ctx.fillStyle = '#f4f4f0'; for (let x = -(scroll % 60); x < w; x += 60) ctx.fillRect(x, h * 0.5, 6, 30);
      drawHorse(ctx, c, w * 0.42, h * 0.78, 40, phase, true);
      // gauge
      const gx = 24, gy = 30, gw = w - 48, gh = 26;
      ctx.fillStyle = '#0b2619'; ctx.fillRect(gx, gy, gw, gh);
      ctx.fillStyle = '#3ad07a'; ctx.fillRect(gx + (band - halfW) * gw, gy, halfW * 2 * gw, gh);
      ctx.fillStyle = '#fff'; ctx.fillRect(gx + v * gw - 3, gy - 6, 6, gh + 12);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px Arial'; ctx.textAlign = 'left'; ctx.fillText('EASY', gx, gy + gh + 22); ctx.textAlign = 'right'; ctx.fillText('FLAT OUT', gx + gw, gy + gh + 22);
      S.info.textContent = `${Math.max(0, len - t).toFixed(1)} s · in band ${Math.round(inBand / Math.max(t, 0.01) * 100)}%`;
      if (t >= len) { stop(); S.cv.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); done(Math.min(1, inBand / len / 0.85)); return false; }
    });
  });
}

// ---------- Turn School: drag left and right to stay on the rail line through the bends. ----------
function turnSchool(root, horse) {
  return new Promise((done) => {
    const S = stage(root, 'Turn School', 'Drag left and right to keep your horse on the white line. Too far in hits the rail.');
    const c = colorsOf(horse);
    const len = 14; let t = 0, x = 0.5, aim = 0.5, good = 0, phase = 0, bump = 0;
    const move = (e) => { e.preventDefault(); const r = S.cv.getBoundingClientRect(); aim = (e.clientX - r.left) / r.width; };
    S.cv.addEventListener('pointerdown', move); S.cv.addEventListener('pointermove', move);
    const lineAt = (tt) => 0.5 + 0.24 * Math.sin(tt * 0.9) + 0.1 * Math.sin(tt * 2.1 + 1);
    const stop = loop((dt) => {
      t += dt;
      x += (aim - x) * Math.min(1, dt * 5);
      const line = lineAt(t);
      const rail = line - 0.12;
      if (x < rail) { x = rail + 0.02; bump = 0.4; }
      bump = Math.max(0, bump - dt);
      if (Math.abs(x - line) < 0.06 && bump === 0) good += dt;
      phase = (phase + dt * 2.4) % 1;
      const { ctx, w, h } = S;
      ctx.fillStyle = '#a87a4f'; ctx.fillRect(0, 0, w, h);
      // Rail and line, scrolling down the screen (the horse runs up).
      for (let i = 0; i <= 40; i++) {
        const yy = h - (i / 40) * h; const tt = t + i * 0.06;
        const lx = lineAt(tt) * w, rx = (lineAt(tt) - 0.12) * w;
        ctx.fillStyle = '#4f8f3a'; ctx.fillRect(0, yy - h / 40, rx - 4, h / 40 + 1);
        ctx.fillStyle = '#f4f4f0'; ctx.fillRect(rx - 5, yy - h / 40, 5, h / 40 + 1);
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(lx - 2, yy - h / 40, 4, h / 40 + 1);
      }
      // horse seen from above, simple
      const hx = x * w, hy = h * 0.8;
      ctx.save(); ctx.translate(hx, hy);
      ctx.fillStyle = c.coat; ctx.beginPath(); ctx.ellipse(0, 0, 12, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -36, 6, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.silks; ctx.beginPath(); ctx.ellipse(0, -4, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.cap; ctx.beginPath(); ctx.arc(0, -10, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (bump) { ctx.fillStyle = '#ff5050'; ctx.font = 'bold 22px Arial'; ctx.textAlign = 'center'; ctx.fillText('RAIL!', w / 2, 40); }
      S.info.textContent = `${Math.max(0, len - t).toFixed(1)} s · on line ${Math.round(good / Math.max(t, 0.01) * 100)}%`;
      if (t >= len) { stop(); done(Math.min(1, good / len / 0.8)); return false; }
    });
  });
}

// ---------- Hill Sprints: tap on the beat. ----------
function hillSprints(root, horse) {
  return new Promise((done) => {
    const S = stage(root, 'Hill Sprints', 'Tap each time the ring closes on the hoof. Perfect taps drive up the hill.');
    const c = colorsOf(horse);
    const beats = 16; const start = now() + 1.2;
    const times = []; let tt = start; for (let i = 0; i < beats; i++) { times.push(tt); tt += Math.max(0.42, 0.7 - i * 0.017); }
    const hit = new Array(beats).fill(null); let score = 0, msg = '', msgAt = 0, climb = 0, phase = 0;
    const tap = (e) => {
      e.preventDefault();
      const t = now();
      let best = -1, bd = 9;
      times.forEach((b, i) => { if (hit[i] === null && Math.abs(t - b) < bd) { bd = Math.abs(t - b); best = i; } });
      if (best < 0 || bd > 0.25) { msg = 'Off beat'; msgAt = t; score -= 0.25; return; }
      const q = bd < 0.08 ? 1 : bd < 0.16 ? 0.55 : 0.2;
      hit[best] = q; score += q; msg = q === 1 ? 'Perfect!' : q > 0.5 ? 'Good' : 'Late'; msgAt = t; climb += q;
    };
    S.cv.addEventListener('pointerdown', tap);
    const stop = loop((dt) => {
      const t = now();
      times.forEach((b, i) => { if (hit[i] === null && t - b > 0.25) { hit[i] = 0; msg = 'Miss'; msgAt = t; } });
      phase = (phase + dt * 1.8) % 1;
      const { ctx, w, h } = S;
      ctx.fillStyle = '#8cc4ec'; ctx.fillRect(0, 0, w, h);
      // hill
      const tilt = 0.35;
      ctx.fillStyle = '#4f8f3a'; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.75); ctx.lineTo(w, h * 0.75 - w * tilt); ctx.lineTo(w, h); ctx.fill();
      const prog = Math.min(1, climb / beats);
      const hx = w * (0.12 + prog * 0.6), hy = h * 0.75 - (hx) * tilt;
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(-Math.atan(tilt)); drawHorse(ctx, c, 0, 0, 34, phase, true); ctx.restore();
      // beat ring
      const next = times.findIndex((b, i) => hit[i] === null);
      const cx = w / 2, cy = h * 0.2;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.stroke();
      if (next >= 0) {
        const dtb = times[next] - t;
        const r = 26 + Math.max(0, dtb) * 120;
        ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#0b2619'; ctx.font = 'bold 22px Arial'; ctx.textAlign = 'center';
      if (t - msgAt < 0.6) ctx.fillText(msg, cx, cy + 70);
      S.info.textContent = `Beat ${Math.min(beats, hit.filter((x) => x !== null).length)} of ${beats}`;
      if (hit.every((x) => x !== null) && t > times[beats - 1] + 0.4) { stop(); S.cv.removeEventListener('pointerdown', tap); done(Math.max(0, Math.min(1, score / beats / 0.9))); return false; }
    });
  });
}

export const MINIGAMES = { gate: gateDrill, pace: paceWork, turns: turnSchool, hill: hillSprints };

export function playMinigame(id, root, horse) {
  const auto = window.__solo && window.__solo.autoScore;
  if (typeof auto === 'number') return Promise.resolve(auto);
  return MINIGAMES[id](root, horse);
}
