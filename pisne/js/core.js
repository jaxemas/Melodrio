/**
 * Melodrio Písně — core utilities, guitar data and local storage.
 * Samostatný modul, který lze později vložit do Melodria.
 */
(function () {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
  const NOTE_DEGREE = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, H: 6 };

  // String 1 = nejtenčí (vysoké e), string 6 = nejtlustší (nízké E).
  const STRINGS = [
    { num: 1, label: 'e', openMidi: 64, note: 'E4' },
    { num: 2, label: 'H', openMidi: 59, note: 'H3' },
    { num: 3, label: 'G', openMidi: 55, note: 'G3' },
    { num: 4, label: 'D', openMidi: 50, note: 'D3' },
    { num: 5, label: 'A', openMidi: 45, note: 'A2' },
    { num: 6, label: 'E', openMidi: 40, note: 'E2' }
  ];

  const DURATIONS = [
    { value: 4, label: 'Celá nota (4 doby)' },
    { value: 3, label: 'Celá s tečkou (3 doby)' },
    { value: 2, label: 'Půlová nota (2 doby)' },
    { value: 1.5, label: 'Půlová s tečkou (1,5 doby)' },
    { value: 1, label: 'Čtvrťová nota (1 doba)' },
    { value: 0.75, label: 'Čtvrťová s tečkou (0,75 doby)' },
    { value: 0.5, label: 'Osmina (0,5 doby)' },
    { value: 0.25, label: 'Šestnáctina (0,25 doby)' }
  ];

  const TIME_SIGNATURES = [
    { value: '4/4', label: '4/4 — pochod' },
    { value: '3/4', label: '3/4 — valčík' },
    { value: '2/4', label: '2/4 — polka' },
    { value: '6/8', label: '6/8 — valčík / kolébavka' }
  ];

  /* ── Helpers ─────────────────────────────────────────────────────── */
  let _uidCounter = 0;
  function uid(prefix = 'id') {
    _uidCounter = (_uidCounter + 1) % 100000;
    return `${prefix}-${Date.now().toString(36)}-${_uidCounter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function noteToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToName(midi) {
    const value = Math.round(midi);
    return NOTE_NAMES[((value % 12) + 12) % 12];
  }

  function midiToOctave(midi) {
    return Math.floor(Math.round(midi) / 12) - 1;
  }

  function midiLabel(midi) {
    if (!Number.isFinite(Number(midi))) return '–';
    return `${midiToName(midi)}${midiToOctave(midi)}`;
  }

  function midiToParts(midi) {
    const value = Math.round(midi);
    const pitchClass = ((value % 12) + 12) % 12;
    const raw = NOTE_NAMES[pitchClass];
    const base = raw.charAt(0);
    return {
      midi: value,
      name: raw,
      pitchClass,
      octave: midiToOctave(value),
      degree: midiToOctave(value) * 7 + NOTE_DEGREE[base],
      accidental: raw.includes('#') ? '#' : ''
    };
  }

  function positionToMidi(stringNum, fret) {
    const string = STRINGS.find(s => s.num === Number(stringNum));
    if (!string) return 60;
    return string.openMidi + clamp(Number(fret) || 0, 0, 24);
  }

  /**
   * Najde hratelnou polohu tónu na kytaře. Preferuje nejnižší pražec,
   * takže melodie zůstávají v první poloze.
   */
  function midiToPosition(midi) {
    const value = Math.round(midi);
    let best = null;
    for (const string of STRINGS) {
      const fret = value - string.openMidi;
      if (fret >= 0 && fret <= 16) {
        if (!best || fret < best.fret) best = { string: string.num, fret };
      }
    }
    if (best) return best;

    // Tón mimo běžný rozsah — přiřaď ho nejbližší krajní struně.
    const string = value < 40 ? STRINGS[STRINGS.length - 1] : STRINGS[0];
    return { string: string.num, fret: clamp(value - string.openMidi, 0, 20) };
  }

  function centsBetween(freq, midi) {
    if (!freq || !midi) return 0;
    return 1200 * Math.log2(freq / noteToFreq(midi));
  }

  function formatTime(seconds) {
    const value = Math.max(0, Number(seconds) || 0);
    const min = Math.floor(value / 60);
    const sec = Math.floor(value % 60);
    return `${min}:${String(sec).padStart(2, '0')}`;
  }

  function formatCents(cents) {
    if (!Number.isFinite(cents)) return '–';
    const rounded = Math.round(cents);
    return `${rounded > 0 ? '+' : ''}${rounded} ¢`;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function debounce(fn, delay = 200) {
    let timer = 0;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function parseTimeSignature(value) {
    if (Array.isArray(value) && value.length >= 2) {
      return [Number(value[0]) || 4, Number(value[1]) || 4];
    }
    const match = String(value || '').match(/^(\d+)\s*\/\s*(\d+)$/);
    if (match) return [Number(match[1]) || 4, Number(match[2]) || 4];
    return [4, 4];
  }

  function measureLength(timeSignature) {
    const [beats, unit] = parseTimeSignature(timeSignature);
    return Math.max(1, beats * (4 / unit));
  }

  function totalBeats(song) {
    return (song && Array.isArray(song.notes) ? song.notes : [])
      .reduce((sum, note) => sum + (Number(note.duration) || 0), 0);
  }

  function isRestNote(note) {
    return Boolean(note && note.rest);
  }

  function playableNotes(song) {
    return (song && Array.isArray(song.notes) ? song.notes : [])
      .filter(note => !isRestNote(note) && Number.isFinite(Number(note.midi)));
  }

  function playableNoteCount(song) {
    return playableNotes(song).length;
  }

  /**
   * Předznamenání: kladné číslo = počet křížků, záporné = počet bé.
   * Když chybí strukturovaná hodnota, zkusí ji odvodit z textu tóniny.
   */
  function normalizeKeyAccidentals(value, keyText) {
    if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) {
      return clamp(Math.round(Number(value)), -7, 7);
    }
    const text = String(keyText || '');
    const sharps = (text.match(/#/g) || []).length;
    if (sharps) return clamp(sharps, 0, 7);
    const flats = (text.match(/[♭]/g) || []).length;
    if (flats) return -clamp(flats, 0, 7);
    return 0;
  }

  function keyAccidentalsLabel(value) {
    const count = clamp(Math.round(Number(value) || 0), -7, 7);
    if (!count) return 'Bez předznamenání';
    if (count > 0) {
      const word = count === 1 ? 'křížek' : count < 5 ? 'křížky' : 'křížků';
      return `${count} ${word} (${'#'.repeat(count)})`;
    }
    const abs = Math.abs(count);
    return `${abs} bé (${'♭'.repeat(abs)})`;
  }

  /**
   * Rozdělí akordy z pole, textového pole nebo importu. Zachová pořadí
   * prvního výskytu a odstraní duplicity i prázdné hodnoty.
   */
  function parseChordList(value) {
    const items = Array.isArray(value)
      ? value
      : String(value ?? '').split(/[,;\n]+/);
    const seen = new Set();
    const chords = [];
    for (const item of items) {
      const chord = String(item ?? '').replace(/\s+/g, ' ').trim().slice(0, 32);
      if (!chord || seen.has(chord)) continue;
      seen.add(chord);
      chords.push(chord);
      if (chords.length >= 100) break;
    }
    return chords;
  }

  function normalizeMultiline(value) {
    return String(value ?? '')
      .replace(/\r\n?/g, '\n')
      .replace(/\s+$/, '')
      .slice(0, 200000);
  }

  function hasTextMaterial(song) {
    if (!song || typeof song !== 'object') return false;
    return Boolean(
      String(song.keySignature || '').trim()
      || parseChordList(song.chords).length
      || String(song.tablature || '').trim()
      || String(song.notation || '').trim()
      || String(song.lyrics || '').trim()
    );
  }

  function hasSongMaterial(song) {
    return Boolean(song && (Array.isArray(song.notes) && song.notes.length || hasTextMaterial(song)));
  }

  function normalizeNote(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const duration = Number(source.duration);
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 1;
    const id = typeof source.id === 'string' && source.id ? source.id : uid('note');
    const isRest = source.rest === true || source.rest === 1 || source.rest === '1' || source.rest === 'true';

    if (isRest) {
      return {
        id,
        rest: true,
        midi: null,
        string: 0,
        fret: 0,
        duration: safeDuration,
        lyric: ''
      };
    }

    let midi = Number(source.midi);
    let string = Number(source.string);
    let fret = Number(source.fret);

    const hasPosition = Number.isFinite(string) && string >= 1 && string <= 6 && Number.isFinite(fret);
    if (hasPosition) {
      midi = positionToMidi(string, fret);
      fret = clamp(fret, 0, 20);
    } else if (Number.isFinite(midi)) {
      const position = midiToPosition(midi);
      string = position.string;
      fret = position.fret;
    } else {
      midi = 60;
      const position = midiToPosition(midi);
      string = position.string;
      fret = position.fret;
    }

    midi = clamp(Math.round(midi), 24, 108);
    return {
      id,
      rest: false,
      midi,
      string: clamp(Math.round(string), 1, 6),
      fret: clamp(Math.round(fret), 0, 20),
      duration: safeDuration,
      lyric: String(source.lyric ?? '').slice(0, 48)
    };
  }

  function normalizeSong(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const notes = (Array.isArray(source.notes) ? source.notes : []).map(normalizeNote);
    const now = new Date().toISOString();
    return {
      id: typeof source.id === 'string' && source.id ? source.id : uid('song'),
      title: String(source.title || 'Bez názvu').trim().slice(0, 90) || 'Bez názvu',
      artist: String(source.artist || 'Neznámý interpret').trim().slice(0, 90) || 'Neznámý interpret',
      bpm: clamp(Math.round(Number(source.bpm) || 100), 30, 260),
      timeSignature: parseTimeSignature(source.timeSignature),
      tuning: 'standard',
      keySignature: String(source.keySignature ?? '').trim().slice(0, 40),
      keyAccidentals: normalizeKeyAccidentals(source.keyAccidentals, source.keySignature),
      chords: parseChordList(source.chords),
      tablature: normalizeMultiline(source.tablature),
      notation: normalizeMultiline(source.notation),
      lyrics: normalizeMultiline(source.lyrics),
      notes,
      createdAt: source.createdAt || now,
      updatedAt: source.updatedAt || now
    };
  }

  /* ── Demo songs ──────────────────────────────────────────────────── */
  function demoNote(midi, duration, lyric) {
    const position = midiToPosition(midi);
    return {
      id: uid('note'),
      midi,
      string: position.string,
      fret: position.fret,
      duration,
      lyric: lyric || ''
    };
  }

  function demoRest(duration) {
    return {
      id: uid('note'),
      rest: true,
      duration
    };
  }

  function buildSong(def) {
    const now = new Date('2026-01-01T12:00:00.000Z').toISOString();
    return normalizeSong({
      id: def.id,
      title: def.title,
      artist: def.artist,
      bpm: def.bpm,
      timeSignature: def.timeSignature || '4/4',
      keySignature: def.keySignature || '',
      keyAccidentals: def.keyAccidentals || 0,
      chords: def.chords || [],
      lyrics: def.lyrics,
      notes: def.melody.map(item => (item[0] === null ? demoRest(item[1]) : demoNote(item[0], item[1], item[2]))),
      createdAt: now,
      updatedAt: now
    });
  }

  const DEMO_SONGS = [
    buildSong({
      id: 'demo-skakal-pes',
      title: 'Skákal pes',
      artist: 'Lidová — zjednodušený přepis',
      bpm: 112,
      timeSignature: '4/4',
      lyrics: 'Skákal pes přes oves,\npřes zelenou louku.',
      melody: [
        [60, 0.5, 'Ská'], [60, 0.5, 'kal'], [67, 1, 'pes'], [67, 0.5, 'přes'],
        [69, 0.5, 'o'], [69, 1, 'ves'], [67, 2, ''],
        [65, 0.5, 'Přes'], [65, 0.5, 'ze'], [64, 1, 'le'], [64, 0.5, 'nou'],
        [62, 0.5, 'lou'], [62, 1, 'ku'], [60, 2, '']
      ]
    }),
    buildSong({
      id: 'demo-prstova-rozcvicka',
      title: 'Prstová rozcvička',
      artist: 'Melodrio — cvičení',
      bpm: 90,
      timeSignature: '4/4',
      lyrics: 'C D E F G A H C\nC H A G F E D C',
      melody: [
        [60, 1, 'C'], [62, 1, 'D'], [64, 1, 'E'], [65, 1, 'F'],
        [67, 1, 'G'], [69, 1, 'A'], [71, 1, 'H'], [72, 1, 'C'],
        [72, 1, 'C'], [71, 1, 'H'], [69, 1, 'A'], [67, 1, 'G'],
        [65, 1, 'F'], [64, 1, 'E'], [62, 1, 'D'], [60, 1, 'C']
      ]
    }),
    buildSong({
      id: 'demo-vecerni-pisen',
      title: 'Večerní píseň',
      artist: 'Melodrio — originál',
      bpm: 72,
      timeSignature: '3/4',
      lyrics: 'Večer nad horami,\nhvězda svítá,\nřeka zpívá tiše v rákosí.',
      melody: [
        [57, 1, 'Ve'], [60, 1, 'čer'], [64, 1, 'nad'],
        [62, 1, 'ho'], [60, 1, 'ra'], [59, 1, 'mi'],
        [64, 1, 'hvěz'], [64, 1, 'da'], [67, 1, 'sví'],
        [65, 2, 'tá'], [64, 1, ''],
        [62, 1, 'ře'], [64, 1, 'ka'], [65, 1, 'zpí'],
        [64, 2, 'vá'], [62, 1, 'ti'],
        [60, 1, 'še'], [59, 1, 'v'], [57, 1, 'rá'],
        [59, 2, 'ko'], [57, 1, 'sí']
      ]
    }),
    buildSong({
      id: 'demo-ranni-rosa',
      title: 'Ranní rosa',
      artist: 'Melodrio — originál',
      bpm: 96,
      timeSignature: '4/4',
      lyrics: 'Ráno, ráno, rosa padá,\nslunce vstává nad lesy,\na v dálce svítí.',
      melody: [
        [67, 1, 'Rá'], [67, 1, 'no'], [69, 1, 'ro'], [71, 1, 'sa'],
        [74, 2, 'pa'], [74, 1, 'dá'], [71, 1, ''],
        [69, 1, 'Slun'], [67, 1, 'ce'], [64, 1, 'vstá'], [67, 1, 'vá'],
        [69, 1, 'nad'], [67, 1, 'le'], [67, 2, 'sy'],
        [62, 1, 'a'], [64, 1, 'v'], [66, 1, 'dál'], [67, 1, 'ce'],
        [69, 2, 'sví'], [67, 2, 'tí']
      ]
    }),
    buildSong({
      id: 'demo-rytmus-pomlky',
      title: 'Rytmická rozcvička',
      artist: 'Melodrio — cvičení s pomlkami',
      bpm: 88,
      timeSignature: '4/4',
      keySignature: 'G dur',
      keyAccidentals: 1,
      chords: ['G', 'C', 'D'],
      lyrics: 'Hraj a drž pauzy,\nrytmus tě povede.',
      melody: [
        [67, 1, 'Hraj'], [67, 1, 'a'], [null, 1, ''], [67, 1, 'drž'],
        [72, 1, 'pau'], [71, 1, 'zy'], [null, 2, ''],
        [69, 1, 'ryt'], [67, 1, 'mus'], [65, 1, 'tě'], [64, 1, 'po'],
        [62, 1, 've'], [64, 1, 'de'], [null, 2, '']
      ]
    })
  ];

  /* ── Store ───────────────────────────────────────────────────────── */
  const STORAGE_KEY = 'melodrio-pisne:v1';
  const BEST_KEY = 'melodrio-pisne:best:v1';
  let _songs = [];
  let _initialized = false;
  let _persistent = true;

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      _persistent = false;
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (error) {
      _persistent = false;
      return false;
    }
  }

  function persist() {
    writeStorage(STORAGE_KEY, JSON.stringify({ version: 1, songs: _songs }));
  }

  function load() {
    const raw = readStorage(STORAGE_KEY);
    if (raw == null) {
      _songs = deepClone(DEMO_SONGS);
      persist();
    } else {
      try {
        const data = JSON.parse(raw);
        const list = Array.isArray(data) ? data : (data && Array.isArray(data.songs) ? data.songs : []);
        _songs = list.map(normalizeSong);
      } catch (error) {
        _songs = deepClone(DEMO_SONGS);
        persist();
      }
    }
    _initialized = true;
  }

  function init() {
    if (!_initialized) load();
    return _songs;
  }

  function getAll() {
    if (!_initialized) init();
    return _songs.slice();
  }

  function get(songId) {
    if (!_initialized) init();
    return _songs.find(song => song.id === songId) || null;
  }

  function upsert(song) {
    if (!_initialized) init();
    const normalized = normalizeSong(song);
    normalized.updatedAt = new Date().toISOString();
    const index = _songs.findIndex(item => item.id === normalized.id);
    if (index >= 0) {
      normalized.createdAt = _songs[index].createdAt || normalized.createdAt;
      _songs[index] = normalized;
    } else {
      _songs.unshift(normalized);
    }
    persist();
    return normalized;
  }

  function remove(songId) {
    if (!_initialized) init();
    const before = _songs.length;
    _songs = _songs.filter(song => song.id !== songId);
    if (_songs.length !== before) {
      persist();
      return true;
    }
    return false;
  }

  function duplicate(songId) {
    const source = get(songId);
    if (!source) return null;
    const copy = deepClone(source);
    copy.id = uid('song');
    copy.title = `${source.title} (kopie)`;
    copy.createdAt = new Date().toISOString();
    copy.updatedAt = copy.createdAt;
    copy.notes = copy.notes.map(note => ({ ...note, id: uid('note') }));
    return upsert(copy);
  }

  function newSongTemplate() {
    return normalizeSong({
      id: uid('song'),
      title: 'Nová píseň',
      artist: 'Můj originál',
      bpm: 100,
      timeSignature: '4/4',
      lyrics: '',
      notes: [
        demoNote(60, 1, ''),
        demoNote(62, 1, ''),
        demoNote(64, 1, ''),
        demoNote(65, 1, '')
      ]
    });
  }

  function addDemos() {
    if (!_initialized) init();
    let added = 0;
    DEMO_SONGS.forEach(demo => {
      if (!_songs.some(song => song.id === demo.id)) {
        _songs.push(deepClone(demo));
        added++;
      }
    });
    if (added) persist();
    return added;
  }

  function importData(raw) {
    if (!_initialized) init();
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (raw && Array.isArray(raw.songs)) {
      list = raw.songs;
    } else if (raw && typeof raw === 'object' && (
      Array.isArray(raw.notes)
      || typeof raw.title === 'string'
      || typeof raw.lyrics === 'string'
      || Array.isArray(raw.chords)
      || typeof raw.tablature === 'string'
      || typeof raw.notation === 'string'
    )) {
      list = [raw];
    } else {
      throw new Error('Soubor neobsahuje seznam písní.');
    }

    const existingIds = new Set(_songs.map(song => song.id));
    const imported = [];
    list.forEach(item => {
      const song = normalizeSong(item);
      if (existingIds.has(song.id)) song.id = uid('song');
      existingIds.add(song.id);
      song.createdAt = new Date().toISOString();
      song.updatedAt = song.createdAt;
      imported.push(song);
    });
    _songs = imported.concat(_songs);
    persist();
    return imported.length;
  }

  function exportData() {
    return JSON.stringify({
      app: 'melodrio-pisne',
      version: 1,
      exportedAt: new Date().toISOString(),
      songs: getAll()
    }, null, 2);
  }

  function getBest(songId) {
    const raw = readStorage(BEST_KEY);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      return data && data[songId] ? data[songId] : null;
    } catch (error) {
      return null;
    }
  }

  function saveBest(songId, stats) {
    if (!songId || !stats) return null;
    let data = {};
    const raw = readStorage(BEST_KEY);
    if (raw) {
      try { data = JSON.parse(raw) || {}; } catch (error) { data = {}; }
    }
    const accuracy = Math.round(Number(stats.accuracy) || 0);
    const previous = data[songId];
    if (!previous || accuracy >= (Number(previous.accuracy) || 0)) {
      data[songId] = {
        accuracy,
        hits: Number(stats.hits) || 0,
        near: Number(stats.near) || 0,
        misses: Number(stats.misses) || 0,
        total: Number(stats.total) || 0,
        avgCents: Math.round(Number(stats.avgCents) || 0),
        at: new Date().toISOString()
      };
      writeStorage(BEST_KEY, JSON.stringify(data));
    }
    return data[songId] || null;
  }

  window.PisneUtils = {
    NOTE_NAMES,
    STRINGS,
    DURATIONS,
    TIME_SIGNATURES,
    uid,
    clamp,
    noteToFreq,
    midiToName,
    midiToOctave,
    midiLabel,
    midiToParts,
    positionToMidi,
    midiToPosition,
    centsBetween,
    formatTime,
    formatCents,
    escapeHtml,
    deepClone,
    debounce,
    downloadText,
    parseTimeSignature,
    measureLength,
    totalBeats,
    isRestNote,
    playableNotes,
    playableNoteCount,
    normalizeKeyAccidentals,
    keyAccidentalsLabel,
    parseChordList,
    normalizeMultiline,
    hasTextMaterial,
    hasSongMaterial,
    normalizeNote,
    normalizeSong
  };

  window.PisneStore = {
    init,
    getAll,
    get,
    upsert,
    remove,
    duplicate,
    newSongTemplate,
    addDemos,
    importData,
    exportData,
    getBest,
    saveBest,
    isPersistent: () => _persistent,
    DEMO_IDS: DEMO_SONGS.map(song => song.id)
  };
})();
