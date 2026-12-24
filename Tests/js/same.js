// node Tests/js/same.js : what 1.0 could read means exactly the same now. Tests/js/old holds the reader of 1.0.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const Old = new Function(fs.readFileSync(path.join(__dirname, 'old/reader-1.0.js'), 'utf8') + '\nreturn Score();')();
const New = new Function(require('./load.js')('reader') + '\nreturn Score();')();
let fails = 0, read = 0, notes = 0;
function compare(text, name) {
  const a = Old.read(text);
  if (a.problems.length || !a.events) return false;
  const b = New.read(text), say = (what) => { if (fails++ < 12) console.log('DIFFERENT', what, name || JSON.stringify(text)); };
  if (b.problems.length) { say('problem: ' + b.problems[0].text); return true; }
  if (Old.seconds(a) !== New.seconds(b) || a.bars.length !== b.bars.length) { say('length'); return true; }
  if (JSON.stringify(a.marks) !== JSON.stringify(b.marks)) say('colours');
  if (JSON.stringify([a.master, a.sounds, a.samples, a.sampleAt, a.order]) !== JSON.stringify([b.master, b.sounds, b.samples, b.sampleAt, b.order])) say('settings');
  for (let i = 0; i < a.bars.length; i++) {
    const x = Old.barEvents(a, a.bars[i], i), y = New.barEvents(b, b.bars[i], i);
    notes += x.length;
    if (JSON.stringify(x) !== JSON.stringify(y, (k, v) => (k === 'of' ? undefined : v))) { say('notes of bar ' + i); break; }
    if (JSON.stringify(Old.lit(a, a.bars[i], 0.3)) !== JSON.stringify(New.lit(b, b.bars[i], 0.3))) { say('lights'); break; }
  }
  read++;
  return true;
}
for (const f of fs.readdirSync(path.join(root, 'Starters'))) if (f.endsWith('.song')) {
  const t = fs.readFileSync(path.join(root, 'Starters', f), 'utf8');
  if (Old.read(t).problems.length === 0) compare(t, f);
}
const songs = read;
// songs thrown together at random from everything 1.0 had, with names that mean something now
let s = 77; const R = (n) => (s = (s * 48271) % 2147483647) % n, pick = (a) => a[R(a.length)];
const note = () => pick('CDEFGAB') + pick(['', '#', 'b', '']) + R(7), low = () => note()[0].toLowerCase() + R(7);
const chord = () => pick('CDEFGAB') + pick(['', '#', 'b', '']) + pick(Object.keys(Old.CHORDS)) + pick(['', '', '/' + pick('CDEFGAB') + pick(['', '#', 'b'])]);
const tail = () => pick(['', '', '', '!', "'", '~', '?', '?30', '^5', '^-7', '*2', '*3<', '*4>', '*8/', '*5\\', '!?50^3~*8<', "'*2"]);
const names = ['hook', 'V', 'ii', 'rast', 'key1', 'legato', 'teental', 'dum', 'scale', 'violin', 'up', 'a1'];
const step = (d) => pick([note, low, chord, note, () => note() + '+' + note(), () => note() + '>' + note(), () => '.', () => '-', () => '_', () => '--', () => (d ? '[' + line(d - 1, 3) + ']' + pick(['', '*2', '*3']) : 'C4'), () => pick([note(), chord()]) + '(3,8' + pick([')', ',2)'])])() + '';
const line = (d, n) => Array.from({ length: 1 + R(n) }, () => { const x = step(d); return /^[.\-_\[]/.test(x) || /\)$/.test(x) ? x : x + tail(); }).join(' ');
const drum = () => pick([pick(Object.keys(Old.DRUMS)) + tail(), pick(Object.keys(Old.DRUMS)) + '(5,16)', 'kick+hat', '.', '-', '[snare hat]*2']);
const knobs = () => Array.from({ length: R(4) }, () => pick(['quiet', 'left', 'high', 'low', 'echo', 'arp', 'arp fast', 'short', 'reverb 40', 'cut 300>4000', 'pan -20', 'transpose 5', 'human 30', 'attack 40', 'duck 60', 'wobble 1/8>1/16', 'gate 1/16', 'volume 20>120', 'solo', 'mute'])).join(' ');
const bars = (f) => Array.from({ length: 1 + R(4) }, (_, i) => (i && R(5) === 0 ? '%' : f())).join(' | ');
for (let i = 0; i < 6000; i++) {
  const t = [], own = pick(names), riff = pick(names);
  if (R(2)) t.push('tempo' + pick([' ', ': ']) + (60 + R(140)));
  if (R(3) === 0) t.push('swing ' + R(101));
  if (R(3) === 0) t.push('beats ' + (1 + R(12)));
  if (R(4) === 0) t.push('master: loud 40 cut 300>9000');
  if (R(3) === 0) t.push('sound ' + own + ': saw x3 detune 20 cut 200>2000');
  if (R(3) === 0) t.push('// words', '# tempo 9');
  const mine = t.some((l) => l.startsWith('sound')), many = R(4);
  t.push(riff + ' = ' + line(1, 4));
  const part = () => {
    for (let k = 0; k <= R(3); k++) t.push(pick([
      () => pick(Object.keys(Old.SOUNDS).filter((x) => x !== 'drums' && x !== 'chop')) + ' ' + knobs() + ': ' + bars(() => (R(4) ? line(1, 5) : riff + ' ' + line(0, 2))),
      () => 'drums ' + pick(Object.keys(Old.KITS)) + ': ' + bars(() => Array.from({ length: 1 + R(5) }, drum).join(' ')),
      () => pick(['kick', 'hat', 'snare']) + ': ' + bars(() => Array.from({ length: 4 + R(12) }, () => pick(['x', '.', 'x', 'X', 'o', '-'])).join('')),
      () => 'chop: 1 5 ' + (1 + R(16)) + '^3 9~',
      () => (mine ? own : 'lead') + ': ' + bars(() => line(1, 4)),
      () => note() + ' ' + note() + ' ' + chord(),
    ])().replace(/ +:/, ':'));
  };
  part();
  for (let k = 0; k < many; k++) { t.push('[' + pick(['a', 'b', 'c', 'verse']) + k + ']'); if (R(3) === 0) t.push('tempo ' + (70 + R(80)), 'beats 3'); part(); }
  if (many && R(2)) t.push('master: cut 900');
  compare(t.join('\n'));
}
console.log(fails ? fails + ' DIFFERENT' : 'the same as 1.0: ' + songs + ' songs, ' + (read - songs) + ' random ones, ' + notes + ' notes');
process.exit(fails ? 1 : 0);
