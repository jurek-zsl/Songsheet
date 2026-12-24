// node Tests/js/guide.js : every example in the guide reads without problems, and its tables name everything the reader knows
const fs = require('fs'), path = require('path'), assert = require('assert');
const at = (f) => path.join(__dirname, '../..', f);
const Score = new Function(require('./load.js')('reader') + '\nreturn Score;')();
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

for (const step of ['Ed4', 'Ft4', 'Edb4', 'Ft#4', 'Ebb4', 'F##4', 'E4(-14)', 'C4+E4(-14)+G4(+2)', 'C-1', 'G9'.toLowerCase(), 'c7'])
  assert.strictEqual(S.read('lead: ' + step).problems.length, 0, step);
for (const m of guide.matchAll(/^\| `((?:tuning|pitch|key) [^`]+)` \|/gm)) assert.deepStrictEqual(S.read(m[1] + '\npiano: C4').problems, [], m[1]);

const words = new Set([...guide.matchAll(/`([^`\n]+)`/g)].flatMap((m) => [m[1], ...m[1].split(' '), ...m[1].split(/[^a-z]+/)]));
for (const [what, list] of Object.entries({ sound: S.SOUNDS, drum: S.DRUMS, kit: S.KITS, word: S.WORDS, knob: S.KNOBS, master: S.MASTER, make: S.MAKE, wave: S.WAVES, chord: S.CHORDS, scale: S.SCALES, tuning: S.TUNINGS, how: S.HOW, force: S.FORCE }))
  for (const name of Object.keys(list)) if (name && name !== 'drums') assert(words.has(name), what + ' ' + name + ' is not in the guide');

// the numbers in the tables are the reader's
const row = (name, list) => list.split('\n').find((l) => l.startsWith('| `' + name + '` |'));
const effects = guide.split('## Effects')[1].split('## Master')[0] + guide.split('## Ways to play a note')[1].split('### Over many bars')[0], master = guide.split('## Master')[1].split('## Riffs')[0];
for (const [spec, table] of [[S.KNOBS, effects], [S.MASTER, master]])
  for (const [name, s] of Object.entries(spec)) {
    const line = row(name, table);
    if (!line) { assert(table === master, name); continue; }
    assert(line.includes(s[0] === 'rate' ? 'a length' : s[0] + ' to ' + s[1]), line);
  }
assert(guide.includes(`A song can have ${S.MOST_BARS} bars and ${S.MOST_EVENTS} notes and hits, and a bar can have ${S.MOST_STEPS} steps.`));
console.log('guide ok, ' + examples.length + ' examples');
