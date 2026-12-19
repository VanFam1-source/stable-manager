// Little synthesised sounds (Web Audio), no files. Muted state is saved.
// sfx.play('tap' | 'ok' | 'whip' | 'gate' | 'grade' | 'fanfare' | 'sad' | 'eat' | 'love' | 'meh' | 'coin')
// sfx.hooves(speed) keeps a gallop rhythm going; sfx.crowd(level 0..1) swells a crowd roar.
const KEY = 'stable-manager.muted';
let ctx = null, master = null, noiseBuf = null, crowdNode = null, crowdGain = null, hoofT = 0;
export let muted = localStorage.getItem(KEY) === '1';

function ac() {
  if (ctx) return ctx;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  ctx = new C(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
// Browsers only allow sound after a tap: call on the first pointerdown.
export function unlock() { const c = ac(); if (c && c.state === 'suspended') c.resume(); }
export function setMuted(m) { muted = m; localStorage.setItem(KEY, m ? '1' : '0'); if (master) master.gain.value = m ? 0 : 0.55; if (m) crowd(0); }

function tone(freq, t0, dur, type = 'square', vol = 0.15, slide = 0) {
  const c = ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(t0, dur, freq, q = 1, vol = 0.3, type = 'bandpass') {
  const c = ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
}

export function play(name) {
  if (muted || !ac()) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'tap': tone(880, t, 0.05, 'square', 0.06); break;
    case 'ok': tone(660, t, 0.07, 'square', 0.08); tone(990, t + 0.06, 0.1, 'square', 0.08); break;
    case 'whip': noise(t, 0.09, 3200, 2, 0.6, 'highpass'); tone(1800, t, 0.05, 'sawtooth', 0.05, 0.3); break;
    case 'gate': noise(t, 0.25, 400, 0.7, 0.6); tone(220, t, 0.25, 'square', 0.08, 0.5); [0, 0.12, 0.24].forEach((d) => tone(1046, t + 0.3 + d, 0.09, 'square', 0.07)); break;
    case 'grade': [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.07, 0.14, 'square', 0.08)); break;
    case 'fanfare': [[523, 0], [523, 0.12], [523, 0.24], [698, 0.36], [880, 0.6], [784, 0.84], [1046, 1.0]].forEach(([f, d]) => { tone(f, t + d, d === 1.0 ? 0.6 : 0.16, 'square', 0.09); tone(f / 2, t + d, 0.16, 'triangle', 0.08); }); break;
    case 'sad': [392, 349, 311].forEach((f, i) => tone(f, t + i * 0.2, 0.28, 'triangle', 0.1)); break;
    case 'eat': [0, 0.13, 0.26].forEach((d) => noise(t + d, 0.07, 1400, 3, 0.35)); break;
    case 'love': [784, 988, 1175].forEach((f, i) => tone(f, t + i * 0.09, 0.18, 'sine', 0.12)); break;
    case 'meh': tone(330, t, 0.18, 'triangle', 0.08); break;
    case 'coin': tone(988, t, 0.07, 'square', 0.07); tone(1319, t + 0.07, 0.22, 'square', 0.07); break;
    default: break;
  }
}

// Hoof beats: call every frame with ground speed (m/s). Four-beat gallop rhythm.
export function hooves(speed, dt) {
  if (muted || !ctx || speed < 2) return;
  hoofT -= dt;
  if (hoofT <= 0) {
    const t = ctx.currentTime, stride = 6.4 / Math.max(4, speed);
    [0, 0.09, 0.17, 0.24].forEach((d, i) => noise(t + d * stride * 2, 0.06, 160 + i * 25, 1.2, 0.22, 'lowpass'));
    hoofT = stride;
  }
}

// Crowd roar, 0 = silent.
export function crowd(level) {
  if (!ctx) return;
  if (!crowdNode && level > 0 && !muted) {
    crowdNode = ctx.createBufferSource(); crowdNode.buffer = noiseBuf; crowdNode.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0;
    crowdNode.connect(f); f.connect(crowdGain); crowdGain.connect(master); crowdNode.start();
  }
  if (crowdGain) crowdGain.gain.setTargetAtTime(muted ? 0 : level * 0.25, ctx.currentTime, 0.4);
}

export function vibrate(ms) { if (!muted && navigator.vibrate) navigator.vibrate(ms); }
