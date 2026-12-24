// node Tests/js/time.js : tempo that moves, pauses, metres, tuplets, lines that run on their own, free time; also measured in the sound
const { S, Studio, render, starts, hertz, cents, level } = require('./render.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const r3 = (x) => Math.round(x * 1000) / 1000, why = (t) => S.read(t).problems.map((p) => p.text).join(' | ');
function times(t) { const s = S.read(t); if (s.problems.length) return 'PROBLEM ' + s.problems[0].text; let at = 0; const out = []; s.bars.forEach((b, i) => { S.barEvents(s, b, i).forEach((e) => out.push(at + e.at)); at += S.barSeconds(s, b); }); out.total = at; return out; }
const near = (t, want, total, m) => { const g = times(t); ok(Array.isArray(g) && g.length === want.length && g.every((x, i) => Math.abs(x - want[i]) < 0.0006) && (total === undefined || Math.abs(g.total - total) < 0.0006), (m || t) + '\n   got ' + (g.map ? g.map(r3) : g) + ' total ' + r3(g.total) + '\n  want ' + want.map(r3) + ' total ' + total); };
const L = Math.log;
// metres
near('tempo 60\nbeats 7/8\nkick: x x x x x x x', [0, 0.5, 1, 1.5, 2, 2.5, 3], 3.5); near('tempo 60\nbeats 2+2+3/8\nkick: x x | x x', [0, 1.75, 3.5, 5.25], 7); near('tempo 60\nbeats: 4 | 3/4 | 5/8\nkick: x | x | x | x', [0, 4, 7, 9.5], 13.5);
near('tempo 60\nplay: a, b\n[a]\nbeats 5/4\nkick: x\n[b]\nkick: x', [0, 5], 9, 'the metre of a part');
// steps of different lengths, tuplets
near('tempo 60\nkick: x:3 x', [0, 3], 4); near('tempo 60\nkick: [x x x]:2 x x', [0, 2 / 3, 4 / 3, 2, 3], 4, 'a triplet over two beats'); near('tempo 60\nkick: x:1.5 x:0.5 x x', [0, 1.5, 2, 3], 4); near('tempo 60\nkick: .:3 [x x]', [3, 3.5], 4);
// tempo
near('tempo 60>120\nkick: x x x x', [0, 1, 2, 3].map((q) => (60 * L(1 + q / 4)) / 15), (60 * L(2)) / 15, 'faster evenly');
near('tempo 60\nplay: a, b\n[a]\ntempo 60>120\nkick: x | x\n[b]\nkick: x', [0, (60 * L(1.5)) / 7.5, (60 * L(2)) / 7.5], (60 * L(2)) / 7.5 + 4, 'faster through a part');
near('tempo: 60 | 120 | 120>60\nkick: x | x | x x | x', [0, 4, 6, 6 + (60 * L(1 - 0.25)) / -15, 6 + (60 * L(0.5)) / -15], 6 + (60 * L(0.5)) / -15 + 4, 'a tempo for each bar');
near('tempo: 60 120 60 60\nkick: x x x x', [0, 1, 1.5, 2.5], 3.5, 'a tempo for each beat'); near('tempo 60>120@1>60@2\nkick: x | x | x', [0, (60 * L(2)) / 15, (2 * 60 * L(2)) / 15], (2 * 60 * L(2)) / 15 + 4, 'points on the way');
// pauses, pickup, free time, seconds
near('tempo 60\npiano: C4 D4(pause 2) E4 F4\nkick: x x x x', [0, 1, 4, 5, 0, 1, 4, 5], 6, 'a pause stops every line'); near('tempo 60\npiano: C4 D4(pause)\nbass: C2 D2(pause 3)', [0, 2, 0, 2], 7, 'two pauses at one place are one');
near('tempo 60\npickup 1\nkick: x | x x', [0, 1, 3], 5); near('seconds 10\nkick: x:3 x:2 x:5', [0, 3, 5], 10, 'no pulse');
{ const s = S.read('tempo 60\npiano: C4 D4(pause 2)\nstrings: C4'), e = S.barEvents(s, s.bars[0], 0); ok(e[1].len === 4 && e[2].len === 6, 'what sounds goes on through a pause ' + e.map((x) => x.len)); }
// lines that run on their own
near('tempo 60\nkick: x | x\nrim steps 1/8: x . .', [0, 0, 1.5, 3, 4, 4.5, 6, 7.5], 8, '3 against 8'); near('tempo 120\nbell steps 1/4: C4 D4 E4 F4 G4', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 4, 'five beats go on into the second bar');
near('tempo 60\nbeats 7/8\nkick: x | x\nhat steps 1/4: x', [0, 0, 1, 2, 3, 3.5, 4, 5, 6], 7);
// swing and groove
near('tempo 60\nswing 100 1/16\nhat: x x x x x x x x x x x x x x x x', Array.from({ length: 16 }, (_, i) => Math.floor(i / 2) * 0.5 + (i % 2) / 3), 4, 'swung sixteenths'); near('tempo 60\ngroove 0 20 -10 5\nhat: x x x x x x x x x x x x x x x x', Array.from({ length: 16 }, (_, i) => i / 4 + [0, 20, -10, 5][i % 4] / 1000), 4, 'groove'); near('tempo 60\nkick late 30: . x\nhat late -20: x x', [2.03, 0, 1.98], 4, 'late and early');
// what is wrong is said
for (const [t, re] of [['tempo 60>900\nC4', /30 to 300/], ['tempo: 60 | x\nC4', /for each bar/], ['beats 0/4\nC4', /how a bar is counted/], ['beats 4/7\nC4', /how a bar is counted/], ['seconds 900\nC4', /0.5 to 120/], ['pickup x\nC4', /first bar/], ['groove 900\nC4', /thousandths/], ['swing 50 1/3\nC4', /1\/8 or 1\/16/], ['seed x\nC4', /whole number/]]) ok(re.test(why(t)), t + ' -> ' + why(t));
// in the sound itself, to the millisecond
{ const x = render('tempo 90>150\nmaster: space 0\nrim: x . x . | x x x x').L, k = 60 / 8, want = [0, 2, 4, 5, 6, 7].map((q) => (60 / k) * L(1 + (k * q) / 90)), got = starts(x); ok(got.length >= 6 && want.every((w, i) => Math.abs(got[i] - got[0] - w) < 0.002), 'sound of a moving tempo\n   got ' + got.map(r3) + '\n  want ' + want.map(r3)); }
{ const x = render('tempo 120\nmaster: space 0\nrim: x x(pause 2) x x').L, got = starts(x), want = [0, 0.5, 2, 2.5]; ok(want.every((w, i) => Math.abs(got[i] - got[0] - w) < 0.002), 'sound of a pause ' + got.map(r3)); }
console.log(fails ? fails + ' FAILED' : 'time ok'); process.exit(fails ? 1 : 0);
