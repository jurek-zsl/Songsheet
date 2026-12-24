// Noctave: the reader. This file decides what the language means; docs/NOCTAVE.md explains it.
//
//   tempo 92
//   kick: x...x...x...x...
//   lead reverb 40 cut 400>6000: C4 E4 [G4 A4] - | Am
//   master: loud 60
//
// Score().read(text) gives the song, what is wrong with it (with places in the text), and marks for colouring.

function Score() {
  var VERSION = '1.0'; // of the language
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
    // these last as long as the step does
    riser: 2,
    faller: 2,
    impact: 2,
    zap: 2,
    vinyl: 2,
    rain: 2,
  };
  var KITS = {
    808: 'Long, round and electronic',
    909: 'House and techno',
    break: 'An old funk record',
    trap: 'Sharp and modern',
    dusty: 'Soft and worn',
    hard: 'Distorted',
  };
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
    duck: [0, 100, 0, 1, 'Makes room for every kick'],
    wobble: ['rate', 'Opens and closes cut in time: 1/8'],
    gate: ['rate', 'Chops the sound in time: 1/16'],
    attack: [0, 5000, -1, 0, 'How slowly a note starts, in thousandths of a second'],
    release: [0, 8000, -1, 0, 'How slowly it ends'],
    transpose: [-48, 48, 0, 0, 'Moves every note by half steps'],
    human: [0, 100, 0, 0, 'Small mistakes in time and loudness'],
    slices: [2, 64, 16, 0, 'How many pieces a sample is cut in'],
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
  };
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
  var MOST_EVENTS = 20000,
    MOST_BARS = 1000,
    MOST_STEPS = 128;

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
    // '40', '-20', '200>4000' or '1/8>1/32' -> [from, to], or null
    var parts = w === undefined ? [] : w.split('>');
    if (!parts.length || parts.length > 2) return null;
    if (parts.length === 2 && spec[0] !== 'rate' && spec.length > 3 && !spec[3]) return null;
    parts = parts.map(function (p) {
      if (spec[0] === 'rate') return rate(p);
      if (!/^-?\d+(\.\d+)?$/.test(p)) return null;
      return +p >= spec[0] && +p <= spec[1] ? +p : null;
    });
    if (parts.indexOf(null) >= 0) return null;
    return [parts[0], parts[parts.length - 1]];
  }
  function wanted(name, spec) {
    if (spec[0] === 'rate') return 'Write ' + name + ' and a length such as 1/8 or 1/16.';
    return 'Write ' + name + ' and a number from ' + spec[0] + ' to ' + spec[1] + '.';
  }
  function euclid(hits, steps, turn) {
    // spreads hits over steps as evenly as they go
    var out = [],
      i;
    for (i = 0; i < steps; i++) out.push((((i + turn) * hits) % steps) + 0 < hits);
    return out;
  }

  function read(text) {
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
    };
    var always = [],
      section = null,
      play = null,
      count = 0,
      at = 0,
      total = 0,
      riffs = {},
      marked = {},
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
    function settings(words, from, knobs, into, others, places) {
      var re = /\S+/g,
        m,
        w,
        v,
        next;
      while ((m = re.exec(words))) {
        w = m[0].toLowerCase();
        var a = from + m.index,
          b = a + w.length;
        if (has(knobs, w)) {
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

    function track(name, words, body, from, spot) {
      var t = {
          sound: has(DRUMS, name) ? 'drums' : name,
          drum: has(DRUMS, name) ? name : null,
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
        sliced = name === 'chop' || has(song.samples, name);
      for (i = 0; i <= body.length; i++)
        if (i === body.length || body[i] === '|') {
          bars.push([start, i]);
          start = i + 1;
        }
      if (bars.length > 1 && !body.slice(bars[0][0], bars[0][1]).trim()) bars.shift();
      if (bars.length > 1 && !body.slice(bars[bars.length - 1][0], bars[bars.length - 1][1]).trim()) bars.pop();
      var last = null; // the note a dash makes longer

      // text is the line itself, or a riff; then place is where the riff's name stands
      function steps(text, a, b, t0, len, out, depth, place) {
        var list = [],
          i = a,
          j,
          w,
          m,
          level;
        if (work > MOST_EVENTS * 3) return;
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
            for (j = i + 1, level = 1; j < b && level; j++) {
              if (text[j] === '[') level++;
              if (text[j] === ']') level--;
            }
            if (level) {
              if (!place) bad(from + i, from + i + 1, 'This [ needs a ] in the same bar.');
              i++;
              continue;
            }
            w = /^\*(\d+)/.exec(text.slice(j, b));
            list.push({ a: i + 1, b: j - 1, group: true, times: w ? +w[1] : 1 });
            i = j + (w ? w[0].length : 0);
            continue;
          }
          for (j = i; j < b && !/[\s\[\]]/.test(text[j]); j++);
          w = text.slice(i, j);
          if (/^(?:[xXo](?:\*\d+[<>\/\\]*)?|[.\-]){2,}$/.test(w)) {
            // a grid: x..xo.x*3
            var cell = /[xXo](?:\*\d+[<>\/\\]*)?|[.\-]/g,
              c;
            while ((c = cell.exec(w))) list.push({ a: i + c.index, b: i + c.index + c[0].length });
          } else list.push({ a: i, b: j });
          i = j;
        }
        if (list.length > MOST_STEPS) {
          if (!place) bad(from + a, from + b, 'A bar can hold ' + MOST_STEPS + ' steps.');
          list.length = MOST_STEPS;
        }
        list.forEach(function (s, n) {
          if (++work > MOST_EVENTS * 3) return;
          var t1 = t0 + (len * n) / list.length,
            d = len / list.length,
            k,
            w,
            m;
          if (s.group) {
            if (depth > 4) {
              if (!place) bad(from + s.a, from + s.b, 'These brackets go too deep.');
              return;
            }
            var times = Math.max(1, Math.min(16, s.times));
            for (k = 0; k < times && total <= MOST_EVENTS; k++)
              steps(text, s.a, s.b, t1 + (d * k) / times, d / times, out, depth + 1, place);
            return;
          }
          w = text.slice(s.a, s.b);
          var A = place ? place[0] : from + s.a,
            B = place ? place[1] : from + s.b;
          if (has(riffs, w) && depth < 4) {
            if (!place) mark('section', A, B);
            steps(riffs[w], 0, riffs[w].length, t1, d, out, depth + 1, [A, B]);
            return;
          }
          if ((m = /^(.+)\((\d{1,2}),(\d{1,2})(?:,(\d{1,2}))?\)$/.exec(w))) {
            // kick(3,8): three kicks spread over eight steps
            if (!+m[3] || +m[3] > 64 || +m[2] > +m[3])
              return bad(A, B, 'Write how many hits and how many steps, such as (3,8).');
            euclid(+m[2], +m[3], +m[4] || 0).forEach(function (hit, i) {
              if (hit) word(m[1], A, B, t1 + (d * i) / m[3], d / m[3], out, !!place);
            });
            return;
          }
          word(w, A, B, t1, d, out, !!place);
        });
      }

      function word(w, A, B, t1, d, out, silent) {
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
          k;
        if (w === '.' || w === '_') {
          mark('rest', A, B);
          last = null;
          return;
        }
        if (/^-+$/.test(w)) {
          mark('rest', A, B);
          if (last) {
            last.d += d;
            last.held.push([out.bar, t1, d, A, B]);
          }
          return;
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
        while ((m = /(.)([!'~]|\?\d*|\^-?\d+)$/.exec(w))) {
          k = m[2];
          w = w.slice(0, -k.length);
          if (k === '!') vel *= 1.35;
          else if (k === "'") vel *= 0.45;
          else if (k === '~') back = true;
          else if (k[0] === '?') chance = Math.min(100, k.length > 1 ? +k.slice(1) : 50);
          else pitch = Math.max(-36, Math.min(36, +k.slice(1)));
        }
        if ((m = /^(.+)>([A-Ga-g][#b]?[0-6])$/.exec(w))) {
          w = m[1];
          to = pitches(m[2])[0];
        }
        var ok =
          w.length > 0 &&
          w.split('+').every(function (p) {
            var lower = p.toLowerCase(),
              n;
            if (lower === 'x' || p === 'o') {
              if (p === 'X') vel *= 1.35;
              if (p === 'o') vel *= 0.45;
              if (t.drum) drums.push(t.drum);
              else if (sliced) slices.push(-1);
              else return false;
              return true;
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
            n = t.sound === 'chop' ? null : pitches(p, t.sound);
            if (n) notes = notes.concat(n);
            return !!n;
          });
        if (!ok) {
          last = null;
          if (t.sound === 'drums') return bad(A, B, '"' + whole + '" is not a drum. Try ' + list(DRUMS) + '.');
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
        var move = (words.high ? 12 : 0) - (words.low ? 12 : 0) + (t.knobs.transpose || [0])[0];
        notes = notes
          .map(function (n) {
            return Math.max(0, Math.min(127, n + move));
          })
          .filter(function (n, i, all) {
            return all.indexOf(n) === i;
          });
        if (to !== null) to = Math.max(0, Math.min(127, to + move));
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
          out.push(last);
        }
      }
      bars.forEach(function (b, n) {
        t.places.push([from + b[0], from + b[1]]);
        var out = [],
          said = body.slice(b[0], b[1]).trim();
        out.bar = n;
        if (said === '%') {
          var i = from + body.indexOf('%', b[0]);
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
        } else if (total <= MOST_EVENTS) steps(body, b[0], b[1], 0, 1, out, 0, null);
        if (n >= MOST_BARS) {
          if (n === MOST_BARS) bad(from + b[0], from + b[1], 'A line can hold ' + MOST_BARS + ' bars.');
          return;
        }
        t.bars.push(out);
      });
      (section ? section.tracks : always).push(t);
    }

    // "sound growl2: saw x3 square detune 20 cut 200>2000 drive 40", or starting from a sound that is there
    function recipe(name, words, from) {
      var made = { waves: [], like: '' },
        voices = 0;
      settings(words, from, MAKE, made, function (w, a, b, only) {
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
        return false;
      });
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
      if (above && above.text.trim() && /^\s*\|/.test(line)) {
        above.text = above.text.replace(/\|(\s*)$/, ' $1');
        above.text += new Array(from - above.from - above.text.length + 1).join(' ') + line;
      } else lines.push({ from: from, text: line });
    });
    lines.forEach(function (whole) {
      var from = whole.from,
        line = whole.text,
        m,
        name,
        words,
        first;
      if (!line.trim()) return;
      var a = from + line.search(/\S/),
        b = from + line.replace(/\s+$/, '').length;
      if ((m = /^\s*(tempo|speed|swing|beats|volume)\s*:?\s*(\S*)\s*$/i.exec(line))) {
        name = m[1].toLowerCase().replace('speed', 'tempo');
        mark('word', a, a + m[1].length);
        var range = { tempo: [30, 300], swing: [0, 100], beats: [1, 12], volume: [0, 100] }[name],
          n = /^\d+(\.\d+)?$/.test(m[2]) ? +m[2] : NaN;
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
      if ((m = /^\s*\[([^\[\]|]+)\]\s*$/.exec(line))) {
        mark('section', a, b);
        name = m[1].trim();
        if (!name) return bad(a, b, 'Give this part a name.');
        if (
          song.sections.some(function (s) {
            return s.name.toLowerCase() === name.toLowerCase();
          })
        )
          bad(a, b, 'There are two parts called ' + name + '. Only the first one can be put in the play line.');
        song.sections.push((section = { name: name, tracks: [], start: a, end: b, master: {} }));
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
      if ((m = /^\s*(sound|sample)\s+([A-Za-z][\w-]*)\s*:?\s*(.*)$/i.exec(line)) && !/^\s*:/.test(m[3])) {
        name = m[2].toLowerCase();
        var rest = from + line.length - m[3].length;
        mark('word', a, a + m[1].length);
        mark('section', a + m[1].length + m[0].slice(a - from + m[1].length).search(/\S/), rest);
        if (
          has(SOUNDS, name) ||
          has(DRUMS, name) ||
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
        if (pitches(m[1]) || has(DRUMS, m[1].toLowerCase()) || /^[xXo]+$/.test(m[1]))
          return bad(a, a + m[1].length, '"' + m[1] + '" means something already. Try another name.');
        if (/\|/.test(m[2])) return bad(a, b, 'A riff is one bar or less, so leave out the |.');
        riffs[m[1]] = m[2];
        return;
      }
      m = /^\s*([A-Za-z][^:|\[\]]*?)\s*:/.exec(line);
      if (m) {
        name = /^\S+/.exec(m[1])[0].toLowerCase();
        words = { knobs: {}, kit: '' };
        var spot = { start: a, name: a + name.length, end: a + m[1].length, at: {} };
        first = a + name.length;
        if (!has(SOUNDS, name) && !has(DRUMS, name) && !has(song.sounds, name) && !has(song.samples, name))
          return bad(a, a + name.length, 'There is no sound called "' + name + '". Try ' + list(SOUNDS) + '.');
        mark('word', a, first);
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
          spot.at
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

    // put the parts in order
    if (!song.sections.length) {
      song.sections.push((section = { name: '', tracks: always, master: {} }));
      always = [];
    }
    if (play) {
      var re = /[^,\s]+/g,
        w,
        names = song.sections.map(function (s) {
          return s.name.toLowerCase();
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
        while (many-- && song.order.length < MOST_BARS) song.order.push(hit);
      }
    }
    if (!song.order.length)
      song.order = song.sections.map(function (s, i) {
        return i;
      });
    var solo = false;
    song.sections.forEach(function (s) {
      s.length = s.tracks.concat(s.tracks.length ? [] : always).reduce(function (n, t) {
        return Math.max(n, t.bars.length);
      }, 0);
      s.all = s.tracks.concat(always);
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
    song.events = Math.min(total, MOST_EVENTS);
    return song;
  }

  function of(song, where, name) {
    var s = song.sections[where.section];
    return s[name] === undefined ? song[name] : s[name];
  }
  function barSeconds(song, where) {
    var w = where || song.bars[0] || { section: 0 };
    return (of(song, w, 'beats') * 60) / of(song, w, 'tempo');
  }
  function seconds(song) {
    return song.bars.reduce(function (n, b) {
      return n + barSeconds(song, b);
    }, 0);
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
  function heard(song, t) {
    return !t.words.mute && (!song.solo || !!t.words.solo);
  }
  function barEvents(song, where, tick) {
    // everything that starts in one bar, in seconds
    var sec = barSeconds(song, where),
      beats = of(song, where, 'beats'),
      swing = of(song, where, 'swing'),
      tempo = of(song, where, 'tempo'),
      out = [],
      seen = {};
    song.sections[where.section].all.forEach(function (t) {
      var key = where.section + '/' + t.sound + (t.drum || ''),
        w = t.words;
      seen[key] = (seen[key] || 0) + 1;
      key += '/' + seen[key];
      if (!t.bars.length || !heard(song, t)) return;
      t.bars[where.bar % t.bars.length].forEach(function (e, index) {
        var luck = (tick || 0) * 977 + t.id * 131 + index * 7;
        if (e.chance < 100 && dice(luck) * 100 >= e.chance) return;
        var a = swung(swing, beats, e.t) * sec,
          b = e.d <= 1 - e.t + 1e-9 ? swung(swing, beats, e.t + e.d) * sec : (e.t + e.d) * sec,
          on = Math.abs(e.t * beats - Math.round(e.t * beats)) < 1e-6,
          loose = (t.knobs.human || [0])[0] / 100,
          vel = e.vel * (w.quiet || w.soft ? 0.5 : 1) * (w.loud ? 1.5 : 1);
        if (loose) {
          b += 0.0001;
          a = Math.max(0, Math.min(sec - 0.001, a + (dice(luck + 3) - 0.35) * loose * 0.045));
          b = Math.max(a + 0.02, b);
          vel *= 1 - dice(luck + 5) * loose * 0.6;
        }
        function add(at, len, note, more, v) {
          var o = {
            at: at,
            len: Math.min(40, w.short ? Math.min(len, 0.12) : len),
            note: note,
            sound: t.sound,
            track: key,
            id: t.id,
            vel: vel * v,
            pitch: e.pitch,
            back: e.back,
          };
          Object.keys(more).forEach(function (k) {
            o[k] = more[k];
          });
          out.push(o);
        }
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
  function lit(song, where, t) {
    // the words that sound at a moment (0 to 1) in a bar
    var out = [];
    song.sections[where.section].all.forEach(function (tr) {
      var n = tr.bars.length;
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
    DRUMS: DRUMS,
    KITS: KITS,
    WORDS: WORDS,
    KNOBS: KNOBS,
    MASTER: MASTER,
    MAKE: MAKE,
    CHORDS: CHORDS,
    WAVES: WAVES,
    has: has,
    value: value,
    swung: swung,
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
