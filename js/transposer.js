/**
 * Melodrio — Chord Transposer, Capo Calculator & Barré Simplifier (Etapa 4)
 * -------------------------------------------------------------------------
 * Čistý modul bez mutace originálních dat v SONGS_25:
 *  - Transpozice jednotlivých akordů, slash akordů (G/B, D/F#) i půltaktových zápisů ('G|D')
 *  - Přepis akordového průběhu podle sekcí (lyrics) bez poškození českých popisků
 *  - Detekce barré / náročných hmatů a automatický výběr optimální pozice kapodastru (0–7)
 *  - Volitelná náhrada samotného F → Fmaj7 (otevřený tvar bez barré), pokud žádný capo
 *    neodstraní všechny barré akordy
 */
const Transposer = (() => {
  'use strict';

  // Kytarově nejpřirozenější chromatická řada (shodná s AudioSynth & Practice.CHORD_LIBRARY)
  const CHROMATIC_NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

  const NOTE_TO_PC = {
    'C': 0, 'C#': 1, 'Db': 1,
    'D': 2, 'D#': 3, 'Eb': 3,
    'E': 4, 'Fb': 4,
    'F': 5, 'E#': 5, 'F#': 6, 'Gb': 6,
    'G': 7, 'G#': 8, 'Ab': 8,
    'A': 9, 'A#': 10, 'Bb': 10,
    'B': 11, 'H': 11, 'Cb': 11
  };

  // Otevřené akustické akordy bez barré hmatu (přátelské pro začátečníky a mírně pokročilé)
  const OPEN_NO_BARRE_CHORDS = new Set([
    'C', 'G', 'D', 'E', 'A',
    'Em', 'Am', 'Dm',
    'A7', 'D7', 'E7', 'G7', 'C7', 'B7',
    'Am7', 'Em7', 'Dm7',
    'Cadd9', 'Dsus4', 'Asus4', 'Asus2', 'Esus4', 'Dsus2', 'A7sus4', 'Gsus2',
    'Dmaj7', 'Cmaj7', 'Fmaj7', 'Gmaj7', 'Amaj7',
    'D6/9', 'G6', 'G6/F#', 'D/F#', 'G/B', 'Em/B', 'C/G',
    'Edim', 'E5'
  ]);

  const CHORD_REGEX = /^([A-GH][#b]?)(m7|maj7|7sus4|add9|sus2|sus4|6\/9|dim|aug|m|7|6|5|9)?(?:\/([A-GH][#b]?))?$/;

  function normalizeSemitones(n) {
    return (((parseInt(n, 10) || 0) % 12) + 12) % 12;
  }

  function shiftNote(note, semitones) {
    const pc = NOTE_TO_PC[note];
    if (pc == null) return note;
    return CHROMATIC_NOTES[(pc + normalizeSemitones(semitones)) % 12];
  }

  function parseChord(token) {
    if (!token || typeof token !== 'string') return null;
    const trimmed = token.trim();
    const m = trimmed.match(CHORD_REGEX);
    if (!m) return null;
    return {
      root: m[1],
      suffix: m[2] || '',
      bass: m[3] || null
    };
  }

  function transposeChord(chordName, semitones = 0, options = {}) {
    if (!chordName || typeof chordName !== 'string') return chordName;
    const parsed = parseChord(chordName);
    if (!parsed) return chordName;

    const shift = normalizeSemitones(semitones);
    const nextRoot = shift === 0 ? (parsed.root === 'H' ? 'B' : parsed.root) : shiftNote(parsed.root, shift);
    const nextBass = parsed.bass
      ? (shift === 0 ? (parsed.bass === 'H' ? 'B' : parsed.bass) : shiftNote(parsed.bass, shift))
      : null;

    let result = `${nextRoot}${parsed.suffix}${nextBass ? '/' + nextBass : ''}`;
    if (options.easyF && result === 'F') {
      result = 'Fmaj7';
    }
    return result;
  }

  /**
   * Transponuje buď jeden akord ('G'), nebo půltaktovou dvojici ('G|D').
   */
  function transposeBarEntry(entry, semitones = 0, options = {}) {
    if (!entry || typeof entry !== 'string') return entry;
    if (entry.includes('|')) {
      return entry
        .split('|')
        .map(part => transposeChord(part.trim(), semitones, options))
        .join('|');
    }
    return transposeChord(entry, semitones, options);
  }

  function transposeKeyLabel(keyLabel, semitones = 0) {
    if (!keyLabel || typeof keyLabel !== 'string') return keyLabel;
    const shift = normalizeSemitones(semitones);
    if (shift === 0) return keyLabel;

    // Např. 'G dur', 'C dur', 'A moll', 'Em', 'D dur', 'C# moll'
    return keyLabel.replace(/^([A-GH][#b]?)(?=\s|$|m\b)/, (match) => shiftNote(match, shift));
  }

  /**
   * Přepíše akordové takty v song.lyrics bez poškození českých názvů sekcí.
   */
  function transposeLyricsChart(lyrics, semitones = 0, options = {}) {
    if (!lyrics || typeof lyrics !== 'string') return lyrics;
    if (normalizeSemitones(semitones) === 0 && !options.easyF) return lyrics;

    return lyrics.split('\n').map(line => {
      // Řádky s takty: | C | G | Am | F | nebo | G D | Am |
      if (line.includes('|')) {
        return line.split('|').map((cell, idx, arr) => {
          // Krajní prázdné buňky před prvním a za posledním '|' nech netknuté
          if ((idx === 0 || idx === arr.length - 1) && !cell.trim()) return cell;
          return cell.replace(/[A-GH][#b]?(?:m7|maj7|7sus4|add9|sus2|sus4|6\/9|dim|aug|m|7|6|5|9)?(?:\/[A-GH][#b]?)?/g, (tok) => {
            return parseChord(tok) ? transposeChord(tok, semitones, options) : tok;
          });
        }).join('|');
      }
      return line;
    }).join('\n');
  }

  function isBarreChord(chordName) {
    if (!chordName || typeof chordName !== 'string') return false;
    const clean = chordName.trim();
    if (OPEN_NO_BARRE_CHORDS.has(clean)) return false;
    // Normalize Czech alias H -> B before checking
    const parsed = parseChord(clean);
    if (!parsed) return false;
    const canonical = `${parsed.root === 'H' ? 'B' : parsed.root}${parsed.suffix}${parsed.bass ? '/' + (parsed.bass === 'H' ? 'B' : parsed.bass) : ''}`;
    return !OPEN_NO_BARRE_CHORDS.has(canonical);
  }

  function getBarreChords(chords) {
    if (!Array.isArray(chords)) return [];
    const unique = [];
    const seen = new Set();
    chords.forEach(c => {
      if (isBarreChord(c) && !seen.has(c)) {
        seen.add(c);
        unique.push(c);
      }
    });
    return unique;
  }

  function uniqueChordsFromSong(song, shapeShift = 0, options = {}) {
    if (!song || !Array.isArray(song.chords)) return [];
    const out = [];
    const seen = new Set();
    song.chords.forEach(c => {
      const next = transposeChord(c, shapeShift, options);
      if (!seen.has(next)) {
        seen.add(next);
        out.push(next);
      }
    });
    return out;
  }

  /**
   * Najde optimální pozici kapodastru (0–7), která zachová původní znějící tóninu
   * a minimalizuje (ideálně zcela odstraní) barré akordy.
   */
  function findBestCapoPlan(song) {
    if (!song || !Array.isArray(song.chords) || song.chords.length === 0) {
      return null;
    }

    const origCapo = Math.max(0, parseInt(song.capo, 10) || 0);
    const origBarre = getBarreChords(song.chords);

    if (origBarre.length === 0) {
      return {
        alreadyEasy: true,
        origCapo,
        bestCapo: origCapo,
        shapeShift: 0,
        easyF: false,
        origBarre,
        newBarre: [],
        eliminatedAll: true,
        transposedChords: [...song.chords]
      };
    }

    let best = null;
    for (let candidateCapo = 0; candidateCapo <= 7; candidateCapo++) {
      // Zachování stejné znějící tóniny: tvary se posunou o (origCapo - candidateCapo)
      const shapeShift = origCapo - candidateCapo;
      const nextChords = uniqueChordsFromSong(song, shapeShift, { easyF: false });
      const nextBarre = getBarreChords(nextChords);

      // Kolik akordů je přímo v knihovně Practice (preferuj dobře známé otevřené tvary)
      let knownCount = 0;
      nextChords.forEach(ch => {
        if (OPEN_NO_BARRE_CHORDS.has(ch)) knownCount++;
      });

      const score = (nextBarre.length * 100) + candidateCapo * 2 - knownCount;
      if (
        !best ||
        nextBarre.length < best.newBarre.length ||
        (nextBarre.length === best.newBarre.length && score < best.score)
      ) {
        best = {
          alreadyEasy: false,
          origCapo,
          bestCapo: candidateCapo,
          shapeShift,
          easyF: false,
          origBarre,
          newBarre: nextBarre,
          eliminatedAll: nextBarre.length === 0,
          transposedChords: nextChords,
          score
        };
      }
    }

    // Pokud samotný kapodastr neodstranil všechny barré, ale jediným barré zůstal akord F,
    // nabídni otevřenou náhradu F → Fmaj7 při původním (nebo nejnižším) kapodastru.
    if (best && best.newBarre.length > 0) {
      for (let candidateCapo = 0; candidateCapo <= 7; candidateCapo++) {
        const shapeShift = origCapo - candidateCapo;
        const nextChords = uniqueChordsFromSong(song, shapeShift, { easyF: true });
        const nextBarre = getBarreChords(nextChords);
        if (nextBarre.length === 0) {
          // Preferuj původní kapodastr, pokud s F->Fmaj7 eliminuje všechna barré
          const preferOrig = (candidateCapo === origCapo);
          if (!best.eliminatedAll || preferOrig) {
            best = {
              alreadyEasy: false,
              origCapo,
              bestCapo: candidateCapo,
              shapeShift,
              easyF: true,
              origBarre,
              newBarre: [],
              eliminatedAll: true,
              transposedChords: nextChords,
              score: candidateCapo
            };
            if (preferOrig) break;
          }
        }
      }
    }

    return best;
  }

  /**
   * Vytvoří dočasnou (ne-mutující) kopii objektu skladby pro zobrazení i SongPlayer.
   * @param {object} song        Originální ověřený objekt ze SONGS_25
   * @param {object} state       { keyShift: -6..+6, capo: 0..7, easyF: boolean }
   */
  function buildTransposedSong(song, state = {}) {
    if (!song) return null;
    const origCapo = Math.max(0, parseInt(song.capo, 10) || 0);
    const keyShift = Math.max(-6, Math.min(6, parseInt(state.keyShift, 10) || 0));
    const nextCapo = Math.max(0, Math.min(7, state.capo != null ? parseInt(state.capo, 10) : origCapo));
    const easyF = Boolean(state.easyF);

    // Znějící výška = shape + capo => shapeShift = keyShift + (origCapo - nextCapo)
    const shapeShift = keyShift + (origCapo - nextCapo);
    const isModified = (keyShift !== 0 || nextCapo !== origCapo || easyF);

    if (!isModified) {
      return {
        ...song,
        _isTransposed: false,
        _keyShift: 0,
        _shapeShift: 0,
        _easyF: false,
        _origCapo: origCapo
      };
    }

    const opts = { easyF };
    const nextChords = uniqueChordsFromSong(song, shapeShift, opts);
    const nextProgression = Array.isArray(song.progression)
      ? song.progression.map(entry => transposeBarEntry(entry, shapeShift, opts))
      : song.progression;
    const nextSections = Array.isArray(song.sections)
      ? song.sections.map(sec => ({
        ...sec,
        chords: Array.isArray(sec.chords)
          ? sec.chords.map(entry => transposeBarEntry(entry, shapeShift, opts))
          : sec.chords
      }))
      : song.sections;

    // Pokud se změnily tvary akordů, původní prstokladové výjimky (chordVoicings) už neplatí
    const nextVoicings = (shapeShift === 0 && !easyF) ? song.chordVoicings : undefined;

    return {
      ...song,
      capo: nextCapo,
      key: transposeKeyLabel(song.key, keyShift),
      chords: nextChords,
      progression: nextProgression,
      sections: nextSections,
      lyrics: transposeLyricsChart(song.lyrics, shapeShift, opts),
      chordVoicings: nextVoicings,
      _isTransposed: true,
      _keyShift: keyShift,
      _shapeShift: shapeShift,
      _easyF: easyF,
      _origCapo: origCapo
    };
  }

  return {
    CHROMATIC_NOTES,
    OPEN_NO_BARRE_CHORDS,
    parseChord,
    transposeChord,
    transposeBarEntry,
    transposeKeyLabel,
    transposeLyricsChart,
    isBarreChord,
    getBarreChords,
    findBestCapoPlan,
    buildTransposedSong
  };
})();

if (typeof window !== 'undefined') {
  window.Transposer = Transposer;
}
