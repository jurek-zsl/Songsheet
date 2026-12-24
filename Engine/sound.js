// The sound: everything is worked out here, there are no recordings. Engine().Desk() makes a song one bar at a time.
// It began as the engine of the Songsheet plugin; Tests/fingerprints.txt makes sure that old songs still sound as they did there.

function Engine() {
  var RATE = 44100,
    TAU = Math.PI * 2;
  var seed = 7;
  function hiss() {
    seed = (Math.imul(seed, 1103515245) + 12345) | 0;
    return seed / 2147483648;
  }
  function hertz(n) {
    return 440 * Math.pow(2, (n - 69) / 12);
  }
  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }

  // ---- small tools that work on a whole sound at once

  var ring = 0; // extra seconds a sound needs, because its track has a long release
  var shape = null; // the track's own attack and release
  function room(sec) {
    return new Float32Array(Math.max(1, Math.ceil((sec + ring) * RATE)));
  }
  function sine(out, freq, amp, fall, from) {
    // a sine that dies away; fall: seconds until it is 1/1000 as loud, or 0 to stay
    var w = (TAU * freq) / RATE;
    if (freq > RATE * 0.45) return;
    var c = 2 * Math.cos(w),
      y1 = 0,
      y2 = -Math.sin(w),
      g = amp,
      k = fall ? Math.pow(0.001, 1 / (fall * RATE)) : 1,
      y,
      n = fall ? Math.min(out.length, Math.ceil((from || 0) + fall * RATE)) : out.length;
    for (var i = from || 0; i < n; i++) {
      y = c * y1 - y2;
      y2 = y1;
      y1 = y;
      out[i] += y * g;
      g *= k;
    }
  }
  function fade(out, attack, len, release) {
    // in and out, without clicks
    if (shape && shape.attack >= 0) attack = Math.max(0.0005, shape.attack);
    if (shape && shape.release >= 0) release = Math.max(0.002, shape.release);
    var a = Math.max(1, attack * RATE),
      r = Math.max(1, release * RATE),
      e = Math.min(out.length, Math.max(0, len * RATE)),
      i;
    for (i = 0; i < a && i < out.length; i++) out[i] *= i / a;
    for (i = Math.floor(e); i < out.length; i++) {
      var x = 1 - (i - e) / r;
      out[i] *= x > 0 ? x * x : 0;
    }
    return out;
  }
  function saws(out, freq, voices, spread, amp, width) {
    // several saw waves (or pulses) a little out of tune, smoothed so they do not whistle
    for (var v = 0; v < voices; v++) {
      var dt = (freq * Math.pow(2, (spread * (voices > 1 ? v / (voices - 1) - 0.5 : 0)) / 12)) / RATE,
        p = (v * 0.377 + 0.1) % 1,
        a = amp / Math.sqrt(voices),
        i,
        x,
        s,
        q;
      for (i = 0; i < out.length; i++) {
        s = 2 * p - 1 - smooth(p, dt);
        if (width) {
          q = p + width;
          if (q >= 1) q -= 1;
          s -= 2 * q - 1 - smooth(q, dt);
        }
        out[i] += s * a;
        p += dt;
        if (p >= 1) p -= 1;
      }
    }
  }
  function smooth(p, dt) {
    // rounds the jump of a saw wave
    if (p < dt) {
      p /= dt;
      return p + p - p * p - 1;
    }
    if (p > 1 - dt) {
      p = (p - 1) / dt;
      return p * p + p + p + 1;
    }
    return 0;
  }
  function low(out, from, to, time, q) {
    // a low-pass filter that closes from one pitch to another
    var a = 0,
      b = 0,
      k = Math.pow(Math.pow(0.001, 1 / (Math.max(0.01, time) * RATE)), 16),
      g = 1,
      damp = 1 / (q || 0.8),
      f = 0,
      i,
      h;
    for (i = 0; i < out.length; i++) {
      if (!(i & 15)) {
        f = 2 * Math.sin(Math.PI * Math.min(0.16, (to + (from - to) * g) / RATE));
        g *= k;
      }
      b += f * a;
      h = out[i] - b - damp * a;
      a += f * h;
      out[i] = b;
    }
  }
  function high(out, cut) {
    var k = Math.exp((-TAU * cut) / RATE),
      l = 0,
      i;
    for (i = 0; i < out.length; i++) {
      l = out[i] * (1 - k) + l * k;
      out[i] -= l;
    }
  }
  function band(out, freq, q, into, amp) {
    // a resonant band, added to another sound
    var g = Math.tan(Math.PI * Math.min(0.45, freq / RATE)),
      k = 1 / q,
      a1 = 1 / (1 + g * (g + k)),
      s1 = 0,
      s2 = 0,
      i,
      v1,
      v2,
      v3;
    for (i = 0; i < out.length; i++) {
      v3 = out[i] - s2;
      v1 = a1 * s1 + a1 * g * v3;
      v2 = s2 + g * v1;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      into[i] += v1 * k * amp;
    }
  }
  function noise(out, amp, fall, from) {
    var g = amp,
      k = Math.pow(0.001, 1 / (fall * RATE));
    for (var i = from || 0; i < out.length; i++) {
      out[i] += hiss() * g;
      g *= k;
    }
  }
  function heat(out, amount) {
    // drive: soft at first, then broken
    var g = 1 + amount * amount * 30,
      c = 1 / Math.tanh(Math.min(6, g * 0.9)),
      i;
    for (i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * g) * c * (1 - amount * 0.35);
    return out;
  }
  function metal(out, base, amp, fall) {
    // six square waves that do not fit together sound like a cymbal
    var fs = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523],
      ps = [0, 0.1, 0.3, 0.5, 0.7, 0.9],
      g = amp,
      k = Math.pow(0.001, 1 / (fall * RATE)),
      i,
      j,
      s;
    for (i = 0; i < out.length; i++) {
      s = 0;
      for (j = 0; j < 6; j++) {
        ps[j] += (base * fs[j]) / RATE;
        if (ps[j] >= 1) ps[j] -= 1;
        s += ps[j] < 0.5 ? 1 : -1;
      }
      out[i] += (s / 6) * g;
      g *= k;
    }
  }
  function thump(out, from, to, sweep, fall, amp, note) {
    // a sine that drops: the body of kicks and toms
    var p = 0,
      i,
      t;
    for (i = 0; i < out.length; i++) {
      t = i / RATE;
      p += (TAU * (to + (from - to) * Math.exp(-t * sweep)) * (note || 1)) / RATE;
      out[i] += amp * Math.sin(p) * Math.exp((-6.9 * t) / fall);
    }
  }

  // ---- the first ten instruments

  var PLAY = {
    piano: function (f, len) {
      var fall = Math.max(0.9, 7 - (Math.log(f / 55) / Math.LN2) * 1.1),
        o = room(Math.min(len + 0.35, fall)),
        n,
        amps = [1, 0.55, 0.32, 0.2, 0.11, 0.07, 0.04];
      for (n = 1; n < 8; n++)
        sine(
          o,
          f * n * Math.sqrt(1 + 0.0004 * n * n),
          0.36 * amps[n - 1] * (f > 700 ? Math.pow(0.8, n) * 1.2 : 1),
          fall / (0.6 + 0.4 * n)
        );
      noise(o, 0.03, 0.03);
      return fade(o, 0.003, len, 0.3);
    },
    organ: function (f, len) {
      var o = room(len + 0.08);
      [
        [0.5, 0.5],
        [1, 1],
        [2, 0.6],
        [3, 0.35],
        [4, 0.25],
        [6, 0.1],
        [8, 0.1],
      ].forEach(function (p) {
        sine(o, f * p[0], 0.13 * p[1], 0);
      });
      return fade(o, 0.012, len, 0.07);
    },
    bass: function (f, len) {
      var o = room(len + 0.12);
      saws(o, f, 2, 0.08, 0.5);
      low(o, 1400, 260, 0.5, 1.1);
      sine(o, f, 0.4, 0);
      return fade(o, 0.005, len, 0.1);
    },
    lead: function (f, len) {
      var o = room(len + 0.15);
      saws(o, f, 3, 0.14, 0.24, 0.5);
      low(o, Math.min(6500, f * 9), Math.min(4200, f * 4 + 500), 0.6, 0.9);
      return fade(o, 0.008, len, 0.13);
    },
    chip: function (f, len) {
      var o = room(len + 0.03);
      saws(o, f, 1, 0, 0.17, 0.25);
      return fade(o, 0.002, len, 0.025);
    },
    pad: function (f, len) {
      var o = room(len + 0.9);
      saws(o, f, 3, 0.2, 0.24);
      low(o, 500, 1500, 2.5, 0.7);
      return fade(o, Math.min(0.45, len * 0.6), len, 0.85);
    },
    strings: function (f, len) {
      var o = room(len + 0.45);
      saws(o, f, 4, 0.18, 0.24);
      low(o, 1200, 3000, 0.8, 0.6);
      high(o, 160);
      return fade(o, Math.min(0.14, len * 0.5), len, 0.42);
    },
    flute: function (f, len) {
      var o = room(len + 0.12),
        p = 0,
        i,
        w = TAU / RATE;
      for (i = 0; i < o.length; i++) {
        var t = i / RATE,
          v = 1 + 0.004 * Math.sin(w * 5.2 * i) * Math.min(1, t * 2.5);
        p += f * v * w;
        o[i] = 0.3 * Math.sin(p) + 0.05 * Math.sin(2 * p) + 0.018 * Math.sin(3 * p) + hiss() * 0.008;
      }
      noise(o, 0.045, 0.08);
      return fade(o, 0.045, len, 0.11);
    },
    bell: function (f) {
      var o = room(Math.max(1.2, 3 - f / 900)),
        s = o.length / RATE;
      [
        [1, 1, 1],
        [2, 0.5, 0.75],
        [2.76, 0.42, 0.5],
        [5.4, 0.22, 0.28],
        [8.93, 0.1, 0.14],
      ].forEach(function (p) {
        sine(o, f * p[0], 0.24 * p[1], s * p[2]);
      });
      return fade(o, 0.002, s - 0.05, 0.05);
    },
    pluck: function (f, len) {
      var o = room(Math.min(len + 0.6, 3.5)),
        size = RATE / f,
        n = Math.max(2, Math.floor(size - 0.5)),
        frac = clamp(size - 0.5 - n, 0, 1),
        line = new Float32Array(n + 1),
        i,
        y,
        prev = 0,
        last = 0,
        at = 0,
        was = 0,
        keep = Math.pow(0.001, 1 / (f * Math.max(0.8, 4.5 - f / 300)));
      for (i = 0; i <= n; i++) {
        last = 0.45 * last + 0.55 * hiss();
        line[i] = last;
      }
      for (i = 0; i < o.length; i++) {
        y = line[at];
        var v = y * (1 - frac) + was * frac;
        was = y;
        line[at] = (v + prev) * 0.5 * keep;
        prev = v;
        o[i] = v * 0.62;
        if (++at >= n) at = 0;
      }
      high(o, 50);
      return fade(o, 0.001, len, 0.5);
    },

    // ---- and some that are not made of simple waves
    epiano: function (f, len) {
      var o = room(len + 0.4),
        p = 0,
        q = 0,
        w = (TAU * f) / RATE,
        i,
        t;
      for (i = 0; i < o.length; i++) {
        t = i / RATE;
        p += w;
        q += w * 14.02;
        o[i] =
          0.34 * Math.sin(p + (1.3 * Math.exp(-t * 2.2) + 0.15) * Math.sin(p)) * Math.exp(-t * (0.5 + f / 900)) +
          (f < 1300 ? 0.045 * Math.sin(q) * Math.exp(-t * 14) : 0);
      }
      return fade(o, 0.002, len, 0.25);
    },
    boom: function (f, len, to) {
      // the 808: a long sine with a kick at the start, warm enough to be heard on small speakers
      var o = room(len + 0.12),
        p = 0,
        i,
        t,
        g = to ? Math.log(to / f) : 0,
        n = len * RATE;
      for (i = 0; i < o.length; i++) {
        t = i / RATE;
        p += (TAU * f * Math.exp(g * bent(i / n)) * (1 + 1.6 * Math.exp(-t * 45))) / RATE;
        o[i] = Math.tanh(1.9 * Math.sin(p) * Math.exp(-t * 0.55)) * 0.62;
      }
      noise(o, 0.1, 0.008);
      return fade(o, 0.002, len, 0.11);
    },
    growl: function (f, len, to) {
      var a = room(len + 0.1),
        o = room(len + 0.1),
        p = 0,
        q = 0,
        i,
        t,
        g = to ? Math.log(to / f) : 0,
        n = len * RATE,
        w;
      for (i = 0; i < a.length; i++) {
        t = i / RATE;
        w = (TAU * f * Math.exp(g * bent(i / n))) / RATE;
        p += w;
        q += w * 2.005;
        a[i] = Math.sin(p + (3.2 + 2.4 * Math.sin(t * 17)) * Math.sin(q + 1.4 * Math.sin(p * 0.5)));
      }
      band(a, 420, 2.2, o, 1.1);
      band(a, 1150, 3, o, 0.9);
      band(a, 2500, 4, o, 0.6);
      sine(o, f, to ? 0 : 0.45, 0);
      return fade(heat(o, 0.45), 0.004, len, 0.08);
    },
    choir: function (f, len) {
      var a = room(len + 0.7),
        o = room(len + 0.7),
        w = TAU / RATE,
        v,
        i,
        p,
        dt;
      for (v = 0; v < 4; v++) {
        p = (v * 0.31) % 1;
        for (i = 0; i < a.length; i++) {
          dt =
            (f * (1 + (v - 1.5) * 0.0035 + 0.006 * Math.sin(w * (4.6 + v * 0.35) * i + v) * Math.min(1, i / RATE))) /
            RATE;
          a[i] += (2 * p - 1 - smooth(p, dt)) * 0.3;
          p += dt;
          if (p >= 1) p -= 1;
        }
      }
      [
        [730, 6, 1],
        [1090, 8, 0.7],
        [2440, 9, 0.35],
        [3400, 9, 0.16],
      ].forEach(function (b) {
        band(a, b[0], b[1], o, b[2]);
      });
      low(a, 380, 380, 1, 0.7);
      for (i = 0; i < o.length; i++) o[i] = o[i] * 0.9 + a[i] * 0.4;
      return fade(o, Math.min(0.22, len * 0.5), len, 0.65);
    },
    mallet: function (f, len) {
      var o = room(Math.min(1.4, len + 0.5));
      sine(o, f, 0.5, 0.8);
      sine(o, f * 3.98, 0.16, 0.22);
      sine(o, f * 9.6, 0.07, 0.07);
      noise(o, 0.06, 0.012);
      return fade(o, 0.001, Math.max(len, 0.5), 0.4);
    },
    glass: function (f, len) {
      var o = room(len + 1.2),
        p = 0,
        w = (TAU * f) / RATE,
        i,
        t;
      for (i = 0; i < o.length; i++) {
        t = i / RATE;
        p += w * (1 + 0.0015 * Math.sin(t * 27));
        o[i] =
          0.2 * Math.sin(p + 0.8 * Math.sin(p * 2.001 + t)) +
          0.09 * Math.sin(p * 2.003 + 0.7 * Math.sin(p * 3.5)) +
          0.05 * Math.sin(p * 4.01) * (0.6 + 0.4 * Math.sin(t * 5));
      }
      return fade(o, Math.min(0.3, len * 0.5), len, 1.1);
    },
    guitar: function (f, len) {
      var o = PLAY.pluck(f, len + 0.05),
        q = PLAY.pluck(f * 1.003, len + 0.05),
        i;
      for (i = 0; i < o.length && i < q.length; i++) o[i] = (o[i] + q[i]) * 1.4;
      heat(o, 0.55);
      low(o, 3600, 3000, 1, 0.9);
      high(o, 90);
      return fade(o, 0.001, len, 0.12);
    },
  };
  function bent(x) {
    // how far a slide is: it waits, then goes
    x = clamp((x - 0.25) / 0.6, 0, 1);
    return x * x * (3 - 2 * x);
  }

  // Sounds made of waves. The same recipe is behind "sound name: saw x3 detune 20 ..." on the page.
  //   waves, voices, detune (hundredths of a half step), spread (how wide), sub, noise, cut, fall (how far cut falls), decay (of that),
  //   res, attack, release, drive, fm, ratio, vibrato, octave, bend
  var MADE = {
    sub: { waves: ['sine'], drive: 12, attack: 4, release: 60, gain: 1.5 },
    reese: {
      waves: ['saw'],
      voices: 4,
      detune: 34,
      spread: 45,
      sub: 60,
      cut: 750,
      res: 22,
      drive: 25,
      attack: 6,
      release: 80,
    },
    acid: { waves: ['saw'], cut: 260, fall: 3200, decay: 190, res: 82, drive: 35, attack: 2, release: 40 },
    clav: { waves: ['pulse'], cut: 900, fall: 5000, decay: 130, res: 35, attack: 1, release: 50, drive: 12, fade: 700 },
    supersaw: { waves: ['saw'], voices: 7, detune: 36, spread: 90, cut: 9000, attack: 8, release: 220, thin: 0.7 },
    stab: {
      waves: ['saw', 'square'],
      voices: 3,
      detune: 22,
      spread: 60,
      cut: 700,
      fall: 6500,
      decay: 260,
      res: 25,
      attack: 1,
      release: 90,
      drive: 22,
      fade: 650,
    },
    hoover: {
      waves: ['saw', 'pulse'],
      voices: 5,
      detune: 55,
      spread: 80,
      sub: 55,
      cut: 4200,
      res: 12,
      bend: -7,
      vibrato: 18,
      drive: 25,
      attack: 10,
      release: 200,
    },
    synthstrings: {
      waves: ['saw'],
      voices: 6,
      detune: 24,
      spread: 85,
      cut: 5200,
      fall: -2600,
      decay: 260,
      res: 5,
      attack: 38,
      release: 420,
      vibrato: 7,
      thin: 0.9,
    },
    brass: {
      waves: ['saw'],
      voices: 4,
      detune: 16,
      spread: 50,
      cut: 3400,
      fall: -2900,
      decay: 160,
      res: 12,
      attack: 22,
      release: 140,
      drive: 10,
    },
  };
  function made(r, f, len, to) {
    var release = shape && shape.release >= 0 ? shape.release : (r.release === undefined ? 90 : r.release) / 1000,
      attack = shape && shape.attack >= 0 ? shape.attack : (r.attack === undefined ? 4 : r.attack) / 1000,
      n = Math.ceil((len + release) * RATE) + 32,
      L = new Float32Array(n),
      R = new Float32Array(n),
      waves = r.waves && r.waves.length ? r.waves : ['saw'],
      voices = r.voices || waves.length,
      i,
      v,
      g = to ? Math.log(to / f) : 0,
      bend = ((r.bend || 0) * Math.LN2) / 12,
      vib = (r.vibrato || 0) * 0.0004,
      blocks = Math.ceil(n / 32) + 1,
      pitch = new Float32Array(blocks),
      hold = len * RATE,
      sway = r.sway ? [r['sway-cut'] || 0, r['sway-loud'] || 0, r['sway-pitch'] || 0] : [0, 0, 0],
      extra = r.partials || r['fm-fall'] ? { frames: r.partials && r.partials.frames, morph: (r.morph || 1000) / 1000, fall: r['fm-fall'] } : null;
    if (r.sway && !sway[0] && !sway[1] && !sway[2]) sway[r.cut || r.fall ? 0 : 1] = 40;
    f *= Math.pow(2, r.octave || 0);
    if (voices < waves.length) voices = waves.length;
    for (i = 0; i < blocks; i++) {
      var t = (i * 32) / RATE;
      pitch[i] =
        Math.exp(g * bent((i * 32) / hold) + bend * Math.exp(-t * 28)) *
        (1 + vib * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 3));
      if (sway[2]) pitch[i] *= Math.pow(2, (sway[2] / 1200) * Math.sin(TAU * r.sway * t));
    }
    for (v = 0; v < voices; v++) {
      var place = voices > 1 ? (v / (voices - 1)) * 2 - 1 : 0,
        // voices are not evenly apart, or they would beat like a clock
        off = place * (0.8 + 0.2 * Math.abs(place)) + (v % 2 ? 0.07 : -0.05) * (voices > 2 ? 1 : 0),
        side = ((r.spread || 0) / 100) * (v % 2 ? 1 : -1) * (voices > 1 ? 0.4 + 0.6 * Math.abs(place) : 0),
        a = 0.34 / Math.sqrt(voices);
      wave(
        L,
        R,
        waves[v % waves.length],
        f * Math.pow(2, (off * (r.detune || 0)) / 2400),
        (v * 0.377 + 0.13) % 1,
        a * Math.min(1, 1 - side),
        a * Math.min(1, 1 + side),
        pitch,
        ((r.fm || 0) / 100) * 6,
        r.ratio || 2,
        extra
      );
    }
    if (r.sub) wave(L, R, 'sine', f / 2, 0, r.sub * 0.0045, r.sub * 0.0045, pitch, 0, 1);
    if (r.noise)
      for (i = 0; i < n; i++) {
        L[i] += hiss() * r.noise * 0.003;
        R[i] += hiss() * r.noise * 0.003;
      }
    if (r.thin) {
      high(L, f * r.thin);
      high(R, f * r.thin);
    }
    if (sway[0] || (r.type && r.type !== 'lowpass')) {
      hollow(L, r, sway[0]);
      if (r.spread || r.noise) hollow(R, r, sway[0]);
    } else if (r.cut || r.fall) {
      var cut = r.cut || 400;
      sweep(L, cut + (r.fall || 0), cut, (r.decay || 250) / 1000, r.res || 0);
      sweep(R, cut + (r.fall || 0), cut, (r.decay || 250) / 1000, r.res || 0);
    }
    if (r.drive) {
      heat(L, r.drive / 100);
      heat(R, r.drive / 100);
    }
    var held = r.sustain === undefined ? null : r.sustain / 100,
      fall = r.fade || held !== null ? Math.exp(-6.9 / (((r.fade || 300) / 1000) * RATE)) : 1,
      e = r.gain || 1,
      A = Math.max(1, attack * RATE),
      B = Math.max(1, release * RATE),
      x;
    for (i = 0; i < n; i++) {
      x = held === null ? e : held + (1 - held) * e;
      if (sway[1]) x *= 1 - (sway[1] / 100) * (0.5 - 0.5 * Math.cos((TAU * r.sway * i) / RATE));
      if (i < A) x *= i / A;
      if (i > hold) {
        x *= Math.max(0, 1 - (i - hold) / B);
        x *= Math.max(0, 1 - (i - hold) / B);
      }
      e *= fall;
      L[i] *= x;
      R[i] *= x;
    }
    return r.spread ? [L, R] : [L, L];
  }
  function hollow(o, r, sway) {
    // the filter of a sound of your own when it is not the usual one, or when it moves up and down
    var g = 0,
      a1 = 0,
      a2 = 0,
      s1 = 0,
      s2 = 0,
      e = 1,
      cut = r.cut || (r.sway && !r.type ? 1200 : 400),
      res = r.res || 0,
      k = 2 - 1.93 * Math.pow(res / 100, 0.6),
      down = 1 - res / 260,
      fall = Math.exp((-3 * 16) / (Math.max(0.005, (r.decay || 250) / 1000) * RATE)),
      v1,
      v2,
      v3,
      i;
    for (i = 0; i < o.length; i++) {
      if (!(i & 15)) {
        g = cut + (r.fall || 0) * e;
        if (sway) g *= Math.pow(2, (sway / 100) * 2.5 * Math.sin((TAU * r.sway * i) / RATE));
        g = Math.tan(Math.PI * clamp(g / RATE, 0.0007, 0.45));
        e *= fall;
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
      }
      v3 = o[i] - s2;
      v1 = a1 * s1 + a2 * v3;
      v2 = s2 + g * v1;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      o[i] = r.type === 'highpass' ? (o[i] - k * v1 - v2) * down : r.type === 'bandpass' ? v1 * Math.min(1, k) * 1.4 : r.type === 'notch' ? o[i] - k * v1 : v2 * down;
    }
  }
  var shapes = {};
  function shaped(partials, f) {
    // one turn of a wave, from how loud its partials are; those that are too high to be heard are left out
    var most = Math.max(1, Math.min(partials.length, Math.floor(19000 / f))),
      key = most + ':' + partials.join(','),
      o = shapes[key],
      top = 0,
      i,
      j;
    if (o) return o;
    o = new Float32Array(2049);
    for (j = 0; j < most; j++) if (partials[j]) for (i = 0; i < 2048; i++) o[i] += partials[j] * Math.sin((TAU * i * (j + 1)) / 2048);
    for (i = 0; i < 2048; i++) top = Math.max(top, Math.abs(o[i]));
    for (i = 0; i < 2048; i++) o[i] *= 0.9 / (top || 1);
    o[2048] = o[0];
    return (shapes[key] = o);
  }
  function wave(L, R, kind, f, p, gl, gr, pitch, fm, ratio, extra) {
    var n = L.length,
      i,
      s,
      dt = 0,
      q,
      m = 0;
    if (f > RATE * 0.4) return;
    var turns =
        kind === 'partials' &&
        extra.frames.map(function (x) {
          return shaped(x, f);
        }),
      from = turns && turns[0],
      to = from,
      mix = 0,
      less = extra && extra.fall ? Math.exp((-3 * 32) / ((extra.fall / 1000) * RATE)) : 0;
    for (i = 0; i < n; i++) {
      if (!(i & 31)) {
        dt = Math.min(0.45, (f * pitch[i >> 5]) / RATE);
        if (less && fm) fm = Math.max(1e-6, fm * less);
        if (turns && turns.length > 1) {
          mix = Math.min(turns.length - 1 - 1e-6, (i / RATE / extra.morph) * (turns.length - 1));
          from = turns[mix | 0];
          to = turns[(mix | 0) + 1];
          mix -= mix | 0;
        }
      }
      q = p;
      if (fm) {
        m += dt * ratio;
        if (m >= 1) m -= Math.floor(m);
        q = p + (fm * Math.sin(TAU * m)) / TAU;
        q -= Math.floor(q);
      }
      if (kind === 'saw') s = 2 * q - 1 - (fm ? 0 : smooth(q, dt));
      else if (kind === 'sine') s = Math.sin(TAU * q);
      else if (turns) {
        s = q * 2048;
        w = s | 0;
        s -= w;
        s = (from[w] + (from[w + 1] - from[w]) * s) * (1 - mix) + (mix ? (to[w] + (to[w + 1] - to[w]) * s) * mix : 0);
      }
      else if (kind === 'tri') s = q < 0.5 ? 4 * q - 1 : 3 - 4 * q;
      else {
        var w = q + (kind === 'pulse' ? 0.22 : 0.5);
        if (w >= 1) w -= 1;
        s = 0.8 * (2 * q - 1 - smooth(q, dt) - (2 * w - 1 - smooth(w, dt)));
      }
      L[i] += s * gl;
      R[i] += s * gr;
      p += dt;
      if (p >= 1) p -= 1;
    }
  }
  function sweep(o, from, to, time, res) {
    // a low-pass filter that can sing, moving from one place to another
    var g = 0,
      k = 2 - 1.93 * Math.pow(res / 100, 0.6),
      a1 = 0,
      a2 = 0,
      s1 = 0,
      s2 = 0,
      e = 1,
      fall = Math.exp((-3 * 16) / (Math.max(0.005, time) * RATE)),
      v1,
      v2,
      v3,
      i,
      down = 1 - res / 260;
    for (i = 0; i < o.length; i++) {
      if (!(i & 15)) {
        g = Math.tan(Math.PI * clamp((to + (from - to) * e) / RATE, 0.0007, 0.45));
        e *= fall;
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
      }
      v3 = o[i] - s2;
      v1 = a1 * s1 + a2 * v3;
      v2 = s2 + g * v1;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      o[i] = v2 * down;
    }
  }

  // ---- drums

  var HIT = {
    kick: function () {
      var o = room(0.42),
        p = 0,
        i;
      for (i = 0; i < o.length; i++) {
        var t = i / RATE;
        p += (TAU * (46 + 130 * Math.exp(-t * 32))) / RATE;
        o[i] = 0.95 * Math.sin(p) * Math.exp(-t * 9);
      }
      noise(o, 0.12, 0.012);
      return fade(o, 0.001, 0.36, 0.06);
    },
    snare: function () {
      var o = room(0.3),
        b = room(0.3);
      noise(b, 0.5, 0.2);
      high(b, 1300);
      for (var i = 0; i < o.length; i++) o[i] = b[i];
      sine(o, 186, 0.42, 0.14);
      sine(o, 331, 0.2, 0.09);
      return fade(o, 0.001, 0.25, 0.05);
    },
    hat: function () {
      var o = room(0.09);
      noise(o, 0.34, 0.06);
      high(o, 7000);
      high(o, 5000);
      return fade(o, 0.001, 0.07, 0.02);
    },
    open: function () {
      var o = room(0.5);
      noise(o, 0.3, 0.42);
      high(o, 6500);
      high(o, 5000);
      return fade(o, 0.001, 0.4, 0.1);
    },
    clap: function () {
      var o = room(0.3);
      [0, 0.011, 0.023].forEach(function (t) {
        noise(o, 0.26, 0.03, Math.floor(t * RATE));
      });
      noise(o, 0.26, 0.2, Math.floor(0.03 * RATE));
      high(o, 900);
      low(o, 3800, 3800, 1, 0.9);
      return fade(o, 0.001, 0.25, 0.05);
    },
    tom: function () {
      var o = room(0.45),
        p = 0,
        i;
      for (i = 0; i < o.length; i++) {
        var t = i / RATE;
        p += (TAU * (98 + 70 * Math.exp(-t * 18))) / RATE;
        o[i] = 0.7 * Math.sin(p) * Math.exp(-t * 9);
      }
      return fade(o, 0.001, 0.38, 0.07);
    },
    rim: function () {
      var o = room(0.07);
      sine(o, 1720, 0.4, 0.035);
      sine(o, 820, 0.3, 0.03);
      return fade(o, 0.0005, 0.05, 0.02);
    },
    shaker: function () {
      var o = room(0.11);
      noise(o, 0.28, 0.12);
      high(o, 5200);
      return fade(o, 0.022, 0.08, 0.03);
    },
    crash: function () {
      var o = room(1.8);
      noise(o, 0.62, 1.7);
      high(o, 3500);
      [3170, 4210, 5480, 6930].forEach(function (f) {
        sine(o, f, 0.02, 1.1);
      });
      return fade(o, 0.002, 1.5, 0.3);
    },
    ride: function () {
      var o = room(1.1);
      metal(o, 520, 0.3, 1.1);
      noise(o, 0.08, 0.5);
      high(o, 5200);
      high(o, 3800);
      sine(o, 3420, 0.05, 0.7);
      sine(o, 5130, 0.035, 0.5);
      return fade(o, 0.001, 0.95, 0.15);
    },
    cowbell: function () {
      var a = room(0.4),
        o = room(0.4);
      saws(a, 562, 1, 0, 0.3, 0.5);
      saws(a, 845, 1, 0, 0.3, 0.5);
      band(a, 1100, 1.6, o, 1.2);
      for (var i = 0; i < o.length; i++) o[i] *= Math.exp((-i / RATE) * 13);
      return fade(o, 0.001, 0.33, 0.07);
    },
    conga: function () {
      var o = room(0.4);
      thump(o, 330, 208, 40, 0.42, 0.55);
      noise(o, 0.12, 0.012);
      return fade(o, 0.001, 0.34, 0.06);
    },
    snap: function () {
      var a = room(0.2),
        o = room(0.2);
      noise(a, 0.7, 0.02);
      noise(a, 0.8, 0.09, 600);
      band(a, 2300, 3, o, 1.4);
      band(a, 1500, 4, o, 0.5);
      return fade(o, 0.0005, 0.16, 0.04);
    },
    tamb: function () {
      var o = room(0.26);
      noise(o, 0.22, 0.05);
      noise(o, 0.2, 0.2, 900);
      high(o, 6800);
      [7300, 8900, 10400, 12100].forEach(function (f) {
        sine(o, f, 0.035, 0.22);
      });
      return fade(o, 0.001, 0.2, 0.06);
    },
  };
  // these fill the step they stand on
  var FILL = {
    riser: function (len) {
      var a = room(len + 0.05),
        o = room(len + 0.05),
        n = len * RATE,
        s1 = 0,
        s2 = 0,
        i,
        x,
        g,
        k = 0.45,
        a1,
        v1,
        v3,
        p = 0;
      for (i = 0; i < a.length; i++) {
        x = Math.min(1, i / n);
        g = Math.tan((Math.PI * 300 * Math.pow(38, x)) / RATE);
        a1 = 1 / (1 + g * (g + k));
        v3 = hiss() - s2;
        v1 = a1 * (s1 + g * v3);
        s2 += 2 * g * v1;
        s1 = 2 * v1 - s1;
        p += (TAU * 110 * Math.pow(8, x)) / RATE;
        o[i] = (v1 * 0.55 + 0.05 * Math.sin(p)) * x * x;
      }
      return fade(o, 0.01, len, 0.04);
    },
    faller: function (len) {
      var o = FILL.riser(len),
        r = new Float32Array(o.length),
        n = Math.min(o.length, Math.floor(len * RATE));
      for (var i = 0; i < n; i++) r[i] = o[n - 1 - i];
      return r;
    },
    impact: function (len) {
      var o = room(Math.max(1.5, len)),
        a = room(Math.max(1.5, len));
      thump(o, 150, 34, 14, 1.7, 0.95);
      noise(a, 0.5, 0.9);
      low(a, 5000, 300, 0.7, 0.8);
      for (var i = 0; i < o.length; i++) o[i] = Math.tanh((o[i] + a[i]) * 1.4) * 0.8;
      return fade(o, 0.001, o.length / RATE - 0.3, 0.3);
    },
    zap: function (len) {
      var n = Math.min(len, 0.7),
        o = room(n + 0.03);
      thump(o, 4200, 60, 16 / Math.max(0.15, n), n * 1.6, 0.55);
      return fade(o, 0.001, n, 0.03);
    },
    vinyl: function (len) {
      var o = room(len + 0.02),
        i,
        g = 0,
        next = 500;
      for (i = 0; i < o.length; i++) {
        o[i] = hiss() * 0.006;
        if (--next < 0) {
          g = Math.pow(Math.abs(hiss()), 4) * 0.5;
          next = 300 + Math.abs(hiss()) * 9000;
        }
        o[i] += hiss() * g;
        g *= 0.9;
      }
      high(o, 700);
      return fade(o, 0.01, len, 0.02);
    },
    rain: function (len) {
      var o = room(len + 0.3),
        i,
        l = 0;
      for (i = 0; i < o.length; i++) {
        l += (hiss() - l) * 0.35;
        o[i] = l * 0.12 + (Math.abs(hiss()) > 0.9992 ? hiss() * 0.35 : 0);
      }
      high(o, 500);
      low(o, 6500, 6500, 1, 0.8);
      return fade(o, 0.2, len, 0.28);
    },
  };
  // A kit says how the common drums are built; the rest come from the lists above.
  var KIT = {
    808: {
      kick: { from: 130, to: 47, sweep: 28, fall: 1.1, amp: 0.95, click: 0.05 },
      snare: { tone: [180, 330], ring: 0.16, body: 0.42, air: 0.32, fall: 0.2, high: 1800 },
      hat: { base: 540, fall: 0.055, high: 7200, dust: 0.05 },
      clap: 1,
    },
    909: {
      kick: { from: 260, to: 50, sweep: 38, fall: 0.5, amp: 1, click: 0.3, heat: 0.25 },
      snare: { tone: [190, 285], ring: 0.12, body: 0.4, air: 0.5, fall: 0.24, high: 1100 },
      hat: { base: 610, fall: 0.06, high: 7800, dust: 0.16 },
      clap: 1,
    },
    break: {
      kick: { from: 165, to: 62, sweep: 45, fall: 0.27, amp: 0.95, click: 0.34, heat: 0.3, old: 0.5 },
      snare: { tone: [212, 348, 520], ring: 0.13, body: 0.55, air: 0.62, fall: 0.17, high: 900, heat: 0.4, old: 0.4 },
      hat: { base: 450, fall: 0.07, high: 5200, dust: 0.3, old: 0.3 },
      ride: { base: 395, fall: 0.5, high: 3600, dust: 0.12, bell: 0.05, old: 0.3 },
    },
    trap: {
      kick: { from: 230, to: 52, sweep: 50, fall: 0.34, amp: 1, click: 0.35, heat: 0.35 },
      snare: { tone: [225, 410], ring: 0.08, body: 0.35, air: 0.62, fall: 0.16, high: 1900, heat: 0.25, clap: 0.5 },
      hat: { base: 780, fall: 0.034, high: 9000, dust: 0.22 },
      clap: 1,
    },
    dusty: {
      kick: { from: 140, to: 55, sweep: 34, fall: 0.3, amp: 0.95, click: 0.12, heat: 0.3, old: 0.8 },
      snare: { tone: [172, 262], ring: 0.12, body: 0.5, air: 0.5, fall: 0.18, high: 700, heat: 0.3, old: 0.8 },
      hat: { base: 430, fall: 0.05, high: 5000, dust: 0.25, old: 0.7 },
    },
    hard: {
      kick: { from: 420, to: 51, sweep: 36, fall: 0.5, amp: 1, click: 0.5, heat: 0.95 },
      snare: { tone: [205, 390], ring: 0.16, body: 0.7, air: 0.8, fall: 0.26, high: 800, heat: 0.8 },
      hat: { base: 640, fall: 0.06, high: 6800, dust: 0.35, heat: 0.5 },
      clap: 1,
    },
  };
  var LOUD = { kick: 0.95, snare: 0.95, hat: 0.45, open: 0.45, ride: 0.3, clap: 0.8 };
  function drum(name, kit, len, hard) {
    if (name.indexOf('/') > 0) return INSTRUMENTS.stroke(name.split('/')[0], name.split('/')[1], len, hard);
    if (!HIT[name] && !FILL[name]) return INSTRUMENTS.more(name);
    if (FILL[name]) return FILL[name](Math.max(0.05, len));
    if (!KIT[kit] || !KIT[kit][name === 'open' ? 'hat' : name]) return HIT[name]();
    var o = built(name, kit),
      top = 0,
      i;
    for (i = 0; i < o.length; i++) top = Math.max(top, Math.abs(o[i]));
    for (i = 0; i < o.length; i++) o[i] *= LOUD[name] / top;
    return o;
  }
  function built(name, kit) {
    var k = KIT[kit],
      p = k && k[name === 'open' ? 'hat' : name],
      o,
      a,
      i;
    if (name === 'kick') {
      o = room(p.fall + 0.05);
      thump(o, p.from, p.to, p.sweep, p.fall, p.amp);
      a = room(0.03);
      noise(a, p.click, 0.012);
      low(a, 6000, 6000, 1, 0.8);
      for (i = 0; i < a.length && i < o.length; i++) o[i] += a[i];
      if (p.heat) heat(o, p.heat);
      if (p.old) old(o, p.old);
      return fade(o, 0.0008, p.fall, 0.05);
    }
    if (name === 'snare') {
      o = room(p.fall + 0.08);
      a = room(p.fall + 0.08);
      noise(a, p.air * 0.7, p.fall * 1.25);
      noise(a, p.air * 0.6, 0.03);
      high(a, p.high);
      p.tone.forEach(function (f, i) {
        // the head drops a little when it is hit
        thump(o, f * 1.35, f, 70, p.ring / (1 + i * 0.3), p.body / (1 + i * 0.8));
      });
      for (i = 0; i < o.length; i++) o[i] += a[i];
      if (p.clap) {
        a = HIT.clap();
        for (i = 0; i < a.length && i < o.length; i++) o[i] += a[i] * p.clap;
      }
      if (p.heat) heat(o, p.heat);
      if (p.old) old(o, p.old);
      return fade(o, 0.0005, p.fall, 0.07);
    }
    if (name === 'clap') {
      o = room(0.36);
      a = room(0.36);
      [0, 0.009, 0.019, 0.028].forEach(function (t, i) {
        noise(a, i === 3 ? 0.7 : 0.55, i === 3 ? 0.24 : 0.02, Math.floor(t * RATE));
      });
      band(a, 1150, 1.2, o, 1.9);
      band(a, 2400, 1.6, o, 0.9);
      if (kit === 'hard') heat(o, 0.6);
      return fade(o, 0.001, 0.3, 0.06);
    }
    var fall = name === 'open' ? 0.45 : p.fall;
    o = room(fall + 0.03);
    metal(o, p.base, 1.3, fall);
    noise(o, p.dust * 2, fall);
    high(o, p.high);
    high(o, p.high * 0.7);
    if (p.bell) sine(o, 2950, p.bell, 0.4);
    if (p.heat) heat(o, p.heat);
    if (p.old) old(o, p.old);
    return fade(o, 0.0008, fall, 0.03);
  }
  function old(o, amount) {
    // through an old sampler: fewer steps, less top
    var hold = 0,
      n = 0,
      rate = 1 / (1 + amount * 1.6),
      i,
      steps = Math.pow(2, 12 - amount * 4);
    for (i = 0; i < o.length; i++) {
      n += rate;
      if (n >= 1) {
        n -= 1;
        hold = Math.round(o[i] * steps) / steps;
      }
      o[i] = hold;
    }
    low(o, 11000 - amount * 5000, 11000 - amount * 5000, 1, 0.75);
  }

  // The loop behind "chop": one bar played by our own drummer, with quiet hits in between, in a small room, at the song's speed.
  // [when in sixteenths, what, how hard]
  var GROOVE = [
    [0, 'kick', 1],
    [1.98, 'snare', 0.3],
    [3, 'kick', 0.8],
    [4, 'snare', 1],
    [5.98, 'snare', 0.36],
    [7, 'kick', 0.72],
    [8.02, 'kick', 0.9],
    [9, 'snare', 0.32],
    [10, 'tom', 0.5],
    [11, 'snare', 0.44],
    [12, 'snare', 1],
    [13, 'kick', 0.78],
    [14.02, 'snare', 0.5],
    [15, 'kick', 0.6],
    [0, 'ride', 0.8],
    [2, 'ride', 0.5],
    [4, 'ride', 0.72],
    [6, 'ride', 0.55],
    [8, 'ride', 0.76],
    [10, 'open', 0.42],
    [12, 'ride', 0.7],
    [14, 'ride', 0.62],
    [1, 'hat', 0.2],
    [5, 'hat', 0.24],
    [7, 'hat', 0.26],
    [9, 'hat', 0.2],
    [13, 'hat', 0.24],
    [15, 'hat', 0.3],
  ];
  function loop(kit, tempo) {
    var step = 60 / tempo / 4,
      n = Math.ceil(step * 16 * RATE),
      o = new Float32Array(n),
      wet = new Float32Array(n),
      tail = Math.ceil(0.09 * RATE);
    GROOVE.forEach(function (h, i) {
      var v = drum(h[1], kit || 'break', 0.2),
        at = Math.round((h[0] + (i % 3) * 0.012) * step * RATE),
        speed = 1 + ((i * 7) % 5) * 0.006 - 0.012; // no two hits are the same
      v = pitched(v, speed);
      for (var j = 0; j < v.length; j++)
        o[(at + j) % n] += v[j] * h[2] * (h[1] === 'kick' ? 0.62 : h[1] === 'snare' ? 0.85 : 0.75);
    });
    // a small, hard room
    [0.0113, 0.0171, 0.0237, 0.0311, 0.0419, 0.0573].forEach(function (d, k) {
      var s = Math.round(d * RATE),
        g = 0.2 * Math.pow(0.78, k) * (k % 2 ? -1 : 1);
      for (var j = 0; j < n; j++) wet[(j + s) % n] += o[j] * g;
    });
    low(wet, 5200, 5200, 1, 0.7);
    // brighter, with less rumble
    var top = o.slice();
    high(top, 2600);
    high(o, 55);
    for (var t = 0; t < n; t++) o[t] += top[t] * 0.9;
    // squeezed, so the quiet hits come up
    var env = 0,
      i,
      x;
    for (i = -tail; i < n; i++) {
      x = o[(i + n) % n] + wet[(i + n) % n];
      env = Math.max(Math.abs(x), env * 0.9994);
      if (i >= 0) o[i] = Math.tanh((x / (0.32 + env * 0.75)) * 0.75) * 0.95;
    }
    return o;
  }
  function pitched(v, speed) {
    if (Math.abs(speed - 1) < 1e-6) return v;
    var n = Math.max(1, Math.floor(v.length / speed)),
      o = new Float32Array(n),
      i,
      p,
      k;
    for (i = 0; i < n; i++) {
      p = i * speed;
      k = p | 0;
      o[i] = v[k] + ((k + 1 < v.length ? v[k + 1] : 0) - v[k]) * (p - k);
    }
    return o;
  }
  function backwards(v, n) {
    n = Math.min(n, v.length);
    var o = new Float32Array(n),
      i,
      e = Math.min(n, 200);
    for (i = 0; i < n; i++) o[i] = v[n - 1 - i];
    for (i = 0; i < e; i++) {
      o[i] *= i / e;
      o[n - 1 - i] *= i / 200;
    }
    return o;
  }

  // how much of a sound goes to the room, and how loud it is, when the page says nothing
  var WET = {
    piano: 0.2,
    organ: 0.18,
    bass: 0.02,
    lead: 0.2,
    chip: 0.06,
    pad: 0.35,
    strings: 0.35,
    flute: 0.35,
    bell: 0.4,
    pluck: 0.22,
    drums: 0.07,
    epiano: 0.22,
    glass: 0.4,
    choir: 0.4,
    synthstrings: 0.3,
    mallet: 0.25,
    brass: 0.2,
    guitar: 0.15,
    supersaw: 0.2,
    stab: 0.15,
    hoover: 0.12,
    clav: 0.12,
  };
  var LEVEL = {
    piano: 1,
    organ: 0.8,
    bass: 0.62,
    lead: 0.62,
    chip: 0.7,
    pad: 0.55,
    strings: 0.6,
    flute: 0.8,
    bell: 0.75,
    pluck: 0.95,
    drums: 0.8,
    epiano: 0.95,
    clav: 0.7,
    sub: 0.75,
    boom: 0.95,
    reese: 0.7,
    growl: 0.36,
    acid: 0.6,
    supersaw: 1.5,
    stab: 1.1,
    hoover: 0.4,
    glass: 0.9,
    synthstrings: 1.7,
    choir: 1.3,
    brass: 0.62,
    mallet: 0.9,
    guitar: 0.36,
    chop: 0.72,
  };
  // the instruments of 2.0: [level, how much of the room they stand in]
  var MORE = {
    violin: [0.62, 0.3],
    viola: [0.62, 0.3],
    cello: [0.68, 0.28],
    contrabass: [0.75, 0.2],
    violins: [0.9, 0.35],
    cellos: [0.95, 0.33],
    pizzicato: [1.1, 0.3],
    harp: [0.75, 0.3],
    piccolo: [0.5, 0.3],
    clarinet: [0.58, 0.28],
    oboe: [0.5, 0.28],
    bassoon: [0.58, 0.26],
    sax: [0.62, 0.2],
    recorder: [0.55, 0.25],
    trumpet: [0.6, 0.28],
    trombone: [0.64, 0.28],
    horn: [0.66, 0.35],
    horns: [1.0, 0.35],
    tuba: [0.75, 0.25],
    timpani: [0.9, 0.3],
    harpsichord: [1.0, 0.2],
    celesta: [0.8, 0.3],
    accordion: [0.8, 0.15],
    harmonica: [0.5, 0.18],
    acoustic: [1.0, 0.13],
    nylon: [1.0, 0.16],
    twelve: [0.9, 0.15],
    metal: [1.0, 0.06],
    upright: [1.5, 0.08],
    slap: [1.4, 0.02],
    banjo: [1.0, 0.1],
    mandolin: [1.0, 0.14],
    marimba: [1.0, 0.22],
    vibraphone: [0.75, 0.25],
    xylophone: [1.0, 0.2],
    glockenspiel: [0.5, 0.3],
    tubular: [0.42, 0.35],
    kalimba: [1.0, 0.2],
    steelpan: [0.9, 0.15],
    balafon: [0.9, 0.12],
    oud: [1.0, 0.14],
    ney: [0.55, 0.32],
    duduk: [0.62, 0.35],
    sitar: [0.9, 0.18],
    koto: [1.1, 0.2],
    shamisen: [1.4, 0.14],
    shakuhachi: [0.55, 0.35],
    erhu: [0.55, 0.28],
    kora: [1.0, 0.18],
    bagpipe: [0.42, 0.15],
    saron: [0.6, 0.25],
    bonang: [0.75, 0.25],
    gender: [0.65, 0.3],
    gong: [0.55, 0.35],
    tabla: [0.9, 0.12],
    darbuka: [0.9, 0.12],
    riqq: [0.8, 0.12],
    daf: [0.9, 0.15],
    djembe: [0.9, 0.1],
    dundun: [0.9, 0.1],
    taiko: [1.0, 0.25],
    cajon: [0.9, 0.08],
    bongos: [0.8, 0.1],
    singer: [0.6, 0.32],
  };
  Object.keys(MORE).forEach(function (k) {
    LEVEL[k] = MORE[k][0];
    WET[k] = MORE[k][1];
  });

  var INSTRUMENTS = Instruments({ RATE: RATE, hiss: hiss, fade: fade, room: room, sine: sine, metal: metal });

  // ---- one hit or note, worked out once and kept

  var kept = {},
    keptOrder = [],
    keptSize = 0;
  function voice(e, song, tempo, knobs) {
    var recipe = song.sounds[e.sound],
      len = Math.max(0.02, Math.round(e.len * 200) / 200),
      at = (knobs.attack || [-1])[0],
      re = (knobs.release || [-1])[0],
      key = [
        e.drum || e.sound,
        e.kit || '',
        e.note,
        e.drum && len < 0.12 ? 0 : len,
        e.to || 0,
        e.pitch,
        e.back ? Math.round((e.step || e.len) * 1000) : 0,
        e.slice === undefined ? '' : e.slice + '/' + e.pieces + '/' + tempo,
        at,
        re,
        recipe ? JSON.stringify(recipe) : '',
      ].join(' '),
      play = e.play,
      whole = len,
      v;
    if (play) key += JSON.stringify(play);
    if (e.cut) key += JSON.stringify(e.cut);
    var hard = e.hard === undefined ? 1 : clamp(Math.round(e.hard * 6) / 6, 0.17, 2);
    if (e.hard !== undefined) key += ' h' + hard + '/' + e.take + (e.vowel || '');
    v = kept[key];
    if (v) return v;
    seed = 7 + (e.take || 0) * 1009;
    // a note that bends up is read faster, so it has to be made longer
    if (play && (play.curve || play.vibrato)) len = Math.ceil(len * reach(play) * 200) / 200 + 0.02;
    shape = at >= 0 || re >= 0 ? { attack: at >= 0 ? at / 1000 : -1, release: re >= 0 ? re / 1000 : -1 } : null;
    ring = !e.drum && shape && shape.release > 0 ? shape.release : 0;
    var f = hertz(e.note + (e.drum || e.slice !== undefined ? 0 : e.pitch)),
      to = e.to ? hertz(e.to + e.pitch) : 0,
      speed = Math.pow(2, e.pitch / 12),
      s;
    if (e.drum) {
      ring = 0;
      if (shape) shape.attack = -1;
      v = pitched(drum(e.drum, e.kit, len, hard), speed);
      if (e.back) v = backwards(v, Math.max(200, (e.step || 0.2) * RATE));
    } else if (song.wave[e.sound] && song.wave[e.sound].zones) v = banked(song.wave[e.sound], e.note + e.pitch, len, hard, e.back);
    else if (e.slice !== undefined) {
      s =
        e.sound === 'chop'
          ? [kept['loop' + e.kit + tempo] || (kept['loop' + e.kit + tempo] = loop(e.kit, tempo))]
          : song.wave[e.sound];
      if (e.cut && s) s = taken(s, e, len, speed);
      v = s
        ? s.map(function (w) {
            return slice(
              w,
              e.slice < 0 || e.cut ? 0 : e.slice,
              e.slice < 0 || e.cut ? 1 : e.pieces,
              speed,
              len,
              e.back,
              e.sound === 'chop'
            );
          })
        : new Float32Array(1);
    } else if (song.wave[e.sound]) {
      v = song.wave[e.sound].map(function (w) {
        w = pitched(w, Math.pow(2, (e.note + e.pitch - 60) / 12));
        w = w.slice(0, Math.min(w.length, Math.ceil((len + 0.05 + ring) * RATE)));
        if (e.back) w = backwards(w, w.length);
        return fade(w, 0.001, len, 0.05);
      });
    } else {
      if (recipe) v = made(like(recipe), f, len, to);
      else if (MADE[e.sound]) v = made(MADE[e.sound], f, len, to);
      else if (PLAY[e.sound]) v = PLAY[e.sound](f, len, to);
      else v = INSTRUMENTS.play(e.sound, f, len, hard, e.vowel);
      if (to && !recipe && !MADE[e.sound] && e.sound !== 'boom' && e.sound !== 'growl') v = slid(v, f, to, len);
      if (e.back)
        v = (v.length === 2 ? v : [v]).map(function (w) {
          return backwards(w, Math.round(len * RATE));
        });
    }
    if (v.length !== 2 || !v[0].length) v = v.length === 1 && v[0].length ? [v[0], v[0]] : [v, v];
    if (play) v = acted(v, play, whole);
    ring = 0;
    shape = null;
    kept[key] = v;
    keptOrder.push(key);
    keptSize += v[0].length * (v[0] === v[1] ? 1 : 2);
    while (keptSize > 5e7 && keptOrder.length > 1) {
      s = kept[keptOrder[0]];
      keptSize -= s[0].length * (s[0] === s[1] ? 1 : 2);
      delete kept[keptOrder.shift()];
    }
    return v;
  }
  // ---- how a note is played: bends, trembling, swells, legato, palm and harmonics, on the finished sound

  function reach(play) {
    // how much faster than usual a bent note is read at most
    var top = play.vibrato ? play.vibrato[0] / 100 : 0;
    (play.curve || []).forEach(function (p) {
      top = Math.max(top, p[1]);
    });
    return Math.pow(2, Math.max(0, top) / 12);
  }
  function semis(play, t) {
    // how many half steps above the note, at a time in seconds
    var c = play.curve,
      x = 0,
      i;
    if (c) {
      for (i = 0; i < c.length && c[i][0] < t; i++);
      if (!i) x = c[0][0] > 0 && c[0][1] ? 0 : c[0][1];
      else if (i === c.length) x = c[i - 1][1];
      else {
        x = (t - c[i - 1][0]) / Math.max(1e-6, c[i][0] - c[i - 1][0]);
        x = c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (0.5 - 0.5 * Math.cos(Math.PI * x));
      }
    }
    if (play.vibrato && t > play.vibrato[2])
      x += (play.vibrato[0] / 100) * Math.min(1, (t - play.vibrato[2]) / 0.25) * Math.sin(TAU * play.vibrato[1] * (t - play.vibrato[2]));
    return x;
  }
  function acted(v, play, len) {
    var same = v[0] === v[1],
      sides = same ? [v[0]] : v;
    if (play.curve || play.vibrato) {
      sides = sides.map(function (w) {
        var tail = 0.08 + ring,
          n = Math.min(w.length, Math.ceil((len + tail) * RATE)),
          o = new Float32Array(Math.max(1, n)),
          p = 0,
          speed = 1,
          i,
          k;
        for (i = 0; i < n; i++) {
          if (!(i & 15)) speed = Math.pow(2, semis(play, i / RATE) / 12);
          k = p | 0;
          if (k + 1 >= w.length) break;
          o[i] = w[k] + (w[k + 1] - w[k]) * (p - k);
          p += speed;
        }
        return fade(o, 0.0005, len, tail);
      });
    } else if (play.touch || play.swell)
      sides = sides.map(function (w) {
        return w.slice(0);
      });
    if (play.swell)
      sides.forEach(function (w) {
        var c = play.swell,
          n = len * RATE,
          i,
          x,
          k;
        for (i = 0; i < w.length; i++) {
          x = Math.min(0.99999, i / n) * (c.length - 1);
          k = x | 0;
          w[i] *= c[k] + (c[k + 1] - c[k]) * (x - k);
        }
      });
    if (play.touch === 'legato')
      sides.forEach(function (w) {
        // no new attack: the sound is there at once, and comes in softly
        var skip = Math.min(Math.floor(0.012 * RATE), w.length >> 2),
          i,
          n = 0.035 * RATE;
        w.copyWithin(0, skip);
        for (i = 0; i < n && i < w.length; i++) w[i] *= i / n;
        for (i = Math.max(0, w.length - skip); i < w.length; i++) w[i] = 0;
      });
    if (play.touch === 'palm')
      sides.forEach(function (w) {
        var y = 0,
          z = 0,
          g = 1,
          k = Math.pow(0.001, 1 / (0.28 * RATE)),
          i;
        for (i = 0; i < w.length; i++) {
          y += (w[i] - y) * 0.16;
          z += (y - z) * 0.3;
          w[i] = z * g * 1.5;
          g *= k;
        }
      });
    if (play.touch === 'harmonic')
      sides.forEach(function (w) {
        var y = 0,
          i;
        for (i = 0; i < w.length; i++) {
          y += (w[i] - y) * 0.22;
          w[i] = y * 0.9;
        }
      });
    return same ? [sides[0], sides[0]] : sides;
  }
  function like(r) {
    if (!r.like) return plain(r);
    var o = {},
      b = MADE[r.like] || { waves: ['saw'] };
    Object.keys(b).forEach(function (k) {
      o[k] = b[k];
    });
    r = plain(r);
    Object.keys(r).forEach(function (k) {
      if (k !== 'waves' || r.waves.length) o[k] = r[k];
    });
    return o;
  }
  function plain(r) {
    var o = {};
    Object.keys(r).forEach(function (k) {
      o[k] = k === 'waves' || k === 'voices' || k === 'like' || !Array.isArray(r[k]) ? r[k] : r[k][0];
    });
    return o;
  }
  function slid(v, f, to, len) {
    // bends a finished note, for sounds that cannot slide themselves
    var o = new Float32Array(v.length),
      p = 0,
      i,
      k,
      g = Math.log(to / f),
      n = len * RATE;
    for (i = 0; i < o.length; i++) {
      k = p | 0;
      if (k + 1 >= v.length) break;
      o[i] = v[k] + (v[k + 1] - v[k]) * (p - k);
      p += Math.exp(g * bent(i / n));
    }
    return fade(o, 0.0005, len, 0.08);
  }
  function taken(sides, e, len, speed) {
    // a part of a recording, slower or faster at the same pitch. cut: from and to in seconds, and per cent (0: as long as the step)
    var size = sides[0].length,
      a = e.slice < 0 ? 0 : Math.floor((size * e.slice) / e.pieces),
      b = e.slice < 0 ? size : Math.floor((size * (e.slice + 1)) / e.pieces),
      to = e.cut[1] ? Math.min(b, a + Math.floor(e.cut[1] * RATE)) : b,
      from = Math.min(to, a + Math.floor(e.cut[0] * RATE)),
      by = e.cut[2] ? e.cut[2] / 100 : clamp((len * RATE) / Math.max(1, to - from), 0.25, 4);
    sides = sides.map(function (w) {
      return w.subarray(from, to);
    });
    // what is played higher is over sooner, so it is made longer first
    return Math.abs(by * speed - 1) < 1e-4 ? sides : stretched(sides, by * speed);
  }
  function stretched(sides, by) {
    // pieces of the recording are laid over each other where they fit best, closer together or further apart
    var one = 2048,
      hop = 1024,
      reach = 600,
      a = sides[0],
      b = sides[1] || a,
      size = Math.max(1, Math.round(a.length * by)),
      out = [new Float32Array(size), new Float32Array(size)],
      at = 0,
      from,
      best,
      top,
      d,
      i,
      k,
      n,
      m,
      sum,
      g;
    function alike(x, y) {
      // how well the sound from x goes on with the sound from y
      var s = 0,
        p = 1e-9;
      for (n = 0; n < hop; n += 6) {
        m = a[x + n] + b[x + n];
        s += m * (a[y + n] + b[y + n]);
        p += m * m;
      }
      return s / Math.sqrt(p);
    }
    if (a.length < one * 2) return sides;
    for (i = 0; i < size; i += hop) {
      from = Math.min(a.length - one - 1, Math.max(0, Math.round(i / by)));
      if (i) {
        k = Math.min(a.length - one - 1, at + hop); // what would come next by itself
        best = from;
        top = -Infinity;
        for (d = Math.max(0, from - reach); d <= Math.min(a.length - one - 1, from + reach); d += 8)
          if ((sum = alike(d, k)) > top) {
            top = sum;
            best = d;
          }
        from = best;
        for (d = Math.max(0, best - 7); d <= Math.min(a.length - one - 1, best + 7); d++)
          if ((sum = alike(d, k)) > top) {
            top = sum;
            from = d;
          }
      }
      for (n = 0; n < one && i + n < size; n++) {
        g = n < hop ? (i ? 0.5 - 0.5 * Math.cos((Math.PI * n) / hop) : 1) : 0.5 + 0.5 * Math.cos((Math.PI * (n - hop)) / hop);
        out[0][i + n] += a[from + n] * g;
        out[1][i + n] += b[from + n] * g;
      }
      at = from;
    }
    return sides.length > 1 ? out : [out[0]];
  }
  function banked(bank, note, len, hard, back) {
    // a note of a SoundFont or SFZ instrument: the recordings that belong to its pitch and to how hard it is played
    var force = clamp(Math.round(80 * Math.pow(hard, 0.7)), 1, 127),
      near = Math.round(note),
      out = null;
    bank.zones.forEach(function (z) {
      if (near < z.low || near > z.high || force < z.soft || force > z.loud) return;
      var by = Math.pow(2, ((note - z.root) * z.track + z.cents) / 1200) * (z.rate / RATE),
        looped = z.end > z.start + 1,
        let_go = ring || z.release,
        n = Math.ceil((len + let_go + 0.01) * RATE),
        most = looped && z.loop ? n : Math.min(n, Math.floor((z.L.length - 1) / by)),
        sides = [z.L, z.R],
        g = z.gain,
        hold = z.hold + z.attack,
        i,
        k;
      if (most < 1) return;
      if (!out) out = [new Float32Array(n), new Float32Array(n)];
      for (var s = 0; s < 2; s++) {
        var w = sides[s],
          o = new Float32Array(most),
          span = z.end - z.start,
          p = 0;
        for (i = 0; i < most; i++) {
          k = p | 0;
          o[i] = w[k] + (w[k + 1 >= z.end && looped && z.loop ? z.start : k + 1] - w[k]) * (p - k);
          p += by;
          if (looped && z.loop && p >= z.end && (z.loop === 1 || i < len * RATE)) p -= span * Math.max(1, Math.floor((p - z.start) / span));
          if (p >= w.length - 1) break;
        }
        // how loud it is while it sounds: it rises, stays, falls to where it rests
        var drop = z.decay > 0 ? Math.pow(Math.max(z.sustain, 1e-4), 1 / (z.decay * RATE)) : 0,
          v = 1;
        for (i = Math.floor(hold * RATE); i < most; i++) {
          v = z.decay > 0 ? Math.max(z.sustain, v * drop) : z.sustain;
          o[i] *= v;
        }
        fade(o, Math.max(0.0005, z.attack), len, let_go);
        for (i = 0; i < 64 && i < most; i++) o[most - 1 - i] *= i / 64;
        k = g * (s ? Math.min(1, 1 + z.pan) : Math.min(1, 1 - z.pan));
        for (i = 0; i < most; i++) out[s][i] += o[i] * k;
      }
    });
    if (!out) return new Float32Array(1);
    if (back)
      out = out.map(function (w) {
        return backwards(w, Math.round(len * RATE));
      });
    return out;
  }
  function slice(w, n, pieces, speed, len, back, wraps) {
    var from = Math.floor((w.length * n) / pieces),
      size = Math.min(Math.ceil((len + 0.004) * RATE), wraps ? 1e9 : Math.floor((w.length - from) / speed)),
      o = new Float32Array(Math.max(1, size)),
      i,
      p,
      k,
      e = Math.min(180, size >> 1);
    for (i = 0; i < size; i++) {
      p = from + i * speed;
      k = p | 0;
      o[i] = w[k % w.length] + (w[(k + 1) % w.length] - w[k % w.length]) * (p - k);
    }
    if (back) o = backwards(o, size);
    for (i = 0; i < e; i++) {
      o[size - 1 - i] *= i / e;
      if (i < 24) o[i] *= i / 24;
    }
    return o;
  }

  // ---- the mixer

  function Track() {
    return {
      L: new Float32Array(RATE * 4),
      R: new Float32Array(RATE * 4),
      used: 0, // how far into the future there is sound
      f1: [0, 0, 0, 0],
      f2: [0, 0, 0, 0],
      hold: [0, 0, 0],
      turn: 0,
      wob: 0,
      gate: 0,
      chL: null,
      chR: null,
      chP: 0,
      chT: 0,
      open: 1,
      knobs: {},
      wet: 0,
    };
  }
  function Bus() {
    // lines that are mixed first, and then treated as one
    var t = Track();
    t.L = t.R = new Float32Array(1);
    return t;
  }
  function put(t, v, at, gl, gr) {
    // adds a note to a track, also past the end of the bar
    var n = v[0].length,
      need = at + n,
      i,
      a = v[0],
      b = v[1],
      L = t.L,
      R = t.R,
      s = 0;
    if (need > L.length) {
      L = new Float32Array(need + RATE * 4);
      R = new Float32Array(need + RATE * 4);
      L.set(t.L);
      R.set(t.R);
      t.L = L;
      t.R = R;
    }
    if (at < 0) s = -at;
    for (i = s; i < n; i++) {
      L[at + i] += a[i] * gl;
      R[at + i] += b[i] * gr;
    }
    if (need > t.used) t.used = need;
  }
  function shift(t, n) {
    t.L.copyWithin(0, n);
    t.R.copyWithin(0, n);
    t.L.fill(0, Math.max(0, t.L.length - n));
    t.R.fill(0, Math.max(0, t.R.length - n));
    t.used = Math.max(0, t.used - n);
  }
  function filter(L, R, n, s, from, to, res, kind) {
    // low-pass or high-pass, moving smoothly; cuts are in hertz, as functions of the place in the bar
    var k = 2 - 1.93 * Math.pow(res / 100, 0.6),
      g = 0,
      a1 = 0,
      a2 = 0,
      s1 = s[0],
      s2 = s[1],
      s3 = s[2],
      s4 = s[3],
      v1,
      v2,
      v3,
      x,
      i,
      down = 1 - res / 260;
    for (i = 0; i < n; i++) {
      if (!(i & 15)) {
        g = Math.tan(Math.PI * clamp((typeof from === 'number' ? from : from[i >> 4]) / RATE, 0.0002, 0.46));
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
      }
      x = L[i];
      v3 = x - s2;
      v1 = a1 * s1 + a2 * v3;
      v2 = s2 + g * v1;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      L[i] = kind ? x - k * v1 - v2 : v2 * down;
      x = R[i];
      v3 = x - s4;
      v1 = a1 * s3 + a2 * v3;
      v2 = s4 + g * v1;
      s3 = 2 * v1 - s3;
      s4 = 2 * v2 - s4;
      R[i] = kind ? x - k * v1 - v2 : v2 * down;
    }
    s[0] = s1;
    s[1] = s2;
    s[2] = s3;
    s[3] = s4;
  }
  function crush(L, R, n, amount, s) {
    // fewer steps up and down, and fewer in time
    var rate = Math.pow(1 - (amount / 100) * 0.94, 1.6),
      steps = Math.pow(2, 13 - (amount / 100) * 10.5),
      i;
    for (i = 0; i < n; i++) {
      s[2] += rate;
      if (s[2] >= 1) {
        s[2] -= Math.floor(s[2]);
        s[0] = Math.round(L[i] * steps) / steps;
        s[1] = Math.round(R[i] * steps) / steps;
      }
      L[i] = s[0];
      R[i] = s[1];
    }
  }
  function drive(L, R, n, from, to) {
    var i,
      d,
      g = 1,
      c = 1;
    for (i = 0; i < n; i++) {
      if (!(i & 63)) {
        d = (from + ((to - from) * i) / n) / 100;
        g = 1 + d * d * 34;
        c = (0.3 * (1 + d * 0.5)) / Math.tanh(0.3 * g); // about as loud as before
        if (d < 0.004) {
          g = 1;
          c = 0;
        }
      }
      if (c) {
        L[i] = Math.tanh(L[i] * g) * c;
        R[i] = Math.tanh(R[i] * g) * c;
      }
    }
  }
  function chorus(t, L, R, n, amount) {
    if (!t.chL) {
      t.chL = new Float32Array(2048);
      t.chR = new Float32Array(2048);
    }
    var a = t.chL,
      b = t.chR,
      p = t.chP,
      w = (TAU * 0.55) / RATE,
      g = (amount / 100) * 0.75,
      i,
      d,
      k,
      q,
      l,
      r;
    for (i = 0; i < n; i++) {
      a[p] = L[i];
      b[p] = R[i];
      t.chT += w;
      d = 700 + 260 * Math.sin(t.chT);
      k = d | 0;
      q = d - k;
      l = a[(p - k + 2048) & 2047] * (1 - q) + a[(p - k + 2047) & 2047] * q;
      d = 820 + 260 * Math.sin(t.chT * 1.13 + 2);
      k = d | 0;
      q = d - k;
      r = b[(p - k + 2048) & 2047] * (1 - q) + b[(p - k + 2047) & 2047] * q;
      L[i] = L[i] * (1 - g * 0.3) + l * g;
      R[i] = R[i] * (1 - g * 0.3) + r * g;
      p = (p + 1) & 2047;
    }
    t.chP = p;
    if (t.chT > TAU * 100000) t.chT = 0;
  }

  function Tone() {
    // three shelves of the sound: under 200 hertz, around 1000, and above 4000, in decibels
    var s = [0, 1, 2].map(function () {
        return [0, 0, 0, 0];
      }),
      hz = [200, 1000, 4000];
    function set(band, db) {
      var w = (TAU * hz[band]) / RATE,
        A = Math.pow(10, db / 40),
        c = Math.cos(w),
        q = Math.sin(w) / (band === 1 ? 1.4 : Math.SQRT2),
        r = 2 * Math.sqrt(A) * q,
        o,
        d;
      if (band === 1) {
        d = 1 + q / A;
        return [(1 + q * A) / d, (-2 * c) / d, (1 - q * A) / d, (-2 * c) / d, (1 - q / A) / d];
      }
      o = band ? -1 : 1; // the high shelf is the low one in a mirror
      d = A + 1 + o * (A - 1) * c + r;
      return [
        (A * (A + 1 - o * (A - 1) * c + r)) / d,
        (o * 2 * A * (A - 1 - o * (A + 1) * c)) / d,
        (A * (A + 1 - o * (A - 1) * c - r)) / d,
        (o * -2 * (A - 1 + o * (A + 1) * c)) / d,
        (A + 1 + o * (A - 1) * c - r) / d,
      ];
    }
    return function (L, R, n, level) {
      // level(band, i) gives the decibels at a place
      [0, 1, 2].forEach(function (band) {
        var m = s[band],
          b,
          i,
          x,
          y,
          db,
          was = null,
          still = !m[0] && !m[1] && !m[2] && !m[3];
        for (i = 0; i < n; i++) {
          if (!(i & 63)) {
            db = level(band, i);
            if (db !== was) {
              b = set(band, db);
              was = db;
            }
            if (db) still = false;
            if (still) {
              i += 63;
              continue;
            }
          }
          x = L[i];
          y = b[0] * x + m[0];
          m[0] = b[1] * x - b[3] * y + m[1];
          m[1] = b[2] * x - b[4] * y;
          L[i] = y;
          x = R[i];
          y = b[0] * x + m[2];
          m[2] = b[1] * x - b[3] * y + m[3];
          m[3] = b[2] * x - b[4] * y;
          R[i] = y;
        }
      });
    };
  }
  function squeeze(t, L, R, n, amount) {
    // a compressor: what is above the line comes closer to it, and everything is made louder again
    var line = Math.pow(10, (-10 - amount * 0.22) / 20),
      by = 1 / (1 + amount * 0.07) - 1,
      up = Math.pow(line / 0.35, by * 0.7),
      fast = 1 - Math.exp(-1 / (0.006 * RATE)),
      slow = 1 - Math.exp(-1 / (0.13 * RATE)),
      e = t.press || 0,
      g = 1,
      i,
      x,
      y;
    for (i = 0; i < n; i++) {
      x = Math.abs(L[i]);
      y = Math.abs(R[i]);
      if (y > x) x = y;
      e += (x - e) * (x > e ? fast : slow);
      if (!(i & 7)) g = (e > line ? Math.pow(e / line, by) : 1) * up;
      L[i] *= g;
      R[i] *= g;
    }
    t.press = e < 1e-12 ? 0 : e;
  }
  function phaser(t, L, R, n, amount) {
    // six filters that only turn the phase, moving together, over the sound itself
    if (!t.phase) t.phase = { s: [new Float64Array(6), new Float64Array(6)], back: [0, 0], at: 0 };
    var p = t.phase,
      wet = amount / 200,
      again = amount * 0.006,
      a = [0, 0],
      i,
      j,
      k,
      x,
      y,
      s,
      w;
    for (i = 0; i < n; i++) {
      if (!(i & 15)) {
        p.at += (16 * 0.32) / RATE;
        if (p.at > 1) p.at -= 1;
        for (k = 0; k < 2; k++) {
          x = Math.tan((Math.PI * 300 * Math.pow(9, 0.5 + 0.5 * Math.sin(TAU * (p.at + k * 0.12)))) / RATE);
          a[k] = (x - 1) / (x + 1);
        }
      }
      for (k = 0; k < 2; k++) {
        w = k ? R : L;
        s = p.s[k];
        x = w[i] + p.back[k] * again;
        for (j = 0; j < 6; j++) {
          y = a[k] * x + s[j];
          s[j] = x - a[k] * y;
          x = y;
        }
        p.back[k] = x;
        w[i] = w[i] * (1 - wet) + x * wet;
      }
    }
  }
  function flanger(t, L, R, n, amount) {
    if (!t.jet) t.jet = { a: new Float32Array(1024), b: new Float32Array(1024), p: 0, at: 0 };
    var j = t.jet,
      wet = amount / 200,
      again = amount * 0.007,
      i,
      d,
      k,
      q,
      side,
      line,
      x;
    for (i = 0; i < n; i++) {
      j.at += 0.21 / RATE;
      if (j.at > 1) j.at -= 1;
      for (side = 0; side < 2; side++) {
        line = side ? j.b : j.a;
        d = 14 + 130 * (1 - Math.cos(TAU * (j.at + side * 0.1)));
        k = d | 0;
        q = d - k;
        x = line[(j.p - k + 1024) & 1023] * (1 - q) + line[(j.p - k + 1023) & 1023] * q;
        line[j.p] = (side ? R[i] : L[i]) + x * again;
        if (side) R[i] = R[i] * (1 - wet) + x * wet;
        else L[i] = L[i] * (1 - wet) + x * wet;
      }
      j.p = (j.p + 1) & 1023;
    }
  }

  function Reverb() {
    // eight lines that feed each other
    var sizes = [1423, 1637, 1871, 2053, 2311, 2593, 2857, 3203],
      lines = sizes.map(function (n) {
        return new Float32Array(Math.ceil(n * 2.2) + 8);
      }),
      ps = new Int32Array(8),
      ds = new Float32Array(8),
      y = new Float32Array(8),
      pre = new Float32Array(4096),
      pp = 0,
      dif = [new Float32Array(347), new Float32Array(521)],
      dp = [0, 0];
    return function (S, L, R, n, space) {
      var size = 0.55 + space * 0.0125,
        ns = sizes.map(function (x, i) {
          return Math.min(lines[i].length - 1, Math.floor(x * size));
        }),
        time = 0.5 + Math.pow(space / 100, 1.6) * 7.5,
        gs = ns.map(function (x) {
          return Math.pow(0.001, x / RATE / time);
        }),
        damp = 0.3 + (1 - space / 100) * 0.15,
        i,
        j,
        x,
        sum,
        l,
        r,
        q,
        early = Math.floor(300 + space * 11);
      for (i = 0; i < n; i++) {
        pre[pp] = S[i];
        x = pre[(pp - early + 4096) & 4095];
        pp = (pp + 1) & 4095;
        for (j = 0; j < 2; j++) {
          q = dif[j][dp[j]];
          dif[j][dp[j]] = x + q * 0.6;
          x = q - (x + q * 0.6) * 0.6;
          if (++dp[j] >= dif[j].length) dp[j] = 0;
        }
        sum = 0;
        for (j = 0; j < 8; j++) {
          if (ps[j] >= ns[j]) ps[j] = 0;
          q = lines[j][ps[j]];
          ds[j] += (q - ds[j]) * (1 - damp);
          y[j] = ds[j] * gs[j];
          sum += y[j];
        }
        sum *= 0.25;
        l = r = 0;
        for (j = 0; j < 8; j++) {
          lines[j][ps[j]] = x * (j & 1 ? 0.35 : -0.35) + y[j] - sum;
          ps[j]++;
          if (j & 1) l += j & 2 ? y[j] : -y[j];
          else r += j & 2 ? y[j] : -y[j];
        }
        L[i] += l;
        R[i] += r;
      }
    };
  }
  function Delay() {
    // echoes that jump from side to side and get darker
    var N = 1 << 18,
      a = new Float32Array(N),
      b = new Float32Array(N),
      p = 0,
      len = 0,
      fa = 0,
      fb = 0;
    return function (S, L, R, n, sec, repeats, wet) {
      var want = clamp(sec * RATE, 200, N - 10),
        i,
        k,
        q,
        x,
        y;
      if (!len) len = want;
      for (i = 0; i < n; i++) {
        len += (want - len) * 0.0004;
        k = len | 0;
        q = len - k;
        x = a[(p - k + N) & (N - 1)] * (1 - q) + a[(p - k - 1 + N) & (N - 1)] * q;
        y = b[(p - k + N) & (N - 1)] * (1 - q) + b[(p - k - 1 + N) & (N - 1)] * q;
        fa += (x - fa) * 0.42;
        fb += (y - fb) * 0.42;
        a[p] = S[i] + fb * repeats;
        b[p] = fa * (repeats > 0.05 ? 1 : 0);
        p = (p + 1) & (N - 1);
        L[i] += x;
        R[i] += y * 0.9;
        wet[i] += (x + y) * 0.12;
      }
    };
  }
  function Limiter() {
    // looks a little ahead, so loud places are turned down before they come
    var N = 256,
      a = new Float32Array(N),
      b = new Float32Array(N),
      p = 0,
      g = 1,
      slow = 0,
      hold = 0,
      top = 0;
    return function (L, R, n, loud) {
      var push = Math.pow(10, (loud / 100) * 0.85),
        i,
        x,
        y,
        m,
        want,
        c;
      for (i = 0; i < n; i++) {
        x = L[i] * push;
        y = R[i] * push;
        if (loud > 0) {
          // glue: a slow squeeze above a quarter
          m = x < 0 ? -x : x;
          c = y < 0 ? -y : y;
          if (c > m) m = c;
          slow += (m - slow) * (m > slow ? 0.004 : 0.00012);
          if (slow > 0.3) {
            c = Math.pow(slow / 0.3, -0.5);
            x *= c;
            y *= c;
          }
        }
        m = Math.max(Math.abs(x), Math.abs(y));
        if (m > top || --hold < 0) {
          top = m;
          hold = N;
        }
        want = top > 0.8 ? 0.8 / top : 1;
        g += (want - g) * (want < g ? 0.03 : 0.0002);
        L[i] = bend(a[p] * g);
        R[i] = bend(b[p] * g);
        a[p] = x;
        b[p] = y;
        p = (p + 1) & (N - 1);
      }
    };
  }
  function Amplifier() {
    // a guitar amplifier with a lot of gain, and the box it stands in. Chords go through it as one.
    var last = [0, 0],
      deep = [0, 0],
      a = [0, 0],
      b = [0, 0],
      dc = [0, 0],
      hum = [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ];
    function box(w, n, m, hz, wide, amount) {
      // what the box adds around one pitch
      var r = Math.exp((-Math.PI * wide) / RATE),
        c = 2 * r * Math.cos((TAU * hz) / RATE),
        g = (1 - r * r) * amount,
        i,
        x,
        y;
      for (i = 0; i < n; i++) {
        x = w[i];
        y = g * (x - m[1]) + c * m[2] - r * r * m[3];
        m[1] = m[0];
        m[0] = x;
        m[3] = m[2];
        m[2] = y;
        w[i] = x * 0.8 + y;
      }
    }
    return function (L, R, n) {
      [L, R].forEach(function (w, s) {
        var i,
          j,
          x,
          y,
          from,
          sum;
        for (i = 0; i < n; i++) {
          deep[s] += (w[i] - deep[s]) * 0.02; // less mud before it breaks
          x = (w[i] - deep[s] * 0.8) * 34;
          from = last[s];
          sum = 0;
          for (j = 1; j <= 4; j++) {
            // four times as finely, so that the edges do not fold back
            y = from + ((x - from) * j) / 4 + 0.25;
            sum += y > 4 ? 1 : y < -4 ? -1 : Math.tanh(y);
          }
          last[s] = x;
          sum *= 0.25;
          dc[s] += (sum - dc[s]) * 0.002;
          a[s] += (sum - dc[s] - a[s]) * 0.4;
          b[s] += (a[s] - b[s]) * 0.4;
          w[i] = b[s] * 0.22;
        }
        box(w, n, hum[s], 115, 70, 0.7);
      });
    };
  }
  function bend(x) {
    var a = x < 0 ? -x : x;
    if (a > 0.82) {
      a = 0.82 + 0.07 * Math.tanh((a - 0.82) / 0.07);
      return x < 0 ? -a : a;
    }
    return x;
  } // what still comes through bends instead of breaking

  // Plays a song into blocks of sound, one bar at a time. What rings on is kept for the next bar.
  function Desk() {
    var tracks = {},
      reverb = Reverb(),
      delay = Delay(),
      limiter = Limiter(),
      master = Track(),
      sinceKick = 9,
      owed = 0,
      since = {}, // when each line that others make room for was last heard
      buses = {},
      tape = [new Float32Array(4096), new Float32Array(4096), 0, 0];
    var along, long; // a value on its way through the part, and how many bars the part has
    function knob(k, name, spec, x) {
      var v = k[name];
      return v ? along(v, x, long) : spec[2];
    }
    // cut goes evenly in pitch, not in hertz
    function cuts(k, n, x0, x1, whole, t, spec) {
      var v = k.cut || [spec.cut[2], spec.cut[2]],
        w = k.wobble,
        m = (n >> 4) + 1,
        a = new Float32Array(m),
        i,
        x,
        f;
      for (i = 0; i < m; i++) {
        x = x0 + ((x1 - x0) * i) / m;
        f = along(v, x, long, true);
        if (w) {
          t.wob += whole / m / along(w, x, long);
          f = 90 * Math.pow(Math.min(f, 9000) / 90, 0.5 - 0.5 * Math.cos(TAU * t.wob));
        }
        a[i] = f;
      }
      return a;
    }
    function treat(t, L, R, n, x0, x1, whole, spec, kicks) {
      var k = t.knobs,
        i,
        a,
        b,
        c,
        v;
      if (t.amp) {
        t.amp(L, R, n);
        for (i = 0; i < n; i++) {
          L[i] *= t.gain * Math.min(1, 1 - t.side);
          R[i] *= t.gain * Math.min(1, 1 + t.side);
        }
      }
      if (k.crush) {
        a = knob(k, 'crush', spec.crush, (x0 + x1) / 2);
        if (a > 0) crush(L, R, n, a, t.hold);
      }
      if (k.drive) drive(L, R, n, knob(k, 'drive', spec.drive, x0), knob(k, 'drive', spec.drive, x1));
      if (k.lowcut) {
        v = k.lowcut;
        c = new Float32Array((n >> 4) + 1);
        for (i = 0; i < c.length; i++) c[i] = along(v, x0 + ((x1 - x0) * i) / c.length, long, true);
        filter(L, R, n, t.f2, c, 0, 25, 1);
      }
      if (k.cut || k.wobble)
        filter(L, R, n, t.f1, cuts(k, n, x0, x1, whole, t, spec), 0, knob(k, 'res', spec.res, (x0 + x1) / 2), 0);
      if (k.deep || k.mid || k.bright || t.tone) {
        if (!t.tone) t.tone = Tone();
        v = ['deep', 'mid', 'bright'];
        t.tone(L, R, n, function (band, i) {
          return knob(k, v[band], spec[v[band]], x0 + ((x1 - x0) * i) / n);
        });
      }
      if (k.squeeze) {
        a = knob(k, 'squeeze', spec.squeeze, (x0 + x1) / 2);
        if (a > 0) squeeze(t, L, R, n, a);
      }
      if (k.gate)
        for (i = 0; i < n; i++) {
          t.gate += whole / n / along(k.gate, x0 + ((x1 - x0) * i) / n, long);
          t.gate -= Math.floor(t.gate);
          t.open += ((t.gate < 0.55 ? 1 : 0) - t.open) * 0.012;
          L[i] *= t.open;
          R[i] *= t.open;
        }
      if (k.chorus) {
        a = knob(k, 'chorus', spec.chorus, (x0 + x1) / 2);
        if (a > 0) chorus(t, L, R, n, a);
      }
      if (k.phaser) {
        a = knob(k, 'phaser', spec.phaser, (x0 + x1) / 2);
        if (a > 0) phaser(t, L, R, n, a);
      }
      if (k.flanger) {
        a = knob(k, 'flanger', spec.flanger, (x0 + x1) / 2);
        if (a > 0) flanger(t, L, R, n, a);
      }
      if (k.duck)
        for (i = 0; i < n; i++) {
          a = 1 - kicks[i] * ((k.duck.path ? along(k.duck, x0 + ((x1 - x0) * i) / n, long) : k.duck[0]) / 100);
          L[i] *= a;
          R[i] *= a;
        }
      if (k.width) {
        a = knob(k, 'width', spec.width, (x0 + x1) / 2) / 100;
        for (i = 0; i < n; i++) {
          b = (L[i] + R[i]) * 0.5;
          c = (L[i] - R[i]) * 0.5 * a;
          L[i] = b + c;
          R[i] = b - c;
        }
      }
      if (k.volume || k.pan)
        for (i = 0; i < n; i++) {
          v = x0 + ((x1 - x0) * i) / n;
          a = knob(k, 'volume', spec.volume, v) / 100;
          b = k.pan ? knob(k, 'pan', spec.pan, v) / 100 : 0;
          L[i] *= a * Math.min(1, 1 - b);
          R[i] *= a * Math.min(1, 1 + b);
        }
    }

    function bar(song, score, where, tick, only) {
      var sec = score.barSeconds(song, where),
        tempo = score.of(song, where, 'tempo'),
        beats = score.of(song, where, 'beats'),
        sect = song.sections[where.section],
        n,
        events = score.barEvents(song, where, tick),
        x0 = where.bar / sect.length,
        x1 = (where.bar + 1) / sect.length,
        whole = beats / 4,
        volume = song.volume / 100,
        now = {},
        peaks = {},
        i;
      along = score.along;
      long = sect.length;
      owed += sec * RATE;
      n = Math.floor(owed);
      owed -= n;
      // the master of a part goes over the master of the song
      var mk = {};
      [song.master, sect.master || {}].forEach(function (m) {
        Object.keys(m).forEach(function (k) {
          mk[k] = m[k];
        });
      });
      // tracks: which ones play now, and how they are set
      sect.all.forEach(function (t) {
        now[t.id] = t;
      });
      var opens = events.filter(function (e) {
          return e.drum === 'hat';
        }),
        kicks = new Float32Array(n),
        kickAt = [];
      events.forEach(function (e) {
        var src = now[e.id],
          t = tracks[e.track] || (tracks[e.track] = Track()),
          w = src.words,
          k = src.knobs,
          v,
          g,
          pan = w.left ? -0.6 : w.right ? 0.6 : 0,
          at = Math.round(e.at * RATE);
        if (where.bar === 0 && t.place !== where.place) {
          t.place = where.place;
          t.wob = 0;
          t.gate = 0;
        }
        t.knobs = k;
        t.wet = k.reverb ? -1 : WET[e.sound] === undefined ? 0.05 : WET[e.sound];
        t.name = src.drum || src.sound;
        t.to = w.to || '';
        t.by = w.by || '';
        if (e.sound === 'metal' && src.felt) {
          // what comes after the amplifier: which side, and how loud
          if (!t.amp) t.amp = Amplifier();
          t.gain = (w.quiet || w.soft ? 0.5 : 1) * (w.loud ? 1.5 : 1);
          t.side = pan;
          pan = 0;
        }
        v = voice(e, song, tempo, k);
        if (e.drum === 'kick') kickAt.push(at);
        if (e.drum === 'open') {
          // a closed hat stops an open one
          opens.forEach(function (h) {
            if (h.at > e.at + 0.01 && h.at < e.at + v[0].length / RATE) {
              var c = Math.round((h.at - e.at) * RATE),
                o = v[0].slice(0, Math.min(v[0].length, c + 300));
              for (var j = 0; j < 300 && c + j < o.length; j++) o[c + j] *= 1 - j / 300;
              v = [o, o];
            }
          });
        }
        g = e.vel * (LEVEL[song.sounds[e.sound] ? song.sounds[e.sound].like : e.sound] || 0.8) * 0.6;
        if (t.amp) g /= t.gain;
        put(t, v, at, g * Math.min(1, 1 - pan), g * Math.min(1, 1 + pan));
        if (w.echo)
          [0.45, 0.22, 0.1].forEach(function (a, c) {
            var p = clamp(pan + (c % 2 ? -0.35 : 0.35), -1, 1);
            put(
              t,
              v,
              at + Math.round((sec / beats) * 0.75 * (c + 1) * RATE),
              g * a * Math.min(1, 1 - p),
              g * a * Math.min(1, 1 + p)
            );
          });
      });
      kickAt.sort(function (a, b) {
        return a - b;
      });
      // what ducks goes down with each kick and comes back within a beat
      var back = 1 / ((60 / Math.max(tempo, 60)) * 0.75 * RATE),
        j = 0,
        x;
      for (i = 0; i < n; i++) {
        if (j < kickAt.length && i >= kickAt[j]) {
          sinceKick = 0;
          j++;
        }
        x = sinceKick * back;
        kicks[i] = x < 1 ? (1 - x) * (1 - x) * Math.min(1, sinceKick / 90 + 0.2) : 0;
        sinceKick++;
      }
      // the same for what makes room for another line
      var room_for = {};
      function made_way(name) {
        if (!name) return kicks;
        if (room_for[name]) return room_for[name];
        var o = (room_for[name] = new Float32Array(n)),
          s = since[name] || (since[name] = { n: 1e9, e: 0 }),
          hits,
          i,
          j = 0,
          x;
        if (score.DRUMS[name]) {
          // each stroke, like the kick
          hits = events
            .filter(function (e) {
              return e.drum === name;
            })
            .map(function (e) {
              return Math.round(e.at * RATE);
            })
            .sort(function (a, b) {
              return a - b;
            });
          for (i = 0; i < n; i++) {
            if (j < hits.length && i >= hits[j]) {
              s.n = 0;
              j++;
            }
            x = s.n * back;
            o[i] = x < 1 ? (1 - x) * (1 - x) * Math.min(1, s.n / 90 + 0.2) : 0;
            s.n++;
          }
          return o;
        }
        // anything else: for as long as it sounds, and as much as it is loud
        Object.keys(tracks).forEach(function (key) {
          var t = tracks[key];
          if (t.name !== name || !t.used) return;
          for (i = 0; i < n && i < t.L.length; i++) {
            x = Math.abs(t.L[i]) + Math.abs(t.R[i]);
            if (x > o[i]) o[i] = x;
          }
        });
        for (i = 0; i < n; i++) {
          x = Math.min(1, o[i] * 5);
          s.e += (x - s.e) * (x > s.e ? 0.004 : 0.00016);
          o[i] = s.e;
        }
        return o;
      }
      // worked out before anything is treated, because that changes the sound of the lines
      Object.keys(tracks).forEach(function (key) {
        if (tracks[key].knobs.duck) made_way(tracks[key].by);
      });
      [song.buses, sect.buses].forEach(function (b) {
        Object.keys(b || {}).forEach(function (name) {
          made_way(score.busAt(song, sect, name).by);
        });
      });

      var L = new Float32Array(n),
        R = new Float32Array(n),
        S = new Float32Array(n),
        D = new Float32Array(n),
        stems = only ? {} : null,
        open = {};
      function bus_of(name) {
        return open[name] || (open[name] = { L: new Float32Array(n), R: new Float32Array(n) });
      }
      Object.keys(tracks).forEach(function (key) {
        var t = tracks[key],
          a,
          b,
          k = t.knobs,
          p = 0,
          i,
          rev,
          del;
        if (!t.used) {
          if (++t.idle > 40) delete tracks[key];
          return;
        }
        t.idle = 0;
        if (t.L.length < n) put(t, [new Float32Array(1), new Float32Array(1)], n, 0, 0);
        a = t.L.subarray(0, n);
        b = t.R.subarray(0, n);
        treat(t, a, b, n, x0, x1, whole, score.KNOBS, k.duck ? made_way(t.by) : kicks);
        rev = t.wet < 0 ? 0 : t.wet;
        var into = t.to ? bus_of(t.to) : null,
          l = into ? into.L : L,
          r = into ? into.R : R;
        for (i = 0; i < n; i++) {
          l[i] += a[i];
          r[i] += b[i];
          x = a[i] < 0 ? -a[i] : a[i];
          if (x > p) p = x;
          if (t.wet < 0 && !(i & 63))
            rev = Math.pow(knob(k, 'reverb', score.KNOBS.reverb, x0 + ((x1 - x0) * i) / n) / 100, 1.3) * 1.3;
          S[i] += (a[i] + b[i]) * 0.5 * rev;
        }
        if (k.delay)
          for (i = 0; i < n; i++) {
            if (!(i & 63))
              del = Math.pow(knob(k, 'delay', score.KNOBS.delay, x0 + ((x1 - x0) * i) / n) / 100, 1.2) * 0.9;
            D[i] += (a[i] + b[i]) * 0.5 * del;
          }
        if (stems) stems[key] = [a.slice(), b.slice()];
        peaks[t.name] = Math.max(peaks[t.name] || 0, p);
        shift(t, n);
      });
      Object.keys(open).forEach(function (name) {
        var o = open[name],
          t = buses[name] || (buses[name] = Bus()),
          set = score.busAt(song, sect, name),
          k = (t.knobs = set.knobs),
          p = 0,
          rev = 0,
          del = 0,
          i,
          v;
        if (t.place !== where.place) {
          t.place = where.place;
          t.wob = 0;
          t.gate = 0;
        }
        treat(t, o.L, o.R, n, x0, x1, whole, score.KNOBS, k.duck ? made_way(set.by) : kicks);
        for (i = 0; i < n; i++) {
          if (!(i & 63)) {
            v = x0 + ((x1 - x0) * i) / n;
            if (k.reverb) rev = Math.pow(knob(k, 'reverb', score.KNOBS.reverb, v) / 100, 1.3) * 1.3;
            if (k.delay) del = Math.pow(knob(k, 'delay', score.KNOBS.delay, v) / 100, 1.2) * 0.9;
          }
          L[i] += o.L[i];
          R[i] += o.R[i];
          x = Math.abs(o.L[i]);
          if (x > p) p = x;
          x = (o.L[i] + o.R[i]) * 0.5;
          S[i] += x * rev;
          D[i] += x * del;
        }
        peaks[name] = Math.max(peaks[name] || 0, p);
      });
      var set = score.MASTER,
        time = (mk.time || [3 / 16])[0];
      delay(D, L, R, n, (time * 240) / tempo, (mk.repeats || [set.repeats[2]])[0] / 100, S);
      reverb(S, L, R, n, (mk.space || [set.space[2]])[0]);
      master.knobs = mk;
      treat(master, L, R, n, x0, x1, whole, set, kicks);
      if (mk.tape) wow(L, R, n, knob(mk, 'tape', set.tape, (x0 + x1) / 2));
      for (i = 0; i < n; i++) {
        L[i] *= volume;
        R[i] *= volume;
      }
      limiter(L, R, n, mk.loud ? knob(mk, 'loud', set.loud, (x0 + x1) / 2) : 0);
      return { L: L, R: R, n: n, peaks: peaks, stems: stems };
    }
    function wow(L, R, n, amount) {
      // a tape that does not run evenly
      var a = tape[0],
        b = tape[1],
        i,
        d,
        k,
        q,
        p;
      for (i = 0; i < n; i++) {
        p = tape[2];
        a[p] = L[i];
        b[p] = R[i];
        tape[3] += 1 / RATE;
        d = 20 + amount * (4 + 2.6 * Math.sin(TAU * 0.6 * tape[3]) + 0.5 * Math.sin(TAU * 6.1 * tape[3]));
        k = d | 0;
        q = d - k;
        L[i] = a[(p - k + 4096) & 4095] * (1 - q) + a[(p - k + 4095) & 4095] * q;
        R[i] = b[(p - k + 4096) & 4095] * (1 - q) + b[(p - k + 4095) & 4095] * q;
        tape[2] = (p + 1) & 4095;
      }
    }
    function quiet() {
      // is there still something ringing?
      return Object.keys(tracks).every(function (k) {
        return !tracks[k].used;
      });
    }
    return { bar: bar, quiet: quiet };
  }

  // ---- sound files

  function pack(L, R) {
    // sound as the bytes of a file
    var b = new Uint8Array(L.length * 4),
      p = 0,
      i,
      v;
    for (i = 0; i < L.length; i++) {
      v = Math.round(clamp(L[i], -1, 1) * 32767);
      b[p++] = v & 255;
      b[p++] = (v >> 8) & 255;
      v = Math.round(clamp(R[i], -1, 1) * 32767);
      b[p++] = v & 255;
      b[p++] = (v >> 8) & 255;
    }
    return b;
  }
  function wav(parts) {
    // [bytes, or how many silent ones] -> a whole file
    var size = parts.reduce(function (n, p) {
        return n + (p.length === undefined ? p : p.length);
      }, 0),
      b = new Uint8Array(44 + size),
      d = new DataView(b.buffer),
      at = 44;
    function word(at, s) {
      for (var i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i);
    }
    word(0, 'RIFF');
    word(8, 'WAVEfmt ');
    word(36, 'data');
    d.setUint32(4, 36 + size, true);
    d.setUint32(16, 16, true);
    d.setUint16(20, 1, true);
    d.setUint16(22, 2, true);
    d.setUint32(24, RATE, true);
    d.setUint32(28, RATE * 4, true);
    d.setUint16(32, 4, true);
    d.setUint16(34, 16, true);
    d.setUint32(40, size, true);
    parts.forEach(function (p) {
      if (p.length === undefined) at += p;
      else {
        b.set(p, at);
        at += p.length;
      }
    });
    return b;
  }
  function unwav(b) {
    // a sound file of the user's, already turned into this shape by macOS -> [left, right]
    var d = new DataView(b.buffer, b.byteOffset, b.byteLength),
      p = 12,
      n,
      i,
      L,
      R;
    while (p + 8 <= b.length) {
      n = d.getUint32(p + 4, true);
      if (b[p] === 100 && b[p + 1] === 97 && b[p + 2] === 116 && b[p + 3] === 97) {
        n = Math.min(n, b.length - p - 8) >> 2;
        L = new Float32Array(n);
        R = new Float32Array(n);
        for (i = 0; i < n; i++) {
          L[i] = d.getInt16(p + 8 + i * 4, true) / 32768;
          R[i] = d.getInt16(p + 10 + i * 4, true) / 32768;
        }
        return [L, R];
      }
      p += 8 + n + (n & 1);
    }
    return null;
  }

  return {
    RATE: RATE,
    Desk: Desk,
    pack: pack,
    wav: wav,
    unwav: unwav,
    voice: voice,
    KIT: KIT,
    PLAY: PLAY,
    INSTRUMENTS: INSTRUMENTS,
    MADE: MADE,
    HIT: HIT,
    FILL: FILL,
    hertz: hertz,
  };
}
