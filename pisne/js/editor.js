/**
 * Melodrio Písně — editor not, tabulatury a slov.
 * Editor pracuje s pracovní kopií písně, takže uživatel může kdykoliv odejít
 * bez uložení (s upozorněním), nebo si vše nejdřív přehrát.
 */
(function () {
  'use strict';

  const U = window.PisneUtils;
  const PREVIEW_MODE_KEY = 'melodrio-pisne:editor-preview-mode';
  const PREVIEW_CONTENT_KEY = 'melodrio-pisne:editor-preview-content';
  const PREVIEW_TEXT_KEY = 'melodrio-pisne:editor-preview-text';

  let _root = null;
  let _song = null;
  let _isNew = false;
  let _dirty = false;
  let _previewCtrl = null;
  let _previewMode = 'tab';
  let _previewContent = 'both';
  let _previewShowText = true;
  let _previewPlaying = false;
  let _previewTimers = [];
  let _previewActive = -1;
  let _onBeforeUnload = null;
  let _onKeyDown = null;
  let _previewDebounce = null;

  function $(selector) {
    return _root ? _root.querySelector(selector) : null;
  }

  function esc(value) {
    return U.escapeHtml(value);
  }

  function loadPreviewMode() {
    try {
      const saved = window.localStorage.getItem(PREVIEW_MODE_KEY);
      if (saved === 'notation' || saved === 'tab') return saved;
    } catch (error) { /* ignore */ }
    return 'tab';
  }

  function savePreviewMode() {
    try { window.localStorage.setItem(PREVIEW_MODE_KEY, _previewMode); } catch (error) { /* ignore */ }
  }

  function loadPreviewContent() {
    try {
      const saved = window.localStorage.getItem(PREVIEW_CONTENT_KEY);
      if (saved === 'both' || saved === 'notes' || saved === 'chords') return saved;
    } catch (error) { /* ignore */ }
    return 'both';
  }

  function savePreviewContent() {
    try { window.localStorage.setItem(PREVIEW_CONTENT_KEY, _previewContent); } catch (error) { /* ignore */ }
  }

  function loadPreviewShowText() {
    try {
      const saved = window.localStorage.getItem(PREVIEW_TEXT_KEY);
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (error) { /* ignore */ }
    return true;
  }

  function savePreviewShowText() {
    try { window.localStorage.setItem(PREVIEW_TEXT_KEY, _previewShowText ? '1' : '0'); } catch (error) { /* ignore */ }
  }

  function render(root, songId) {
    destroy();
    _root = root;
    const existing = songId && songId !== 'new' ? PisneStore.get(songId) : null;
    _isNew = !existing;
    _song = existing ? U.deepClone(existing) : PisneStore.newSongTemplate();
    _dirty = false;
    _previewMode = loadPreviewMode();
    _previewContent = loadPreviewContent();
    _previewShowText = loadPreviewShowText();
    _previewPlaying = false;
    _previewActive = -1;

    root.innerHTML = pageTemplate();
    bindEvents();
    fillFields();
    renderNoteList();
    renderEditorFretboard();
    renderPreview();
    updateSummary();
    updateDirtyBadge();

    _onBeforeUnload = event => {
      if (!_dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', _onBeforeUnload);
    _onKeyDown = handleKeyDown;
    document.addEventListener('keydown', _onKeyDown);
  }

  function destroy() {
    stopPreviewPlayback();
    if (_previewDebounce) clearTimeout(_previewDebounce);
    _previewDebounce = null;
    if (_onBeforeUnload) window.removeEventListener('beforeunload', _onBeforeUnload);
    if (_onKeyDown) document.removeEventListener('keydown', _onKeyDown);
    _onBeforeUnload = null;
    _onKeyDown = null;
    window.PisneAudio.stopAll();
    _root = null;
    _song = null;
    _previewCtrl = null;
    _isNew = false;
    _dirty = false;
    _previewPlaying = false;
    _previewActive = -1;
  }

  function pageTemplate() {
    const deleteButton = _isNew
      ? ''
      : '<button type="button" class="btn btn-danger-soft" id="delete-song">🗑 Smazat</button>';

    return `
      <div class="page-head">
        <div class="page-head-main">
          <a class="back-link" href="#/library">← Knihovna</a>
          <h1 id="editor-heading">${_isNew ? 'Nová píseň' : 'Upravit píseň'}</h1>
          <p class="page-subtitle">Noty, tabulatura, akordy i slova na jednom místě.</p>
          <div class="meta-chips">
            <span class="chip" id="editor-summary">0 not</span>
            <span class="chip chip-muted" id="dirty-badge">Uloženo</span>
          </div>
        </div>
        <div class="page-head-actions">
          ${deleteButton}
          <button type="button" class="btn btn-ghost" id="save-play-btn">💾 Uložit a hrát</button>
          <button type="button" class="btn btn-primary" id="save-btn">💾 Uložit</button>
        </div>
      </div>

      <div class="editor-layout">
        <div class="editor-left">
          <section class="card editor-card">
            <div class="card-head"><span>📝 Detaily písně</span></div>
            <div class="field-grid">
              <label class="field field-wide">
                <span>Název</span>
                <input type="text" id="field-title" maxlength="90" placeholder="Název písně" autocomplete="off">
              </label>
              <label class="field field-wide">
                <span>Interpret / autor</span>
                <input type="text" id="field-artist" maxlength="90" placeholder="Kdo píseň napsal" autocomplete="off">
              </label>
              <label class="field">
                <span>Tempo (BPM)</span>
                <input type="number" id="field-bpm" min="30" max="260" step="1" inputmode="numeric">
              </label>
              <label class="field">
                <span>Takt</span>
                <select id="field-time"></select>
              </label>
              <label class="field">
                <span>Tónina</span>
                <input type="text" id="field-key" maxlength="40" placeholder="např. Am, C dur, E mixolydický" autocomplete="off">
              </label>
              <label class="field">
                <span>Předznamenání</span>
                <select id="field-accidentals" aria-label="Předznamenání na začátku skladby"></select>
              </label>
            </div>
            <p class="field-hint">Předznamenání se vykreslí na začátku notového zápisu jako křížky (#) nebo bé (♭).</p>
          </section>

          <section class="card editor-card">
            <div class="card-head">
              <span>🎤 Slova písně</span>
              <button type="button" class="btn btn-sm btn-soft" id="split-lyrics">Rozdělit do not</button>
            </div>
            <label class="field">
              <span>Celý text</span>
              <textarea id="field-lyrics" rows="7" placeholder="Text písně…&#10;Pro slabiky použij pomlčky: Ze-le-ná"></textarea>
            </label>
            <p class="field-hint">Tlačítko přiřadí slova (a části oddělené pomlčkou) postupně k notám. Každou slabiku pak můžeš upravit přímo v tabulce not.</p>
          </section>

          <section class="card editor-card">
            <div class="card-head">
              <span>🎼 Textové podklady</span>
              <span class="muted">akordy, tabulatura, noty</span>
            </div>
            <div class="field chord-field">
              <span>Akordy</span>
              <div class="chord-editor">
                <div class="chord-input-row">
                  <select id="chord-quality" aria-label="Typ akordu">
                    <option value="">dur</option>
                    <option value="m">moll</option>
                    <option value="7">7</option>
                    <option value="m7">m7</option>
                    <option value="maj7">maj7</option>
                    <option value="sus2">sus2</option>
                    <option value="sus4">sus4</option>
                    <option value="dim">dim</option>
                    <option value="aug">aug</option>
                    <option value="6">6</option>
                    <option value="m6">m6</option>
                  </select>
                  <input type="text" id="chord-input" maxlength="32" placeholder="Vlastní akord, např. Am7" autocomplete="off">
                  <button type="button" class="btn btn-sm btn-soft" id="add-chord-btn">+ Přidat</button>
                </div>
                <div class="chord-palette" id="chord-palette" aria-label="Rychlá volba akordů"></div>
                <div class="chord-chips" id="chord-chips"></div>
                <p class="field-hint">Klikni na akord v paletě, nebo napiš vlastní. Akordy se ukládají v pořadí, v jakém je přidáš.</p>
              </div>
            </div>
            <label class="field">
              <span>Tabulatura</span>
              <textarea id="field-tablature" class="sheet-textarea" rows="6" spellcheck="false" placeholder="e|-----------------|&#10;H|-----------------|&#10;G|-----------------|&#10;D|-----------------|&#10;A|-----------------|&#10;E|-----------------|"></textarea>
            </label>
            <label class="field">
              <span>Noty (textový přepis)</span>
              <textarea id="field-notation" class="sheet-textarea" rows="6" spellcheck="false" placeholder="Např. ABC notace nebo čitelný textový přepis tónů…"></textarea>
            </label>
            <p class="field-hint">Tabulatura a textový přepis not zachovávají mezery i zalomení. Píseň může mít jen tyto podklady a nemusí obsahovat strukturované noty.</p>
          </section>

          <section class="card editor-card">
            <div class="card-head">
              <span>🎸 Přidat tón z hmatníku</span>
              <span class="muted">klikni na strunu a pražec</span>
            </div>
            <div class="editor-fretboard" id="editor-fretboard"></div>
            <div class="fretboard-readout" id="editor-fretboard-note">Tón se přidá na konec písně.</div>
          </section>
        </div>

        <div class="editor-main">
          <section class="card editor-card notes-card">
            <div class="card-head">
              <span>🎼 Noty</span>
              <div class="card-head-actions">
                <span class="muted" id="note-count-label">0 not</span>
                <button type="button" class="btn btn-sm btn-soft" id="add-note-btn">+ Nota</button>
                <button type="button" class="btn btn-sm btn-ghost" id="add-rest-btn">+ Pomlka</button>
              </div>
            </div>
            <div class="note-table-head">
              <span>#</span>
              <span>Tón</span>
              <span>Struna</span>
              <span>Pražec</span>
              <span>Délka</span>
              <span>Slovo</span>
              <span>Akce</span>
            </div>
            <div class="note-list" id="note-list"></div>
            <p class="field-hint">Pomlka drží rytmus, ale nehraje. Změna struny nebo pražce automaticky přepočítá tón v notách i tabulatuře. Tlačítky ↑ ↓ měníš pořadí.</p>
          </section>

          <section class="card editor-card preview-card">
            <div class="card-head">
              <span>👀 Živý náhled</span>
              <div class="card-head-actions">
                <div class="segmented segmented-sm" id="preview-content-switch" aria-label="Co zobrazit v náhledu">
                  <button type="button" data-content="both">Akordy + noty</button>
                  <button type="button" data-content="notes">Jen noty</button>
                  <button type="button" data-content="chords">Jen akordy</button>
                </div>
                <div class="segmented segmented-sm" id="preview-mode-switch" aria-label="Styl notového zápisu">
                  <button type="button" data-mode="tab">Tabulatura</button>
                  <button type="button" data-mode="notation">Noty</button>
                </div>
                <label class="check preview-text-toggle" title="Zobrazit text písně pod notami">
                  <input type="checkbox" id="preview-text-toggle"${_previewShowText ? ' checked' : ''}> Text
                </label>
                <button type="button" class="btn btn-sm btn-primary" id="preview-play-btn">▶ Přehrát ukázku</button>
              </div>
            </div>
            <div class="preview-chords" id="preview-chords"></div>
            <div class="preview-scroll" id="preview-scroll">
              <div class="preview-canvas" id="preview-canvas"></div>
            </div>
            <div class="preview-lyrics" id="preview-lyrics"></div>
          </section>
        </div>
      </div>`;
  }

  function bindEvents() {
    $('#save-btn')?.addEventListener('click', () => save(true));
    $('#save-play-btn')?.addEventListener('click', () => {
      if (save(false)) window.location.hash = `#/song/${_song.id}`;
    });
    $('#delete-song')?.addEventListener('click', deleteSong);
    $('#add-note-btn')?.addEventListener('click', addEmptyNote);
    $('#add-rest-btn')?.addEventListener('click', addRest);
    $('#split-lyrics')?.addEventListener('click', splitLyricsIntoNotes);

    $('#field-title')?.addEventListener('input', event => {
      _song.title = event.target.value;
      markDirty();
      updateSummary();
    });
    $('#field-artist')?.addEventListener('input', event => {
      _song.artist = event.target.value;
      markDirty();
    });
    $('#field-bpm')?.addEventListener('input', event => {
      const value = Number(event.target.value);
      if (Number.isFinite(value)) {
        _song.bpm = U.clamp(Math.round(value), 30, 260);
        markDirty();
        updateSummary();
      }
    });
    $('#field-time')?.addEventListener('change', event => {
      _song.timeSignature = U.parseTimeSignature(event.target.value);
      markDirty();
      updateSummary();
      schedulePreview();
    });
    $('#field-lyrics')?.addEventListener('input', event => {
      _song.lyrics = event.target.value;
      markDirty();
    });
    $('#field-key')?.addEventListener('input', event => {
      _song.keySignature = event.target.value;
      markDirty();
      updateSummary();
    });
    $('#field-accidentals')?.addEventListener('change', event => {
      _song.keyAccidentals = U.normalizeKeyAccidentals(event.target.value, '');
      markDirty();
      updateSummary();
      schedulePreview();
    });
    $('#chord-quality')?.addEventListener('change', renderChordPalette);
    $('#add-chord-btn')?.addEventListener('click', () => addChord($('#chord-input')?.value));
    $('#chord-input')?.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      addChord(event.target.value);
    });
    $('#chord-palette')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-chord]');
      if (!button) return;
      addChord(button.getAttribute('data-chord'));
    });
    $('#chord-chips')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-chord-remove]');
      if (!button) return;
      removeChord(Number(button.getAttribute('data-chord-remove')));
    });
    $('#field-tablature')?.addEventListener('input', event => {
      _song.tablature = event.target.value;
      markDirty();
      updateSummary();
    });
    $('#field-notation')?.addEventListener('input', event => {
      _song.notation = event.target.value;
      markDirty();
      updateSummary();
    });

    $('#note-list')?.addEventListener('change', handleNoteChange);
    $('#note-list')?.addEventListener('input', event => {
      const input = event.target.closest('[data-field="lyric"]');
      if (!input) return;
      const row = input.closest('.note-row');
      const index = Number(row.getAttribute('data-index'));
      if (_song.notes[index]) {
        _song.notes[index].lyric = input.value.slice(0, 48);
        markDirty();
        schedulePreview();
      }
    });
    $('#note-list')?.addEventListener('click', handleNoteAction);

    $('#editor-fretboard')?.addEventListener('click', event => {
      const cell = event.target.closest('.fret-cell');
      if (!cell) return;
      const string = Number(cell.getAttribute('data-string'));
      const fret = Number(cell.getAttribute('data-fret'));
      addNoteAt(string, fret);
    });
    $('#editor-fretboard')?.addEventListener('mouseover', event => {
      const cell = event.target.closest('.fret-cell');
      if (!cell) return;
      const readout = $('#editor-fretboard-note');
      if (readout) readout.textContent = `${cell.getAttribute('data-label')} · ${cell.getAttribute('data-string')}. struna, ${cell.getAttribute('data-fret')}. pražec — klikni pro přidání.`;
    });

    $('#preview-content-switch')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-content]');
      if (!button) return;
      const value = button.getAttribute('data-content');
      if (value !== 'both' && value !== 'notes' && value !== 'chords') return;
      if (_previewContent === value) return;
      _previewContent = value;
      savePreviewContent();
      renderPreview();
    });
    $('#preview-mode-switch')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-mode]');
      if (!button || button.disabled) return;
      _previewMode = button.getAttribute('data-mode') === 'notation' ? 'notation' : 'tab';
      savePreviewMode();
      renderPreview();
    });
    $('#preview-text-toggle')?.addEventListener('change', event => {
      _previewShowText = Boolean(event.target.checked);
      savePreviewShowText();
      renderPreview();
    });
    $('#preview-play-btn')?.addEventListener('click', togglePreviewPlayback);
  }

  function fillFields() {
    const title = $('#field-title');
    const artist = $('#field-artist');
    const bpm = $('#field-bpm');
    const time = $('#field-time');
    const lyrics = $('#field-lyrics');
    const key = $('#field-key');
    const accidentals = $('#field-accidentals');
    const tablature = $('#field-tablature');
    const notation = $('#field-notation');
    if (title) title.value = _song.title;
    if (artist) artist.value = _song.artist;
    if (bpm) bpm.value = _song.bpm;
    if (lyrics) lyrics.value = _song.lyrics;
    if (key) key.value = _song.keySignature;
    if (accidentals) {
      accidentals.innerHTML = accidentalsOptions();
      accidentals.value = String(_song.keyAccidentals || 0);
    }
    if (tablature) tablature.value = _song.tablature;
    if (notation) notation.value = _song.notation;
    if (time) {
      time.innerHTML = U.TIME_SIGNATURES.map(item => {
        const selected = U.parseTimeSignature(item.value)[0] === _song.timeSignature[0]
          && U.parseTimeSignature(item.value)[1] === _song.timeSignature[1];
        return `<option value="${item.value}"${selected ? ' selected' : ''}>${item.label}</option>`;
      }).join('');
    }
    renderChordPalette();
    renderChordChips();
  }

  function accidentalsOptions() {
    return [0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7].map(value => `
      <option value="${value}">${esc(U.keyAccidentalsLabel(value))}</option>
    `).join('');
  }

  /* ── Editor akordů ──────────────────────────────────────────────── */
  const CHORD_ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];

  function renderChordPalette() {
    const palette = $('#chord-palette');
    if (!palette) return;
    const quality = $('#chord-quality')?.value || '';
    palette.innerHTML = CHORD_ROOTS.map(root => {
      const chord = `${root}${quality}`;
      return `<button type="button" class="chord-key" data-chord="${esc(chord)}">${esc(chord)}</button>`;
    }).join('');
  }

  function renderChordChips() {
    const chips = $('#chord-chips');
    if (!chips) return;
    if (!_song.chords.length) {
      chips.innerHTML = '<span class="chord-empty">Zatím žádné akordy. Přidej je z palety nebo napiš vlastní.</span>';
      return;
    }
    chips.innerHTML = _song.chords.map((chord, index) => `
      <span class="chord-chip">
        <span>${esc(chord)}</span>
        <button type="button" class="chord-chip-remove" data-chord-remove="${index}" title="Odebrat akord ${esc(chord)}" aria-label="Odebrat akord ${esc(chord)}">×</button>
      </span>
    `).join('');
  }

  function addChord(value) {
    const chord = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 32);
    if (!chord) {
      $('#chord-input')?.focus();
      return;
    }
    if (_song.chords.some(item => item.toLocaleLowerCase('cs') === chord.toLocaleLowerCase('cs'))) {
      showToast(`Akord „${chord}“ už v písni je.`, 'info');
      return;
    }
    if (_song.chords.length >= 100) {
      showToast('Víc než 100 akordů už nemá smysl.', 'error');
      return;
    }
    _song.chords.push(chord);
    markDirty();
    renderChordChips();
    updateSummary();
    const input = $('#chord-input');
    if (input) {
      input.value = '';
      input.focus();
    }
  }

  function removeChord(index) {
    if (!Number.isInteger(index) || index < 0 || index >= _song.chords.length) return;
    _song.chords.splice(index, 1);
    markDirty();
    renderChordChips();
    updateSummary();
  }

  function markDirty() {
    _dirty = true;
    updateDirtyBadge();
  }

  function updateDirtyBadge() {
    const badge = $('#dirty-badge');
    if (!badge) return;
    badge.textContent = _dirty ? 'Neuložené změny' : 'Uloženo';
    badge.classList.toggle('is-dirty', _dirty);
  }

  function updateSummary() {
    if (!_song) return;
    const totalNotes = _song.notes.length;
    const notes = _song.notes.filter(note => !note.rest).length;
    const rests = totalNotes - notes;
    const measures = Math.max(1, Math.ceil(U.totalBeats(_song) / U.measureLength(_song.timeSignature)));
    const seconds = U.totalBeats(_song) * 60 / _song.bpm;
    const time = U.parseTimeSignature(_song.timeSignature);
    const textParts = [];
    if (_song.chords.length) {
      const count = _song.chords.length;
      textParts.push(`${count} ${count === 1 ? 'akord' : count < 5 ? 'akordy' : 'akordů'}`);
    }
    if (String(_song.tablature || '').trim()) textParts.push('tabulatura');
    if (String(_song.notation || '').trim()) textParts.push('textové noty');
    const textSummary = textParts.length ? ` · ${textParts.join(' · ')}` : '';
    const notesText = `${notes} ${plural(notes, 'nota', 'noty', 'not')}`;
    const restsText = rests ? ` · ${rests} ${plural(rests, 'pomlka', 'pomlky', 'pomlk')}` : '';
    setText('#editor-summary', `${notesText}${restsText} · ${measures} ${measures === 1 ? 'takt' : measures < 5 ? 'takty' : 'taktů'} · ${U.formatTime(seconds)} · ${time[0]}/${time[1]}${textSummary}`);
    setText('#note-count-label', `${notesText}${restsText}`);
  }

  function plural(count, one, few, many) {
    if (count === 1) return one;
    if (count > 1 && count < 5) return few;
    return many;
  }

  function setText(selector, text) {
    const element = $(selector);
    if (element && element.textContent !== text) element.textContent = text;
  }

  function hasUnsavedChanges() {
    return _dirty;
  }

  function canLeave() {
    if (!_dirty) return true;
    return window.confirm('Máš neuložené změny. Opravdu je chceš zahodit?');
  }

  function save(notify = true) {
    const title = String(_song.title || '').trim();
    if (!title) {
      showToast('Zadej prosím název písně.', 'error');
      const field = $('#field-title');
      if (field) field.focus();
      return false;
    }
    _song.chords = U.parseChordList(_song.chords);
    if (!U.hasSongMaterial(_song)) {
      showToast('Přidej alespoň jednu notu nebo textový podklad (akordy, tabulaturu, noty či text).', 'error');
      return false;
    }
    _song.title = title;
    _song.artist = String(_song.artist || '').trim() || 'Neznámý interpret';
    _song.bpm = U.clamp(Math.round(Number(_song.bpm) || 100), 30, 260);
    const normalized = PisneStore.upsert(_song);
    _song = U.deepClone(normalized);
    const wasNew = _isNew;
    _isNew = false;
    _dirty = false;
    if (wasNew) {
      try { window.history.replaceState(null, '', `#/edit/${_song.id}`); } catch (error) { /* ignore */ }
      const heading = $('#editor-heading');
      if (heading) heading.textContent = 'Upravit píseň';
      if (!$('#delete-song')) {
        const actions = _root.querySelector('.page-head-actions');
        if (actions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'btn btn-danger-soft';
          button.id = 'delete-song';
          button.textContent = '🗑 Smazat';
          button.addEventListener('click', deleteSong);
          actions.prepend(button);
        }
      }
    }
    updateDirtyBadge();
    updateSummary();
    if (notify) showToast('Píseň uložena.', 'success');
    return true;
  }

  function deleteSong() {
    if (_isNew) {
      if (!canLeave()) return;
      window.location.hash = '#/library';
      return;
    }
    if (!window.confirm(`Smazat píseň „${_song.title}“? Tuto akci nejde vrátit.`)) return;
    PisneStore.remove(_song.id);
    _dirty = false;
    showToast('Píseň smazána.', 'info');
    window.location.hash = '#/library';
  }

  function handleKeyDown(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
    event.preventDefault();
    save(true);
  }

  /* ── Seznam not ─────────────────────────────────────────────────── */
  function durationOptions(current) {
    return U.DURATIONS.map(item => `
      <option value="${item.value}"${Math.abs(item.value - current) < 0.001 ? ' selected' : ''}>${shortDuration(item.value)}</option>
    `).join('');
  }

  function shortDuration(value) {
    const labels = {
      4: 'Celá',
      3: 'Celá s tečkou',
      2: 'Půlová',
      1.5: 'Půlová s tečkou',
      1: 'Čtvrťová',
      0.75: 'Čtvrťová s tečkou',
      0.5: 'Osmina',
      0.25: 'Šestnáctina'
    };
    return labels[value] || `${value} doby`;
  }

  function stringOptions(current) {
    return U.STRINGS.map(string => `
      <option value="${string.num}"${string.num === Number(current) ? ' selected' : ''}>${string.num} · ${string.label}</option>
    `).join('');
  }

  function renderNoteList() {
    const container = $('#note-list');
    if (!container) return;
    if (!_song.notes.length) {
      container.innerHTML = `
        <div class="note-list-empty">
          <div class="empty-state-icon">🎼</div>
          <p>Zatím žádné noty. Přidej je tlačítkem výše, nebo klikni na hmatník vlevo.</p>
        </div>`;
      updateEditorFretboardHighlights();
      return;
    }
    container.innerHTML = _song.notes.map((note, index) => {
      const isRest = Boolean(note.rest);
      const restGlyph = isRest && window.PisneScore ? window.PisneScore.restGlyph(note.duration) : '';
      const label = isRest ? `${restGlyph} Pomlka` : U.midiLabel(note.midi);
      const positionFields = isRest
        ? `
          <span class="note-string note-empty" title="Pomlka nemá strunu">–</span>
          <span class="note-fret note-empty" title="Pomlka nemá pražec">–</span>`
        : `
          <select class="note-string" data-field="string" aria-label="Struna noty ${index + 1}">${stringOptions(note.string)}</select>
          <input class="note-fret" data-field="fret" type="number" min="0" max="16" step="1" value="${note.fret}" aria-label="Pražec noty ${index + 1}">`;
      return `
        <div class="note-row${isRest ? ' is-rest' : ''}" data-index="${index}">
          <span class="note-index">${index + 1}</span>
          <span class="note-pill${isRest ? ' is-rest' : ''}" title="${label}">${label}</span>
          ${positionFields}
          <select class="note-duration" data-field="duration" aria-label="${isRest ? 'Délka pomlky' : 'Délka noty'} ${index + 1}">${durationOptions(note.duration)}</select>
          ${isRest
            ? '<input class="note-lyric" type="text" disabled placeholder="pauza" aria-label="Pomlka nemá slovo">'
            : `<input class="note-lyric" data-field="lyric" type="text" maxlength="48" value="${esc(note.lyric)}" placeholder="slabika" aria-label="Slovo noty ${index + 1}">`}
          <div class="note-actions">
            <button type="button" class="icon-btn icon-btn-sm" data-action="up" title="Posunout nahoru" aria-label="Posunout položku nahoru"${index === 0 ? ' disabled' : ''}>↑</button>
            <button type="button" class="icon-btn icon-btn-sm" data-action="down" title="Posunout dolů" aria-label="Posunout položku dolů"${index === _song.notes.length - 1 ? ' disabled' : ''}>↓</button>
            <button type="button" class="icon-btn icon-btn-sm danger" data-action="delete" title="${isRest ? 'Smazat pomlku' : 'Smazat notu'}" aria-label="${isRest ? 'Smazat pomlku' : 'Smazat notu'}">✕</button>
          </div>
        </div>`;
    }).join('');
    updateEditorFretboardHighlights();
    updateSummary();
  }

  function handleNoteChange(event) {
    const field = event.target.getAttribute('data-field');
    if (!field) return;
    const row = event.target.closest('.note-row');
    if (!row) return;
    const index = Number(row.getAttribute('data-index'));
    const note = _song.notes[index];
    if (!note) return;
    if (note.rest && (field === 'string' || field === 'fret')) return;

    if (field === 'string') {
      note.string = U.clamp(Number(event.target.value) || 1, 1, 6);
      note.fret = U.clamp(Number(note.fret) || 0, 0, 16);
      note.midi = U.positionToMidi(note.string, note.fret);
      const pill = row.querySelector('.note-pill');
      if (pill) {
        pill.textContent = U.midiLabel(note.midi);
        pill.title = U.midiLabel(note.midi);
      }
    } else if (field === 'fret') {
      note.fret = U.clamp(Math.round(Number(event.target.value) || 0), 0, 16);
      event.target.value = note.fret;
      note.midi = U.positionToMidi(note.string, note.fret);
      const pill = row.querySelector('.note-pill');
      if (pill) {
        pill.textContent = U.midiLabel(note.midi);
        pill.title = U.midiLabel(note.midi);
      }
    } else if (field === 'duration') {
      note.duration = Number(event.target.value) || 1;
    } else {
      return;
    }

    markDirty();
    updateSummary();
    updateEditorFretboardHighlights();
    schedulePreview();
  }

  function handleNoteAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const row = button.closest('.note-row');
    if (!row) return;
    const index = Number(row.getAttribute('data-index'));
    const action = button.getAttribute('data-action');
    if (!_song.notes[index]) return;

    if (action === 'delete') {
      _song.notes.splice(index, 1);
    } else if (action === 'up' && index > 0) {
      const temp = _song.notes[index - 1];
      _song.notes[index - 1] = _song.notes[index];
      _song.notes[index] = temp;
    } else if (action === 'down' && index < _song.notes.length - 1) {
      const temp = _song.notes[index + 1];
      _song.notes[index + 1] = _song.notes[index];
      _song.notes[index] = temp;
    } else {
      return;
    }
    markDirty();
    renderNoteList();
    schedulePreview();
  }

  function addEmptyNote() {
    let last = null;
    for (let i = _song.notes.length - 1; i >= 0; i--) {
      if (!_song.notes[i].rest) {
        last = _song.notes[i];
        break;
      }
    }
    const string = last ? last.string : 1;
    const fret = last ? last.fret : 0;
    addNoteAt(string, fret);
  }

  function addRest() {
    const note = U.normalizeNote({
      id: U.uid('note'),
      rest: true,
      duration: 1
    });
    _song.notes.push(note);
    markDirty();
    renderNoteList();
    schedulePreview();
    updateSummary();
    const rows = _root ? _root.querySelectorAll('.note-row') : [];
    const row = rows[rows.length - 1];
    if (row) {
      if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const duration = row.querySelector('.note-duration');
      if (duration) duration.focus();
    }
  }

  function addNoteAt(string, fret) {
    const note = U.normalizeNote({
      id: U.uid('note'),
      string,
      fret,
      duration: 1,
      lyric: ''
    });
    _song.notes.push(note);
    markDirty();
    renderNoteList();
    schedulePreview();
    updateSummary();
    window.PisneAudio.unlock();
    window.PisneAudio.playMidi(note.midi, { gain: 0.55 });
    const rows = _root ? _root.querySelectorAll('.note-row') : [];
    const row = rows[rows.length - 1];
    if (row) {
      if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const lyric = row.querySelector('.note-lyric');
      if (lyric) lyric.focus();
    }
  }

  /* ── Hmatník v editoru ──────────────────────────────────────────── */
  function renderEditorFretboard() {
    const container = $('#editor-fretboard');
    if (!container) return;
    const frets = Array.from({ length: 13 }, (_, index) => index);
    const header = `<div class="fret-row fret-header"><span class="fret-string-label"></span><div class="fret-cells">${frets.map(fret => `<span class="fret-number">${fret}</span>`).join('')}</div></div>`;
    const rows = U.STRINGS.map(string => `
      <div class="fret-row">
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
    container.onmouseleave = () => {
      const readout = $('#editor-fretboard-note');
      if (readout) readout.textContent = 'Tón se přidá na konec písně.';
    };
    updateEditorFretboardHighlights();
  }

  function updateEditorFretboardHighlights() {
    if (!_root) return;
    const cells = _root.querySelectorAll('#editor-fretboard .fret-cell');
    const used = new Set(_song.notes.filter(note => !note.rest).map(note => `${note.string}:${note.fret}`));
    cells.forEach(cell => {
      cell.classList.toggle('has-note', used.has(`${cell.getAttribute('data-string')}:${cell.getAttribute('data-fret')}`));
    });
  }

  /* ── Slova ──────────────────────────────────────────────────────── */
  function splitLyricsIntoNotes() {
    const lyrics = String(_song.lyrics || '').trim();
    if (!lyrics) {
      showToast('Nejprve napiš text písně.', 'error');
      return;
    }
    const playable = _song.notes.filter(note => !note.rest);
    if (!playable.length) {
      showToast('Nejprve přidej noty.', 'error');
      return;
    }
    const tokens = lyrics.split(/\s+/).flatMap(word => word.split('-')).filter(Boolean);
    _song.notes.forEach(note => { note.lyric = ''; });
    const assigned = Math.min(tokens.length, playable.length);
    for (let i = 0; i < assigned; i++) playable[i].lyric = tokens[i].slice(0, 48);
    markDirty();
    renderNoteList();
    schedulePreview();
    if (tokens.length > playable.length) {
      showToast(`Přiřazeno ${assigned} slov. ${tokens.length - playable.length} slov zůstalo v textu — přidej další noty a klikni znovu.`, 'info');
    } else {
      showToast(`Slova přiřazena k ${assigned} notám.`, 'success');
    }
  }

  /* ── Živý náhled a přehrávání ────────────────────────────────────── */
  function schedulePreview() {
    if (_previewDebounce) clearTimeout(_previewDebounce);
    _previewDebounce = setTimeout(() => {
      _previewDebounce = null;
      renderPreview();
    }, 180);
  }

  function previewIncludesNotes() {
    return _previewContent !== 'chords';
  }

  function previewIncludesChords() {
    return _previewContent !== 'notes';
  }

  function renderPreview() {
    stopPreviewPlayback();
    const canvas = $('#preview-canvas');
    const chordsEl = $('#preview-chords');
    const lyricsEl = $('#preview-lyrics');
    const scrollEl = $('#preview-scroll');
    if (!canvas) return;

    const includeNotes = previewIncludesNotes();
    const includeChords = previewIncludesChords();
    const lyrics = String(_song.lyrics || '');
    const hasLyrics = Boolean(lyrics.trim());
    const hasChords = Array.isArray(_song.chords) && _song.chords.length > 0;

    canvas.innerHTML = '';
    if (chordsEl) chordsEl.innerHTML = '';
    if (lyricsEl) lyricsEl.innerHTML = '';
    _previewCtrl = null;

    if (includeNotes && !_song.notes.length) {
      if (scrollEl) scrollEl.hidden = false;
      canvas.innerHTML = `<div class="preview-empty">${U.hasTextMaterial(_song)
        ? 'Náhled čeká na noty. Přidej strukturované noty, nebo přepni na „Jen akordy“ a zobrazí se text s akordy.'
        : 'Přidej noty a tady se objeví náhled.'}</div>`;
      updatePreviewContentButtons();
      updatePreviewModeButtons();
      updatePreviewButton();
      return;
    }

    let rendered = false;

    // 1) Akordy nad notami.
    if (includeChords && hasChords && chordsEl) {
      chordsEl.innerHTML = `<span class="preview-block-label">Akordy</span>${_song.chords
        .map(chord => `<span class="preview-chord">${esc(chord)}</span>`)
        .join('')}`;
      rendered = true;
    }

    // 2) Noty nebo tabulatura.
    if (includeNotes) {
      if (scrollEl) scrollEl.hidden = false;
      _previewCtrl = PisneScore.mount(canvas, _song, { mode: _previewMode, zoom: 0.86 });
      if (_previewCtrl) {
        _previewCtrl.setActive(-1);
        _previewCtrl.setPlayhead(0, false);
      }
      rendered = true;
    } else if (scrollEl) {
      scrollEl.hidden = true;
    }

    // 3) Text písně pod notami.
    if (_previewShowText && hasLyrics && lyricsEl) {
      lyricsEl.innerHTML = `<span class="preview-block-label">Text</span><div class="preview-lyrics-text">${esc(lyrics)}</div>`;
      rendered = true;
    }

    if (!rendered) {
      if (scrollEl) scrollEl.hidden = false;
      canvas.innerHTML = '<div class="preview-empty">Přidej akordy nebo text a tady se objeví náhled.</div>';
    }

    updatePreviewContentButtons();
    updatePreviewModeButtons();
    updatePreviewButton();
  }

  function updatePreviewContentButtons() {
    const buttons = _root ? _root.querySelectorAll('#preview-content-switch button') : [];
    buttons.forEach(button => {
      button.classList.toggle('active', button.getAttribute('data-content') === _previewContent);
    });
    const toggle = $('#preview-text-toggle');
    if (toggle) toggle.checked = _previewShowText;
  }

  function updatePreviewModeButtons() {
    const disabled = !previewIncludesNotes();
    const buttons = _root ? _root.querySelectorAll('#preview-mode-switch button') : [];
    buttons.forEach(button => {
      button.classList.toggle('active', button.getAttribute('data-mode') === _previewMode);
      button.disabled = disabled;
    });
    const wrapper = $('#preview-mode-switch');
    if (wrapper) wrapper.classList.toggle('is-disabled', disabled);
  }

  function togglePreviewPlayback() {
    if (_previewPlaying) {
      stopPreviewPlayback();
      return;
    }
    startPreviewPlayback();
  }

  function startPreviewPlayback() {
    if (!previewIncludesNotes()) {
      showToast('V náhledu jsou jen akordy. Přepni na „Jen noty“ nebo „Akordy + noty“ pro přehrání ukázky.', 'info');
      return;
    }
    if (!_song.notes.some(note => !note.rest)) {
      showToast('Nejdřív přidej alespoň jednu notu (pomlky samy o sobě nezní).', 'error');
      return;
    }
    stopPreviewPlayback();
    if (_previewDebounce) {
      clearTimeout(_previewDebounce);
      _previewDebounce = null;
    }
    renderPreview();
    if (!_previewCtrl) return;

    window.PisneAudio.unlock();
    const ctx = window.PisneAudio.getContext();
    const secondsPerBeat = 60 / (_song.bpm || 100);
    const startTime = ctx.currentTime + 0.1;
    let offset = 0;
    const startDelay = 100;

    _previewPlaying = true;
    _song.notes.forEach((note, index) => {
      if (!note.rest) {
        window.PisneAudio.playMidi(note.midi, { when: startTime + offset, gain: 0.58 });
      }
      const delay = startDelay + offset * 1000;
      _previewTimers.push(setTimeout(() => {
        if (!_previewCtrl) return;
        _previewCtrl.setActive(index);
        _previewCtrl.setPlayhead(index, false);
        _previewActive = index;
        scrollPreviewToNote(index);
      }, delay));
      offset += (Number(note.duration) || 1) * secondsPerBeat;
    });
    _previewTimers.push(setTimeout(() => {
      stopPreviewPlayback();
    }, startDelay + offset * 1000 + 180));
    updatePreviewButton();
  }

  function stopPreviewPlayback() {
    _previewTimers.forEach(timer => clearTimeout(timer));
    _previewTimers = [];
    if (_previewPlaying) window.PisneAudio.stopAll();
    _previewPlaying = false;
    _previewActive = -1;
    if (_previewCtrl) {
      _previewCtrl.setActive(-1);
      _previewCtrl.setPlayhead(0, false);
    }
    updatePreviewButton();
  }

  function updatePreviewButton() {
    const button = $('#preview-play-btn');
    if (!button) return;
    button.textContent = _previewPlaying ? '⏹ Zastavit' : '▶ Přehrát ukázku';
    button.classList.toggle('is-playing', _previewPlaying);
  }

  function scrollPreviewToNote(index) {
    if (!_previewCtrl) return;
    const scroll = $('#preview-scroll');
    if (!scroll) return;
    const x = _previewCtrl.noteX(index);
    const target = Math.max(0, x - scroll.clientWidth * 0.3);
    if (Math.abs(scroll.scrollLeft - target) < 30) return;
    if (typeof scroll.scrollTo === 'function') {
      scroll.scrollTo({ left: target, behavior: 'smooth' });
    } else {
      scroll.scrollLeft = target;
    }
  }

  function showToast(message, type = 'info') {
    if (window.PisneApp && typeof PisneApp.toast === 'function') {
      PisneApp.toast(message, type);
    } else {
      console.log(message);
    }
  }

  window.PisneEditor = {
    render,
    destroy,
    save,
    hasUnsavedChanges,
    canLeave
  };
})();
