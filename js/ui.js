/**
 * Melodrio - UI Utilities
 * Handles toasts, modals, confetti animations, and loading states.
 */

window.UI = {
  /**
   * Display a floating toast notification.
   * @param {string} message - Message text in Czech
   * @param {'success'|'error'|'info'} [type='info'] - Toast category
   */
  showToast(message, type = 'info', silent = false) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type} animate-slideInUp`;

    const iconMap = {
      success: '✅',
      error: '❌',
      info: 'ℹ️'
    };
    const icon = iconMap[type] || 'ℹ️';

    toast.innerHTML = `
      <div class="toast-content" style="display: flex; align-items: center; gap: 0.75rem; width: 100%;">
        <span class="toast-icon" style="font-size: 1.25rem; flex-shrink: 0;">${icon}</span>
        <span class="toast-text" style="flex: 1; font-size: 0.95rem; line-height: 1.4; color: #f8fafc;">${message}</span>
        <button class="toast-close-btn" aria-label="Zavřít" style="background: none; border: none; color: #94a3b8; font-size: 1.25rem; cursor: pointer; padding: 0.2rem 0.4rem; line-height: 1; border-radius: 4px; transition: color 0.2s;">&times;</button>
      </div>
    `;

    // Close button click
    const closeBtn = toast.querySelector('.toast-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this._dismissToast(toast);
      });
    }

    container.appendChild(toast);

    // Audio feedback (omitted when silent is true)
    if (window.Sounds && !silent) {
      if (type === 'success') {
        window.Sounds.playSuccess();
      } else if (type === 'error') {
        window.Sounds.playError();
      } else {
        window.Sounds.playNotification();
      }
    }

    // Auto dismiss after 3 seconds
    setTimeout(() => {
      this._dismissToast(toast);
    }, 3000);
  },

  /**
   * Dismiss and animate out a toast element.
   * @private
   */
  _dismissToast(toast) {
    if (!toast || toast.dataset.dismissing) return;
    toast.dataset.dismissing = 'true';
    toast.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-12px) scale(0.95)';
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  },

  /**
   * Display a modal dialog with header, body, and action buttons.
   * @param {string} title - Modal title
   * @param {string} content - HTML content or text for modal body
   * @param {Array<{text: string, class?: string, onClick?: Function}>} [buttons=[]]
   */
  showModal(title, content, buttons = []) {
    let overlay = document.getElementById('modal-overlay');
    let modal = document.getElementById('modal');
    let header = document.getElementById('modal-header');
    let body = document.getElementById('modal-body');
    let footer = document.getElementById('modal-footer');

    // Create modal elements dynamically if missing
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'modal-overlay';
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div id="modal" class="modal">
          <div id="modal-header" class="modal-header"></div>
          <div id="modal-body" class="modal-body"></div>
          <div id="modal-footer" class="modal-footer"></div>
        </div>
      `;
      document.body.appendChild(overlay);
      modal = document.getElementById('modal');
      header = document.getElementById('modal-header');
      body = document.getElementById('modal-body');
      footer = document.getElementById('modal-footer');
    }

    // Header with title and close X
    header.innerHTML = `
      <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #f8fafc;">${title}</h3>
      <button id="modal-close-x" class="modal-close-btn" aria-label="Zavřít" style="background: none; border: none; color: #94a3b8; font-size: 1.5rem; cursor: pointer; padding: 0.2rem 0.5rem; line-height: 1; border-radius: 6px; transition: color 0.2s;">&times;</button>
    `;

    const closeX = document.getElementById('modal-close-x');
    if (closeX) {
      closeX.onclick = () => this.hideModal();
    }

    // Body content
    body.innerHTML = content;

    // Footer buttons
    footer.innerHTML = '';
    const actionButtons = buttons.length > 0 ? buttons : [
      { text: 'Rozumím', class: 'btn-primary', onClick: () => this.hideModal() }
    ];

    actionButtons.forEach(btn => {
      const buttonEl = document.createElement('button');
      let btnClass = btn.class || '';
      if (!btnClass) {
        if (btn.danger) btnClass = 'btn-danger';
        else if (btn.secondary) btnClass = 'btn-secondary';
        else btnClass = 'btn-primary';
      }
      buttonEl.className = `btn ${btnClass}`;
      buttonEl.textContent = btn.text;
      buttonEl.addEventListener('click', (e) => {
        if (window.Sounds) window.Sounds.playClick();
        const actionFn = btn.onClick || btn.action;
        if (typeof actionFn === 'function') {
          actionFn(e);
        } else {
          this.hideModal();
        }
      });
      footer.appendChild(buttonEl);
    });

    // Close when clicking directly on overlay background
    overlay.onclick = (e) => {
      if (e.target === overlay) {
        this.hideModal();
      }
    };

    // Close on Escape key
    this._keyHandler = (e) => {
      if (e.key === 'Escape') {
        this.hideModal();
      }
    };
    window.addEventListener('keydown', this._keyHandler);

    // Show with scaleIn animation
    overlay.classList.remove('hidden');
    overlay.classList.add('active');
    overlay.style.display = 'flex';
    if (modal) {
      modal.classList.add('animate-scaleIn');
    }

    if (window.Sounds) {
      window.Sounds.playNotification();
    }
  },

  /**
   * Hide the modal dialog.
   */
  hideModal() {
    const overlay = document.getElementById('modal-overlay');
    if (!overlay) return;

    if (this._keyHandler) {
      window.removeEventListener('keydown', this._keyHandler);
      this._keyHandler = null;
    }

    const modal = document.getElementById('modal');
    if (modal) {
      modal.classList.remove('animate-scaleIn');
    }

    overlay.classList.remove('active');
    overlay.classList.add('hidden');
    overlay.style.display = 'none';
  },

  /**
   * Trigger a festive confetti shower.
   * Spawns 50-80 colorful confetti pieces with randomized movement.
   */
  showConfetti() {
    // Ensure keyframes are defined
    if (!document.getElementById('confetti-keyframes')) {
      const style = document.createElement('style');
      style.id = 'confetti-keyframes';
      style.textContent = `
        @keyframes confettiFall {
          0% {
            transform: translateY(-20px) rotate(0deg) scale(1);
            opacity: 1;
          }
          75% {
            opacity: 0.9;
          }
          100% {
            transform: translateY(105vh) rotate(720deg) scale(0.6);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(style);
    }

    let container = document.getElementById('confetti-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'confetti-container';
      container.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;z-index:99999;overflow:hidden;';
      document.body.appendChild(container);
    } else {
      container.innerHTML = '';
    }

    const colors = ['#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#A78BFA', '#60A5FA', '#34D399'];
    const pieceCount = Math.floor(Math.random() * 31) + 55; // 55 to 85 pieces

    for (let i = 0; i < pieceCount; i++) {
      const piece = document.createElement('div');
      const size = Math.floor(Math.random() * 7) + 6; // 6-12px
      const color = colors[Math.floor(Math.random() * colors.length)];
      const startX = Math.random() * 100; // 0 - 100vw
      const duration = (Math.random() * 1.8 + 1.2).toFixed(2); // 1.2s - 3.0s
      const delay = (Math.random() * 0.4).toFixed(2);
      const isCircle = Math.random() > 0.5;

      piece.style.cssText = `
        position: absolute;
        top: -15px;
        left: ${startX}vw;
        width: ${size}px;
        height: ${size * (isCircle ? 1 : 1.6)}px;
        background-color: ${color};
        border-radius: ${isCircle ? '50%' : '2px'};
        opacity: 0.95;
        box-shadow: 0 0 4px ${color}88;
        animation: confettiFall ${duration}s cubic-bezier(0.25, 0.46, 0.45, 0.94) ${delay}s forwards;
      `;
      container.appendChild(piece);
    }

    // Auto cleanup
    setTimeout(() => {
      if (container && container.parentNode) {
        container.innerHTML = '';
      }
    }, 3500);
  },

  /**
   * Display a full-screen loading spinner.
   * @param {string} [text='Načítání...']
   */
  showLoading(text = 'Načítání...') {
    let loader = document.getElementById('loading-overlay');
    if (!loader) {
      loader = document.createElement('div');
      loader.id = 'loading-overlay';
      loader.style.cssText = `
        position: fixed;
        top: 0; left: 0;
        width: 100%; height: 100%;
        background: rgba(15, 23, 42, 0.75);
        backdrop-filter: blur(8px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 9999;
        transition: opacity 0.25s ease;
      `;
      loader.innerHTML = `
        <div class="spinner" style="
          width: 48px; height: 48px;
          border: 4px solid rgba(139, 92, 246, 0.2);
          border-top-color: #8B5CF6;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        "></div>
        <p id="loading-text" style="
          margin-top: 1rem;
          color: #e2e8f0;
          font-weight: 500;
          font-size: 1rem;
        ">${text}</p>
        <style>
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
        </style>
      `;
      document.body.appendChild(loader);
    } else {
      const textEl = loader.querySelector('#loading-text');
      if (textEl) textEl.textContent = text;
      loader.style.display = 'flex';
      loader.style.opacity = '1';
    }
  },

  /**
   * Hide the loading spinner overlay.
   */
  hideLoading() {
    const loader = document.getElementById('loading-overlay');
    if (loader) {
      loader.style.opacity = '0';
      setTimeout(() => {
        loader.style.display = 'none';
      }, 250);
    }
  },

  /**
   * Remove any running God-ascension overlay and finish its pending promise.
   * @private
   */
  _cleanupGodAscension() {
    if (this._godAscensionTimer) {
      clearTimeout(this._godAscensionTimer);
      this._godAscensionTimer = null;
    }
    if (this._godAscensionVideoWatchdog) {
      clearTimeout(this._godAscensionVideoWatchdog);
      this._godAscensionVideoWatchdog = null;
    }
    if (this._godAscensionSafetyTimer) {
      clearTimeout(this._godAscensionSafetyTimer);
      this._godAscensionSafetyTimer = null;
    }
    const staleOverlay = document.getElementById('god-ascension');
    if (staleOverlay) staleOverlay.remove();
    if (this._godAscensionPrevOverflow) {
      document.body.style.overflow = this._godAscensionPrevOverflow.body;
      document.documentElement.style.overflow = this._godAscensionPrevOverflow.html;
      this._godAscensionPrevOverflow = null;
    }
    if (this._godAscensionResolve) {
      const staleResolve = this._godAscensionResolve;
      this._godAscensionResolve = null;
      staleResolve();
    }
  },

  /**
   * Cinematic golden "God Mode" login transformation.
   * Plays the pre-rendered ascension video (a single video decode instead of
   * ~180 live CSS animations) so the intro is easy on the CPU. If the video
   * cannot start, it falls back to the CSS version below.
   * @param {{avatar?: string}} [options]
   * @returns {Promise<void>} Resolves when the overlay is removed.
   */
  playGodAscension(options = {}) {
    return new Promise((resolve) => {
      const reduceMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );

      this._cleanupGodAscension();
      this._godAscensionResolve = resolve;

      // Hide the page scrollbar so the full-black animation truly owns the
      // screen, then restore the original overflow when the overlay is gone.
      this._godAscensionPrevOverflow = {
        body: document.body.style.overflow,
        html: document.documentElement.style.overflow
      };
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';

      const overlay = document.createElement('div');
      overlay.id = 'god-ascension';
      overlay.className = 'god-ascension god-ascension--video' + (reduceMotion ? ' is-reduced' : '');
      overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = `
        <video class="god-ascension__video"
          src="assets/god_ascension.mp4"
          poster="assets/god_ascension_poster.jpg"
          muted playsinline autoplay preload="auto" disablepictureinpicture></video>
      `;
      document.body.appendChild(overlay);

      const video = overlay.querySelector('.god-ascension__video');
      let settled = false;

      const cleanup = () => {
        if (this._godAscensionTimer) {
          clearTimeout(this._godAscensionTimer);
          this._godAscensionTimer = null;
        }
        if (this._godAscensionVideoWatchdog) {
          clearTimeout(this._godAscensionVideoWatchdog);
          this._godAscensionVideoWatchdog = null;
        }
        if (this._godAscensionSafetyTimer) {
          clearTimeout(this._godAscensionSafetyTimer);
          this._godAscensionSafetyTimer = null;
        }
        overlay.remove();
        if (this._godAscensionPrevOverflow) {
          document.body.style.overflow = this._godAscensionPrevOverflow.body;
          document.documentElement.style.overflow = this._godAscensionPrevOverflow.html;
          this._godAscensionPrevOverflow = null;
        }
        this._godAscensionResolve = null;
        resolve();
      };

      const finish = () => {
        if (settled) return;
        settled = true;
        if (this._godAscensionVideoWatchdog) {
          clearTimeout(this._godAscensionVideoWatchdog);
          this._godAscensionVideoWatchdog = null;
        }
        if (this._godAscensionSafetyTimer) {
          clearTimeout(this._godAscensionSafetyTimer);
          this._godAscensionSafetyTimer = null;
        }
        overlay.classList.add('is-fading-out');
        this._godAscensionTimer = window.setTimeout(cleanup, 460);
      };

      const fallback = () => {
        if (settled) return;
        settled = true;
        if (this._godAscensionVideoWatchdog) {
          clearTimeout(this._godAscensionVideoWatchdog);
          this._godAscensionVideoWatchdog = null;
        }
        if (this._godAscensionSafetyTimer) {
          clearTimeout(this._godAscensionSafetyTimer);
          this._godAscensionSafetyTimer = null;
        }
        overlay.remove();
        this._godAscensionResolve = null;
        if (this._godAscensionPrevOverflow) {
          document.body.style.overflow = this._godAscensionPrevOverflow.body;
          document.documentElement.style.overflow = this._godAscensionPrevOverflow.html;
          this._godAscensionPrevOverflow = null;
        }
        this.playGodAscensionCss(options).then(resolve);
      };

      video.addEventListener('ended', finish, { once: true });
      video.addEventListener('error', fallback, { once: true });
      const playAttempt = video.play();
      if (playAttempt && typeof playAttempt.catch === 'function') {
        playAttempt.catch(fallback);
      }

      // A blocked or stalled video must never leave the user on a black screen.
      this._godAscensionVideoWatchdog = window.setTimeout(() => {
        if (!settled && video.readyState < 3) fallback();
      }, 2500);
      this._godAscensionSafetyTimer = window.setTimeout(() => {
        if (!settled) finish();
      }, 10000);
    });
  },

  /**
   * CSS fallback for the God ascension, used only when the video cannot play.
   * A full-black overlay charges the chosen avatar, flashes, and reveals the
   * guitar-god artwork while golden notes, rays, sparks and stars fill the
   * screen. The dashboard stays hidden underneath until the reveal finishes.
   * Duration ~6.6 s; reduced motion keeps the full cast of notes, sparks, rays
   * and particles but skips the full-screen flash bursts.
   * @param {{avatar?: string}} [options]
   * @returns {Promise<void>} Resolves when the overlay is removed.
   */
  playGodAscensionCss(options = {}) {
    return new Promise((resolve) => {
      const reduceMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
      const totalDuration = 6600;

      this._cleanupGodAscension();
      this._godAscensionResolve = resolve;

      // Hide the page scrollbar so the full-black animation truly owns the
      // screen, then restore the original overflow when the overlay is gone.
      this._godAscensionPrevOverflow = {
        body: document.body.style.overflow,
        html: document.documentElement.style.overflow
      };
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';

      let baseAvatar = options && options.avatar ? String(options.avatar) : '🎸';
      if (baseAvatar.length > 8 || /[<>]/.test(baseAvatar)) {
        baseAvatar = '🎸';
      }

      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const rand = (min, max) => min + Math.random() * (max - min);
      const noteGlyphs = ['♩', '♪', '♫', '♬', '𝄞', '𝄢', '♭', '♯'];
      const noteColors = ['#FDE047', '#FBBF24', '#F59E0B', '#FFF3B0', '#FCD34D'];

      // Notes, sparks and stars orbiting the god at multiple depths.
      const makeOrbiters = (count, minRadius, maxRadius) => {
        let markup = '';
        for (let i = 0; i < count; i++) {
          const kindRoll = Math.random();
          const kind = kindRoll < 0.5 ? 'note' : (kindRoll < 0.78 ? 'star' : 'dot');
          const angle = rand(0, 360).toFixed(1);
          const radius = rand(minRadius, maxRadius).toFixed(1);
          const duration = rand(6, 13).toFixed(2);
          const offset = rand(0, Number(duration)).toFixed(2);
          const reverse = Math.random() < 0.35 ? ' god-ascension__orbiter--ccw' : '';
          const common = `--a:${angle}deg;--r:${radius}vmin;--dur:${duration}s;--delay:-${offset}s;--c:${pick(noteColors)}`;
          if (kind === 'note') {
            markup += `<span class="god-ascension__orbiter god-ascension__orbiter--note${reverse}" style="${common};--fs:${rand(1.1, 2.4).toFixed(2)}rem">${pick(noteGlyphs)}</span>`;
          } else if (kind === 'star') {
            markup += `<span class="god-ascension__orbiter god-ascension__orbiter--star${reverse}" style="${common};--s:${rand(6, 12).toFixed(0)}px"></span>`;
          } else {
            markup += `<span class="god-ascension__orbiter god-ascension__orbiter--dot${reverse}" style="${common};--s:${rand(4, 9).toFixed(0)}px"></span>`;
          }
        }
        return markup;
      };
      const orbitBackMarkup = makeOrbiters(12, 20, 42);
      const orbitFrontMarkup = makeOrbiters(16, 26, 58);

      // Radiating light beams around the hero himself.
      let rayStreakMarkup = '';
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * 360 + rand(-6, 6);
        rayStreakMarkup += `<span class="god-ascension__ray-streak" style="--a:${angle.toFixed(1)}deg;--len:${rand(70, 110).toFixed(0)}vmin;--w:${rand(4, 8).toFixed(0)}px;--dur:${rand(2.2, 3.4).toFixed(2)}s;--delay:-${rand(0, 2.5).toFixed(2)}s"></span>`;
      }

      // Fine golden dust drifting upward through the whole scene.
      let motesMarkup = '';
      for (let i = 0; i < 28; i++) {
        motesMarkup += `<span class="god-ascension__mote" style="--x:${rand(2, 98).toFixed(1)}%;--s:${rand(2, 6).toFixed(0)}px;--drift:${rand(-70, 70).toFixed(0)}px;--delay:${rand(0.35, 4.2).toFixed(2)}s;--dur:${rand(2.2, 3.2).toFixed(2)}s;--c:${pick(noteColors)}"></span>`;
      }

      // Ambient notes drifting upward over the whole scene.
      let notesMarkup = '';
      for (let i = 0; i < 24; i++) {
        notesMarkup += `<span class="god-ascension__note" style="--x:${rand(3, 97).toFixed(1)}%;--delay:${rand(0.1, 3.6).toFixed(2)}s;--dur:${rand(2.4, 3.2).toFixed(2)}s;--size:${rand(1.05, 2.7).toFixed(2)}rem;--drift:${rand(-80, 80).toFixed(0)}px;--rot:${rand(-55, 55).toFixed(0)}deg;--c:${pick(noteColors)}">${pick(noteGlyphs)}</span>`;
      }

      // Notes bursting outward from the transformation flash.
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2 + rand(-0.22, 0.22);
        const distance = rand(150, 320);
        notesMarkup += `<span class="god-ascension__burst-note" style="--bx:${(Math.cos(angle) * distance).toFixed(0)}px;--by:${(Math.sin(angle) * distance - rand(30, 90)).toFixed(0)}px;--br:${rand(-140, 140).toFixed(0)}deg;--size:${rand(1.25, 2.5).toFixed(2)}rem;--delay:${rand(0.75, 1).toFixed(2)}s;--c:${pick(noteColors)}">${pick(noteGlyphs)}</span>`;
      }

      // Second note wave once the god has fully materialised.
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 + rand(-0.25, 0.25);
        const distance = rand(200, 380);
        notesMarkup += `<span class="god-ascension__burst-note god-ascension__burst-note--late" style="--bx:${(Math.cos(angle) * distance).toFixed(0)}px;--by:${(Math.sin(angle) * distance - rand(40, 110)).toFixed(0)}px;--br:${rand(-160, 160).toFixed(0)}deg;--size:${rand(1.3, 2.6).toFixed(2)}rem;--delay:${rand(1.95, 2.25).toFixed(2)}s;--c:${pick(noteColors)}">${pick(noteGlyphs)}</span>`;
      }

      // Third wave keeps the scene alive during the extended hold.
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 + rand(-0.25, 0.25);
        const distance = rand(210, 400);
        notesMarkup += `<span class="god-ascension__burst-note god-ascension__burst-note--late" style="--bx:${(Math.cos(angle) * distance).toFixed(0)}px;--by:${(Math.sin(angle) * distance - rand(40, 120)).toFixed(0)}px;--br:${rand(-170, 170).toFixed(0)}deg;--size:${rand(1.2, 2.5).toFixed(2)}rem;--delay:${rand(4, 4.35).toFixed(2)}s;--c:${pick(noteColors)}">${pick(noteGlyphs)}</span>`;
      }

      // Golden sparks converging into the avatar while it charges.
      let sparksMarkup = '';
      for (let i = 0; i < 24; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = rand(100, 300);
        sparksMarkup += `<span class="god-ascension__spark" style="--dx:${(Math.cos(angle) * distance).toFixed(0)}px;--dy:${(Math.sin(angle) * distance).toFixed(0)}px;--delay:${rand(0, 0.12).toFixed(2)}s;--dur:${rand(0.5, 0.68).toFixed(2)}s;--s:${rand(3, 7).toFixed(0)}px;--c:${pick(noteColors)}"></span>`;
      }

      // Ambient four-point stars twinkling around the god.
      let starsMarkup = '';
      for (let i = 0; i < 30; i++) {
        starsMarkup += `<span class="god-ascension__star" style="--x:${rand(4, 96).toFixed(1)}%;--y:${rand(6, 94).toFixed(1)}%;--s:${rand(3, 7).toFixed(0)}px;--delay:${rand(0.7, 4.9).toFixed(2)}s;--dur:${rand(0.8, 1.5).toFixed(2)}s;--c:${pick(noteColors)}"></span>`;
      }

      const overlay = document.createElement('div');
      overlay.id = 'god-ascension';
      overlay.className = 'god-ascension' + (reduceMotion ? ' is-reduced' : '');
      overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = `
        <div class="god-ascension__ambient"></div>
        <div class="god-ascension__rays"></div>
        <div class="god-ascension__hero-rays"></div>
        <div class="god-ascension__halo"></div>
        <div class="god-ascension__beam"></div>
        <div class="god-ascension__hero-aura">
          <span class="god-ascension__aura-ring god-ascension__aura-ring--outer"></span>
          <span class="god-ascension__aura-ring god-ascension__aura-ring--inner"></span>
          ${rayStreakMarkup}
        </div>
        <div class="god-ascension__pulse">
          <span class="god-ascension__pulse-ring" style="--delay:1.8s"></span>
          <span class="god-ascension__pulse-ring" style="--delay:2.6s"></span>
          <span class="god-ascension__pulse-ring" style="--delay:3.8s"></span>
          <span class="god-ascension__pulse-ring" style="--delay:5s"></span>
        </div>
        <div class="god-ascension__orbit god-ascension__orbit--back">${orbitBackMarkup}</div>
        <div class="god-ascension__stage">
          <span class="god-ascension__ring"></span>
          <span class="god-ascension__ring"></span>
          <span class="god-ascension__ring"></span>
          <span class="god-ascension__avatar-base"></span>
          ${sparksMarkup}
        </div>
        <div class="god-ascension__hero">
          <img class="god-ascension__hero-img" src="assets/god_ascension.webp" alt="" draggable="false" decoding="sync" fetchpriority="high">
        </div>
        <div class="god-ascension__orbit god-ascension__orbit--front">${orbitFrontMarkup}</div>
        <div class="god-ascension__notes">${notesMarkup}</div>
        <div class="god-ascension__stars">${starsMarkup}</div>
        <div class="god-ascension__motes">${motesMarkup}</div>
        <div class="god-ascension__reflare"></div>
        <div class="god-ascension__reflare god-ascension__reflare--late"></div>
        <div class="god-ascension__flash"></div>
      `;
      overlay.querySelector('.god-ascension__avatar-base').textContent = baseAvatar;
      document.body.appendChild(overlay);

      this._godAscensionTimer = window.setTimeout(() => {
        this._godAscensionTimer = null;
        this._godAscensionResolve = null;
        overlay.remove();
        if (this._godAscensionPrevOverflow) {
          document.body.style.overflow = this._godAscensionPrevOverflow.body;
          document.documentElement.style.overflow = this._godAscensionPrevOverflow.html;
          this._godAscensionPrevOverflow = null;
        }
        resolve();
      }, totalDuration);
    });
  }
};
