// node Tests/js/play.js : how notes are played, voices, riffs, parts and choices; pitches are measured in the sound
const { S, Studio, render, starts, hertz, cents, level } = require('./render.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const r3 = (x) => Math.round(x * 1000) / 1000, why = (t) => S.read(t).problems.map((p) => p.text).join(' | ');
const events = (t, n = 0, tick = 0) => { const s = S.read(t); if (s.problems.length) ok(false, t + ' -> ' + s.problems[0].text); return S.barEvents(s, s.bars[n], tick); };
const T = 'tempo 60\n', list = (t, n) => events(T + t, n).map((e) => [r3(e.at), r3(e.len), r3(e.note)].join('/')).join(' ');
// loudness
ok(events(T + 'piano: C4(pp) C4(ff) C4(mf) C4').map((e) => r3(e.vel)).join() === '0.28,1.5,1,1', 'loudness'); { const v = events(T + 'piano dynamics 20>100: C4 C4 C4 C4').map((e) => r3(e.vel)); ok(v.join() === '0.2,0.4,0.6,0.8', 'a crescendo ' + v); }
{ const s = S.read(T + 'piano dynamics 0>100@2>50@4: C4 | C4 | C4 | C4'), v = s.bars.map((b, i) => r3(S.barEvents(s, b, i)[0].vel)); ok(v.join() === '0,0.5,1,0.75', 'over many bars ' + v); }
// length
ok(list('strings: C4(staccato) C4').startsWith('0/1/60') && list('strings: C4 C4') === '0/2/60 2/2/60', 'staccato'); ok(list('strings legato: C4 D4').startsWith('0/2.05/60 2/2.05/62'), 'legato on a line ' + list('strings legato: C4 D4')); ok(list('strings legato: C4 D4(staccato)').endsWith('2/1/62'), 'one step is played another way');
// ornaments
{ const e = events(T + 'key C major\nflute: C4 E4(trill) - -'); ok(e.length > 30 && e.slice(1).every((x) => [64, 65].includes(x.note)) && e[1].note === 64 && e[e.length - 1].note === 64, 'a trill to the next note of the key ' + e.length); }
ok(events(T + 'flute: C4(trill 1) . . .').some((e) => e.note === 61), 'trill 1'); ok(events(T + 'key C major\nflute: E4(mordent) . . .').map((e) => e.note).join() === '64,62,64', 'mordent'); ok(events(T + 'key C major\nflute: E4(turn) . . .').map((e) => e.note).join() === '65,64,62,64', 'turn');
{ const e = events(T + 'flute: C4 E4(grace D4 F4) G4 C4'); ok(e.map((x) => x.note).join() === '60,62,65,64,67,60' && Math.abs(e[3].at + e[3].len - 2) < 1e-9 && e[1].at === 1, 'grace notes ' + JSON.stringify(e.map((x) => [x.at, x.len]))); }
ok(events(T + 'strings: C4(tremolo) . . .').length === 8 && events(T + 'strings: C4(tremolo 1/16) . . .').length === 4 && events(T + 'strings tremolo: C4 .').length === 16, 'tremolo');
{ const e = events(T + 'piano: Am@3(strum)'), u = events(T + 'piano: Am@3(strum up)'); ok(e[0].at < e[1].at && e[1].at < e[2].at && u[2].at < u[0].at && Math.abs(e[0].at + e[0].len - e[2].at - e[2].len) < 1e-9, 'strum'); ok(events(T + 'piano: Am@3(roll)')[2].at > 0.1, 'roll'); }
ok(events(T + 'kick: x(accent) x(pp) x').map((e) => r3(e.vel)).join() === '1.35,0.28,1', 'drums too');
// voices
ok(list('piano: C5 D5 & C4') === '0/2/72 2/2/74 0/4/60', 'two voices ' + list('piano: C5 D5 & C4')); { const s = S.read(T + 'piano: C5 D5 & C4 - | - E5 & - G3'), e = S.barEvents(s, s.bars[0], 0); ok(e.find((x) => x.note === 74).len === 4 && e.find((x) => x.note === 60).len === 6, 'each voice holds its own notes ' + JSON.stringify(e.map((x) => [x.note, x.len]))); }
// riffs
{ const s = S.read(T + 'hook = C4 E4 | G4 C5\nlead: hook | hook^5 | hook*2'); ok(!s.problems.length && s.bars.length === 8 && S.barEvents(s, s.bars[2], 0).map((e) => e.note).join() === '65,69' && S.barEvents(s, s.bars[7], 0).map((e) => e.note).join() === '67,72', 'a riff of two bars ' + s.problems.map((p) => p.text) + s.bars.length); }
ok(list('key C major\nhook = 1 3 5 C5\nlead: hook(up 1)') === '0/1/62 1/1/65 2/1/69 3/1/74', 'moved in the scale ' + list('key C major\nhook = 1 3 5 C5\nlead: hook(up 1)')); ok(/longer than a bar/.test(why('hook = C4 | D4\nlead: hook E4')), 'a long riff needs its own bar'); ok(list('hook = C4 D4\nlead: hook^12 E4') === '0/1/72 1/1/74 2/2/64', 'a short riff can move');
ok(!/undefined/.test(why('a = b | c\nb = a | a\nlead: a | b')), 'riffs in a circle');
// choices
{ const t = T + 'lead: {C4, E4 G4, .} C5', s = S.read(t), seen = {}; for (let i = 0; i < 300; i++) { const k = S.barEvents(s, s.bars[0], i).map((e) => e.note).join(); seen[k] = (seen[k] || 0) + 1; } ok(Object.keys(seen).sort().join(' ') === '60,72 64,67,72 72' && Object.values(seen).every((n) => n > 60), 'one of three ' + JSON.stringify(seen)); const run = (x) => { const o = S.read(x); return Array.from({ length: 40 }, (_, i) => S.barEvents(o, o.bars[0], i).length).join(''); }; ok(run(t) === run(t) && run('seed 5\n' + t) !== run(t) && run('seed 5\n' + t) === run('seed 5\n' + t), 'the seed'); }
ok(list('lead: {C4, C4} -') === '0/4/60', 'a dash after a choice ' + list('lead: {C4, C4} -'));
// parts
{ const s = S.read(T + 'play: a x3, b\n[a]\nlead: C4\n[a] ending 1\nlead: D4\n[a] ending 2\nlead: E4\n[b]\nlead: F4'), n = s.bars.map((b, i) => S.barEvents(s, b, i)[0].note).join(); ok(!s.problems.length && n === '60,62,60,64,60,64,65', 'endings ' + n); }
{ const s = S.read(T + '[a]\nlead: C4\n[a] ending 1\nlead: D4\n[a] ending 2\nlead: E4'); ok(s.bars.map((b, i) => S.barEvents(s, b, i)[0].note).join() === '60,62,60,64', 'endings without a play line'); }
{ const s = S.read(T + '[a]\ntempo 90\nlead: C4 E4\nbass: C2\nkick: x x\n[b] like a up 2 without kick\nbass: D2\nhat: x'), e = S.barEvents(s, s.bars[1], 0); ok(!s.problems.length && e.map((x) => x.drum || x.note).join() === '62,66,38,hat' && S.barSeconds(s, s.bars[1]) === 240 / 90, 'a variation ' + e.map((x) => x.drum || x.note) + s.problems.map((p) => p.text)); }
for (const [t, re] of [['[a]\nC4\n[b] like c', /no part called c/], ['[b] ending 1\nC4', /no part called b/], ['lead: C4(bend x)', /not a way/], ['lead: C4(slide)', /note after slide/], ['lead: C4(vibrato 900)', /does not fit/], ['lead: C4(trill 99)', /does not fit/]]) ok(re.test(why(t)), t + ' -> ' + why(t));
// ---- in the sound
const pitch = (t, at, long, note) => cents(hertz(render(T + 'master: space 0\nsound tone: sine\n' + t).L, at, long, 440 * 2 ** ((note - 69) / 12)), note);
for (const [t, at, note] of [['tone: Ed4 -', 0.5, 63.5], ['pitch 432\ntone: A4 -', 0.5, 69 + 12 * Math.log2(432 / 440)], ['key D bayati\ntone: 2 -', 0.5, 63.5], ['key C pelog\ntone: 5 -', 0.5, 66.88207], ['tone: C4(bend 2) -', 1.2, 62], ['tone: C4(bend 1 back) -', 3.6, 60], ['tone: C4(bend 1 back) -', 2, 61], ['tone: C4(slide E4) -', 1, 60], ['tone: C4>Gd4 -', 3.7, 66.5], ['tone: C4(+14) -', 0.5, 60.14]]) { const c = pitch(t, at, 0.12, note); ok(Math.abs(c) < 1.5, t + ' is ' + r3(c) + ' cents off'); }
{ const x = render(T + 'master: space 0\nsound tone: sine\ntone: C4(vibrato 50) - - -').L, f = []; for (let t = 1.5; t < 2.6; t += 0.01) f.push(cents(hertz(x, t, 0.03, 261.6), 60)); const top = Math.max(...f), low = Math.min(...f); ok(top > 45 && top < 75 && low < -45 && low > -75, 'vibrato goes ' + r3(low) + ' to ' + r3(top) + ' cents'); }
{ const x = render(T + 'master: space 0\nsound tone: sine\ntone: C4(pp>ff) - - -').L; ok(level(x, 3, 0.4) > 3 * level(x, 0.2, 0.4), 'one note grows'); }
{ const x = render(T + 'master: space 0\nsound tone: sine\ntone volume 10>100@2>10@4: C4 - - - | - - - - | - - - - | - - - -').L, a = [0.5, 7.7, 15].map((t) => level(x, t, 0.2)); ok(a[1] > 4 * a[0] && a[1] > 4 * a[2], 'a curve over four bars ' + a.map(r3)); }
// recordings: a tone of 440 hertz that grows louder in four steps of a quarter second
{ const w = Float32Array.from({ length: 44100 }, (_, i) => 0.2 * (1 + Math.floor(i / 11025)) * Math.sin(2 * Math.PI * 440 * i / 44100)), t = T + 'master: space 0\nsample s: s.wav\ns reverb 0: ', x = (body) => render(t + body, 60, { s: [w, w] }).L, long = (a) => { let i = a.length - 1; while (i && Math.abs(a[i]) < 0.005) i--; return i / 44100; };
  for (const [body, secs, f] of [['x - - -', 1, 440], ['x(stretch 200) - - -', 2, 440], ['x(stretch 50) - - -', 0.5, 440], ['x(fit) - - -', 4, 440], ['x(fit) .', 2, 440], ['x(from 0.5) - - -', 0.5, 440], ['x(from 0.25 to 0.75) - - -', 0.5, 440], ['x(stretch 100)^12 - - -', 1, 880], ['x(stretch 100)^-5 - - -', 1, 440 * 2 ** (-5 / 12)], ['x^12 - - -', 0.5, 880]]) { const a = x(body), l = long(a), p = 1200 * Math.log2(hertz(a, 0.1, 0.25, f) / f); ok(Math.abs(l - secs) < 0.04 && Math.abs(p) < 4, body + ' lasts ' + r3(l) + ' s and is ' + r3(p) + ' cents off'); }
  const a = x('x(from 0.5) - - -'); ok(level(a, 0.05, 0.1) > 1.3 * level(x('x - - -'), 0.3, 0.1), 'it starts at the right place'); }
console.log(fails ? fails + ' FAILED' : 'play ok'); process.exit(fails ? 1 : 0);
