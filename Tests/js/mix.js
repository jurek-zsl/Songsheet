// node Tests/js/mix.js : buses, making room for another line, tone, squeeze, phaser, flanger, and the newer parts of own sounds
const { render, S } = require('./render.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const RATE = 44100, T = 'tempo 120\nmaster: space 0\n';
const why = (t) => { const p = S.read(t).problems; return p.length ? p[0].text : ''; };
const play = (t, sec) => { const w = why(t); ok(!w, w + '\n' + t); return render(t, sec); };
const rms = (x, a, b) => { let s = 0; a = Math.round(a * RATE); b = Math.round(b * RATE); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const db = (a, b) => 20 * Math.log10(a / b);
// how loud one pitch is
const at = (x, f, a, b) => { let re = 0, im = 0; a = Math.round(a * RATE); b = Math.round(b * RATE); for (let i = a; i < b; i++) { const w = 2 * Math.PI * f * i / RATE, h = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i - a) / (b - a)); re += x[i] * h * Math.cos(w); im += x[i] * h * Math.sin(w); } return 4 * Math.hypot(re, im) / (b - a); };
const same = (a, b) => { let m = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

// a bus without effects changes nothing; with effects it works on all its lines at once
{ const a = play(T + 'sound one: sine\none: C4 - - -\npiano: E4 . G4 .').L, b = play(T + 'bus band:\nsound one: sine\none to band: C4 - - -\npiano to band: E4 . G4 .').L; ok(same(a, b) < 1e-6, 'an empty bus ' + same(a, b));
  const c = play(T + 'bus band: volume 50\nsound one: sine\none to band: C4 - - -\npiano to band: E4 . G4 .').L; ok(Math.abs(db(rms(c, 0.2, 1.5), rms(a, 0.2, 1.5)) + 6.02) < 0.1, 'half as loud ' + db(rms(c, 0.2, 1.5), rms(a, 0.2, 1.5)));
  const d = play(T + 'bus band: volume 50\n[a]\nbus band: volume 100\npiano to band: C4 E4\n[b]\npiano to band: C4 E4\n').L; ok(Math.abs(db(rms(d, 2.1, 3), rms(d, 0.1, 1)) + 6) < 0.6, /* the notes before still ring */ 'a bus that is different in one part ' + db(rms(d, 2.1, 3), rms(d, 0.1, 1))); }
// making room
{ const base = 'sound hold: sine sustain 100\nsound tick: noise 1\n', hold = 'hold ', still = play(T + base + 'hold: C4 - - -').L;
  const kick = (t) => { const x = play(T + base + t).L; return [0.52, 0.75, 1.02, 1.25].map((s) => Math.round(db(at(x, 261.63, s, s + 0.06), at(still, 261.63, s, s + 0.06)))); };
  const g = kick('rim volume 0: . x . .\nhold duck 90 by rim: C4 - - -'); ok(g[0] < -8 && Math.abs(g[2]) < 1.1 && g[1] > g[0] + 4, 'for a drum ' + g); const h = kick('kick volume 0: . x . .\nhold duck 90: C4 - - -'); ok(h[0] === g[0], 'like the kick ' + h);
  const v = kick('sound talk: sine sustain 100 octave 3\ntalk volume 0: . C4 - .\nhold duck 80 by talk: C4 - - -'); ok(v[1] < -8 && v[2] < -8, 'for as long as another line sounds ' + v);
  const b = kick('bus all: duck 90 by rim\nrim volume 0: . x . .\nhold to all: C4 - - -'); ok(b[0] === g[0], 'a whole bus ' + b); }
// tone: 100, 1000 and 8000 hertz
{ const get = (w) => [43, 82, 118].map((n) => { const f = 440 * 2 ** ((n - 69) / 12), name = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + (Math.floor(n / 12) - 1), t = (x) => T + 'sound one: sine sustain 100\none volume 30' + x + ': ' + name.replace(/9$/, '8') + ' - - -'; const g = 440 * 2 ** ((n === 118 ? 106 : n) - 69) / 12, hz = 440 * 2 ** (((n === 118 ? 106 : n) - 69) / 12); return Math.round(10 * db(at(play(t(w)).L, hz, 0.5, 1.5), at(play(t('')).L, hz, 0.5, 1.5))) / 10; });
  const d = get(' deep 12'), m = get(' mid -12'), b = get(' bright 12'); ok(d[0] > 10 && Math.abs(d[1]) < 1, 'deep ' + d); ok(m[1] < -10.5 && Math.abs(m[0]) < 2.5, 'mid ' + m); ok(b[2] > 2 && Math.abs(b[0]) < 0.3, 'bright ' + b); ok(get(' deep 0 mid 0 bright 0').every((x) => x === 0), 'nothing at 0'); }
// squeeze: loud and quiet notes come closer, and it is not simply louder or softer
{ const t = (w) => T + 'sound one: sine sustain 100\none ' + w + 'volume 200: C4 - C4(pp) -', gap = (w) => { const x = play(t(w)).L; return db(rms(x, 0.3, 0.9), rms(x, 1.3, 1.9)); }; const a = gap(''), b = gap('squeeze 80 '); ok(b < a - 5, 'closer together: ' + a.toFixed(1) + ' and ' + b.toFixed(1)); }
// phaser and flanger move, and never run away
for (const w of ['phaser', 'flanger']) { const x = play(T + 'sound buzz: saw sustain 100\nbuzz ' + w + ' 100: C3 - - - | - - - - | - - - - | - - - -', 9).L; let top = 0; for (const v of x) { if (!(Math.abs(v) < 1)) top = 9; top = Math.max(top, Math.abs(v)); } const l = [1, 2, 3, 4, 5, 6].map((s) => at(x, 130.813 * 7, s, s + 0.4)); ok(top < 0.95 && db(Math.max(...l), Math.min(...l)) > 3, w + ' ' + top + ' ' + l.map((v) => v.toFixed(4))); }

// own sounds: envelopes, filters, slow movement, partials
const one = (make, note = 'A3 - - -', sec = 2) => play(T + 'sound one: ' + make + '\none volume 60: ' + note, sec).L;
{ const x = one('sine fade 400 sustain 25'), a = rms(x, 0.01, 0.03), b = rms(x, 1, 1.5); ok(Math.abs(db(b, a) + 12) < 1.8, 'sustain ' + db(b, a)); ok(rms(one('sine fade 300'), 1, 1.5) < 1e-4, 'fade to nothing'); }
{ const f = (t) => { const x = one('saw ' + t + ' cut 1000 res 0'); return [220, 1100, 4400].map((h) => db(at(x, h, 0.5, 1.5), at(one('saw'), h, 0.5, 1.5))); }; const h = f('highpass'), l = f('lowpass'), b = f('bandpass'), n = f('notch'); ok(h[0] < -20 && h[2] > -3, 'highpass ' + h); ok(l[0] > -4 && l[2] < -20, 'lowpass ' + l); ok(b[0] < b[1] - 5 && b[2] < b[1] - 5, 'bandpass ' + b); ok(n[1] < n[0] - 8 && n[1] < n[2] - 8, 'notch ' + n); }
{ const x = one('sine sustain 100 sway 4 sway-loud 80'), e = []; for (let t = 0.2; t < 1.8; t += 0.01) e.push(rms(x, t, t + 0.01)); let turns = 0; const mid = (Math.max(...e) + Math.min(...e)) / 2; for (let i = 1; i < e.length; i++) if (e[i - 1] < mid && e[i] >= mid) turns++; ok(turns >= 6 && turns <= 7, 'four times a second: ' + turns); }
{ const x = one('partials 100,0,50,25'), l = [220, 440, 660, 880, 1100].map((f) => at(x, f, 0.5, 1.5)); ok(l[1] < l[0] / 300 && Math.abs(l[2] / l[0] - 0.5) < 0.01 && Math.abs(l[3] / l[0] - 0.25) < 0.01 && l[4] < l[0] / 300, 'partials ' + l.map((v) => (v / l[0]).toFixed(3)));
  const m = one('partials 100>0,100 morph 1000'); ok(at(m, 220, 0, 0.2) > 3 * at(m, 440, 0, 0.2) && at(m, 440, 1.2, 1.8) > 50 * at(m, 220, 1.2, 1.8), 'from one to the other');
  const hi = one('partials 100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100', 'A6 - - -'); ok(at(hi, 44100 - 1760 * 14, 0.5, 1.5) < 0.0005, 'nothing folds back'); }
{ const x = one('sine fm 60 ratio 3 fm-fall 200 sustain 100'), a = at(x, 880, 0, 0.1), b = at(x, 880, 1, 1.5); ok(b < a / 20, 'fm-fall ' + a + ' ' + b); }
// what is wrong is said clearly, and names of the song go first
ok(/no bus called "band"/.test(why('piano to band: C4')), 'no bus'); ok(/no line called "snare"/.test(why('bass duck 50 by snare: C2')), 'no line'); ok(/Write the bus/.test(why('piano to: C4')), 'to nothing'); ok(/how loud each partial is/.test(why('sound a: partials 100;50\na: C4')), 'partials'); ok(/Try volume/.test(why('bus band: nonsense\npiano to band: C4')), 'a word a bus does not know ' + why('bus band: nonsense\npiano to band: C4'));
for (const t of ['sound bus: saw\nbus drive 20: C4', 'sound fade: saw\nsound b: fade cut 500\nb: C4', 'sound partials: tri\nsound b: partials x3\nb: C4', 'sound notch: tri\nsound b: notch x3\nb: C4', '[a]\nbus b: volume 50\npiano to b: C4\n[c] like a\nbass: C2', 'drums: kick snare\nbass duck 40 by snare: C2']) ok(!why(t), why(t) + ' in ' + t);
console.log(fails ? fails + ' FAILED' : 'mix ok');
process.exit(fails ? 1 : 0);
