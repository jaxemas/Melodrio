/**
 * Melodrio — Live Chromatic Tuner & Polyphonic Chord Recognizer
 * ---------------------------------------------------------------
 * Mikrofonní ladička s dvěma režimy napojenými na sdílený AudioEngine:
 *  1. Ladění strun (1 tón): obloukový ukazatel v centech (-50 … +50),
 *     zelené pásmo přesného naladění, historie kolísání, zacílení struny (E-A-D-G-H-E),
 *     ochrana proti oktávovým skokům na hlubokém E2.
 *  2. Rozpoznávání akordů (více tónů najednou): polyfonní 12tónový chromagram,
 *     rozpoznání všech akordů knihovny (včetně dur/moll/7/sus/barré), detekce
 *     basového tónu, cílený test čistoty akordu a detekce směru úderu (↓ / ↑).
 */

const Tuner = (() => {
  'use strict';

  const A4 = 440;
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B', 'H'];
  const TUNING_STORAGE_KEY = 'melodrio_tuner_tuning';
  const STANDARD_MIDIS = [40, 45, 50, 55, 59, 64]; // struny 6 → 1

  function buildTuningStrings(midis) {
    return midis.map((midi, idx) => {
      const num = 6 - idx;
      const name = NOTE_NAMES[((midi % 12) + 12) % 12];
      const octave = Math.floor(midi / 12) - 1;
      const freq = A4 * Math.pow(2, (midi - 69) / 12);
      const shift = midi - STANDARD_MIDIS[idx];
      return {
        num,
        name,
        octave,
        midi,
        freq,
        label: `${name}${octave}`,
        shift
      };
    });
  }

  const TUNINGS = [
    {
      id: 'standard',
      name: 'Standard',
      fullName: 'Standardní ladění',
      pattern: 'E–A–D–G–H–e',
      description: 'Klasické kytarové ladění pro většinu písní a lekcí.',
      strings: buildTuningStrings([40, 45, 50, 55, 59, 64])
    },
    {
      id: 'drop_d',
      name: 'Drop D',
      fullName: 'Drop D',
      pattern: 'D–A–D–G–H–e',
      description: '6. struna podladěná o celý tón (E → D). Hluboký bas pro Everlong (Acoustic) i moderní folk.',
      strings: buildTuningStrings([38, 45, 50, 55, 59, 64])
    },
    {
      id: 'eb_standard',
      name: '½ tónu níž (Eb)',
      fullName: 'Eb Standard (½ tónu níž)',
      pattern: 'D#–G#–C#–F#–B–d#',
      description: 'Všechny struny o půltón níž. Měkčí dohmat a příjemnější tónina pro zpěv (Nirvana, Green Day).',
      strings: buildTuningStrings([39, 44, 49, 54, 58, 63])
    },
    {
      id: 'dadgad',
      name: 'DADGAD',
      fullName: 'DADGAD',
      pattern: 'D–A–D–G–A–d',
      description: 'Akustické a keltské fingerstyle ladění (6., 2. a 1. struna o tón níž).',
      strings: buildTuningStrings([38, 45, 50, 55, 57, 62])
    },
    {
      id: 'open_g',
      name: 'Open G',
      fullName: 'Open G',
      pattern: 'D–G–D–G–H–d',
      description: 'Prázdné struny zní jako akord G dur — skvělé pro blues, folk a slide kytaru.',
      strings: buildTuningStrings([38, 43, 50, 55, 59, 62])
    }
  ];

  function loadSavedTuningId() {
    try {
      const saved = localStorage.getItem(TUNING_STORAGE_KEY);
      if (saved && TUNINGS.some(t => t.id === saved)) return saved;
    } catch (e) { /* ignore storage errors */ }
    return 'standard';
  }

  let _tuningId = loadSavedTuningId();

  function getActiveTuning() {
    return TUNINGS.find(t => t.id === _tuningId) || TUNINGS[0];
  }

  function getActiveStrings() {
    return getActiveTuning().strings;
  }

  function formatShiftBadge(shift) {
    if (!shift) return '';
    if (shift === -1) return '−½ tónu';
    if (shift === -2) return '−1 tón';
    if (shift === 1) return '+½ tónu';
    if (shift === 2) return '+1 tón';
    return shift < 0 ? `${shift} půlt.` : `+${shift} půlt.`;
  }

  function renderStringsButtonsHtml() {
    return getActiveStrings().map(st => {
      const badge = formatShiftBadge(st.shift);
      const shiftHint = badge ? ` (${badge} oproti Standardu)` : '';
      return `
        <button type="button" class="tuner-string-btn${st.shift ? ' is-altered' : ''}" id="tuner-string-${st.num}" onclick="Tuner.selectString(${st.num})" title="${st.num}. struna – ${st.label} (${st.freq.toFixed(2)} Hz)${shiftHint}">
          ${badge ? `<span class="tuner-string-shift">${badge}</span>` : ''}
          <strong style="font-size: 1.05rem;">${st.name}<span class="tuner-string-oct">${st.octave}</span></strong>
          <span class="tuner-string-freq">${st.num}. · ${st.freq.toFixed(1)} Hz</span>
        </button>
      `;
    }).join('');
  }

  const QUICK_CHORDS = ['Em', 'Am', 'Dm', 'C', 'G', 'D', 'E', 'A', 'F', 'B7', 'Em7', 'Cadd9'];

  const IN_TUNE_CENTS = 5;
  const CLOSE_CENTS = 15;
  const GAUGE_MAX_CENTS = 50;
  const MIN_CLARITY = 0.72;
  const NOTE_START_FRAMES = 2;
  const NOTE_SWITCH_FRAMES = 3;
  const NOTE_HYSTERESIS_CENTS = 58;
  const FREQ_SMOOTHING = 0.36;
  const SIGNAL_HOLD_MS = 850;
  const CHORD_HOLD_MS = 1400;
  const HISTORY_LEN = 170;
  const HISTORY_RANGE = 50;

  const COLORS = {
    green: '#2E8B57',
    greenSoft: 'rgba(46, 139, 87, 0.45)',
    greenGlow: 'rgba(46, 139, 87, 0.14)',
    blue: '#4A3A2E',
    blueSoft: 'rgba(74, 58, 46, 0.35)',
    amber: '#C98A1A',
    red: '#C94722',
    text: '#241A14',
    muted: '#6E5A49',
    panel: '#F6ECD8',
    panel2: '#FAF3E3'
  };

  // ── DOM / canvas state ─────────────────────────────────────────────
  let _container = null;
  let _els = {};
  let _gauge = null;
  let _gCtx = null;
  let _historyCanvas = null;
  let _hCtx = null;
  let _resizeObserver = null;
  let _gaugeW = 0;
  let _gaugeH = 0;
  let _histW = 0;
  let _histH = 0;
  let _dpr = 1;

  // ── Mode & Engine subscriptions ────────────────────────────────────
  let _mode = 'note'; // 'note' | 'chord'
  let _unsubFrame = null;
  let _unsubStrum = null;
  let _unsubState = null;
  let _unsubCal = null;

  let _running = false;
  let _starting = false;
  let _raf = 0;
  let _lastFrame = 0;
  let _lastSignalAt = 0;
  let _freqSmooth = 0;
  let _pendingMidi = null;
  let _pendingFrames = 0;

  // Monophonic tuner state
  let _target = null;
  let _hasSignal = false;
  let _freq = 0;
  let _cents = 0;
  let _displayCents = 0;
  let _detectedMidi = null;
  let _noteMidi = null;
  let _clarity = 0;
  let _inputRms = 0;
  let _history = [];
  let _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };

  // Polyphonic chord recognition state
  let _targetChord = null; // null = AUTO, or chord name e.g. 'Em'
  let _detectedChord = null;
  let _chordConfidence = 0;
  let _chordCandidates = [];
  let _chromaDisplay = new Float32Array(12);
  let _activePitchClasses = [];
  let _bassPc = -1;
  let _lastChordAt = 0;
  let _chordVoteBuf = []; // temporal majority vote for rock-solid display
  let _lastStrumDir = null;
  let _lastStrumConf = 0;
  let _lastStrumAt = 0;
  let _chordMatchVerified = false;

  let _refOsc = null;
  let _refGain = null;
  let _refCtx = null;

  // ── Helpers ────────────────────────────────────────────────────────
  function midiToFreq(midi) {
    return A4 * Math.pow(2, (midi - 69) / 12);
  }

  function noteName(midi) {
    return NOTE_NAMES[((midi % 12) + 12) % 12];
  }

  function noteOctave(midi) {
    return Math.floor(midi / 12) - 1;
  }

  function noteLabel(midi) {
    return `${noteName(midi)}${noteOctave(midi)}`;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function snap(v) {
    return Math.round(v * _dpr) / _dpr;
  }

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function resetDetectionState() {
    _hasSignal = false;
    _freq = 0;
    _cents = 0;
    _displayCents = 0;
    _detectedMidi = null;
    _noteMidi = _target ? _target.midi : null;
    _clarity = 0;
    _inputRms = 0;
    _freqSmooth = 0;
    _pendingMidi = null;
    _pendingFrames = 0;
    _history = [];

    _detectedChord = null;
    _chordConfidence = 0;
    _chordCandidates = [];
    _chromaDisplay = new Float32Array(12);
    _activePitchClasses = [];
    _bassPc = -1;
    _lastChordAt = 0;
    _chordVoteBuf = [];
    _lastStrumDir = null;
    _lastStrumConf = 0;
    _lastStrumAt = 0;
    _chordMatchVerified = false;
  }

  // ── Engine Frame & Strum Handlers ──────────────────────────────────
  function handleEngineState(state) {
    _running = !!state.running;
    _starting = !!state.starting;
    if (state.error) {
      setStatusError(state.error);
    }
    updateMicUI();
    if (!_running && !_starting) {
      resetDetectionState();
      _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };
      updateReadouts(true);
      updateChordUI();
      drawGauge();
      drawHistory();
    } else if (_running) {
      _lastFrame = 0;
      _lastSignalAt = performance.now();
      if (!_raf) _raf = requestAnimationFrame(loop);
    }
  }

  function handleEngineFrame(frame) {
    if (!_running) return;
    const now = frame.timestamp || performance.now();
    _inputRms = frame.fastRms || frame.rms || 0;

    // 1. Monophonic pitch update
    const p = frame.pitch;
    if (p && p.clarity >= MIN_CLARITY) {
      _lastSignalAt = now;
      applyDetection(p, now);
    } else {
      _pendingMidi = null;
      _pendingFrames = 0;
      if (now - _lastSignalAt > SIGNAL_HOLD_MS) {
        _hasSignal = false;
        _freqSmooth = 0;
      }
    }

    // 2. Polyphonic chord update
    const c = frame.chord;
    if (c && c.features) {
      // Smooth chroma display bars for responsive but non-flickering animation
      const src = c.features.chromaDisplay;
      for (let i = 0; i < 12; i++) {
        const targetVal = src ? (src[i] || 0) : 0;
        _chromaDisplay[i] = _chromaDisplay[i] * 0.45 + targetVal * 0.55;
      }
      _activePitchClasses = c.features.activePitchClasses || [];
      _bassPc = c.features.bassPc != null ? c.features.bassPc : -1;

      if (c.chord && c.confidence >= 0.48) {
        _lastChordAt = now;
        _chordVoteBuf.push({ chord: c.chord, conf: c.confidence, at: now });
        // Keep last 4 readings (~200 ms)
        while (_chordVoteBuf.length > 4) _chordVoteBuf.shift();

        // Weighted majority vote across recent frames
        const tally = {};
        let bestName = c.chord;
        let bestWeight = -1;
        for (const v of _chordVoteBuf) {
          if (now - v.at > 450) continue;
          tally[v.chord] = (tally[v.chord] || 0) + v.conf;
          if (tally[v.chord] > bestWeight) {
            bestWeight = tally[v.chord];
            bestName = v.chord;
          }
        }

        _detectedChord = bestName;
        _chordConfidence = c.confidence;
        _chordCandidates = c.candidates || [];

        if (_targetChord && typeof AudioEngine !== 'undefined') {
          const ver = AudioEngine.verifyExpectedChord(_targetChord, c);
          _chordMatchVerified = ver.matched;
        } else {
          _chordMatchVerified = false;
        }
      } else if (now - _lastChordAt > CHORD_HOLD_MS) {
        _detectedChord = null;
        _chordConfidence = 0;
        _chordCandidates = [];
        _chordVoteBuf = [];
        _chordMatchVerified = false;
      }
    }
  }

  function handleEngineStrum(strum) {
    if (!_running || !strum) return;
    _lastStrumAt = strum.evaluatedAt || performance.now();
    _lastStrumDir = strum.direction || 'unknown';
    _lastStrumConf = strum.directionConfidence || 0;

    // Pokud úder vrátil jasný akord v čistém sustainu, okamžitě jej promítni
    if (strum.chord && strum.chordConfidence >= 0.50) {
      _detectedChord = strum.chord;
      _chordConfidence = strum.chordConfidence;
      _chordCandidates = (strum.chordDetection && strum.chordDetection.candidates) || _chordCandidates;
      _lastChordAt = _lastStrumAt;
      if (_targetChord && typeof AudioEngine !== 'undefined' && strum.chordDetection) {
        _chordMatchVerified = AudioEngine.verifyExpectedChord(_targetChord, strum.chordDetection).matched;
      }
    }
  }

  function updateCalibrationUI() {
    const btn = _els.calBtn;
    if (!btn) return;
    const profile = (typeof AudioEngine !== 'undefined' && typeof AudioEngine.getCalibrationProfile === 'function')
      ? AudioEngine.getCalibrationProfile()
      : null;
    btn.classList.toggle('is-calibrated', !!profile);
    if (profile) {
      const qualLabel = profile.quality === 'excellent'
        ? 'Výborné podmínky'
        : profile.quality === 'good'
          ? 'Dobré podmínky'
          : 'Hlučnější místnost';
      btn.title = `Kalibrováno: ${qualLabel} · SNR ${profile.snrDb} dB · citlivost ${profile.sensitivity.toFixed(2)}×`;
      btn.innerHTML = `<span class="tuner-cal-dot" aria-hidden="true"></span><span>Kalibrováno (${profile.sensitivity.toFixed(1)}×)</span>`;
    } else {
      btn.title = 'Změřit hluk v místnosti a nastavit citlivost mikrofonu';
      btn.innerHTML = `<span class="tuner-cal-dot" aria-hidden="true"></span><span>Kalibrovat místnost</span>`;
    }
  }

  function subscribeEngine() {
    if (typeof AudioEngine === 'undefined') return;
    unsubscribeEngine();
    _unsubFrame = AudioEngine.on('frame', handleEngineFrame);
    _unsubStrum = AudioEngine.on('strum', handleEngineStrum);
    _unsubState = AudioEngine.on('state', handleEngineState);
    _unsubCal = AudioEngine.on('calibration', updateCalibrationUI);
  }

  function unsubscribeEngine() {
    if (_unsubFrame) { _unsubFrame(); _unsubFrame = null; }
    if (_unsubStrum) { _unsubStrum(); _unsubStrum = null; }
    if (_unsubState) { _unsubState(); _unsubState = null; }
    if (_unsubCal) { _unsubCal(); _unsubCal = null; }
  }

  // ── Rendering: gauge ───────────────────────────────────────────────
  function resizeCanvases() {
    _dpr = window.devicePixelRatio || 1;

    if (_gauge && _gauge.parentElement) {
      const r = _gauge.parentElement.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        _gaugeW = Math.max(200, Math.round(r.width));
        _gaugeH = Math.max(180, Math.round(r.height));
        const bw = Math.max(1, Math.round(_gaugeW * _dpr));
        const bh = Math.max(1, Math.round(_gaugeH * _dpr));
        if (_gauge.width !== bw || _gauge.height !== bh) {
          _gauge.width = bw;
          _gauge.height = bh;
        }
        _gCtx = _gauge.getContext('2d');
        _gCtx.setTransform(bw / _gaugeW, 0, 0, bh / _gaugeH, 0, 0);
      }
    }

    if (_historyCanvas && _historyCanvas.parentElement) {
      const r = _historyCanvas.parentElement.getBoundingClientRect();
      if (r.width > 10) {
        _histW = Math.max(160, Math.round(r.width));
        _histH = Math.max(48, Math.round(_historyCanvas.getBoundingClientRect().height || 76));
        const bw = Math.max(1, Math.round(_histW * _dpr));
        const bh = Math.max(1, Math.round(_histH * _dpr));
        if (_historyCanvas.width !== bw || _historyCanvas.height !== bh) {
          _historyCanvas.width = bw;
          _historyCanvas.height = bh;
        }
        _hCtx = _historyCanvas.getContext('2d');
        _hCtx.setTransform(bw / _histW, 0, 0, bh / _histH, 0, 0);
      }
    }
  }

  function drawGauge() {
    if (!_gCtx || _mode !== 'note') return;
    const ctx = _gCtx;
    const w = _gaugeW;
    const h = _gaugeH;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.74;
    const R = Math.min(w * 0.43, h * 0.62);
    const span = Math.PI * 0.78;
    const angleFor = (c) => -Math.PI / 2 + (clamp(c, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS) / GAUGE_MAX_CENTS) * (span / 2);

    const inTune = _hasSignal && Math.abs(_cents) <= IN_TUNE_CENTS;
    const close = _hasSignal && Math.abs(_cents) <= CLOSE_CENTS;
    const needleColor = !_hasSignal
      ? '#6E655A'
      : inTune ? COLORS.green : close ? COLORS.amber : COLORS.red;

    // Základní oblouk (archival iron-gall hairline)
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#DDD6C6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, angleFor(-GAUGE_MAX_CENTS), angleFor(GAUGE_MAX_CENTS));
    ctx.stroke();

    // Zelený klín v pásmu ±10 centů (flat matte tint, zero glow)
    ctx.fillStyle = 'rgba(30, 111, 78, 0.10)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, angleFor(-10), angleFor(10));
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = COLORS.green;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, angleFor(-10), angleFor(10));
    ctx.stroke();
    ctx.restore();

    for (let c = -GAUGE_MAX_CENTS; c <= GAUGE_MAX_CENTS; c++) {
      const ang = angleFor(c);
      const isMajor = c % 10 === 0;
      const isMedium = c % 5 === 0;
      const len = isMajor ? 15 : isMedium ? 9 : 4;
      const local = Math.abs(c) <= 10;

      ctx.strokeStyle = local
        ? (isMajor ? COLORS.green : COLORS.greenSoft)
        : (isMajor ? '#241A14' : '#B5A58E');
      ctx.lineWidth = isMajor ? 1.8 : isMedium ? 1.2 : 0.8;
      const outerR = R - 2;
      const innerR = outerR - len;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
      ctx.lineTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
      ctx.stroke();

      if (isMajor) {
        const labelR = R - 32;
        const lx = cx + Math.cos(ang) * labelR;
        const ly = cy + Math.sin(ang) * labelR;
        ctx.fillStyle = local ? COLORS.green : '#5C493A';
        ctx.font = `600 ${Math.round(clamp(R * 0.06, 10, 13))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(c), lx, ly);
      }
    }

    const needleAngle = angleFor(_displayCents);
    const innerR = Math.max(16, R * 0.12);
    const outerR = R - 6;
    ctx.save();
    ctx.strokeStyle = needleColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(needleAngle) * innerR, cy + Math.sin(needleAngle) * innerR);
    ctx.lineTo(cx + Math.cos(needleAngle) * outerR, cy + Math.sin(needleAngle) * outerR);
    ctx.stroke();
    ctx.restore();

    // Středový terč
    const pivotR = Math.max(15, R * 0.105);
    ctx.beginPath();
    ctx.arc(cx, cy, pivotR, 0, Math.PI * 2);
    ctx.fillStyle = inTune ? COLORS.green : '#F6ECD8';
    ctx.fill();
    ctx.strokeStyle = inTune ? COLORS.green : '#241A14';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (inTune) {
      ctx.strokeStyle = '#F6ECD8';
      ctx.lineWidth = Math.max(2.2, pivotR * 0.16);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - pivotR * 0.42, cy + pivotR * 0.02);
      ctx.lineTo(cx - pivotR * 0.08, cy + pivotR * 0.34);
      ctx.lineTo(cx + pivotR * 0.46, cy - pivotR * 0.34);
      ctx.stroke();
    }

    // Cents box
    const boxW = Math.max(68, R * 0.34);
    const boxH = Math.max(38, R * 0.22);
    const boxX = cx + R * 0.52;
    const boxY = cy - boxH / 2 - R * 0.10;
    ctx.fillStyle = '#FFFBF4';
    roundRect(ctx, boxX, boxY, boxW, boxH, 6);
    ctx.fill();
    ctx.strokeStyle = inTune ? COLORS.green : '#B5A58E';
    ctx.lineWidth = 1.4;
    roundRect(ctx, boxX, boxY, boxW, boxH, 6);
    ctx.stroke();

    const centsShown = _hasSignal
      ? Math.round(clamp(_cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS))
      : 0;
    const centsText = _hasSignal ? `${centsShown > 0 ? '+' : ''}${centsShown}¢` : '—';
    ctx.fillStyle = !_hasSignal ? '#6E5A4B' : inTune ? COLORS.green : '#241A14';
    const centsFontSize = Math.round(clamp(boxH * (Math.abs(centsShown) >= 100 ? 0.4 : 0.5), 14, 24));
    ctx.font = `600 ${centsFontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centsText, boxX + boxW / 2, boxY + boxH / 2 + 1);

    const statusY = cy - R * 0.30;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!_hasSignal) {
      ctx.fillStyle = '#6E5A4B';
      ctx.font = `500 ${Math.round(clamp(R * 0.065, 11, 15))}px "JetBrains Mono", monospace`;
      ctx.fillText(_running ? 'POSLOUCHÁM…' : 'MIKROFON VYPNUT', cx, statusY);
    } else {
      ctx.fillStyle = inTune ? COLORS.green : close ? COLORS.amber : COLORS.red;
      ctx.font = `600 ${Math.round(clamp(R * 0.065, 11, 15))}px "JetBrains Mono", monospace`;
      ctx.fillText(inTune ? 'NALADĚNO' : close ? 'DOLAĎ' : (_cents < 0 ? 'NÍZKO' : 'VYSOKO'), cx, statusY);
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

  function drawHistory() {
    if (!_hCtx || _mode !== 'note') return;
    const ctx = _hCtx;
    const w = _histW;
    const h = _histH;
    if (w <= 0 || h <= 0) return;

    ctx.fillStyle = '#F6ECD8';
    ctx.fillRect(0, 0, w, h);

    const plotLeft = 32;
    const plotRight = w - 6;
    const plotW = Math.max(10, plotRight - plotLeft);
    const midY = h / 2;
    const mapY = (c) => midY - (clamp(c, -HISTORY_RANGE, HISTORY_RANGE) / HISTORY_RANGE) * (h / 2 - 12);

    ctx.fillStyle = 'rgba(30, 111, 78, 0.10)';
    ctx.fillRect(plotLeft, mapY(10), plotW, mapY(-10) - mapY(10));

    ctx.lineWidth = 1;
    for (let c = -40; c <= 40; c += 20) {
      const y = snap(mapY(c));
      ctx.strokeStyle = c === 0 ? '#241A14' : '#D9CCB5';
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
    }
    for (let x = plotLeft; x <= plotRight; x += 40) {
      ctx.strokeStyle = '#ECE6D8';
      ctx.beginPath();
      ctx.moveTo(snap(x), 0);
      ctx.lineTo(snap(x), h);
      ctx.stroke();
    }

    ctx.fillStyle = '#6E5A4B';
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('+50', 4, mapY(50));
    ctx.fillText('0', 4, mapY(0));
    ctx.fillText('-50', 4, mapY(-50));

    if (_history.length < 2) return;

    const step = plotW / (HISTORY_LEN - 1);
    const startIdx = HISTORY_LEN - _history.length;
    let started = false;

    ctx.save();
    ctx.strokeStyle = '#C94722';
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();

    for (let i = 0; i < _history.length; i++) {
      const v = _history[i];
      if (v === null) {
        started = false;
        continue;
      }
      const x = snap(plotLeft + (startIdx + i) * step);
      const y = snap(mapY(v));
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // ── Readouts (HTML) ────────────────────────────────────────────────
  function statusFor(cents, hasSignal) {
    if (!hasSignal) return _running ? 'Poslouchám tvůj tón…' : 'Spusť mikrofon a začni ladit';
    if (_target && _noteMidi != null && Math.abs(_noteMidi - _target.midi) > 2) {
      return `Hraješ ${noteLabel(_noteMidi)} – cílem je ${_target.label}`;
    }
    const abs = Math.abs(cents);
    if (abs <= IN_TUNE_CENTS) return 'Přesně naladěno 🎯';
    if (abs <= CLOSE_CENTS) return cents < 0 ? 'Kousek nízko – přitáhni strunu' : 'Kousek vysoko – povol strunu';
    return cents < 0 ? 'Nízko – utáhni strunu' : 'Vysoko – povol strunu';
  }

  function updateReadouts(force = false) {
    const els = _els;

    // Input level meter (společný pro oba režimy)
    if (els.levelFill) {
      const pct = _running ? clamp(Math.round(Math.pow(_inputRms * 10, 0.72) * 100), 0, 100) : 0;
      els.levelFill.style.width = `${pct}%`;
    }

    if (!els.noteName) return;

    const displayMidi = _noteMidi != null ? _noteMidi : (_target ? _target.midi : null);
    const name = displayMidi != null ? noteName(displayMidi) : '–';
    const oct = displayMidi != null ? noteOctave(displayMidi) : '';

    const noteKey = name + '|' + oct;
    if (force || noteKey !== _readoutCache.note) {
      _readoutCache.note = noteKey;
      if (els.noteName) els.noteName.textContent = name;
      if (els.noteOct) els.noteOct.textContent = oct;
      if (els.bigNote) els.bigNote.textContent = name;
    }

    const freqText = _hasSignal ? `${_freq.toFixed(1)} Hz` : (_target ? `${_target.freq.toFixed(2)} Hz` : '— Hz');
    if (force || freqText !== _readoutCache.freq) {
      _readoutCache.freq = freqText;
      setText(els.freq, freqText);
    }

    const status = statusFor(_hasSignal ? _cents : 0, _hasSignal);
    if (force || status !== _readoutCache.status) {
      _readoutCache.status = status;
      setText(els.status, status);
    }

    let band = 'idle';
    if (_hasSignal) {
      const abs = Math.abs(_cents);
      band = abs <= IN_TUNE_CENTS ? 'tuned' : abs <= CLOSE_CENTS ? 'close' : 'off';
    }
    if (force || band !== _readoutCache.band) {
      _readoutCache.band = band;
      if (els.band) {
        els.band.classList.remove('is-idle', 'is-tuned', 'is-close', 'is-off');
        els.band.classList.add('is-' + band);
      }
    }

    const activeStrings = getActiveStrings();
    const activeString = _target ? _target.num : (() => {
      if (!_hasSignal || _noteMidi == null) return null;
      const match = activeStrings.find(s => s.midi === _noteMidi);
      if (match) return match.num;
      const pitchClass = ((_noteMidi % 12) + 12) % 12;
      const sameClass = activeStrings.filter(s => ((s.midi % 12) + 12) % 12 === pitchClass);
      if (sameClass.length) {
        sameClass.sort((a, b) => Math.abs(a.midi - _noteMidi) - Math.abs(b.midi - _noteMidi));
        return sameClass[0].num;
      }
      return null;
    })();

    activeStrings.forEach(st => {
      const btn = document.getElementById(`tuner-string-${st.num}`);
      if (!btn) return;
      const isActive = st.num === activeString;
      const isTarget = !!_target && _target.num === st.num;
      if (btn.classList.contains('is-active') !== isActive) btn.classList.toggle('is-active', isActive);
      if (btn.classList.contains('is-target') !== isTarget) btn.classList.toggle('is-target', isTarget);
      const tuned = isActive && _hasSignal && Math.abs(_cents) <= IN_TUNE_CENTS;
      if (btn.classList.contains('is-tuned') !== tuned) btn.classList.toggle('is-tuned', tuned);
    });

    if (els.targetLabel) {
      const targetText = _target
        ? `Cíl: ${_target.label} • ${_target.freq.toFixed(2)} Hz`
        : 'Automatická detekce tónu';
      setText(els.targetLabel, targetText);
    }
  }

  // ── Polyphonic Chord Mode UI Update ────────────────────────────────
  function updateChordUI() {
    const els = _els;
    if (!els.chordName) return;

    const now = performance.now();
    const hasChord = !!_detectedChord && (now - _lastChordAt <= CHORD_HOLD_MS);
    const activeChordName = hasChord ? _detectedChord : '–';
    const confPct = hasChord ? Math.round(_chordConfidence * 100) : 0;

    setText(els.chordName, activeChordName);

    if (els.chordConf) {
      setText(els.chordConf, hasChord ? `Shoda ${confPct} %` : (_running ? 'Zahraj libovolný akord na kytaře…' : 'Spusť mikrofon pro rozpoznání akordů'));
    }

    if (els.chordHero) {
      els.chordHero.classList.remove('is-idle', 'is-match', 'is-detected', 'is-mismatch');
      if (!hasChord) {
        els.chordHero.classList.add('is-idle');
      } else if (_targetChord) {
        els.chordHero.classList.add(_chordMatchVerified ? 'is-match' : 'is-mismatch');
      } else {
        els.chordHero.classList.add('is-detected');
      }
    }

    if (els.chordStatus) {
      if (!_running) {
        setText(els.chordStatus, 'Spusť mikrofon a brnkni akord (všechny znějící struny najednou)');
      } else if (!hasChord) {
        setText(els.chordStatus, _targetChord ? `Poslouchám cílový akord ${_targetChord}…` : 'Poslouchám souzvuk více strun…');
      } else if (_targetChord) {
        setText(
          els.chordStatus,
          _chordMatchVerified
            ? `✅ Skvěle! Akord ${_targetChord} zní čistě.`
            : `Hraješ ${_detectedChord} – cílový akord je ${_targetChord}`
        );
      } else {
        const bassTxt = _bassPc >= 0 ? ` • Bas: ${NOTE_NAMES[_bassPc]}` : '';
        setText(els.chordStatus, `Rozpoznán akord ${_detectedChord} (${confPct} %)${bassTxt}`);
      }
    }

    // Aktivní tóny (třídy tónů) + 12tónový chromagram
    const targetInfo = (_targetChord && typeof AudioEngine !== 'undefined')
      ? AudioEngine.getChordInfo(_targetChord)
      : (hasChord && typeof AudioEngine !== 'undefined' ? AudioEngine.getChordInfo(_detectedChord) : null);

    for (let pc = 0; pc < 12; pc++) {
      const bar = document.getElementById(`tuner-chroma-fill-${pc}`);
      const cell = document.getElementById(`tuner-chroma-cell-${pc}`);
      const val = _running ? clamp(_chromaDisplay[pc], 0, 1) : 0;
      if (bar) {
        bar.style.height = `${Math.round(val * 100)}%`;
      }
      if (cell) {
        const isInChord = !!(targetInfo && targetInfo.pcSet && targetInfo.pcSet.has(pc));
        const isSounding = val >= 0.28;
        cell.classList.toggle('is-chord-tone', isInChord);
        cell.classList.toggle('is-sounding', isSounding);
        cell.classList.toggle('is-wrong-tone', isSounding && !!targetInfo && !isInChord);
      }
    }

    // Top 3 kandidáti
    if (els.chordCandidates) {
      if (hasChord && _chordCandidates.length > 0) {
        const html = _chordCandidates.slice(0, 3).map((cand, idx) => `
          <span class="tuner-cand-pill ${idx === 0 ? 'is-top' : ''}">
            <strong>${cand.name}</strong> ${Math.round(cand.score * 100)}%
          </span>
        `).join('');
        if (els.chordCandidates.innerHTML !== html) els.chordCandidates.innerHTML = html;
      } else if (els.chordCandidates.innerHTML !== '') {
        els.chordCandidates.innerHTML = '';
      }
    }

    // Indikátor směru posledního úderu (↓ / ↑)
    if (els.strumBadge) {
      const recentStrum = _lastStrumDir && (now - _lastStrumAt < 2500);
      if (!recentStrum) {
        setText(els.strumBadge, 'Směr úderu: —');
        els.strumBadge.className = 'tuner-strum-badge is-idle';
      } else if (_lastStrumDir === 'down') {
        setText(els.strumBadge, `↓ Úder DOLŮ (${Math.round(_lastStrumConf * 100)}%)`);
        els.strumBadge.className = 'tuner-strum-badge is-down';
      } else if (_lastStrumDir === 'up') {
        setText(els.strumBadge, `↑ Úder NAHORU (${Math.round(_lastStrumConf * 100)}%)`);
        els.strumBadge.className = 'tuner-strum-badge is-up';
      } else {
        setText(els.strumBadge, '• Směr neurčitý');
        els.strumBadge.className = 'tuner-strum-badge is-idle';
      }
    }

    // Zvýraznění tlačítek rychlých akordů
    QUICK_CHORDS.forEach(ch => {
      const btn = document.getElementById(`tuner-chord-btn-${ch.replace(/[^a-zA-Z0-9]/g, '_')}`);
      if (!btn) return;
      const isTarget = _targetChord === ch;
      const isDetected = hasChord && _detectedChord === ch;
      btn.classList.toggle('is-target', isTarget);
      btn.classList.toggle('is-active', isDetected);
      btn.classList.toggle('is-tuned', isTarget && _chordMatchVerified);
    });
  }

  // ── Audio lifecycle (delegates to shared AudioEngine) ──────────────
  async function startMic() {
    if (_running || _starting) return;
    if (typeof AudioEngine === 'undefined') {
      setStatusError('AudioEngine není načten. Obnov stránku (F5).');
      return;
    }
    subscribeEngine();
    await AudioEngine.start('tuner');
  }

  function stopMic() {
    if (_raf) {
      cancelAnimationFrame(_raf);
      _raf = 0;
    }
    if (typeof AudioEngine !== 'undefined') {
      AudioEngine.stop('tuner');
    }
    _running = false;
    _starting = false;
    resetDetectionState();
    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };
    updateMicUI();
    updateReadouts(true);
    updateChordUI();
    drawGauge();
    drawHistory();
  }

  async function toggleMic() {
    if (_running || _starting) {
      stopMic();
    } else {
      await startMic();
    }
  }

  function setStatusError(msg) {
    if (_els.status) {
      _els.status.textContent = msg;
      _els.status.classList.add('is-error');
    }
    if (_els.chordStatus) {
      _els.chordStatus.textContent = msg;
      _els.chordStatus.classList.add('is-error');
    }
    _readoutCache.status = msg;
    setTimeout(() => {
      if (_els.status) _els.status.classList.remove('is-error');
      if (_els.chordStatus) _els.chordStatus.classList.remove('is-error');
    }, 6000);
  }

  function updateMicUI() {
    const btn = _els.micBtn;
    if (!btn) return;
    btn.classList.toggle('is-live', _running);
    btn.classList.toggle('is-loading', _starting);
    btn.disabled = _starting;
    const icon = (typeof window !== 'undefined' && window.Icons) ? window.Icons.svg('mic', 15) : '';
    if (_starting) {
      btn.innerHTML = `${icon}<span>Spouštím mikrofon…</span>`;
    } else if (_running) {
      btn.innerHTML = `${icon}<span>Zastavit mikrofon</span>`;
    } else {
      btn.innerHTML = `${icon}<span>Spustit mikrofon</span>`;
    }
  }

  // ── Main animation loop ────────────────────────────────────────────
  function loop(ts) {
    if (!_running) {
      _raf = 0;
      return;
    }

    const dt = _lastFrame ? clamp((ts - _lastFrame) / 1000, 0.001, 0.06) : 0.016;
    _lastFrame = ts;

    if (_mode === 'note') {
      const targetCents = _hasSignal ? _cents : 0;
      const k = 1 - Math.exp(-dt / 0.12);
      _displayCents += (targetCents - _displayCents) * k;
      if (Math.abs(_displayCents) < 0.05) _displayCents = 0;
      drawGauge();
      drawHistory();
      updateReadouts();
    } else {
      updateReadouts();
      updateChordUI();
    }

    _raf = requestAnimationFrame(loop);
  }

  function applyDetection(result, now, force = false) {
    const midiFloat = 69 + 12 * Math.log2(result.freq / A4);
    let nearestMidi = Math.round(midiFloat);

    if (_noteMidi != null) {
      const centsFromCurrent = Math.abs(1200 * Math.log2(result.freq / midiToFreq(_noteMidi)));
      if (centsFromCurrent <= NOTE_HYSTERESIS_CENTS) nearestMidi = _noteMidi;
    }

    if (!force) {
      if (nearestMidi === _noteMidi) {
        _pendingMidi = null;
        _pendingFrames = 0;
      } else {
        if (nearestMidi === _pendingMidi) {
          _pendingFrames++;
        } else {
          _pendingMidi = nearestMidi;
          _pendingFrames = 1;
        }
        const required = _noteMidi == null ? NOTE_START_FRAMES : NOTE_SWITCH_FRAMES;
        if (_pendingFrames < required) return;
      }
    }

    const noteChanged = nearestMidi !== _noteMidi;
    if (noteChanged || _freqSmooth <= 0) {
      _freqSmooth = result.freq;
    } else {
      _freqSmooth += (result.freq - _freqSmooth) * FREQ_SMOOTHING;
    }

    _pendingMidi = null;
    _pendingFrames = 0;

    const refFreq = _target ? _target.freq : midiToFreq(nearestMidi);
    const cents = clamp(1200 * Math.log2(_freqSmooth / refFreq), -600, 600);

    _freq = _freqSmooth;
    _clarity = result.clarity;
    _detectedMidi = nearestMidi;
    _noteMidi = nearestMidi;
    _cents = cents;
    _hasSignal = true;
    _lastSignalAt = now;

    if (noteChanged) _displayCents = clamp(cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS);

    _history.push(clamp(cents, -HISTORY_RANGE, HISTORY_RANGE));
    if (_history.length > HISTORY_LEN) _history.shift();
  }

  // ── Reference tone & chord playback ────────────────────────────────
  function playReference(freq) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!_refCtx) _refCtx = new AudioCtx();
      if (_refCtx.state === 'suspended') _refCtx.resume();

      if (_refOsc) {
        try { _refOsc.stop(); } catch (e) { /* ignore */ }
        _refOsc = null;
      }

      const now = _refCtx.currentTime;
      const osc = _refCtx.createOscillator();
      const gain = _refCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc.connect(gain);
      gain.connect(_refCtx.destination);
      osc.start(now);
      osc.stop(now + 2.5);
      _refOsc = osc;
      _refGain = gain;
    } catch (e) {
      console.warn('Tuner reference tone error:', e);
    }
  }

  // ── Public UI actions ──────────────────────────────────────────────
  function setMode(newMode) {
    if (newMode !== 'note' && newMode !== 'chord') return;
    if (_mode === newMode) return;
    _mode = newMode;

    if (_els.modeNoteBtn) _els.modeNoteBtn.classList.toggle('is-active', _mode === 'note');
    if (_els.modeChordBtn) _els.modeChordBtn.classList.toggle('is-active', _mode === 'chord');
    if (_els.notePanel) _els.notePanel.style.display = _mode === 'note' ? '' : 'none';
    if (_els.chordPanel) _els.chordPanel.style.display = _mode === 'chord' ? '' : 'none';
    if (_els.stringsWrap) _els.stringsWrap.style.display = _mode === 'note' ? '' : 'none';
    if (_els.chordsWrap) _els.chordsWrap.style.display = _mode === 'chord' ? '' : 'none';

    if (_mode === 'note') {
      requestAnimationFrame(() => {
        resizeCanvases();
        drawGauge();
        drawHistory();
        updateReadouts(true);
      });
    } else {
      updateChordUI();
    }
  }

  function setTuning(tuningId) {
    const tuning = TUNINGS.find(t => t.id === tuningId);
    if (!tuning) return;
    _tuningId = tuning.id;
    try {
      localStorage.setItem(TUNING_STORAGE_KEY, _tuningId);
    } catch (e) { /* ignore storage errors */ }

    // Pokud byla zacílená konkrétní struna, přemapuj ji na stejné číslo struny v novém ladění
    if (_target) {
      _target = tuning.strings.find(s => s.num === _target.num) || null;
      if (_target && _hasSignal && _freq > 0) {
        _cents = clamp(1200 * Math.log2(_freq / _target.freq), -600, 600);
        _displayCents = clamp(_cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS);
      }
    }

    if (_els.bannerSubtitle) {
      _els.bannerSubtitle.textContent = `${tuning.fullName} ${tuning.pattern} (A4 = 440 Hz) i polyfonní rozpoznávání akordů a směru úderu.`;
    }
    if (_els.tuningDesc) {
      _els.tuningDesc.textContent = `${tuning.pattern} — ${tuning.description}`;
    }
    if (_els.stringsGrid) {
      _els.stringsGrid.innerHTML = renderStringsButtonsHtml();
    }
    TUNINGS.forEach(t => {
      const btn = document.getElementById(`tuner-tuning-btn-${t.id}`);
      if (btn) btn.classList.toggle('is-active', t.id === _tuningId);
    });

    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };
    _history = [];
    updateReadouts(true);
    drawGauge();
    drawHistory();
    if (_els.autoBtn) _els.autoBtn.classList.toggle('is-target', !_target);
  }

  function selectString(num) {
    const st = getActiveStrings().find(s => s.num === num);
    if (!st) return;
    _target = (_target && _target.num === num) ? null : st;
    if (_hasSignal && _freq > 0) {
      const refFreq = _target ? _target.freq : midiToFreq(_noteMidi != null ? _noteMidi : Math.round(69 + 12 * Math.log2(_freq / A4)));
      _cents = clamp(1200 * Math.log2(_freq / refFreq), -600, 600);
      _displayCents = clamp(_cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS);
    }
    _freqSmooth = _hasSignal ? _freq : 0;
    _pendingMidi = null;
    _pendingFrames = 0;
    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };
    _history = [];
    updateReadouts(true);
    drawGauge();
    drawHistory();
    if (_target) playReference(st.freq);
    if (_els.autoBtn) _els.autoBtn.classList.toggle('is-target', !_target);
  }

  function setAuto() {
    _target = null;
    _noteMidi = _hasSignal
      ? Math.round(69 + 12 * Math.log2(_freq / A4))
      : null;
    if (_hasSignal && _freq > 0 && _noteMidi != null) {
      _cents = clamp(1200 * Math.log2(_freq / midiToFreq(_noteMidi)), -600, 600);
    } else {
      _cents = 0;
    }
    _displayCents = clamp(_cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS);
    _freqSmooth = _hasSignal ? _freq : 0;
    _pendingMidi = null;
    _pendingFrames = 0;
    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };
    _history = [];
    updateReadouts(true);
    drawGauge();
    drawHistory();
    if (_els.autoBtn) _els.autoBtn.classList.add('is-target');
  }

  function selectTargetChord(chordName) {
    _targetChord = (_targetChord === chordName) ? null : chordName;
    if (_els.chordAutoBtn) _els.chordAutoBtn.classList.toggle('is-target', !_targetChord);
    if (_targetChord && typeof AudioSynth !== 'undefined') {
      AudioSynth.playChord(_targetChord, { duration: 1.2, velocity: 0.45 });
    }
    updateChordUI();
  }

  function setChordAuto() {
    _targetChord = null;
    if (_els.chordAutoBtn) _els.chordAutoBtn.classList.add('is-target');
    updateChordUI();
  }

  function playSelected() {
    if (_mode === 'chord') {
      const ch = _targetChord || _detectedChord || 'Em';
      if (typeof AudioSynth !== 'undefined') {
        AudioSynth.playChord(ch, { duration: 1.4, velocity: 0.5 });
      }
      return;
    }
    if (_target) {
      playReference(_target.freq);
    } else if (_noteMidi != null) {
      playReference(midiToFreq(_noteMidi));
    }
  }

  // ── View lifecycle ─────────────────────────────────────────────────
  function render(container) {
    if (!container) return;
    if (_running || _starting) stopMic();
    unsubscribeEngine();
    window.removeEventListener('resize', onWindowResize);
    _container = container;
    _target = null;
    _targetChord = null;
    resetDetectionState();

    const activeTuning = getActiveTuning();

    container.innerHTML = `
      <div class="tuner-page">
        <div class="tuner-banner">
          <div>
            <h1>Chromatická ladička & Akordy</h1>
            <p id="tuner-banner-subtitle">${activeTuning.fullName} ${activeTuning.pattern} (A4 = 440 Hz) i polyfonní rozpoznávání akordů a směru úderu.</p>
          </div>
          <span class="view-count-meta">Mikrofon · 8192-FFT · ±50 centů</span>
        </div>

        <!-- Mode Switcher -->
        <div class="tuner-mode-tabs" role="tablist" aria-label="Režim ladičky">
          <button type="button" class="tuner-mode-tab ${_mode === 'note' ? 'is-active' : ''}" id="tuner-mode-note" onclick="Tuner.setMode('note')">
            Ladění strun (1 tón)
          </button>
          <button type="button" class="tuner-mode-tab ${_mode === 'chord' ? 'is-active' : ''}" id="tuner-mode-chord" onclick="Tuner.setMode('chord')">
            Rozpoznávání akordů (více tónů)
          </button>
        </div>

        <div class="tuner-card">
          <div class="tuner-head">
            <div class="tuner-readout">
              <div class="tuner-note">
                <span id="tuner-note-name">–</span><span class="tuner-note-oct" id="tuner-note-oct"></span>
              </div>
              <span class="tuner-freq" id="tuner-freq-label">— Hz</span>
              <div class="tuner-level-meter" title="Vstupní úroveň mikrofonu">
                <div class="tuner-level-fill" id="tuner-level-fill" style="width: 0%;"></div>
              </div>
            </div>

            <div class="tuner-head-actions">
              <button type="button" class="btn btn-sm btn-ghost tuner-cal-btn" id="tuner-cal-btn" onclick="App.openMicCalibrationModal()" title="Změřit hluk v místnosti a nastavit citlivost mikrofonu">
                <span class="tuner-cal-dot" aria-hidden="true"></span><span>Kalibrovat místnost</span>
              </button>
              <button type="button" class="tuner-mic-btn" id="tuner-mic-btn" onclick="Tuner.toggleMic()" title="Zapnout nebo vypnout mikrofon">
                ${window.Icons ? window.Icons.svg('mic', 15) : ''}
                <span>Spustit mikrofon</span>
              </button>
            </div>
          </div>

          <!-- MODE 1: SINGLE NOTE PARCHMENT TUNER -->
          <div id="tuner-note-panel" style="${_mode === 'note' ? '' : 'display:none;'}">
            <div class="tuner-visual-grid">
              <div class="tuner-gauge-box">
                <span class="telemetry-label">Odchylka (centy)</span>
                <canvas id="tuner-gauge-canvas" style="height: 220px;" aria-label="Ukazatel ladění"></canvas>
              </div>

              <div class="tuner-history-box">
                <span class="telemetry-label">Průběh tónu v čase</span>
                <canvas id="tuner-history-canvas" style="height: 220px;" aria-label="Historie ladění"></canvas>
              </div>
            </div>

            <div class="tuner-bigband is-idle" id="tuner-bigband">
              <strong id="tuner-big-note" style="font-family: var(--font-display); font-size: 1.2rem;">–</strong>
              <span class="tuner-status" id="tuner-status">Spusť mikrofon a brnkni na strunu</span>
              <span class="mono" style="font-size: 0.74rem;" id="tuner-target-label">Automatická detekce</span>
            </div>

            <div id="tuner-strings-wrap">
              <div class="tuner-tuning-section">
                <div class="tuner-strings-head" style="margin-bottom: 8px;">
                  <h3>Ladění kytary</h3>
                  <span class="mono" style="font-size: 0.74rem; color: var(--ink-muted);" id="tuner-tuning-desc">${activeTuning.pattern} — ${activeTuning.description}</span>
                </div>
                <div class="tuner-tuning-presets" role="group" aria-label="Volba ladění kytary">
                  ${TUNINGS.map(t => `
                    <button type="button" class="tuner-tuning-pill ${t.id === activeTuning.id ? 'is-active' : ''}" id="tuner-tuning-btn-${t.id}" onclick="Tuner.setTuning('${t.id}')" title="${t.fullName} (${t.pattern})">
                      <span>${t.name}</span>
                      <span class="tuner-tuning-pill-pattern">${t.pattern}</span>
                    </button>
                  `).join('')}
                </div>
              </div>

              <div class="tuner-strings-head">
                <h3>Referenční struny</h3>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  <button type="button" class="btn btn-sm btn-secondary is-target" id="tuner-auto-btn" onclick="Tuner.setAuto()">Automaticky</button>
                  <button type="button" class="btn btn-sm btn-ghost" onclick="Tuner.playSelected()">Přehrát referenční tón</button>
                </div>
              </div>

              <div class="tuner-strings" id="tuner-strings-grid">
                ${renderStringsButtonsHtml()}
              </div>
            </div>
          </div>

          <!-- MODE 2: POLYPHONIC CHORD RECOGNITION (PARCHMENT PLATE) -->
          <div id="tuner-chord-panel" class="tuner-chord-panel" style="${_mode === 'chord' ? '' : 'display:none;'}">
            <div class="tuner-chord-hero is-idle" id="tuner-chord-hero">
              <span class="telemetry-label">Rozpoznaný akord</span>
              <div class="tuner-chord-main" id="tuner-chord-name">–</div>
              <div class="tuner-chord-conf" id="tuner-chord-conf">Spusť mikrofon pro rozpoznání akordů</div>
              <div class="tuner-chord-meta-row">
                <div class="tuner-chord-candidates" id="tuner-chord-candidates"></div>
                <span class="tuner-strum-badge is-idle" id="tuner-strum-badge">Směr úderu: —</span>
              </div>
            </div>

            <!-- Live 12-tone Chromagram -->
            <div class="tuner-chroma-section">
              <div class="tuner-chroma-head">
                <span>Živé spektrum tónů (12tónový chromagram)</span>
                <span class="tuner-chroma-legend">
                  <i class="dot-chord"></i> tóny akordu
                  <i class="dot-wrong"></i> cizí tón
                </span>
              </div>
              <div class="tuner-chroma-grid">
                ${NOTE_NAMES.map((n, pc) => `
                  <div class="tuner-chroma-cell" id="tuner-chroma-cell-${pc}">
                    <div class="tuner-chroma-bar-wrap">
                      <div class="tuner-chroma-fill" id="tuner-chroma-fill-${pc}" style="height: 0%;"></div>
                    </div>
                    <span class="tuner-chroma-label">${n}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="tuner-bigband is-idle">
              <span class="tuner-status" id="tuner-chord-status">Spusť mikrofon a brnkni akord</span>
              <span class="mono" style="font-size: 0.74rem;">Polyfonní analýza · 8192-FFT</span>
            </div>

            <div id="tuner-chords-wrap">
              <div class="tuner-strings-head">
                <h3>Ověřit konkrétní akord</h3>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  <button type="button" class="btn btn-sm btn-secondary is-target" id="tuner-chord-auto-btn" onclick="Tuner.setChordAuto()">Automaticky</button>
                  <button type="button" class="btn btn-sm btn-ghost" onclick="Tuner.playSelected()">Přehrát akord</button>
                </div>
              </div>
              <div class="tuner-chords-grid">
                ${QUICK_CHORDS.map(ch => `
                  <button type="button" class="tuner-string-btn tuner-chord-chip" id="tuner-chord-btn-${ch.replace(/[^a-zA-Z0-9]/g, '_')}" onclick="Tuner.selectTargetChord('${ch}')" title="Zacílit a poslechnout akord ${ch}">
                    <strong style="font-size: 1rem;">${ch}</strong>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    _els = {
      bannerSubtitle: document.getElementById('tuner-banner-subtitle'),
      tuningDesc: document.getElementById('tuner-tuning-desc'),
      stringsGrid: document.getElementById('tuner-strings-grid'),
      calBtn: document.getElementById('tuner-cal-btn'),
      micBtn: document.getElementById('tuner-mic-btn'),
      levelFill: document.getElementById('tuner-level-fill'),
      modeNoteBtn: document.getElementById('tuner-mode-note'),
      modeChordBtn: document.getElementById('tuner-mode-chord'),
      notePanel: document.getElementById('tuner-note-panel'),
      chordPanel: document.getElementById('tuner-chord-panel'),
      stringsWrap: document.getElementById('tuner-strings-wrap'),
      chordsWrap: document.getElementById('tuner-chords-wrap'),
      noteName: document.getElementById('tuner-note-name'),
      noteOct: document.getElementById('tuner-note-oct'),
      freq: document.getElementById('tuner-freq-label'),
      bigNote: document.getElementById('tuner-big-note'),
      band: document.getElementById('tuner-bigband'),
      status: document.getElementById('tuner-status'),
      targetLabel: document.getElementById('tuner-target-label'),
      autoBtn: document.getElementById('tuner-auto-btn'),
      chordAutoBtn: document.getElementById('tuner-chord-auto-btn'),
      chordHero: document.getElementById('tuner-chord-hero'),
      chordName: document.getElementById('tuner-chord-name'),
      chordConf: document.getElementById('tuner-chord-conf'),
      chordCandidates: document.getElementById('tuner-chord-candidates'),
      strumBadge: document.getElementById('tuner-strum-badge'),
      chordStatus: document.getElementById('tuner-chord-status')
    };

    _gauge = document.getElementById('tuner-gauge-canvas');
    _historyCanvas = document.getElementById('tuner-history-canvas');
    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };

    resizeCanvases();
    updateMicUI();
    updateCalibrationUI();
    if (typeof AudioEngine !== 'undefined' && !_unsubCal) {
      _unsubCal = AudioEngine.on('calibration', updateCalibrationUI);
    }
    updateReadouts(true);
    updateChordUI();
    drawGauge();
    drawHistory();

    if (_resizeObserver) _resizeObserver.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      _resizeObserver = new ResizeObserver(() => {
        resizeCanvases();
        drawGauge();
        drawHistory();
      });
      _resizeObserver.observe(container);
    }
    window.addEventListener('resize', onWindowResize);
  }

  function onWindowResize() {
    resizeCanvases();
    drawGauge();
    drawHistory();
  }

  function destroy() {
    stopMic();
    unsubscribeEngine();
    if (_resizeObserver) {
      _resizeObserver.disconnect();
      _resizeObserver = null;
    }
    window.removeEventListener('resize', onWindowResize);
    if (_refOsc) {
      try { _refOsc.stop(); } catch (e) { /* ignore */ }
      _refOsc = null;
    }
    if (_refCtx) {
      try { _refCtx.close(); } catch (e) { /* ignore */ }
      _refCtx = null;
    }
    _gauge = null;
    _gCtx = null;
    _historyCanvas = null;
    _hCtx = null;
    _els = {};
    _container = null;
  }

  // ── Debug helpers ──────────────────────────────────────────────────
  function testPitch(freq, sampleRate = 48000) {
    if (typeof AudioEngine === 'undefined') return null;
    const n = 2560;
    const buf = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      buf[i] = 0.5 * Math.sin(2 * Math.PI * freq * i / sampleRate)
        + 0.2 * Math.sin(4 * Math.PI * freq * i / sampleRate)
        + 0.1 * Math.sin(6 * Math.PI * freq * i / sampleRate);
    }
    return AudioEngine.detectMonophonicPitch(buf, sampleRate);
  }

  function simulate(freq) {
    _freqSmooth = 0;
    applyDetection({ freq, clarity: 0.95, rms: 0.1 }, performance.now(), true);
    _displayCents = clamp(_cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS);
    drawGauge();
    drawHistory();
    updateReadouts(true);
  }

  function debugAudio() {
    if (typeof AudioEngine === 'undefined') return { running: false };
    return AudioEngine.getLatest();
  }

  return {
    render,
    destroy,
    toggleMic,
    startMic,
    stopMic,
    setMode,
    setTuning,
    getTuning: () => getActiveTuning(),
    getTunings: () => TUNINGS.map(t => ({ id: t.id, name: t.name, fullName: t.fullName, pattern: t.pattern, description: t.description })),
    selectString,
    setAuto,
    selectTargetChord,
    setChordAuto,
    playSelected,
    playReference,
    isListening: () => _running,
    getState: () => ({
      running: _running,
      mode: _mode,
      tuning: _tuningId,
      freq: _freq,
      cents: _cents,
      note: _noteMidi != null ? noteLabel(_noteMidi) : null,
      target: _target ? _target.label : null,
      clarity: _clarity,
      detectedChord: _detectedChord,
      chordConfidence: _chordConfidence,
      lastStrumDir: _lastStrumDir
    }),
    _testPitch: testPitch,
    _simulate: simulate,
    _debugAudio: debugAudio
  };
})();
