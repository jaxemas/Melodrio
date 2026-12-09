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

    // 1. Render #dashboard-header (Left-aligned editorial masthead)
    const headerContainer = document.getElementById('dashboard-header');
    if (headerContainer) {
      headerContainer.innerHTML = `
        <div class="dash-greeting-block">
          <h1 class="dash-greeting-title">Dobrý den, ${user.name}.</h1>
          <p class="dash-greeting-sub">
            Aktuální etapa: <strong>${rankInfo.stageName}</strong> · Hodnost: <strong>${rankInfo.rankName}</strong>
          </p>
        </div>
        <div class="dash-header-actions">
          <button type="button" class="btn btn-secondary" onclick="App.replayStory()" title="Přehrát úvodní prolog">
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

    // 2. Render #dashboard-stats (Horizontal hairline telemetry strip)
    const statsContainer = document.getElementById('dashboard-stats');
    if (statsContainer) {
      statsContainer.innerHTML = `
        <div class="telemetry-cell">
          <span class="telemetry-label">Zkušenosti</span>
          <span class="telemetry-value">${xp} XP</span>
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
          <span class="telemetry-sub">${streak >= 1 || isGod ? 'Dnes splněno' : '1 cvičení denně'}</span>
        </div>
        <div class="telemetry-cell">
          <span class="telemetry-label">Dokončené lekce</span>
          <span class="telemetry-value">${completedCount} / 48</span>
          <span class="telemetry-sub">${Math.round((completedCount / 48) * 100)} % osnovy</span>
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
                  Plný přístup ke všem 48 lekcím, 25 skladbám, 16 odznakům a testovacím stavům.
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
          <div class="panel-head">
            <h3>Akord dne</h3>
            <span class="panel-meta">${chord.difficulty}</span>
          </div>

          <div class="chord-day-body">
            <div class="chord-day-top">
              <div>
                <div class="chord-day-name">${chord.name}</div>
                <div style="font-size: 0.82rem; color: var(--ink-secondary); margin-top: 3px;">${chord.fullName} · ${chord.type}</div>
              </div>
            </div>

            <div class="chord-day-fret-row" aria-label="Hmat na strunách E A D G H e">
              ${chord.frets.map((f, i) => `<span class="chord-fret-pill">${stringNames[i]}:${f}</span>`).join('')}
            </div>

            <p class="chord-day-tip">${chord.tip}</p>

            <div class="chord-day-actions">
              <button type="button" class="btn btn-accent btn-sm" onclick="App.playChordOfTheDay('${chord.name}')">
                ${window.Icons ? window.Icons.svg('volume', 14) : ''}
                <span>Zahrát</span>
              </button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.arpeggiateChordOfTheDay('${chord.name}')">
                Vybrnkat
              </button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="App.practiceChord('${chord.name}')">
                Procvičit
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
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
  renderStoryMap() {
    const storyMap = document.getElementById('story-map');
    if (!storyMap) return;

    const { xp, completed } = this.getProgressData();
    const isGod = this.isGod();

    // Determine the current active lesson (first uncompleted)
    let currentLessonId = 1;
    for (let i = 1; i <= 48; i++) {
      if (!completed.includes(i)) {
        currentLessonId = i;
        break;
      }
    }

    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const stagePlaces = {
      1: 'Garážová zkušebna · základy a první akordy',
      2: 'Otevřená scéna · rytmus a táborové písně',
      3: 'Hospodský jam · přechody, vybrnkávání a tempo',
      4: 'Klub · barré akordy a dynamika',
      5: 'Koncertní sál · pokročilé techniky a stupnice',
      6: 'Stadion · sólová hra a mistrovský repertoár'
    };

    let html = `
      <div class="story-map-head">
        <h2>Etapy výuky</h2>
        <span class="story-map-sub">6 kapitol · 48 navazujících lekcí od zkušebny po pódium</span>
      </div>
    `;

    [1, 2, 3, 4, 5, 6].forEach(stageId => {
      const stage = this.STAGES.find(s => s.id === stageId);
      const prevStageLastLesson = stageId > 1 ? this.STAGES.find(s => s.id === stageId - 1).lessons[1] : 0;
      const isStageUnlocked = isGod || stageId === 1 || xp >= stage.minXp || completed.includes(prevStageLastLesson);
      const totalInStage = stage.lessons[1] - stage.lessons[0] + 1;
      const completedInStage = isGod
        ? totalInStage
        : Array.from({ length: totalInStage }, (_, i) => stage.lessons[0] + i).filter(id => completed.includes(id)).length;

      html += `
        <div class="itinerary-stage ${isStageUnlocked ? '' : 'is-locked'}">
          <div class="itinerary-stage-head">
            <div class="itinerary-stage-id">
              <span class="stage-roman">${romans[stageId - 1]}.</span>
              <div>
                <div class="stage-title-text">${stage.name}</div>
                <div class="stage-desc-text">${stagePlaces[stageId]} · Lekce ${stage.lessons[0]}–${stage.lessons[1]}</div>
              </div>
            </div>
            <span class="stage-progress-pill">${isStageUnlocked ? `${completedInStage} / ${totalInStage}` : 'Zamčeno'}</span>
          </div>
          <div class="itinerary-track">
      `;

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
            songReward = `<span class="pin-reward">Odemkne: ${s.title}</span>`;
          }
        }

        html += `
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

      html += `
          </div>
        </div>
      `;
    });

    const isOlympUnlocked = isGod || completed.length >= 48;
    html += `
      <div class="olymp-monument-card ${isOlympUnlocked ? '' : 'is-locked'}">
        <div>
          <div class="mono" style="font-size: 0.72rem; color: var(--semantic-gold); margin-bottom: 4px;">ETAPA VII · ZÁVĚREČNÝ MILNÍK</div>
          <h3 class="olymp-title">Kytarový Olymp</h3>
          <p style="font-size: 0.85rem; color: var(--ink-secondary); margin-top: 4px;">
            Odemkne se po dokončení všech 48 lekcí osnovy.
          </p>
        </div>
        <span class="tag-stamp ${isOlympUnlocked ? 'is-gold' : ''}">
          ${isOlympUnlocked ? 'Odemčeno · Kytarový mistr' : `${completed.length} / 48 lekcí`}
        </span>
      </div>
    `;

    storyMap.innerHTML = html;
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

  godAddStreak() {
    this.godToggleStreak();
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

  // 25 Song Repertoire with unlock conditions tied to lessons
  SONGS_25: [
    { id: 1, strummingPattern: 'camp', title: 'Stánky', artist: 'Nedvědi', difficulty: 'Snadná', bpm: 105, unlockLesson: 19, chords: ['D', 'G', 'A'], lyrics: "U stánků na levnou krásu postávaj a smějou se času,\ns kapkou rumu v kafi marně touží po lidech...\nJen konce všech těch lásek zbyly někde v prachu cest." },
    { id: 2, strummingPattern: 'camp', title: 'Bedna od vodky', artist: 'Miki Ryvola', difficulty: 'Snadná', bpm: 120, unlockLesson: 24, chords: ['C', 'F', 'G', 'Am'], lyrics: "Pět neděl v chládku jsem si poseděl,\nteď v kapse prachy mám a starej cíl.\nV hospodě na rohu chci chvíli pít,\na starou bednu od vodky zas mít." },
    { id: 3, strummingPattern: 'folk', title: 'Slavíci z Madridu', artist: 'Waldemar Matuška', difficulty: 'Snadná', bpm: 110, unlockLesson: 18, chords: ['Am', 'E', 'Dm'], lyrics: "Nebe je modrý a zlatý, bílá je sluneční zář,\nhorko a sváteční šaty, vřava a lhostejná tvář.\nLalalalala lalala lalala lalalalala..." },
    { id: 4, strummingPattern: 'camp', title: 'Severní vítr', artist: 'Jaroslav Uhlíř', difficulty: 'Snadná', bpm: 95, unlockLesson: 34, chords: ['C', 'Am', 'F', 'G'], lyrics: "Jdu s děravou patou, mám horečku zlatou,\njsem chudý, jsem sláb, nemocen.\nHlava mě pálí a v modravé dáli\nse leskne a třpytí můj sen..." },
    { id: 5, strummingPattern: 'basic4', title: "Knockin' on Heaven's Door", artist: 'Bob Dylan', difficulty: 'Snadná', bpm: 68, unlockLesson: 15, chords: ['G', 'D', 'Am', 'C'], lyrics: "Mama, take this badge off of me,\nI can't use it anymore.\nIt's gettin' dark, too dark for me to see,\nFeels like I'm knockin' on heaven's door." },
    { id: 6, strummingPattern: 'ballad', title: 'Let It Be', artist: 'The Beatles', difficulty: 'Střední', bpm: 72, unlockLesson: 35, chords: ['C', 'G', 'Am', 'F'], lyrics: "When I find myself in times of trouble,\nMother Mary comes to me,\nSpeaking words of wisdom: Let it be.\nAnd in my hour of darkness she is standing right in front of me..." },
    { id: 7, strummingPattern: 'camp', title: 'Wonderwall', artist: 'Oasis', difficulty: 'Střední', bpm: 88, unlockLesson: 26, chords: ['Em', 'G', 'D', 'A7sus4'], lyrics: "Today is gonna be the day that they're gonna throw it back to you.\nBy now you should've somehow realized what you gotta do.\nI don't believe that anybody feels the way I do about you now." },
    { id: 8, strummingPattern: 'rock', title: 'Zombie', artist: 'The Cranberries', difficulty: 'Snadná', bpm: 84, unlockLesson: 16, chords: ['Em', 'C', 'G', 'D'], lyrics: "Another head hangs lowly, child is slowly taken.\nAnd the violence caused such silence, who are we mistaken?\nIn your head, in your head, they are fighting..." },
    { id: 9, strummingPattern: 'waltz', title: 'Hallelujah', artist: 'Leonard Cohen', difficulty: 'Střední', bpm: 58, unlockLesson: 40, chords: ['C', 'Am', 'F', 'G', 'E'], lyrics: "Now I've heard there was a secret chord\nThat David played, and it pleased the Lord,\nBut you don't really care for music, do ya?\nIt goes like this: the fourth, the fifth, the minor fall, the major lift..." },
    { id: 10, strummingPattern: 'folk', title: 'Stand By Me', artist: 'Ben E. King', difficulty: 'Snadná', bpm: 118, unlockLesson: 10, chords: ['A', 'F#m', 'D', 'E'], lyrics: "When the night has come and the land is dark,\nAnd the moon is the only light we'll see.\nNo, I won't be afraid, oh, I won't be afraid,\nJust as long as you stand, stand by me." },
    { id: 11, strummingPattern: 'waltz', title: 'House of the Rising Sun', artist: 'The Animals', difficulty: 'Pokročilá', bpm: 78, unlockLesson: 37, chords: ['Am', 'C', 'D', 'F', 'E'], lyrics: "There is a house in New Orleans they call the Rising Sun,\nAnd it's been the ruin of many a poor boy,\nAnd God, I know I'm one." },
    { id: 12, strummingPattern: 'ballad', title: 'Wish You Were Here', artist: 'Pink Floyd', difficulty: 'Střední', bpm: 60, unlockLesson: 38, chords: ['Em', 'G', 'A7sus4', 'C', 'D'], lyrics: "So, so you think you can tell Heaven from Hell?\nBlue skies from pain?\nCan you tell a green field from a cold steel rail?\nA smile from a veil? Do you think you can tell?" },
    { id: 13, strummingPattern: 'camp', title: 'Riptide', artist: 'Vance Joy', difficulty: 'Snadná', bpm: 102, unlockLesson: 34, chords: ['Am', 'G', 'C', 'F'], lyrics: "I was scared of dentists and the dark,\nI was scared of pretty girls and starting conversations.\nOh, all my friends are turning green,\nYou're the magician's assistant in their dreams." },
    { id: 14, strummingPattern: 'basic4', title: 'Hey Jude', artist: 'The Beatles', difficulty: 'Střední', bpm: 74, unlockLesson: 39, chords: ['F', 'C', 'C7', 'Bb'], lyrics: "Hey Jude, don't make it bad,\nTake a sad song and make it better.\nRemember to let her into your heart,\nThen you can start to make it better." },
    { id: 15, strummingPattern: 'folk', title: 'A Horse with No Name', artist: 'America', difficulty: 'Snadná', bpm: 122, unlockLesson: 6, chords: ['Em', 'D6/9'], lyrics: "On the first part of the journey, I was looking at all the life.\nThere were plants and birds and rocks and things,\nThere was sand and hills and rings.\nThe ocean is a desert with its life underground..." },
    { id: 16, strummingPattern: 'rock', title: 'Černí andělé', artist: 'Lucie', difficulty: 'Střední', bpm: 124, unlockLesson: 29, chords: ['Em', 'G', 'D', 'C'], lyrics: "Černí andělé v nás křídla rozprostřou,\ntisíc let už bdí a čekaj nad Prahou.\nSex je náš a dělá dobře mně i tobě,\nčerný anděl hlídá nás." },
    { id: 17, strummingPattern: 'folk', title: 'Tisíc mil', artist: 'Waldemar Matuška', difficulty: 'Snadná', bpm: 90, unlockLesson: 22, chords: ['G', 'Em', 'C', 'D'], lyrics: "V nohách mám už tisíc mil,\nstovky měst a stovky řek,\nnikde klid a nikde cíl,\njenom stín a prach a vděk..." },
    { id: 18, strummingPattern: 'waltz', title: 'Kometa', artist: 'Jaromír Nohavica', difficulty: 'Střední', bpm: 110, unlockLesson: 20, chords: ['Am', 'Dm', 'E', 'C'], lyrics: "Spatřil jsem kometu, oblohou letěla,\nchtěl jsem jí zazpívat, ona mi zmizela.\nJako srnka, když v křoví zhasne,\njako když rozkvete poupě krásné..." },
    { id: 19, strummingPattern: 'rock', title: 'Jarošovský pivovar', artist: 'Argema', difficulty: 'Snadná', bpm: 130, unlockLesson: 23, chords: ['G', 'D', 'Em', 'C'], lyrics: "Léta tam stál, stát bude dál,\nten náš slavný pivovar.\nKde se pivo vaří, tam se dobře daří,\ntam je svět náš..." },
    { id: 20, strummingPattern: 'camp', title: 'Svařené víno', artist: 'Sem Tam', difficulty: 'Snadná', bpm: 98, unlockLesson: 21, chords: ['C', 'F', 'G'], lyrics: "Když venku mrzne, až praští mráz,\nsvařené víno zahřeje nás.\nHřebíček, skořice, plamínek plápolá,\ntenhle večer na kytaru zavolá..." },
    { id: 21, strummingPattern: 'ballad', title: 'Bláznova ukolébavka', artist: 'Pavel Dobeš', difficulty: 'Snadná', bpm: 100, unlockLesson: 11, chords: ['D', 'A', 'G'], lyrics: "Máš, má ovečko, dávno spát,\ni píseň ptáků už doznává,\nzavři svá očka a nechej si zdát,\no tom, jak tě mám rád..." },
    { id: 22, strummingPattern: 'rock', title: 'Sweet Home Alabama', artist: 'Lynyrd Skynyrd', difficulty: 'Střední', bpm: 98, unlockLesson: 30, chords: ['D', 'C', 'G'], lyrics: "Big wheels keep on turnin',\nCarry me home to see my kin.\nSingin' songs about the south-land,\nI miss 'ole 'Bama once again and I think it's a sin." },
    { id: 23, strummingPattern: 'folk', title: 'Take Me Home, Country Roads', artist: 'John Denver', difficulty: 'Snadná', bpm: 82, unlockLesson: 27, chords: ['G', 'Em', 'D', 'C'], lyrics: "Almost Heaven, West Virginia,\nBlue Ridge Mountains, Shenandoah River.\nLife is old there, older than the trees,\nYounger than the mountains, growin' like a breeze." },
    { id: 24, strummingPattern: 'ballad', title: "Ain't No Sunshine", artist: 'Bill Withers', difficulty: 'Střední', bpm: 78, unlockLesson: 8, chords: ['Am', 'Em', 'G', 'Dm'], lyrics: "Ain't no sunshine when she's gone,\nIt's not warm when she's away.\nAin't no sunshine when she's gone,\nAnd she's always gone too long anytime she goes away." },
    { id: 25, strummingPattern: 'waltz', title: 'Perfect', artist: 'Ed Sheeran', difficulty: 'Snadná', bpm: 63, unlockLesson: 48, chords: ['G', 'Em', 'C', 'D'], lyrics: "I found a love for me,\nDarling, just dive right in and follow my lead.\nWell, I found a girl, beautiful and sweet,\nOh, I never knew you were the someone waiting for me." }
  ],

  // Metronome State
  _metroState: {
    bpm: 100,
    isPlaying: false,
    beatsPerBar: 4,
    currentBeat: 0,
    timer: null,
    audioCtx: null,
    tapTimes: []
  },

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
   * Render Interactive Metronome (plně odemčeno pro všechny uživatele)
   */
  renderGodMetronome(container) {
    const s = this._metroState;
    const isGod = this.isGod();

    container.innerHTML = `
      <div style="max-width: 680px; margin: 1rem auto; display: flex; flex-direction: column; gap: 1.5rem;">
        <!-- Banner -->
        <div style="background: ${isGod ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(30, 41, 59, 0.8))' : 'linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(30, 41, 59, 0.8))'}; border: 1px solid ${isGod ? 'rgba(245, 158, 11, 0.4)' : 'rgba(139, 92, 246, 0.35)'}; border-radius: 14px; padding: 0.85rem 1.25rem; display: flex; justify-content: space-between; align-items: center;">
          <div style="display: flex; align-items: center; gap: 0.6rem; color: ${isGod ? '#fde68a' : '#c4b5fd'}; font-weight: 700; font-size: 0.9rem;">
            <span>${isGod ? '👑 Administrátorský přístup:' : '⏱️ Interaktivní metronom:'}</span>
            <span style="color: #cbd5e1; font-weight: normal;">${isGod ? 'Interaktivní náhled modulu Metronom' : 'Trénuj přesnost rytmu, tempo a plynulost přechodů'}</span>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="App.navigate('#/dashboard')">← Dashboard</button>
        </div>

        <!-- Metronome Card -->
        <div class="card" style="background: rgba(30, 41, 59, 0.8); border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 20px; padding: 2.5rem; text-align: center; backdrop-filter: blur(14px); box-shadow: 0 10px 30px rgba(0,0,0,0.3);">
          <div style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.1em; color: #a78bfa; font-weight: 700; margin-bottom: 0.5rem;">
            Rytmický trenér
          </div>
          <div style="font-size: 4.5rem; font-weight: 900; color: #f8fafc; font-family: monospace; line-height: 1; margin-bottom: 0.5rem;">
            <span id="metro-bpm-val">${s.bpm}</span>
            <span style="font-size: 1.25rem; color: #94a3b8; font-weight: 600;">BPM</span>
          </div>
          <div id="metro-tempo-label" style="color: #cbd5e1; font-size: 1.05rem; font-weight: 600; margin-bottom: 2rem;">
            ${this.getTempoName(s.bpm)}
          </div>

          <!-- Visual Beat Indicators -->
          <div id="metro-beats-container" style="display: flex; justify-content: center; gap: 0.75rem; margin-bottom: 2rem;">
            ${Array.from({ length: s.beatsPerBar }, (_, i) => `
              <div id="metro-beat-${i}" style="width: 20px; height: 20px; border-radius: 50%; background: rgba(255,255,255,0.15); border: 2px solid rgba(255,255,255,0.2); transition: all 0.1s ease;"></div>
            `).join('')}
          </div>

          <!-- Slider and Quick Step Buttons -->
          <div style="display: flex; align-items: center; justify-content: center; gap: 1rem; margin-bottom: 2rem; max-width: 480px; margin-left: auto; margin-right: auto;">
            <button class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(-5)" style="border-radius: 8px; font-weight: 700;">-5</button>
            <button class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(-1)" style="border-radius: 8px; font-weight: 700;">-1</button>
            <input type="range" id="metro-slider" min="40" max="240" value="${s.bpm}" oninput="App.setMetronomeBpm(this.value)" style="flex: 1; accent-color: #8B5CF6; height: 8px;">
            <button class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(1)" style="border-radius: 8px; font-weight: 700;">+1</button>
            <button class="btn btn-secondary btn-sm" onclick="App.changeMetronomeBpm(5)" style="border-radius: 8px; font-weight: 700;">+5</button>
          </div>

          <!-- Time signature and Controls -->
          <div style="display: flex; justify-content: center; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 2rem;">
            <div style="display: flex; align-items: center; gap: 0.5rem; background: rgba(15, 23, 42, 0.6); padding: 0.35rem 0.75rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.08);">
              <span style="font-size: 0.85rem; color: #94a3b8; font-weight: 600;">Takt:</span>
              <select onchange="App.setMetronomeBeats(this.value)" style="background: transparent; color: #f8fafc; border: 0; font-weight: 700; cursor: pointer; outline: none;">
                <option value="2" ${s.beatsPerBar === 2 ? 'selected' : ''}>2/4</option>
                <option value="3" ${s.beatsPerBar === 3 ? 'selected' : ''}>3/4</option>
                <option value="4" ${s.beatsPerBar === 4 ? 'selected' : ''}>4/4</option>
                <option value="6" ${s.beatsPerBar === 6 ? 'selected' : ''}>6/8</option>
              </select>
            </div>

            <button class="btn btn-secondary" onclick="App.tapTempo()" style="border-radius: 10px; font-weight: 700; padding: 0.5rem 1rem;">
              🖐️ Tap Tempo
            </button>
          </div>

          <!-- Big Play / Stop Button -->
          <button id="metro-play-btn" class="btn ${s.isPlaying ? 'btn-danger' : 'btn-primary'} btn-lg" onclick="App.toggleMetronome()" style="padding: 1rem 3rem; font-size: 1.25rem; border-radius: 14px; font-weight: 800; box-shadow: 0 4px 20px ${s.isPlaying ? 'rgba(239, 68, 68, 0.4)' : 'rgba(139, 92, 246, 0.4)'};">
            ${s.isPlaying ? '⏹ Zastavit' : '▶ Spustit metronom'}
          </button>
        </div>
      </div>
    `;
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

  setMetronomeBpm(val) {
    const bpm = Math.max(40, Math.min(240, parseInt(val, 10) || 100));
    this._metroState.bpm = bpm;
    const bpmEl = document.getElementById('metro-bpm-val');
    const labelEl = document.getElementById('metro-tempo-label');
    const sliderEl = document.getElementById('metro-slider');
    if (bpmEl) bpmEl.textContent = bpm;
    if (labelEl) labelEl.textContent = this.getTempoName(bpm);
    if (sliderEl && sliderEl.value != bpm) sliderEl.value = bpm;

    if (this._metroState.isPlaying) {
      clearInterval(this._metroState.timer);
      const intervalMs = (60 / bpm) * 1000;
      this._metroState.timer = setInterval(() => this.tickMetronome(), intervalMs);
    }
  },

  changeMetronomeBpm(delta) {
    this.setMetronomeBpm(this._metroState.bpm + delta);
  },

  setMetronomeBeats(val) {
    this._metroState.beatsPerBar = parseInt(val, 10) || 4;
    this._metroState.currentBeat = 0;
    const view = document.getElementById('view-metronome');
    if (view) this.renderGodMetronome(view);
  },

  toggleMetronome() {
    const s = this._metroState;
    s.isPlaying = !s.isPlaying;
    const btn = document.getElementById('metro-play-btn');

    if (s.isPlaying) {
      if (btn) {
        btn.textContent = '⏹ Zastavit';
        btn.className = 'btn btn-danger btn-lg';
      }
      const intervalMs = (60 / s.bpm) * 1000;
      this.tickMetronome();
      s.timer = setInterval(() => this.tickMetronome(), intervalMs);
    } else {
      if (btn) {
        btn.textContent = '▶ Spustit metronom';
        btn.className = 'btn btn-primary btn-lg';
      }
      clearInterval(s.timer);
      s.timer = null;
      s.currentBeat = 0;
      this.clearBeatIndicators();
    }
  },

  tickMetronome() {
    const s = this._metroState;
    const isFirstBeat = (s.currentBeat === 0);
    this.playMetronomeClick(isFirstBeat);

    // Update beat indicator dots
    for (let i = 0; i < s.beatsPerBar; i++) {
      const dot = document.getElementById(`metro-beat-${i}`);
      if (dot) {
        if (i === s.currentBeat) {
          dot.style.background = isFirstBeat ? '#10B981' : '#8B5CF6';
          dot.style.transform = 'scale(1.35)';
          dot.style.boxShadow = `0 0 16px ${isFirstBeat ? 'rgba(16, 185, 129, 0.8)' : 'rgba(139, 92, 246, 0.8)'}`;
        } else {
          dot.style.background = 'rgba(255,255,255,0.15)';
          dot.style.transform = 'scale(1)';
          dot.style.boxShadow = 'none';
        }
      }
    }

    s.currentBeat = (s.currentBeat + 1) % s.beatsPerBar;
  },

  clearBeatIndicators() {
    for (let i = 0; i < this._metroState.beatsPerBar; i++) {
      const dot = document.getElementById(`metro-beat-${i}`);
      if (dot) {
        dot.style.background = 'rgba(255,255,255,0.15)';
        dot.style.transform = 'scale(1)';
        dot.style.boxShadow = 'none';
      }
    }
  },

  playMetronomeClick(accent) {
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
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 1200 : 800, ctx.currentTime);

      gain.gain.setValueAtTime(accent ? 0.35 : 0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.08);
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

  playTunerString(num, freq, note) {
    if (typeof Tuner !== 'undefined' && typeof Tuner.playReference === 'function') {
      Tuner.playReference(freq, note);
    }
  },

  /**
   * Render Interactive Practice Quiz
   */
  renderGodPractice(container) {
    const q = this._quizState;
    const item = q.questions[q.index];

    container.innerHTML = `
      <div style="max-width: 680px; margin: 1rem auto; display: flex; flex-direction: column; gap: 1.5rem;">
        <!-- Banner -->
        <div style="background: linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(30, 41, 59, 0.8)); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 14px; padding: 0.85rem 1.25rem; display: flex; justify-content: space-between; align-items: center;">
          <div style="display: flex; align-items: center; gap: 0.6rem; color: #fde68a; font-weight: 700; font-size: 0.9rem;">
            <span>👑 Administrátorský přístup:</span>
            <span style="color: #cbd5e1; font-weight: normal;">Interaktivní hudební kvíz & trénink</span>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="App.navigate('#/dashboard')">← Dashboard</button>
        </div>

        <!-- Quiz Card -->
        <div class="card" style="background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 20px; padding: 2.25rem; backdrop-filter: blur(14px);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem;">
            <span style="font-size: 0.85rem; font-weight: 700; color: #a78bfa; text-transform: uppercase;">
              Otázka ${q.index + 1} z ${q.questions.length}
            </span>
            <span style="font-size: 0.85rem; font-weight: 700; color: #10B981;">
              Skóre: ${q.score} / ${q.questions.length}
            </span>
          </div>

          <h3 style="font-size: 1.35rem; font-weight: 800; color: #f8fafc; margin-bottom: 1.5rem; line-height: 1.4;">
            ${item.q}
          </h3>

          <div style="display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1.5rem;">
            ${item.options.map((opt, i) => `
              <button
                class="btn btn-secondary quiz-opt-btn"
                onclick="App.answerPracticeQuiz(${i})"
                id="quiz-opt-${i}"
                style="text-align: left; padding: 1rem 1.25rem; border-radius: 12px; font-weight: 600; font-size: 0.95rem; justify-content: flex-start;"
              >
                <span style="margin-right: 0.75rem; font-weight: 800; color: #a78bfa;">${String.fromCharCode(65 + i)})</span>
                ${opt}
              </button>
            `).join('')}
          </div>

          <div id="quiz-feedback-box" style="display: none; padding: 1rem; border-radius: 12px; margin-bottom: 1.25rem;"></div>

          <div style="display: flex; justify-content: flex-end;">
            <button id="quiz-next-btn" class="btn btn-primary" onclick="App.nextPracticeQuiz()" style="display: none; border-radius: 10px;">
              Další otázka →
            </button>
          </div>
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
      feedback.style.display = 'block';
      if (isCorrect) {
        feedback.style.background = 'rgba(16, 185, 129, 0.15)';
        feedback.style.border = '1px solid rgba(16, 185, 129, 0.4)';
        feedback.style.color = '#34d399';
        feedback.innerHTML = `<strong>✅ Skvěle! Správná odpověď.</strong><div style="font-size: 0.85rem; color: #cbd5e1; margin-top: 4px;">${item.tip}</div>`;
        if (window.Sounds) window.Sounds.playSuccess();
      } else {
        feedback.style.background = 'rgba(239, 68, 68, 0.15)';
        feedback.style.border = '1px solid rgba(239, 68, 68, 0.4)';
        feedback.style.color = '#f87171';
        feedback.innerHTML = `<strong>❌ Bohužel špatně.</strong><div style="font-size: 0.85rem; color: #cbd5e1; margin-top: 4px;">${item.tip}</div>`;
        if (window.Sounds) window.Sounds.playError();
      }
    }

    const chosenBtn = document.getElementById(`quiz-opt-${chosenIdx}`);
    if (chosenBtn) {
      chosenBtn.style.background = isCorrect ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)';
      chosenBtn.style.borderColor = isCorrect ? '#10B981' : '#EF4444';
    }
    const correctBtn = document.getElementById(`quiz-opt-${item.correct}`);
    if (correctBtn && !isCorrect) {
      correctBtn.style.background = 'rgba(16, 185, 129, 0.25)';
      correctBtn.style.borderColor = '#10B981';
    }

    if (nextBtn) nextBtn.style.display = 'inline-flex';
  },

  nextPracticeQuiz() {
    const q = this._quizState;
    q.answered = false;
    q.index = (q.index + 1) % q.questions.length;
    const view = document.getElementById('view-practice');
    if (view) this.renderGodPractice(view);
  },

  /**
   * Render Interactive 25-Song Repertoire (podporuje God i normálního uživatele s odemykáním)
   */
  renderSongsCatalog(container, query = '', filterDiff = 'all') {
    const isGod = this.isGod();
    const { completed } = this.getProgressData();
    let filtered = this.SONGS_25;

    if (query.trim()) {
      const q = query.toLowerCase().trim();
      filtered = filtered.filter(s => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q) || s.chords.some(c => c.toLowerCase().includes(q)));
    }
    if (filterDiff !== 'all') {
      filtered = filtered.filter(s => s.difficulty === filterDiff);
    }

    const unlockedCount = isGod ? this.SONGS_25.length : this.SONGS_25.filter(s => completed.includes(s.unlockLesson)).length;

    container.innerHTML = `
      <div style="max-width: 1000px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.25rem;">
        <!-- Header Banner -->
        <div style="background: linear-gradient(135deg, rgba(139, 92, 246, 0.25) 0%, rgba(59, 130, 246, 0.15) 100%); border: 1px solid rgba(139, 92, 246, 0.35); border-radius: 18px; padding: 1.25rem 1.75rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
          <div>
            <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.35rem;">
              <span style="font-size: 1.75rem;">🎵</span>
              <h1 style="font-size: 1.5rem; font-weight: 800; color: #f8fafc; margin: 0;">Knihovna 25 skladeb a tabů</h1>
              <span class="companion-card-badge" style="font-size: 0.75rem;">
                ${unlockedCount} / ${this.SONGS_25.length} odemčeno
              </span>
            </div>
            <p style="color: #94a3b8; font-size: 0.9rem; margin: 0;">
              ${isGod
                ? '👑 Režim Boha: Všech 25 skladeb máš plně odemčeno s akordy a texty.'
                : 'Skladby se ti postupně odemykají podle toho, jaké akordy a lekce v kurzu zvládneš.'
              }
            </p>
          </div>

          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
            <button class="btn btn-secondary btn-sm" onclick="App.showAllSongsUnlockScheduleModal()" style="border-radius: 10px; font-weight: 700;">
              📋 Pravidla odemykání skladeb
            </button>
            <button class="btn btn-ghost btn-sm" onclick="App.navigate('#/dashboard')">← Dashboard</button>
          </div>
        </div>

        <!-- Filter Bar -->
        <div class="card" style="background: rgba(30, 41, 59, 0.8); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 14px; padding: 0.85rem 1.25rem; display: flex; gap: 1rem; align-items: center; flex-wrap: wrap;">
          <input
            type="text"
            placeholder="🔍 Hledat píseň, interpreta nebo akord..."
            value="${query}"
            oninput="App.renderSongsCatalog(document.getElementById('view-songs'), this.value, '${filterDiff}')"
            style="flex: 1; min-width: 220px; background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(255,255,255,0.15); border-radius: 10px; padding: 0.55rem 0.9rem; color: #f8fafc; font-size: 0.9rem;"
          >
          <div style="display: flex; gap: 0.4rem;">
            <button class="btn btn-sm ${filterDiff === 'all' ? 'btn-primary' : 'btn-ghost'}" onclick="App.renderSongsCatalog(document.getElementById('view-songs'), '${query}', 'all')" style="border-radius: 8px;">Vše (${this.SONGS_25.length})</button>
            <button class="btn btn-sm ${filterDiff === 'Snadná' ? 'btn-primary' : 'btn-ghost'}" onclick="App.renderSongsCatalog(document.getElementById('view-songs'), '${query}', 'Snadná')" style="border-radius: 8px;">Snadné</button>
            <button class="btn btn-sm ${filterDiff === 'Střední' ? 'btn-primary' : 'btn-ghost'}" onclick="App.renderSongsCatalog(document.getElementById('view-songs'), '${query}', 'Střední')" style="border-radius: 8px;">Střední</button>
          </div>
        </div>

        <!-- Songs Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem;">
          ${filtered.map(s => {
            const isUnlocked = isGod || completed.includes(s.unlockLesson);
            const lessonInfo = this.getLessonInfo(s.unlockLesson);
            const lessonTitle = lessonInfo ? lessonInfo.title : `Lekce ${s.unlockLesson}`;

            return `
              <div
                class="card song-card ${isUnlocked ? 'unlocked' : 'locked'}"
                onclick="${isUnlocked ? `App.showSongModal(${s.id})` : `App.showSongUnlockPopup(${s.id})`}"
                style="background: rgba(30, 41, 59, 0.7); border: 1px solid ${isUnlocked ? 'rgba(255, 255, 255, 0.1)' : 'rgba(245, 158, 11, 0.35)'}; border-radius: 14px; padding: 1.15rem; cursor: pointer; transition: transform 0.2s ease, border-color 0.2s ease; display: flex; flex-direction: column; justify-content: space-between;"
                onmouseover="this.style.transform='translateY(-3px)';"
                onmouseout="this.style.transform='translateY(0)';"
              >
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem; gap: 0.5rem;">
                    <span style="font-size: 0.75rem; font-weight: 700; color: #a78bfa; background: rgba(139, 92, 246, 0.15); padding: 0.2rem 0.5rem; border-radius: 6px;">
                      #${s.id}
                    </span>
                    ${isUnlocked ? `
                      <span style="font-size: 0.72rem; font-weight: 700; color: #34d399; background: rgba(16, 185, 129, 0.15); padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(16, 185, 129, 0.3);">
                        🔓 Odemčeno
                      </span>
                    ` : `
                      <span class="song-lock-badge">
                        🔒 Po Lekci ${s.unlockLesson}
                      </span>
                    `}
                  </div>

                  <h3 style="font-size: 1.1rem; font-weight: 800; color: #f8fafc; margin: 0 0 0.25rem 0;">
                    ${s.title}
                  </h3>
                  <div style="font-size: 0.85rem; color: #94a3b8; margin-bottom: 0.85rem;">
                    ${s.artist} • ${s.bpm} BPM
                  </div>
                </div>

                <div>
                  <div style="display: flex; gap: 0.35rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
                    ${s.chords.map(c => `
                      <span style="font-size: 0.75rem; font-weight: 700; color: #fde68a; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); padding: 0.15rem 0.45rem; border-radius: 6px;">
                        ${c}
                      </span>
                    `).join('')}
                  </div>
                  <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 0.6rem;">
                    <span style="font-size: 0.78rem; color: ${isUnlocked ? '#64748b' : '#fbbf24'};">
                      ${isUnlocked ? 'Klikni pro akordy, text a hraní' : `Vyžaduje Lekci ${s.unlockLesson}`}
                    </span>
                    <span style="font-size: 0.78rem; color: ${isUnlocked ? '#a78bfa' : '#f59e0b'}; font-weight: 700;">
                      ${isUnlocked ? 'Otevřít →' : 'Podmínky 🔒'}
                    </span>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Floating Song Detail Modal -->
      <div id="song-modal-overlay" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 1000; align-items: center; justify-content: center; backdrop-filter: blur(8px); padding: 1.5rem;" onclick="if(event.target === this) App.closeSongModal();">
        <div id="song-modal-content" class="card" style="background: rgba(30, 41, 59, 0.95); border: 1px solid rgba(139, 92, 246, 0.4); border-radius: 20px; max-width: 650px; width: 100%; padding: 2rem; max-height: 85vh; overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.6);">
        </div>
      </div>
    `;
  },

  // Alias for backward compatibility
  renderGodSongs(container, query = '', filterDiff = 'all') {
    this.renderSongsCatalog(container, query, filterDiff);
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
      <div style="text-align: center; padding: 0.5rem 0;">
        <div style="font-size: 3rem; margin-bottom: 0.5rem;">🎸🔒</div>
        <h4 style="font-size: 1.35rem; font-weight: 800; color: #ffffff; margin-bottom: 0.25rem;">
          ${song.title}
        </h4>
        <div style="font-size: 0.95rem; color: #94a3b8; margin-bottom: 1rem;">
          Interpret: <strong style="color: #cbd5e1;">${song.artist}</strong> • Obtížnost: <strong>${song.difficulty}</strong>
        </div>

        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 0.85rem; margin-bottom: 1.25rem; text-align: left;">
          <div style="font-size: 0.8rem; font-weight: 700; color: #94a3b8; text-transform: uppercase; margin-bottom: 0.4rem;">
            Potřebné akordy k zahrání:
          </div>
          <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
            ${song.chords.map(c => `
              <span style="font-size: 0.9rem; font-weight: 800; color: #fde68a; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.35); padding: 0.25rem 0.65rem; border-radius: 8px;">
                ${c}
              </span>
            `).join('')}
          </div>
        </div>

        <div style="background: linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(139, 92, 246, 0.15)); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 14px; padding: 1.15rem; text-align: left; margin-bottom: 1.25rem;">
          <div style="font-size: 0.82rem; font-weight: 700; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.35rem;">
            🎯 Jak tuto skladbu odemknout:
          </div>
          <div style="font-size: 1.05rem; font-weight: 800; color: #f8fafc; margin-bottom: 0.35rem;">
            Dokonči Lekci ${song.unlockLesson}: ${lessonTitle}
          </div>
          <p style="font-size: 0.85rem; color: #cbd5e1; margin: 0; line-height: 1.45;">
            V této lekci získáš všechny potřebné kytarové dovednosti, abys mohl skladbu zahrát plynule a s čistým tónem.
          </p>
        </div>
      </div>
    `;

    if (window.UI && typeof window.UI.showModal === 'function') {
      window.UI.showModal('Kdy se odemkne tato píseň?', content, [
        {
          text: `Přejít do Lekce ${song.unlockLesson} ▶`,
          primary: true,
          action: () => {
            if (window.UI && typeof window.UI.hideModal === 'function') {
              window.UI.hideModal();
            }
            window.location.hash = `#/lesson/${song.unlockLesson}`;
          }
        },
        {
          text: 'Rozumím',
          action: () => {
            if (window.UI && typeof window.UI.hideModal === 'function') {
              window.UI.hideModal();
            }
          }
        }
      ]);
    }
  },

  /**
   * Modal dialog displaying the unlock schedule for all 25 songs.
   */
  showAllSongsUnlockScheduleModal() {
    const isGod = this.isGod();
    const { completed } = this.getProgressData();

    // Group songs by unlock lesson
    const lessonGroups = [
      { lessonId: 6, title: 'Lekce 6: Akord Em (E moll)' },
      { lessonId: 8, title: 'Lekce 8: Střídání akordů Em–Am' },
      { lessonId: 9, title: 'Lekce 9: Akord E dur' },
      { lessonId: 10, title: 'Lekce 10: Akord A dur' },
      { lessonId: 11, title: 'Lekce 11: Akord D dur' },
      { lessonId: 13, title: 'Lekce 13: Akord C dur' },
      { lessonId: 14, title: 'Lekce 14: Akord G dur' },
      { lessonId: 15, title: 'Lekce 15: Akordová progrese G–C–D' }
    ];

    let html = `
      <div style="max-height: 65vh; overflow-y: auto; padding-right: 6px;">
        <p style="font-size: 0.9rem; color: #94a3b8; margin-top: 0; margin-bottom: 1.25rem;">
          Zde vidíš přesný přehled všech 25 písniček v Melodriu a lekce, které je potřeba splnit pro jejich odemčení.
        </p>

        <div style="display: flex; flex-direction: column; gap: 1rem;">
          ${lessonGroups.map(grp => {
            const songsInGrp = this.SONGS_25.filter(s => s.unlockLesson === grp.lessonId);
            const isLessonDone = isGod || completed.includes(grp.lessonId);

            return `
              <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid ${isLessonDone ? 'rgba(16, 185, 129, 0.4)' : 'rgba(255, 255, 255, 0.08)'}; border-radius: 12px; padding: 0.85rem 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; flex-wrap: wrap; gap: 0.5rem;">
                  <span style="font-size: 0.92rem; font-weight: 800; color: #ffffff;">
                    ${grp.title}
                  </span>
                  <span style="font-size: 0.72rem; font-weight: 700; padding: 2px 8px; border-radius: 9999px; ${isLessonDone ? 'background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4);' : 'background: rgba(245, 158, 11, 0.15); color: #fde68a; border: 1px solid rgba(245, 158, 11, 0.3);'}">
                    ${isLessonDone ? '✅ Odemčeno' : '🔒 Čeká na dokončení'}
                  </span>
                </div>

                <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0.5rem;">
                  ${songsInGrp.map(s => `
                    <div style="background: rgba(30, 41, 59, 0.5); padding: 0.4rem 0.6rem; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.05); font-size: 0.82rem;">
                      <div style="font-weight: 700; color: #f8fafc;">${s.title}</div>
                      <div style="font-size: 0.72rem; color: #94a3b8;">${s.artist} • [${s.chords.join(', ')}]</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    if (window.UI && typeof window.UI.showModal === 'function') {
      window.UI.showModal('Harmonogram odemykání skladeb (25 písní)', html, [
        {
          text: 'Rozumím',
          primary: true,
          action: () => {
            if (window.UI && typeof window.UI.hideModal === 'function') {
              window.UI.hideModal();
            }
          }
        }
      ]);
    }
  },

  showSongModal(songId) {
    const song = this.SONGS_25.find(s => s.id === songId);
    if (!song) return;
    const overlay = document.getElementById('song-modal-overlay');
    const content = document.getElementById('song-modal-content');
    if (!overlay || !content) return;

    content.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.25rem;">
        <div>
          <span style="font-size: 0.8rem; font-weight: 700; color: #a78bfa; background: rgba(139, 92, 246, 0.2); padding: 0.2rem 0.6rem; border-radius: 6px;">
            Skladba #${song.id} • ${song.difficulty} • ${song.bpm} BPM
          </span>
          <h2 style="font-size: 1.75rem; font-weight: 900; color: #f8fafc; margin: 0.5rem 0 0.2rem 0;">
            ${song.title}
          </h2>
          <div style="font-size: 1rem; color: #94a3b8; font-weight: 600;">
            ${song.artist}
          </div>
        </div>
        <button class="btn btn-ghost" onclick="App.closeSongModal()" style="font-size: 1.5rem; line-height: 1; padding: 0.4rem 0.8rem; border-radius: 8px;">✕</button>
      </div>

      <div style="margin-bottom: 1.5rem; background: rgba(15, 23, 42, 0.6); padding: 1rem; border-radius: 12px; border: 1px solid rgba(255,255,255,0.08);">
        <div style="font-size: 0.85rem; font-weight: 700; color: #cbd5e1; margin-bottom: 0.5rem;">Použité akordy:</div>
        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
          ${song.chords.map(c => `
            <span style="font-size: 1rem; font-weight: 800; color: #fde68a; background: rgba(245, 158, 11, 0.2); border: 1px solid rgba(245, 158, 11, 0.4); padding: 0.3rem 0.8rem; border-radius: 8px;">
              ${c}
            </span>
          `).join('')}
        </div>
      </div>

      <div style="margin-bottom: 1.5rem;">
        <div style="font-size: 0.85rem; font-weight: 700; color: #cbd5e1; margin-bottom: 0.5rem;">Text a akordový průběh:</div>
        <pre style="background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 1.25rem; color: #e2e8f0; font-family: monospace; font-size: 0.95rem; line-height: 1.7; white-space: pre-wrap; margin: 0;">${song.lyrics}</pre>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 1.25rem;">
        <span style="font-size: 0.82rem; color: #94a3b8;">
          Akordy a text si můžeš nechat otevřené, nebo si skladbu zahrát v interaktivní dálnici.
        </span>
        <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
          <button class="btn btn-ghost" onclick="App.closeSongModal()" style="border-radius: 10px;">
            Zavřít náhled
          </button>
          <button class="btn btn-primary" onclick="App.playSongFromModal(${song.id})" style="border-radius: 10px; display: inline-flex; align-items: center; gap: 0.45rem;">
            <span>▶</span>
            <span>Hrát skladbu</span>
          </button>
        </div>
      </div>
    `;

    overlay.style.display = 'flex';
  },

  /**
   * Close the chord/lyrics preview and start the interactive note-highway player.
   * @param {number} songId
   */
  playSongFromModal(songId) {
    this.closeSongModal();
    this.launchSongPlayerById(songId);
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
        subEl.textContent = `${song.artist} • ${song.bpm} BPM • Akordy: ${uniqueChords.join(', ')}`;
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
    const songPattern = song.strummingPattern || 'camp';
    if (patternSelect) patternSelect.value = songPattern;

    if (resultsOverlay) resultsOverlay.style.display = 'none';

    // Show overlay FIRST so getBoundingClientRect() returns valid non-zero dimensions
    overlay.style.display = 'flex';

    // Clear stage and init canvas
    stage.innerHTML = '';
    SongPlayer.initCanvas(stage);
    SongPlayer.resizeCanvas();
    requestAnimationFrame(() => SongPlayer.resizeCanvas());

    // Start playback
    SongPlayer.startSong(song, (result) => {
      this.showSongPlayerResults(result);
    });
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

      if (result.accuracy >= 90) gaugeRing.style.stroke = '#10B981';
      else if (result.accuracy >= 75) gaugeRing.style.stroke = '#38BDF8';
      else if (result.accuracy >= 50) gaugeRing.style.stroke = '#F59E0B';
      else gaugeRing.style.stroke = '#EF4444';
    }

    const starsEl = document.getElementById('results-stars');
    const gradeTitleEl = document.getElementById('results-grade-title');
    const gradeDescEl = document.getElementById('results-grade-desc');

    if (result.accuracy >= 90) {
      if (starsEl) starsEl.textContent = '⭐⭐⭐';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Mistrovský výkon!';
      if (gradeDescEl) gradeDescEl.textContent = 'Skladbu jsi zahrál s fantastickou lehkostí, rytmickou jistotou a čistotou.';
    } else if (result.accuracy >= 75) {
      if (starsEl) starsEl.textContent = '⭐⭐';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Skvělý rytmus & čistota!';
      if (gradeDescEl) gradeDescEl.textContent = 'Pevné držení tempa i čisté akordy. Jen pár drobných zaváhání.';
    } else if (result.accuracy >= 50) {
      if (starsEl) starsEl.textContent = '⭐';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Dobrá práce, pokračuj!';
      if (gradeDescEl) gradeDescEl.textContent = 'Základ máš v prstech, pravidelný trénink ti dodá větší plynulost.';
    } else {
      if (starsEl) starsEl.textContent = '🎯';
      if (gradeTitleEl) gradeTitleEl.textContent = 'Trénink dělá mistra!';
      if (gradeDescEl) gradeDescEl.textContent = 'Zpomal tempo na 0.75× a soustřeď se na včasný dopad prstů.';
    }

    // Detailed Performance Analysis: Co ti šlo skvěle vs. Kde zapracovat
    const strengthsEl = document.getElementById('results-strengths-list');
    const weaknessesEl = document.getElementById('results-weaknesses-list');

    const breakdown = result.chordBreakdown || [];
    const strongChords = breakdown.filter(c => c.accuracy >= 80);
    const weakChords = breakdown.filter(c => c.accuracy < 80 || c.miss > 0);

    if (strengthsEl) {
      let sHtml = '';
      if (strongChords.length > 0) {
        sHtml += `<li><span style="color: #34d399; font-weight: 800;">✓</span> <div><strong>Zvládnuté akordy:</strong> ${strongChords.map(c => `<code>${c.chord}</code> (${c.accuracy} %)`).join(', ')}</div></li>`;
      }
      if (result.perfectCount > 0) {
        sHtml += `<li><span style="color: #34d399; font-weight: 800;">✓</span> <div><strong>Perfektní načasování:</strong> ${result.perfectCount} úderů zahraných přímo na dobu.</div></li>`;
      }
      if (result.maxCombo >= 4) {
        sHtml += `<li><span style="color: #34d399; font-weight: 800;">✓</span> <div><strong>Plynulost hry:</strong> Šňůra ${result.maxCombo} úderů v tempu bez přerušení.</div></li>`;
      }
      if (!sHtml) {
        sHtml = `<li><span style="color: #34d399; font-weight: 800;">✓</span> <div><strong>Hudební odvaha:</strong> Dokončil jsi celou skladbu až do konce!</div></li>`;
      }
      strengthsEl.innerHTML = sHtml;
    }

    if (weaknessesEl) {
      let wHtml = '';
      if (weakChords.length > 0) {
        wHtml += `<li><span style="color: #fbbf24; font-weight: 800;">⚠️</span> <div><strong>Problémové akordy:</strong> ${weakChords.map(c => `<code>${c.chord}</code> (${c.miss}× zmeškáno, ${c.accuracy} %)`).join(', ')}</div></li>`;
      }
      if (result.missCount > 0) {
        wHtml += `<li><span style="color: #60a5fa; font-weight: 800;">💡</span> <div><strong>Uvolněné zápěstí:</strong> Hraj uvolněněji a drž prsty blízko pražců pro čistý zvuk.</div></li>`;
      }
      if (result.accuracy < 75) {
        wHtml += `<li><span style="color: #a78bfa; font-weight: 800;">⏱️</span> <div><strong>Doporučené tempo:</strong> Vyzkoušej skladbu v tempu 0.75× a zrychli až po zažití přechodů.</div></li>`;
      }
      if (!wHtml) {
        wHtml = `<li><span style="color: #34d399; font-weight: 800;">✨</span> <div><strong>Čistá hra bez chyb!</strong> Všechny akordy i údery byly zahrány naprosto čistě.</div></li>`;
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
      breakdownEl.innerHTML = `
        <span style="color: #34d399;">Perfektní: ${result.perfectCount}</span>
        <span style="color: #60a5fa; margin-left: 1rem;">Dobře: ${result.goodCount}</span>
        <span style="color: #f87171; margin-left: 1rem;">Mimo/Zmeškáno: ${result.missCount}</span>
      `;
    }

    // Trophy icon based on accuracy
    const trophyEl = document.getElementById('results-trophy');
    if (trophyEl) {
      if (result.accuracy >= 90) trophyEl.textContent = '🥇';
      else if (result.accuracy >= 75) trophyEl.textContent = '🥈';
      else if (result.accuracy >= 50) trophyEl.textContent = '🥉';
      else trophyEl.textContent = '🎸';
    }

    // Mistakes warning & recommendation
    const mistakesAlert = document.getElementById('results-mistakes-alert');
    if (mistakesAlert) {
      if (result.mistakes && result.mistakes.length > 0) {
        const uniqueChords = [...new Set(result.mistakes.map(m => m.chord).filter(Boolean))];
        mistakesAlert.style.display = 'block';
        mistakesAlert.innerHTML = `
          ⚠️ <strong>Zaznamenáno ${result.mistakes.length} nepřesností!</strong><br>
          Nejvíce ti dělaly potíže akordy: <strong>${uniqueChords.join(', ')}</strong>.<br>
          Tyto chyby byly automaticky uloženy do tvé sekce <em>Trénink</em>, kde si je můžeš cíleně procvičit.
        `;
      } else {
        mistakesAlert.style.display = 'block';
        mistakesAlert.style.background = 'rgba(16, 185, 129, 0.15)';
        mistakesAlert.style.borderColor = 'rgba(16, 185, 129, 0.35)';
        mistakesAlert.style.color = '#34d399';
        mistakesAlert.innerHTML = `
          🌟 <strong>Čistá hra bez chyb!</strong> Skvělý rytmus a prstoklad.
        `;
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
  }
};

// Initialize App on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.App.init();
});
