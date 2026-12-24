// Songs in and out: MIDI files both ways, MusicXML out, and notes that were played on a keyboard into lines of text.
// Needs tables.js and reader.js. It never touches the sound.

function Exchange(score) {
  var PPQ = 480;
  // the sounds of the General MIDI list, by number
  var PROGRAMS = (
    'piano piano piano piano epiano epiano harpsichord clav celesta glockenspiel bell vibraphone marimba xylophone tubular koto ' +
    'organ organ organ organ organ accordion harmonica accordion nylon acoustic guitar guitar guitar metal metal guitar ' +
    'upright bass bass bass slap slap bass bass violin viola cello contrabass strings pizzicato harp timpani ' +
    'violins strings synthstrings synthstrings choir choir choir stab trumpet trombone tuba trumpet horn brass brass brass ' +
    'sax sax sax sax oboe oboe bassoon clarinet piccolo flute recorder flute flute shakuhachi flute flute ' +
    'lead lead lead lead lead lead lead lead pad pad pad pad pad pad pad pad ' +
    'glass glass glass glass glass glass glass glass sitar banjo shamisen koto kalimba bagpipe erhu oboe ' +
    'glockenspiel agogo steelpan woodblock taiko tom tom faller pluck pad pad pad pad pad pad impact'
  ).split(' ');
  // and the other way, where the first match above is not the best one
  var NUMBERS = {
    bass: 33, sub: 38, boom: 38, reese: 38, growl: 38, acid: 38, guitar: 27, metal: 30, twelve: 25, mandolin: 25, pluck: 25, oud: 24, kora: 46, mallet: 12, saron: 14, bonang: 14,
    gender: 11, gong: 14, balafon: 12, strings: 48, violins: 48, cellos: 48, horns: 60, brass: 61, choir: 52, singer: 53, flute: 73, ney: 77, duduk: 71, lead: 81, supersaw: 81, stab: 62, hoover: 87, chip: 80,
    pad: 89, glass: 98, sax: 65, bell: 10, organ: 16, epiano: 4, synthstrings: 50, trumpet: 56, oboe: 68, accordion: 21, koto: 107,
  };
  var STROKES = {
    kick: 36, snare: 38, hat: 42, open: 46, clap: 39, tom: 47, rim: 37, shaker: 82, crash: 49, ride: 51, cowbell: 56, conga: 63, snap: 39, tamb: 54, clave: 75, woodblock: 76, agogo: 67, triangle: 81,
    timbale: 65, bongo: 60, surdo: 41, maracas: 70, cabasa: 69, guiro: 73, cuica: 79, splash: 55, china: 52,
  };
  var HITS = { 35: 'kick', 40: 'snare', 41: 'tom', 43: 'tom', 44: 'hat', 45: 'tom', 48: 'tom', 50: 'tom', 53: 'ride', 57: 'crash', 59: 'ride', 61: 'bongo', 62: 'conga', 64: 'conga', 66: 'timbale', 68: 'agogo', 74: 'guiro', 77: 'woodblock', 78: 'cuica', 80: 'triangle' };
  Object.keys(STROKES).forEach(function (k) {
    if (!HITS[STROKES[k]]) HITS[STROKES[k]] = k;
  });
  var LOW = { dum: 1, dha: 1, dhin: 1, ge: 1, bass: 1, don: 1, lo: 1 };
  function hit(drum) {
    var two = drum.split('/');
    if (two.length > 1) return LOW[two[1]] ? 64 : two[1] === 'slap' || two[1] === 'sak' ? 62 : 63;
    return STROKES[drum];
  }
  function program(song, sound) {
    var own = song.sounds[sound];
    if (own && own.like) sound = own.like;
    if (NUMBERS[sound] !== undefined) return NUMBERS[sound];
    var n = PROGRAMS.indexOf(sound);
    return n < 0 ? (own ? 81 : 0) : n;
  }
  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }

  // ---- where everything is: a map from seconds to quarter notes, exact at the bars and close to exact inside them

  function lay(song) {
    var points = [[0, 0]],
      bars = [],
      sec = 0,
      q = 0;
    song.bars.forEach(function (where) {
      var time = score.clock(song, where),
        long = score.barSeconds(song, where),
        beats = score.of(song, where, 'beats'),
        i,
        n = time ? Math.max(4, Math.ceil(beats * 4)) : 1,
        q0 = q,
        at = 0,
        next,
        step;
      for (i = 1; i <= n; i++) {
        next = i === n ? long : time.at(i / n);
        step = beats / n;
        // where time stands still, the bar gets longer instead of the tempo falling under what a file can say
        if ((next - at) / step > 14) step = (next - at) / 14;
        q += step;
        at = next;
        points.push([sec + at, q]);
      }
      bars.push({ where: where, sec: sec, q: q0, beats: q - q0, plain: Math.abs(q - q0 - beats) < 1e-9 });
      sec += long;
    });
    return {
      points: points,
      bars: bars,
      q: function (s) {
        var a = 0,
          b = points.length - 1,
          m;
        if (b < 1) return s * 2;
        while (b - a > 1) {
          m = (a + b) >> 1;
          if (points[m][0] <= s) a = m;
          else b = m;
        }
        return points[a][1] + ((s - points[a][0]) * (points[b][1] - points[a][1])) / (points[b][0] - points[a][0]);
      },
    };
  }
  function metre(beats) {
    for (var d = 4; d <= 32; d *= 2) if (Math.abs((beats * d) / 4 - Math.round((beats * d) / 4)) < 1e-6) return [Math.round((beats * d) / 4), d];
    return [Math.max(1, Math.round(beats * 8)), 32];
  }

  // ---- out: MIDI

  function semis(play, t) {
    var c = play.curve,
      x = 0,
      i;
    if (c) {
      for (i = 0; i < c.length && c[i][0] < t; i++);
      if (!i) x = c[0][0] > 0 && c[0][1] ? 0 : c[0][1];
      else if (i === c.length) x = c[i - 1][1];
      else x = c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (0.5 - 0.5 * Math.cos((Math.PI * (t - c[i - 1][0])) / Math.max(1e-6, c[i][0] - c[i - 1][0])));
    }
    if (play.vibrato && t > play.vibrato[2]) x += (play.vibrato[0] / 100) * Math.min(1, (t - play.vibrato[2]) / 0.25) * Math.sin(2 * Math.PI * play.vibrato[1] * (t - play.vibrato[2]));
    return x;
  }
  function toMidi(text, files) {
    // { bytes, left: the names of lines that MIDI cannot hold }
    var song = score.read(text, files),
      map = lay(song),
      lines = {},
      order = [],
      left = {},
      head = [];
    function tick(q) {
      return Math.max(0, Math.round(q * PPQ));
    }
    function line(name, sound) {
      if (!lines[name]) {
        lines[name] = { name: name, sound: sound, notes: [], texts: [], turns: [], bent: 0 };
        order.push(lines[name]);
      }
      return lines[name];
    }
    // tempo, bars and parts
    var was = 0;
    map.points.slice(1).forEach(function (p, i) {
      var a = map.points[i],
        us = Math.round(((p[0] - a[0]) / (p[1] - a[1])) * 1e6);
      us = clamp(us, 1000, 0xffffff);
      if (us !== was) head.push([tick(a[1]), 1, [255, 81, 3, us >> 16, (us >> 8) & 255, us & 255]]);
      was = us;
    });
    var sign = '',
      place = -1;
    map.bars.forEach(function (b) {
      var m = metre(b.beats),
        s = song.sections[b.where.section];
      if (m.join() !== sign) head.push([tick(b.q), 0, [255, 88, 4, m[0], Math.log2(m[1]), 24, 8]]);
      sign = m.join();
      if (b.where.place !== place && s.name) head.push([tick(b.q), 0, meta(6, s.name)]);
      place = b.where.place;
    });
    map.bars.forEach(function (b, n) {
      var s = song.sections[b.where.section],
        byId = {},
        events = score.barEvents(song, b.where, n);
      s.all.forEach(function (t) {
        byId[t.id] = t;
      });
      var seen = {};
      events.forEach(function (e) {
        var t = byId[e.id],
          vel = clamp(Math.round(80 * Math.pow(e.vel * (e.drum ? 1 : Math.sqrt(e.of || 1)), 0.7)), 1, 127),
          at = b.sec + e.at,
          l,
          key;
        if (e.slice !== undefined || song.samples[e.sound] !== undefined) {
          left[e.sound] = 1;
          return;
        }
        if (e.drum) {
          key = hit(e.drum);
          if (!key) left[e.drum] = 1;
          else line('drums', 'drums').notes.push({ a: at, b: at + 0.08, n: key, v: vel });
          return;
        }
        l = e.track.split('/').slice(1);
        l = line(l[0] + (l[1] === '1' ? '' : ' ' + l[1]), e.sound);
        if (!seen[l.name]) {
          seen[l.name] = 1;
          knobs(l, t, s, b);
        }
        var play = e.play || {},
          note = e.note + (e.pitch || 0);
        if (e.to) play = { curve: [[0, 0], [e.len * 0.25, 0], [e.len * 0.85, e.to - e.note]], vibrato: play.vibrato };
        l.notes.push({ a: at, b: at + e.len, n: note, v: vel, play: play.curve || play.vibrato ? play : null });
        if (e.word && e.word.text && !e.word.held) l.texts.push([at, e.word.text + (e.word.more ? '-' : '')]);
      });
    });
    function knobs(l, t, s, b) {
      // how loud, where and in how much room, as far as a player knows these
      var j,
        x,
        v,
        now = [7, 10, 91].map(function () {
          return null;
        });
      for (j = 0; j < 8; j++) {
        x = (b.where.bar + j / 8) / s.length;
        [['volume', 100, 7], ['pan', 0, 10], ['reverb', 25, 91]].forEach(function (k, i) {
          var spec = t.knobs[k[0]];
          v = spec ? score.along(spec, x, s.length) : k[1];
          if (i === 1 && !spec) v = t.words.left ? -60 : t.words.right ? 60 : 0;
          v = i === 1 ? 64 + v * 0.63 : i ? v * 1.27 : v;
          v = clamp(Math.round(v), 0, 127);
          if (v !== now[i] && v !== (l.now || [])[i]) l.turns.push([b.q + (b.beats * j) / 8, k[2], v]);
          now[i] = v;
        });
        l.now = now.slice();
      }
    }

    // a line whose notes stand between the keys, or slide, gets a channel for every note that sounds at the same time
    var free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15],
      need = 0;
    order.forEach(function (l) {
      if (l.sound === 'drums') return;
      l.bent = l.notes.some(function (n) {
        return n.play || Math.abs(n.n - Math.round(n.n)) > 0.001;
      });
      l.notes.sort(function (a, b) {
        return a.a - b.a;
      });
      l.many = 1;
      if (l.bent) {
        var ends = [];
        l.notes.forEach(function (n) {
          for (var i = 0; i < ends.length && ends[i] > n.a - 0.05; i++);
          if (i > 14) {
            i = 0;
            ends.forEach(function (x, j) {
              if (x < ends[i]) i = j;
            });
          }
          ends[i] = n.b;
          n.c = i;
        });
        l.many = ends.length;
      }
      need += l.many;
    });
    var next = 0,
      tracks = [head];
    order.forEach(function (l) {
      var out = [[0, 0, meta(3, l.name)]],
        chans = [],
        range = 2,
        i,
        now = {};
      if (l.sound === 'drums') chans = [9];
      else for (i = 0; i < l.many; i++) chans.push(need <= 15 ? free[next++] : l.many > 1 ? free[i] : free[next++ % 15]);
      l.notes.forEach(function (n) {
        if (n.play && n.play.curve)
          n.play.curve.forEach(function (c) {
            if (Math.abs(c[1]) + 1 > range) range = Math.min(48, Math.ceil(Math.abs(c[1]) + 1));
          });
      });
      chans.forEach(function (c) {
        if (c !== 9) out.push([0, 1, [192 | c, program(song, l.sound)]]);
        if (l.bent) [[101, 0], [100, 0], [6, range], [38, 0]].forEach(function (x) { out.push([0, 1, [176 | c, x[0], x[1]]]); });
        l.turns.forEach(function (x) {
          out.push([tick(x[0]), 1, [176 | c, x[1], x[2]]]);
        });
      });
      function turn(at, c, by) {
        var x = clamp(Math.round(8192 + (by / range) * 8192), 0, 16383);
        if (now[c] === x) return;
        now[c] = x;
        out.push([at, 2, [224 | c, x & 127, x >> 7]]);
      }
      l.texts.forEach(function (x) {
        out.push([tick(map.q(x[0])), 2, meta(5, x[1])]);
      });
      l.notes.forEach(function (n) {
        var c = chans[l.bent ? n.c : 0],
          key = clamp(Math.round(n.n), 0, 127),
          a = tick(map.q(n.a)),
          b = Math.max(a + 1, tick(map.q(n.b)));
        if (l.bent) {
          turn(a, c, n.n - key + (n.play ? semis(n.play, 0) : 0));
          if (n.play) for (var t = 0.01; t < n.b - n.a; t += 0.01) turn(tick(map.q(n.a + t)), c, n.n - key + semis(n.play, t));
        }
        out.push([a, 3, [144 | c, key, n.v]]);
        out.push([b, l.bent ? 1.5 : 1.5, [128 | c, key, 64]]);
      });
      tracks.push(out);
    });

    // the bytes
    var parts = tracks.map(function (list) {
        var bytes = [],
          at = 0;
        list
          .map(function (e, i) {
            return [e[0], e[1], i, e[2]];
          })
          .sort(function (a, b) {
            return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
          })
          .forEach(function (e) {
            size(bytes, e[0] - at);
            at = e[0];
            for (var i = 0; i < e[3].length; i++) bytes.push(e[3][i]);
          });
        bytes.push(1, 255, 47, 0);
        return bytes;
      }),
      all = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, 0, parts.length, PPQ >> 8, PPQ & 255],
      total =
        14 +
        parts.reduce(function (n, p) {
          return n + 8 + p.length;
        }, 0),
      out = new Uint8Array(total),
      p = 14;
    out.set(all);
    parts.forEach(function (b) {
      out.set([77, 84, 114, 107, (b.length >>> 24) & 255, (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255], p);
      out.set(b, p + 8);
      p += 8 + b.length;
    });
    return { bytes: out, left: Object.keys(left) };
  }
  function size(bytes, n) {
    var stack = [n & 127];
    while ((n = Math.floor(n / 128))) stack.push((n & 127) | 128);
    while (stack.length) bytes.push(stack.pop());
  }
  function utf(s) {
    return unescape(encodeURIComponent(s))
      .split('')
      .map(function (c) {
        return c.charCodeAt(0);
      });
  }
  function meta(kind, text) {
    var b = utf(text.slice(0, 200)),
      out = [255, kind];
    size(out, b.length);
    return out.concat(b);
  }

  // ---- in: MIDI

  function fromMidi(bytes, name) {
    // { text, said: what was left out, as sentences }, or { why } if it cannot be read
    var file = parse(bytes);
    if (file.why) return file;
    return compose(file, name);
  }
  function parse(b) {
    var p = 0,
      why = { why: 'This is not a MIDI file that can be read.' };
    function long(at) {
      return b[at] * 16777216 + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];
    }
    function tag(at) {
      return String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
    }
    if (b.length > 20 && tag(0) === 'RIFF') while (p < Math.min(200, b.length - 14) && tag(p) !== 'MThd') p++;
    if (b.length < 22 || tag(p) !== 'MThd') return why;
    var per = (b[p + 12] << 8) | b[p + 13];
    if (per & 0x8000 || !per) return { why: 'This MIDI file counts in film frames, not in beats, so it cannot become text.' };
    p += 8 + long(p + 4);
    var out = { per: per, tempo: [], metre: [], marks: [], tracks: [], name: '', bent: false },
      notes = 0;
    while (p + 8 <= b.length) {
      var end = Math.min(b.length, p + 8 + long(p + 4)),
        good = tag(p) === 'MTrk',
        at = 0,
        status = 0,
        chans = {},
        t = { name: '', texts: [], notes: [], lead: null };
      p += 8;
      if (!good) {
        p = end;
        continue;
      }
      var varied = function () {
        var n = 0,
          i = 0,
          x;
        do {
          x = b[p++];
          n = n * 128 + (x & 127);
        } while (x & 128 && ++i < 5 && p < end);
        return n;
      };
      var chan = function (c) {
        return chans[c] || (chans[c] = { program: 0, bend: 0, range: 2, rpn: -1, on: {}, volume: 100, pan: 64 });
      };
      while (p < end && notes < 200000) {
        at += varied();
        if (p >= end) break;
        if (b[p] & 128) status = b[p++];
        var kind = status >> 4,
          c = status & 15;
        if (status === 255) {
          var what = b[p++],
            n = varied(),
            text = '';
          if (p + n > end) break;
          if (what === 81 && n === 3) out.tempo.push([at, ((b[p] << 16) | (b[p + 1] << 8) | b[p + 2]) / 1e6]);
          else if (what === 88 && n >= 2 && b[p]) out.metre.push([at, b[p], Math.pow(2, Math.min(5, b[p + 1]))]);
          else if ((what >= 1 && what <= 7) && n < 400) {
            for (var i = 0; i < n; i++) text += String.fromCharCode(b[p + i]);
            try {
              text = decodeURIComponent(escape(text));
            } catch (e) {}
            text = text.replace(/[\u0000-\u001f]/g, ' ').trim();
            if (what === 3 && !t.name) t.name = text;
            else if (what === 6 && text) out.marks.push([at, text]);
            else if (what === 5 && text) t.texts.push([at, text]);
          }
          p += n;
          status = 0;
          if (what === 47) break;
          continue;
        }
        if (status === 240 || status === 247) {
          p += varied();
          status = 0;
          continue;
        }
        if (kind < 8) return why;
        if (kind === 15) continue; // nothing else belongs in a file
        var x = b[p++] & 127,
          y = kind === 12 || kind === 13 ? 0 : b[p++] & 127,
          ch = chan(c);
        if (kind === 9 && y) {
          (ch.on[x] = ch.on[x] || []).push(t.notes.length);
          t.notes.push({ a: at, b: at, n: x, by: ch.bend + (t.lead !== null && c !== t.lead ? chan(t.lead).bend : 0), v: y, c: c, p: ch.program, vol: ch.volume, pan: ch.pan, open: true });
          notes++;
        } else if (kind === 8 || kind === 9) {
          var i0 = (ch.on[x] || []).shift();
          if (i0 !== undefined) {
            t.notes[i0].b = at;
            t.notes[i0].open = false;
          }
        } else if (kind === 12) ch.program = x;
        else if (kind === 14) {
          ch.bend = (((y << 7) | x) - 8192) / 8192 * ch.range;
          // a bend at the same moment as a note belongs to it, whichever comes first
          Object.keys(ch.on).forEach(function (k) {
            ch.on[k].forEach(function (i) {
              if (t.notes[i].a === at) t.notes[i].by = ch.bend;
              else if (Math.abs(ch.bend - t.notes[i].by) > 0.3) out.bent = true;
            });
          });
        } else if (kind === 11) {
          if (x === 101) ch.rpn = y << 7;
          else if (x === 100) ch.rpn = (ch.rpn & ~127) | y;
          else if (x === 98 || x === 99) ch.rpn = -1;
          else if (x === 6 && ch.rpn === 0) ch.range = y || 2;
          else if (x === 6 && ch.rpn === 6 && (c === 0 || c === 15)) {
            // one instrument over many channels, each note on its own
            t.lead = y ? c : null;
            for (i = 0; i < 16; i++) if (i !== c && y) chan(i).range = 48;
          } else if (x === 7) ch.volume = y;
          else if (x === 10) ch.pan = y;
        }
      }
      t.notes.forEach(function (n) {
        if (n.open) n.b = at;
        if (t.lead !== null) n.p = chan(t.lead).program;
      });
      if (!out.name && !t.notes.length) out.name = t.name;
      out.tracks.push(t);
      p = end;
    }
    if (!notes) return { why: 'There are no notes in this MIDI file.' };
    return out;
  }

  // the piece of a song that notes make. Everything below counts in quarter notes.
  function compose(file, name) {
    var said = [],
      lines = [],
      last = 0,
      drums = {},
      lost = 0;
    file.tracks.forEach(function (t) {
      var groups = {};
      t.notes.forEach(function (n) {
        var o = { a: n.a / file.per, b: n.b / file.per, n: n.n + (Math.abs(n.by) > 0.004 ? n.by : 0), v: Math.pow(n.v / 80, 1 / 0.7), vol: n.vol, pan: n.pan },
          sound;
        last = Math.max(last, o.b);
        if (n.c === 9) {
          if (!HITS[n.n]) {
            lost++;
            return;
          }
          (drums[HITS[n.n]] = drums[HITS[n.n]] || []).push(o);
          return;
        }
        sound = PROGRAMS[n.p];
        if (score.DRUMS[sound]) {
          (drums[sound] = drums[sound] || []).push(o);
          return;
        }
        (groups[sound] = groups[sound] || []).push(o);
      });
      Object.keys(groups).forEach(function (s, i) {
        lines.push({ sound: s, notes: groups[s], texts: i ? [] : t.texts.map(function (x) { return [x[0] / file.per, x[1]]; }) });
      });
    });
    Object.keys(drums).forEach(function (d) {
      lines.push({ sound: d, drum: true, notes: drums[d], texts: [] });
    });
    if (lost) said.push(lost + ' drum strokes have no drum here and were left out.');
    if (file.bent) said.push('Slides inside a note were left out.');

    // bars
    var bars = [],
      m = [4, 4],
      signs = file.metre.map(function (x) {
        return [x[0] / file.per, x[1], x[2]];
      }).sort(function (a, b) { return a[0] - b[0]; }),
      q = 0,
      i,
      cut = false;
    while (q < last - 0.02 || bars.length < (file.bars || 1)) {
      while (signs.length && signs[0][0] <= q + 1e-6) m = signs.shift().slice(1);
      var beats = (m[0] * 4) / m[1];
      if (signs.length && signs[0][0] < q + beats - 1e-6) beats = Math.max(0.25, Math.round((signs[0][0] - q) * 8) / 8);
      if (beats > 64) beats = 64;
      bars.push({ q: q, beats: beats, sign: metre(beats) });
      q += beats;
      if (bars.length >= score.MOST_BARS) {
        cut = q < last;
        break;
      }
    }
    if (cut) said.push('Only the first ' + bars.length + ' bars were read, which is as long as a song can be.');
    // how fast each bar goes, on average
    var speeds = file.tempo
        .map(function (x) {
          return [x[0] / file.per, x[1]];
        })
        .sort(function (a, b) {
          return a[0] - b[0];
        }),
      k = 0,
      now = 0.5,
      odd = false;
    bars.forEach(function (b) {
      var at = b.q,
        end = b.q + b.beats,
        sec = 0;
      while (k < speeds.length && speeds[k][0] <= at + 1e-6) now = speeds[k++][1];
      while (k < speeds.length && speeds[k][0] < end - 1e-6) {
        sec += (speeds[k][0] - at) * now;
        at = speeds[k][0];
        now = speeds[k++][1];
      }
      sec += (end - at) * now;
      b.tempo = Math.round((60 * b.beats * 100) / sec) / 100;
      if (Math.abs(b.tempo - Math.round(b.tempo)) < 0.015) b.tempo = Math.round(b.tempo);
      if (b.tempo < 30 || b.tempo > 300) odd = true;
      b.tempo = clamp(b.tempo, 30, 300);
    });
    if (odd) said.push('Some bars are slower than 30 or faster than 300 beats a minute, which a song cannot be.');

    // parts begin at the marks that stand at a bar
    var starts = [[0, '']];
    file.marks
      .map(function (x) {
        return [x[0] / file.per, x[1].replace(/[\[\]|,:\/#*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)];
      })
      .sort(function (a, b) {
        return a[0] - b[0];
      })
      .forEach(function (x) {
        for (i = 0; i < bars.length && bars[i].q < x[0] - 0.05; i++);
        if (i < bars.length && Math.abs(bars[i].q - x[0]) < 0.05 && x[1]) {
          if (starts[starts.length - 1][0] === i) starts[starts.length - 1][1] = x[1];
          else starts.push([i, x[1]]);
        }
      });
    if (starts.length > 1 && !starts[0][1]) starts[0][1] = 'intro';
    var out = [],
      parts = {},
      play = [],
      volume = {};
    lines.forEach(function (l) {
      prepare(l, bars);
    });
    lines.sort(function (a, b) {
      return (a.drum ? 1 : 0) - (b.drum ? 1 : 0) || b.middle - a.middle;
    });
    var tempo0 = bars[0].tempo,
      sign0 = bars[0].sign.join('/');
    starts.forEach(function (s, n) {
      var a = s[0],
        b = n + 1 < starts.length ? starts[n + 1][0] : bars.length,
        body = [],
        mine = bars.slice(a, b),
        full = false,
        made = [];
      if (
        mine.some(function (x) {
          return x.sign.join('/') !== sign0;
        })
      )
        body.push('beats: ' + mine.map(function (x) { return x.sign[1] === 4 ? x.sign[0] : x.sign.join('/'); }).join(' | '));
      if (
        mine.some(function (x) {
          return x.tempo !== mine[0].tempo;
        })
      )
        body.push('tempo: ' + mine.map(function (x) { return x.tempo; }).join(' | '));
      else if (mine[0].tempo !== tempo0) body.push('tempo ' + mine[0].tempo);
      lines.forEach(function (l) {
        var w = written(l, a, b, bars);
        if (!w) return;
        made.push(w);
        if (w.bars.length === mine.length) full = true;
      });
      made.forEach(function (w, i) {
        if (!full && !i) {
          while (w.bars.length < mine.length) w.bars.push(w.bars[w.bars.length % w.period]);
        }
        body.push(layout(w.head, w.bars));
        if (w.words) body.push(layout('lyrics: ', w.words));
      });
      if (!made.length) body.push('piano: ' + mine.map(function () { return '.'; }).join(' | '));
      body = body.join('\n');
      var title = s[1] || (starts.length > 1 ? 'part ' + (n + 1) : ''),
        same = title,
        j = 2;
      if (/^\d|\sx\s*\d+$/.test(title)) title = same = 'part ' + title;
      while (parts[title.toLowerCase()] !== undefined && parts[title.toLowerCase()] !== body) title = same + ' ' + j++;
      if (parts[title.toLowerCase()] === undefined) out.push((title ? '[' + title + ']\n' : '') + body);
      parts[title.toLowerCase()] = body;
      play.push(title);
    });
    var text = (name ? '# ' + name.replace(/\s+/g, ' ') + '\n' : '') + 'tempo ' + tempo0 + '\n' + (sign0 === '4/4' ? '' : 'beats ' + (bars[0].sign[1] === 4 ? bars[0].sign[0] : sign0) + '\n');
    if (out.length < play.length) text += 'play: ' + play.join(', ') + '\n';
    return { text: text + '\n' + out.join('\n\n') + '\n', said: said };
  }

  var CUTS = [1, 2, 4, 3, 6, 8, 5, 7, 12, 9, 16];
  function prepare(l, bars) {
    // puts the notes on a grid that is as coarse as they allow, beat by beat, and spreads them over voices
    var beats = [],
      sum = 0,
      fade;
    bars.forEach(function (b, i) {
      var n = b.sign[0],
        unit = 4 / b.sign[1],
        j;
      if (Math.abs(n * unit - b.beats) > 1e-6) {
        n = Math.max(1, Math.round(b.beats * 4));
        unit = b.beats / n;
      }
      for (j = 0; j < n; j++) beats.push({ bar: i, q: b.q + j * unit, unit: unit, most: Math.max(1, Math.floor(score.MOST_STEPS / n)), at: [] });
    });
    l.notes.sort(function (a, b) {
      return a.a - b.a || a.n - b.n;
    });
    function find(q) {
      var a = 0,
        b = beats.length - 1,
        m;
      while (a < b) {
        m = (a + b + 1) >> 1;
        if (beats[m].q <= q + 1e-9) a = m;
        else b = m - 1;
      }
      return a;
    }
    l.notes = l.notes.filter(function (n) {
      sum += n.n;
      return n.a < beats[beats.length - 1].q + beats[beats.length - 1].unit - 1e-6;
    });
    l.middle = sum / Math.max(1, l.notes.length);
    l.notes.forEach(function (n) {
      var b = beats[find(n.a)];
      b.at.push((n.a - b.q) / b.unit);
      // an end counts only where it was clearly meant: exactly on a half or a quarter of a beat
      if (l.drum) return;
      b = beats[find(n.b)];
      var x = (n.b - b.q) / b.unit;
      if (x > 0.1 && x < 0.9 && Math.abs(x * 4 - Math.round(x * 4)) < 0.012) b.at.push(x);
    });
    beats.forEach(function (b) {
      var best = 9,
        i,
        far;
      b.cut = 1;
      for (i = 0; i < CUTS.length; i++) {
        if (CUTS[i] > b.most) continue;
        far = 0;
        b.at.forEach(function (x) {
          far = Math.max(far, Math.abs(x - Math.round(x * CUTS[i]) / CUTS[i]));
        });
        if (far * b.unit < 0.021) {
          b.cut = CUTS[i];
          break;
        }
        if (far < best - 0.004) {
          best = far;
          b.cut = CUTS[i];
        }
      }
    });
    function grid(q) {
      var i = find(q),
        b = beats[i],
        s = Math.round(((q - b.q) / b.unit) * b.cut);
      if (s >= b.cut) return i + 1 < beats.length ? [i + 1, 0] : [i, b.cut];
      return [i, s];
    }
    l.beats = beats;
    fade = l.notes
      .map(function (n) {
        return n.v;
      })
      .sort(function (a, b) {
        return a - b;
      });
    l.usual = fade[fade.length >> 1] || 1;
    // notes that start and end together are one chord
    var groups = [];
    l.notes.forEach(function (n) {
      var a = grid(n.a),
        b = grid(n.b),
        g = groups[groups.length - 1];
      if (b[0] < a[0] || (b[0] === a[0] && b[1] <= a[1])) b = a[1] + 1 >= beats[a[0]].cut ? [a[0] + 1, 0] : [a[0], a[1] + 1];
      for (var i = groups.length - 1; i >= 0 && i > groups.length - 6; i--) {
        g = groups[i];
        if (g.a[0] === a[0] && g.a[1] === a[1] && (l.drum || (g.b[0] === b[0] && g.b[1] === b[1]))) {
          if (g.notes.length < 12 && !l.drum && !g.notes.some(function (x) { return Math.abs(x.n - n.n) < 0.01; })) g.notes.push(n);
          return;
        }
      }
      groups.push({ a: a, b: b, notes: [n] });
    });
    function before(x, y) {
      return x[0] < y[0] || (x[0] === y[0] && x[1] <= y[1]);
    }
    l.voices = [];
    groups.forEach(function (g) {
      var i, v, far;
      for (i = 0; i < l.voices.length; i++) {
        v = l.voices[i][l.voices[i].length - 1];
        if (before(v.b, g.a)) break;
      }
      if (i === l.voices.length && i >= (l.drum ? 1 : 4)) {
        // no more hands: the note that ends first is let go
        i = 0;
        for (far = 1; far < l.voices.length; far++) if (before(l.voices[far][l.voices[far].length - 1].b, l.voices[i][l.voices[i].length - 1].b)) i = far;
        v = l.voices[i][l.voices[i].length - 1];
        if (before(g.a, v.a)) return;
        v.b = g.a;
      }
      (l.voices[i] = l.voices[i] || []).push(g);
    });
  }
  var NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function noted(n) {
    // a pitch as it is written: C4, or C4(+14)
    var key = Math.round(n),
      cents = Math.round((n - key) * 1000) / 10;
    while (key > 95) {
      key -= 12;
      cents += 1200;
    }
    while (key < 12) {
      key += 12;
      cents -= 1200;
    }
    return [NAMES[key % 12] + (Math.floor(key / 12) - 1), Math.abs(cents) < 0.5 ? '' : (cents > 0 ? '+' : '') + cents];
  }
  function written(l, from, to, bars) {
    // the bars of a line in one part, or null if it is silent there
    var out = [],
      heard = false,
      plain = !!l.drum,
      j,
      size = 0;
    l.beats.forEach(function (b) {
      if (b.bar >= from && b.bar < to) {
        if ([1, 2, 4].indexOf(b.cut) < 0 || b.unit !== 1) plain = false;
      }
    });
    var cells = l.voices.map(function (v) {
      var at = 0,
        rows = [];
      for (j = from; j < to; j++) rows.push([]);
      l.beats.forEach(function (b, i) {
        if (b.bar < from || b.bar >= to) return;
        var row = [],
          s,
          cut = plain ? 4 : b.cut;
        for (s = 0; s < b.cut; s++) {
          while (at < v.length && (v[at].b[0] < i || (v[at].b[0] === i && v[at].b[1] <= s))) at++;
          var g = v[at],
            on = g && (g.a[0] < i || (g.a[0] === i && g.a[1] <= s));
          if (!on) row.push('.');
          else if (g.a[0] === i && g.a[1] === s) {
            heard = true;
            size++;
            row.push(token(l, g, plain));
          } else row.push(l.drum ? '.' : '-');
          for (var x = 1; plain && x < cut / b.cut; x++) row.push('.');
        }
        rows[b.bar - from].push(row);
      });
      return rows;
    });
    if (!heard) return null;
    for (j = 0; j < to - from; j++) {
      var said = cells
        .map(function (rows) {
          if (plain) return rows[j].map(function (r) { return r.join(''); }).join('');
          return spelled(rows[j]);
        })
        .filter(function (x, i) {
          return i === 0 || /[^\s.]/.test(x) || cells.slice(i + 1).some(function (rows) { return /[^\s.]/.test(spelled(rows[j])); });
        });
      out.push(said.join(' & '));
    }
    var loud = l.usual * ((l.notes[0] || {}).vol === undefined ? 1 : l.notes[0].vol / 100),
      head = l.sound,
      volume = Math.round(loud * 100),
      pan = l.notes[0] && l.notes[0].pan !== undefined ? Math.round((l.notes[0].pan - 64) / 0.64) : 0,
      period = out.length,
      p;
    if (volume < 92 || volume > 108) head += ' volume ' + clamp(volume, 5, 200);
    if (Math.abs(pan) > 4) head += ' pan ' + clamp(pan, -100, 100);
    // a line that repeats is written once
    if (!out.some(function (x) { return /^-|& -/.test(x); }))
      for (p = 1; p <= out.length / 2; p++)
        if (
          out.length % p === 0 &&
          out.every(function (x, i) {
            return x === out[i % p];
          })
        ) {
          period = p;
          break;
        }
    var words = lyrics(l, from, to, bars);
    return { head: head + ': ', bars: words ? out : out.slice(0, period), period: period, words: words };
  }
  function token(l, g, plain) {
    var v = g.notes.reduce(function (m, n) {
        return Math.max(m, n.v);
      }, 0) / l.usual,
      how = '',
      best = 9;
    if (l.drum) return v > 1.25 ? 'X' : v < 0.62 ? 'o' : 'x';
    Object.keys(score.FORCE).forEach(function (k) {
      var far = Math.abs(Math.log(v / score.FORCE[k]));
      if (k !== 'sfz' && far < best) {
        best = far;
        how = k;
      }
    });
    if (how === 'mf') how = '';
    var all = g.notes
      .slice()
      .sort(function (a, b) {
        return a.n - b.n;
      })
      .map(function (n) {
        return noted(n.n);
      });
    if (all.length === 1) {
      how = [how, all[0][1]].filter(Boolean).join(', ');
      return all[0][0] + (how ? '(' + how + ')' : '');
    }
    return (
      all
        .map(function (x) {
          return x[0] + (x[1] ? '(' + x[1] + ')' : '');
        })
        .join('+') + (how ? (all[all.length - 1][1] ? '' : '(' + how + ')') : '')
    );
  }
  function spelled(rows) {
    // the beats of a bar as steps; a beat that is one thing is one step
    var list = rows.map(function (r) {
      var rest = r.slice(1).every(function (x) {
          return x === '-';
        }),
        none = r.every(function (x) {
          return x === '.';
        });
      if (none) return '.';
      if (rest) return r[0];
      // C4 - . . is C4 .
      for (var n = 1; n < r.length; n++) {
        if (r.length % n) continue;
        var size = r.length / n;
        if (
          r.every(function (x, i) {
            return i % size === 0 || x === (r[i - (i % size)] === '.' ? '.' : '-');
          })
        )
          return '[' + r.filter(function (x, i) { return i % size === 0; }).join(' ') + ']';
      }
      return '[' + r.join(' ') + ']';
    });
    if (list.every(function (x) { return x === '.'; })) return '.';
    return list.join(' ');
  }
  function lyrics(l, from, to, bars) {
    if (!l.texts.length || l.drum || !l.voices[0]) return null;
    var out = [],
      any = false,
      j;
    for (j = from; j < to; j++) out.push([]);
    var onsets = {};
    l.voices.forEach(function (v) {
      v.forEach(function (g) {
        onsets[g.a.join()] = g;
      });
    });
    Object.keys(onsets)
      .map(function (k) {
        return onsets[k];
      })
      .sort(function (a, b) {
        return a.a[0] - b.a[0] || a.a[1] - b.a[1];
      })
      .forEach(function (g) {
        var bar = l.beats[g.a[0]].bar,
          hit = l.texts.filter(function (x) {
            return Math.abs(x[0] - g.notes[0].a) < 0.02;
          })[0];
        if (bar < from || bar >= to) return;
        if (hit) any = true;
        out[bar - from].push(hit ? hit[1].replace(/[\s|\/\\]+/g, '') || '_' : '_');
      });
    if (!any) return null;
    return out.map(function (w) {
      return w.join(' ').replace(/- (?=[^\s_-])/g, '-') || '_';
    });
  }
  function layout(head, bars) {
    // four bars to a line
    var out = [],
      i,
      wide = bars.reduce(function (n, b) {
        return Math.max(n, b.length);
      }, 0),
      per = wide > 60 ? 1 : wide > 26 ? 2 : 4;
    if (bars.length === 1) return head + bars[0];
    for (i = 0; i < bars.length; i += per) out.push((i ? new Array(Math.min(head.length, 16)).join(' ') + '| ' : head) + bars.slice(i, i + per).join(' | '));
    return out.join('\n');
  }

  // What was played on a keyboard while a part was heard, as a line for that part.
  // notes: [bar where it began, how far through that bar, bar where it ended, how far through, key, how hard from 1 to 127]
  function played(text, part, notes, sound, files) {
    var song = score.read(text, files),
      wheres = [],
      metres = [],
      q = 0,
      size = (song.sections[part] || { length: 0 }).length,
      last = '';
    song.bars.forEach(function (w) {
      if (w.section === part && wheres.length < size && w.bar === wheres.length) wheres.push({ where: w, beats: score.of(song, w, 'beats'), time: score.clock(song, w), long: score.barSeconds(song, w) });
    });
    if (!wheres.length) return '';
    wheres.forEach(function (w) {
      var m = metre(w.beats);
      if (m.join() !== last) metres.push([q].concat(m));
      last = m.join();
      w.q = q;
      q += w.beats;
    });
    function at(bar, through) {
      if (bar >= wheres.length) return q;
      var w = wheres[Math.max(0, bar)],
        a = 0,
        b = 1,
        i;
      if (w.time) {
        // the hands follow the clock, so look for the beat that this moment is
        for (i = 0; i < 24; i++)
          if (w.time.at((a + b) / 2) < through * w.long) a = (a + b) / 2;
          else b = (a + b) / 2;
        through = (a + b) / 2;
      }
      return w.q + clamp(through, 0, 1) * w.beats;
    }
    var all = tidy(
      notes
        .map(function (n) {
          return { a: at(n[0], n[1]), b: at(n[2], n[3]), n: n[4], v: n[5] };
        })
        .filter(function (n) {
          return n.a < q - 0.1;
        }),
      q
    );
    if (!all.length) return '';
    var out = compose(
      {
        per: 1,
        tempo: [[0, 0.5]],
        metre: metres,
        marks: [],
        bars: wheres.length,
        tracks: [
          {
            texts: [],
            notes: all.map(function (n) {
              return { a: n.a, b: n.b, n: n.n, by: 0, v: n.v, c: 0, p: 0, vol: 100, pan: 64 };
            }),
          },
        ],
      },
      ''
    ).text;
    out = out.replace(/^[\s\S]*?\npiano[^:]*:/, sound + ':').trim();
    return /:.*[A-G]/.test(out.replace(/\n/g, ' ')) ? out : '';
  }
  function tidy(notes, end) {
    // hands are never exactly in time: the simplest rhythm that is near enough
    var beats = {},
      i;
    notes.forEach(function (n) {
      var b = Math.floor(n.a + 0.12);
      (beats[b] = beats[b] || []).push(n);
    });
    Object.keys(beats).forEach(function (b) {
      var best = 9,
        cut = 1;
      [[1, 0], [2, 0.035], [4, 0.06], [3, 0.055]].forEach(function (c) {
        var far = beats[b].reduce(function (sum, n) {
          return sum + Math.abs(n.a - Math.round(n.a * c[0]) / c[0]);
        }, 0);
        far = far / beats[b].length + c[1];
        if (far < best) {
          best = far;
          cut = c[0];
        }
      });
      beats[b].forEach(function (n) {
        n.a = Math.max(0, Math.round(n.a * cut) / cut);
        n.cut = cut;
      });
    });
    notes.sort(function (a, b) {
      return a.a - b.a || a.n - b.n;
    });
    var groups = [];
    notes.forEach(function (n) {
      var g = groups[groups.length - 1];
      if (g && g[0].a === n.a) g.push(n);
      else groups.push([n]);
    });
    groups.forEach(function (g, i) {
      var next = i + 1 < groups.length ? groups[i + 1][0].a : end;
      g.forEach(function (n) {
        // a finger leaves a little early or late: up to the next note is what was meant
        if (Math.abs(n.b - next) < 0.35 || (n.b < next && next - n.a <= 0.5)) n.b = next;
        else n.b = Math.round(n.b * 2) / 2;
        if (n.b <= n.a) n.b = Math.min(next, n.a + 1 / n.cut);
      });
      // the notes of a chord end together, unless one was held much longer
      var most = Math.max.apply(null, g.map(function (n) { return n.b; }));
      g.forEach(function (n) {
        if (most - n.b <= 0.5) n.b = most;
      });
    });
    return notes;
  }

  // keys that were pressed together, as one step: C4+E4+G4
  function step(keys) {
    return keys
      .slice()
      .sort(function (a, b) {
        return a - b;
      })
      .map(function (k) {
        return noted(k)[0];
      })
      .join('+');
  }

  return { toMidi: toMidi, fromMidi: fromMidi, toXML: Sheet(score, lay, metre).write, played: played, step: step, program: program };
}

function Trade() {
  return Exchange(Score());
}
