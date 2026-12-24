// Noctave: instruments of the orchestra and from around the world, worked out from how such things sound:
// strings and pipes from single waves that change while they sound, plucked strings from a line that feeds itself,
// bars, gongs and skins from the tones they ring in. They are sketches of real instruments, not recordings.
// Instruments(tools).play(name, hertz, seconds, hard) gives one note; hard is 0.25 to 2, how hard it is played.

function Instruments(tools) {
  var RATE = tools.RATE,
    TAU = Math.PI * 2,
    hiss = tools.hiss,
    fade = tools.fade,
    room = tools.room,
    tables = {},
    tableOrder = [];

  // ---- one wave of a sustained tone, with only the overtones that can be heard
  function wave(name, f, shape) {
    var many = Math.max(1, Math.min(64, Math.floor(17000 / f))),
      key = name + many + '/' + Math.round(Math.log2(f) * 12),
      t = tables[key],
      size = 2048,
      i,
      k,
      a,
      p,
      top = 0;
    if (t) return t;
    t = new Float32Array(size + 1);
    for (k = 1; k <= many; k++) {
      a = shape(k, k * f);
      if (Math.abs(a) < 1e-4) continue;
      p = (k * k * 2.399) % TAU; // spread phases keep the wave from being a spike
      var c = 2 * Math.cos((TAU * k) / size),
        y1 = Math.sin(p),
        y2 = Math.sin(p - (TAU * k) / size),
        y;
      for (i = 0; i < size; i++) {
        t[i] += a * y1;
        y = c * y1 - y2;
        y2 = y1;
        y1 = y;
      }
    }
    for (i = 0; i < size; i++) top += t[i] * t[i];
    top = Math.sqrt(top / size) || 1;
    for (i = 0; i < size; i++) t[i] *= 0.2 / top;
    t[size] = t[0];
    tables[key] = t;
    tableOrder.push(key);
    if (tableOrder.length > 300) delete tables[tableOrder.shift()];
    return t;
  }
  function hills(list) {
    // resonances of a body: [hertz, width, height]; at least 1 everywhere
    return function (f) {
      var g = 1;
      list.forEach(function (h) {
        var x = (f - h[0]) / h[1];
        g += h[2] / (1 + x * x);
      });
      return g;
    };
  }
  function sustained(name, f, len, hard, s) {
    // two waves, a dark one and a bright one, and a mix that follows the breath or the bow
    var body = s.body ? hills(s.body) : null,
      voices = s.voices || 1,
      out = [],
      sides = voices > 1 ? 2 : 1,
      dark = wave(name + 'd', f, function (k, h) {
        return s.dark(k, h) * (body ? body(h) : 1);
      }),
      bright = wave(name + 'b', f, function (k, h) {
        return s.bright(k, h) * (body ? body(h) : 1);
      }),
      release = s.release || 0.12,
      n = room(len + release),
      attack = Math.min(s.attack * (hard > 1.2 ? 0.7 : hard < 0.5 ? 1.5 : 1), len * 0.6 + 0.01),
      v,
      i;
    for (i = 0; i < sides; i++) out.push(i ? new Float32Array(n.length) : n);
    for (v = 0; v < voices; v++) {
      var p = (hiss() * 0.5 + 0.5) * 2048,
        drift = 0,
        want = 0,
        tremble = 0,
        off = voices > 1 ? Math.pow(2, (((v / (voices - 1)) * 2 - 1) * s.spread) / 1200) : 1,
        rate = (s.vib ? s.vib[1] : 0) * (1 + hiss() * 0.08),
        turn = hiss() * 3,
        left = voices > 1 ? 0.5 + 0.5 * Math.cos((v / (voices - 1)) * 2.2) : 1,
        right = voices > 1 ? 0.5 + 0.5 * Math.cos((1 - v / (voices - 1)) * 2.2) : 1,
        late = voices > 1 ? Math.abs(hiss()) * 0.03 : 0,
        speed = 1,
        mix = 0,
        y,
        k,
        q,
        t,
        up;
      for (i = Math.floor(late * RATE); i < n.length; i++) {
        t = i / RATE - late;
        if (!(i & 31)) {
          if (!(i & 2047)) want = hiss() * (s.drift || 1.5);
          drift += (want - drift) * 0.02;
          tremble = s.vib && t > s.vib[2] ? s.vib[0] * Math.min(1, (t - s.vib[2]) / 0.35) * Math.sin(TAU * rate * t + turn) : 0;
          speed = (f * off * Math.pow(2, (drift + tremble - (s.scoop || 0) * Math.exp(-t * 28)) / 1200) * 2048) / RATE;
          up = t < attack ? t / attack : 1;
          mix = Math.min(1, (s.edge || 0.45) * Math.pow(hard, 0.8) * (s.bloom ? Math.pow(up, 2) : up) * (1 + (s.pulse || 0) * (tremble / ((s.vib && s.vib[0]) || 1))) * (1 - (s.settle || 0) * Math.min(1, t / 0.5)));
        }
        p += speed;
        if (p >= 2048) p -= 2048;
        k = p | 0;
        q = p - k;
        y = (dark[k] + (dark[k + 1] - dark[k]) * q) * (1 - mix) + (bright[k] + (bright[k + 1] - bright[k]) * q) * mix;
        out[0][i] += y * left;
        if (sides > 1) out[1][i] += y * right;
      }
    }
    if (s.breath) {
      // air: hiss around the tone, strongest when it starts
      var a1 = 0,
        a2 = 0,
        w = TAU * Math.min(0.2, (s.air || f * 2) / RATE),
        g;
      for (i = 0; i < n.length; i++) {
        g = s.breath * (1 + 3 * Math.exp((-i / RATE) * 25)) * 0.35;
        a1 += (hiss() - a1 - a2 * 0.9) * w;
        a2 += a1 * w;
        out[0][i] += a1 * g;
        if (sides > 1) out[1][i] += a1 * g;
      }
    }
    var level = 1 / Math.sqrt(voices);
    out.forEach(function (o) {
      for (i = 0; i < o.length; i++) o[i] *= level;
      if (s.drive) for (i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * s.drive) / s.drive;
      fade(o, attack, len, release);
    });
    return sides > 1 ? out : out[0];
  }
  function falls(power, from) {
    // overtones that get weaker: 1/k to a power, and faster above a pitch
    return function (k, h) {
      return Math.pow(k, -power) / (1 + Math.pow(h / from, 4));
    };
  }
  function reed(odd, power, from) {
    // a pipe closed at one end has mostly odd overtones
    return function (k, h) {
      return ((k % 2 ? 1 : odd) * Math.pow(k, -power)) / (1 + Math.pow(h / from, 4));
    };
  }
  function pipe(list, tail) {
    return function (k) {
      return k <= list.length ? list[k - 1] : list[list.length - 1] * Math.pow(tail || 0.5, k - list.length);
    };
  }
  var FIDDLE = [[280, 60, 1.2], [460, 70, 1.6], [560, 80, 1.3], [1000, 250, 0.7], [2600, 700, 2.2]],
    LONG = {
      violin: { dark: falls(1.35, 3500), bright: falls(0.85, 7500), body: FIDDLE, attack: 0.07, release: 0.12, vib: [14, 5.8, 0.25], breath: 0.05, air: 3500, edge: 0.55, pulse: 0.3 },
      viola: { dark: falls(1.4, 2600), bright: falls(0.95, 5500), body: [[220, 50, 1.3], [380, 60, 1.5], [600, 150, 1], [1800, 500, 1.4]], attack: 0.08, release: 0.13, vib: [13, 5.5, 0.28], breath: 0.05, air: 2600, edge: 0.5, pulse: 0.3 },
      cello: { dark: falls(1.35, 2000), bright: falls(0.9, 4800), body: [[100, 25, 1], [190, 40, 1.5], [420, 120, 1.2], [1500, 500, 1.3]], attack: 0.09, release: 0.16, vib: [12, 5.2, 0.3], breath: 0.05, air: 1800, edge: 0.5, pulse: 0.3 },
      contrabass: { dark: falls(1.4, 1100), bright: falls(1, 2800), body: [[65, 18, 1], [110, 30, 1.3], [300, 120, 0.8]], attack: 0.12, release: 0.2, vib: [8, 4.8, 0.4], breath: 0.05, air: 1000, edge: 0.45 },
      trumpet: { dark: falls(1.1, 1500), bright: falls(0.35, 4200), body: [[1200, 500, 1.2]], attack: 0.045, release: 0.08, vib: [7, 5.3, 0.45], edge: 0.6, bloom: 1, scoop: 25, settle: 0.12 },
      trombone: { dark: falls(1.15, 900), bright: falls(0.4, 2800), body: [[550, 250, 1]], attack: 0.06, release: 0.1, vib: [6, 5, 0.5], edge: 0.55, bloom: 1, scoop: 30 },
      horn: { dark: falls(1.3, 600), bright: falls(0.7, 1500), body: [[400, 180, 1.1]], attack: 0.08, release: 0.16, edge: 0.5, bloom: 1, scoop: 20 },
      tuba: { dark: falls(1.4, 350), bright: falls(0.7, 900), body: [[230, 100, 0.8]], attack: 0.07, release: 0.12, edge: 0.5, bloom: 1, scoop: 20 },
      clarinet: { dark: reed(0.05, 1.25, 1800), bright: reed(0.22, 0.75, 3600), body: [[1500, 500, 0.6]], attack: 0.045, release: 0.08, breath: 0.03, edge: 0.5 },
      oboe: { dark: falls(0.75, 1600), bright: falls(0.35, 3600), body: [[1100, 300, 2.6], [2800, 600, 1.4]], attack: 0.04, release: 0.07, vib: [8, 5.6, 0.3], breath: 0.015, edge: 0.6 },
      bassoon: { dark: falls(0.8, 900), bright: falls(0.4, 2000), body: [[480, 120, 2.6], [1150, 250, 0.9]], attack: 0.045, release: 0.08, vib: [5, 5, 0.4], breath: 0.02, edge: 0.55 },
      sax: { dark: falls(0.95, 1300), bright: falls(0.45, 3800), body: [[650, 250, 1.4], [1500, 500, 1.2]], attack: 0.04, release: 0.09, vib: [13, 5.2, 0.35], breath: 0.09, air: 2600, edge: 0.6, scoop: 45, drive: 1.6 },
      piccolo: { dark: pipe([1, 0.25, 0.08], 0.4), bright: pipe([1, 0.6, 0.25, 0.1], 0.4), attack: 0.04, release: 0.07, vib: [8, 5.8, 0.25], breath: 0.09, edge: 0.5, pulse: 0.5 },
      recorder: { dark: pipe([1, 0.08, 0.15, 0.03], 0.4), bright: pipe([1, 0.15, 0.32, 0.08, 0.08], 0.5), attack: 0.03, release: 0.05, breath: 0.07, edge: 0.5, scoop: 15 },
      ney: { dark: pipe([1, 0.55, 0.3, 0.12, 0.05], 0.4), bright: pipe([0.8, 1, 0.6, 0.35, 0.2, 0.1], 0.5), attack: 0.09, release: 0.14, vib: [16, 4.6, 0.4], breath: 0.42, edge: 0.5, scoop: 60, drift: 5, pulse: 0.4 },
      shakuhachi: { dark: pipe([1, 0.35, 0.2, 0.06], 0.4), bright: pipe([1, 0.8, 0.5, 0.25, 0.12], 0.5), attack: 0.08, release: 0.16, vib: [28, 4.4, 0.5], breath: 0.5, edge: 0.5, scoop: 90, drift: 7, pulse: 0.5 },
      duduk: { dark: reed(0.35, 0.9, 900), bright: reed(0.6, 0.55, 1700), body: [[500, 200, 1.5], [1200, 300, 0.7]], attack: 0.1, release: 0.16, vib: [20, 4.8, 0.35], breath: 0.07, air: 1200, edge: 0.45, scoop: 50, drift: 4, pulse: 0.4 },
      erhu: { dark: falls(1.1, 2200), bright: falls(0.6, 5000), body: [[600, 120, 2.2], [1300, 250, 1.6], [2600, 500, 1.2]], attack: 0.07, release: 0.12, vib: [26, 5.7, 0.2], breath: 0.04, air: 3000, edge: 0.55, scoop: 40, drift: 3, pulse: 0.3 },
      bagpipe: { dark: falls(0.5, 2600), bright: falls(0.25, 4500), body: [[1000, 350, 1.4]], attack: 0.02, release: 0.03, edge: 0.7, drift: 1 },
      harmonica: { dark: falls(0.8, 2200), bright: falls(0.4, 4500), body: [[1700, 500, 1]], attack: 0.05, release: 0.07, vib: [6, 5.5, 0.3], breath: 0.06, edge: 0.55, scoop: 30, pulse: 0.8 },
      accordion: { dark: falls(0.75, 2600), bright: falls(0.45, 5000), attack: 0.05, release: 0.07, voices: 3, spread: 11, edge: 0.55, drift: 0.8, body: [[900, 400, 0.6]] },
      violins: { dark: falls(1.3, 3200), bright: falls(0.9, 6500), body: FIDDLE, attack: 0.13, release: 0.25, voices: 7, spread: 13, vib: [13, 5.6, 0.2], breath: 0.05, air: 3500, edge: 0.5, drift: 4 },
      cellos: { dark: falls(1.35, 1800), bright: falls(0.95, 4000), body: [[100, 25, 1], [190, 40, 1.5], [420, 120, 1.2]], attack: 0.15, release: 0.28, voices: 6, spread: 11, vib: [11, 5.1, 0.25], breath: 0.05, air: 1500, edge: 0.5, drift: 4 },
      horns: { dark: falls(1.25, 700), bright: falls(0.6, 1900), body: [[420, 180, 1]], attack: 0.09, release: 0.2, voices: 4, spread: 7, edge: 0.55, bloom: 1, scoop: 20, drift: 3 },
    };

  // ---- plucked strings
  function plucked(f, len, hard, s) {
    // a line as long as one wave; what comes out goes back in, a little darker each time
    var ringing = s.ring === undefined ? 0.12 : s.ring,
      out = room(len + ringing + 0.02),
      w = (TAU * f) / RATE,
      soft = Math.max(0.02, Math.min(0.92, s.soft * Math.pow(f / 220, s.even || 0) * (hard > 1.2 ? 0.8 : 1))),
      lag = Math.atan2(soft * Math.sin(w), 1 - soft * Math.cos(w)) / w,
      delay = RATE / f - lag,
      whole = Math.floor(delay) - 1,
      d = delay - whole, // 1 to 2, for the four-point reading in between
      size = whole + 4,
      line = new Float32Array(size),
      decay = Math.pow(0.001, 1 / (f * (s.decay * Math.pow(220 / Math.max(40, f), s.fades === undefined ? 0.5 : s.fades)))),
      i,
      k,
      x,
      y = 0,
      z = 0,
      low = 0,
      at = 0,
      c0 = (-(d - 1) * (d - 2) * (d - 3)) / 6,
      c1 = (d * (d - 2) * (d - 3)) / 2,
      c2 = (-d * (d - 1) * (d - 3)) / 2,
      c3 = (d * (d - 1) * (d - 2)) / 6;
    if (whole < 2) {
      tools.sine(out, f, 0.3, 0.4);
      return fade(out, 0.001, len, ringing);
    }
    // the finger: hiss, softened, and without the overtones that have a still point where it plucks
    var pick = new Float32Array(size),
      tone = Math.min(0.95, s.pick * Math.pow(hard, 0.5)),
      gap = Math.max(1, Math.round(size * (s.at || 0.18))),
      sum = 0;
    for (i = 0; i < size; i++) {
      low += (hiss() - low) * tone;
      z += (low - z) * tone;
      pick[i] = z;
    }
    for (i = 0; i < size; i++) {
      line[i] = pick[i] - pick[(i + gap) % size];
      sum += line[i];
    }
    sum /= size;
    for (i = 0, x = 0; i < size; i++) {
      line[i] -= sum;
      x += line[i] * line[i];
    }
    x = 0.32 / Math.sqrt(x / size + 1e-9);
    for (i = 0; i < size; i++) line[i] *= x;
    // the loss of the filter at the note itself is given back, so a dark string can still ring long
    decay = Math.min(0.99995, decay * (Math.sqrt(1 - 2 * soft * Math.cos(w) + soft * soft) / (1 - soft)));
    for (i = 0; i < out.length; i++) {
      k = at - whole + size * 2;
      x = line[k % size] * c0 + line[(k - 1) % size] * c1 + line[(k - 2) % size] * c2 + line[(k - 3) % size] * c3;
      if (s.buzz) {
        // a flat bridge: the string touches it and buzzes
        z = x > s.lift ? s.lift + (x - s.lift) * (1 - s.buzz) : x;
        x = z;
      }
      y = x * (1 - soft) + y * soft;
      line[at % size] = y * decay;
      out[i] = x;
      at++;
    }
    return fade(out, 0.0006, len, ringing);
  }
  function body(out, list, dry) {
    // the wood around the strings
    var n = out.length,
      sum = new Float32Array(n);
    list.forEach(function (h) {
      var w = (TAU * h[0]) / RATE,
        r = Math.exp((-Math.PI * h[1]) / RATE),
        a = 2 * r * Math.cos(w),
        b = -r * r,
        g = (1 - r * r) * h[2],
        y1 = 0,
        y2 = 0,
        x1 = 0,
        x2 = 0,
        i,
        y;
      for (i = 0; i < n; i++) {
        y = g * (out[i] - x2) + a * y1 + b * y2;
        x2 = x1;
        x1 = out[i];
        y2 = y1;
        y1 = y;
        sum[i] += y;
      }
    });
    for (var i = 0; i < n; i++) out[i] = out[i] * dry + sum[i];
    return out;
  }
  function knock(out, f, amp, fall, tone) {
    // the short noise of a finger, a hammer or a key
    var g = amp,
      k = Math.pow(0.001, 1 / (fall * RATE)),
      y = 0,
      w = Math.min(0.9, (TAU * tone) / RATE),
      n = Math.min(out.length, fall * RATE);
    for (var i = 0; i < n; i++) {
      y += (hiss() - y) * w;
      out[i] += y * g;
      g *= k;
    }
    if (f) tools.sine(out, f, amp * 0.6, fall * 1.5);
    return out;
  }
  function add(a, b, g, from) {
    from = from || 0;
    for (var i = 0; i + from < a.length && i < b.length; i++) a[i + from] += b[i] * g;
    return a;
  }
  var BOX = [[105, 18, 0.9], [205, 26, 0.8], [400, 60, 0.4]],
    WOOD = [[60, 18, 0.7], [105, 25, 0.9], [220, 50, 0.4]],
    STRING = {
      acoustic: { soft: 0.22, pick: 0.6, at: 0.14, decay: 3.2, box: BOX, dry: 0.75 },
      nylon: { soft: 0.42, pick: 0.32, at: 0.22, decay: 2.4, box: BOX, dry: 0.7 },
      twelve: { soft: 0.18, pick: 0.7, at: 0.12, decay: 3.2, box: BOX, dry: 0.7, pair: 1 },
      harp: { soft: 0.3, pick: 0.35, at: 0.42, decay: 4, ring: 1.4, box: [[150, 40, 0.4], [300, 80, 0.4]], dry: 0.85 },
      harpsichord: { soft: 0.08, pick: 0.9, at: 0.1, decay: 3, ring: 0.09, box: [[250, 80, 0.3]], dry: 0.9, click: 0.12 },
      upright: { soft: 0.5, pick: 0.3, at: 0.3, decay: 1.7, ring: 0.1, box: WOOD, dry: 0.75, click: 0.05 },
      slap: { soft: 0.14, pick: 0.95, at: 0.08, decay: 1.8, ring: 0.05, box: [[90, 40, 0.3]], dry: 0.95, click: 0.4, drive: 1.8 },
      banjo: { soft: 0.12, pick: 0.85, at: 0.1, decay: 0.8, fades: 0.3, box: [[300, 90, 1.2], [700, 200, 0.9]], dry: 0.5, click: 0.1 },
      oud: { soft: 0.4, pick: 0.45, at: 0.12, decay: 1.3, box: [[98, 20, 0.9], [190, 40, 0.9], [420, 90, 0.5]], dry: 0.7, pair: 0.7, click: 0.12 },
      sitar: { soft: 0.07, pick: 0.75, at: 0.09, decay: 4.2, ring: 0.5, buzz: 0.35, lift: 0.12, box: [[240, 70, 0.5], [900, 300, 0.4]], dry: 0.8, others: 1 },
      koto: { soft: 0.2, pick: 0.7, at: 0.09, decay: 2, ring: 0.6, box: [[180, 50, 0.6], [420, 120, 0.4]], dry: 0.8, click: 0.05 },
      shamisen: { soft: 0.16, pick: 0.9, at: 0.07, decay: 0.7, buzz: 0.2, lift: 0.18, box: [[350, 90, 1], [800, 200, 0.7]], dry: 0.55, click: 0.3 },
      kora: { soft: 0.25, pick: 0.5, at: 0.3, decay: 2.2, ring: 0.8, box: [[130, 30, 0.8], [260, 60, 0.6]], dry: 0.75 },
      pizzicato: { soft: 0.5, pick: 0.35, at: 0.25, decay: 0.45, fades: 0.4, box: FIDDLE_BOX(), dry: 0.6, click: 0.06 },
      mandolin: { soft: 0.15, pick: 0.85, at: 0.1, decay: 1.2, box: [[220, 50, 0.7], [450, 100, 0.6]], dry: 0.7, pair: 0.8 },
      metal: { soft: 0.12, pick: 0.8, at: 0.1, decay: 7, fades: 0.2, ring: 0.05 }, // its amplifier is in the desk, so that whole chords go through it
    };
  function FIDDLE_BOX() {
    return [[280, 40, 0.8], [460, 60, 0.9], [560, 70, 0.6]];
  }
  function string(name, f, len, hard) {
    var s = STRING[name],
      apart = s.pair ? (f > 200 ? 1.0009 : 1.0013) : 1, // two strings for one note are never quite the same
      out = plucked(f / apart, len, hard, s),
      i,
      x;
    if (s.pair) add(out, plucked(f * apart, len, hard, s), s.pair);
    if (s.others) {
      // thin strings below ring along by themselves
      [1, 1.5, 2, 3].forEach(function (r, n) {
        add(out, plucked(f * r * 1.0007, len, 0.6, { soft: 0.1, pick: 0.5, at: 0.2, decay: 5, ring: s.ring }), 0.1, Math.floor((0.02 + n * 0.013) * RATE));
      });
    }
    if (s.click) knock(out, 0, s.click * hard * 0.6, 0.03, 2500);
    if (s.drive) for (i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * s.drive * hard) / s.drive;
    if (s.box) body(out, s.box, s.dry);
    x = Math.sqrt(hard) / Math.max(1, hard); // loudness itself is set later; only the colour changes here
    if (x !== 1) for (i = 0; i < out.length; i++) out[i] *= 0.7 + 0.3 * x;
    return fade(out, 0.0006, len, s.ring === undefined ? 0.12 : s.ring);
  }
  // ---- bars, bells and gongs: [how many times the pitch, how strong, how long it rings]
  var BARS = {
    marimba: { tones: [[1, 1, 1.1], [3.93, 0.22, 0.22], [9.2, 0.07, 0.08]], knock: [0.12, 900], ring: 0.9 },
    vibraphone: { tones: [[1, 1, 5], [3.98, 0.18, 1.6], [10.1, 0.04, 0.4]], knock: [0.04, 1500], ring: 0.7, beat: [5.2, 0.35] },
    xylophone: { tones: [[1, 1, 0.45], [3, 0.4, 0.2], [6.1, 0.16, 0.1]], knock: [0.25, 3000], ring: 0.4 },
    glockenspiel: { tones: [[1, 1, 2.8], [2.76, 0.4, 1.2], [5.4, 0.18, 0.5]], knock: [0.08, 7000], ring: 1.6 },
    celesta: { tones: [[1, 1, 1.8], [2.01, 0.18, 1], [4.1, 0.1, 0.5]], knock: [0.05, 2500], ring: 0.7 },
    tubular: { tones: [[0.5, 0.25, 3], [1, 1, 5], [1.51, 0.6, 3.4], [2.02, 0.7, 3], [2.68, 0.45, 2], [3.4, 0.25, 1.2]], knock: [0.08, 3000], ring: 3 },
    kalimba: { tones: [[1, 1, 1.3], [5.4, 0.12, 0.2], [2.02, 0.08, 0.6]], knock: [0.12, 1800], ring: 0.7 },
    steelpan: { tones: [[1, 1, 0.9], [2, 0.7, 0.7], [3, 0.28, 0.5], [4.02, 0.2, 0.35]], knock: [0.05, 2000], ring: 0.5, late: 0.012 },
    balafon: { tones: [[1, 1, 0.5], [2.8, 0.3, 0.2], [4.9, 0.2, 0.12]], knock: [0.25, 1800], ring: 0.4, rattle: 0.25 },
    saron: { tones: [[1, 1, 3], [2.72, 0.35, 1.3], [5.2, 0.22, 0.6], [1.0045, 0.4, 3]], knock: [0.12, 5000], ring: 0.35 },
    bonang: { tones: [[1, 1, 1.4], [1.52, 0.35, 0.8], [2.6, 0.3, 0.6], [3.5, 0.15, 0.3], [1.006, 0.35, 1.4]], knock: [0.1, 2500], ring: 0.8 },
    gender: { tones: [[1, 1, 4], [2.7, 0.12, 1], [1.003, 0.4, 4]], knock: [0.04, 900], ring: 1.2 },
    gong: { tones: [[1, 1, 7], [1.012, 0.8, 7], [1.49, 0.35, 4], [2.02, 0.5, 4.5], [2.75, 0.22, 2.5], [3.42, 0.14, 1.6], [4.6, 0.08, 1]], knock: [0.05, 500], ring: 5, late: 0.03 },
    timpani: { tones: [[1, 1, 1.9], [1.5, 0.7, 1.4], [1.98, 0.5, 1.1], [2.44, 0.3, 0.8], [0.85, 0.35, 0.25], [2.95, 0.15, 0.5]], knock: [0.25, 500], ring: 1.6, late: 0.004 },
  };
  function bar(name, f, len, hard) {
    var s = BARS[name],
      out = room(len + s.ring + 0.05),
      low = Math.max(0.5, Math.min(2.2, Math.pow(330 / f, 0.35))),
      i;
    // two bars or kettles that beat against each other lie on both sides of the pitch
    var beat = s.tones.filter(function (t) {
      return t[0] > 1 && t[0] < 1.02;
    })[0];
    if (beat) f /= Math.pow(beat[0], beat[1] / (1 + beat[1]));
    s.tones.forEach(function (t, n) {
      var g = t[1] * 0.42 * (n ? Math.pow(hard, 0.7) : 1);
      if (t[0] * f < 16000) tools.sine(out, t[0] * f, g, t[2] * low);
    });
    knock(out, 0, s.knock[0] * Math.pow(hard, 0.6), 0.025, s.knock[1]);
    if (s.beat) for (i = 0; i < out.length; i++) out[i] *= 1 - s.beat[1] * (0.5 - 0.5 * Math.cos((TAU * s.beat[0] * i) / RATE));
    if (s.rattle)
      // paper over holes in the gourds
      for (i = 0; i < out.length; i++) out[i] += Math.max(0, Math.abs(out[i]) - 0.08) * hiss() * s.rattle * 3;
    return fade(out, s.late || 0.0008, len, s.ring);
  }

  // ---- drums that are played with the hands: each stroke is a skin, some hiss, and how the pitch falls
  // [hertz, [tones], seconds, pitch falls from, hiss, its hertz, its seconds]
  var IN = [1, 2, 3, 4, 5],
    SKIN = [1, 1.59, 2.14, 2.3, 2.65],
    HANDS = {
      tabla: {
        na: [330, IN, 0.32, 1, 0.35, 5000, 0.02, [0.25, 1, 0.8, 0.35, 0.2]],
        tin: [330, IN, 0.7, 1, 0.1, 3000, 0.02, [1, 0.5, 0.2, 0.08, 0.04]],
        tun: [330, IN, 1.1, 1.02, 0.05, 1500, 0.02, [1, 0.25, 0.08, 0.03, 0.02]],
        ta: [330, IN, 0.25, 1, 0.5, 6000, 0.018, [0.2, 0.9, 1, 0.5, 0.3]],
        ti: [420, SKIN, 0.05, 1, 0.7, 2600, 0.03],
        ri: [380, SKIN, 0.05, 1, 0.6, 2200, 0.03],
        ki: [190, SKIN, 0.05, 1, 0.6, 1300, 0.035],
        ka: [170, SKIN, 0.06, 1, 0.7, 1500, 0.04],
        ke: [170, SKIN, 0.06, 1, 0.7, 1500, 0.04],
        kat: [170, SKIN, 0.06, 1, 0.8, 1700, 0.04],
        ge: [82, SKIN, 0.55, 1.45, 0.12, 700, 0.03, [1, 0.25, 0.1, 0.05, 0.03]],
        dha: ['ge', 'na'],
        dhin: ['ge', 'tin'],
      },
      darbuka: { dum: [105, SKIN, 0.4, 1.35, 0.12, 900, 0.03, [1, 0.3, 0.15, 0.1, 0.05]], tek: [430, SKIN, 0.13, 1, 0.55, 5200, 0.035], ka: [390, SKIN, 0.11, 1, 0.45, 4200, 0.035], sak: [330, SKIN, 0.05, 1, 0.9, 3200, 0.05] },
      riqq: { dum: [150, SKIN, 0.2, 1.2, 0.15, 7000, 0.12], tek: [520, SKIN, 0.09, 1, 0.5, 8000, 0.09], ka: [500, SKIN, 0.06, 1, 0.4, 9000, 0.16] },
      daf: { dum: [88, SKIN, 0.45, 1.2, 0.2, 5200, 0.16, [1, 0.3, 0.15, 0.1, 0.05]], tek: [310, SKIN, 0.12, 1, 0.55, 6000, 0.12], ka: [290, SKIN, 0.1, 1, 0.45, 5600, 0.12] },
      djembe: { bass: [72, SKIN, 0.42, 1.5, 0.1, 500, 0.03, [1, 0.25, 0.1, 0.05, 0.03]], tone: [195, SKIN, 0.24, 1.06, 0.2, 1800, 0.02], slap: [430, SKIN, 0.12, 1, 0.75, 4200, 0.04] },
      dundun: { don: [68, SKIN, 0.7, 1.25, 0.08, 400, 0.03, [1, 0.35, 0.15, 0.08, 0.04]], ko: [95, SKIN, 0.25, 1.1, 0.15, 700, 0.03], ka: [900, SKIN, 0.04, 1, 0.4, 3200, 0.02] },
      taiko: { don: [62, SKIN, 1, 1.3, 0.25, 420, 0.05, [1, 0.5, 0.35, 0.2, 0.15]], ko: [78, SKIN, 0.4, 1.15, 0.2, 600, 0.04], ka: [820, SKIN, 0.05, 1, 0.55, 3000, 0.03] },
      cajon: { bass: [75, SKIN, 0.25, 1.3, 0.25, 500, 0.04, [1, 0.3, 0.1, 0.05, 0.03]], slap: [340, SKIN, 0.08, 1, 0.9, 3800, 0.09], tip: [420, SKIN, 0.04, 1, 0.35, 3000, 0.04] },
      bongos: { hi: [390, SKIN, 0.14, 1.06, 0.3, 3000, 0.015], lo: [290, SKIN, 0.18, 1.06, 0.25, 2400, 0.015], slap: [430, SKIN, 0.07, 1, 0.7, 4500, 0.03] },
    };
  function stroke(drum, name, len, hard) {
    var s = HANDS[drum][name],
      out,
      i;
    if (typeof s[0] === 'string') {
      out = stroke(drum, s[0], len, hard);
      var other = stroke(drum, s[1], len, hard);
      if (other.length > out.length) return add(other, out, 1);
      return add(out, other, 0.8);
    }
    out = new Float32Array(Math.ceil((Math.max(s[2], s[6]) * 1.3 + 0.02) * RATE));
    s[1].forEach(function (r, n) {
      // each tone starts higher when the skin is hit, and dies away, the high ones sooner
      var g = (s[7] ? s[7][n] : [1, 0.7, 0.45, 0.35, 0.25][n]) * 0.45,
        k = Math.pow(0.001, 1 / ((s[2] / (1 + n * 0.35)) * RATE)),
        p = 0,
        f = (TAU * s[0] * r) / RATE,
        bend = (s[3] - 1) * Math.min(1.4, hard),
        b = Math.exp(-1 / (0.05 * RATE));
      for (var i = 0; i < out.length; i++) {
        p += f * (1 + bend);
        bend *= b;
        out[i] += Math.sin(p) * g;
        g *= k;
      }
    });
    // the hand itself
    var y1 = 0,
      y2 = 0,
      w = Math.min(0.9, (TAU * s[5]) / RATE),
      g = s[4] * Math.pow(hard, 0.5),
      k = Math.pow(0.001, 1 / (s[6] * 2 * RATE));
    for (i = 0; i < out.length && g > 1e-5; i++) {
      y1 += (hiss() - y1) * w;
      y2 += (y1 - y2) * w * 0.25;
      out[i] += (y1 - y2) * g;
      g *= k;
    }
    for (i = 0; i < 30; i++) out[i] *= i / 30;
    for (i = 0; i < 400; i++) out[out.length - 1 - i] *= i / 400;
    return out;
  }

  // ---- small percussion, for lines of drums
  function more(name) {
    var out, i, n;
    function empty(sec) {
      return new Float32Array(Math.ceil(sec * RATE));
    }
    function tones(sec, list) {
      out = empty(sec * 1.1);
      list.forEach(function (t) {
        tools.sine(out, t[0], t[1], t[2] || sec);
      });
      return out;
    }
    function shake(sec, amp, hz, from) {
      // dry grains: hiss that swells and stops
      var y = 0,
        w = (TAU * hz) / RATE;
      for (var i = 0; i < sec * RATE; i++) {
        y += (hiss() - y) * w;
        out[(from || 0) + i] += (hiss() - y) * amp * Math.pow(Math.sin((Math.PI * i) / (sec * RATE)), 2);
      }
    }
    if (name === 'clave') return tones(0.09, [[2500, 0.6], [5100, 0.12, 0.03]]);
    if (name === 'woodblock') return knock(tones(0.1, [[880, 0.5], [2050, 0.3, 0.05], [3400, 0.1, 0.03]]), 0, 0.2, 0.01, 4000);
    if (name === 'agogo') return tones(0.35, [[930, 0.35], [2180, 0.22, 0.25], [3500, 0.1, 0.12]]);
    if (name === 'triangle') return tones(1.6, [[4100, 0.12], [5250, 0.16], [7900, 0.1, 1], [10400, 0.06, 0.7]]);
    if (name === 'timbale') return knock(tones(0.32, [[310, 0.4], [495, 0.28, 0.22], [840, 0.18, 0.15], [1500, 0.08, 0.1]]), 0, 0.35, 0.05, 6000);
    if (name === 'bongo') return stroke('bongos', 'hi', 0.2, 1);
    if (name === 'surdo') return stroke('dundun', 'don', 0.7, 1);
    if (name === 'maracas') {
      out = empty(0.07);
      shake(0.045, 0.35, 5000);
      return out;
    }
    if (name === 'cabasa') {
      out = empty(0.12);
      shake(0.09, 0.3, 6500);
      return out;
    }
    if (name === 'guiro') {
      out = empty(0.24);
      for (n = 0; n < 16; n++) shake(0.01, 0.45 * (0.6 + n / 30), 3800, Math.floor((0.004 + n * 0.0125) * RATE));
      return out;
    }
    if (name === 'cuica') {
      out = empty(0.24);
      var p = 0,
        x = 0;
      for (i = 0; i < out.length; i++) {
        n = i / out.length;
        p += (420 + 320 * Math.sin(Math.PI * n)) / RATE;
        x += (((p % 1) * 2 - 1) - x) * 0.12;
        out[i] = x * 0.5 * Math.sin(Math.PI * n);
      }
      return out;
    }
    // splash and china: thin metal
    out = empty(name === 'china' ? 1.1 : 0.7);
    tools.metal(out, name === 'china' ? 310 : 470, 0.5, name === 'china' ? 0.9 : 0.5);
    return knock(out, 0, 0.5, 0.05, 8000);
  }

  // ---- a voice: the buzz of the vocal cords, and the hollows of the mouth for each vowel
  // [hertz, width, height] of the first five, for a voice around middle C
  var MOUTH = {
    a: [[750, 90, 14], [1150, 110, 9], [2600, 170, 4], [3300, 250, 4], [4200, 350, 1.5]],
    e: [[520, 80, 14], [1850, 130, 8], [2550, 170, 5], [3400, 250, 4], [4200, 350, 1.5]],
    i: [[290, 60, 15], [2250, 140, 8], [2950, 190, 6], [3500, 250, 4], [4300, 350, 1.5]],
    o: [[480, 80, 14], [850, 100, 8], [2500, 170, 2], [3200, 250, 2.5], [4100, 350, 1]],
    u: [[320, 70, 15], [780, 90, 6], [2300, 170, 1.2], [3100, 250, 1.6], [4000, 350, 0.8]],
    m: [[260, 70, 12], [1000, 200, 0.6], [2200, 300, 0.5], [3000, 400, 0.4], [4000, 500, 0.2]],
  };
  function singer(f, len, hard, vowel) {
    var size = f > 230 ? 1.12 : 1, // a higher voice has a smaller mouth
      list = MOUTH[vowel].map(function (h, i) {
        // a singer opens the mouth so that the first hollow is never below the note
        return [i ? h[0] * size : Math.max(h[0] * size, f * 1.02), h[1] * size, h[2]];
      }),
      mouth = function (h) {
        return list.reduce(function (g, r) {
          var x = (h - r[0]) / (r[1] * 0.5);
          return g + (r[2] * r[1]) / 90 / Math.sqrt(1 + x * x * (1 + Math.abs(x) * 0.3));
        }, 0.12);
      };
    return sustained('singer ' + vowel, f, len, hard, {
      dark: function (k, h) {
        return Math.pow(k, -1.5) * mouth(h);
      },
      bright: function (k, h) {
        return Math.pow(k, -0.95) * mouth(h);
      },
      attack: 0.075,
      release: 0.14,
      vib: [34, 5.5, 0.35],
      breath: 0.045,
      air: 2600,
      edge: 0.5,
      scoop: 35,
      drift: 7,
      pulse: 0.25,
    });
  }

  function play(name, f, len, hard, vowel) {
    if (name === 'singer') return singer(f, len, hard, MOUTH[vowel] ? vowel : 'a');
    if (LONG[name]) return sustained(name, f, len, hard, LONG[name]);
    if (STRING[name]) return string(name, f, len, hard);
    return bar(name, f, len, hard);
  }
  function knows(name) {
    return !!(LONG[name] || STRING[name] || BARS[name]);
  }
  return { play: play, knows: knows, stroke: stroke, more: more, names: Object.keys(LONG).concat(Object.keys(STRING), Object.keys(BARS)) };
}
