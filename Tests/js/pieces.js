// node Tests/js/pieces.js : the thirteen pieces for thirteen kinds of music. Every number that is wanted here was worked out by hand from
// the words of the piece, and is compared with the sound: when notes start, in thousandths of a second, and how high they are, in cents.
const fs = require('fs'), path = require('path'), tools = require('./render.js'), S = tools.S, RATE = 44100;
const render = (t, sec) => { const s = S.read(t), a = tools.render(t, sec); if (s.problems.length) throw Error(s.problems[0].text + '\n' + t); return a.L.map((x, i) => (x + a.R[i]) / 2); };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } }, told = [];
const dir = path.join(__dirname, '../../Starters'), all = {};
for (const f of fs.readdirSync(dir)) if (/^[34]/.test(f)) { const t = fs.readFileSync(path.join(dir, f), 'utf8'); all[f.slice(0, 2)] = t; const s = S.read(t); ok(!s.problems.length, f + ': ' + (s.problems[0] || {}).text); }
ok(Object.keys(all).length === 13, 'thirteen pieces');
// one line of one part by itself, dry: the lines above the parts, the lines of the part that are about time and tuning, and the n-th line with that name
function line(piece, part, name, n = 0, bars = 0) {
  const rows = all[piece].split('\n'), first = rows.findIndex((r) => /^\[/.test(r)), at = rows.findIndex((r) => r.startsWith('[' + part + ']')), end = rows.findIndex((r, i) => i > at && /^\[/.test(r));
  const about = /^(tempo|beats|key|tuning|pitch|scale|swing|groove|seconds|seed|sound|sample|[\w-]+\s*=)/, body = rows.slice(at + 1, end < 0 ? undefined : end);
  let l = body.filter((r) => r.split(/[\s:]/)[0] === name)[n];
  if (bars) { const c = l.indexOf(':'); l = l.slice(0, c + 1) + l.slice(c + 1).split('|').slice(0, bars).join('|'); }
  l = l.replace(/^([^:]*)/, (h) => h.replace(/ to \w+/, '').replace(/ (reverb|delay|volume|pan|human|late|duck|vibrato|dynamics|cut|drive|lowcut) \S+/g, ''));
  return [...rows.slice(0, first).filter((r) => about.test(r)), 'master: space 0', '[x]', ...body.filter((r) => about.test(r)), l].join('\n');
}
// when the loudness jumps up. Sharp sounds only.
function starts(x, least = 0.06, apart = 0.04, jump = 1.9) {
  const hop = 44, e = []; let top = 0, last = -1e9; const out = [];
  for (let i = 0; i + hop <= x.length; i += hop) { let m = 0; for (let k = i + 1; k < i + hop; k++) m = Math.max(m, Math.abs(x[k] - 0.95 * x[k - 1])); e.push(m); top = Math.max(top, m); }
  for (let i = 0; i < e.length; i++) { let before = 0; for (let k = Math.max(0, i - 12); k < i; k++) before = Math.max(before, e[k]); if (e[i] > least * top && e[i] > jump * before && (i - last) * hop > apart * RATE) { out.push(i * hop / RATE * 1000 - 256 / 44.1); last = i; } }
  return out;
}
function timing(what, x, want, limit, opt = []) {
  const got = starts(x, ...opt), off = want.map((w) => got.reduce((b, g) => (Math.abs(g - w) < Math.abs(b) ? g - w : b), 1e9));
  // a sound takes a moment to speak; that is the same for each note and is taken away
  const mid = [...off].sort((a, b) => a - b)[off.length >> 1], worst = Math.max(...off.map((o) => Math.abs(o - mid)));
  ok(worst <= limit && Math.abs(mid) < 12, what + ': worst ' + worst.toFixed(1) + ' ms, all ' + mid.toFixed(1) + ' late\n  want ' + want.map((v) => v.toFixed(0)) + '\n  got ' + got.map((v) => v.toFixed(0)));
  told.push(what + ': ' + want.length + ' notes, at most ' + worst.toFixed(1) + ' ms off');
}
// how strong one pitch is between two times, and the pitch near the wanted one where it is strongest
const one = (x, f, a, b) => { let re = 0, im = 0; a = Math.round(a * RATE); b = Math.round(b * RATE); for (let i = a; i < b; i++) { const w = 2 * Math.PI * f * (i - a) / RATE, h = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i - a) / (b - a)); re += x[i] * h * Math.cos(w); im += x[i] * h * Math.sin(w); } return Math.hypot(re, im) / (b - a); };
function near(x, f, a, b, tones = 1) { const at = (x, f, a, b) => { let p = 0; for (let h = 1; h <= tones; h++) p += one(x, f * h, a, b); return p; }; let best = [0, 0]; for (let c = -90; c <= 90; c += 5) { const p = at(x, f * 2 ** (c / 1200), a, b); if (p > best[0]) best = [p, c]; } const m = best[1]; for (let c = m - 5; c <= m + 5; c++) { const p = at(x, f * 2 ** (c / 1200), a, b); if (p > best[0]) best = [p, c]; } return best[0] > 0.02 * rms(x, a, b) && best[0] > 1e-5 ? best[1] : 999; }
function pitch(what, x, notes, limit, tones) { const off = notes.map(([hertz, a, b]) => near(x, hertz, a, b, tones)); ok(off.every((o) => Math.abs(o) <= limit), what + ': off by ' + off); told.push(what + ': ' + notes.length + ' notes, at most ' + Math.max(...off.map(Math.abs)) + ' cents off'); }
const up = (f, cents) => f * 2 ** (cents / 1200), D4 = up(440, -700), rms = (x, a, b) => { let s = 0; a = Math.round(a * RATE); b = Math.round(b * RATE); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); }, db = (a, b) => 20 * Math.log10(a / b);
const sums = (steps) => { let t = 0; return steps.map((s) => ((t += s), t - s)); }, seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// 30 piano: 64 72 76 62 | 70 78 74 58 beats a minute, two notes to a beat in the left hand
timing('piano, tempo that breathes', render(line('30', 'opening', 'piano', 1, 2), 7.3), sums([64, 72, 76, 62, 70, 78, 74, 58].flatMap((t) => [30000 / t, 30000 / t])), 6, [0.03, 0.02, 1.3]);
// 31 quartet: the cello D3, D3 F3 A3, G3 . C3 at 84
{ const b = 60 / 84, x = render(line('31', 'door', 'cello', 0, 3), 9 * b); pitch('quartet, cello', x, [[D4 / 2, 0.4, 2], [D4 / 2, 3.2 * b, 3.9 * b], [up(D4 / 2, 300), 4.2 * b, 4.9 * b], [up(D4 / 2, 700), 5.2 * b, 5.9 * b], [up(D4 / 2, 500), 6.2 * b, 7.8 * b], [up(D4 / 2, -200), 8.2 * b, 8.9 * b]], 4); }
// 32 orchestra: every four bars louder than the four before
{ const bar = 240 / 76, x = render(all['32'], 24 * bar), l = seq(6, (i) => 20 * Math.log10(rms(x, i * 4 * bar, (i + 1) * 4 * bar))); ok(l.every((v, i) => !i || v > l[i - 1] + 1) && l[5] - l[0] > 15, 'crescendo ' + l.map((v) => v.toFixed(1))); told.push('orchestra, loudness of every four bars: ' + l.map((v) => v.toFixed(0)).join(' ') + ' dB'); }
// 33 jazz: x [x x] x [x x] at 144. swing 100 is a triplet, so 72 puts the second of two eighths at 50 + 72 / 6 = 62 hundredths of the beat
{ const b = 60000 / 144; timing('jazz, swing on the ride', render(line('33', 'head', 'ride'), 1.7), seq(1, (n) => [0, 1, 1.62, 2, 3, 3.62].map((k) => (n * 4 + k) * b)).flat(), 2.5, [0.1]);
  // F7alt: F A Eb and the altered fifth and ninth, the last bar of the bridge
  const x = render(line('33', 'bridge', 'epiano'), 8 * 4 * b / 1000), a = (28.1 * b) / 1000, e = (29.9 * b) / 1000, s = S.read(all['33']), low = 87.307 * 2, notes = S.barEvents(s, s.bars[15], 15).filter((v) => v.sound === 'epiano').map((v) => v.note), set = notes.map((n) => ((n - 5) % 12 + 12) % 12).sort((p, q) => p - q).join();
  ok(/^0,/.test(set) && /4/.test(set) && /10/.test(set) && (/1,|3,/.test(set)) && !/7/.test(set), 'altered chord ' + set); for (const n of notes) ok(Math.abs(near(x, up(440, (n - 69) * 100), a, e)) < 25, 'altered chord in the sound ' + n); }
// 34 metal: eighths at 152, bars of 7 7 7 9, and what the snare plays in them
{ const e = 30000 / 152, hits = [[2, 6], [2, 6], [2, 6], [2, 5, 8, 8.5]]; timing('metal, 7/8 7/8 7/8 9/8', render(line('34', 'gears', 'snare'), 6), hits.flatMap((h, i) => h.map((k) => (i * 7 + k) * e)), 2, [0.1, 0.04, 1.3]); }
// 35 maqam: bayati from D: the second note is only 150 cents up, then rast from G with its 350
{ const b = 60 / 104, x = render(line('35', 'dance', 'oud', 0, 2), 8 * b); pitch('maqam bayati, oud', x, [[D4, 0.05, 0.9 * b], [up(D4, 150), 1.05 * b, 1.48 * b], [up(D4, 300), 1.55 * b, 1.98 * b], [up(D4, 500), 2.05 * b, 2.95 * b], [up(D4, 700), 4.1 * b, 5.8 * b]], 9, 3); // the overtones of a plucked string are louder than its ground tone
  const g = up(D4, 500), y = render(line('35', 'answer', 'ney', 0, 1), 4 * b); pitch('maqam rast, ney', y, [[g, 0.2, 1.9 * b], [up(g, 200), 2.2 * b, 2.95 * b], [up(g, 350), 3.2 * b, 3.95 * b]], 8); }
// 36 raga: yaman from D, with its sharp fourth, and sixteen beats at 96
{ const b = 60 / 96, x = render(line('36', 'gat', 'flute', 0, 2), 8 * b); pitch('raga yaman, flute', x, [[up(D4, 386.3), 0.2, 2.8 * b], [up(D4, 590.2), 3.08 * b, 3.48 * b], [up(D4, 203.9), 4.2 * b, 5.8 * b], [D4, 6.2 * b, 7.8 * b]], 8);
  timing('raga, sixteen beats of the tala', render(line('36', 'gat', 'tabla'), 16.2 * b), seq(16, (i) => i * b * 1000), 4, [0.03]); }
// 37 gamelan: pelog from 295 hertz, the saron plays 3 2 3 1 | 3 2 1 2
{ const b = 60 / 104, c = [0, 124.52, 271.06], x = render(line('37', 'full', 'saron', 0, 2), 8 * b); pitch('gamelan pelog, saron', x, [3, 2, 3, 1, 3, 2, 1, 2].map((n, i) => [up(295, c[n - 1]), (i + 0.1) * b, (i + 0.95) * b]), 6); }
// 38 three against two against four: the bell, the hands in quarters, the low drum in threes
{ const e = 30000 / 116; timing('polyrhythm, the bell', render(line('38', 'bell', 'agogo'), 3.1), [0].flatMap((o) => [0, 2, 4, 5, 7, 9, 11].map((k) => (o + k) * e)), 2, [0.1]); timing('polyrhythm, claps in two', render(line('38', 'song high', 'clap'), 3.1), [0, 4, 8].map((k) => k * e), 3, [0.3, 0.2]); timing('polyrhythm, drums in three', render(line('38', 'break', 'dundun', 0, 1), 3), [0, 3, 6, 9, 10, 11].map((k) => k * e), 4, [0.15]); }
// 39 Latin: the clave, two and three, at 186
{ const b = 60000 / 186; timing('Latin, the clave', render(line('39', 'rhythm', 'clave'), 2.6), [0, 8].slice(0, 1).flatMap((o) => [1, 2, 4, 5.5, 7].map((k) => (o + k) * b)), 2, [0.1]); }
// 40 song: the singer on D4 G4 A4 B4 | B4, in the middle of the notes
{ const b = 60 / 82, x = render(line('40', 'verse', 'singer', 0, 2), 8 * b);
  // the voice trembles, so its pitch is taken every 60 thousandths of a second, and the middle of that counts
  const off = [[D4, 0.25 * b, 0.9 * b], [up(D4, 900), 2.3 * b, 3.8 * b], [up(D4, 900), 4.2 * b, 4.9 * b], [up(D4, 700), 6.3 * b, 7.8 * b]].map(([f, from, to]) => { const l = []; for (let t = from; t + 0.06 < to; t += 0.02) l.push(near(x, f, t, t + 0.06)); return Math.round(l.reduce((p, q) => p + q, 0) / l.length); });
  ok(off.every((o) => Math.abs(o) <= 12), 'the singer is off by ' + off); told.push('song, the singer: 4 notes, at most ' + Math.max(...off.map(Math.abs)) + ' cents off'); }
// 41 no beat: every bar 16 seconds, notes in a scale of its own from 220 hertz, an octave higher here
{ const s = S.read(all['41']); ok(s.bars.every((b) => Math.abs(S.barSeconds(s, b) - 16) < 1e-9) && s.bars.length === 9, 'sixteen seconds'); const x = render('seconds 16\nscale hollow: 0 204 386 702 884\nkey 220hz hollow\nmaster: space 0\nstrings: 1@4+3@4 | 4@4+5@4', 32); pitch('ambient, own scale', x, [[220, 2, 9], [up(220, 386), 2, 9], [up(220, 702), 18, 25], [up(220, 884), 18, 25]], 12); }
// 42 electronic: the kick four times a bar at 126, and the chords go down under it
{ const b = 60000 / 126; timing('electronic, the kick', render(line('42', 'root', 'kick'), 1.9), seq(4, (i) => i * b), 1.5, [0.2]);
  const x = render('tempo 126\nmaster: space 0\nbus wide: duck 55\nkick 909 volume 0: x...x...x...x...\norgan to wide: F4 | -', 3.8), d = seq(4, (i) => db(rms(x, (i + 4 + 0.03) * b / 1000, (i + 4 + 0.12) * b / 1000), rms(x, (i + 4 + 0.8) * b / 1000, (i + 4 + 0.95) * b / 1000))); ok(d.every((v) => v < -4), 'room for the kick ' + d.map((v) => v.toFixed(1))); told.push('electronic, chords under the kick: ' + d.map((v) => v.toFixed(1)).join(' ') + ' dB'); }
if (process.argv[2]) console.log(told.join('\n'));
console.log(fails ? fails + ' FAILED' : 'pieces ok'); process.exit(fails ? 1 : 0);
