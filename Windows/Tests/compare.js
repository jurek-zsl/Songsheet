// node Windows/Tests/compare.js path/to/noctave : every track of every starter, sample by sample, against the engine in Node
const fs = require('fs'), os = require('os'), path = require('path'), { execFile } = require('child_process');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const root = path.join(__dirname, '../..'), starters = path.join(root, 'Starters');

if (isMainThread) {
  if (!process.argv[2]) { console.log('node compare.js path/to/noctave'); process.exit(2); }
  const tool = path.resolve(process.argv[2]), room = fs.mkdtempSync(path.join(os.tmpdir(), 'songsheet-compare-'));
  const songs = fs.readdirSync(starters).filter((f) => f.endsWith('.song')).sort(), all = songs.length;
  let files = 0, failed = 0, done = 0;
  process.on('exit', () => fs.rmSync(room, { recursive: true, force: true }));
  for (let i = 0; i < Math.min(4, os.cpus().length); i++) {
    const worker = new Worker(__filename, { workerData: { tool, room } }), next = () => (songs.length ? worker.postMessage(songs.shift()) : worker.terminate());
    worker.on('error', (e) => { console.log(e); process.exit(1); });
    worker.on('message', (m) => {
      console.log((m.wrong.length ? 'DIFFERENT ' : 'ok ') + m.song + ': ' + m.files + ' files, ' + m.off + ' samples off by one' + m.wrong.slice(0, 5).map((w) => '\n  ' + w).join(''));
      files += m.files; failed += m.wrong.length ? 1 : 0;
      if (++done === all) { console.log(failed ? failed + ' songs DIFFERENT' : 'sound ok, ' + files + ' files'); process.exit(failed ? 1 : 0); }
      next();
    });
    next();
  }
} else {
  const load = require(path.join(root, 'Tests/js/load.js')), { tool, room } = workerData;
  const { Studio, P } = new Function(load('reader', 'pages', 'sound', 'session') + '\nreturn { Studio: Studio, P: Pages() };')();
  const sixteen = (x) => Math.floor(Math.min(1, Math.max(-1, x)) * 32767 + 0.5);
  // the names Exporter.StemName gives
  const nameOf = (key, report) => {
    const [part, sound, n] = key.split('/'), name = report.sections[part].name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'song';
    return name + ' - ' + (sound.startsWith('drums') && sound !== 'drums' ? sound.slice(5) : sound) + (n === '1' ? '' : ' ' + n);
  };
  function expected(text) {
    const report = JSON.parse(P.report(text)), whole = Studio().Whole(text, {}, -1, true), tracks = new Map([['everything', { at: 0, bars: [] }]]), names = {}, used = new Set(['everything']);
    let n = 0;
    for (let bar; (bar = whole.next()); n += bar.L.length) {
      for (const key of bar.names) {
        if (!names[key]) {
          let name = nameOf(key, report);
          for (let i = 2; used.has(name.toLowerCase()); i++) name = nameOf(key, report) + ' (' + i + ')';
          used.add(name.toLowerCase()); tracks.set((names[key] = name), { bars: [] });
        }
        tracks.get(names[key]).bars.push([n, bar.stems[key]]);
      }
      tracks.get('everything').bars.push([n, [bar.L, bar.R]]);
    }
    return { tracks, n };
  }
  parentPort.on('message', async (song) => {
    const file = path.join(starters, song), out = path.join(room, song.replace('.song', ''));
    const saved = new Promise((ok) => execFile(tool, ['save', file, out], (error, _, said) => ok(error ? said || String(error) : '')));
    const { tracks, n } = expected(fs.readFileSync(file, 'utf8')), said = await saved, wrong = said ? [said] : [];
    let off = 0;
    const there = said ? [] : fs.readdirSync(out).map((f) => f.normalize('NFC'));
    for (const f of there) if (!tracks.has(f.replace(/\.wav$/, ''))) wrong.push('extra file ' + f);
    for (const [name, { bars }] of said ? [] : tracks) {
      if (!there.includes(name + '.wav')) { wrong.push('missing ' + name); continue; }
      const data = fs.readFileSync(path.join(out, name + '.wav')), want = new Int16Array(n * 2);
      if (data.length !== 44 + n * 4) { wrong.push(name + ' has ' + (data.length - 44) / 4 + ' samples instead of ' + n); continue; }
      for (const [at, [L, R]] of bars) for (let i = 0; i < L.length; i++) { want[2 * (at + i)] = sixteen(L[i]); want[2 * (at + i) + 1] = sixteen(R[i]); }
      let top = 0;
      for (let i = 0; i < want.length; i++) { const d = Math.abs(want[i] - data.readInt16LE(44 + i * 2)); if (d) { off++; if (d > top) top = d; } }
      if (top > 1) wrong.push(name + ' differs by up to ' + top);
    }
    fs.rmSync(out, { recursive: true, force: true });
    parentPort.postMessage({ song, files: tracks.size, off, wrong });
  });
}
