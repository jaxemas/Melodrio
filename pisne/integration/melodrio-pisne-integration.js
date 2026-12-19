/**
 * Melodrio Písně → Melodrio bridge
 * ----------------------------------------------------------------------------
 * Přidá položku „Písně“ do levého menu Melodria, vloží modul do hlavní
 * obsahové části jako iframe a propojí události (dokončená píseň, navigace).
 *
 * Instalace:
 *   1. Zkopíruj složku `melodrio písně` do projektu Melodrio jako `pisne/`.
 *   2. Zkopíruj tento soubor do `Melodrio/js/melodrio-pisne-integration.js`.
 *   3. Před </body> v Melodrio/index.html přidej:
 *      <script src="js/melodrio-pisne-integration.js"></script>
 *
 * Volitelné konfigurace přes data atributy na <script>:
 *   data-pisne-path="pisne/index.html"   cesta k modulu
 *   data-label="Písně"                   text v menu
 *   data-icon="🎼"                        ikona v menu
 *   data-award-xp="true"                 udělit XP za dokončenou píseň
 *   data-xp-per-song="20"                základ XP (před bonusem za přesnost)
 *
 * Modul běží v iframe se stejnou origin. Komunikace probíhá přes postMessage.
 * Nic v Melodriu se nepřepisuje kromě rozšíření App.navigate o routu #/pisne.
 */
(function () {
  'use strict';

  if (window.__MELODRIO_PISNE_INTEGRATION__) return;
  window.__MELODRIO_PISNE_INTEGRATION__ = true;

  const VIEW_ID = 'view-pisne';
  const ROUTE = '#/pisne';
  const NAV_ID = 'sidebar-pisne';
  const FRAME_ID = 'pisne-frame';

  const script = document.currentScript
    || document.querySelector('script[src*="melodrio-pisne-integration"]');
  const dataset = script ? script.dataset : {};
  const CONFIG = {
    path: dataset.pisnePath || 'pisne/index.html',
    label: dataset.label || 'Písně',
    icon: dataset.icon || '🎼',
    awardXp: dataset.awardXp === 'true',
    xpPerSong: Math.max(1, Number(dataset.xpPerSong) || 20)
  };

  let _frame = null;
  let _ready = false;
  let _lastNavigationAt = 0;
  let _navigatePatched = false;
  const _pendingMessages = [];

  function baseUrl() {
    const raw = String(CONFIG.path || 'pisne/index.html');
    const separator = raw.includes('?') ? '&' : '?';
    return raw.includes('embed=1') ? raw : `${raw}${separator}embed=1`;
  }

  function toast(message, type = 'info') {
    if (window.UI && typeof window.UI.showToast === 'function') {
      window.UI.showToast(message, type);
    } else {
      console.log(`[Písně] ${message}`);
    }
  }

  /* ── Vzhled modulu v Melodriu ─────────────────────────────────────── */
  function injectStyles() {
    if (document.getElementById('pisne-host-styles')) return;
    const style = document.createElement('style');
    style.id = 'pisne-host-styles';
    style.textContent = `
      #${VIEW_ID}.view.active {
        /* Melodrio.showView() nastavuje inline display:block, proto !important. */
        display: flex !important;
        flex-direction: column;
        max-width: none;
        height: calc(100vh - 64px);
        min-height: 540px;
      }
      #${VIEW_ID} .pisne-module-shell {
        display: flex;
        flex: 1;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
        border: 1px solid rgba(139, 92, 246, 0.22);
        border-radius: 18px;
        background: #06060e;
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
      }
      #${VIEW_ID} iframe {
        width: 100%;
        height: 100%;
        border: 0;
        background: #06060e;
      }
      #${VIEW_ID} .pisne-loading {
        display: grid;
        place-items: center;
        align-content: center;
        gap: 12px;
        width: 100%;
        color: #94a3b8;
        font: 500 0.85rem/1.5 Inter, sans-serif;
        text-align: center;
      }
      #${VIEW_ID} .pisne-loading strong {
        color: #e2e8f0;
        font-size: 1rem;
      }
      #${VIEW_ID} .pisne-loading-icon {
        font-size: 2.4rem;
      }
      #${VIEW_ID} .pisne-loading-bar {
        width: 150px;
        height: 4px;
        overflow: hidden;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.08);
      }
      #${VIEW_ID} .pisne-loading-bar::after {
        content: '';
        display: block;
        width: 45%;
        height: 100%;
        border-radius: inherit;
        background: linear-gradient(135deg, #8b5cf6, #3b82f6);
        animation: pisne-loading-slide 1.1s ease-in-out infinite;
      }
      @keyframes pisne-loading-slide {
        0% { transform: translateX(-110%); }
        100% { transform: translateX(230%); }
      }
      @media (max-width: 760px) {
        #${VIEW_ID}.view.active {
          height: calc(100vh - 64px);
          min-height: 500px;
        }
        #${VIEW_ID} .pisne-module-shell {
          border-radius: 13px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        #${VIEW_ID} .pisne-loading-bar::after { animation: none; }
      }
    `;
    document.head.appendChild(style);
  }

  /* ── Sidebar ──────────────────────────────────────────────────────── */
  function addSidebarItem() {
    if (document.getElementById(NAV_ID)) return;
    const nav = document.querySelector('#sidebar .sidebar-nav');
    if (!nav) return;

    const item = document.createElement('li');
    item.innerHTML = `
      <a href="${ROUTE}" class="sidebar-item" id="${NAV_ID}" data-view="pisne"
         title="${CONFIG.label} — noty, tabulatury a vybrnkávání">
        <span class="nav-icon">${CONFIG.icon}</span>
        <span class="nav-text">${CONFIG.label}</span>
      </a>`;

    const songsItem = nav.querySelector('[data-view="songs"]');
    if (songsItem && songsItem.parentElement) {
      songsItem.parentElement.insertAdjacentElement('afterend', item);
    } else {
      nav.appendChild(item);
    }

    const link = item.querySelector('.sidebar-item');
    if (link) {
      link.addEventListener('click', event => {
        event.preventDefault();
        openModule();
      });
    }
  }

  /* ── Obsahová část ────────────────────────────────────────────────── */
  function ensureView() {
    let view = document.getElementById(VIEW_ID);
    if (view) return view;

    const content = document.getElementById('content');
    if (!content) return null;

    view = document.createElement('section');
    view.id = VIEW_ID;
    view.className = 'view';
    view.setAttribute('aria-label', 'Písně — noty, tabulatury a vybrnkávání');
    view.innerHTML = `
      <div class="pisne-module-shell">
        <div class="pisne-loading" id="pisne-loading">
          <div class="pisne-loading-icon">🎼</div>
          <strong>Načítám Písně…</strong>
          <div class="pisne-loading-bar"></div>
          <span>Knihovna, noty, tabulatury a ladička</span>
        </div>
      </div>`;
    content.appendChild(view);
    return view;
  }

  function createFrame() {
    if (_frame && document.getElementById(FRAME_ID)) return _frame;
    const view = ensureView();
    if (!view) return null;

    const shell = view.querySelector('.pisne-module-shell');
    if (!shell) return null;

    const frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.title = 'Melodrio Písně — vybrnkávání, noty a tabulatury';
    frame.loading = 'eager';
    frame.setAttribute('allow', 'microphone; autoplay; clipboard-write; fullscreen');
    frame.setAttribute('allowfullscreen', '');
    frame.setAttribute('referrerpolicy', 'same-origin');
    frame.style.display = 'none';
    frame.src = baseUrl();

    frame.addEventListener('load', () => {
      _ready = true;
      const loading = document.getElementById('pisne-loading');
      if (loading) loading.remove();
      frame.style.display = 'block';
      flushPendingMessages();
    });

    shell.appendChild(frame);
    _frame = frame;

    // Kdyby se iframe z nějakého důvodu nenačetl, po 12 s nabídneme nouzové
    // otevření v nové kartě. Samotný modul tím nijak netrpí.
    window.setTimeout(() => {
      if (_ready) return;
      const loading = document.getElementById('pisne-loading');
      if (!loading) return;
      const help = document.createElement('a');
      help.className = 'btn btn-ghost btn-sm';
      help.href = baseUrl();
      help.target = '_blank';
      help.rel = 'noopener';
      help.textContent = 'Otevřít modul v nové kartě';
      help.style.color = '#c4b5fd';
      help.style.border = '1px solid rgba(139,92,246,.35)';
      loading.appendChild(help);
    }, 12000);

    return frame;
  }

  function openModule() {
    ensureView();
    createFrame();
    if (window.App) {
      window.App.updateActiveSidebar('pisne');
      if (typeof window.App.showView === 'function') {
        window.App.showView(VIEW_ID);
      }
      // showView() nastaví inline display:block; vrátíme flex, aby iframe vyplnil výšku.
      const view = document.getElementById(VIEW_ID);
      if (view) view.style.display = 'flex';
    }
    if (window.location.hash !== ROUTE) {
      try { window.location.hash = ROUTE; } catch (error) { /* ignore */ }
    }
  }

  function patchRouter() {
    if (_navigatePatched || !window.App || typeof window.App.navigate !== 'function') return;
    _navigatePatched = true;
    const originalNavigate = window.App.navigate;

    window.App.navigate = function patchedNavigate(route) {
      const clean = String(route || '').replace(/^#\/?/, '').split('/')[0];
      if (clean === 'pisne') {
        const now = Date.now();
        if (now - _lastNavigationAt < 220) return;
        _lastNavigationAt = now;
        if (window.Sounds) window.Sounds.playClick();
        openModule();
        return;
      }
      return originalNavigate.apply(this, arguments);
    };
  }

  /* ── Komunikace s iframe ──────────────────────────────────────────── */
  function postToModule(data) {
    if (!_frame || !_frame.contentWindow || !_ready) {
      // Modul se ještě načítá – zprávy doručíme, až bude připravený.
      if (_pendingMessages.length < 20) _pendingMessages.push(data);
      return;
    }
    try {
      _frame.contentWindow.postMessage(data, '*');
    } catch (error) {
      console.warn('[Písně] Zprávu do modulu nepodařilo odeslat.', error);
    }
  }

  function flushPendingMessages() {
    if (!_ready || !_frame || !_frame.contentWindow) return;
    const pending = _pendingMessages.splice(0);
    pending.forEach(data => postToModule(data));
  }

  function awardXpForScore(data) {
    if (!CONFIG.awardXp) return;
    const xp = CONFIG.xpPerSong + Math.round((Number(data.accuracy) || 0) / 10);
    if (window.Progress && typeof window.Progress.addXP === 'function') {
      window.Progress.addXP(xp);
    }
    if (window.Progress && typeof window.Progress.recordPracticeActivity === 'function') {
      window.Progress.recordPracticeActivity();
    }
    if (window.App && typeof window.App.renderSidebar === 'function') {
      try { window.App.renderSidebar(); } catch (error) { /* ignore */ }
    }
  }

  function handleMessage(event) {
    if (!_frame || event.source !== _frame.contentWindow) return;
    // Povolujeme same-origin a file:// (origin "null").
    if (event.origin && event.origin !== 'null' && event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

    if (data.type === 'melodrio:pisne:ready') {
      _ready = true;
      const loading = document.getElementById('pisne-loading');
      if (loading) loading.remove();
      if (_frame) _frame.style.display = 'block';
      flushPendingMessages();
      return;
    }

    if (data.type === 'melodrio:pisne:score') {
      const accuracy = Number(data.accuracy) || 0;
      const title = data.title ? `„${data.title}“` : 'Píseň';
      const record = data.record ? ' Nový rekord! 🏆' : '';
      toast(`${title} dokončeno s přesností ${accuracy} %.${record}`, 'success');
      awardXpForScore(data);
      document.dispatchEvent(new CustomEvent('melodrio:pisne:score', {
        detail: data,
        bubbles: true
      }));
      return;
    }

    if (data.type === 'melodrio:pisne:toast' && data.message) {
      toast(String(data.message), data.tone === 'error' ? 'error' : data.tone === 'success' ? 'success' : 'info');
    }
  }

  /* ── Veřejné API pro Melodrio ─────────────────────────────────────── */
  window.MelodrioPisneHost = {
    open: openModule,
    openSong(songId) {
      openModule();
      if (songId) postToModule({ type: 'melodrio:pisne:open', songId });
    },
    openLibrary() {
      openModule();
      postToModule({ type: 'melodrio:pisne:library' });
    },
    createSong() {
      openModule();
      postToModule({ type: 'melodrio:pisne:create' });
    },
    getFrame() {
      return _frame;
    },
    isReady() {
      return _ready;
    },
    config: { ...CONFIG }
  };

  /* ── Start ────────────────────────────────────────────────────────── */
  function init() {
    injectStyles();
    addSidebarItem();
    ensureView();
    patchRouter();
    window.addEventListener('message', handleMessage);
    // Aby rozšíření fungovalo i tehdy, když je skript vložen až po App.init.
    if (window.location.hash === ROUTE) {
      setTimeout(openModule, 0);
    }
    // Uživatel mohl modul otevřít přes hash ještě před načtením App.
    window.addEventListener('hashchange', () => {
      if (window.location.hash === ROUTE && !document.getElementById(FRAME_ID)) openModule();
    });
  }

  if (document.readyState === 'loading') {
    // Vlož menu co nejdřív, aby si ho Melodrio stihlo svázat vlastními
    // posluchači. Zbytek jde bezpečně po DOMContentLoaded.
    addSidebarItem();
    document.addEventListener('DOMContentLoaded', () => {
      init();
      addSidebarItem();
      patchRouter();
    }, { once: true });
  } else {
    init();
  }
})();
