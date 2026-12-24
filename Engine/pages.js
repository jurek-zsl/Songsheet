// What the app's editor and mixer ask of the reader. The text is the song: every knob and button is a small change of the text,
// given as [from, to, new text], or null when there is nothing to change. Needs reader.js.

function Pages() {
  var score = Score(),
    has = score.has,
    RATES = ['1/32', '1/16', '3/32', '1/8', '3/16', '1/4', '3/8', '1/2', '1/1'],
    INKS = ['word', 'drum', 'note', 'chord', 'section', 'rest', 'comment'],
    text = null,
    song = null;

  function read(t) {
    if (t !== text || !song) {
      song = score.read(t);
      text = t;
    }
    return song;
  }
  function size(r) {
    return +r.split('/')[0] / +r.split('/')[1];
  }
  function fraction(v) {
    for (var i = 0; i < RATES.length; i++) if (Math.abs(size(RATES[i]) - v) < 1e-6) return RATES[i];
    for (i = 1; i < 100; i++) if (Math.abs(v * i - Math.round(v * i)) < 1e-6) return Math.round(v * i) + '/' + i;
    return String(v);
  }
  function said(v, spec) {
    if (v.text) return v.text;
    var one = spec[0] === 'rate' ? fraction : String;
    return one(v[0]) + (v[1] !== v[0] ? '>' + one(v[1]) : '');
  }
  function values(set, specs) {
    var out = {};
    Object.keys(set || {}).forEach(function (k) {
      out[k] = { from: set[k][0], to: set[k][1], text: said(set[k], specs[k]) };
    });
    return out;
  }

  // the colours: kind, start, end, and again
  function marks(t) {
    var s = read(t),
      out = new Int32Array(s.marks.length * 3);
    s.marks.forEach(function (m, i) {
      out[i * 3] = INKS.indexOf(m[0]);
      out[i * 3 + 1] = m[1];
      out[i * 3 + 2] = m[2];
    });
    return out;
  }

  // everything the panels show, as JSON
  function report(t) {
    var s = read(t),
      tracks = [],
      seen = {};
    s.sections.forEach(function (p) {
      p.all.forEach(function (k) {
        if (seen[k.id]) return;
        seen[k.id] = 1;
        tracks.push({
          id: k.id,
          sound: k.sound,
          drum: k.drum,
          kit: k.kit,
          shared: s.shared.indexOf(k) >= 0,
          mute: !!k.words.mute,
          solo: !!k.words.solo,
          silent: !score.heard(s, k),
          bars: k.bars.length,
          knobs: values(k.knobs, score.KNOBS),
        });
      });
    });
    return JSON.stringify({
      tempo: s.tempo,
      swing: s.swing,
      beats: s.beats,
      volume: s.volume,
      events: s.events,
      bars: s.bars.length,
      seconds: score.seconds(s),
      order: s.order,
      problems: s.problems,
      samples: s.samples,
      sampleAt: s.sampleAt,
      ownSounds: Object.keys(s.sounds).concat(Object.keys(s.samples)),
      files: s.files,
      own: Object.keys(s.sounds).concat(Object.keys(s.samples)),
      master: values(s.master, score.MASTER),
      tracks: tracks,
      sections: s.sections.map(function (p, i) {
        return {
          name: p.name,
          bars: p.length,
          seconds: score.partSeconds(s, i),
          tempo: score.of(s, { section: i }, 'tempo'),
          beats: score.of(s, { section: i }, 'beats'),
          start: p.start || 0,
          tracks: p.all.map(function (k) {
            return k.id;
          }),
          master: values(p.master, score.MASTER),
          buses: Object.keys(p.buses || {})
            .concat(Object.keys(s.buses || {}))
            .filter(function (n, i, all) {
              return all.indexOf(n) === i;
            })
            .map(function (n) {
              return { name: n, knobs: values(score.busAt(s, p, n).knobs, score.KNOBS) };
            }),
        };
      }),
    });
  }

  function track(id) {
    var hit = null;
    song.sections.forEach(function (p) {
      p.all.forEach(function (k) {
        if (k.id === id) hit = k;
      });
    });
    return hit;
  }
  // what can hold words and numbers: a track's number, 'master', or 'part' for the master line of the part that is shown
  function holder(id, shown) {
    var p = song.sections[shown] || song.sections[0],
      k;
    if (id === 'master') return { spot: song.spot, knobs: song.master, specs: score.MASTER };
    if (id === 'part') return p && p.spot && { spot: p.spot, knobs: p.master, specs: score.MASTER };
    if (/^bus:/.test(id)) {
      // the line of the part that is shown, or the one for the whole song
      id = id.slice(4);
      k = p && p.buses && has(p.buses, id) ? p.buses[id] : song.buses && has(song.buses, id) ? song.buses[id] : null;
      return k && { spot: k.spot, knobs: k.knobs, specs: score.BUS };
    }
    k = track(+id);
    return k && { spot: k.spot, knobs: k.knobs, words: k.words, specs: score.KNOBS };
  }

  // value: text for a number, true for a word by itself, null to take it away
  function put(t, shown, id, word, value) {
    read(t);
    var h = holder(id, shown),
      spec = h && h.specs[word],
      at,
      head;
    if (!h) return null;
    if (typeof value === 'string') {
      value = value.trim();
      if (!spec || !score.value(value, spec)) return null;
    } else if (value === true && !has(score.WORDS, word)) return null;
    if (!h.spot) {
      // the song has no master line yet
      if (value === null) return null;
      at = song.tempoAt ? t.indexOf('\n', song.tempoAt[1]) + 1 || t.length : 0;
      return [at, at, (at && t[at - 1] !== '\n' ? '\n' : '') + 'master: ' + word + ' ' + value + '\n'];
    }
    at = h.spot.at && h.spot.at[word];
    // what a line makes room for goes with the number
    if (value === null && word === 'duck' && at && h.spot.at.by && h.spot.at.by[0] >= at[2]) at = [at[0], at[1], h.spot.at.by[2]];
    if (value === null) return at ? [t[at[0] - 1] === ' ' ? at[0] - 1 : at[0], at[2], ''] : null;
    if (at) return value === true ? null : [at[1], at[2], value];
    // a line without a name gets one first, so that words can stand there
    head = h.spot.bare ? [h.spot.start, h.spot.bare, ': '] : [h.spot.end, '', ''];
    return [head[0], head[0], head[1] + ' ' + word + (value === true ? '' : ' ' + value) + head[2]];
  }

  function tempo(t, shown, value) {
    read(t);
    var p = song.sections[shown],
      at = (p && p.tempo !== undefined && p.tempoAt) || song.tempoAt;
    value = String(Math.max(30, Math.min(300, value)));
    return at ? [at[0], at[1], value] : [0, 0, 'tempo ' + value + '\n'];
  }

  // a new line under the last line of the part that is shown
  function line(t, shown, words) {
    read(t);
    var next = song.sections[shown + 1],
      p = song.sections[shown],
      at = p && p.name && next ? next.start : t.length,
      before = t.slice(0, at).trimEnd();
    return [
      before.length,
      before.length,
      (before ? '\n' : '') + words + (t.slice(before.length).trim() || before ? '' : '\n'),
    ];
  }
  function lineFor(s) {
    if (has(score.DRUMS, s)) return score.DRUMS[s] === 2 ? s + ': x - - -' : s + ': x...x...x...x...';
    if (s === 'chop') return 'chop: 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16';
    if (song && has(song.samples, s)) return s + ': C4 - - -';
    if (/^(bass|sub|boom|reese|growl|acid|upright|slap|contrabass|tuba)$/.test(s)) return s + ': C2 - . C2 | C2 - G1 Bb1';
    if (has(score.HANDS, s)) return s + ': ' + { tabla: 'teental', darbuka: 'maqsum', riqq: 'maqsum', daf: 'dum . tek dum . dum tek .', djembe: 'bass . slap slap . tone tone slap', dundun: 'don . . don . ko don .', taiko: 'don . don ka [don don] . ka .', cajon: 'bass . slap . bass bass slap .', bongos: 'hi lo hi hi lo hi hi lo' }[s];
    if (/^(pad|glass|strings|violins|cellos|horns|accordion|synthstrings|choir|organ|supersaw)$/.test(s)) return s + ': Cm | Ab | Eb | Bb';
    return s + ': C4 Eb4 G4 - | Bb4 G4 Eb4 -';
  }
  // a sample line and a line that plays a new recording once: [from, to, new text]. offset: where in it the part begins, in seconds.
  function addTake(t, shown, name, file, offset) {
    read(t);
    var p = song.sections[shown],
      change = line(t, shown, name + ' once: x(whole' + (offset > 0.0005 ? ', from ' + Math.round(offset * 1000) / 1000 : '') + ')'),
      head = 'sample ' + name + ': ' + file + (song.sections[0] && song.sections[0].name ? '\n\n' : '\n'),
      first = song.sections[0],
      at = first && first.name ? first.start : 0,
      wait = offset < -0.0005 ? -offset : 0;
    if (wait && p && p.length) {
      // the recording began after the part did: it waits so many seconds, as rests before it
      var sec = score.barSeconds(song, { section: shown, bar: 0, place: 0, at: 0 }),
        whole = Math.floor(wait / sec),
        rest = Math.round((wait / sec - whole) * 10000) / 10000;
      change[2] = change[2].replace(/: .*$/, ': ' + new Array(whole + 1).join('. | ') + (rest > 0.0005 ? '.:' + rest + ' x(whole):' + Math.round((1 - rest) * 10000) / 10000 : 'x(whole)'));
    }
    // one change that holds both places
    return [at, change[1], head + t.slice(at, change[0]) + change[2]];
  }
  function free(t, stem) {
    // a name with a number that the song does not use yet
    read(t);
    for (var i = 1; ; i++) if (!has(song.samples, stem + i) && !has(song.sounds, stem + i) && !new RegExp('\\b' + stem + i + '\\b').test(t)) return stem + i;
  }
  function addSound(t, shown, name) {
    read(t);
    return line(t, shown, lineFor(name));
  }

  // the text of a small song that lets one sound or kit be heard
  function taste(t, name, kit) {
    read(t);
    var own = t
        .split('\n')
        .filter(function (l) {
          return /^\s*(sound|sample)\s/i.test(l);
        })
        .join('\n'),
      say;
    if (kit)
      say =
        'kick ' + kit + ': x.....x.x.......\nsnare ' + kit + ': ....x.......x...\nhat ' + kit +
        ': x.x.x.x.x.x.x.x.\nopen ' + kit + ': ..............x.';
    else if (has(score.DRUMS, name)) say = name + (score.DRUMS[name] === 2 ? ': x - . .' : ': x . x .');
    else if (name === 'chop') say = lineFor(name);
    else if (has(song.samples, name)) say = name + ': x - - -';
    else if (has(score.HANDS, name)) say = lineFor(name);
    else say = name + (/^(bass|sub|boom|reese|growl|acid|upright|slap|contrabass|tuba)$/.test(name) ? ': C2 Eb2 G2 -' : /^(cello|cellos|bassoon|trombone|timpani|gong|metal)$/.test(name) ? ': C3 Eb3 G3 -' : /^(piccolo|glockenspiel|xylophone|celesta)$/.test(name) ? ': C6 Eb6 G6 -' : ': C4 Eb4 G4 -');
    return own + '\ntempo 130\n' + say;
  }

  // one note after another, far enough apart to be cut out, for playing a sound from a keyboard
  function tones(t, sound, notes) {
    var own = t
      .split('\n')
      .filter(function (l) {
        return /^\s*(sound|sample)\s/i.test(l);
      })
      .join('\n');
    return own + '\ntempo 60\nbeats 6\n' + sound + ': ' + notes.map(function (n) { return n + ' - - - - .'; }).join(' | ');
  }

  // A line such as "kick: x...x..." can be clicked. Finds its steps in the text: [place, sign], or null.
  function cells(t, k, bar) {
    if (!k.drum || !k.places.length) return null;
    var place = k.places[bar % k.places.length],
      words = t.slice(place[0], place[1]),
      re = /[xXo](?:\*\d+[<>\/\\]*)?|[.\-]/g,
      out = [],
      m;
    if (!words.trim() || !/^(?:\s|[xXo](?:\*\d+[<>\/\\]*)?|[.\-])+$/.test(words)) return null;
    while ((m = re.exec(words))) out.push([place[0] + m.index, m[0]]);
    return out;
  }
  function beat(t, shown, bar) {
    read(t);
    var p = song.sections[shown];
    return JSON.stringify(
      (p ? p.all : [])
        .filter(function (k) {
          return k.drum;
        })
        .map(function (k) {
          var c = cells(t, k, bar);
          return {
            id: k.id,
            bars: k.places.length,
            cells:
              c &&
              c.map(function (x) {
                return x[1];
              }),
          };
        })
    );
  }
  // what: 'next' turns one step on, loud, soft and off; 'finer' doubles the steps; 'grid' writes the hits as sixteen steps
  function step(t, id, bar, what, n) {
    read(t);
    var k = track(+id),
      c = k && cells(t, k, bar),
      place;
    if (!k || !k.places.length) return null;
    place = k.places[bar % k.places.length];
    if (what === 'next')
      return c && c[n] ? [c[n][0], c[n][0] + c[n][1].length, { '.': 'x', '-': 'x', x: 'X', X: 'o', o: '.' }[c[n][1]] || '.'] : null;
    if (what === 'finer')
      return c
        ? [
            place[0],
            place[1],
            ' ' +
              c
                .map(function (x) {
                  return x[1] + '.';
                })
                .join('') +
              ' ',
          ]
        : null;
    var grid = '................'.split('');
    k.bars[bar % k.bars.length].forEach(function (e) {
      grid[Math.min(15, Math.round(e.t * 16))] = e.vel > 1.1 ? 'X' : e.vel < 0.6 ? 'o' : 'x';
    });
    return [place[0], place[1], ' ' + grid.join('') + ' '];
  }

  // every name the language knows, as JSON
  function catalog() {
    return JSON.stringify({
      version: score.VERSION,
      sounds: score.SOUNDS,
      groups: score.GROUPS,
      drums: score.DRUMS,
      kits: score.KITS,
      words: score.WORDS,
      knobs: score.KNOBS,
      master: score.MASTER,
      bus: Object.keys(score.BUS),
      hands: Object.keys(score.HANDS),
      make: score.MAKE,
      waves: Object.keys(score.WAVES),
      chords: Object.keys(score.CHORDS),
      rates: RATES,
      bars: score.MOST_BARS,
      events: score.MOST_EVENTS,
      steps: score.MOST_STEPS,
      more: [
        ['Ways to play a note, in brackets after it, such as C4(trill)', told(score.HOW)],
        ['How loud, in the same brackets', [Object.keys(score.FORCE).join(', ')]],
        ['Scales, for a line such as  key D bayati', grouped(score.SCALES)],
        ['Tunings, for a line such as  tuning just C  or  tuning 24', told(score.TUNINGS)],
        ['Hand drums and their strokes', Object.keys(score.HANDS).map(function (k) { return k + ': ' + score.HANDS[k].strokes; })],
        ['Rhythms by name, for a hand drum, such as  tabla: teental', Object.keys(score.CYCLES).map(function (k) { return k + ', ' + score.CYCLES[k][0] + ' beats: ' + score.CYCLES[k][2]; })],
        ['Numbers for a bus', [Object.keys(score.BUS).join(', ')]],
        ['For your own sounds, on a line such as  sound mine: saw x3 cut 2000', [Object.keys(score.WAVES).concat(Object.keys(score.FILTERS), Object.keys(score.MAKE)).join(', ')]],
      ],
    });
  }
  function told(list) {
    return Object.keys(list).map(function (k) {
      return k + ': ' + (list[k].about || list[k]);
    });
  }
  function grouped(list) {
    var by = {};
    Object.keys(list).forEach(function (k) {
      (by[list[k].group] = by[list[k].group] || []).push(k);
    });
    return Object.keys(by).map(function (g) {
      return g + ': ' + by[g].join(', ');
    });
  }

  return {
    marks: marks,
    report: report,
    put: put,
    tempo: tempo,
    line: line,
    addSound: addSound,
    addTake: addTake,
    free: free,
    taste: taste,
    tones: tones,
    beat: beat,
    step: step,
    isScala: function (t) {
      return !!Tables().scala(t);
    },
    catalog: catalog,
  };
}
