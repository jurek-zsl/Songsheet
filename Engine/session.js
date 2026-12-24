// What the app and the noctave tool ask of the sound engine: play a song bar by bar, or make all of it for a file.
// Needs reader.js and sound.js. Sound files are handed over as waves: { name: [left, right] }.

function Studio() {
  var score = Score(),
    engine = Engine();

  function open(text, waves, place) {
    var song = score.read(text, waves && waves['.scl']);
    song.wave = {};
    Object.keys(song.samples).forEach(function (name) {
      song.wave[name] = (waves && waves[name]) || [new Float32Array(2), new Float32Array(2)];
    });
    if (place >= 0) {
      var part = song.bars.filter(function (b) {
        return b.place === place;
      });
      if (part.length) song.bars = part;
    }
    return song;
  }

  // The words that sound in one bar: start, end, from when, until when (0 to 1), and again.
  function lights(song, where) {
    var out = [],
      time = score.clock(song, where);
    function place(x) {
      x = score.swing(song, where, Math.min(1, x));
      return time ? time.at(x) / time.seconds : x;
    }
    function add(a, b, from, to) {
      out.push(a, b, place(from), place(to));
    }
    song.sections[where.section].all.forEach(function (t) {
      var n = t.bars.length;
      if (t.loop && score.heard(song, t)) {
        var beats = score.of(song, where, 'beats');
        score.looped(song, where, t).forEach(function (e) {
          add(e.start, e.end, e.t, e.t + (e.first * t.loop.unit) / beats);
          if (e.word && e.word.at) add(e.word.at[0], e.word.at[1], e.t, e.t + (e.first * t.loop.unit) / beats);
        });
      }
      if (!n || !score.heard(song, t, where.bar)) return;
      var bar = where.bar % n;
      t.bars[bar].forEach(function (e) {
        add(e.start, e.end, e.t, e.t + (e.held.length ? e.held[0][1] - e.t + (e.held[0][0] > bar ? 1 : 0) : e.d));
        if (e.word && e.word.at) add(e.word.at[0], e.word.at[1], e.t, e.t + e.d);
      });
      t.bars.forEach(function (b) {
        b.forEach(function (e) {
          e.held.forEach(function (h) {
            if (h[0] === bar) add(h[3], h[4], h[1], h[1] + h[2]);
          });
        });
      });
    });
    return new Float64Array(out);
  }

  // Plays round and round, and takes a changed song in between two bars.
  function Live() {
    var desk = engine.Desk(),
      song = null,
      id = 0,
      tick = 0,
      index = 0,
      last = null,
      ahead = null; // the notes of the coming bar that are not worked out yet
    return {
      // jump: the place in the play line to go to, or -1 to go on where we were, also when bars came or went
      set: function (text, waves, number, loop, jump) {
        song = open(text, waves, loop);
        id = number;
        index = 0;
        song.bars.forEach(function (b, i) {
          if (jump >= 0) {
            if (b.place === jump && !b.bar) index = i;
          } else if (last && b.place === last.place && b.bar === last.bar) index = i + 1;
        });
        ahead = null;
        return song.bars.length;
      },
      // Works out one note of the coming bar, for when there is nothing else to do. The engine keeps it, so next() has
      // less to do and never makes a long chord in one go. It changes nothing in the sound. Says whether there is more.
      prepare: function () {
        if (!song || !song.bars.length) return false;
        var where = song.bars[index % song.bars.length];
        if (!ahead) {
          var knobs = {};
          song.sections[where.section].all.forEach(function (t) {
            knobs[t.id] = t.knobs;
          });
          ahead = score.barEvents(song, where, tick).map(function (e) {
            return [e, knobs[e.id]];
          });
        }
        var note = ahead.pop();
        if (note) engine.voice(note[0], song, score.of(song, where, 'tempo'), note[1]);
        return ahead.length > 0;
      },
      next: function () {
        if (!song || !song.bars.length) return null;
        var i = index % song.bars.length,
          where = song.bars[i],
          bar = desk.bar(song, score, where, tick, false);
        tick++;
        index = i + 1;
        last = where;
        ahead = null;
        return {
          L: bar.L,
          R: bar.R,
          n: bar.n,
          id: id,
          section: where.section,
          bar: where.bar,
          bars: song.sections[where.section].length,
          place: where.place,
          name: song.sections[where.section].name,
          peaks: JSON.stringify(bar.peaks),
          lights: lights(song, where),
        };
      },
    };
  }

  // The whole song once, or one place of it, and then what rings on. next() gives null when it is over.
  function Whole(text, waves, place, stems) {
    var song = open(text, waves, place),
      desk = engine.Desk(),
      k = 0,
      tail = 0,
      over = !song.bars.length,
      empty = {};
    Object.keys(song).forEach(function (x) {
      empty[x] = song[x];
    });
    empty.sections = song.sections.map(function (s) {
      var c = {};
      Object.keys(s).forEach(function (x) {
        c[x] = s[x];
      });
      c.all = [];
      return c;
    });
    function give(bar, where) {
      return {
        L: bar.L,
        R: bar.R,
        n: bar.n,
        place: where ? where.place : -1,
        stems: bar.stems,
        names: Object.keys(bar.stems || {}),
      };
    }
    return {
      bars: song.bars.length,
      next: function () {
        if (over) return null;
        if (k < song.bars.length) {
          var where = song.bars[k];
          return give(desk.bar(song, score, where, k++, stems), where);
        }
        if (tail >= 12) return null;
        var out = desk.bar(empty, score, song.bars[song.bars.length - 1], tail++, stems),
          loudest = 0;
        for (var e = 0; e < out.n; e++) loudest = Math.max(loudest, Math.abs(out.L[e]), Math.abs(out.R[e]));
        if (loudest < 0.0007) {
          over = true;
          return null;
        }
        if (desk.quiet() && loudest < 0.002) over = true;
        return give(out, null);
      },
    };
  }

  return { score: score, lights: lights, open: open, Live: Live, Whole: Whole };
}
