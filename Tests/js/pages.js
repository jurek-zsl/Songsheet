// node Tests/js/pages.js : the mixer and the beat grid change the text in the right places, the lights match the reader,
// and playing goes on at the right bar when a song changes
const fs = require('fs'), vm = require('vm'), path = require('path'), at = f => path.join(__dirname, '../..', f);
const g = vm.createContext({ console, Float64Array, Float32Array, Int32Array });
for (const f of ['tables', 'reader', 'instruments', 'sound', 'session', 'pages']) vm.runInContext(fs.readFileSync(at(`Engine/${f}.js`), 'utf8'), g);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const P = g.Pages(), S = g.Studio();
let text;
const apply = e => { if (e) { ok(e[0] >= 0 && e[1] >= e[0] && e[1] <= text.length, 'bad change ' + e); text = text.slice(0, e[0]) + e[2] + text.slice(e[1]); } return e; };
const put = (id, w, v, shown = 0) => apply(P.put(text, shown, id, w, v)), has = (t, m) => ok(text.includes(t), m + ': ' + JSON.stringify(text));

// the mixer
text = 'tempo 120\n[a]\nlead cut 300 echo: C4 | D4\nkick: x...x...x...x...\nC4 E4\n[b]\nbass: C2\n';
put(0, 'volume', '60'); has('lead cut 300 echo volume 60: C4', 'volume');
put(0, 'volume', '120'); has('volume 120: C4', 'volume again');
put(0, 'volume', null); has('lead cut 300 echo: C4', 'back to usual');
put(0, 'mute', true); has('echo mute: C4', 'mute'); ok(put(0, 'mute', true) === null, 'twice'); put(0, 'mute', null); has('echo: C4', 'unmute');
put(0, 'cut', '200>4000'); has('cut 200>4000 echo', 'moving'); ok(put(0, 'cut', 'lots') === null && put(0, 'cut', '5') === null && put(0, 'nonsense', '5') === null && put(0, 'nonsense', true) === null, 'only what the language takes');
put(0, 'wobble', '1/8'); has('wobble 1/8:', 'a length');
put(2, 'delay', '5'); has('piano delay 5: C4 E4', 'a line without a name');
put('master', 'loud', '5'); has('tempo 120\nmaster: loud 5\n[a]', 'a new master line'); put('master', 'space', '45'); has('master: loud 5 space 45', 'master again');
ok(put('part', 'loud', '5') === null, 'no master line in this part');
apply(P.tempo(text, 0, 122)); has('tempo 122', 'tempo'); apply(P.tempo('', 0, 900) && null);
apply(P.step(text, 1, 0, 'next', 1)); has('kick: xx..x', 'on'); apply(P.step(text, 1, 0, 'next', 1)); has('kick: xX..x', 'loud'); apply(P.step(text, 1, 0, 'next', 1)); has('kick: xo..x', 'soft'); apply(P.step(text, 1, 0, 'next', 1)); has('kick: x...x', 'off');
apply(P.line(text, 0, 'snare: ................')); has('C4 E4\nsnare: ................\n[b]', 'a new line in this part');
apply(P.addSound(text, 1, 'choir')); ok(/bass: C2\nchoir: Cm \| Ab \| Eb \| Bb\n$/.test(text), 'a sound in the last part ' + JSON.stringify(text));
text = 'kick: [x x] . x .\n'; ok(JSON.parse(P.beat(text, 0, 0))[0].cells === null, 'not a grid'); apply(P.step(text, 0, 0, 'grid', 0)); has('kick: x.x.....x.......', 'made a grid'); apply(P.step(text, 0, 0, 'finer', 0)); has('kick: x...x...........x', 'finer');
text = ''; apply(P.addSound(text, 0, 'pad')); ok(text === 'pad: Cm | Ab | Eb | Bb\n', 'on an empty page');
{ const r = JSON.parse(P.report('tempo 90\nlead mute cut 1>2: C4\nsample v: a.wav\n[a]\nbeats 3\nwobble: C4\nlead gate 3/16: C4')); ok(r.sections[0].beats === 3 && r.problems.length === 2 && r.samples.v === 'a.wav' && r.sampleAt.v[0] === 31, 'report ' + JSON.stringify(r)); ok(r.tracks.find(t => t.knobs.gate).knobs.gate.text === '3/16', 'a length in words'); }

// a new recording: its two lines, and the place where the part begins in it
{ const place = (t, part, offset, sec = 1, tempo = 240) => { // where a click that is 'at' seconds into the file is heard
    text = t; apply(P.addTake(text, part, 'take1', 'Recordings/x.wav', offset)); const s = S.open(text, {}, -1); ok(!s.problems.length, 'take ' + JSON.stringify(s.problems) + text);
    const out = []; let at = 0; s.bars.forEach((b, i) => { S.score.barEvents(s, b, i).filter(e => e.sound === 'take1').forEach(e => out.push([Math.round((at + e.at) * 1000), (e.cut || [0])[0]])); at += S.score.barSeconds(s, b); }); return out; };
  const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' ' + JSON.stringify(a));
  same(place('tempo 240\nkick: x . . . | . . . .\n', 0, 0.35), [[0, 0.35]], 'the song began later than the recording'); ok(text.startsWith('sample take1: Recordings/x.wav\n'), 'sample line');
  same(place('tempo 240\n[a]\nkick: x . . . | . . . .\n[b]\nkick: x\n', 0, -0.25), [[250, 0]], 'the recording began later'); same(place('tempo 240\n[a]\nkick: x . . . | . . . . | . . . .\n[b]\nkick: x\n', 0, -1.4), [[1400, 0]], 'much later'); ok(/\n\[a\]\nkick.*\ntake1 once: /.test(text), 'in its part ' + text);
  same(place('', 0, 0), [[0, 0]], 'on an empty page'); ok(P.free('sample take1: a.wav\ntake2: C4', 'take') === 'take3', 'a free name'); }

// each taste is a song without problems
{ const c = JSON.parse(P.catalog()); for (const n of [...Object.keys(c.sounds).filter(x => x !== 'drums'), ...Object.keys(c.drums)]) { const r = JSON.parse(P.report(P.taste('sound a: saw\nC4', n, ''))); ok(r.events > 0 && !r.problems.length, 'taste of ' + n); } for (const k of Object.keys(c.kits)) ok(!JSON.parse(P.report(P.taste('', '', k))).problems.length, 'taste of ' + k); }

// the starters: no problems, and the lights are the ones the reader gives
for (const f of fs.readdirSync(at('Starters'))) {
  const t = fs.readFileSync(at('Starters/' + f), 'utf8'), s = S.open(t, {}, -1);
  ok(!s.problems.length && s.events, f + ' ' + JSON.stringify(s.problems[0]));
  ok(/^\/\/ \S/.test(t) && t.split('\n')[1] === '# ' + f.slice(3, -5), f + ' starts with what it is and its name');
  const sung = (i) => /^lyrics:/.test(t.slice(t.lastIndexOf('\n', i) + 1)); let words = 0; // the words of a song light up too
  for (const b of s.bars.filter((b, i) => i % 7 === 0)) for (const x of [0.03, 0.3, 0.62, 0.9]) {
    const l = S.lights(s, b), time = S.score.clock(s, b), moved = S.score.swing(s, b, x), sw = time ? time.at(moved) / time.seconds : moved, mine = new Set(), theirs = new Set(S.score.lit(s, b, x).map(String));
    for (let i = 0; i < l.length; i += 4) if (sw >= l[i + 2] && sw < l[i + 3]) { if (sung(l[i])) words++; else mine.add(l[i] + ',' + l[i + 1]); }
    ok([...mine].sort().join(' ') === [...theirs].sort().join(' '), 'lights of ' + f);
  }
  ok(!/^lyrics:/m.test(t) || words, 'the words of ' + f + ' light up');
}

// a changed song goes on where it was
{ const live = S.Live(), two = 'tempo 300\nbeats 1\nplay: a, b\n[a]\nC4 | D4\n[b]\nE4 | F4', next = () => { const b = live.next(); return b.name + b.bar; };
  live.set(two, {}, 1, -1, -1); ok([next(), next(), next()].join() === 'a0,a1,b0', 'in order'); live.set(two.replace('F4', 'G4'), {}, 2, -1, -1); ok(next() === 'b1' && next() === 'a0', 'goes on');
  live.set(two, {}, 3, 1, -1); ok([next(), next(), next()].join() === 'b0,b1,b0', 'round one part'); live.set(two, {}, 4, -1, 0); ok(next() === 'a0', 'jumps'); live.set('', {}, 5, -1, -1); ok(live.next() === null, 'nothing to play'); }
{ const w = S.Whole('tempo 300\nbell: C5', {}, -1, true); let n = 0, b; while ((b = w.next())) n += b.n; ok(n > 44100 * 1.5 && w.next() === null, 'rings out ' + n / 44100); }
// notes that were prepared sound the same
{ const text = fs.readFileSync(path.join(__dirname, '../../Starters/15 Nerve Riot.song'), 'utf8'), a = g.Studio().Live(), b = g.Studio().Live(); let same = true, prepared = 0;
  for (const l of [a, b]) l.set(text, {}, 1, -1, 5);
  for (let i = 0; i < 8; i++) { while (b.prepare()) prepared++; const x = a.next(), y = b.next(); same = same && x.n === y.n && x.L.every((v, k) => v === y.L[k]) && x.R.every((v, k) => v === y.R[k]); }
  ok(same && prepared > 50, 'prepared notes, ' + prepared); }
console.log(fails ? fails + ' FAILED' : 'pages ok');
process.exit(fails ? 1 : 0);
