// node Tests/js/guide.js : every example in the guide reads without problems, and its tables name everything the reader knows
const fs = require('fs'), path = require('path'), assert = require('assert');
const at = (f) => path.join(__dirname, '../..', f);
const Score = new Function(fs.readFileSync(at('Engine/reader.js'), 'utf8') + '\nreturn Score;')();
const S = Score(), guide = fs.readFileSync(at('docs/NOCTAVE.md'), 'utf8');

assert(guide.startsWith('# Noctave ' + S.VERSION + '\n'), 'the version is the same');
const examples = guide.split('```').filter((_, n) => n % 2);
assert(examples.length > 10);
for (const text of examples) {
  const song = S.read(text);
  assert.deepStrictEqual(song.problems.map((p) => p.text), [], text);
  assert(song.events > 0, text);
}
// steps that stand in the tables
for (const step of ['C4', 'Am', '.', '[C4 E4]', '[C4 E4]*2', 'C4+E4+G4', 'C4*4', 'C4!', "C4'", 'C4>G4', 'C4~', 'C4?', 'C4?30', 'C4*8<', 'C4*8\\'])
  assert.strictEqual(S.read('lead: ' + step).problems.length, 0, step);
for (const step of ['kick(3,8)', 'kick(3,8,2)', 'snare^5', 'snare^-5', 'snare!^2?60*8<', 'kick+crash'])
  assert.strictEqual(S.read('drums: ' + step).problems.length, 0, step);

const words = new Set([...guide.matchAll(/`([^`\n]+)`/g)].flatMap((m) => [m[1], ...m[1].split(' ')]));
for (const [what, list] of Object.entries({ sound: S.SOUNDS, drum: S.DRUMS, kit: S.KITS, word: S.WORDS, knob: S.KNOBS, master: S.MASTER, make: S.MAKE, wave: S.WAVES, chord: S.CHORDS }))
  for (const name of Object.keys(list)) if (name && name !== 'drums') assert(words.has(name), what + ' ' + name + ' is not in the guide');

// the numbers in the tables are the reader's
const row = (name, list) => list.split('\n').find((l) => l.startsWith('| `' + name + '` |'));
const effects = guide.split('## Effects')[1].split('## Master')[0], master = guide.split('## Master')[1].split('## Riffs')[0];
for (const [spec, table] of [[S.KNOBS, effects], [S.MASTER, master]])
  for (const [name, s] of Object.entries(spec)) {
    const line = row(name, table);
    if (!line) { assert(table === master, name); continue; }
    assert(line.includes(s[0] === 'rate' ? 'a length' : s[0] + ' to ' + s[1]), line);
  }
assert.strictEqual(S.MOST_BARS, 1000); assert.strictEqual(S.MOST_EVENTS, 20000); assert.strictEqual(S.MOST_STEPS, 128);
console.log('guide ok, ' + examples.length + ' examples');
