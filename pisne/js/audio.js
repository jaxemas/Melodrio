/**
 * Melodrio Písně — malý web-audio engine.
 * Karplus–Strong syntéza drnknuté struny, metronom a referenční tón.
 */
(function () {
  'use strict';

  const U = window.PisneUtils;
  let _ctx = null;
  let _master = null;
  let _compressor = null;
  let _volume = 0.78;
  const _pluckCache = new Map();
  const _activeSources = new Set();

  function ensureContext() {
    if (!_ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error('Web Audio API není v tomto prohlížeči dostupné.');
      _ctx = new AudioCtx();
      _master = _ctx.createGain();
      _master.gain.value = _volume;
      _compressor = _ctx.createDynamicsCompressor();
      _compressor.threshold.value = -18;
      _compressor.knee.value = 18;
      _compressor.ratio.value = 4;
      _compressor.attack.value = 0.003;
      _compressor.release.value = 0.22;
      _master.connect(_compressor);
      _compressor.connect(_ctx.destination);
    }
    if (_ctx.state === 'suspended') {
      _ctx.resume().catch(() => {});
    }
    return _ctx;
  }

  function getContext() {
    return ensureContext();
  }

  function getVolume() {
    return _volume;
  }

  function setVolume(value) {
    _volume = U.clamp(Number(value) || 0, 0, 1);
    if (_master && _ctx) {
      _master.gain.setTargetAtTime(_volume, _ctx.currentTime, 0.02);
    }
    return _volume;
  }

  /**
   * Karplus–Strong plucked string. Buffer se generuje jednou pro každý MIDI tón.
   */
  function createPluckBuffer(ctx, midi) {
    const freq = U.noteToFreq(midi);
    const sampleRate = ctx.sampleRate;
    const delayLength = Math.max(2, Math.round(sampleRate / freq));
    const seconds = Math.min(3.4, Math.max(1.05, 7.5 / freq + 0.55));
    const length = Math.max(1, Math.floor(sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    const ring = new Float32Array(delayLength);

    let seed = (midi * 2654435761 + 12345) >>> 0;
    let lowpass = 0;
    for (let i = 0; i < delayLength; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = (seed / 4294967296) * 2 - 1;
      lowpass = lowpass * 0.55 + noise * 0.45;
      ring[i] = lowpass;
    }

    const damping = 0.9975 - U.clamp((freq - 70) / 9000, 0, 0.0065);
    let index = 0;
    for (let i = 0; i < length; i++) {
      const current = ring[index];
      const next = ring[(index + 1) % delayLength];
      data[i] = current;
      ring[index] = (current + next) * 0.5 * damping;
      index = (index + 1) % delayLength;
    }

    // normalization
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
    const scale = peak > 0 ? 0.72 / peak : 1;
    for (let i = 0; i < length; i++) data[i] *= scale;

    // fade-in / fade-out against clicks
    const fadeIn = Math.min(64, length);
    const fadeOut = Math.min(Math.floor(sampleRate * 0.08), Math.floor(length / 3));
    for (let i = 0; i < fadeIn; i++) data[i] *= i / fadeIn;
    for (let i = 0; i < fadeOut; i++) {
      data[length - 1 - i] *= i / fadeOut;
    }
    return buffer;
  }

  function getPluckBuffer(midi) {
    const ctx = ensureContext();
    const key = Math.round(midi);
    if (!_pluckCache.has(key)) {
      if (_pluckCache.size > 96) {
        const first = _pluckCache.keys().next().value;
        _pluckCache.delete(first);
      }
      _pluckCache.set(key, createPluckBuffer(ctx, key));
    }
    return _pluckCache.get(key);
  }

  function playMidi(midi, options = {}) {
    try {
      const ctx = ensureContext();
      const when = Number.isFinite(options.when) ? Math.max(ctx.currentTime, options.when) : ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = getPluckBuffer(midi);
      const gain = ctx.createGain();
      gain.gain.value = U.clamp(Number(options.gain) || 0.78, 0, 1.5);
      source.connect(gain);
      gain.connect(_master);
      source.start(when);
      _activeSources.add(source);
      source.onended = () => {
        _activeSources.delete(source);
        try { source.disconnect(); gain.disconnect(); } catch (error) { /* ignore */ }
      };
      return source;
    } catch (error) {
      return null;
    }
  }

  function playTone(midi, seconds = 1.5, options = {}) {
    try {
      const ctx = ensureContext();
      const now = ctx.currentTime + 0.02;
      const duration = Math.max(0.15, Number(seconds) || 1.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.025);
      gain.gain.setValueAtTime(0.22, now + Math.max(0.03, duration - 0.14));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      gain.connect(_master);

      const fundamental = ctx.createOscillator();
      fundamental.type = options.type || 'sine';
      fundamental.frequency.value = U.noteToFreq(midi);

      const harmonic = ctx.createOscillator();
      harmonic.type = 'triangle';
      harmonic.frequency.value = U.noteToFreq(midi) * 2;
      const harmonicGain = ctx.createGain();
      harmonicGain.gain.value = 0.16;

      fundamental.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      fundamental.start(now);
      harmonic.start(now);
      fundamental.stop(now + duration + 0.03);
      harmonic.stop(now + duration + 0.03);
      _activeSources.add(fundamental);
      fundamental.onended = () => {
        _activeSources.delete(fundamental);
        try {
          gain.disconnect();
          harmonicGain.disconnect();
        } catch (error) { /* ignore */ }
      };
      return fundamental;
    } catch (error) {
      return null;
    }
  }

  function click(accent = false, when = null) {
    try {
      const ctx = ensureContext();
      const time = Number.isFinite(when) ? Math.max(ctx.currentTime, when) : ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = accent ? 1560 : 1040;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.34 : 0.2, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
      osc.connect(gain);
      gain.connect(_master);
      osc.start(time);
      osc.stop(time + 0.08);
      _activeSources.add(osc);
      osc.onended = () => {
        _activeSources.delete(osc);
        try { osc.disconnect(); gain.disconnect(); } catch (error) { /* ignore */ }
      };
    } catch (error) { /* ignore */ }
  }

  function success() {
    try {
      const ctx = ensureContext();
      const now = ctx.currentTime + 0.01;
      [880, 1320].forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = now + index * 0.07;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.09, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        osc.connect(gain);
        gain.connect(_master);
        osc.start(start);
        osc.stop(start + 0.2);
      });
    } catch (error) { /* ignore */ }
  }

  function stopAll() {
    _activeSources.forEach(source => {
      try { source.stop(); } catch (error) { /* already stopped */ }
    });
    _activeSources.clear();
  }

  function unlock() {
    ensureContext();
  }

  window.PisneAudio = {
    unlock,
    getContext,
    playMidi,
    playTone,
    click,
    success,
    stopAll,
    getVolume,
    setVolume
  };
})();
