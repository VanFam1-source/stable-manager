// Oval track geometry. Pure math, no DOM, shared by the sim and the renderer.
// s = distance along the inner rail, measured from the start of the home straight.
// d = metres out from the inner rail. Horses run counter-clockwise seen from above.
import { TRACK } from './data.js';

export function makeTrack(cfg = TRACK) {
  const L = cfg.straight, R = cfg.radius;
  const turn = Math.PI * R;
  const lap = 2 * L + 2 * turn;
  const finishS = L * cfg.finishFrac;
  const startS = mod(finishS - cfg.raceLength, lap);

  // Returns centre point on the inner rail, unit heading and outward normal.
  function at(s) {
    s = mod(s, lap);
    if (s < L) { // home straight, heading +x at z = +R
      return { x: -L / 2 + s, z: R, hx: 1, hz: 0, nx: 0, nz: 1, curve: 0 };
    }
    s -= L;
    if (s < turn) { // far turn around (+L/2, 0)
      const th = Math.PI / 2 - s / R;
      return { x: L / 2 + R * Math.cos(th), z: R * Math.sin(th), hx: Math.sin(th), hz: -Math.cos(th), nx: Math.cos(th), nz: Math.sin(th), curve: 1 };
    }
    s -= turn;
    if (s < L) { // back straight, heading -x at z = -R
      return { x: L / 2 - s, z: -R, hx: -1, hz: 0, nx: 0, nz: -1, curve: 0 };
    }
    s -= L; // home turn around (-L/2, 0)
    const th = -Math.PI / 2 - s / R;
    return { x: -L / 2 + R * Math.cos(th), z: R * Math.sin(th), hx: Math.sin(th), hz: -Math.cos(th), nx: Math.cos(th), nz: Math.sin(th), curve: 1 };
  }

  // World position for a runner at rail distance s, d metres off the rail.
  function place(s, d) {
    const p = at(s);
    return { x: p.x + p.nx * d, z: p.z + p.nz * d, hx: p.hx, hz: p.hz, nx: p.nx, nz: p.nz, curve: p.curve };
  }

  // How much rail distance a runner covers per metre run, d metres out.
  function railFactor(s, d) {
    return at(s).curve ? R / (R + d) : 1;
  }

  return { L, R, width: cfg.width, lap, turn, finishS, startS, raceLength: cfg.raceLength, at, place, railFactor };
}

export function mod(a, n) { return ((a % n) + n) % n; }
