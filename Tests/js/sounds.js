// node Tests/js/sounds.js : measures every sound: level, tuning, clicks, and how long it takes
const fs = require('fs'), vm = require('vm'), path = require('path'), g = vm.createContext({ console });
for (const f of ['tables', 'reader', 'instruments', 'sound']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../../Engine', f + '.js'), 'utf8'), g);
const S = g.Score(), E = g.Engine(); let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length), peak = a => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
function strength(a, f, from, n) { let re = 0, im = 0; n = Math.min(n, a.length - from); for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), p = 2 * Math.PI * f * i / 44100; re += a[from + i] * w * Math.cos(p); im += a[from + i] * w * Math.sin(p); } return Math.hypot(re, im) / n; }
const song = { sounds: {}, wave: {} }, deep = { bass: 1, sub: 1, boom: 1, reese: 1, growl: 1, acid: 1 };
for (const s of Object.keys(S.SOUNDS)) { if (s === 'drums' || s === 'chop' || S.FRESH[s]) continue; const row = [];
  for (const n of deep[s] ? [28, 33, 40, 45, 52] : [45, 57, 64, 69, 81]) { const t0 = performance.now(), v = E.voice({ sound: s, note: n, len: 0.6, pitch: 0, vel: 1 }, song, 120, {}), ms = performance.now() - t0, L = v[0], f = E.hertz(n);
    ok(L.every(Number.isFinite) && v[1].every(Number.isFinite), s + ' breaks ' + n); ok(peak(L) < 1.5 && peak(L) > 0.04, s + ' level ' + n + ' ' + peak(L)); ok(Math.abs(L[L.length - 1]) < 0.01 && Math.abs(L[0]) < 0.03, s + ' clicks ' + L[0] + ' ' + L[L.length - 1]);
    let best = 0, bf = 0; const mono = L.map((x, i) => x + v[1][i]); for (const h of [1, 2]) for (let c = -60; c <= 60; c += 3) { const k = strength(mono, f * h * Math.pow(2, c / 1200), 6000, 20000); if (k > best) { best = k; bf = c; } } const wide = ['lead', 'pad', 'strings', 'supersaw', 'hoover', 'stab', 'synthstrings', 'brass', 'reese', 'choir'].includes(s); if (Math.abs(bf) > (wide ? 45 : 9)) ok(false, s + ' out of tune ' + n + ' by ' + bf);
    row.push(rms(mono.slice(2000, 24000).map(x => x / 2)).toFixed(3) + (ms > 60 ? '(' + ms.toFixed(0) + 'ms)' : '')); }
  console.log(s.padEnd(13), row.join(' ')); }
for (const kit of ['', ...Object.keys(S.KITS)]) console.log(('kit ' + kit).padEnd(13), Object.keys(S.DRUMS).map(d => { const v = E.voice({ sound: 'drums', drum: d, kit, note: 0, len: S.DRUMS[d] === 2 ? 1 : 0.1, pitch: 0, vel: 1 }, song, 120, {})[0], p = peak(v); ok(v.every(Number.isFinite) && p > 0.03 && p < 1.35 && Math.abs(v[v.length - 1]) < 0.02, d + ' ' + kit + ' ' + p); return d + ' ' + p.toFixed(2) + '/' + rms(v.slice(0, 4400)).toFixed(2); }).join(', '));
for (const e of [{ slice: 4, pieces: 16 }, { slice: 0, pieces: 16, back: true }, { slice: -1, pieces: 16, len: 2 }, { slice: 3, pieces: 8, pitch: 7 }]) { const v = E.voice({ sound: 'chop', note: 0, len: 0.12, pitch: 0, vel: 1, ...e }, song, 174, {})[0]; ok(v.every(Number.isFinite) && peak(v) > 0.2 && peak(v) < 1.1, 'chop ' + JSON.stringify(e) + peak(v)); }
console.log(fails ? fails + ' FAILED' : 'sounds ok'); process.exit(fails ? 1 : 0);
