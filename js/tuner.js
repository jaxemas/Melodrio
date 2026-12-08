/**
 * Melodrio — Live chromatic tuner
 * ---------------------------------------------------------------
 * Mikrofonní ladička s detekcí výšky tónu v reálném čase.
 * Vizuální styl je inspirovaný mobilními ladičkami (Soundcorset):
 *  - velký obloukový ukazatel v centech (-50 … +50)
 *  - zelené pásmo přesného naladění
 *  - velký název tónu + frekvence v Hz
 *  - historie vyladění (kolísání v centech)
 *  - volitelné zacílení na konkrétní strunu (E-A-D-G-H-E)
 */

const Tuner = (() => {
  'use strict';

  const A4 = 440;
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B', 'H'];
  const STRINGS = [
    { num: 6, name: 'E', octave: 2, midi: 40, freq: 82.41, label: 'E2' },
    { num: 5, name: 'A', octave: 2, midi: 45, freq: 110.00, label: 'A2' },
    { num: 4, name: 'D', octave: 3, midi: 50, freq: 146.83, label: 'D3' },
    { num: 3, name: 'G', octave: 3, midi: 55, freq: 196.00, label: 'G3' },
    { num: 2, name: 'H', octave: 3, midi: 59, freq: 246.94, label: 'H3' },
    { num: 1, name: 'E', octave: 4, midi: 64, freq: 329.63, label: 'E4' }
  ];

  const IN_TUNE_CENTS = 5;
  const CLOSE_CENTS = 15;
  const GAUGE_MAX_CENTS = 50;
  const MIN_RMS = 0.015;          // základní práh ticha
  const MIN_CLARITY = 0.75;       // míra periodicity (0–1) – šum má obvykle mnohem méně
  const NOISE_FLOOR_FACTOR = 2.2; // signál musí být znatelně nad šumovým dnem
  const MAX_GATE_RMS = 0.08;      // strop adaptivního prahu
  const DETECT_INTERVAL = 70;     // ms mezi jednotlivými detekcemi
  const NOTE_START_FRAMES = 2;    // kolik shodných detekcí potvrdí první tón
  const NOTE_SWITCH_FRAMES = 4;   // kolik shodných detekcí potvrdí změnu tónu
  const NOTE_HYSTERESIS_CENTS = 58; // blízko hranice tónu zůstane předchozí tón
  const FREQ_SMOOTHING = 0.35;    // vyhlazení frekvence mezi detekcemi
  const SIGNAL_HOLD_MS = 850;     // jak dlouho držet poslední tón po doznění
  const HISTORY_LEN = 170;
  const HISTORY_RANGE = 50;       // ± centy v grafu

  const COLORS = {
    green: '#66FF5CF2',
    greenSoft: 'rgba(102, 255, 92, 0.65)',
    greenGlow: 'rgba(102, 255, 92, 0.45)',
    blue: '#7FA9E6',
    blueSoft: 'rgba(127, 169, 230, 0.45)',
    amber: '#F2C94C',
    red: '#F05252',
    text: '#E8EEF7',
    muted: '#8FA3BF',
    panel: '#0E1626',
    panel2: '#141E30'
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

  // ── Audio / detection state ────────────────────────────────────────
  let _audioCtx = null;
  let _analyser = null;
  let _stream = null;
  let _source = null;
  let _timeBuf = null;
  let _centered = null;
  let _nsdfBuf = null;

  let _running = false;
  let _starting = false;
  let _raf = 0;
  let _lastFrame = 0;
  let _lastDetect = 0;
  let _lastSignalAt = 0;
  let _noiseFloor = 0.004;
  let _frameRms = 0;
  let _freqSmooth = 0;
  let _pendingMidi = null;
  let _pendingFrames = 0;

  let _target = null;             // vybraná struna (nebo null = auto)
  let _hasSignal = false;
  let _freq = 0;
  let _cents = 0;                 // centy vůči referenci
  let _displayCents = 0;          // vyhlazená hodnota pro ručičku
  let _detectedMidi = null;
  let _noteMidi = null;
  let _clarity = 0;

  let _history = [];
  let _statusText = '';
  let _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };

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

  // Zarovnání na fyzické pixely = ostrý text i při pohybu.
  function snap(v) {
    return Math.round(v * _dpr) / _dpr;
  }

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  // ── Pitch detection (normalizovaná autokorelace / NSDF) ────────────
  /**
   * Vrací { freq, clarity } nebo null, pokud signál není periodický.
   * @param {Float32Array} buf časová doména
   * @param {number} sampleRate
   */
  function detectPitch(buf, sampleRate) {
    const n = buf.length;
    if (!n) return null;

    // DC offset + RMS
    let mean = 0;
    for (let i = 0; i < n; i++) mean += buf[i];
    mean /= n;

    if (!_centered || _centered.length !== n) _centered = new Float32Array(n);
    const x = _centered;

    let rms = 0;
    for (let i = 0; i < n; i++) {
      const v = buf[i] - mean;
      x[i] = v;
      rms += v * v;
    }
    rms = Math.sqrt(rms / n);
    _frameRms = rms;
    if (rms < MIN_RMS) return null;

    const minFreq = 70;
    const maxFreq = 1400;
    const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
    const maxLag = Math.min(n - 3, Math.ceil(sampleRate / minFreq));
    if (maxLag <= minLag) return null;

    // Normalized square difference function
    if (!_nsdfBuf || _nsdfBuf.length < maxLag + 2) _nsdfBuf = new Float32Array(maxLag + 2);
    const nsdf = _nsdfBuf;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let acf = 0;
      let energy = 0;
      const limit = n - lag;
      for (let i = 0; i < limit; i++) {
        const a = x[i];
        const b = x[i + lag];
        acf += a * b;
        energy += a * a + b * b;
      }
      nsdf[lag] = energy > 1e-12 ? (2 * acf) / energy : 0;
    }

    // Globální maximum (skutečná perioda dává nejvyšší hodnotu)
    let maxVal = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (nsdf[lag] > maxVal) maxVal = nsdf[lag];
    }
    if (maxVal < MIN_CLARITY) return null;

    // Nejdřívější lokální maximum blízké globálnímu → zamezení oktávovým chybám
    const cutoff = maxVal * 0.9;
    let bestLag = -1;
    for (let lag = minLag + 1; lag < maxLag; lag++) {
      if (nsdf[lag] >= cutoff && nsdf[lag] >= nsdf[lag - 1] && nsdf[lag] >= nsdf[lag + 1]) {
        bestLag = lag;
        break;
      }
    }
    if (bestLag < 0) return null;

    // Parabolická interpolace vrcholu
    const y1 = nsdf[bestLag - 1];
    const y2 = nsdf[bestLag];
    const y3 = nsdf[bestLag + 1];
    const denom = y1 - 2 * y2 + y3;
    const shift = Math.abs(denom) > 1e-9 ? 0.5 * (y1 - y3) / denom : 0;
    const period = bestLag + clamp(shift, -0.7, 0.7);
    const freq = sampleRate / period;

    if (!isFinite(freq) || freq < minFreq || freq > maxFreq) return null;
    return { freq, clarity: y2, rms };
  }

  // Adaptivní šumové dno: učí se z tichých/neperiodických snímků, aby ladička
  // nebrala slabý šum jako tón. Když hraje potvrzený tón, práh se nezvyšuje.
  function updateNoiseFloor(rms, confident) {
    if (!isFinite(rms) || rms <= 0) return;
    if (confident) {
      if (rms < _noiseFloor) _noiseFloor += (rms - _noiseFloor) * 0.05;
    } else {
      _noiseFloor += (rms - _noiseFloor) * 0.06;
    }
    _noiseFloor = clamp(_noiseFloor, 0.0015, 0.04);
  }

  function signalGateRms() {
    return Math.min(MAX_GATE_RMS, Math.max(MIN_RMS, _noiseFloor * NOISE_FLOOR_FACTOR));
  }

  function resetDetectionState() {
    _hasSignal = false;
    _freq = 0;
    _cents = 0;
    _displayCents = 0;
    _detectedMidi = null;
    _noteMidi = _target ? _target.midi : null;
    _clarity = 0;
    _noiseFloor = 0.004;
    _frameRms = 0;
    _freqSmooth = 0;
    _pendingMidi = null;
    _pendingFrames = 0;
    _history = [];
  }

  // ── Rendering: gauge ───────────────────────────────────────────────
  function resizeCanvases() {
    _dpr = window.devicePixelRatio || 1;

    if (_gauge && _gauge.parentElement) {
      const r = _gauge.parentElement.getBoundingClientRect();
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

    if (_historyCanvas && _historyCanvas.parentElement) {
      const r = _historyCanvas.parentElement.getBoundingClientRect();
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

  function drawGauge() {
    if (!_gCtx) return;
    const ctx = _gCtx;
    const w = _gaugeW;
    const h = _gaugeH;

    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.74;
    const R = Math.min(w * 0.43, h * 0.62);
    const span = Math.PI * 0.78; // 140°
    const angleFor = (c) => -Math.PI / 2 + (clamp(c, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS) / GAUGE_MAX_CENTS) * (span / 2);

    const inTune = _hasSignal && Math.abs(_cents) <= IN_TUNE_CENTS;
    const close = _hasSignal && Math.abs(_cents) <= CLOSE_CENTS;
    const needleColor = !_hasSignal
      ? 'rgba(143, 163, 191, 0.55)'
      : inTune ? COLORS.green : close ? COLORS.amber : COLORS.red;

    // Základní oblouk
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, R, angleFor(-GAUGE_MAX_CENTS), angleFor(GAUGE_MAX_CENTS));
    ctx.stroke();

    // Zelený klín v pásmu ±10 centů
    const wedge = ctx.createRadialGradient(cx, cy, R * 0.18, cx, cy, R);
    wedge.addColorStop(0, 'rgba(102, 255, 92, 0)');
    wedge.addColorStop(1, 'rgba(102, 255, 92, 0.12)');
    ctx.fillStyle = wedge;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, angleFor(-10), angleFor(10));
    ctx.closePath();
    ctx.fill();

    // Zvýrazněný zelený oblouk v pásmu ±10 centů
    ctx.save();
    ctx.strokeStyle = COLORS.green;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = inTune ? 'rgba(102, 255, 92, 0.85)' : COLORS.greenGlow;
    ctx.shadowBlur = inTune ? 22 : 12;
    ctx.beginPath();
    ctx.arc(cx, cy, R, angleFor(-10), angleFor(10));
    ctx.stroke();
    ctx.restore();

    // Dílky + popisky
    for (let c = -GAUGE_MAX_CENTS; c <= GAUGE_MAX_CENTS; c++) {
      const ang = angleFor(c);
      const isMajor = c % 10 === 0;
      const isMedium = c % 5 === 0;
      const len = isMajor ? 16 : isMedium ? 9 : 5;
      const local = Math.abs(c) <= 10;

      ctx.strokeStyle = local
        ? (isMajor ? COLORS.green : COLORS.greenSoft)
        : (isMajor ? 'rgba(127, 169, 230, 0.95)' : 'rgba(127, 169, 230, 0.38)');
      ctx.lineWidth = isMajor ? 2.2 : isMedium ? 1.5 : 1;
      const outerR = R - 2;
      const innerR = outerR - len;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
      ctx.lineTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
      ctx.stroke();

      if (isMajor) {
        const labelR = R - 34;
        const lx = cx + Math.cos(ang) * labelR;
        const ly = cy + Math.sin(ang) * labelR;
        ctx.fillStyle = local ? COLORS.green : 'rgba(201, 221, 247, 0.95)';
        ctx.font = `800 ${Math.round(clamp(R * 0.062, 10, 14))}px Inter, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(10, 17, 29, 0.85)';
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.strokeText(String(c), lx, ly);
        ctx.fillText(String(c), lx, ly);
      }
    }

    // Ručička
    const needleAngle = angleFor(_displayCents);
    const innerR = Math.max(18, R * 0.12);
    const outerR = R - 6;
    ctx.save();
    ctx.strokeStyle = needleColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.shadowColor = needleColor;
    ctx.shadowBlur = _hasSignal ? 12 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(needleAngle) * innerR, cy + Math.sin(needleAngle) * innerR);
    ctx.lineTo(cx + Math.cos(needleAngle) * outerR, cy + Math.sin(needleAngle) * outerR);
    ctx.stroke();
    ctx.restore();

    // Středový terč
    const pivotR = Math.max(17, R * 0.115);
    ctx.beginPath();
    ctx.arc(cx, cy, pivotR, 0, Math.PI * 2);
    ctx.fillStyle = inTune ? COLORS.green : '#182338';
    ctx.fill();
    ctx.strokeStyle = inTune ? '#66FF5CF2' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (inTune) {
      // Fajfka v terči
      ctx.strokeStyle = '#1A2408';
      ctx.lineWidth = Math.max(2.5, pivotR * 0.16);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - pivotR * 0.42, cy + pivotR * 0.02);
      ctx.lineTo(cx - pivotR * 0.08, cy + pivotR * 0.34);
      ctx.lineTo(cx + pivotR * 0.46, cy - pivotR * 0.34);
      ctx.stroke();
    }

    // Cents box (vpravo od terče)
    const boxW = Math.max(70, R * 0.34);
    const boxH = Math.max(42, R * 0.24);
    const boxX = cx + R * 0.52;
    const boxY = cy - boxH / 2 - R * 0.10;
    ctx.fillStyle = 'rgba(18, 30, 50, 0.92)';
    roundRect(ctx, boxX, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.strokeStyle = inTune ? 'rgba(102, 255, 92, 0.75)' : 'rgba(127, 169, 230, 0.45)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, boxX, boxY, boxW, boxH, 8);
    ctx.stroke();

    const centsShown = _hasSignal
      ? Math.round(clamp(_cents, -GAUGE_MAX_CENTS, GAUGE_MAX_CENTS))
      : 0;
    const centsText = _hasSignal ? `${centsShown > 0 ? '+' : ''}${centsShown}¢` : '—';
    ctx.fillStyle = !_hasSignal ? 'rgba(143, 163, 191, 0.5)' : inTune ? COLORS.green : '#A9C8F2';
    const centsFontSize = Math.round(clamp(boxH * (Math.abs(centsShown) >= 100 ? 0.4 : 0.52), 16, 30));
    ctx.font = `800 ${centsFontSize}px Inter, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centsText, boxX + boxW / 2, boxY + boxH / 2 + 1);

    // Stavový text uvnitř oblouku
    const statusY = cy - R * 0.30;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!_hasSignal) {
      ctx.fillStyle = 'rgba(143, 163, 191, 0.55)';
      ctx.font = `800 ${Math.round(clamp(R * 0.07, 12, 17))}px Inter, "Segoe UI", sans-serif`;
      ctx.fillText(_running ? 'POSLOUCHÁM…' : 'MIKROFON VYPNUT', cx, statusY);
    } else {
      ctx.fillStyle = inTune ? COLORS.green : close ? COLORS.amber : 'rgba(240, 82, 82, 0.9)';
      ctx.font = `800 ${Math.round(clamp(R * 0.065, 11, 16))}px Inter, "Segoe UI", sans-serif`;
      ctx.fillText(inTune ? 'PŘESNĚ' : close ? 'DOLAĎ' : (_cents < 0 ? 'NÍZKO' : 'VYSOKO'), cx, statusY);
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
    if (!_hCtx) return;
    const ctx = _hCtx;
    const w = _histW;
    const h = _histH;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0B1523';
    ctx.fillRect(0, 0, w, h);

    const plotLeft = 30;
    const plotRight = w - 4;
    const plotW = Math.max(10, plotRight - plotLeft);
    const midY = h / 2;
    const mapY = (c) => midY - (clamp(c, -HISTORY_RANGE, HISTORY_RANGE) / HISTORY_RANGE) * (h / 2 - 12);

    // Pásmo ±10 centů
    ctx.fillStyle = 'rgba(102, 255, 92, 0.10)';
    ctx.fillRect(plotLeft, mapY(10), plotW, mapY(-10) - mapY(10));

    // Mřížka
    ctx.lineWidth = 1;
    for (let c = -40; c <= 40; c += 20) {
      const y = snap(mapY(c));
      ctx.strokeStyle = c === 0 ? 'rgba(127, 169, 230, 0.4)' : 'rgba(127, 169, 230, 0.12)';
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
    }
    for (let x = plotLeft; x <= plotRight; x += 40) {
      ctx.strokeStyle = 'rgba(127, 169, 230, 0.08)';
      ctx.beginPath();
      ctx.moveTo(snap(x), 0);
      ctx.lineTo(snap(x), h);
      ctx.stroke();
    }

    // Popisky centů vlevo
    ctx.fillStyle = 'rgba(143, 163, 191, 0.65)';
    ctx.font = '700 9px Inter, "Segoe UI", sans-serif';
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
    ctx.strokeStyle = 'rgba(232, 238, 247, 0.92)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(102, 255, 92, 0.35)';
    ctx.shadowBlur = 6;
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

    // Velký pruh s názvem tónu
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

    // Aktivní cíl / zvýraznění struny
    const activeString = _target ? _target.num : (() => {
      if (!_hasSignal || _noteMidi == null) return null;
      const match = STRINGS.find(s => s.midi === _noteMidi);
      if (match) return match.num;
      // vezmi strunu se stejnou třídou tónu (např. E2 vs E4)
      const pitchClass = ((_noteMidi % 12) + 12) % 12;
      const sameClass = STRINGS.find(s => ((s.midi % 12) + 12) % 12 === pitchClass);
      return sameClass ? sameClass.num : null;
    })();

    STRINGS.forEach(st => {
      const btn = document.getElementById(`tuner-string-${st.num}`);
      if (!btn) return;
      const isActive = st.num === activeString;
      const isTarget = !!_target && _target.num === st.num;
      if (btn.classList.contains('is-active') !== isActive) btn.classList.toggle('is-active', isActive);
      if (btn.classList.contains('is-target') !== isTarget) btn.classList.toggle('is-target', isTarget);
      const tuned = isActive && _hasSignal && Math.abs(_cents) <= IN_TUNE_CENTS;
      if (btn.classList.contains('is-tuned') !== tuned) btn.classList.toggle('is-tuned', tuned);
    });

    if (force || centsShownText() !== _readoutCache.cents) {
      _readoutCache.cents = centsShownText();
      setText(els.centsLabel, _readoutCache.cents);
    }

    if (els.targetLabel) {
      const targetText = _target
        ? `Cíl: ${_target.label} • ${_target.freq.toFixed(2)} Hz`
        : 'Automatická detekce tónu';
      setText(els.targetLabel, targetText);
    }
  }

  function centsShownText() {
    if (!_hasSignal) return '';
    const c = Math.round(_cents);
    return `${c > 0 ? '+' : ''}${c}¢`;
  }

  // ── Audio lifecycle ────────────────────────────────────────────────
  async function startMic() {
    if (_running || _starting) return;
    _starting = true;
    updateMicUI();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      _starting = false;
      setStatusError('Tvůj prohlížeč nepodporuje přístup k mikrofonu.');
      updateMicUI();
      return;
    }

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

      _analyser = _audioCtx.createAnalyser();
      _analyser.fftSize = 2048;
      _analyser.smoothingTimeConstant = 0;
      _source = _audioCtx.createMediaStreamSource(_stream);
      _source.connect(_analyser);

      _timeBuf = new Float32Array(_analyser.fftSize);
      _centered = new Float32Array(_analyser.fftSize);

      _running = true;
      _starting = false;
      resetDetectionState();
      _lastFrame = 0;
      _lastDetect = 0;
      _lastSignalAt = performance.now();
      _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };

      updateMicUI();
      updateReadouts(true);
      _raf = requestAnimationFrame(loop);
    } catch (err) {
      _starting = false;
      _running = false;
      const msg = err && err.name === 'NotAllowedError'
        ? 'Přístup k mikrofonu byl zamítnut. Povol ho v nastavení prohlížeče.'
        : 'Mikrofon se nepodařilo spustit. Zkontroluj, že není používán jinou aplikací.';
      setStatusError(msg);
      updateMicUI();
      cleanupAudio();
    }
  }

  function stopMic() {
    if (!_running && !_starting) return;
    _running = false;
    _starting = false;
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0;
    cleanupAudio();
    resetDetectionState();
    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };
    updateMicUI();
    updateReadouts(true);
    drawGauge();
    drawHistory();
  }

  function cleanupAudio() {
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
    _analyser = null;
    _timeBuf = null;
  }

  async function toggleMic() {
    if (_running || _starting) {
      stopMic();
    } else {
      await startMic();
    }
  }

  function setStatusError(msg) {
    if (_els.status) _els.status.textContent = msg;
    _readoutCache.status = msg;
    if (_els.status) _els.status.classList.add('is-error');
    setTimeout(() => {
      if (_els.status) _els.status.classList.remove('is-error');
    }, 6000);
  }

  function updateMicUI() {
    const btn = _els.micBtn;
    if (!btn) return;
    btn.classList.toggle('is-live', _running);
    btn.classList.toggle('is-loading', _starting);
    btn.disabled = _starting;
    if (_starting) {
      btn.innerHTML = '<span class="tuner-mic-dot"></span> Spouštím mikrofon…';
    } else if (_running) {
      btn.innerHTML = '<span class="tuner-mic-dot"></span> Mikrofon běží <span class="tuner-mic-stop">■</span>';
    } else {
      btn.innerHTML = '<span class="tuner-mic-dot is-off"></span> Spustit mikrofon';
    }
  }

  // ── Main loop ──────────────────────────────────────────────────────
  function loop(ts) {
    if (!_running || !_analyser) return;

    const dt = _lastFrame ? clamp((ts - _lastFrame) / 1000, 0.001, 0.06) : 0.016;
    _lastFrame = ts;

    if (ts - _lastDetect >= DETECT_INTERVAL) {
      _lastDetect = ts;
      _analyser.getFloatTimeDomainData(_timeBuf);
      const result = detectPitch(_timeBuf, _audioCtx.sampleRate);
      const confident = !!result && result.clarity >= MIN_CLARITY && result.rms >= signalGateRms();

      updateNoiseFloor(_frameRms, confident);

      if (confident) {
        _lastSignalAt = ts;
        applyDetection(result, ts);
      } else {
        _pendingMidi = null;
        _pendingFrames = 0;
        if (ts - _lastSignalAt > SIGNAL_HOLD_MS) {
          _hasSignal = false;
          _freqSmooth = 0;
        }
      }
    }

    const targetCents = _hasSignal ? _cents : 0;
    const k = 1 - Math.exp(-dt / 0.12);
    _displayCents += (targetCents - _displayCents) * k;
    if (Math.abs(_displayCents) < 0.05) _displayCents = 0;

    drawGauge();
    drawHistory();
    updateReadouts();

    _raf = requestAnimationFrame(loop);
  }

  function applyDetection(result, now, force = false) {
    const midiFloat = 69 + 12 * Math.log2(result.freq / A4);
    let nearestMidi = Math.round(midiFloat);

    // Hysterze kolem hranice půltónu: malé kolísání pitch detection
    // nepřepíná název tónu tam a zpět.
    if (_noteMidi != null) {
      const centsFromCurrent = Math.abs(1200 * Math.log2(result.freq / midiToFreq(_noteMidi)));
      if (centsFromCurrent <= NOTE_HYSTERESIS_CENTS) nearestMidi = _noteMidi;
    }

    // Stabilita tónu: krátké šumové/parazitní detekce se zobrazí až po
    // několika shodných snímcích. Změna tónu je tak plynulejší.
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

    // Referenční tón: vybraná struna, jinak nejbližší chromatický tón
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

  // ── Reference tone ─────────────────────────────────────────────────
  function playReference(freq, note) {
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
  function selectString(num) {
    const st = STRINGS.find(s => s.num === num);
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
    if (_target) playReference(st.freq, st.name);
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

  function playSelected() {
    if (_target) {
      playReference(_target.freq, _target.name);
    } else if (_noteMidi != null) {
      playReference(midiToFreq(_noteMidi), noteName(_noteMidi));
    }
  }

  // ── View lifecycle ─────────────────────────────────────────────────
  function render(container) {
    if (!container) return;
    if (_running || _starting) stopMic();
    window.removeEventListener('resize', onWindowResize);
    _container = container;
    _target = null;
    resetDetectionState();

    container.innerHTML = `
      <div class="tuner-page">
        <!-- Banner -->
        <div class="tuner-banner">
          <div class="tuner-banner-text">
            <span class="tuner-banner-badge">🎛️ LIVE LADIČKA</span>
            <span class="tuner-banner-sub">Zahraj na strunu a uvidíš přesnou frekvenci i odchylku v centech</span>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="App.navigate('#/dashboard')">← Dashboard</button>
        </div>

        <!-- Main tuner card -->
        <div class="tuner-card">
          <div class="tuner-card-top">
            <span class="tuner-ref">A4 = 440 Hz</span>
            <button class="tuner-mic-btn" id="tuner-mic-btn" onclick="Tuner.toggleMic()" title="Zapnout nebo vypnout mikrofon">
              <span class="tuner-mic-dot is-off"></span> Spustit mikrofon
            </button>
          </div>

          <div class="tuner-note-readout">
            <div class="tuner-note-label">
              <span id="tuner-note-name">–</span><span class="tuner-note-oct" id="tuner-note-oct"></span>
            </div>
            <div class="tuner-freq-label" id="tuner-freq-label">— Hz</div>
          </div>

          <div class="tuner-gauge-box">
            <canvas id="tuner-gauge-canvas" aria-label="Ukazatel ladění"></canvas>
          </div>

          <div class="tuner-bigband is-idle" id="tuner-bigband">
            <span class="tuner-bigband-note" id="tuner-big-note">–</span>
          </div>

          <div class="tuner-history-box">
            <canvas id="tuner-history-canvas" aria-label="Historie ladění"></canvas>
          </div>

          <div class="tuner-status-row">
            <span class="tuner-status" id="tuner-status">Spusť mikrofon a začni ladit</span>
            <span class="tuner-target" id="tuner-target-label">Automatická detekce tónu</span>
          </div>
        </div>

        <!-- String targets -->
        <div class="tuner-strings-wrap">
          <div class="tuner-strings-head">
            <span>Zacílít strunu</span>
            <button class="tuner-auto-btn is-target" id="tuner-auto-btn" onclick="Tuner.setAuto()">AUTO</button>
          </div>
          <div class="tuner-strings">
            ${STRINGS.map(st => `
              <button class="tuner-string-btn" id="tuner-string-${st.num}" onclick="Tuner.selectString(${st.num})" title="${st.num}. struna – ${st.freq.toFixed(2)} Hz (klikni pro referenční tón)">
                <span class="tuner-string-note">${st.name}</span>
                <span class="tuner-string-meta">${st.num}. • ${st.freq.toFixed(1)} Hz</span>
              </button>
            `).join('')}
          </div>
          <div class="tuner-help">
            <span>🎤 Hraj blízko mikrofonu a silněji – slabý šum ladička ignoruje.</span>
            <button class="tuner-ref-btn" onclick="Tuner.playSelected()">▶ Přehrát referenční tón</button>
          </div>
        </div>
      </div>
    `;

    _els = {
      micBtn: document.getElementById('tuner-mic-btn'),
      noteName: document.getElementById('tuner-note-name'),
      noteOct: document.getElementById('tuner-note-oct'),
      freq: document.getElementById('tuner-freq-label'),
      bigNote: document.getElementById('tuner-big-note'),
      band: document.getElementById('tuner-bigband'),
      status: document.getElementById('tuner-status'),
      targetLabel: document.getElementById('tuner-target-label'),
      centsLabel: null,
      autoBtn: document.getElementById('tuner-auto-btn')
    };

    _gauge = document.getElementById('tuner-gauge-canvas');
    _historyCanvas = document.getElementById('tuner-history-canvas');
    _readoutCache = { note: '', freq: '', cents: '', status: '', band: '' };

    resizeCanvases();
    updateMicUI();
    updateReadouts(true);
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

  // ── Debug helper (ruční test detektoru bez mikrofonu) ─────────────
  function testPitch(freq, sampleRate = 48000) {
    const n = 2048;
    const buf = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      buf[i] = 0.5 * Math.sin(2 * Math.PI * freq * i / sampleRate)
        + 0.15 * Math.sin(4 * Math.PI * freq * i / sampleRate);
    }
    return detectPitch(buf, sampleRate);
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
    if (!_analyser || !_timeBuf) {
      return { running: _running, ctxState: _audioCtx ? _audioCtx.state : null, analyser: false };
    }
    _analyser.getFloatTimeDomainData(_timeBuf);
    let rms = 0;
    let peak = 0;
    for (let i = 0; i < _timeBuf.length; i++) {
      const v = _timeBuf[i];
      rms += v * v;
      if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    rms = Math.sqrt(rms / _timeBuf.length);
    return {
      running: _running,
      ctxState: _audioCtx ? _audioCtx.state : null,
      sampleRate: _audioCtx ? _audioCtx.sampleRate : null,
      rms,
      peak,
      detection: detectPitch(_timeBuf, _audioCtx.sampleRate)
    };
  }

  return {
    render,
    destroy,
    toggleMic,
    startMic,
    stopMic,
    selectString,
    setAuto,
    playSelected,
    playReference,
    isListening: () => _running,
    getState: () => ({
      running: _running,
      freq: _freq,
      cents: _cents,
      note: _noteMidi != null ? noteLabel(_noteMidi) : null,
      target: _target ? _target.label : null,
      clarity: _clarity
    }),
    _testPitch: testPitch,
    _simulate: simulate,
    _debugAudio: debugAudio
  };
})();
