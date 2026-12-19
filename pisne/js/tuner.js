/**
 * Melodrio Písně — mikrofonní ladička.
 * Detekce výšky tónu pomocí normalizované autokorelace (NSDF).
 * Stejný princip jako ladička v Melodriu, zjednodušený pro potřeby
 * vybrnkávání a okamžitého vyhodnocení správnosti tónu.
 */
(function () {
  'use strict';

  const U = window.PisneUtils;
  const A4 = 440;
  const MIN_RMS = 0.012;
  const MIN_CLARITY = 0.72;
  const NOISE_FLOOR_FACTOR = 2.1;
  const MAX_GATE_RMS = 0.075;
  const DETECT_INTERVAL = 70;
  const SIGNAL_HOLD_MS = 780;
  const NOTE_START_FRAMES = 2;
  const NOTE_SWITCH_FRAMES = 2;
  const NOTE_HYSTERESIS_CENTS = 58;
  const FREQ_SMOOTHING = 0.35;

  let _running = false;
  let _starting = false;
  let _source = null;
  let _stream = null;
  let _analyser = null;
  let _timeBuf = null;
  let _centered = null;
  let _nsdfBuf = null;
  let _raf = 0;
  let _lastFrame = 0;
  let _lastDetect = 0;
  let _lastSignalAt = 0;
  let _noiseFloor = 0.004;
  let _frameRms = 0;
  let _freqSmooth = 0;
  let _noteMidi = null;
  let _pendingMidi = null;
  let _pendingFrames = 0;
  let _pendingSince = 0;
  let _lastResult = null;
  let _status = { state: 'idle', message: 'Mikrofon je vypnutý.' };
  const _listeners = new Set();
  const _statusListeners = new Set();

  function subscribe(listener) {
    if (typeof listener === 'function') _listeners.add(listener);
    return () => _listeners.delete(listener);
  }

  function onStatus(listener) {
    if (typeof listener === 'function') {
      _statusListeners.add(listener);
      listener(_status);
    }
    return () => _statusListeners.delete(listener);
  }

  function setStatus(state, message) {
    _status = { state, message };
    _statusListeners.forEach(listener => {
      try { listener(_status); } catch (error) { /* ignore */ }
    });
  }

  function emit(result) {
    _lastResult = result;
    _listeners.forEach(listener => {
      try { listener(result); } catch (error) { /* ignore */ }
    });
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function noteName(midi) {
    return U.midiToName(midi);
  }

  function noteOctave(midi) {
    return U.midiToOctave(midi);
  }

  function midiToFreq(midi) {
    return A4 * Math.pow(2, (midi - 69) / 12);
  }

  function detectPitch(buf, sampleRate) {
    const n = buf.length;
    if (!n) return null;

    let mean = 0;
    for (let i = 0; i < n; i++) mean += buf[i];
    mean /= n;

    if (!_centered || _centered.length !== n) _centered = new Float32Array(n);
    const centered = _centered;
    let rms = 0;
    for (let i = 0; i < n; i++) {
      const value = buf[i] - mean;
      centered[i] = value;
      rms += value * value;
    }
    rms = Math.sqrt(rms / n);
    _frameRms = rms;
    if (rms < MIN_RMS) return null;

    const minFreq = 70;
    const maxFreq = 1400;
    const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
    const maxLag = Math.min(n - 3, Math.ceil(sampleRate / minFreq));
    if (maxLag <= minLag) return null;

    if (!_nsdfBuf || _nsdfBuf.length < maxLag + 2) _nsdfBuf = new Float32Array(maxLag + 2);
    const nsdf = _nsdfBuf;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let acf = 0;
      let energy = 0;
      const limit = n - lag;
      for (let i = 0; i < limit; i++) {
        const a = centered[i];
        const b = centered[i + lag];
        acf += a * b;
        energy += a * a + b * b;
      }
      nsdf[lag] = energy > 1e-12 ? (2 * acf) / energy : 0;
    }

    let maxVal = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (nsdf[lag] > maxVal) maxVal = nsdf[lag];
    }
    if (maxVal < MIN_CLARITY) return null;

    const cutoff = maxVal * 0.9;
    let bestLag = -1;
    for (let lag = minLag + 1; lag < maxLag; lag++) {
      if (nsdf[lag] >= cutoff && nsdf[lag] >= nsdf[lag - 1] && nsdf[lag] >= nsdf[lag + 1]) {
        bestLag = lag;
        break;
      }
    }
    if (bestLag < 0) return null;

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

  function applyDetection(result) {
    const midiFloat = 69 + 12 * Math.log2(result.freq / A4);
    let nearestMidi = Math.round(midiFloat);

    if (_noteMidi != null) {
      const centsFromCurrent = Math.abs(1200 * Math.log2(result.freq / midiToFreq(_noteMidi)));
      if (centsFromCurrent <= NOTE_HYSTERESIS_CENTS) nearestMidi = _noteMidi;
    }

    let onsetAt = 0;
    if (nearestMidi !== _noteMidi) {
      if (nearestMidi === _pendingMidi) {
        _pendingFrames++;
      } else {
        _pendingMidi = nearestMidi;
        _pendingFrames = 1;
        _pendingSince = performance.now();
      }
      const required = _noteMidi == null ? NOTE_START_FRAMES : NOTE_SWITCH_FRAMES;
      if (_pendingFrames < required) return null;
      onsetAt = _pendingSince || performance.now();
      _noteMidi = nearestMidi;
      _pendingMidi = null;
      _pendingFrames = 0;
      _pendingSince = 0;
      _freqSmooth = result.freq;
    } else {
      _pendingMidi = null;
      _pendingFrames = 0;
      _pendingSince = 0;
      if (_freqSmooth <= 0) _freqSmooth = result.freq;
      else _freqSmooth += (result.freq - _freqSmooth) * FREQ_SMOOTHING;
    }

    const reference = midiToFreq(nearestMidi);
    const cents = 1200 * Math.log2(_freqSmooth / reference);
    return {
      hasSignal: true,
      midi: nearestMidi,
      note: noteName(nearestMidi),
      octave: noteOctave(nearestMidi),
      label: `${noteName(nearestMidi)}${noteOctave(nearestMidi)}`,
      freq: _freqSmooth,
      cents,
      clarity: result.clarity,
      rms: result.rms,
      at: performance.now(),
      onsetAt: onsetAt || performance.now()
    };
  }

  function loop(timestamp) {
    if (!_running || !_analyser) return;
    const dt = _lastFrame ? clamp((timestamp - _lastFrame) / 1000, 0.001, 0.06) : 0.016;
    _lastFrame = timestamp;

    if (timestamp - _lastDetect >= DETECT_INTERVAL) {
      _lastDetect = timestamp;
      _analyser.getFloatTimeDomainData(_timeBuf);
      const result = detectPitch(_timeBuf, _analyser.context.sampleRate);
      const confident = !!result && result.clarity >= MIN_CLARITY && result.rms >= signalGateRms();
      updateNoiseFloor(_frameRms, confident);

      if (confident) {
        _lastSignalAt = timestamp;
        const applied = applyDetection(result);
        if (applied) emit(applied);
      } else {
        _pendingMidi = null;
        _pendingFrames = 0;
        _pendingSince = 0;
        if (timestamp - _lastSignalAt > SIGNAL_HOLD_MS) {
          _freqSmooth = 0;
          if (_lastResult && _lastResult.hasSignal) {
            emit({
              hasSignal: false,
              midi: null,
              note: '',
              octave: '',
              label: '–',
              freq: 0,
              cents: 0,
              clarity: 0,
              rms: _frameRms,
              at: timestamp
            });
          }
        }
      }
    }
    _raf = requestAnimationFrame(loop);
  }

  async function start() {
    if (_running || _starting) return false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('error', 'Tento prohlížeč nepodporuje přístup k mikrofonu.');
      return false;
    }

    _starting = true;
    setStatus('starting', 'Spouštím mikrofon… Čekám na povolení přístupu.');
    try {
      _stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1
        }
      });

      const ctx = window.PisneAudio.getContext();
      if (ctx.state === 'suspended') await ctx.resume();
      _analyser = ctx.createAnalyser();
      _analyser.fftSize = 2048;
      _analyser.smoothingTimeConstant = 0;
      _source = ctx.createMediaStreamSource(_stream);
      _source.connect(_analyser);
      _timeBuf = new Float32Array(_analyser.fftSize);
      _centered = new Float32Array(_analyser.fftSize);

      _running = true;
      _starting = false;
      _lastFrame = 0;
      _lastDetect = 0;
      _lastSignalAt = performance.now();
      _noiseFloor = 0.004;
      _noteMidi = null;
      _pendingMidi = null;
      _pendingFrames = 0;
      _pendingSince = 0;
      _freqSmooth = 0;
      _lastResult = null;
      setStatus('running', 'Mikrofon běží. Zahraj tón a sleduj ladičku.');
      _raf = requestAnimationFrame(loop);
      return true;
    } catch (error) {
      _starting = false;
      _running = false;
      cleanup();
      const denied = error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      setStatus('error', denied
        ? 'Přístup k mikrofonu byl zamítnut. Povol ho v adresním řádku prohlížeče.'
        : 'Mikrofon se nepodařilo spustit. Zkontroluj, že ho nepoužívá jiná aplikace.');
      return false;
    }
  }

  function cleanup() {
    if (_source) {
      try { _source.disconnect(); } catch (error) { /* ignore */ }
      _source = null;
    }
    if (_stream) {
      try { _stream.getTracks().forEach(track => track.stop()); } catch (error) { /* ignore */ }
      _stream = null;
    }
    _analyser = null;
    _timeBuf = null;
  }

  function stop() {
    const wasRunning = _running || _starting;
    _running = false;
    _starting = false;
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0;
    cleanup();
    _freqSmooth = 0;
    _noteMidi = null;
    _pendingMidi = null;
    _pendingFrames = 0;
    _pendingSince = 0;
    _lastResult = null;
    if (wasRunning) setStatus('idle', 'Mikrofon je vypnutý.');
    emit({
      hasSignal: false,
      midi: null,
      note: '',
      octave: '',
      label: '–',
      freq: 0,
      cents: 0,
      clarity: 0,
      rms: 0,
      at: performance.now()
    });
  }

  async function toggle() {
    if (_running || _starting) {
      stop();
      return false;
    }
    return start();
  }

  /**
   * Debug pomůcka: ověří detektor na uměle vytvořeném tónu.
   */
  function testPitch(freq, sampleRate = 48000) {
    const n = 2048;
    const buffer = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      buffer[i] = 0.5 * Math.sin(2 * Math.PI * freq * i / sampleRate)
        + 0.14 * Math.sin(4 * Math.PI * freq * i / sampleRate);
    }
    return detectPitch(buffer, sampleRate);
  }

  function status() {
    return { ..._status, running: _running, starting: _starting };
  }

  window.PisneTuner = {
    subscribe,
    onStatus,
    start,
    stop,
    toggle,
    isRunning: () => _running,
    isStarting: () => _starting,
    getLastResult: () => _lastResult,
    getStatus: status,
    testPitch
  };
})();
