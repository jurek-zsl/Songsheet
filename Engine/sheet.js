// A song as MusicXML, which notation programs open. It writes what the page says, not how it is played: swing, small delays
// and chances are left out, and slides and ornaments become signs where notation has one.

function Sheet(score, lay, metre) {
  var DIV = 3360, // parts of a quarter note: enough for sixty-fourths, triplets, fives and sevens
    KINDS = [
      [4, 'whole'],
      [2, 'half'],
      [1, 'quarter'],
      [0.5, 'eighth'],
      [0.25, '16th'],
      [0.125, '32nd'],
      [0.0625, '64th'],
      [0.03125, '128th'],
    ],
    LETTERS = { flat: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], sharp: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] },
    FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5],
    LOW = /^(bass|sub|boom|reese|growl|acid|upright|slap|contrabass|cello|cellos|bassoon|trombone|tuba|timpani|gong)$/,
    PLACES = { kick: 'F4', snare: 'C5', hat: 'G5', open: 'G5', clap: 'D5', tom: 'A4', rim: 'C5', crash: 'A5', ride: 'F5', cowbell: 'E5', shaker: 'B5', tamb: 'B5' };

  function safe(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    }).replace(/[\u0000-\u001f]/g, ' ');
  }
  function kind(x) {
    for (var i = 0; i < KINDS.length; i++) {
      if (Math.abs(x - KINDS[i][0]) < 1e-6) return [KINDS[i][1], 0];
      if (Math.abs(x - KINDS[i][0] * 1.5) < 1e-6) return [KINDS[i][1], 1];
    }
    return ['', 0];
  }
  function fifths(key) {
    // how many sharps or flats, if the key is one that has them
    if (!key || key.x !== undefined || key.hertz || !key.scale || key.scale.group !== 'western') return 0;
    var c = key.scale.cents.join(' '),
      n = ((key.tonic.n % 12) + 12) % 12,
      modes = { '0 200 400 500 700 900 1100': 0, '0 200 300 500 700 800 1000': 3, '0 200 300 500 700 900 1000': 10, '0 100 300 500 700 800 1000': 8, '0 200 400 600 700 900 1100': 7, '0 200 400 500 700 900 1000': 5, '0 200 300 500 700 800 1100': 3 };
    if (modes[c] === undefined) return 0;
    return FIFTHS[(n + modes[c]) % 12];
  }

  function collect(song, map) {
    // every line through the whole song, with its notes counted in quarters from the start
    var lines = {},
      order = [];
    map.bars.forEach(function (b, n) {
      var s = song.sections[b.where.section],
        nth = {};
      s.all.forEach(function (t) {
        var name = t.drum || t.sound === 'drums' ? 'drums' : t.sound,
          l;
        if (song.samples[t.sound] !== undefined || t.sound === 'chop' || !score.heard(song, t, b.where.bar) || (!t.bars.length && !t.loop)) return;
        if (name !== 'drums') {
          nth[name] = (nth[name] || 0) + 1;
          if (nth[name] > 1) name += ' ' + nth[name];
        }
        l = lines[name];
        if (!l) {
          l = lines[name] = { name: name, sound: t.sound, notes: [], keys: {}, hits: {} };
          order.push(l);
        }
        l.keys[n] = t.key;
        (t.loop ? score.looped(song, b.where, t) : t.bars[b.where.bar % t.bars.length]).forEach(function (e) {
          var a = b.q + e.t * b.beats,
            how = e.how || {};
          if (e.picks && e.picks.some(function (p) { return p[1] !== 0; })) return;
          if (name === 'drums') {
            e.drums.forEach(function (d) {
              var k = Math.round(a * DIV);
              (l.hits[k] = l.hits[k] || []).push([d, how]);
            });
            return;
          }
          if (!e.notes.length) return;
          l.notes.push({
            a: a,
            b: a + e.d * b.beats,
            notes: e.notes.map(function (x) {
              return x + (e.pitch || 0);
            }),
            how: how,
            loud: e.vel > 1.1,
            word: e.word,
          });
        });
      });
    });
    order.forEach(function (l) {
      if (l.name !== 'drums') return;
      // all drums on one staff, each stroke as long as the way to the next one, but no longer than its beat
      var at = Object.keys(l.hits)
        .map(Number)
        .sort(function (a, b) {
          return a - b;
        });
      at.forEach(function (k, i) {
        var end = Math.min(i + 1 < at.length ? at[i + 1] : Infinity, (Math.floor(k / DIV + 1e-6) + 1) * DIV),
          names = {};
        l.notes.push({
          a: k / DIV,
          b: end / DIV,
          drums: l.hits[k]
            .map(function (x) {
              return x[0];
            })
            .filter(function (d) {
              return !names[d] && (names[d] = 1);
            }),
          notes: [],
          how: {},
        });
      });
    });
    return order;
  }

  function measure(list, long) {
    // the notes of one voice in one bar -> pieces that can be written: [from, how long, note or null, first, last, tuplet]
    var spans = [],
      at = 0,
      out = [];
    list.forEach(function (n) {
      if (n.a > at + 1e-6) spans.push([at, n.a, null]);
      spans.push([n.a, n.b, n.note, n.first, n.last]);
      at = n.b;
    });
    if (at < long - 1e-6) spans.push([at, long, null]);
    // which beats are not cut in halves
    var odd = {};
    function whole(x, n) {
      return Math.abs(x * n - Math.round(x * n)) < 1e-4 * n;
    }
    for (var beat = 0; beat < long - 1e-6; beat++) {
      var cuts = [];
      spans.forEach(function (s) {
        [s[0], s[1]].forEach(function (x) {
          if (x > beat + 1e-6 && x < beat + 1 - 1e-6) cuts.push(x - beat);
        });
      });
      if (cuts.every(function (x) { return whole(x, 32); })) continue;
      odd[beat] = [3, 6, 5, 7, 12, 10, 9, 14].filter(function (n) {
        return cuts.every(function (x) {
          return whole(x, n);
        });
      })[0];
      if (!odd[beat])
        // threes against fours, or anything finer: the nearest thirty-second is as close as paper gets
        spans.forEach(function (s) {
          for (var k = 0; k < 2; k++) if (s[k] > beat && s[k] < beat + 1) s[k] = Math.round(s[k] * 8) / 8;
        });
    }
    function push(s, a, b, tuplet) {
      if (b - a < 1e-6) return;
      out.push({ a: a, d: b - a, note: s[2], first: s[2] && s[3] && Math.abs(a - s[0]) < 1e-6, last: s[2] && s[4] && Math.abs(b - s[1]) < 1e-6, tuplet: tuplet });
    }
    spans.forEach(function (s) {
      var p = s[0],
        end,
        n,
        d,
        i,
        v,
        b,
        dot;
      while (p < s[1] - 1e-6) {
        beat = Math.floor(p + 1e-6);
        if (odd[beat]) {
          n = odd[beat];
          end = Math.min(s[1], beat + 1);
          d = Math.round((end - p) * n);
          // as many of the small parts as one note can hold
          v = [12, 8, 6, 4, 3, 2, 1].filter(function (x) {
            return x <= d;
          })[0];
          if (!d) {
            p = end;
            continue;
          }
          push(s, p, p + v / n, n);
          p += v / n;
          continue;
        }
        end = s[1];
        for (i = beat + 1; i < end - 1e-6; i++)
          if (odd[i]) {
            end = i;
            break;
          }
        d = 0;
        for (i = 0; i < KINDS.length && !d; i++)
          for (dot = 1; dot >= 0; dot--) {
            b = KINDS[i][0];
            v = b * (dot ? 1.5 : 1);
            if (v <= end - p + 1e-6 && whole(p / Math.min(1, b / 2), 1)) {
              d = v;
              break;
            }
          }
        if (!d) d = end - p;
        push(s, p, p + d, 0);
        p += d;
      }
    });
    return out;
  }

  function write(text, files, title) {
    var song = score.read(text, files),
      map = lay(song),
      lines = collect(song, map),
      out = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">', '<score-partwise version="4.0">'];
    out.push('<work><work-title>' + safe(title || 'Song') + '</work-title></work>');
    out.push('<identification><encoding><software>Songsheet</software></encoding></identification>', '<part-list>');
    lines.forEach(function (l, i) {
      out.push('<score-part id="P' + (i + 1) + '"><part-name>' + safe(l.name) + '</part-name></score-part>');
    });
    out.push('</part-list>');
    lines.forEach(function (l, i) {
      part(l, i);
    });
    out.push('</score-partwise>');
    return { text: out.join('\n') + '\n', left: Object.keys(song.samples) };

    function part(l, index) {
      var voices = [],
        drums = l.name === 'drums',
        bass = LOW.test(l.sound) || (!drums && l.notes.length && l.notes.reduce(function (n, x) { return n + x.notes[0]; }, 0) / l.notes.length < 55),
        sign = '',
        key = null,
        tempo = 0,
        place = -1;
      l.notes.sort(function (a, b) {
        return a.a - b.a || b.b - a.b;
      });
      // notes that overlap go into other voices
      l.notes.forEach(function (n) {
        for (var v = 0; v < voices.length; v++) if (voices[v][voices[v].length - 1].b <= n.a + 1e-6) break;
        if (v > 3) {
          v = 3;
          voices[3][voices[3].length - 1].b = n.a;
        }
        (voices[v] = voices[v] || []).push(n);
      });
      var reading = voices.map(function () {
        return 0;
      });
      out.push('<part id="P' + (index + 1) + '">');
      map.bars.forEach(function (b, n) {
        var m = metre(b.beats),
          s = song.sections[b.where.section],
          mine = l.keys[n] ? fifths(l.keys[n]) : key || 0,
          speed = (b.beats * 60) / score.barSeconds(song, b.where),
          bits = '';
        out.push('<measure number="' + (n + 1) + '">');
        if (!n) bits += '<divisions>' + DIV + '</divisions>';
        if (mine !== key && !drums) bits += '<key><fifths>' + mine + '</fifths></key>';
        if (m.join() !== sign) bits += '<time><beats>' + m[0] + '</beats><beat-type>' + m[1] + '</beat-type></time>';
        if (!n) bits += drums ? '<clef><sign>percussion</sign></clef>' : bass ? '<clef><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>';
        if (bits) out.push('<attributes>' + bits + '</attributes>');
        key = mine;
        sign = m.join();
        if (!index && b.where.place !== place && s.name) out.push('<direction placement="above"><direction-type><rehearsal>' + safe(s.name) + '</rehearsal></direction-type></direction>');
        place = b.where.place;
        if (!index && Math.abs(speed - tempo) > 0.5) {
          out.push('<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + Math.round(speed * 10) / 10 + '</per-minute></metronome></direction-type><sound tempo="' + Math.round(speed * 100) / 100 + '"/></direction>');
          tempo = speed;
        }
        var some = false;
        (voices.length ? voices : [[]]).forEach(function (v, k) {
          var list = [],
            i;
          while (reading[k] < v.length && v[reading[k]].b <= b.q + 1e-6) reading[k]++;
          for (i = reading[k]; i < v.length && v[i].a < b.q + b.beats - 1e-6; i++)
            list.push({ a: snap(Math.max(0, v[i].a - b.q)), b: snap(Math.min(b.beats, v[i].b - b.q)), note: v[i], first: v[i].a >= b.q - 1e-6, last: v[i].b <= b.q + b.beats + 1e-6 });
          list = list.filter(function (x) {
            return x.b > x.a;
          });
          if (k && !list.length) return;
          if (some) out.push('<backup><duration>' + Math.round(b.beats * DIV) + '</duration></backup>');
          some = true;
          if (!list.length) {
            out.push('<note><rest measure="yes"/><duration>' + Math.round(b.beats * DIV) + '</duration><voice>' + (k + 1) + '</voice></note>');
            return;
          }
          measure(list, b.beats).forEach(function (p, i, all) {
            note(p, k + 1, drums, mine, all[i - 1], all[i + 1]);
          });
        });
        out.push('</measure>');
      });
      out.push('</part>');
    }
    function snap(x) {
      return Math.round(x * DIV) / DIV;
    }
    function pitch(n, flats) {
      var k = Math.round(n),
        more = n - k,
        name = LETTERS[flats < 0 || (flats === 0 && (k % 12 === 10 || k % 12 === 3)) ? 'flat' : 'sharp'][((k % 12) + 12) % 12],
        alter = (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + Math.round(more * 100) / 100;
      return '<pitch><step>' + name[0] + '</step>' + (alter ? '<alter>' + Math.round(alter * 100) / 100 + '</alter>' : '') + '<octave>' + (Math.floor(k / 12) - 1) + '</octave></pitch>';
    }
    function note(p, voice, drums, flats, before, after) {
      var units = p.tuplet ? { 3: 2, 6: 4, 5: 4, 7: 4, 12: 8, 10: 8, 9: 8, 14: 8 }[p.tuplet] : 0,
        shape = kind(p.tuplet ? (p.d * p.tuplet) / units : p.d),
        long = Math.round(p.d * DIV),
        tail = '<duration>' + long + '</duration>',
        kindOf = (shape[0] ? '<type>' + shape[0] + '</type>' : '') + (shape[1] ? '<dot/>' : ''),
        ratio = p.tuplet ? '<time-modification><actual-notes>' + p.tuplet + '</actual-notes><normal-notes>' + units + '</normal-notes></time-modification>' : '',
        beat = Math.floor(p.a + 1e-6),
        opens = p.tuplet && Math.abs(p.a - beat) < 1e-6,
        closes = p.tuplet && Math.abs(p.a + p.d - beat - 1) < 1e-6,
        group = (opens && !closes ? '<tuplet type="start"/>' : '') + (closes && !opens ? '<tuplet type="stop"/>' : ''),
        n = p.note;
      if (!n) {
        out.push('<note><rest/>' + tail + '<voice>' + voice + '</voice>' + kindOf + ratio + (group ? '<notations>' + group + '</notations>' : '') + '</note>');
        return;
      }
      var h = n.how || {},
        force = Object.keys(score.FORCE).filter(function (k) {
          return score.FORCE[k] === h.force;
        })[0];
      if (p.first && force) out.push('<direction placement="below"><direction-type><dynamics><' + force + '/></dynamics></direction-type><voice>' + voice + '</voice></direction>');
      (drums ? n.drums : n.notes).forEach(function (x, i) {
        var signs = drums ? '' : (p.first ? '' : '<tied type="stop"/>') + (p.last ? '' : '<tied type="start"/>'),
          orn = '',
          art = '';
        if (!i) signs += group;
        if (!i && p.first) {
          if (h.trill !== undefined) orn += '<trill-mark/>';
          if (h.mordent) orn += '<mordent/>';
          if (h.turn) orn += '<turn/>';
          if (h.accent || n.loud) art += '<accent/>';
          if (h.staccato) art += '<staccato/>';
          if (h.tenuto) art += '<tenuto/>';
          if (orn) signs += '<ornaments>' + orn + '</ornaments>';
          if (art) signs += '<articulations>' + art + '</articulations>';
          if (h.pause) signs += '<fermata/>';
          if (h.strum) signs += '<arpeggiate/>';
        }
        out.push(
          '<note>' + (i ? '<chord/>' : '') +
            (drums ? place(x) : pitch(x, flats)) +
            tail +
            (drums ? '' : (p.first ? '' : '<tie type="stop"/>') + (p.last ? '' : '<tie type="start"/>')) +
            '<voice>' + voice + '</voice>' + kindOf + ratio +
            (drums && /^(hat|open|crash|ride|shaker|tamb|cowbell|splash|china|triangle)$/.test(x) ? '<notehead>x</notehead>' : '') +
            (signs ? '<notations>' + signs + '</notations>' : '') +
            (!i && p.first && n.word && n.word.text && !n.word.held ? '<lyric><syllabic>' + (n.word.more ? 'begin' : 'single') + '</syllabic><text>' + safe(n.word.text) + '</text></lyric>' : '') +
            '</note>'
        );
      });
    }
    function place(drum) {
      var at = PLACES[drum] || (/\/(dum|dha|dhin|ge|bass|don|lo)$/.test(drum) ? 'F4' : 'C5');
      return '<unpitched><display-step>' + at[0] + '</display-step><display-octave>' + at[1] + '</display-octave></unpitched>';
    }
  }
  return { write: write };
}
