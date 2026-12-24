// node Tests/js/wild.js [rounds] : no text can stop the reader, make it loop, or make it slow. Everything here is nonsense on purpose.
const fs = require('fs'), path = require('path'), load = require('./load.js');
const { S, P, X } = new Function(load('reader', 'pages', 'sheet', 'midi') + '\nvar S = Score();\nreturn { S: S, P: Pages(), X: Exchange(S) };')();
let fails = 0, slowest = [0, ''], most = [0, ''];
const bad = (m, t) => { if (fails++ < 10) console.log('FAIL', m, JSON.stringify(t.slice(0, 300)), t.length); };
function feed(t, limit = 1000) {
  const began = process.hrtime.bigint(), ms = () => Number(process.hrtime.bigint() - began) / 1e6;
  try {
    const s = S.read(t);
    const took = ms();
    if (took > slowest[0]) slowest = [took, t.slice(0, 60)];
    if (took > limit) bad('reading took ' + took.toFixed() + ' ms', t);
    if (s.bars.length > S.MOST_BARS || s.events > S.MOST_EVENTS) bad('more than the limits', t);
    for (const p of s.problems) if (!(p.start >= 0 && p.end >= p.start && p.start <= t.length) || !p.text || /undefined|NaN|\[object/.test(p.text)) { bad('a problem that makes no sense: ' + JSON.stringify(p), t); break; }
    const marks = P.marks(t); for (let i = 0; i < marks.length; i += 3) if (!(marks[i + 1] >= 0 && marks[i + 2] <= t.length && marks[i + 1] <= marks[i + 2])) { bad('a colour outside the text: ' + marks.slice(i, i + 3), t); break; }
    // some bars as the player asks for them
    for (let i = 0; i < Math.min(12, s.bars.length); i++) {
      const k = i < 6 ? i : s.bars.length - 1 - (i - 6); if (k < 0) continue;
      const b0 = ms(), all = S.barEvents(s, s.bars[k], k), sec = S.barSeconds(s, s.bars[k]), b1 = ms() - b0;
      if (b1 > most[0]) most = [b1, t.slice(0, 60)];
      if (!(sec > 0 && sec < 1e4)) bad('a bar of ' + sec + ' seconds', t);
      for (const e of all) if (!(e.at >= -0.2 && e.at < sec + 40 && e.len >= 0 && e.vel >= 0 && e.vel < 1e3 && (e.drum || e.slice !== undefined || Number.isFinite(e.note)))) { bad('a note that cannot be: ' + JSON.stringify(e), t); break; }
      if (b1 > 1000) bad('one bar took ' + b1.toFixed() + ' ms', t);
    }
    return s;
  } catch (e) { bad(e.stack.split('\n').slice(0, 3).join(' '), t); }
}

// made to be heavy
const rep = (s, n) => Array(n + 1).join(s);
const heavy = {
  'the old endless loop': 'lead cut: C4', 'brackets without end': 'piano: ' + rep('[', 50000), 'brackets that close': 'piano: ' + rep('[', 5000) + 'C4' + rep(']', 5000), 'one long word': 'piano: ' + rep('C', 200000), 'bars': 'piano: ' + rep('C4 | ', 60000),
  'steps': 'piano: ' + rep('C4 ', 100000), 'repeats': 'piano: [[[[C4 D4]*16]*16]*16]*16', 'many repeats': 'kick: ' + rep('x*16 ', 128) + '\n' + rep('hat: ' + rep('x*16 ', 128) + '\n', 60), 'riffs in riffs': 'a1 = C4 C4 C4 C4 C4 C4 C4 C4\n' + Array.from({ length: 12 }, (_, i) => 'a' + (i + 2) + ' = ' + rep('a' + (i + 1) + ' ', 8)).join('\n') + '\npiano: a13',
  'a riff in itself': 'a1 = a1 a1\npiano: a1', 'riffs in a ring': 'a1 = b1\nb1 = a1\npiano: a1 b1', 'play': 'play: ' + rep('a x99, ', 3000) + '\n[a]\npiano: C4', 'parts': rep('[a]\npiano: C4\n', 8000), 'like': Array.from({ length: 2000 }, (_, i) => '[p' + i + ' like p' + (i ? i - 1 : 1999) + ']\nbass: C2').join('\n'),
  'lines': rep('piano: C4\n', 20000), 'words': 'piano: C4\nlyrics: ' + rep('la-', 60000), 'spaces': rep(' ', 300000) + 'C4', 'newlines': rep('\n', 200000), 'commas': 'piano: C4(' + rep('pp,', 40000) + ')', 'paths': 'piano volume ' + Array.from({ length: 5000 }, (_, i) => i % 200).join('>') + ': C4', 'tuning': 'tuning ' + rep('1/3 ', 30000), 'scale': 'scale a: ' + rep('3/2 ', 30000), 'numbers': 'tempo 1e999\nbeats 99999999/3\npiano: C4*99999999 C4^999999 C4?99999999 C99999', 'loop line': 'piano steps 1/64: ' + rep('C4 ', 5000) + '\nbass: ' + rep('C2 | ', 5000), 'voices': 'piano: ' + rep('C4 & ', 20000),
  'plus': 'piano: ' + rep('C4+', 50000), 'pulse': 'kick(127,128): ' + 'x\nkick: ' + rep('x(127,128) ', 100), 'signs': 'piano: C4' + rep('!', 100000), 'grids': rep('hat: ' + rep('x', 128) + ' | ' + rep('x', 128) + '\n', 1200), 'a very long song': 'play: ' + rep('a, ', 400) + '\n[a]\n' + rep('piano: ' + rep(rep('[C4 D4 E4 F4] ', 4) + '| ', 16) + '\n', 40), 'glide': 'piano: ' + rep('C4>', 50000), 'pauses': 'piano: ' + rep('C4(pause 99) ', 200), 'holds': 'piano: C4 ' + rep('- | ', 30000), 'colons': rep(':', 100000), 'quotes': rep('"', 100000), 'lines that go on': 'piano: C4\n' + rep('| C4\n', 30000), 'hidden': rep('// ', 100000), 'equals': rep('a = b\n', 20000), 'dashes': rep('-', 200000), 'own sounds': Array.from({ length: 5000 }, (_, i) => 'sound s' + i + ': ' + (i ? 's' + (i - 1) : 'saw')).join('\n') + '\ns4999: C4', 'odd letters': '\u0000\uD800\uFFFF\u202E' + rep('🎹', 5000), 'cycle': 'tabla: ' + rep('teental | ', 5000), 'bus': rep('bus a: reverb 5\n', 5000) + 'piano to a: C4', 'groove': 'groove ' + rep('5 ', 50000) + '\npiano: C4', 'beats': 'beats: ' + rep('7/8 | ', 30000) + '\npiano: C4',
};
for (const k in heavy) { const n = fails; feed(heavy[k], 1500); if (fails > n) console.log('   ^', k); }

// mixed up at random: letters, words of the language, and pieces of real songs
let s = 4711; const R = (n) => (s = (s * 48271) % 2147483647) % n, pick = (a) => a[R(a.length)];
const dir = path.join(__dirname, '../../Starters'), songs = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')), guide = fs.readFileSync(path.join(__dirname, '../../docs/NOCTAVE.md'), 'utf8').split('```').filter((_, n) => n % 2);
const signs = [...'ABCDEFGabcdefgx0123456789#[]()|&%*^!?~<>/\\+-_.,:;=\'" \n\n  ٠éß🎵'], cut = (list) => list.flatMap((t) => t.split(/(?<=[\s()[\]|:,>])|(?=[()[\]|:,>])/)).filter((x) => x.trim());
const words = [...new Set([...cut(guide), ...cut(songs)])], lines = [...guide, ...songs].flatMap((t) => t.split('\n')).filter(Boolean), joints = [' ', ' ', ' ', ' ', '', '\n', ': ', ' | ', '\n\n'];
const rounds = +process.argv[2] || 12000;
for (let i = 0; i < rounds; i++) {
  let t = '';
  const kind = i % 4;
  if (kind === 0) for (let k = R(60); k >= 0; k--) t += pick(signs);
  else if (kind === 1) for (let k = R(40); k >= 0; k--) t += pick(words) + pick(joints);
  else if (kind === 2) for (let k = R(14); k >= 0; k--) t += pick(lines) + '\n';
  else { t = pick(guide); for (let k = 1 + R(8); k >= 0; k--) { const at = R(t.length + 1); t = R(2) ? t.slice(0, at) + pick(R(2) ? words : signs) + t.slice(at) : t.slice(0, at) + t.slice(at + R(6)); } }
  const song = feed(t);
  if (i % 9 === 0 && song) for (const [name, f] of [['report', () => JSON.parse(P.report(t))], ['midi', () => X.fromMidi(X.toMidi(t).bytes, 'x')], ['sheet', () => X.toXML(t, null, 'x')]]) { const b = Date.now(); try { f(); } catch (e) { bad(name + ': ' + e.stack.split('\n').slice(0, 3).join(' '), t); } if (Date.now() - b > 3000) bad(name + ' took ' + (Date.now() - b) + ' ms', t); }
}
console.log((fails ? fails + ' FAILED' : 'wild ok') + ': ' + (rounds + Object.keys(heavy).length) + ' texts; slowest read ' + slowest[0].toFixed() + ' ms ' + JSON.stringify(slowest[1]) + '; slowest bar ' + most[0].toFixed() + ' ms ' + JSON.stringify(most[1]));
process.exit(fails ? 1 : 0);
