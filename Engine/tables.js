// Noctave: scales, tunings and rhythm cycles from around the world. Where the numbers come from is told in docs/SOURCES.md.
// These are starting points. Players bend them by ear, and they differ from place to place, teacher to teacher and set to set.

function Tables() {
  // the seven swaras and their neighbours as ratios to Sa
  var SWARA = { S: 1, r: 16 / 15, R: 9 / 8, g: 6 / 5, G: 5 / 4, m: 4 / 3, M: 45 / 32, P: 3 / 2, d: 8 / 5, D: 5 / 3, n: 9 / 5, N: 15 / 8 },
    // steps of Turkish makam music in commas, of which 53 make an octave
    COMMAS = { F: 1, B: 4, S: 5, K: 8, T: 9, A: 12, H: 13 },
    SCALES = {};
  function round(x) {
    return Math.round(x * 1000) / 1000;
  }
  function add(group, about, list, how) {
    Object.keys(list).forEach(function (name) {
      SCALES[name] = { cents: how(list[name]), octave: 1200, group: group, about: about };
    });
  }
  // half steps in the equal tuning; halves are quarter tones
  add(
    'western',
    'Twelve equal steps',
    {
      major: [0, 2, 4, 5, 7, 9, 11],
      minor: [0, 2, 3, 5, 7, 8, 10],
      harmonic: [0, 2, 3, 5, 7, 8, 11],
      melodic: [0, 2, 3, 5, 7, 9, 11],
      dorian: [0, 2, 3, 5, 7, 9, 10],
      phrygian: [0, 1, 3, 5, 7, 8, 10],
      lydian: [0, 2, 4, 6, 7, 9, 11],
      mixolydian: [0, 2, 4, 5, 7, 9, 10],
      locrian: [0, 1, 3, 5, 6, 8, 10],
      pentatonic: [0, 2, 4, 7, 9],
      minorpentatonic: [0, 3, 5, 7, 10],
      blues: [0, 3, 5, 6, 7, 10],
      wholetone: [0, 2, 4, 6, 8, 10],
      diminished: [0, 2, 3, 5, 6, 8, 9, 11],
      altered: [0, 1, 3, 4, 6, 8, 10],
      chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      hirajoshi: [0, 2, 3, 7, 8],
      insen: [0, 1, 5, 7, 10],
    },
    function (s) {
      return s.map(function (n) {
        return n * 100;
      });
    }
  );
  add(
    'maqam',
    'Arabic maqam, written in quarter tones',
    {
      rast: [0, 2, 3.5, 5, 7, 9, 10.5],
      bayati: [0, 1.5, 3, 5, 7, 8, 10],
      hijaz: [0, 1, 4, 5, 7, 8, 10],
      saba: [0, 1.5, 3, 4, 7, 8, 10],
      sikah: [0, 1.5, 3.5, 5.5, 7, 8.5, 10.5],
      huzam: [0, 1.5, 3.5, 4.5, 7.5, 8.5, 10.5],
      ajam: [0, 2, 4, 5, 7, 9, 11],
      nahawand: [0, 2, 3, 5, 7, 8, 11],
      kurd: [0, 1, 3, 5, 7, 8, 10],
      nikriz: [0, 2, 3, 6, 7, 9, 10],
      suznak: [0, 2, 3.5, 5, 7, 8, 11],
      husayni: [0, 1.5, 3, 5, 7, 8.5, 10],
      jiharkah: [0, 2, 4, 5, 7, 9, 10.5],
      hijazkar: [0, 1, 4, 5, 7, 8, 11],
      nawaathar: [0, 2, 3, 6, 7, 8, 11],
    },
    function (s) {
      return s.map(function (n) {
        return n * 100;
      });
    }
  );
  add(
    'makam',
    'Turkish makam, in commas of which 53 make an octave',
    {
      turkishrast: 'TKSTTKS',
      ussak: 'KSTTBTT',
      huseyni: 'KSTTKST',
      turkishhicaz: 'SASTBTT',
      kurdi: 'BTTTBTT',
      buselik: 'TBTTBTT',
      cargah: 'TTBTTTB',
      segah: 'STKTSAS',
      karcigar: 'KSTSAST',
    },
    function (s) {
      var at = 0,
        size = s.split('').reduce(function (n, c) {
          return n + COMMAS[c];
        }, 0);
      return s.split('').map(function (c) {
        var here = at;
        at += COMMAS[c];
        return round((here * 1200) / size);
      });
    }
  );
  add(
    'dastgah',
    'Persian dastgah, one published set of cents',
    {
      chahargah: [137, 391, 497, 703, 837, 1100],
      homayun: [100, 398, 502, 715, 800, 990],
      mahur: [208, 397, 497, 702, 891, 994],
      persiansegah: [143, 355, 474, 661, 848, 1046],
      shur: [149, 300, 500, 702, 783, 985],
    },
    function (s) {
      return [0].concat(s);
    }
  );
  add(
    'raga',
    'A that of North Indian music, in the ratios of its swaras',
    {
      bilaval: 'SRGmPDN',
      yaman: 'SRGMPDN',
      khamaj: 'SRGmPDn',
      bhairav: 'SrGmPdN',
      kafi: 'SRgmPDn',
      asavari: 'SRgmPdn',
      bhairavi: 'SrgmPdn',
      purvi: 'SrGMPdN',
      marva: 'SrGMPDN',
      todi: 'SrgMPdN',
      bhupali: 'SRGPD',
      malkauns: 'Sgmdn',
    },
    function (s) {
      return s.split('').map(function (c) {
        return round(1200 * Math.log2(SWARA[c]));
      });
    }
  );
  add(
    'gamelan',
    'Measured on Javanese gamelans; every set has its own',
    { slendro: [0, 231, 474, 717, 955], pelog: [0, 124.521, 271.058, 522.809, 688.207, 787.819, 954.515] },
    function (s) {
      return s;
    }
  );
  SCALES.slendro.octave = 1208;
  // other names for the same
  var SAME = {
    ionian: 'major',
    aeolian: 'minor',
    kalyan: 'yaman',
    kalyani: 'yaman',
    poorvi: 'purvi',
    bhoopali: 'bhupali',
    hicaz: 'turkishhicaz',
    'uşşak': 'ussak',
    nihavend: 'nahawand',
    nava: 'shur',
  };
  Object.keys(SAME).forEach(function (name) {
    SCALES[name] = SCALES[SAME[name]];
  });

  // how the twelve names are tuned: a chain of fifths, or a cent value for each of the twelve
  var TUNINGS = {
    equal: { edo: 12, fifth: 700, about: 'Twelve equal steps, as always' },
    pythagorean: { fifth: 1200 * Math.log2(1.5), about: 'Pure fifths' },
    meantone: { fifth: 1200 * Math.log2(Math.pow(5, 0.25)), about: 'Pure major thirds, for old music' },
    just: {
      list: [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8].map(function (r) {
        return 1200 * Math.log2(r);
      }),
      about: 'Pure chords in one key',
    },
    werckmeister: {
      list: [0, 90.225, 192.18, 294.135, 390.225, 498.045, 588.27, 696.09, 792.18, 888.27, 996.09, 1092.18],
      about: 'A keyboard tuning of around 1700',
    },
  };

  // rhythm cycles, as steps for a line of drums: how many beats, how many steps in a beat, and the strokes
  // Drums that are played with the hands, their strokes, and which of them stand for x, dum, tek and ka.
  var HANDS = {
    tabla: { strokes: 'dha dhin na tin ta tun ti ri ki ka ke kat ge', x: 'na', dum: 'ge', tek: 'na', ka: 'ka' },
    darbuka: { strokes: 'dum tek ka sak', x: 'tek' },
    riqq: { strokes: 'dum tek ka', x: 'tek' },
    daf: { strokes: 'dum tek ka', x: 'dum' },
    djembe: { strokes: 'bass tone slap', x: 'tone', dum: 'bass', tek: 'slap', ka: 'tone' },
    dundun: { strokes: 'don ko ka', x: 'don', dum: 'don', tek: 'ko' },
    taiko: { strokes: 'don ko ka', x: 'don', dum: 'don', tek: 'ka' },
    cajon: { strokes: 'bass slap tip', x: 'bass', dum: 'bass', tek: 'slap', ka: 'tip' },
    bongos: { strokes: 'hi lo slap', x: 'hi', dum: 'lo', tek: 'hi', ka: 'slap' },
  };
  function struck(drum, word) {
    // the stroke that a word means on a drum, or null
    var h = HANDS[drum];
    if (word === 'doum') word = 'dum';
    if (word === 'tak' || word === 'tac') word = 'tek';
    if (h.strokes.split(' ').indexOf(word) >= 0) return word;
    return word === 'x' || word === 'dum' || word === 'tek' || word === 'ka' ? h[word] || null : null;
  }

  var CYCLES = {
    teental: [16, 1, 'dha dhin dhin dha dha dhin dhin dha dha tin tin ta ta dhin dhin dha'],
    jhaptal: [10, 1, 'dhin na dhin dhin na tin na dhin dhin na'],
    rupak: [7, 1, 'tin tin na dhin na dhin na'],
    ektal: [12, 1, 'dhin dhin [dha ge] [ti ri ki ta] tun na ka ta [dha ge] [ti ri ki ta] dhin na'],
    keherwa: [4, 2, 'dha ge na tin na ke dhin na'],
    dadra: [3, 2, 'dha dhin na dha tin na'],
    maqsum: [4, 2, 'dum tek . tek dum . tek .'],
    baladi: [4, 2, 'dum dum . tek dum . tek .'],
    saidi: [4, 2, 'dum tek . dum dum . tek .'],
    malfuf: [2, 4, 'dum . . tek . . tek .'],
    ayyub: [2, 4, 'dum . . ka dum . tek .'],
    samai: [5, 2, 'dum . . tek . dum dum tek . .'],
    sofyan: [4, 1, 'dum - tek ka'],
    duyek: [4, 2, 'dum tek - tek dum - tek -'],
    aksak: [4.5, 2, 'dum - tek ka dum - tek - tek'],
  };

  // A line of cents and ratios: "0 204 3/2 2/1". The last one is the octave if it is 2/1, 1200, or stands in a .scl file.
  function cents(word) {
    var m = /^(\d{1,9})\/(\d{1,9})$/.exec(word);
    if (m) return +m[1] && +m[2] ? 1200 * Math.log2(+m[1] / +m[2]) : null;
    return /^-?\d{1,5}(\.\d*)?$/.test(word) ? +word : null;
  }
  function listed(words) {
    var out = words.map(cents);
    if (!out.length || out.length > 400 || out.indexOf(null) >= 0) return null;
    if (Math.abs(out[0]) > 1e-6) out.unshift(0);
    for (var i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) return null;
    var octave = 1200;
    if (out.length > 1 && Math.abs(out[out.length - 1] - 1200) < 1e-6) octave = out.pop();
    if (out[out.length - 1] >= octave) return null;
    return { cents: out, octave: octave, group: 'own', about: '' };
  }
  // A Scala file: "!" starts a comment, then a name, how many notes, and each as cents (with a dot) or a ratio. The last is the octave.
  function scala(text) {
    var lines = String(text)
        .split(/\r\n|\r|\n/)
        .filter(function (l) {
          return l[0] !== '!';
        }),
      many = parseInt(lines[1], 10),
      out = [0],
      i,
      w,
      c;
    if (!(many >= 1 && many <= 400) || lines.length < many + 2) return null;
    for (i = 0; i < many; i++) {
      w = lines[i + 2].trim().split(/\s+/)[0] || '';
      c = w.indexOf('.') >= 0 ? (/^-?\d*\.\d*$/.test(w) ? parseFloat(w) : null) : cents(/^\d+$/.test(w) ? w + '/1' : w);
      if (c === null || isNaN(c)) return null;
      out.push(c);
    }
    var octave = out.pop();
    out.sort(function (a, b) {
      return a - b;
    });
    if (!(octave > 0) || out[out.length - 1] >= octave) return null;
    return { cents: out, octave: octave, group: 'own', about: lines[0].trim() };
  }

  // Chords that are put together from their name: "7b9", "maj7#5", "m9", "6/9", "pow". Gives half steps from the root, or null.
  function quality(name) {
    var w = name,
      third = 4,
      fifth = 7,
      seventh = 0,
      more = [],
      m;
    function eat(re) {
      m = re.exec(w);
      if (m) w = w.slice(m[0].length);
      return m;
    }
    if (/^(pow|power|5)$/.test(w)) return [0, 7];
    if (eat(/^(mmaj|mM|minmaj|m\(maj)/)) {
      third = 3;
      if (!eat(/^(7|9|11|13)\)?/)) return null;
      seventh = 11;
      if (+m[1] >= 9) more.push(14);
      if (+m[1] >= 11) more.push(17);
      if (+m[1] >= 13) more.push(21);
    } else {
      if (eat(/^(maj|M|Δ|\^)(?=7|9|11|13|#|$)/)) {
        if (eat(/^(7|9|11|13)/)) {
          seventh = 11;
          if (+m[1] >= 9) more.push(14);
          if (+m[1] === 13) more.push(21);
          if (+m[1] === 11) more.push(17);
        } else if (name[0] === 'Δ') seventh = 11;
      } else {
        if (eat(/^(min|m|-)(?!aj)/)) third = 3;
        else if (eat(/^(dim|°)/)) {
          third = 3;
          fifth = 6;
          if (eat(/^7/)) seventh = 9;
        } else if (eat(/^(ø7?|hdim7?)/)) {
          third = 3;
          fifth = 6;
          seventh = 10;
        } else if (eat(/^(aug|\+)/)) fifth = 8;
        if (eat(/^(6\/9|69)/)) more.push(9, 14);
        else if (eat(/^6/)) more.push(9);
        else if (eat(/^(7|9|11|13)/)) {
          seventh = seventh || 10;
          if (+m[1] >= 9) more.push(14);
          if (+m[1] === 11 || (+m[1] === 13 && third === 3)) more.push(17);
          if (+m[1] === 13) more.push(21);
        }
      }
    }
    if (eat(/^sus(2|4|24)?/)) {
      if (third === 3) return null;
      third = m[1] === '2' ? 2 : 5;
      if (m[1] === '24') more.push(2);
    }
    if (eat(/^alt/)) {
      if (!seventh) seventh = 10;
      fifth = 8;
      more.push(13, 15);
    }
    while (w) {
      if (eat(/^[(),]/)) continue;
      if (!eat(/^(add|no|omit)?(#|b)?(2|3|4|5|6|7|9|11|13)/)) return null;
      var n = +m[3],
        at = { 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 10, 9: 14, 11: 17, 13: 21 }[n] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      if (m[1] === 'no' || m[1] === 'omit') {
        if (n === 5) fifth = null;
        else if (n === 3) third = null;
        else return null;
      } else if (n === 5 && m[2]) {
        if (fifth === 7 || fifth === null) fifth = at;
        else more.push(at);
      } else if (!m[1] && !m[2]) return null;
      else {
        // an altered ninth or thirteenth takes the place of the plain one
        if (m[2] && !m[1])
          more = more.filter(function (x) {
            return x !== { 9: 14, 11: 17, 13: 21 }[n];
          });
        more.push(at);
      }
    }
    var out = [0];
    if (third !== null) out.push(third);
    if (fifth !== null) out.push(fifth);
    if (seventh) out.push(seventh);
    return out
      .concat(more)
      
      .filter(function (x, i, all) {
        return all.indexOf(x) === i;
      })
      .sort(function (a, b) {
        return a - b;
      });
  }
  // Roman numerals: how far from the first note, in degrees
  var ROMAN = { I: 0, II: 1, III: 2, IV: 3, V: 4, VI: 5, VII: 6 };

  return {
    SCALES: SCALES,
    TUNINGS: TUNINGS,
    CYCLES: CYCLES,
    HANDS: HANDS,
    struck: struck,
    ROMAN: ROMAN,
    cents: cents,
    listed: listed,
    scala: scala,
    quality: quality,
  };
}
