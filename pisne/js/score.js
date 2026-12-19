/**
 * Melodrio Písně — SVG renderer pro noty a tabulatury.
 * Obě zobrazení sdílejí stejnou časovou osu, takže se snadno synchronizuje
 * přehrávání, zvýraznění aktuální noty i posouvání.
 */
(function () {
  'use strict';

  const U = window.PisneUtils;

  const PX_PER_BEAT = 64;
  const MEASURE_GAP = 28;
  const PAD_LEFT = 10;
  const PAD_RIGHT = 52;

  const NOTATION = {
    widthHeader: 190,
    height: 246,
    staffTop: 54,
    lineGap: 13,
    staffBottom: 106,
    lyricRows: [202, 218]
  };

  const TAB = {
    widthHeader: 96,
    height: 238,
    top: 46,
    gap: 18,
    lyricRows: [196, 212]
  };

  function esc(value) {
    return U.escapeHtml(value);
  }

  function keySignatureMarkup(song, conf) {
    const count = Math.min(7, Math.abs(Math.round(Number(song.keyAccidentals) || 0)));
    if (!count) return '';
    const sharpOrder = [38, 35, 39, 36, 33, 37, 34];
    const flatOrder = [34, 37, 33, 36, 32, 35, 31];
    const positive = Number(song.keyAccidentals) > 0;
    const order = positive ? sharpOrder : flatOrder;
    const symbol = positive ? '♯' : '♭';
    const baseX = 100;
    const spacing = 11;
    let markup = '';
    for (let i = 0; i < count; i++) {
      const y = conf.staffBottom - (order[i] - 30) * (conf.lineGap / 2);
      const x = baseX + i * spacing;
      markup += `<text class="key-accidental" x="${x}" y="${y + 5}" text-anchor="middle">${symbol}</text>`;
    }
    return markup;
  }

  const REST_GLYPHS = {
    whole: '𝄻',
    half: '𝄼',
    quarter: '𝄽',
    eighth: '𝄾',
    sixteenth: '𝄿'
  };

  /**
   * Podle délky určí, jaká pomlka se má kreslit. Vrací i informaci,
   * jestli je pomlka tečkovaná (prodlužuje se o polovinu).
   */
  function restInfo(duration) {
    const value = Number(duration) || 1;
    if (value >= 3.5) return { kind: 'whole', dotted: false };
    if (value >= 2.5) return { kind: 'whole', dotted: true };      // celá s tečkou
    if (value >= 1.75) return { kind: 'half', dotted: false };
    if (value >= 1.25) return { kind: 'half', dotted: true };      // půlová s tečkou
    if (value >= 0.875) return { kind: 'quarter', dotted: false };
    if (value >= 0.625) return { kind: 'quarter', dotted: true };  // čtvrťová s tečkou
    if (value >= 0.375) return { kind: 'eighth', dotted: false };
    return { kind: 'sixteenth', dotted: false };
  }

  function restGlyph(duration) {
    return REST_GLYPHS[restInfo(duration).kind];
  }

  /**
   * Vykreslí pomlku správným notovým znakem. Velikost písma je svázaná
   * s mezerou mezi linkami (1 em = 4 mezery), takže znak sedí na osnovu.
   */
  function restMarkup(x, duration, centerY, lineGap = 13) {
    const info = restInfo(duration);
    const gap = Math.max(6, Number(lineGap) || 13);
    const fontSize = gap * 4;
    let markup = `<text class="rest-glyph rest-${info.kind}" x="${x}" y="${centerY}" ` +
      `font-size="${fontSize}" text-anchor="middle" dominant-baseline="middle">${REST_GLYPHS[info.kind]}</text>`;
    if (info.dotted) {
      const dotX = x + gap * 1.05;
      const dotY = info.kind === 'whole' || info.kind === 'half'
        ? centerY - gap / 2
        : centerY - gap / 3;
      markup += `<circle class="rest-dot" cx="${dotX}" cy="${dotY}" r="${Math.max(1.4, gap * 0.15)}"></circle>`;
    }
    return markup;
  }


  function layout(song, options = {}) {
    const zoom = Math.max(0.55, Math.min(1.7, Number(options.zoom) || 1));
    const mode = options.mode === 'notation' ? 'notation' : 'tab';
    const conf = mode === 'notation' ? NOTATION : TAB;
    const pxPerBeat = PX_PER_BEAT * zoom;
    const timeSignature = U.parseTimeSignature(song.timeSignature);
    const measureLen = U.measureLength(timeSignature);
    const measureWidth = measureLen * pxPerBeat;
    const startX = conf.widthHeader + PAD_LEFT;

    const notes = Array.isArray(song.notes) ? song.notes : [];
    const items = [];
    let cursor = 0;
    notes.forEach((note, index) => {
      const duration = Math.max(0.0625, Number(note.duration) || 1);
      const beat = Math.round(cursor * 10000) / 10000;
      cursor = Math.round((cursor + duration) * 10000) / 10000;
      const measure = Math.floor((beat + 0.00001) / measureLen);
      const localBeat = beat - measure * measureLen;
      const x = startX + measure * (measureWidth + MEASURE_GAP) + localBeat * pxPerBeat;
      items.push({ note, index, beat, duration, x, measure });
    });

    const total = cursor;
    const measures = Math.max(1, Math.ceil((total - 0.00001) / measureLen));
    const width = Math.max(
      startX + measureWidth + PAD_RIGHT,
      startX + measures * measureWidth + (measures - 1) * MEASURE_GAP + PAD_RIGHT
    );

    function xAtBeat(beat) {
      const safeBeat = Math.max(0, Math.min(beat, Math.max(total, measureLen * measures)));
      const measure = Math.min(measures - 1, Math.floor((safeBeat + 0.00001) / measureLen));
      const local = safeBeat - measure * measureLen;
      return startX + measure * (measureWidth + MEASURE_GAP) + local * pxPerBeat;
    }

    return {
      mode,
      conf,
      zoom,
      pxPerBeat,
      measureLen,
      measureWidth,
      measures,
      notes,
      items,
      total,
      width,
      startX,
      xAtBeat,
      finalBarX: startX + (measures - 1) * (measureWidth + MEASURE_GAP) + measureWidth
    };
  }

  /* ── Noty ────────────────────────────────────────────────────────── */
  function renderNotation(song, l) {
    const { conf, measures, measureLen, measureWidth, startX, finalBarX, width, items } = l;
    const staffTop = conf.staffTop;
    const lineGap = conf.lineGap;
    const staffBottom = conf.staffBottom;
    const centerY = (staffTop + staffBottom) / 2;
    const parts = [];

    // pozadí a pět linek
    parts.push(`<rect class="score-bg" x="0" y="0" width="${width}" height="${conf.height}" rx="14"></rect>`);
    for (let line = 0; line < 5; line++) {
      const y = staffTop + line * lineGap;
      parts.push(`<line class="staff-line" x1="20" y1="${y}" x2="${width - 24}" y2="${y}"></line>`);
    }

    // houslový klíč + takt
    parts.push(`<text class="score-clef" x="26" y="101" font-size="56">𝄞</text>`);
    parts.push(`<text class="score-time" x="78" y="73">${l.measureLen >= 1 ? U.parseTimeSignature(song.timeSignature)[0] : 4}</text>`);
    parts.push(`<text class="score-time" x="78" y="99">${U.parseTimeSignature(song.timeSignature)[1]}</text>`);
    parts.push(keySignatureMarkup(song, conf));

    // taktové čáry + čísla taktů
    for (let m = 0; m < measures; m++) {
      const x = startX + m * (measureWidth + MEASURE_GAP);
      parts.push(`<line class="measure-line" x1="${x}" y1="${staffTop}" x2="${x}" y2="${staffBottom}"></line>`);
      parts.push(`<text class="measure-number" x="${x + 2}" y="31">${m + 1}</text>`);
    }
    parts.push(`<line class="measure-line final" x1="${finalBarX}" y1="${staffTop}" x2="${finalBarX}" y2="${staffBottom}"></line>`);

    const lastLyricX = [-Infinity, -Infinity];
    const noteMarkup = [];

    items.forEach(item => {
      const { note, index, x } = item;
      const rawDuration = Number(note.duration) || 1;

      if (note.rest) {
        const centerY = staffBottom - 4 * (lineGap / 2);
        const title = `Pomlka • ${durationLabel(rawDuration)}`;
        noteMarkup.push(`
          <g class="score-note score-rest" data-note-index="${index}" data-note-x="${x}" role="button" tabindex="0" aria-label="${esc(title)}">
            <title>${esc(title)}</title>
            <rect class="note-focus" x="${x - 11}" y="18" width="22" height="${conf.height - 34}" rx="8"></rect>
            ${restMarkup(x, rawDuration, centerY, lineGap)}
          </g>
        `);
        return;
      }

      const info = U.midiToParts(note.midi);
      const y = staffBottom - (info.degree - 30) * (lineGap / 2);
      const isWhole = rawDuration >= 3.5;
      const isHollow = rawDuration >= 1.5;
      const hasStem = !isWhole;
      const dotted = [0.75, 1.5, 3].includes(rawDuration);
      const flags = rawDuration <= 0.25 ? 2 : rawDuration <= 0.75 ? 1 : 0;
      const stemUp = y >= centerY;
      const stemX = stemUp ? x + 5.2 : x - 5.2;
      const stemEndY = stemUp ? y - 32 : y + 32;
      const clickable = [];

      // jemný sloupec pro aktivní notu
      clickable.push(`<rect class="note-focus" x="${x - 11}" y="18" width="22" height="${conf.height - 34}" rx="8"></rect>`);

      // pomocné linky
      if (info.degree > 38) {
        for (let d = 40; d <= info.degree; d += 2) {
          const ly = staffBottom - (d - 30) * (lineGap / 2);
          clickable.push(`<line class="ledger-line" x1="${x - 10}" y1="${ly}" x2="${x + 10}" y2="${ly}"></line>`);
        }
      } else if (info.degree < 30) {
        for (let d = 28; d >= info.degree; d -= 2) {
          const ly = staffBottom - (d - 30) * (lineGap / 2);
          clickable.push(`<line class="ledger-line" x1="${x - 10}" y1="${ly}" x2="${x + 10}" y2="${ly}"></line>`);
        }
      }

      if (info.accidental) {
        clickable.push(`<text class="note-accidental" x="${x - 14}" y="${y + 4}" text-anchor="middle">♯</text>`);
      }

      // nožička a praporky
      if (hasStem) {
        clickable.push(`<line class="note-stem" x1="${stemX}" y1="${y}" x2="${stemX}" y2="${stemEndY}"></line>`);
        for (let f = 0; f < flags; f++) {
          const flagY = stemEndY + (stemUp ? f * 7 : -f * 7);
          if (stemUp) {
            clickable.push(`<path class="note-flag" d="M ${stemX} ${flagY} C ${stemX + 14} ${flagY + 7}, ${stemX + 15} ${flagY + 16}, ${stemX + 4} ${flagY + 20}"></path>`);
          } else {
            clickable.push(`<path class="note-flag" d="M ${stemX} ${flagY} C ${stemX - 14} ${flagY - 7}, ${stemX - 15} ${flagY - 16}, ${stemX - 4} ${flagY - 20}"></path>`);
          }
        }
      }

      // hlava noty
      if (isWhole) {
        clickable.push(`<ellipse class="note-head is-whole" cx="${x}" cy="${y}" rx="8" ry="4.6" transform="rotate(-16 ${x} ${y})"></ellipse>`);
      } else if (isHollow) {
        clickable.push(`<ellipse class="note-head is-hollow" cx="${x}" cy="${y}" rx="6.2" ry="4.5" transform="rotate(-18 ${x} ${y})"></ellipse>`);
      } else {
        clickable.push(`<ellipse class="note-head" cx="${x}" cy="${y}" rx="6.2" ry="4.5" transform="rotate(-18 ${x} ${y})"></ellipse>`);
      }

      if (dotted) {
        clickable.push(`<circle class="note-dot" cx="${x + (stemUp ? 13 : -13)}" cy="${y}" r="1.9"></circle>`);
      }

      // slovo pod notou
      const lyric = String(note.lyric || '').trim();
      let lyricMarkup = '';
      if (lyric) {
        let row = 0;
        if (x - lastLyricX[0] < 46 && x - lastLyricX[1] < 46) row = 1;
        else if (x - lastLyricX[0] < 46) row = 1;
        lastLyricX[row] = x;
        const lyricY = conf.lyricRows[row];
        lyricMarkup = `<text class="note-lyric" x="${x}" y="${lyricY}" text-anchor="middle">${esc(lyric)}</text>`;
      }

      const title = `${U.midiLabel(note.midi)} • ${note.string}. struna, ${note.fret}. pražec • ${durationLabel(rawDuration)}`;
      noteMarkup.push(`
        <g class="score-note note-${info.name.replace('#', 'sharp')}" data-note-index="${index}" data-note-x="${x}" role="button" tabindex="0" aria-label="${esc(title)}">
          <title>${esc(title)}</title>
          ${clickable.join('')}
          ${lyricMarkup}
        </g>
      `);
    });

    parts.push(noteMarkup.join(''));

    // legenda pro slova
    parts.push(`<text class="score-caption" x="24" y="${conf.height - 10}">Slova pod notami se zobrazují po slabikách. Klikni na notu pro poslech.</text>`);

    return `<svg class="score-svg notation-svg" viewBox="0 0 ${width} ${conf.height}" width="${width}" height="${conf.height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Notový zápis písně ${esc(song.title)}">${parts.join('')}</svg>`;
  }

  /* ── Tabulatura ──────────────────────────────────────────────────── */
  function renderTab(song, l) {
    const { conf, measures, measureLen, measureWidth, startX, finalBarX, width, items } = l;
    const parts = [];
    const top = conf.top;
    const gap = conf.gap;
    const bottom = top + 5 * gap;

    parts.push(`<rect class="score-bg" x="0" y="0" width="${width}" height="${conf.height}" rx="14"></rect>`);

    // popisky strun
    const labels = ['e', 'H', 'G', 'D', 'A', 'E'];
    labels.forEach((label, i) => {
      parts.push(`<text class="tab-string-label" x="26" y="${top + i * gap + 4.5}" text-anchor="middle">${label}</text>`);
    });
    parts.push(`<text class="tab-caption" x="26" y="28" text-anchor="middle">TAB</text>`);
    const keyCount = Math.min(7, Math.abs(Math.round(Number(song.keyAccidentals) || 0)));
    if (keyCount) {
      const symbol = Number(song.keyAccidentals) > 0 ? '♯' : '♭';
      parts.push(`<text class="tab-keysig" x="48" y="27">${symbol.repeat(keyCount)}</text>`);
    }

    // linky strun
    for (let string = 0; string < 6; string++) {
      const y = top + string * gap;
      parts.push(`<line class="tab-line" x1="44" y1="${y}" x2="${width - 24}" y2="${y}"></line>`);
    }

    // takty
    for (let m = 0; m < measures; m++) {
      const x = startX + m * (measureWidth + MEASURE_GAP);
      parts.push(`<line class="measure-line tab-measure" x1="${x}" y1="${top}" x2="${x}" y2="${bottom}"></line>`);
      parts.push(`<text class="measure-number" x="${x + 2}" y="30">${m + 1}</text>`);
    }
    parts.push(`<line class="measure-line tab-measure final" x1="${finalBarX}" y1="${top}" x2="${finalBarX}" y2="${bottom}"></line>`);

    const lastLyricX = [-Infinity, -Infinity];
    const noteMarkup = [];

    items.forEach(item => {
      const { note, index, x } = item;
      const rawDuration = Number(note.duration) || 1;
      const rhythmY = bottom + 24;
      const hollow = rawDuration >= 1.5;
      const flags = rawDuration <= 0.25 ? 2 : rawDuration <= 0.75 ? 1 : 0;
      const stemX = x + 7;
      const stemTop = rhythmY;
      const stemEnd = rhythmY - 20;

      if (note.rest) {
        const restY = top + 2 * gap;
        const title = `Pomlka • ${durationLabel(rawDuration)}`;
        const clickable = [`<rect class="note-focus" x="${x - 12}" y="18" width="24" height="${conf.height - 26}" rx="8"></rect>`];
        clickable.push(`<text class="tab-rest-text" x="${x}" y="${restY + 4.5}" text-anchor="middle">r</text>`);
        clickable.push(`<line class="rhythm-stem" x1="${stemX}" y1="${stemTop}" x2="${stemX}" y2="${stemEnd}"></line>`);
        clickable.push(`<g class="tab-rhythm-rest">${restMarkup(x, rawDuration, rhythmY - 7, 6)}</g>`);
        noteMarkup.push(`
          <g class="score-note score-rest tab-note" data-note-index="${index}" data-note-x="${x}" role="button" tabindex="0" aria-label="${esc(title)}">
            <title>${esc(title)}</title>
            ${clickable.join('')}
          </g>
        `);
        return;
      }

      const string = U.STRINGS.find(s => s.num === Number(note.string)) || U.STRINGS[0];
      const y = top + (string.num - 1) * gap;
      const clickable = [];

      clickable.push(`<rect class="note-focus" x="${x - 12}" y="18" width="24" height="${conf.height - 26}" rx="8"></rect>`);
      clickable.push(`<rect class="tab-fret-bg" x="${x - 10}" y="${y - 9}" width="20" height="18" rx="5"></rect>`);
      clickable.push(`<text class="tab-fret-text" x="${x}" y="${y + 4.5}" text-anchor="middle">${note.fret}</text>`);

      // drobný rytmus pod tabulaturou
      clickable.push(`<line class="rhythm-stem" x1="${stemX}" y1="${stemTop}" x2="${stemX}" y2="${stemEnd}"></line>`);
      if (hollow) {
        clickable.push(`<ellipse class="rhythm-head hollow" cx="${x}" cy="${rhythmY}" rx="4.6" ry="3.2" transform="rotate(-16 ${x} ${rhythmY})"></ellipse>`);
      } else {
        clickable.push(`<ellipse class="rhythm-head" cx="${x}" cy="${rhythmY}" rx="4.6" ry="3.2" transform="rotate(-16 ${x} ${rhythmY})"></ellipse>`);
      }
      for (let f = 0; f < flags; f++) {
        clickable.push(`<path class="rhythm-flag" d="M ${stemX} ${stemEnd + f * 5} C ${stemX + 8} ${stemEnd + f * 5 + 4}, ${stemX + 9} ${stemEnd + f * 5 + 9}, ${stemX + 3} ${stemEnd + f * 5 + 11}"></path>`);
      }

      const lyric = String(note.lyric || '').trim();
      let lyricMarkup = '';
      if (lyric) {
        let row = 0;
        if (x - lastLyricX[0] < 44 && x - lastLyricX[1] < 44) row = 1;
        else if (x - lastLyricX[0] < 44) row = 1;
        lastLyricX[row] = x;
        lyricMarkup = `<text class="note-lyric" x="${x}" y="${conf.lyricRows[row]}" text-anchor="middle">${esc(lyric)}</text>`;
      }

      const title = `${U.midiLabel(note.midi)} • ${note.string}. struna, ${note.fret}. pražec • ${durationLabel(rawDuration)}`;
      noteMarkup.push(`
        <g class="score-note tab-note" data-note-index="${index}" data-note-x="${x}" role="button" tabindex="0" aria-label="${esc(title)}">
          <title>${esc(title)}</title>
          ${clickable.join('')}
          ${lyricMarkup}
        </g>
      `);
    });

    parts.push(noteMarkup.join(''));
    parts.push(`<text class="score-caption" x="24" y="${conf.height - 8}">Tabulatura: číslo = pražec, linka = struna. Rytmus je naznačen pod linkami.</text>`);

    return `<svg class="score-svg tab-svg" viewBox="0 0 ${width} ${conf.height}" width="${width}" height="${conf.height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Tabulatura písně ${esc(song.title)}">${parts.join('')}</svg>`;
  }

  function durationLabel(value) {
    const found = U.DURATIONS.find(item => Math.abs(item.value - value) < 0.001);
    return found ? found.label : `${value} doby`;
  }

  /* ── Veřejný controller ──────────────────────────────────────────── */
  function mount(container, song, options = {}) {
    if (!container) return null;
    const l = layout(song, options);
    container.innerHTML = l.mode === 'notation' ? renderNotation(song, l) : renderTab(song, l);
    const svg = container.querySelector('svg');
    const groups = Array.from(container.querySelectorAll('.score-note'));
    let activeIndex = -1;
    let playhead = null;

    function groupFor(index) {
      return groups[index] || null;
    }

    function setActive(index) {
      if (activeIndex === index) return;
      const previous = groupFor(activeIndex);
      if (previous) previous.classList.remove('is-active');
      activeIndex = Number.isInteger(index) ? index : -1;
      const next = groupFor(activeIndex);
      if (next) next.classList.add('is-active');
    }

    function setStatus(index, status) {
      const group = groupFor(index);
      if (!group) return;
      group.classList.remove('is-correct', 'is-wrong', 'is-near');
      if (status) group.classList.add(`is-${status}`);
    }

    function clearStatuses() {
      groups.forEach(group => group.classList.remove('is-correct', 'is-wrong', 'is-near'));
    }

    function ensurePlayhead() {
      if (playhead || !svg) return playhead;
      playhead = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      playhead.setAttribute('class', 'score-playhead');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'score-playhead-line');
      line.setAttribute('y1', '16');
      line.setAttribute('y2', String(l.conf.height - 18));
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('class', 'score-playhead-dot');
      dot.setAttribute('cy', '16');
      dot.setAttribute('r', '4');
      playhead.appendChild(line);
      playhead.appendChild(dot);
      svg.appendChild(playhead);
      return playhead;
    }

    function setPlayhead(beat, visible = true) {
      const group = ensurePlayhead();
      if (!group) return;
      const x = l.xAtBeat(Math.max(0, Number(beat) || 0));
      const line = group.querySelector('.score-playhead-line');
      const dot = group.querySelector('.score-playhead-dot');
      if (line) {
        line.setAttribute('x1', String(x));
        line.setAttribute('x2', String(x));
      }
      if (dot) dot.setAttribute('cx', String(x));
      group.style.opacity = visible ? '1' : '0';
    }

    function noteX(index) {
      const group = groupFor(index);
      if (!group) return 0;
      return Number(group.getAttribute('data-note-x')) || 0;
    }

    function destroy() {
      container.innerHTML = '';
    }

    return {
      layout: l,
      svg,
      groups,
      setActive,
      setStatus,
      clearStatuses,
      setPlayhead,
      noteX,
      noteBeat: index => (l.items[index] ? l.items[index].beat : 0),
      width: l.width,
      destroy
    };
  }

  function miniPreview(song) {
    const notes = (song.notes || []).slice(0, 14);
    const width = 240;
    const height = 86;
    const staffTop = 27;
    const gap = 9;
    const staffBottom = staffTop + 4 * gap;
    const lines = [];
    for (let i = 0; i < 5; i++) {
      lines.push(`<line x1="12" y1="${staffTop + i * gap}" x2="${width - 12}" y2="${staffTop + i * gap}" stroke="rgba(226,232,240,0.18)" stroke-width="1"></line>`);
    }
    const noteDots = notes.map((note, index) => {
      const x = 22 + index * ((width - 44) / Math.max(notes.length, 1));
      const opacity = 0.45 + (index % 4) * 0.12;
      if (note.rest) {
        const y = staffTop + 2 * gap;
        return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="16" font-family="'Segoe UI Symbol','Apple Symbols','Noto Music',serif" fill="rgba(196,181,253,${opacity})">${restGlyph(note.duration)}</text>`;
      }
      const info = U.midiToParts(note.midi);
      const y = Math.max(8, Math.min(height - 18, staffBottom - (info.degree - 30) * (gap / 2)));
      return `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="3" fill="rgba(196,181,253,${opacity})" transform="rotate(-16 ${x} ${y})"></ellipse>`;
    }).join('');
    const keys = Math.min(7, Math.abs(Math.round(Number(song.keyAccidentals) || 0)));
    const keyPreview = keys
      ? `<text x="${width - 18}" y="16" text-anchor="end" fill="rgba(196,181,253,0.72)" font-size="10" font-family="Inter, sans-serif">${(Number(song.keyAccidentals) > 0 ? '♯' : '♭').repeat(keys)}</text>`
      : '';
    const hasText = typeof U.hasTextMaterial === 'function' && U.hasTextMaterial(song);
    const caption = notes.length ? 'noty & tabulatura' : hasText ? 'textový přepis' : 'prázdná píseň';
    const chordPreview = !notes.length && hasText && song.chords && song.chords.length
      ? `<text x="${width / 2}" y="62" text-anchor="middle" fill="rgba(196,181,253,0.72)" font-size="11" font-family="Inter, sans-serif">${esc(song.chords.slice(0, 5).join(' · '))}</text>`
      : '';
    return `<svg class="mini-score" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${lines.join('')}${noteDots}${keyPreview}${chordPreview}<text x="12" y="${height - 4}" fill="rgba(148,163,184,0.55)" font-size="7" font-family="Inter, sans-serif">${caption}</text></svg>`;
  }

  window.PisneScore = {
    mount,
    layout,
    miniPreview,
    durationLabel,
    restGlyph
  };
})();
