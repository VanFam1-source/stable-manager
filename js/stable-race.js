// The real race: horses run on their stats, riders whip and hold. Pure logic, no DOM, no three.js,
// runs headless in Node. Same runner shape as the look-test sim (s, d, prog, speed, place,
// finishTime...), so the 3D race view can draw it later without changes.
//
// How a horse runs (numbers in data.js RACE):
//   speed stat        sets cruising pace
//   stamina stat      sets how much breath it has for the distance
//   grit stat         how much it keeps going once out of breath
//   agility stat      helps cornering
//   break skill       how fast it leaves the gate
//   rating skill      how cheaply it runs, and how much holding saves
//   cornering skill   how little it loses on the turns
//   fight skill       extra push when another horse is alongside late
//   kick skill        the closing burst in the last 400 m, if breath is left
//   fatigue, bond     tired horses run slower; bonded horses answer the whip better
// Riders: whip() gives a push that costs breath and wears down the whip-effect meter. Whips land
// best in the horse's sweet spots for its running style. hold(true) settles the horse: a little
// slower, much cheaper on breath, and the whip meter comes back faster.

import { RACE } from './data.js';
import { makeRng } from './rng.js';
import { runningStyle } from './care.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// entries: [{ horse: record, rider: 'player' | 'cpu', jockey?: 0..1 (cpu skill) , handicap?: m/s }]
// race: { distance, surface: 'turf'|'dirt', handicap?: bool }
export function createStableRace(track, entries, race, seed = 1, cfg = RACE) {
  const rng = makeRng(seed);
  const dist = race.distance;
  const furlongs = dist / 201.168;
  const runners = entries.map((e, i) => {
    const h = e.horse;
    const st = h.stats, sk = h.skills, g = h.genes;
    const style = runningStyle(h);
    const base = cfg.cruise + (st.speed - 50) * cfg.speedPerPoint;
    const need = dist / 1400 * cfg.tank;
    const tank = need * (1 + (st.stamina - 50) * cfg.tankPerStamina / 100 * Math.max(1, dist / 1400));
    let bonus = 0;
    const lean = race.surface === 'dirt' ? g.surface : -g.surface;
    bonus += lean * cfg.surfaceGain;
    bonus -= Math.min(4, Math.abs(g.distance - furlongs)) * cfg.distanceLoss;
    bonus -= (e.handicap || 0);
    return {
      id: i, name: h.name, horse: h, rider: e.rider || 'cpu', jockey: e.jockey ?? 0.7, style,
      base, bonus, tank, breath: tank, burn0: cfg.burnShare * need * base / dist,
      fatigueMul: 1 - (h.condition.fatigue / 100) * cfg.fatigueLoss,
      bondMul: cfg.bondWhip[0] + (cfg.bondWhip[1] - cfg.bondWhip[0]) * h.condition.bond / 100,
      corner: cfg.cornerLoss * (1 - clamp((sk.cornering * 0.7 + st.agility * 0.3) / 100, 0, 1)),
      gateDelay: cfg.gateDelay[1] - (cfg.gateDelay[1] - cfg.gateDelay[0]) * sk.break / 100 + rng.range(0, 0.15),
      noise: 0, noiseTarget: 0, noiseClock: 0,
      push: 0, meter: 1, held: false, whips: 0, lastWhip: -9, aiClock: rng.range(0, 1),
      run: 0, s: track.startS, prog: 0,
      d: cfg.laneStart + i * cfg.laneGap, dTarget: cfg.laneStart + i * cfg.laneGap,
      speed: 0, finished: false, finishTime: null, place: null,
    };
  });

  const state = { t: 0, runners, order: runners.slice(), finishedCount: 0, done: false, doneAt: null, track, seed, race };

  // How strong a whip is right now, 0..1+, before it is applied.
  function whipStrength(r) {
    const frac = clamp(r.prog / dist, 0, 1);
    const inZone = (cfg.zones[r.style] || cfg.zones.any).some(([a, b]) => frac >= a && frac <= b);
    return r.meter * r.bondMul * (inZone ? 1 : cfg.offZone);
  }

  function whip(id) {
    const r = runners[id];
    if (!r || r.finished || state.t < r.gateDelay) return 0;
    const eff = whipStrength(r);
    r.push = Math.min(cfg.whipMaxStack, r.push + cfg.whipBoost * eff);
    r.meter = Math.max(0, r.meter - cfg.whipSpend);
    r.breath -= cfg.whipCost;
    r.whips++; r.lastWhip = state.t;
    return eff;
  }
  function hold(id, on) { const r = runners[id]; if (r) r.held = !!on; }

  // Computer riders: settle when short of breath, whip in the sweet spots, drive to the line.
  function cpuRide(r, dt) {
    r.aiClock -= dt;
    const toGo = dist - r.prog;
    const frac = r.prog / dist;
    const burnLeft = toGo / r.base * r.burn0;
    r.held = frac > 0.1 && frac < 0.8 && r.breath < burnLeft * (1.0 + 0.12 * r.jockey);
    if (r.aiClock > 0) return;
    r.aiClock = 0.9 + rng.range(0, 0.8) * (1.4 - r.jockey);
    const inZone = (cfg.zones[r.style] || cfg.zones.any).some(([a, b]) => frac >= a && frac <= b);
    // Better jockeys keep a sharper eye on breath and whip only at a fuller meter.
    const margin = 1.25 - 0.2 * r.jockey;
    const spare = r.breath > burnLeft * margin + cfg.whipCost * 2;
    const late = toGo < 320 && r.breath > burnLeft * 1.05 + cfg.whipCost;
    if ((late && r.meter > 0.2) || (inZone && spare && r.meter > 0.3 + 0.4 * r.jockey)) {
      r.held = false; whip(r.id);
    }
  }

  function step(dt = cfg.dt) {
    state.t += dt;
    const t = state.t;
    for (const r of runners) {
      if (r.rider === 'cpu' && !r.finished) cpuRide(r, dt);
      r.noiseClock -= dt;
      if (r.noiseClock <= 0) { r.noiseTarget = rng.gauss() * cfg.noise; r.noiseClock = rng.range(0.6, 1.4) * cfg.noiseTime; }
      r.noise += (r.noiseTarget - r.noise) * Math.min(1, dt / cfg.noiseTime * 2);

      const h = r.horse, sk = h.skills, st = h.stats;
      const toGo = dist - r.prog;
      let target = r.base + r.bonus + r.noise + r.push;
      // Closing kick, paid for with breath.
      if (toGo < cfg.kickAt && r.breath > 0) {
        const k = 1 - Math.max(0, toGo) / cfg.kickAt;
        target += cfg.kickGain * (sk.kick / 100) * k * Math.min(1, r.breath / 15);
      }
      // Fight: someone alongside in the last 600 m.
      if (toGo < 600) {
        const near = runners.some((o) => o !== r && !o.finished && Math.abs(o.prog - r.prog) < cfg.bodyLength);
        if (near) target += cfg.fightGain * (sk.fight / 100);
      }
      if (r.held) target *= 1 - cfg.holdSlow;
      if (r.breath <= 0) target -= cfg.emptySlow * (1 - st.grit * 0.005);
      const p = track.at(r.s);
      if (p.curve) target *= 1 - r.corner;
      target *= r.fatigueMul;
      if (r.finished) target = Math.max(4, r.speed - 3.2 * (t - r.finishTime));
      // Gate.
      const go = t - r.gateDelay;
      if (go <= 0) target = 0;
      else { const ramp = Math.min(1, go / cfg.breakTime); target *= ramp * (2 - ramp); }
      r.speed += (target - r.speed) * Math.min(1, dt * 2.5);

      // Breath, whip push and meter.
      if (!r.finished && go > 0) {
        const ratio = r.speed / r.base;
        let burn = r.burn0 * ratio * ratio * (1 - (sk.rating - 50) * 0.002);
        if (r.held) burn *= cfg.burnHeld * (1 - sk.rating * 0.002);
        r.breath = Math.max(-1, r.breath - burn * dt);
      }
      r.push *= Math.exp(-dt / cfg.whipFade);
      r.meter = Math.min(1, r.meter + cfg.whipRecover * (r.held ? 2 : 1) * dt);
    }

    // Traffic, as in the look test: boxed-in horses ease off or swing wide.
    for (const r of runners) {
      if (r.finished) continue;
      let blocked = null;
      for (const o of runners) {
        if (o === r) continue;
        const gap = o.prog - r.prog;
        if (gap > 0 && gap < cfg.bodyLength * 1.3 && Math.abs(o.d - r.d) < cfg.bodyWidth) {
          if (!blocked || gap < blocked.gap) blocked = { o, gap };
        }
      }
      if (blocked) {
        r.speed = Math.min(r.speed, blocked.o.speed + 0.15);
        r.dTarget = blocked.o.d + cfg.bodyWidth * 1.15;
      } else {
        let inside = cfg.laneStart * 0.6;
        for (const o of runners) {
          if (o === r) continue;
          if (Math.abs(o.prog - r.prog) < cfg.bodyLength * 1.1 && o.d < r.d) inside = Math.max(inside, o.d + cfg.bodyWidth * 1.1);
        }
        r.dTarget = Math.min(r.dTarget, Math.max(inside, r.dTarget - 0.5));
        if (r.dTarget < inside) r.dTarget = inside;
      }
      r.dTarget = clamp(r.dTarget, 0.9, track.width - 1.5);
      const dd = r.dTarget - r.d;
      r.d += Math.sign(dd) * Math.min(Math.abs(dd), cfg.laneDrift * dt * (blocked ? 2 : 1));
    }

    for (const r of runners) {
      const d = r.speed * dt;
      r.run += d;
      const ds = d * track.railFactor(r.s, r.d);
      r.s += ds; r.prog += ds;
      if (!r.finished && r.prog >= dist) {
        r.finished = true;
        r.finishTime = t - (r.prog - dist) / Math.max(0.1, ds / dt);
        r.place = ++state.finishedCount;
      }
    }
    state.order = runners.slice().sort((a, b) => (a.place && b.place) ? a.place - b.place : (a.place ? -1 : b.place ? 1 : b.prog - a.prog));
    if (!state.done && state.finishedCount === runners.length) { state.done = true; state.doneAt = t; }
    return state;
  }

  // What a rider's panel shows for one runner.
  function panel(id) {
    const r = runners[id];
    return {
      breath: clamp(r.breath / r.tank, 0, 1), meter: r.meter, strength: whipStrength(r), held: r.held,
      position: state.order.indexOf(r) + 1, toGo: Math.max(0, dist - r.prog), speed: r.speed, whips: r.whips,
      inZone: (cfg.zones[r.style] || cfg.zones.any).some(([a, b]) => r.prog / dist >= a && r.prog / dist <= b),
    };
  }

  return { state, step, whip, hold, panel };
}

// Run a whole race headless. ride(race, t) is called every step for scripted player riding in tests.
export function runStableRace(track, entries, race, seed, ride = null, maxSeconds = 400) {
  const rc = createStableRace(track, entries, race, seed);
  while (!rc.state.done && rc.state.t < maxSeconds) { if (ride) ride(rc, rc.state.t); rc.step(); }
  return rc.state;
}
