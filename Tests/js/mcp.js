// node Tests/js/mcp.js path/to/noctave : talks to the MCP server like a client does. Uses a songs folder of its own.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const tool = process.argv[2] || path.join(__dirname, '../../build/Songsheet.app/Contents/MacOS/noctave');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'songsheet-test-')), songs = path.join(home, 'Songs');
const server = spawn(tool, ['mcp'], { env: { ...process.env, SONGSHEET_HOME: home, SONGSHEET_SILENT: '1' }, stdio: ['pipe', 'pipe', 'inherit'] });
let left = '', id = 0;
const waiting = new Map();
server.stdout.on('data', (d) => {
  left += d;
  const lines = left.split('\n');
  left = lines.pop();
  for (const line of lines) { const m = JSON.parse(line); assert.strictEqual(m.jsonrpc, '2.0'); waiting.get(m.id)?.(m); waiting.delete(m.id); }
});
const send = (m) => server.stdin.write(JSON.stringify(m) + '\n');
const ask = (method, params) => new Promise((done) => { waiting.set(++id, done); send({ jsonrpc: '2.0', id, method, params }); });
const call = async (name, args = {}) => { const r = (await ask('tools/call', { name, arguments: args })).result; return { text: r.content[0].text, bad: !!r.isError }; };
const good = async (name, args) => { const r = await call(name, args); assert(!r.bad, name + ': ' + r.text); return r.text; };
const bad = async (re, name, args) => { const r = await call(name, args); assert(r.bad, name + ' should fail: ' + r.text); assert.match(r.text, re); };

(async () => {
  const hello = (await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).result;
  assert.strictEqual(hello.protocolVersion, '2025-06-18');
  assert(hello.instructions.includes('noctave_guide'));
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.deepStrictEqual((await ask('ping')).result, {});
  assert.strictEqual((await ask('no/such')).error.code, -32601);
  const tools = (await ask('tools/list')).result.tools;
  assert.strictEqual(tools.length, 14);
  for (const t of tools) assert(t.description && t.inputSchema.type === 'object', t.name);

  const guide = fs.readFileSync(path.join(__dirname, '../../docs/NOCTAVE.md'), 'utf8');
  assert((await good('noctave_guide')).startsWith(guide.trim()));
  assert.strictEqual((await ask('resources/read', { uri: 'noctave://guide' })).result.contents[0].text.trim(), guide.trim());
  assert.match(await good('list_sounds'), /supersaw/);
  for (const word of ['teental', 'bayati', 'pythagorean', 'trill', 'fff', 'darbuka: dum', 'morph']) assert((await good('list_sounds')).includes(word), word);
  assert.match(await good('list_songs'), /First Steps/);
  assert.match(await good('read_song', { starter: 'first steps' }), /tempo 92/);

  assert.match(await good('check_song', { text: 'piano: C4 H9' }), /line 1, column 11/);
  assert.match(await good('create_song', { name: 'Test Tune', text: 'tempo 120\nplay: a, b\n[a]\npiano: C4 E4 G4 .\n[b]\nbass: C2 - - . | G2\nkick: x x x x' }), /No problems/);
  await bad(/already/, 'create_song', { name: 'Test Tune', text: 'C4' });
  await good('edit_song', { path: 'Test Tune.song', edits: [{ old: 'tempo 120', new: 'tempo 130' }] });
  assert.match(fs.readFileSync(path.join(songs, 'Test Tune.song'), 'utf8'), /^tempo 130\n/);
  await bad(/3 times|times/, 'edit_song', { path: 'Test Tune', edits: [{ old: 'x', new: 'o' }] });
  await bad(/missing/, 'edit_song', {});

  // only the songs folder
  const outside = path.join(home, 'secret.song');
  fs.writeFileSync(outside, 'C4');
  for (const p of [outside, '../secret.song', '/etc/hosts', '~/x.song']) await bad(/outside the songs folder/, 'read_song', { path: p });
  await bad(/outside the songs folder/, 'edit_song', { path: outside, text: 'D4' });
  let link = true;
  try { fs.symlinkSync(outside, path.join(songs, 'link.song')); } catch (e) { if (process.platform !== 'win32') throw e; link = false; console.log('skipped: this PC does not allow making links'); }
  if (link) await bad(/outside the songs folder/, 'read_song', { path: 'link.song' });
  assert.match(await good('create_song', { name: '../../Sly', text: 'C4' }), /Songs[\\/]/);
  assert(!fs.existsSync(path.join(home, '../Sly.song')));
  assert.match(await good('check_song', { text: 'sample s: /etc/hosts\ns: x' }), /outside the songs folder/);

  const m = JSON.parse((await good('measure_song', { path: 'Test Tune' })).split('\n')[0]);
  assert(m.loudness_lufs > -40 && m.loudness_lufs < 0 && m.parts.length === 2 && m.tracks.length === 3, JSON.stringify(m));
  assert(m.parts[1].seconds > m.parts[0].seconds);
  const file = (await good('render_song', { path: 'Test Tune', format: 'wav' })).replace('Saved ', '').trim();
  assert(fs.statSync(file).size > 1e5 && file.includes('Renders'));
  assert.match(await good('render_song', { path: 'Test Tune', format: 'wav' }), /Saved/); // a second one gets another name
  await bad(/no part called/i, 'render_song', { path: 'Test Tune', part: 'zzz' });
  const loop = (await good('render_song', { path: 'Test Tune', format: 'loop', part: 'b' })).replace('Saved ', '').trim();
  assert(/Test Tune - b loop\.wav$/.test(loop) && fs.readFileSync(loop).includes('smpl'), loop);
  assert.match(await good('render_song', { path: 'Test Tune', format: 'loop' }), /Test Tune loop\.wav/);
  await bad(/m4a, wav, loop, tracks, mid or musicxml/, 'render_song', { path: 'Test Tune', format: 'mp3' });
  const mid = (await good('render_song', { path: 'Test Tune', format: 'mid' })).replace('Saved ', '').trim();
  assert.strictEqual(fs.readFileSync(mid).toString('latin1', 0, 4), 'MThd');
  assert.match(fs.readFileSync((await good('render_song', { path: 'Test Tune', format: 'musicxml' })).replace('Saved ', '').trim(), 'utf8'), /<score-partwise/);
  await bad(/leave part out/, 'render_song', { path: 'Test Tune', format: 'mid', part: 'a' });
  assert.match(await good('import_midi', { path: 'Renders/Test Tune.mid', name: 'Back Again' }), /Created .*Back Again\.song\nNo problems/);
  assert.match(await good('read_song', { path: 'Back Again' }), /play: a, b|\[a\]\npiano: C4 E4 G4 \./);
  await bad(/outside the songs folder/, 'import_midi', { path: '/etc/hosts' });
  await bad(/not a MIDI file/, 'import_midi', { path: 'Test Tune.song' });
  assert.match(await good('playing_now'), /not running/);
  assert.match(await good('stop_playing'), /not running/);

  server.stdin.write('this is not json\n');
  assert.deepStrictEqual((await ask('ping')).result, {});
  server.stdin.end();
  const code = await new Promise((r) => server.on('exit', r));
  assert.strictEqual(code, 0);
  console.log('mcp ok');
})().catch((e) => { console.error(e); process.exitCode = 1; server.kill(); }).finally(() => fs.rmSync(home, { recursive: true, force: true }));
