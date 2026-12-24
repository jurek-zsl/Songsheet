// helpers for the tests: renders a song and looks at the sound
const load = require('./load.js');
const world = new Function(load('reader', 'sound', 'session') + '\nreturn { S: Score(), Studio: Studio };')();
const RATE = 44100;
function render(text, seconds, waves) {
  // the whole song as one Float32Array (the left side and the right side), without the engine's limiter being touched
  const whole = world.Studio().Whole(text, waves || {}, -1, false), L = [], R = [];
  let n = 0, b;
  while ((b = whole.next()) && n < (seconds || 60) * RATE) { L.push(b.L); R.push(b.R); n += b.n; }
  const join = (a) => { const o = new Float32Array(n); let at = 0; for (const x of a) { o.set(x, at); at += x.length; } return o; };
  return { L: join(L), R: join(R), n };
}
// the pitch of a piece of sound in hertz, near a pitch that is expected, by the phase of one sine in two windows
function hertz(x, from, long, guess) {
  let f = guess;
  for (let round = 0; round < 4; round++) {
    const n = Math.floor(long * RATE / 2), a = Math.floor(from * RATE), w = 2 * Math.PI * f / RATE, phase = (s) => {
      let re = 0, im = 0;
      for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), v = x[s + i] * h; re += v * Math.cos(w * (s + i)); im -= v * Math.sin(w * (s + i)); }
      return Math.atan2(im, re);
    };
    let d = phase(a + n) - phase(a);
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    f += (d / n) * RATE / (2 * Math.PI);
  }
  return f;
}
const cents = (f, note) => 1200 * Math.log2(f / 440) + 6900 - note * 100;
// when sounds start, in seconds: where the loudness jumps
function starts(x, step = 0.001, jump = 3, floor = 0.004) {
  const h = Math.floor(step * RATE), out = []; let slow = 0, last = -1;
  for (let i = 0; i + h < x.length; i += h) {
    let p = 0; for (let k = 0; k < h; k++) p = Math.max(p, Math.abs(x[i + k]));
    if (p > floor && p > slow * jump && i / RATE - last > 0.03) { out.push(i / RATE); last = i / RATE; }
    slow = Math.max(p, slow * 0.93);
  }
  return out;
}
function level(x, from, long) { let s = 0; const a = Math.floor(from * RATE), n = Math.floor(long * RATE); for (let i = a; i < a + n; i++) s += x[i] * x[i]; return Math.sqrt(s / n); }
module.exports = { S: world.S, Studio: world.Studio, render, hertz, cents, starts, level, RATE };
