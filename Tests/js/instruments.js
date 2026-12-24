// node Tests/js/instruments.js : every instrument of 2.0 in tune over its range, without clicks, brighter when played harder; strokes, rhythms, the guitar amplifier
const { S, Studio, render, starts, hertz, cents, level } = require('./render.js'), load = require('./load.js');
const E = new Function(load('reader', 'sound') + '\nreturn Engine();')();
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } }, r3 = (x) => Math.round(x * 1000) / 1000;
const song = { sounds: {}, wave: {} }, peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const voice = (sound, note, len, hard, more) => E.voice({ sound, note, len, pitch: 0, vel: 1, hard, take: 0, ...more }, song, 120, {});
const bright = (a) => { let d = 0, e = 1e-9; for (let i = 1; i < Math.min(a.length, 20000); i++) { d += (a[i] - a[i - 1]) ** 2; e += a[i] ** 2; } return Math.sqrt(d / e); };
const range = { contrabass: [28, 60], cello: [36, 76], cellos: [36, 76], tuba: [28, 60], upright: [28, 60], slap: [28, 64], bassoon: [34, 72], trombone: [40, 72], horn: [41, 77], horns: [41, 77], timpani: [38, 57], gong: [36, 60], metal: [35, 84], acoustic: [40, 84], nylon: [40, 84], twelve: [40, 84], viola: [48, 88], violin: [55, 100], violins: [55, 96], piccolo: [74, 108], glockenspiel: [72, 108], xylophone: [65, 108], celesta: [60, 108], sax: [44, 76], clarinet: [50, 91], oboe: [58, 91], trumpet: [54, 86], shamisen: [48, 76], oud: [40, 74], sitar: [48, 84], koto: [48, 86], erhu: [62, 98], ney: [57, 88], duduk: [55, 76], singer: [45, 81] };
const names = Object.keys(S.FRESH).filter((n) => S.SOUNDS[n] && !S.HANDS[n]);
const worst = [], GROUP = ['violins', 'cellos', 'horns', 'accordion', 'twelve', 'gong', 'saron', 'bonang', 'gender', 'mandolin', 'oud'];
// where the middle of several voices is: the strength at each cent around a pitch
function middle(m, f) { let sum = 0, all = 0; const from = 6000, n = Math.min(36000, m.length - from); for (let c = -45; c <= 45; c += 3) { const w = 2 * Math.PI * f * 2 ** (c / 1200) / 44100; let re = 0, im = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), v = m[from + i] * h; re += v * Math.cos(w * i); im += v * Math.sin(w * i); } const p = re * re + im * im; sum += p * c; all += p; } return sum / all; }
for (const s of names) { const [lo, hi] = range[s] || [48, 88]; let most = 0;
  for (let n = lo; n <= hi; n += 4) { const v = voice(s, n, 1.2, 1), L = v[0], f = E.hertz(n), m = L.map((x, i) => x + v[1][i]);
    ok(L.every(Number.isFinite) && v[1].every(Number.isFinite), s + ' breaks at ' + n); ok(peak(L) > 0.05 && peak(L) < 1.6, s + ' level at ' + n + ': ' + r3(peak(L)));
    ok(Math.abs(L[0]) < 0.03 && Math.abs(L[L.length - 1]) < 0.01, s + ' clicks at ' + n + ': ' + L[0] + ' ' + L[L.length - 1]);
    const c = GROUP.includes(s) ? middle(m, f) : cents(hertz(m, s === 'xylophone' ? 0.03 : 0.2, n < 45 ? 0.36 : 0.18, f), n); if (Math.abs(c) > Math.abs(most)) most = c; }
  const sway = { violins: 8, cellos: 16, horns: 6, accordion: 10, oud: 4, sitar: 5, sax: 14, ney: 14, shakuhachi: 22, duduk: 14, erhu: 16, violin: 12, viola: 10, saron: 6, bonang: 8, gender: 5, gong: 14, bonangs: 8, twelve: 5, mandolin: 5, steelpan: 5 }[s] || 3;
  worst.push(s + ' ' + r3(most)); ok(Math.abs(most) <= sway, s + ' is ' + r3(most) + ' cents off');
  if (s !== 'bagpipe') { const mid = Math.round((lo + hi) / 2), a = bright(voice(s, mid, 0.5, 0.3)[0]), b = bright(voice(s, mid, 0.5, 1.6)[0]); ok(b > a * 1.01, s + ' does not get brighter: ' + r3(a) + ' ' + r3(b)); } }
console.log('cents at worst: ' + worst.join(', '));
for (const d of Object.keys(S.HANDS)) console.log(d.padEnd(9), S.HANDS[d].strokes.split(' ').map((k) => { const v = voice(d, 0, 0.1, 1, { drum: d + '/' + k })[0]; ok(v.every(Number.isFinite) && peak(v) > 0.08 && peak(v) < 1.5 && Math.abs(v[0]) < 0.02 && Math.abs(v[v.length - 1]) < 0.01, d + ' ' + k + ' ' + peak(v)); return k + ' ' + r3(peak(v)); }).join(', '));
console.log('small    ', Object.keys(S.DRUMS).filter((d) => S.FRESH[d]).map((d) => { const v = voice('drums', 0, 0.1, 1, { drum: d })[0]; ok(v.every(Number.isFinite) && peak(v) > 0.08 && peak(v) < 1.3 && Math.abs(v[v.length - 1]) < 0.02, d + ' ' + peak(v)); return d + ' ' + r3(peak(v)); }).join(', '));
// names of a song's own win
for (const t of ['sound violin: saw\nviolin: C4', 'sample tabla: a.wav\ntabla: C4', 'guiro = C4 E4\nlead: guiro', 'sound clave: sine\nclave: C4']) ok(!S.read(t).problems.length, t + ' ' + S.read(t).problems.map((p) => p.text));
// strokes and rhythms
{ const at = (t) => { const s = S.read(t); ok(!s.problems.length, t + s.problems.map((p) => p.text)); let x = 0; const o = []; s.bars.forEach((b, i) => { S.barEvents(s, b, i).forEach((e) => o.push(r3(x + e.at) + ' ' + e.drum.split('/')[1])); x += S.barSeconds(s, b); }); return o.join(', '); };
  ok(at('tempo 60\ndarbuka: maqsum') === '0 dum, 0.5 tek, 1.5 tek, 2 dum, 3 tek', 'maqsum ' + at('tempo 60\ndarbuka: maqsum')); ok(at('tempo 60\nbeats 4\nkick: x | x | x | x\ntabla: teental').split(', ').filter((x) => !x.endsWith('undefined')).length === 16, 'teental lasts four bars of four');
  ok(at('tempo 60\ndjembe: bass . tone slap').startsWith('0 bass, 2 tone, 3 slap') && at('tempo 60\ntabla: [dha ge] ti - x').startsWith('0 dha, 0.5 ge, 1 ti, 3 na') && at('tempo 60\ntaiko: x..o') === '0 don, 3 don', 'strokes'); }
// the amplifier
{ const t = (b) => 'tempo 60\nmaster: space 0\nmetal reverb 0' + b, one = render(t(': E2 -')).L, soft = render(t(' quiet: E2 -')).L, a = level(one, 0.5, 1), b = level(soft, 0.5, 1); ok(a > 0.03 && Math.abs(b / a - 0.5) < 0.02, 'quiet is half as loud after the amplifier ' + r3(a) + ' ' + r3(b));
  const left = render(t(' left: E2 -')); ok(level(left.R, 0.5, 1) < 0.5 * level(left.L, 0.5, 1), 'left'); const c = cents(hertz(one, 0.5, 0.5, 82.4), 40); ok(Math.abs(c) < 5, 'metal is ' + r3(c) + ' cents off');
  const p = render(t(': E5@2(palm) - - -')).L; ok(level(p, 0.8, 0.3) < 0.35 * level(p, 0.02, 0.1), 'palm dies soon ' + r3(level(p, 0.02, 0.1)) + ' ' + r3(level(p, 0.8, 0.3))); }
console.log(fails ? fails + ' FAILED' : 'instruments ok'); process.exit(fails ? 1 : 0);
