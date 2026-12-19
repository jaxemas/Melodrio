/**
 * Melodrio Písně — UI pro AI přepis hudebních podkladů.
 *
 * Zpracuje obrázek a/nebo text, zobrazí strukturovaný výsledek a umožní
 * z něj jedním kliknutím vytvořit píseň a otevřít ji v editoru.
 */
(function () {
  'use strict';

  const SERVICE = window.PisneAIService;
  const U = window.PisneUtils;
  const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;
  const MAX_IMAGE_SIDE = 1800;

  const EXAMPLE_TEXT = `[Verse]
G                 D
Skákal pes přes oves
Em                C
přes zelenou louku

[Chorus]
G              D
Já mám koně, vraný koně
Em             C
sedláci je mají

e|-----------------|-----------------|
H|-----------------|-----------------|
G|-----------------|-----------------|
D|-----------------|-----------------|
A|-----------------|-----------------|
E|-----------------|-----------------|`;

  let _root = null;
  let _els = {};
  let _result = null;
  let _image = null;
  let _server = null;
  let _busy = false;
  let _destroyed = false;

  function $(selector, scope = document) {
    return scope.querySelector(selector);
  }

  function toast(message, type = 'info') {
    if (window.PisneApp && typeof window.PisneApp.toast === 'function') {
      window.PisneApp.toast(message, type);
    } else {
      console.log(`[AI] ${message}`);
    }
  }

  function setStatus(message, type = 'idle') {
    if (!_els.status) return;
    _els.status.textContent = message || '';
    _els.status.className = `ai-status${type ? ` is-${type}` : ''}`;
  }

  function setBusy(busy) {
    _busy = Boolean(busy);
    if (_els.format) {
      _els.format.disabled = _busy;
      _els.format.setAttribute('aria-busy', String(_busy));
      const label = $('#ai-format-label', _els.format);
      if (label) label.textContent = _busy ? 'Přepisuji podklad…' : '✨ Přepsat pomocí AI';
      const spinner = $('.ai-spinner', _els.format);
      if (spinner) spinner.hidden = !_busy;
    }
    if (_els.input) _els.input.disabled = _busy;
    if (_els.example) _els.example.disabled = _busy;
    if (_els.clear) _els.clear.disabled = _busy;
    if (_els.imagePick) _els.imagePick.disabled = _busy;
    if (_els.imageRemove) _els.imageRemove.disabled = _busy || !_image;
    if (_els.dropzone) {
      _els.dropzone.classList.toggle('is-busy', _busy);
      _els.dropzone.setAttribute('aria-disabled', String(_busy));
    }
    if (_els.runPanel) _els.runPanel.classList.toggle('is-loading', _busy);
  }

  function updateCount() {
    if (!_els.input || !_els.count) return;
    const length = _els.input.value.length;
    const limit = SERVICE ? SERVICE.MAX_INPUT_CHARS : 24000;
    _els.count.textContent = `${length.toLocaleString('cs-CZ')} / ${limit.toLocaleString('cs-CZ')} znaků`;
    _els.count.classList.toggle('is-near', length > limit * 0.9);
  }

  function localKey() {
    return SERVICE ? SERVICE.getLocalApiKey() : '';
  }

  function hasCredentials() {
    return Boolean((_server && _server.available && _server.configured) || localKey());
  }

  /* ── Přístupový panel: server / klíč ──────────────────────────────── */
  function accessPanelTemplate() {
    if (!_server) {
      return `<div class="ai-access-loading"><span class="ai-spinner"></span><span>Zjišťuji, jestli je dostupný server s OPENROUTER_API_KEY…</span></div>`;
    }

    const serverConfigured = Boolean(_server.available && _server.configured);
    const key = localKey();
    const legacyGroq = SERVICE && typeof SERVICE.getLegacyGroqKey === 'function'
      ? SERVICE.getLegacyGroqKey()
      : '';

    if (serverConfigured) {
      return `
        <div class="ai-access-head">
          <div class="ai-access-copy">
            <strong>OpenRouter přes server</strong>
            <p>Klíč se čte z proměnné prostředí <code>OPENROUTER_API_KEY</code> a zůstává na serveru. Prohlížeč ho nikdy nevidí.</p>
          </div>
          <span class="ai-access-badge is-ok">Připraveno</span>
        </div>
        ${key ? `
          <p class="ai-access-note">V tomto prohlížeči je navíc uložený záložní klíč, ale serverový režim má přednost.
            <button type="button" class="btn-link" data-action="forget-key">Zapomenout místní klíč</button>
          </p>` : ''}`;
    }

    const serverProblem = _server.available
      ? 'Server běží, ale nemá nastavený OPENROUTER_API_KEY.'
      : 'Aplikace neběží přes server s proxy. Klíč můžeš uložit jen do tohoto prohlížeče.';
    const setupCommand = `$env:OPENROUTER_API_KEY = "sk-or-v1-…"
node server.js`;

    return `
      <div class="ai-access-head">
        <div class="ai-access-copy">
          <strong>${key ? 'Klíč uložený v prohlížeči' : 'OpenRouter klíč není nastavený'}</strong>
          <p>${serverProblem}${key ? ' Přepis teď použije klíč z localStorage.' : ''}</p>
        </div>
        <span class="ai-access-badge ${key ? 'is-ok' : 'is-missing'}">${key ? 'Připraveno' : 'Chybí klíč'}</span>
      </div>
      ${legacyGroq ? `
        <div class="ai-access-warning">
          V tomto prohlížeči zůstal <strong>starý Groq klíč</strong> (<code>gsk_…</code>), který OpenRouter nepřijme.
          Vlož prosím OpenRouter klíč začínající <code>sk-or-v1-</code>. Starý klíč můžeš rovnou smazat:
          <button type="button" class="btn-link" data-action="forget-legacy-key">smazat starý Groq klíč</button>.
        </div>` : ''}
      ${key ? `
        <div class="ai-access-actions">
          <span class="ai-access-note">Klíč je viditelný v DevTools tohoto prohlížeče. Pro bezpečnější režim použij server.</span>
          <button type="button" class="btn btn-sm btn-ghost" data-action="forget-key">Zapomenout klíč</button>
        </div>` : `
        <pre class="ai-command">${setupCommand}</pre>
        <p class="ai-access-note">Serverový režim je bezpečnější. Pokud aplikaci otevíráš jen staticky, můžeš klíč vložit níže; uloží se do localStorage.</p>`}
      <details class="ai-local-key"${key ? '' : ' open'}>
        <summary>${key ? 'Změnit klíč v tomto prohlížeči' : 'Použít klíč jen v tomto prohlížeči'}</summary>
        <div class="ai-key-row">
          <input id="ai-local-key" type="password" autocomplete="off" spellcheck="false"
                 placeholder="${key ? 'Vlož nový OpenRouter klíč…' : 'sk-or-v1-…'}"
                 aria-label="OpenRouter API klíč">
          <button type="button" class="btn btn-sm btn-primary" data-action="save-key">Uložit</button>
        </div>
        <p class="field-hint">Klíč se ukládá jen do tohoto prohlížeče a nikdy se necommituje do gitu.</p>
      </details>`;
  }

  function renderAccessPanel() {
    if (!_els.accessPanel) return;
    _els.accessPanel.innerHTML = accessPanelTemplate();
    if (_els.accessPanel.classList) {
      _els.accessPanel.classList.toggle('is-ok', Boolean(_server && _server.available && _server.configured));
    }
  }

  async function loadServerState() {
    if (!SERVICE) return;
    if (_server) {
      renderAccessPanel();
      return;
    }
    setStatus('Zjišťuji dostupnost serveru…', 'loading');
    _server = await SERVICE.detectServer();
    if (_destroyed) return;
    renderAccessPanel();
    if (hasCredentials()) {
      setStatus('Připraveno. Nahraj obrázek nebo vlož text a spusť přepis.', 'idle');
      _els.input?.focus();
    } else {
      const legacyGroq = SERVICE && typeof SERVICE.getLegacyGroqKey === 'function'
        ? SERVICE.getLegacyGroqKey()
        : '';
      setStatus(legacyGroq
        ? 'V prohlížeči je uložený starý Groq klíč (gsk_…). OpenRouter vyžaduje klíč začínající sk-or-v1-; vlož ho v panelu výše.'
        : 'Nejdřív nastav OPENROUTER_API_KEY nebo vlož klíč v panelu výše.', 'error');
      const keyInput = _els.accessPanel && $('#ai-local-key', _els.accessPanel);
      if (keyInput) keyInput.focus();
    }
  }

  function saveKeyFromPanel() {
    if (!SERVICE || !_els.accessPanel) return;
    const input = $('#ai-local-key', _els.accessPanel);
    if (!input) return;
    const value = input.value.trim();
    if (!value) {
      setStatus('Vlož prosím OpenRouter API klíč.', 'error');
      input.focus();
      return;
    }
    try {
      SERVICE.setLocalApiKey(value);
      renderAccessPanel();
      setStatus('OpenRouter klíč byl uložen do tohoto prohlížeče.', 'success');
      toast('OpenRouter klíč uložen.', 'success');
      _els.input?.focus();
    } catch (error) {
      setStatus(error.message || 'Klíč se nepodařilo uložit.', 'error');
    }
  }

  function forgetKey() {
    if (!SERVICE) return;
    if (!window.confirm('Opravdu zapomenout uložený OpenRouter klíč v tomto prohlížeči?')) return;
    SERVICE.clearLocalApiKey();
    renderAccessPanel();
    setStatus('Klíč uložený v prohlížeči byl zapomenut.', 'info');
    toast('OpenRouter klíč byl zapomenut.', 'info');
  }

  function forgetLegacyKey() {
    if (!SERVICE || typeof SERVICE.clearLegacyGroqKey !== 'function') return;
    SERVICE.clearLegacyGroqKey();
    renderAccessPanel();
    setStatus('Starý Groq klíč byl smazán. Vlož OpenRouter klíč začínající sk-or-v1-.', 'info');
    const keyInput = _els.accessPanel && $('#ai-local-key', _els.accessPanel);
    if (keyInput) keyInput.focus();
  }

  /* ── Obrázek ─────────────────────────────────────────────────────── */
  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${Math.round(value / 1024)} kB`;
    return `${(value / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  }

  function dataUrlBytes(dataUrl) {
    const base64 = String(dataUrl || '').split(',')[1] || '';
    return Math.ceil(base64.replace(/\s+/g, '').length * 3 / 4);
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Soubor se nepodařilo přečíst.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Obrázek se nepodařilo načíst. Zkus jiný formát (JPG, PNG, WebP).'));
      image.src = src;
    });
  }

  async function prepareImage(file) {
    if (!file) throw new Error('Nebyl vybrán žádný soubor.');
    const looksImage = String(file.type || '').startsWith('image/')
      || /\.(png|jpe?g|webp|gif|bmp)$/i.test(String(file.name || ''));
    if (!looksImage) throw new Error('Vyber prosím obrázek ve formátu JPG, PNG nebo WebP.');
    if (file.size > MAX_SOURCE_IMAGE_BYTES) {
      throw new Error(`Obrázek je příliš velký (${formatBytes(file.size)}). Limit je ${formatBytes(MAX_SOURCE_IMAGE_BYTES)}.`);
    }

    const sourceDataUrl = await readFileAsDataUrl(file);
    const image = await loadImageElement(sourceDataUrl);
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Obrázek nemá platné rozměry.');

    let width = image.naturalWidth;
    let height = image.naturalHeight;
    let scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
    let quality = 0.9;
    let dataUrl = '';

    for (let attempt = 0; attempt < 7; attempt++) {
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Prohlížeč neumožnil zpracovat obrázek.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, targetWidth, targetHeight);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, targetWidth, targetHeight);
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlBytes(dataUrl) <= (SERVICE ? SERVICE.MAX_IMAGE_BYTES : 5 * 1024 * 1024)) {
        return {
          dataUrl,
          width: targetWidth,
          height: targetHeight,
          sourceBytes: file.size,
          outputBytes: dataUrlBytes(dataUrl)
        };
      }
      if (quality > 0.58) quality = Math.max(0.55, quality - 0.08);
      else scale *= 0.82;
    }

    throw new Error('Obrázek se nepodařilo zmenšit pod povolený limit. Zkus ho oříznout nebo naskenovat v menším rozlišení.');
  }

  function renderImageState(info) {
    if (!_els.dropzone) return;
    const hasImage = Boolean(_image);
    _els.dropzone.classList.toggle('has-image', hasImage);
    if (_els.dropzoneEmpty) _els.dropzoneEmpty.hidden = hasImage;
    if (_els.imagePreviewWrap) _els.imagePreviewWrap.hidden = !hasImage;
    if (_els.imagePreview && hasImage) _els.imagePreview.src = _image.dataUrl;
    if (_els.imageInfo) {
      _els.imageInfo.textContent = info || '';
    }
    if (_els.imageRemove) _els.imageRemove.disabled = _busy || !hasImage;
    if (_els.imagePick) _els.imagePick.textContent = hasImage ? 'Změnit obrázek' : 'Vybrat obrázek';
  }

  async function handleFile(file) {
    if (_busy || !file || _destroyed) return;
    setStatus('Zpracovávám a zmenšuji obrázek…', 'loading');
    try {
      const prepared = await prepareImage(file);
      if (_destroyed) return;
      _image = prepared;
      renderImageState(`${prepared.width} × ${prepared.height} px · ${formatBytes(prepared.outputBytes)}`);
      setStatus('Obrázek je připravený. Můžeš přidat i text a spustit přepis.', 'success');
    } catch (error) {
      if (_destroyed) return;
      setStatus(error.message || 'Obrázek se nepodařilo zpracovat.', 'error');
    } finally {
      if (_els.fileInput) _els.fileInput.value = '';
    }
  }

  function clearImage(notify = true) {
    _image = null;
    renderImageState('');
    if (_els.fileInput) _els.fileInput.value = '';
    if (_els.imagePreview) _els.imagePreview.removeAttribute('src');
    if (notify) setStatus('Obrázek byl odebrán.', 'info');
  }

  /* ── Výsledek a vytvoření písně ──────────────────────────────────── */
  function hideResult() {
    _result = null;
    if (_els.resultCard) _els.resultCard.hidden = true;
  }

  function applyResult(result) {
    _result = result;
    if (_els.resultTitle) _els.resultTitle.value = result.nazev_pisne || '';
    if (_els.resultKey) _els.resultKey.value = result.tonina || '';
    if (_els.resultChords) _els.resultChords.value = result.akordy.join(', ');
    if (_els.resultTablature) _els.resultTablature.value = result.tabulatura || '';
    if (_els.resultNotation) _els.resultNotation.value = result.noty || '';
    if (_els.resultLyrics) _els.resultLyrics.value = result.text_pisne || '';
    if (_els.resultMeta) {
      const parts = [];
      if (result.akordy.length) {
        const count = result.akordy.length;
        parts.push(`${count} ${count === 1 ? 'akord' : count < 5 ? 'akordy' : 'akordů'}`);
      }
      if (result.tabulatura) parts.push('tabulatura');
      if (result.noty) parts.push('noty');
      if (result.text_pisne) parts.push('text');
      _els.resultMeta.textContent = parts.length ? parts.join(' · ') : 'bez dalších údajů';
    }
    if (_els.resultCard) {
      _els.resultCard.hidden = false;
      if (typeof _els.resultCard.scrollIntoView === 'function') {
        _els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    setStatus('Hotovo. Zkontroluj vyplněné sekce, případně je uprav, a vytvoř z nich píseň.', 'success');
  }

  async function formatInput() {
    if (!SERVICE || !_els.input) return;
    if (_busy) return;
    if (!_server) await loadServerState();
    if (_destroyed) return;

    const text = _els.input.value.trim();
    if (!text && !_image) {
      setStatus('Nahraj obrázek nebo vlož text s hudebním podkladem.', 'error');
      _els.input.focus();
      return;
    }
    if (!hasCredentials()) {
      const legacyGroq = SERVICE && typeof SERVICE.getLegacyGroqKey === 'function'
        ? SERVICE.getLegacyGroqKey()
        : '';
      setStatus(legacyGroq
        ? 'Starý Groq klíč (gsk_…) OpenRouter nepřijme. Vlož OpenRouter klíč začínající sk-or-v1- v panelu výše.'
        : 'Nejdřív nastav OPENROUTER_API_KEY na serveru, nebo vlož klíč v panelu výše.', 'error');
      const keyInput = _els.accessPanel && $('#ai-local-key', _els.accessPanel);
      if (keyInput) keyInput.focus();
      return;
    }

    setBusy(true);
    setStatus('Odesílám podklad do OpenRouteru (free multimodální model)…', 'loading');
    try {
      const result = await SERVICE.transcribe({
        text,
        imageDataUrl: _image ? _image.dataUrl : '',
        onRetry: info => {
          if (_destroyed) return;
          setStatus(`OpenRouter je zaneprázdněný (${info.status}), zkouším to znovu (${info.attempt + 1}/${info.maxAttempts})…`, 'loading');
        }
      });
      if (_destroyed) return;
      applyResult(result);
    } catch (error) {
      if (_destroyed) return;
      setStatus(error && error.message ? error.message : 'Přepis se nepovedl. Zkus to znovu.', 'error');
    } finally {
      if (!_destroyed) setBusy(false);
    }
  }

  function createSong() {
    if (!_result) return;
    const title = String(_els.resultTitle?.value || '').trim() || _result.nazev_pisne || 'AI přepis';
    const keySignature = String(_els.resultKey?.value || '').trim();
    const chords = U.parseChordList(_els.resultChords?.value || '');
    const tablature = String(_els.resultTablature?.value || '');
    const notation = String(_els.resultNotation?.value || '');
    const lyrics = String(_els.resultLyrics?.value || '');

    if (!chords.length && !tablature.trim() && !notation.trim() && !lyrics.trim()) {
      setStatus('Výsledek neobsahuje žádné použitelné podklady. Doplň alespoň akordy, tabulaturu, noty nebo text.', 'error');
      return;
    }

    try {
      const song = PisneStore.upsert({
        title,
        artist: 'AI přepis',
        bpm: 100,
        timeSignature: '4/4',
        keySignature,
        chords,
        tablature,
        notation,
        lyrics,
        notes: []
      });
      toast('Píseň z AI přepisu byla vytvořena.', 'success');
      window.location.hash = `#/edit/${song.id}`;
    } catch (error) {
      setStatus(error.message || 'Píseň se nepodařilo vytvořit.', 'error');
    }
  }

  function fillExample() {
    if (!_els.input || _busy) return;
    if (_image) clearImage(false);
    _els.input.value = EXAMPLE_TEXT;
    updateCount();
    setStatus('Ukázka vložena. Můžeš ji rovnou přepsat nebo upravit.', 'info');
    _els.input.focus();
  }

  function clearAll() {
    if (_busy) return;
    if (_els.input) _els.input.value = '';
    clearImage(false);
    hideResult();
    updateCount();
    setStatus('Vstup i výsledek byly vymazány.', 'info');
    _els.input?.focus();
  }

  /* ── Události ────────────────────────────────────────────────────── */
  function bindEvents() {
    _els.format?.addEventListener('click', formatInput);
    _els.example?.addEventListener('click', fillExample);
    _els.clear?.addEventListener('click', clearAll);
    _els.imagePick?.addEventListener('click', () => {
      if (!_busy) _els.fileInput?.click();
    });
    _els.imageRemove?.addEventListener('click', () => clearImage(true));
    _els.fileInput?.addEventListener('change', event => {
      const file = event.target.files && event.target.files[0];
      if (file) handleFile(file);
    });
    _els.createSong?.addEventListener('click', createSong);

    _els.input?.addEventListener('input', updateCount);
    _els.input?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        formatInput();
      }
    });

    _els.dropzone?.addEventListener('click', event => {
      if (_busy || event.target.closest('button')) return;
      _els.fileInput?.click();
    });
    _els.dropzone?.addEventListener('keydown', event => {
      if (_busy) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      _els.fileInput?.click();
    });
    ['dragenter', 'dragover'].forEach(type => {
      _els.dropzone?.addEventListener(type, event => {
        event.preventDefault();
        if (!_busy) _els.dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'dragend'].forEach(type => {
      _els.dropzone?.addEventListener(type, () => _els.dropzone.classList.remove('is-dragover'));
    });
    _els.dropzone?.addEventListener('drop', event => {
      event.preventDefault();
      _els.dropzone.classList.remove('is-dragover');
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    _root?.addEventListener('paste', event => {
      if (_busy) return;
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (!item.type || !item.type.startsWith('image/')) continue;
        const file = item.getAsFile();
        if (!file) continue;
        event.preventDefault();
        handleFile(file);
        break;
      }
    });

    _els.accessPanel?.addEventListener('click', event => {
      const action = event.target.closest('[data-action]');
      if (!action) return;
      if (action.getAttribute('data-action') === 'save-key') saveKeyFromPanel();
      if (action.getAttribute('data-action') === 'forget-key') forgetKey();
      if (action.getAttribute('data-action') === 'forget-legacy-key') forgetLegacyKey();
    });
    _els.accessPanel?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.id === 'ai-local-key') {
        event.preventDefault();
        saveKeyFromPanel();
      }
    });
  }

  /* ── Šablona stránky ─────────────────────────────────────────────── */
  function pageTemplate() {
    return `
      <div class="page-head">
        <div class="page-head-main">
          <a class="back-link" href="#/library">← Knihovna</a>
          <h1>AI přepis hudby</h1>
          <p class="page-subtitle">Nahraj obrázek not, tabulatury nebo textu s akordy, případně vlož text. OpenRouter z něj vytáhne název, tóninu, akordy, tabulaturu, noty i text a předvyplní je do formuláře.</p>
        </div>
        <div class="page-head-actions">
          <span class="ai-model-chip">OpenRouter · free multimodální modely</span>
        </div>
      </div>

      <section class="card ai-access-panel" id="ai-access-panel" aria-live="polite"></section>

      <div class="ai-source-grid">
        <section class="card ai-source-card">
          <div class="card-head">
            <span>🖼️ Obrázek podkladu</span>
            <span class="muted">volitelné</span>
          </div>
          <div class="ai-dropzone" id="ai-dropzone" role="button" tabindex="0" aria-label="Nahrát obrázek hudebního podkladu">
            <input id="ai-image-input" type="file" accept="image/*" hidden>
            <div class="ai-dropzone-empty" id="ai-dropzone-empty">
              <span class="ai-dropzone-icon">🖼️</span>
              <strong>Přetáhni obrázek sem</strong>
              <span>nebo klikni a vyber soubor</span>
              <small>JPG, PNG, WebP · max. 20 MB</small>
            </div>
            <div class="ai-image-preview" id="ai-image-preview-wrap" hidden>
              <img id="ai-image-preview" alt="Náhled hudebního podkladu">
            </div>
          </div>
          <div class="ai-source-actions">
            <button type="button" class="btn btn-sm btn-ghost" id="ai-image-pick">Vybrat obrázek</button>
            <button type="button" class="btn btn-sm btn-ghost" id="ai-image-remove" disabled>Odebrat</button>
            <span class="ai-image-info" id="ai-image-info"></span>
          </div>
          <p class="field-hint">Obrázek se v prohlížeči zmenší a odešle jako base64 data URL. Vhodné jsou fotky not, akordových zpěvníků nebo tabulatur.</p>
        </section>

        <section class="card ai-source-card">
          <div class="card-head">
            <span>📝 Text podkladu</span>
            <span class="card-head-actions">
              <span class="muted" id="ai-input-count">0 znaků</span>
              <button type="button" class="btn btn-sm btn-ghost" id="ai-example">Ukázka</button>
              <button type="button" class="btn btn-sm btn-ghost" id="ai-clear">Vymazat</button>
            </span>
          </div>
          <textarea id="ai-input" maxlength="${SERVICE ? SERVICE.MAX_INPUT_CHARS : 24000}" spellcheck="false"
                    placeholder="Vlož akordy nad text, tabulaturu, noty nebo jejich kombinaci…&#10;&#10;Například:&#10;G                 D&#10;Skákal pes přes oves"></textarea>
          <p class="field-hint">Můžeš poslat jen obrázek, jen text, nebo obojí současně. Zkratka Ctrl+Enter / Cmd+Enter spustí přepis. AI může udělat chybu – výsledek před uložením zkontroluj.</p>
        </section>
      </div>

      <section class="card ai-run-panel" id="ai-run-panel">
        <div class="ai-run-row">
          <div class="ai-run-copy">
            <strong>Přepsat a roztřídit do sekcí</strong>
            <p>Výsledek se předvyplní do polí Název, Tónina, Akordy, Tabulatura, Noty a Text písně. Nic se neuloží, dokud nevytvoříš píseň.</p>
          </div>
          <button type="button" class="btn btn-primary" id="ai-format" aria-busy="false">
            <span class="ai-spinner" hidden></span>
            <span id="ai-format-label">✨ Přepsat pomocí AI</span>
          </button>
        </div>
        <span class="ai-status" id="ai-status" role="status" aria-live="polite"></span>
      </section>

      <section class="card ai-result-card" id="ai-result-card" hidden>
        <div class="card-head">
          <span>✅ Zkontroluj výsledek</span>
          <span class="ai-result-meta" id="ai-result-meta"></span>
        </div>
        <div class="ai-result-grid">
          <label class="field">
            <span>Název</span>
            <input type="text" id="ai-result-title" maxlength="120" placeholder="Název písně" autocomplete="off">
          </label>
          <label class="field">
            <span>Tónina</span>
            <input type="text" id="ai-result-key" maxlength="40" placeholder="např. Am" autocomplete="off">
          </label>
          <label class="field field-wide">
            <span>Akordy</span>
            <textarea id="ai-result-chords" rows="2" placeholder="Am, G, C, F"></textarea>
          </label>
          <label class="field field-wide">
            <span>Tabulatura</span>
            <textarea id="ai-result-tablature" class="ai-sheet-textarea" rows="7" spellcheck="false" placeholder="Tabulatura…"></textarea>
          </label>
          <label class="field field-wide">
            <span>Noty (textový přepis)</span>
            <textarea id="ai-result-notation" class="ai-sheet-textarea" rows="7" spellcheck="false" placeholder="Noty nebo ABC notace…"></textarea>
          </label>
          <label class="field field-wide">
            <span>Text písně</span>
            <textarea id="ai-result-lyrics" class="ai-sheet-textarea" rows="9" spellcheck="false" placeholder="Text písně včetně akordů…"></textarea>
          </label>
        </div>
        <div class="ai-result-actions">
          <button type="button" class="btn btn-primary" id="ai-create-song">🎵 Vytvořit píseň a otevřít editor</button>
          <span class="field-hint">Píseň se uloží do knihovny. Strukturované noty můžeš doplnit později v editoru.</span>
        </div>
      </section>`;
  }

  function render(root) {
    destroy();
    _root = root;
    _destroyed = false;
    _result = null;
    _image = null;
    _server = null;
    _busy = false;

    root.innerHTML = pageTemplate();
    _els = {
      accessPanel: $('#ai-access-panel', root),
      dropzone: $('#ai-dropzone', root),
      dropzoneEmpty: $('#ai-dropzone-empty', root),
      fileInput: $('#ai-image-input', root),
      imagePreviewWrap: $('#ai-image-preview-wrap', root),
      imagePreview: $('#ai-image-preview', root),
      imageInfo: $('#ai-image-info', root),
      imagePick: $('#ai-image-pick', root),
      imageRemove: $('#ai-image-remove', root),
      input: $('#ai-input', root),
      count: $('#ai-input-count', root),
      example: $('#ai-example', root),
      clear: $('#ai-clear', root),
      format: $('#ai-format', root),
      status: $('#ai-status', root),
      runPanel: $('#ai-run-panel', root),
      resultCard: $('#ai-result-card', root),
      resultMeta: $('#ai-result-meta', root),
      resultTitle: $('#ai-result-title', root),
      resultKey: $('#ai-result-key', root),
      resultChords: $('#ai-result-chords', root),
      resultTablature: $('#ai-result-tablature', root),
      resultNotation: $('#ai-result-notation', root),
      resultLyrics: $('#ai-result-lyrics', root),
      createSong: $('#ai-create-song', root)
    };

    renderAccessPanel();
    renderImageState('');
    updateCount();
    bindEvents();
    loadServerState();
  }

  function destroy() {
    _destroyed = true;
    if (SERVICE) SERVICE.cancel();
    _root = null;
    _els = {};
    _result = null;
    _image = null;
    _server = null;
    _busy = false;
  }

  window.PisneAIView = {
    render,
    destroy
  };
})();
