// node Tests/js/app.js path/to/Songsheet.app : Claude's or Codex's tools together with the app. The app must not be running.
// It starts the app silently with a songs folder of its own, and ends it again.
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../build/Songsheet.app'));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'songsheet-test-')), songs = path.join(fs.realpathSync(home), 'Songs');
const running = () => { try { return execFileSync('pgrep', ['-f', app + '/Contents/MacOS/Songsheet']).toString().trim().split('\n').map(Number); } catch { return []; } };
assert.strictEqual(running().length, 0, 'the app is running already');
const server = spawn(app + '/Contents/MacOS/noctave', ['mcp'], { env: { ...process.env, SONGSHEET_HOME: home, SONGSHEET_SILENT: '1' }, stdio: ['pipe', 'pipe', 'inherit'] });
let left = '', id = 0;
const waiting = new Map(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
server.stdout.on('data', (d) => { left += d; const l = left.split('\n'); left = l.pop(); for (const x of l) { const m = JSON.parse(x); waiting.get(m.id)?.(m); } });
const ask = (method, params) => new Promise((done) => { waiting.set(++id, done); server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const call = async (name, args = {}) => { const r = (await ask('tools/call', { name, arguments: args })).result; assert(!r.isError, name + ': ' + r.content[0].text); return r.content[0].text; };

(async () => {
  await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const file = path.join(songs, 'Duet.song'), text = 'tempo 240\nplay: a, b\n[a]\npiano: C4 E4 G4 . | C5\n[b]\nbass: C2 - G2 .\nkick: x x x x\n';
  await call('create_song', { name: 'Duet', text });
  assert.match(await call('play_song', { path: 'Duet' }), /Playing/); // starts the app
  await sleep(1500);
  assert.match(await call('playing_now'), /Playing Duet: [ab], bar \d of \d/);
  assert((await call('playing_now')).includes('/Songs/Duet.song'));

  // a change is in the file, and in what plays
  await call('edit_song', { path: 'Duet', edits: [{ old: 'play: a, b', new: 'play: b' }] });
  assert(fs.readFileSync(file, 'utf8').includes('play: b\n'));
  await sleep(2500);
  assert.match(await call('playing_now'), /Playing Duet: b, bar 1 of 1/);

  // another program changes the file: the app follows
  fs.writeFileSync(file, text.replace('C2 - G2', 'D2 - A2'));
  for (let i = 0; i < 30 && !(await call('read_song', { path: 'Duet' })).includes('D2 - A2'); i++) await sleep(200);
  assert((await call('read_song', { path: 'Duet' })).includes('D2 - A2'));

  // one part, again and again
  await call('play_song', { path: 'Duet', part: 'a', loop: true });
  await sleep(4000);
  assert.match(await call('playing_now'), /Duet: a, bar \d of 2, this part again and again/);
  await call('stop_playing');
  assert.match(await call('playing_now'), /Nothing is playing/);
  await call('open_song', { path: 'Duet' });
  console.log('app ok');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  server.kill();
  for (const pid of running()) process.kill(pid);
  await sleep(500);
  fs.rmSync(home, { recursive: true, force: true });
});
