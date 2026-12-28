// node Tests/js/banks.js path/to/noctave : makes a small SoundFont and an SFZ instrument, plays them with the built tool, and looks at the sound; then hands it damaged files
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync, spawn } = require('child_process'), { hertz, cents, level } = require('./render.js');
const tool = process.argv[2] || path.join(__dirname, '../../build/Songsheet.app/Contents/MacOS/noctave'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'songsheet-banks-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } }, r3 = (x) => Math.round(x * 1000) / 1000;
const at = (n) => path.join(dir, n), RATE = 22050;
// a recording of exactly 40 waves in 0.1 s: 400 hertz, which goes round without a seam. The second one is an octave higher and is for hard playing.
const tone = (f, a, n) => Int16Array.from({ length: n }, (_, i) => Math.round(32767 * a * Math.sin(2 * Math.PI * f * i / RATE)));
const N = 2205, key = 69 + 12 * Math.log2(400 / 440), root = Math.round(key), off = Math.round(-(key - root) * 100);
function chunk(id, body) { const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(body.length, 4); return Buffer.concat([h, body, Buffer.alloc(body.length % 2)]); }
const list = (id, ...parts) => chunk('LIST', Buffer.concat([Buffer.from(id, 'latin1'), ...parts])), name = (s) => { const b = Buffer.alloc(20); b.write(s.slice(0, 19), 'latin1'); return b; }, w = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x & 65535, i * 2)); return b; }, d = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x >>> 0, i * 4)); return b; };
function font() {
  const a = tone(400, 0.5, N), b = tone(800, 0.5, N), gap = Buffer.alloc(92), pool = Buffer.concat([Buffer.from(a.buffer), gap, Buffer.from(b.buffer), gap]), s2 = N + 46;
  const range = (lo, hi) => lo | (hi << 8), sample = (n, s) => Buffer.concat([name(n), d(s, s + N, s, s + N - 0, RATE), Buffer.from([root, off & 255]), w(0, 1)]);
  const igen = [[44, range(0, 90)], [54, 1], [38, -2400], [53, 0], /* hard */ [44, range(91, 127)], [54, 1], [53, 1], /* second instrument: no loop, only the C above */ [43, range(72, 72)], [53, 0]];
  return chunk('RIFF', Buffer.concat([Buffer.from('sfbk'), list('INFO', chunk('ifil', w(2, 1)), chunk('INAM', Buffer.from('test\0\0'))), list('sdta', chunk('smpl', pool)), list('pdta',
    chunk('phdr', Buffer.concat([name('Tone'), w(0, 0, 0), d(0, 0, 0), name('Short One'), w(7, 0, 1), d(0, 0, 0), name('EOP'), w(0, 0, 2), d(0, 0, 0)])),
    chunk('pbag', w(0, 0, 1, 0, 2, 0)), chunk('pmod', Buffer.alloc(10)), chunk('pgen', w(41, 0, 41, 1, 0, 0)),
    chunk('inst', Buffer.concat([name('Tone'), w(0), name('Short'), w(2), name('EOI'), w(3)])), chunk('ibag', w(0, 0, 4, 0, 7, 0, 9, 0)), chunk('imod', Buffer.alloc(10)), chunk('igen', w(...igen.flat(), 0, 0)),
    chunk('shdr', Buffer.concat([sample('soft', 0), sample('hard', s2), name('EOS'), d(0, 0, 0, 0, 0), Buffer.alloc(6)])))]));
}
function wave(x, rate, loop) { const h = Buffer.alloc(16), body = Buffer.from(x.buffer); h.writeUInt16LE(1, 0); h.writeUInt16LE(1, 2); h.writeUInt32LE(rate, 4); h.writeUInt32LE(rate * 2, 8); h.writeUInt16LE(2, 12); h.writeUInt16LE(16, 14); return chunk('RIFF', Buffer.concat([Buffer.from('WAVE'), chunk('fmt ', h), chunk('data', body), ...(loop ? [chunk('smpl', d(0, 0, 0, root, 0, 0, 0, 1, 0, 0, 0, loop[0], loop[1], 0, 0))] : [])])); }
fs.writeFileSync(at('tone.sf2'), font()); fs.writeFileSync(at('low tone.wav'), wave(tone(400, 0.5, N), RATE, [0, N - 1])); fs.writeFileSync(at('high.wav'), wave(tone(800, 0.5, N), RATE));
fs.writeFileSync(at('tone.sfz'), `// a comment\n#define $R ${root}\n<global> ampeg_release=0.3 tune=${off}\n<group> lovel=1 hivel=90\n<region> sample=low tone.wav pitch_keycenter=$R\n<group> lovel=91 hivel=127 loop_mode=loop_continuous loop_start=0 loop_end=${N - 1}\n<region> sample=high.wav lokey=c-1 hikey=g9 pitch_keycenter=$R volume=-6\n`);
function play(text, file) { fs.writeFileSync(at('t.song'), text); const o = at('t.wav'); fs.rmSync(o, { force: true }); const r = spawnSync(tool, ['save', at('t.song'), o], { encoding: 'utf8' }); if (r.status) return { said: r.stdout + r.stderr }; const b = fs.readFileSync(o), i = b.indexOf('data', 0, 'latin1') + 8, x = new Float32Array((b.length - i) >> 2); for (let k = 0; k < x.length; k++) x[k] = b.readInt16LE(i + k * 4) / 32768; return { x, said: r.stdout + r.stderr }; }
const T = (f, b) => `tempo 60\nmaster: space 0\nsample s: ${f}\ns reverb 0: ${b}`;
for (const f of ['tone.sf2', 'tone.sf2 0', 'tone.sf2 Tone', 'tone.sfz']) for (const [b, note, octave] of [['C4 -', 60, 0], ['A3 -', 57, 0], ['F#5 -', 78, 0], ['Ed4 -', 63.5, 0], ['C4(fff) -', 60, 1]]) {
  const { x, said } = play(T(f, b)); if (!x) { ok(false, f + ' ' + said); break; }
  const c = cents(hertz(x, 1, 0.3, 440 * 2 ** ((note + octave * 12 - 69) / 12)), note + octave * 12); ok(Math.abs(c) < 1.5, f + ' ' + b + ' is ' + r3(c) + ' cents off'); ok(level(x, 1.6, 0.2) > 0.6 * level(x, 0.1, 0.2) && level(x, 1.6, 0.2) > 0.02, f + ' ' + b + ' goes on past its recording'); }
{ const { x } = play(T('tone.sf2 short', 'C5 - - -')); ok(x && level(x, 0.01, 0.03) > 0.02 && level(x, 0.4, 0.2) < 1e-4, 'the second sound, by a part of its name'); }
for (const [f, re] of [['tone.sf2 Trumpet', /no sound "Trumpet" in it\. It has 2: 0 Tone, 7 Short One/], ['none.sf2', /no file at none\.sf2/], ['low tone.sf3', /no file|packed/]]) { fs.writeFileSync(at('t.song'), T(f, 'C4')); const r = spawnSync(tool, ['check', at('t.song')], { encoding: 'utf8' }); ok(re.test(r.stdout + r.stderr), f + ' says: ' + r.stdout + r.stderr); }
// damaged files: an error or some sound, but never a crash or a wait
(async () => {
  const good = font(), text = fs.readFileSync(at('tone.sfz'), 'utf8'); let seed = 5; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, jobs = [];
  for (let i = 0; i < 120; i++) { const n = at('d' + i); let f; if (i % 4 === 3) { let s = text; for (let k = 0; k < 3; k++) { const p = rnd(s.length); s = s.slice(0, p) + ['<region>', '=', '99999999999', '-1', '$R', '\n'][rnd(6)] + s.slice(p + rnd(9)); } f = n + '.sfz'; fs.writeFileSync(f, s); } else { const b = Buffer.from(good), from = b.indexOf('pdta', 0, 'latin1'); if (i % 4 === 0) b.fill(255, from + 8 + rnd(b.length - from - 16), from + 12 + rnd(b.length - from - 16)); else for (let k = 0; k < 1 + rnd(8); k++) b[from + rnd(b.length - from)] = rnd(256); f = n + '.sf2'; fs.writeFileSync(f, i % 7 ? b : b.subarray(0, rnd(b.length))); }
    fs.writeFileSync(n + '.song', `tempo 240\nsample s: ${path.basename(f)}\ns: C4 C5(fff) C1 G8`); jobs.push(n + '.song'); }
  const one = (f) => new Promise((done) => { const p = spawn(tool, ['save', f, f + '.wav'], { stdio: 'ignore' }), t = setTimeout(() => p.kill('SIGKILL'), 20000); p.on('exit', (code, sig) => { clearTimeout(t); ok(!sig, f + ' ended with ' + sig); done(); }); });
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await one(jobs.pop()); }));
  console.log(fails ? fails + ' FAILED' : 'banks ok'); process.exit(fails ? 1 : 0);
})();
