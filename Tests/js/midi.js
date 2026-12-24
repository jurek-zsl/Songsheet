// node Tests/js/midi.js : songs out to MIDI and back, files from elsewhere in, and sheet music that adds up
const fs = require('fs'), path = require('path'), load = require('./load.js');
const { S, X } = new Function(load('reader', 'sheet', 'midi') + '\nvar S = Score();\nreturn { S: S, X: Exchange(S) };')();
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; if (fails < 20) console.log('FAIL', m); } };
// every note of a song: [seconds, pitch with cents, how long]
const notes = (t) => { const s = S.read(t), out = []; ok(!s.problems.length, (s.problems[0] || {}).text + '\n' + t.slice(0, 1500)); let at = 0; s.bars.forEach((b, i) => { for (const e of S.barEvents(s, b, i)) out.push([at + e.at, e.drum || e.note + e.pitch, e.len]); at += S.barSeconds(s, b); }); return out.sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]))); };
const back = (t) => { const m = X.toMidi(t), r = X.fromMidi(m.bytes, 'x'); ok(!r.why, r.why); return r; };
function same(t, m, late = 0.0015, off = 0.006) {
  const a = notes(t), r = back(t), b = notes(r.text);
  ok(a.length === b.length, m + ': ' + a.length + ' notes went out and ' + b.length + ' came back\n' + r.text.slice(0, 900));
  let far = 0, wrong = 0;
  a.forEach((x, i) => { const y = b.filter((z) => !z.used && Math.abs(z[0] - x[0]) < Math.max(0.02, late) && (typeof x[1] === 'string' ? x[1] === z[1] : Math.abs(x[1] - z[1]) < 0.02)).sort((p, q) => Math.abs(p[0] - x[0]) - Math.abs(q[0] - x[0]))[0]; if (!y) { wrong++; return; } y.used = 1; far = Math.max(far, Math.abs(y[0] - x[0])); if (typeof x[1] !== 'string' && Math.abs(x[1] - y[1]) > off) wrong++; });
  ok(!wrong && far <= late, m + ': ' + wrong + ' notes are different, the latest by ' + (far * 1000).toFixed(2) + ' ms\n' + (wrong ? r.text.slice(0, 900) : ''));
  return r;
}

const verse = 'tempo 96\nkey G major\nplay: verse, hook, verse\n[verse]\npiano: G4 B4 [D5 E5 D5] B4 | A4 - [C5 B4] A4 & D3 - A2 - | G4 - - - | . . D4 F#4\nbass: G2 . D3 . | A2 - - - | G2 . . . | D2 - - -\nkick: x...x...x...x...\nsnare: ....x.......x...\n[hook]\nstrings: G | C | Em7 | D7\nflute: B4 - - D5 | E5 - - - | - - D5 C5 | A4 - - -\n';
{ const r = same(verse, 'a plain song'); ok(/play: verse, hook, verse/.test(r.text) && /\[hook\]/.test(r.text), 'parts come back once\n' + r.text); ok(/kick: x\.\.\.x\.\.\.x\.\.\.x\.\.\.\n/.test(r.text), 'a drum that repeats is written once'); ok(/G4 B4 \[D5 E5 D5\] B4/.test(r.text), 'easy to read ' + r.text); }
same('tempo 120\nbeats 7/8\npiano: C4 D4 E4 F4 G4 A4 B4 | [C5 B4] A4 G4 F4 E4 D4 C4\nhat: x x x x x x x', 'seven eighths');
same('tempo 90>140\npiano: C4 D4 E4 F4 | G4 A4 B4 C5 | C5 B4 A4 G4', 'getting faster keeps the bars', 0.07);
{ const t = same('tempo 100\ntuning 24\noud: C4 Ed4 F4 Gd4 | Bd3 - Ad4 -', 'quarter tones').text; ok(/E4\(-50\)/.test(t), 'written with cents ' + t); }
same('tempo 80\ntuning just C\npiano: C | F | G7 | C', 'chords in pure tuning');
same('beats: 4 | 3 | 5/8\ntempo 111\npiano: C4 D4 E4 F4 | G4 A4 B4 | C5 D5 E5 F5 G5', 'bars that differ');
{ const r = back('tempo 100\nviolin: C4 D4 E4 F4\nlyrics: moun-tain far a-way'.replace(' a-way', ' off')); ok(/lyrics: moun-tain far off/.test(r.text), 'words ' + r.text); }
{ const m = X.toMidi('sample v: v.wav\nv: x\nviolin: C4(slide A3) - E4(vibrato 40) -'); ok(m.left.join() === 'v', 'recordings are named as left out'); const bends = []; for (let i = 0; i < m.bytes.length - 2; i++) if ((m.bytes[i] & 240) === 224) bends.push(m.bytes[i + 1] | (m.bytes[i + 2] << 7)); ok(bends.length > 40 && Math.min(...bends) < 3000, 'a slide is many bends ' + bends.length); }
// all songs that come with the app: the same notes in number, close in time
for (const f of fs.readdirSync(path.join(__dirname, '../../Starters'))) { const t = fs.readFileSync(path.join(__dirname, '../../Starters', f), 'utf8'), began = Date.now(), r = X.fromMidi(X.toMidi(t).bytes, 'x'); ok(!r.why && !S.read(r.text).problems.length, f + ' ' + (r.why || JSON.stringify(S.read(r.text).problems[0]))); ok(Date.now() - began < 4000, f + ' took ' + (Date.now() - began)); }

// files as other programs write them
const file = (format, per, ...tracks) => Uint8Array.from([...Buffer.from('MThd'), 0, 0, 0, 6, 0, format, 0, tracks.length, per >> 8, per & 255, ...tracks.flatMap((t) => [...Buffer.from('MTrk'), 0, 0, t.length >> 8, t.length & 255, ...t])]);
const END = [0, 255, 47, 0];
{ // one track, two instruments, running status, notes that end with velocity 0
  const r = X.fromMidi(file(0, 96, [0, 0xc0, 73, 0, 0xc1, 33, 0, 0x90, 60, 80, 48, 60, 0, 0, 62, 80, 48, 62, 0, 0, 0x91, 36, 80, 96, 36, 0, ...END]), 'Two');
  ok(!r.why && /flute: \[C4 D4\] \. \. \./.test(r.text) && /bass: \. C2 \. \./.test(r.text) && /^# Two\ntempo 120\n/.test(r.text), 'running status ' + (r.why || r.text)); }
{ // MPE: two notes at once, each with its own bend
  const r = X.fromMidi(file(1, 480, [0, 0xb0, 101, 0, 0, 100, 6, 0, 6, 15, 0, 0xc0, 40, 0, 0xe1, 0, 64 + 1, 0, 0x91, 60, 80, 0, 0xe2, 0, 64 - 1, 0, 0x92, 67, 80, 0x83, 0x60, 0x81, 60, 0, 0, 0x82, 67, 0, ...END]), '');
  ok(/violin: C#4\(-25\)\+F#4\(\+25\)/.test(r.text), 'each note with its own bend ' + (r.why || r.text)); }
ok(X.fromMidi(Uint8Array.from([1, 2, 3])).why && X.fromMidi(file(0, 0xe728, END)).why && /no notes/.test(X.fromMidi(file(0, 96, END)).why), 'what is not one');
// damaged files: an answer, never an endless loop
{ const good = X.toMidi(verse).bytes; let seed = 5; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, began = Date.now();
  for (let k = 0; k < 400; k++) { const b = Uint8Array.from(good); for (let i = 0; i < 1 + k % 12; i++) b[Math.floor(rnd() * b.length)] = Math.floor(rnd() * 256); const c = k % 3 ? b : b.slice(0, Math.floor(rnd() * b.length)); let r; try { r = X.fromMidi(c, 'x'); } catch (e) { ok(false, 'damaged file ' + k + ': ' + e.stack.split('\n').slice(0, 2)); continue; } if (!r.why) { const p = S.read(r.text).problems; ok(!p.length, 'damaged ' + k + ' ' + JSON.stringify(p[0])); } }
  ok(Date.now() - began < 60000, 'slow: ' + (Date.now() - began)); }
// played on a keyboard, not quite in time
{ const song = 'tempo 90\n[a]\nkick: x...x...x...x... | x...............\n[b]\nbeats 3\nkick: x', hands = (part, list, beats) => X.played(song, part, list.map(([a, b, n, v]) => [Math.floor(a / beats), (a / beats) % 1, Math.floor(b / beats), (b / beats) % 1, n, v || 80]), 'epiano');
  const t = hands(0, [[0.05, 0.9, 60], [1.06, 1.45, 64], [1.44, 2.02, 65], [2.05, 3.8, 60, 84], [1.96, 3.9, 64], [2.02, 3.7, 67], [4.07, 7.8, 72]], 4); ok(t === 'epiano: C4 [E4 F4] C4+E4+G4 - | C5 - - -', 'played: ' + t);
  const u = hands(0, [[0.98, 1.3, 60], [1.36, 1.6, 62], [1.64, 2, 64], [2.03, 2.2, 65]], 4); ok(u === 'epiano: . [C4 D4 E4] [F4 .] . | .' || u === 'epiano: . [C4 D4 E4] F4 . | .', 'threes, and a bar of silence so that it does not come round again: ' + u);
  ok(hands(1, [[0, 1, 48], [1.02, 3, 50]], 3) === 'epiano: C3 D3 -', 'three beats: ' + hands(1, [[0, 1, 48], [1.02, 3, 50]], 3));
  ok(X.played(song, 0, [], 'epiano') === '' && X.step([67, 60, 64]) === 'C4+E4+G4', 'nothing, and a chord'); }

// sheet music: every voice of every bar is as long as the bar, tied notes start and stop, and the notes are the song's
function sheet(t) {
  const x = X.toXML(t, null, 'T <&>').text, out = [];
  for (const part of x.split('<part id=').slice(1)) { let div = 3360, beats = 4, open = {}, n = 0;
    for (const bar of part.split('<measure ').slice(1)) { n++; const m = /<beats>(\d+)<\/beats><beat-type>(\d+)/.exec(bar); if (m) beats = m[1] * 4 / m[2]; let at = 0; const ends = new Set();
      for (const e of bar.matchAll(/<note>(.*?)<\/note>|<backup><duration>(\d+)/gs)) { if (e[2]) { ends.add(at); at -= +e[2]; ok(at === 0, 'backup goes to the start'); continue; } const d = +/<duration>(\d+)/.exec(e[1])[1]; ok(d > 0, 'length ' + d); if (/<chord\/>/.test(e[1])) at -= d; const p = /<step>(.)<\/step>(?:<alter>([-\d.]+)<\/alter>)?<octave>(-?\d)/.exec(e[1]); if (p) { const pitch = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[p[1]] + (+p[2] || 0) + 12 * (+p[3] + 1), k = pitch.toFixed(2); if (/<tie type="stop"/.test(e[1])) { ok(open[k], 'a tie without a start in bar ' + n + ' ' + k); } else out.push([(n - 1) * beats + at / div, pitch]); open[k] = /<tie type="start"/.test(e[1]); } ok(/<type>/.test(e[1]) || /measure="yes"/.test(e[1]), 'a length that no note has: ' + d / div); at += d; }
      ends.add(at); for (const a of ends) ok(Math.abs(a - beats * div) <= 2, 'bar ' + n + ' is ' + a / div + ' long, not ' + beats); }
    ok(Object.values(open).every((v) => !v), 'every tie ends'); }
  return out;
}
{ const a = sheet(verse), b = notes(verse).filter((x) => typeof x[1] !== 'string'); ok(a.length === b.length, 'as many notes on paper: ' + a.length + ' and ' + b.length); for (const [q, p] of a) ok(b.some((x) => Math.abs(x[1] - p) < 0.01 && Math.abs(x[0] * 96 / 60 - q) < 0.01), 'note ' + p + ' at ' + q); }
sheet('beats 7/8\npiano: C4 D4 E4 F4 G4 A4 B4 | [C5 B4 A4] G4 F4 E4 D4 C4 .'); sheet('piano: [C4 D4 E4 F4 G4] - [A4 B4 C5 D5 E5 F5 G5] - | - . [. C4] - & C3 - - -'); sheet('flute steps 1/8: C4 D4 E4\npiano: C | F | G'); sheet('oud: Ed4 - Bd3(+7) .'); sheet(verse + 'x: C4'.slice(9));
for (const f of fs.readdirSync(path.join(__dirname, '../../Starters'))) sheet(fs.readFileSync(path.join(__dirname, '../../Starters', f), 'utf8'));
console.log(fails ? fails + ' FAILED' : 'midi ok');
process.exit(fails ? 1 : 0);
