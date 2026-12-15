/**
 * Melodrio - Main Application Module
 * Handles routing, navigation, dashboard rendering, story map, profile, and app initialization.
 */

window.App = {
  currentView: 'dashboard',

  // Stages & Ranks configuration
  STAGES: [
    { id: 1, name: 'Garáž', rank: 'Nováček', icon: '🏠', minXp: 0, maxXp: 500, lessons: [1, 8] },
    { id: 2, name: 'Otevřená scéna', rank: 'Začátečník', icon: '🎤', minXp: 500, maxXp: 1500, lessons: [9, 16] },
    { id: 3, name: 'Hospoda', rank: 'Muzikant', icon: '🍺', minXp: 1500, maxXp: 3000, lessons: [17, 24] },
    { id: 4, name: 'Klub', rank: 'Hráč', icon: '🎪', minXp: 3000, maxXp: 5000, lessons: [25, 32] },
    { id: 5, name: 'Koncertní sál', rank: 'Umělec', icon: '🎭', minXp: 5000, maxXp: 8000, lessons: [33, 40] },
    { id: 6, name: 'Stadion', rank: 'Mistr', icon: '🏟️', minXp: 8000, maxXp: 10000, lessons: [41, 48] },
    { id: 7, name: 'Olymp', rank: 'Bůh kytary', icon: '👑', minXp: 10000, maxXp: Infinity, lessons: [1, 15] }
  ],

  // Fallback lesson metadata for Stage 1 (1-8) and Stage 2 (9-16)
  LESSON_DATA: {
    1: { title: 'Seznámení s kytarou & držení', xp: 50, desc: 'Části kytary, poloha těla a držení trsátka' },
    2: { title: 'První struna & ladění', xp: 50, desc: 'Názvy strun a jak naladit kytaru' },
    3: { title: 'Jednoduchý akord E moll (Em)', xp: 60, desc: 'Tvůj vůbec první kytarový akord na dva prsty' },
    4: { title: 'Akord C dur & čistý tón', xp: 60, desc: 'Postavení prstů na hmatníku a čistý tón' },
    5: { title: 'Rytmus 4/4 a první úder', xp: 70, desc: 'Základní rytmický vzorec pro pravou ruku' },
    6: { title: 'Akord G dur & přechody', xp: 75, desc: 'Populární akord a nácvik plynulého střídání' },
    7: { title: 'Akord D dur & akordový kruh', xp: 80, desc: 'Doplnění základní čtveřice rockových akordů' },
    8: { title: 'První celá píseň (G-Em-C-D)', xp: 100, desc: 'Spoj všechny akordy do své první písně v garáži' },

    9: { title: 'Akord A moll (Am) & melancholie', xp: 60, desc: 'Nový mollový akord a melancholické vyhrávky' },
    10: { title: 'Rytmus s tlumením (Palm Mute)', xp: 70, desc: 'Tlumení hranou dlaně pro perkusivní doprovod' },
    11: { title: 'Akord E dur & basový krok', xp: 75, desc: 'Plný durový akord a střídavý bas' },
    12: { title: 'Vybrnkávání (Fingerpicking)', xp: 80, desc: 'Hra bez trsátka – technika prstů pravé ruky' },
    13: { title: 'Stupnice pentatonika v Em', xp: 90, desc: 'Základní stupnice pro improvizaci a sóla' },
    14: { title: 'První kytarové sólo', xp: 100, desc: 'Frázování, bend a vibrato na pódiu' },
    15: { title: 'Power akordy & rockový styl', xp: 100, desc: 'Úderné power akordy pro elektrickou i akustickou kytaru' },
    16: { title: 'Píseň na Otevřené scéně', xp: 150, desc: 'Velké vystoupení se všemi zvládnutými technikami' }
  },

  /**
   * Check if current user is logged in as God (master account).
   */
  isGod() {
    return Boolean(window.Auth && typeof window.Auth.isGod === 'function' && window.Auth.isGod());
  },

  /**
   * Helper to format streak count with Czech declension.
   * Striktně binární streak (0 dní nebo 1 den):
   * Výchozí je 0, po splnění cvičení je 1, výš už to nejde (stačí 0 a 1).
   */
  formatStreak(count) {
    let s = 0;
    if (typeof count === 'number' && !isNaN(count)) {
      s = count;
    } else if (typeof count === 'object' && count !== null) {
      if (typeof count.current === 'number') s = count.current;
      else s = parseInt(count.current, 10) || 0;
    } else if (typeof count === 'string') {
      if (count === '[object Object]' || count.includes('object')) {
        s = 0;
      } else {
        s = parseInt(count, 10) || 0;
      }
    }
    return (s >= 1) ? '1 den' : '0 dní';
  },

  /**
   * Self-healing: vyčistí případné staré nevalidní záznamy [object Object] z localStorage.
   */
  cleanCorruptedStorage() {
    try {
      const rawStreak = localStorage.getItem('melodrio_streak');
      if (rawStreak) {
        if (rawStreak === '[object Object]' || rawStreak.includes('object')) {
          localStorage.setItem('melodrio_streak', JSON.stringify({ current: 0, lastDate: null, best: 0 }));
        } else {
          try {
            const parsed = JSON.parse(rawStreak);
            if (!parsed || typeof parsed !== 'object' || typeof parsed.current !== 'number' || isNaN(parsed.current)) {
              localStorage.setItem('melodrio_streak', JSON.stringify({ current: 0, lastDate: null, best: 0 }));
            } else if (parsed.current > 1) {
              localStorage.setItem('melodrio_streak', JSON.stringify({ current: 1, lastDate: parsed.lastDate || null, best: 1 }));
            }
          } catch (e) {
            localStorage.setItem('melodrio_streak', JSON.stringify({ current: 0, lastDate: null, best: 0 }));
          }
        }
      }

      const rawProgress = localStorage.getItem('melodrio_progress');
      if (rawProgress) {
        try {
          const prog = JSON.parse(rawProgress);
          if (prog && (prog.streak === '[object Object]' || typeof prog.streak !== 'object' || prog.streak === null)) {
            prog.streak = { current: 0, lastDate: null, best: 0 };
            localStorage.setItem('melodrio_progress', JSON.stringify(prog));
          } else if (prog && prog.streak && typeof prog.streak.current === 'number' && prog.streak.current > 1) {
            prog.streak.current = 1;
            prog.streak.best = 1;
            localStorage.setItem('melodrio_progress', JSON.stringify(prog));
          }
        } catch (e) {}
      }
    } catch (err) {
      console.warn('Storage cleanup notice:', err);
    }
  },

  /**
   * Application entry point.
   */
  init() {
    // 0. Auto-healing storage cleanup
    this.cleanCorruptedStorage();

    // 1. Audio unlock on first user gesture
    const unlockAudio = () => {
      if (window.Sounds) {
        window.Sounds.init();
      }
      document.removeEventListener('pointerdown', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    };
    document.addEventListener('pointerdown', unlockAudio);
    document.addEventListener('keydown', unlockAudio);

    // 2. Setup sidebar navigation listeners
    this.setupSidebarEvents();

    // 3. Setup hashchange router
    window.addEventListener('hashchange', () => {
      if (window.Auth && window.Auth.isLoggedIn()) {
        this.navigate(window.location.hash || '#/dashboard');
      }
    });

    // 4. Check if user is logged in
    if (window.Auth && window.Auth.isLoggedIn()) {
      if (window.Progress && typeof window.Progress.updateStreak === 'function') {
        window.Progress.updateStreak();
      }
      this.showMainApp();
    } else {
      this.showLoginScreen();
    }
  },

  /**
   * Setup click handlers on sidebar navigation items.
   */
  setupSidebarEvents() {
    const sidebarItems = document.querySelectorAll('.sidebar-item[data-view]');
    sidebarItems.forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const isGod = this.isGod();
        if (!isGod && item.classList.contains('locked')) {
          if (window.UI) {
            window.UI.showToast('Tato sekce je zatím zamčená.', 'info');
          }
          if (window.Sounds) {
            window.Sounds.playError();
          }
          return;
        }

        const view = item.getAttribute('data-view');
        if (view) {
          window.location.hash = `#/${view}`;
        }
      });
    });

    // Sidebar user card click -> profile
    const sidebarUser = document.getElementById('sidebar-user');
    if (sidebarUser) {
      sidebarUser.style.cursor = 'pointer';
      sidebarUser.onclick = () => {
        this.closeMobileDrawer();
        window.location.hash = '#/profile';
      };
    }

    // Mobile drawer toggle & backdrop
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (mobileMenuBtn) {
      mobileMenuBtn.onclick = () => this.toggleMobileDrawer();
    }
    if (sidebarCloseBtn) {
      sidebarCloseBtn.onclick = () => this.closeMobileDrawer();
    }
    if (backdrop) {
      backdrop.onclick = () => this.closeMobileDrawer();
    }
    if (!this._drawerKeyBound) {
      this._drawerKeyBound = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this.closeMobileDrawer();
      });
    }
  },

  toggleMobileDrawer() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    if (sidebar.classList.contains('open')) {
      this.closeMobileDrawer();
    } else {
      sidebar.classList.add('open');
      const backdrop = document.getElementById('sidebar-backdrop');
      if (backdrop) backdrop.classList.add('open');
      const btn = document.getElementById('mobile-menu-btn');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    }
  },

  closeMobileDrawer() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.remove('open');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.classList.remove('open');
    const btn = document.getElementById('mobile-menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  },

  /**
   * Router and navigation coordinator.
   * @param {string} route - e.g. '#/dashboard', '#/lessons', '#/lesson/3', '#/profile'
   */
  navigate(route) {
    if (!route || route === '#' || route === '#/') {
      route = '#/dashboard';
    }

    const cleanRoute = route.replace(/^#\/?/, '');
    const parts = cleanRoute.split('/');
    const viewName = parts[0] || 'dashboard';
    const param = parts[1] || null;

    // Release the microphone as soon as the tuner is left.
    if (viewName !== 'tuner' && typeof Tuner !== 'undefined' && typeof Tuner.destroy === 'function') {
      Tuner.destroy();
    }

    if (window.Sounds) {
      window.Sounds.playClick();
    }

    // Determine target view ID
    let targetViewId = 'view-dashboard';
    if (viewName === 'lesson' && param) {
      targetViewId = 'view-lesson-detail';
    } else {
      targetViewId = `view-${viewName}`;
    }

    // Update active sidebar item
    this.updateActiveSidebar(viewName === 'lesson' ? 'lessons' : viewName);

    // Show view container
    this.showView(targetViewId);

    // Render corresponding view content
    switch (viewName) {
      case 'dashboard':
        this.renderDashboard();
        break;

      case 'lessons':
        this.renderLessonsView();
        break;

      case 'lesson':
      case 'lesson-detail':
        this.renderLessonDetailView(parseInt(param || '1', 10));
        break;

      case 'profile':
        this.renderProfile();
        break;

      case 'songs':
      case 'practice':
      case 'tuner':
      case 'metronome':
        this.renderPlaceholderView(targetViewId, viewName);
        break;

      default:
        this.renderDashboard();
        break;
    }
  },

  /**
   * Update active class on sidebar items.
   * @param {string} currentNav
   */
  updateActiveSidebar(currentNav) {
    this.closeMobileDrawer();
    const viewLabels = {
      dashboard: 'Přehled',
      lessons: 'Lekce',
      songs: 'Písničky',
      practice: 'Trénink',
      tuner: 'Ladička',
      metronome: 'Metronom',
      profile: 'Profil'
    };
    const mobileTitle = document.getElementById('mobile-view-title');
    if (mobileTitle) {
      mobileTitle.textContent = viewLabels[currentNav] || 'Melodrio';
    }
    const items = document.querySelectorAll('.sidebar-item');
    items.forEach(item => {
      const view = item.getAttribute('data-view');
      if (view === currentNav) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });
  },

  /**
   * Display the requested view element and hide all others.
   * @param {string} viewId - ID of view element e.g. 'view-dashboard'
   */
  showView(viewId) {
    if (viewId && !viewId.startsWith('view-')) {
      viewId = 'view-' + viewId;
    }
    const allViews = document.querySelectorAll('.view');
    allViews.forEach(v => {
      v.classList.remove('active');
      v.classList.add('hidden');
      v.style.display = 'none';
    });

    const target = document.getElementById(viewId);
    if (target) {
      target.classList.remove('hidden');
      target.classList.add('active');
      target.classList.add('animate-fadeIn');
      target.style.display = 'block';
    }

    this.currentView = viewId;

    // Scroll main content back to top smoothly
    const content = document.getElementById('content');
    if (content) {
      content.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  /**
   * Get unified user statistics from Progress module or localStorage.
   */
  getProgressData() {
    if (this.isGod()) {
      return {
        xp: 12500,
        streak: 1,
        completed: Array.from({ length: 48 }, (_, i) => i + 1)
      };
    }
    const p = window.Progress;
    let xp = 0;
    let streak = 0;
    let completed = [];

    if (p) {
      if (typeof p.getXP === 'function') xp = p.getXP();
      else if (p.data && typeof p.data.xp === 'number') xp = p.data.xp;
      else if (typeof p.xp === 'number') xp = p.xp;

      if (typeof p.getStreak === 'function') streak = p.getStreak();
      else if (p.data && p.data.streak && typeof p.data.streak.current === 'number') streak = p.data.streak.current;
      else if (typeof p.streak === 'number') streak = p.streak;

      if (typeof p.getCompletedLessons === 'function') completed = p.getCompletedLessons();
      else if (p.data && Array.isArray(p.data.completedLessons)) completed = p.data.completedLessons;
      else if (Array.isArray(p.completedLessons)) completed = p.completedLessons;
    }

    if (!xp && xp !== 0) {
      const stored = localStorage.getItem('melodrio_xp');
      if (stored) xp = parseInt(stored, 10) || 0;
    }
    if (typeof streak !== 'number' || isNaN(streak)) {
      try {
        const stored = localStorage.getItem('melodrio_streak');
        if (stored) {
          if (stored.startsWith('{')) {
            const parsed = JSON.parse(stored);
            streak = Number(parsed.current) || 0;
          } else if (stored !== '[object Object]') {
            streak = parseInt(stored, 10) || 0;
          } else {
            streak = 0;
          }
        }
      } catch (e) {
        streak = 0;
      }
    }
    if (typeof streak === 'object' && streak !== null) {
      streak = Number(streak.current) || 0;
    }
    streak = (streak >= 1) ? 1 : 0;

    if (!completed || completed.length === 0) {
      try {
        const stored = localStorage.getItem('melodrio_completed_lessons');
        if (stored) completed = JSON.parse(stored) || [];
      } catch (e) {
        completed = [];
      }
    }

    return { xp, streak, completed };
  },

  /**
   * Calculate rank, stage name, and progress percentage for a given XP.
   * @param {number} xp
   */
  getRankInfo(xp) {
    if (this.isGod()) {
      return {
        stageId: 7,
        stageName: 'Olymp',
        rankName: 'Bůh kytary',
        icon: '👑',
        currentXp: Math.max(10000, xp),
        minXp: 10000,
        nextXp: 10000,
        percent: 100,
        isMaxRank: true
      };
    }

    for (let i = this.STAGES.length - 1; i >= 0; i--) {
      const stage = this.STAGES[i];
      if (xp >= stage.minXp) {
        const nextStage = this.STAGES[i + 1] || null;
        const nextXp = nextStage ? nextStage.minXp : stage.maxXp;
        const span = nextStage ? (nextStage.minXp - stage.minXp) : 1000;
        const currentInStage = xp - stage.minXp;
        const percent = Math.min(100, Math.max(0, Math.round((currentInStage / span) * 100)));

        return {
          stageId: stage.id,
          stageName: stage.name,
          rankName: stage.rank,
          icon: stage.icon,
          currentXp: xp,
          minXp: stage.minXp,
          nextXp: nextXp,
          percent: percent,
          isMaxRank: !nextStage
        };
      }
    }

    return {
      stageId: 1,
      stageName: 'Garáž',
      rankName: 'Nováček',
      icon: '🏠',
      currentXp: xp,
      minXp: 0,
      nextXp: 500,
      percent: Math.min(100, Math.round((xp / 500) * 100)),
      isMaxRank: false
    };
  },

  /**
   * Retrieve lesson information by ID.
   * @param {number} id
   */
  getLessonInfo(id) {
    if (window.Lessons && typeof window.Lessons.getLesson === 'function') {
      const lesson = window.Lessons.getLesson(id);
      if (lesson) return lesson;
    }
    return this.LESSON_DATA[id] || {
      title: `Lekce ${id}`,
      xp: 50,
      desc: 'Kytarová výuková lekce'
    };
  },

  /**
   * Render Dashboard view: welcome header, stat cards, and story progression map.
   */
  getSafeAvatar(user, isGod) {
    if (isGod) return '&#x1F451;';
    if (!user || !user.avatar) return '&#x1F3B8;';
    const av = user.avatar;
    if (typeof av === 'string' && av.length <= 4) {
      const cp = av.codePointAt(0);
      if (cp >= 0x1F000 && cp <= 0x1FAFF) {
        return av;
      }
    }
    return '&#x1F3B8;';
  },

  renderDashboard() {
    const isGod = this.isGod();
    const user = (window.Auth && window.Auth.getUser()) || { name: 'Kytarista', avatar: '🎸' };
    const { xp, streak, completed } = this.getProgressData();
    const rankInfo = this.getRankInfo(xp);
    const completedCount = completed.length;

    // 1. Render #dashboard-header (Friendly Adventure Greeting)
    const headerContainer = document.getElementById('dashboard-header');
    if (headerContainer) {
      headerContainer.innerHTML = `
        <div class="dash-greeting-block">
          <h1 class="dash-greeting-title">Ahoj, ${user.name}!</h1>
          <p class="dash-greeting-sub">
            Aktuální štace: <strong style="color: var(--ink-primary);">${rankInfo.stageName}</strong> · Hodnost: <strong style="color: var(--semantic-gold);">${rankInfo.rankName}</strong>
          </p>
        </div>
        <div class="dash-header-actions">
          <button type="button" class="btn btn-secondary" onclick="App.replayStory()" title="Přehrát pixelový prolog">
            ${window.Icons ? window.Icons.svg('book', 15) : ''}
            <span>Prolog</span>
          </button>
          <button type="button" class="btn btn-primary" onclick="App.continueCurrentLesson()">
            <span>Pokračovat v lekci</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      `;
    }

    // 2. Render #dashboard-stats (Warm Studio Adventure Resource Strip)
    const statsContainer = document.getElementById('dashboard-stats');
    if (statsContainer) {
      statsContainer.innerHTML = `
        <div class="telemetry-cell">
          <span class="telemetry-label">Zkušenosti</span>
          <span class="telemetry-value is-gold">${xp} XP</span>
          <div class="telemetry-bar">
            <div class="telemetry-bar-fill" style="width: ${rankInfo.percent}%;"></div>
          </div>
          <span class="telemetry-sub">${rankInfo.currentXp} / ${rankInfo.nextXp} XP (${rankInfo.percent} %)</span>
        </div>
        <div class="telemetry-cell">
          <span class="telemetry-label">Hodnost</span>
          <span class="telemetry-value">${rankInfo.rankName}</span>
          <span class="telemetry-sub">${rankInfo.stageName}</span>
        </div>
        <div class="telemetry-cell">
          <span class="telemetry-label">Denní série</span>
          <span class="telemetry-value">${isGod ? '∞ dní' : this.formatStreak(streak)}</span>
          <span class="telemetry-sub">${streak >= 1 || isGod ? 'Dnes splněno' : 'Zahraj 1 cvičení dnes'}</span>
        </div>
        <div class="telemetry-cell">
          <span class="telemetry-label">Splněné lekce</span>
          <span class="telemetry-value">${completedCount} / 48</span>
          <span class="telemetry-sub">${Math.round((completedCount / 48) * 100)} % celé cesty</span>
        </div>
      `;
    }

    // 2b. Render #dashboard-god-panel (Archival brass admin console)
    const godPanelContainer = document.getElementById('dashboard-god-panel');
    if (godPanelContainer) {
      if (this.isGod()) {
        godPanelContainer.innerHTML = `
          <div class="god-panel">
            <div class="god-panel-head">
              <div>
                <h3 class="god-panel-title">Správcovská konzole</h3>
                <p style="font-size: 0.82rem; color: var(--ink-secondary); margin-top: 2px;">
                  Plný přístup ke všem 48 lekcím, ${this.SONGS_25.length} skladbám, 16 odznakům a testovacím stavům.
                </p>
              </div>
              <span class="god-panel-tag">SPRÁVCE · GOD MODE</span>
            </div>

            <div class="god-panel-controls" style="margin-bottom: 12px;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.godUnlockAllLessons()">Odemknout 48 lekcí</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.godCompleteAllLessons()">Dokončit 48 lekcí</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.godSetMaxXP()">Nastavit 12 500 XP</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.godUnlockBadges()">Odemknout 16 odznaků</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.godToggleStreak()">Přepnout sérii (0/1)</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.godResetProgress()">Resetovat postup</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.testGodAscension()">Přehrát God animaci</button>
            </div>

            <div class="god-panel-controls" style="padding-top: 10px; border-top: 1px solid rgba(138, 101, 24, 0.22);">
              <label for="god-lesson-jump-select" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--ink-secondary);">Skok na lekci:</label>
              <select id="god-lesson-jump-select" class="god-select">
                ${Array.from({ length: 48 }, (_, i) => i + 1).map(id => {
                  const lesson = window.Lessons && window.Lessons.getLesson(id);
                  const title = lesson ? lesson.title : `Lekce ${id}`;
                  return `<option value="${id}">${String(id).padStart(2, '0')} · ${title}</option>`;
                }).join('')}
              </select>
              <button type="button" class="btn btn-primary btn-sm" onclick="App.godJumpSelectedLesson()">Otevřít lekci →</button>
            </div>
          </div>
        `;
      } else {
        godPanelContainer.innerHTML = '';
      }
    }

    this.renderMissionHub();
    this.renderStoryMap();
    this.renderDashboardSidebar();
  },

  renderMissionHub() {
    const hub = document.getElementById('dashboard-mission-hub');
    if (!hub) return;

    const { completed } = this.getProgressData();
    const isGod = this.isGod();

    const m1Done = isGod || completed.length > 0;
    const m2Done = isGod || (window.Practice && typeof window.Practice.getStats === 'function' && window.Practice.getStats().totalSwitches >= 5);
    const m3Done = isGod || (this._lastSongResult && this._lastSongResult.score > 0);
    const doneCount = [m1Done, m2Done, m3Done].filter(Boolean).length;

    const chordsPool = [
      {
        name: 'C',
        fullName: 'C dur',
        type: 'Základní durový akord',
        difficulty: 'Snadný',
        tip: 'Drž prsty kolmo k pražcům, aby spodní otevřené struny zněly čistě.',
        frets: ['×', '3', '2', '0', '1', '0']
      },
      {
        name: 'G',
        fullName: 'G dur',
        type: 'Otevřený durový akord',
        difficulty: 'Snadný',
        tip: 'Plný zvuk všech šesti strun — základ pro stovky českých i světových písní.',
        frets: ['3', '2', '0', '0', '0', '3']
      },
      {
        name: 'D',
        fullName: 'D dur',
        type: 'Otevřený durový akord',
        difficulty: 'Snadný',
        tip: 'Hraj spodní čtyři struny od struny D; šestou a pátou strunu nech ztlumené.',
        frets: ['×', '×', '0', '2', '3', '2']
      },
      {
        name: 'Am',
        fullName: 'A moll',
        type: 'Základní mollový akord',
        difficulty: 'Snadný',
        tip: 'Hraj od páté struny A. Prsty těsně u pražce drží čistý tón bez drnčení.',
        frets: ['×', '0', '2', '2', '1', '0']
      },
      {
        name: 'Em',
        fullName: 'E moll',
        type: 'První otevřený akord',
        difficulty: 'Velmi snadný',
        tip: 'Dva prsty na druhém pražci. Všechny ostatní struny zní volně.',
        frets: ['0', '2', '2', '0', '0', '0']
      }
    ];

    const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24));
    const chord = chordsPool[dayOfYear % chordsPool.length];
    const stringNames = ['E', 'A', 'D', 'G', 'H', 'e'];

    hub.innerHTML = `
      <div class="mission-hub-grid">
        <div class="mission-card">
          <div class="panel-head">
            <h3>Dnešní cvičení</h3>
            <span class="panel-meta">${doneCount} / 3 splněno</span>
          </div>

          <div class="mission-list">
            <div class="mission-item ${m1Done ? 'is-done' : ''}" onclick="App.continueCurrentLesson()" style="cursor: pointer;">
              <div class="mission-item-left">
                <span class="mission-check">${m1Done ? '✓' : '1'}</span>
                <div>
                  <div class="mission-title">Dokončit nebo zopakovat lekci</div>
                  <div style="font-size: 0.78rem; color: var(--ink-muted);">Otevři aktuální kapitolu osnovy</div>
                </div>
              </div>
              <span class="mission-xp">+50 XP</span>
            </div>

            <div class="mission-item ${m2Done ? 'is-done' : ''}" onclick="window.location.hash='#/practice'" style="cursor: pointer;">
              <div class="mission-item-left">
                <span class="mission-check">${m2Done ? '✓' : '2'}</span>
                <div>
                  <div class="mission-title">5 přechodů mezi akordy</div>
                  <div style="font-size: 0.78rem; color: var(--ink-muted);">Rozcvička pravé a levé ruky v Tréninku</div>
                </div>
              </div>
              <span class="mission-xp">+25 XP</span>
            </div>

            <div class="mission-item ${m3Done ? 'is-done' : ''}" onclick="window.location.hash='#/songs'" style="cursor: pointer;">
              <div class="mission-item-left">
                <span class="mission-check">${m3Done ? '✓' : '3'}</span>
                <div>
                  <div class="mission-title">Zahrát skladbu na herní dráze</div>
                  <div style="font-size: 0.78rem; color: var(--ink-muted);">Vyber libovolnou odemčenou píseň</div>
                </div>
              </div>
              <span class="mission-xp">+35 XP</span>
            </div>
          </div>
        </div>

        <div class="chord-of-day-card">
          <div>
            <div class="panel-head">
              <h3>Akord dne</h3>
              <span class="panel-meta">${chord.difficulty}</span>
            </div>

            <div class="chord-day-layout">
              <div class="chord-mini-diagram" aria-label="Mini hmatník ${chord.fullName}">
                ${this._renderMiniChordSvg(chord.frets)}
              </div>
              <div style="min-width: 0;">
                <div class="chord-day-name">${chord.name}</div>
                <div style="font-size: 0.84rem; color: var(--ink-primary); font-weight: 600; margin-top: 3px;">${chord.fullName}</div>
                <div style="font-size: 0.76rem; color: var(--ink-muted);">${chord.type}</div>
                <p class="chord-day-tip">${chord.tip}</p>
              </div>
            </div>
          </div>

          <div class="chord-day-actions">
            <button type="button" class="btn btn-primary btn-sm" onclick="App.playChordOfTheDay('${chord.name}')">
              ${window.Icons ? window.Icons.svg('volume', 14) : ''}
              <span>Zahrát akord</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.arpeggiateChordOfTheDay('${chord.name}')">
              Vybrnkat
            </button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="App.practiceChord('${chord.name}')">
              Hmatník →
            </button>
          </div>
        </div>
      </div>
    `;
  },

  _renderMiniChordSvg(frets) {
    const w = 108, h = 116;
    const x0 = 14, y0 = 24, sw = 16, fh = 21;
    let svg = `<svg viewBox="0 0 ${w} ${h}" style="width: 100%; height: auto; display: block;" xmlns="http://www.w3.org/2000/svg">`;
    // Rosewood board
    svg += `<rect x="${x0}" y="${y0}" width="${sw * 5}" height="${fh * 4}" rx="2" fill="#4B2E1E" stroke="#241A14" stroke-width="1.4"/>`;
    // Bone nut
    svg += `<rect x="${x0 - 1}" y="${y0 - 2}" width="${sw * 5 + 2}" height="4.5" fill="#241A14"/>`;
    // Frets
    for (let f = 1; f <= 3; f++) {
      svg += `<line x1="${x0}" y1="${y0 + f * fh}" x2="${x0 + sw * 5}" y2="${y0 + f * fh}" stroke="#C9A25B" stroke-width="1.2"/>`;
    }
    // 6 strings & finger dots
    frets.forEach((val, idx) => {
      const sx = x0 + idx * sw;
      svg += `<line x1="${sx}" y1="${y0}" x2="${sx}" y2="${y0 + fh * 4}" stroke="#E5D3B3" stroke-width="${1.8 - idx * 0.16}"/>`;
      if (val === '×' || val === 'x') {
        svg += `<text x="${sx}" y="${y0 - 7}" fill="#C83C34" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">×</text>`;
      } else if (val === '0') {
        svg += `<circle cx="${sx}" cy="${y0 - 11}" r="4" fill="none" stroke="#2E8B57" stroke-width="1.8"/>`;
      } else {
        const fNum = parseInt(val, 10);
        if (fNum >= 1 && fNum <= 4) {
          const cy = y0 + (fNum - 0.5) * fh;
          svg += `<circle cx="${sx}" cy="${cy}" r="6.2" fill="#C94722" stroke="#F6ECD8" stroke-width="1.4"/>`;
        }
      }
    });
    svg += `</svg>`;
    return svg;
  },

  /**
   * Action: Play realistic chord sound using synthesizer
   * @param {string} chordName
   */
  playChordOfTheDay(chordName) {
    if (typeof AudioSynth !== 'undefined' && typeof AudioSynth.playChord === 'function') {
      AudioSynth.playChord(chordName, { duration: 1.5, velocity: 0.6 });
    } else if (window.Practice && typeof window.Practice.playChordSound === 'function') {
      window.Practice.playChordSound(chordName);
    }
  },

  /**
   * Action: Arpeggiate chord of the day using synthesizer (full chord arpeggio)
   * @param {string} chordName
   */
  arpeggiateChordOfTheDay(chordName) {
    if (typeof AudioSynth !== 'undefined' && typeof AudioSynth.arpeggiateChord === 'function') {
      AudioSynth.arpeggiateChord(chordName, { pattern: 'full' });
    }
  },

  /**
   * Action: Open targeted workout with chord of the day in Practice module
   * @param {string} chordName
   */
  practiceChord(chordName) {
    this.navigate('#/practice');
    setTimeout(() => {
      if (window.Practice) {
        if (typeof window.Practice.switchSubTab === 'function') {
          window.Practice.switchSubTab('transitions');
        }
        if (typeof window.Practice.setTransChordA === 'function') {
          window.Practice.setTransChordA(chordName);
        }
        if (window.UI) {
          window.UI.showToast(`&#x1F3AF; P&#x159;ipraven tr&eacute;nink p&#x159;echod&#x16F; s akordem ${chordName}`, 'info');
        }
      }
    }, 150);
  },
  guitarTips: [
    { title: "Čisté tóny na pražcích", text: "Pokládej prsty těsně za kovový pražec, nikoliv doprostřed pole. Zabráníš drnčení strun a zvuk bude zvonivý." },
    { title: "Správný úchop trsátka", text: "Drž trsátko mezi bříškem palce a boční stranou ukazováčku. Šetří to energii v ruce a zrychluje hru." },
    { title: "Pravidelnost vítězí", text: "15 minut soustředěného cvičení denně dá tvým prstům mnohem více než dvě vyčerpávající hodiny jednou za týden." },
    { title: "Uvolněné zápěstí", text: "Křeč v ruce je největší nepřítel rychlosti. Pravidelně uvolňuj zápěstí, spusť ruku podél těla a vyklepej prsty." },
    { title: "Hladké akordové přechody", text: "Při střídání akordů hledej společné prsty (tzv. pivot fingers), které se nemusí zvedat ze struny." },
    { title: "Poloha palce na krku", text: "Palec levé ruky drž na zadní straně krku zhruba uprostřed. Dává to prstům volnost a správnou klenbu nad hmatníkem." }
  ],
  currentTipIndex: 0,

  nextGuitarTip() {
    this.currentTipIndex = (this.currentTipIndex + 1) % this.guitarTips.length;
    this.renderDashboardSidebar();
  },

  /**
   * Render the companion right sidebar column on the dashboard (Compact & Sticky).
   */
  renderDashboardSidebar() {
    const sidebar = document.getElementById('dashboard-sidebar');
    if (!sidebar) return;

    const { xp, streak, completed } = this.getProgressData();
    const isGod = this.isGod();
    const streakCount = (streak >= 1) ? 1 : 0;
    const isStreakActive = isGod ? true : (streakCount >= 1);

    // Dynamic calculation of the closest locked badge to unlock
    let nextBadge = null;
    let badgeProgress = { current: 0, target: 1, percent: 0, hint: '' };
    if (window.Progress && typeof window.Progress.getBadges === 'function') {
      const allBadges = window.Progress.getBadges();
      const lockedBadges = isGod ? [] : allBadges.filter(b => !b.earned);
      if (lockedBadges.length > 0) {
        for (const b of lockedBadges) {
          let cur = 0, tgt = 1, h = '';
          if (b.id === 'first_lesson') {
            cur = completed.length; tgt = 1; h = `Dokonči 1. lekci v kurzu`;
          } else if (b.id === 'five_lessons') {
            cur = completed.length; tgt = 5; h = `Zbývá: ${Math.max(0, 5 - completed.length)} lekcí`;
          } else if (b.id === 'ten_lessons') {
            cur = completed.length; tgt = 10; h = `Zbývá: ${Math.max(0, 10 - completed.length)} lekcí`;
          } else if (b.id === 'all_stage1') {
            const c = completed.filter(id => id >= 1 && id <= 8).length;
            cur = c; tgt = 8; h = `Zbývá: ${8 - c} lekcí v Garáži`;
          } else if (b.id === 'all_stage2') {
            const c = completed.filter(id => id >= 9 && id <= 16).length;
            cur = c; tgt = 8; h = `Zbývá: ${8 - c} lekcí na Scéně`;
          } else if (b.id === 'xp_500') {
            cur = xp; tgt = 500; h = `Chybí: ${Math.max(0, 500 - xp)} XP`;
          } else if (b.id === 'xp_1000') {
            cur = xp; tgt = 1000; h = `Chybí: ${Math.max(0, 1000 - xp)} XP`;
          } else if (b.id === 'xp_5000') {
            cur = xp; tgt = 5000; h = `Chybí: ${Math.max(0, 5000 - xp)} XP`;
          } else if (b.id === 'streak_3') {
            cur = streakCount; tgt = 3; h = `Zbývá: ${Math.max(0, 3 - streakCount)} dny série`;
          } else if (b.id === 'streak_7') {
            cur = streakCount; tgt = 7; h = `Zbývá: ${Math.max(0, 7 - streakCount)} dní série`;
          } else if (b.id === 'perfect_quiz') {
            const p = (window.Progress.data && window.Progress.data.perfectQuizzes) || 0;
            cur = p; tgt = 1; h = `Kvíz bez chyby (100 %)`;
          } else {
            cur = 0; tgt = 1; h = b.description;
          }

          const pct = Math.min(100, Math.round((cur / tgt) * 100));
          if (!nextBadge || pct > badgeProgress.percent) {
            nextBadge = b;
            badgeProgress = { current: cur, target: tgt, percent: pct, hint: h };
          }
        }
      }
    }

    const tip = this.guitarTips[this.currentTipIndex % this.guitarTips.length];

    sidebar.innerHTML = `
      <div class="dashboard-companion-card">
        <div class="companion-head">
          <span class="companion-title">Odznak na dosah</span>
          <a href="#/profile" class="btn-link" style="font-size: 0.78rem;">Všechny →</a>
        </div>
        ${nextBadge ? `
          <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
            <strong style="font-size: 0.9rem; color: var(--ink-primary);">${nextBadge.name}</strong>
            <span class="mono" style="font-size: 0.75rem; color: var(--accent);">${badgeProgress.percent} %</span>
          </div>
          <div class="xp-bar mini" style="margin-bottom: 8px;">
            <div class="xp-bar-fill" style="width: ${badgeProgress.percent}%;"></div>
          </div>
          <p class="companion-copy" style="font-size: 0.8rem;">${badgeProgress.hint}</p>
        ` : `
          <p class="companion-copy">Všechny odznaky v osnově jsou odemčeny.</p>
        `}
      </div>

      <div class="dashboard-companion-card">
        <div class="companion-head">
          <span class="companion-title">Poznámka k technice</span>
          <button type="button" class="btn btn-ghost btn-sm" onclick="App.nextGuitarTip()" style="padding: 3px 8px;">Další</button>
        </div>
        <div style="font-weight: 600; font-size: 0.88rem; color: var(--ink-primary); margin-bottom: 4px;">${tip.title}</div>
        <p class="companion-copy" style="font-size: 0.83rem;">${tip.text}</p>
      </div>

      <div class="dashboard-companion-card">
        <div class="companion-head">
          <span class="companion-title">Nástroje</span>
          <span class="companion-meta">Praxe</span>
        </div>
        <div class="companion-mini-tools-grid">
          <a href="#/songs" class="companion-tool-btn">
            ${window.Icons ? window.Icons.svg('songs', 15) : ''}
            <span>Písničky</span>
          </a>
          <a href="#/practice" class="companion-tool-btn">
            ${window.Icons ? window.Icons.svg('practice', 15) : ''}
            <span>Akordy</span>
          </a>
          <a href="#/tuner" class="companion-tool-btn">
            ${window.Icons ? window.Icons.svg('tuner', 15) : ''}
            <span>Ladička</span>
          </a>
          <a href="#/metronome" class="companion-tool-btn">
            ${window.Icons ? window.Icons.svg('metronome', 15) : ''}
            <span>Metronom</span>
          </a>
        </div>
      </div>

      ${isGod ? `
      <div class="dashboard-companion-card">
        <div class="companion-head">
          <span class="companion-title">Rychlý správce</span>
          <span class="companion-meta" style="color: var(--semantic-gold);">GOD</span>
        </div>
        <div style="display: flex; gap: 8px;">
          <button type="button" class="btn btn-secondary btn-sm" style="flex: 1;" onclick="App.godSetMaxXP()">Max XP</button>
          <button type="button" class="btn btn-secondary btn-sm" style="flex: 1;" onclick="App.godToggleStreak()">Série</button>
        </div>
      </div>
      ` : ''}
    `;
  },
  continueCurrentLesson() {
    const { completed } = this.getProgressData();
    let currentId = 1;
    for (let i = 1; i <= 48; i++) {
      if (!completed.includes(i)) {
        currentId = i;
        break;
      }
    }
    window.location.hash = `#/lesson/${currentId}`;
  },


  /**
   * Render the Serpentine Winding Musician's Story Progression Map
   * Features organic S-curving road with evolving surface terrain from pebbles to Olympus
   */
  _selectedAdventureStage: null,

  selectAdventureStage(stageId) {
    this._selectedAdventureStage = Number(stageId);
    if (window.Sounds && typeof window.Sounds.playClick === 'function') {
      window.Sounds.playClick();
    }
    this.renderStoryMap();
  },

  renderStoryMap() {
    const storyMap = document.getElementById('story-map');
    if (!storyMap) return;

    const { xp, completed } = this.getProgressData();
    const isGod = this.isGod();

    let currentLessonId = 1;
    for (let i = 1; i <= 48; i++) {
      if (!completed.includes(i)) {
        currentLessonId = i;
        break;
      }
    }

    const activeStageFromLesson = Math.min(6, Math.ceil(currentLessonId / 8));
    if (this._selectedAdventureStage === null) {
      this._selectedAdventureStage = activeStageFromLesson;
    }
    const selectedStageId = this._selectedAdventureStage;

    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
    const stagePlaces = {
      1: 'Garážová zkušebna · držení nástroje, ladění a první akordy',
      2: 'Otevřená scéna · rytmus, táborové písně a akordová progrese',
      3: 'Hospodský jam · přechody, vybrnkávání, 3/4 valčík a kapodastr',
      4: 'Noční klub · sedmičkové akordy, blues a pentatonika',
      5: 'Koncertní sál · barré akordy, Travis picking a kvintový kruh',
      6: 'Stadion · sólové techniky, bendingy, slide a pódiové finále',
      7: 'Kytarový Olymp · síň slávy po zvládnutí všech 48 lekcí'
    };

    const stageMeta = [1, 2, 3, 4, 5, 6].map(id => {
      const stage = this.STAGES.find(s => s.id === id);
      const prevLast = id > 1 ? this.STAGES.find(s => s.id === id - 1).lessons[1] : 0;
      const unlocked = isGod || id === 1 || xp >= stage.minXp || completed.includes(prevLast);
      const total = stage.lessons[1] - stage.lessons[0] + 1;
      const done = isGod
        ? total
        : Array.from({ length: total }, (_, i) => stage.lessons[0] + i).filter(lid => completed.includes(lid)).length;
      return { id, stage, unlocked, done, total, completed: done >= total };
    });

    const isOlympUnlocked = isGod || completed.length >= 48;

    const pinStyle = (id) => {
      if (id === 7) {
        return {
          fill: isOlympUnlocked ? '#E5A932' : '#544436',
          ring: selectedStageId === 7 ? '#C94722' : '#241A14',
          label: isOlympUnlocked ? '★' : '7'
        };
      }
      const m = stageMeta[id - 1];
      if (m.completed) return { fill: '#2E8B57', ring: selectedStageId === id ? '#C94722' : '#184A2E', label: '✓' };
      if (m.unlocked) return { fill: '#C94722', ring: selectedStageId === id ? '#E5A932' : '#6E220D', label: String(id) };
      return { fill: '#544436', ring: selectedStageId === id ? '#E5A932' : '#241A14', label: String(id) };
    };

    const p1 = pinStyle(1), p2 = pinStyle(2), p3 = pinStyle(3), p4 = pinStyle(4), p5 = pinStyle(5), p6 = pinStyle(6), p7 = pinStyle(7);

    // Illustrated 7-Stage Adventure World Map SVG (warm sunlit parchment & meadow storybook style)
    const mapSvg = `
      <svg viewBox="0 0 880 330" class="adventure-world-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ilustrovaná kytarová mapa etap od Garáže po Olymp">
        <!-- Sky & distant mountain backdrop -->
        <rect x="0" y="0" width="880" height="330" fill="#D5E4DF"/>
        <!-- Sun -->
        <circle cx="805" cy="48" r="24" fill="#F4C762"/>
        <!-- Distant mountains -->
        <polygon points="500,150 615,62 720,150" fill="#A6BFA9"/>
        <polygon points="650,150 785,36 880,140 880,150" fill="#8FA995"/>
        <polygon points="758,59 785,36 812,62 795,58 785,66 772,57" fill="#FAF4E6"/>
        <!-- Rolling meadow hills -->
        <path d="M0,145 Q170,105 340,148 T690,136 T880,122 L880,330 L0,330 Z" fill="#B8C98F"/>
        <path d="M0,210 Q230,170 460,218 T880,192 L880,330 L0,330 Z" fill="#A2B877"/>
        <!-- Winding blue creek & wooden plank bridge -->
        <path d="M168,142 C188,185 135,230 164,282 C178,305 198,318 212,330" fill="none" stroke="#75ACC0" stroke-width="20" stroke-linecap="round"/>
        <path d="M168,142 C188,185 135,230 164,282 C178,305 198,318 212,330" fill="none" stroke="#99C7D6" stroke-width="6" stroke-linecap="round" stroke-dasharray="10 14"/>
        <!-- Pine trees (clusters) -->
        <g fill="#4D784F" stroke="#2D4A30" stroke-width="1.2">
          <polygon points="28,170 40,140 52,170"/><polygon points="50,180 61,152 72,180"/>
          <polygon points="274,170 286,142 298,170"/><polygon points="294,180 305,155 316,180"/>
          <polygon points="402,162 414,132 426,162"/><polygon points="528,166 540,138 552,166"/>
          <polygon points="656,196 668,168 680,196"/><polygon points="755,212 768,182 781,212"/>
        </g>

        <!-- Winding Adventure Trail connecting all 7 stages -->
        <path d="M88,236 C140,224 156,164 214,158 C275,152 284,242 344,244 C408,246 410,148 468,146 C530,144 532,232 592,230 C650,228 656,162 712,158 C762,154 785,112 812,86" fill="none" stroke="#80694B" stroke-width="18" stroke-linecap="round"/>
        <path d="M88,236 C140,224 156,164 214,158 C275,152 284,242 344,244 C408,246 410,148 468,146 C530,144 532,232 592,230 C650,228 656,162 712,158 C762,154 785,112 812,86" fill="none" stroke="#EEDEB9" stroke-width="12" stroke-linecap="round"/>
        <path d="M88,236 C140,224 156,164 214,158 C275,152 284,242 344,244 C408,246 410,148 468,146 C530,144 532,232 592,230 C650,228 656,162 712,158 C762,154 785,112 812,86" fill="none" stroke="#C7AE7E" stroke-width="2" stroke-dasharray="6 8" stroke-linecap="round"/>

        <!-- Bridge over creek -->
        <rect x="148" y="182" width="28" height="14" rx="2" fill="#9E6E42" stroke="#3B2514" stroke-width="1.6" transform="rotate(-30 162 189)"/>

        <!-- STAGE 1: GARÁŽ -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(1)" role="button" tabindex="0">
          <rect x="56" y="206" width="54" height="36" rx="2" fill="#C99862" stroke="#241A14" stroke-width="2"/>
          <polygon points="50,208 83,186 116,208" fill="#B5492B" stroke="#241A14" stroke-width="2"/>
          <rect x="68" y="218" width="28" height="24" fill="#3B2D24" stroke="#241A14" stroke-width="1.5"/>
          <circle class="node-ring" cx="108" cy="196" r="13" fill="${p1.fill}" stroke="${p1.ring}" stroke-width="${selectedStageId === 1 ? 3.5 : 2}"/>
          <text x="108" y="200" fill="#FFFBF4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p1.label}</text>
          <rect x="46" y="250" width="76" height="22" rx="4" fill="${selectedStageId === 1 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="84" y="265" fill="${selectedStageId === 1 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">1. Garáž</text>
        </g>

        <!-- STAGE 2: OTEVŘENÁ SCÉNA -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(2)" role="button" tabindex="0">
          <rect x="186" y="138" width="56" height="22" fill="#7D5836" stroke="#241A14" stroke-width="2"/>
          <line x1="192" y1="138" x2="192" y2="112" stroke="#241A14" stroke-width="2.5"/>
          <line x1="236" y1="138" x2="236" y2="112" stroke="#241A14" stroke-width="2.5"/>
          <polygon points="182,114 214,98 246,114" fill="#C94722" stroke="#241A14" stroke-width="2"/>
          <rect x="198" y="124" width="32" height="14" fill="#2A211B"/>
          <circle class="node-ring" cx="242" cy="106" r="13" fill="${p2.fill}" stroke="${p2.ring}" stroke-width="${selectedStageId === 2 ? 3.5 : 2}"/>
          <text x="242" y="110" fill="#FFFBF4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p2.label}</text>
          <rect x="158" y="168" width="114" height="22" rx="4" fill="${selectedStageId === 2 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="215" y="183" fill="${selectedStageId === 2 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">2. Otevřená scéna</text>
        </g>

        <!-- STAGE 3: HOSPODA -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(3)" role="button" tabindex="0">
          <rect x="314" y="208" width="58" height="38" fill="#EFE2C6" stroke="#241A14" stroke-width="2"/>
          <polygon points="308,210 343,184 378,210" fill="#7D4C2D" stroke="#241A14" stroke-width="2"/>
          <rect x="324" y="220" width="12" height="14" fill="#F4C762" stroke="#241A14" stroke-width="1.4"/>
          <rect x="346" y="220" width="16" height="26" fill="#6D4428" stroke="#241A14" stroke-width="1.5"/>
          <circle class="node-ring" cx="372" cy="196" r="13" fill="${p3.fill}" stroke="${p3.ring}" stroke-width="${selectedStageId === 3 ? 3.5 : 2}"/>
          <text x="372" y="200" fill="#FFFBF4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p3.label}</text>
          <rect x="302" y="254" width="84" height="22" rx="4" fill="${selectedStageId === 3 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="344" y="269" fill="${selectedStageId === 3 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">3. Hospoda</text>
        </g>

        <!-- STAGE 4: KLUB -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(4)" role="button" tabindex="0">
          <rect x="440" y="110" width="56" height="42" fill="#8C3E2B" stroke="#241A14" stroke-width="2"/>
          <rect x="446" y="102" width="44" height="10" fill="#241A14"/>
          <rect x="454" y="128" width="28" height="24" fill="#E5A932" stroke="#241A14" stroke-width="1.5"/>
          <circle class="node-ring" cx="494" cy="110" r="13" fill="${p4.fill}" stroke="${p4.ring}" stroke-width="${selectedStageId === 4 ? 3.5 : 2}"/>
          <text x="494" y="114" fill="#FFFBF4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p4.label}</text>
          <rect x="434" y="160" width="68" height="22" rx="4" fill="${selectedStageId === 4 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="468" y="175" fill="${selectedStageId === 4 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">4. Klub</text>
        </g>

        <!-- STAGE 5: KONCERTNÍ SÁL -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(5)" role="button" tabindex="0">
          <rect x="560" y="198" width="64" height="38" fill="#E5D5B5" stroke="#241A14" stroke-width="2"/>
          <path d="M566,198 Q592,174 618,198 Z" fill="#3B6E5C" stroke="#241A14" stroke-width="2"/>
          <rect x="572" y="212" width="10" height="24" fill="#4B2E1E"/>
          <rect x="587" y="212" width="10" height="24" fill="#4B2E1E"/>
          <rect x="602" y="212" width="10" height="24" fill="#4B2E1E"/>
          <circle class="node-ring" cx="622" cy="192" r="13" fill="${p5.fill}" stroke="${p5.ring}" stroke-width="${selectedStageId === 5 ? 3.5 : 2}"/>
          <text x="622" y="196" fill="#FFFBF4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p5.label}</text>
          <rect x="536" y="244" width="112" height="22" rx="4" fill="${selectedStageId === 5 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="592" y="259" fill="${selectedStageId === 5 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">5. Koncertní sál</text>
        </g>

        <!-- STAGE 6: STADION -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(6)" role="button" tabindex="0">
          <ellipse cx="712" cy="148" rx="34" ry="18" fill="#D4C29E" stroke="#241A14" stroke-width="2"/>
          <ellipse cx="712" cy="146" rx="22" ry="10" fill="#5D8C56" stroke="#241A14" stroke-width="1.5"/>
          <line x1="686" y1="138" x2="682" y2="114" stroke="#241A14" stroke-width="2.5"/>
          <line x1="738" y1="138" x2="742" y2="114" stroke="#241A14" stroke-width="2.5"/>
          <rect x="676" y="109" width="12" height="6" fill="#F4C762" stroke="#241A14" stroke-width="1.2"/>
          <rect x="736" y="109" width="12" height="6" fill="#F4C762" stroke="#241A14" stroke-width="1.2"/>
          <circle class="node-ring" cx="744" cy="134" r="13" fill="${p6.fill}" stroke="${p6.ring}" stroke-width="${selectedStageId === 6 ? 3.5 : 2}"/>
          <text x="744" y="138" fill="#FFFBF4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p6.label}</text>
          <rect x="672" y="174" width="80" height="22" rx="4" fill="${selectedStageId === 6 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="712" y="189" fill="${selectedStageId === 6 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">6. Stadion</text>
        </g>

        <!-- STAGE 7: OLYMP -->
        <g class="map-stage-node" onclick="App.selectAdventureStage(7)" role="button" tabindex="0">
          <!-- Cloud base -->
          <ellipse cx="812" cy="88" rx="40" ry="12" fill="#FAF4E6" stroke="#B8AE9A" stroke-width="1.4"/>
          <rect x="788" y="60" width="48" height="24" fill="#F6ECD8" stroke="#241A14" stroke-width="1.8"/>
          <polygon points="782,61 812,42 842,61" fill="#E5A932" stroke="#241A14" stroke-width="1.8"/>
          <line x1="798" y1="62" x2="798" y2="83" stroke="#241A14" stroke-width="2"/>
          <line x1="812" y1="62" x2="812" y2="83" stroke="#241A14" stroke-width="2"/>
          <line x1="826" y1="62" x2="826" y2="83" stroke="#241A14" stroke-width="2"/>
          <circle class="node-ring" cx="844" cy="52" r="12" fill="${p7.fill}" stroke="${p7.ring}" stroke-width="${selectedStageId === 7 ? 3.5 : 2}"/>
          <text x="844" y="56" fill="#241A14" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" text-anchor="middle">${p7.label}</text>
          <rect x="774" y="96" width="76" height="22" rx="4" fill="${selectedStageId === 7 ? '#C94722' : '#FAF2E1'}" stroke="#241A14" stroke-width="1.6"/>
          <text x="812" y="111" fill="${selectedStageId === 7 ? '#FFFBF4' : '#241A14'}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" text-anchor="middle">7. Olymp</text>
        </g>
      </svg>
    `;

    let selectedPanelHtml = '';
    if (selectedStageId === 7) {
      selectedPanelHtml = `
        <div class="adventure-stage-panel">
          <div class="olymp-monument-card ${isOlympUnlocked ? '' : 'is-locked'}" style="box-shadow: none;">
            <div>
              <div class="mono" style="font-size: 0.72rem; color: var(--semantic-gold); margin-bottom: 4px;">ETAPA VII · SÍŇ SLÁVY</div>
              <h3 class="olymp-title">Kytarový Olymp</h3>
              <p style="font-size: 0.88rem; color: var(--ink-secondary); margin-top: 4px;">
                Závěrečný vrchol celé kytarové výpravy. Odemkne se po dokončení všech 48 lekcí.
              </p>
            </div>
            <span class="tag-stamp ${isOlympUnlocked ? 'is-gold' : ''}">
              ${isOlympUnlocked ? 'Odemčeno · Kytarový mistr' : `${completed.length} / 48 lekcí`}
            </span>
          </div>
        </div>
      `;
    } else {
      const m = stageMeta[selectedStageId - 1] || stageMeta[0];
      const stage = m.stage;
      let pinsHtml = '';
      for (let lessonId = stage.lessons[0]; lessonId <= stage.lessons[1]; lessonId++) {
        const isCompleted = isGod || completed.includes(lessonId);
        const isCurrent = !isGod && (lessonId === currentLessonId);
        const isLocked = !isGod && !isCompleted && !isCurrent;
        const info = this.getLessonInfo(lessonId);

        let pinClass = 'journey-milestone-pin';
        let statusLabel = 'Zamčeno';
        if (isCompleted) {
          pinClass += isGod ? ' completed god-aura' : ' completed';
          statusLabel = isGod ? 'Správce' : 'Hotovo';
        } else if (isCurrent) {
          pinClass += ' current';
          statusLabel = 'Na řadě';
        } else {
          pinClass += ' locked';
        }

        let songReward = '';
        if (window.App && Array.isArray(window.App.SONGS_25)) {
          const s = window.App.SONGS_25.find(song => song.unlockLesson === lessonId || (info.unlockedSongId && song.id === info.unlockedSongId));
          if (s) {
            songReward = `<span class="pin-reward">Píseň: ${s.title}</span>`;
          }
        }

        pinsHtml += `
          <button
            type="button"
            class="${pinClass}"
            data-lesson-id="${lessonId}"
            onclick="App.onNodeClick(${lessonId}, ${isLocked})"
            title="${info.title}"
          >
            <div class="pin-top-row">
              <span class="pin-num">${String(lessonId).padStart(2, '0')}</span>
              <span class="pin-status">${statusLabel}</span>
            </div>
            <div class="pin-title">${info.title}</div>
            ${songReward}
          </button>
        `;
      }

      selectedPanelHtml = `
        <div class="adventure-stage-panel">
          <div class="adventure-stage-panel-head">
            <div>
              <div style="display: flex; align-items: baseline; gap: 10px;">
                <span class="stage-roman">${romans[stage.id - 1]}.</span>
                <span class="stage-title-text">${stage.name}</span>
              </div>
              <div class="stage-desc-text">${stagePlaces[stage.id]} · Lekce ${stage.lessons[0]}–${stage.lessons[1]}</div>
            </div>
            <span class="stage-progress-pill">${m.unlocked ? `${m.done} / ${m.total} splněno` : 'Zamčeno'}</span>
          </div>
          <div class="itinerary-track">
            ${pinsHtml}
          </div>
        </div>
      `;
    }

    storyMap.innerHTML = `
      <div class="story-map-head">
        <h2>Kytarová mapa etap</h2>
        <span class="story-map-sub">Klikni na libovolnou zastávku na mapě a otevři její lekce</span>
      </div>

      <div class="adventure-map-board">
        <div class="adventure-map-canvas-wrap">
          ${mapSvg}
        </div>
        <div class="adventure-stage-tabs" role="tablist" aria-label="Výběr etapy na mapě">
          ${stageMeta.map(m => `
            <button
              type="button"
              class="adventure-stage-tab ${selectedStageId === m.id ? 'active' : ''} ${m.completed ? 'is-done' : ''}"
              onclick="App.selectAdventureStage(${m.id})"
            >
              <span>${m.id}. ${m.stage.name}</span>
              <span class="mono" style="opacity: 0.85;">${m.done}/${m.total}</span>
            </button>
          `).join('')}
          <button
            type="button"
            class="adventure-stage-tab ${selectedStageId === 7 ? 'active' : ''}"
            onclick="App.selectAdventureStage(7)"
          >
            <span>7. Olymp</span>
          </button>
        </div>
        ${selectedPanelHtml}
      </div>
    `;
  },

  onNodeClick(lessonId, isLocked) {
    if (isLocked && !this.isGod()) {
      if (window.UI) {
        window.UI.showToast('Tato lekce je zatím zamčená. Dokonči nejprve předchozí lekce!', 'info');
      }
      if (window.Sounds) {
        window.Sounds.playError();
      }
      return;
    }

    window.location.hash = `#/lesson/${lessonId}`;
  },

  /**
   * Update sidebar user profile card and streak badge.
   */
  renderSidebar() {
    const isGod = this.isGod();
    const user = (window.Auth && window.Auth.getUser()) || { name: 'Kytarista', avatar: '🎸' };
    const { xp, streak } = this.getProgressData();
    const rankInfo = this.getRankInfo(xp);

    const displayName = isGod ? 'God (Administrátor)' : user.name;
    let displayAvatar = this.getSafeAvatar(user, isGod);
    if (typeof displayAvatar === 'string' && (displayAvatar.includes('đ') || displayAvatar.includes('?') || displayAvatar.length > 4)) {
      displayAvatar = '&#x1F3B8;';
    }

    // Update #sidebar-user
    const sidebarUser = document.getElementById('sidebar-user');
    if (sidebarUser) {
      sidebarUser.innerHTML = `
        <div class="sidebar-user-row">
          <div class="user-avatar-wrap ${isGod ? 'is-god' : ''}">
            <span class="user-avatar" id="sidebar-user-avatar">${displayAvatar}</span>
          </div>
          <div class="user-info">
            <div class="user-name" id="sidebar-user-name">${displayName}</div>
            <div class="user-rank-wrap">
              <span class="rank-badge ${isGod ? 'is-god' : ''}" id="sidebar-user-rank">${rankInfo.rankName}</span>
            </div>
          </div>
        </div>
        <div class="sidebar-xp-container">
          <div class="sidebar-xp-labels">
            <span class="xp-title">Zkušenosti</span>
            <span class="xp-val" id="sidebar-user-xp">${xp} XP</span>
          </div>
          <div class="xp-bar mini">
            <div class="xp-bar-fill ${isGod ? 'is-god' : ''}" id="sidebar-xp-fill" style="width: ${rankInfo.percent}%;"></div>
          </div>
        </div>
      `;
    }

    // Update #sidebar-streak
    const streakDaysEl = document.getElementById('sidebar-streak-days');
    const streakCount = typeof streak === 'number' ? streak : (streak && streak.current ? streak.current : 0);
    const formattedStreak = isGod ? '∞ dní' : this.formatStreak(streakCount);

    if (streakDaysEl) {
      streakDaysEl.textContent = formattedStreak;
    }

    if (isGod) {
      ['songs', 'practice', 'tuner', 'metronome'].forEach(toolId => {
        const navItem = document.querySelector(`.sidebar-item[data-view="${toolId}"]`);
        if (navItem) navItem.classList.remove('locked');
      });
    }
  },

  /**
   * Render Lessons Grid View (#view-lessons).
   */
  renderLessonsView() {
    if (window.Lessons && typeof window.Lessons.renderLessonList === 'function') {
      window.Lessons.renderLessonList();
      return;
    }
    if (window.Lessons && typeof window.Lessons.renderLessonsList === 'function') {
      window.Lessons.renderLessonsList();
      return;
    }

    const listContainer = document.getElementById('lessons-list');
    if (!listContainer) return;

    const { completed } = this.getProgressData();
    let currentLessonId = 1;
    for (let i = 1; i <= 48; i++) {
      if (!completed.includes(i)) {
        currentLessonId = i;
        break;
      }
    }

    let cardsHtml = `
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.25rem; padding: 1rem 0;">
    `;

    for (let id = 1; id <= 16; id++) {
      const isCompleted = completed.includes(id);
      const isCurrent = id === currentLessonId;
      const isLocked = !isCompleted && !isCurrent;
      const info = this.getLessonInfo(id);

      cardsHtml += `
        <div class="card lesson-card" onclick="App.onNodeClick(${id}, ${isLocked})" style="
          background: rgba(30, 41, 59, 0.7);
          border: 1px solid ${isCurrent ? '#8B5CF6' : (isCompleted ? 'rgba(16, 185, 129, 0.3)' : 'rgba(255, 255, 255, 0.08)')};
          border-radius: 14px;
          padding: 1.25rem;
          cursor: ${isLocked ? 'not-allowed' : 'pointer'};
          opacity: ${isLocked ? '0.6' : '1'};
          transition: transform 0.2s ease, box-shadow 0.2s ease;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        ">
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
              <span style="
                background: ${isCompleted ? 'rgba(16, 185, 129, 0.2)' : (isCurrent ? 'rgba(139, 92, 246, 0.2)' : 'rgba(255,255,255,0.06)')};
                color: ${isCompleted ? '#10B981' : (isCurrent ? '#c4b5fd' : '#94a3b8')};
                padding: 0.2rem 0.6rem;
                border-radius: 6px;
                font-size: 0.8rem;
                font-weight: 700;
              ">
                Lekce ${id}
              </span>
              <span style="font-size: 0.8rem; color: #a78bfa; font-weight: 600;">+${info.xp} XP</span>
            </div>
            <h3 style="font-size: 1.05rem; font-weight: 700; color: #f8fafc; margin: 0 0 0.5rem 0;">
              ${info.title}
            </h3>
            <p style="font-size: 0.85rem; color: #94a3b8; margin: 0; line-height: 1.4;">
              ${info.desc}
            </p>
          </div>

          <div style="margin-top: 1.25rem; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.8rem; font-weight: 600; color: ${isCompleted ? '#10B981' : (isCurrent ? '#8B5CF6' : '#64748b')};">
              ${isCompleted ? '✅ Dokončeno' : (isCurrent ? '▶ Aktuální' : '🔒 Zamčeno')}
            </span>
            <button class="btn btn-sm ${isCurrent ? 'btn-primary' : (isCompleted ? 'btn-secondary' : 'btn-ghost')}" style="border-radius: 8px;">
              ${isCompleted ? 'Opakovat' : (isCurrent ? 'Spustit' : 'Zamčeno')}
            </button>
          </div>
        </div>
      `;
    }

    cardsHtml += `</div>`;
    listContainer.innerHTML = cardsHtml;
  },

  /**
   * Render Lesson Detail View (#view-lesson-detail).
   * @param {number} lessonId
   */
  renderLessonDetailView(lessonId) {
    if (window.Lessons && typeof window.Lessons.renderLessonDetail === 'function') {
      window.Lessons.renderLessonDetail(lessonId);
      return;
    }

    const detailContainer = document.getElementById('lesson-detail');
    if (!detailContainer) return;

    const info = this.getLessonInfo(lessonId);

    detailContainer.innerHTML = `
      <div class="card" style="
        background: rgba(30, 41, 59, 0.8);
        border: 1px solid rgba(139, 92, 246, 0.3);
        border-radius: 16px;
        padding: 2rem;
        max-width: 800px;
        margin: 0 auto;
        backdrop-filter: blur(14px);
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
          <button class="btn btn-ghost" onclick="App.navigate('#/dashboard')">
            ← Zpět na přehled
          </button>
          <span class="badge" style="background: rgba(139, 92, 246, 0.2); color: #c4b5fd; padding: 0.3rem 0.8rem; border-radius: 9999px; font-weight: 700;">
            +${info.xp} XP
          </span>
        </div>

        <h1 style="font-size: 1.85rem; font-weight: 800; color: #f8fafc; margin-bottom: 0.5rem;">
          Lekce ${lessonId}: ${info.title}
        </h1>
        <p style="color: #94a3b8; font-size: 1.05rem; margin-bottom: 2rem;">
          ${info.desc}
        </p>

        <div style="background: rgba(15, 23, 42, 0.6); border-radius: 12px; padding: 1.5rem; margin-bottom: 2rem; border: 1px solid rgba(255, 255, 255, 0.08);">
          <h3 style="color: #f1f5f9; font-size: 1.15rem; margin-top: 0; margin-bottom: 0.75rem;">🎸 Co se v této lekci naučíš:</h3>
          <ul style="color: #cbd5e1; font-size: 0.95rem; line-height: 1.8; margin: 0; padding-left: 1.25rem;">
            <li>Správné prstoklady a uvolněné držení rukou</li>
            <li>Rytmická přesnost s metronomem</li>
            <li>Praktické cvičení a interaktivní kvíz na závěr</li>
          </ul>
        </div>

        <div style="display: flex; gap: 1rem; justify-content: flex-end;">
          <button class="btn btn-primary" onclick="App.completeLessonSimulation(${lessonId})" style="padding: 0.75rem 1.5rem; font-weight: 700; border-radius: 10px;">
            Dokončit lekci (+${info.xp} XP) 🎉
          </button>
        </div>
      </div>
    `;
  },

  /**
   * Helper to simulate lesson completion when Lessons module is not yet attached.
   * @param {number} lessonId
   */
  completeLessonSimulation(lessonId) {
    const { xp, completed } = this.getProgressData();
    const info = this.getLessonInfo(lessonId);

    if (!completed.includes(lessonId)) {
      completed.push(lessonId);
      const newXp = xp + (info.xp || 50);

      localStorage.setItem('melodrio_xp', String(newXp));
      localStorage.setItem('melodrio_completed_lessons', JSON.stringify(completed));

      if (window.Progress && typeof window.Progress.addXP === 'function') {
        window.Progress.addXP(info.xp || 50);
      }
      if (window.Progress && typeof window.Progress.recordPracticeActivity === 'function') {
        window.Progress.recordPracticeActivity();
      }
    }

    if (window.Sounds) {
      window.Sounds.playComplete();
    }
    if (window.UI) {
      window.UI.showConfetti();
      window.UI.showToast(`Skvělá práce! Lekce ${lessonId} dokončena (+${info.xp} XP).`, 'success');
    }

    setTimeout(() => {
      this.navigate('#/dashboard');
    }, 1200);
  },

  /**
   * Render User Profile view (#view-profile).
   */
  renderProfile() {
    if (window.Progress && typeof window.Progress.renderProfile === 'function') {
      window.Progress.renderProfile();
      return;
    }

    const profileContainer = document.getElementById('profile-content');
    if (!profileContainer) return;

    const user = (window.Auth && window.Auth.getUser()) || { name: 'Kytarista', avatar: '🎸', createdAt: new Date().toISOString() };
    const isGod = this.isGod();
    const { xp, streak, completed } = this.getProgressData();
    const rankInfo = this.getRankInfo(xp);

    const formattedDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString('cs-CZ') : 'Dnes';

    profileContainer.innerHTML = `
      <div style="max-width: 800px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem; padding: 1rem 0 3rem 0;">
        <!-- Profile Header Card -->
        <div class="card" style="
          background: rgba(30, 41, 59, 0.75);
          border: 1px solid rgba(139, 92, 246, 0.3);
          border-radius: 18px;
          padding: 2rem;
          display: flex;
          align-items: center;
          gap: 1.75rem;
          backdrop-filter: blur(14px);
        ">
          <div style="
            width: 84px; height: 84px;
            border-radius: 20px;
            background: rgba(139, 92, 246, 0.2);
            border: 3px solid #8B5CF6;
            display: flex; align-items: center; justify-content: center;
            font-size: 3rem;
            flex-shrink: 0;
            box-shadow: 0 0 20px rgba(139, 92, 246, 0.4);
          ">
            ${this.getSafeAvatar(user, isGod)}
          </div>

          <div style="flex: 1;">
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <h2 style="font-size: 1.85rem; font-weight: 800; color: #f8fafc; margin: 0;">${user.name}</h2>
              <span class="rank-badge" style="
                background: rgba(139, 92, 246, 0.25);
                border: 1px solid rgba(139, 92, 246, 0.5);
                color: #c4b5fd;
                padding: 0.25rem 0.75rem;
                border-radius: 9999px;
                font-size: 0.85rem;
                font-weight: 700;
              ">
                ${rankInfo.icon} ${rankInfo.rankName}
              </span>
            </div>
            <p style="color: #94a3b8; font-size: 0.95rem; margin: 0.35rem 0 0 0;">
              Členem Melodrio od: <strong>${formattedDate}</strong>
            </p>
          </div>
        </div>

        <!-- Badges & Achievements -->
        <div class="card" style="
          background: rgba(30, 41, 59, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 16px;
          padding: 1.75rem;
        ">
          <h3 style="margin-top: 0; margin-bottom: 1.25rem; font-size: 1.25rem; font-weight: 700; color: #f8fafc;">
            🏅 Odznaky & Úspěchy
          </h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem;">
            <!-- Badge 1 -->
            <div class="badge ${completed.length >= 1 ? 'earned' : 'locked'}" style="
              background: ${completed.length >= 1 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(15, 23, 42, 0.5)'};
              border: 1px solid ${completed.length >= 1 ? 'rgba(16, 185, 129, 0.4)' : 'rgba(255,255,255,0.06)'};
              border-radius: 12px;
              padding: 1rem;
              display: flex;
              align-items: center;
              gap: 0.85rem;
              opacity: ${completed.length >= 1 ? '1' : '0.5'};
            ">
              <span style="font-size: 1.8rem;">🎸</span>
              <div>
                <div style="font-weight: 700; color: #f8fafc; font-size: 0.9rem;">První akord</div>
                <div style="font-size: 0.75rem; color: #94a3b8;">Zvládni 1. lekci</div>
              </div>
            </div>

            <!-- Badge 2 -->
            <div class="badge ${streak >= 3 ? 'earned' : 'locked'}" style="
              background: ${streak >= 3 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(15, 23, 42, 0.5)'};
              border: 1px solid ${streak >= 3 ? 'rgba(239, 68, 68, 0.4)' : 'rgba(255,255,255,0.06)'};
              border-radius: 12px;
              padding: 1rem;
              display: flex;
              align-items: center;
              gap: 0.85rem;
              opacity: ${streak >= 3 ? '1' : '0.5'};
            ">
              <span style="font-size: 1.8rem;">🔥</span>
              <div>
                <div style="font-weight: 700; color: #f8fafc; font-size: 0.9rem;">Zapálený hráč</div>
                <div style="font-size: 0.75rem; color: #94a3b8;">Série alespoň 3 dny</div>
              </div>
            </div>

            <!-- Badge 3 -->
            <div class="badge ${completed.length >= 8 ? 'earned' : 'locked'}" style="
              background: ${completed.length >= 8 ? 'rgba(139, 92, 246, 0.15)' : 'rgba(15, 23, 42, 0.5)'};
              border: 1px solid ${completed.length >= 8 ? 'rgba(139, 92, 246, 0.4)' : 'rgba(255,255,255,0.06)'};
              border-radius: 12px;
              padding: 1rem;
              display: flex;
              align-items: center;
              gap: 0.85rem;
              opacity: ${completed.length >= 8 ? '1' : '0.5'};
            ">
              <span style="font-size: 1.8rem;">🏠</span>
              <div>
                <div style="font-weight: 700; color: #f8fafc; font-size: 0.9rem;">Pán Garáže</div>
                <div style="font-size: 0.75rem; color: #94a3b8;">Dokonči celou 1. etapu</div>
              </div>
            </div>

            <!-- Badge 4 -->
            <div class="badge ${xp >= 500 ? 'earned' : 'locked'}" style="
              background: ${xp >= 500 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(15, 23, 42, 0.5)'};
              border: 1px solid ${xp >= 500 ? 'rgba(245, 158, 11, 0.4)' : 'rgba(255,255,255,0.06)'};
              border-radius: 12px;
              padding: 1rem;
              display: flex;
              align-items: center;
              gap: 0.85rem;
              opacity: ${xp >= 500 ? '1' : '0.5'};
            ">
              <span style="font-size: 1.8rem;">⭐</span>
              <div>
                <div style="font-weight: 700; color: #f8fafc; font-size: 0.9rem;">Hvězdný start</div>
                <div style="font-size: 0.75rem; color: #94a3b8;">Získej 500 XP</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Audio Settings & Logout Card -->
        <div class="card" style="
          background: rgba(30, 41, 59, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 16px;
          padding: 1.75rem;
        ">
          <h3 style="margin-top: 0; margin-bottom: 1.25rem; font-size: 1.25rem; font-weight: 700; color: #f8fafc;">
            ⚙️ Nastavení a systém
          </h3>

          <div style="display: flex; flex-direction: column; gap: 1.25rem;">
            <!-- Sound toggle -->
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div>
                <div style="font-weight: 600; color: #f8fafc;">Zvukové efekty aplikace</div>
                <div style="font-size: 0.85rem; color: #94a3b8;">Zvuková odezva tlačítek a fanfáry</div>
              </div>
              <button class="btn btn-sm ${window.Sounds && window.Sounds.enabled ? 'btn-primary' : 'btn-ghost'}" onclick="App.toggleSounds(this)" style="border-radius: 8px;">
                ${window.Sounds && window.Sounds.enabled ? '🔊 Zapnuto' : '🔇 Vypnuto'}
              </button>
            </div>

            <!-- Volume slider -->
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div>
                <div style="font-weight: 600; color: #f8fafc;">Hlasitost tónů</div>
                <div style="font-size: 0.85rem; color: #94a3b8;">Nastavení hlasitosti syntetizátoru</div>
              </div>
              <input type="range" min="0" max="1" step="0.05" value="${window.Sounds ? window.Sounds.volume : 0.3}" oninput="if(window.Sounds) window.Sounds.setVolume(this.value);" style="width: 140px; accent-color: #8B5CF6;">
            </div>

            <hr style="border: 0; border-top: 1px solid rgba(255, 255, 255, 0.08); margin: 0.5rem 0;">

            <!-- Logout button -->
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div>
                <div style="font-weight: 600; color: #ef4444;">Odhlášení a reset profilu</div>
                <div style="font-size: 0.85rem; color: #94a3b8;">Odhlásí aktuálního uživatele z tohoto prohlížeče</div>
              </div>
              <button class="btn btn-danger btn-sm" onclick="Auth.logout()" style="border-radius: 8px; font-weight: 700;">
                Odhlásit se
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * Sound toggle helper.
   * @param {HTMLElement} btn
   */
  toggleSounds(btn) {
    if (window.Sounds) {
      const enabled = window.Sounds.toggle();
      btn.textContent = enabled ? '🔊 Zapnuto' : '🔇 Vypnuto';
      btn.className = `btn btn-sm ${enabled ? 'btn-primary' : 'btn-ghost'}`;
      if (window.UI) {
        window.UI.showToast(enabled ? 'Zvuky byly zapnuty.' : 'Zvuky byly vypnuty.', 'info');
      }
    }
  },
  /**
   * God Mode / Admin Action: replay the golden God ascension animation.
   */
  testGodAscension() {
    if (!this.isGod()) return;
    if (!window.UI || typeof window.UI.playGodAscension !== 'function') return;

    let avatar = '👑';
    if (window.Auth && typeof window.Auth.getUser === 'function') {
      const user = window.Auth.getUser();
      if (user && user.avatar) avatar = user.avatar;
    }

    if (window.Sounds && typeof window.Sounds.playGodAscension === 'function') {
      window.Sounds.playGodAscension();
    }
    window.UI.playGodAscension({ avatar });
  },

  /**
   * God Mode / Admin Action: Unlock all 15 lessons
   */
  godUnlockAllLessons() {
    const all = Array.from({ length: 48 }, (_, i) => i + 1);
    localStorage.setItem('melodrio_completed_lessons', JSON.stringify(all));
    if (window.Progress && typeof window.Progress.initGodMode === 'function') {
      window.Progress.initGodMode();
    }
    if (window.UI) {
      window.UI.showToast('🔓 Všech 48 lekcí bylo odemčeno a zpřístupněno!', 'success');
      window.UI.showConfetti();
    }
    this.renderDashboard();
    this.renderSidebar();
  },

  /**
   * God Mode / Admin Action: Complete all 15 lessons with max XP
   */
  godCompleteAllLessons() {
    const all = Array.from({ length: 48 }, (_, i) => i + 1);
    localStorage.setItem('melodrio_completed_lessons', JSON.stringify(all));
    localStorage.setItem('melodrio_xp', '12500');
    if (window.Progress && typeof window.Progress.initGodMode === 'function') {
      window.Progress.initGodMode();
    }
    if (window.UI) {
      window.UI.showToast('✅ Všech 48 lekcí dokončeno se 100% skóre!', 'success');
      window.UI.showConfetti();
    }
    this.renderDashboard();
    this.renderSidebar();
  },

  /**
   * God Mode / Admin Action: Set maximum XP (10 000 XP - Olymp)
   */
  godSetMaxXP() {
    localStorage.setItem('melodrio_xp', '12500');
    if (window.Progress && window.Progress.state) {
      window.Progress.state.xp = 12500;
      if (typeof window.Progress.save === 'function') {
        window.Progress.save();
      }
    }
    if (window.UI) {
      window.UI.showToast('⭐ Nastaveno 12 500 XP – dosažena hodnost Bůh kytary!', 'success');
      window.UI.showConfetti();
    }
    this.renderDashboard();
    this.renderSidebar();
  },

  /**
   * God Mode / Admin Action: Unlock all 16 badges
   */
  godUnlockBadges() {
    const allBadgeIds = [
      'first_chord', 'streak_3', 'streak_7', 'streak_30',
      'garage_master', 'open_mic', 'stage_virtuoso',
      'speed_demon', 'tuner_pro', 'ear_master',
      'repertoire_5', 'repertoire_15', 'repertoire_25',
      'xp_500', 'xp_2000', 'god_guitar'
    ];
    localStorage.setItem('melodrio_badges', JSON.stringify(allBadgeIds));
    if (window.Progress && window.Progress.state) {
      window.Progress.state.badges = allBadgeIds;
      if (typeof window.Progress.save === 'function') {
        window.Progress.save();
      }
    }
    if (window.UI) {
      window.UI.showToast('🏆 Všech 16 odznaků bylo úspěšně odemčeno!', 'success');
      window.UI.showConfetti();
    }
    this.renderDashboard();
  },

  /**
   * God Mode / Admin Action: Toggle streak (0 ↔ 1 den)
   */
  godToggleStreak() {
    let current = 0;
    if (window.Progress && typeof window.Progress.getStreak === 'function') {
      current = window.Progress.getStreak();
    } else {
      const s = this.getProgressData().streak;
      current = typeof s === 'number' ? s : 0;
    }
    const targetStreak = current === 0 ? 1 : 0;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const streakObj = {
      current: targetStreak,
      lastDate: targetStreak === 1 ? todayStr : null,
      best: targetStreak
    };
    try {
      localStorage.setItem('melodrio_streak', JSON.stringify(streakObj));
    } catch (e) {}

    if (window.Progress) {
      const pData = window.Progress._getdata();
      pData.streak = streakObj;
      window.Progress._save(pData);
    }

    this.renderDashboard();
    this.renderSidebar();
    if (window.UI) {
      window.UI.showToast(`🔥 Denní série přepnuta na: ${this.formatStreak(targetStreak)}`, 'success');
    }
  },

  /**
   * God Mode / Admin Action: Reset progress for testing
   */
  godResetProgress() {
    if (window.Progress && typeof window.Progress.resetProgress === 'function') {
      window.Progress.resetProgress();
    } else {
      localStorage.removeItem('melodrio_xp');
      localStorage.removeItem('melodrio_completed_lessons');
      localStorage.removeItem('melodrio_badges');
      localStorage.setItem('melodrio_streak', JSON.stringify({ current: 0, lastDate: null, best: 0 }));
    }
    if (window.UI) {
      window.UI.showToast('🔄 Postup byl resetován na výchozí hodnoty.', 'info');
    }
    this.renderDashboard();
    this.renderSidebar();
  },

  /**
   * God Mode / Admin Action: Jump to selected lesson
   */
  godJumpSelectedLesson() {
    const select = document.getElementById('god-lesson-jump-select');
    if (select && select.value) {
      window.location.hash = `#/lesson/${select.value}`;
    }
  },

  // 25 Acoustic Song Repertoire (loaded from js/songs_data.js)
  SONGS_25: (typeof window !== 'undefined' && Array.isArray(window.SONGS_25)) ? window.SONGS_25 : [],

  // Metronome State
  _metroState: {
    bpm: 100,
    isPlaying: false,
    beatsPerBar: 4,
    beatAccents: ['accent', 'normal', 'normal', 'normal'], // 'accent' | 'normal' | 'muted'
    subdivision: 1, // 1=1/4, 2=1/8, 3=triplets, 4=1/16
    soundType: 'wood', // 'wood' | 'click' | 'bell'
    currentBeat: 0,
    currentSub: 0,
    pendulumDir: 1,
    trainerEnabled: false,
    trainerStep: 5,
    trainerBars: 4,
    trainerTarget: 140,
    trainerBarCount: 0,
    timer: null,
    audioCtx: null,
    tapTimes: []
  },
  _metroKeybound: false,

  // Tuner State
  _tunerState: {
    audioCtx: null,
    activeString: null,
    currentOsc: null,
    isListening: false
  },

  // Practice Quiz State
  _quizState: {
    index: 0,
    score: 0,
    answered: false,
    questions: [
      {
        q: 'Jaké prsty potřebuješ pro základní akord C dur?',
        options: ['1. prst na H struně, 2. na D, 3. na A', 'Všechny prsty na 2. pražci', 'Pouze 1. a 2. prst na tlustých strunách', 'Palec přes hmatník'],
        correct: 0,
        tip: '1. pražec H struny (C), 2. pražec D struny (E), 3. pražec A struny (C).'
      },
      {
        q: 'Kolik strun se rozeznívá při hraní akordu Em (E moll)?',
        options: ['Pouze 4 tenké struny', 'Všech 6 strun', 'Pouze 3 basové struny', '5 strun (bez tlustého E)'],
        correct: 1,
        tip: 'Akord Em má prsty na 5. a 4. struně (2. pražec) a zní všech 6 strun!'
      },
      {
        q: 'Který tón je základním tónem akordu G dur na kytaře?',
        options: ['Tón G na 3. pražci 6. struny', 'Tón C na 3. pražci 5. struny', 'Otevřená struna D', '1. pražec na tenkém e'],
        correct: 0,
        tip: 'Základní basový tón G leží na 3. pražci nejtlustší struny E.'
      },
      {
        q: 'Co znamená zkratka BPM v hudbě?',
        options: ['Beats Per Minute (počet úderů za minutu)', 'Bass Power Music', 'Best Practice Method', 'Bar Per Measure'],
        correct: 0,
        tip: 'BPM udává tempo skladby — kolik dob proběhne za 60 sekund.'
      },
      {
        q: 'Jaký je standardní interval mezi 3. strunou (G) a 2. strunou (H)?',
        options: ['Velká tercie', 'Čistá kvarta', 'Čistá kvinta', 'Malá sekunda'],
        correct: 0,
        tip: 'Všechny ostatní struny jsou laděné v čistých kvartách, pouze mezi G a H je velká tercie (4 půltóny).'
      }
    ]
  },

  /**
   * Render views for tools (songs, tuner, metronome, practice).
   * Ladička a Metronom jsou nyní odemčeny pro všechny uživatele!
   * Písničky mají propracovaný katalog s odemykáním podle lekcí.
   * @param {string} viewId
   * @param {string} toolName
   */
  renderPlaceholderView(viewId, toolName) {
    const view = document.getElementById(viewId);
    if (!view) return;

    if (toolName === 'metronome') {
      this.renderGodMetronome(view);
      return;
    }
    if (toolName === 'tuner') {
      this.renderGodTuner(view);
      return;
    }
    if (toolName === 'songs') {
      this.renderSongsCatalog(view);
      return;
    }
    if (toolName === 'practice') {
      if (typeof Practice !== 'undefined' && typeof Practice.renderPracticeView === 'function') {
        Practice.renderPracticeView(view);
      } else if (this.isGod()) {
        this.renderGodPractice(view);
      }
      return;
    }

    // Normal user practice placeholder
    view.innerHTML = `
      <div class="card coming-soon-page" style="
        background: rgba(30, 41, 59, 0.7);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 18px;
        padding: 3.5rem 2rem;
        text-align: center;
        max-width: 600px;
        margin: 2rem auto;
        backdrop-filter: blur(14px);
      ">
        <div style="font-size: 3.5rem; margin-bottom: 1rem;">🎯</div>
        <h2 style="font-size: 1.75rem; font-weight: 800; color: #f8fafc; margin-bottom: 0.5rem;">Trénink & Cvičení</h2>
        <p style="color: #94a3b8; font-size: 1.05rem; margin-bottom: 2rem; line-height: 1.5;">
          Interaktivní chord quiz a tréninkové moduly pro hbitost prstů.
        </p>
        <div style="display: inline-block; background: rgba(139, 92, 246, 0.15); border: 1px solid rgba(139, 92, 246, 0.35); color: #c4b5fd; padding: 0.4rem 1rem; border-radius: 9999px; font-size: 0.85rem; font-weight: 700; margin-bottom: 1.5rem;">
          🚀 Bude dostupné v příští aktualizaci
        </div>
        <div>
          <button class="btn btn-primary" onclick="App.navigate('#/dashboard')">
            Zpět na přehled
          </button>
        </div>
      </div>
    `;
  },

  /* ==========================================================================
     INTERACTIVE TOOLS (Metronome, Tuner, Practice, Songs)
     ========================================================================== */

  /**
   * Ensure per-beat accent array matches beatsPerBar.
   */
  _syncMetroAccents() {
    const s = this._metroState;
    if (!Array.isArray(s.beatAccents) || s.beatAccents.length !== s.beatsPerBar) {
      s.beatAccents = Array.from({ length: s.beatsPerBar }, (_, i) => (i === 0 ? 'accent' : 'normal'));
    }
  },

  /**
   * Compute counterweight Y offset on the pendulum rod (40 BPM = top, 240 BPM = bottom).
   */
  _getPendulumWeightOffset(bpm) {
    const ratio = (Math.max(40, Math.min(240, bpm)) - 40) / 200;
    return Math.round(ratio * 46); // 0px at 40 BPM -> +46px lower at 240 BPM
  },

  /**
   * Compute preview step pills for Speed Trainer.
   */
  _getTrainerPreviewSteps() {
    const s = this._metroState;
    const steps = [];
    const step = Math.max(1, s.trainerStep);
    const goal = Math.max(s.bpm, s.trainerTarget);
    let cur = s.bpm;
    while (steps.length < 5 && cur < goal) {
      steps.push(cur);
      cur = Math.min(goal, cur + step);
    }
    if (steps[steps.length - 1] !== goal) {
      steps.push(goal);
    }
    return steps;
  },

  /**
   * Render Interactive Metronome — Variant B (2-column Studio + Speed Trainer + Subdivisions & Sound)
   */
  renderGodMetronome(container) {
    const s = this._metroState;
    this._syncMetroAccents();
    this._bindMetronomeHotkeys();

    const subdivs = [
      { val: 1, sym: '♩', label: '1/4' },
      { val: 2, sym: '♫', label: '1/8' },
      { val: 3, sym: '3', label: 'Trioly' },
      { val: 4, sym: '♬', label: '1/16' }
    ];
    const sounds = [
      { id: 'wood', label: 'Dřevo' },
      { id: 'click', label: 'Klik' },
      { id: 'bell', label: 'Zvon' }
    ];
    const presets = [60, 80, 100, 120, 140, 160];
    const trainerSteps = this._getTrainerPreviewSteps();
    const weightDy = this._getPendulumWeightOffset(s.bpm);
    const statusText = s.trainerEnabled
      ? `Zrychlovač aktivní · Takt ${Math.min(s.trainerBarCount + 1, s.trainerBars)} / ${s.trainerBars}`
      : 'Klikni na dobu pro důraz / ztlumení · Mezerník = Start';

    container.innerHTML = `
      <div class="view-header">
        <div class="view-header-row">
          <h1>Metronom</h1>
          <span class="view-count-meta">40–240 BPM · 2/4 · 3/4 · 4/4 · 6/8</span>
        </div>
      </div>

      <div class="metro-studio-grid">
        <!-- LEFT: Main Analog Studio Metronome -->
        <div class="metronome-shell">
          <div class="metro-bpm-header">
            <div>
              <span class="telemetry-label">Tempo</span>
              <div>
                <span id="metro-bpm-val" class="metro-bpm-num">${s.bpm}</span>
                <span class="mono" style="font-size: 0.95rem; color: var(--ink-muted); margin-left: 6px;">BPM</span>
              </div>
            </div>
            <div class="metro-header-meta">
              <div id="metro-tempo-label" class="metro-tempo-mark">${this.getTempoName(s.bpm)}</div>
              <div id="metro-status-line" class="metro-status-line ${s.trainerEnabled ? 'is-trainer' : ''}">${statusText}</div>
            </div>
          </div>

          <!-- Parchment Analog Pendulum Dial -->
          <div class="metro-dial-plate" aria-hidden="true">
            <svg class="metro-dial-svg" viewBox="0 0 440 160" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M 60 144 A 160 160 0 0 1 380 144" stroke="#D5C4A6" stroke-width="2" stroke-dasharray="4 5"/>
              <path d="M 90 144 A 130 130 0 0 1 350 144" stroke="#C6B18F" stroke-width="1.5"/>
              <g stroke="#6E5A46" stroke-width="2" stroke-linecap="round">
                <line x1="74" y1="126" x2="86" y2="128"/>
                <line x1="100" y1="78" x2="110" y2="85"/>
                <line x1="150" y1="36" x2="156" y2="46"/>
                <line x1="220" y1="20" x2="220" y2="33" stroke="#C94722" stroke-width="3"/>
                <line x1="290" y1="36" x2="284" y2="46"/>
                <line x1="340" y1="78" x2="330" y2="85"/>
                <line x1="366" y1="126" x2="354" y2="128"/>
              </g>
              <g fill="#7A6550" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" text-anchor="middle">
                <text x="58" y="132">40</text>
                <text x="138" y="28">80</text>
                <text x="220" y="14" fill="#C94722" font-weight="700">120</text>
                <text x="302" y="28">160</text>
                <text x="386" y="132">240</text>
              </g>
              <line x1="48" y1="146" x2="392" y2="146" stroke="#544436" stroke-width="2"/>
              <g id="metro-pendulum-arm" class="metro-pendulum-arm" style="transform: rotate(0deg);">
                <line x1="220" y1="146" x2="220" y2="32" stroke="#241A14" stroke-width="5" stroke-linecap="round"/>
                <line x1="220" y1="146" x2="220" y2="32" stroke="#E5A932" stroke-width="1.5" stroke-linecap="round"/>
                <g id="metro-pendulum-weight" transform="translate(0, ${weightDy})">
                  <polygon points="207,48 233,48 228,70 212,70" fill="#C94722" stroke="#241A14" stroke-width="2"/>
                  <line x1="212" y1="59" x2="228" y2="59" stroke="#F6ECD8" stroke-width="1.5"/>
                </g>
              </g>
              <circle cx="220" cy="146" r="10" fill="#241A14" stroke="#E5A932" stroke-width="3"/>
              <circle cx="220" cy="146" r="3" fill="#F6ECD8"/>
            </svg>
          </div>

          <!-- Clickable Tactile Beat Pads (cycle: accent -> normal -> muted) -->
          <div id="metro-beats-container" class="metro-pads-row" style="grid-template-columns: repeat(${s.beatsPerBar}, minmax(0, 1fr));" aria-label="Doby v taktu">
            ${s.beatAccents.map((mode, i) => `
              <button
                type="button"
                id="metro-beat-${i}"
                class="metro-beat-pad is-${mode}"
                onclick="App.cycleMetronomeBeatMode(${i})"
                title="Kliknutím přepneš: důraz / normální / ztlumeno"
              >
                <span class="pad-num">${i + 1}</span>
                <span class="pad-bar"></span>
              </button>
            `).join('')}
          </div>

          <div class="metro-slider-wrap">
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(-5)">-5</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(-1)">-1</button>
            <input type="range" id="metro-slider" class="metro-range" min="40" max="240" value="${s.bpm}" oninput="App.setMetronomeBpm(this.value)">
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(1)">+1</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(5)">+5</button>
          </div>

          <div class="metro-controls-row">
            <div class="metro-sig-group" role="group" aria-label="Volba taktu">
              ${[2, 3, 4, 6].map(b => `
                <button type="button" class="btn btn-sm ${s.beatsPerBar === b ? 'btn-primary' : 'btn-secondary'}" onclick="App.setMetronomeBeats(${b})">
                  ${b === 6 ? '6/8' : `${b}/4`}
                </button>
              `).join('')}
            </div>

            <div class="metro-transport-group">
              <button type="button" class="btn btn-secondary" onclick="App.tapTempo()">Tap Tempo</button>
              <button type="button" id="metro-play-btn" class="btn ${s.isPlaying ? 'btn-danger' : 'btn-primary'}" onclick="App.toggleMetronome()">
                ${s.isPlaying ? 'Zastavit' : 'Spustit metronom'}
              </button>
            </div>
          </div>
        </div>

        <!-- RIGHT: Speed Trainer + Subdivisions & Sound + Quick Tempo -->
        <div class="metro-side-stack">
          <div class="metro-panel ${s.trainerEnabled ? 'is-trainer-active' : ''}">
            <div class="metro-panel-head">
              <span class="metro-panel-title">Cvičný zrychlovač</span>
              <button
                type="button"
                class="metro-toggle-pill ${s.trainerEnabled ? 'is-on' : ''}"
                onclick="App.toggleMetronomeTrainer()"
              >
                ${s.trainerEnabled ? '● ZAPNUTO' : '○ VYPNUTO'}
              </button>
            </div>

            <div class="metro-trainer-grid">
              <div class="metro-trainer-box">
                <span class="telemetry-label">Krok</span>
                <div class="metro-trainer-ctrl">
                  <button type="button" class="metro-mini-btn" onclick="App.adjustMetroTrainer('step', -1)" aria-label="Snížit krok">−</button>
                  <span class="metro-trainer-val">+${s.trainerStep} BPM</span>
                  <button type="button" class="metro-mini-btn" onclick="App.adjustMetroTrainer('step', 1)" aria-label="Zvýšit krok">+</button>
                </div>
              </div>
              <div class="metro-trainer-box">
                <span class="telemetry-label">Interval</span>
                <div class="metro-trainer-ctrl">
                  <button type="button" class="metro-mini-btn" onclick="App.adjustMetroTrainer('bars', -1)" aria-label="Méně taktů">−</button>
                  <span class="metro-trainer-val">${s.trainerBars} ${s.trainerBars === 1 ? 'takt' : (s.trainerBars < 5 ? 'takty' : 'taktů')}</span>
                  <button type="button" class="metro-mini-btn" onclick="App.adjustMetroTrainer('bars', 1)" aria-label="Více taktů">+</button>
                </div>
              </div>
              <div class="metro-trainer-box">
                <span class="telemetry-label">Cíl</span>
                <div class="metro-trainer-ctrl">
                  <button type="button" class="metro-mini-btn" onclick="App.adjustMetroTrainer('target', -5)" aria-label="Snížit cíl">−</button>
                  <span class="metro-trainer-val is-gold">${s.trainerTarget} BPM</span>
                  <button type="button" class="metro-mini-btn" onclick="App.adjustMetroTrainer('target', 5)" aria-label="Zvýšit cíl">+</button>
                </div>
              </div>
            </div>

            <div id="metro-trainer-steps" class="metro-trainer-steps">
              ${trainerSteps.map((val, idx) => `
                <div class="metro-step-pill ${idx === 0 ? 'is-now' : ''} ${val === s.trainerTarget ? 'is-goal' : ''}">${val}</div>
              `).join('')}
            </div>
          </div>

          <div class="metro-panel">
            <div class="metro-panel-head">
              <span class="metro-panel-title">Dělení dob &amp; Zvuk</span>
              <span class="metro-panel-tag">AUDIO</span>
            </div>
            <div class="metro-subdiv-grid" role="group" aria-label="Dělení dob">
              ${subdivs.map(sd => `
                <button
                  type="button"
                  class="metro-chip-btn ${s.subdivision === sd.val ? 'active' : ''}"
                  onclick="App.setMetronomeSubdivision(${sd.val})"
                >
                  <span>${sd.sym}</span>
                  <span class="metro-chip-sub">${sd.label}</span>
                </button>
              `).join('')}
            </div>
            <div class="metro-sound-row" role="group" aria-label="Zvuk kliknutí">
              ${sounds.map(sn => `
                <button
                  type="button"
                  class="metro-chip-btn ${s.soundType === sn.id ? 'active' : ''}"
                  onclick="App.setMetronomeSound('${sn.id}')"
                >${sn.label}</button>
              `).join('')}
            </div>
          </div>

          <div class="metro-panel">
            <div class="metro-panel-head">
              <span class="metro-panel-title">Rychlé tempo</span>
              <span class="metro-panel-tag">BPM</span>
            </div>
            <div class="metro-presets-row6" id="metro-presets-row">
              ${presets.map(p => `
                <button
                  type="button"
                  class="metro-chip-btn ${s.bpm === p ? 'active' : ''}"
                  data-bpm="${p}"
                  onclick="App.setMetronomeBpm(${p})"
                >${p}</button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  _bindMetronomeHotkeys() {
    if (this._metroKeybound) return;
    this._metroKeybound = true;
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') return;
      const metroView = document.getElementById('view-metronome');
      if (!metroView || !metroView.classList.contains('active')) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      e.preventDefault();
      this.toggleMetronome();
    });
  },

  getTempoName(bpm) {
    if (bpm < 60) return 'Largo (velmi pomalu)';
    if (bpm < 76) return 'Adagio (pomalu)';
    if (bpm < 108) return 'Andante (krokem)';
    if (bpm < 120) return 'Moderato (středně)';
    if (bpm < 168) return 'Allegro (rychle)';
    if (bpm < 200) return 'Vivace (živě)';
    return 'Presto (velmi rychle)';
  },

  _refreshMetronomeBpmUI() {
    const s = this._metroState;
    const bpmEl = document.getElementById('metro-bpm-val');
    const labelEl = document.getElementById('metro-tempo-label');
    const sliderEl = document.getElementById('metro-slider');
    const weightEl = document.getElementById('metro-pendulum-weight');
    const presetsRow = document.getElementById('metro-presets-row');
    const stepsEl = document.getElementById('metro-trainer-steps');
    const statusEl = document.getElementById('metro-status-line');

    if (bpmEl) bpmEl.textContent = s.bpm;
    if (labelEl) labelEl.textContent = this.getTempoName(s.bpm);
    if (sliderEl && sliderEl.value != s.bpm) sliderEl.value = s.bpm;
    if (weightEl) {
      weightEl.setAttribute('transform', `translate(0, ${this._getPendulumWeightOffset(s.bpm)})`);
    }
    if (presetsRow) {
      presetsRow.querySelectorAll('[data-bpm]').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.bpm, 10) === s.bpm);
      });
    }
    if (stepsEl) {
      const steps = this._getTrainerPreviewSteps();
      stepsEl.innerHTML = steps.map((val, idx) => `
        <div class="metro-step-pill ${idx === 0 ? 'is-now' : ''} ${val === s.trainerTarget ? 'is-goal' : ''}">${val}</div>
      `).join('');
    }
    if (statusEl && s.trainerEnabled) {
      statusEl.textContent = `Zrychlovač aktivní · Takt ${Math.min(s.trainerBarCount + 1, s.trainerBars)} / ${s.trainerBars}`;
    }
  },

  _restartMetroTimer() {
    const s = this._metroState;
    if (!s.isPlaying) return;
    clearInterval(s.timer);
    const subIntervalMs = ((60 / s.bpm) * 1000) / Math.max(1, s.subdivision);
    s.timer = setInterval(() => this.tickMetronome(), subIntervalMs);
  },

  setMetronomeBpm(val) {
    const s = this._metroState;
    const bpm = Math.max(40, Math.min(240, parseInt(val, 10) || 100));
    s.bpm = bpm;
    if (s.trainerTarget < bpm) {
      s.trainerTarget = Math.min(240, bpm + 20);
    }
    this._refreshMetronomeBpmUI();
    this._restartMetroTimer();
  },

  changeMetronomeBpm(delta) {
    this.setMetronomeBpm(this._metroState.bpm + delta);
  },

  setMetronomeBeats(val) {
    const s = this._metroState;
    s.beatsPerBar = parseInt(val, 10) || 4;
    s.beatAccents = Array.from({ length: s.beatsPerBar }, (_, i) => (i === 0 ? 'accent' : 'normal'));
    s.currentBeat = 0;
    s.currentSub = 0;
    s.trainerBarCount = 0;
    const view = document.getElementById('view-metronome');
    if (view) this.renderGodMetronome(view);
  },

  cycleMetronomeBeatMode(index) {
    const s = this._metroState;
    this._syncMetroAccents();
    if (index < 0 || index >= s.beatAccents.length) return;
    const order = ['accent', 'normal', 'muted'];
    const curIdx = order.indexOf(s.beatAccents[index]);
    const nextMode = order[(curIdx + 1) % order.length];
    s.beatAccents[index] = nextMode;
    const pad = document.getElementById(`metro-beat-${index}`);
    if (pad) {
      pad.classList.remove('is-accent', 'is-normal', 'is-muted');
      pad.classList.add(`is-${nextMode}`);
    }
  },

  setMetronomeSubdivision(val) {
    const s = this._metroState;
    s.subdivision = Math.max(1, Math.min(4, parseInt(val, 10) || 1));
    s.currentSub = 0;
    this._restartMetroTimer();
    const view = document.getElementById('view-metronome');
    if (view) this.renderGodMetronome(view);
  },

  setMetronomeSound(soundId) {
    const s = this._metroState;
    if (!['wood', 'click', 'bell'].includes(soundId)) return;
    s.soundType = soundId;
    if (!s.isPlaying) {
      this.playMetronomeClick('accent');
    }
    const view = document.getElementById('view-metronome');
    if (view) this.renderGodMetronome(view);
  },

  toggleMetronomeTrainer() {
    const s = this._metroState;
    s.trainerEnabled = !s.trainerEnabled;
    s.trainerBarCount = 0;
    if (s.trainerEnabled && s.trainerTarget <= s.bpm) {
      s.trainerTarget = Math.min(240, s.bpm + 20);
    }
    const view = document.getElementById('view-metronome');
    if (view) this.renderGodMetronome(view);
  },

  adjustMetroTrainer(field, delta) {
    const s = this._metroState;
    if (field === 'step') {
      const steps = [2, 3, 5, 8, 10, 15];
      const idx = Math.max(0, steps.indexOf(s.trainerStep));
      const next = Math.max(0, Math.min(steps.length - 1, idx + delta));
      s.trainerStep = steps[next];
    } else if (field === 'bars') {
      const bars = [2, 4, 8, 12, 16];
      const idx = Math.max(0, bars.indexOf(s.trainerBars));
      const next = Math.max(0, Math.min(bars.length - 1, idx + delta));
      s.trainerBars = bars[next];
      s.trainerBarCount = 0;
    } else if (field === 'target') {
      s.trainerTarget = Math.max(s.bpm, Math.min(240, s.trainerTarget + delta));
    }
    const view = document.getElementById('view-metronome');
    if (view) this.renderGodMetronome(view);
  },

  toggleMetronome() {
    const s = this._metroState;
    s.isPlaying = !s.isPlaying;
    const btn = document.getElementById('metro-play-btn');

    if (s.isPlaying) {
      if (btn) {
        btn.textContent = 'Zastavit';
        btn.className = 'btn btn-danger';
      }
      s.currentBeat = 0;
      s.currentSub = 0;
      s.trainerBarCount = 0;
      this.tickMetronome();
      this._restartMetroTimer();
    } else {
      if (btn) {
        btn.textContent = 'Spustit metronom';
        btn.className = 'btn btn-primary';
      }
      clearInterval(s.timer);
      s.timer = null;
      s.currentBeat = 0;
      s.currentSub = 0;
      s.trainerBarCount = 0;
      this.clearBeatIndicators();
      const arm = document.getElementById('metro-pendulum-arm');
      if (arm) {
        arm.style.transition = 'transform 220ms ease-out';
        arm.style.transform = 'rotate(0deg)';
      }
      this._refreshMetronomeBpmUI();
    }
  },

  tickMetronome() {
    const s = this._metroState;
    this._syncMetroAccents();
    const isMainBeat = (s.currentSub === 0);

    if (isMainBeat) {
      const beatMode = s.beatAccents[s.currentBeat] || 'normal';
      if (beatMode !== 'muted') {
        this.playMetronomeClick(beatMode);
      }

      // Update beat pads highlight
      for (let i = 0; i < s.beatsPerBar; i++) {
        const pad = document.getElementById(`metro-beat-${i}`);
        if (pad) {
          pad.classList.remove('is-hit', 'is-hit-accent');
          if (i === s.currentBeat) {
            pad.classList.add(beatMode === 'accent' ? 'is-hit-accent' : 'is-hit');
          }
        }
      }

      // Swing analog pendulum
      const arm = document.getElementById('metro-pendulum-arm');
      if (arm) {
        s.pendulumDir = -s.pendulumDir;
        const beatSec = Math.max(0.18, (60 / s.bpm) * 0.92);
        arm.style.transition = `transform ${beatSec.toFixed(3)}s cubic-bezier(0.37, 0, 0.63, 1)`;
        arm.style.transform = `rotate(${s.pendulumDir * 26}deg)`;
      }
    } else {
      // Subdivision click (softer ghost tick)
      const beatMode = s.beatAccents[s.currentBeat] || 'normal';
      if (beatMode !== 'muted') {
        this.playMetronomeClick('sub');
      }
    }

    // Advance subdivision / beat / bar
    s.currentSub++;
    if (s.currentSub >= Math.max(1, s.subdivision)) {
      s.currentSub = 0;
      s.currentBeat++;
      if (s.currentBeat >= s.beatsPerBar) {
        s.currentBeat = 0;
        if (s.trainerEnabled) {
          s.trainerBarCount++;
          if (s.trainerBarCount >= s.trainerBars) {
            s.trainerBarCount = 0;
            if (s.bpm < s.trainerTarget) {
              const nextBpm = Math.min(s.trainerTarget, s.bpm + s.trainerStep);
              s.bpm = nextBpm;
              this._restartMetroTimer();
            }
          }
          this._refreshMetronomeBpmUI();
        }
      }
    }
  },

  clearBeatIndicators() {
    for (let i = 0; i < this._metroState.beatsPerBar; i++) {
      const dot = document.getElementById(`metro-beat-${i}`);
      if (dot) {
        dot.classList.remove('is-hit', 'is-hit-accent');
      }
    }
  },

  playMetronomeClick(mode) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._metroState.audioCtx) {
        this._metroState.audioCtx = new AudioCtx();
      }
      const ctx = this._metroState.audioCtx;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const now = ctx.currentTime;
      const isAccent = (mode === true || mode === 'accent');
      const isSub = (mode === 'sub');
      const sound = this._metroState.soundType || 'wood';

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (sound === 'wood') {
        // Warm hollow woodblock click
        osc.type = 'triangle';
        const baseFreq = isAccent ? 980 : (isSub ? 540 : 720);
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.055);
        const vol = isAccent ? 0.42 : (isSub ? 0.13 : 0.26);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.start(now);
        osc.stop(now + 0.07);
      } else if (sound === 'bell') {
        // Crisp studio brass bell ping
        osc.type = 'sine';
        const baseFreq = isAccent ? 1760 : (isSub ? 980 : 1320);
        osc.frequency.setValueAtTime(baseFreq, now);
        const vol = isAccent ? 0.30 : (isSub ? 0.10 : 0.18);
        const dur = isAccent ? 0.16 : (isSub ? 0.06 : 0.11);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.start(now);
        osc.stop(now + dur + 0.01);
      } else {
        // Tight digital studio click
        osc.type = 'square';
        const baseFreq = isAccent ? 1400 : (isSub ? 660 : 960);
        osc.frequency.setValueAtTime(baseFreq, now);
        const vol = isAccent ? 0.24 : (isSub ? 0.08 : 0.14);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
        osc.start(now);
        osc.stop(now + 0.036);
      }
    } catch (e) {
      console.warn('Metronome audio error:', e);
    }
  },

  tapTempo() {
    const now = Date.now();
    const t = this._metroState.tapTimes;
    t.push(now);
    if (t.length > 4) t.shift();
    if (t.length >= 2) {
      const intervals = [];
      for (let i = 1; i < t.length; i++) {
        intervals.push(t[i] - t[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      if (avgInterval > 200 && avgInterval < 2000) {
        const bpm = Math.round(60000 / avgInterval);
        this.setMetronomeBpm(bpm);
      }
    }
  },

  /**
   * Render Interactive Tuner (plně odemčeno pro všechny uživatele)
   */
  renderGodTuner(container) {
    if (!container) return;
    if (typeof Tuner !== 'undefined' && typeof Tuner.render === 'function') {
      Tuner.render(container);
      return;
    }

    // Fallback if the tuner module failed to load
    container.innerHTML = `
      <div class="card" style="max-width: 640px; margin: 2rem auto; padding: 2rem; text-align: center;">
        <h2 style="color: #f8fafc;">Ladička se nepodařila načíst</h2>
        <p style="color: #94a3b8;">Obnov prosím stránku (F5) a zkus to znovu.</p>
      </div>
    `;
  },

  /**
   * Render Interactive Practice Quiz
   */
  renderGodPractice(container) {
    const q = this._quizState;
    const item = q.questions[q.index];

    container.innerHTML = `
      <div class="quiz-card" style="max-width: 720px;">
        <div class="quiz-header">
          <div>
            <span class="mono" style="font-size: 0.74rem; color: var(--accent);">Hudební kvíz</span>
            <h2 style="margin-top: 2px;">Otázka ${q.index + 1} z ${q.questions.length}</h2>
          </div>
          <span class="tag-stamp">Skóre: ${q.score} / ${q.questions.length}</span>
        </div>

        <h3 class="quiz-question-text">${item.q}</h3>

        <div class="quiz-options">
          ${item.options.map((opt, i) => `
            <button type="button" class="quiz-option" onclick="App.answerPracticeQuiz(${i})" id="quiz-opt-${i}">
              <span class="option-indicator">${String.fromCharCode(65 + i)}</span>
              <span>${opt}</span>
            </button>
          `).join('')}
        </div>

        <div id="quiz-feedback-box" class="quiz-feedback hidden"></div>

        <div class="lesson-step-nav" style="justify-content: flex-end;">
          <button type="button" id="quiz-next-btn" class="btn btn-primary" onclick="App.nextPracticeQuiz()" style="display: none;">
            Další otázka →
          </button>
        </div>
      </div>
    `;
  },

  answerPracticeQuiz(chosenIdx) {
    const q = this._quizState;
    if (q.answered) return;
    q.answered = true;

    const item = q.questions[q.index];
    const isCorrect = (chosenIdx === item.correct);
    if (isCorrect) q.score++;

    const feedback = document.getElementById('quiz-feedback-box');
    const nextBtn = document.getElementById('quiz-next-btn');

    if (feedback) {
      feedback.className = `quiz-feedback ${isCorrect ? 'is-ok' : 'is-err'}`;
      feedback.style.display = 'block';
      feedback.innerHTML = isCorrect
        ? `<strong style="color: var(--semantic-ok-text);">Správně.</strong><p style="margin-top: 4px; color: var(--ink-primary);">${item.tip}</p>`
        : `<strong style="color: var(--semantic-err-text);">Nesprávná odpověď.</strong><p style="margin-top: 4px; color: var(--ink-primary);">${item.tip}</p>`;
      if (window.Sounds) {
        if (isCorrect) window.Sounds.playSuccess();
        else window.Sounds.playError();
      }
    }

    const chosenBtn = document.getElementById(`quiz-opt-${chosenIdx}`);
    if (chosenBtn) chosenBtn.classList.add(isCorrect ? 'correct' : 'wrong');
    const correctBtn = document.getElementById(`quiz-opt-${item.correct}`);
    if (correctBtn && !isCorrect) correctBtn.classList.add('correct');
    if (nextBtn) nextBtn.style.display = 'inline-flex';
  },

  nextPracticeQuiz() {
    const q = this._quizState;
    q.answered = false;
    q.index = (q.index + 1) % q.questions.length;
    const content = document.getElementById('practice-tab-content') || document.getElementById('view-practice');
    if (content) this.renderGodPractice(content);
  },

  _songsFilterState: {
    query: '',
    difficulty: 'all',
    smart: 'all'
  },
  _lastRandomSongId: null,

  _getFavoritesStorageKey() {
    const user = (typeof Auth !== 'undefined' && Auth.getCurrentUser) ? Auth.getCurrentUser() : null;
    const uname = (user && user.username) ? user.username : 'guest';
    return `melodrio_fav_songs_${uname}`;
  },

  getFavoriteSongIds() {
    try {
      const raw = localStorage.getItem(this._getFavoritesStorageKey());
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.map(Number) : [];
    } catch {
      return [];
    }
  },

  toggleFavoriteSong(songId) {
    const id = parseInt(songId, 10);
    if (!id) return;
    const favs = new Set(this.getFavoriteSongIds());
    if (favs.has(id)) favs.delete(id);
    else favs.add(id);
    try {
      localStorage.setItem(this._getFavoritesStorageKey(), JSON.stringify([...favs]));
    } catch {}

    // Refresh catalog list & filter counts without closing open modal
    const view = document.getElementById('view-songs');
    if (view && document.getElementById('songs-catalog-list')) {
      this._refreshSongsCatalogUI();
    }
    // Update star button inside open modal if matching song
    const modalFavBtn = document.getElementById(`song-modal-fav-btn-${id}`);
    if (modalFavBtn) {
      const isFav = favs.has(id);
      modalFavBtn.textContent = isFav ? '★ V oblíbených' : '☆ Oblíbená';
      modalFavBtn.classList.toggle('btn-accent', isFav);
      modalFavBtn.classList.toggle('btn-secondary', !isFav);
    }
  },

  isCzechSong(song) {
    if (!song) return false;
    const src = String(song.sourceUrl || '').toLowerCase();
    return src.includes('velkyzpevnik.cz') || src.includes('pisnicky-akordy.cz');
  },

  getUserKnownChordsSet() {
    const isGod = this.isGod();
    if (isGod) return null; // null = all chords mastered
    const { completed } = this.getProgressData();
    const known = new Set();
    const lessonChordMap = {
      6: ['Em'],
      7: ['Am'],
      9: ['E'],
      10: ['A'],
      11: ['D'],
      13: ['C'],
      14: ['G'],
      18: ['Dm'],
      19: ['A', 'D', 'G'],
      23: ['B7', 'H7'],
      26: ['Em7', 'Cadd9', 'Dsus4', 'Asus4', 'A7sus4', 'Am7', 'Dm7', 'Dsus2', 'Asus2', 'Esus4', 'Dmaj7', 'Cmaj7', 'Fmaj7', 'Gmaj7', 'Amaj7', 'Gsus2', 'D6/9', 'G6'],
      34: ['F'],
      35: ['Bm', 'Hm', 'B', 'H', 'F#m', 'Fm', 'Gm', 'Cm', 'Bb', 'Bsus2', 'C#m', 'F#', 'Bm7', 'F#m7']
    };
    completed.forEach(lid => {
      if (lessonChordMap[lid]) lessonChordMap[lid].forEach(c => known.add(c));
    });
    if (typeof window !== 'undefined' && Array.isArray(window.LESSONS_DATA)) {
      window.LESSONS_DATA.forEach(l => {
        if (completed.includes(l.id) && l.practiceWorkout && Array.isArray(l.practiceWorkout.chords)) {
          l.practiceWorkout.chords.forEach(c => known.add(c));
        }
      });
    }
    return known;
  },

  _getFilteredSongs(state = this._songsFilterState) {
    const isGod = this.isGod();
    const { completed } = this.getProgressData();
    const favs = new Set(this.getFavoriteSongIds());
    const knownChords = this.getUserKnownChordsSet();

    let list = this.SONGS_25.slice();
    const q = (state.query || '').toLowerCase().trim();
    if (q) {
      list = list.filter(s =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        (s.key && s.key.toLowerCase().includes(q)) ||
        (s.chords || []).some(c => c.toLowerCase().includes(q))
      );
    }
    if (state.difficulty && state.difficulty !== 'all') {
      list = list.filter(s => s.difficulty === state.difficulty);
    }
    switch (state.smart) {
      case 'czech':
        list = list.filter(s => this.isCzechSong(s));
        break;
      case 'intl':
        list = list.filter(s => !this.isCzechSong(s));
        break;
      case 'nocapo':
        list = list.filter(s => !s.capo || s.capo === 0);
        break;
      case 'capo':
        list = list.filter(s => s.capo > 0);
        break;
      case 'custom_rhythm':
        list = list.filter(s => !!s.customStrummingPattern);
        break;
      case 'favorites':
        list = list.filter(s => favs.has(s.id));
        break;
      case 'playable':
        list = list.filter(s => {
          if (s.missingSource) return false;
          if (isGod) return true;
          const unlocked = completed.includes(s.unlockLesson);
          const chordsOk = knownChords === null || (s.chords && s.chords.length > 0 && s.chords.every(c => knownChords.has(c)));
          return unlocked || chordsOk;
        });
        break;
    }
    return list;
  },

  setSongsSearchQuery(val) {
    this._songsFilterState.query = val || '';
    this._refreshSongsCatalogUI();
  },

  setSongsDifficultyFilter(diff) {
    this._songsFilterState.difficulty = diff || 'all';
    this._refreshSongsCatalogUI();
  },

  setSongsSmartFilter(smart) {
    this._songsFilterState.smart = smart || 'all';
    this._refreshSongsCatalogUI();
  },

  resetSongsFilters() {
    this._songsFilterState = { query: '', difficulty: 'all', smart: 'all' };
    const input = document.getElementById('songs-search-input');
    if (input) input.value = '';
    this._refreshSongsCatalogUI();
  },

  pickRandomSong() {
    const isGod = this.isGod();
    const { completed } = this.getProgressData();
    let pool = this._getFilteredSongs().filter(s => !s.missingSource && (isGod || completed.includes(s.unlockLesson)));
    if (pool.length === 0) {
      pool = this.SONGS_25.filter(s => !s.missingSource && (isGod || completed.includes(s.unlockLesson)));
    }
    if (pool.length === 0) {
      if (window.UI && typeof window.UI.showToast === 'function') {
        window.UI.showToast('Zatím nemáš odemčenou žádnou skladbu. Dokonči první lekce!', 'info');
      }
      return;
    }
    if (pool.length > 1 && this._lastRandomSongId) {
      const alt = pool.filter(s => s.id !== this._lastRandomSongId);
      if (alt.length > 0) pool = alt;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this._lastRandomSongId = chosen.id;
    this.showSongModal(chosen.id);
  },

  _renderSongsSmartFilterPills() {
    const favs = new Set(this.getFavoriteSongIds());
    const all = this.SONGS_25;
    const czechCount = all.filter(s => this.isCzechSong(s)).length;
    const intlCount = all.length - czechCount;
    const noCapoCount = all.filter(s => !s.capo || s.capo === 0).length;
    const capoCount = all.filter(s => s.capo > 0).length;
    const customCount = all.filter(s => !!s.customStrummingPattern).length;
    const favCount = all.filter(s => favs.has(s.id)).length;
    const active = this._songsFilterState.smart;

    const pills = [
      { id: 'all', label: 'Všechny typy' },
      { id: 'czech', label: `České táborovky (${czechCount})` },
      { id: 'intl', label: `Zahraniční (${intlCount})` },
      { id: 'nocapo', label: `Bez kapodastru (${noCapoCount})` },
      { id: 'capo', label: `S kapodastrem (${capoCount})` },
      { id: 'custom_rhythm', label: `Unikátní rytmus (${customCount})` },
      { id: 'favorites', label: `★ Oblíbené (${favCount})` },
      { id: 'playable', label: '✓ Umím zahrát' }
    ];

    return pills.map(p => `
      <button
        type="button"
        class="lessons-filter-btn ${active === p.id ? 'active' : ''}"
        style="font-size: 0.76rem; padding: 5px 10px;"
        onclick="App.setSongsSmartFilter('${p.id}')"
      >${p.label}</button>
    `).join('');
  },

  _renderSongsListHtml(filtered) {
    const isGod = this.isGod();
    const { completed } = this.getProgressData();
    const favs = new Set(this.getFavoriteSongIds());

    if (filtered.length === 0) {
      return `
        <div style="padding: 36px 20px; text-align: center; border: var(--hairline); background: var(--bg-canvas);">
          <div style="font-size: 1.05rem; font-weight: 600; color: var(--ink-primary); margin-bottom: 6px;">
            Žádná skladba neodpovídá zvoleným filtrům
          </div>
          <p style="font-size: 0.86rem; color: var(--ink-secondary); margin: 0 0 14px 0;">
            ${this._songsFilterState.smart === 'favorites'
              ? 'Zatím nemáš žádné oblíbené skladby — klikni na hvězdičku ☆ u libovolné písničky.'
              : 'Zkus změnit hledaný výraz nebo zrušit aktivní filtry.'
            }
          </p>
          <button type="button" class="btn btn-secondary btn-sm" onclick="App.resetSongsFilters()">Zrušit všechny filtry</button>
        </div>
      `;
    }

    return filtered.map(s => {
      const isUnlocked = isGod || completed.includes(s.unlockLesson);
      const isFav = favs.has(s.id);
      const sleeveColors = ['#C94722', '#2E8B57', '#B57C19', '#6D3B26', '#1B6E68'];
      const sleeveBg = isUnlocked ? sleeveColors[(s.id - 1) % sleeveColors.length] : '#3B3026';
      return `
        <div
          class="song-card ${isUnlocked ? 'unlocked' : 'locked'}"
          onclick="${isUnlocked ? `App.showSongModal(${s.id})` : `App.showSongUnlockPopup(${s.id})`}"
          style="cursor: pointer;"
        >
          <div class="vinyl-thumb" aria-hidden="true">
            <div class="vinyl-sleeve" style="background-color: ${sleeveBg};">${String(s.id).padStart(2, '0')}</div>
            <div class="vinyl-disc"></div>
          </div>
          <div style="min-width: 0;">
            <div class="song-title" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span>${s.title}</span>
              ${s.customStrummingPattern ? `<span class="tag-stamp" style="font-size: 0.64rem; padding: 1px 5px;" title="Skladba má vlastní ověřený rytmický vzor">★ Rytmus</span>` : ''}
            </div>
            <div class="song-artist">
              ${s.artist}${s.missingSource
                ? ' · Chybí ověřený zdroj'
                : ` · ${s.bpm} BPM${s.key ? ` · ${s.key}` : ''}${s.capo > 0 ? ` · Capo ${s.capo}` : ''}${s.timeSignature ? ` · ${s.timeSignature}` : ''} · ${s.difficulty}`
              }
            </div>
          </div>
          <div class="song-chords-inline">
            ${s.missingSource
              ? `<span class="tag-stamp">Čeká na ruční zadání</span>`
              : s.chords.map(c => {
                  const safeC = c.replace(/'/g, "\\'");
                  return isUnlocked
                    ? `<button type="button" class="tag-stamp" style="cursor: pointer;" title="Zobrazit hmat a přehrát ${c}" onclick="event.stopPropagation(); App.showSongModal(${s.id}, '${safeC}')">${c}</button>`
                    : `<button type="button" class="tag-stamp" style="cursor: pointer;" title="Přehrát akord ${c}" onclick="event.stopPropagation(); App.previewSongChordSound('${safeC}', ${s.capo || 0})">${c}</button>`;
                }).join('')
            }
          </div>
          <div class="song-actions-col">
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              style="padding: 4px 8px; font-size: 1rem; line-height: 1; color: ${isFav ? '#E5A932' : 'var(--ink-muted)'};"
              title="${isFav ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'}"
              aria-label="${isFav ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'}"
              onclick="event.stopPropagation(); App.toggleFavoriteSong(${s.id})"
            >${isFav ? '★' : '☆'}</button>
            ${s.missingSource
              ? `<button type="button" class="btn btn-secondary btn-sm" onclick="event.stopPropagation(); App.showSongModal(${s.id})">Detail</button>`
              : (isUnlocked
                ? `<button type="button" class="btn btn-secondary btn-sm" onclick="event.stopPropagation(); App.showSongModal(${s.id})">Akordy</button>
                   <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation(); App.launchSongPlayerById(${s.id})">Hrát →</button>`
                : `<span class="song-lock-badge">Po lekci ${s.unlockLesson}</span>`)
            }
          </div>
        </div>
      `;
    }).join('');
  },

  _refreshSongsCatalogUI() {
    const filtered = this._getFilteredSongs();
    const listEl = document.getElementById('songs-catalog-list');
    if (listEl) listEl.innerHTML = this._renderSongsListHtml(filtered);

    const smartEl = document.getElementById('songs-smart-pills');
    if (smartEl) smartEl.innerHTML = this._renderSongsSmartFilterPills();

    const diffWrap = document.getElementById('songs-diff-pills');
    if (diffWrap) {
      diffWrap.querySelectorAll('[data-diff]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-diff') === this._songsFilterState.difficulty);
      });
    }

    const matchEl = document.getElementById('songs-match-count');
    if (matchEl) {
      matchEl.textContent = filtered.length === this.SONGS_25.length
        ? `Zobrazeno všech ${this.SONGS_25.length} skladeb`
        : `Zobrazeno ${filtered.length} z ${this.SONGS_25.length} skladeb`;
    }
  },

  renderSongsCatalog(container, query = null, filterDiff = null) {
    if (query !== null) this._songsFilterState.query = query;
    if (filterDiff !== null) this._songsFilterState.difficulty = filterDiff;

    const isGod = this.isGod();
    const { completed } = this.getProgressData();
    const filtered = this._getFilteredSongs();
    const unlockedCount = isGod ? this.SONGS_25.length : this.SONGS_25.filter(s => completed.includes(s.unlockLesson)).length;
    const diff = this._songsFilterState.difficulty;

    container.innerHTML = `
      <div class="view-header">
        <div class="view-header-row">
          <h1>Repertoár skladeb</h1>
          <span class="view-count-meta">${unlockedCount} / ${this.SONGS_25.length} odemčeno</span>
        </div>
        <div style="display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-top: 6px;">
          <p class="view-subtitle" style="margin: 0;">
            ${isGod
              ? `Správcovský režim: všech ${this.SONGS_25.length} skladeb je odemčeno pro náhled akordů i herní dráhu.`
              : 'Skladby se odemykají podle dokončených lekcí a zvládnutých akordů.'
            }
          </p>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn btn-accent btn-sm" onclick="App.pickRandomSong()" title="Vybere náhodnou skladbu z aktuálního filtru">
              🎲 Náhodná píseň
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.showAllSongsUnlockScheduleModal()">
              Harmonogram odemykání
            </button>
          </div>
        </div>
      </div>

      <div class="songs-toolbar" style="margin-bottom: 10px;">
        <input
          type="text"
          id="songs-search-input"
          class="songs-search-input"
          placeholder="Hledat píseň, interpreta, tóninu nebo akord…"
          value="${this._songsFilterState.query.replace(/"/g, '&quot;')}"
          oninput="App.setSongsSearchQuery(this.value)"
        >
        <div class="songs-filter-pills" id="songs-diff-pills">
          <button type="button" data-diff="all" class="lessons-filter-btn ${diff === 'all' ? 'active' : ''}" onclick="App.setSongsDifficultyFilter('all')">Vše (${this.SONGS_25.length})</button>
          <button type="button" data-diff="Snadná" class="lessons-filter-btn ${diff === 'Snadná' ? 'active' : ''}" onclick="App.setSongsDifficultyFilter('Snadná')">Snadné</button>
          <button type="button" data-diff="Střední" class="lessons-filter-btn ${diff === 'Střední' ? 'active' : ''}" onclick="App.setSongsDifficultyFilter('Střední')">Střední</button>
          <button type="button" data-diff="Pokročilá" class="lessons-filter-btn ${diff === 'Pokročilá' ? 'active' : ''}" onclick="App.setSongsDifficultyFilter('Pokročilá')">Pokročilé</button>
        </div>
      </div>

      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 16px;">
        <div id="songs-smart-pills" style="display: flex; gap: 6px; flex-wrap: wrap;">
          ${this._renderSongsSmartFilterPills()}
        </div>
        <span id="songs-match-count" class="mono" style="font-size: 0.74rem; color: var(--ink-muted);">
          ${filtered.length === this.SONGS_25.length
            ? `Zobrazeno všech ${this.SONGS_25.length} skladeb`
            : `Zobrazeno ${filtered.length} z ${this.SONGS_25.length} skladeb`
          }
        </span>
      </div>

      <div id="songs-catalog-list" class="songs-catalog-list">
        ${this._renderSongsListHtml(filtered)}
      </div>

      <div id="song-modal-overlay" class="song-modal-overlay" style="display: none;" onclick="if(event.target === this) App.closeSongModal();">
        <div id="song-modal-content" class="song-modal-card" role="dialog" aria-modal="true" style="max-height: 90vh; overflow-y: auto;"></div>
      </div>
    `;
  },

  /**
   * Popup modal for locked songs explaining what lesson unlocks it.
   */
  showSongUnlockPopup(songId) {
    const song = this.SONGS_25.find(s => s.id === songId);
    if (!song) return;

    const lessonInfo = this.getLessonInfo(song.unlockLesson);
    const lessonTitle = lessonInfo ? lessonInfo.title : `Lekce ${song.unlockLesson}`;

    const content = `
      <div>
        <div class="mono" style="font-size: 0.74rem; color: var(--ink-muted); margin-bottom: 4px;">ZAMČENÁ SKLADBA · ${song.difficulty}</div>
        <h4 style="font-family: var(--font-display); font-size: 1.45rem; margin-bottom: 4px;">${song.title}</h4>
        <p style="font-size: 0.88rem; margin-bottom: 14px;">${song.artist} · ${song.bpm} BPM</p>

        <div style="padding: 12px; border: var(--hairline); background: var(--bg-canvas); margin-bottom: 14px;">
          <div class="mono" style="font-size: 0.72rem; color: var(--ink-muted); margin-bottom: 6px;">Potřebné akordy — klikni pro poslech</div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${song.chords.map(c => {
              const safeC = c.replace(/'/g, "\\'");
              return `<button type="button" class="tag-stamp is-accent" style="cursor: pointer;" onclick="App.previewSongChordSound('${safeC}', ${song.capo || 0})">${c}</button>`;
            }).join('')}
          </div>
        </div>

        <div style="padding: 12px; border: 1px solid var(--accent); background: var(--accent-tint);">
          <div class="mono" style="font-size: 0.72rem; color: var(--accent); margin-bottom: 4px;">Podmínka odemčení</div>
          <strong style="color: var(--ink-primary);">Dokonči lekci ${song.unlockLesson}: ${lessonTitle}</strong>
        </div>
      </div>
    `;

    if (window.UI && typeof window.UI.showModal === 'function') {
      window.UI.showModal('Odemčení skladby', content, [
        {
          text: `Přejít na lekci ${song.unlockLesson} →`,
          class: 'btn-primary',
          action: () => {
            if (window.UI) window.UI.hideModal();
            window.location.hash = `#/lesson/${song.unlockLesson}`;
          }
        },
        {
          text: 'Zavřít',
          class: 'btn-secondary',
          action: () => { if (window.UI) window.UI.hideModal(); }
        }
      ]);
    }
  },

  showAllSongsUnlockScheduleModal() {
    const isGod = this.isGod();
    const { completed } = this.getProgressData();

    const uniqueLessonIds = [...new Set(this.SONGS_25.map(s => s.unlockLesson))].sort((a, b) => a - b);
    const lessonGroups = uniqueLessonIds.map(lessonId => {
      const info = this.getLessonInfo(lessonId);
      return {
        lessonId,
        title: info ? `Lekce ${lessonId}: ${info.title}` : `Lekce ${lessonId}`
      };
    });

    const html = `
      <div style="max-height: 62vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;">
        <p style="font-size: 0.85rem; margin: 0;">Přehled všech ${this.SONGS_25.length} akustických skladeb podle lekce, která je odemkne.</p>
        ${lessonGroups.map(grp => {
          const songsInGrp = this.SONGS_25.filter(s => s.unlockLesson === grp.lessonId);
          const isLessonDone = isGod || completed.includes(grp.lessonId);
          return `
            <div style="border: var(--hairline); background: var(--bg-canvas); padding: 12px;">
              <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 8px; flex-wrap: wrap;">
                <strong style="color: var(--ink-primary); font-size: 0.9rem;">${grp.title}</strong>
                <span class="tag-stamp ${isLessonDone ? 'is-ok' : ''}">${isLessonDone ? 'Odemčeno' : 'Čeká'}</span>
              </div>
              <div style="display: flex; flex-direction: column; gap: 5px;">
                ${songsInGrp.map(s => `
                  <div style="display: flex; justify-content: space-between; gap: 8px; font-size: 0.82rem; color: var(--ink-secondary);">
                    <span><strong style="color: var(--ink-primary);">${s.title}</strong> · ${s.artist}${s.capo > 0 ? ` (Capo ${s.capo})` : ''}</span>
                    <span class="mono" style="font-size: 0.74rem;">${s.missingSource ? 'Chybí zdroj' : s.chords.join(' ')}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    if (window.UI && typeof window.UI.showModal === 'function') {
      window.UI.showModal(`Harmonogram odemykání (${this.SONGS_25.length} skladeb)`, html, [
        { text: 'Zavřít', class: 'btn-primary', action: () => { if (window.UI) window.UI.hideModal(); } }
      ]);
    }
  },

  _inspectedSongChord: null,
  _songModalTransposeState: { songId: null, keyShift: 0, capo: 0, easyF: false },

  _getActiveModalSong(songId) {
    const orig = this.SONGS_25.find(s => s.id === songId);
    if (!orig) return null;
    if (
      typeof Transposer !== 'undefined' &&
      this._songModalTransposeState &&
      this._songModalTransposeState.songId === orig.id
    ) {
      return Transposer.buildTransposedSong(orig, this._songModalTransposeState);
    }
    return orig;
  },

  showSongModal(songId, initialChord = null) {
    const orig = this.SONGS_25.find(s => s.id === songId);
    if (!orig) return;
    const overlay = document.getElementById('song-modal-overlay');
    if (!overlay) return;

    this._inspectedSongChord = null;
    this._songModalTransposeState = {
      songId: orig.id,
      keyShift: 0,
      capo: Math.max(0, parseInt(orig.capo, 10) || 0),
      easyF: false
    };

    this._renderSongModalContent(orig.id, initialChord);
    overlay.style.display = 'flex';
  },

  _renderSongModalContent(songId, initialChord = null) {
    const orig = this.SONGS_25.find(s => s.id === songId);
    const content = document.getElementById('song-modal-content');
    if (!orig || !content) return;

    const song = this._getActiveModalSong(songId) || orig;
    const st = this._songModalTransposeState;
    const origCapo = Math.max(0, parseInt(orig.capo, 10) || 0);
    const hasTransposer = typeof Transposer !== 'undefined' && !orig.missingSource && Array.isArray(orig.chords) && orig.chords.length > 0;
    const plan = hasTransposer ? Transposer.findBestCapoPlan(orig) : null;
    const activeBarre = hasTransposer ? Transposer.getBarreChords(song.chords) : [];
    const origBarre = plan ? plan.origBarre : [];
    const isNoBarreActive = Boolean(
      plan && !plan.alreadyEasy &&
      st.keyShift === 0 &&
      st.capo === plan.bestCapo &&
      Boolean(st.easyF) === Boolean(plan.easyF)
    );
    const isModified = Boolean(song._isTransposed);

    const keyShiftLabel = st.keyShift === 0
      ? 'Originál'
      : (st.keyShift > 0 ? `+${st.keyShift} půlt.` : `${st.keyShift} půlt.`);

    let transposeStatusHtml = '';
    if (hasTransposer) {
      if (isNoBarreActive && plan) {
        const easyNote = plan.easyF ? ' + otevřený Fmaj7 místo F' : '';
        transposeStatusHtml = plan.eliminatedAll
          ? `<div class="song-transpose-status is-ok">✓ Zjednodušeno bez barré: <strong>Capo ${plan.bestCapo}</strong>${easyNote} — původní znějící tónina <strong>${song.key || ''}</strong> zachována.</div>`
          : `<div class="song-transpose-status is-info">Capo ${plan.bestCapo} snížil počet barré z ${origBarre.length} na ${activeBarre.length} (${activeBarre.join(', ')}).</div>`;
      } else if (isModified) {
        transposeStatusHtml = `<div class="song-transpose-status is-info">Upraveno pro cvičení: <strong>${song.key || ''}</strong> · ${song.capo > 0 ? `Capo ${song.capo}` : 'Bez kapodastru'} · ${activeBarre.length === 0 ? '0 barré' : `barré: ${activeBarre.join(', ')}`} <span style="opacity: 0.78;">(původní záznam zůstává nezměněn)</span></div>`;
      } else if (origBarre.length === 0) {
        transposeStatusHtml = `<div class="song-transpose-status is-ok">✓ Skladba je již v originále bez barré — tóninu nebo kapodastr si můžeš volně upravit podle hlasu.</div>`;
      } else if (plan && plan.eliminatedAll) {
        const hint = plan.easyF
          ? `Capo ${plan.bestCapo} + F → Fmaj7`
          : `Capo ${plan.bestCapo}. pražec`;
        transposeStatusHtml = `<div class="song-transpose-status">Obsahuje barré (${origBarre.join(', ')}). Klikni na <strong>✨ Bez barré</strong> pro otevřené akordy (${hint}).</div>`;
      } else {
        transposeStatusHtml = `<div class="song-transpose-status">Obsahuje barré (${origBarre.join(', ')}). Zkus <strong>✨ Bez barré</strong> nebo uprav tóninu a kapodastr.</div>`;
      }
    }

    const metaParts = [
      `SKLADBA ${String(song.id).padStart(2, '0')}`,
      song.difficulty,
      song.bpm ? `${song.bpm} BPM` : null,
      song.key ? `Tónina ${song.key}${st.keyShift !== 0 ? ` (${keyShiftLabel})` : ''}` : null,
      song.timeSignature ? `Takt ${song.timeSignature}` : null,
      song.capo > 0 ? `Capo ${song.capo}. pražec` : 'Bez kapodastru'
    ].filter(Boolean).join(' · ');

    content.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-bottom: 14px; margin-bottom: 16px; border-bottom: var(--rule-strong);">
        <div>
          <div class="mono" id="song-modal-meta" style="font-size: 0.74rem; color: var(--ink-muted);">${metaParts}</div>
          <h2 style="font-size: 1.75rem; margin-top: 4px;">${song.title}${isModified ? ' <span class="tag-stamp is-ok" style="font-size: 0.68rem; vertical-align: middle;">Upraveno</span>' : ''}</h2>
          <div style="font-size: 0.92rem; color: var(--ink-secondary);">${song.artist} · Akustická kytara</div>
        </div>
        <button type="button" class="modal-close-btn" onclick="App.closeSongModal()" aria-label="Zavřít">✕</button>
      </div>

      ${song.missingSource ? `
        <div style="margin-bottom: 16px; padding: 14px; border: 1px solid var(--accent); background: var(--accent-tint); font-size: 0.88rem; line-height: 1.55;">
          <div class="mono" style="font-size: 0.72rem; color: var(--accent); margin-bottom: 6px;">CHYBÍ OVĚŘENÝ ZDROJ</div>
          ${song.missingReason || 'Skladba nebyla nalezena v povolených zdrojích a čeká na ruční zadání.'}
        </div>
      ` : `
        ${hasTransposer ? `
          <div class="song-transpose-bar" id="song-transpose-bar">
            <div class="song-transpose-controls">
              <div class="song-transpose-group" role="group" aria-label="Transpozice tóniny">
                <span class="song-transpose-label">Tónina</span>
                <button type="button" class="btn btn-sm btn-secondary" id="song-transpose-down" onclick="App.shiftSongModalKey(-1)" ${st.keyShift <= -6 ? 'disabled' : ''} title="Posunout o půltón níž">−1</button>
                <span class="song-transpose-val mono" id="song-transpose-key-val">${keyShiftLabel}</span>
                <button type="button" class="btn btn-sm btn-secondary" id="song-transpose-up" onclick="App.shiftSongModalKey(1)" ${st.keyShift >= 6 ? 'disabled' : ''} title="Posunout o půltón výš">+1</button>
              </div>

              <div class="song-transpose-group" role="group" aria-label="Kapodastr kalkulačka">
                <span class="song-transpose-label">Capo</span>
                <button type="button" class="btn btn-sm btn-secondary" id="song-capo-down" onclick="App.shiftSongModalCapo(-1)" ${st.capo <= 0 ? 'disabled' : ''} title="Snížit kapodastr (zachová znějící tóninu)">−</button>
                <span class="song-transpose-val mono" id="song-transpose-capo-val">${st.capo === 0 ? 'Bez' : `${st.capo}. pražec`}</span>
                <button type="button" class="btn btn-sm btn-secondary" id="song-capo-up" onclick="App.shiftSongModalCapo(1)" ${st.capo >= 7 ? 'disabled' : ''} title="Zvýšit kapodastr (zachová znějící tóninu)">+</button>
              </div>

              <div class="song-transpose-group">
                ${origBarre.length > 0 ? `
                  <button type="button" class="btn btn-sm ${isNoBarreActive ? 'btn-accent' : 'btn-secondary'}" id="song-nobarre-btn" onclick="App.toggleSongModalNoBarre()" title="Najde kapodastr / otevřené akordy bez barré při zachování tóniny">
                    ${isNoBarreActive ? '✓ Bez barré aktivní' : '✨ Zjednodušit bez barré'}
                  </button>
                ` : ''}
                ${isModified ? `
                  <button type="button" class="btn btn-sm btn-ghost" id="song-transpose-reset" onclick="App.resetSongModalTranspose()" title="Vrátit původní ověřené akordy a kapodastr">↺ Originál</button>
                ` : ''}
              </div>
            </div>
            ${transposeStatusHtml}
          </div>
        ` : ''}

        <div style="margin-bottom: 16px; padding: 12px; border: var(--hairline); background: var(--bg-canvas);">
          <div class="mono" style="font-size: 0.72rem; color: var(--ink-muted); margin-bottom: 8px;">Použité akordy${song.capo > 0 ? ` (tvary s Capo ${song.capo})` : ''} — klikni na akord pro hmat a zvuk</div>
          <div id="song-modal-chord-pills" style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${song.chords.map(c => {
              const safeC = c.replace(/'/g, "\\'");
              const isB = hasTransposer && Transposer.isBarreChord(c);
              return `<button type="button" class="tag-stamp is-accent${isB ? ' is-barre' : ''}" data-song-chord="${c}" style="cursor: pointer; transition: transform 0.12s ease;" title="${isB ? 'Barré / náročnější hmat — klikni pro diagram' : 'Otevřený akord — klikni pro diagram'}" onclick="App.inspectSongChord(${song.id}, '${safeC}')">${c}${isB ? ' <span class="barre-dot" aria-label="barré">B</span>' : ''}</button>`;
            }).join('')}
          </div>
          <div id="song-chord-inspector" style="display: none; margin-top: 12px;"></div>
          ${song.strummingNotation ? `<div style="margin-top: 10px; font-size: 0.82rem; color: var(--ink-secondary);"><strong>Rytmus${song.customStrummingPattern ? ' (unikátní originální vzor)' : ''}:</strong> ${song.strummingNotation}</div>` : ''}
          ${song.arrangementNote ? `<div style="margin-top: 6px; font-size: 0.82rem; color: var(--ink-secondary);"><strong>Akustická úprava:</strong> ${song.arrangementNote}</div>` : ''}
        </div>
      `}

      <div style="margin-bottom: 18px;">
        <div class="mono" style="font-size: 0.72rem; color: var(--ink-muted); margin-bottom: 6px;">Akordový průběh podle sekcí${isModified ? ' (transponováno)' : ''}</div>
        <pre id="song-modal-lyrics" style="background: var(--bg-canvas); border: var(--hairline); padding: 16px; color: var(--ink-primary); font-family: var(--font-mono); font-size: 0.86rem; line-height: 1.7; white-space: pre-wrap; margin: 0;">${song.lyrics}</pre>
      </div>

      <div style="margin-bottom: 16px; padding: 10px 12px; border: var(--hairline); background: var(--bg-canvas); font-size: 0.78rem; color: var(--ink-secondary); display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;">
        <div>
          <span class="mono" style="color: var(--ink-muted);">Zdroj:</span>
          ${orig.sourceUrl
            ? `<a href="${orig.sourceUrl}" target="_blank" rel="noopener noreferrer" style="color: var(--accent); text-decoration: underline;">${orig.sourceUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)}</a>`
            : '<span>Chybí ověřený zdroj</span>'
          }
          ${orig.metadataSourceUrl
            ? ` · <a href="${orig.metadataSourceUrl}" target="_blank" rel="noopener noreferrer" style="color: var(--ink-secondary); text-decoration: underline;">BPM/Metadata</a>`
            : ''
          }
        </div>
        <span class="tag-stamp ${orig.verified ? 'is-ok' : ''}">${orig.verified ? 'Ručně ověřeno' : 'Čeká na ruční kontrolu'}</span>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 14px; border-top: var(--hairline); flex-wrap: wrap;">
        ${(() => {
          const isFav = this.getFavoriteSongIds().includes(orig.id);
          return `<button type="button" id="song-modal-fav-btn-${orig.id}" class="btn ${isFav ? 'btn-accent' : 'btn-secondary'} btn-sm" onclick="App.toggleFavoriteSong(${orig.id})">${isFav ? '★ V oblíbených' : '☆ Oblíbená'}</button>`;
        })()}
        <div style="display: flex; gap: 8px;">
          <button type="button" class="btn btn-secondary" onclick="App.closeSongModal()">Zavřít</button>
          ${orig.missingSource ? '' : `<button type="button" class="btn btn-primary" onclick="App.playSongFromModal(${orig.id})">${isModified ? 'Hrát upravenou verzi →' : 'Hrát na dráze →'}</button>`}
        </div>
      </div>
    `;

    if (initialChord && !orig.missingSource) {
      const targetChord = song.chords.includes(initialChord) ? initialChord : song.chords[0];
      if (targetChord) this.inspectSongChord(orig.id, targetChord);
    }
  },

  shiftSongModalKey(delta) {
    const st = this._songModalTransposeState;
    if (!st || st.songId == null) return;
    const next = Math.max(-6, Math.min(6, (st.keyShift || 0) + (parseInt(delta, 10) || 0)));
    if (next === st.keyShift) return;
    st.keyShift = next;
    st.easyF = false;
    this._inspectedSongChord = null;
    this._renderSongModalContent(st.songId);
  },

  shiftSongModalCapo(delta) {
    const st = this._songModalTransposeState;
    if (!st || st.songId == null) return;
    const next = Math.max(0, Math.min(7, (st.capo || 0) + (parseInt(delta, 10) || 0)));
    if (next === st.capo) return;
    st.capo = next;
    st.easyF = false;
    this._inspectedSongChord = null;
    this._renderSongModalContent(st.songId);
  },

  toggleSongModalNoBarre() {
    const st = this._songModalTransposeState;
    if (!st || st.songId == null || typeof Transposer === 'undefined') return;
    const orig = this.SONGS_25.find(s => s.id === st.songId);
    if (!orig) return;
    const plan = Transposer.findBestCapoPlan(orig);
    if (!plan || plan.alreadyEasy) return;

    const alreadyActive = (st.keyShift === 0 && st.capo === plan.bestCapo && Boolean(st.easyF) === Boolean(plan.easyF));
    if (alreadyActive) {
      this.resetSongModalTranspose();
      return;
    }

    st.keyShift = 0;
    st.capo = plan.bestCapo;
    st.easyF = Boolean(plan.easyF);
    this._inspectedSongChord = null;
    this._renderSongModalContent(orig.id);
  },

  resetSongModalTranspose() {
    const st = this._songModalTransposeState;
    if (!st || st.songId == null) return;
    const orig = this.SONGS_25.find(s => s.id === st.songId);
    if (!orig) return;
    st.keyShift = 0;
    st.capo = Math.max(0, parseInt(orig.capo, 10) || 0);
    st.easyF = false;
    this._inspectedSongChord = null;
    this._renderSongModalContent(orig.id);
  },

  inspectSongChord(songId, chordName) {
    const song = this._getActiveModalSong(songId);
    const panel = document.getElementById('song-chord-inspector');
    if (!song || !panel) return;

    // Toggle off if clicking the same active chord again (still replay sound if preferred? Better: collapse on 2nd click)
    if (this._inspectedSongChord === chordName && panel.style.display !== 'none') {
      this.closeSongChordInspector();
      return;
    }

    this._inspectedSongChord = chordName;
    const capo = Math.max(0, parseInt(song.capo, 10) || 0);
    const shapeOverride = (song.chordVoicings && Array.isArray(song.chordVoicings[chordName]))
      ? song.chordVoicings[chordName]
      : null;
    const chordData = (typeof Practice !== 'undefined' && typeof Practice.getChordData === 'function')
      ? Practice.getChordData(chordName, shapeOverride)
      : null;

    // Highlight active pill
    const pillsWrap = document.getElementById('song-modal-chord-pills');
    if (pillsWrap) {
      pillsWrap.querySelectorAll('[data-song-chord]').forEach(btn => {
        const isSel = btn.getAttribute('data-song-chord') === chordName;
        btn.style.background = isSel ? 'var(--accent)' : '';
        btn.style.color = isSel ? '#FFFBF4' : '';
        btn.style.borderColor = isSel ? 'var(--accent)' : '';
      });
    }

    const safeC = chordName.replace(/'/g, "\\'");
    const svgHtml = (chordData && typeof Practice !== 'undefined' && typeof Practice.renderFretboardSvg === 'function')
      ? Practice.renderFretboardSvg(chordData, { capo, shapeOverride, width: 420, height: 215 })
      : '';

    panel.innerHTML = `
      <div style="border: 1px solid var(--accent); background: var(--bg-surface, var(--bg-canvas)); padding: 14px; border-radius: 6px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
          <div>
            <div style="display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 1.25rem; color: var(--ink-primary);">${chordName}</strong>
              <span style="font-size: 0.84rem; color: var(--ink-secondary);">${chordData ? chordData.fullName : chordName}</span>
              ${capo > 0 ? `<span class="tag-stamp">Capo ${capo} (+${capo} půltóny)</span>` : ''}
            </div>
            ${chordData && chordData.tip ? `<p style="font-size: 0.8rem; color: var(--ink-secondary); margin: 4px 0 0 0;">${chordData.tip}</p>` : ''}
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
            <button type="button" class="btn btn-accent btn-sm" onclick="App.playSongModalChord(${song.id}, '${safeC}')">🔊 Přehrát</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.arpeggiateSongModalChord(${song.id}, '${safeC}')">Vybrnkat</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="App.closeSongChordInspector()" aria-label="Skrýt náhled akordu">✕</button>
          </div>
        </div>
        ${svgHtml ? `
          <div class="fretboard-plate" style="padding: 10px; text-align: center; background: #F6ECD8; border-radius: 6px;">
            ${svgHtml}
          </div>
          <div style="display: flex; gap: 14px; flex-wrap: wrap; font-size: 0.74rem; color: var(--ink-muted); margin-top: 8px;">
            <span><strong style="color: #C94722;">●</strong> Pražec (číslo prstu)</span>
            <span><strong style="color: #2E8B57;">○</strong> Otevřená struna</span>
            <span><strong style="color: #C83C34;">×</strong> Tlumená struna</span>
            <span>Kliknutím na jednotlivou strunu ji vybrnkneš.</span>
          </div>
        ` : ''}
      </div>
    `;
    panel.style.display = 'block';

    this.playSongModalChord(song.id, chordName);
  },

  closeSongChordInspector() {
    this._inspectedSongChord = null;
    const panel = document.getElementById('song-chord-inspector');
    if (panel) {
      panel.style.display = 'none';
      panel.innerHTML = '';
    }
    const pillsWrap = document.getElementById('song-modal-chord-pills');
    if (pillsWrap) {
      pillsWrap.querySelectorAll('[data-song-chord]').forEach(btn => {
        btn.style.background = '';
        btn.style.color = '';
        btn.style.borderColor = '';
      });
    }
  },

  playSongModalChord(songId, chordName) {
    const song = this._getActiveModalSong(songId);
    const capo = song ? Math.max(0, parseInt(song.capo, 10) || 0) : 0;
    const shapeOverride = (song && song.chordVoicings && Array.isArray(song.chordVoicings[chordName]))
      ? song.chordVoicings[chordName]
      : undefined;
    if (typeof AudioSynth !== 'undefined') {
      AudioSynth.playChord(chordName, { duration: 1.6, velocity: 0.58, capo, shapeOverride });
    }
  },

  arpeggiateSongModalChord(songId, chordName) {
    const song = this._getActiveModalSong(songId);
    const capo = song ? Math.max(0, parseInt(song.capo, 10) || 0) : 0;
    const shapeOverride = (song && song.chordVoicings && Array.isArray(song.chordVoicings[chordName]))
      ? song.chordVoicings[chordName]
      : undefined;
    if (typeof AudioSynth !== 'undefined') {
      AudioSynth.arpeggiateChord(chordName, {
        pattern: 'full',
        capo,
        shapeOverride,
        onPluck: (strNum) => {
          if (typeof Practice !== 'undefined' && typeof Practice.flashPluckingString === 'function') {
            Practice.flashPluckingString(strNum);
          }
        }
      });
    }
  },

  previewSongChordSound(chordName, capo = 0) {
    if (typeof AudioSynth !== 'undefined') {
      AudioSynth.playChord(chordName, { duration: 1.5, velocity: 0.58, capo: Math.max(0, parseInt(capo, 10) || 0) });
    }
  },

  /**
   * Close the chord/lyrics preview and start the interactive note-highway player.
   * Uses the active transposed/capo song copy if modified in the modal.
   * @param {number} songId
   */
  playSongFromModal(songId) {
    const activeSong = this._getActiveModalSong(songId);
    this.closeSongModal();
    if (activeSong) {
      this.launchSongPlayer(activeSong);
    } else {
      this.launchSongPlayerById(songId);
    }
  },

  closeSongModal() {
    const overlay = document.getElementById('song-modal-overlay');
    if (overlay) overlay.style.display = 'none';
  },


  /* ==========================================================================
     PHASE 2: INTERACTIVE SONG PLAYER / NOTE HIGHWAY CONTROLS
     ========================================================================== */

  _currentPlayingSong: null,
  _playerMetronomeEnabled: true,

  launchSongPlayerById(songId) {
    const sId = parseInt(songId, 10);
    const song = this.SONGS_25.find(s => s.id === sId);
    if (!song) return;
    this.launchSongPlayer(song);
  },

  launchSongPlayer(song) {
    if (!song || song.missingSource || !song.chords || song.chords.length === 0) {
      if (song && song.id) this.showSongModal(song.id);
      return;
    }
    this._currentPlayingSong = song;
    const overlay = document.getElementById('song-player-overlay');
    const stage = document.getElementById('song-player-stage');
    const resultsOverlay = document.getElementById('player-results-overlay');

    if (!overlay || !stage) return;

    // Set header info
    const titleEl = document.getElementById('player-song-title');
    const subEl = document.getElementById('player-song-sub');
    if (titleEl) titleEl.textContent = song.title;
    if (subEl) {
      if (song.isTransitionWorkout) {
        subEl.textContent = `${song.artist} • ${song.bpm} BPM • Střídání: ${song.chordA} ⇄ ${song.chordB}`;
      } else {
        const uniqueChords = song.chords ? [...new Set(song.chords)] : [];
        const capoStr = song.capo > 0 ? ` • Capo ${song.capo}` : '';
        const keyStr = song.key ? ` • ${song.key}` : '';
        const transStr = song._isTransposed ? ' • upraveno' : '';
        subEl.textContent = `${song.artist} • ${song.bpm} BPM${keyStr}${capoStr}${transStr} • Akordy: ${uniqueChords.join(', ')}`;
      }
    }

    // Set active tempo and highlight matching tempo button
    const activeTempo = (song.initialTempo !== undefined) ? String(song.initialTempo) : '1.0';
    SongPlayer.setTempo(parseFloat(activeTempo));
    document.querySelectorAll('.tempo-btn').forEach(btn => {
      const isDefault = btn.getAttribute('data-tempo') === activeTempo;
      btn.classList.toggle('active', isDefault);
      btn.classList.toggle('btn-primary', isDefault);
      btn.classList.toggle('btn-ghost', !isDefault);
    });

    const pauseBtn = document.getElementById('player-pause-btn');
    if (pauseBtn) pauseBtn.textContent = '⏸ Pozastavit';

    const patternSelect = document.getElementById('player-pattern-select');
    if (patternSelect) {
      const existingCustomOpt = patternSelect.querySelector('option[value="song_custom"]');
      if (existingCustomOpt) existingCustomOpt.remove();
      if (song.customStrummingPattern) {
        const opt = document.createElement('option');
        opt.value = 'song_custom';
        opt.textContent = `★ ${song.customStrummingPattern.name}`;
        patternSelect.insertBefore(opt, patternSelect.firstChild);
        patternSelect.value = 'song_custom';
      } else {
        patternSelect.value = song.strummingPattern || 'camp';
      }
    }

    if (resultsOverlay) resultsOverlay.style.display = 'none';

    // Show overlay FIRST so getBoundingClientRect() returns valid non-zero dimensions
    overlay.style.display = 'flex';

    // Clear stage and init canvas
    stage.innerHTML = '';
    SongPlayer.initCanvas(stage);
    SongPlayer.resizeCanvas();
    requestAnimationFrame(() => SongPlayer.resizeCanvas());

    // Release Tuner microphone if it was running
    if (typeof Tuner !== 'undefined' && typeof Tuner.stopMic === 'function') {
      Tuner.stopMic();
    }

    // Bind SongPlayer mic state callback
    if (typeof SongPlayer !== 'undefined' && typeof SongPlayer.setOnMicStateChange === 'function') {
      SongPlayer.setOnMicStateChange((st) => this.updatePlayerMicUI(st));
    }
    this.updatePlayerMicUI({ running: SongPlayer.isMicEnabled ? SongPlayer.isMicEnabled() : false, starting: false });

    // Start playback
    SongPlayer.startSong(song, (result) => {
      this.showSongPlayerResults(result);
    });
  },

  async togglePlayerMic() {
    if (typeof SongPlayer === 'undefined' || typeof SongPlayer.toggleMicrophone !== 'function') return;
    const btn = document.getElementById('player-mic-toggle');
    if (btn) btn.disabled = true;
    this.updatePlayerMicUI({ running: false, starting: true });
    try {
      const active = await SongPlayer.toggleMicrophone();
      this.updatePlayerMicUI({ running: active, starting: false });
      if (active && window.UI && typeof window.UI.showToast === 'function') {
        window.UI.showToast('🎤 Živá kytara zapnuta! Hraj akordy v rytmu a sleduj šipky ↓ / ↑.', 'success');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  updatePlayerMicUI(state = {}) {
    const btn = document.getElementById('player-mic-toggle');
    const lbl = document.getElementById('player-mic-label');
    const keysLegend = document.getElementById('player-keys-legend');
    const micBar = document.getElementById('player-mic-bar');

    const running = !!state.running;
    const starting = !!state.starting;

    if (btn) {
      btn.classList.toggle('is-live', running);
      btn.classList.toggle('is-loading', starting);
    }
    if (lbl) {
      lbl.textContent = starting ? 'Spouštím…' : (running ? 'Mikrofon: Živě' : 'Mikrofon: Vypnuto');
    }
    if (keysLegend) keysLegend.style.display = running ? 'none' : 'flex';
    if (micBar) micBar.style.display = running ? 'flex' : 'none';

    if (state.error && window.UI && typeof window.UI.showToast === 'function') {
      window.UI.showToast(state.error, 'error');
    }
  },

  setPlayerMicLatency(val) {
    const ms = parseInt(val, 10) || 0;
    if (typeof SongPlayer !== 'undefined' && typeof SongPlayer.setMicLatency === 'function') {
      SongPlayer.setMicLatency(ms);
    }
    const lbl = document.getElementById('player-mic-latency-val');
    if (lbl) lbl.textContent = `${ms} ms`;
  },

  setPlayerStrictDirection(strict) {
    if (typeof SongPlayer !== 'undefined' && typeof SongPlayer.setStrictDirection === 'function') {
      SongPlayer.setStrictDirection(!!strict);
    }
  },

  closeSongPlayer() {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    SongPlayer.stopSong();
    SongPlayer.destroy();
    const overlay = document.getElementById('song-player-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  togglePlayerPause() {
    const isPaused = SongPlayer.pauseSong();
    const pauseBtn = document.getElementById('player-pause-btn');
    if (pauseBtn) {
      pauseBtn.textContent = isPaused ? '▶ Pokračovat' : '⏸ Pozastavit';
    }
  },

  restartSongPlayer() {
    const resultsOverlay = document.getElementById('player-results-overlay');
    if (resultsOverlay) resultsOverlay.style.display = 'none';

    if (this._currentPlayingSong) {
      const pauseBtn = document.getElementById('player-pause-btn');
      if (pauseBtn) pauseBtn.textContent = '⏸ Pozastavit';

      SongPlayer.startSong(this._currentPlayingSong, (result) => {
        this.showSongPlayerResults(result);
      });
    }
  },

  setPlayerTempo(tempo, btnEl) {
    SongPlayer.setTempo(tempo);
    document.querySelectorAll('.tempo-btn').forEach(b => {
      b.classList.remove('active', 'btn-primary');
      b.classList.add('btn-ghost');
    });
    if (btnEl) {
      btnEl.classList.add('active', 'btn-primary');
      btnEl.classList.remove('btn-ghost');
    }
  },

  togglePlayerMetronome() {
    this._playerMetronomeEnabled = !this._playerMetronomeEnabled;
    SongPlayer.setMetronome(this._playerMetronomeEnabled);
    const label = document.getElementById('player-metro-label');
    if (label) {
      label.textContent = `Metronom: ${this._playerMetronomeEnabled ? 'Zapnuto' : 'Vypnuto'}`;
    }
  },

  togglePlayerAudio() {
    if (typeof AudioSynth !== 'undefined') {
      const isMuted = AudioSynth.toggleMute();
      const label = document.getElementById('player-audio-label');
      if (label) {
        label.textContent = isMuted ? 'Zvuk: Vypnuto' : 'Zvuk: Zapnuto';
      }
    }
  },

  setPlayerStrummingPattern(patternId) {
    if (typeof SongPlayer !== 'undefined') {
      SongPlayer.setStrummingPattern(patternId);
    }
  },

  togglePlayerFullscreen() {
    const overlay = document.getElementById('song-player-overlay');
    const lbl = document.getElementById('player-fs-label');
    if (!document.fullscreenElement) {
      if (overlay && overlay.requestFullscreen) {
        overlay.requestFullscreen().catch(() => {});
      } else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      if (lbl) lbl.textContent = 'Ukončit celé';
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      if (lbl) lbl.textContent = 'Celá obrazovka';
    }
    setTimeout(() => {
      if (typeof SongPlayer !== 'undefined') SongPlayer.resizeCanvas();
    }, 150);
  },

  showSongPlayerResults(result) {
    this._lastSongResult = result;
    const resultsOverlay = document.getElementById('player-results-overlay');
    if (!resultsOverlay) return;

    // Calculate XP: base points for playing + accuracy bonus
    const baseXP = Math.min(250, Math.round(result.score / 15));
    const accuracyBonus = result.accuracy >= 90 ? 150 : (result.accuracy >= 70 ? 80 : 30);
    const totalEarnedXP = Math.max(50, baseXP + accuracyBonus);

    // Add XP to player's profile!
    if (window.Progress && typeof window.Progress.addXP === 'function') {
      window.Progress.addXP(totalEarnedXP);
    }

    // Populate Results UI Header & Song Name
    const titleEl = document.getElementById('results-song-name');
    if (titleEl) titleEl.textContent = `${result.song.title} (${result.song.artist})`;

    // Circular Accuracy Gauge Update
    const gaugePct = document.getElementById('results-accuracy-gauge-pct');
    if (gaugePct) gaugePct.textContent = `${result.accuracy}%`;

    const gaugeRing = document.getElementById('results-accuracy-ring');
    if (gaugeRing) {
      const circumference = 364.4;
      const offset = circumference * (1 - result.accuracy / 100);
      gaugeRing.style.strokeDashoffset = String(offset);

      if (result.accuracy >= 90) gaugeRing.style.stroke = '#6ED49B';
      else if (result.accuracy >= 75) gaugeRing.style.stroke = '#E5A932';
      else if (result.accuracy >= 50) gaugeRing.style.stroke = '#F28558';
      else gaugeRing.style.stroke = '#F48882';
    }

    const starsEl = document.getElementById('results-stars');
    const gradeTitleEl = document.getElementById('results-grade-title');
    const gradeDescEl = document.getElementById('results-grade-desc');

    if (result.accuracy >= 90) {
      if (starsEl) starsEl.textContent = '★★★';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Výborně';
      if (gradeDescEl) gradeDescEl.textContent = 'Stabilní tempo a čisté přechody mezi akordy.';
    } else if (result.accuracy >= 75) {
      if (starsEl) starsEl.textContent = '★★☆';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Dobrá práce';
      if (gradeDescEl) gradeDescEl.textContent = 'Rytmus drží pohromadě, zbývá doladit několik přechodů.';
    } else if (result.accuracy >= 50) {
      if (starsEl) starsEl.textContent = '★☆☆';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Solidní základ';
      if (gradeDescEl) gradeDescEl.textContent = 'Akordy sedí, další opakování přidá jistotu v tempu.';
    } else {
      if (starsEl) starsEl.textContent = '☆☆☆';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Zkus pomalejší tempo';
      if (gradeDescEl) gradeDescEl.textContent = 'Přepni na 0.75× a soustřeď se na včasný dopad prstů.';
    }

    const strengthsEl = document.getElementById('results-strengths-list');
    const weaknessesEl = document.getElementById('results-weaknesses-list');

    const breakdown = result.chordBreakdown || [];
    const strongChords = breakdown.filter(c => c.accuracy >= 80);
    const weakChords = breakdown.filter(c => c.accuracy < 80 || c.miss > 0);

    if (strengthsEl) {
      let sHtml = '';
      if (strongChords.length > 0) {
        sHtml += `<li><strong>Zvládnuté akordy:</strong> ${strongChords.map(c => `<code>${c.chord}</code> (${c.accuracy} %)`).join(', ')}</li>`;
      }
      if (result.perfectCount > 0) {
        sHtml += `<li><strong>Přesné načasování:</strong> ${result.perfectCount} úderů na dobu.</li>`;
      }
      if (result.maxCombo >= 4) {
        sHtml += `<li><strong>Plynulost:</strong> Série ${result.maxCombo} úderů v tempu bez přerušení.</li>`;
      }
      if (result.directionAccuracy != null && result.directionAccuracy >= 75) {
        sHtml += `<li><span style="color: #34d399; font-weight: 800;">✓</span> <div><strong>Směr úderů (↓ / ↑):</strong> ${result.directionAccuracy} % správně rozpoznaných úderů (${result.rightDirCount}/${result.dirEvaluatedCount}).</div></li>`;
      }
      if (!sHtml) {
        sHtml = `<li><strong>Dokončeno:</strong> Skladba dohrána až do konce.</li>`;
      }
      strengthsEl.innerHTML = sHtml;
    }

    if (weaknessesEl) {
      let wHtml = '';
      if (result.wrongChordCount > 0) {
        wHtml += `<li><span style="color: #f87171; font-weight: 800;">🎸</span> <div><strong>Čistota akordů:</strong> ${result.wrongChordCount}× byl zachycen jiný nebo nečistý akord. Zkontroluj prsty v Atlasu akordů nebo v Ladičce (režim Akordy).</div></li>`;
      }
      if (result.wrongDirCount > 0) {
        wHtml += `<li><span style="color: #fbbf24; font-weight: 800;">↕️</span> <div><strong>Směr pravé ruky:</strong> ${result.wrongDirCount}× úder opačným směrem (↓ / ↑). Hlídej kyvadlový pohyb zápěstí.</div></li>`;
      }
      if (weakChords.length > 0) {
        wHtml += `<li><strong>Problémové akordy:</strong> ${weakChords.map(c => `<code>${c.chord}</code> (${c.miss}× zmeškáno, ${c.accuracy} %)`).join(', ')}</li>`;
      }
      if (result.missCount > 0) {
        wHtml += `<li><strong>Technika:</strong> Drž prsty těsně u pražců a uvolni zápěstí.</li>`;
      }
      if (result.accuracy < 75) {
        wHtml += `<li><strong>Doporučené tempo:</strong> Zkus 0.75× a zrychli po zažití přechodů.</li>`;
      }
      if (!wHtml) {
        wHtml = `<li><strong>Bez chyb:</strong> Všechny údery i přechody vyšly čistě.</li>`;
      }
      weaknessesEl.innerHTML = wHtml;
    }

    const scoreEl = document.getElementById('results-score');
    if (scoreEl) scoreEl.textContent = result.score.toLocaleString();

    const accEl = document.getElementById('results-accuracy');
    if (accEl) accEl.textContent = `${result.accuracy} %`;

    const comboEl = document.getElementById('results-combo');
    if (comboEl) comboEl.textContent = `${result.maxCombo}×`;

    const xpEl = document.getElementById('results-xp');
    if (xpEl) xpEl.textContent = `+${totalEarnedXP} XP`;

    const breakdownEl = document.getElementById('results-breakdown');
    if (breakdownEl) {
      const dirPart = (result.directionAccuracy != null)
        ? `<span style="color: var(--semantic-gold); margin-left: 1rem;">Směr ↓/↑: ${result.directionAccuracy} %</span>`
        : '';
      const wrongChordPart = (result.wrongChordCount > 0)
        ? `<span style="color: var(--semantic-warn-text); margin-left: 1rem;">Špatný akord: ${result.wrongChordCount}</span>`
        : '';
      breakdownEl.innerHTML = `
        <span style="color: var(--semantic-ok-text);">Přesné: ${result.perfectCount}</span>
        <span style="color: var(--ink-secondary); margin-left: 1rem;">Dobré: ${result.goodCount}</span>
        <span style="color: var(--semantic-err-text); margin-left: 1rem;">Mimo: ${result.missCount}</span>
        ${wrongChordPart}
        ${dirPart}
      `;
    }

    const trophyEl = document.getElementById('results-trophy');
    if (trophyEl) {
      if (result.accuracy >= 90) trophyEl.textContent = 'I';
      else if (result.accuracy >= 75) trophyEl.textContent = 'II';
      else if (result.accuracy >= 50) trophyEl.textContent = 'III';
      else trophyEl.textContent = '—';
    }

    const mistakesAlert = document.getElementById('results-mistakes-alert');
    if (mistakesAlert) {
      if (result.mistakes && result.mistakes.length > 0) {
        const uniqueChords = [...new Set(result.mistakes.map(m => m.chord).filter(Boolean))];
        mistakesAlert.style.display = 'block';
        mistakesAlert.style.padding = '12px';
        mistakesAlert.style.marginBottom = '14px';
        mistakesAlert.style.border = '1px solid var(--semantic-warn)';
        mistakesAlert.style.background = 'var(--semantic-warn-tint)';
        mistakesAlert.style.color = 'var(--ink-primary)';
        mistakesAlert.style.fontSize = '0.84rem';
        mistakesAlert.innerHTML = `Zaznamenáno <strong>${result.mistakes.length}</strong> nepřesností (akordy: <strong>${uniqueChords.join(', ')}</strong>). Uloženo do sekce Trénink.`;
      } else {
        mistakesAlert.style.display = 'none';
      }
    }

    resultsOverlay.scrollTop = 0;
    resultsOverlay.style.display = 'flex';
  },

  /**
   * Action: Open targeted workout in Practice tab for problematic chords from song results
   */
  practiceSongWeaknesses() {
    this.closeSongPlayer();
    const result = this._lastSongResult;
    let targetChordA = 'C';
    let targetChordB = 'G';

    if (result && result.chordBreakdown && result.chordBreakdown.length > 0) {
      const sorted = [...result.chordBreakdown].sort((a, b) => a.accuracy - b.accuracy);
      if (sorted.length >= 2) {
        targetChordA = sorted[0].chord;
        targetChordB = sorted[1].chord;
      } else if (sorted.length === 1) {
        targetChordA = sorted[0].chord;
        targetChordB = (targetChordA === 'G') ? 'C' : 'G';
      }
    }

    this.navigate('#/practice');
    setTimeout(() => {
      if (window.Practice) {
        if (typeof window.Practice.switchSubTab === 'function') {
          window.Practice.switchSubTab('transitions');
        }
        if (typeof window.Practice.setTransChordA === 'function') {
          window.Practice.setTransChordA(targetChordA);
        }
        if (typeof window.Practice.setTransChordB === 'function') {
          window.Practice.setTransChordB(targetChordB);
        }
        if (window.UI) {
          window.UI.showToast(`🎯 Připraven trénink přechodu: ${targetChordA} ⇄ ${targetChordB}`, 'info');
        }
      }
    }, 150);
  },


  /**
   * Switch UI to login screen.
   */
  showLoginScreen() {
    const loginScreen = document.getElementById('login-screen');
    const mainApp = document.getElementById('main-app');

    if (loginScreen) {
      loginScreen.classList.add('active');
      loginScreen.classList.remove('hidden');
      loginScreen.style.display = 'flex';
    }
    if (mainApp) {
      mainApp.classList.remove('active');
      mainApp.classList.add('hidden');
      mainApp.style.display = 'none';
    }

    if (window.Auth && typeof window.Auth.setupAuthUI === 'function') {
      window.Auth.setupAuthUI();
    }
  },

  /**
   * Switch UI to main application.
   */
  showMainApp() {
    const loginScreen = document.getElementById('login-screen');
    const mainApp = document.getElementById('main-app');

    if (loginScreen) {
      loginScreen.classList.remove('active');
      loginScreen.classList.add('hidden');
      loginScreen.style.display = 'none';
    }
    if (mainApp) {
      mainApp.classList.add('active');
      mainApp.classList.remove('hidden');
      mainApp.style.display = 'flex';
    }

    try {
      this.renderSidebar();
    } catch (e) {
      console.error('Chyba v renderSidebar:', e);
    }
    try {
      this.renderDashboard();
    } catch (e) {
      console.error('Chyba v renderDashboard:', e);
    }
    try {
      this.navigate(window.location.hash || '#/dashboard');
    } catch (e) {
      console.error('Chyba v navigaci:', e);
    }

    // The ten-slide prologue opens automatically only on the account's first
    // login. Every later visit stays quiet; the dashboard "Příběh" button
    // (App.replayStory) is the only other way to open it. The God/admin
    // account never auto-opens the story.
    const user = window.Auth && typeof window.Auth.getUser === 'function'
      ? window.Auth.getUser()
      : null;
    const isGod = Boolean(window.Auth && typeof window.Auth.isGod === 'function' && window.Auth.isGod());
    const isFirstLogin = Boolean(user && user.storyPending && !isGod);

    if (isFirstLogin && window.Story && typeof window.Story.play === 'function') {
      if (typeof window.Auth.markStorySeen === 'function') {
        window.Auth.markStorySeen();
      }
      clearTimeout(this._storyTimer);
      this._storyTimer = setTimeout(() => {
        window.Story.play();
      }, 600);
    }
  },

  /**
   * Open the story prologue manually from the dashboard button.
   */
  replayStory() {
    if (window.Story && typeof window.Story.play === 'function') {
      window.Story.play();
    }
  },

  // =========================================================================
  // ROOM MICROPHONE CALIBRATION WIZARD (Etapa 3)
  // =========================================================================
  _micCal: {
    open: false,
    step: 'silence', // 'silence' | 'strum' | 'result'
    measuring: false,
    wasMicRunning: false,
    startedOwnMic: false,
    error: null,
    ambientSamples: [],
    ambientFloorRms: 0.005,
    strumPeakRms: 0,
    strumTriggeredAt: 0,
    startedAt: 0,
    draftProfile: null,
    unsubFrame: null,
    unsubState: null,
    tickTimer: null,
    keyHandler: null
  },

  openMicCalibrationModal() {
    const overlay = document.getElementById('mic-cal-overlay');
    if (!overlay) return;

    // Pokud běží přehrávač písničky, pozastav ho během kalibrace
    if (typeof SongPlayer !== 'undefined' && typeof SongPlayer.isPlaying === 'function' && SongPlayer.isPlaying()) {
      if (typeof SongPlayer.pauseSong === 'function') SongPlayer.pauseSong();
    }

    this._cleanupMicCalListeners();
    const st = this._micCal;
    st.open = true;
    st.step = 'silence';
    st.measuring = false;
    st.wasMicRunning = typeof AudioEngine !== 'undefined' && typeof AudioEngine.isRunning === 'function' && AudioEngine.isRunning();
    st.startedOwnMic = false;
    st.error = null;
    st.ambientSamples = [];
    st.ambientFloorRms = 0.005;
    st.strumPeakRms = 0;
    st.strumTriggeredAt = 0;
    st.startedAt = 0;
    st.draftProfile = (typeof AudioEngine !== 'undefined' && typeof AudioEngine.getCalibrationProfile === 'function')
      ? AudioEngine.getCalibrationProfile()
      : null;

    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
    overlay.classList.add('active');

    overlay.onclick = (e) => {
      if (e.target === overlay) this.closeMicCalibrationModal();
    };
    st.keyHandler = (e) => {
      if (e.key === 'Escape' && st.open) this.closeMicCalibrationModal();
    };
    document.addEventListener('keydown', st.keyHandler);

    this._renderMicCalibrationModal();
  },

  _cleanupMicCalListeners() {
    const st = this._micCal;
    if (st.unsubFrame) { st.unsubFrame(); st.unsubFrame = null; }
    if (st.unsubState) { st.unsubState(); st.unsubState = null; }
    if (st.tickTimer) { clearInterval(st.tickTimer); st.tickTimer = null; }
    if (st.keyHandler) {
      document.removeEventListener('keydown', st.keyHandler);
      st.keyHandler = null;
    }
  },

  closeMicCalibrationModal() {
    const st = this._micCal;
    st.open = false;
    st.measuring = false;
    this._cleanupMicCalListeners();

    if (st.startedOwnMic && !st.wasMicRunning && typeof AudioEngine !== 'undefined') {
      AudioEngine.stop('calibration');
    }
    st.startedOwnMic = false;

    const overlay = document.getElementById('mic-cal-overlay');
    if (overlay) {
      overlay.classList.remove('active');
      overlay.hidden = true;
      overlay.setAttribute('aria-hidden', 'true');
      overlay.onclick = null;
    }
  },

  _formatMicDb(rms) {
    if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.rmsToDb === 'function') {
      return `${Math.round(AudioEngine.rmsToDb(rms))} dB`;
    }
    const db = 20 * Math.log10(Math.max(Number(rms) || 0, 1e-5));
    return `${Math.round(db)} dB`;
  },

  _micMeterPct(rms) {
    return Math.max(0, Math.min(100, Math.round(Math.pow((Number(rms) || 0) * 10, 0.72) * 100)));
  },

  _renderMicCalibrationModal() {
    const modal = document.getElementById('mic-cal-modal');
    if (!modal) return;
    const st = this._micCal;
    const saved = (typeof AudioEngine !== 'undefined' && typeof AudioEngine.getCalibrationProfile === 'function')
      ? AudioEngine.getCalibrationProfile()
      : null;
    const currentSens = st.draftProfile
      ? st.draftProfile.sensitivity
      : (typeof AudioEngine !== 'undefined' && typeof AudioEngine.getSensitivity === 'function' ? AudioEngine.getSensitivity() : 1.0);

    const stepIdx = st.step === 'silence' ? 1 : st.step === 'strum' ? 2 : 3;
    const savedSummaryHtml = saved ? `
      <div class="mic-cal-saved-banner">
        <span>✓ Aktivní kalibrace: <strong>${saved.quality === 'excellent' ? 'Výborné podmínky' : saved.quality === 'good' ? 'Dobré podmínky' : 'Hlučnější místnost'}</strong> · SNR ${saved.snrDb} dB · citlivost ${saved.sensitivity.toFixed(2)}×</span>
        <button type="button" class="btn btn-sm btn-ghost" onclick="App.resetMicCalibration()">Obnovit výchozí</button>
      </div>
    ` : '';

    const errorHtml = st.error ? `
      <div class="mic-cal-error" role="alert">
        <strong>Mikrofon není dostupný:</strong> ${st.error}
        <div class="mic-cal-manual-fallback">
          <label for="mic-cal-manual-sens">Můžeš ručně nastavit citlivost (<span id="mic-cal-manual-sens-val">${currentSens.toFixed(2)}×</span>):</label>
          <div class="mic-cal-slider-ctrl">
            <input type="range" id="mic-cal-manual-sens" min="0.50" max="2.00" step="0.05" value="${currentSens.toFixed(2)}" oninput="App.setManualMicSensitivity(this.value)">
            <button type="button" class="btn btn-sm btn-secondary" onclick="App.saveManualMicSensitivity()">Uložit</button>
          </div>
        </div>
      </div>
    ` : '';

    let bodyHtml = '';
    if (st.step === 'silence') {
      bodyHtml = `
        <div class="mic-cal-step-body">
          <h4>1. Změříme ticho v místnosti (3 sekundy)</h4>
          <p class="mic-cal-lead">Na chvíli nehraj na kytaru a nech v místnosti běžný klid. Aplikace změří šum pozadí a nastaví bránu tak, aby ruch z okolí nespouštěl falešné údery.</p>
          <div class="mic-cal-meter-box">
            <div class="mic-cal-meter-head">
              <span>Aktuální šum mikrofonu</span>
              <span class="mono" id="mic-cal-live-db">${st.measuring ? 'Měřím…' : 'Připraveno'}</span>
            </div>
            <div class="mic-cal-meter">
              <div class="mic-cal-meter-fill" id="mic-cal-meter-fill" style="width: 0%;"></div>
            </div>
            <div class="mic-cal-progress-wrap" style="${st.measuring ? '' : 'opacity: 0.45;'}">
              <div class="mic-cal-progress-bar" id="mic-cal-progress-bar" style="width: 0%;"></div>
            </div>
            <div class="mic-cal-meter-foot">
              <span id="mic-cal-countdown">${st.measuring ? 'Zbývá 3.0 s… drž ticho' : 'Klikni na tlačítko níže pro start 3s měření'}</span>
              <span class="mono" id="mic-cal-sample-count">0 vzorků</span>
            </div>
          </div>
          ${errorHtml}
          <div class="mic-cal-actions">
            <button type="button" class="btn btn-primary" id="mic-cal-start-silence-btn" onclick="App.startMicCalibrationSilence()" ${st.measuring ? 'disabled' : ''}>
              ${st.measuring ? 'Měřím ticho…' : 'Spustit měření ticha (3 s)'}
            </button>
            <button type="button" class="btn btn-ghost" onclick="App.closeMicCalibrationModal()">Zavřít</button>
          </div>
        </div>
      `;
    } else if (st.step === 'strum') {
      const floorPct = this._micMeterPct(st.ambientFloorRms);
      bodyHtml = `
        <div class="mic-cal-step-body">
          <h4>2. Zkušební úder na kytaru</h4>
          <p class="mic-cal-lead">Šum pozadí uložen (<strong class="mono">${this._formatMicDb(st.ambientFloorRms)}</strong>). Teď jednou normálně brnkni libovolný akord (např. <strong>Em</strong> nebo <strong>G</strong>) ve své běžné hlasitosti hraní.</p>
          <div class="mic-cal-meter-box">
            <div class="mic-cal-meter-head">
              <span>Síla úderu kytary</span>
              <span class="mono" id="mic-cal-live-db">Čekám na brnknutí…</span>
            </div>
            <div class="mic-cal-meter">
              <div class="mic-cal-meter-floor" style="left: ${floorPct}%;" title="Naměřené šumové dno"></div>
              <div class="mic-cal-meter-fill is-strum" id="mic-cal-meter-fill" style="width: 0%;"></div>
            </div>
            <div class="mic-cal-meter-foot">
              <span id="mic-cal-strum-hint">Brnkni přes všech 6 strun — krok se dokončí automaticky</span>
              <span class="mono" id="mic-cal-peak-readout">Vrchol: —</span>
            </div>
          </div>
          ${errorHtml}
          <div class="mic-cal-actions">
            <button type="button" class="btn btn-secondary" onclick="App.finishMicCalibrationStrum(true)">Dokončit s naměřeným vrcholem</button>
            <button type="button" class="btn btn-ghost" onclick="App.restartMicCalibration()">Zpět na ticho</button>
          </div>
        </div>
      `;
    } else {
      const prof = st.draftProfile || (typeof AudioEngine !== 'undefined' ? AudioEngine.computeCalibrationProfile([0.004], 0.08) : {
        noiseFloorRms: 0.004, strumPeakRms: 0.08, snrDb: 26, sensitivity: 1.0, quality: 'excellent'
      });
      const qualMeta = prof.quality === 'excellent'
        ? { cls: 'is-excellent', title: '✓ Výborné akustické podmínky', tip: 'Kytara je krásně oddělená od šumu místnosti. Detekce akordů i směru úderu bude maximálně přesná.' }
        : prof.quality === 'good'
          ? { cls: 'is-good', title: '👍 Dobré podmínky', tip: 'Místnost má lehký šum pozadí, ale kytara je jasně čitelná. Nastavená citlivost šum spolehlivě odfiltruje.' }
          : { cls: 'is-noisy', title: '⚠️ Hlučnější místnost nebo vzdálenější kytara', tip: 'Zkus posunout mikrofon blíž k ozvučnému otvoru kytary nebo ztišit okolí. Citlivost jsme bezpečně snížili proti falešným úderům.' };

      bodyHtml = `
        <div class="mic-cal-step-body">
          <h4>3. Výsledek kalibrace</h4>
          <div class="mic-cal-quality ${qualMeta.cls}">
            <strong>${qualMeta.title}</strong>
            <p>${qualMeta.tip}</p>
          </div>

          <div class="mic-cal-metrics">
            <div class="mic-cal-metric">
              <span class="mic-cal-metric-label">Šum místnosti</span>
              <strong class="mono">${this._formatMicDb(prof.noiseFloorRms)}</strong>
            </div>
            <div class="mic-cal-metric">
              <span class="mic-cal-metric-label">Odstup kytary (SNR)</span>
              <strong class="mono">${prof.snrDb.toFixed(1)} dB</strong>
            </div>
            <div class="mic-cal-metric">
              <span class="mic-cal-metric-label">Citlivost</span>
              <strong class="mono" id="mic-cal-result-sens">${prof.sensitivity.toFixed(2)}×</strong>
            </div>
          </div>

          <div class="mic-cal-slider-row">
            <label for="mic-cal-sens-slider">Jemné doladění citlivosti (0.5× méně citlivý – 2.0× citlivější):</label>
            <div class="mic-cal-slider-ctrl">
              <input type="range" id="mic-cal-sens-slider" min="0.50" max="2.00" step="0.05" value="${prof.sensitivity.toFixed(2)}" oninput="App.setDraftCalibrationSensitivity(this.value)">
              <span class="mono" id="mic-cal-sens-slider-val">${prof.sensitivity.toFixed(2)}×</span>
            </div>
          </div>

          <div class="mic-cal-actions">
            <button type="button" class="btn btn-primary" onclick="App.applyMicCalibration()">Uložit kalibraci</button>
            <button type="button" class="btn btn-secondary" onclick="App.restartMicCalibration()">Změřit znovu</button>
            <button type="button" class="btn btn-ghost" onclick="App.resetMicCalibration()">Výchozí (1.0×)</button>
          </div>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="mic-cal-header">
        <div>
          <h3 id="mic-cal-title">Kalibrace mikrofonu pro místnost</h3>
          <p class="mic-cal-subtitle">Přizpůsobí rozpoznávání tónů, akordů a úderů akustice tvého pokoje.</p>
        </div>
        <button type="button" class="modal-close-btn" onclick="App.closeMicCalibrationModal()" aria-label="Zavřít kalibraci">&times;</button>
      </div>

      ${savedSummaryHtml}

      <div class="mic-cal-steps" role="list" aria-label="Kroky kalibrace">
        <div class="mic-cal-step-pill ${stepIdx === 1 ? 'is-active' : stepIdx > 1 ? 'is-done' : ''}">1. Ticho</div>
        <div class="mic-cal-step-pill ${stepIdx === 2 ? 'is-active' : stepIdx > 2 ? 'is-done' : ''}">2. Úder kytary</div>
        <div class="mic-cal-step-pill ${stepIdx === 3 ? 'is-active' : ''}">3. Výsledek</div>
      </div>

      ${bodyHtml}
    `;
  },

  async startMicCalibrationSilence() {
    if (typeof AudioEngine === 'undefined') return;
    const st = this._micCal;
    st.error = null;
    st.step = 'silence';
    st.measuring = true;
    st.ambientSamples = [];
    st.strumPeakRms = 0;
    st.strumTriggeredAt = 0;
    this._renderMicCalibrationModal();

    if (!AudioEngine.isRunning()) {
      const ok = await AudioEngine.start('calibration');
      if (!st.open) return;
      if (!ok) {
        st.measuring = false;
        st.error = 'Přístup k mikrofonu nebyl povolen nebo není připojen žádný mikrofon.';
        this._renderMicCalibrationModal();
        return;
      }
      st.startedOwnMic = true;
    }

    const DURATION_MS = 3000;
    st.startedAt = performance.now();

    if (st.unsubFrame) st.unsubFrame();
    st.unsubFrame = AudioEngine.on('frame', (frame) => {
      if (!st.open || st.step !== 'silence' || !st.measuring) return;
      const rms = Number(frame.fastRms != null ? frame.fastRms : frame.rms) || 0;
      st.ambientSamples.push(rms);

      const fill = document.getElementById('mic-cal-meter-fill');
      const dbEl = document.getElementById('mic-cal-live-db');
      const countEl = document.getElementById('mic-cal-sample-count');
      if (fill) fill.style.width = `${this._micMeterPct(rms)}%`;
      if (dbEl) dbEl.textContent = this._formatMicDb(rms);
      if (countEl) countEl.textContent = `${st.ambientSamples.length} vzorků`;
    });

    if (st.tickTimer) clearInterval(st.tickTimer);
    st.tickTimer = setInterval(() => {
      if (!st.open || st.step !== 'silence') {
        clearInterval(st.tickTimer);
        st.tickTimer = null;
        return;
      }
      const elapsed = performance.now() - st.startedAt;
      const pct = Math.min(100, Math.round((elapsed / DURATION_MS) * 100));
      const rem = Math.max(0, (DURATION_MS - elapsed) / 1000);
      const bar = document.getElementById('mic-cal-progress-bar');
      const cd = document.getElementById('mic-cal-countdown');
      if (bar) bar.style.width = `${pct}%`;
      if (cd) cd.textContent = `Zbývá ${rem.toFixed(1)} s… drž ticho`;

      if (elapsed >= DURATION_MS) {
        clearInterval(st.tickTimer);
        st.tickTimer = null;
        const preliminary = AudioEngine.computeCalibrationProfile(st.ambientSamples, 0.08);
        st.ambientFloorRms = preliminary.noiseFloorRms;
        this.startMicCalibrationStrum();
      }
    }, 60);
  },

  startMicCalibrationStrum() {
    if (typeof AudioEngine === 'undefined') return;
    const st = this._micCal;
    st.step = 'strum';
    st.measuring = true;
    st.strumPeakRms = 0;
    st.strumTriggeredAt = 0;
    this._renderMicCalibrationModal();

    const triggerThresh = Math.max(st.ambientFloorRms * 2.35, 0.018);

    if (st.unsubFrame) st.unsubFrame();
    st.unsubFrame = AudioEngine.on('frame', (frame) => {
      if (!st.open || st.step !== 'strum' || !st.measuring) return;
      const now = performance.now();
      const rms = Number(frame.fastRms != null ? frame.fastRms : frame.rms) || 0;
      if (rms > st.strumPeakRms) st.strumPeakRms = rms;

      const fill = document.getElementById('mic-cal-meter-fill');
      const dbEl = document.getElementById('mic-cal-live-db');
      const peakEl = document.getElementById('mic-cal-peak-readout');
      const hintEl = document.getElementById('mic-cal-strum-hint');
      if (fill) fill.style.width = `${this._micMeterPct(rms)}%`;
      if (dbEl) dbEl.textContent = this._formatMicDb(rms);
      if (peakEl) peakEl.textContent = `Vrchol: ${this._formatMicDb(st.strumPeakRms)}`;

      if (!st.strumTriggeredAt && rms >= triggerThresh) {
        st.strumTriggeredAt = now;
        if (hintEl) hintEl.textContent = 'Úder zachycen! Vyhodnocuji hlasitost…';
      }

      if (st.strumTriggeredAt && (now - st.strumTriggeredAt) >= 650) {
        this.finishMicCalibrationStrum(false);
      }
    });
  },

  finishMicCalibrationStrum(manual = false) {
    if (typeof AudioEngine === 'undefined') return;
    const st = this._micCal;
    if (st.unsubFrame) { st.unsubFrame(); st.unsubFrame = null; }
    st.measuring = false;
    const peak = Math.max(st.strumPeakRms, manual ? Math.max(st.ambientFloorRms * 3, 0.025) : 0.018);
    st.draftProfile = AudioEngine.computeCalibrationProfile(st.ambientSamples, peak);
    st.step = 'result';
    this._renderMicCalibrationModal();
  },

  restartMicCalibration() {
    const st = this._micCal;
    if (st.unsubFrame) { st.unsubFrame(); st.unsubFrame = null; }
    if (st.tickTimer) { clearInterval(st.tickTimer); st.tickTimer = null; }
    st.step = 'silence';
    st.measuring = false;
    st.error = null;
    st.ambientSamples = [];
    st.strumPeakRms = 0;
    st.strumTriggeredAt = 0;
    this._renderMicCalibrationModal();
  },

  setDraftCalibrationSensitivity(val) {
    const num = Math.max(0.5, Math.min(2.0, Number(val) || 1.0));
    if (this._micCal.draftProfile) {
      this._micCal.draftProfile.sensitivity = +num.toFixed(2);
    }
    const resEl = document.getElementById('mic-cal-result-sens');
    const valEl = document.getElementById('mic-cal-sens-slider-val');
    if (resEl) resEl.textContent = `${num.toFixed(2)}×`;
    if (valEl) valEl.textContent = `${num.toFixed(2)}×`;
  },

  setManualMicSensitivity(val) {
    const num = Math.max(0.5, Math.min(2.0, Number(val) || 1.0));
    if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.setSensitivity === 'function') {
      AudioEngine.setSensitivity(num);
    }
    const valEl = document.getElementById('mic-cal-manual-sens-val');
    if (valEl) valEl.textContent = `${num.toFixed(2)}×`;
  },

  saveManualMicSensitivity() {
    if (typeof AudioEngine === 'undefined' || typeof AudioEngine.setCalibrationProfile !== 'function') return;
    const slider = document.getElementById('mic-cal-manual-sens');
    const sens = Math.max(0.5, Math.min(2.0, Number(slider ? slider.value : AudioEngine.getSensitivity()) || 1.0));
    const existing = AudioEngine.getCalibrationProfile();
    const saved = AudioEngine.setCalibrationProfile({
      noiseFloorRms: existing ? existing.noiseFloorRms : 0.005,
      strumPeakRms: existing ? existing.strumPeakRms : 0.08,
      snrDb: existing ? existing.snrDb : 24.0,
      sensitivity: sens,
      quality: existing ? existing.quality : 'good',
      calibratedAt: Date.now()
    });
    if (window.UI && typeof window.UI.showToast === 'function' && saved) {
      window.UI.showToast(`Citlivost mikrofonu uložena (${saved.sensitivity.toFixed(2)}×).`, 'success');
    }
    this.closeMicCalibrationModal();
  },

  applyMicCalibration() {
    if (typeof AudioEngine === 'undefined' || !this._micCal.draftProfile) return;
    const saved = AudioEngine.setCalibrationProfile(this._micCal.draftProfile);
    if (window.UI && typeof window.UI.showToast === 'function' && saved) {
      window.UI.showToast(`Kalibrace mikrofonu uložena (citlivost ${saved.sensitivity.toFixed(2)}×).`, 'success');
    }
    this.closeMicCalibrationModal();
  },

  resetMicCalibration() {
    if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.resetCalibrationProfile === 'function') {
      AudioEngine.resetCalibrationProfile();
    }
    this._micCal.draftProfile = null;
    if (window.UI && typeof window.UI.showToast === 'function') {
      window.UI.showToast('Kalibrace mikrofonu byla obnovena na výchozí hodnoty (1.0×).', 'info');
    }
    if (this._micCal.open) {
      this.restartMicCalibration();
    }
  }
};

// Initialize App on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.App.init();
});
