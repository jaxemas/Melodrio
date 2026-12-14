/* ==========================================================================
   MELODRIO — ARCHIVAL VECTOR ICON REGISTRY (js/icons.js)
   Crisp 1.5px stroke SVGs replacing decorative emojis across UI chrome.
   ========================================================================== */

window.Icons = (() => {
  const PATHS = {
    'guitar': '<path d="M19.5 4.5 15 9m4.5-4.5-2-2m2 2 2 2M15 9l-3.2 3.2a4.5 4.5 0 0 0-5.4.8 4.2 4.2 0 0 0 0 6 4.2 4.2 0 0 0 6 0 4.5 4.5 0 0 0 .8-5.4L15 9Z"/><circle cx="9.6" cy="14.4" r="1.2"/>',
    'dashboard': '<rect x="3" y="3" width="8" height="8" rx="0.5"/><rect x="13" y="3" width="8" height="5" rx="0.5"/><rect x="13" y="10" width="8" height="11" rx="0.5"/><rect x="3" y="13" width="8" height="8" rx="0.5"/>',
    'lessons': '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16.5H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M8 7h8M8 11h6"/>',
    'songs': '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    'practice': '<path d="M4 6h16M4 10h16M4 14h16M4 18h16M9 4v16M15 4v16"/><circle cx="12" cy="10" r="1.6" fill="currentColor" stroke="none"/>',
    'tuner': '<path d="M4 18a8 8 0 0 1 16 0"/><path d="M12 18V8"/><circle cx="12" cy="18" r="1.5" fill="currentColor" stroke="none"/><path d="M12 6V4M6.3 8.3 5 7M17.7 8.3 19 7"/>',
    'metronome': '<path d="M6 20h12L15 4H9L6 20Z"/><path d="M12 16 17 7"/><circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none"/><path d="M8 15h8"/>',
    'profile': '<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    'user': '<circle cx="12" cy="8" r="3.5"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/>',
    'lock': '<rect x="5" y="11" width="14" height="9" rx="0.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
    'unlock': '<rect x="5" y="11" width="14" height="9" rx="0.5"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.6"/>',
    'check': '<path d="M5 12.5 9.5 17 19 7"/>',
    'x': '<path d="M6 6l12 12M18 6 6 18"/>',
    'play': '<polygon points="7,5 19,12 7,19" fill="currentColor" stroke="none"/>',
    'pause': '<rect x="6" y="5" width="4" height="14" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" fill="currentColor" stroke="none"/>',
    'refresh': '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/>',
    'volume': '<polygon points="4,9 9,9 14,5 14,19 9,15 4,15"/><path d="M17.5 8.5a5 5 0 0 1 0 7"/>',
    'mute': '<polygon points="4,9 9,9 14,5 14,19 9,15 4,15"/><path d="M17 9l4 6m0-6-4 6"/>',
    'mic': '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M8 21h8"/>',
    'arrow-right': '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    'arrow-left': '<path d="M19 12H5m5-5-5 5 5 5"/>',
    'book': '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4V4Z"/><path d="M20 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8V4Z"/>',
    'award': '<circle cx="12" cy="9" r="5"/><path d="M9 13.5 7.5 21l4.5-2.5L16.5 21 15 13.5"/>',
    'crown': '<path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z"/>',
    'flame': '<path d="M12 3c2.5 3.5 5 6 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4.5 2.5-6 0 1.8 1 2.8 2 3-.3-2.2-.5-4.4.5-7Z"/>',
    'search': '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'target': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
    'alert': '<path d="M12 4 3 20h18L12 4Z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none"/>',
    'info': '<circle cx="12" cy="12" r="9"/><path d="M12 10.5v5.5"/><circle cx="12" cy="7.5" r="0.8" fill="currentColor" stroke="none"/>',
    'fullscreen': '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    'logout': '<path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.2 2.2m8.4 8.4 2.2 2.2M18.4 5.6l-2.2 2.2m-8.4 8.4-2.2 2.2"/>',
    'sliders': '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--bg-surface, #FAF8F3)"/><circle cx="15" cy="12" r="2" fill="var(--bg-surface, #FAF8F3)"/><circle cx="10" cy="17" r="2" fill="var(--bg-surface, #FAF8F3)"/>',
    'hand': '<path d="M6 12V7.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V11m0-3.5a1.5 1.5 0 0 1 3 0V12m0-2.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3a1.5 1.5 0 0 1 1-1.4"/>',
    'swap': '<path d="M5 9h14m-4-4 4 4-4 4M19 15H5m4 4-4-4 4-4"/>'
  };

  function svg(name, size = 16, cls = '') {
    const body = PATHS[name] || PATHS.guitar;
    const extra = cls ? ` ${cls}` : '';
    return `<svg class="ui-icon${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  return { svg };
})();
