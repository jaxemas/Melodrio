/**
 * Melodrio Phase 3 — Shared Guitar Audio & DSP Engine
 * ---------------------------------------------------------------------------
 * Poskytuje jednotný offline mikrofonní odposlech a DSP analýzu pro:
 *  1. Monofonní detekci výšky tónu (NSDF + kontrola oktávových skoků na E2/A2)
 *  2. Polyfonní detekci akordů (8192-bin FFT → 48-MIDI harmonická salience →
 *     12složkový chromagram + vážené porovnání kytarových hmatů a basu)
 *  3. Detekci okamžiku úderu (Spectral Flux + RMS onset + kompenzace latence)
 *  4. Detekci směru úderu ↓ / ↑ (analýza časového posunu basů vs. výšek a
 *     vývoje spektrálního centroidu v 0–80 ms po úderu)
 */

const AudioEngine = (() => {
  'use strict';

  const A4 = 440;
  const NOTE_NAMES_CZ = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B', 'H'];
  const NOTE_NAMES_INTL = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Standardní kytarové ladění: struna 6 (E2) → struna 1 (E4)
  const OPEN_STRINGS_MIDI = [40, 45, 50, 55, 59, 64];
  const GUITAR_STRINGS = [
    { num: 6, name: 'E', octave: 2, midi: 40, freq: 82.41, label: 'E2' },
    { num: 5, name: 'A', octave: 2, midi: 45, freq: 110.00, label: 'A2' },
    { num: 4, name: 'D', octave: 3, midi: 50, freq: 146.83, label: 'D3' },
    { num: 3, name: 'G', octave: 3, midi: 55, freq: 196.00, label: 'G3' },
    { num: 2, name: 'H', octave: 3, midi: 59, freq: 246.94, label: 'H3' },
    { num: 1, name: 'E', octave: 4, midi: 64, freq: 329.63, label: 'E4' }
  ];

  // Záložní tabulka tvarů akordů (shodná s AudioSynth.CHORD_SHAPES) pro headless/Node testy
  const FALLBACK_CHORD_SHAPES = {
    'Em':     [0, 2, 2, 0, 0, 0],
    'Am':     [-1, 0, 2, 2, 1, 0],
    'Dm':     [-1, -1, 0, 2, 3, 1],
    'Bm':     [-1, 2, 4, 4, 3, 2],
    'Hm':     [-1, 2, 4, 4, 3, 2],
    'F#m':    [2, 4, 4, 2, 2, 2],
    'Fism':   [2, 4, 4, 2, 2, 2],
    'Fm':     [1, 3, 3, 1, 1, 1],
    'Gm':     [3, 5, 5, 3, 3, 3],
    'Cm':     [-1, 3, 5, 5, 4, 3],
    'C#m':    [-1, 4, 6, 6, 5, 4],
    'C':      [-1, 3, 2, 0, 1, 0],
    'G':      [3, 2, 0, 0, 0, 3],
    'D':      [-1, -1, 0, 2, 3, 2],
    'E':      [0, 2, 2, 1, 0, 0],
    'A':      [-1, 0, 2, 2, 2, 0],
    'F':      [1, 3, 3, 2, 1, 1],
    'F#':     [2, 4, 4, 3, 2, 2],
    'B':      [-1, 2, 4, 4, 4, 2],
    'H':      [-1, 2, 4, 4, 4, 2],
    'Bb':     [-1, 1, 3, 3, 3, 1],
    'B7':     [-1, 2, 1, 2, 0, 2],
    'H7':     [-1, 2, 1, 2, 0, 2],
    'A7':     [-1, 0, 2, 0, 2, 0],
    'D7':     [-1, -1, 0, 2, 1, 2],
    'E7':     [0, 2, 0, 1, 0, 0],
    'G7':     [3, 2, 0, 0, 0, 1],
    'C7':     [-1, 3, 2, 3, 1, 0],
    'Am7':    [-1, 0, 2, 0, 1, 0],
    'Em7':    [0, 2, 2, 0, 3, 0],
    'Dm7':    [-1, -1, 0, 2, 1, 1],
    'Bm7':    [-1, 2, 4, 2, 3, 2],
    'F#m7':   [2, 4, 2, 2, 2, 2],
    'Fmaj7':  [-1, -1, 3, 2, 1, 0],
    'Cmaj7':  [-1, 3, 2, 0, 0, 0],
    'Dmaj7':  [-1, -1, 0, 2, 2, 2],
    'Gmaj7':  [3, 2, 0, 0, 0, 2],
    'Amaj7':  [-1, 0, 2, 1, 2, 0],
    'Cadd9':  [-1, 3, 2, 0, 3, 3],
    'Asus2':  [-1, 0, 2, 2, 0, 0],
    'Dsus2':  [-1, -1, 0, 2, 3, 0],
    'Bsus2':  [-1, 2, 4, 4, 2, 2],
    'Gsus2':  [3, 0, 0, 2, 3, 3],
    'Dsus4':  [-1, -1, 0, 2, 3, 3],
    'Asus4':  [-1, 0, 2, 2, 3, 0],
    'Esus4':  [0, 2, 2, 2, 0, 0],
    'A7sus4': [-1, 0, 2, 0, 3, 0],
    'D6/9':   [2, 0, 0, 2, 0, 0],
    'F6':     [-1, -1, 3, 2, 3, 1],
    'F#6':    [-1, -1, 4, 3, 4, 2],
    'G6':     [3, -1, 0, 0, 0, 0],
    'G6/F#':  [2, -1, 0, 0, 0, 0],
    'G/B':    [-1, 2, 0, 0, 0, 3],
    'Em/B':   [-1, 2, 2, 0, 0, 0],
    'D/F#':   [2, -1, 0, 2, 3, 2],
    'C/G':    [3, 3, 2, 0, 1, 0],
    'Edim':   [-1, -1, 2, 3, 2, 3],
    'Cdim':   [-1, 3, 4, 2, 4, -1],
    'E5':     [0, 2, 2, -1, -1, -1],
    'G5':     [3, 5, 5, -1, -1, -1],
    'A5':     [-1, 0, 2, 2, -1, -1]
  };

  // Aliasy (česká notace ↔ mezinárodní)
  const CHORD_ALIAS_TO_CANONICAL = {
    'Hm': 'Bm',
    'hm': 'Bm',
    'Hmi': 'Bm',
    'H': 'B',
    'h': 'B',
    'H7': 'B7',
    'h7': 'B7',
    'Fism': 'F#m',
    'fism': 'F#m',
    'Ami': 'Am',
    'Dmi': 'Dm',
    'Emi': 'Em',
    'Gmi': 'Gm'
  };

  const ROOT_NAME_TO_PC = {
    'C': 0, 'C#': 1, 'Db': 1,
    'D': 2, 'D#': 3, 'Eb': 3,
    'E': 4,
    'F': 5, 'F#': 6, 'Gb': 6,
    'G': 7, 'G#': 8, 'Ab': 8,
    'A': 9, 'A#': 10, 'Bb': 10,
    'B': 11, 'H': 11
  };

  // ── Math & Music Helpers ───────────────────────────────────────────
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function midiToFreq(midi) {
    return A4 * Math.pow(2, (midi - 69) / 12);
  }

  function freqToMidiFloat(freq) {
    return 69 + 12 * Math.log2(freq / A4);
  }

  function noteName(midi, czech = true) {
    const names = czech ? NOTE_NAMES_CZ : NOTE_NAMES_INTL;
    return names[((midi % 12) + 12) % 12];
  }

  function pcName(pc, czech = true) {
    const names = czech ? NOTE_NAMES_CZ : NOTE_NAMES_INTL;
    return names[((pc % 12) + 12) % 12];
  }

  function noteOctave(midi) {
    return Math.floor(midi / 12) - 1;
  }

  function noteLabel(midi, czech = true) {
    return `${noteName(midi, czech)}${noteOctave(midi)}`;
  }

  function canonicalChordName(name) {
    if (!name) return '';
    if (CHORD_ALIAS_TO_CANONICAL[name]) return CHORD_ALIAS_TO_CANONICAL[name];
    return name;
  }

  function parseChordRootPc(name) {
    const canon = canonicalChordName(name);
    if (!canon) return 0;
    const m = canon.match(/^([A-GH][#b]?)/);
    if (!m) return 0;
    return ROOT_NAME_TO_PC[m[1]] != null ? ROOT_NAME_TO_PC[m[1]] : 0;
  }

  // ── Chord Template Builder ─────────────────────────────────────────
  let _chordCatalog = null;
  let _chordByName = null;

  function getShapesSource() {
    if (typeof AudioSynth !== 'undefined' && AudioSynth && AudioSynth.CHORD_SHAPES) {
      return AudioSynth.CHORD_SHAPES;
    }
    return FALLBACK_CHORD_SHAPES;
  }

  function buildChordCatalog(forceRebuild = false) {
    if (_chordCatalog && !forceRebuild) return _chordCatalog;

    const shapes = getShapesSource();
    const seen = new Set();
    const catalog = [];
    const byName = {};

    Object.keys(shapes).forEach(rawName => {
      const canon = canonicalChordName(rawName);
      if (seen.has(canon)) return;
      seen.add(canon);

      const shape = shapes[canon] || shapes[rawName];
      if (!Array.isArray(shape) || shape.length !== 6) return;

      const midiNotes = [];
      const pcCounts = new Float32Array(12);
      for (let i = 0; i < 6; i++) {
        const fret = shape[i];
        if (fret >= 0) {
          const midi = OPEN_STRINGS_MIDI[i] + fret;
          midiNotes.push(midi);
          pcCounts[midi % 12] += 1;
        }
      }
      if (midiNotes.length === 0) return;

      const bassMidi = Math.min(...midiNotes);
      const bassPc = bassMidi % 12;
      const rootPc = parseChordRootPc(canon);

      const pitchClasses = [];
      for (let pc = 0; pc < 12; pc++) {
        if (pcCounts[pc] > 0) pitchClasses.push(pc);
      }

      // Kvalita akordu (pro důraz na tercii, septimu, sus, dim, slash, power)
      const isSlash = canon.includes('/') && canon !== 'D6/9';
      const basePart = canon.split('/')[0];
      const suffix = basePart.replace(/^[A-GH][#b]?/, '');
      const isPower = suffix === '5';
      const isSus4 = suffix.includes('sus');
      const isDim = /^dim/.test(suffix);
      const isSixth = /6$/.test(suffix);
      const isMinor = !isPower && !isSus4 && (/^m(?!aj)/.test(suffix) || isDim);
      const isMajor = !isPower && !isSus4 && !isMinor;
      const isExtended = /7|9|6|add|sus|dim/.test(suffix);

      const expectedThirdPc = isMinor ? (rootPc + 3) % 12 : (isMajor ? (rootPc + 4) % 12 : -1);
      const oppositeThirdPc = isMinor ? (rootPc + 4) % 12 : (isMajor ? (rootPc + 3) % 12 : -1);
      const fifthPc = isDim ? (rootPc + 6) % 12 : (rootPc + 7) % 12;

      // Vytvoření váženého 12složkového chroma templatu podle reálného kytarového hmatu
      const template = new Float32Array(12);
      for (let pc = 0; pc < 12; pc++) {
        if (pcCounts[pc] <= 0) continue;
        // Počet strun s daným tónem má reálný vliv na energii, ale komprimovaný (sqrt),
        // aby tóny znějící jen na jedné struně (např. tercie u E/G nebo 7. u Em7/A7) nezapadly.
        let w = Math.sqrt(pcCounts[pc]);
        if (pc === rootPc) w *= 1.25;
        else if (pc === expectedThirdPc) w *= 1.18;
        else if (pc === fifthPc) w *= 0.92;
        else w *= 1.05; // 7., 9., sus4, 6. tóny
        template[pc] = w;
      }

      // L2 normalizace templatu
      let norm = 0;
      for (let pc = 0; pc < 12; pc++) norm += template[pc] * template[pc];
      norm = Math.sqrt(norm) || 1;
      for (let pc = 0; pc < 12; pc++) template[pc] /= norm;

      // Váhy pokrytí tónů (root + tercie + charakteristické tóny)
      const pcWeights = {};
      let weightSum = 0;
      pitchClasses.forEach(pc => {
        let w = 1.0;
        if (pc === rootPc) w = 1.35;
        else if (pc === expectedThirdPc) w = 1.35;
        else if (pc === fifthPc) w = 0.85;
        else w = 1.15; // extension (7th / add9 / sus4)
        pcWeights[pc] = w;
        weightSum += w;
      });

      const entry = {
        name: canon,
        shape,
        midiNotes,
        bassMidi,
        bassPc,
        rootPc,
        pitchClasses,
        pcSet: new Set(pitchClasses),
        pcWeights,
        weightSum,
        template,
        isPower,
        isSus4,
        isSlash,
        isSixth,
        isMinor,
        isMajor,
        isExtended,
        expectedThirdPc,
        oppositeThirdPc,
        fifthPc
      };

      catalog.push(entry);
      byName[canon] = entry;
    });

    // Namapovat aliasy na stejné záznamy
    Object.keys(CHORD_ALIAS_TO_CANONICAL).forEach(alias => {
      const target = byName[CHORD_ALIAS_TO_CANONICAL[alias]];
      if (target) byName[alias] = target;
    });

    _chordCatalog = catalog;
    _chordByName = byName;
    return catalog;
  }

  const _transposedChordCache = {};

  function getChordInfo(name) {
    buildChordCatalog();
    const direct = _chordByName[name] || _chordByName[canonicalChordName(name)];
    if (direct) return direct;

    // Dynamický fallback pro libovolný transponovaný akord (např. Eb, C#7, Abm, Bbm)
    if (typeof name === 'string') {
      const m = name.trim().match(/^([A-GH][#b]?)([^/]*)(?:\/([A-GH][#b]?))?$/);
      if (m) {
        const rootPc = ROOT_NAME_TO_PC[m[1]];
        const qual = (m[2] || '').trim();
        if (rootPc != null) {
          const baseByQual = {
            '': 'C', 'm': 'Am', '7': 'A7', 'm7': 'Am7', 'maj7': 'Cmaj7',
            'sus2': 'Asus2', 'sus4': 'Asus4', '7sus4': 'A7sus4', 'add9': 'Cadd9',
            '6': 'G6', '6/9': 'D6/9', 'dim': 'Edim', '5': 'E5'
          };
          const baseName = baseByQual[qual] || (/^m(?!aj)/i.test(qual) ? 'Am' : 'C');
          const baseObj = _chordByName[baseName];
          if (baseObj) {
            const shift = ((rootPc - baseObj.rootPc) % 12 + 12) % 12;
            const transposed = getTransposedChordInfo(baseObj.name, shift);
            if (transposed) return { ...transposed, name };
          }
        }
      }
    }
    return null;
  }

  function getTransposedChordInfo(name, semitones = 0) {
    const base = getChordInfo(name);
    const shift = ((parseInt(semitones, 10) || 0) % 12 + 12) % 12;
    if (!base || shift === 0) return base;

    const cacheKey = `${base.name}@+${shift}`;
    if (_transposedChordCache[cacheKey]) return _transposedChordCache[cacheKey];

    const rot = (pc) => (pc >= 0 ? (pc + shift) % 12 : -1);
    const template = new Float32Array(12);
    for (let pc = 0; pc < 12; pc++) {
      template[(pc + shift) % 12] = base.template[pc];
    }
    const pitchClasses = base.pitchClasses.map(pc => (pc + shift) % 12);
    const pcWeights = {};
    Object.keys(base.pcWeights).forEach(k => {
      pcWeights[(parseInt(k, 10) + shift) % 12] = base.pcWeights[k];
    });

    const transposed = {
      ...base,
      name: `${base.name} (Capo +${shift})`,
      midiNotes: base.midiNotes.map(m => m + shift),
      bassMidi: base.bassMidi + shift,
      bassPc: rot(base.bassPc),
      rootPc: rot(base.rootPc),
      pitchClasses,
      pcSet: new Set(pitchClasses),
      pcWeights,
      template,
      expectedThirdPc: rot(base.expectedThirdPc),
      oppositeThirdPc: rot(base.oppositeThirdPc),
      fifthPc: rot(base.fifthPc)
    };
    _transposedChordCache[cacheKey] = transposed;
    return transposed;
  }

  // ── 1. Monophonic Pitch Detection (NSDF + Octave Guard) ────────────
  let _centeredBuf = null;
  let _nsdfBuf = null;

  /**
   * Detekce jednoho tónu z časové domény s volitelným spektrálním potvrzením
   * (řeší oktávové skoky na E2 u notebookových mikrofonů).
   * @param {Float32Array} timeBuf
   * @param {number} sampleRate
   * @param {Float32Array|null} linearMag volitelné lineární FFT spektrum (pro kontrolu oktávy)
   * @param {number} fftSize velikost FFT pro linearMag
   */
  function detectMonophonicPitch(timeBuf, sampleRate, linearMag = null, fftSize = 0) {
    const totalN = timeBuf.length;
    if (!totalN) return null;

    // Použijeme max 2560 vzorků (~53 ms při 48 kHz) — dostatek pro 4+ periody E2 a rychlé v JS
    const n = Math.min(totalN, 2560);
    const startOffset = totalN - n;

    let mean = 0;
    for (let i = 0; i < n; i++) mean += timeBuf[startOffset + i];
    mean /= n;

    if (!_centeredBuf || _centeredBuf.length !== n) _centeredBuf = new Float32Array(n);
    const x = _centeredBuf;

    let rms = 0;
    for (let i = 0; i < n; i++) {
      const v = timeBuf[startOffset + i] - mean;
      x[i] = v;
      rms += v * v;
    }
    rms = Math.sqrt(rms / n);
    if (rms < 0.008) return null;

    const minFreq = 68;
    const maxFreq = 1400;
    const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
    const maxLag = Math.min(n - Math.floor(n * 0.35), Math.ceil(sampleRate / minFreq));
    if (maxLag <= minLag + 2) return null;

    if (!_nsdfBuf || _nsdfBuf.length < maxLag + 3) _nsdfBuf = new Float32Array(maxLag + 3);
    const nsdf = _nsdfBuf;

    // Korelační okno fixní velikosti pro stabilitu i u vyšších lagů
    const corrWin = Math.min(1400, n - maxLag);
    if (corrWin < 256) return null;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let acf = 0;
      let energy = 0;
      for (let i = 0; i < corrWin; i++) {
        const a = x[i];
        const b = x[i + lag];
        acf += a * b;
        energy += a * a + b * b;
      }
      nsdf[lag] = energy > 1e-12 ? (2 * acf) / energy : 0;
    }

    // Najdi kladná lokální maxima (key maxima dle McLeod Pitch Method)
    let maxVal = 0;
    const keyMaxima = [];
    let inPositive = false;
    let peakLag = -1;
    let peakVal = -Infinity;

    for (let lag = minLag; lag <= maxLag; lag++) {
      const v = nsdf[lag];
      if (v > 0) {
        if (!inPositive) {
          inPositive = true;
          peakLag = lag;
          peakVal = v;
        } else if (v > peakVal) {
          peakLag = lag;
          peakVal = v;
        }
      } else if (inPositive) {
        inPositive = false;
        if (peakLag > minLag && peakLag < maxLag) {
          keyMaxima.push({ lag: peakLag, val: peakVal });
          if (peakVal > maxVal) maxVal = peakVal;
        }
      }
    }
    if (inPositive && peakLag > minLag && peakLag < maxLag) {
      keyMaxima.push({ lag: peakLag, val: peakVal });
      if (peakVal > maxVal) maxVal = peakVal;
    }

    if (maxVal < 0.65 || keyMaxima.length === 0) return null;

    // První silné maximum nad 0.90 * maxVal
    const cutoff = maxVal * 0.90;
    let chosen = null;
    for (let i = 0; i < keyMaxima.length; i++) {
      if (keyMaxima[i].val >= cutoff) {
        chosen = keyMaxima[i];
        break;
      }
    }
    if (!chosen) return null;

    let bestLag = chosen.lag;
    let bestVal = chosen.val;

    // ── Ochrana proti oktávovému skoku (E2 → E3 na slabých mikrofonech) ──
    const doubleLag = bestLag * 2;
    if (doubleLag < maxLag - 2) {
      // Najdi lokální peak v okolí 2*bestLag
      let subLag = -1;
      let subVal = -Infinity;
      const lo = Math.max(minLag + 1, doubleLag - 6);
      const hi = Math.min(maxLag - 1, doubleLag + 6);
      for (let l = lo; l <= hi; l++) {
        if (nsdf[l] > subVal) {
          subVal = nsdf[l];
          subLag = l;
        }
      }

      if (subLag > 0 && subVal >= bestVal * 0.94 && subVal >= 0.78) {
        const candFreq = sampleRate / bestLag;
        // Pokud je spektrum k dispozici, ověř liché harmonické (1.5*f a 0.5*f)
        if (linearMag && fftSize > 0 && candFreq > 140 && candFreq < 360) {
          const eHalf = sampleMagAtFreq(linearMag, sampleRate, fftSize, candFreq * 0.5, 0.03);
          const eOne = sampleMagAtFreq(linearMag, sampleRate, fftSize, candFreq, 0.03);
          const eOdd3 = sampleMagAtFreq(linearMag, sampleRate, fftSize, candFreq * 1.5, 0.03);
          // Skutečná nižší oktáva má buď patrný fundamentál f/2, nebo 3. harmonickou (1.5*f)
          if (eHalf > eOne * 0.12 || eOdd3 > eOne * 0.22) {
            bestLag = subLag;
            bestVal = subVal;
          }
        } else if (subVal > bestVal * 1.015) {
          // Bez spektra přepni na dvojnásobný lag jen když je zřetelně čistší
          bestLag = subLag;
          bestVal = subVal;
        }
      }
    }

    // Parabolická interpolace
    const y1 = nsdf[bestLag - 1];
    const y2 = nsdf[bestLag];
    const y3 = nsdf[bestLag + 1];
    const denom = y1 - 2 * y2 + y3;
    const shift = Math.abs(denom) > 1e-9 ? 0.5 * (y1 - y3) / denom : 0;
    const period = bestLag + clamp(shift, -0.7, 0.7);
    const freq = sampleRate / period;

    if (!isFinite(freq) || freq < minFreq || freq > maxFreq) return null;

    const midiFloat = freqToMidiFloat(freq);
    const midi = Math.round(midiFloat);
    const cents = (midiFloat - midi) * 100;

    return {
      freq,
      midi,
      cents,
      clarity: bestVal,
      rms,
      note: noteLabel(midi, true)
    };
  }

  // ── 2. Polyphonic Chromagram & Chord Recognition ───────────────────

  /**
   * Vzorkuje lokální peak ve spektru kolem dané frekvence s parabolickou interpolací.
   */
  function sampleMagAtFreq(mag, sampleRate, fftSize, freq, relTol = 0.022) {
    const df = sampleRate / fftSize;
    const exactBin = freq / df;
    const maxBin = mag.length - 2;
    if (exactBin < 1 || exactBin >= maxBin) return 0;

    const halfWidthBins = (freq * relTol) / df;

    // Pro nízké frekvence, kde jsou sousední půltóny blíž než 1,3 binu,
    // interpoluj přímo na přesné frekvenci, aby se neprolínaly sousední půltóny.
    if (halfWidthBins < 0.75) {
      const k0 = Math.floor(exactBin);
      const frac = exactBin - k0;
      return mag[k0] * (1 - frac) + mag[k0 + 1] * frac;
    }

    const lo = Math.max(1, Math.floor(exactBin - halfWidthBins));
    const hi = Math.min(maxBin, Math.ceil(exactBin + halfWidthBins));
    let bestK = lo;
    let bestV = mag[lo];
    for (let k = lo + 1; k <= hi; k++) {
      if (mag[k] > bestV) {
        bestV = mag[k];
        bestK = k;
      }
    }

    // Parabolická interpolace kolem bestK
    const y1 = mag[bestK - 1];
    const y2 = mag[bestK];
    const y3 = mag[bestK + 1];
    const denom = y1 - 2 * y2 + y3;
    if (denom < -1e-12 && bestV > y1 && bestV > y3) {
      const shift = clamp(0.5 * (y1 - y3) / denom, -0.5, 0.5);
      return Math.max(bestV, y2 - 0.25 * (y1 - y3) * shift);
    }
    return bestV;
  }

  /**
   * Z lineárního FFT spektra (ideálně fftSize = 8192) extrahuje:
   *  - 48tónový profil kytary (E2..E6)
   *  - 12složkový normalizovaný chromagram (s potlačením parazitních alikvótů)
   *  - basový tón (nejnižší silný tón)
   *  - aktivní tóny
   */
  function extractPolyphonicFeatures(linearMag, sampleRate, fftSize) {
    const df = sampleRate / fftSize;
    const minBin = Math.max(1, Math.floor(72 / df));
    const maxBin = Math.min(linearMag.length - 2, Math.ceil(2600 / df));

    // Odhad spektrálního šumového dna (30. percentil v kytarovém pásmu)
    const sampleCount = maxBin - minBin + 1;
    const sorted = new Float32Array(sampleCount);
    let bandEnergySum = 0;
    for (let i = 0; i < sampleCount; i++) {
      const v = linearMag[minBin + i];
      sorted[i] = v;
      bandEnergySum += v * v;
    }
    sorted.sort();
    const specFloor = sorted[Math.floor(sampleCount * 0.30)] * 1.4;

    // Vyčištěné spektrum (odečtení šumového dna)
    const cleanMag = new Float32Array(maxBin + 3);
    for (let k = 0; k <= maxBin + 2 && k < linearMag.length; k++) {
      const v = linearMag[k] - specFloor;
      cleanMag[k] = v > 0 ? v : 0;
    }

    // 1. Surové energie na jednotlivých MIDI tónech E2 (40) .. E6 (88)
    const MIDI_MIN = 40;
    const MIDI_MAX = 88;
    const rawMidi = new Float32Array(MIDI_MAX + 1);
    for (let m = MIDI_MIN; m <= MIDI_MAX; m++) {
      const f = midiToFreq(m);
      rawMidi[m] = sampleMagAtFreq(cleanMag, sampleRate, fftSize, f, 0.022);
    }

    // 2. Výpočet harmonické salience každého kytarového tónu (E2..E5 = MIDI 40..76)
    //    Skutečný tón má podporu v základním tónu + harmonických;
    //    parazitní 3. harmonická (kvinta +19 půltónů) bez vlastního fundamentálu má nižší skóre.
    const NOTE_MAX = 76;
    const noteSalience = new Float32Array(NOTE_MAX + 1);
    const residual = new Float32Array(rawMidi);

    // Iterativně od nejnižších strun odhadneme fundamentály a odečteme jejich
    // typické alikvóty (2., 3., 4., 5. harmonickou), aby 3. harmonická jedné struny
    // nerozsvítila neexistující tón v chromagramu!
    for (let m = MIDI_MIN; m <= NOTE_MAX; m++) {
      const f1 = residual[m];
      const f2 = (m + 12 <= MIDI_MAX) ? residual[m + 12] : 0;
      const f3 = (m + 19 <= MIDI_MAX) ? residual[m + 19] : 0;
      const f4 = (m + 24 <= MIDI_MAX) ? residual[m + 24] : 0;

      // U hlubokých strun (E2–A2, MIDI 40–45) může levný mikrofon tlumit 1. harmonickou,
      // proto akceptujeme i silný pár (2. + 3. harmonická), jinak vyžadujeme fundamentál f1.
      const isLowBass = m <= 45;
      let sal = 0;
      if (f1 > 0) {
        const harmSupport = 1.0 * f1 + 0.55 * f2 + 0.30 * f3 + 0.15 * f4;
        // Geometrický tlumič: pokud nemá žádný alikvót ani silný f1, potlač šum
        sal = harmSupport * (f1 / (f1 + 0.00015));
      } else if (isLowBass && f2 > 0 && f3 > 0) {
        sal = 0.55 * Math.min(f2, f3);
      }

      if (sal <= 0) continue;

      // Váhování kytarového rozsahu (E2..E4 nejsilnější jádro akordů)
      const regWeight = (m <= 64) ? 1.0 : Math.max(0.55, 1.0 - (m - 64) * 0.035);
      noteSalience[m] = sal * regWeight;

      // Konzervativní odečtení alikvótů ze zbytku spektra (neodečítáme vše,
      // aby reálné zdvojení oktávy/kvinty na jiné struně stále přežilo!)
      const baseEst = Math.max(f1, isLowBass ? Math.min(f2, f3) * 0.8 : 0);
      if (baseEst > 0) {
        if (m + 12 <= MIDI_MAX) residual[m + 12] = Math.max(0, residual[m + 12] - baseEst * 0.42);
        if (m + 19 <= MIDI_MAX) residual[m + 19] = Math.max(0, residual[m + 19] - baseEst * 0.34);
        if (m + 24 <= MIDI_MAX) residual[m + 24] = Math.max(0, residual[m + 24] - baseEst * 0.22);
        if (m + 28 <= MIDI_MAX) residual[m + 28] = Math.max(0, residual[m + 28] - baseEst * 0.16);
      }
    }

    // 3. Složení do 12složkového chromagramu (PCP)
    //    V nízkých basech (E2..D#3) jsou sousední půltóny blíž než 1,5 FFT binu,
    //    takže Hann okno vytváří boční „sukni“ u sousedního půltónu. Proto v basovém
    //    pásmu potlačíme body, které nejsou lokálním maximem (aby A2 neleakovalo do G#2).
    const chromaRaw = new Float32Array(12);
    for (let m = MIDI_MIN; m <= NOTE_MAX; m++) {
      let s = noteSalience[m];
      if (s <= 0) continue;
      if (m <= 52) {
        const prevS = m > MIDI_MIN ? noteSalience[m - 1] : 0;
        const nextS = m < NOTE_MAX ? noteSalience[m + 1] : 0;
        if (s < prevS || s < nextS) {
          s *= 0.12;
        }
      }
      chromaRaw[m % 12] += s;
    }

    // Normalizace chromagramu (L2 + max)
    let l2 = 0;
    let l1 = 0;
    let maxChroma = 0;
    for (let pc = 0; pc < 12; pc++) {
      const v = chromaRaw[pc];
      l2 += v * v;
      l1 += v;
      if (v > maxChroma) maxChroma = v;
    }
    l2 = Math.sqrt(l2);

    const chroma = new Float32Array(12);
    const chromaDisplay = new Float32Array(12); // 0..1 pro UI vizualizaci
    if (l2 > 1e-9 && maxChroma > 1e-9) {
      for (let pc = 0; pc < 12; pc++) {
        chroma[pc] = chromaRaw[pc] / l2;
        chromaDisplay[pc] = chromaRaw[pc] / maxChroma;
      }
    }

    // 4. Určení basového tónu (E2..F#3, MIDI 40..54) — pouze lokální maxima!
    let maxBassSal = 0;
    let strongestBassMidi = -1;
    for (let m = 40; m <= 54; m++) {
      const s = noteSalience[m];
      const isLocalPeak = s >= (noteSalience[m - 1] || 0) && s >= (noteSalience[m + 1] || 0);
      if (isLocalPeak && s > maxBassSal) {
        maxBassSal = s;
        strongestBassMidi = m;
      }
    }

    // Nejnižší zřetelný basový lokální vrchol
    let lowestBassMidi = strongestBassMidi;
    if (maxBassSal > 0) {
      for (let m = 40; m <= 54; m++) {
        const s = noteSalience[m];
        const isLocalPeak = s >= (noteSalience[m - 1] || 0) && s >= (noteSalience[m + 1] || 0);
        if (isLocalPeak && s >= maxBassSal * 0.42) {
          lowestBassMidi = m;
          break;
        }
      }
    }

    // Aktivní pitch classy nad prahem (pro UI a kontrolu počtu znějících tónů)
    const activePitchClasses = [];
    if (maxChroma > 1e-9) {
      for (let pc = 0; pc < 12; pc++) {
        if (chromaDisplay[pc] >= 0.28) {
          activePitchClasses.push({
            pc,
            name: pcName(pc, true),
            intlName: pcName(pc, false),
            strength: chromaDisplay[pc]
          });
        }
      }
      activePitchClasses.sort((a, b) => b.strength - a.strength);
    }

    return {
      chroma,
      chromaRaw,
      chromaDisplay,
      noteSalience,
      l1,
      l2,
      maxChroma,
      bandEnergy: Math.sqrt(bandEnergySum / sampleCount),
      bassMidi: lowestBassMidi,
      bassPc: lowestBassMidi >= 0 ? (lowestBassMidi % 12) : -1,
      strongestBassPc: strongestBassMidi >= 0 ? (strongestBassMidi % 12) : -1,
      activePitchClasses
    };
  }

  /**
   * Ohodnotí konkrétní akord proti extrahovaným polyfonním rysům.
   */
  function scoreChordCandidate(chord, features) {
    const { chroma, chromaRaw, chromaDisplay, l1, bassPc, strongestBassPc } = features;
    if (l1 <= 1e-9) return 0;

    // 1. Kosinová podobnost chromagramu
    let cosSim = 0;
    for (let pc = 0; pc < 12; pc++) {
      cosSim += chroma[pc] * chord.template[pc];
    }

    // 2. Podíl energie v tónech akordu vs. mimo akord
    let inEnergy = 0;
    for (let pc = 0; pc < 12; pc++) {
      if (chord.pcSet.has(pc)) inEnergy += chromaRaw[pc];
    }
    const inRatio = inEnergy / l1;
    const outRatio = 1 - inRatio;

    // 3. Vážené pokrytí tónů akordu (každý tón akordu by měl být slyšet)
    let coveredWeight = 0;
    chord.pitchClasses.forEach(pc => {
      // Měkké pokrytí: 0..1 podle relativní síly tónu
      const rel = clamp(chromaDisplay[pc] / 0.30, 0, 1);
      coveredWeight += rel * chord.pcWeights[pc];
    });
    const coverage = coveredWeight / (chord.weightSum || 1);

    // 4. Rozlišení dur vs. moll podle tercie (klíčové pro E/Em, A/Am, D/Dm, F/Fm!)
    let thirdAdj = 0;
    if (chord.expectedThirdPc >= 0 && chord.oppositeThirdPc >= 0) {
      const exp3 = chromaDisplay[chord.expectedThirdPc];
      const opp3 = chromaDisplay[chord.oppositeThirdPc];
      if (exp3 > 0.20 && exp3 > opp3 * 1.25) {
        thirdAdj += 0.06;
      } else if (opp3 > 0.35 && opp3 > exp3 * 1.2) {
        thirdAdj -= 0.16;
      }
    }

    // 5. Basový tón (odliší C vs Am, G vs Em, D vs Bm a zabrání slash akordům přebíjet základní hmaty)
    let bassAdj = 0;
    if (bassPc >= 0) {
      if (chord.isSlash) {
        // Slash akord (C/G, G/B, D/F#, Em/B) vyhrává jen když v basu skutečně zní lomený bas
        if (bassPc === chord.bassPc) {
          bassAdj += 0.09;
        } else if (strongestBassPc === chord.bassPc) {
          bassAdj += 0.03;
        } else {
          bassAdj -= 0.06;
        }
      } else if (bassPc === chord.bassPc || bassPc === chord.rootPc) {
        bassAdj += 0.10;
      } else if (strongestBassPc === chord.rootPc || strongestBassPc === chord.bassPc) {
        bassAdj += 0.05;
      } else if (!chord.pcSet.has(bassPc)) {
        bassAdj -= 0.10;
      } else {
        // Basový tón je v akordu, ale není to jeho základ (např. E v Am/C)
        bassAdj -= 0.02;
      }
    } else if (chord.isSlash) {
      bassAdj -= 0.05;
    }

    // 6. Parsimonie pro rozšířené akordy (Em7, Am7, Cadd9, D6/9, A7sus4, G6, F6)
    //    Rozšířený 4+ tónový akord má vyhrát nad základním trojzvukem jen když
    //    je jeho charakteristický tón (7./9./sus4/6) opravdu silně přítomný.
    let complexityAdj = 0;
    if (chord.isSixth && bassPc !== chord.rootPc) {
      // G6 sdílí tóny s Em7, F6 s Dm7 — upřednostni běžnější Em7/Dm7, pokud není zřetelný bas
      complexityAdj -= 0.03;
    }
    if (chord.isExtended && chord.pitchClasses.length >= 4) {
      let minExtStrength = 1.0;
      chord.pitchClasses.forEach(pc => {
        if (pc !== chord.rootPc && pc !== chord.expectedThirdPc && pc !== chord.fifthPc) {
          if (chromaDisplay[pc] < minExtStrength) minExtStrength = chromaDisplay[pc];
        }
      });
      if (minExtStrength < 0.26) {
        complexityAdj -= 0.08;
      } else {
        complexityAdj += 0.02;
      }
    } else if (chord.isPower) {
      // Power akord má jen 2 tóny (root + 5th); pokud zní výrazná tercie, je to spíš plný akord
      const maj3 = chromaDisplay[(chord.rootPc + 4) % 12];
      const min3 = chromaDisplay[(chord.rootPc + 3) % 12];
      if (Math.max(maj3, min3) > 0.32) {
        complexityAdj -= 0.14;
      } else if (inRatio > 0.80) {
        complexityAdj += 0.05;
      }
    }

    const rawScore =
      cosSim * 0.44 +
      inRatio * 0.24 +
      coverage * 0.32 -
      outRatio * 0.12 +
      thirdAdj +
      bassAdj +
      complexityAdj;

    return clamp(rawScore, 0, 1);
  }

  /**
   * Rozpozná nejpravděpodobnější akord ze spektra.
   * @param {Float32Array} linearMag
   * @param {number} sampleRate
   * @param {number} fftSize
   * @param {object} opts { allowedChords?: string[] }
   */
  function detectChordFromSpectrum(linearMag, sampleRate, fftSize, opts = {}) {
    const catalog = buildChordCatalog();
    const features = extractPolyphonicFeatures(linearMag, sampleRate, fftSize);

    if (features.l1 <= 1e-7 || features.activePitchClasses.length === 0) {
      return {
        chord: null,
        confidence: 0,
        margin: 0,
        candidates: [],
        features
      };
    }

    let pool = catalog;
    if (Array.isArray(opts.allowedChords) && opts.allowedChords.length > 0) {
      const allowedSet = new Set(opts.allowedChords.map(canonicalChordName));
      const filtered = catalog.filter(c => allowedSet.has(c.name));
      if (filtered.length > 0) pool = filtered;
    }

    const scored = [];
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const score = scoreChordCandidate(c, features);
      scored.push({ name: c.name, score, chordObj: c });
    }
    scored.sort((a, b) => b.score - a.score);

    const best = scored[0] || null;
    const second = scored[1] || { score: 0 };
    const margin = best ? (best.score - second.score) : 0;

    // Pokud zní jen jeden izolovaný tón (např. prázdná struna), nedej vysokou jistotu akordu
    const isSingleTone = features.activePitchClasses.length < 2;
    const confidence = best ? clamp(best.score * (isSingleTone ? 0.65 : 1.0), 0, 1) : 0;

    return {
      chord: (best && confidence >= 0.46) ? best.name : null,
      bestCandidate: best ? best.name : null,
      confidence,
      margin,
      isSingleTone,
      candidates: scored.slice(0, 5).map(s => ({ name: s.name, score: s.score })),
      features
    };
  }

  /**
   * Cílená verifikace očekávaného akordu pro ladičku i herní pás (SongPlayer).
   * Kontroluje, zda hráč zahrál cílový akord, nebo jiný akord.
   * Podporuje transpozici při použití kapodastru (`opts.capo`),
   * herní toleranci (`opts.mode === 'gameplay'`) a seznam akordů skladby (`opts.allowedChords`).
   */
  function verifyExpectedChord(expectedName, detection, opts = {}) {
    const canonExpected = canonicalChordName(expectedName);
    const capo = Math.max(0, parseInt(opts && opts.capo, 10) || 0);
    const isGameplay = !!(opts && opts.mode === 'gameplay');
    const expectedObj = capo > 0
      ? getTransposedChordInfo(canonExpected, capo)
      : getChordInfo(canonExpected);
    if (!expectedObj || !detection || !detection.features) {
      return { matched: false, score: 0, playedChord: null, reason: 'no_signal' };
    }

    const features = detection.features;
    const expectedScore = scoreChordCandidate(expectedObj, features);
    const top = detection.candidates && detection.candidates[0] ? detection.candidates[0] : null;
    const topName = top ? top.name : null;
    const topScore = top ? top.score : 0;
    const gap = topScore - expectedScore;

    // Kontrola jasného rozporu dur ↔ moll (např. E místo Em, A místo Am, Dm místo D)
    let oppositeThirdConflict = false;
    if (expectedObj.expectedThirdPc >= 0 && expectedObj.oppositeThirdPc >= 0 && features.chromaDisplay) {
      const exp3 = features.chromaDisplay[expectedObj.expectedThirdPc] || 0;
      const opp3 = features.chromaDisplay[expectedObj.oppositeThirdPc] || 0;
      const oppMin = isGameplay ? 0.24 : 0.48;
      const oppRatio = isGameplay ? 2.1 : 1.45;
      if (opp3 > oppMin && opp3 > exp3 * oppRatio) {
        oppositeThirdConflict = true;
      }
    }

    // Přímá shoda #1
    const exactMinScore = isGameplay ? 0.40 : 0.52;
    if ((capo === 0 && topName === canonExpected && expectedScore >= exactMinScore) ||
        (capo > 0 && expectedScore >= exactMinScore && expectedScore >= topScore - (isGameplay ? 0.05 : 0.02))) {
      return {
        matched: true,
        score: expectedScore,
        playedChord: expectedName,
        reason: 'exact_match'
      };
    }

    // Blízká shoda (např. Em vs Em7/G6 nebo C vs Cadd9/C/G, případně mírně nedomačkaná struna)
    const closeMinScore = isGameplay ? 0.42 : 0.56;
    const closeMaxGap = isGameplay ? 0.15 : 0.085;
    if (expectedScore >= closeMinScore && gap <= closeMaxGap && !oppositeThirdConflict) {
      return {
        matched: true,
        score: expectedScore,
        playedChord: expectedName,
        reason: 'close_match'
      };
    }

    // Herní mód: přirozená tolerance pro reálnou akustickou kytaru, notebookový mikrofon a začátečníky
    if (isGameplay && !oppositeThirdConflict && features.chromaDisplay && features.l1 > 1e-7) {
      // 1) Porovnání proti akordům, které se skutečně hrají v dané skladbě
      //    (zabrání tomu, aby okrajové akordy jako D6/9, G6, Em7 přebily cílový akord)
      if (Array.isArray(opts.allowedChords) && opts.allowedChords.length > 0 && expectedScore >= 0.35) {
        let bestOtherSongScore = 0;
        for (let i = 0; i < opts.allowedChords.length; i++) {
          const otherCanon = canonicalChordName(opts.allowedChords[i]);
          if (!otherCanon || otherCanon === canonExpected) continue;
          const otherObj = capo > 0
            ? getTransposedChordInfo(otherCanon, capo)
            : getChordInfo(otherCanon);
          if (!otherObj) continue;
          const s = scoreChordCandidate(otherObj, features);
          if (s > bestOtherSongScore) bestOtherSongScore = s;
        }
        if (expectedScore >= bestOtherSongScore - 0.055 && gap <= 0.22) {
          return {
            matched: true,
            score: expectedScore,
            playedChord: expectedName,
            reason: 'song_pool_match'
          };
        }
      }

      // 2) Částečná / lehce nedokonalá shoda (např. 1 tlumená nebo drnčící struna)
      let presentTones = 0;
      let inEnergy = 0;
      for (let i = 0; i < expectedObj.pitchClasses.length; i++) {
        const pc = expectedObj.pitchClasses[i];
        if ((features.chromaDisplay[pc] || 0) >= 0.16) presentTones++;
        if (features.chromaRaw) inEnergy += features.chromaRaw[pc] || 0;
      }
      const inRatio = inEnergy / features.l1;
      const rootStrength = features.chromaDisplay[expectedObj.rootPc] || 0;
      const minTonesNeeded = Math.min(2, expectedObj.pitchClasses.length);

      if (
        expectedScore >= 0.35 &&
        presentTones >= minTonesNeeded &&
        (rootStrength >= 0.20 || inRatio >= 0.50) &&
        gap <= 0.21
      ) {
        return {
          matched: true,
          score: expectedScore,
          playedChord: expectedName,
          reason: 'tolerant_match'
        };
      }
    }

    return {
      matched: false,
      score: expectedScore,
      playedChord: (topScore >= (isGameplay ? 0.44 : 0.50) && topName) ? topName : null,
      reason: topName ? 'wrong_chord' : 'unclear'
    };
  }

  // ── 3. Strum Direction Classification (↓ Down vs ↑ Up) ─────────────

  /**
   * Extrahuje pásmové energie a spektrální centroid z jednoho rychlého FFT snímku.
   */
  function extractFastFrameMetrics(linearMag, sampleRate, fftSize) {
    const df = sampleRate / fftSize;
    const maxBin = Math.min(linearMag.length - 1, Math.ceil(3600 / df));
    let lowE = 0;   // 75 – 340 Hz (tlusté struny E2, A2, D3)
    let midE = 0;   // 340 – 750 Hz (středy G3, B3, E4)
    let highE = 0;  // 750 – 2800 Hz (tenké struny + jasné alikvóty úderu)
    let weightedFreqSum = 0;
    let magSum = 0;

    for (let k = 1; k <= maxBin; k++) {
      const f = k * df;
      if (f < 75) continue;
      const m = linearMag[k];
      const e = m * m;
      if (f <= 340) lowE += e;
      else if (f <= 750) midE += e;
      else if (f <= 2800) highE += e;

      if (f <= 3200) {
        weightedFreqSum += f * m;
        magSum += m;
      }
    }

    const centroid = magSum > 1e-9 ? (weightedFreqSum / magSum) : 0;
    return {
      lowE: Math.sqrt(lowE),
      midE: Math.sqrt(midE),
      highE: Math.sqrt(highE),
      totalE: Math.sqrt(lowE + midE + highE),
      centroid
    };
  }

  /**
   * Klasifikuje směr úderu z posloupnosti rychlých snímků zachycených během
   * prvních ~0–85 ms od detekce onsetu.
   *
   * Každý frame má { tMs, lowE, midE, highE, totalE, centroid }.
   * Vrací { direction: 'down' | 'up' | 'unknown', confidence: 0..1, debug }.
   */
  function classifyStrumDirection(frames) {
    if (!frames || frames.length < 3) {
      return { direction: 'unknown', confidence: 0, score: 0 };
    }

    // 1. Těžiště kladného nárůstu (rise time) pro basy vs. výšky
    let lowRiseNum = 0, lowRiseDen = 0;
    let highRiseNum = 0, highRiseDen = 0;

    for (let i = 1; i < frames.length; i++) {
      const prev = frames[i - 1];
      const cur = frames[i];
      const tMid = 0.5 * (prev.tMs + cur.tMs);

      const dLow = cur.lowE - prev.lowE;
      if (dLow > 0) {
        lowRiseNum += tMid * dLow;
        lowRiseDen += dLow;
      }

      const dHigh = cur.highE - prev.highE;
      if (dHigh > 0) {
        highRiseNum += tMid * dHigh;
        highRiseDen += dHigh;
      }
    }

    const tLow = lowRiseDen > 1e-9 ? (lowRiseNum / lowRiseDen) : 0;
    const tHigh = highRiseDen > 1e-9 ? (highRiseNum / highRiseDen) : 0;
    // Kladné lagMs = výšky nastoupily PO basech → ÚDER DOLŮ (↓)
    // Záporné lagMs = výšky nastoupily PŘED basy → ÚDER NAHORU (↑)
    const lagMs = tHigh - tLow;

    // 2. Porovnání časné fáze (0..26 ms) vs. pozdní fáze (34..85 ms)
    const eps = 1e-7;
    let earlyLow = 0, earlyHigh = 0, earlyCent = 0, earlyN = 0;
    let lateLow = 0, lateHigh = 0, lateCent = 0, lateN = 0;

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      if (f.tMs >= 0 && f.tMs <= 28) {
        earlyLow += f.lowE;
        earlyHigh += f.highE;
        earlyCent += f.centroid;
        earlyN++;
      } else if (f.tMs >= 34 && f.tMs <= 90) {
        lateLow += f.lowE;
        lateHigh += f.highE;
        lateCent += f.centroid;
        lateN++;
      }
    }

    let centroidShift = 0;
    let ratioDelta = 0;
    if (earlyN > 0 && lateN > 0) {
      const cEarly = earlyCent / earlyN;
      const cLate = lateCent / lateN;
      centroidShift = (cLate - cEarly) / Math.max(180, cEarly);

      const rEarly = Math.log(((earlyHigh / earlyN) + eps) / ((earlyLow / earlyN) + eps));
      const rLate = Math.log(((lateHigh / lateN) + eps) / ((lateLow / lateN) + eps));
      ratioDelta = rLate - rEarly;
    }

    // 3. Kombinované znaménkové skóre (> 0 = down ↓, < 0 = up ↑)
    const lagTerm = clamp(lagMs / 24, -1.5, 1.5);
    const centTerm = clamp(centroidShift * 2.4, -1.5, 1.5);
    const ratioTerm = clamp(ratioDelta * 0.85, -1.5, 1.5);

    const dirScore = lagTerm * 0.45 + centTerm * 0.30 + ratioTerm * 0.25;
    const absScore = Math.abs(dirScore);

    if (absScore < 0.16) {
      return {
        direction: 'unknown',
        confidence: clamp(absScore / 0.5, 0, 0.35),
        score: dirScore,
        debug: { lagMs, centroidShift, ratioDelta }
      };
    }

    return {
      direction: dirScore > 0 ? 'down' : 'up',
      confidence: clamp((absScore - 0.10) / 0.75, 0.25, 1.0),
      score: dirScore,
      debug: { lagMs, centroidShift, ratioDelta }
    };
  }

  // ── 4. Live Microphone Manager & Event Bus ─────────────────────────
  let _audioCtx = null;
  let _stream = null;
  let _source = null;
  let _hiAnalyser = null;   // fftSize = 8192 (přesné spektrum pro akordy)
  let _fastAnalyser = null; // fftSize = 1024 (rychlý onset + směr úderu)

  let _timeBufHi = null;
  let _dbBufHi = null;
  let _magBufHi = null;
  let _timeBufFast = null;
  let _dbBufFast = null;
  let _magBufFast = null;
  let _prevMagFast = null;

  let _running = false;
  let _starting = false;
  let _owner = null; // 'tuner' | 'song_player' | 'practice'
  let _tickTimer = null;

  // Onset & Strum state
  const CALIBRATION_STORAGE_KEY = 'melodrio_mic_calibration_v1';

  function rmsToDb(rms) {
    return 20 * Math.log10(Math.max(Number(rms) || 0, 1e-5));
  }

  function loadCalibrationProfile() {
    try {
      const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const noiseFloorRms = clamp(Number(parsed.noiseFloorRms) || 0.005, 0.001, 0.045);
      const strumPeakRms = clamp(Number(parsed.strumPeakRms) || 0.08, 0.01, 0.6);
      const sensitivity = clamp(Number(parsed.sensitivity) || 1.0, 0.5, 2.0);
      const snrDb = Number.isFinite(Number(parsed.snrDb))
        ? Number(parsed.snrDb)
        : +((rmsToDb(strumPeakRms) - rmsToDb(noiseFloorRms))).toFixed(1);
      const quality = parsed.quality || (snrDb >= 18 && noiseFloorRms <= 0.015 ? 'excellent' : snrDb >= 11 ? 'good' : 'noisy');
      return {
        noiseFloorRms,
        strumPeakRms,
        snrDb,
        sensitivity,
        quality,
        calibratedAt: Number(parsed.calibratedAt) || Date.now()
      };
    } catch (e) {
      return null;
    }
  }

  let _calibrationProfile = loadCalibrationProfile();
  let _noiseFloorRms = _calibrationProfile ? _calibrationProfile.noiseFloorRms : 0.005;
  let _fluxBaseline = 0.05;
  let _prevFastRms = 0;
  let _lastOnsetAt = 0;
  let _lastMetronomeClickAt = 0;
  let _latencyCompMs = 50;
  let _sensitivity = _calibrationProfile ? _calibrationProfile.sensitivity : 1.0; // 0.5 (nižší citlivost) .. 2.0 (vyšší citlivost)
  let _refractoryMs = 115;

  // Aktivní zachytávání úderu (0..95 ms po onsetu)
  let _activeStrum = null;
  let _preOnsetFrame = null;

  // Poslední výsledky (pro snadné čtení z UI smyčky)
  let _lastFrameTime = 0;
  let _lastChordCheckAt = 0;
  let _latestRms = 0;
  let _latestPitch = null;
  let _latestChord = null;
  let _latestStrum = null;

  const _listeners = {
    frame: new Set(),
    onset: new Set(),
    strum: new Set(),
    state: new Set(),
    calibration: new Set()
  };

  function emit(event, payload) {
    const set = _listeners[event];
    if (!set) return;
    set.forEach(fn => {
      try { fn(payload); } catch (e) { console.warn('[AudioEngine] Listener error:', e); }
    });
  }

  function on(event, handler) {
    if (_listeners[event]) _listeners[event].add(handler);
    return () => off(event, handler);
  }

  function off(event, handler) {
    if (_listeners[event]) _listeners[event].delete(handler);
  }

  function dbToLinearSpectrum(dbBuf, outMag) {
    for (let i = 0; i < dbBuf.length; i++) {
      const db = dbBuf[i];
      outMag[i] = (db > -100 && isFinite(db)) ? Math.pow(10, db / 20) : 0;
    }
  }

  function computeRms(buf) {
    let mean = 0;
    const n = buf.length;
    for (let i = 0; i < n; i++) mean += buf[i];
    mean /= n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = buf[i] - mean;
      sum += d * d;
    }
    return Math.sqrt(sum / n);
  }

  function resetLiveState() {
    _noiseFloorRms = _calibrationProfile ? _calibrationProfile.noiseFloorRms : 0.005;
    _fluxBaseline = 0.05;
    _prevFastRms = 0;
    _lastOnsetAt = 0;
    _activeStrum = null;
    _preOnsetFrame = null;
    _latestRms = 0;
    _latestPitch = null;
    _latestChord = null;
    _latestStrum = null;
    if (_prevMagFast) _prevMagFast.fill(0);
  }

  /**
   * Hlavní 12ms DSP tick (nezávislý na 60Hz/144Hz monitoru, stabilní rozlišení pro onset & směr).
   */
  function processTick() {
    if (!_running || !_hiAnalyser || !_fastAnalyser || !_audioCtx) return;

    const now = performance.now();
    const sr = _audioCtx.sampleRate;

    // 1. Rychlá analýza (fftSize = 1024) pro RMS, Spectral Flux, Onset a Směr úderu
    _fastAnalyser.getFloatTimeDomainData(_timeBufFast);
    _fastAnalyser.getFloatFrequencyData(_dbBufFast);
    dbToLinearSpectrum(_dbBufFast, _magBufFast);

    const fastRms = computeRms(_timeBufFast);
    _latestRms = fastRms;

    // Half-wave rectified Spectral Flux v kytarovém pásmu (75–3200 Hz)
    const fastDf = sr / _fastAnalyser.fftSize;
    const fluxLo = Math.max(1, Math.floor(75 / fastDf));
    const fluxHi = Math.min(_magBufFast.length - 1, Math.ceil(3200 / fastDf));
    let flux = 0;
    for (let k = fluxLo; k <= fluxHi; k++) {
      const diff = _magBufFast[k] - _prevMagFast[k];
      if (diff > 0) flux += diff;
      _prevMagFast[k] = _magBufFast[k];
    }

    const fastMetrics = extractFastFrameMetrics(_magBufFast, sr, _fastAnalyser.fftSize);

    // Adaptivní šumové dno (učí se pomalu, když není ostrý úder)
    // Jemnější práh zachytí i měkčí údery nahoru při doznívajících strunách
    const rmsGate = Math.min(0.055, Math.max(0.0075 / _sensitivity, _noiseFloorRms * (1.95 / Math.sqrt(_sensitivity))));
    const fluxThresh = Math.max(0.055 / _sensitivity, _fluxBaseline * (2.05 / Math.sqrt(_sensitivity)));

    const isMetronomeBlank = (now - _lastMetronomeClickAt) < 48;
    const rmsRatio = _prevFastRms > 1e-5 ? (fastRms / _prevFastRms) : 0;

    const strongOnset =
      fastRms >= rmsGate &&
      (flux >= fluxThresh || (rmsRatio >= 1.38 && fastRms >= rmsGate * 1.15)) &&
      (!isMetronomeBlank || fastRms >= rmsGate * 2.4);

    if (strongOnset && (now - _lastOnsetAt) >= _refractoryMs) {
      // Pokud dobíhal předchozí úder, uzavři ho předčasně
      if (_activeStrum) {
        finalizeActiveStrum(now, sr);
      }

      _lastOnsetAt = now;
      const frames = [];
      if (_preOnsetFrame) {
        frames.push({ ..._preOnsetFrame, tMs: -12 });
      }
      frames.push({ ...fastMetrics, tMs: 0 });

      _activeStrum = {
        onsetAt: now,
        compensatedAt: now - _latencyCompMs,
        peakRms: fastRms,
        frames
      };

      emit('onset', {
        timestamp: now,
        compensatedAt: now - _latencyCompMs,
        rms: fastRms,
        flux
      });
    } else {
      // Aktualizuj šumové dno a flux baseline v klidových chvílích
      if (fastRms < rmsGate * 1.1) {
        const floorMin = _calibrationProfile ? Math.max(0.0012, _calibrationProfile.noiseFloorRms * 0.72) : 0.0015;
        _noiseFloorRms = clamp(_noiseFloorRms + (fastRms - _noiseFloorRms) * 0.04, floorMin, 0.045);
      }
      if (flux < fluxThresh) {
        _fluxBaseline = clamp(_fluxBaseline + (flux - _fluxBaseline) * 0.08, 0.015, 0.5);
      }
    }

    // Sbírání snímků pro aktivní úder (0..92 ms po onsetu)
    if (_activeStrum) {
      const elapsed = now - _activeStrum.onsetAt;
      if (fastRms > _activeStrum.peakRms) _activeStrum.peakRms = fastRms;
      if (elapsed > 2) {
        _activeStrum.frames.push({ ...fastMetrics, tMs: elapsed });
      }
      if (elapsed >= 88) {
        finalizeActiveStrum(now, sr);
      }
    }

    _preOnsetFrame = fastMetrics;
    _prevFastRms = fastRms;

    // 2. Vysokorozlišovací analýza (tón + akord) každých ~48 ms
    if (now - _lastChordCheckAt >= 48) {
      _lastChordCheckAt = now;
      _hiAnalyser.getFloatTimeDomainData(_timeBufHi);
      _hiAnalyser.getFloatFrequencyData(_dbBufHi);
      dbToLinearSpectrum(_dbBufHi, _magBufHi);

      const hiRms = computeRms(_timeBufHi);
      const hasAudio = hiRms >= Math.max(0.008 / _sensitivity, _noiseFloorRms * 1.9);

      if (hasAudio) {
        _latestPitch = detectMonophonicPitch(_timeBufHi, sr, _magBufHi, _hiAnalyser.fftSize);
        _latestChord = detectChordFromSpectrum(_magBufHi, sr, _hiAnalyser.fftSize);
      } else {
        _latestPitch = null;
        _latestChord = {
          chord: null,
          confidence: 0,
          margin: 0,
          candidates: [],
          features: {
            chroma: new Float32Array(12),
            chromaDisplay: new Float32Array(12),
            activePitchClasses: [],
            bassPc: -1
          }
        };
      }

      emit('frame', {
        timestamp: now,
        rms: hiRms,
        fastRms,
        noiseFloor: _noiseFloorRms,
        pitch: _latestPitch,
        chord: _latestChord,
        lastStrum: _latestStrum
      });
    }

    _lastFrameTime = now;
  }

  /**
   * Uzavře zachycený úder (~88 ms po onsetu): spočítá směr (↓/↑), akord i případný samostatný tón.
   */
  function finalizeActiveStrum(now, sr) {
    const strum = _activeStrum;
    _activeStrum = null;
    if (!strum) return;

    // Získej čerstvé vysokorozlišovací spektrum právě v okamžiku čistého sustainu
    _hiAnalyser.getFloatTimeDomainData(_timeBufHi);
    _hiAnalyser.getFloatFrequencyData(_dbBufHi);
    dbToLinearSpectrum(_dbBufHi, _magBufHi);

    const directionResult = classifyStrumDirection(strum.frames);
    const chordResult = detectChordFromSpectrum(_magBufHi, sr, _hiAnalyser.fftSize);
    const pitchResult = detectMonophonicPitch(_timeBufHi, sr, _magBufHi, _hiAnalyser.fftSize);

    const payload = {
      onsetAt: strum.onsetAt,
      compensatedAt: strum.compensatedAt,
      evaluatedAt: now,
      peakRms: strum.peakRms,
      direction: directionResult.direction,
      directionConfidence: directionResult.confidence,
      directionScore: directionResult.score,
      chord: chordResult.chord,
      chordConfidence: chordResult.confidence,
      chordDetection: chordResult,
      pitch: pitchResult
    };

    _latestStrum = payload;
    emit('strum', payload);
  }

  async function start(owner = 'default') {
    if (_running) {
      _owner = owner;
      emit('state', { running: true, starting: false, owner: _owner });
      return true;
    }
    if (_starting) return false;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      emit('state', { running: false, starting: false, error: 'Tvůj prohlížeč nepodporuje přístup k mikrofonu.' });
      return false;
    }

    _starting = true;
    _owner = owner;
    emit('state', { running: false, starting: true, owner: _owner });

    try {
      _stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1
        }
      });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error('Web Audio API není dostupné.');
      _audioCtx = new AudioCtx();
      if (_audioCtx.state === 'suspended') await _audioCtx.resume();

      _source = _audioCtx.createMediaStreamSource(_stream);

      _hiAnalyser = _audioCtx.createAnalyser();
      _hiAnalyser.fftSize = 8192;
      _hiAnalyser.smoothingTimeConstant = 0.25;

      _fastAnalyser = _audioCtx.createAnalyser();
      _fastAnalyser.fftSize = 1024;
      _fastAnalyser.smoothingTimeConstant = 0.0;

      _source.connect(_hiAnalyser);
      _source.connect(_fastAnalyser);

      _timeBufHi = new Float32Array(_hiAnalyser.fftSize);
      _dbBufHi = new Float32Array(_hiAnalyser.frequencyBinCount);
      _magBufHi = new Float32Array(_hiAnalyser.frequencyBinCount);

      _timeBufFast = new Float32Array(_fastAnalyser.fftSize);
      _dbBufFast = new Float32Array(_fastAnalyser.frequencyBinCount);
      _magBufFast = new Float32Array(_fastAnalyser.frequencyBinCount);
      _prevMagFast = new Float32Array(_fastAnalyser.frequencyBinCount);

      buildChordCatalog(true);
      resetLiveState();

      _running = true;
      _starting = false;
      _lastFrameTime = performance.now();
      _lastChordCheckAt = 0;

      if (_tickTimer) clearInterval(_tickTimer);
      _tickTimer = setInterval(processTick, 12);

      emit('state', { running: true, starting: false, owner: _owner, sampleRate: _audioCtx.sampleRate });
      return true;
    } catch (err) {
      _starting = false;
      _running = false;
      const msg = err && err.name === 'NotAllowedError'
        ? 'Přístup k mikrofonu byl zamítnut. Povol ho v nastavení prohlížeče.'
        : 'Mikrofon se nepodařilo spustit. Zkontroluj, že není používán jinou aplikací.';
      cleanup();
      emit('state', { running: false, starting: false, error: msg });
      return false;
    }
  }

  function stop(requester = null) {
    // Pokud žádá jiný vlastník než aktuální, nezastavuj cizí aktivní mikrofon
    if (requester && _owner && requester !== _owner) return;
    if (!_running && !_starting && !_stream) return;

    _running = false;
    _starting = false;
    _owner = null;
    if (_tickTimer) {
      clearInterval(_tickTimer);
      _tickTimer = null;
    }
    cleanup();
    resetLiveState();
    emit('state', { running: false, starting: false, owner: null });
  }

  function cleanup() {
    if (_source) {
      try { _source.disconnect(); } catch (e) { /* ignore */ }
      _source = null;
    }
    if (_stream) {
      try { _stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ }
      _stream = null;
    }
    if (_audioCtx) {
      try { _audioCtx.close(); } catch (e) { /* ignore */ }
      _audioCtx = null;
    }
    _hiAnalyser = null;
    _fastAnalyser = null;
  }

  function notifyMetronomeClick() {
    _lastMetronomeClickAt = performance.now();
  }

  function setLatencyCompensation(ms) {
    _latencyCompMs = clamp(Number(ms) || 0, -150, 200);
  }

  function getLatencyCompensation() {
    return _latencyCompMs;
  }

  function setSensitivity(val) {
    _sensitivity = clamp(Number(val) || 1.0, 0.5, 2.0);
  }

  function getSensitivity() {
    return _sensitivity;
  }

  function setRefractoryMs(ms) {
    _refractoryMs = clamp(Number(ms) || 115, 70, 250);
  }

  /**
   * Vypočítá doporučený kalibrační profil z naměřených vzorků ticha a vrcholu zkušebního úderu.
   */
  function computeCalibrationProfile(ambientSamples, strumPeakRms) {
    const clean = (Array.isArray(ambientSamples) ? ambientSamples : [])
      .map(v => Number(v))
      .filter(v => Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);

    const p50 = clean.length ? clean[Math.floor(clean.length * 0.5)] : 0.004;
    const p85 = clean.length ? clean[Math.min(clean.length - 1, Math.floor(clean.length * 0.85))] : p50;
    const noiseFloorRms = +clamp(p85 || p50 || 0.004, 0.0012, 0.042).toFixed(5);
    const peakRms = +clamp(Number(strumPeakRms) || Math.max(noiseFloorRms * 5, 0.06), 0.012, 0.6).toFixed(5);
    const snrDb = +Math.max(0, rmsToDb(peakRms) - rmsToDb(noiseFloorRms)).toFixed(1);

    // Cílová brána úderu: bezpečně nad šumem místnosti, ale snadno dosažitelná běžným brnknutím
    const desiredGate = clamp(
      Math.max(noiseFloorRms * 2.45, Math.min(peakRms * 0.28, 0.042)),
      0.006,
      0.048
    );

    // Odvoď citlivost tak, aby rmsGate v processTick() odpovídal desiredGate
    const fromFixed = 0.010 / desiredGate;
    const fromFloor = Math.pow((noiseFloorRms * 2.3) / desiredGate, 2);
    let rawSens = Math.min(fromFixed, fromFloor);

    // Pro tiché místnosti se slabším mikrofonem citlivost jemně podpoř, v hlučné naopak přibrzdi
    if (peakRms < 0.055 && noiseFloorRms < 0.008) {
      rawSens = Math.max(rawSens, 1.25);
    } else if (noiseFloorRms > 0.016) {
      rawSens = Math.min(rawSens, 0.9);
    }

    const sensitivity = +clamp(rawSens, 0.55, 1.85).toFixed(2);
    const quality = (snrDb >= 18 && noiseFloorRms <= 0.015)
      ? 'excellent'
      : (snrDb >= 11 ? 'good' : 'noisy');

    return {
      noiseFloorRms,
      strumPeakRms: peakRms,
      snrDb,
      sensitivity,
      quality,
      calibratedAt: Date.now()
    };
  }

  function setCalibrationProfile(profile) {
    if (!profile || typeof profile !== 'object') return null;
    const next = {
      noiseFloorRms: +clamp(Number(profile.noiseFloorRms) || 0.005, 0.001, 0.045).toFixed(5),
      strumPeakRms: +clamp(Number(profile.strumPeakRms) || 0.08, 0.01, 0.6).toFixed(5),
      snrDb: Number.isFinite(Number(profile.snrDb))
        ? +Number(profile.snrDb).toFixed(1)
        : +Math.max(0, rmsToDb(Number(profile.strumPeakRms) || 0.08) - rmsToDb(Number(profile.noiseFloorRms) || 0.005)).toFixed(1),
      sensitivity: +clamp(Number(profile.sensitivity) || 1.0, 0.5, 2.0).toFixed(2),
      quality: profile.quality || 'good',
      calibratedAt: Number(profile.calibratedAt) || Date.now()
    };
    _calibrationProfile = next;
    _noiseFloorRms = next.noiseFloorRms;
    _sensitivity = next.sensitivity;
    try {
      localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(next));
    } catch (e) { /* ignore storage errors */ }
    emit('calibration', { ...next });
    return { ...next };
  }

  function getCalibrationProfile() {
    return _calibrationProfile ? { ..._calibrationProfile } : null;
  }

  function resetCalibrationProfile() {
    _calibrationProfile = null;
    _noiseFloorRms = 0.005;
    _sensitivity = 1.0;
    try {
      localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    } catch (e) { /* ignore storage errors */ }
    emit('calibration', null);
  }

  // ── Public API ─────────────────────────────────────────────────────
  return {
    // Lifecycle
    start,
    stop,
    isRunning: () => _running,
    isStarting: () => _starting,
    getOwner: () => _owner,
    getSampleRate: () => (_audioCtx ? _audioCtx.sampleRate : 48000),

    // Events
    on,
    off,

    // Controls & Calibration
    notifyMetronomeClick,
    setLatencyCompensation,
    getLatencyCompensation,
    setSensitivity,
    getSensitivity,
    setRefractoryMs,
    rmsToDb,
    computeCalibrationProfile,
    setCalibrationProfile,
    getCalibrationProfile,
    resetCalibrationProfile,

    // Latest live readings
    getLatest: () => ({
      running: _running,
      rms: _latestRms,
      noiseFloor: _noiseFloorRms,
      pitch: _latestPitch,
      chord: _latestChord,
      lastStrum: _latestStrum
    }),

    // Pure DSP functions (sdílené i pro automatizované testy)
    detectMonophonicPitch,
    extractPolyphonicFeatures,
    detectChordFromSpectrum,
    verifyExpectedChord,
    scoreChordCandidate,
    extractFastFrameMetrics,
    classifyStrumDirection,
    buildChordCatalog,
    getChordInfo,
    canonicalChordName,

    // Music utilities & constants
    midiToFreq,
    freqToMidiFloat,
    noteName,
    pcName,
    noteOctave,
    noteLabel,
    GUITAR_STRINGS,
    OPEN_STRINGS_MIDI,
    NOTE_NAMES_CZ,
    NOTE_NAMES_INTL
  };
})();

if (typeof window !== 'undefined') {
  window.AudioEngine = AudioEngine;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AudioEngine;
}
