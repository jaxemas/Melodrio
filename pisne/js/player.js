/**
 * Melodrio Písně — přehrávač, vybrnkávání a ladička.
 *
 * Dva režimy:
 *  - Poslech: automatické přehrávání melodie s metronomem a posuvem not.
 *  - Vybrnkávání: aplikace čeká na tón z mikrofonu (nebo kliknutí na hmatník)
 *    a pomocí ladičky ověří, jestli je nota správná a naladěná.
 */
(function () {
  'use strict';

  const U = window.PisneUtils;
  const TOLERANCE_CENTS = 25;
  const HOLD_MS = 280;
  const DISPLAY_KEY = 'melodrio-pisne:display-mode';
  const FRET_COUNT = 8; // 0 … 8
  const TIMING_ON_TIME_BEATS = 0.45;
  const TIMING_CANDIDATE_BEATS = 0.6;
  const TIMING_FEEDBACK_MS = 900;
  const TIMING_ONSET_GAP_MS = 260;

  let _root = null;
  let _song = null;
  let _notes = [];
  let _scoreCtrl = null;
  let _displayMode = 'tab';
  let _zoom = 1;
  let _practice = false;
  let _playing = false;
  let _activeIndex = 0;
  let _index = 0;
  let _currentBeat = 0;
  let _startPerf = 0;
  let _startBeat = 0;
  let _lastBeat = 0;
  let _raf = 0;
  let _loop = false;
  let _metronome = true;
  let _tempoScale = 1;
  let _muted = false;
  let _statuses = {};
  let _completed = false;
  let _advancing = false;
  let _holdSince = 0;
  let _nextNoteAt = 0;
  let _suppressUntil = 0;
  let _lastMissAt = 0;
  let _wrongCandidate = null;
  let _advanceTimer = 0;
  let _lastPitch = null;
  let _stats = zeroStats();
  let _unsubscribeTuner = null;
  let _unsubscribeStatus = null;
  let _onResize = null;
  let _onKeyDown = null;

  // Hra v rytmu — nepřetržité vyhodnocování tónu i načasování.
  let _timing = false;              // volba hráče (checkbox)
  let _timingRunning = false;       // běží časová osa
  let _timingRaf = 0;
  let _timingStartPerf = 0;
  let _timingCountIn = 0;
  let _timingCountdown = null;
  let _timingCursor = -1;
  let _timingResults = {};
  let _timingLastClickBeat = -1;
  let _timingLastMidi = null;
  let _timingLastAt = 0;
  let _timingRms = 0;
  let _timingLastOnsetAt = 0;
  let _timingSuppressUntil = 0;
  let _timingFlashTimer = 0;

  function zeroStats() {
    return { hits: 0, near: 0, misses: 0, skipped: 0, centsSum: 0, centsCount: 0, streak: 0, bestStreak: 0 };
  }

  function $(selector) {
    return _root ? _root.querySelector(selector) : null;
  }

  function esc(value) {
    return U.escapeHtml(value);
  }

  function loadDisplayMode() {
    try {
      const saved = window.localStorage.getItem(DISPLAY_KEY);
      if (saved === 'notation' || saved === 'tab') return saved;
    } catch (error) { /* ignore */ }
    return 'tab';
  }

  function saveDisplayMode() {
    try { window.localStorage.setItem(DISPLAY_KEY, _displayMode); } catch (error) { /* ignore */ }
  }

  function songDuration() {
    if (!_song) return 0;
    return U.totalBeats(_song) * 60 / _song.bpm;
  }

  function totalNotes() {
    return _notes.length;
  }

  function isPlayableNote(note) {
    return Boolean(note) && !note.rest && Number.isFinite(Number(note.midi));
  }

  function playableCount() {
    return _notes.reduce((count, note) => count + (isPlayableNote(note) ? 1 : 0), 0);
  }

  function firstPlayableIndex() {
    for (let i = 0; i < _notes.length; i++) if (isPlayableNote(_notes[i])) return i;
    return -1;
  }

  function nextPlayableIndex(from) {
    for (let i = Math.max(0, from); i < _notes.length; i++) if (isPlayableNote(_notes[i])) return i;
    return -1;
  }

  function lastPlayableIndex() {
    for (let i = _notes.length - 1; i >= 0; i--) if (isPlayableNote(_notes[i])) return i;
    return -1;
  }

  function playableRank(index) {
    let rank = 0;
    for (let i = 0; i <= index && i < _notes.length; i++) if (isPlayableNote(_notes[i])) rank += 1;
    return rank;
  }

  function notePositionLabel(note) {
    return `${note.string}. struna · ${note.fret}. pražec`;
  }

  /* ── Životní cyklus ─────────────────────────────────────────────── */
  function render(root, songId) {
    destroy();
    _root = root;
    _song = PisneStore.get(songId);
    if (!_song) {
      root.innerHTML = notFoundTemplate();
      return;
    }
    _notes = _song.notes || [];
    _displayMode = loadDisplayMode();
    _zoom = 1;
    _practice = false;
    _timing = false;
    _timingRunning = false;
    _timingResults = {};
    _timingCursor = -1;
    _timingCountdown = null;
    _playing = false;
    _activeIndex = 0;
    _index = 0;
    _currentBeat = 0;
    _statuses = {};
    _completed = false;
    _advancing = false;
    _holdSince = 0;
    _nextNoteAt = 0;
    _suppressUntil = 0;
    _lastMissAt = 0;
    _wrongCandidate = null;
    _lastPitch = null;
    _stats = zeroStats();
    _loop = false;
    _metronome = true;
    _tempoScale = 1;
    _muted = false;

    if (!_notes.length) {
      root.innerHTML = textSongTemplate();
      return;
    }

    root.innerHTML = pageTemplate();
    bindEvents();
    mountScore();
    renderFretboard();
    updateAll();
    drawTunerGauge();

    _unsubscribeTuner = PisneTuner.subscribe(onPitch);
    _unsubscribeStatus = PisneTuner.onStatus(onTunerStatus);
    const last = PisneTuner.getLastResult();
    if (last) onPitch(last, true);
    onTunerStatus(PisneTuner.getStatus());

    _onResize = () => drawTunerGauge();
    window.addEventListener('resize', _onResize);
    _onKeyDown = handleGlobalKeyDown;
    document.addEventListener('keydown', _onKeyDown);
  }

  function destroy() {
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0;
    if (_advanceTimer) clearTimeout(_advanceTimer);
    _advanceTimer = 0;
    if (_timingRaf) cancelAnimationFrame(_timingRaf);
    _timingRaf = 0;
    if (_timingFlashTimer) clearTimeout(_timingFlashTimer);
    _timingFlashTimer = 0;
    _timingRunning = false;
    _timing = false;
    _timingResults = {};
    _timingCursor = -1;
    if (_unsubscribeTuner) _unsubscribeTuner();
    if (_unsubscribeStatus) _unsubscribeStatus();
    _unsubscribeTuner = null;
    _unsubscribeStatus = null;
    if (_onResize) window.removeEventListener('resize', _onResize);
    if (_onKeyDown) document.removeEventListener('keydown', _onKeyDown);
    _onResize = null;
    _onKeyDown = null;
    if (_playing) window.PisneAudio.stopAll();
    _playing = false;
    if (window.PisneTuner && PisneTuner.isRunning()) PisneTuner.stop();
    _root = null;
    _song = null;
    _notes = [];
    _scoreCtrl = null;
    _lastPitch = null;
    _wrongCandidate = null;
    _advancing = false;
    _completed = false;
  }

  /* ── Šablona stránky ────────────────────────────────────────────── */
  function headerTemplate() {
    const sig = U.parseTimeSignature(_song.timeSignature);
    const count = playableCount();
    const rests = totalNotes() - count;
    const restChip = rests
      ? `<span class="chip">𝄽 ${rests} ${rests === 1 ? 'pomlka' : rests < 5 ? 'pomlky' : 'pomlk'}</span>`
      : '';
    const noteChip = count
      ? `<span class="chip">♪ ${count} ${count === 1 ? 'nota' : count < 5 ? 'noty' : 'not'}</span>
         <span class="chip">⏱ ${U.formatTime(songDuration())}</span>${restChip}`
      : U.hasTextMaterial(_song)
        ? `<span class="chip">📄 textový přepis</span>${restChip}`
        : `<span class="chip">♪ 0 not</span>${restChip}`;
    const keyChip = _song.keySignature
      ? `<span class="chip">🎵 ${esc(_song.keySignature)}</span>`
      : '';
    const accidentalChip = Number(_song.keyAccidentals)
      ? `<span class="chip">${Number(_song.keyAccidentals) > 0 ? '♯' : '♭'} ${Math.abs(Number(_song.keyAccidentals))}× předznamenání</span>`
      : '';
    const chordChip = _song.chords.length
      ? `<span class="chip">🎸 ${_song.chords.length} ${_song.chords.length === 1 ? 'akord' : _song.chords.length < 5 ? 'akordy' : 'akordů'}</span>`
      : '';
    return `
      <div class="page-head">
        <div class="page-head-main">
          <a class="back-link" href="#/library">← Knihovna</a>
          <h1>${esc(_song.title)}</h1>
          <p class="page-subtitle">${esc(_song.artist)}</p>
          <div class="meta-chips">
            <span class="chip">🥁 ${_song.bpm} BPM</span>
            <span class="chip">🎼 ${sig[0]}/${sig[1]}</span>
            ${noteChip}
            ${keyChip}
            ${accidentalChip}
            ${chordChip}
          </div>
        </div>
        <div class="page-head-actions">
          <a class="btn btn-ghost" href="#/edit/${esc(_song.id)}">✍️ Upravit</a>
        </div>
      </div>`;
  }

  function pageTemplate() {
    const best = PisneStore.getBest(_song.id);
    const bestText = best ? `Nejlepší: ${best.accuracy} %` : 'Zatím bez rekordu';
    const lyrics = _song.lyrics ? esc(_song.lyrics) : 'Píseň zatím nemá slova. Můžeš je doplnit v editoru.';

    return `
      ${headerTemplate()}
      <div class="player-layout">
        <section class="card score-panel">
          <div class="score-toolbar">
            <div class="segmented" id="score-mode-switch" role="tablist" aria-label="Zobrazení not">
              <button type="button" data-mode="tab" class="${_displayMode === 'tab' ? 'active' : ''}">Tabulatura</button>
              <button type="button" data-mode="notation" class="${_displayMode === 'notation' ? 'active' : ''}">Noty</button>
            </div>
            <div class="score-toolbar-right">
              <div class="segmented" id="play-mode-switch" aria-label="Režim přehrávání">
                <button type="button" data-practice="0" class="${_practice ? '' : 'active'}">▶ Poslech</button>
                <button type="button" data-practice="1" class="${_practice ? 'active' : ''}">🤚 Vybrnkávání</button>
              </div>
              <div class="zoom-group" aria-label="Zvětšení not">
                <button type="button" class="icon-btn" id="zoom-out" title="Zmenšit">−</button>
                <span id="zoom-label">100 %</span>
                <button type="button" class="icon-btn" id="zoom-in" title="Zvětšit">+</button>
              </div>
            </div>
          </div>

          <div class="timing-flash" id="timing-flash" role="status" aria-live="polite"></div>

          <div class="score-scroll" id="score-scroll" tabindex="0" aria-label="Notový zápis">
            <div class="score-canvas" id="score-canvas"></div>
          </div>

          <div class="lyric-banner">
            <div class="lyric-current-wrap">
              <span class="lyric-kicker">Slovo</span>
              <span class="lyric-current" id="lyric-current">–</span>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" id="lyrics-toggle">Celý text</button>
          </div>
          <div class="lyrics-panel" id="lyrics-panel" hidden>
            <pre id="lyrics-full">${lyrics}</pre>
          </div>

          <div class="transport" id="transport">
            <div class="transport-left">
              <button type="button" class="btn btn-primary transport-play" id="play-btn" title="Přehrát">▶</button>
              <button type="button" class="icon-btn" id="restart-btn" title="Začít znovu">↺</button>
              <label class="check" id="loop-label"><input type="checkbox" id="loop-toggle"> Smyčka</label>
              <label class="check" id="metro-label"><input type="checkbox" id="metro-toggle" checked> Metronom</label>
            </div>
            <div class="transport-right">
              <span class="time-display" id="time-display">0:00 / ${U.formatTime(songDuration())}</span>
              <div class="tempo-control" id="tempo-control">
                <span>Tempo</span>
                <input type="range" id="tempo-slider" min="0.5" max="1.5" step="0.05" value="1" aria-label="Tempo přehrávání">
                <span id="tempo-label">100 %</span>
              </div>
              <button type="button" class="icon-btn" id="mute-btn" title="Ztlumit zvuk">🔊</button>
            </div>
          </div>

          <div class="practice-bar" id="practice-bar" hidden>
            <span class="practice-tip" id="practice-tip">🎤 Hraj do mikrofonu, nebo klikni na hmatník. Správný a naladěný tón notu rozsvítí zeleně.</span>
            <div class="practice-actions">
              <label class="check practice-timing" title="Nepřetržitě kontroluje tón i načasování podle metronomu">
                <input type="checkbox" id="timing-toggle"> ⏱ Hra v rytmu
              </label>
              <button type="button" class="btn btn-sm btn-ghost" id="skip-btn">Přeskočit →</button>
              <button type="button" class="btn btn-sm btn-ghost" id="reset-practice-btn">Reset</button>
            </div>
          </div>
        </section>

        <aside class="player-side">
          <div class="card target-card" id="target-card">
            <div class="target-kicker" id="target-kicker">AKTUÁLNÍ TÓN</div>
            <div class="target-body">
              <div class="target-note" id="target-note">–</div>
              <div class="target-info">
                <div class="target-string" id="target-string">–</div>
                <div class="target-frequency" id="target-frequency">–</div>
              </div>
            </div>
            <div class="target-progress">
              <div class="progress-track"><div class="progress-fill" id="target-progress-fill"></div></div>
              <span id="target-progress-label">0 / ${playableCount()}</span>
            </div>
            <div class="target-feedback" id="target-feedback">…</div>
          </div>

          <div class="card tuner-card">
            <div class="card-head">
              <span>🎛️ Ladička</span>
              <button type="button" class="btn btn-sm btn-soft" id="mic-btn">Spustit mikrofon</button>
            </div>
            <div class="tuner-readout">
              <div class="tuner-note" id="tuner-note">–</div>
              <div class="tuner-meta">
                <span id="tuner-freq">— Hz</span>
                <span class="tuner-cents" id="tuner-cents">–</span>
              </div>
            </div>
            <canvas id="tuner-canvas" height="150" aria-label="Ukazatel naladění"></canvas>
            <div class="tuner-message" id="tuner-message">Mikrofon je vypnutý.</div>
          </div>

          <div class="card stats-card">
            <div class="card-head">
              <span>📊 Vybrnkávání</span>
              <span class="muted" id="best-score">${bestText}</span>
            </div>
            <div class="stats-grid">
              <div><strong id="stat-hits">0</strong><span>správně</span></div>
              <div><strong id="stat-misses">0</strong><span>chyb</span></div>
              <div><strong id="stat-accuracy">–</strong><span>přesnost</span></div>
              <div><strong id="stat-streak">0</strong><span>série</span></div>
            </div>
            <div class="stats-foot">
              <span id="stat-avg">Ø odchylka: –</span>
              <button type="button" class="btn-link" id="reset-stats">reset</button>
            </div>
          </div>

          <div class="card fretboard-card">
            <div class="card-head">
              <span>🎸 Hmatník</span>
              <span class="muted">klikni pro tón</span>
            </div>
            <div class="fretboard" id="fretboard"></div>
            <div class="fretboard-readout" id="fretboard-note">Najeď na tón nebo klikni.</div>
          </div>
        </aside>
      </div>

      ${materialsSection({ includeText: false })}

      <div class="completion-overlay" id="completion-overlay" hidden>
        <div class="completion-card" role="dialog" aria-modal="true" aria-labelledby="completion-title">
          <div class="completion-emoji">🎉</div>
          <h2 id="completion-title">Dokončeno!</h2>
          <p class="completion-sub" id="completion-song">${esc(_song.title)}</p>
          <div class="completion-stats" id="completion-stats"></div>
          <div class="completion-actions">
            <button type="button" class="btn btn-primary" id="completion-again">Znovu vybrnkávat</button>
            <button type="button" class="btn btn-ghost" id="completion-listen">Přehrát ukázku</button>
            <a class="btn btn-ghost" href="#/library">Knihovna</a>
          </div>
        </div>
      </div>`;
  }

  function materialBlocks(includeText) {
    const blocks = [];
    const accidentals = Math.abs(Math.round(Number(_song.keyAccidentals) || 0));
    if (_song.keySignature || accidentals) {
      const keyPills = [];
      if (_song.keySignature) keyPills.push(`<span class="material-pill">${esc(_song.keySignature)}</span>`);
      if (accidentals) {
        const symbol = Number(_song.keyAccidentals) > 0 ? '♯' : '♭';
        keyPills.push(`<span class="material-pill">${symbol.repeat(Math.min(7, accidentals))} předznamenání</span>`);
      }
      blocks.push(`
        <div class="material-block material-key">
          <div class="material-title">🎵 Tónina</div>
          <div class="material-body">${keyPills.join('')}</div>
        </div>`);
    }
    if (_song.chords.length) {
      blocks.push(`
        <details class="material-block" open>
          <summary>
            <span class="material-title">🎸 Akordy</span>
            <span class="material-count">${_song.chords.length}</span>
          </summary>
          <div class="material-body chord-list">
            ${_song.chords.map(chord => `<span class="material-pill">${esc(chord)}</span>`).join('')}
          </div>
        </details>`);
    }
    if (String(_song.tablature || '').trim()) {
      blocks.push(`
        <details class="material-block material-wide" open>
          <summary>
            <span class="material-title">🎼 Tabulatura</span>
            <span class="material-count">textový přepis</span>
          </summary>
          <div class="material-body"><pre class="material-pre">${esc(_song.tablature)}</pre></div>
        </details>`);
    }
    if (String(_song.notation || '').trim()) {
      blocks.push(`
        <details class="material-block material-wide" open>
          <summary>
            <span class="material-title">🎵 Noty</span>
            <span class="material-count">textový přepis</span>
          </summary>
          <div class="material-body"><pre class="material-pre">${esc(_song.notation)}</pre></div>
        </details>`);
    }
    if (includeText && String(_song.lyrics || '').trim()) {
      blocks.push(`
        <details class="material-block material-wide" open>
          <summary>
            <span class="material-title">📝 Text písně</span>
            <span class="material-count">s akordy</span>
          </summary>
          <div class="material-body"><pre class="material-pre material-lyrics">${esc(_song.lyrics)}</pre></div>
        </details>`);
    }
    return blocks.join('');
  }

  function materialsSection(options = {}) {
    const includeText = Boolean(options.includeText);
    const blocks = materialBlocks(includeText);
    if (!blocks) return '';
    const title = options.title || '📄 Podklady písně';
    const subtitle = options.subtitle || 'akordy, tabulatura a textový přepis not';
    return `
      <section class="card materials-card">
        <div class="card-head">
          <span>${esc(title)}</span>
          <span class="muted">${esc(subtitle)}</span>
        </div>
        <div class="materials-grid">${blocks}</div>
      </section>`;
  }

  function textSongTemplate() {
    if (!U.hasTextMaterial(_song)) {
      return `${headerTemplate()}
        <div class="card empty-state">
          <div class="empty-state-icon">🎼</div>
          <h2>Tato píseň zatím nemá žádné noty ani textové podklady</h2>
          <p>Otevři editor a přidej noty, akordy, tabulaturu nebo text. Píseň pak můžeš hrát nebo si ji nechat přepsat pomocí AI.</p>
          <div class="empty-state-actions">
            <a class="btn btn-primary" href="#/edit/${esc(_song.id)}">✍️ Otevřít editor</a>
            <a class="btn btn-ghost" href="#/library">← Zpět na knihovnu</a>
          </div>
        </div>`;
    }
    return `${headerTemplate()}
      <section class="card materials-card text-song-card">
        <div class="card-head">
          <span>📄 Textový přepis</span>
          <span class="muted">bez strukturovaných not</span>
        </div>
        <p class="materials-intro">Tahle píseň je uložená jako textové podklady. Můžeš si je projít, upravit v editoru nebo doplnit noty pro vybrnkávání s ladičkou.</p>
        <div class="materials-grid">${materialBlocks(true)}</div>
        <div class="materials-actions">
          <a class="btn btn-primary" href="#/edit/${esc(_song.id)}">✍️ Upravit podklady</a>
          <a class="btn btn-ghost" href="#/ai">✨ Přepsat další píseň</a>
        </div>
      </section>`;
  }

  function notFoundTemplate() {
    return `
      <div class="card empty-state">
        <div class="empty-state-icon">🤔</div>
        <h2>Píseň nebyla nalezena</h2>
        <p>Možná byla smazána. Vrať se do knihovny a vyber jinou píseň.</p>
        <div class="empty-state-actions">
          <a class="btn btn-primary" href="#/library">← Zpět na knihovnu</a>
        </div>
      </div>`;
  }

  /* ── Události a zobrazení ───────────────────────────────────────── */
  function bindEvents() {
    $('#score-mode-switch')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-mode]');
      if (!button) return;
      const mode = button.getAttribute('data-mode');
      if (mode === _displayMode) return;
      _displayMode = mode === 'notation' ? 'notation' : 'tab';
      saveDisplayMode();
      mountScore();
      scrollToIndex(_practice ? _index : _activeIndex, true);
    });

    $('#play-mode-switch')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-practice]');
      if (!button) return;
      const wantsPractice = button.getAttribute('data-practice') === '1';
      if (wantsPractice === _practice) return;
      if (wantsPractice) enterPractice();
      else exitPractice();
    });

    $('#zoom-out')?.addEventListener('click', () => changeZoom(-0.1));
    $('#zoom-in')?.addEventListener('click', () => changeZoom(0.1));

    $('#play-btn')?.addEventListener('click', handlePlayButton);
    $('#restart-btn')?.addEventListener('click', () => {
      if (_timing) startTimingRun();
      else if (_practice) resetPractice();
      else restartPlayback();
    });
    $('#loop-toggle')?.addEventListener('change', event => { _loop = event.target.checked; });
    $('#metro-toggle')?.addEventListener('change', event => { _metronome = event.target.checked; });
    $('#tempo-slider')?.addEventListener('input', event => {
      _tempoScale = U.clamp(Number(event.target.value) || 1, 0.5, 1.5);
      const label = $('#tempo-label');
      if (label) label.textContent = `${Math.round(_tempoScale * 100)} %`;
      if (_playing) {
        _startBeat = _currentBeat;
        _startPerf = performance.now();
        _lastBeat = _currentBeat;
      }
      if (_timingRunning) {
        const beat = timingBeatNow();
        _timingStartPerf = performance.now() - beat * (60 / (_song.bpm * _tempoScale)) * 1000;
        _timingLastClickBeat = Math.floor(beat);
      }
    });

    $('#mute-btn')?.addEventListener('click', () => {
      _muted = !_muted;
      window.PisneAudio.setVolume(_muted ? 0 : 0.78);
      const button = $('#mute-btn');
      if (button) {
        button.textContent = _muted ? '🔇' : '🔊';
        button.title = _muted ? 'Zapnout zvuk' : 'Ztlumit zvuk';
      }
    });

    $('#mic-btn')?.addEventListener('click', async () => {
      window.PisneAudio.unlock();
      await PisneTuner.toggle();
    });

    $('#skip-btn')?.addEventListener('click', skipTarget);
    $('#reset-practice-btn')?.addEventListener('click', () => {
      if (_timing) startTimingRun();
      else resetPractice();
    });
    $('#timing-toggle')?.addEventListener('change', event => {
      if (event.target.checked) enableTiming();
      else disableTiming();
    });
    $('#reset-stats')?.addEventListener('click', () => {
      _stats = zeroStats();
      clearAllStatuses();
      updateStats();
      if (_timing && _practice) {
        startTimingRun();
      } else if (_practice) {
        goToPracticeIndex(0);
        setFeedback('Statistiky vynulovány. Zahraj první tón.', '');
      }
    });

    $('#lyrics-toggle')?.addEventListener('click', () => {
      const panel = $('#lyrics-panel');
      const button = $('#lyrics-toggle');
      if (!panel) return;
      panel.hidden = !panel.hidden;
      if (button) button.textContent = panel.hidden ? 'Celý text' : 'Skrýt text';
    });

    $('#score-canvas')?.addEventListener('click', event => {
      const group = event.target.closest('.score-note');
      if (!group) return;
      activateNote(Number(group.getAttribute('data-note-index')));
    });
    $('#score-canvas')?.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const group = event.target.closest('.score-note');
      if (!group) return;
      event.preventDefault();
      activateNote(Number(group.getAttribute('data-note-index')));
    });

    $('#fretboard')?.addEventListener('click', event => {
      const cell = event.target.closest('.fret-cell');
      if (!cell) return;
      pluckCell(cell);
    });
    $('#fretboard')?.addEventListener('mouseover', event => {
      const cell = event.target.closest('.fret-cell');
      if (!cell) return;
      const readout = $('#fretboard-note');
      if (readout) readout.textContent = `${cell.getAttribute('data-label')} · ${cell.getAttribute('data-string')}. struna, ${cell.getAttribute('data-fret')}. pražec`;
    });
    $('#fretboard')?.addEventListener('mouseleave', () => updateFretboardTarget());

    $('#completion-again')?.addEventListener('click', () => {
      hideCompletion();
      enterPractice();
    });
    $('#completion-listen')?.addEventListener('click', () => {
      hideCompletion();
      exitPractice(true);
      _currentBeat = 0;
      _activeIndex = 0;
      if (_scoreCtrl) {
        _scoreCtrl.setActive(0);
        _scoreCtrl.setPlayhead(0, false);
      }
      updateAll();
      play();
    });
    $('#completion-overlay')?.addEventListener('click', event => {
      if (event.target === event.currentTarget) hideCompletion();
    });
  }

  function mountScore() {
    const container = $('#score-canvas');
    if (!container || !_song) return;
    _scoreCtrl = PisneScore.mount(container, _song, { mode: _displayMode, zoom: _zoom });
    Object.keys(_statuses).forEach(key => {
      _scoreCtrl.setStatus(Number(key), _statuses[key]);
    });
    const active = _practice ? _index : _activeIndex;
    _scoreCtrl.setActive(active);
    if (_practice) {
      const item = _scoreCtrl.layout.items[_index];
      _scoreCtrl.setPlayhead(item ? item.beat : 0, true);
    } else {
      _scoreCtrl.setPlayhead(_currentBeat, _playing || _currentBeat > 0);
    }
    updateModeUI();
    window.requestAnimationFrame(() => scrollToIndex(active, false));
  }

  function changeZoom(delta) {
    _zoom = U.clamp(Math.round((_zoom + delta) * 10) / 10, 0.7, 1.4);
    mountScore();
    scrollToIndex(_practice ? _index : _activeIndex, true);
  }

  function updateAll() {
    updateModeUI();
    updateTargetCard(true);
    updateStats();
    updateLyrics();
    updateTimeDisplay();
    updateProgress();
    updateFretboardTarget();
  }

  function updateTargetCard(resetFeedback = false) {
    if (!_root || !_song) return;
    const card = $('#target-card');
    if (!card) return;
    const count = playableCount();
    const maxIndex = Math.max(0, totalNotes() - 1);
    const index = U.clamp(_practice ? _index : _activeIndex, 0, maxIndex);
    const note = _notes[index];

    if (_practice && _completed) {
      setText('#target-kicker', 'DOKONČENO');
      setText('#target-note', '🎉');
      setText('#target-string', 'Celá píseň');
      setText('#target-frequency', `${count} ${count === 1 ? 'nota' : count < 5 ? 'noty' : 'not'}`);
      setText('#target-progress-label', `${count} / ${count}`);
      const fill = $('#target-progress-fill');
      if (fill) fill.style.width = '100%';
      if (resetFeedback) setFeedback('Skvělá práce! Můžeš to zkusit znovu nebo si poslechnout ukázku.', 'good');
      return;
    }

    if (!note) {
      setText('#target-kicker', 'PŘIPRAVENO');
      setText('#target-note', '–');
      setText('#target-string', 'Přidej noty v editoru');
      setText('#target-frequency', '–');
      setText('#target-progress-label', `0 / ${count}`);
      return;
    }

    const beatTotal = U.totalBeats(_song) || 1;
    const rank = playableRank(index);
    const progress = _timingRunning
      ? (U.clamp(_currentBeat / beatTotal, 0, 1) * 100)
      : _practice
        ? (rank / Math.max(1, count)) * 100
        : (U.clamp(_currentBeat / beatTotal, 0, 1) * 100);
    const fill = $('#target-progress-fill');
    if (fill) fill.style.width = `${progress}%`;

    if (note.rest) {
      setText('#target-kicker', _playing || _timingRunning ? 'PAUZA' : 'AKTUÁLNÍ POZICE');
      setText('#target-note', window.PisneScore ? PisneScore.restGlyph(note.duration) : '𝄽');
      setText('#target-string', 'Pomlka — pauza bez tónu');
      setText('#target-frequency', '–');
      setText('#target-progress-label', `${rank} / ${count}`);
      if (resetFeedback) setFeedback('Pomlka znamená pauzu. Noty před i po ní navazují v rytmu.', '');
      updateFretboardTarget();
      return;
    }

    setText('#target-kicker', _timingRunning ? 'HRA V RYTMU' : _practice ? 'ZAHRAJ TENTO TÓN' : 'AKTUÁLNÍ TÓN');
    setText('#target-note', U.midiLabel(note.midi));
    setText('#target-string', notePositionLabel(note));
    setText('#target-frequency', `${U.noteToFreq(note.midi).toFixed(1)} Hz`);
    setText('#target-progress-label', `${Math.max(1, rank)} / ${count}`);

    if (resetFeedback) {
      setFeedback(defaultFeedback(), '');
    }
    updateFretboardTarget();
  }

  function defaultFeedback() {
    if (_practice && _completed) return 'Dokončeno! Můžeš to zkusit znovu.';
    if (_timingRunning) return 'Hraj v rytmu — zeleně = tón i čas, oranžově = tón ano, čas ne.';
    if (_practice) return 'Zahraj tón a podrž ho, dokud ladička nesvítí zeleně. Můžeš i kliknout na hmatník.';
    if (_playing) return 'Hraj podle ukázky — ladička ti ukáže, jestli sedíš.';
    return 'Spusť ukázku, nebo přepni na Vybrnkávání a hraj podle ladičky.';
  }

  function setFeedback(text, tone = '') {
    const element = $('#target-feedback');
    if (element) element.textContent = text;
    const card = $('#target-card');
    if (!card) return;
    card.classList.remove('is-good', 'is-near', 'is-bad');
    if (tone) card.classList.add(`is-${tone}`);
  }

  function setText(selector, text) {
    const element = $(selector);
    if (element && element.textContent !== text) element.textContent = text;
  }

  function updateStats() {
    const attempts = _stats.hits + _stats.near + _stats.misses;
    const accuracy = attempts ? Math.round((_stats.hits / attempts) * 100) : 0;
    setText('#stat-hits', String(_stats.hits));
    setText('#stat-misses', String(_stats.misses));
    setText('#stat-accuracy', attempts ? `${accuracy} %` : '–');
    setText('#stat-streak', String(_stats.streak));
    const avg = _stats.centsCount ? Math.round(_stats.centsSum / _stats.centsCount) : null;
    const near = _stats.near ? ` · oranžově: ${_stats.near}` : '';
    const skipped = _stats.skipped ? ` · přeskočeno: ${_stats.skipped}` : '';
    setText('#stat-avg', `Ø odchylka: ${avg == null ? '–' : `${avg} ¢`}${near}${skipped}`);
    const best = PisneStore.getBest(_song.id);
    setText('#best-score', best ? `Nejlepší: ${best.accuracy} %` : 'Zatím bez rekordu');
  }

  function updateLyrics() {
    const count = totalNotes();
    if (!count) return;
    const index = U.clamp(_practice ? _index : _activeIndex, 0, count - 1);
    const note = _notes[index];
    let text = '♪';
    if (note) {
      if (note.rest) text = window.PisneScore ? PisneScore.restGlyph(note.duration) : '𝄽';
      else if (note.lyric) text = note.lyric;
    }
    setText('#lyric-current', _completed ? '—' : text);
  }

  function updateModeUI() {
    const modeButtons = _root ? _root.querySelectorAll('#score-mode-switch button') : [];
    modeButtons.forEach(button => {
      button.classList.toggle('active', button.getAttribute('data-mode') === _displayMode);
    });
    const practiceButtons = _root ? _root.querySelectorAll('#play-mode-switch button') : [];
    practiceButtons.forEach(button => {
      button.classList.toggle('active', (button.getAttribute('data-practice') === '1') === _practice);
    });

    setText('#zoom-label', `${Math.round(_zoom * 100)} %`);
    const playButton = $('#play-btn');
    if (playButton) {
      if (_timingRunning) {
        playButton.textContent = '🎯';
        playButton.title = 'Hra v rytmu běží — hraj podle metronomu';
        playButton.disabled = true;
        playButton.classList.remove('is-playing');
      } else {
        playButton.disabled = false;
        playButton.textContent = _practice ? '🔊' : (_playing ? '⏸' : '▶');
        playButton.title = _practice ? 'Přehrát referenční tón' : (_playing ? 'Pozastavit' : 'Přehrát ukázku');
        playButton.classList.toggle('is-playing', _playing && !_practice);
      }
    }
    const restart = $('#restart-btn');
    if (restart) restart.title = _timing ? 'Spustit hru v rytmu znovu' : _practice ? 'Začít vybrnkávání znovu' : 'Začít přehrávání znovu';

    const loop = $('#loop-toggle');
    const metro = $('#metro-toggle');
    const tempo = $('#tempo-slider');
    if (loop) loop.disabled = _practice;
    if (metro) metro.disabled = _practice && !_timing;
    if (tempo) tempo.disabled = _practice && !_timing;
    $('#loop-label')?.classList.toggle('is-disabled', _practice);
    $('#metro-label')?.classList.toggle('is-disabled', _practice && !_timing);
    $('#tempo-control')?.classList.toggle('is-disabled', _practice && !_timing);

    const practiceBar = $('#practice-bar');
    if (practiceBar) practiceBar.hidden = !_practice;
    const timingToggle = $('#timing-toggle');
    if (timingToggle) {
      timingToggle.checked = _timing;
      timingToggle.disabled = false;
    }
    const skip = $('#skip-btn');
    if (skip) skip.disabled = _completed || _timingRunning;
    const reset = $('#reset-practice-btn');
    if (reset) reset.disabled = _completed && !_timing;

    const mic = $('#mic-btn');
    if (mic) mic.classList.toggle('is-hint', _practice && !PisneTuner.isRunning() && !_completed && !_timingRunning);

    updatePracticeTip();
    updateTimeDisplay();
  }

  function updateTimeDisplay() {
    if (!_song) return;
    if (_timingRunning) {
      const total = songDuration();
      const current = U.clamp(_currentBeat * 60 / _song.bpm, 0, total);
      setText('#time-display', `${U.formatTime(current)} / ${U.formatTime(total)}`);
    } else if (_practice) {
      const count = playableCount();
      const current = _completed ? count : Math.min(playableRank(_index), count);
      setText('#time-display', `${current} / ${count} not`);
    } else {
      const total = songDuration();
      const current = U.totalBeats(_song) > 0 ? (_currentBeat * 60 / _song.bpm) : 0;
      setText('#time-display', `${U.formatTime(current)} / ${U.formatTime(total)}`);
    }
  }

  function updateProgress() {
    if (!_song || !_scoreCtrl) return;
    const total = U.totalBeats(_song) || 1;
    const fill = $('#target-progress-fill');
    if (fill) {
      const index = _practice ? _index : _activeIndex;
      const percent = _timingRunning
        ? (U.clamp(_currentBeat / total, 0, 1) * 100)
        : _practice
          ? (_completed ? 100 : (playableRank(index) / Math.max(1, playableCount())) * 100)
          : (U.clamp(_currentBeat / total, 0, 1) * 100);
      fill.style.width = `${percent}%`;
    }
    updateTimeDisplay();
  }

  function updateFretboardTarget() {
    if (!_root) return;
    const cells = _root.querySelectorAll('.fret-cell');
    cells.forEach(cell => cell.classList.remove('is-target', 'is-pitch'));
    const note = _notes[_practice ? _index : _activeIndex];
    if (!note) return;
    if (note.rest) {
      const readout = $('#fretboard-note');
      if (readout) readout.textContent = 'Pomlka — pauza, tady se nehraje.';
      return;
    }
    cells.forEach(cell => {
      const midi = Number(cell.getAttribute('data-midi'));
      if (midi === note.midi) cell.classList.add('is-pitch');
      if (Number(cell.getAttribute('data-string')) === Number(note.string)
        && Number(cell.getAttribute('data-fret')) === Number(note.fret)) {
        cell.classList.add('is-target');
      }
    });
    const readout = $('#fretboard-note');
    if (readout) {
      readout.textContent = `${_practice ? 'Cíl' : 'Tón'}: ${U.midiLabel(note.midi)} · ${notePositionLabel(note)}`;
    }
  }

  function renderFretboard() {
    const container = $('#fretboard');
    if (!container) return;
    const frets = Array.from({ length: FRET_COUNT + 1 }, (_, index) => index);
    const header = `<div class="fret-row fret-header"><span class="fret-string-label"></span><div class="fret-cells">${frets.map(fret => `<span class="fret-number">${fret}</span>`).join('')}</div></div>`;
    const rows = U.STRINGS.map(string => `
      <div class="fret-row" data-string-row="${string.num}">
        <span class="fret-string-label" title="${string.num}. struna">${string.label}</span>
        <div class="fret-cells">
          ${frets.map(fret => {
            const midi = U.positionToMidi(string.num, fret);
            const label = U.midiLabel(midi);
            return `<button type="button" class="fret-cell${fret === 0 ? ' is-open' : ''}" data-string="${string.num}" data-fret="${fret}" data-midi="${midi}" data-label="${label}" title="${label} · ${string.num}. struna, ${fret}. pražec" aria-label="${label}, ${fret}. pražec"></button>`;
          }).join('')}
        </div>
      </div>`).join('');
    container.innerHTML = header + rows;
    updateFretboardTarget();
  }

  function scrollToIndex(index, smooth = true) {
    if (!_scoreCtrl) return;
    const scroll = $('#score-scroll');
    if (!scroll) return;
    const x = _scoreCtrl.noteX(index);
    const targetLeft = Math.max(0, x - scroll.clientWidth * 0.32);
    if (Math.abs(scroll.scrollLeft - targetLeft) < 28) return;
    if (typeof scroll.scrollTo === 'function') {
      scroll.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
    } else {
      scroll.scrollLeft = targetLeft;
    }
  }

  /* ── Přehrávání ukázky ──────────────────────────────────────────── */
  function handlePlayButton() {
    if (_practice) {
      if (_timingRunning) return;
      playReference();
      return;
    }
    if (_playing) pause();
    else play();
  }

  function play() {
    if (!_song || !_notes.length) return;
    if (_playing) return;
    if (_completed) {
      _completed = false;
      _index = 0;
      _activeIndex = 0;
      hideCompletion();
    }
    const total = U.totalBeats(_song);
    if (_currentBeat >= total - 0.001) {
      _currentBeat = 0;
      _activeIndex = 0;
      if (_scoreCtrl) {
        _scoreCtrl.setActive(0);
        _scoreCtrl.setPlayhead(0, true);
      }
    }
    window.PisneAudio.unlock();
    _playing = true;
    _startPerf = performance.now();
    _startBeat = _currentBeat;
    _lastBeat = _currentBeat - 0.01;
    updateModeUI();
    updateTargetCard(true);
    if (_scoreCtrl) _scoreCtrl.setPlayhead(_currentBeat, true);
    _raf = requestAnimationFrame(tick);
  }

  function pause() {
    _playing = false;
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0;
    updateModeUI();
    if (_scoreCtrl) _scoreCtrl.setPlayhead(_currentBeat, true);
    updateProgress();
  }

  function restartPlayback() {
    if (_playing) {
      _currentBeat = 0;
      _startBeat = 0;
      _startPerf = performance.now();
      _lastBeat = -0.01;
      _activeIndex = 0;
      if (_scoreCtrl) {
        _scoreCtrl.setActive(0);
        _scoreCtrl.setPlayhead(0, true);
      }
      updateTargetCard(true);
      updateLyrics();
      updateProgress();
      scrollToIndex(0, true);
      return;
    }
    _currentBeat = 0;
    _activeIndex = 0;
    if (_scoreCtrl) {
      _scoreCtrl.setActive(0);
      _scoreCtrl.setPlayhead(0, false);
    }
    updateTargetCard(true);
    updateLyrics();
    updateProgress();
    scrollToIndex(0, true);
  }

  function tick(timestamp) {
    if (!_playing || !_song) return;
    const secondsPerBeat = 60 / (_song.bpm * _tempoScale);
    const total = U.totalBeats(_song);
    let current = _startBeat + (timestamp - _startPerf) / 1000 / secondsPerBeat;
    if (current > total) current = total;
    if (current < 0) current = 0;

    const items = _scoreCtrl ? _scoreCtrl.layout.items : [];
    let active = _activeIndex;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.beat > _lastBeat && item.beat <= current + 0.00001) {
        if (!item.note.rest) window.PisneAudio.playMidi(item.note.midi, { gain: 0.72 });
        active = item.index;
      }
      if (item.beat <= current + 0.00001) active = item.index;
      else break;
    }

    if (_metronome && _scoreCtrl) {
      const measureLen = _scoreCtrl.layout.measureLen;
      let beat = Math.floor(_lastBeat) + 1;
      if (beat <= _lastBeat + 0.000001) beat += 1;
      while (beat <= current + 0.00001) {
        if (beat >= 0) {
          const accent = Math.abs(beat % measureLen) < 0.000001;
          window.PisneAudio.click(accent);
        }
        beat += 1;
      }
    }

    _currentBeat = current;
    _lastBeat = current;

    if (active !== _activeIndex) {
      _activeIndex = active;
      if (_scoreCtrl) _scoreCtrl.setActive(active);
      updateTargetCard(false);
      updateLyrics();
      updateFretboardTarget();
      scrollToIndex(active, true);
    }

    if (_scoreCtrl) _scoreCtrl.setPlayhead(current, true);
    updateProgress();

    if (current >= total - 0.00001) {
      if (_loop) {
        _currentBeat = 0;
        _activeIndex = 0;
        _startBeat = 0;
        _startPerf = timestamp;
        _lastBeat = -0.01;
        if (_scoreCtrl) {
          _scoreCtrl.setActive(0);
          _scoreCtrl.setPlayhead(0, true);
        }
        updateTargetCard(true);
        updateLyrics();
        updateProgress();
        scrollToIndex(0, true);
        _raf = requestAnimationFrame(tick);
        return;
      }
      _playing = false;
      _raf = 0;
      _activeIndex = Math.max(0, _notes.length - 1);
      if (_scoreCtrl) {
        _scoreCtrl.setActive(_activeIndex);
        _scoreCtrl.setPlayhead(total, true);
      }
      updateModeUI();
      setFeedback('Doznělo. Můžeš si píseň zahrát podle ladičky, nebo přepnout na Vybrnkávání.', '');
      return;
    }

    _raf = requestAnimationFrame(tick);
  }

  /* ── Aktivace noty / stav not ───────────────────────────────────── */
  function activateNote(index) {
    if (!_song || !_notes.length || _timingRunning) return;
    const safeIndex = U.clamp(index, 0, _notes.length - 1);
    const note = _notes[safeIndex];
    if (!note) return;
    const item = _scoreCtrl ? _scoreCtrl.layout.items[safeIndex] : null;

    if (_practice) {
      if (note.rest) {
        const next = nextPlayableIndex(safeIndex);
        if (next >= 0) activateNote(next);
        return;
      }
      if (_advanceTimer) clearTimeout(_advanceTimer);
      _advanceTimer = 0;
      _advancing = false;
      _completed = false;
      _holdSince = 0;
      _nextNoteAt = 0;
      _wrongCandidate = null;
      hideCompletion();
      goToPracticeIndex(safeIndex);
      _suppressUntil = performance.now() + 900;
      window.PisneAudio.playMidi(note.midi, { gain: 0.55 });
      setFeedback(`Cíl nastaven na ${U.midiLabel(note.midi)} · ${notePositionLabel(note)}.`, '');
      return;
    }

    if (_playing) pause();
    _currentBeat = item ? item.beat : 0;
    _activeIndex = safeIndex;
    if (_scoreCtrl) {
      _scoreCtrl.setActive(safeIndex);
      _scoreCtrl.setPlayhead(_currentBeat, true);
    }
    updateTargetCard(true);
    updateLyrics();
    updateProgress();
    scrollToIndex(safeIndex, true);
    if (note.rest) {
      setFeedback('Pomlka — tady se nehraje, jen drží pauzu.', '');
      return;
    }
    window.PisneAudio.playMidi(note.midi, { gain: 0.6 });
    setFeedback(`Přesunuto na ${U.midiLabel(note.midi)} · ${notePositionLabel(note)}.`, '');
  }

  function goToPracticeIndex(index) {
    if (!_notes.length || !_scoreCtrl) return;
    const resolved = isPlayableNote(_notes[index]) ? index : nextPlayableIndex(index);
    if (resolved < 0) return;
    _index = U.clamp(resolved, 0, _notes.length - 1);
    _activeIndex = _index;
    const item = _scoreCtrl.layout.items[_index];
    _scoreCtrl.setActive(_index);
    _scoreCtrl.setPlayhead(item ? item.beat : 0, true);
    updateTargetCard(true);
    updateLyrics();
    updateFretboardTarget();
    updateProgress();
    scrollToIndex(_index, true);
  }

  function applyNoteStatus(index, status, persist = true) {
    if (persist) {
      if (status) _statuses[index] = status;
      else delete _statuses[index];
    }
    if (_scoreCtrl) _scoreCtrl.setStatus(index, status);
  }

  function clearAllStatuses() {
    _statuses = {};
    if (_scoreCtrl) _scoreCtrl.clearStatuses();
  }

  /* ── Režim vybrnkávání ──────────────────────────────────────────── */
  function enterPractice() {
    if (!_notes.length) return;
    if (!playableCount()) {
      setFeedback('Píseň nemá žádné hratelné noty — jen pomlky. Přidej noty v editoru.', 'bad');
      return;
    }
    if (_playing) pause();
    _practice = true;
    _completed = false;
    _advancing = false;
    hideCompletion();
    resetPractice();
    if (_timing) {
      if (PisneTuner.isRunning()) startTimingRun();
      else enableTiming();
    }
    updateModeUI();
    if (!PisneTuner.isRunning() && !_timing) {
      setFeedback('🎤 Spusť mikrofon v panelu ladičky, nebo hraj klikáním na hmatník.', '');
    }
  }

  function exitPractice(silent = false) {
    if (!_practice) return;
    if (_advanceTimer) clearTimeout(_advanceTimer);
    _advanceTimer = 0;
    stopTimingRun();
    _timing = false;
    _practice = false;
    _completed = false;
    _advancing = false;
    _holdSince = 0;
    hideCompletion();
    const count = _notes.length;
    const index = U.clamp(_index, 0, Math.max(0, count - 1));
    _activeIndex = index;
    if (_scoreCtrl) {
      const item = _scoreCtrl.layout.items[index];
      _currentBeat = item ? item.beat : 0;
      _scoreCtrl.setActive(index);
      _scoreCtrl.setPlayhead(_currentBeat, false);
    }
    updateModeUI();
    updateTargetCard(true);
    updateLyrics();
    updateProgress();
    scrollToIndex(index, true);
    if (!silent) setFeedback(defaultFeedback(), '');
  }

  function resetPractice() {
    if (_advanceTimer) clearTimeout(_advanceTimer);
    _advanceTimer = 0;
    _completed = false;
    _advancing = false;
    _holdSince = 0;
    _nextNoteAt = 0;
    _suppressUntil = 0;
    _lastMissAt = 0;
    _wrongCandidate = null;
    _stats = zeroStats();
    clearAllStatuses();
    hideCompletion();
    if (_practice) {
      const first = firstPlayableIndex();
      if (first >= 0) {
        goToPracticeIndex(first);
        const target = _notes[first];
        setFeedback(`Zahraj první tón: ${U.midiLabel(target.midi)} · ${notePositionLabel(target)}.`, '');
      }
    }
    updateStats();
    updateModeUI();
    updateProgress();
  }

  function skipTarget() {
    if (!_practice || _completed || _timingRunning) return;
    if (_advanceTimer) clearTimeout(_advanceTimer);
    _advanceTimer = 0;
    _advancing = false;
    _stats.skipped += 1;
    _stats.streak = 0;
    updateStats();
    advanceTarget();
  }

  function handlePracticePitch(result) {
    if (!_practice || _completed) return;
    if (_timingRunning) {
      handleTimingPitch(result);
      return;
    }
    if (_advancing) return;
    if (!result.hasSignal) {
      _holdSince = 0;
      _wrongCandidate = null;
      return;
    }
    const now = performance.now();
    if (now < _nextNoteAt || now < _suppressUntil) return;
    const target = _notes[_index];
    if (!isPlayableNote(target)) return;

    if (result.midi === target.midi) {
      const abs = Math.abs(result.cents);
      if (abs <= TOLERANCE_CENTS) {
        if (!_holdSince) _holdSince = now;
        if (!_statuses[_index]) applyNoteStatus(_index, 'near', false);
        setFeedback(`🎯 ${result.label} ${U.formatCents(result.cents)} — v zeleném pásmu, drž…`, 'good');
        if (now - _holdSince >= HOLD_MS) markCorrect();
      } else {
        _holdSince = 0;
        if (!_statuses[_index]) applyNoteStatus(_index, 'near', false);
        const direction = result.cents > 0 ? 'vysoko' : 'nízko';
        setFeedback(`🎯 ${result.label} je ${direction} (${U.formatCents(result.cents)}). ${result.cents > 0 ? 'Povol strunu.' : 'Přitlač strunu.'}`, 'near');
      }
      return;
    }

    _holdSince = 0;
    if (!_wrongCandidate || _wrongCandidate.midi !== result.midi) {
      _wrongCandidate = { midi: result.midi, since: now, counted: false };
    }
    if (!_wrongCandidate.counted && now - _wrongCandidate.since >= 250) {
      _wrongCandidate.counted = true;
      countMiss(result);
    }
    setFeedback(`🎯 Ladička slyší ${result.label || 'jiný tón'}, ale cíl je ${U.midiLabel(target.midi)}.`, 'bad');
  }

  function handleListenPitch(result) {
    if (!result.hasSignal || !_playing) return;
    if (!_song) return;
    const target = _notes[_activeIndex];
    if (!isPlayableNote(target)) return;
    if (result.midi === target.midi) {
      const abs = Math.abs(result.cents);
      setFeedback(`🎤 ${result.label} ${U.formatCents(result.cents)} — ${abs <= TOLERANCE_CENTS ? 'sedí s ukázkou.' : 'tón sedí, dolad to.'}`, abs <= TOLERANCE_CENTS ? 'good' : 'near');
    } else {
      setFeedback(`🎤 Slyším ${result.label}, ukázka právě hraje ${U.midiLabel(target.midi)}.`, 'bad');
    }
  }

  function countMiss(result) {
    _lastMissAt = performance.now();
    _stats.misses += 1;
    _stats.streak = 0;
    applyNoteStatus(_index, 'wrong', true);
    updateStats();
  }

  function markCorrect() {
    if (!_practice || _advancing || _completed) return;
    const target = _notes[_index];
    if (!isPlayableNote(target)) return;
    const cents = _lastPitch && _lastPitch.hasSignal && _lastPitch.midi === target.midi
      ? Math.abs(Number(_lastPitch.cents) || 0)
      : 0;
    _stats.hits += 1;
    _stats.streak += 1;
    _stats.bestStreak = Math.max(_stats.bestStreak, _stats.streak);
    _stats.centsSum += cents;
    _stats.centsCount += 1;
    applyNoteStatus(_index, 'correct', true);
    updateStats();
    setFeedback(`✅ ${U.midiLabel(target.midi)} ${U.formatCents(cents)} — správně!`, 'good');
    window.PisneAudio.success();
    _advancing = true;
    _holdSince = 0;
    if (_advanceTimer) clearTimeout(_advanceTimer);
    _advanceTimer = setTimeout(() => {
      _advanceTimer = 0;
      advanceTarget();
    }, 480);
  }

  function advanceTarget() {
    if (!_practice) return;
    _advancing = false;
    _nextNoteAt = performance.now() + 450;
    _wrongCandidate = null;
    const next = nextPlayableIndex(_index + 1);
    if (next < 0) {
      completePractice();
      return;
    }
    _index = next;
    goToPracticeIndex(next);
    const target = _notes[next];
    setFeedback(`Další tón: ${U.midiLabel(target.midi)} · ${notePositionLabel(target)}.`, '');
  }

  function completePractice() {
    if (_completed) return;
    _completed = true;
    _advancing = false;
    _holdSince = 0;
    const attempts = _stats.hits + _stats.near + _stats.misses;
    const accuracy = attempts ? Math.round((_stats.hits / attempts) * 100) : 0;
    const avgCents = _stats.centsCount ? Math.round(_stats.centsSum / _stats.centsCount) : 0;
    const total = playableCount();
    const previous = PisneStore.getBest(_song.id);
    const best = _stats.hits > 0
      ? PisneStore.saveBest(_song.id, {
        accuracy,
        hits: _stats.hits,
        near: _stats.near,
        misses: _stats.misses,
        total,
        avgCents
      })
      : previous;
    const record = accuracy > (previous ? previous.accuracy : -1) && _stats.hits > 0;
    updateTargetCard(true);
    updateStats();
    updateModeUI();
    updateProgress();
    if (_scoreCtrl) {
      _scoreCtrl.setPlayhead(U.totalBeats(_song), true);
    }
    const stats = $('#completion-stats');
    if (stats) {
      stats.innerHTML = `
        <div><strong>${accuracy} %</strong><span>přesnost</span></div>
        <div><strong>${_stats.hits} / ${total}</strong><span>správně</span></div>
        <div><strong>${_stats.near}</strong><span>oranžově</span></div>
        <div><strong>${_stats.misses}</strong><span>chyb</span></div>
        <div><strong>${_stats.bestStreak}</strong><span>série</span></div>`;
    }
    setText('#completion-song', `${_song.title} · Ø odchylka ${avgCents} ¢${record ? ' · 🏆 nový rekord!' : ''}`);
    const overlay = $('#completion-overlay');
    if (overlay) overlay.hidden = false;
    window.dispatchEvent(new CustomEvent('pisne:score', {
      detail: {
        songId: _song.id,
        title: _song.title,
        accuracy,
        hits: _stats.hits,
        near: _stats.near,
        misses: _stats.misses,
        skipped: _stats.skipped,
        total,
        avgCents,
        best: best ? best.accuracy : accuracy,
        record
      }
    }));
  }

  function hideCompletion() {
    const overlay = $('#completion-overlay');
    if (overlay) overlay.hidden = true;
  }

  /* ── Hra v rytmu ────────────────────────────────────────────────── */
  function timingSpb() {
    return 60 / ((_song ? _song.bpm : 100) * _tempoScale);
  }

  function timingBeatNow() {
    return (performance.now() - _timingStartPerf) / 1000 / timingSpb();
  }

  function timingMeasureLen() {
    return _scoreCtrl && _scoreCtrl.layout && _scoreCtrl.layout.measureLen
      ? Math.max(1, _scoreCtrl.layout.measureLen)
      : 4;
  }

  /**
   * Po kliknutí na hmatník zní reprodukovaný tón. Potlačení mikrofonu
   * držíme jen do těsně před další notou, aby se v rychlém tempu
   * nezablokovalo vyhodnocení navazujícího tónu.
   */
  function timingClickSuppressMs() {
    const items = _scoreCtrl && _scoreCtrl.layout ? (_scoreCtrl.layout.items || []) : [];
    const cursor = _timingCursor;
    const next = items[Math.max(0, cursor + 1)];
    let ms = 300;
    if (next) {
      const beat = timingBeatNow();
      const untilNextMs = (next.beat - beat) * timingSpb() * 1000;
      if (Number.isFinite(untilNextMs)) {
        ms = Math.min(ms, Math.max(90, untilNextMs - 70));
      }
    }
    return ms;
  }

  async function enableTiming() {
    const toggle = $('#timing-toggle');
    if (!_practice) {
      if (toggle) toggle.checked = false;
      return;
    }
    if (!playableCount()) {
      if (toggle) toggle.checked = false;
      setFeedback('Hra v rytmu potřebuje noty. Tahle píseň má jen pomlky.', 'bad');
      return;
    }
    if (!PisneTuner.isRunning()) {
      const started = await PisneTuner.start();
      const stillChecked = $('#timing-toggle');
      if (!started) {
        if (stillChecked) stillChecked.checked = false;
        _timing = false;
        setFeedback('🎤 Hra v rytmu potřebuje mikrofon. Povol přístup a zkus to znovu.', 'bad');
        updateModeUI();
        return;
      }
      if (stillChecked && !stillChecked.checked) return;
    }
    _timing = true;
    startTimingRun();
    updateModeUI();
  }

  function disableTiming() {
    _timing = false;
    stopTimingRun();
    _completed = false;
    hideCompletion();
    resetPractice();
    setFeedback('Hra v rytmu vypnuta. Vybrnkávání zase čeká na každý tón.', '');
    updateModeUI();
  }

  function startTimingRun() {
    if (!_practice || !_song || !_scoreCtrl || !playableCount()) return;
    stopTimingRun();
    _metronome = true;
    const metroToggle = $('#metro-toggle');
    if (metroToggle) metroToggle.checked = true;
    _completed = false;
    _advancing = false;
    _holdSince = 0;
    _stats = zeroStats();
    _statuses = {};
    _scoreCtrl.clearStatuses();
    _timingResults = {};
    _timingCursor = -1;
    _timingCountdown = null;
    _timingLastMidi = null;
    _timingLastAt = 0;
    _timingRms = 0;
    _timingLastOnsetAt = 0;
    _timingSuppressUntil = 0;
    _timingCountIn = timingMeasureLen();
    _timingStartPerf = performance.now() + _timingCountIn * timingSpb() * 1000;
    _timingLastClickBeat = -_timingCountIn - 1;
    _timingRunning = true;
    _currentBeat = 0;
    hideCompletion();
    clearTimingFlash();
    const first = firstPlayableIndex();
    if (first >= 0) {
      _index = first;
      _activeIndex = first;
      _scoreCtrl.setActive(first);
      scrollToIndex(first, false);
    }
    _scoreCtrl.setPlayhead(0, false);
    updateStats();
    updateModeUI();
    updateTimingCountdown(_timingCountIn);
    _timingRaf = requestAnimationFrame(timingTick);
  }

  function stopTimingRun() {
    _timingRunning = false;
    if (_timingRaf) cancelAnimationFrame(_timingRaf);
    _timingRaf = 0;
    if (_timingFlashTimer) clearTimeout(_timingFlashTimer);
    _timingFlashTimer = 0;
    _timingCountdown = null;
    _timingLastMidi = null;
    _timingRms = 0;
    clearTimingFlash();
  }

  function timingTick(timestamp) {
    if (!_timingRunning || !_song || !_scoreCtrl) return;
    const layout = _scoreCtrl.layout;
    const items = layout.items || [];
    const total = U.totalBeats(_song) || 1;
    let beat = (timestamp - _timingStartPerf) / 1000 / timingSpb();
    if (beat > total) beat = total;

    if (_metronome) {
      const measure = Math.max(1, layout.measureLen || 4);
      while (_timingLastClickBeat + 1 <= beat + 0.0001) {
        const next = _timingLastClickBeat + 1;
        _timingLastClickBeat = next;
        const position = ((next % measure) + measure) % measure;
        window.PisneAudio.click(position === 0);
      }
    } else {
      _timingLastClickBeat = Math.floor(beat);
    }

    if (beat < 0) {
      const remaining = Math.max(1, Math.ceil(-beat));
      if (remaining !== _timingCountdown) updateTimingCountdown(remaining);
      updateProgress();
      _timingRaf = requestAnimationFrame(timingTick);
      return;
    }

    if (_timingCountdown !== null) {
      _timingCountdown = null;
      setFeedback('Hraj! Drž se metronomu a hraj přesně.', '');
    }

    let cursor = _timingCursor;
    while (cursor + 1 < items.length && items[cursor + 1].beat <= beat + 0.0001) {
      cursor += 1;
      if (cursor > 0) finalizeTimingItem(items[cursor - 1]);
    }
    _currentBeat = U.clamp(beat, 0, total);
    if (cursor !== _timingCursor) {
      _timingCursor = cursor;
      if (cursor >= 0) selectTimingItem(items[cursor]);
    }
    _scoreCtrl.setPlayhead(_currentBeat, true);
    updateProgress();

    if (beat >= total - 0.0001) {
      for (let i = Math.max(0, _timingCursor); i < items.length; i++) finalizeTimingItem(items[i]);
      _timingRunning = false;
      if (_timingRaf) cancelAnimationFrame(_timingRaf);
      _timingRaf = 0;
      completePractice();
      return;
    }
    _timingRaf = requestAnimationFrame(timingTick);
  }

  function updateTimingCountdown(remaining) {
    _timingCountdown = remaining;
    setText('#target-kicker', 'PŘIPRAV SE');
    setText('#target-note', String(remaining));
    setText('#target-string', `Hra v rytmu začne za ${remaining} ${remaining === 1 ? 'dobu' : remaining < 5 ? 'doby' : 'dob'}`);
    setText('#target-frequency', 'Poslouchej metronom');
    setText('#target-progress-label', `0 / ${playableCount()}`);
    const fill = $('#target-progress-fill');
    if (fill) fill.style.width = '0%';
    updateLyrics();
  }

  function selectTimingItem(item) {
    if (!item || !_scoreCtrl) return;
    _index = U.clamp(item.index, 0, Math.max(0, _notes.length - 1));
    _activeIndex = _index;
    _scoreCtrl.setActive(_index);
    updateTargetCard(false);
    updateLyrics();
    updateFretboardTarget();
    scrollToIndex(_index, true);
  }

  function finalizeTimingItem(item) {
    if (!_timingRunning || !item || !isPlayableNote(item.note)) return;
    if (_timingResults[item.index]) return;
    recordTimingResult(item, 'wrong', null, 'Špatně');
  }

  function recordTimingResult(item, outcome, cents, text) {
    if (!item || _timingResults[item.index]) return;
    _timingResults[item.index] = outcome;
    const index = item.index;
    const value = Number(cents);
    if (outcome === 'correct') {
      _stats.hits += 1;
      _stats.streak += 1;
      _stats.bestStreak = Math.max(_stats.bestStreak, _stats.streak);
      if (Number.isFinite(value)) {
        _stats.centsSum += Math.abs(value);
        _stats.centsCount += 1;
      }
      applyNoteStatus(index, 'correct', true);
      setFeedback(text || 'Správně — tón i čas.', 'good');
      showTimingFlash('Správně', 'good');
    } else if (outcome === 'near') {
      _stats.near += 1;
      _stats.streak = 0;
      if (Number.isFinite(value)) {
        _stats.centsSum += Math.abs(value);
        _stats.centsCount += 1;
      }
      applyNoteStatus(index, 'near', true);
      setFeedback(text || 'Tón ano, čas ne.', 'near');
      showTimingFlash(text || 'Tón ano, čas ne', 'near');
    } else {
      _stats.misses += 1;
      _stats.streak = 0;
      applyNoteStatus(index, 'wrong', true);
      setFeedback(text || 'Špatně.', 'bad');
      showTimingFlash(text || 'Špatně', 'bad');
    }
    updateStats();
  }

  function handleTimingPitch(result) {
    if (!_timingRunning || _completed) return;
    const now = result.at || performance.now();
    if (!result.hasSignal) {
      _timingLastMidi = null;
      _timingRms = 0;
      return;
    }
    if (now < _timingSuppressUntil) return;
    const midi = result.midi;
    if (!Number.isFinite(midi)) return;
    const rms = Number(result.rms) || 0;
    const attack = rms > _timingRms * 1.55 + 0.003;
    const changed = _timingLastMidi !== midi;
    const gap = now - _timingLastAt > TIMING_ONSET_GAP_MS;
    _timingLastAt = now;
    _timingLastMidi = midi;
    _timingRms = _timingRms > 0 ? _timingRms * 0.7 + rms * 0.3 : rms;
    if (!changed && !gap && !attack) return;
    if (now - _timingLastOnsetAt < 130) return;
    _timingLastOnsetAt = now;
    const onsetAt = Number(result.onsetAt) || now;
    evaluateTimingOnset(midi, result.cents, onsetAt);
  }

  function evaluateTimingOnset(midi, cents, onsetAt = performance.now()) {
    if (!_timingRunning || !_scoreCtrl || _completed) return;
    const reference = Number.isFinite(onsetAt) ? onsetAt : performance.now();
    const beat = (reference - _timingStartPerf) / 1000 / timingSpb();
    if (beat < 0) return;
    const items = _scoreCtrl.layout.items || [];
    const cursor = _timingCursor;
    if (cursor < 0) return;
    const candidates = [];
    for (let i = Math.max(0, cursor - 1); i <= Math.min(items.length - 1, cursor + 1); i++) {
      const item = items[i];
      if (!isPlayableNote(item.note)) continue;
      if (i === cursor) {
        candidates.push({ item, delta: beat - item.beat });
      } else {
        const delta = beat - item.beat;
        if (Math.abs(delta) <= TIMING_CANDIDATE_BEATS) candidates.push({ item, delta });
      }
    }
    if (!candidates.length) {
      showTimingFlash('Špatně', 'bad');
      return;
    }
    candidates.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    const best = candidates[0];
    let judged = best;
    let outcome = 'wrong';
    let text = 'Špatně';
    const inTune = Math.abs(Number(cents) || 0) <= TOLERANCE_CENTS;

    if (midi === best.item.note.midi) {
      if (!inTune) {
        outcome = 'near';
        text = 'Dolaď tón';
      } else if (Math.abs(best.delta) > TIMING_ON_TIME_BEATS) {
        outcome = 'near';
        text = 'Tón ano, čas ne';
      } else {
        outcome = 'correct';
        text = 'Správně';
      }
    } else {
      const alternate = candidates.find(candidate => candidate.item.note.midi === midi);
      if (alternate) {
        judged = alternate;
        outcome = 'near';
        text = inTune ? 'Tón ano, čas ne' : 'Dolaď tón';
      }
    }
    if (_timingResults[judged.item.index]) return;
    recordTimingResult(judged.item, outcome, Number(cents) || 0, text);
  }

  function showTimingFlash(text, tone) {
    const element = $('#timing-flash');
    if (!element) return;
    element.textContent = text;
    element.className = `timing-flash is-${tone} is-visible`;
    if (_timingFlashTimer) clearTimeout(_timingFlashTimer);
    _timingFlashTimer = setTimeout(() => {
      _timingFlashTimer = 0;
      element.classList.remove('is-visible');
    }, TIMING_FEEDBACK_MS);
  }

  function clearTimingFlash() {
    const element = $('#timing-flash');
    if (!element) return;
    element.textContent = '';
    element.className = 'timing-flash';
  }

  function updatePracticeTip() {
    const tip = $('#practice-tip');
    if (!tip) return;
    tip.innerHTML = _timing
      ? '⏱ <strong>Hra v rytmu</strong>: hraj s metronomem. <span class="tip-good">Zeleně</span> = tón i čas, <span class="tip-near">oranžově</span> = tón ano, čas ne, <span class="tip-bad">červeně</span> = špatně.'
      : '🎤 Hraj do mikrofonu, nebo klikni na hmatník. Správný a naladěný tón notu rozsvítí zeleně.';
  }

  function playReference() {
    if (!_practice || !_notes.length) return;
    const target = _notes[_index];
    if (!isPlayableNote(target)) return;
    window.PisneAudio.unlock();
    _suppressUntil = performance.now() + 1800;
    _holdSince = 0;
    window.PisneAudio.playTone(target.midi, 1.4);
    setFeedback(`🔊 Referenční tón: ${U.midiLabel(target.midi)} (${U.noteToFreq(target.midi).toFixed(1)} Hz).`, '');
  }

  function pluckCell(cell) {
    const string = Number(cell.getAttribute('data-string'));
    const fret = Number(cell.getAttribute('data-fret'));
    const midi = Number(cell.getAttribute('data-midi'));
    const label = U.midiLabel(midi);
    window.PisneAudio.unlock();
    window.PisneAudio.playMidi(midi, { gain: 0.62 });
    const readout = $('#fretboard-note');
    if (readout) readout.textContent = `${label} · ${string}. struna, ${fret}. pražec`;

    if (_timingRunning) {
      // Kliknutí na hmatník je brané jako zahraný tón; mikrofon na chvíli
      // potlačíme, aby slyšel i reprodukovaný klik a nepočítal ho dvakrát.
      const now = performance.now();
      _timingSuppressUntil = now + timingClickSuppressMs();
      _timingLastMidi = midi;
      _timingLastAt = now;
      _timingLastOnsetAt = now;
      _lastPitch = { hasSignal: true, midi, label, cents: 0 };
      if (timingBeatNow() >= 0) evaluateTimingOnset(midi, 0);
      return;
    }

    if (_practice && !_completed && !_advancing) {
      const target = _notes[_index];
      if (!isPlayableNote(target)) return;
      if (midi === target.midi) {
        _lastPitch = { hasSignal: true, midi, label, cents: 0 };
        markCorrect();
      } else {
        countMiss({ midi, label });
        setFeedback(`🎯 Zahrál jsi ${label}, ale cíl je ${U.midiLabel(target.midi)}.`, 'bad');
      }
    } else if (!_practice) {
      setFeedback(`🎸 ${label} · ${string}. struna, ${fret}. pražec.`, '');
    }
  }

  function handleGlobalKeyDown(event) {
    const tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target.isContentEditable) return;
    if (event.code === 'Space' || event.key === ' ') {
      if (tag === 'button' || tag === 'a') return;
      event.preventDefault();
      handlePlayButton();
      return;
    }
    if (event.key === 'ArrowRight' && _practice && !_completed) {
      const tag2 = (event.target.tagName || '').toLowerCase();
      if (tag2 !== 'button' && tag2 !== 'a') {
        event.preventDefault();
        skipTarget();
      }
    }
    if (event.key === 'Escape') hideCompletion();
  }

  /* ── Ladička ────────────────────────────────────────────────────── */
  function onPitch(result, initial = false) {
    _lastPitch = result;
    updateTunerReadout(result);
    drawTunerGauge();
    if (initial) return;
    if (_practice && !_completed) {
      handlePracticePitch(result);
    } else if (!_practice && _playing) {
      handleListenPitch(result);
    }
  }

  function updateTunerReadout(result) {
    if (!_root) return;
    const note = $('#tuner-note');
    const freq = $('#tuner-freq');
    const cents = $('#tuner-cents');
    if (!note || !freq || !cents) return;
    if (result && result.hasSignal) {
      note.textContent = result.label || U.midiLabel(result.midi);
      note.classList.add('has-signal');
      freq.textContent = `${Number(result.freq).toFixed(1)} Hz`;
      cents.textContent = U.formatCents(result.cents);
      note.classList.remove('is-tuned', 'is-close', 'is-off');
      cents.classList.remove('is-tuned', 'is-close', 'is-off');
      const abs = Math.abs(result.cents);
      const band = abs <= 5 ? 'is-tuned' : abs <= 18 ? 'is-close' : 'is-off';
      note.classList.add(band);
      cents.classList.add(band);
    } else {
      note.textContent = '–';
      note.classList.remove('has-signal', 'is-tuned', 'is-close', 'is-off');
      freq.textContent = '— Hz';
      cents.textContent = '–';
      cents.classList.remove('is-tuned', 'is-close', 'is-off');
    }
  }

  function onTunerStatus(status) {
    if (!_root) return;
    if (!status.running && _timingRunning && !status.starting) {
      _timing = false;
      stopTimingRun();
      _completed = false;
      hideCompletion();
      const toggle = $('#timing-toggle');
      if (toggle) toggle.checked = false;
      updateModeUI();
      updateTargetCard(false);
      updateProgress();
      setFeedback('🎤 Mikrofon se vypnul, takže se Hra v rytmu zastavila. Spusť mikrofon a zapni ji znovu.', 'bad');
    }
    const button = $('#mic-btn');
    const message = $('#tuner-message');
    if (button) {
      if (status.running) {
        button.innerHTML = '<span class="mic-dot"></span> Vypnout mikrofon';
        button.classList.add('is-live');
        button.classList.remove('is-starting');
        button.disabled = false;
      } else if (status.starting) {
        button.innerHTML = '<span class="mic-dot is-loading"></span> Spouštím…';
        button.classList.add('is-starting');
        button.classList.remove('is-live');
        button.disabled = true;
      } else {
        button.innerHTML = '<span class="mic-dot is-off"></span> Spustit mikrofon';
        button.classList.remove('is-live', 'is-starting');
        button.disabled = false;
      }
      button.classList.toggle('is-hint', _practice && !status.running && !_completed);
    }
    if (message) {
      message.textContent = status.message || 'Mikrofon je vypnutý.';
      message.classList.toggle('is-error', status.state === 'error');
      message.classList.toggle('is-live', status.state === 'running');
    }
    if (!status.running) {
      updateTunerReadout({ hasSignal: false });
      drawTunerGauge();
    } else {
      drawTunerGauge();
    }
  }

  function drawTunerGauge() {
    if (!_root) return;
    const canvas = $('#tuner-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(190, Math.round(rect.width || 260));
    const height = 150;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height - 30;
    const radius = Math.min(width * 0.39, 82);
    const span = Math.PI * 0.82;
    const start = -Math.PI / 2 - span / 2;
    const end = -Math.PI / 2 + span / 2;
    const angleFor = value => -Math.PI / 2 + (U.clamp(value, -50, 50) / 50) * (span / 2);

    const signal = _lastPitch && _lastPitch.hasSignal;
    const cents = signal ? U.clamp(_lastPitch.cents, -50, 50) : 0;
    const abs = Math.abs(cents);
    const inTune = signal && abs <= 5;
    const close = signal && abs <= 18;
    const needleColor = !signal ? 'rgba(143, 163, 191, 0.55)' : inTune ? '#66ff5c' : close ? '#f2c94c' : '#f05252';

    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, end);
    ctx.stroke();

    const greenStart = angleFor(-10);
    const greenEnd = angleFor(10);
    ctx.save();
    ctx.strokeStyle = signal ? 'rgba(102, 255, 92, 0.22)' : 'rgba(102, 255, 92, 0.14)';
    ctx.lineWidth = 8;
    if (inTune) {
      ctx.shadowColor = 'rgba(102, 255, 92, 0.65)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(102, 255, 92, 0.55)';
    }
    ctx.beginPath();
    ctx.arc(cx, cy, radius, greenStart, greenEnd);
    ctx.stroke();
    ctx.restore();

    for (let value = -50; value <= 50; value += 10) {
      const angle = angleFor(value);
      const major = value % 50 === 0 || value === 0;
      const inner = radius - (major ? 16 : 10);
      const outer = radius - 3;
      ctx.strokeStyle = Math.abs(value) <= 10
        ? 'rgba(102, 255, 92, 0.7)'
        : 'rgba(201, 221, 247, 0.42)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = 'rgba(201, 221, 247, 0.72)';
        ctx.font = '700 10px Inter, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const labelRadius = radius - 28;
        ctx.fillText(String(value), cx + Math.cos(angle) * labelRadius, cy + Math.sin(angle) * labelRadius);
      }
    }

    const needleAngle = angleFor(cents);
    const innerR = 14;
    const outerR = radius - 7;
    ctx.save();
    ctx.strokeStyle = needleColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    if (signal) {
      ctx.shadowColor = needleColor;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(needleAngle) * innerR, cy + Math.sin(needleAngle) * innerR);
    ctx.lineTo(cx + Math.cos(needleAngle) * outerR, cy + Math.sin(needleAngle) * outerR);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = needleColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.font = '600 9px Inter, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('A4 = 440 Hz', 8, 8);
    if (signal) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.fillText(`${Math.round(cents) > 0 ? '+' : ''}${Math.round(cents)} ¢`, width - 8, 8);
    }
  }

  window.PisnePlayer = {
    render,
    destroy,
    isPractice: () => _practice,
    isPlaying: () => _playing
  };
})();
