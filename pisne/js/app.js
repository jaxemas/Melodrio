/**
 * Melodrio Písně — aplikace, knihovna, nápověda a propojení s Melodriem.
 */
(function () {
  'use strict';

  const U = window.PisneUtils;
  const VERSION = '1.0.0';
  const COVER_TONES = 6;

  let _root = null;
  let _activeView = '';
  let _activeModule = '';
  let _currentHash = '';
  let _allowDirtyLeave = false;
  let _embedded = false;
  let _librarySearch = '';
  let _librarySort = 'recent';
  let _modalRoot = null;

  function $(selector, scope = document) {
    return scope.querySelector(selector);
  }

  function esc(value) {
    return U.escapeHtml(value);
  }

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function init() {
    _root = $('#view-root');
    _modalRoot = $('#modal-root');
    _embedded = new URLSearchParams(window.location.search).get('embed') === '1'
      || window.self !== window.top;
    if (_embedded) {
      document.documentElement.classList.add('is-embedded');
      document.body.classList.add('is-embedded');
    }

    PisneStore.init();
    window.PisneAudio.unlock = window.PisneAudio.unlock; // keep explicit for integrations
    setupNavigation();
    setupMobileMenu();
    setupImport();
    setupBridge();
    setupGlobalEvents();

    window.addEventListener('hashchange', handleHashChange);
    route(true);

    if (!PisneStore.isPersistent()) {
      setTimeout(() => toast('Prohlížeč nepovolil ukládání. Písně budou pouze v této kartě.', 'error'), 900);
    }
    if (_embedded) postToParent('ready', { version: VERSION, songs: PisneStore.getAll().length });
  }

  /* ── Navigace ───────────────────────────────────────────────────── */
  function setupNavigation() {
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#/"]');
      if (!link) return;
      const href = link.getAttribute('href');
      if (_activeView === 'editor' && href !== _currentHash && PisneEditor.hasUnsavedChanges()) {
        if (!PisneEditor.canLeave()) {
          event.preventDefault();
          return;
        }
        _allowDirtyLeave = true;
      }
    }, true);

    document.querySelectorAll('.sidebar-nav a, .brand').forEach(link => {
      link.addEventListener('click', () => closeMobileMenu());
    });
  }

  function handleHashChange() {
    const hash = window.location.hash || '#/library';
    if (_activeView === 'editor' && hash !== _currentHash && PisneEditor.hasUnsavedChanges()) {
      if (!_allowDirtyLeave && !PisneEditor.canLeave()) {
        try { window.history.replaceState(null, '', _currentHash || '#/library'); } catch (error) { /* ignore */ }
        return;
      }
    }
    _allowDirtyLeave = false;
    route(false);
  }

  function parseRoute(hash) {
    const clean = String(hash || '#/library').replace(/^#\/?/, '');
    const parts = clean.split('/').filter(Boolean);
    return {
      name: parts[0] || 'library',
      id: parts[1] || null
    };
  }

  function route(initial) {
    if (!_root) return;
    const hash = window.location.hash || '#/library';
    const parsed = parseRoute(hash);

    destroyActiveModule();

    if (parsed.name === 'song' && parsed.id) {
      _activeView = 'player';
      _activeModule = 'player';
      updateChrome('player');
      PisnePlayer.render(_root, parsed.id);
    } else if (parsed.name === 'edit') {
      _activeView = 'editor';
      _activeModule = 'editor';
      updateChrome('editor');
      PisneEditor.render(_root, parsed.id || 'new');
    } else if (parsed.name === 'new') {
      _activeView = 'editor';
      _activeModule = 'editor';
      updateChrome('editor');
      PisneEditor.render(_root, 'new');
    } else if (parsed.name === 'ai' && window.PisneAIView) {
      _activeView = 'ai';
      _activeModule = 'ai';
      updateChrome('ai');
      window.PisneAIView.render(_root);
    } else if (parsed.name === 'help') {
      _activeView = 'help';
      _activeModule = 'help';
      updateChrome('help');
      renderHelp();
    } else {
      _activeView = 'library';
      _activeModule = 'library';
      updateChrome('library');
      renderLibrary();
    }

    _currentHash = window.location.hash || '#/library';
    if (!initial) window.scrollTo({ top: 0, behavior: 'auto' });
    closeMobileMenu();
    updateSidebar();
  }

  function rerenderCurrent() {
    route(false);
  }

  function destroyActiveModule() {
    if (_activeModule === 'player' && window.PisnePlayer) PisnePlayer.destroy();
    if (_activeModule === 'editor' && window.PisneEditor) PisneEditor.destroy();
    if (_activeModule === 'ai' && window.PisneAIView) PisneAIView.destroy();
    _activeModule = '';
  }

  function updateChrome(view) {
    const crumb = $('#breadcrumb');
    const labels = {
      library: 'Knihovna',
      player: 'Přehrávač',
      editor: 'Editor',
      ai: 'AI přepis',
      help: 'Nápověda'
    };
    if (crumb) {
      crumb.innerHTML = `<a href="#/library" class="breadcrumb-home">Melodrio Písně</a><span class="breadcrumb-sep">/</span><span class="breadcrumb-current">${labels[view] || 'Knihovna'}</span>`;
    }

    const actions = $('#topbar-actions');
    if (!actions) return;
    const embeddedLinks = _embedded
      ? '<a class="btn btn-sm btn-ghost" href="#/library">🎵 Knihovna</a><a class="btn btn-sm btn-ghost" href="#/ai">✨ AI</a><a class="btn btn-sm btn-ghost" href="#/help">💡 Nápověda</a>'
      : '';
    if (view === 'library') {
      actions.innerHTML = `${embeddedLinks}<a class="btn btn-sm btn-primary" href="#/new">+ Nová píseň</a>`;
    } else if (view === 'help') {
      actions.innerHTML = `${embeddedLinks}<a class="btn btn-sm btn-ghost" href="#/library">← Knihovna</a>`;
    } else if (view === 'editor') {
      actions.innerHTML = `${embeddedLinks}<a class="btn btn-sm btn-ghost" href="#/library">← Knihovna</a>`;
    } else {
      actions.innerHTML = `${embeddedLinks}<a class="btn btn-sm btn-ghost" href="#/library">← Knihovna</a>`;
    }
  }

  function updateSidebar() {
    const nav = _activeView === 'editor' ? 'editor'
      : _activeView === 'ai' ? 'ai'
        : _activeView === 'help' ? 'help'
          : 'library';
    document.querySelectorAll('.sidebar .nav-item').forEach(item => {
      item.classList.toggle('active', item.getAttribute('data-nav') === nav);
    });
  }

  function setupMobileMenu() {
    const button = $('#mobile-menu');
    const backdrop = $('#sidebar-backdrop');
    if (button) {
      button.addEventListener('click', () => {
        const shell = $('#app-shell');
        const open = shell.classList.toggle('sidebar-open');
        button.setAttribute('aria-expanded', String(open));
        if (backdrop) backdrop.hidden = !open;
      });
    }
    if (backdrop) {
      backdrop.addEventListener('click', closeMobileMenu);
    }
  }

  function closeMobileMenu() {
    const shell = $('#app-shell');
    const backdrop = $('#sidebar-backdrop');
    const button = $('#mobile-menu');
    if (shell) shell.classList.remove('sidebar-open');
    if (backdrop) backdrop.hidden = true;
    if (button) button.setAttribute('aria-expanded', 'false');
  }

  /* ── Import / export / oznámení ─────────────────────────────────── */
  function setupImport() {
    const input = $('#import-file');
    if (!input) return;
    input.addEventListener('change', event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || ''));
          const count = PisneStore.importData(data);
          toast(`Importováno ${count} ${count === 1 ? 'píseň' : count < 5 ? 'písně' : 'písní'}.`, 'success');
          if (_activeView === 'library') renderLibrary();
          else window.location.hash = '#/library';
        } catch (error) {
          toast(`Import se nepovedl: ${error.message || 'neplatný soubor'}`, 'error');
        }
        input.value = '';
      };
      reader.onerror = () => {
        toast('Soubor se nepodařilo přečíst.', 'error');
        input.value = '';
      };
      reader.readAsText(file);
    });
  }

  function toast(message, type = 'info') {
    const stack = $('#toast-stack');
    if (!stack) return;
    const icons = { success: '✓', error: '!', info: 'i' };
    const element = document.createElement('div');
    element.className = `toast toast-${type}`;
    element.setAttribute('role', 'status');
    element.innerHTML = `<span class="toast-icon">${icons[type] || 'i'}</span><span class="toast-text">${esc(message)}</span>`;
    stack.appendChild(element);
    setTimeout(() => {
      element.classList.add('is-leaving');
      setTimeout(() => element.remove(), 260);
    }, 4200);
  }

  function showModal(title, contentHtml, actionsHtml) {
    if (!_modalRoot) return null;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn modal-close" aria-label="Zavřít">✕</button></div>
        <div class="modal-body">${contentHtml}</div>
        <div class="modal-actions">${actionsHtml || ''}</div>
      </div>`;
    _modalRoot.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('.modal-close')?.addEventListener('click', close);
    overlay.addEventListener('click', event => {
      if (event.target === overlay) close();
    });
    return { overlay, close };
  }

  /* ── Propojení s rodičovským Melodriem ──────────────────────────── */
  function setupBridge() {
    window.addEventListener('pisne:score', event => {
      const detail = event.detail || {};
      postToParent('score', detail);
    });

    window.addEventListener('message', event => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'melodrio:pisne:open' && data.songId) {
        if (PisneStore.get(data.songId)) window.location.hash = `#/song/${data.songId}`;
        return;
      }
      if (data.type === 'melodrio:pisne:library') {
        window.location.hash = '#/library';
        return;
      }
      if (data.type === 'melodrio:pisne:create') {
        window.location.hash = '#/new';
      }
    });
  }

  function postToParent(type, payload = {}) {
    if (!_embedded || window.parent === window) return;
    try {
      window.parent.postMessage({ type: `melodrio:pisne:${type}`, version: VERSION, ...payload }, '*');
    } catch (error) { /* ignore */ }
  }

  function setupGlobalEvents() {
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const overlay = _modalRoot ? _modalRoot.querySelector('.modal-overlay') : null;
        if (overlay) overlay.remove();
      }
    });
  }

  /* ── Veřejné API pro Melodrio ───────────────────────────────────── */
  window.PisneApp = {
    version: VERSION,
    toast,
    navigate: hash => { window.location.hash = hash; },
    refresh: rerenderCurrent,
    isEmbedded: () => _embedded
  };

  window.MelodrioPisne = {
    version: VERSION,
    getSongs: () => PisneStore.getAll().map(song => U.deepClone(song)),
    getSong: id => {
      const song = PisneStore.get(id);
      return song ? U.deepClone(song) : null;
    },
    openSong: id => { window.location.hash = `#/song/${id}`; },
    createSong: () => { window.location.hash = '#/new'; },
    openLibrary: () => { window.location.hash = '#/library'; },
    toast,
    isEmbedded: () => _embedded
  };

  /* ── Knihovna ───────────────────────────────────────────────────── */
  function renderLibrary() {
    const songs = PisneStore.getAll();
    const totalNotes = songs.reduce((sum, song) => sum + song.notes.length, 0);
    const withBest = songs.filter(song => PisneStore.getBest(song.id)).length;

    _root.innerHTML = `
      <section class="library-hero">
        <div class="hero-glow hero-glow-a"></div>
        <div class="hero-glow hero-glow-b"></div>
        <div class="hero-content">
          <span class="eyebrow">🎸 Kytarová knihovna</span>
          <h1>Písně</h1>
          <p>Vybrnkávej podle not nebo tabulatury. Ladička ti ukáže, jestli držíš správný tón, a editor ti nechá písně i slova upravit přesně podle sebe.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#/new">+ Nová píseň</a>
            <a class="btn btn-ghost" href="#/ai">✨ AI přepis</a>
            <button type="button" class="btn btn-ghost" id="lib-import">⬆ Import</button>
            <button type="button" class="btn btn-ghost" id="lib-export">⬇ Export</button>
          </div>
          <div class="hero-stats">
            <span><strong>${songs.length}</strong> písní</span>
            <span><strong>${totalNotes}</strong> not</span>
            <span><strong>${withBest}</strong> s rekordem</span>
          </div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="hero-note note-one">♪</div>
          <div class="hero-note note-two">♫</div>
          <div class="hero-note note-three">♬</div>
          <div class="hero-note note-four">𝄞</div>
        </div>
      </section>

      <div class="library-toolbar">
        <div class="search-wrap">
          <span class="search-icon">🔎</span>
          <input type="search" id="lib-search" placeholder="Hledat podle názvu, interpreta nebo slov…" value="${esc(_librarySearch)}" autocomplete="off">
        </div>
        <label class="sort-wrap">
          <span>Řadit</span>
          <select id="lib-sort">
            <option value="recent"${_librarySort === 'recent' ? ' selected' : ''}>Naposledy upravené</option>
            <option value="title"${_librarySort === 'title' ? ' selected' : ''}>Podle názvu</option>
            <option value="artist"${_librarySort === 'artist' ? ' selected' : ''}>Podle interpreta</option>
            <option value="bpm"${_librarySort === 'bpm' ? ' selected' : ''}>Podle tempa</option>
          </select>
        </label>
        <button type="button" class="btn btn-sm btn-ghost" id="lib-demos">＋ Ukázky</button>
      </div>

      <div class="song-grid" id="song-grid"></div>
    `;

    $('#lib-search')?.addEventListener('input', event => {
      _librarySearch = event.target.value;
      renderLibraryGrid();
    });
    $('#lib-sort')?.addEventListener('change', event => {
      _librarySort = event.target.value;
      renderLibraryGrid();
    });
    $('#lib-import')?.addEventListener('click', () => $('#import-file')?.click());
    $('#lib-export')?.addEventListener('click', exportLibrary);
    $('#lib-demos')?.addEventListener('click', () => {
      const added = PisneStore.addDemos();
      toast(added ? `Přidáno ${added} ukázkových písní.` : 'Všechny ukázky už v knihovně jsou.', 'info');
      renderLibrary();
    });
    $('#song-grid')?.addEventListener('click', handleLibraryGridClick);

    renderLibraryGrid();
  }

  function filteredSongs() {
    let songs = PisneStore.getAll();
    const query = normalizeText(_librarySearch.trim());
    if (query) {
      songs = songs.filter(song => {
        const haystack = normalizeText([
          song.title,
          song.artist,
          song.keySignature,
          song.chords.join(' '),
          song.tablature,
          song.notation,
          song.lyrics
        ].join(' '));
        return haystack.includes(query);
      });
    }
    const sorted = songs.slice();
    if (_librarySort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, 'cs'));
    else if (_librarySort === 'artist') sorted.sort((a, b) => a.artist.localeCompare(b.artist, 'cs'));
    else if (_librarySort === 'bpm') sorted.sort((a, b) => a.bpm - b.bpm);
    else sorted.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return sorted;
  }

  function renderLibraryGrid() {
    const grid = $('#song-grid');
    if (!grid) return;
    const songs = filteredSongs();
    const total = PisneStore.getAll().length;

    if (!songs.length) {
      if (!total) {
        grid.innerHTML = `
          <div class="library-empty">
            <div class="empty-state-icon">🎼</div>
            <h2>Knihovna je prázdná</h2>
            <p>Vytvoř první píseň, nebo si nech přidat ukázky a začni vybrnkávat.</p>
            <div class="empty-state-actions">
              <a class="btn btn-primary" href="#/new">+ Nová píseň</a>
              <button type="button" class="btn btn-ghost" id="lib-empty-demos">Přidat ukázky</button>
            </div>
          </div>`;
        $('#lib-empty-demos')?.addEventListener('click', () => {
          PisneStore.addDemos();
          toast('Ukázky přidány.', 'success');
          renderLibrary();
        });
      } else {
        grid.innerHTML = `
          <div class="library-empty">
            <div class="empty-state-icon">🔎</div>
            <h2>Nic jsme nenašli</h2>
            <p>Zkus jiný název, interpreta nebo kousek textu.</p>
            <div class="empty-state-actions"><button type="button" class="btn btn-ghost" id="lib-clear-search">Zrušit hledání</button></div>
          </div>`;
        $('#lib-clear-search')?.addEventListener('click', () => {
          _librarySearch = '';
          const search = $('#lib-search');
          if (search) search.value = '';
          renderLibraryGrid();
        });
      }
      return;
    }

    const cards = songs.map((song, index) => songCard(song, index)).join('');
    const createCard = _librarySearch.trim() ? '' : `
      <a class="song-card song-card-create" href="#/new">
        <div class="create-plus">＋</div>
        <h3>Nová píseň</h3>
        <p>Přidej noty, slova a hraj s ladičkou.</p>
      </a>`;
    grid.innerHTML = cards + createCard;
  }

  function songCard(song, index) {
    const best = PisneStore.getBest(song.id);
    const sig = U.parseTimeSignature(song.timeSignature);
    const notes = U.playableNoteCount(song);
    const rests = song.notes.length - notes;
    const duration = U.totalBeats(song) * 60 / (song.bpm || 100);
    const lyric = String(song.lyrics || '').replace(/\s+/g, ' ').trim();
    const lyricSnippet = lyric ? `„${lyric.slice(0, 86)}${lyric.length > 86 ? '…' : ''}“` : 'Instrumentální píseň — slova můžeš doplnit v editoru.';
    const tone = index % COVER_TONES;
    const restMeta = rests ? `<span>𝄽 ${rests}</span>` : '';
    const musicMeta = notes
      ? `<span>♪ ${notes}</span><span>⏱ ${U.formatTime(duration)}</span>${restMeta}`
      : `<span>📄 textový přepis</span>${song.chords.length ? `<span>🎸 ${song.chords.length} ${song.chords.length === 1 ? 'akord' : song.chords.length < 5 ? 'akordy' : 'akordů'}</span>` : ''}${restMeta}`;
    const accidentalMeta = Number(song.keyAccidentals)
      ? `<span>${Number(song.keyAccidentals) > 0 ? '♯' : '♭'} ${Math.abs(Number(song.keyAccidentals))}</span>`
      : '';
    const keyMeta = song.keySignature ? `<span>🎵 ${esc(song.keySignature)}</span>${accidentalMeta}` : accidentalMeta;

    return `
      <article class="song-card" data-song-id="${esc(song.id)}">
        <a class="song-card-cover tone-${tone}" href="#/song/${esc(song.id)}" aria-label="Otevřít ${esc(song.title)}">
          <span class="cover-note">${['🎵', '🎶', '🎸', '🎼', '♪'][tone % 5]}</span>
          <div class="cover-preview">${PisneScore.miniPreview(song)}</div>
          ${best ? `<span class="cover-best" title="Nejlepší přesnost">🏆 ${best.accuracy} %</span>` : ''}
        </a>
        <div class="song-card-body">
          <div class="song-card-title-row">
            <h3><a href="#/song/${esc(song.id)}">${esc(song.title)}</a></h3>
          </div>
          <p class="song-card-artist">${esc(song.artist)}</p>
          <div class="song-card-meta">
            <span>🥁 ${song.bpm} BPM</span>
            <span>🎼 ${sig[0]}/${sig[1]}</span>
            ${musicMeta}
            ${keyMeta}
          </div>
          <p class="song-card-lyric">${esc(lyricSnippet)}</p>
          <div class="song-card-actions">
            <a class="btn btn-sm btn-primary" href="#/song/${esc(song.id)}">Otevřít</a>
            <a class="btn btn-sm btn-ghost" href="#/edit/${esc(song.id)}">Upravit</a>
            <button type="button" class="icon-btn icon-btn-sm" data-action="duplicate" title="Duplikovat" aria-label="Duplikovat ${esc(song.title)}">⧉</button>
            <button type="button" class="icon-btn icon-btn-sm danger" data-action="delete" title="Smazat" aria-label="Smazat ${esc(song.title)}">🗑</button>
          </div>
        </div>
      </article>`;
  }

  function handleLibraryGridClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const card = button.closest('[data-song-id]');
    if (!card) return;
    const id = card.getAttribute('data-song-id');
    const song = PisneStore.get(id);
    if (!song) return;

    if (button.getAttribute('data-action') === 'duplicate') {
      const copy = PisneStore.duplicate(id);
      if (copy) {
        toast(`Vytvořena kopie „${copy.title}“.`, 'success');
        renderLibrary();
      }
      return;
    }

    if (button.getAttribute('data-action') === 'delete') {
      if (!window.confirm(`Smazat píseň „${song.title}“? Tuto akci nejde vrátit.`)) return;
      PisneStore.remove(id);
      toast('Píseň smazána.', 'info');
      renderLibrary();
    }
  }

  function exportLibrary() {
    if (!PisneStore.getAll().length) {
      toast('Není co exportovat.', 'error');
      return;
    }
    U.downloadText('melodrio-pisne.json', PisneStore.exportData());
    toast('Knihovna exportována do JSON.', 'success');
  }

  /* ── Nápověda ───────────────────────────────────────────────────── */
  function renderHelp() {
    _root.innerHTML = `
      <div class="page-head">
        <div class="page-head-main">
          <a class="back-link" href="#/library">← Knihovna</a>
          <h1>Jak na Písně</h1>
          <p class="page-subtitle">Rychlý návod k vybrnkávání, hře v rytmu, ladičce, editoru, AI přepisu i připojení k Melodriu.</p>
        </div>
      </div>

      <div class="help-grid">
        <section class="card help-card">
          <div class="help-icon">🤚</div>
          <h2>Vybrnkávání s ladičkou</h2>
          <ol>
            <li>Otevři píseň a přepni na <strong>Vybrnkávání</strong>.</li>
            <li>Spusť mikrofon v panelu ladičky (nebo hraj klikáním na hmatník).</li>
            <li>Zahraj zvýrazněný tón. Až bude naladěný, nota zezelená a appka tě posune dál.</li>
            <li>Přesnost se počítá ze zelených tónů a chyb. Můžeš si nechat zobrazit i nejlepší rekord.</li>
            <li>V písni se strukturovanými notami můžeš zapnout <strong>⏱ Hra v rytmu</strong>. Po jednom taktu odpočtu appka průběžně hodnotí každou notu: <strong>zelená</strong> = tón i čas, <strong>oranžová</strong> = tón sedí, ale čas nebo intonace ne, <strong>červená</strong> = špatný tón nebo vynechaná nota. Přesnost počítají jen zelené noty, oranžové se evidují zvlášť.</li>
          </ol>
          <p class="help-note">Ladička ukazuje odchylku v centech. Zelené pásmo je ±5 centů, pro postup v aplikaci stačí ±25 centů, aby ses mohl soustředit na hru. Hra v rytmu navíc hlídá načasování s tolerancí ±0,45 doby a při vypnutí mikrofonu se sama zastaví.</p>
        </section>

        <section class="card help-card">
          <div class="help-icon">🎼</div>
          <h2>Noty a tabulatura</h2>
          <p>Přepínačem v přehrávači měníš mezi <strong>tabulaturou</strong> a <strong>notovým zápisem</strong>. Obě zobrazení sdílejí stejný čas, takže se při přehrávání posouvají spolu.</p>
          <ul>
            <li><strong>Poslech</strong> přehraje melodii, metronom a posune noty.</li>
            <li><strong>Vybrnkávání</strong> čeká na tvůj tón a kontroluje ho ladičkou.</li>
            <li>Kliknutím na notu se na ni přesuneš; v režimu vybrnkávání se stane novým cílem.</li>
            <li>Mezerník spustí nebo pozastaví přehrávání, v režimu vybrnkávání přehraje referenční tón.</li>
          </ul>
        </section>

        <section class="card help-card">
          <div class="help-icon">✍️</div>
          <h2>Editor not, akordů a slov</h2>
          <p>Editor najdeš u každé písně nebo přes <a href="#/new">Nová píseň</a>. Vlevo upravíš název, tempo, takt, tóninu, předznamenání, akordy, text a textové podklady, vpravo máš tabulku not a pomlk. Živý náhled umí zobrazit <strong>akordy + noty</strong>, <strong>jen noty</strong> nebo <strong>jen akordy</strong> a text lze vypnout.</p>
          <ul>
            <li>Notu přidáš tlačítkem <strong>+ Nota</strong>, nebo kliknutím na hmatník. Tlačítkem <strong>+ Pomlka</strong> vložíš pauzu, která drží rytmus, ale nehraje.</li>
            <li>Struna a pražec určují tón; noty i tabulatura se přepočítají automaticky.</li>
            <li>Délky not odpovídají dobám: čtvrťová = 1 doba, osmina = 0,5 doby.</li>
            <li>Předznamenání vybereš v seznamu — křížky (#) nebo bé (♭) se vykreslí na začátek notového zápisu.</li>
            <li>Akordy přidáváš z palety podle typu (dur, moll, 7, m7…) nebo jako vlastní text; každý akord můžeš zase odebrat.</li>
            <li>Do sekce <strong>Textové podklady</strong> můžeš uložit tabulaturu a textový přepis not i bez strukturovaných not.</li>
            <li>Tlačítko <strong>Rozdělit do not</strong> přiřadí slova postupně k notám. Pomlky se přeskakují. Slabiky odděl pomlčkou: <code>Ze-le-ná</code>.</li>
            <li>Ctrl+S / Cmd+S uloží píseň.</li>
          </ul>
        </section>

        <section class="card help-card">
          <div class="help-icon">✨</div>
          <h2>AI přepis hudby</h2>
          <p>Na stránce <a href="#/ai">AI přepis</a> nahraj obrázek not, tabulatury nebo textu s akordy, případně vlož text. OpenRouter z něj vytáhne název, tóninu, akordy, tabulaturu, noty i text písně.</p>
          <ul>
            <li>Výsledek se automaticky předvyplní do polí a tlačítkem <strong>Vytvořit píseň a otevřít editor</strong> z něj uděláš novou píseň.</li>
            <li>Serverový režim: <code>node server.js</code> s proměnnou prostředí <code>OPENROUTER_API_KEY</code>. Klíč zůstane na serveru.</li>
            <li>Statický režim: klíč vložíš do negitovaného <code>js/ai-config.js</code> nebo do panelu stránky. Uloží se jen do <code>localStorage</code> prohlížeče.</li>
            <li>Obrázek se před odesláním zmenší a převede na base64. Server zkouší bezplatné multimodální modely v řadě (openrouter/free → Nemotron VL → Gemma 4 → Qwen VL → Llama Vision) a při 429/503/404 přejde na další.</li>
            <li>Chyba 401 znamená neplatný klíč, 429 zahlcený free endpoint nebo vyčerpaný denní limit, 404 nedostupný model.</li>
            <li>Výsledek vždy zkontroluj, AI může udělat chybu.</li>
          </ul>
          <p class="help-note">V serverovém režimu se klíč neposílá do prohlížeče. Ve statickém režimu je viditelný v DevTools; nikdy ho necommituj do gitu – <code>js/ai-config.js</code> je proto v <code>.gitignore</code>.</p>
        </section>

        <section class="card help-card">
          <div class="help-icon">🔌</div>
          <h2>Připojení k Melodriu</h2>
          <p>Aplikace je připravená jako samostatný modul. Do levého sloupečku Melodria ji přidáš takto:</p>
          <ol>
            <li>Zkopíruj tuto složku do projektu Melodrio a přejmenuj ji na <code>pisne</code>.</li>
            <li>Zkopíruj <code>integration/melodrio-pisne-integration.js</code> do <code>Melodrio/js/</code>.</li>
            <li>V <code>index.html</code> Melodria přidej před <code>&lt;/body&gt;</code> řádek <code>&lt;script src="js/melodrio-pisne-integration.js"&gt;&lt;/script&gt;</code>.</li>
            <li>Obnov stránku. V levém menu se objeví položka <strong>Písně</strong> a modul se otevře v obsahu jako ostatní sekce.</li>
          </ol>
          <p class="help-note">Integrační skript sám přidá položku do menu i pohled do aplikace, včetně mikrofonu v iframe. Pokud složku nepřejmenuješ na <code>pisne</code>, nastav cestu atributem <code>data-pisne-path</code> na značce <code>&lt;script&gt;</code>.</p>
          <div class="help-actions">
            <a class="btn btn-sm btn-primary" href="integration/melodrio-pisne-integration.js" download>⬇ Stáhnout integrační skript</a>
            <a class="btn btn-sm btn-ghost" href="integration/README.md" target="_blank" rel="noopener">Otevřít podrobný návod</a>
          </div>
        </section>

        <section class="card help-card">
          <div class="help-icon">🎤</div>
          <h2>Mikrofon a prohlížeč</h2>
          <p>Mikrofon funguje na <strong>localhostu</strong> nebo na HTTPS. Pokud soubor otevřeš přímo dvojklikem, prohlížeč může přístup zablokovat. V tom případě použij třeba příkaz <code>python -m http.server</code> ve složce projektu a otevři <code>http://localhost:8000</code>.</p>
          <p>Klikání na hmatník funguje vždy, i bez mikrofonu. Ladička ignoruje příliš slabý signál a šum.</p>
        </section>

        <section class="card help-card">
          <div class="help-icon">💾</div>
          <h2>Ukládání a data</h2>
          <p>Písně se ukládají do <strong>localStorage</strong> tvého prohlížeče a nikam se neposílají. Přes Export si můžeš knihovnu zálohovat do JSON a přes Import ji kdykoliv vrátit. AI přepis posílá jen tebou zvolený obrázek nebo text do OpenRouteru; knihovna se tam neposílá. Ve statickém režimu se do localStorage ukládá i OpenRouter klíč, v serverovém zůstává v proměnné prostředí.</p>
          <p>Ukázkové písně jsou lidové nebo původní cvičné melodie. Můžeš je libovolně upravovat a mazat.</p>
        </section>
      </div>`;
  }

  init();
})();
