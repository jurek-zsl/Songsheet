// node Tests/js/loop.js : one part saved so that it can go round and round without a seam
const { S, Studio, RATE, level } = require('./render.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const all = (made) => { const L = [], R = []; let b, bars = 0; while ((b = made.next())) { bars++; for (let i = 0; i < b.n; i++) { L.push(b.L[i]); R.push(b.R[i]); } } return { L, R, bars }; };
const loop = (text, place = -1) => all(Studio().Loop(text, {}, place));
const steps = (x) => { let most = 0; for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i] - x[i - 1])); return most; };

// exactly as long as the part, also when it is short, when a bar is no whole number of samples, and for the whole song
const two = 'tempo 142\nplay: a, b x2\n[a]\npiano: C4 E4 | G4 C5\n[b]\nbass: C2 - G2 .\nkick: x x x x';
for (const [place, bars] of [[0, 2], [1, 1], [2, 1], [-1, 4]]) { const n = loop(two, place).L.length; ok(Math.abs(n - (bars * 240 / 142) * RATE) <= 1, 'the length of place ' + place + ': ' + n); }
{ const made = Studio().Loop(two, {}, 1), n = made.bars; ok(all(made).bars === n && made.next() === null, 'says how many bars it works on'); }
ok(Studio().Loop('', {}, -1).next() === null, 'nothing to loop');

// the seam is no bigger a step than the sound makes anyway: held notes, effects that turn slowly, noise
for (const text of ['strings: Am - - -', 'sound tone: sine\ntone: Ed4 - - -', 'pad chorus 80 phaser 60: C4+G4 - - -', 'pad wobble 3/16: C3 - - -', 'pad: C4 E4 G4 -\nhat: x*16\nmaster: tape 60 space 90']) {
  const x = loop('tempo 97\n' + text);
  ok(!S.read('tempo 97\n' + text).problems.length, 'the test is written right: ' + text);
  for (const w of [x.L, x.R]) ok(Math.abs(w[0] - w[w.length - 1]) <= steps(w) * 1.01, 'a seam in ' + text + ': ' + Math.abs(w[0] - w[w.length - 1]) + ' of ' + steps(w));
}
// what rings on after the end is heard at the start, and nothing comes after the end
{ const x = loop('tempo 120\nmaster: space 80\nbell reverb 80: . . . C5').L, once = all(Studio().Whole('tempo 120\nmaster: space 80\nbell reverb 80: . . . C5', {}, -1, false)).L;
  ok(level(once, 0.1, 0.5) < 1e-6 && level(x, 0.1, 0.5) > 0.002, 'rings into the start ' + level(x, 0.1, 0.5)); }
// notes start where the bar starts: the limiter's delay is taken out
{ const x = loop('tempo 120\nmaster: space 0\nkick reverb 0: x . . .').L; let i = 0; while (Math.abs(x[i]) < 0.01) i++; ok(i < 120, 'the kick is at the start, not at ' + i); }
// a round after a round is what is heard when it plays on and on
{ const text = 'tempo 120\nbass: C2 . G2 .\nkick: x x x x', x = loop(text).L, live = Studio().Live(); live.set(text, {}, 1, -1, -1); let heard = []; for (let i = 0; i < 9; i++) heard.push(...live.next().L); const from = 8 * 88200 + 256; let most = 0; for (let i = 0; i < 88200 - 256 - 882; i++) most = Math.max(most, Math.abs(heard[from + i] - x[i])); ok(most < 0.003, 'the same as playing: ' + most); }
// chance is thrown once, so that the end leads into the start
{ const text = 'tempo 200\nhat: x?50*16\nlead: {C4, E4, G4} {C5, D5}'; const a = loop(text).L, b = loop(text).L; ok(a.length === b.length && a.every((v, i) => v === b[i]), 'the same every time'); }

console.log(fails ? fails + ' failed' : 'loop ok');
process.exitCode = fails ? 1 : 0;
