// Broadcast helpers for the TV race: a recorder for the slow-motion replay,
// winning margins in racing terms, and the running race call. No DOM, no three.js.

export const LENGTH_M = 2.4; // one horse length, metres

// Margin between two finishers, from the time gap and the winner's speed.
export function marginText(metres) {
  const L = metres / LENGTH_M;
  if (L < 0.05) return 'a nose';
  if (L < 0.12) return 'a short head';
  if (L < 0.25) return 'a head';
  if (L < 0.4) return 'a neck';
  if (L < 0.62) return 'half a length';
  if (L < 0.87) return 'three-quarters of a length';
  if (L < 1.25) return 'a length';
  if (L < 1.75) return 'a length and a half';
  if (L > 10) return 'a distance';
  return `${Math.round(L)} lengths`;
}

// Metres between winner and second at the line, using the winner's average race speed.
export function finishMargin(w, s, raceLength) { return (s.finishTime - w.finishTime) * (raceLength / w.finishTime); }

// Keeps the last `seconds` of the race so the finish can be replayed.
export function createRecorder(count, seconds = 14, dt = 1 / 60) {
  const cap = Math.ceil(seconds / dt) + 2;
  const t = new Float64Array(cap), data = new Float32Array(cap * count * 3);
  let head = 0, size = 0;
  return {
    clear() { head = 0; size = 0; },
    push(time, runners) {
      t[head] = time;
      for (let i = 0; i < count; i++) {
        const o = (head * count + i) * 3, r = runners[i];
        data[o] = r.s; data[o + 1] = r.d; data[o + 2] = r.speed;
      }
      head = (head + 1) % cap; size = Math.min(cap, size + 1);
    },
    get start() { return size ? t[(head - size + cap) % cap] : 0; },
    // Runners as they were at `time`, interpolated between samples.
    at(time) {
      if (!size) return null;
      let lo = 0, hi = size - 1;
      const idx = (k) => (head - size + k + cap) % cap;
      if (time <= t[idx(0)]) hi = 0; else if (time >= t[idx(size - 1)]) lo = hi = size - 1;
      else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[idx(mid)] <= time) lo = mid; else hi = mid; }
      const a = idx(lo), b = idx(hi);
      const f = hi === lo ? 0 : (time - t[a]) / (t[b] - t[a]);
      const out = [];
      for (let i = 0; i < count; i++) {
        const oa = (a * count + i) * 3, ob = (b * count + i) * 3;
        out.push({ s: data[oa] + (data[ob] - data[oa]) * f, d: data[oa + 1] + (data[ob + 1] - data[oa + 1]) * f, speed: data[oa + 2] + (data[ob + 2] - data[oa + 2]) * f });
      }
      return out;
    },
  };
}

// The race call: a line of commentary at the start, every quarter mile, the turn for home,
// the last furlong and the finish. Returns a new line when there is one, else null.
export function createCaller(raceLength, name = (r) => `${r.id + 1} ${r.name}`) {
  let nextMark = 400, said = new Set();
  const lead = (o) => (o.length > 1 ? (o[0].prog - o[1].prog) : 0);
  return {
    reset() { nextMark = 400; said = new Set(); },
    update(state) {
      const o = state.order, L = o[0];
      if (!said.has('off') && state.t > 1.2) { said.add('off'); return "And they're off! A clean break."; }
      if (!said.has('early') && state.t > 7) {
        said.add('early'); return `${name(L)} shows the way early, ${name(o[1])} tracks the leader.`;
      }
      const toGo = raceLength - L.prog;
      if (L.finished) {
        const w = state.runners.find((r) => r.place === 1), s = state.runners.find((r) => r.place === 2);
        if (!said.has('win') && w && s) {
          said.add('win');
          return `${name(w)} wins it by ${marginText(finishMargin(w, s, raceLength))}!`;
        }
        return null;
      }
      if (toGo < 200 && !said.has('last')) {
        said.add('last');
        const gap = lead(o) / 2.4;
        return gap < 0.8 ? `Into the last furlong: ${name(L)} and ${name(o[1])} locked together!` : `${name(L)} kicks clear inside the last furlong!`;
      }
      if (toGo < 420 && !said.has('home')) {
        said.add('home');
        return `Turning for home, ${name(L)} leads. ${name(o[1])} and ${name(o[2])} are coming!`;
      }
      if (L.prog >= nextMark && toGo > 450) {
        nextMark += 400;
        const gap = lead(o);
        const by = gap < 1.2 ? 'narrowly' : `by ${marginText(gap)}`;
        return `${name(L)} leads ${by}. ${name(o[1])} second, ${name(o[2])} third, ${name(o[o.length - 1])} brings up the rear.`;
      }
      return null;
    },
  };
}
