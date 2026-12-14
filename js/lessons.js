/**
 * Melodrio - Kytarová škola (Lessons Module)
 * Spravuje vykreslování přehledu lekcí (etapy 1 až 6, celkem 48 lekcí),
 * průchod lekcí, interaktivní teorii, herní cvičení v dálnici a ověřovací kvízy.
 */

window.Lessons = {
  get data() {
    return (window.LESSONS_DATA && window.LESSONS_DATA.length > 0)
      ? window.LESSONS_DATA
      : (window.STAGE1_LESSONS || []);
  },

  _currentStageFilter: 'all',

  setStageFilter(stageId) {
    this._currentStageFilter = stageId;
    this.renderLessonList();
  },

  getLesson(id) {
    const numId = Number(id);
    return this.data.find(l => l.id === numId);
  },

  getLessonsByStage(stageId) {
    const numStage = Number(stageId);
    return this.data.filter(l => l.stage === numStage);
  },

  /**
   * Spustí praktické cvičení k dané lekci v herní dálnici (SongPlayer).
   * Připraveno pro Fázi 3 (odposlech mikrofonem).
   */
  startLessonWorkout(lesson) {
    if (!lesson) return;
    const pw = lesson.practiceWorkout || {};
    const chords = (pw.chords && pw.chords.length > 0) ? pw.chords : ['Em', 'Am'];
    const pattern = pw.strummingPattern || 'basic4';
    const bpm = pw.bpm || 80;
    const totalBars = pw.bars || 16;

    const workoutSong = {
      id: 9000 + lesson.id,
      title: pw.title || `Trénink: ${lesson.title}`,
      artist: `Lekce ${lesson.id} • ${lesson.stageName}`,
      difficulty: 'Trénink',
      bpm: bpm,
      initialTempo: 1.0,
      strummingPattern: pattern,
      chords: chords,
      isTransitionWorkout: true,
      isLessonWorkout: true,
      lessonId: lesson.id,
      measures: totalBars,
      lyrics: `Tréninkové cvičení k lekci ${lesson.id}: ${lesson.title}.\nProcvičuj akordy: ${chords.join(' – ')}.\nRytmus: ${pattern} • Tempo: ${bpm} BPM.\nZapni mikrofon přímo v horní liště herní dálnice pro kontrolu akordů, rytmu i směru úderu.`
    };

    if (window.App && typeof window.App.launchSongPlayer === 'function') {
      window.App.launchSongPlayer(workoutSong);
    }
  },

  /**
   * Zopakování / procvičení lekce.
   */
  practiceReview(lessonId) {
    const lesson = this.getLesson(lessonId);
    if (!lesson) return;
    if (lesson.practiceWorkout) {
      this.startLessonWorkout(lesson);
    } else {
      if (window.App && typeof window.App.showView === 'function') {
        window.App.showView('practice');
        if (window.Practice && typeof window.Practice.switchSubTab === 'function') {
          window.Practice.switchSubTab('review');
          if (typeof window.Practice.setReviewStage === 'function') {
            window.Practice.setReviewStage(lesson.stage);
            window.Practice.setReviewLesson(lesson.id);
          }
        }
      }
    }
  },

  renderLessonList() {
    const listContainer = document.getElementById('lessons-list');
    const detailContainer = document.getElementById('lesson-detail');

    if (!listContainer) {
      console.warn('[Lessons] Kontejner #lessons-list nebyl nalezen.');
      return;
    }

    if (detailContainer) {
      detailContainer.classList.add('hidden');
    }
    listContainer.classList.remove('hidden');

    const completedIds = window.Progress ? window.Progress.getCompletedLessons() : [];
    const isGod = Boolean(window.Auth && typeof window.Auth.isGod === 'function' && window.Auth.isGod());

    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const allStages = [
      { id: 1, name: 'Garáž', subtitle: 'Lekce 1–8 · Seznámení s nástrojem, ladění, tóny a první mollové akordy' },
      { id: 2, name: 'Otevřená scéna', subtitle: 'Lekce 9–16 · Durové akordy, táborákový rytmus a progrese G–C–D' },
      { id: 3, name: 'Hospoda', subtitle: 'Lekce 17–24 · Tóny na hmatníku, Dm a A, 3/4 valčík, vybrnkávání a kapodastr' },
      { id: 4, name: 'Klub', subtitle: 'Lekce 25–32 · Sedmičkové akordy, 12taktové blues, palm muting, power akordy a pentatonika' },
      { id: 5, name: 'Koncertní sál', subtitle: 'Lekce 33–40 · Barré akordy (F dur, Hm), stavba akordů, Travis picking a kvintový kruh' },
      { id: 6, name: 'Stadion', subtitle: 'Lekce 41–48 · Sólové bendingy, slide, spider cvičení, pódiový zvuk a finále' }
    ];

    const currentFilter = this._currentStageFilter;
    const stagesToRender = currentFilter === 'all'
      ? allStages
      : allStages.filter(st => st.id === Number(currentFilter));

    let html = `
      <div class="lessons-filter-bar" role="tablist" aria-label="Filtr etap">
        <button
          type="button"
          class="lessons-filter-btn ${currentFilter === 'all' ? 'active' : ''}"
          onclick="Lessons.setStageFilter('all')"
        >
          Všechny (1–48)
        </button>
        ${allStages.map(st => `
          <button
            type="button"
            class="lessons-filter-btn ${currentFilter === String(st.id) ? 'active' : ''}"
            onclick="Lessons.setStageFilter('${st.id}')"
          >
            ${romans[st.id - 1]}. ${st.name}
          </button>
        `).join('')}
      </div>
    `;

    stagesToRender.forEach((stage) => {
      const stageLessons = this.getLessonsByStage(stage.id);
      if (stageLessons.length === 0) return;

      const stageCompletedCount = isGod ? stageLessons.length : stageLessons.filter(l => completedIds.includes(l.id)).length;

      html += `
        <div class="stage-section">
          <div class="stage-header">
            <div>
              <div class="stage-header-title">
                <span class="stage-roman">${romans[stage.id - 1]}.</span>
                <h2>${stage.name}</h2>
              </div>
              <p class="view-subtitle" style="margin-top: 4px;">${stage.subtitle}</p>
            </div>
            <span class="stage-header-meta">${stageCompletedCount} / ${stageLessons.length} dokončeno</span>
          </div>
          <div class="lessons-grid">
      `;

      stageLessons.forEach(lesson => {
        const isCompleted = isGod || completedIds.includes(lesson.id);
        const prevCompleted = lesson.id === 1 || completedIds.includes(lesson.id - 1);
        const isUnlocked = isGod || isCompleted || prevCompleted;
        const isCurrent = !isGod && !isCompleted && isUnlocked;

        let statusClass = 'locked';
        let statusTag = '<span class="tag-stamp">Zamčeno</span>';
        let buttonText = 'Zamčeno';
        let buttonClass = 'btn btn-ghost btn-sm';
        let disabledAttr = 'disabled';

        if (isCompleted) {
          statusClass = isGod ? 'completed god-completed' : 'completed';
          statusTag = `<span class="tag-stamp ${isGod ? 'is-gold' : 'is-ok'}">${isGod ? 'Správce' : 'Hotovo'}</span>`;
          buttonText = isGod ? 'Otevřít' : 'Zopakovat';
          buttonClass = 'btn btn-secondary btn-sm';
          disabledAttr = '';
        } else if (isCurrent) {
          statusClass = 'current active';
          statusTag = '<span class="tag-stamp is-accent">Na řadě</span>';
          buttonText = 'Spustit →';
          buttonClass = 'btn btn-primary btn-sm';
          disabledAttr = '';
        }

        const isTheory = lesson.type === 'theory';
        const typeTag = `<span class="tag-stamp">${isTheory ? 'Teorie' : 'Praxe'}</span>`;

        let songTagHtml = '';
        if (window.App && Array.isArray(window.App.SONGS_25)) {
          const s = window.App.SONGS_25.find(song => song.unlockLesson === lesson.id || (lesson.unlockedSongId && song.id === lesson.unlockedSongId));
          if (s) {
            const isSongUnlocked = isGod || isCompleted;
            songTagHtml = isSongUnlocked
              ? `<button type="button" class="tag-stamp is-accent" style="cursor:pointer;" onclick="event.stopPropagation(); window.App.launchSongPlayer(window.App.SONGS_25.find(song => song.id === ${s.id}))" title="Přehrát odemčenou skladbu">Píseň: ${s.title}</button>`
              : `<span class="tag-stamp" title="Odemkne se po dokončení lekce">Odemkne: ${s.title}</span>`;
          }
        }

        html += `
          <div class="lesson-card ${statusClass}" data-lesson-id="${lesson.id}" style="${isUnlocked ? 'cursor: pointer;' : ''}">
            <div class="lesson-num-col">${String(lesson.id).padStart(2, '0')}</div>
            <div class="lesson-main-col">
              <div class="lesson-title-line">
                <span class="lesson-card-title">${lesson.title}</span>
                ${typeTag}
                ${songTagHtml}
              </div>
              <p class="lesson-card-desc">${lesson.description}</p>
            </div>
            <div class="lesson-meta-col">
              <span class="mono" style="font-size: 0.74rem; color: var(--ink-muted);">+${lesson.xpReward} XP</span>
              ${statusTag}
            </div>
            <div>
              <button type="button" class="${buttonClass} start-lesson-btn" data-lesson-id="${lesson.id}" ${disabledAttr}>
                ${buttonText}
              </button>
            </div>
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    });

    listContainer.innerHTML = html;

    listContainer.querySelectorAll('.lesson-card').forEach(card => {
      const lessonId = Number(card.dataset.lessonId);
      const isCompleted = completedIds.includes(lessonId);
      const isUnlocked = isGod || lessonId === 1 || isCompleted || completedIds.includes(lessonId - 1);

      if (isUnlocked) {
        card.addEventListener('click', (e) => {
          if (e.target.closest('button') && e.target.closest('button').disabled) return;
          if (window.Sounds && typeof window.Sounds.playClick === 'function') {
            window.Sounds.playClick();
          }
          window.location.hash = `#/lesson/${lessonId}`;
        });
      }
    });
  },

  _currentLessonId: null,
  _currentStep: 0,
  _quizState: {
    currentQuestion: 0,
    correct: 0,
    total: 0,
    answered: [],
    hadErrorInQuestion: false,
    perfectScore: true
  },

  renderLessonDetail(id) {
    const lesson = this.getLesson(id);
    if (!lesson) {
      console.error(`[Lessons] Lekce s ID ${id} nebyla nalezena.`);
      return;
    }

    const listContainer = document.getElementById('lessons-list');
    const detailContainer = document.getElementById('lesson-detail');

    if (!detailContainer) {
      console.warn('[Lessons] Kontejner #lesson-detail nebyl nalezen.');
      return;
    }

    if (listContainer) {
      listContainer.classList.add('hidden');
    }
    detailContainer.classList.remove('hidden');

    this._currentLessonId = lesson.id;
    this._currentStep = 0;
    this._quizState = {
      currentQuestion: 0,
      correct: 0,
      total: lesson.quiz.length,
      answered: [],
      hadErrorInQuestion: false,
      perfectScore: true
    };

    const isTheory = lesson.type === 'theory';

    detailContainer.innerHTML = `
      <div class="lesson-detail-topbar">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-back-to-lessons">
          ← Zpět na přehled lekcí
        </button>
        <div class="flex items-center gap-2" style="flex-wrap: wrap;">
          <span class="tag-stamp">${lesson.stageName}</span>
          <span class="tag-stamp">${isTheory ? 'Teorie' : 'Praxe'}</span>
          <span class="tag-stamp is-accent">+${lesson.xpReward} XP</span>
        </div>
      </div>

      <div style="margin-bottom: 24px;">
        <div class="mono" style="font-size: 0.78rem; color: var(--ink-muted); margin-bottom: 6px;">Lekce ${String(lesson.id).padStart(2, '0')} / 48</div>
        <h1 class="lesson-detail-title">${lesson.title}</h1>
        <p style="max-width: 64ch; font-size: 0.95rem; color: var(--ink-secondary);">${lesson.description}</p>

        <div class="lesson-progress-strip">
          <div class="lesson-progress-labels">
            <span id="lesson-progress-text">Krok 1 z ${lesson.steps.length}: ${lesson.steps[0].title}</span>
            <span id="lesson-progress-percent">0 %</span>
          </div>
          <div class="xp-bar mini">
            <div id="lesson-progress-fill" class="progress-bar-fill" style="width: 0%;"></div>
          </div>
        </div>
      </div>

      <div class="lesson-step-card" id="lesson-step-container"></div>
    `;

    const backBtn = document.getElementById('btn-back-to-lessons');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        window.location.hash = '#/lessons';
      });
    }

    this._renderStep(lesson, 0);
  },

  _renderStep(lesson, stepIndex) {
    const stepContainer = document.getElementById('lesson-step-container');
    if (!stepContainer) return;

    this._currentStep = stepIndex;
    const step = lesson.steps[stepIndex];
    const totalStepsAndQuiz = lesson.steps.length + 1;
    const progressPercent = Math.round((stepIndex / totalStepsAndQuiz) * 100);

    const progressText = document.getElementById('lesson-progress-text');
    const progressPercentEl = document.getElementById('lesson-progress-percent');
    const progressFill = document.getElementById('lesson-progress-fill');

    if (progressText) progressText.innerText = `Krok ${stepIndex + 1} z ${lesson.steps.length}: ${step.title}`;
    if (progressPercentEl) progressPercentEl.innerText = `${progressPercent}%`;
    if (progressFill) progressFill.style.width = `${progressPercent}%`;

    const isFirstStep = stepIndex === 0;
    const isLastStep = stepIndex === lesson.steps.length - 1;

    // Workout box for practical lessons
    let workoutBoxHtml = '';
    if (lesson.practiceWorkout && isLastStep) {
      const pw = lesson.practiceWorkout;
      workoutBoxHtml = `
        <div class="lesson-song-reward-box">
          <div>
            <h4 style="font-family: var(--font-display); font-size: 1.15rem; margin-bottom: 4px; color: var(--ink-primary);">
              ${pw.title || 'Praktický trénink na herní dráze'}
            </h4>
            <p style="font-size: 0.85rem; color: var(--ink-secondary); margin: 0 0 4px;">
              Akordy: <strong>${(pw.chords || []).join(' – ')}</strong> · Rytmus: <strong>${pw.strummingPattern || '4/4'}</strong> · Tempo: <strong>${pw.bpm || 80} BPM</strong>
            </p>
            <p style="font-size: 0.78rem; color: var(--semantic-ok-text); margin: 0;">
              Živý odposlech připraven: na herní dráze zapni Mikrofon pro kontrolu akordů, času i směru úderu (↓ / ↑).
            </p>
          </div>
          <button type="button" class="btn btn-accent btn-sm" id="btn-step-launch-workout">
            Spustit trénink na dráze →
          </button>
        </div>
      `;
    }

    // Theory interactive challenge box
    let theoryBoxHtml = '';
    if (lesson.theoryExercise && isLastStep) {
      const te = lesson.theoryExercise;
      theoryBoxHtml = `
        <div class="lesson-tip-box">
          <h4 style="font-family: var(--font-display); font-size: 1.1rem; margin-bottom: 6px; color: var(--ink-primary);">
            ${te.title || 'Teoretické cvičení'}
          </h4>
          <p style="font-size: 0.86rem; color: var(--ink-secondary); margin-bottom: 10px;">
            Ověř si orientaci na hmatníku a klíčové pojmy před závěrečným kvízem.
          </p>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            ${(te.questions || []).map((q, idx) => `
              <div style="padding: 10px 12px; background: var(--bg-surface); border: var(--hairline); display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
                <span style="color: var(--ink-primary); font-size: 0.88rem;">${idx + 1}. Kde leží tón <strong>${q.note}</strong> na ${q.string}. struně?</span>
                <span class="tag-stamp">${q.hint}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    stepContainer.innerHTML = `
      <div class="panel-head">
        <div>
          <span class="mono" style="font-size: 0.74rem; color: var(--ink-muted);">Krok ${stepIndex + 1} z ${lesson.steps.length}</span>
          <h2 style="margin-top: 4px;">${step.title}</h2>
        </div>
      </div>

      <div class="lesson-step-body">
        ${step.content}
      </div>

      ${workoutBoxHtml}
      ${theoryBoxHtml}

      <div class="lesson-step-nav">
        <button type="button" class="btn btn-secondary" id="btn-prev-step" ${isFirstStep ? 'disabled' : ''}>
          ← Předchozí krok
        </button>

        ${isLastStep ? `
          <button type="button" class="btn btn-primary" id="btn-start-quiz">
            Přejít na kvíz (${lesson.quiz.length} otázek) →
          </button>
        ` : `
          <button type="button" class="btn btn-primary" id="btn-next-step">
            Další krok →
          </button>
        `}
      </div>
    `;

    const prevBtn = document.getElementById('btn-prev-step');
    const nextBtn = document.getElementById('btn-next-step');
    const startQuizBtn = document.getElementById('btn-start-quiz');
    const workoutBtn = document.getElementById('btn-step-launch-workout');

    if (workoutBtn) {
      workoutBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        this.startLessonWorkout(lesson);
      });
    }

    if (prevBtn && !isFirstStep) {
      prevBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        this._renderStep(lesson, stepIndex - 1);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        this._renderStep(lesson, stepIndex + 1);
      });
    }

    if (startQuizBtn) {
      startQuizBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        this._renderQuiz(lesson);
      });
    }
  },

  _renderQuiz(lesson) {
    const stepContainer = document.getElementById('lesson-step-container');
    if (!stepContainer) return;

    const qIdx = this._quizState.currentQuestion;
    const totalQ = lesson.quiz.length;
    const q = lesson.quiz[qIdx];

    const totalStepsAndQuiz = lesson.steps.length + 1;
    const quizProgress = lesson.steps.length + ((qIdx) / totalQ);
    const progressPercent = Math.round((quizProgress / totalStepsAndQuiz) * 100);

    const progressText = document.getElementById('lesson-progress-text');
    const progressPercentEl = document.getElementById('lesson-progress-percent');
    const progressFill = document.getElementById('lesson-progress-fill');

    if (progressText) progressText.innerText = `Kvíz — Otázka ${qIdx + 1} z ${totalQ}`;
    if (progressPercentEl) progressPercentEl.innerText = `${progressPercent}%`;
    if (progressFill) progressFill.style.width = `${progressPercent}%`;

    const isLastQ = qIdx === totalQ - 1;

    const letters = ['A', 'B', 'C', 'D', 'E'];
    stepContainer.innerHTML = `
      <div class="quiz-header">
        <div>
          <span class="mono" style="font-size: 0.74rem; color: var(--accent);">Ověření znalostí</span>
          <h2 style="margin-top: 2px;">Otázka ${qIdx + 1} z ${totalQ}</h2>
        </div>
        <span class="tag-stamp">Skóre: ${this._quizState.correct} / ${qIdx}</span>
      </div>

      <div>
        <h3 class="quiz-question-text">${q.question}</h3>
        <div class="quiz-options" id="quiz-options-container">
          ${q.options.map((option, index) => `
            <button type="button" class="quiz-option" data-index="${index}">
              <span class="option-indicator">${letters[index] || index + 1}</span>
              <span class="option-text">${option}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div id="quiz-feedback-box" class="quiz-feedback hidden"></div>

      <div class="lesson-step-nav" style="justify-content: flex-end;">
        <button type="button" class="btn btn-primary hidden" id="btn-quiz-next">
          ${isLastQ ? 'Vyhodnotit kvíz →' : 'Další otázka →'}
        </button>
      </div>
    `;

    const optionsContainer = document.getElementById('quiz-options-container');
    const feedbackBox = document.getElementById('quiz-feedback-box');
    const nextBtn = document.getElementById('btn-quiz-next');
    let hasAnsweredCurrent = false;

    optionsContainer.querySelectorAll('.quiz-option').forEach(btn => {
      btn.addEventListener('click', () => {
        if (hasAnsweredCurrent) return;
        hasAnsweredCurrent = true;

        const selectedIndex = Number(btn.dataset.index);
        const isCorrect = selectedIndex === q.correct;

        optionsContainer.querySelectorAll('.quiz-option').forEach(b => {
          b.disabled = true;
          b.style.cursor = 'default';
        });

        if (isCorrect) {
          btn.classList.add('correct');
          const indicator = btn.querySelector('.option-indicator');
          if (indicator) {
            indicator.innerText = '✓';
            indicator.style.opacity = '1';
          }

          if (!this._quizState.hadErrorInQuestion) {
            this._quizState.correct++;
          }

          if (window.Progress && typeof window.Progress.recordPracticeActivity === 'function') {
            window.Progress.recordPracticeActivity();
          }

          if (window.Sounds && typeof window.Sounds.playSuccess === 'function') {
            window.Sounds.playSuccess();
          }

          feedbackBox.className = 'quiz-feedback is-ok';
          feedbackBox.innerHTML = `
            <strong style="color: var(--semantic-ok-text);">Správně.</strong>
            <p style="margin-top: 4px; color: var(--ink-primary);">${q.explanation || 'Pokračuj na další otázku.'}</p>
          `;
          feedbackBox.classList.remove('hidden');
        } else {
          btn.classList.add('wrong', 'animate-shake');
          const wrongIndicator = btn.querySelector('.option-indicator');
          if (wrongIndicator) {
            wrongIndicator.innerText = '✕';
            wrongIndicator.style.opacity = '1';
          }

          this._quizState.hadErrorInQuestion = true;
          this._quizState.perfectScore = false;

          const correctBtn = optionsContainer.querySelector(`[data-index="${q.correct}"]`);
          if (correctBtn) {
            correctBtn.classList.add('correct');
            const rightIndicator = correctBtn.querySelector('.option-indicator');
            if (rightIndicator) {
              rightIndicator.innerText = '✓';
              rightIndicator.style.opacity = '1';
            }
          }

          if (window.Sounds && typeof window.Sounds.playError === 'function') {
            window.Sounds.playError();
          }

          feedbackBox.className = 'quiz-feedback is-err';
          feedbackBox.innerHTML = `
            <strong style="color: var(--semantic-err-text);">Nesprávná odpověď.</strong>
            <p style="margin-top: 4px; color: var(--ink-primary);">${q.explanation || `Správná odpověď: <strong>${q.options[q.correct]}</strong>.`}</p>
          `;
          feedbackBox.classList.remove('hidden');
        }

        if (nextBtn) {
          nextBtn.classList.remove('hidden');
          nextBtn.classList.add('animate-scaleIn');
        }
      });
    });

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }

        if (isLastQ) {
          this._showQuizResults(lesson);
        } else {
          this._quizState.currentQuestion++;
          this._quizState.hadErrorInQuestion = false;
          this._renderQuiz(lesson);
        }
      });
    }
  },

  _showQuizResults(lesson) {
    const stepContainer = document.getElementById('lesson-step-container');
    if (!stepContainer) return;

    const correct = this._quizState.correct;
    const total = lesson.quiz.length;
    const isPerfect = (correct === total) && this._quizState.perfectScore;

    const baseXP = lesson.xpReward || 50;
    const perfectBonus = isPerfect ? 25 : 0;
    const noMistakesBonus = isPerfect ? 15 : 0;
    const totalEarnedXP = baseXP + perfectBonus + noMistakesBonus;

    if (window.Progress) {
      window.Progress.addXP(totalEarnedXP);
      window.Progress.markLessonComplete(lesson.id);
      if (typeof window.Progress.recordPracticeActivity === 'function') {
        window.Progress.recordPracticeActivity();
      }

      if (isPerfect) {
        window.Progress.recordPerfectQuiz();
      } else {
        window.Progress.resetPerfectQuizStreak();
      }
    }

    if (isPerfect) {
      if (window.UI && typeof window.UI.showConfetti === 'function') {
        window.UI.showConfetti();
      }
    }

    if (window.Sounds && typeof window.Sounds.playComplete === 'function') {
      window.Sounds.playComplete();
    }

    const progressText = document.getElementById('lesson-progress-text');
    const progressPercentEl = document.getElementById('lesson-progress-percent');
    const progressFill = document.getElementById('lesson-progress-fill');

    if (progressText) progressText.innerText = 'Lekce dokončena!';
    if (progressPercentEl) progressPercentEl.innerText = '100%';
    if (progressFill) progressFill.style.width = '100%';

    const nextLesson = this.getLesson(lesson.id + 1);

    // Check if song was unlocked
    let unlockedSong = null;
    if (lesson.unlockedSongId && window.App && Array.isArray(window.App.SONGS_25)) {
      unlockedSong = window.App.SONGS_25.find(s => s.id === lesson.unlockedSongId);
    }

    stepContainer.innerHTML = `
      <div>
        <div class="panel-head">
          <div>
            <span class="mono" style="font-size: 0.74rem; color: var(--semantic-ok-text);">LEKCE ${String(lesson.id).padStart(2, '0')} · DOKONČENO</span>
            <h2 style="margin-top: 4px;">${isPerfect ? 'Bezchybný výsledek' : 'Lekce dokončena'}</h2>
          </div>
          <span class="tag-stamp is-accent">+${totalEarnedXP} XP</span>
        </div>

        <p style="margin-bottom: 18px;">
          Dokončil jsi lekci <strong>${lesson.id}. ${lesson.title}</strong> (${correct} z ${total} správných odpovědí).
        </p>

        ${unlockedSong ? `
          <div class="lesson-song-reward-box" style="margin-bottom: 20px;">
            <div>
              <div class="mono" style="font-size: 0.72rem; color: var(--accent-bright);">Odemčená skladba</div>
              <strong style="font-family: var(--font-display); font-size: 1.2rem; display: block; margin-top: 2px;">${unlockedSong.title}</strong>
              <span style="font-size: 0.82rem; color: var(--ink-secondary);">${unlockedSong.artist} · ${unlockedSong.difficulty} · ${(unlockedSong.chords || []).join(' – ')}</span>
            </div>
            <button type="button" class="btn btn-accent btn-sm" id="btn-play-unlocked-song">
              Zahrát na dráze →
            </button>
          </div>
        ` : ''}

        <div style="border: var(--hairline); background: var(--bg-canvas); margin-bottom: 22px;">
          <div style="display: flex; justify-content: space-between; padding: 10px 14px; border-bottom: var(--hairline); font-size: 0.88rem;">
            <span style="color: var(--ink-secondary);">Správné odpovědi v kvízu</span>
            <strong class="mono">${correct} / ${total}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 10px 14px; border-bottom: var(--hairline); font-size: 0.88rem;">
            <span style="color: var(--ink-secondary);">Základní odměna za lekci</span>
            <strong class="mono">+${baseXP} XP</strong>
          </div>
          ${isPerfect ? `
            <div style="display: flex; justify-content: space-between; padding: 10px 14px; border-bottom: var(--hairline); font-size: 0.88rem; color: var(--semantic-ok-text);">
              <span>Bonus za 100 % bez chyby</span>
              <strong class="mono">+${perfectBonus + noMistakesBonus} XP</strong>
            </div>
          ` : ''}
          <div style="display: flex; justify-content: space-between; padding: 12px 14px; font-weight: 600;">
            <span>Celkem získáno</span>
            <span class="mono" style="color: var(--accent-bright);">+${totalEarnedXP} XP</span>
          </div>
        </div>

        <div class="results-actions">
          <button type="button" class="btn btn-secondary" id="btn-result-overview">Přehled lekcí</button>
          <button type="button" class="btn btn-ghost" id="btn-result-retry">Zopakovat</button>
          <button type="button" class="btn btn-secondary" id="btn-result-practice-review">Procvičit látku</button>
          ${nextLesson ? `
            <button type="button" class="btn btn-primary" id="btn-result-next">
              Další lekce (${nextLesson.id}. ${nextLesson.title}) →
            </button>
          ` : `
            <button type="button" class="btn btn-primary" id="btn-result-overview-2">
              Přehled lekcí
            </button>
          `}
        </div>
      </div>
    `;

    const overviewBtn = document.getElementById('btn-result-overview');
    const overviewBtn2 = document.getElementById('btn-result-overview-2');
    const retryBtn = document.getElementById('btn-result-retry');
    const nextBtn = document.getElementById('btn-result-next');
    const practiceReviewBtn = document.getElementById('btn-result-practice-review');
    const playSongBtn = document.getElementById('btn-play-unlocked-song');

    if (playSongBtn && unlockedSong) {
      playSongBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        if (window.App && typeof window.App.launchSongPlayer === 'function') {
          window.App.launchSongPlayer(unlockedSong);
        }
      });
    }

    if (practiceReviewBtn) {
      practiceReviewBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        this.practiceReview(lesson.id);
      });
    }

    const goToOverview = () => {
      if (window.Sounds && typeof window.Sounds.playClick === 'function') {
        window.Sounds.playClick();
      }
      window.location.hash = '#/lessons';
    };

    if (overviewBtn) overviewBtn.addEventListener('click', goToOverview);
    if (overviewBtn2) overviewBtn2.addEventListener('click', goToOverview);

    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        this.renderLessonDetail(lesson.id);
      });
    }

    if (nextBtn && nextLesson) {
      nextBtn.addEventListener('click', () => {
        if (window.Sounds && typeof window.Sounds.playClick === 'function') {
          window.Sounds.playClick();
        }
        window.location.hash = `#/lesson/${nextLesson.id}`;
      });
    }
  }
};
