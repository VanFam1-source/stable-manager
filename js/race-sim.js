// Look-test race simulation. No DOM, no three.js, runs headless in Node.
// It is NOT the real game's race rules. It only makes eight horses run a
// believable race (break, settle, jostle for the rail, kick home) so the
// camera and the art have something to show.
import { SIM } from './data.js';
import { makeRng } from './rng.js';

export function createRace(track, horses, seed = 1, cfg = SIM) {
  const rng = makeRng(seed);
  const runners = horses.map((h, i) => {
    const ability = rng.gauss() * cfg.spread;
    return {
      id: i,
      name: h.name,
      ability,                       // m/s above or below cruise
      finishPower: rng.range(-1, 1), // closer (+) or fader (-)
      noise: 0, noiseTarget: 0, noiseClock: 0,
      run: 0,                        // metres travelled along own path
      s: track.startS,               // rail distance (wraps by lap)
      prog: 0,                       // rail metres since the start (does not wrap)
      d: cfg.laneStart + i * cfg.laneGap,
      dTarget: cfg.laneStart + i * cfg.laneGap,
      speed: 0,
      finished: false, finishTime: null, place: null,
    };
  });

  const state = { t: 0, runners, order: runners.slice(), finishedCount: 0, done: false, doneAt: null, track, seed };

  function step(dt = cfg.dt) {
    state.t += dt;
    const t = state.t;
    for (const r of runners) {
      // Pace noise drifts toward a new random target every few seconds.
      r.noiseClock -= dt;
      if (r.noiseClock <= 0) { r.noiseTarget = rng.gauss() * cfg.noise; r.noiseClock = rng.range(0.6, 1.4) * cfg.noiseTime; }
      r.noise += (r.noiseTarget - r.noise) * Math.min(1, dt / cfg.noiseTime * 2);

      const toGo = track.raceLength - r.prog;
      let target = cfg.cruise + r.ability + r.noise;
      if (!r.finished && toGo < cfg.kickAt) {
        const k = 1 - Math.max(0, toGo) / cfg.kickAt;
        target += r.finishPower > 0 ? r.finishPower * cfg.kickGain * k + 0.6 * k : r.finishPower * cfg.fadeGain * k + 0.6 * k;
      }
      if (r.finished) target = Math.max(4, r.speed - 3.2 * (t - r.finishTime)); // pull up
      const ramp = Math.min(1, t / cfg.breakTime);
      target *= ramp * (2 - ramp);
      r.speed += (target - r.speed) * Math.min(1, dt * 2.5);
    }

    // Traffic: a horse boxed in behind another eases off or swings wide.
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
        r.dTarget = blocked.o.d + cfg.bodyWidth * 1.15; // go around on the outside
      } else {
        // Drift toward the rail if there is room on the inside.
        let inside = cfg.laneStart * 0.6;
        for (const o of runners) {
          if (o === r) continue;
          if (Math.abs(o.prog - r.prog) < cfg.bodyLength * 1.1 && o.d < r.d) inside = Math.max(inside, o.d + cfg.bodyWidth * 1.1);
        }
        r.dTarget = Math.min(r.dTarget, Math.max(inside, r.dTarget - 0.5));
        if (r.dTarget < inside) r.dTarget = inside;
      }
      r.dTarget = Math.min(Math.max(r.dTarget, 0.9), track.width - 1.5);
      const dd = r.dTarget - r.d;
      r.d += Math.sign(dd) * Math.min(Math.abs(dd), cfg.laneDrift * dt * (blocked ? 2 : 1));
    }

    for (const r of runners) {
      const dist = r.speed * dt;
      r.run += dist;
      const ds = dist * track.railFactor(r.s, r.d);
      r.s += ds; r.prog += ds;
      if (!r.finished && r.prog >= track.raceLength) {
        r.finished = true;
        // Interpolate the exact crossing time.
        r.finishTime = t - (r.prog - track.raceLength) / Math.max(0.1, ds / dt);
        r.place = ++state.finishedCount;
      }
    }

    state.order = runners.slice().sort((a, b) => (a.place && b.place) ? a.place - b.place : (a.place ? -1 : b.place ? 1 : b.prog - a.prog));
    if (!state.done && state.finishedCount === runners.length) { state.done = true; state.doneAt = t; }
    return state;
  }

  return { state, step };
}

// Run a whole race headless and return the result.
export function runRace(track, horses, seed, cfg = SIM, maxSeconds = 200) {
  const race = createRace(track, horses, seed, cfg);
  while (!race.state.done && race.state.t < maxSeconds) race.step();
  return race.state;
}
