// Noctave: the reader. This file decides what the language means; docs/NOCTAVE.md explains it.
//
//   tempo 92
//   kick: x...x...x...x...
//   lead reverb 40 cut 400>6000: C4 E4 [G4 A4] - | Am
//   master: loud 60
//
// Score().read(text) gives the song, what is wrong with it (with places in the text), and marks for colouring.

function Score() {
  var VERSION = '2.0'; // of the language
  var tables = Tables(),
    SCALES = tables.SCALES,
    TUNINGS = tables.TUNINGS,
    CYCLES = tables.CYCLES,
    HANDS = tables.HANDS;
  var SOUNDS = {
    piano: 'Warm piano',
    epiano: 'Electric piano',
    organ: 'Little church organ',
    clav: 'Funky clavinet',
    bass: 'Round bass',
    sub: 'Deep, clean bass',
    boom: 'Long 808 bass that can slide',
    reese: 'Dark bass that moves',
    growl: 'Angry bass',
    acid: 'Squelchy bass',
    lead: 'Bright synth',
    supersaw: 'Huge, wide synth',
    stab: 'Short rave chord',
    hoover: 'Old rave synth',
    chip: 'Old game console',
    pad: 'Slow, wide chords',
    glass: 'Cold, shiny pad',
    strings: 'String section',
    synthstrings: 'Glossy string machine',
    choir: 'Voices singing ah',
    brass: 'Synth brass',
    flute: 'Breathy flute',
    bell: 'Glass bell',
    mallet: 'Wooden mallets',
    pluck: 'Plucked string',
    guitar: 'Electric guitar',
    // from here on they came with 2.0
    violin: 'One violin',
    viola: 'One viola',
    cello: 'One cello',
    contrabass: 'Double bass with a bow',
    violins: 'A group of violins',
    cellos: 'A group of cellos',
    pizzicato: 'Plucked violins',
    harp: 'Concert harp',
    piccolo: 'Small, high flute',
    clarinet: 'Clarinet',
    oboe: 'Oboe',
    bassoon: 'Bassoon',
    sax: 'Tenor saxophone',
    recorder: 'Wooden recorder',
    trumpet: 'Trumpet',
    trombone: 'Trombone',
    horn: 'French horn',
    horns: 'Four horns',
    tuba: 'Tuba',
    timpani: 'Kettledrums, with notes',
    harpsichord: 'Harpsichord',
    celesta: 'Celesta',
    accordion: 'Accordion',
    harmonica: 'Mouth organ',
    acoustic: 'Steel-string guitar',
    nylon: 'Classical guitar',
    twelve: 'Twelve-string guitar',
    metal: 'Distorted guitar and its amplifier',
    upright: 'Plucked double bass',
    slap: 'Slapped bass guitar',
    banjo: 'Banjo',
    mandolin: 'Mandolin',
    marimba: 'Marimba',
    vibraphone: 'Vibraphone',
    xylophone: 'Xylophone',
    glockenspiel: 'Small, bright bells',
    tubular: 'Tubular bells',
    kalimba: 'Thumb piano',
    steelpan: 'Steel pan',
    balafon: 'West African gourd xylophone',
    oud: 'Arabic lute',
    ney: 'Reed flute from the Middle East',
    duduk: 'Armenian oboe, soft and warm',
    sitar: 'Sitar',
    koto: 'Japanese zither',
    shamisen: 'Japanese lute',
    shakuhachi: 'Japanese bamboo flute',
    erhu: 'Chinese fiddle',
    kora: 'West African harp',
    bagpipe: 'Bagpipe chanter',
    saron: 'Bright gamelan bars',
    bonang: 'Small gamelan kettles',
    gender: 'Soft gamelan bars',
    gong: 'Large gong, with a note',
    singer: 'A voice that sings vowels, from the words under it',
    tabla: 'Two hand drums from India',
    darbuka: 'Goblet drum',
    riqq: 'Tambourine from the Middle East',
    daf: 'Large frame drum',
    djembe: 'West African hand drum',
    dundun: 'West African bass drum',
    taiko: 'Large Japanese drum',
    cajon: 'Box drum',
    bongos: 'A pair of bongos',
    chop: 'A drum loop cut in 16 pieces: 1 to 16',
    drums: 'Drum words: kick snare hat open clap tom rim shaker crash ride bell snap tamb',
  };
  var DRUMS = {
    kick: 1,
    snare: 1,
    hat: 1,
    open: 1,
    clap: 1,
    tom: 1,
    rim: 1,
    shaker: 1,
    crash: 1,
    ride: 1,
    cowbell: 1,
    conga: 1,
    snap: 1,
    tamb: 1,
    clave: 1,
    woodblock: 1,
    agogo: 1,
    triangle: 1,
    timbale: 1,
    bongo: 1,
    surdo: 1,
    maracas: 1,
    cabasa: 1,
    guiro: 1,
    cuica: 1,
    splash: 1,
    china: 1,
    // these last as long as the step does
    riser: 2,
    faller: 2,
    impact: 2,
    zap: 2,
    vinyl: 2,
    rain: 2,
  };
  // what came with 2.0 gives way to a song that uses the name for something of its own
  var FRESH = {},
    GROUPS = [
      ['Bass', 'bass sub boom reese growl acid upright slap'],
      ['Keys', 'piano epiano organ clav harpsichord celesta accordion harmonica bell mallet'],
      ['Synths', 'lead supersaw stab hoover chip pad glass synthstrings'],
      ['Guitars', 'guitar acoustic nylon twelve metal banjo mandolin pluck'],
      ['Strings', 'strings violins cellos violin viola cello contrabass pizzicato harp'],
      ['Winds and Voices', 'flute piccolo recorder clarinet oboe bassoon sax trumpet trombone horn horns tuba brass choir singer'],
      ['Bars and Bells', 'marimba vibraphone xylophone glockenspiel tubular timpani kalimba steelpan'],
      ['From Around the World', 'oud ney duduk sitar koto shamisen shakuhachi erhu kora balafon bagpipe saron bonang gender gong'],
      ['Hand Drums', 'tabla darbuka riqq daf djembe dundun taiko cajon bongos'],
    ].map(function (g) {
      return [g[0], g[1].split(' ')];
    });
  (
    'violin viola cello contrabass violins cellos pizzicato harp piccolo clarinet oboe bassoon sax recorder trumpet trombone horn horns tuba timpani ' +
    'harpsichord celesta accordion harmonica acoustic nylon twelve metal upright slap banjo mandolin marimba vibraphone xylophone glockenspiel ' +
    'tubular kalimba steelpan balafon singer oud ney duduk sitar koto shamisen shakuhachi erhu kora bagpipe saron bonang gender gong ' +
    'tabla darbuka riqq daf djembe dundun taiko cajon bongos clave woodblock agogo triangle timbale bongo surdo maracas cabasa guiro cuica splash china'
  )
    .split(' ')
    .forEach(function (n) {
      FRESH[n] = 1;
    });
  function old(name) {
    // a name that 1.0 had
    return (has(SOUNDS, name) || has(DRUMS, name)) && !has(FRESH, name);
  }
  var KITS = {
    808: 'Long, round and electronic',
    909: 'House and techno',
    break: 'An old funk record',
    trap: 'Sharp and modern',
    dusty: 'Soft and worn',
    hard: 'Distorted',
  };
  var BANK = /\.(sf2|sf3|sfz)(\s|$)/i;
  function meant(name) {
    // the names that look most like a wrong one, or some to start with
    var all = Object.keys(SOUNDS).concat(Object.keys(DRUMS)),
      best = all
        .map(function (n) {
          return [apartness(n, name), n];
        })
        .filter(function (x) {
          return x[0] <= Math.max(1, Math.min(name.length, x[1].length) / 3);
        })
        .sort(function (a, b) {
          return a[0] - b[0];
        })
        .slice(0, 3)
        .map(function (x) {
          return x[1];
        });
    if (best.length) return 'Did you mean ' + best.join(' or ') + '?';
    return 'Try piano, strings, bass, lead, acoustic or drums; the Sounds panel and the guide list all of them.';
  }
  function apartness(a, b) {
    // how many letters have to change
    var row = [],
      i,
      j,
      last,
      keep;
    if (Math.abs(a.length - b.length) > 3) return 99;
    for (j = 0; j <= b.length; j++) row[j] = j;
    for (i = 1; i <= a.length; i++) {
      last = row[0];
      row[0] = i;
      for (j = 1; j <= b.length; j++) {
        keep = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
        last = keep;
      }
    }
    return row[b.length];
  }
  var WORDS = {
    quiet: 'Half as loud',
    soft: 'Half as loud',
    loud: 'Louder',
    left: 'To the left',
    right: 'To the right',
    high: 'An octave up',
    low: 'An octave down',
    echo: 'Repeats that fade away',
    arp: 'Plays a chord one note at a time',
    fast: 'Makes arp twice as fast',
    short: 'Cuts every note short',
    solo: 'Only this track is heard',
    mute: 'This track is not heard',
    once: 'Plays its bars one time in the part, and is silent after them',
    legato: 'Every note flows into the next',
    staccato: 'Every note is half as long',
    strum: 'Plays a chord like a hand over strings',
    tremolo: 'Plays every note again and again, fast',
    palm: 'A hand rests on the strings',
  };
  // what can be turned on a track: lowest, highest, what it is without the word, and whether it can move (200>4000)
  var KNOBS = {
    volume: [0, 200, 100, 1, 'How loud, 100 is usual'],
    pan: [-100, 100, 0, 1, 'From -100, left, to 100, right'],
    width: [0, 200, 100, 1, 'How wide, 0 is the middle only'],
    reverb: [0, 100, 0, 1, 'A room around the sound'],
    delay: [0, 100, 0, 1, 'Echoes from left to right'],
    drive: [0, 100, 0, 1, 'Warm at 20, broken at 90'],
    crush: [0, 100, 0, 1, 'Like an old game or sampler'],
    cut: [20, 20000, 20000, 1, 'Takes away the bright part above this many hertz'],
    res: [0, 100, 10, 1, 'Makes cut whistle'],
    lowcut: [10, 10000, 10, 1, 'Takes away the deep part below this many hertz'],
    chorus: [0, 100, 0, 1, 'Thick and watery'],
    duck: [0, 100, 0, 1, 'Makes room for every kick, or for another line: duck 60 by snare'],
    deep: [-24, 24, 0, 1, 'The low part of the sound, in decibels'],
    mid: [-24, 24, 0, 1, 'The middle of the sound, in decibels'],
    bright: [-24, 24, 0, 1, 'The high part of the sound, in decibels'],
    squeeze: [0, 100, 0, 1, 'Loud and quiet places closer together'],
    phaser: [0, 100, 0, 1, 'Slowly turning, like wind'],
    flanger: [0, 100, 0, 1, 'Slowly sweeping, like a jet'],
    wobble: ['rate', 'Opens and closes cut in time: 1/8'],
    gate: ['rate', 'Chops the sound in time: 1/16'],
    attack: [0, 5000, -1, 0, 'How slowly a note starts, in thousandths of a second'],
    release: [0, 8000, -1, 0, 'How slowly it ends'],
    transpose: [-48, 48, 0, 0, 'Moves every note by half steps'],
    human: [0, 100, 0, 0, 'Small mistakes in time and loudness'],
    slices: [2, 64, 16, 0, 'How many pieces a sample is cut in'],
    dynamics: [0, 200, 100, 1, 'How hard the notes are played, from 0 to 200'],
    vibrato: [0, 100, 0, 0, 'How much every note trembles'],
    late: [-200, 200, 0, 0, 'Plays later, or earlier below 0, in thousandths of a second'],
    steps: ['rate', 'How long each step is; the line then runs on its own, across the bars'],
  };
  var MASTER = {
    loud: [0, 100, 0, 1, 'Pushes everything to the front'],
    volume: [0, 200, 100, 1, 'How loud the whole song is'],
    drive: [0, 100, 0, 1, 'Heats up the whole song'],
    crush: [0, 100, 0, 1, 'Old sampler, for everything'],
    cut: [20, 20000, 20000, 1, 'Closes the whole song'],
    res: [0, 100, 10, 1, 'Makes cut whistle'],
    lowcut: [10, 10000, 10, 1, 'Thins the whole song'],
    width: [0, 200, 100, 1, 'How wide'],
    tape: [0, 100, 0, 1, 'Wavers like a cassette'],
    deep: [-24, 24, 0, 1, 'The low part of the song, in decibels'],
    mid: [-24, 24, 0, 1, 'The middle of the song, in decibels'],
    bright: [-24, 24, 0, 1, 'The high part of the song, in decibels'],
    squeeze: [0, 100, 0, 1, 'Loud and quiet places closer together'],
    phaser: [0, 100, 0, 1, 'Slowly turning, like wind'],
    flanger: [0, 100, 0, 1, 'Slowly sweeping, like a jet'],
    space: [0, 100, 40, 0, 'How big the reverb room is'],
    repeats: [0, 95, 45, 0, 'How many echoes delay makes'],
    time: ['rate', 'How far apart the echoes are: 3/16'],
  };
  // what a sound of your own is made of
  var MAKE = {
    detune: [0, 200],
    spread: [0, 100],
    sub: [0, 100],
    noise: [0, 100],
    cut: [20, 20000],
    res: [0, 100],
    decay: [5, 10000],
    attack: [0, 5000],
    release: [0, 8000],
    fall: [0, 20000],
    drive: [0, 100],
    fm: [0, 100],
    ratio: [0.25, 16],
    vibrato: [0, 100],
    octave: [-3, 3],
    bend: [-48, 48],
    fade: [5, 20000],
    sustain: [0, 100],
    'fm-fall': [5, 20000],
    sway: [0.05, 40],
    'sway-cut': [0, 100],
    'sway-loud': [0, 100],
    'sway-pitch': [0, 1200],
    partials: ['list'],
    morph: [10, 60000],
  };
  // what a sound of your own could not have in 1.0. A sound of the song with such a name goes first.
  var MADE_LATER = { fade: 1, sustain: 1, 'fm-fall': 1, sway: 1, 'sway-cut': 1, 'sway-loud': 1, 'sway-pitch': 1, partials: 1, morph: 1 };
  var FILTERS = { lowpass: 1, highpass: 1, bandpass: 1, notch: 1 };
  // what a bus can do: everything that works on the finished sound
  var BUS = {};
  'volume pan width reverb delay drive crush cut res lowcut deep mid bright squeeze chorus phaser flanger duck wobble gate'.split(' ').forEach(function (k) {
    BUS[k] = KNOBS[k];
  });
  var WAVES = { saw: 1, square: 1, pulse: 1, tri: 1, sine: 1 };
  var CHORDS = {
    '': [0, 4, 7],
    m: [0, 3, 7],
    m6: [0, 3, 7, 9],
    7: [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10],
    m7b5: [0, 3, 6, 10],
    dim7: [0, 3, 6, 9],
    sus2: [0, 2, 7],
    sus4: [0, 5, 7],
    '7sus4': [0, 5, 7, 10],
    dim: [0, 3, 6],
    aug: [0, 4, 8],
    add9: [0, 2, 4, 7],
    madd9: [0, 2, 3, 7],
    9: [0, 2, 4, 7, 10],
    m9: [0, 2, 3, 7, 10],
    maj9: [0, 2, 4, 7, 11],
    m11: [0, 2, 3, 5, 7, 10],
    13: [0, 2, 4, 7, 9, 10],
  };
  var CHORD = new RegExp(
    '^([A-G])([#b]?)(' +
      Object.keys(CHORDS)
        .filter(Boolean)
        .sort(function (a, b) {
          return b.length - a.length;
        })
        .join('|') +
      ')?(?:/([A-G][#b]?))?$'
  );
  var DEEP = { bass: 1, sub: 1, boom: 1, reese: 1, growl: 1, acid: 1 };
  var LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var MOST_EVENTS = 100000,
    MOST_BARS = 4000,
    MOST_STEPS = 128;

  // ---- notes and their tuning. A note is a half step (n), its place in the chain of fifths (p) and a quarter tone up or
  // down (q), so that any tuning can place it. Notes of a scale know their exact place (x) already.
  var NOTE = /^([A-Ga-g])(##|bb|t#|db|[#bdt])?(-1|\d)$/,
    FIFTHS = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 },
    SIGNS = { '#': [1, 0], b: [-1, 0], '##': [2, 0], bb: [-2, 0], d: [0, -1], t: [0, 1], db: [-1, -1], 't#': [1, 1] },
    AWAY = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5], // how many fifths away each half step is
    FORCE = { ppp: 0.17, pp: 0.28, p: 0.45, mp: 0.7, mf: 1, f: 1.25, ff: 1.5, fff: 1.8, sfz: 1.7 },
    EQUAL = { tune: TUNINGS.equal, key: null, pitch: 440 };

  function mod(a, b) {
    return ((a % b) + b) % b;
  }
  function named(letter, sign, octave) {
    var s = SIGNS[sign] || [0, 0];
    letter = letter.toUpperCase();
    return { n: 12 * (octave + 1) + LETTER[letter] + s[0], p: FIFTHS[letter] + 7 * s[0], q: s[1] };
  }
  function moved(o, steps) {
    if (o.x !== undefined) return { x: o.x + steps, fixed: o.fixed };
    var whole = Math.round(steps),
      m = { n: o.n + whole, p: o.p + AWAY[mod(whole, 12)], q: o.q };
    return steps === whole ? m : { n: m.n, p: m.p, q: m.q, more: steps - whole };
  }
  function raw(o, tune) {
    // where a tuning puts a note, as a half step with a fraction
    if (tune.fifth) {
      var p = o.p + o.q * 3.5,
        octaves = (7 * p - (o.n + o.q / 2 - 60)) / 12;
      if (tune.edo) return 60 + (Math.round(p * Math.round((tune.fifth * tune.edo) / 1200) - octaves * tune.edo) * 12) / tune.edo;
      return 60 + (p * tune.fifth - octaves * 1200) / 100;
    }
    if (tune.list.length !== 12) return o.n + o.q / 2;
    var k = mod(o.n - tune.tonic, 12);
    return o.n - k + tune.list[k] / 100 + o.q / 2;
  }
  function tuned(o, ctx) {
    var up = ctx.pitch === 440 ? 0 : 12 * Math.log2(ctx.pitch / 440);
    if (o.x !== undefined) return o.x + (o.fixed ? 0 : up);
    var more = (o.more || 0) + (o.cents || 0) / 100 + up;
    if (ctx.tune === TUNINGS.equal) return o.q ? o.n + o.q / 2 + more : more ? o.n + more : o.n;
    // the A of the fourth octave is always the pitch
    return raw(o, ctx.tune) + 69 - raw({ n: 69, p: 3, q: 0 }, ctx.tune) + more;
  }
  function degree(n, octave, ctx) {
    // the first note of a scale is 1; numbers above and below go on in the next octaves
    var key = ctx.key,
      size = key.scale.cents.length,
      up = Math.floor((n - 1) / size),
      c = key.scale.cents[mod(n - 1, size)];
    if (octave !== null) up += octave - (Math.floor(key.tonic.n / 12) - 1);
    if (key.hertz) return { x: 69 + 12 * Math.log2(key.hertz / 440) + (c + up * key.scale.octave) / 100, fixed: true };
    if (key.scale.group === 'western') return moved(key.tonic, c / 100 + 12 * up);
    if (ctx.tune.edo && ctx.tune.edo !== 12) c = (Math.round((c * ctx.tune.edo) / 1200) * 1200) / ctx.tune.edo;
    return { x: tuned(key.tonic, { tune: ctx.tune, pitch: 440 }) + (c + up * key.scale.octave) / 100 };
  }
  function near(x, way, ctx) {
    // how far it is to the next note of the scale, for trills and turns
    if (!ctx.key) return 2 * way;
    var size = ctx.key.scale.cents.length,
      best = 2 * way,
      far = 99,
      from = tuned(degree(1, null, ctx), ctx),
      o = Math.floor(((x - from) * 100) / ctx.key.scale.octave),
      i,
      d;
    for (i = (o - 1) * size; i <= (o + 2) * size; i++) {
      d = (tuned(degree(i + 1, null, ctx), ctx) - x) * way;
      if (d > 0.3 && d < far) far = d;
    }
    return far < 5 ? far * way : best;
  }
  function chord(root, steps, bass, octave, sound) {
    // without an octave it is folded into one, like every chord; with an octave it is built up from its root
    var out;
    if (octave !== null) {
      root = moved(root, 12 * (octave + 1) - (root.n - mod(root.n, 12)));
      out = steps.map(function (s) {
        return moved(root, s);
      });
      if (bass) out.unshift(moved(bass, Math.floor((out[0].n - 1 - mod(bass.n, 12)) / 12) * 12 + mod(bass.n, 12) - bass.n));
      return out;
    }
    out = steps
      .map(function (s) {
        var o = moved(root, s);
        return moved(o, 55 + mod(o.n - 55, 12) - o.n);
      })
      .sort(function (a, b) {
        return a.n - b.n;
      });
    if (bass) out.unshift(moved(bass, 43 + mod(bass.n - 43, 12) - bass.n));
    return out;
  }
  function steps_of(name) {
    return has(CHORDS, name) ? CHORDS[name] : name.length < 14 ? tables.quality(name) : null;
  }
  function tones(word, sound, ctx) {
    // any way to write notes -> a list of notes, a reason why not, or null
    var m = /^([A-Ga-g])([#b]?)([0-6])$/.exec(word),
      octave = null,
      root,
      bass = null,
      list,
      w = word;
    if (m) return [named(m[1], m[2], +m[3])];
    if (!CHORD.test(word) && (m = NOTE.exec(word))) return [named(m[1], m[2], +m[3])];
    if ((m = /^(.+)@(-?\d)$/.exec(word))) {
      w = m[1];
      octave = +m[2];
    }
    if ((m = /^(-?\d{1,3})([#b]?)$/.exec(w))) {
      if (!ctx.key) return 'Numbers are the notes of a key, so write a key first, such as  key C major';
      root = degree(+m[1], octave, ctx);
      if (m[2]) root = moved(root, m[2] === '#' ? 1 : -1);
      return [root];
    }
    m = /^(.*)\/([A-G])([#bdt]?)$/.exec(w);
    if (m) {
      w = m[1];
      bass = named(m[2], m[3], 4);
    }
    if ((m = /^([A-G])([dt])(.*)$/.exec(w)) && (list = steps_of(m[3]))) root = named(m[1], m[2], 4);
    else if ((m = /^([A-G])([#b]?)(.*)$/.exec(w)) && (list = steps_of(m[3]))) root = named(m[1], m[2], 4);
    else if ((m = /^([#b]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)([^\/]*)(?:\/([#b]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i))?$/.exec(w))) {
      var small = m[2] === m[2].toLowerCase(),
        kind = m[3];
      if (kind === 'o' || kind === 'o7') kind = kind.replace('o', 'dim');
      else if (small && !/^(ø|hdim|dim|°)/.test(kind)) kind = /^(maj|M)/.test(kind) ? 'm' + kind.replace('M', 'maj') : 'm' + kind;
      list = steps_of(kind);
      if (!list) return null;
      if (!ctx.key || ctx.key.hertz) return 'Write a key first, such as  key C major';
      root = numeral(m[1], m[2], ctx.key.tonic, ctx.key.scale.cents);
      if (m[5]) root = numeral(m[1], m[2], numeral(m[4], m[5], ctx.key.tonic, ctx.key.scale.cents), SCALES.major.cents);
      if (!root) return 'Roman numbers need a key with seven notes, such as  key C major';
    } else return null;
    if (has(DEEP, sound) && octave === null) {
      root = bass || root;
      return [moved(root, 36 + mod(root.n, 12) - root.n)];
    }
    return chord(root, list, bass, octave, sound);
  }
  function numeral(sign, name, tonic, cents) {
    if (cents.length !== 7) return null;
    var c = Math.round(cents[tables.ROMAN[name.toUpperCase()]] / 100) + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
    return moved(tonic, c);
  }

  function has(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }
  function step(letter, sign) {
    return LETTER[letter.toUpperCase()] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
  }

  function pitches(word, sound) {
    // 'C4', 'F#3', 'Bb', 'Am7', 'C/G' -> notes as numbers, or null
    var m = /^([A-Ga-g])([#b]?)([0-6])$/.exec(word);
    if (m) return [12 * (+m[3] + 1) + step(m[1], m[2])];
    m = CHORD.exec(word);
    if (!m) return null;
    var root = step(m[1], m[2]),
      list = CHORDS[m[3] || ''];
    if (has(DEEP, sound)) {
      if (m[4]) root = step(m[4][0], m[4][1]);
      return [36 + ((root + 12) % 12)];
    }
    // folded into one octave, so chords move smoothly
    list = list
      .map(function (n) {
        return 55 + ((((root + n - 55) % 12) + 12) % 12);
      })
      .sort(function (a, b) {
        return a - b;
      });
    if (m[4]) list.unshift(43 + ((((step(m[4][0], m[4][1]) - 43) % 12) + 12) % 12));
    return list;
  }

  function rate(w) {
    // '1/8' -> an eighth of a whole note
    var m = /^(\d{1,2})\/(\d{1,2})$/.exec(w);
    if (m && +m[1] && +m[2]) return +m[1] / +m[2];
    return null;
  }
  function value(w, spec) {
    // '40', '-20', '200>4000' or '1/8>1/32' -> [from, to], or null. '20>80>40' and '20>80@4>40@8' also have points on the way
    var parts = w === undefined ? [] : w.split('>'),
      places = [],
      placed = false;
    if (!parts.length || parts.length > 32) return null;
    if (spec[0] === 'list') {
      // how loud each partial is: 100,50,30 and other such lists after >
      var frames = parts.map(function (p) {
        return /^\d{1,3}(\.\d+)?(,\d{1,3}(\.\d+)?){0,31}$/.test(p) ? p.split(',').map(Number) : null;
      });
      return parts.length <= 8 &&
        frames.every(function (f) {
          return f && f.some(Boolean) && Math.max.apply(null, f) <= 100;
        })
        ? { frames: frames }
        : null;
    }
    if (parts.length >= 2 && spec[0] !== 'rate' && spec.length > 3 && !spec[3]) return null;
    parts = parts.map(function (p, i) {
      var m = /^(.+)@(\d{1,4}(?:\.\d+)?)$/.exec(p);
      places.push(m ? +m[2] : i ? null : 0);
      if (m) {
        placed = true;
        p = m[1];
      }
      if (spec[0] === 'rate') return rate(p);
      if (!/^-?\d+(\.\d+)?$/.test(p)) return null;
      return +p >= spec[0] && +p <= spec[1] ? +p : null;
    });
    if (parts.indexOf(null) >= 0) return null;
    var out = [parts[0], parts[parts.length - 1]];
    if (parts.length > 2 || placed) {
      out.text = w;
      out.path = path(parts, places, placed);
      if (!out.path) return null;
    }
    return out;
  }
  function path(values, places, inBars) {
    // points on the way: [[place, value], ...], in bars, or in parts of the whole when nothing says where
    var i,
      j,
      last = values.length - 1;
    if (!inBars) places[last] = 1;
    else if (places[last] === null) {
      // the last one without a place is the end of the part, however long that is
      if (last > 1 && places[last - 1] === null) return null;
      places[last] = Infinity;
    }
    for (i = 1; i <= last; i++) {
      if (places[i] !== null) {
        if (places[i] < places[i - 1]) return null;
        continue;
      }
      for (j = i; places[j] === null; j++);
      places[i] = places[i - 1] + (places[j] - places[i - 1]) / (j - i + 1);
    }
    var out = values.map(function (v, n) {
      return [places[n], v];
    });
    out.bars = inBars;
    return out;
  }
  function along(v, x, bars, even) {
    // the value at a place in the part (0 to 1), which is so many bars long. even: even in pitch, for hertz
    var a = v[0],
      b = v[1],
      i;
    if (v.path) {
      if (v.path.bars) x *= bars;
      if (x <= v.path[0][0]) return v.path[0][1];
      for (i = 1; i < v.path.length && v.path[i][0] < x; i++);
      if (i === v.path.length) return v.path[i - 1][1];
      a = v.path[i - 1][1];
      b = v.path[i][1];
      x = (x - v.path[i - 1][0]) / Math.max(1e-9, Math.min(v.path[i][0], Math.max(bars, v.path[i - 1][0])) - v.path[i - 1][0]);
      x = Math.min(1, x);
    }
    return even ? a * Math.pow(b / a, x) : a + (b - a) * x;
  }
  function busAt(song, sect, name) {
    // a bus of the song, with what the part changes in it
    var o = { knobs: {}, by: '' };
    [song.buses, sect && sect.buses].forEach(function (b) {
      b = b && has(b, name) && b[name];
      if (!b) return;
      Object.keys(b.knobs).forEach(function (k) {
        o.knobs[k] = b.knobs[k];
      });
      if (b.by) o.by = b.by;
    });
    return o;
  }
  function wanted(name, spec) {
    if (spec[0] === 'list') return 'Write ' + name + ' and how loud each partial is, from 0 to 100, such as ' + name + ' 100,50,30 or ' + name + ' 100>20,80,60';
    if (spec[0] === 'rate') return 'Write ' + name + ' and a length such as 1/8 or 1/16.';
    return 'Write ' + name + ' and a number from ' + spec[0] + ' to ' + spec[1] + '.';
  }
  // The words in brackets after a step say how it is played: C4(trill), Am(strum up), E4(+14), G4(bend 2 back, pp)
  var HOW = {
    trill: 'Goes to the next note and back, fast',
    mordent: 'One quick step down and back',
    turn: 'Around the note: above, itself, below, itself',
    grace: 'Quick notes before this one: (grace D4)',
    slide: 'Comes from another note: (slide D4)',
    scoop: 'Starts a little low',
    fall: 'Drops at the end',
    bend: 'Bends by so many half steps: (bend 2), (bend 2 back)',
    shake: 'A wide, slow trembling',
    vibrato: 'Trembles: (vibrato 40)',
    tremolo: 'Again and again, fast: (tremolo) or (tremolo 1/16)',
    legato: 'Flows into the next note',
    staccato: 'Half as long',
    tenuto: 'Its whole length',
    accent: 'Louder',
    palm: 'A hand rests on the strings',
    harmonic: 'A thin sound an octave up',
    strum: 'The notes of a chord one after another: (strum), (strum up)',
    roll: 'Slower than strum',
    pause: 'Time stands still at the end of the step: (pause) or (pause 2) beats',
    open: 'A chord spread over two octaves',
    drop: 'A chord with a note moved down: (drop 2), (drop 3)',
    inversion: 'A chord that starts on another of its notes: (inversion 1)',
    up: 'A riff moved up in the scale: (up 2)',
    down: 'A riff moved down in the scale: (down 1)',
    from: 'A recording from this second on: (from 1.5)',
    to: 'A recording up to this second: (to 4)',
    stretch: 'A recording slower or faster, at the same pitch: (stretch 120) is longer',
    fit: 'A recording made as long as the step, at the same pitch',
    whole: 'A recording that plays to its end, however long the step is',
  };
  function how(text, note) {
    // note(word) gives the pitch of a word, or null. Gives what was understood, or a sentence about what was not.
    var words = text
        .replace(/,/g, ' ')
        .trim()
        .split(/\s+/),
      out = {},
      i = 0,
      w,
      m;
    function number(low, high, usual) {
      var next = words[i + 1];
      if (next === undefined || !/^-?\d+(\.\d+)?$/.test(next)) return usual;
      i++;
      return +next >= low && +next <= high ? +next : null;
    }
    if (!words[0]) return 'Write a word in the brackets, such as (trill) or (pp).';
    for (; i < words.length; i++) {
      w = words[i].toLowerCase();
      if ((m = /^([+-]\d{1,4}(?:\.\d+)?)(c|cents)?$/.exec(w))) {
        out.cents = +m[1];
        if (!m[2] && /^cents?$/.test(words[i + 1] || '')) i++;
      } else if (has(FORCE, w)) out.force = FORCE[w];
      else if ((m = /^([a-z]+)>([a-z]+)$/.exec(w)) && has(FORCE, m[1]) && has(FORCE, m[2])) out.swell = [FORCE[m[1]], FORCE[m[2]]];
      else if (w === 'swell') out.swell = [0.3, 1.2, 0.3];
      else if (/^(legato|staccato|tenuto|accent|palm|harmonic|scoop|fall|shake|mordent|turn|open|fit|whole)$/.test(w)) out[w] = 1;
      else if (w === 'strum' || w === 'roll') {
        out.strum = w === 'roll' ? 0.06 : 0.016;
        if (/^(up|down)$/.test(words[i + 1] || '')) if (words[++i] === 'up' && w === 'strum') out.strum *= -1;
        else if (words[i] === 'down' && w === 'roll') out.strum *= -1;
      } else if (w === 'trill') {
        out.trill = number(1, 12, 0);
      } else if (w === 'vibrato') out.vibrato = number(0, 100, 35);
      else if (w === 'pause' || w === 'fermata') out.pause = number(0, 64, 1);
      else if (w === 'drop') out.drop = number(2, 4, 2);
      else if (w === 'inversion') out.inversion = number(1, 6, 1);
      else if (w === 'up') out.degrees = number(0, 48, 1);
      else if (w === 'down') {
        out.degrees = number(0, 48, 1);
        if (out.degrees !== null) out.degrees = -out.degrees;
      } else if (w === 'from') out.from = number(0, 600, null);
      else if (w === 'to') out.until = number(0, 600, null);
      else if (w === 'stretch') out.stretch = number(25, 400, null);
      else if (w === 'tremolo') {
        out.tremolo = rate(words[i + 1] || '');
        if (out.tremolo) i++;
        else out.tremolo = 1 / 32;
      } else if (w === 'bend') {
        out.bend = [number(-24, 24, 2), 0];
        if (out.bend[0] === null) out.bend = null;
        else if (words[i + 1] === 'back') {
          out.bend[1] = 1;
          i++;
        }
      } else if (w === 'slide' || w === 'grace') {
        if (words[i + 1] === 'from') i++;
        out[w] = [];
        while (words[i + 1] !== undefined && (m = note(words[i + 1])) !== null && out[w].length < (w === 'slide' ? 1 : 6)) {
          out[w].push(m);
          i++;
        }
        if (!out[w].length) return 'Write a note after ' + w + ', such as (' + w + ' D4).';
      } else return '"' + words[i] + '" is not a way to play a step. Try ' + Object.keys(HOW).join(', ') + ', a loudness from ppp to fff, or cents such as +14.';
      if (has(out, w) && out[w] === null) return 'The number after ' + w + ' does not fit.';
      if (out.degrees === null || out.until === null) return 'The number after ' + w + ' does not fit.';
    }
    return out;
  }
  function euclid(hits, steps, turn) {
    // spreads hits over steps as evenly as they go
    var out = [],
      i;
    for (i = 0; i < steps; i++) out.push((((i + turn) * hits) % steps) + 0 < hits);
    return out;
  }

  function read(text, files) {
    // files: what is in the .scl files that the song names, by their name in the song
    var song = {
      tempo: 100,
      swing: 0,
      beats: 4,
      volume: 80,
      sections: [],
      order: [],
      problems: [],
      marks: [],
      bars: [],
      master: {},
      sounds: {},
      samples: {},
      sampleAt: {}, // where each sample line stands
      scales: {}, // the scales and tunings of the song itself
      files: {}, // which of them come from a file
      seed: 0,
      clocks: {},
    };
    var always = [],
      section = null,
      play = null,
      count = 0,
      at = 0,
      total = 0,
      riffs = {},
      marked = {},
      ways = 0, // how many random choices there are
      hands = [EQUAL], // key and tuning of the song, and of each part
      part = 0,
      work = 0; // every step that is read, also silent ones, so that nothing can take forever
    function bad(a, b, why) {
      if (song.problems.length < 50) song.problems.push({ start: a, end: Math.max(b, a + 1), text: why });
    }
    function mark(kind, a, b) {
      if (b <= a || marked[a] === b) return; // a step that is repeated is on the page once
      marked[a] = b;
      song.marks.push([kind, a, b]);
    }
    function list(o) {
      return Object.keys(o).join(', ');
    }

    // The words after a sound's name: "reverb 40 left cut 200>4000"
    function settings(words, from, knobs, into, others, places, takes) {
      var re = /\S+/g,
        m,
        w,
        v,
        next;
      while ((m = re.exec(words))) {
        w = m[0].toLowerCase();
        var a = from + m.index,
          b = a + w.length;
        if (takes && (next = takes(w, words, m.index + w.length, a, b))) {
          re.lastIndex = next;
          if (places) places[w] = [a, b, from + next];
        } else if (has(knobs, w)) {
          next = re.exec(words);
          v = next && value(next[0], knobs[w]);
          mark('word', a, b);
          if (!v) {
            bad(a, next ? from + next.index + next[0].length : b, wanted(w, knobs[w]));
            if (!next) return; // nothing follows, and the search would start from the front again
            if (next && (has(knobs, next[0]) || (others && others(next[0], -1, -1, true)))) re.lastIndex = next.index;
            continue;
          }
          mark('note', from + next.index, from + next.index + next[0].length);
          into[w] = v;
          if (places) places[w] = [a, from + next.index, from + next.index + next[0].length];
        } else if (others && others(w, a, b)) {
          mark('word', a, b);
          if (places) places[w] = [a, b, b];
        } else
          bad(
            a,
            b,
            '"' +
              m[0] +
              '" does not change a sound. Try ' +
              (others ? Object.keys(WORDS).slice(0, 11).join(', ') + ', or a word and a number: ' : '') +
              list(knobs) +
              '.'
          );
      }
    }

    function mine(name) {
      return has(song.sounds, name) || has(song.samples, name);
    }
    function track(name, words, body, from, spot, shift) {
      var t = {
          sound: has(DRUMS, name) && !mine(name) ? 'drums' : name,
          drum: has(DRUMS, name) && !mine(name) ? name : null,
          kit: words.kit || '',
          words: words,
          knobs: words.knobs || {},
          bars: [],
          id: count++,
          spot: spot,
          places: [],
        },
        bars = [],
        i,
        start = 0,
        sliced = name === 'chop' || (has(song.samples, name) && !BANK.test(song.samples[name])),
        struck = has(HANDS, name) && !mine(name),
        ctx = words.ctx || hand(),
        made = manner(words, t.knobs);
      if (made) t.how = made;
      t.key = ctx.key; // for sheet music
      if (has(song.samples, name) ? BANK.test(song.samples[name]) : has(FRESH, name) && !mine(name)) t.felt = true; // how hard a note is played changes its colour
      t.source = [name, words, body, from, spot, shift];
      for (i = 0; i <= body.length; i++)
        if (i === body.length || body[i] === '|') {
          bars.push([start, i]);
          start = i + 1;
        }
      if (bars.length > 1 && !body.slice(bars[0][0], bars[0][1]).trim()) bars.shift();
      if (bars.length > 1 && !body.slice(bars[bars.length - 1][0], bars[bars.length - 1][1]).trim()) bars.pop();
      var last = null, // the notes a dash makes longer
        voices = []; // the same for each voice of a line with &

      function pairs(text, a, b) {
        // where each bracket is closed, looked up once so that thousands of open ones cost no time
        var mates = {},
          open = { ']': [], ')': [], '}': [] },
          c,
          i;
        for (i = a; i < b; i++) {
          c = text[i];
          if (c === '[') open[']'].push(i);
          else if (c === '(') open[')'].push(i);
          else if (c === '{') open['}'].push(i);
          else if ((c === ']' || c === ')' || c === '}') && open[c].length) mates[open[c].pop()] = i;
        }
        return mates;
      }
      // cuts a piece of text into its steps
      function items(text, a, b, place) {
        var list = [],
          i = a,
          j,
          k,
          w,
          m,
          mates = pairs(text, a, b);
        function weight() {
          var m = /^:(\d+(?:\.\d+)?)(?=[\s\]]|$)/.exec(text.slice(i, b));
          if (!m) return;
          i += m[0].length;
          if (+m[1] > 0) list[list.length - 1].weight = +m[1];
        }
        while (i < b) {
          if (/\s/.test(text[i])) {
            i++;
            continue;
          }
          if (text[i] === ']') {
            if (!place) bad(from + i, from + i + 1, 'This ] has no [ before it.');
            i++;
            continue;
          }
          if (text[i] === '[') {
            if (!has(mates, i)) {
              if (!place) bad(from + i, from + i + 1, 'This [ needs a ] in the same bar.');
              i++;
              continue;
            }
            j = mates[i] + 1;
            w = /^\*(\d+)/.exec(text.slice(j, b));
            list.push({ a: i + 1, b: j - 1, group: true, times: w ? +w[1] : 1 });
            i = j + (w ? w[0].length : 0);
            weight();
            continue;
          }
          if (text[i] === '{' && (j = mates[i])) {
            // one of these, a new choice each time
            list.push({ a: i + 1, b: j, pick: true });
            i = j + 1;
            weight();
            continue;
          }
          for (j = i; j < b && !/[\s\[\]]/.test(text[j]); j++) if (text[j] === '(' && (k = mates[j])) j = k;
          w = text.slice(i, j);
          if (/^(?:[xXo](?:\*\d+[<>\/\\]*)?|[.\-]){2,}$/.test(w)) {
            // a grid: x..xo.x*3
            var cell = /[xXo](?:\*\d+[<>\/\\]*)?|[.\-]/g,
              c;
            while ((c = cell.exec(w))) list.push({ a: i + c.index, b: i + c.index + c[0].length });
          } else {
            m = /^(.+):(\d+(?:\.\d+)?)$/.exec(w);
            list.push({ a: i, b: j });
            if (m && +m[2] > 0) {
              list[list.length - 1].b = i + m[1].length;
              list[list.length - 1].weight = +m[2];
            }
          }
          i = j;
        }
        if (list.length > MOST_STEPS) {
          if (!place) bad(from + a, from + b, 'A bar can hold ' + MOST_STEPS + ' steps.');
          list.length = MOST_STEPS;
        }
        return list;
      }
      function total_of(list) {
        return list.reduce(function (n, s) {
          return n + (s.weight || 1);
        }, 0);
      }
      function call(w) {
        // a riff, perhaps moved: hook, hook^5, hook(up 2), hook*2
        var m;
        if (has(riffs, w)) return { text: riffs[w], semis: 0, degrees: 0, times: 1 };
        m = /^([A-Za-z][\w-]*)((?:\^-?\d{1,2}|\((?:up|down) \d{1,2}\)|\*\d{1,2})+)$/.exec(w);
        if (!m || !has(riffs, m[1])) return null;
        var c = { text: riffs[m[1]], semis: 0, degrees: 0, times: 1 };
        m[2].replace(/\^(-?\d+)|\((up|down) (\d+)\)|\*(\d+)/g, function (x, semis, way, far, times) {
          if (semis) c.semis = +semis;
          if (way) c.degrees = way === 'up' ? +far : -far;
          if (times) c.times = Math.max(1, Math.min(32, +times));
        });
        return c;
      }
      function further(c, more) {
        return { semis: c.semis + (more ? more.semis : 0), degrees: c.degrees + (more ? more.degrees : 0) };
      }

      // text is the line itself, or a riff; then place is where the riff's name stands. more: how far a riff is moved.
      // picks: which random choices these steps depend on
      function steps(text, a, b, t0, len, out, depth, place, more, picks) {
        if (work > MOST_EVENTS * 3) return;
        var list = items(text, a, b, place),
          even = !list.some(function (s) {
            return s.weight;
          }),
          all = even ? list.length : total_of(list),
          before = 0;
        list.forEach(function (s, n) {
          if (++work > MOST_EVENTS * 3) return;
          var t1 = t0 + (len * (even ? n : before)) / all,
            d = (len * (even ? 1 : s.weight || 1)) / all,
            k,
            w,
            m,
            c;
          if (even) d = len / list.length;
          before += s.weight || 1;
          if (s.group || s.pick) {
            if (depth > 4) {
              if (!place) bad(from + s.a, from + s.b, 'These brackets go too deep.');
              return;
            }
          }
          if (s.group) {
            var times = Math.max(1, Math.min(16, s.times));
            for (k = 0; k < times && total <= MOST_EVENTS; k++)
              steps(text, s.a, s.b, t1 + (d * k) / times, d / times, out, depth + 1, place, more, picks);
            return;
          }
          if (s.pick) {
            var options = [],
              level = 0,
              p = s.a,
              all_last = [];
            for (k = s.a; k <= s.b; k++) {
              if (k < s.b && /[\[({]/.test(text[k])) level++;
              if (k < s.b && /[\])}]/.test(text[k])) level--;
              if (k === s.b || (text[k] === ',' && level <= 0)) {
                options.push([p, k]);
                p = k + 1;
              }
            }
            ways++;
            options.slice(0, 32).forEach(function (o, i, all) {
              last = null;
              steps(text, o[0], o[1], t1, d, out, depth + 1, place, more, (picks || []).concat([[ways, i, all.length]]));
              if (last) all_last = all_last.concat(last);
            });
            last = all_last.length ? all_last : null;
            return;
          }
          w = text.slice(s.a, s.b);
          var A = place ? place[0] : from + s.a,
            B = place ? place[1] : from + s.b;
          if (depth < 4 && (c = call(w))) {
            if (!place) mark('section', A, B);
            if (c.text.indexOf('|') >= 0) return bad(A, B, '"' + w + '" is longer than a bar, so it needs a bar of its own.');
            for (k = 0; k < c.times; k++)
              steps(c.text, 0, c.text.length, c.times === 1 ? t1 : t1 + (d * k) / c.times, c.times === 1 ? d : d / c.times, out, depth + 1, [A, B], further(c, more), picks);
            return;
          }
          if ((m = /^(.+)\((\d{1,2}),\s*(\d{1,2})(?:,\s*(\d{1,2}))?\)$/.exec(w))) {
            // kick(3,8): three kicks spread over eight steps
            if (!+m[3] || +m[3] > 64 || +m[2] > +m[3])
              return bad(A, B, 'Write how many hits and how many steps, such as (3,8).');
            euclid(+m[2], +m[3], +m[4] || 0).forEach(function (hit, i) {
              if (hit) word(m[1], A, B, t1 + (d * i) / m[3], d / m[3], out, !!place, more, picks);
            });
            return;
          }
          word(w, A, B, t1, d, out, !!place, more, picks);
        });
      }

      function pitch_of(w, more) {
        // a note by any name, for slides, bends and ornaments
        var all = tones(w, t.sound, ctx);
        return Array.isArray(all) && all.length === 1 ? tuned(place_of(all[0], w, more), ctx) : null;
      }
      function place_of(o, w, more) {
        var by = (words.high ? 12 : 0) - (words.low ? 12 : 0) + (t.knobs.transpose || [0])[0] + (more ? more.semis : 0),
          m;
        if (more && more.degrees && ctx.key) {
          m = /^(-?\d{1,3})([#b]?)(?:@(-?\d))?$/.exec(w);
          if (m) {
            o = degree(+m[1] + more.degrees, m[3] === undefined ? null : +m[3], ctx);
            if (m[2]) o = moved(o, m[2] === '#' ? 1 : -1);
          } else
            for (var k = 0, x = tuned(o, ctx); k < Math.abs(more.degrees); k++) {
              m = near(x, more.degrees > 0 ? 1 : -1, ctx);
              o = moved(o, m);
              x += m;
            }
        }
        return by ? moved(o, by) : o;
      }

      function word(w, A, B, t1, d, out, silent, more, picks) {
        var m,
          times = 1,
          vel = 1,
          grow = 0,
          climb = 0,
          chance = 100,
          pitch = 0,
          back = false,
          to = null,
          notes = [],
          drums = [],
          slices = [],
          whole = w,
          said = null,
          cents = [],
          tail = '',
          wrong = '',
          k;
        if (w === '.' || w === '_') {
          mark('rest', A, B);
          last = null;
          return;
        }
        if (/^-+$/.test(w)) {
          mark('rest', A, B);
          if (last)
            [].concat(last).forEach(function (e) {
              e.d += d;
              e.held.push([out.bar, t1, d, A, B]);
            });
          return;
        }
        if (w.length > 1000) {
          last = null;
          return bad(A, B, 'This step is too long. Put a space between steps.');
        }
        if (w.indexOf('(') > 0 && !has(riffs, w)) {
          // what stands in brackets says how it is played
          w = w.replace(/\(([^()]*)\)/g, function (x, inside) {
            if (wrong) return '';
            var h = how(inside, function (n) {
              return pitch_of(n, more);
            });
            if (typeof h === 'string') wrong = h;
            else if (h.cents !== undefined && Object.keys(h).length === 1) return '\u0001' + (cents.push(h.cents) - 1) + '\u0002';
            else said = join(said, h);
            return '';
          });
          if (wrong) {
            last = null;
            return bad(A, B, wrong);
          }
        }
        // from the end: C4>G4!?50^3~*8<
        if ((m = /^(.+?)\*(\d+)([<>\/\\]*)$/.exec(w))) {
          w = m[1];
          times = +m[2];
          grow = m[3].indexOf('<') >= 0 ? 1 : m[3].indexOf('>') >= 0 ? -1 : 0;
          climb = m[3].indexOf('/') >= 0 ? 1 : m[3].indexOf('\\') >= 0 ? -1 : 0;
          if (times < 1 || times > 32) {
            bad(A, B, 'Repeat a step 1 to 32 times.');
            times = Math.max(1, Math.min(32, times));
          }
        }
        while ((m = /(.)([!'~]|\?\d*|\^-?\d+|\u0001\d+\u0002)$/.exec(w))) {
          k = m[2];
          w = w.slice(0, -k.length);
          if (k === '!') vel *= 1.35;
          else if (k === "'") vel *= 0.45;
          else if (k === '~') back = true;
          else if (k[0] === '\u0001') tail = k;
          else if (k[0] === '?') chance = Math.min(100, k.length > 1 ? +k.slice(1) : 50);
          else pitch = Math.max(-36, Math.min(36, +k.slice(1)));
        }
        if ((m = /^(.+)>([A-Ga-g0-9][^>+]*)$/.exec(w)) && (k = pitch_of(m[2], more)) !== null) {
          w = m[1];
          to = k;
        }
        w += tail;
        var ok =
          w.length > 0 &&
          w.split('+').every(function (p) {
            var off = 0,
              lower,
              n;
            if ((n = /^(.*)\u0001(\d+)\u0002$/.exec(p))) {
              p = n[1];
              off = cents[+n[2]];
            }
            lower = p.toLowerCase();
            if (lower === 'x' || p === 'o') {
              if (p === 'X') vel *= 1.35;
              if (p === 'o') vel *= 0.45;
              if (t.drum) drums.push(t.drum);
              else if (struck) drums.push(name + '/' + tables.struck(name, 'x'));
              else if (sliced) slices.push(-1);
              else return false;
              return true;
            }
            if (struck) {
              n = tables.struck(name, lower);
              if (n) drums.push(name + '/' + n);
              return !!n;
            }
            if (t.sound === 'drums') {
              if (!has(DRUMS, lower)) return false;
              drums.push(lower);
              return true;
            }
            if (sliced && /^\d{1,2}$/.test(p)) {
              n = (t.knobs.slices || [16])[0];
              if (+p < 1 || +p > n) return false;
              slices.push(+p - 1);
              return true;
            }
            n = t.sound === 'chop' ? null : tones(p, t.sound, ctx);
            if (typeof n === 'string') wrong = n;
            if (!Array.isArray(n)) return false;
            if (said && n.length > 1) n = voiced(n, said);
            notes = notes.concat(
              n.map(function (o) {
                o = place_of(o, p, more);
                if (off) o = o.x === undefined ? { n: o.n, p: o.p, q: o.q, more: (o.more || 0) + off / 100 } : { x: o.x + off / 100, fixed: o.fixed };
                return o;
              })
            );
            return true;
          });
        if (!ok) {
          last = null;
          if (wrong) return bad(A, B, wrong);
          if (t.sound === 'drums') return bad(A, B, '"' + whole + '" is not a drum. Try ' + list(DRUMS) + '.');
          if (struck)
            return bad(A, B, '"' + whole + '" is not a stroke of the ' + name + '. Try x, ' + HANDS[name].strokes.split(' ').join(', ') + ', or a rhythm by itself, such as ' + (name === 'tabla' ? 'teental' : 'maqsum') + '.');
          if (sliced)
            return bad(
              A,
              B,
              '"' + whole + '" is not a piece. Write a number from 1 to ' + (t.knobs.slices || [16])[0] + '.'
            );
          if (has(DRUMS, w.toLowerCase())) return bad(A, B, 'Put "' + w + '" on a line that starts with drums:');
          return bad(A, B, '"' + whole + '" is not a note. Try C4, F#3 or Bb4, or a chord such as Am, F or G7.');
        }
        if (!silent) mark(drums.length || slices.length ? 'drum' : notes.length > 1 ? 'chord' : 'note', A, B);
        notes = notes
          .map(function (o) {
            return Math.max(0, Math.min(127, tuned(o, ctx) + (said && said.cents ? said.cents / 100 : 0)));
          })
          .filter(function (n, i, all) {
            return all.indexOf(n) === i;
          });
        if (to !== null) to = Math.max(0, Math.min(127, to));
        if (said || t.how) {
          said = join(t.how || null, said || {});
          if (notes.length) said.near = [near(notes[notes.length - 1], 1, ctx), near(notes[notes.length - 1], -1, ctx)];
        }
        for (k = 0; k < times; k++) {
          if (total++ > MOST_EVENTS) {
            if (total === MOST_EVENTS + 2) bad(A, B, 'This song is too long to play past here.');
            return;
          }
          var along = times > 1 ? k / (times - 1) : 1;
          last = {
            t: t1 + (d * k) / times,
            d: d / times,
            notes: notes,
            drums: drums,
            slices: slices,
            to: to,
            pitch: pitch + climb * Math.round(along * 12),
            back: back,
            chance: chance,
            vel: vel * (grow > 0 ? 0.25 + 0.75 * along : grow < 0 ? 1 - 0.8 * (times > 1 ? along : 0) : 1),
            start: A,
            end: B,
            held: [],
          };
          if (said) last.how = said;
          if (picks) last.picks = picks;
          out.push(last);
        }
      }

      // a bar that is only a riff of several bars stands for all of them
      var cells = [];
      bars.forEach(function (b) {
        var a = b[0] + body.slice(b[0], b[1]).search(/\S|$/),
          w = body.slice(b[0], b[1]).trim(),
          c = w && call(w),
          k;
        if (!c || c.text.indexOf('|') < 0) return cells.push({ a: b[0], b: b[1], text: body });
        mark('section', from + a, from + a + w.length);
        var parts = c.text.replace(/^\s*\||\|\s*$/g, '').split('|');
        for (k = 0; k < c.times; k++)
          parts.forEach(function (p) {
            cells.push({ a: 0, b: p.length, text: p, place: [from + a, from + a + w.length], more: further(c, null) });
          });
      });
      if (shift)
        cells.forEach(function (c) {
          c.more = { semis: (c.more ? c.more.semis : 0) + shift, degrees: c.more ? c.more.degrees : 0 };
        });

      var cycle = struck && cells.length === 1 && body.trim().toLowerCase();
      cycle = cycle && has(CYCLES, cycle) ? CYCLES[cycle] : null;
      if (cycle) {
        // a rhythm by its name
        i = from + body.search(/\S/);
        mark('drum', i, i + body.trim().length);
        cells = [{ a: 0, b: cycle[2].length, text: cycle[2], place: [i, i + body.trim().length] }];
      }
      if (t.knobs.steps || cycle) {
        // a line that runs on its own: every step has a length, and it goes round without looking at the bars
        var loop = { unit: t.knobs.steps ? t.knobs.steps[0] * 4 : 1 / cycle[1], size: 0, events: [] };
        loop.events.bar = 0;
        cells.forEach(function (c) {
          var size = total_of(items(c.text, c.a, c.b, [0, 0]));
          if (!size || loop.size + size > MOST_BARS * 16) return;
          t.places.push(c.place || [from + c.a, from + c.b]);
          steps(c.text, c.a, c.b, loop.size, size, loop.events, 0, c.place || null, c.more);
          loop.size += size;
        });
        if (loop.size) t.loop = loop;
        (section ? section.tracks : always).push(t);
        return;
      }

      cells.forEach(function (c, n) {
        var where = c.place || [from + c.a, from + c.b];
        t.places.push(where);
        var out = [],
          said = c.text.slice(c.a, c.b).trim();
        out.bar = n;
        if (said === '%') {
          var i = c.place ? c.place[0] : from + c.text.indexOf('%', c.a);
          if (!n) bad(i, i + 1, '% repeats the bar before it, so it cannot come first.');
          else {
            mark('rest', i, i + 1);
            if (n <= MOST_BARS)
              out = t.bars[n - 1].map(function (e) {
                var c = {};
                Object.keys(e).forEach(function (k) {
                  c[k] = e[k];
                });
                c.start = i;
                c.end = i + 1;
                c.held = [];
                total++;
                return c;
              });
            out.bar = n;
            last = out[out.length - 1] || null;
          }
        } else if (total <= MOST_EVENTS) {
          // several voices in one bar: C5 D5 E5 F5 & C4 - G3 -
          var parts = said.indexOf('&') < 0 ? [[c.a, c.b]] : apart(c.text, c.a, c.b);
          parts.slice(0, 8).forEach(function (p, v) {
            if (parts.length > 1 || voices.length) {
              if (!v && !voices.length) voices[0] = last;
              last = voices[v] || null;
            }
            steps(c.text, p[0], p[1], 0, 1, out, 0, c.place || null, c.more);
            if (parts.length > 1 || voices.length) voices[v] = last;
          });
          for (i = parts.length; i < voices.length; i++) voices[i] = null;
        }
        if (n >= MOST_BARS) {
          if (n === MOST_BARS) bad(where[0], where[1], 'A line can hold ' + MOST_BARS + ' bars.');
          return;
        }
        t.bars.push(out);
      });
      (section ? section.tracks : always).push(t);
    }
    function sing(t, text, from) {
      // words under the notes of a line: "moun-tain" is two notes, - or _ holds the word before for one more
      var bars = [],
        start = 0,
        left = 0,
        where = null,
        i,
        said = [];
      function notes(bar) {
        // the steps of a bar in the order they sound, the highest voice first
        var seen = {};
        return bar
          .filter(function (e) {
            var k = Math.round(e.t * 1e6);
            if (!e.notes.length || seen[k]) return false;
            return (seen[k] = true);
          })
          .sort(function (a, b) {
            return a.t - b.t;
          });
      }
      function words(a, b) {
        var out = [],
          re = /\S+/g,
          m,
          part,
          cut;
        re.lastIndex = a;
        while ((m = re.exec(text)) && m.index < b) {
          if (/^[-_.]+$/.test(m[0])) {
            m[0].split('').forEach(function () {
              out.push(null);
            });
            continue;
          }
          cut = /([^-]+)(-?)/g;
          while ((part = cut.exec(m[0]))) out.push({ text: part[1], more: !!part[2], at: [from + m.index + part.index, from + m.index + part.index + part[1].length] });
        }
        return out;
      }
      for (i = 0; i <= text.length; i++)
        if (i === text.length || text[i] === '|') {
          bars.push([start, i]);
          start = i + 1;
        }
      if (bars.length > 1 && !text.slice(bars[0][0], bars[0][1]).trim()) bars.shift();
      if (bars.length > 1 && !text.slice(bars[bars.length - 1][0], bars[bars.length - 1][1]).trim()) bars.pop();
      var place = t.loop ? [t.loop.events] : t.bars;
      function give(list, steps) {
        list.forEach(function (w, i) {
          if (w) {
            mark('section', w.at[0], w.at[1]);
            said.push(w);
          }
          if (i < steps.length) steps[i].word = w || (i ? { text: (steps[i - 1].word || {}).text || '', held: true } : undefined);
          else if (w) {
            left++;
            where = where || w.at;
          }
        });
      }
      if (bars.length === 1 && place.length > 1)
        give(
          words(0, text.length),
          place.reduce(function (all, b) {
            return all.concat(notes(b));
          }, [])
        );
      else
        bars.forEach(function (b, n) {
          give(words(b[0], b[1]), n < place.length ? notes(place[n]) : []);
        });
      if (left) bad(where[0], where[1], left === 1 ? 'There is no note left for this word.' : 'There are no notes left for these ' + left + ' words.');
      t.lyrics = [text, from];
    }
    function apart(text, a, b) {
      // the voices of a bar, which stand between &
      var out = [],
        level = 0,
        from = a,
        i;
      for (i = a; i <= b; i++) {
        if (i < b && /[\[({]/.test(text[i])) level++;
        if (i < b && /[\])}]/.test(text[i])) level--;
        if (i === b || (text[i] === '&' && level <= 0)) {
          out.push([from, i]);
          from = i + 1;
        }
      }
      return out;
    }
    function hand() {
      // the key, tuning and pitch that count here
      return hands[part] || hands[0];
    }
    function manner(words, knobs) {
      // how a whole line is played
      var h = {},
        any = false;
      ['legato', 'staccato', 'tremolo', 'strum', 'palm'].forEach(function (w) {
        if (words[w]) any = h[w] = w === 'tremolo' ? 1 / 32 : w === 'strum' ? 0.016 : 1;
      });
      if (knobs.vibrato && knobs.vibrato[0]) any = h.vibrato = knobs.vibrato[0];
      return any ? h : null;
    }
    function join(a, b) {
      var o = {};
      [a || {}, b].forEach(function (x) {
        Object.keys(x).forEach(function (k) {
          o[k] = x[k];
        });
      });
      if (b.staccato || b.tenuto) delete o.legato;
      if (b.legato || b.tenuto) delete o.staccato;
      return o;
    }
    function voiced(notes, h) {
      // another order for the notes of a chord, the lowest first
      var up = function (o, n) {
        return moved(o, n * 12);
      };
      notes = notes.slice();
      if (h.inversion)
        for (var i = 0; i < h.inversion; i++) {
          notes.push(up(notes.shift(), 1));
          notes.sort(function (a, b) {
            return a.n - b.n;
          });
        }
      if (h.drop && notes.length >= h.drop) notes.unshift(up(notes.splice(notes.length - h.drop, 1)[0], -1));
      if (h.open)
        notes = notes.map(function (o, i) {
          return i % 2 ? up(o, 1) : o;
        });
      return notes.sort(function (a, b) {
        return a.n - b.n;
      });
    }

    // "sound growl2: saw x3 square detune 20 cut 200>2000 drive 40", or starting from a sound that is there
    function recipe(name, words, from) {
      var made = { waves: [], like: '' },
        voices = 0,
        known = {};
      Object.keys(MAKE).forEach(function (k) {
        if (!has(MADE_LATER, k) || !mine(k)) known[k] = MAKE[k];
      });
      settings(words, from, known, made, function (w, a, b, only) {
        var m = /^x(\d{1,2})$/.exec(w);
        if (m && +m[1] >= 1 && +m[1] <= 9) {
          voices = +m[1];
          return true;
        }
        if (has(WAVES, w)) {
          if (!only) made.waves.push(w);
          return true;
        }
        if (has(song.sounds, w)) {
          var other = song.sounds[w];
          if (!only)
            Object.keys(other).forEach(function (k) {
              if (!has(made, k) || k === 'waves' || k === 'like') made[k] = other[k];
            });
          return true;
        }
        if (has(SOUNDS, w) && w !== 'drums' && w !== 'chop') {
          if (!only) made.like = w;
          return true;
        }
        if (has(FILTERS, w)) {
          if (!only) made.type = w;
          return true;
        }
        return false;
      });
      if (made.partials && made.waves.indexOf('partials') < 0) made.waves = made.waves.concat('partials');
      if (voices) made.voices = voices;
      song.sounds[name] = made;
    }

    // notes to yourself are left out, and a line that starts with | goes on with the line above
    var lines = [];
    text.split('\n').forEach(function (line) {
      var from = at,
        above = lines[lines.length - 1],
        m;
      at += line.length + 1;
      line = line.replace(/\r$/, '');
      if (/^\s*(#(?![0-6b])|\/\/)/.test(line)) {
        mark('comment', from, from + line.length);
        line = '';
      }
      m = /(^|\s)\/\//.exec(line);
      if (m) {
        mark('comment', from + m.index, from + line.length);
        line = line.slice(0, m.index);
      }
      if (above && above.full && /^\s*\|/.test(line)) {
        m = above.bits.length - 1;
        above.bits[m] = above.bits[m].replace(/\|(\s*)$/, ' $1');
        above.bits.push(new Array(from - above.from - above.size + 1).join(' ') + line);
        above.size = from - above.from + line.length;
      } else lines.push({ from: from, bits: [line], size: line.length, full: /\S/.test(line) });
    });
    lines = lines.map(function (l) {
      return { from: l.from, text: l.bits.join('') };
    });
    // the key and tuning are read first, so it does not matter whether they stand above or below the notes
    var own = {},
      at_part = 0;
    lines.forEach(function (l) {
      var m = /^\s*(?:sound|sample)\s+([A-Za-z][\w-]*)/i.exec(l.text);
      if (m) own[m[1].toLowerCase()] = 1;
    });
    function heading(line) {
      // [verse]   [verse] ending 2   [verse 2] like verse up 2 without drums, bass
      return /^\s*\[([^\[\]|]+)\]\s*(?:ending\s+(\d{1,2})|like\s+(.+?))?\s*$/i.exec(line);
    }
    if (!own.scale)
      lines.forEach(function (l) {
        var m = /^\s*(scale)(?=[\s:])(?!\s*=)\s*:?\s*(.*)$/i.exec(l.text);
        if (!m) return;
        l.done = true;
        set_hand(l, m, {});
      });
    lines.forEach(function (l) {
      var m;
      if (heading(l.text)) {
        at_part++;
        return;
      }
      m = /^\s*(key|tuning|pitch|scale)(?=[\s:])(?!\s*=)\s*:?\s*(.*)$/i.exec(l.text);
      if (!m || own[m[1].toLowerCase()]) return;
      if (/^scale$/i.test(m[1])) return; // read already, so that a key above can name it
      l.done = true;
      if (!hands[at_part])
        hands[at_part] = { tune: hands[0].tune, key: hands[0].key, pitch: hands[0].pitch, tonic: hands[0].tonic };
      if (hands[at_part] === EQUAL) hands[at_part] = { tune: EQUAL.tune, key: null, pitch: 440 };
      set_hand(l, m, hands[at_part]);
    });
    function set_hand(l, m, h) {
      var a = l.from + l.text.search(/\S/),
        why = tuning_line(m[1].toLowerCase(), m[2], h, a);
      mark('word', a, a + m[1].length);
      if (why) bad(a, l.from + l.text.trimEnd().length, why);
      else mark(m[1].toLowerCase() === 'scale' ? 'section' : 'note', l.from + l.text.length - m[2].length, l.from + l.text.trimEnd().length);
    }
    function tonic(word) {
      var m = /^([A-Ga-g])(##|bb|t#|db|[#bdt])?(\d)?(m)?$/.exec(word || '');
      if (!m) return null;
      return { note: named(m[1], m[2], m[3] === undefined ? 4 : +m[3]), minor: !!m[4] };
    }
    function scale_of(name) {
      name = (name || '').toLowerCase();
      return has(song.scales, name) ? song.scales[name] : has(SCALES, name) ? SCALES[name] : null;
    }
    function tuning_line(what, rest, h, a) {
      // changes the hand h, or says what is wrong
      var w = rest.trim().split(/\s+/),
        m,
        k,
        s;
      if (what === 'pitch') {
        if (!(+w[0] >= 380 && +w[0] <= 500) || w.length > 1) return 'Write pitch and how high A is, from 380 to 500, such as  pitch 432';
        h.pitch = +w[0];
        return '';
      }
      if (what === 'scale') {
        m = /^([A-Za-z][\w-]*)\s*:\s*(.+)$/.exec(rest);
        if (!m) return 'Give the scale a name, and its notes in cents or ratios, such as  scale mine: 0 204 350 498 702';
        var name = m[1].toLowerCase();
        if (/\.scl$/i.test(m[2].trim())) {
          var file = m[2].trim();
          song.files[name] = file;
          song.sampleAt['scale ' + name] = [a, a + 5];
          s = files && typeof files[file] === 'string' ? tables.scala(files[file]) : SCALES.major;
          if (!s) return 'This is not a Scala file that can be read.';
          song.scales[name] = s;
          return '';
        }
        s = tables.listed(m[2].trim().split(/\s+/));
        if (!s) return 'Write the notes of a scale from low to high, in cents or ratios, such as 0 204 5/4 498 702';
        song.scales[name] = s;
        return '';
      }
      if (what === 'key') {
        m = /^(\d{2,4}(?:\.\d+)?)\s*hz\s+(\S+)$/i.exec(rest.trim());
        if (m) {
          if (!(s = scale_of(m[2]))) return no_scale(m[2]);
          if (!(+m[1] >= 20 && +m[1] <= 5000)) return 'Write a first note from 20 to 5000 hertz.';
          h.key = { tonic: named('C', '', 4), hertz: +m[1], scale: s };
          return '';
        }
        k = tonic(w[0]);
        if (!k || w.length > 2) return 'Write key, a note and a scale, such as  key C major  or  key D bayati';
        s = w[1] ? scale_of(w[1]) : SCALES[k.minor ? 'minor' : 'major'];
        if (!s) return no_scale(w[1]);
        h.key = { tonic: k.note, scale: s, plain: !w[1], minor: k.minor };
        return '';
      }
      // tuning: 24, just C, pythagorean, 0 204 350 498, or the name of a scale
      k = w.length > 1 ? tonic(w[w.length - 1]) : null;
      if (k) w.pop();
      if (w.length === 1 && /^\d{1,3}$/.test(w[0])) {
        var n = +w[0];
        if (n < 2 || n > 311) return 'Cut the octave into 2 to 311 equal parts, such as  tuning 24';
        s = (Math.round(n * Math.log2(1.5)) * 1200) / n;
        // names such as C4 need a fifth that is nearly pure; without one they stay as they are, and numbers play the steps
        h.tune = n === 12 || Math.abs(s - 702) > 10 ? TUNINGS.equal : { edo: n, fifth: s };
        if (n === 12) return '';
        s = { cents: [], octave: 1200, group: 'own' };
        for (k = k || tonic('C'), m = 0; m < n; m++) s.cents.push((m * 1200) / n);
        if (!h.key) h.key = { tonic: k.note, scale: s };
        return '';
      }
      if (w.length === 1 && has(TUNINGS, w[0].toLowerCase())) {
        s = TUNINGS[w[0].toLowerCase()];
        k = k ? k.note : h.key ? h.key.tonic : named('C', '', 4);
        h.tune = s.list ? { list: s.list, tonic: k.n } : s;
        return '';
      }
      s = w.length === 1 ? scale_of(w[0]) : tables.listed(w);
      if (!s) return 'Write a tuning: a number such as 24, ' + list(TUNINGS) + ', a scale, or cents and ratios such as 0 204 5/4 498';
      k = k ? k.note : h.key ? h.key.tonic : named('C', '', 4);
      h.tune = { list: s.octave === 1200 ? s.cents : [0], tonic: k.n };
      if (h.tune.list.length !== 12) h.tune = TUNINGS.equal;
      if (!h.key) h.key = { tonic: k, scale: s };
      return '';
    }
    function no_scale(name) {
      return 'There is no scale called "' + name + '". Try ' + list(SCALES) + ', or make one with  scale mine: 0 204 ...';
    }
    // "key D bayati" and "tuning just" among the words of a track
    var others = []; // the lines and buses that a line names, looked up when everything is read
    function other(w, words_of, words, after, a, b) {
      var m = /^\s+([A-Za-z][\w-]*)/.exec(words.slice(after)),
        from;
      if (!m) {
        bad(a, b, w === 'to' ? 'Write the bus that this line goes to, such as  to band.' : 'Write the line that it makes room for, such as  duck 60 by snare.');
        return after;
      }
      from = b + m[0].length - m[1].length;
      mark('word', a, b);
      mark('section', from, from + m[1].length);
      words_of[w] = m[1].toLowerCase();
      others.push([w, words_of[w], from, from + m[1].length, section]);
      return after + m[0].length;
    }
    function takes(words_of) {
      return function (w, words, after, a, b) {
        if (w === 'to' || (w === 'by' && words_of.knobs.duck)) return other(w, words_of, words, after, a, b);
        if (w !== 'key' && w !== 'tuning') return 0;
        var m = /^\s+(\S+)(?:\s+(\S+))?/.exec(words.slice(after)),
          h = words_of.ctx || hand(),
          why,
          text;
        h = { tune: h.tune, key: h.key, pitch: h.pitch };
        if (!m) {
          bad(a, b, 'Write what comes after ' + w + ', such as  ' + (w === 'key' ? 'key D dorian' : 'tuning just C') + '.');
          return after;
        }
        var two = m[2] && (w === 'key' ? scale_of(m[2]) : tonic(m[2]));
        text = m[1] + (two ? ' ' + m[2] : '');
        why = tuning_line(w, text, h, a);
        mark('word', a, b);
        after += two ? m[0].length : m[0].length - (m[2] ? m[2].length : 0);
        if (why) bad(a, a + w.length + 1 + text.length, why);
        else words_of.ctx = h;
        return after;
      };
    }

    // tempo, beats and the like, when they are more than one number
    function plain_beats(w) {
      // '4', '7/8', '2+2+3/8' -> how many quarter notes, and how they are counted
      var m = /^(\d{1,2}(?:\+\d{1,2})*)(?:\/(1|2|4|8|16|32))?$/.exec(w);
      if (!m) return null;
      var groups = m[1].split('+').map(Number),
        n = groups.reduce(function (x, y) {
          return x + y;
        }, 0),
        q = (n * 4) / +(m[2] || 4);
      return n && q >= 0.25 && q <= 64 ? { q: q, count: n, unit: +(m[2] || 4), groups: groups } : null;
    }
    function time_line(what, rest, holder, a) {
      var bars, v, ok;
      rest = rest.trim();
      if (what === 'tempo') {
        if (!/[|\s]/.test(rest)) {
          v = value(rest, [30, 300, 0, 1]);
          if (!v) return 'Write tempo and numbers from 30 to 300, such as  tempo 90>120  or  tempo 90>60@8';
          holder.tempo = v[0];
          holder.tempoLine = v;
          return '';
        }
        ok = true;
        bars = rest
          .replace(/^\||\|$/g, '')
          .split('|')
          .map(function (b) {
            return b
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .map(function (w) {
                if (/^[.\-]+$/.test(w)) return null;
                var v = value(w, [30, 300, 0, 1]);
                if (!v || v.path) ok = false;
                return v;
              });
          });
        if (!ok) return 'Write a tempo from 30 to 300 for each bar, such as  tempo: 90 | 90>70 | 60 80 100 | 90';
        bars.some(function (b) {
          return b.some(function (v) {
            if (v) holder.tempo = v[0];
            return v;
          });
        });
        holder.tempoBars = bars;
        return '';
      }
      if (what === 'beats') {
        bars = rest
          .replace(/^\||\|$/g, '')
          .split('|')
          .map(function (b) {
            return plain_beats(b.trim());
          });
        if (bars.indexOf(null) >= 0) return 'Write how a bar is counted, such as 4, 7/8 or 2+2+3/8, and | between bars that differ.';
        holder.beats = bars[0].q;
        holder.beatsBars = bars;
        return '';
      }
      if (what === 'swing') {
        ok = /^(\d{1,3})\s+1\/(8|16)$/.exec(rest);
        if (!ok || +ok[1] > 100) return 'Write swing, a number from 0 to 100, and which notes swing: 1/8 or 1/16.';
        holder.swing = +ok[1];
        holder.swingUnit = +ok[2];
        return '';
      }
      if (what === 'groove') {
        v = rest.split(/\s+/).map(Number);
        if (!rest || v.length > 64 || v.some(function (n) { return !(n >= -100 && n <= 100); })) return 'Write by how many thousandths of a second each sixteenth is late, from -100 to 100, such as  groove 0 12 -4 15';
        holder.groove = v;
        return '';
      }
      if (what === 'pickup') {
        v = plain_beats(rest);
        if (!v) return 'Write how long the first bar is, such as  pickup 1  or  pickup 3/8';
        holder.pickup = v.q;
        return '';
      }
      if (what === 'seconds') {
        v = +rest;
        if (!(v >= 0.5 && v <= 120)) return 'Write how many seconds every bar lasts, from 0.5 to 120.';
        holder.free = v;
        return '';
      }
      v = +rest;
      if (!(v >= 0 && v <= 1e6) || v % 1 || rest === '') return 'Write seed and a whole number. Another number gives other random choices.';
      song.seed = v;
      return '';
    }

    lines.forEach(function (whole) {
      if (whole.done) return;
      var from = whole.from,
        line = whole.text,
        m,
        name,
        words,
        first;
      if (!line.trim()) return;
      var a = from + line.search(/\S/),
        b = from + line.trimEnd().length;
      if ((m = /^\s*(tempo|speed|swing|beats|volume)\s*:?\s*(\S*)\s*$/i.exec(line))) {
        name = m[1].toLowerCase().replace('speed', 'tempo');
        mark('word', a, a + m[1].length);
        var range = { tempo: [30, 300], swing: [0, 100], beats: [1, 12], volume: [0, 100] }[name],
          n = /^\d+(\.\d+)?$/.test(m[2]) ? +m[2] : NaN;
        if (isNaN(n) && m[2] && (name === 'tempo' || name === 'beats')) {
          first = time_line(name, m[2], section || song, a);
          if (first) return bad(a, b, first);
          mark('note', b - m[2].length, b);
          (section || song)[name + 'At'] = [b - m[2].length, b];
          return;
        }
        if (!(n >= range[0] && n <= range[1]) || (name === 'beats' && n % 1))
          return bad(
            a,
            b,
            'Write ' +
              name +
              ' and a ' +
              (name === 'beats' ? 'whole ' : '') +
              'number from ' +
              range[0] +
              ' to ' +
              range[1] +
              '.'
          );
        mark('note', b - m[2].length, b);
        // under the name of a part they are for that part only
        (section && name !== 'volume' ? section : song)[name] = n;
        (section || song)[name + 'At'] = [b - m[2].length, b];
        return;
      }
      if (
        (m = /^\s*(tempo|speed|swing|beats|groove|pickup|seconds|seed)(?=[\s:])(?!\s*=)\s*:?\s*(.*?)\s*$/i.exec(line)) &&
        !own[m[1].toLowerCase()]
      ) {
        name = m[1].toLowerCase().replace('speed', 'tempo');
        mark('word', a, a + m[1].length);
        first = time_line(name, m[2], section || song, a);
        if (first) return bad(a, b, first);
        mark('note', b - m[2].length, b);
        (section || song)[name + 'At'] = [b - m[2].length, b];
        return;
      }
      if ((m = heading(line))) {
        mark('section', a, b);
        name = m[1].trim();
        part++;
        if (!name) return bad(a, b, 'Give this part a name.');
        if (m[2] || m[3]) {
          section = { name: name, tracks: [], start: a, end: b, master: {}, hand: part };
          if (m[2]) {
            var main = song.sections.filter(function (s) {
              return !s.ending && s.name.toLowerCase() === name.toLowerCase();
            })[0];
            if (!main) bad(a, b, 'There is no part called ' + name + ' above this ending.');
            section.ending = +m[2];
            section.of = main ? song.sections.indexOf(main) : -1;
          } else {
            var like = /^(.*?)(?:\s+(up|down)\s+(\d{1,2}))?(?:\s+without\s+(.+))?$/i.exec(m[3]),
              model = song.sections.filter(function (s) {
                return !s.ending && s.name.toLowerCase() === like[1].trim().toLowerCase();
              })[0];
            if (!model) bad(a, b, 'There is no part called ' + like[1] + ' above this one.');
            else
              section.like = {
                words: [],
                part: model,
                up: like[3] ? +like[3] * (like[2].toLowerCase() === 'up' ? 1 : -1) : 0,
                without: (like[4] || '').toLowerCase().split(/[\s,]+/).filter(Boolean),
              };
          }
          song.sections.push(section);
          return;
        }
        if (
          song.sections.some(function (s) {
            return s.name.toLowerCase() === name.toLowerCase();
          })
        )
          bad(a, b, 'There are two parts called ' + name + '. Only the first one can be put in the play line.');
        song.sections.push((section = { name: name, tracks: [], start: a, end: b, master: {}, hand: part }));
        return;
      }
      if ((m = /^\s*play\s*:\s*(.*)$/i.exec(line))) {
        mark('word', a, a + 4);
        if (play) return bad(a, b, 'There is already a play line above.');
        play = { a: from + line.length - m[1].length, text: m[1], line: [a, b] };
        return;
      }
      if ((m = /^\s*master\s*:?(?=\s|$)(.*)$/i.exec(line))) {
        mark('word', a, a + 6);
        (section || song).spot = { start: a, name: a + 6, end: b, at: {} };
        settings(
          m[1],
          from + line.length - m[1].length,
          MASTER,
          section ? section.master : song.master,
          null,
          (section || song).spot.at
        );
        return;
      }
      if ((m = /^\s*bus\s+([A-Za-z][\w-]*)\s*:?(?=\s|$)(.*)$/i.exec(line)) && !mine('bus') && !/:/.test(m[2])) {
        name = m[1].toLowerCase();
        mark('word', a, a + 3);
        first = from + line.length - m[2].length;
        mark('section', a + 3 + line.slice(a - from + 3).search(/\S/), first);
        if (name === 'constructor' || name === '__proto__') return bad(a, b, 'Try another name for this bus.');
        var bus = { knobs: {}, spot: { start: a, name: first, end: b, at: {} } };
        (section || song).buses = (section || song).buses || {};
        (section || song).buses[name] = bus;
        settings(m[2], first, BUS, bus.knobs, null, bus.spot.at, function (w, words, after, x, y) {
          return w === 'by' && bus.knobs.duck ? other(w, bus, words, after, x, y) : 0;
        });
        return;
      }
      if ((m = /^\s*(sound|sample)\s+([A-Za-z][\w-]*)\s*:?\s*(.*)$/i.exec(line)) && !/^\s*:/.test(m[3])) {
        name = m[2].toLowerCase();
        var rest = from + line.length - m[3].length;
        mark('word', a, a + m[1].length);
        mark('section', a + m[1].length + m[0].slice(a - from + m[1].length).search(/\S/), rest);
        if (
          old(name) ||
          name === 'play' ||
          name === 'master' ||
          name === 'constructor' ||
          name === '__proto__'
        )
          return bad(a, b, '"' + name + '" is a sound already. Give yours another name.');
        if (m[1].toLowerCase() === 'sound') return recipe(name, m[3], rest);
        if (!m[3].trim()) return bad(a, b, 'Write where the sound file is, such as ~/Music/loop.wav');
        song.samples[name] = m[3].trim();
        song.sampleAt[name] = [a, b];
        return;
      }
      if ((m = /^\s*([A-Za-z][\w-]*)\s*=\s*(.*)$/.exec(line))) {
        // a riff: a name for some steps
        mark('section', a, a + m[1].length);
        if (pitches(m[1]) || (has(DRUMS, m[1].toLowerCase()) && old(m[1].toLowerCase())) || /^[xXo]+$/.test(m[1]))
          return bad(a, a + m[1].length, '"' + m[1] + '" means something already. Try another name.');
        riffs[m[1]] = m[2];
        return;
      }
      m = /^\s*([A-Za-z][^:|\[\]]*?)\s*:/.exec(line);
      if (m) {
        name = /^\S+/.exec(m[1])[0].toLowerCase();
        words = { knobs: {}, kit: '' };
        var spot = { start: a, name: a + name.length, end: a + m[1].length, at: {} };
        first = a + name.length;
        if (name !== 'lyrics' && !has(SOUNDS, name) && !has(DRUMS, name) && !has(song.sounds, name) && !has(song.samples, name))
          return bad(a, a + name.length, 'There is no sound called "' + name + '". ' + meant(name));
        mark('word', a, first);
        if (name === 'lyrics' && !mine(name)) {
          var above = section ? section.tracks : always;
          if (!above.length && section && section.like) {
            // other words for the same tune
            section.like.words.push([line.slice(m[0].length), from + m[0].length, a, first]);
            return;
          }
          if (!above.length) return bad(a, first, 'Lyrics go under the line of notes that they are sung to.');
          return sing(above[above.length - 1], line.slice(m[0].length), from + m[0].length);
        }
        settings(
          m[1].slice(name.length),
          first,
          KNOBS,
          words.knobs,
          function (w, x, y, only) {
            if (has(KITS, w)) {
              if (!only) words.kit = w;
              return true;
            }
            if (!has(WORDS, w)) return false;
            if (!only) words[w] = 1;
            return true;
          },
          spot.at,
          takes(words)
        );
        return track(name, words, line.slice(m[0].length), from + m[0].length, spot);
      }
      var bits = line
          .replace(/[|\[\]]/g, ' ')
          .trim()
          .split(/\s+/)
          .map(function (w) {
            return w.replace(/\*\d+$/, '').replace(/!$/, '');
          }),
        real = bits.filter(function (w) {
          return !/^[.\-_%]+$/.test(w);
        });
      function all(test) {
        return (
          real.length &&
          real.every(function (w) {
            return w.split('+').every(test);
          })
        );
      }
      if (
        all(function (p) {
          return has(DRUMS, p.toLowerCase());
        })
      )
        return track('drums', {}, line, from, { start: a, bare: 'drums' });
      if (
        all(function (p) {
          return pitches(p);
        })
      )
        return track('piano', {}, line, from, { start: a, bare: 'piano' });
      bad(a, b, 'Start a line with a sound and a colon, such as  piano: C4 E4 G4');
    });

    others.forEach(function (o) {
      var there = false;
      song.sections.concat([{ tracks: always }]).forEach(function (s) {
        if (o[0] === 'to') there = there || !!((song.buses && has(song.buses, o[1])) || (o[4] ? s === o[4] || (o[4].like && o[4].like.part === s) : true) && s.buses && has(s.buses, o[1]));
        else
          there =
            there ||
            s.tracks.some(function (t) {
              return (t.drum || t.sound) === o[1] || (t.sound === 'drums' && !t.drum && has(DRUMS, o[1]));
            });
      });
      if (!there) bad(o[2], o[3], o[0] === 'to' ? 'There is no bus called "' + o[1] + '". Write a line such as  bus ' + o[1] + ': squeeze 40  above the parts.' : 'There is no line called "' + o[1] + '" to make room for.');
    });

    // a part that is like another one has its lines too, but its own lines take the place of those with the same name
    song.sections.forEach(function (s) {
      if (!s.like) return;
      var mine = s.tracks,
        seen = {},
        used = [];
      s.tracks = [];
      section = s;
      part = s.hand;
      ['tempo', 'tempoLine', 'tempoBars', 'beats', 'beatsBars', 'swing', 'swingUnit', 'groove', 'pickup', 'free'].forEach(function (k) {
        if (s[k] === undefined && s.like.part[k] !== undefined) s[k] = s.like.part[k];
      });
      if (!hands[part] && hands[s.like.part.hand]) hands[part] = hands[s.like.part.hand];
      if (s.like.part.buses) {
        s.buses = s.buses || {};
        Object.keys(s.like.part.buses).forEach(function (k) {
          if (!has(s.buses, k)) s.buses[k] = s.like.part.buses[k];
        });
      }
      Object.keys(s.like.part.master).forEach(function (k) {
        if (!has(s.master, k)) s.master[k] = s.like.part.master[k];
      });
      var told = s.like.words,
        sung = s.like.part.tracks.filter(function (t) {
          return t.lyrics;
        });
      if (!sung.length)
        sung = s.like.part.tracks.filter(function (t) {
          return t.sound === 'singer';
        });
      if (!sung.length)
        sung = s.like.part.tracks
          .filter(function (t) {
            return !t.drum && t.sound !== 'drums';
          })
          .slice(0, 1);
      told.slice(sung.length).forEach(function (w) {
        bad(w[2], w[3], 'Lyrics go under the line of notes that they are sung to.');
      });
      s.like.part.tracks.forEach(function (t) {
        var name = t.source[0],
          n = (seen[name] = (seen[name] || 0) + 1),
          same = mine.filter(function (x) {
            return x.source[0] === name;
          })[n - 1];
        if (same) {
          used.push(same);
          s.tracks.push(same);
          return;
        }
        if (s.like.without.indexOf(name) >= 0 || s.like.without.indexOf(t.sound) >= 0) return;
        track(t.source[0], t.source[1], t.source[2], t.source[3], t.source[4], (t.source[5] || 0) + s.like.up);
        if (told[sung.indexOf(t)]) sing(s.tracks[s.tracks.length - 1], told[sung.indexOf(t)][0], told[sung.indexOf(t)][1]);
        else if (t.lyrics && s.tracks.length) sing(s.tracks[s.tracks.length - 1], t.lyrics[0], t.lyrics[1]);
      });
      mine.forEach(function (t) {
        if (used.indexOf(t) < 0) s.tracks.push(t);
      });
      delete s.like;
    });
    section = null;

    // put the parts in order
    if (!song.sections.length) {
      song.sections.push((section = { name: '', tracks: always, master: {} }));
      always = [];
    }
    var last_times = {}; // the endings of each part, in order
    song.sections.forEach(function (s, n) {
      if (s.ending) (last_times[s.of] = last_times[s.of] || []).push(n);
    });
    Object.keys(last_times).forEach(function (i) {
      last_times[i].sort(function (a, b) {
        return song.sections[a].ending - song.sections[b].ending;
      });
    });
    function endings(i) {
      return last_times[i] || [];
    }
    function put(i, pass) {
      // a part, and the ending that belongs to this time round
      if (song.order.length >= MOST_BARS) return;
      song.order.push(i);
      var all = endings(i),
        now = all.filter(function (n) {
          return song.sections[n].ending === pass;
        });
      if (all.length && song.order.length < MOST_BARS) song.order.push(now.length ? now[0] : all[all.length - 1]);
    }
    if (play) {
      var re = /[^,\s]+/g,
        w,
        names = song.sections.map(function (s) {
          return s.ending ? '' : s.name.toLowerCase();
        }),
        lower = play.text.toLowerCase(),
        pos = 0;
      while (pos < lower.length) {
        if (/[\s,]/.test(lower[pos])) {
          pos++;
          continue;
        }
        var hit = -1;
        names.forEach(function (n, i) {
          if (
            n &&
            lower.substr(pos, n.length) === n &&
            !/[^\s,*x]/.test(lower[pos + n.length] || ' ') &&
            (hit < 0 || n.length > names[hit].length)
          )
            hit = i;
        });
        if (hit < 0) {
          re.lastIndex = pos;
          w = re.exec(lower);
          bad(play.a + pos, play.a + pos + w[0].length, 'There is no part called "' + w[0] + '".');
          pos += w[0].length;
          continue;
        }
        mark('section', play.a + pos, play.a + pos + names[hit].length);
        pos += names[hit].length;
        var x = /^\s*[x*]\s*(\d+)(?=[\s,]|$)/.exec(lower.slice(pos)),
          many = 1;
        if (x) {
          many = Math.max(1, Math.min(32, +x[1]));
          pos += x[0].length;
        }
        for (w = 1; w <= many && song.order.length < MOST_BARS; w++) put(hit, w);
      }
    }
    if (!song.order.length)
      song.sections.forEach(function (s, i) {
        if (s.ending) return;
        var many = Math.max(1, endings(i).length);
        for (var n = 1; n <= many; n++) put(i, n);
      });
    song.sections.forEach(function (s) {
      if (s.ending) s.name += ', ending ' + s.ending;
    });
    var solo = false;
    song.sections.forEach(function (s) {
      s.length = s.tracks.concat(s.tracks.length ? [] : always).reduce(function (n, t) {
        return Math.max(n, t.bars.length);
      }, 0);
      s.all = s.tracks.concat(always);
      if (!s.length) {
        // only lines that run on their own: as many bars as the longest needs
        var longest = s.all.reduce(function (n, t) {
          return t.loop ? Math.max(n, t.loop.size * t.loop.unit) : n;
        }, 0);
        if (longest) s.length = Math.min(MOST_BARS, Math.max(1, Math.ceil(longest / of(song, { section: song.sections.indexOf(s) }, 'beats') - 1e-9)));
      }
      solo =
        solo ||
        s.all.some(function (t) {
          return t.words.solo;
        });
    });
    song.solo = solo;
    song.shared = always;
    song.order.forEach(function (i, n) {
      for (var b = 0; b < song.sections[i].length && song.bars.length < MOST_BARS; b++)
        song.bars.push({ section: i, bar: b, place: n });
    });
    if (song.tempoLine || song.tempoBars || song.pickup)
      // these go over the whole song, so a bar has to know which one it is
      song.bars.forEach(function (b, i) {
        b.at = i;
      });
    song.events = Math.min(total, MOST_EVENTS);
    return song;
  }

  // ---- time. A bar with one tempo is as simple as ever; everything else goes through its clock.

  function own(song, where, names) {
    // the part, if it says something about this itself, or the song
    var s = song.sections[where.section];
    return names.some(function (n) {
      return s[n] !== undefined;
    })
      ? s
      : song;
  }
  function clock(song, where) {
    // null for a plain bar, or { beats: quarter notes, tempo: on average, seconds, at(x): seconds from the start of the bar }
    var s = song.sections[where.section],
      bar = where.bar || 0,
      key = where.section + '/' + bar + '/' + (where.at === undefined ? '' : where.at);
    if (has(song.clocks, key)) return song.clocks[key];
    var tempo = own(song, where, ['tempo', 'free']),
      metre = own(song, where, ['beats', 'beatsBars', 'pickup']),
      whole = tempo === song,
      stops = [],
      out = null,
      beats,
      pieces,
      length = whole ? song.bars.length : s.length;
    (s.all || []).forEach(function (t) {
      if (!t.bars.length || !heard(song, t)) return;
      t.bars[bar % t.bars.length].forEach(function (e) {
        if (e.how && e.how.pause) stops.push([e.t + e.d, e.how.pause]);
      });
    });
    if (tempo.tempoLine || tempo.tempoBars || tempo.free || metre.beatsBars || metre.pickup || stops.length) {
      beats = metre.beatsBars ? metre.beatsBars[bar % metre.beatsBars.length].q : metre.beats === undefined ? song.beats : metre.beats;
      if (metre.pickup && !bar && (metre !== song || !where.at)) beats = metre.pickup;
      var n = whole && where.at !== undefined ? where.at : bar,
        flat = tempo.tempo === undefined ? song.tempo : tempo.tempo;
      pieces = [[0, 1, flat, flat]];
      if (tempo.tempoLine) {
        // cut finely enough that the points on the way fall where they should
        var v = tempo.tempoLine,
          cuts = [0, 1];
        if (v.path)
          v.path.forEach(function (p) {
            var x = p[0] * (v.path.bars ? 1 : length) - n;
            if (x > 0 && x < 1) cuts.push(x);
          });
        cuts.sort(function (a, b) {
          return a - b;
        });
        pieces = [];
        for (var i = 1; i < cuts.length; i++)
          pieces.push([cuts[i - 1], cuts[i], along(v, (n + cuts[i - 1]) / length, length), along(v, (n + cuts[i]) / length, length)]);
      } else if (tempo.tempoBars) pieces = tempo_steps(tempo.tempoBars, n, flat);
      out = clockwork(beats, pieces, tempo.free, stops);
      out.metre = metre.beatsBars ? metre.beatsBars[bar % metre.beatsBars.length] : null;
    }
    return (song.clocks[key] = out);
  }
  function tempo_steps(bars, n, now) {
    // a tempo for every step; the last one stays when the line is over
    var pieces = [];
    bars.slice(0, n + 1).forEach(function (b, i) {
      b.forEach(function (v, k) {
        if (i === n) pieces.push([k / b.length, (k + 1) / b.length, v ? v[0] : now, v ? v[1] : now]);
        if (v) now = v[1];
      });
    });
    return pieces.length ? pieces : [[0, 1, now, now]];
  }
  function clockwork(beats, pieces, free, stops) {
    function part(p, x) {
      // seconds from the start of a piece to x; the tempo goes evenly from one value to the other
      var q = beats * (x - p[0]),
        rate = (p[3] - p[2]) / (beats * (p[1] - p[0]));
      return Math.abs(rate) < 1e-9 ? (q * 60) / p[2] : (60 / rate) * Math.log(1 + (rate * q) / p[2]);
    }
    stops = stops
      .sort(function (a, b) {
        return a[0] - b[0];
      })
      .filter(function (s, i, all) {
        // lines that stop at the same place stop once, for the longest of them
        return !all.some(function (o, k) {
          return Math.abs(o[0] - s[0]) < 1e-6 && (o[1] > s[1] || (o[1] === s[1] && k < i));
        });
      });
    function base(x) {
      if (free) return free * x;
      var sum = 0;
      for (var i = 0; i < pieces.length; i++) {
        if (x <= pieces[i][1] || i === pieces.length - 1) return sum + (x > pieces[i][1] ? part(pieces[i], pieces[i][1]) + ((x - pieces[i][1]) * beats * 60) / pieces[i][3] : part(pieces[i], x));
        sum += part(pieces[i], pieces[i][1]);
      }
    }
    function speed(x) {
      for (var i = 0; i < pieces.length - 1 && pieces[i][1] < x; i++);
      return free ? (beats * 60) / free : pieces[i][2] + ((pieces[i][3] - pieces[i][2]) * (Math.min(x, pieces[i][1]) - pieces[i][0])) / (pieces[i][1] - pieces[i][0]);
    }
    function at(x) {
      var s = base(x);
      stops.forEach(function (p) {
        if (x >= Math.min(1, p[0]) - 1e-6) s += (p[1] * 60) / speed(Math.min(1, p[0]));
      });
      return s;
    }
    var all = at(1);
    return { beats: beats, tempo: free ? (beats * 60) / free : (beats * 60) / base(1), seconds: all, at: at, speed: speed };
  }
  function of(song, where, name) {
    if (name === 'beats' || name === 'tempo') {
      var c = clock(song, where);
      if (c) return c[name];
    }
    var s = song.sections[where.section];
    return s[name] === undefined ? song[name] : s[name];
  }
  function barSeconds(song, where) {
    var w = where || song.bars[0] || { section: 0 },
      c = clock(song, w);
    return c ? c.seconds : (of(song, w, 'beats') * 60) / of(song, w, 'tempo');
  }
  function seconds(song) {
    return song.bars.reduce(function (n, b) {
      return n + barSeconds(song, b);
    }, 0);
  }
  function partSeconds(song, i) {
    // how long a part is, the first time it is played
    var all = song.bars.filter(function (b) {
        return b.section === i;
      }),
      sum = 0;
    if (!all.length) return barSeconds(song, { section: i }) * song.sections[i].length;
    all.forEach(function (b) {
      if (b.place === all[0].place) sum += barSeconds(song, b);
    });
    return sum;
  }
  function swung(swing, beats, t) {
    // moves the off-beats a little later
    if (!swing) return t;
    var x = t * beats,
      beat = Math.floor(x + 1e-9),
      p = x - beat,
      mid = 0.5 + swing / 100 / 6;
    return (beat + (p < 0.5 ? (p / 0.5) * mid : mid + ((p - 0.5) / 0.5) * (1 - mid))) / beats;
  }
  function dice(n) {
    // the same number for the same place, so a song is the same each time it is saved
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function heard(song, t, bar) {
    // bar: which bar of the part, for lines that play only once
    if (t.words.once && bar !== undefined && !t.loop && bar >= t.bars.length) return false;
    return !t.words.mute && (!song.solo || !!t.words.solo);
  }
  function swing(song, where, t) {
    // where a step really stands in its bar, with swing
    var amount = of(song, where, 'swing'),
      beats = of(song, where, 'beats');
    return swung(amount, of(song, where, 'swingUnit') === 16 ? beats * 2 : beats, t);
  }
  function looped(song, where, t) {
    // the steps of a line that runs on its own that start in this bar; t and d are parts of the bar, first is without dashes
    var before = 0,
      beats = of(song, where, 'beats'),
      size = t.loop.size * t.loop.unit,
      out = [],
      i,
      round;
    for (i = 0; i < where.bar; i++) before += of(song, { section: where.section, bar: i, at: where.at === undefined ? undefined : where.at - where.bar + i }, 'beats');
    for (round = Math.floor(before / size + 1e-9); round * size < before + beats - 1e-9 && out.length < 4000 && !(round && t.words.once); round++)
      t.loop.events.forEach(function (e, index) {
        var q = round * size + e.t * t.loop.unit - before;
        if (q < -1e-9 || q >= beats - 1e-9) return;
        var c = {};
        Object.keys(e).forEach(function (k) {
          c[k] = e[k];
        });
        c.t = Math.max(0, q / beats);
        c.d = (e.d * t.loop.unit) / beats;
        c.first = e.held.length ? e.held[0][1] - e.t : e.d;
        c.index = index + round * t.loop.events.length;
        out.push(c);
      });
    return out;
  }
  function barEvents(song, where, tick) {
    // everything that starts in one bar, in seconds
    var sec = barSeconds(song, where),
      time = clock(song, where),
      beats = of(song, where, 'beats'),
      tempo = of(song, where, 'tempo'),
      groove = of(song, where, 'groove'),
      s = song.sections[where.section],
      out = [],
      seen = {};
    function place(x) {
      return time ? time.at(x) : x * sec;
    }
    s.all.forEach(function (t) {
      var key = where.section + '/' + t.sound + (t.drum || ''),
        w = t.words;
      seen[key] = (seen[key] || 0) + 1;
      key += '/' + seen[key];
      if ((!t.bars.length && !t.loop) || !heard(song, t, where.bar)) return;
      (t.loop ? looped(song, where, t) : t.bars[where.bar % t.bars.length]).forEach(function (e, index) {
        if (e.index !== undefined) index = e.index;
        var luck = (tick || 0) * 977 + t.id * 131 + index * 7 + song.seed * 7919;
        if (e.chance < 100 && dice(luck) * 100 >= e.chance) return;
        if (
          e.picks &&
          e.picks.some(function (p) {
            // [which choice, which of its options this step belongs to, how many there are]
            return Math.floor(dice((tick || 0) * 977 + p[0] * 389 + 53 + (e.index === undefined ? 0 : Math.floor(e.index / t.loop.events.length) * 61) + song.seed * 7919) * p[2]) !== p[1];
          })
        )
          return;
        var a = place(swing(song, where, e.t)),
          b = e.d <= 1 - e.t + 1e-9 ? place(swing(song, where, e.t + e.d)) : place(e.t + e.d),
          on = Math.abs(e.t * beats - Math.round(e.t * beats)) < 1e-6,
          loose = (t.knobs.human || [0])[0] / 100,
          vel = e.vel * (w.quiet || w.soft ? 0.5 : 1) * (w.loud ? 1.5 : 1);
        if (t.knobs.dynamics) vel *= along(t.knobs.dynamics, (where.bar + e.t) / s.length, s.length) / 100;
        if (groove || t.knobs.late) {
          var off = ((t.knobs.late || [0])[0] + (groove ? groove[Math.floor(e.t * beats * 4 + 1e-6) % groove.length] : 0)) / 1000;
          off = Math.max(-a, off);
          a += off;
          b = Math.max(a + 0.01, b + off);
        }
        if (loose) {
          b += 0.0001;
          a = Math.max(0, Math.min(sec - 0.001, a + (dice(luck + 3) - 0.35) * loose * 0.045));
          b = Math.max(a + 0.02, b);
          vel *= 1 - dice(luck + 5) * loose * 0.6;
        }
        var worded = false;
        function add(at, len, note, more, v) {
          var o = {
            at: at,
            len: Math.min(more.cut ? 600 : 40, w.short ? Math.min(len, 0.12) : len),
            note: note,
            sound: t.sound,
            track: key,
            id: t.id,
            vel: vel * v,
            pitch: e.pitch,
            back: e.back,
          };
          if (e.word && !more.drum) {
            if (!worded) o.word = e.word;
            if (t.sound === 'singer') o.vowel = vowel(e.word.text);
          }
          worded = true;
          if (e.notes.length > 1) o.of = e.notes.length; // how many notes of a chord share its loudness
          if (t.felt) {
            // how hard it is played, which changes the colour too, and one of three takes, so that repeats are not all the same
            o.hard = (vel * v * (w.arp ? 1 : Math.sqrt(e.notes.length || 1))) / ((w.quiet || w.soft ? 0.5 : 1) * (w.loud ? 1.5 : 1));
            o.take = Math.floor(at * 97) % 3;
          }
          Object.keys(more).forEach(function (k) {
            o[k] = more[k];
          });
          out.push(o);
        }
        if (e.how) return played(e, a, b, tempo, on, t, add);
        e.drums.forEach(function (d) {
          add(
            a,
            DRUMS[d] === 2 ? b - a : d === 'open' ? 0.5 : 0.1,
            0,
            { drum: d, kit: t.kit, step: b - a },
            (d === 'hat' || d === 'shaker') && !on ? 0.7 : 1
          );
        });
        e.slices.forEach(function (n) {
          add(a, b - a, 0, { slice: n, pieces: (t.knobs.slices || [16])[0], kit: t.kit }, 1);
        });
        if (w.arp && e.notes.length > 1) {
          var gap = 60 / tempo / (w.fast ? 4 : 2),
            n = Math.max(1, Math.min(256, Math.round((b - a) / gap))),
            up = e.notes.concat(e.notes[0] + 12);
          for (var k = 0; k < n; k++) add(a + ((b - a) * k) / n, (b - a) / n, up[k % up.length], {}, k % 2 ? 0.8 : 1);
        } else
          e.notes.forEach(function (n) {
            add(a, b - a, n, e.to === null ? {} : { to: n + e.to - e.notes[0] }, 1 / Math.sqrt(e.notes.length));
          });
      });
    });
    return out;
  }
  function vowel(word) {
    // the vowel that is held when a word is sung, as far as spelling tells
    var w = word.toLowerCase().replace(/[^a-z]/g, ''),
      m = /[aeiouy]+/g,
      hit,
      last = '';
    if (!/[aeiouy]/.test(w)) return /[mn]/.test(w) ? 'm' : 'a';
    while ((hit = m.exec(w))) {
      if (hit[0] === 'e' && last && hit.index + 1 === w.length) break; // the silent e at the end
      if (hit[0] === 'y' && hit.index === 0) continue;
      last = last || hit[0];
    }
    if (/^(ee|ea|ie|y|ey|i)$/.test(last)) return 'i';
    if (/^(oo|ou|u|ew|ue|ui)$/.test(last)) return 'u';
    if (/^(oa|ow|au|aw|o|oe|oh)$/.test(last)) return 'o';
    if (/^(ai|ay|ei|e|eh|ae)$/.test(last)) return 'e';
    return last[0] === 'o' ? 'o' : last[0] === 'e' ? 'e' : 'a';
  }
  function played(e, a, b, tempo, on, t, add) {
    // a step with words in brackets, or on a line that is played in its own way
    var h = e.how,
      len = b - a,
      force = (h.force === undefined ? 1 : h.force) * (h.accent ? 1.35 : 1),
      play = {},
      many = e.notes.length,
      share = 1 / Math.sqrt(many || 1),
      again = h.tremolo ? Math.max(1, Math.min(128, Math.round(len / ((240 * h.tremolo) / tempo)))) : 1,
      k;
    if (h.staccato) len *= 0.5;
    e.drums.forEach(function (d) {
      for (var i = 0; i < again; i++)
        add(
          a + ((b - a) * i) / again,
          DRUMS[d] === 2 ? (b - a) / again : d === 'open' ? 0.5 : 0.1,
          0,
          { drum: d, kit: t.kit, step: (b - a) / again },
          ((d === 'hat' || d === 'shaker') && !on ? 0.7 : 1) * force * (i % 2 ? 0.8 : 1)
        );
    });
    e.slices.forEach(function (n) {
      var more = { slice: n, pieces: (t.knobs.slices || [16])[0], kit: t.kit };
      if (h.from || h.until || h.stretch || h.fit) more.cut = [h.from || 0, h.until || 0, h.fit ? 0 : h.stretch || 100];
      if (h.whole && !more.cut) more.cut = [0, 0, 100];
      add(a, h.whole ? 600 : len, 0, more, force);
    });
    if (!many) return;
    if (h.harmonic) play.touch = 'harmonic';
    if (h.palm) play.touch = 'palm';
    if (h.legato) {
      play.touch = 'legato';
      len += 0.05;
    }
    if (h.vibrato) play.vibrato = [h.vibrato * 1.2, 5.6, Math.min(0.25, len * 0.3)];
    if (h.shake) play.vibrato = [130, 3.2, 0];
    if (h.swell) play.swell = h.swell;
    function curve(points) {
      play.curve = (play.curve || []).concat(points);
    }
    if (h.scoop) curve([[0, -2], [Math.min(0.12, len * 0.4), 0]]);
    if (h.slide) curve([[0, h.slide[0] - e.notes[0]], [Math.min(0.22, len * 0.5), 0]]);
    if (h.bend) {
      curve([[Math.min(0.05, len * 0.1), 0], [Math.min(0.3, len * 0.4), h.bend[0]]]);
      if (h.bend[1]) curve([[len * 0.6, h.bend[0]], [len * 0.85, 0]]);
    }
    if (h.fall) curve([[len * 0.6, 0], [len, -7]]);
    if (e.to !== null) curve([[len * 0.35, 0], [len * 0.65, e.to - e.notes[0]]]);

    function one(at, long, note, v, plain, i) {
      // plain: without the slides and trembling, for the quick notes around a main note
      var p = plain ? (play.touch ? { touch: play.touch } : null) : play;
      add(at + (i || 0), Math.max(0.02, long - (i || 0)), h.harmonic ? note + 12 : note, p && Object.keys(p).length ? { play: p } : {}, v * share * force);
    }
    var top = e.notes[many - 1],
      up = h.near ? h.near[0] : 2,
      down = h.near ? h.near[1] : -2,
      start = 0,
      quick = [];
    if (h.trill !== undefined) {
      if (h.trill) up = h.trill;
      var n = Math.max(2, Math.min(200, Math.round((b - a) * 13)));
      n += n % 2 ? 0 : 1; // ends on the note itself
      for (k = 0; k < n; k++) one(a + ((b - a) * k) / n, ((b - a) / n) * 1.1, top + (k % 2 ? up : 0), k % 2 ? 0.85 : 1, true);
      e.notes.slice(0, -1).forEach(function (note) {
        one(a, len, note, 1);
      });
      return;
    }
    if (h.grace) quick = h.grace;
    else if (h.mordent) quick = [top, top + down];
    else if (h.turn) quick = [top + up, top, top + down];
    if (quick.length) {
      start = Math.min(0.085, (b - a) / (quick.length + 2));
      quick.forEach(function (note, i) {
        one(a + start * i, start * 1.05, note, 0.8, true);
      });
      start *= quick.length;
    }
    if (t.words.arp && many > 1 && again === 1) again = Math.max(1, Math.min(256, Math.round((b - a) / (60 / tempo / (t.words.fast ? 4 : 2)))));
    else if (again > 1) {
      for (k = 0; k < again; k++)
        e.notes.forEach(function (note) {
          one(a + ((b - a) * k) / again, ((b - a) / again) * 1.05, note, k % 2 ? 0.8 : 1, false);
        });
      return;
    }
    if (t.words.arp && many > 1) {
      var ladder = e.notes.concat(e.notes[0] + 12);
      for (k = 0; k < again; k++) add(a + ((b - a) * k) / again, len / again, ladder[k % ladder.length], Object.keys(play).length ? { play: play } : {}, (k % 2 ? 0.8 : 1) * force);
      return;
    }
    e.notes.forEach(function (note, i) {
      var wait = 0;
      if (h.strum && many > 1) wait = Math.min(Math.abs(h.strum), (len * 0.5) / many) * (h.strum > 0 ? i : many - 1 - i);
      one(a + start, len - start, note, 1, false, wait);
    });
  }
  function lit(song, where, t) {
    // the words that sound at a moment (0 to 1) in a bar
    var out = [];
    song.sections[where.section].all.forEach(function (tr) {
      var n = tr.bars.length;
      if (tr.loop && heard(song, tr)) {
        var beats = of(song, where, 'beats');
        looped(song, where, tr).forEach(function (e) {
          if (t >= e.t && t < e.t + (e.first * tr.loop.unit) / beats) out.push([e.start, e.end]);
        });
      }
      if (!n || !heard(song, tr)) return;
      var bar = where.bar % n;
      tr.bars[bar].forEach(function (e) {
        var len = e.held.length ? e.held[0][1] - e.t + (e.held[0][0] > bar ? 1 : 0) : e.d;
        if (t >= e.t && t < e.t + len) out.push([e.start, e.end]);
      });
      tr.bars.forEach(function (b) {
        b.forEach(function (e) {
          e.held.forEach(function (h) {
            if (h[0] === bar && t >= h[1] && t < h[1] + h[2]) out.push([h[3], h[4]]);
          });
        });
      });
    });
    return out;
  }
  return {
    VERSION: VERSION,
    MOST_BARS: MOST_BARS,
    MOST_EVENTS: MOST_EVENTS,
    MOST_STEPS: MOST_STEPS,
    SOUNDS: SOUNDS,
    GROUPS: GROUPS,
    FRESH: FRESH,
    HANDS: HANDS,
    DRUMS: DRUMS,
    KITS: KITS,
    WORDS: WORDS,
    KNOBS: KNOBS,
    MASTER: MASTER,
    BUS: BUS,
    FILTERS: FILTERS,
    busAt: busAt,
    MAKE: MAKE,
    CHORDS: CHORDS,
    WAVES: WAVES,
    has: has,
    SCALES: SCALES,
    TUNINGS: TUNINGS,
    CYCLES: CYCLES,
    HOW: HOW,
    FORCE: FORCE,
    value: value,
    along: along,
    swung: swung,
    swing: swing,
    clock: clock,
    looped: looped,
    partSeconds: partSeconds,
    pitches: pitches,
    read: read,
    of: of,
    barSeconds: barSeconds,
    seconds: seconds,
    barEvents: barEvents,
    lit: lit,
    heard: heard,
  };
}
