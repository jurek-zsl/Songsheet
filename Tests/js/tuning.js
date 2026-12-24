// node Tests/js/tuning.js : scales, tunings and the reference pitch, in cents
const S = new Function(require('./load.js')('reader') + '\nreturn Score();')();
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const read = (t, f) => S.read(t, f), why = (t) => read(t).problems.map((p) => p.text).join(' | ');
const notes = (t, f) => { const s = read(t, f); if (s.problems.length) return 'PROBLEM ' + s.problems[0].text; return s.bars.flatMap((b, i) => S.barEvents(s, b, i)).map((e) => Math.round(e.note * 1e4) / 100); };
const same = (t, want, m, f) => { const got = notes(t, f); ok(Array.isArray(got) && got.length === want.length && got.every((x, i) => Math.abs(x - want[i]) < 0.02), (m || t) + '\n   got ' + got + '\n  want ' + want); };
// names
same('piano: C4 Ed4 Et4 Edb4 Ct#4 F##4 Ebb4', [6000, 6350, 6450, 6250, 6150, 6700, 6200], 'quarter tones');
same('piano: C-1 C0 c7 c9 g9 C8', [0, 1200, 9600, 12000, 12700, 10800], 'the whole range');
same('piano: C4(+14) E4(-13.7 cents) C4+E4(-14)+G4(+2)', [6014, 6386.3, 6000, 6386, 6702], 'cents');
same('pitch 432\npiano: A4 C4', [6900 + 1200 * Math.log2(432 / 440), 6000 + 1200 * Math.log2(432 / 440)], 'reference');
// tunings of the names: A stays where it is
const a = (t) => notes(t + '\npiano: A4 C4 E4 G4 C#4 Db4');
const near = (g, w, m) => ok(g.every((x, i) => Math.abs(x - w[i]) < 0.02), m + ' ' + g + ' / ' + w);
const F = 1200 * Math.log2(1.5), py = (n, o) => 6900 + n * F + o * 1200;
near(a('tuning pythagorean'), [6900, py(-3, 1), py(1, -1), py(-2, 1), py(4, -3), py(-8, 4)], 'pythagorean');
{ const g = a('tuning just C'); ok(Math.abs(g[2] - g[1] - 386.31) < 0.02 && Math.abs(g[3] - g[1] - 701.96) < 0.02 && g[0] === 6900, 'just ' + g); }
{ const g = a('tuning meantone'); ok(Math.abs(g[2] - g[1] - 386.31) < 0.02 && Math.abs(g[5] - g[4] - 41.06) < 0.1, 'meantone ' + g); }
{ const g = a('tuning 19'), u = 1200 / 19; ok(Math.abs(g[2] - g[1] - 6 * u) < 0.02 && Math.abs(g[4] - g[1] - u) < 0.02 && Math.abs(g[5] - g[1] - 2 * u) < 0.02, '19 ' + g); }
{ const g = a('tuning 31'), u = 1200 / 31; ok(Math.abs(g[3] - g[1] - 18 * u) < 0.02 && Math.abs(g[2] - g[1] - 10 * u) < 0.02, '31 ' + g); }
same('tuning 24\npiano: C4 Ed4 F#4', [6000, 6350, 6600], '24');
same('tuning 53\npiano: C4 G4', [6000 + 6900 - 6000 - 900 + 0 - ((40 * 1200) / 53 - 900) + 0 - 0 - 0 + 0, 0].map((_, i) => { const u = 1200 / 53; return 6900 - 40 * u + (i ? 31 * u : 0); }), '53');
{ const g = notes('tuning just C\npiano: C'); ok(g.length === 3 && Math.abs(Math.max(...g) - Math.min(...g) - 702 - 0) < 600, 'just chord ' + g); const n = g.map((x) => x - 1200 * Math.floor(x / 1200)).sort((p, q) => p - q); ok(Math.abs(n[1] - n[0] - 386.31) < 0.02, 'pure third in a chord ' + n); }
// degrees
same('key C major\npiano: 1 3 5 8 0 -1 1@5 4# 7b', [6000, 6400, 6700, 7200, 5900, 5700, 7200, 6600, 7000], 'degrees');
same('key D bayati\noud1 = 1 2 3 4\npiano: oud1', [6200, 6350, 6500, 6700], 'bayati');
same('key D3 rast\npiano: 1 3 7 8', [5000, 5350, 6050, 6200], 'rast from D3');
same('key C pelog\npiano: 1 2 3 5 8', [6000, 6000 + 124.521, 6000 + 271.058, 6000 + 688.207, 7200], 'pelog');
same('key C slendro\npiano: 1 2 6 11', [6000, 6231, 7208, 8416], 'slendro has a wide octave');
same('key 295hz pelog\npitch 432\npiano: 1', [6900 + 1200 * Math.log2(295 / 440)], 'a first note in hertz');
same('key C yaman\npiano: 1 3 4 5', [6000, 6386.314, 6590.224, 6701.955], 'yaman');
same('key C ussak\npiano: 1 2 5', [6000, 6000 + (8 * 1200) / 53, 6000 + (31 * 1200) / 53], 'ussak');
same('scale mine: 0 150 5/4 3/2 2/1\nkey C mine\npiano: 1 2 3 4 5', [6000, 6150, 6386.314, 6701.955, 7200], 'own scale');
same('scale mine: x.scl\nkey C mine\npiano: 1 2 3 4', [6000, 6203.91, 6400, 7200], 'a Scala file', { 'x.scl': '! x.scl\n!\nThree notes\n 3\n!\n 9/8 whole\n 400.0\n 2/1\n' });
ok(/Scala/.test(S.read('scale mine: x.scl\nkey C mine\npiano: 1', { 'x.scl': 'nonsense' }).problems[0].text) && S.read('scale mine: x.scl\nkey C mine\npiano: 1').files.mine === 'x.scl', 'a bad Scala file, and one that is not there yet');
same('tuning 5\npiano: 1 2 6', [6000, 6240, 7200], 'five equal steps');
same('tuning 0 100 300 500 700\npiano: 2 6', [6100, 7200], 'a list');
same('key C major\npiano key D minor: 1 3', [6200, 6500], 'key on a track');
{ const g = notes('key C major\npiano tuning just C: 1 3'); ok(Math.abs(g[1] - g[0] - 386.31) < 0.02, 'tuning on a track ' + g); }
same('play: a, b\nkey C major\n[a]\npiano: 1\n[b]\npiano: 1\nkey E minor', [6000, 6400], 'key of a part, also below its notes');
// chords and roman numbers
const sorted = (t) => notes(t).slice().sort((p, q) => p - q).map((x) => x / 100).join();
ok(sorted('piano: C7b9@3') === '48,52,55,58,61', sorted('piano: C7b9@3')); ok(sorted('piano: E5@2') === '40,47', 'power ' + sorted('piano: E5@2')); ok(sorted('piano: Epow@2') === '40,47', 'pow'); ok(sorted('piano: Cmaj7#5@4') === '60,64,68,71', 'maj7#5');
ok(sorted('piano: C6/9@4') === '60,64,67,69,74', '6/9 ' + sorted('piano: C6/9@4')); ok(sorted('piano: Am7/G@3') === '55,57,60,64,67'.replace('55,57', '55,57'), 'slash ' + sorted('piano: Am7/G@3'));
for (const c of ['C7#11', 'C7b9', 'C6/9', 'Cmaj7#5', 'Cmmaj7', 'C7alt', 'C13b9', 'Cm9b5', 'Cadd11', 'C7sus2', 'Cdim7', 'C°7', 'Cø7', 'Cmin7', 'CM7', 'C-7', 'Cno3', 'Cmaj9#11', 'C7b9#9', 'Edim', 'Ed7']) ok(!why('piano: ' + c), c + ' ' + why('piano: ' + c));
ok(sorted('key C major\npiano: V7@3') === '55,59,62,65', 'V7 ' + sorted('key C major\npiano: V7@3')); ok(sorted('key A minor\npiano: i@3') === '57,60,64', 'i'); ok(sorted('key C major\npiano: V7/V@3') === '50,54,57,60', 'V7/V ' + sorted('key C major\npiano: V7/V@3')); ok(sorted('key C major\npiano: viio7@3') === '59,62,65,68', 'viio7'); ok(sorted('key C major\npiano: bVII@3') === '58,62,65', 'bVII'); ok(sorted('key C major\npiano: ii7@3') === '50,53,57,60', 'ii7'); ok(sorted('key C major\npiano: IVmaj7@3') === '53,57,60,64', 'IVmaj7');
ok(sorted('piano: C@3(inversion 1)') === '52,55,60', 'inversion'); ok(sorted('piano: Cmaj7@3(drop 2)') === '43,48,52,59', 'drop 2 ' + sorted('piano: Cmaj7@3(drop 2)')); ok(sorted('piano: C@3(open)') === '48,55,64', 'open');
ok(notes('key C major\nbass: V').join() === '4300', 'a bass plays the root ' + notes('key C major\nbass: V'));
// what is wrong is said
for (const [t, re] of [['piano: 3', /key first/], ['piano: V7', /key first/], ['key H major\nC4', /key, a note/], ['key C bananas\nC4', /no scale called/], ['tuning 1\nC4', /2 to 311/], ['tuning what\nC4', /tuning/], ['pitch 900\nC4', /380 to 500/], ['scale mine\nC4', /name/], ['scale mine: 0 5 3\nC4', /low to high/], ['piano key: C4', /comes after key/], ['piano: C4(wiggle)', /not a way to play/], ['piano: C4()', /Write a word/], ['key C pentatonic\npiano: V', /seven notes/]]) ok(re.test(why(t)), t + ' -> ' + why(t));
console.log(fails ? fails + ' FAILED' : 'tuning ok'); process.exit(fails ? 1 : 0);
