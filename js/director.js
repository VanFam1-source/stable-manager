// Broadcast-style camera director. Picks shots, cuts between them, chases the pack.
// Pure maths over the race state plus a THREE camera; no DOM.
import * as THREE from 'three';
import { DIRECTOR } from './data.js';

export const SHOTS = ['crane', 'gate', 'chase', 'side', 'head', 'blimp', 'rail', 'finish', 'winner'];

export function createDirector(camera, track, cfg = DIRECTOR) {
  let shot = 'gate', held = 0, hold = 5, auto = true, cutIndex = 0;
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
  let snap = true, railAnchor = 0, fov = 40;
  let rand = 0.37;
  const nextRand = () => (rand = (rand * 9301 + 49297) % 233280 / 233280);

  function cut(name) {
    shot = name; held = 0; snap = true; cutIndex++;
    hold = cfg.holdMin + (cfg.holdMax - cfg.holdMin) * nextRand();
  }

  // Pack summary: leader, centre of the leading group, and their heading.
  function pack(state) {
    const live = state.order;
    const lead = live[0];
    const n = Math.min(5, live.length);
    let cx = 0, cz = 0, sAvg = 0, dAvg = 0;
    for (let i = 0; i < n; i++) { const r = live[i]; const p = track.place(r.s, r.d); cx += p.x; cz += p.z; sAvg += r.prog; dAvg += r.d; }
    cx /= n; cz /= n; sAvg /= n; dAvg /= n;
    const lp = track.place(lead.s, lead.d);
    const midS = track.startS + sAvg;
    return { lead, lp, cx, cz, midS, dAvg, mid: track.place(midS, dAvg) };
  }

  const ROTATE_STRAIGHT = ['chase', 'side', 'crane', 'rail', 'head', 'chase', 'side'];
  const ROTATE_TURN = ['blimp', 'chase', 'head'];

  // Shots the race situation demands, or null to let the rotation run.
  function forcedShot(state, pk) {
    const toGo = track.raceLength - pk.lead.prog;
    if (pk.lead.finished) return state.t - pk.lead.finishTime > 2.5 ? 'winner' : 'finish';
    if (toGo < 110) return 'finish';
    if (toGo < cfg.finishCamFrom) return 'side';
    if (state.t < 2.2) return 'crane';
    if (state.t < 6.5) return 'gate';
    return null;
  }

  function update(state, dt) {
    const pk = pack(state);
    held += dt;
    if (auto) {
      const f = forcedShot(state, pk);
      if (f) { if (f !== shot) cut(f); }
      else if (held > hold || shot === 'gate') {
        const list = track.at(pk.midS).curve ? ROTATE_TURN : ROTATE_STRAIGHT;
        let next = list[cutIndex % list.length];
        if (next === shot) next = list[(cutIndex + 1) % list.length];
        cut(next);
      }
    }
    if (snap && shot === 'rail') railAnchor = pk.midS + 45;

    const m = pk.mid, H = { x: m.hx, z: m.hz }, N = { x: m.nx, z: m.nz };
    fov = 40;
    switch (shot) {
      case 'gate': { // side-on from the outside, slightly ahead of the stalls
        const g = track.place(track.startS + 14, -16);
        const c = track.place(track.startS + Math.max(0, pk.lead.prog * 0.6), 6);
        wantPos.set(g.x, 5, g.z); wantLook.set(c.x, 1.2, c.z); fov = 42; break;
      }
      case 'crane': { // high wide from the infield: the field with the grandstand behind
        const a = track.place(pk.midS - 25, -32);
        const c = track.place(pk.midS + 15, track.width + 10);
        wantPos.set(a.x, 16, a.z); wantLook.set(c.x * 0.6 + m.x * 0.4, 7, c.z * 0.6 + m.z * 0.4); fov = 50; break;
      }
      case 'chase': { // behind and above, slightly outside: the classic race view
        wantPos.set(m.x - H.x * 24 + N.x * 10, 8.5, m.z - H.z * 24 + N.z * 10);
        wantLook.set(m.x + H.x * 8, 1.0, m.z + H.z * 8); fov = 42; break;
      }
      case 'side': { // tracking camera on the outside, level with the leaders
        // From the infield side, so the stand is the backdrop on the home straight.
        const a = track.place(pk.midS + 4, -20);
        wantPos.set(a.x, 4.5, a.z); wantLook.set(pk.lp.x * 0.5 + m.x * 0.5, 1.2, pk.lp.z * 0.5 + m.z * 0.5); fov = 34; break;
      }
      case 'head': { // ahead of the leader, looking back at the field
        const a = track.place(pk.lead.s + 26, pk.lead.d + 2.5);
        wantPos.set(a.x, 2.6, a.z); wantLook.set(m.x, 1.2, m.z); fov = 30; break;
      }
      case 'blimp': { // high and wide from the infield
        const a = track.place(pk.midS - 30, -45);
        wantPos.set(a.x, 62, a.z); wantLook.set(m.x, 0, m.z); fov = 38; break;
      }
      case 'rail': { // fixed low camera on the inner rail; the field sweeps past
        const a = track.place(railAnchor, -1.8);
        wantPos.set(a.x, 1.3, a.z); wantLook.set(m.x, 1.3, m.z); fov = 46; break;
      }
      case 'finish': { // finish line shot
        // High in the infield, square to the line, the stand filling the background.
        const a = track.place(track.finishS - 4, -24);
        const c = track.place(Math.min(pk.lead.s, track.finishS + 25), track.width * 0.4);
        wantPos.set(a.x, 9, a.z); wantLook.set(c.x * 0.7 + m.x * 0.3, 1.0, c.z * 0.7 + m.z * 0.3); fov = 28; break;
      }
      case 'winner': { // close tracking shot on the winner pulling up
        const w = state.runners.find((r) => r.place === 1) || pk.lead;
        const p = track.place(w.s, w.d);
        wantPos.set(p.x + p.nx * 7 + p.hx * 5, 2.4, p.z + p.nz * 7 + p.hz * 5); wantLook.set(p.x, 1.5, p.z); fov = 34; break;
      }
    }
    if (snap) { pos.copy(wantPos); look.copy(wantLook); snap = false; }
    else {
      const k = 1 - Math.exp(-cfg.followLerp * dt);
      if (shot === 'rail' || shot === 'gate') pos.copy(wantPos); else pos.lerp(wantPos, k);
      look.lerp(wantLook, Math.min(1, k * 1.8));
    }
    camera.position.copy(pos); camera.lookAt(look);
    if (camera.fov !== fov) { camera.fov += (fov - camera.fov) * 0.2; camera.updateProjectionMatrix(); }
    return pk;
  }

  return {
    update, cut,
    get shot() { return shot; },
    get auto() { return auto; }, set auto(v) { auto = v; },
    next() { auto = false; cut(SHOTS[(SHOTS.indexOf(shot) + 1) % SHOTS.length]); },
    reset() { auto = true; cutIndex = 0; cut('crane'); },
  };
}
