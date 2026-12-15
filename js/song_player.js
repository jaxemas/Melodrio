/**
 * Melodrio Phase 2 — Fullscreen Song Player & Advanced Strumming Highway
 * Renders an expansive horizontal 6-string highway (Simply Guitar / Rocksmith style)
 * with authentic guitar strumming patterns (Down/Up strokes, Island strum, Folk, Rock, Ballad),
 * visual strumming conductor ribbon, fret numbers, and Web Audio guitar synthesis.
 */

const SongPlayer = (() => {
  'use strict';

  // ── Guitar Strings Configuration (Top to Bottom: high e to low E) ─────
  const STRINGS = [
    { stringNum: 1, name: 'e', note: 'E4', color: '#E2E8F0', thickness: 1.8, shapeIdx: 5 }, // String 1 (high e) - Steel
    { stringNum: 2, name: 'B', note: 'B3', color: '#CBD5E1', thickness: 2.2, shapeIdx: 4 }, // String 2 (B) - Steel
    { stringNum: 3, name: 'G', note: 'G3', color: '#CBD5E1', thickness: 2.8, shapeIdx: 3 }, // String 3 (G) - Steel
    { stringNum: 4, name: 'D', note: 'D3', color: '#94A3B8', thickness: 3.4, shapeIdx: 2 }, // String 4 (D) - Nickel
    { stringNum: 5, name: 'A', note: 'A2', color: '#94A3B8', thickness: 4.2, shapeIdx: 1 }, // String 5 (A) - Nickel
    { stringNum: 6, name: 'E', note: 'E2', color: '#64748B', thickness: 5.2, shapeIdx: 0 }, // String 6 (low E) - Bronze
  ];

  // ── Strumming Patterns Catalog (Rytmické vzory úderů) ─────────────────
  const STRUMMING_PATTERNS = {
    'camp': {
      id: 'camp',
      name: 'Táborákový / Island Strum (↓ · ↓ ↑ · ↑ ↓ ↑)',
      shortName: 'Táborákový (Island Strum)',
      subdivisions: 8,
      beatsPerMeasure: 4,
      slots: [
        { beat: 0.0, dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 0.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 1.0, dir: 'down', label: '2', arrow: '↓' },
        { beat: 1.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 2.0, dir: null,   label: '3', arrow: '·', rest: true },
        { beat: 2.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 3.0, dir: 'down', label: '4', arrow: '↓' },
        { beat: 3.5, dir: 'up',   label: '&', arrow: '↑' },
      ],
      description: 'Nejznámější kytarový vzor na světě: Dolů, Dolů-Nahoru, vynechat, Nahoru-Dolů-Nahoru.'
    },
    'basic4': {
      id: 'basic4',
      name: 'Základní 4/4 (↓ · ↓ · ↓ · ↓ ·)',
      shortName: 'Základní 4/4',
      subdivisions: 8,
      beatsPerMeasure: 4,
      slots: [
        { beat: 0.0, dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 0.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 1.0, dir: 'down', label: '2', arrow: '↓' },
        { beat: 1.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 2.0, dir: 'down', label: '3', arrow: '↓', accent: true },
        { beat: 2.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 3.0, dir: 'down', label: '4', arrow: '↓' },
        { beat: 3.5, dir: null,   label: '&', arrow: '·', rest: true },
      ],
      description: 'Klidné údery dolů na každou celou dobu. Ideální pro začátečníky a nácvik akordů.'
    },
    'folk': {
      id: 'folk',
      name: 'Country & Folk (↓ · ↓ · ↓ ↑ ↓ ↑)',
      shortName: 'Country & Folk',
      subdivisions: 8,
      beatsPerMeasure: 4,
      slots: [
        { beat: 0.0, dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 0.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 1.0, dir: 'down', label: '2', arrow: '↓' },
        { beat: 1.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 2.0, dir: 'down', label: '3', arrow: '↓', accent: true },
        { beat: 2.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 3.0, dir: 'down', label: '4', arrow: '↓' },
        { beat: 3.5, dir: 'up',   label: '&', arrow: '↑' },
      ],
      description: 'Tradiční trampský a country doprovod se zrychleným osminovým závěrem.'
    },
    'rock': {
      id: 'rock',
      name: 'Rockový tah (↓ ↑ ↓ ↑ ↓ ↑ ↓ ↑)',
      shortName: 'Rockový tah (Straight 8th)',
      subdivisions: 8,
      beatsPerMeasure: 4,
      slots: [
        { beat: 0.0, dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 0.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 1.0, dir: 'down', label: '2', arrow: '↓' },
        { beat: 1.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 2.0, dir: 'down', label: '3', arrow: '↓', accent: true },
        { beat: 2.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 3.0, dir: 'down', label: '4', arrow: '↓' },
        { beat: 3.5, dir: 'up',   label: '&', arrow: '↑' },
      ],
      description: 'Nepřetržitý proud osminových úderů dolů a nahoru pro energické rockové písničky.'
    },
    'ballad': {
      id: 'ballad',
      name: 'Akustická balada (↓ · · · ↓ ↑ · ↑)',
      shortName: 'Akustická balada',
      subdivisions: 8,
      beatsPerMeasure: 4,
      slots: [
        { beat: 0.0, dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 0.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 1.0, dir: null,   label: '2', arrow: '·', rest: true },
        { beat: 1.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 2.0, dir: 'down', label: '3', arrow: '↓', accent: true },
        { beat: 2.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 3.0, dir: null,   label: '4', arrow: '·', rest: true },
        { beat: 3.5, dir: 'up',   label: '&', arrow: '↑' },
      ],
      description: 'Vzdušný, jemný doprovod s dlouhým dozvukem pro pomalé a dojemné písně.'
    },
    'waltz': {
      id: 'waltz',
      name: 'Valčíkový 3/4 (↓ · ↓ ↑ ↓ ↑)',
      shortName: 'Valčík 3/4',
      subdivisions: 6,
      beatsPerMeasure: 3,
      slots: [
        { beat: 0.0, dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 0.5, dir: null,   label: '&', arrow: '·', rest: true },
        { beat: 1.0, dir: 'down', label: '2', arrow: '↓' },
        { beat: 1.5, dir: 'up',   label: '&', arrow: '↑' },
        { beat: 2.0, dir: 'down', label: '3', arrow: '↓' },
        { beat: 2.5, dir: 'up',   label: '&', arrow: '↑' },
      ],
      description: 'Třídobý valčíkový rytmus s důrazem na první těžkou dobu (Bum - čvacht - čvacht).'
    },
    'sixEight': {
      id: 'sixEight',
      name: 'Balada 6/8 (↓ · ↑ ↓ · ↑)',
      shortName: 'Balada 6/8',
      subdivisions: 6,
      beatsPerMeasure: 2,
      slots: [
        { beat: 0.0,       dir: 'down', label: '1', arrow: '↓', accent: true },
        { beat: 1 / 3,     dir: null,   label: '2', arrow: '·', rest: true },
        { beat: 2 / 3,     dir: 'up',   label: '3', arrow: '↑' },
        { beat: 1.0,       dir: 'down', label: '4', arrow: '↓', accent: true },
        { beat: 4 / 3,     dir: null,   label: '5', arrow: '·', rest: true },
        { beat: 5 / 3,     dir: 'up',   label: '6', arrow: '↑' },
      ],
      description: 'Houpavý šestiosminový rytmus se dvěma hlavními důrazy v taktu (1-2-3, 4-5-6) pro akustické balady.'
    }
  };

  const HIT_LINE_X_PERCENT = 0.18; // Hit line at 18% from left
  const NOTE_SPEED_BASE = 240;     // px/sec at 1.0× speed and 120 BPM
  const PERFECT_WINDOW = 0.09;      // ±90ms (klávesnice)
  const GOOD_WINDOW = 0.22;         // ±220ms (klávesnice)
  const MIC_PERFECT_WINDOW = 0.20;  // ±200ms (živá kytara — přirozená tolerance)
  const MIC_GOOD_WINDOW = 0.44;     // ±440ms (živá kytara — odpustí drobnou nepřesnost i latenci)
  const MIC_GRACE_SETTLE_MS = 170;  // Krátké okno pro doznění 8192-FFT při přechodu akordů

  // ── Engine State ─────────────────────────────────────────────────────
  let _canvas = null;
  let _ctxDraw = null;
  let _container = null;
  let _animId = null;
  let _playing = false;
  let _paused = false;
  let _resizeObserver = null;
  let _viewW = 0;
  let _viewH = 0;
  let _dpr = 1;

  // Cached HUD nodes/values: writing to the DOM every frame causes layout
  // work and makes the scrolling highway look janky / smeared.
  let _hudEls = null;
  let _hudCache = { score: null, combo: null, comboVisible: null, progress: null, time: null };

  let _song = null;
  let _currentPatternId = 'camp';
  let _noteTrack = [];
  let _songTime = -3.0; // 3-second animated countdown
  let _lastFrameTime = 0;

  let _tempo = 1.0;
  let _bpm = 120;
  let _beatsPerMeasure = 4;
  let _capo = 0;

  let _score = 0;
  let _combo = 0;
  let _maxCombo = 0;
  let _perfectCount = 0;
  let _goodCount = 0;
  let _missCount = 0;
  let _wrongChordCount = 0;
  let _wrongDirCount = 0;
  let _rightDirCount = 0;
  let _dirEvaluatedCount = 0;
  let _mistakes = [];
  let _activeFeedback = null; // Single-slot calm judgment indicator (never stacks or blocks notes)
  let _hitLineFlash = null;   // Subtle hit-line & receptor color pulse
  let _hitRipples = [];       // Tight per-string receptor ring pulses (max 2)

  let _metronomeEnabled = false;
  let _soundEnabled = false;
  let _lastClickBeat = -999;
  let _lastRibbonSlotIdx = -1;
  let _onFinish = null;

  // ── Phase 3: Live Microphone Listening State ─────────────────────────
  let _micEnabled = false;
  let _strictDirection = false;
  let _unsubMicFrame = null;
  let _unsubMicOnset = null;
  let _unsubMicStrum = null;
  let _unsubMicState = null;
  let _pendingMicNotes = []; // [{ note, onsetAt, hitSongTime }]
  let _graceMicNotes = [];   // [{ note, hitSongTime, strum, playedLabel, expiresAt }]
  let _songAllowedChords = [];
  let _lastMicHitChord = null;
  let _lastMicHitAt = 0;
  let _minRmsSinceLastHit = 1;
  let _liveMicState = {
    rms: 0,
    heardChord: null,
    heardNote: null,
    heardConf: 0,
    lastDir: null,
    lastDirAt: 0
  };
  let _onMicStateChange = null;

  function resolvePattern(song, patternId) {
    if (song && song.customStrummingPattern &&
        (patternId === 'song_custom' || patternId === song.customStrummingPattern.id)) {
      return song.customStrummingPattern;
    }
    return STRUMMING_PATTERNS[patternId] || STRUMMING_PATTERNS['camp'];
  }

  function chordForBeat(measureEntry, beatInMeasure, beatsPerMeasure) {
    if (typeof measureEntry !== 'string' || !measureEntry.includes('|')) {
      return measureEntry;
    }
    const parts = measureEntry.split('|').map(s => s.trim()).filter(Boolean);
    if (parts.length <= 1) return parts[0] || measureEntry;
    const sliceLen = beatsPerMeasure / parts.length;
    const idx = Math.min(parts.length - 1, Math.floor((beatInMeasure + 1e-6) / sliceLen));
    return parts[idx];
  }

  // ── Note Track Generation based on Strumming or Fingerpicking Pattern ─
  function generateNoteTrack(song, patternId = 'camp') {
    const isFingerpick = (patternId === 'full' || patternId === 'pima' || patternId === 'pinch');
    const pattern = resolvePattern(song, patternId);
    const isCustom = !!(song && song.customStrummingPattern && pattern === song.customStrummingPattern);
    _currentPatternId = isFingerpick ? patternId : (isCustom ? 'song_custom' : pattern.id);
    _beatsPerMeasure = isFingerpick ? 4 : (pattern.beatsPerMeasure || 4);

    const chords = (Array.isArray(song.progression) && song.progression.length > 0)
      ? song.progression
      : (song.chords && song.chords.length > 0 ? song.chords : ['Em', 'Am', 'C', 'G']);
    const bpm = song.bpm || 120;
    _bpm = bpm;
    _capo = Math.max(0, parseInt(song.capo, 10) || 0);
    const beatDuration = 60 / bpm;

    const track = [];
    const totalMeasures = Math.max(12, song.measures || Math.max(16, chords.length * (chords.length >= 8 ? 2 : 4)));

    if (isFingerpick) {
      // Jednostrunné vybrnkávací noty podle vybraného P-I-M-A vzoru (včetně půltaktových změn)
      for (let m = 0; m < totalMeasures; m++) {
        const measureEntry = chords[m % chords.length];
        const measureStartTime = m * _beatsPerMeasure * beatDuration;

        for (let sIdx = 0; sIdx < 8; sIdx++) {
          const beatInMeasure = sIdx * 0.5;
          const chord = chordForBeat(measureEntry, beatInMeasure, _beatsPerMeasure);
          const fullFrets = getChordFrets(chord, song); // index 0 = struna 1 (e), index 5 = struna 6 (E)
          const playableLines = [];
          for (let line = 5; line >= 0; line--) {
            if (fullFrets[line] >= 0) playableLines.push(line);
          }
          const bassLine = playableLines[0] != null ? playableLines[0] : 5;
          const innerBassLine = playableLines.length > 3 ? playableLines[1] : bassLine;
          const sequenceLines = patternId === 'pinch'
            ? [bassLine, 0, 1, innerBassLine, 2, 1, 0, 2]
            : [bassLine, innerBassLine, 2, 1, 0, 1, 2, innerBassLine];

          const lineIdx = sequenceLines[sIdx];
          const singleFrets = [-1, -1, -1, -1, -1, -1];
          const fretVal = fullFrets[lineIdx] >= 0 ? fullFrets[lineIdx] : 0;
          singleFrets[lineIdx] = fretVal;
          const stringNum = lineIdx + 1; // 1 = e, 6 = E
          const dir = lineIdx >= 3 ? 'down' : 'up';
          track.push({
            id: `m_${m}_fp_${sIdx}`,
            time: measureStartTime + beatInMeasure * beatDuration,
            measure: m,
            beat: beatInMeasure,
            chord: chord,
            direction: dir,
            arrow: dir === 'down' ? '↓' : '↑',
            accent: sIdx === 0 || (measureEntry.includes('|') && sIdx === 4),
            frets: singleFrets,
            singleStringNum: stringNum,
            singleFret: fretVal,
            hit: false,
            judgement: null,
            matchedDirection: false,
          });
        }
      }
      return track;
    }

    for (let m = 0; m < totalMeasures; m++) {
      const measureEntry = chords[m % chords.length];
      const measureStartTime = m * _beatsPerMeasure * beatDuration;
      const activeSlots = (Array.isArray(pattern.measureSlots) && pattern.measureSlots.length > 0)
        ? pattern.measureSlots[m % pattern.measureSlots.length]
        : (pattern.slots || []);

      let prevChordInBar = null;
      activeSlots.forEach((slot, sIdx) => {
        if (!slot.dir) return; // Rest / Ghost stroke (skip note block)

        const chord = chordForBeat(measureEntry, slot.beat, _beatsPerMeasure);
        const isHalfBarChange = (prevChordInBar !== null && chord !== prevChordInBar);
        prevChordInBar = chord;
        const noteTime = measureStartTime + slot.beat * beatDuration;
        track.push({
          id: `m_${m}_s_${sIdx}`,
          time: noteTime,
          measure: m,
          beat: slot.beat,
          chord: chord,
          direction: slot.dir,       // 'down' or 'up'
          arrow: slot.arrow,         // '↓' or '↑'
          accent: !!slot.accent || isHalfBarChange,
          frets: getChordFrets(chord, song),
          hit: false,
          judgement: null,
          matchedDirection: false,
        });
      });
    }

    return track;
  }

  function getChordFrets(chordName, song = _song) {
    const override = (song && song.chordVoicings && Array.isArray(song.chordVoicings[chordName]))
      ? song.chordVoicings[chordName]
      : null;
    const shape = override || (typeof AudioSynth !== 'undefined'
      ? (typeof AudioSynth.resolveChordShape === 'function'
        ? AudioSynth.resolveChordShape(chordName)
        : (AudioSynth.CHORD_SHAPES ? AudioSynth.CHORD_SHAPES[chordName] : null))
      : null);

    if (!shape) return [0, 0, 0, 0, 0, 0];

    // STRINGS lines 0..5 correspond to shape indices 5..0
    return STRINGS.map(s => shape[s.shapeIdx]);
  }

  // ── Canvas Setup & Resizing ──────────────────────────────────────────
  function initCanvas(container) {
    _container = container;
    container.innerHTML = '';

    _canvas = document.createElement('canvas');
    _canvas.style.width = '100%';
    _canvas.style.height = '100%';
    _canvas.style.display = 'block';
    container.appendChild(_canvas);
    _ctxDraw = _canvas.getContext('2d', { alpha: false, desynchronized: true });

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);
    document.addEventListener('fullscreenchange', resizeCanvas);

    // Header wrapping / fullscreen / sidebar changes can resize the stage
    // without a window resize event.
    if (typeof ResizeObserver !== 'undefined') {
      if (_resizeObserver) _resizeObserver.disconnect();
      _resizeObserver = new ResizeObserver(() => resizeCanvas());
      _resizeObserver.observe(container);
    }
  }

  function resizeCanvas() {
    if (!_canvas || !_container) return;
    const rect = _container.getBoundingClientRect();
    const w = rect.width || _container.clientWidth || window.innerWidth || 1280;
    const h = rect.height || _container.clientHeight || window.innerHeight || 720;

    if (w <= 0 || h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(w * dpr));
    const targetH = Math.max(1, Math.round(h * dpr));

    if (_canvas.width !== targetW || _canvas.height !== targetH) {
      _canvas.width = targetW;
      _canvas.height = targetH;
    }

    _ctxDraw = _canvas.getContext('2d', { alpha: false, desynchronized: true });
    // Map the CSS-pixel coordinate system exactly onto the backing buffer.
    // Using Math.round(w * dpr) + scale(dpr) leaves a fractional mismatch on
    // scaled Windows displays, which is what made moving note labels fuzzy.
    _ctxDraw.setTransform(targetW / w, 0, 0, targetH / h, 0, 0);
    _ctxDraw.imageSmoothingEnabled = true;

    _viewW = w;
    _viewH = h;
    _dpr = dpr;
  }

  function getCanvasSize() {
    if (_viewW > 0 && _viewH > 0) return { w: _viewW, h: _viewH };
    if (!_container) return { w: window.innerWidth || 1280, h: window.innerHeight || 720 };
    const rect = _container.getBoundingClientRect();
    const w = rect.width || _container.clientWidth || window.innerWidth || 1280;
    const h = rect.height || _container.clientHeight || window.innerHeight || 720;
    return { w, h };
  }

  // Snap a coordinate to a physical device pixel. Moving canvas text is
  // anti-aliased twice at fractional positions; snapping keeps the glyphs
  // crisp frame-to-frame while motion stays perfectly smooth.
  function snapX(x) {
    return Math.round(x * _dpr) / _dpr;
  }
  const snap = snapX;

  // ── Main Rendering Function ──────────────────────────────────────────
  function drawFrame() {
    if (!_ctxDraw || !_container) return;

    const { w, h } = getCanvasSize();
    const dpr = window.devicePixelRatio || 1;
    if (_canvas.width !== Math.round(w * dpr) || _canvas.height !== Math.round(h * dpr)) {
      resizeCanvas();
    }

    const g = _ctxDraw;

    // 1. Matte Acoustic Stage Ground (zero radial neon gradient)
    g.fillStyle = '#151412';
    g.fillRect(0, 0, w, h);

    const hitLineX = Math.round(w * HIT_LINE_X_PERCENT);
    const topMargin = Math.max(88, Math.round(h * 0.145));
    const bottomMargin = Math.max(40, Math.round(h * 0.07));
    const stringAreaTop = topMargin + 44;
    const stringAreaBottom = h - bottomMargin - 15;
    const stringSpacing = (stringAreaBottom - stringAreaTop) / 5;

    // 2. Headstock Zone
    g.fillStyle = '#1E1C19';
    g.fillRect(0, stringAreaTop - 25, hitLineX, stringAreaBottom - stringAreaTop + 50);

    // Guitar Nut Bar
    g.fillStyle = '#B8AE9A';
    g.fillRect(hitLineX - 5, stringAreaTop - 25, 5, stringAreaBottom - stringAreaTop + 50);

    // 3. Moving Rhythm Grid & Beat Lines
    // Fixed physical beat spacing so chords NEVER overlap, regardless of tempo or BPM!
    const beatDuration = 60 / _bpm;
    const pixelsPerBeat = 180; // 180px per beat = 90px per 8th-note strum
    const pixelsPerSecond = pixelsPerBeat * (_bpm / 60);

    const minTime = _songTime - 0.5;
    const maxTime = _songTime + (w - hitLineX) / pixelsPerSecond + 1;
    const startBeat = Math.max(0, Math.floor(minTime / beatDuration));
    const endBeat = Math.ceil(maxTime / beatDuration);

    for (let b = startBeat; b <= endBeat; b++) {
      const beatTime = b * beatDuration;
      const bx = snap(hitLineX + (beatTime - _songTime) * pixelsPerSecond);
      if (bx < hitLineX - 1 || bx > w + 20) continue;

      const isDownbeat = (b % _beatsPerMeasure === 0);

      g.beginPath();
      if (isDownbeat) {
        g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        g.lineWidth = 2.0;
        g.setLineDash([]);
      } else {
        g.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        g.lineWidth = 1.0;
        g.setLineDash([4, 4]);
      }
      g.moveTo(bx, stringAreaTop - 15);
      g.lineTo(bx, stringAreaBottom + 15);
      g.stroke();
      g.setLineDash([]);

      // Measure Badge (cleanly below low E string so it never collides with chord badges)
      if (isDownbeat) {
        const measureNum = Math.floor(b / _beatsPerMeasure) + 1;
        g.fillStyle = 'rgba(173, 154, 128, 0.72)';
        g.font = '600 11px "JetBrains Mono", monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('Takt ' + measureNum, bx, stringAreaBottom + 28);
      }
    }

    // 4. Horizontal Guitar Strings (Clean Metallic Fretboard)
    for (let i = 0; i < 6; i++) {
      const s = STRINGS[i];
      const y = snap(stringAreaTop + i * stringSpacing);

      // Subtle string guide line
      g.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(hitLineX, y);
      g.lineTo(w, y);
      g.stroke();

      // Metallic String Cable
      g.strokeStyle = s.color + 'AA';
      g.lineWidth = s.thickness;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();

      // Metallic Glint
      g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      g.lineWidth = Math.max(0.8, s.thickness * 0.32);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();

      // String Badge on Headstock (Left - clean string name only, no numbers!)
      const badgeW = 38;
      const badgeH = 26;
      const badgeX = Math.round(hitLineX * 0.48);

      g.fillStyle = 'rgba(15, 23, 42, 0.9)';
      roundRect(g, badgeX - badgeW / 2, y - badgeH / 2, badgeW, badgeH, 6);
      g.fill();
      g.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      g.lineWidth = 1.2;
      roundRect(g, badgeX - badgeW / 2, y - badgeH / 2, badgeW, badgeH, 6);
      g.stroke();

      // Text inside string badge: ONLY the string name (no numbers!)
      g.fillStyle = '#F8FAFC';
      g.font = '900 15px "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(s.name, badgeX, y);
    }

    // 5. Target / Hit Line (Crisp Vermilion Architectural Rule + subtle hit-flash)
    const nowSec = performance.now() / 1000;
    let lineFlashAlpha = 0;
    let lineFlashColor = null;
    if (_hitLineFlash) {
      const flashAge = nowSec - _hitLineFlash.spawnTime;
      const flashDur = _hitLineFlash.kind === 'miss' ? 0.16 : 0.22;
      if (flashAge > flashDur) {
        _hitLineFlash = null;
      } else {
        lineFlashAlpha = 1 - (flashAge / flashDur);
        lineFlashColor = _hitLineFlash.color;
      }
    }

    g.strokeStyle = '#C83E2B';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(hitLineX, stringAreaTop - 25);
    g.lineTo(hitLineX, stringAreaBottom + 25);
    g.stroke();

    if (lineFlashColor && lineFlashAlpha > 0) {
      g.save();
      g.strokeStyle = lineFlashColor;
      g.globalAlpha = lineFlashAlpha * (_hitLineFlash.kind === 'miss' ? 0.55 : 0.85);
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(hitLineX, stringAreaTop - 25);
      g.lineTo(hitLineX, stringAreaBottom + 25);
      g.stroke();
      g.restore();
    }

    // Target Receptors on each string
    for (let i = 0; i < 6; i++) {
      const y = snap(stringAreaTop + i * stringSpacing);

      g.fillStyle = '#151412';
      g.beginPath();
      g.arc(hitLineX, y, 11, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = '#DDD6C6';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(hitLineX, y, 11, 0, Math.PI * 2);
      g.stroke();

      if (lineFlashColor && lineFlashAlpha > 0) {
        const activeOnString = !_hitLineFlash.frets || _hitLineFlash.frets[i] >= 0;
        if (activeOnString) {
          g.save();
          g.strokeStyle = lineFlashColor;
          g.globalAlpha = lineFlashAlpha * 0.9;
          g.lineWidth = 2.4;
          g.beginPath();
          g.arc(hitLineX, y, 11, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
      }
    }

    let activeTarget = null;
    for (const note of _noteTrack) {
      if (!note.hit && note.time >= _songTime - 0.25 && note.time <= _songTime + 2.5) {
        activeTarget = note;
        break;
      }
    }

    const headerBandBottom = stringAreaTop - 74;
    const cueY = Math.max(22, Math.min(38, Math.round(headerBandBottom * 0.5)));
    let cueRightX = hitLineX + 76;
    if (activeTarget) {
      const isHitNow = Math.abs(activeTarget.time - _songTime) <= GOOD_WINDOW;
      const isDown = (activeTarget.direction === 'down');
      const cueColor = isHitNow ? '#C83E2B' : (isDown ? '#1E6F4E' : '#DDD6C6');
      const arrowIcon = isDown ? '↓' : '↑';
      const label = isHitNow ? 'TEĎ: ' : 'PŘÍŠTÍ: ';
      const chordText = activeTarget.chord;

      g.font = '600 12px "IBM Plex Mono", monospace';
      const labelW = g.measureText(label).width;
      g.font = '700 15px "IBM Plex Sans", sans-serif';
      const chordW = g.measureText(chordText + ' ').width;
      g.font = '700 18px "IBM Plex Mono", monospace';
      const arrowW = g.measureText(arrowIcon).width;

      const totalContentW = labelW + chordW + arrowW;
      const boxW = Math.max(120, totalContentW + 24);
      const boxH = 30;
      const boxX = Math.max(12, Math.round(hitLineX - boxW / 2));
      cueRightX = boxX + boxW;

      g.fillStyle = '#1E1C19';
      roundRect(g, boxX, cueY - 15, boxW, boxH, 4);
      g.fill();

      g.strokeStyle = cueColor;
      g.lineWidth = isHitNow ? 2 : 1.2;
      roundRect(g, boxX, cueY - 15, boxW, boxH, 4);
      g.stroke();

      // Render text parts
      let curX = boxX + 12;
      g.fillStyle = isHitNow ? '#FBBF24' : '#94A3B8';
      g.font = 'bold 13px "Segoe UI", sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(label, curX, cueY);
      curX += labelW;

      g.fillStyle = '#FFFFFF';
      g.font = '900 15px "Segoe UI", sans-serif';
      g.fillText(chordText + ' ', curX, cueY);
      curX += chordW;

      g.fillStyle = isDown ? '#10B981' : '#38BDF8';
      g.font = '900 22px "Segoe UI", sans-serif';
      g.fillText(arrowIcon, curX, cueY + 1);
    } else {
      g.fillStyle = '#64748B';
      g.font = 'bold 12px "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🎯 ZÁSAHOVÁ ČÁRA', hitLineX, cueY);
    }

    // 6. Tight Per-String Receptor Ring Pulses (never obscures incoming notes)
    _hitRipples = _hitRipples.filter(r => {
      const age = nowSec - r.spawn;
      if (age > 0.26) return false;
      const progress = age / 0.26;
      const radius = 12 + progress * 14;
      const alpha = (1 - progress) * 0.48;

      g.save();
      g.strokeStyle = r.color;
      g.globalAlpha = alpha;
      g.lineWidth = 2.2 * (1 - progress * 0.5);
      for (let i = 0; i < 6; i++) {
        if (r.frets && r.frets[i] < 0) continue;
        const y = snap(stringAreaTop + i * stringSpacing);
        g.beginPath();
        g.arc(hitLineX, y, radius, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
      return true;
    });

    // 7. Render Chord Cards with Strumming Direction Arrows
    for (const note of _noteTrack) {
      const dt = note.time - _songTime;
      const rawX = hitLineX + dt * pixelsPerSecond;

      if (rawX < -120 || rawX > w + 140) continue;

      drawChordCard(g, snap(rawX), stringAreaTop, stringAreaBottom, stringSpacing, note);
    }

    // 8. Visual Animated Countdown (Before song start: _songTime < 0)
    if (_songTime < 0) {
      drawCountdownOverlay(g, w, h, hitLineX, stringAreaTop, stringAreaBottom);
    }

    // 9. Single-Slot Calm Judgment Pill (Fixed in top header strip, zero overlap with notes)
    if (_activeFeedback) {
      const age = nowSec - _activeFeedback.spawnTime;
      const totalLife = 0.85;
      if (age > totalLife) {
        _activeFeedback = null;
      } else {
        const enterT = Math.min(1, age / 0.08);
        const fadeOut = age > 0.58 ? Math.max(0, 1 - (age - 0.58) / (totalLife - 0.58)) : 1;
        const alpha = enterT * fadeOut;
        const slideX = (1 - enterT) * 6;
        drawJudgmentPill(g, cueRightX + 14 + slideX, cueY, _activeFeedback, alpha, w);
      }
    }

    // 9b. Live Microphone HUD Badge on Highway (bottom-left)
    if (_micEnabled) {
      drawLiveMicOverlay(g, w, h, hitLineX);
    }

    // 10. Sync HTML Header HUD (Score, Combo, Progress, Time)
    updateHTMLHUD();
  }

  function drawJudgmentPill(g, x, centerY, fb, alpha, canvasW) {
    if (alpha <= 0.01) return;

    const pillH = 28;
    const isIconOnlyMiss = fb.kind === 'miss' && !fb.text;

    g.save();
    g.globalAlpha = alpha;

    if (isIconOnlyMiss) {
      const pillW = 30;
      const pillX = Math.round(Math.min(x, canvasW - pillW - 14));
      const pillY = Math.round(centerY - pillH / 2);

      g.fillStyle = '#1E1814';
      roundRect(g, pillX, pillY, pillW, pillH, 6);
      g.fill();

      g.strokeStyle = fb.color;
      g.lineWidth = 1.4;
      roundRect(g, pillX, pillY, pillW, pillH, 6);
      g.stroke();

      // Crisp centered vector cross (×)
      const cx = pillX + pillW / 2;
      const r = 5.2;
      g.strokeStyle = fb.color;
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - r, centerY - r);
      g.lineTo(cx + r, centerY + r);
      g.moveTo(cx + r, centerY - r);
      g.lineTo(cx - r, centerY + r);
      g.stroke();

      g.restore();
      return;
    }

    const countText = fb.count > 1 ? `×${fb.count}` : '';
    g.textBaseline = 'middle';
    g.textAlign = 'left';

    g.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const labelW = g.measureText(fb.text).width;

    let countW = 0;
    if (countText) {
      g.font = '700 11.5px "JetBrains Mono", monospace';
      countW = g.measureText(countText).width + 8;
    }

    const padLeft = 22; // status dot + gap
    const padRight = 12;
    const pillW = Math.ceil(padLeft + labelW + countW + padRight);
    const pillX = Math.round(Math.min(x, canvasW - pillW - 14));
    const pillY = Math.round(centerY - pillH / 2);

    // Matte studio pill surface (zero neon glow)
    g.fillStyle = '#1E1814';
    roundRect(g, pillX, pillY, pillW, pillH, 6);
    g.fill();

    // Crisp colored border
    g.strokeStyle = fb.color;
    g.lineWidth = 1.4;
    roundRect(g, pillX, pillY, pillW, pillH, 6);
    g.stroke();

    // Status dot
    g.fillStyle = fb.color;
    g.beginPath();
    g.arc(pillX + 11, centerY, 3.6, 0, Math.PI * 2);
    g.fill();

    // Main judgment text
    g.fillStyle = fb.textColor || '#F7EFE0';
    g.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    g.fillText(fb.text, pillX + padLeft, centerY + 0.5);

    // Optional quiet repeat counter (e.g. ×3)
    if (countText) {
      g.fillStyle = '#AD9A80';
      g.font = '700 11.5px "JetBrains Mono", monospace';
      g.fillText(countText, pillX + padLeft + labelW + 7, centerY + 0.5);
    }

    g.restore();
  }

  function drawLiveMicOverlay(g, w, h, hitLineX) {
    const now = performance.now();
    const boxW = 214;
    const boxH = 44;
    const boxX = 16;
    const boxY = h - boxH - 14;

    g.save();
    g.fillStyle = '#1E1814';
    roundRect(g, boxX, boxY, boxW, boxH, 6);
    g.fill();

    g.strokeStyle = '#2E8B57';
    g.lineWidth = 2;
    roundRect(g, boxX, boxY, boxW, boxH, 6);
    g.stroke();

    // Active green mic dot
    g.fillStyle = '#6ED49B';
    g.beginPath();
    g.arc(boxX + 16, boxY + 16, 4.5, 0, Math.PI * 2);
    g.fill();

    const heard = _liveMicState.heardChord || _liveMicState.heardNote || 'Poslouchám…';
    const hasDir = _liveMicState.lastDir && (now - _liveMicState.lastDirAt < 1200);
    const dirArrow = hasDir ? (_liveMicState.lastDir === 'down' ? ' ↓' : (_liveMicState.lastDir === 'up' ? ' ↑' : '')) : '';

    g.fillStyle = '#AD9A80';
    g.font = '700 11px "JetBrains Mono", monospace';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('SLYŠÍM:', boxX + 27, boxY + 16);

    g.fillStyle = _liveMicState.heardChord ? '#6ED49B' : '#F7EFE0';
    g.font = '800 13px "JetBrains Mono", monospace';
    g.fillText(heard + dirArrow, boxX + 82, boxY + 16);

    const meterX = boxX + 12;
    const meterY = boxY + 31;
    const meterW = boxW - 24;
    const meterH = 5;
    g.fillStyle = '#3B3026';
    roundRect(g, meterX, meterY, meterW, meterH, 3);
    g.fill();

    const lvl = Math.max(0, Math.min(1, Math.pow((_liveMicState.rms || 0) * 10, 0.72)));
    if (lvl > 0.02) {
      g.fillStyle = lvl > 0.75 ? '#E5A932' : '#2E8B57';
      roundRect(g, meterX, meterY, Math.max(4, meterW * lvl), meterH, 3);
      g.fill();
    }
    g.restore();
  }

  // ── Render Individual Chord Card (Proposal 1: Compact Bold Badge + Thick Strum Arrow) ──
  function drawChordCard(g, x, stringAreaTop, stringAreaBottom, stringSpacing, note) {
    const frets = note.frets || [0, 0, 0, 0, 0, 0];
    const isDown = (note.direction === 'down');

    let alpha = 1.0;
    if (note.hit) alpha = 0.28;
    else if (note.judgement === 'miss' || note.judgement === 'wrong_chord' || note.judgement === 'wrong_dir') alpha = 0.38;

    g.save();
    g.globalAlpha = alpha;

    // Active vertical string range
    let minIdx = -1;
    let maxIdx = -1;
    let activeCount = 0;
    for (let i = 0; i < 6; i++) {
      if (frets[i] >= 0) {
        if (minIdx === -1) minIdx = i;
        maxIdx = i;
        activeCount++;
      }
    }
    if (minIdx === -1) { minIdx = 0; maxIdx = 5; activeCount = 6; }

    // Color theme based on stroke direction & timing judgement
    let themeColor = isDown ? '#10B981' : '#38BDF8'; // Emerald for Down, Sky Blue for Up
    if (note.judgement === 'perfect') themeColor = '#10B981';
    else if (note.judgement === 'good') themeColor = '#38BDF8';
    else if (note.judgement === 'wrong_dir') themeColor = '#F59E0B';
    else if (note.judgement === 'miss' || note.judgement === 'wrong_chord') themeColor = '#EF4444';

    // 1. Clean Chord Badge (Top — bigger bold chord name, NO small arrow inside)
    const chordLabel = note.chord || '?';
    g.font = '800 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const textW = g.measureText(chordLabel).width;
    const pillW = Math.max(52, Math.ceil(textW) + 22);
    const pillH = 36;
    const pillY = snap(stringAreaTop - 16 - pillH - 10);
    const pillX = snap(x - pillW / 2);

    // 2. Subtle vertical column rail connecting chord badge across the fretboard
    const railW = 42;
    const railX = snap(x - railW / 2);
    const railTop = pillY + pillH;
    const railBot = snap(stringAreaBottom + 16);
    g.fillStyle = themeColor + '12';
    roundRect(g, railX, railTop, railW, railBot - railTop, 8);
    g.fill();

    // Main dark matte chord card
    g.fillStyle = '#1E1814';
    roundRect(g, pillX, pillY, pillW, pillH, 7);
    g.fill();

    g.strokeStyle = themeColor;
    g.lineWidth = note.accent ? 2.6 : 2.0;
    roundRect(g, pillX, pillY, pillW, pillH, 7);
    g.stroke();

    // Bold Chord Name (centered cleanly inside badge)
    g.fillStyle = '#F7EFE0';
    g.font = '800 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(chordLabel, x, pillY + pillH / 2 + 0.5);

    // 3. Thick Solid Strum Arrow across active strings (or single fret puck for 1-string riffs)
    if (activeCount >= 2) {
      const yTop = snap(stringAreaTop + minIdx * stringSpacing);
      const yBot = snap(stringAreaTop + maxIdx * stringSpacing);
      const spanH = Math.max(28, yBot - yTop);
      const shaftHalfW = note.accent ? 7.5 : 6.5;
      const headHalfW = note.accent ? 17.5 : 15.5;
      const headH = Math.min(26, Math.max(16, Math.round(spanH * 0.24)));

      g.beginPath();
      if (isDown) {
        const yStart = yTop - 4;
        const yTip = yBot + 10;
        const yNeck = yTip - headH;
        g.moveTo(x - shaftHalfW, yStart);
        g.lineTo(x + shaftHalfW, yStart);
        g.lineTo(x + shaftHalfW, yNeck);
        g.lineTo(x + headHalfW, yNeck);
        g.lineTo(x, yTip);
        g.lineTo(x - headHalfW, yNeck);
        g.lineTo(x - shaftHalfW, yNeck);
      } else {
        const yStart = yBot + 4;
        const yTip = yTop - 10;
        const yNeck = yTip + headH;
        g.moveTo(x - shaftHalfW, yStart);
        g.lineTo(x + shaftHalfW, yStart);
        g.lineTo(x + shaftHalfW, yNeck);
        g.lineTo(x + headHalfW, yNeck);
        g.lineTo(x, yTip);
        g.lineTo(x - headHalfW, yNeck);
        g.lineTo(x - shaftHalfW, yNeck);
      }
      g.closePath();

      g.fillStyle = themeColor;
      g.fill();
      g.strokeStyle = '#151412';
      g.lineWidth = 1.5;
      g.lineJoin = 'miter';
      g.stroke();
    } else {
      // Single-string riff / pluck fallback: keep crisp fret puck on that 1 string
      const y = snap(stringAreaTop + minIdx * stringSpacing);
      const fret = frets[minIdx];
      const puckRadius = 16;

      g.fillStyle = themeColor;
      g.beginPath();
      g.arc(x, y, puckRadius, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = '#151412';
      g.beginPath();
      g.arc(x, y, puckRadius - 2.8, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = '#F7EFE0';
      g.font = '800 16px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(fret), x, y + 0.5);
    }

    // 4. Crisp Red Vector × on Muted Strings
    g.strokeStyle = '#EF4444';
    g.lineWidth = 2.8;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      if (frets[i] < 0) {
        const y = snap(stringAreaTop + i * stringSpacing);
        const r = 6;
        g.beginPath();
        g.moveTo(x - r, y - r);
        g.lineTo(x + r, y + r);
        g.moveTo(x + r, y - r);
        g.lineTo(x - r, y + r);
        g.stroke();
      }
    }

    g.restore();
  }

  // ── Countdown Overlay (3... 2... 1... START!) ────────────────────────
  function drawCountdownOverlay(g, w, h, hitLineX, stringAreaTop, stringAreaBottom) {
    const remaining = -_songTime;
    let countNum = '1';
    let countColor = '#10B981';
    let label = 'PŘIPRAV SE!';

    if (remaining > 2.0) {
      countNum = '3';
      countColor = '#F59E0B';
      label = 'PŘIPRAV AKORD!';
    } else if (remaining > 1.0) {
      countNum = '2';
      countColor = '#38BDF8';
      label = 'SLEDUJ SMĚR ÚDERŮ (↓ / ↑)';
    } else if (remaining > 0) {
      countNum = '1';
      countColor = '#10B981';
      label = 'JDE SE NA TO!';
    }

    const frac = remaining % 1.0;
    const pulseScale = 1 + (1 - frac) * 0.25;

    const centerY = Math.round((stringAreaTop + stringAreaBottom) / 2);
    const centerX = Math.round(w * 0.54);

    g.save();

    // Dark pill container
    g.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRect(g, centerX - 160, centerY - 80, 320, 160, 24);
    g.fill();
    g.strokeStyle = countColor;
    g.lineWidth = 3;
    roundRect(g, centerX - 160, centerY - 80, 320, 160, 24);
    g.stroke();

    // Countdown Number
    g.fillStyle = countColor;
    g.shadowColor = countColor;
    g.shadowBlur = 25;
    g.font = `900 ${Math.round(68 * pulseScale)}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(countNum, centerX, centerY - 15);

    // Tip Subtitle
    g.shadowBlur = 0;
    g.fillStyle = '#CBD5E1';
    g.font = 'bold 14px "Segoe UI", sans-serif';
    g.fillText(label, centerX, centerY + 48);

    g.restore();
  }

  // ── Heads-Up Display (Clean HTML Top Bar HUD Synchronization) ───────
  function cacheHudEls() {
    _hudEls = {
      score: document.getElementById('player-hud-score'),
      comboWrap: document.getElementById('player-combo-wrap'),
      combo: document.getElementById('player-hud-combo'),
      progressFill: document.getElementById('player-progress-fill'),
      time: document.getElementById('player-time-display'),
    };
    _hudCache = { score: null, combo: null, comboVisible: null, progress: null, time: null };
  }

  function updateHTMLHUD() {
    if (!_hudEls) cacheHudEls();
    const els = _hudEls;

    // 1. Live Score
    const scoreText = _score.toLocaleString();
    if (els.score && scoreText !== _hudCache.score) {
      _hudCache.score = scoreText;
      els.score.textContent = scoreText;
    }

    // 2. Active Combo Pill (visible only when combo > 1)
    if (els.comboWrap) {
      const showCombo = _combo > 1;
      if (showCombo !== _hudCache.comboVisible) {
        _hudCache.comboVisible = showCombo;
        els.comboWrap.style.display = showCombo ? 'inline-flex' : 'none';
      }
      const comboText = `${_combo}×`;
      if (showCombo && els.combo && comboText !== _hudCache.combo) {
        _hudCache.combo = comboText;
        els.combo.textContent = comboText;
      }
    }

    // 3. Progress Bar & Elapsed/Total Time
    const totalTime = _noteTrack.length > 0 ? _noteTrack[_noteTrack.length - 1].time + 2.5 : 60;
    const currentProgress = Math.max(0, Math.min(1, Math.max(0, _songTime) / totalTime));

    const progressText = (currentProgress * 100).toFixed(1) + '%';
    if (els.progressFill && progressText !== _hudCache.progress) {
      _hudCache.progress = progressText;
      els.progressFill.style.width = progressText;
    }

    const curSec = Math.max(0, Math.floor(_songTime));
    const totSec = Math.floor(totalTime);
    const timeText = `${formatTime(curSec)} / ${formatTime(totSec)}`;
    if (els.time && timeText !== _hudCache.time) {
      _hudCache.time = timeText;
      els.time.textContent = timeText;
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // ── Game Loop ────────────────────────────────────────────────────────
  function gameLoop(timestamp) {
    if (!_playing) return;

    if (_paused) {
      _lastFrameTime = timestamp;
      _animId = requestAnimationFrame(gameLoop);
      drawFrame();
      return;
    }

    const dtMs = timestamp - _lastFrameTime;
    _lastFrameTime = timestamp;
    const dt = (dtMs / 1000) * _tempo;
    _songTime += dt;

    // Metronome audio clicks
    if (_metronomeEnabled) {
      const beatDuration = 60 / _bpm;
      const currentBeat = Math.floor(_songTime / beatDuration);

      if (currentBeat !== _lastClickBeat) {
        _lastClickBeat = currentBeat;
        const isAccent = (currentBeat % _beatsPerMeasure === 0);

        if (typeof AudioSynth !== 'undefined') {
          AudioSynth.playClick(isAccent);
          if (_micEnabled && typeof AudioEngine !== 'undefined') {
            AudioEngine.notifyMetronomeClick();
          }
        }
      }
    }

    // Auto-miss notes that passed the target window + cleanup stale pending/grace mic notes
    const activeGoodWindow = _micEnabled ? MIC_GOOD_WINDOW : GOOD_WINDOW;
    if (_micEnabled) {
      const nowPerf = performance.now();
      // Uvolni zatoulané pending noty, pokud strum nedorazil do 280 ms
      if (_pendingMicNotes.length > 0) {
        _pendingMicNotes = _pendingMicNotes.filter(p => {
          if (nowPerf - p.onsetAt > 280) {
            if (p.note) delete p.note._pendingMic;
            return false;
          }
          return true;
        });
      }
      // Uzavři grace noty, kterým vypršelo doznění akordu
      if (_graceMicNotes.length > 0) {
        const stillWaiting = [];
        for (const gItem of _graceMicNotes) {
          if (gItem.note.hit || gItem.note.judgement) {
            delete gItem.note._pendingMic;
            continue;
          }
          if (nowPerf >= gItem.expiresAt) {
            finalizeWrongMicNote(gItem.note, gItem.playedLabel, gItem.isSingleString);
          } else {
            stillWaiting.push(gItem);
          }
        }
        _graceMicNotes = stillWaiting;
      }
    }

    for (const note of _noteTrack) {
      if (note.hit || note.judgement || note._pendingMic) continue;
      const dtPass = note.time - _songTime;

      if (dtPass < -activeGoodWindow) {
        note.judgement = 'miss';
        _missCount++;
        _combo = 0;
        _mistakes.push({
          chord: note.chord,
          time: note.time,
          type: 'miss',
        });
        spawnFeedback('', '#EF4444', 'miss');
        triggerHitVisual('#EF4444', 'miss', note.frets);
      }
    }

    // Check finish
    const lastNote = _noteTrack[_noteTrack.length - 1];
    if (lastNote && _songTime > lastNote.time + 2.5) {
      finishSong();
      return;
    }

    drawFrame();
    _animId = requestAnimationFrame(gameLoop);
  }

  // ── Hit Note Handling (Keyboard & Phase 3 Microphone Ready) ──────────
  /**
   * Handle user strum/pluck action.
   * @param {string} inputType 'strum' | 'down' | 'up' | 'string'
   * @param {number} stringNum 1-6 for individual strings, 0 for full strum
   */
  function hitNote(inputType, stringNum = 0) {
    if (!_playing || _paused) return;

    let closest = null;
    let closestDt = Infinity;

    for (const note of _noteTrack) {
      if (note.hit || note.judgement) continue;
      const dt = Math.abs(note.time - _songTime);
      if (dt > GOOD_WINDOW) continue;

      if (inputType === 'strum' || inputType === 'down' || inputType === 'up') {
        if (dt < closestDt) {
          closestDt = dt;
          closest = note;
        }
      } else if (inputType === 'string') {
        const lineIdx = stringNum - 1;
        const frets = note.frets || [];
        if (frets[lineIdx] >= 0 && dt < closestDt) {
          closestDt = dt;
          closest = note;
        }
      }
    }

    const { w, h } = getCanvasSize();
    const hitLineX = Math.round(w * HIT_LINE_X_PERCENT);

    if (!closest) {
      // Off-beat strum
      if (_soundEnabled && (inputType === 'strum' || inputType === 'down' || inputType === 'up')) {
        if (typeof AudioSynth !== 'undefined') {
          AudioSynth.playClick(false);
        }
      }
      return;
    }

    closest.hit = true;
    const dt = Math.abs(closest.time - _songTime);
    const matchedDir = (inputType === closest.direction);

    let strumDirToPlay = closest.direction || 'down';
    if (inputType === 'down') strumDirToPlay = 'down';
    if (inputType === 'up') strumDirToPlay = 'up';

    if (dt <= PERFECT_WINDOW) {
      closest.judgement = 'perfect';
      _perfectCount++;
      _combo++;
      const dirBonus = matchedDir ? 50 : 0;
      _score += (100 + dirBonus) * (1 + Math.floor(_combo / 10));

      const fbText = matchedDir ? `Perfektní ${closest.arrow}` : 'Perfektní';
      spawnFeedback(fbText, '#10B981', 'perfect');
      if (_soundEnabled && typeof AudioSynth !== 'undefined') AudioSynth.playFeedback('perfect');
      triggerHitVisual('#10B981', 'perfect', closest.frets);
    } else if (dt <= GOOD_WINDOW) {
      closest.judgement = 'good';
      _goodCount++;
      _combo++;
      _score += 50 * (1 + Math.floor(_combo / 10));
      spawnFeedback('Dobře', '#38BDF8', 'good');
      if (_soundEnabled && typeof AudioSynth !== 'undefined') AudioSynth.playFeedback('good');
      triggerHitVisual('#38BDF8', 'good', closest.frets);
    }

    if (_combo > _maxCombo) _maxCombo = _combo;

    // Play synthesized guitar sound (jen když uživatel zapne Zvuk a není aktivní mikrofon)
    if (_soundEnabled && !_micEnabled && typeof AudioSynth !== 'undefined') {
      if ((inputType === 'strum' || inputType === 'down' || inputType === 'up') && closest.chord) {
        const shapeOverride = (_song && _song.chordVoicings && Array.isArray(_song.chordVoicings[closest.chord]))
          ? _song.chordVoicings[closest.chord]
          : undefined;
        AudioSynth.playChord(closest.chord, {
          duration: 1.0,
          velocity: closest.accent ? 0.7 : 0.55,
          direction: strumDirToPlay,
          capo: _capo,
          shapeOverride
        });
      } else if (inputType === 'string') {
        const lineIdx = stringNum - 1;
        const fret = closest.frets ? closest.frets[lineIdx] : 0;
        AudioSynth.playString(stringNum, Math.max(0, fret) + _capo);
      }
    }
  }

  // ── Phase 3: Live Microphone Evaluation (Onset + Chord/Note + Direction) ─
  function updateMicRefractory() {
    if (typeof AudioEngine === 'undefined') return;
    const beatDuration = 60 / Math.max(40, _bpm);
    const effectiveEighthMs = (beatDuration * 0.5 / Math.max(0.25, _tempo)) * 1000;
    const refMs = Math.max(85, Math.min(155, Math.round(effectiveEighthMs * 0.45)));
    AudioEngine.setRefractoryMs(refMs);
  }

  function handleMicFrame(frame) {
    if (!_micEnabled) return;
    const rms = frame.fastRms || frame.rms || 0;
    _liveMicState.rms = rms;
    if (rms < _minRmsSinceLastHit) _minRmsSinceLastHit = rms;

    if (frame.chord && frame.chord.chord && frame.chord.confidence >= 0.36) {
      _liveMicState.heardChord = frame.chord.chord;
      _liveMicState.heardConf = frame.chord.confidence;
    } else if (_liveMicState.rms < 0.008) {
      _liveMicState.heardChord = null;
      _liveMicState.heardConf = 0;
    }
    _liveMicState.heardNote = (frame.pitch && frame.pitch.clarity >= 0.62) ? frame.pitch.note : null;

    // Update footer HTML telemetry if present
    const heardEl = document.getElementById('player-mic-heard');
    if (heardEl) {
      const txt = _liveMicState.heardChord || _liveMicState.heardNote || '–';
      if (heardEl.textContent !== txt) heardEl.textContent = txt;
    }
    const meterEl = document.getElementById('player-mic-meter-fill');
    if (meterEl) {
      const pct = Math.max(0, Math.min(100, Math.round(Math.pow(_liveMicState.rms * 10, 0.72) * 100)));
      meterEl.style.width = `${pct}%`;
    }

    if (!_playing || _paused || typeof AudioEngine === 'undefined') return;

    const nowPerf = performance.now();

    // 1. Re-check nedávných úderů v grace okně (8192-FFT právě doznělo z předchozího akordu)
    if (_graceMicNotes.length > 0 && frame.chord) {
      const remaining = [];
      for (const gItem of _graceMicNotes) {
        if (gItem.note.hit || gItem.note.judgement) {
          delete gItem.note._pendingMic;
          continue;
        }
        let matched = false;
        if (gItem.isSingleString) {
          const fakeStrum = { pitch: frame.pitch, chordDetection: frame.chord };
          matched = evaluateSingleStringMicHit(gItem.note, fakeStrum).matched;
        } else {
          const ver = AudioEngine.verifyExpectedChord(gItem.note.chord, frame.chord, {
            capo: _capo,
            mode: 'gameplay',
            allowedChords: _songAllowedChords
          });
          matched = ver.matched;
        }

        if (matched) {
          awardValidMicHit(gItem.note, gItem.hitSongTime, gItem.strum, gItem.isSingleString);
        } else if (nowPerf >= gItem.expiresAt) {
          finalizeWrongMicNote(gItem.note, gItem.playedLabel, gItem.isSingleString);
        } else {
          remaining.push(gItem);
        }
      }
      _graceMicNotes = remaining;
    }

    // 2. Kontinuální záložní uznání pro měkké údery (↑) nebo lehké přechody bez ostré špičky onsetu
    if (rms >= 0.0085 && frame.chord && frame.chord.features) {
      const sinceLastHitMs = nowPerf - _lastMicHitAt;
      for (const note of _noteTrack) {
        if (note.hit || note.judgement || note._pendingMic) continue;
        // Necháme ostrý onset mít přednost před zásahovou čárou; jakmile je nota v těsném okolí čáry
        // nebo těsně za ní, pomůžeme kontinuálním odposlechem
        const signedDt = _songTime - note.time;
        if (signedDt < -0.14 || signedDt > 0.36) continue;

        const isSingleString = note.singleStringNum != null;
        let matched = false;
        if (isSingleString) {
          matched = evaluateSingleStringMicHit(note, { pitch: frame.pitch, chordDetection: frame.chord }).matched;
        } else {
          const ver = AudioEngine.verifyExpectedChord(note.chord, frame.chord, {
            capo: _capo,
            mode: 'gameplay',
            allowedChords: _songAllowedChords
          });
          matched = ver.matched;
        }

        if (!matched) break;

        // U stejného opakovaného akordu vyžaduj alespoň mírné nové rozezvučení (dip + 10% nárůst),
        // aby jeden dlouhý dozvuk bez hraní automaticky neuznal 4 noty po sobě.
        // U změny akordu (nebo první noty) uznej okamžitě!
        const isChordChange = !_lastMicHitChord || _lastMicHitChord !== note.chord;
        const hadGentleReStrum = (rms >= _minRmsSinceLastHit * 1.10) && sinceLastHitMs >= 140;
        if (isChordChange || hadGentleReStrum) {
          const syntheticStrum = {
            direction: 'unknown',
            directionConfidence: 0,
            chordDetection: frame.chord,
            pitch: frame.pitch
          };
          awardValidMicHit(note, _songTime, syntheticStrum, isSingleString);
        }
        break;
      }
    }
  }

  function handleMicOnset(onset) {
    if (!_playing || _paused || !_micEnabled) return;
    if (_songTime < -MIC_GOOD_WINDOW) return;

    const now = performance.now();
    const lagSec = Math.max(0, (now - onset.compensatedAt) / 1000) * _tempo;
    const hitSongTime = _songTime - lagSec;

    // Najdi nejbližší neodehranou notu v okně pro živou kytaru
    let closest = null;
    let closestDt = Infinity;
    for (const note of _noteTrack) {
      if (note.hit || note.judgement || note._pendingMic) continue;
      const absDt = Math.abs(note.time - hitSongTime);
      if (absDt <= MIC_GOOD_WINDOW && absDt < closestDt) {
        closestDt = absDt;
        closest = note;
      }
    }

    if (!closest) return;

    closest._pendingMic = true;
    _pendingMicNotes.push({
      note: closest,
      onsetAt: onset.timestamp,
      hitSongTime
    });
  }

  function handleMicStrum(strum) {
    if (!_micEnabled || !strum) return;

    // Aktualizuj live indikátor směru úderu v HUD/footeru
    if (strum.direction === 'down' || strum.direction === 'up') {
      _liveMicState.lastDir = strum.direction;
      _liveMicState.lastDirAt = performance.now();
      const dirEl = document.getElementById('player-mic-dir');
      if (dirEl) {
        dirEl.textContent = strum.direction === 'down' ? '↓ Dolů' : '↑ Nahoru';
        dirEl.className = `player-mic-dir is-${strum.direction}`;
      }
    }

    if (!_playing || _paused) return;

    // Najdi spárovanou pending notu podle onsetAt
    let pendingIdx = _pendingMicNotes.findIndex(p => Math.abs(p.onsetAt - strum.onsetAt) < 35);
    let pending = pendingIdx >= 0 ? _pendingMicNotes.splice(pendingIdx, 1)[0] : null;

    if (!pending) {
      // Záložní spárování, pokud onset přišel těsně na okraji
      const now = performance.now();
      const lagSec = Math.max(0, (now - strum.compensatedAt) / 1000) * _tempo;
      const hitSongTime = _songTime - lagSec;
      let closest = null;
      let closestDt = Infinity;
      for (const note of _noteTrack) {
        if (note.hit || note.judgement || note._pendingMic) continue;
        const absDt = Math.abs(note.time - hitSongTime);
        if (absDt <= MIC_GOOD_WINDOW && absDt < closestDt) {
          closestDt = absDt;
          closest = note;
        }
      }
      if (!closest) return;
      pending = { note: closest, onsetAt: strum.onsetAt, hitSongTime };
    }

    evaluateMicNoteHit(pending.note, pending.hitSongTime, strum);
  }

  function evaluateSingleStringMicHit(note, strum) {
    if (typeof AudioEngine === 'undefined') return { matched: true, playedLabel: null };
    const stringNum = note.singleStringNum; // 1 = e, 6 = E
    const fret = note.singleFret || 0;
    const openIdx = 6 - stringNum; // 0 = E2, 5 = E4
    const targetMidi = AudioEngine.OPEN_STRINGS_MIDI[openIdx] + fret + _capo;
    const targetPc = targetMidi % 12;

    // 1. Monofonní pitch kontrola (tolerantnější vůči vibratu a slabšímu signálu)
    if (strum.pitch && strum.pitch.clarity >= 0.55) {
      const midiDiff = Math.abs(strum.pitch.midi - targetMidi);
      const pcMatch = ((strum.pitch.midi % 12) + 12) % 12 === targetPc;
      if (midiDiff <= 1 || pcMatch) {
        return { matched: true, playedLabel: strum.pitch.note };
      }
      return { matched: false, playedLabel: strum.pitch.note };
    }

    // 2. Fallback na spektrální přítomnost cílového tónu (pokud zní dozvuk předchozích strun)
    if (strum.chordDetection && strum.chordDetection.features && strum.chordDetection.features.chromaDisplay) {
      const strength = strum.chordDetection.features.chromaDisplay[targetPc] || 0;
      if (strength >= 0.24) {
        return { matched: true, playedLabel: AudioEngine.noteLabel(targetMidi, true) };
      }
    }
    return { matched: false, playedLabel: null };
  }

  function finalizeWrongMicNote(note, playedLabel, isSingleString) {
    delete note._pendingMic;
    if (note.hit || note.judgement) return;

    note.hit = true;
    note.judgement = 'wrong_chord';
    _missCount++;
    _wrongChordCount++;
    _combo = 0;
    _lastMicHitChord = null;
    _mistakes.push({
      chord: note.chord,
      playedChord: playedLabel,
      time: note.time,
      type: 'wrong_chord',
    });

    const msg = isSingleString
      ? (playedLabel ? `Špatný tón · ${playedLabel}` : 'Nečistý tón')
      : (playedLabel ? `Jiný akord · ${playedLabel} → ${note.chord}` : `Nečistý akord · ${note.chord}`);
    spawnFeedback(msg, '#EF4444', 'miss');
    triggerHitVisual('#EF4444', 'miss', note.frets);
  }

  function awardValidMicHit(note, hitSongTime, strum, isSingleString) {
    delete note._pendingMic;
    if (note.hit || note.judgement) return;

    const signedDt = hitSongTime - note.time;
    const absDt = Math.abs(signedDt);
    const isPerfectTiming = absDt <= MIC_PERFECT_WINDOW;

    _lastMicHitChord = note.chord;
    _lastMicHitAt = performance.now();
    _minRmsSinceLastHit = _liveMicState.rms || 0.01;

    // Ověření směru úderu (↓ / ↑) u plných akordových úderů — vyšší práh jistoty proti šumu místnosti
    const expectedDir = note.direction;
    const detectedDir = strum ? strum.direction : 'unknown';
    const dirConf = (strum && strum.directionConfidence) || 0;
    const hasReliableDir = !isSingleString && (detectedDir === 'down' || detectedDir === 'up') && dirConf >= 0.42;
    const dirMatched = hasReliableDir && detectedDir === expectedDir;
    const dirClearlyWrong = !isSingleString && (detectedDir === 'down' || detectedDir === 'up') && detectedDir !== expectedDir && dirConf >= 0.58;

    if (hasReliableDir) {
      _dirEvaluatedCount++;
      if (dirMatched) _rightDirCount++;
      else if (dirClearlyWrong) _wrongDirCount++;
    }

    note.hit = true;
    note.matchedDirection = dirMatched;

    if (dirClearlyWrong) {
      if (_strictDirection) {
        note.judgement = 'wrong_dir';
        _missCount++;
        _combo = 0;
        _mistakes.push({
          chord: note.chord,
          expectedDir,
          detectedDir,
          time: note.time,
          type: 'wrong_dir',
        });
        spawnFeedback(`Špatný směr · ${note.arrow}`, '#F59E0B', 'warn');
      } else {
        note.judgement = 'good';
        _goodCount++;
        _combo++;
        _score += 45 * (1 + Math.floor(_combo / 10));
        spawnFeedback(`Dobře · ${note.chord}`, '#38BDF8', 'good');
      }
      triggerHitVisual(note.judgement === 'wrong_dir' ? '#F59E0B' : '#38BDF8', note.judgement === 'wrong_dir' ? 'warn' : 'good', note.frets);
      if (_combo > _maxCombo) _maxCombo = _combo;
      return;
    }

    if (isPerfectTiming) {
      note.judgement = 'perfect';
      _perfectCount++;
      _combo++;
      const dirBonus = dirMatched ? 50 : 0;
      _score += (100 + dirBonus) * (1 + Math.floor(_combo / 10));
      const fbText = dirMatched
        ? `Perfektní · ${note.chord} ${note.arrow}`
        : `Perfektní · ${note.chord}`;
      spawnFeedback(fbText, '#10B981', 'perfect');
      triggerHitVisual('#10B981', 'perfect', note.frets);
    } else {
      note.judgement = 'good';
      _goodCount++;
      _combo++;
      const dirBonus = dirMatched ? 25 : 0;
      _score += (50 + dirBonus) * (1 + Math.floor(_combo / 10));
      const timingHint = absDt > 0.28 ? (signedDt < 0 ? ' (brzy)' : ' (pozdě)') : '';
      spawnFeedback(`Dobře · ${note.chord}${timingHint}`, '#38BDF8', 'good');
      triggerHitVisual('#38BDF8', 'good', note.frets);
    }

    if (_combo > _maxCombo) _maxCombo = _combo;
  }

  function evaluateMicNoteHit(note, hitSongTime, strum) {
    if (note.hit || note.judgement) {
      delete note._pendingMic;
      return;
    }

    // 1. Ověření správnosti tónů / akordu s herní tolerancí
    const isSingleString = note.singleStringNum != null;
    let pitchMatched = false;
    let playedLabel = null;

    if (isSingleString) {
      const res = evaluateSingleStringMicHit(note, strum);
      pitchMatched = res.matched;
      playedLabel = res.playedLabel;
    } else if (typeof AudioEngine !== 'undefined') {
      const verOpts = { capo: _capo, mode: 'gameplay', allowedChords: _songAllowedChords };
      const ver = AudioEngine.verifyExpectedChord(note.chord, strum.chordDetection, verOpts);
      pitchMatched = ver.matched;
      playedLabel = ver.playedChord;

      // Pokud sustain snímek v 88ms byl ještě těsně v náběhu, zkontroluj i nejčerstvější chord z enginu
      if (!pitchMatched) {
        const latest = AudioEngine.getLatest();
        if (latest && latest.chord) {
          const ver2 = AudioEngine.verifyExpectedChord(note.chord, latest.chord, verOpts);
          if (ver2.matched) {
            pitchMatched = true;
            playedLabel = ver2.playedChord;
          }
        }
      }
    }

    // 2. Pokud v 88ms ještě doznívá předchozí akord, dej notě krátké grace okno (170ms) na ustálení FFT
    if (!pitchMatched) {
      if (_playing && !_paused && !_graceMicNotes.some(g => g.note === note)) {
        note._pendingMic = true;
        _graceMicNotes.push({
          note,
          hitSongTime,
          strum,
          playedLabel,
          isSingleString,
          expiresAt: performance.now() + MIC_GRACE_SETTLE_MS
        });
        return;
      }
      finalizeWrongMicNote(note, playedLabel, isSingleString);
      return;
    }

    // 3. Započítej platný úder
    awardValidMicHit(note, hitSongTime, strum, isSingleString);
  }

  function subscribeMic() {
    if (typeof AudioEngine === 'undefined') return;
    unsubscribeMic();
    _unsubMicFrame = AudioEngine.on('frame', handleMicFrame);
    _unsubMicOnset = AudioEngine.on('onset', handleMicOnset);
    _unsubMicStrum = AudioEngine.on('strum', handleMicStrum);
    _unsubMicState = AudioEngine.on('state', (st) => {
      if (!st.running && !st.starting) {
        _micEnabled = false;
      }
      if (_onMicStateChange) _onMicStateChange(st);
    });
  }

  function unsubscribeMic() {
    if (_unsubMicFrame) { _unsubMicFrame(); _unsubMicFrame = null; }
    if (_unsubMicOnset) { _unsubMicOnset(); _unsubMicOnset = null; }
    if (_unsubMicStrum) { _unsubMicStrum(); _unsubMicStrum = null; }
    if (_unsubMicState) { _unsubMicState(); _unsubMicState = null; }
  }

  async function enableMicrophone() {
    if (typeof AudioEngine === 'undefined') return false;
    subscribeMic();
    updateMicRefractory();
    const ok = await AudioEngine.start('song_player');
    _micEnabled = !!ok;
    if (_onMicStateChange) _onMicStateChange({ running: _micEnabled, starting: false });
    return _micEnabled;
  }

  function disableMicrophone() {
    _micEnabled = false;
    _pendingMicNotes.forEach(p => { if (p.note) delete p.note._pendingMic; });
    _pendingMicNotes = [];
    _graceMicNotes.forEach(g => { if (g.note) delete g.note._pendingMic; });
    _graceMicNotes = [];
    _lastMicHitChord = null;
    _lastMicHitAt = 0;
    _minRmsSinceLastHit = 1;
    _liveMicState = { rms: 0, heardChord: null, heardNote: null, heardConf: 0, lastDir: null, lastDirAt: 0 };
    unsubscribeMic();
    if (typeof AudioEngine !== 'undefined') {
      AudioEngine.stop('song_player');
    }
    if (_onMicStateChange) _onMicStateChange({ running: false, starting: false });
  }

  async function toggleMicrophone() {
    if (_micEnabled) {
      disableMicrophone();
      return false;
    }
    return await enableMicrophone();
  }

  function setStrictDirection(strict) {
    _strictDirection = !!strict;
  }

  function setMicLatency(ms) {
    if (typeof AudioEngine !== 'undefined') {
      AudioEngine.setLatencyCompensation(ms);
    }
  }

  function setOnMicStateChange(cb) {
    _onMicStateChange = cb || null;
  }

  function spawnFeedback(text, color, kind = 'perfect') {
    const nowSec = performance.now() / 1000;
    const textColors = {
      perfect: '#6ED49B',
      good: '#7DD3FC',
      warn: '#F2C15A',
      miss: '#F48882',
    };

    if (
      _activeFeedback &&
      _activeFeedback.kind === kind &&
      _activeFeedback.text === text &&
      nowSec - _activeFeedback.spawnTime < 1.25
    ) {
      _activeFeedback.count += 1;
      _activeFeedback.spawnTime = nowSec;
      return;
    }

    _activeFeedback = {
      text,
      color,
      textColor: textColors[kind] || '#F7EFE0',
      kind,
      count: 1,
      spawnTime: nowSec,
    };
  }

  function triggerHitVisual(color, kind, frets = null) {
    const nowSec = performance.now() / 1000;
    _hitLineFlash = { color, kind, frets, spawnTime: nowSec };
    if (kind !== 'miss') {
      _hitRipples.push({ color, frets, spawn: nowSec });
      if (_hitRipples.length > 2) _hitRipples.shift();
    }
  }

  // ── Song Lifecycle ───────────────────────────────────────────────────
  function startSong(song, onFinishCb) {
    if (_playing) stopSong();

    _song = song;
    const patternId = song.customStrummingPattern
      ? 'song_custom'
      : (song.strummingPattern || _currentPatternId || 'camp');
    _currentPatternId = patternId;

    _noteTrack = generateNoteTrack(song, patternId);
    _songAllowedChords = [...new Set(_noteTrack.map(n => n.chord).filter(Boolean))];
    _songTime = -3.0; // 3-second animated countdown
    _score = 0;
    _combo = 0;
    _maxCombo = 0;
    _perfectCount = 0;
    _goodCount = 0;
    _missCount = 0;
    _wrongChordCount = 0;
    _wrongDirCount = 0;
    _rightDirCount = 0;
    _dirEvaluatedCount = 0;
    _pendingMicNotes = [];
    _graceMicNotes = [];
    _lastMicHitChord = null;
    _lastMicHitAt = 0;
    _minRmsSinceLastHit = 1;
    _mistakes = [];
    _activeFeedback = null;
    _hitLineFlash = null;
    _hitRipples = [];
    _lastClickBeat = -999;
    _lastRibbonSlotIdx = -1;
    _playing = true;
    _paused = false;
    _onFinish = onFinishCb || null;

    updateMicRefractory();

    cacheHudEls();
    updateHTMLHUD();

    if (typeof AudioSynth !== 'undefined') AudioSynth.ensureContext();

    _lastFrameTime = performance.now();
    _animId = requestAnimationFrame(gameLoop);

    window.removeEventListener('keydown', _keyHandler);
    window.addEventListener('keydown', _keyHandler);
  }

  function stopSong() {
    _playing = false;
    _paused = false;
    if (_animId) cancelAnimationFrame(_animId);
    _animId = null;
    window.removeEventListener('keydown', _keyHandler);
  }

  function pauseSong() {
    _paused = !_paused;
    return _paused;
  }

  function finishSong() {
    stopSong();

    const totalNotes = _noteTrack.length;
    const hitNotes = _perfectCount + _goodCount;
    const accuracy = totalNotes > 0 ? Math.round((hitNotes / totalNotes) * 100) : 0;
    const directionAccuracy = _dirEvaluatedCount > 0
      ? Math.round((_rightDirCount / _dirEvaluatedCount) * 100)
      : null;

    const result = {
      song: _song,
      score: _score,
      accuracy,
      perfectCount: _perfectCount,
      goodCount: _goodCount,
      missCount: _missCount,
      wrongChordCount: _wrongChordCount,
      wrongDirCount: _wrongDirCount,
      rightDirCount: _rightDirCount,
      dirEvaluatedCount: _dirEvaluatedCount,
      directionAccuracy,
      micEnabled: _micEnabled,
      maxCombo: _maxCombo,
      totalNotes,
      mistakes: [..._mistakes],
      patternId: _currentPatternId,
    };

    // Detailed per-chord breakdown for feedback
    const chordStats = {};
    for (const note of _noteTrack) {
      const c = note.chord || 'Základ';
      if (!chordStats[c]) {
        chordStats[c] = { chord: c, total: 0, hit: 0, perfect: 0, good: 0, miss: 0 };
      }
      chordStats[c].total++;
      if (note.judgement === 'perfect') {
        chordStats[c].perfect++;
        chordStats[c].hit++;
      } else if (note.judgement === 'good') {
        chordStats[c].good++;
        chordStats[c].hit++;
      } else if (note.judgement === 'miss') {
        chordStats[c].miss++;
      }
    }

    const chordBreakdown = Object.values(chordStats).map(s => ({
      ...s,
      accuracy: s.total > 0 ? Math.round((s.hit / s.total) * 100) : 0
    }));

    result.chordBreakdown = chordBreakdown;
    saveMistakes(result.mistakes);

    if (_onFinish) _onFinish(result);
  }

  // ── Strumming Pattern Switcher ────────────────────────────────────────
  function setStrummingPattern(patternId) {
    const isCustom = (patternId === 'song_custom' && _song && _song.customStrummingPattern);
    if (!STRUMMING_PATTERNS[patternId] && !isCustom) return;
    _currentPatternId = patternId;

    if (_song) {
      // Regenerate note track on the fly
      _noteTrack = generateNoteTrack(_song, patternId);
    }
  }

  function getStrummingPattern() {
    return _currentPatternId;
  }

  function getStrummingPatterns() {
    return STRUMMING_PATTERNS;
  }

  // ── Tempo & Metronome Controls ───────────────────────────────────────
  function setTempo(t) {
    _tempo = Math.max(0.25, Math.min(2.0, t));
    updateMicRefractory();
  }
  function getTempo() { return _tempo; }

  function setMetronome(enabled) {
    _metronomeEnabled = !!enabled;
  }

  function setSoundEnabled(enabled) {
    _soundEnabled = !!enabled;
  }

  // ── Mistake Persistence ──────────────────────────────────────────────
  function saveMistakes(newMistakes) {
    if (!newMistakes || newMistakes.length === 0) return;
    try {
      const existing = JSON.parse(localStorage.getItem('melodrio_mistakes') || '[]');
      for (const m of newMistakes) {
        if (!m.chord) continue;
        const found = existing.find(e => e.chord === m.chord);
        if (found) {
          found.count = (found.count || 1) + 1;
          found.lastSong = _song ? _song.title : '';
        } else {
          existing.push({
            chord: m.chord,
            count: 1,
            type: m.type,
            lastSong: _song ? _song.title : '',
          });
        }
      }
      localStorage.setItem('melodrio_mistakes', JSON.stringify(existing));
    } catch (e) { /* ignore */ }
  }

  function getMistakes() {
    try {
      return JSON.parse(localStorage.getItem('melodrio_mistakes') || '[]');
    } catch (e) { return []; }
  }

  function clearMistakes() {
    localStorage.removeItem('melodrio_mistakes');
  }

  // ── Keyboard Handler ─────────────────────────────────────────────────
  function _keyHandler(e) {
    if (!_playing) return;

    if (e.code === 'Space') {
      e.preventDefault();
      hitNote('strum', 0);
    } else if (e.code === 'ArrowDown' || e.code === 'KeyJ' || e.code === 'KeyD') {
      e.preventDefault();
      hitNote('down', 0); // Down stroke
    } else if (e.code === 'ArrowUp' || e.code === 'KeyK' || e.code === 'KeyU') {
      e.preventDefault();
      hitNote('up', 0); // Up stroke
    } else if (e.key >= '1' && e.key <= '6') {
      e.preventDefault();
      hitNote('string', parseInt(e.key, 10));
    } else if (e.code === 'Escape') {
      if (typeof App !== 'undefined' && typeof App.closeSongPlayer === 'function') {
        App.closeSongPlayer();
      } else {
        stopSong();
      }
    } else if (e.key === 'p' || e.key === 'P') {
      if (typeof App !== 'undefined' && typeof App.togglePlayerPause === 'function') {
        App.togglePlayerPause();
      } else {
        pauseSong();
      }
    }
  }

  // ── Cleanup ──────────────────────────────────────────────────────────
  function destroy() {
    stopSong();
    disableMicrophone();
    if (_resizeObserver) {
      _resizeObserver.disconnect();
      _resizeObserver = null;
    }
    if (_canvas && _canvas.parentNode) {
      _canvas.parentNode.removeChild(_canvas);
    }
    window.removeEventListener('resize', resizeCanvas);
    window.removeEventListener('orientationchange', resizeCanvas);
    document.removeEventListener('fullscreenchange', resizeCanvas);
    window.removeEventListener('keydown', _keyHandler);
    _canvas = null;
    _ctxDraw = null;
    _container = null;
    _viewW = 0;
    _viewH = 0;
    _hudEls = null;
  }

  // ── Public API ───────────────────────────────────────────────────────
  return {
    initCanvas,
    resizeCanvas,
    startSong,
    stopSong,
    pauseSong,
    finishSong,
    setTempo,
    getTempo,
    setMetronome,
    isMetronomeEnabled: () => _metronomeEnabled,
    setSoundEnabled,
    isSoundEnabled: () => _soundEnabled,
    setStrummingPattern,
    getStrummingPattern,
    getStrummingPatterns,
    hitNote,
    enableMicrophone,
    disableMicrophone,
    toggleMicrophone,
    isMicEnabled: () => _micEnabled,
    setStrictDirection,
    setMicLatency,
    setOnMicStateChange,
    getMistakes,
    clearMistakes,
    destroy,
    isPlaying: () => _playing,
    isPaused: () => _paused,
    getScore: () => _score,
    _evaluateMicNoteHit: evaluateMicNoteHit,
  };
})();
