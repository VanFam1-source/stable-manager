// The phone's race screen: a 2D trackside view that follows your horse, a mini map of the oval,
// and the rider's panel with WHIP (tap) and HOLD (press and hold). Runs js/stable-race.js.
import { TRACK, RACE, CLOTH } from '../data.js';
import { makeTrack } from '../track.js';
import { createStableRace } from '../stable-race.js';
import { drawHorse, colorsOf } from './draw.js';
import * as sfx from './sfx.js';
import { createRace3D } from './race3d.js';

const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const textOn = (i) => (i === 1 || i === 3 ? '#111' : '#fff');

export function runRaceView(root, { race, entries, stall, seed, speed = 1, use3d = true }) {
  return new Promise((done) => {
    root.innerHTML = `
      <div class="rv">
        <div class="rv-top"><div><b>${race.name}</b><small>${race.distance} m · ${race.surface} · ${race.className}</small></div>
          <div class="rv-pos"><span id="rvPos">-</span><small id="rvGo">${race.distance} m</small></div></div>
        <div class="rv-stage"><canvas id="rvView"></canvas><canvas id="rv3d" hidden></canvas><canvas id="rvMap"></canvas><div id="rvMsg" class="rv-msg">Loading the gate</div></div>
        <div class="rv-panel">
          <div class="rv-bars">
            <label>BREATH<div class="sm-meter"><i id="rvBreath"></i></div></label>
            <label>WHIP<div class="sm-meter hot"><i id="rvWhip"></i></div><em id="rvZone">SWEET SPOT</em></label>
          </div>
          <div class="rv-btns"><button id="rvHold" class="sm-btn blue hold"><span>HOLD</span></button><button id="rvWhipBtn" class="sm-btn red whipbtn"><span>WHIP</span></button></div>
        </div>
      </div>`;
    const $ = (id) => root.querySelector(`#${id}`);
    const view = $('rvView'), map = $('rvMap');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const stageEl = root.querySelector('.rv-stage');
    let W = 360, H = 240;
    const fit = () => {
      W = stageEl.clientWidth || 360; H = stageEl.clientHeight || 240;
      view.width = W * dpr; view.height = H * dpr; view.style.width = `${W}px`; view.style.height = `${H}px`;
      map.width = 110 * dpr; map.height = 64 * dpr; map.style.width = '110px'; map.style.height = '64px';
      if (three) { three.size(W, H); cv3.style.width = `${W}px`; cv3.style.height = `${H}px`; }
    };
    let three = null; const cv3 = root.querySelector('#rv3d');
    fit(); window.addEventListener('resize', fit);
    const ctx = view.getContext('2d'), mctx = map.getContext('2d');

    const track = makeTrack({ ...TRACK, raceLength: race.distance });
    const rc = createStableRace(track, entries, race, seed);
    const me = stall;
    const cols = entries.map((e) => colorsOf(e.horse));

    // Controls. Pointer events so a phone and a mouse both work; vibrate on a whip if allowed.
    const whipBtn = $('rvWhipBtn'), holdBtn = $('rvHold');
    const doWhip = (e) => { e.preventDefault(); if (!started) return; const eff = rc.whip(me); whipBtn.classList.remove('hit'); void whipBtn.offsetWidth; whipBtn.classList.add('hit'); sfx.vibrate(eff > 0.6 ? 25 : 8); sfx.play('whip'); flash = eff; if (three) three.whipFx(eff); };
    const holdOn = (e) => { e.preventDefault(); rc.hold(me, true); holdBtn.classList.add('on'); };
    const holdOff = () => { rc.hold(me, false); holdBtn.classList.remove('on'); };
    whipBtn.addEventListener('pointerdown', doWhip);
    holdBtn.addEventListener('pointerdown', holdOn);
    holdBtn.addEventListener('pointerup', holdOff); holdBtn.addEventListener('pointerleave', holdOff); holdBtn.addEventListener('pointercancel', holdOff);
    const keys = (e) => { if (e.repeat) return; if (e.key === ' ' || e.key === 'w') doWhip(e); if (e.key === 'h' || e.key === 'Shift') holdOn(e); };
    const keyUp = (e) => { if (e.key === 'h' || e.key === 'Shift') holdOff(); };
    window.addEventListener('keydown', keys); window.addEventListener('keyup', keyUp);

    let started = false, countdown = 3.2, flash = 0, acc = 0, last = performance.now(), ended = false;
    const msg = $('rvMsg');

    function draw(dt) {
      const st = rc.state, r0 = st.runners[me];
      if (three) { three.update(dt); drawMap(); return; }
      const px = W / 26;                 // pixels per metre
      const camX = r0.prog;
      const top = H * 0.36, laneS = (H * 0.5) / 14;
      // sky, stands, infield
      const sky = ctx.createLinearGradient(0, 0, 0, top);
      sky.addColorStop(0, '#6fa8dc'); sky.addColorStop(1, '#cfe6f7');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, top);
      // far stands (parallax)
      const pf = (camX * px * 0.25) % 160;
      for (let x = -pf - 160; x < W + 160; x += 160) {
        ctx.fillStyle = '#d9d4c8'; ctx.fillRect(x, top * 0.35, 130, top * 0.45);
        ctx.fillStyle = '#7a1f2a'; ctx.fillRect(x - 6, top * 0.3, 142, top * 0.08);
        ctx.fillStyle = '#b7b1a4'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 6, top * (0.45 + k * 0.08), 118, 3);
      }
      ctx.fillStyle = '#4f8f3a'; ctx.fillRect(0, top * 0.8, W, top * 0.2 + 2);
      // dirt
      ctx.fillStyle = race.surface === 'turf' ? '#5e9c44' : '#a87a4f'; ctx.fillRect(0, top, W, H - top);
      ctx.fillStyle = race.surface === 'turf' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      const off = (camX * px) % 40;
      for (let x = -off; x < W; x += 40) ctx.fillRect(x, top, 20, H - top);
      // inner rail
      ctx.fillStyle = '#f4f4f0'; ctx.fillRect(0, top - 8, W, 5);
      const postOff = (camX * px) % (px * 8);
      for (let x = -postOff; x < W; x += px * 8) ctx.fillRect(x, top - 8, 3, 14);
      // distance poles every 200 m to go, finish post
      for (let m = 0; m <= race.distance; m += 200) {
        const at = race.distance - m;
        const x = W * 0.42 + (at - camX) * px;
        if (x < -40 || x > W + 40) continue;
        if (m === 0) {
          ctx.fillStyle = '#d6283a'; ctx.fillRect(x - 3, top - 70, 6, 80); ctx.fillStyle = '#fff'; ctx.fillRect(x - 14, top - 78, 28, 14);
          ctx.fillStyle = '#d6283a'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('FINISH', x, top - 67);
        } else {
          ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, top - 40, 4, 40);
          ctx.fillStyle = '#0b2619'; ctx.fillRect(x - 16, top - 54, 32, 16);
          ctx.fillStyle = '#e9c46a'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center'; ctx.fillText(`${m}`, x, top - 42);
        }
      }
      // horses, far lane first
      const list = st.runners.slice().sort((a, b) => a.d - b.d);
      for (const r of list) {
        const x = W * 0.42 + (r.prog - camX) * px;
        if (x < -80 || x > W + 80) continue;
        const y = top + 18 + r.d * laneS;
        const scale = px * (0.85 + r.d * 0.02);
        const phase = (r.run / 6.4) % 1;
        drawHorse(ctx, cols[r.id], x, y, scale, r.speed > 0.5 ? phase : 0.1, true, { bg: CLOTH[r.id], fg: textOn(r.id), n: String(r.id + 1) });
        if (r.id === me) {
          ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.moveTo(x, y - scale * 2.6); ctx.lineTo(x - 7, y - scale * 2.6 - 12); ctx.lineTo(x + 7, y - scale * 2.6 - 12); ctx.fill();
        }
      }
      // starting gate before the off
      if (st.t < 3) {
        const gx = W * 0.42 + (0 - camX) * px + px * 1.8;
        ctx.globalAlpha = Math.max(0, 1 - st.t / 3);
        ctx.fillStyle = '#c9ccd1'; ctx.fillRect(gx, top - 30, 8, H - top + 30);
        ctx.fillStyle = '#e9c46a'; ctx.fillRect(gx - 30, top - 36, 60, 8);
        ctx.globalAlpha = 1;
      }
      if (flash > 0) { ctx.fillStyle = `rgba(233,196,106,${Math.min(0.35, flash * 0.35)})`; ctx.fillRect(0, 0, W, H); flash = Math.max(0, flash - 0.08); }

      drawMap();
    }
    function drawMap() {
      const st = rc.state;
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mctx.clearRect(0, 0, 110, 64);
      mctx.fillStyle = 'rgba(8,20,14,0.75)'; mctx.fillRect(0, 0, 110, 64);
      const sc = 96 / (track.L + 2 * track.R + 40);
      mctx.strokeStyle = '#a87a4f'; mctx.lineWidth = 5; mctx.beginPath();
      for (let s = 0; s <= track.lap; s += 20) { const p = track.place(s, 6); const mx = 55 + p.x * sc, my = 32 + p.z * sc; s ? mctx.lineTo(mx, my) : mctx.moveTo(mx, my); }
      mctx.closePath(); mctx.stroke();
      const fp = track.place(track.finishS, 0); mctx.fillStyle = '#fff'; mctx.fillRect(55 + fp.x * sc - 1, 32 + fp.z * sc - 1, 2, 7);
      for (const r of st.runners) {
        const p = track.place(r.s, r.d); mctx.fillStyle = r.id === me ? '#e9c46a' : CLOTH[r.id];
        mctx.beginPath(); mctx.arc(55 + p.x * sc, 32 + p.z * sc, r.id === me ? 3.5 : 2.2, 0, Math.PI * 2); mctx.fill();
      }
    }

    function hud() {
      const p = rc.panel(me);
      $('rvPos').textContent = `${ord(p.position)}`;
      $('rvGo').textContent = rc.state.runners[me].finished ? 'FINISHED' : `${Math.ceil(p.toGo / 10) * 10} m to go`;
      const b = $('rvBreath'); b.style.width = `${p.breath * 100}%`; b.className = p.breath < 0.15 ? 'low' : '';
      $('rvWhip').style.width = `${Math.min(1, p.strength) * 100}%`;
      $('rvZone').style.visibility = p.inZone && started ? 'visible' : 'hidden';
    }

    function frame(t) {
      if (ended) return;
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (!started) {
        countdown -= dt;
        msg.textContent = countdown > 2.2 ? 'In the gate' : countdown > 0 ? `${Math.ceil(countdown)}` : "They're off!";
        if (countdown <= 0) { started = true; sfx.play('gate'); setTimeout(() => { msg.hidden = true; }, 700); }
      } else {
        acc += dt * speed;
        while (acc >= RACE.dt) { rc.step(RACE.dt); acc -= RACE.dt; }
      }
      draw(started ? dt * speed : dt); hud();
      const st = rc.state;
      const mine = st.runners[me];
      sfx.hooves(mine.finished ? 0 : mine.speed, dt);
      const lead = st.order[0];
      sfx.crowd(started ? (st.done ? 0.2 : 0.25 + 0.75 * Math.max(0, 1 - (race.distance - lead.prog) / 500)) : 0.1);
      if (st.runners[me].finished && !st.done && !msg.dataset.fin) {
        msg.dataset.fin = '1'; msg.hidden = false; msg.textContent = `${ord(st.runners[me].place)}!`;
      }
      if (st.done && st.t - st.doneAt > 1.2) {
        ended = true; sfx.crowd(0); if (three) three.dispose();
        window.removeEventListener('keydown', keys); window.removeEventListener('keyup', keyUp); window.removeEventListener('resize', fit);
        done(st);
        return;
      }
      requestAnimationFrame(frame);
    }
    const begin = () => requestAnimationFrame((t) => { last = t; frame(t); });
    if (use3d) {
      createRace3D(cv3, track, rc, me).then((t3) => {
        three = t3; cv3.hidden = false; view.hidden = true; fit(); begin();
      }).catch((e) => { console.warn('3D race unavailable, using 2D', e); begin(); });
    } else begin();
    // Test hook.
    window.__solo = Object.assign(window.__solo || {}, { race: rc });
  });
}
