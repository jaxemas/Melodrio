/**
 * Melodrio Phase 2 — Practice, Chord/Note Training, Fingerpicking & Mistake Tracker
 *
 * Provides:
 *  1. Interaktivní atlas akordů (55 akordů) & hmatník s přehráváním zvuku přes AudioSynth
 *  2. Vybrnkávání jednotlivých strun (String Plucking Deck) & Test čistoty tónů
 *  3. Kytarová akademie úderů a vybrnkávání prsty (P-I-M-A vzory)
 *  4. Trenažér střídání 2 akordů pro budování svalové paměti
 *  5. Sekce chyb (Mistake Tracker) — analýza a cílený trénink slabých míst z odehraných skladeb
 *  6. Opakování a procvičování podle lekcí (1–48)
 */

const Practice = (() => {
  'use strict';

  // ── Chord Database with complete fingerings, theory & Czech aliases ──
  const CHORD_LIBRARY = [
    // ── Základní mollové ──────────────────────────────
    {
      name: 'Em',
      fullName: 'E moll',
      category: 'Základní mollové',
      catKey: 'mollove',
      difficulty: 'Lehká',
      aliases: ['emoll'],
      rootString: 6,
      fingers: [
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 2, 3, 6],
      mutedStrings: [],
      shape: [0, 2, 2, 0, 0, 0],
      tip: 'První a nejjednodušší kytarový akord. Zní temně a melancholicky. Všechny struny zní volně.'
    },
    {
      name: 'Am',
      fullName: 'A moll',
      category: 'Základní mollové',
      catKey: 'mollove',
      difficulty: 'Lehká',
      aliases: ['amoll'],
      rootString: 5,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 3, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 2, 1, 0],
      tip: 'Hraj od 5. struny (A). Šestou strunu (tlusté E) palcem lehce utlum nebo nebrnkej.'
    },
    {
      name: 'Dm',
      fullName: 'D moll',
      category: 'Základní mollové',
      catKey: 'mollove',
      difficulty: 'Střední',
      aliases: ['dmoll'],
      rootString: 4,
      fingers: [
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 3, 1],
      tip: 'Pozor na 1. pražec tenkého E — natáhni ukazovák kolmo k pražci, ať netlumí sousední struny.'
    },

    // ── Základní durové ──────────────────────────────
    {
      name: 'C',
      fullName: 'C dur',
      category: 'Základní durové',
      catKey: 'durove',
      difficulty: 'Střední',
      aliases: ['cdur'],
      rootString: 5,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 5, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 3],
      mutedStrings: [6],
      shape: [-1, 3, 2, 0, 1, 0],
      tip: 'Prsty měj kolmo k hmatníku, aby bříška netlumila volné struny G a tenké E.'
    },
    {
      name: 'G',
      fullName: 'G dur',
      category: 'Základní durové',
      catKey: 'durove',
      difficulty: 'Střední',
      aliases: ['gdur'],
      rootString: 6,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 6, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [2, 3, 4],
      mutedStrings: [],
      shape: [3, 2, 0, 0, 0, 3],
      tip: 'Plný, jasný zvuk. Všech 6 strun zní volně. Zkontroluj, že ukazovák netlumí strunu D.'
    },
    {
      name: 'D',
      fullName: 'D dur',
      category: 'Základní durové',
      catKey: 'durove',
      difficulty: 'Střední',
      aliases: ['ddur'],
      rootString: 4,
      fingers: [
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 1, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 3, 2],
      tip: 'Hraj pouze spodní 4 struny (od struny D). Trojúhelníkový tvar prstů těsně za pražci.'
    },
    {
      name: 'E',
      fullName: 'E dur',
      category: 'Základní durové',
      catKey: 'durove',
      difficulty: 'Lehká',
      aliases: ['edur'],
      rootString: 6,
      fingers: [
        { string: 3, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 2, 6],
      mutedStrings: [],
      shape: [0, 2, 2, 1, 0, 0],
      tip: 'Stejný prstoklad jako Am, pouze posunutý o jednu strunu výše!'
    },
    {
      name: 'A',
      fullName: 'A dur',
      category: 'Základní durové',
      catKey: 'durove',
      difficulty: 'Střední',
      aliases: ['adur'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 2, 2, 0],
      tip: 'Tři prsty v jedné řadě na 2. pražci. Prsty namačkej těsně vedle sebe kolmo k hmatníku.'
    },

    // ── Dominantní septakordy (7th) ───────────────────
    {
      name: 'B7',
      fullName: 'H7 (B7)',
      category: 'Dominantní 7',
      catKey: 'septakordy',
      difficulty: 'Střední',
      aliases: ['H7', 'h7', 'b7'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 3, fret: 2, finger: 3, label: 'Prsteník (3)' },
        { string: 1, fret: 2, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [2],
      mutedStrings: [6],
      shape: [-1, 2, 1, 2, 0, 2],
      tip: 'V Česku tradičně značen jako H7. Čtyřprstý akord s otevřenou strunou H, skvěle doplňuje Em.'
    },
    {
      name: 'A7',
      fullName: 'A7',
      category: 'Dominantní 7',
      catKey: 'septakordy',
      difficulty: 'Lehká',
      aliases: ['a7'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 2, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [1, 3, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 0, 2, 0],
      tip: 'Velmi snadný dvouprstý bluesový akord. Struna G zůstává uprostřed zcela volná!'
    },
    {
      name: 'D7',
      fullName: 'D7',
      category: 'Dominantní 7',
      catKey: 'septakordy',
      difficulty: 'Střední',
      aliases: ['d7'],
      rootString: 4,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 1, 2],
      tip: 'Obrácený trojúhelník oproti D dur. Ideální přechodový akord vedoucí do G dur.'
    },
    {
      name: 'E7',
      fullName: 'E7',
      category: 'Dominantní 7',
      catKey: 'septakordy',
      difficulty: 'Lehká',
      aliases: ['e7'],
      rootString: 6,
      fingers: [
        { string: 3, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [1, 2, 4, 6],
      mutedStrings: [],
      shape: [0, 2, 0, 1, 0, 0],
      tip: 'Bluesový tahoun s pouhými dvěma prsty. Otevřená struna D dodává typické bluesové napětí.'
    },
    {
      name: 'G7',
      fullName: 'G7',
      category: 'Dominantní 7',
      catKey: 'septakordy',
      difficulty: 'Střední',
      aliases: ['g7'],
      rootString: 6,
      fingers: [
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 6, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [2, 3, 4],
      mutedStrings: [],
      shape: [3, 2, 0, 0, 0, 1],
      tip: 'Roztažení ruky přes celý hmatník: ukazovák na 1. pražci tenkého E, prsteník na 3. pražci tlustého E.'
    },
    {
      name: 'C7',
      fullName: 'C7',
      category: 'Dominantní 7',
      catKey: 'septakordy',
      difficulty: 'Střední',
      aliases: ['c7'],
      rootString: 5,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 5, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [1],
      mutedStrings: [6],
      shape: [-1, 3, 2, 3, 1, 0],
      tip: 'Klasický C dur obohacený malíčkem na 3. pražci struny G. Blues & funk!'
    },

    // ── Mollové 7 & Rozšířené akordy ──────────────────
    {
      name: 'Am7',
      fullName: 'A moll 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['am7'],
      rootString: 5,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [1, 3, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 0, 1, 0],
      tip: 'Am bez prsteníku. Velmi jemný, vzdušný a sametový tón pro akustické balady a folk.'
    },
    {
      name: 'Em7',
      fullName: 'E moll 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['em7'],
      rootString: 6,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 3, 6],
      mutedStrings: [],
      shape: [0, 2, 2, 0, 3, 0],
      tip: 'Kouzelný moderní akord známý z písní Wish You Were Here a Wonderwall.'
    },
    {
      name: 'Dm7',
      fullName: 'D moll 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Střední',
      aliases: ['dm7'],
      rootString: 4,
      fingers: [
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (minibarré)' },
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (minibarré)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 1, 1],
      tip: 'Ukazovák položený ploše přes 1. a 2. strunu na 1. pražci. Jazzový a folkový tón.'
    },
    {
      name: 'Cadd9',
      fullName: 'C add 9',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Střední',
      aliases: ['cadd9'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 5, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 1, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [3],
      mutedStrings: [6],
      shape: [-1, 3, 2, 0, 3, 3],
      tip: 'Moderní akustický hit. Prsty 3 a 4 zůstávají ukotvené na 3. pražci stejně jako u G dur!'
    },
    {
      name: 'Dsus4',
      fullName: 'D sus 4',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Střední',
      aliases: ['dsus4'],
      rootString: 4,
      fingers: [
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 2, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 3, 3],
      tip: 'Napěťový akord (průtah). Přidáním malíčku na 3. pražec tenkého E vytvoříš touhu po rozvedení do D dur.'
    },
    {
      name: 'Asus4',
      fullName: 'A sus 4',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Střední',
      aliases: ['asus4'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 2, 3, 0],
      tip: 'Krásný vznášivý akord, který se často střídá s A dur a A moll v baladách.'
    },
    {
      name: 'Asus2',
      fullName: 'A sus 2',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['asus2'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [1, 2, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 2, 0, 0],
      tip: 'Velmi snadný a vzdušný akustický akord — stačí zvednout 3. prst z A dur.'
    },
    {
      name: 'Esus4',
      fullName: 'E sus 4',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['esus4'],
      rootString: 6,
      fingers: [
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 2, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 2, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [1, 2, 6],
      mutedStrings: [],
      shape: [0, 2, 2, 2, 0, 0],
      tip: 'Dramatický průtahový akord, který se přirozeně rozvádí do E dur.'
    },
    {
      name: 'Dsus2',
      fullName: 'D sus 2',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['dsus2'],
      rootString: 4,
      fingers: [
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 3, 0],
      tip: 'Otevřený, zasněný zvuk bez tercie. Používá se mj. v akustické úpravě Aerials.'
    },
    {
      name: 'A7sus4',
      fullName: 'A7 sus 4',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['a7sus4'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 3, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 0, 3, 0],
      tip: 'Typický moderní akustický akord z písní Wonderwall a Wish You Were Here.'
    },
    {
      name: 'Dmaj7',
      fullName: 'D maj 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['dmaj7'],
      rootString: 4,
      fingers: [
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (minibarré)' },
        { string: 2, fret: 2, finger: 1, label: 'Ukazovák (minibarré)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (minibarré)' }
      ],
      openStrings: [4],
      mutedStrings: [5, 6],
      shape: [-1, -1, 0, 2, 2, 2],
      tip: 'Klíčový akord akustické verze Everlong (Foo Fighters). Přitlač jedním ukazovákem spodní 3 struny na 2. pražci.'
    },
    {
      name: 'Cmaj7',
      fullName: 'C maj 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['cmaj7'],
      rootString: 5,
      fingers: [
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 5, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 2, 3],
      mutedStrings: [6],
      shape: [-1, 3, 2, 0, 0, 0],
      tip: 'C dur bez ukazováku! Využívá se v akustické verzi Zombie (The Cranberries) i v baladách.'
    },
    {
      name: 'Fmaj7',
      fullName: 'F maj 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['fmaj7'],
      rootString: 4,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1],
      mutedStrings: [5, 6],
      shape: [-1, -1, 3, 2, 1, 0],
      tip: 'Snadná a nádherně znějící akustická alternativa k F dur (použitá v Let It Be a Riptide).'
    },
    {
      name: 'Gmaj7',
      fullName: 'G maj 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Střední',
      aliases: ['gmaj7'],
      rootString: 6,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 1, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 6, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [2, 3, 4],
      mutedStrings: [],
      shape: [3, 2, 0, 0, 0, 2],
      tip: 'Snový, teplý akord ideální pro akustický folk a indie rock.'
    },
    {
      name: 'Amaj7',
      fullName: 'A maj 7',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['amaj7'],
      rootString: 5,
      fingers: [
        { string: 3, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 5],
      mutedStrings: [6],
      shape: [-1, 0, 2, 1, 2, 0],
      tip: 'Jemný, romantický akord v tónině A dur. Snadno se drží v pohodlném trojúhelníku.'
    },
    {
      name: 'Gsus2',
      fullName: 'G sus 2',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Střední',
      aliases: ['gsus2'],
      rootString: 6,
      fingers: [
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 6, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 1, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [4, 5],
      mutedStrings: [],
      shape: [3, 0, 0, 2, 3, 3],
      tip: 'Zvonivý akustický akord z akustické úpravy Everlong (Foo Fighters).'
    },
    {
      name: 'D6/9',
      fullName: 'D6/9 (s basem F#)',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['d6/9', 'd6'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [1, 2, 4, 5],
      mutedStrings: [],
      shape: [2, 0, 0, 2, 0, 0],
      tip: 'Legendární dvouprstý akord ze skladby A Horse with No Name — prsty se jen rozkročí z Em na 6. a 3. strunu.'
    },
    {
      name: 'G6',
      fullName: 'G6 (otevřený hmat)',
      category: 'Mollové 7 & Rozšířené',
      catKey: 'rozsirene',
      difficulty: 'Lehká',
      aliases: ['g6'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 2, 3, 4],
      mutedStrings: [5],
      shape: [3, -1, 0, 0, 0, 0],
      tip: 'Jednoprstý akustický hmat z Zombie (The Cranberries); v Rose na kolejích se hraje i posuvně v 5. poloze.'
    },
    {
      name: 'G6/F#',
      fullName: 'G6 s basem F#',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Lehká',
      aliases: ['g6/f#'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [1, 2, 3, 4],
      mutedStrings: [5],
      shape: [2, -1, 0, 0, 0, 0],
      tip: 'Jediný posun prstu z 3. na 2. pražec z akordu G6 — charakteristický basový sestup v akustické verzi Zombie.'
    },
    {
      name: 'D/F#',
      fullName: 'D dur s basem F#',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Střední',
      aliases: ['d/f#'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 2, finger: 1, label: 'Ukazovák / Palec' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 2, finger: 3, label: 'Prsteník (3)' },
        { string: 2, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [4],
      mutedStrings: [5],
      shape: [2, -1, 0, 2, 3, 2],
      tip: 'Plynulý basový přechod mezi G dur a Em (např. Hey Jude, Wonderwall, Perfect).'
    },
    {
      name: 'G/B',
      fullName: 'G dur s basem H (B)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Lehká',
      aliases: ['g/b', 'g/h'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 1, fret: 3, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [2, 3, 4],
      mutedStrings: [6],
      shape: [-1, 2, 0, 0, 0, 3],
      tip: 'Elegantní přechodový akord s basem H na 5. struně — zásadní v akustické verzi Aerials.'
    },
    {
      name: 'Em/B',
      fullName: 'E moll s basem H (B)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Lehká',
      aliases: ['em/b', 'em/h'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 2, finger: 3, label: 'Prsteník (3)' }
      ],
      openStrings: [1, 2, 3],
      mutedStrings: [6],
      shape: [-1, 2, 2, 0, 0, 0],
      tip: 'Klasický tvar Em hraný od 5. struny (bez tlustého E). Vytváří sestupný bas C → Em/B → Am v Aerials.'
    },
    {
      name: 'C/G',
      fullName: 'C dur s basem G',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Střední',
      aliases: ['c/g'],
      rootString: 6,
      fingers: [
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 6, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 5, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [1, 3],
      mutedStrings: [],
      shape: [3, 3, 2, 0, 1, 0],
      tip: 'Plnější, mohutnější C dur s hlubokým basem G na 6. struně (Let It Be, Wish You Were Here).'
    },
    {
      name: 'F6',
      fullName: 'F6 (táborákový posuvný)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Střední',
      aliases: ['f6'],
      rootString: 4,
      fingers: [
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 2, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [],
      mutedStrings: [5, 6],
      shape: [-1, -1, 3, 2, 3, 1],
      tip: 'Ikonický čtyřprstý hmat z Rosy na kolejích od Wabiho Daňka — stejným tvarem kloužeš na F#6 a G6.'
    },
    {
      name: 'F#6',
      fullName: 'Fis 6 (posuvný)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Střední',
      aliases: ['f#6', 'fis6'],
      rootString: 4,
      fingers: [
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 3, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 2, fret: 4, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [],
      mutedStrings: [5, 6],
      shape: [-1, -1, 4, 3, 4, 2],
      tip: 'Tvar F6 posunutý o 1 pražec výš — průchozí akord v Rose na kolejích.'
    },
    {
      name: 'Edim',
      fullName: 'E zmenšený (Edim)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Střední',
      aliases: ['edim'],
      rootString: 4,
      fingers: [
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 2, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 3, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 1, fret: 3, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [],
      mutedStrings: [5, 6],
      shape: [-1, -1, 2, 3, 2, 3],
      tip: 'Charakteristický zmenšený přechodový akord ze Stánků od Nedvědů.'
    },
    {
      name: 'Cdim',
      fullName: 'C zmenšený (Cdim)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Střední',
      aliases: ['cdim'],
      rootString: 5,
      fingers: [
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 5, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 4, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 2, fret: 4, finger: 4, label: 'Malíček (4)' }
      ],
      openStrings: [],
      mutedStrings: [1, 6],
      shape: [-1, 3, 4, 2, 4, -1],
      tip: 'Napínavý zmenšený přechodový akord ze sloky Rosy na kolejích (mezi Am a F6).'
    },
    {
      name: 'E5',
      fullName: 'E5 (Akustický kvintakord)',
      category: 'Slash & Speciální',
      catKey: 'slash',
      difficulty: 'Lehká',
      aliases: ['e5'],
      rootString: 6,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (1)' },
        { string: 4, fret: 2, finger: 2, label: 'Prostředník (2)' }
      ],
      openStrings: [6],
      mutedStrings: [1, 2, 3],
      shape: [0, 2, 2, -1, -1, -1],
      tip: 'Surový, úderný kvintakord bez tercie — přesně tak ho hraje Kurt Cobain ve sloce About a Girl.'
    },

    // ── Barré & Pokročilé akordy ───────────────────────
    {
      name: 'F',
      fullName: 'F dur (Barré)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['fdur'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 1, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 5, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 4, fret: 3, finger: 4, label: 'Malíček (4)' },
        { string: 3, fret: 2, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [],
      shape: [1, 3, 3, 2, 1, 1],
      tip: 'Královský barré akord. Ukazovák polož celou hranou napříč 1. pražcem těsně u pražcového drátu.'
    },
    {
      name: 'Bm',
      fullName: 'H moll (Hm / Bm)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['Hm', 'hm', 'bm'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 4, finger: 4, label: 'Malíček (4)' },
        { string: 2, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 2, 4, 4, 3, 2],
      tip: 'V Česku značen jako Hm. Hraj od 5. struny (A) s minibarré ukazováku na 2. pražci.'
    },
    {
      name: 'B',
      fullName: 'H dur (H / B)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['H', 'h', 'bdur', 'hdur'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 4, finger: 2, label: 'Prostředník (2)' },
        { string: 3, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 2, fret: 4, finger: 4, label: 'Malíček (4)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 2, 4, 4, 4, 2],
      tip: 'V Česku tradičně označován jako H dur. Vyžaduje pevné barré na 2. pražci od 5. struny.'
    },
    {
      name: 'F#m',
      fullName: 'Fis moll (F#m / Fism)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['Fism', 'fism', 'f#m'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 5, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 4, fret: 4, finger: 4, label: 'Malíček (4)' },
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 2, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [],
      shape: [2, 4, 4, 2, 2, 2],
      tip: 'Fis moll. Celé barré na 2. pražci s prstokladem Em. Klíčový akord v tóninách D dur a A dur.'
    },
    {
      name: 'Fm',
      fullName: 'F moll',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['fmoll'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 1, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 5, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 4, fret: 3, finger: 4, label: 'Malíček (4)' },
        { string: 3, fret: 1, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 2, fret: 1, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [],
      shape: [1, 3, 3, 1, 1, 1],
      tip: 'F moll. Barré na 1. pražci bez prostředníku. Hluboký dramatický a filmový tón.'
    },
    {
      name: 'Gm',
      fullName: 'G moll',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['gmoll'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 3, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 5, fret: 5, finger: 3, label: 'Prsteník (3)' },
        { string: 4, fret: 5, finger: 4, label: 'Malíček (4)' },
        { string: 3, fret: 3, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 2, fret: 3, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 3, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [],
      shape: [3, 5, 5, 3, 3, 3],
      tip: 'G moll na 3. pražci. Stejný tvar jako Fm, posunutý o dva pražce výše po hmatníku.'
    },
    {
      name: 'Cm',
      fullName: 'C moll',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['cmoll'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 3, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 5, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 5, finger: 4, label: 'Malíček (4)' },
        { string: 2, fret: 4, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 3, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 3, 5, 5, 4, 3],
      tip: 'C moll od 5. struny na 3. pražci. Tvar Am posunutý s barré na 3. pražec (Creep – Radiohead).'
    },
    {
      name: 'Bsus2',
      fullName: 'H sus 2 (Bsus2)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Střední',
      aliases: ['hsus2', 'bsus2'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 4, finger: 4, label: 'Malíček (4)' },
        { string: 2, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 2, 4, 4, 2, 2],
      tip: 'Klíčový barré akord v akustické verzi Everlong (Foo Fighters) — jednodušší než B dur, stačí ukazovák na 2. pražci a dva prsty na 4. pražci.'
    },
    {
      name: 'C#m',
      fullName: 'Cis moll (C#m)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['c#m', 'cism'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 4, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 6, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 6, finger: 4, label: 'Malíček (4)' },
        { string: 2, fret: 5, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 4, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 4, 6, 6, 5, 4],
      tip: 'Barré akord od 5. struny na 4. pražci (tvar Am). Zní v refrénu About a Girl od Nirvany.'
    },
    {
      name: 'F#',
      fullName: 'Fis dur (F#)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['f#', 'fis'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 5, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 4, fret: 4, finger: 4, label: 'Malíček (4)' },
        { string: 3, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 2, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [],
      shape: [2, 4, 4, 3, 2, 2],
      tip: 'Tvar F dur posunutý o 1 pražec výš na 2. pražec. Použitý v refrénu About a Girl.'
    },
    {
      name: 'Bb',
      fullName: 'B dur (Bb / A#)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Těžká',
      aliases: ['bb', 'a#', 'bdur_flat'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 1, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 3, fret: 3, finger: 3, label: 'Prsteník (3)' },
        { string: 2, fret: 3, finger: 4, label: 'Malíček (4)' },
        { string: 1, fret: 1, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 1, 3, 3, 3, 1],
      tip: 'Častý akord v tónině F dur. Tvar A dur s barré ukazovákem na 1. pražci.'
    },
    {
      name: 'Bm7',
      fullName: 'H moll 7 (Bm7 / Hm7)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Střední',
      aliases: ['hm7', 'bm7'],
      rootString: 5,
      fingers: [
        { string: 5, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 4, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 2, fret: 3, finger: 2, label: 'Prostředník (2)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [6],
      shape: [-1, 2, 4, 2, 3, 2],
      tip: 'Snadnější a měkčí barré alternativa k Bm (Hm) — bez malíčku, krásný jazzově-folkový zvuk.'
    },
    {
      name: 'F#m7',
      fullName: 'Fis moll 7 (F#m7)',
      category: 'Barré / Pokročilé',
      catKey: 'barre',
      difficulty: 'Střední',
      aliases: ['f#m7', 'fism7'],
      rootString: 6,
      fingers: [
        { string: 6, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 5, fret: 4, finger: 3, label: 'Prsteník (3)' },
        { string: 4, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 3, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 2, fret: 2, finger: 1, label: 'Ukazovák (Barré)' },
        { string: 1, fret: 2, finger: 1, label: 'Ukazovák (Barré)' }
      ],
      openStrings: [],
      mutedStrings: [],
      shape: [2, 4, 2, 2, 2, 2],
      tip: 'Vzdušnější verze F#m s jediným prsteníkem navíc k barré ukazováku na 2. pražci.'
    }
  ];

  // ── State variables ──────────────────────────────────────────────────
  let _selectedChord = CHORD_LIBRARY[0];
  let _currentSubTab = 'atlas'; // 'atlas' | 'transitions' | 'strumming' | 'mistakes' | 'quiz' | 'review'
  let _strummingMode = 'strumming'; // 'strumming' | 'fingerpicking'
  let _selectedCategory = 'all';
  let _chordSearchQuery = '';
  let _currentArpPattern = 'full'; // Default: complete arpeggio through all chord strings

  // ── Render View Entry ────────────────────────────────────────────────
  function renderPracticeView(container) {
    if (!container) return;

    const mistakes = (typeof SongPlayer !== 'undefined' && SongPlayer.getMistakes) ? SongPlayer.getMistakes() : [];
    const totalMistakesCount = mistakes.reduce((sum, m) => sum + (m.count || 1), 0);

    container.innerHTML = `
      <div class="practice-container">
        <div class="view-header">
          <div class="view-header-row">
            <h1>Trénink a atlas akordů</h1>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('#/songs')">Repertoár ${(window.App && window.App.SONGS_25) ? window.App.SONGS_25.length : 37} skladeb →</button>
          </div>
          <p class="view-subtitle">
            Atlas ${CHORD_LIBRARY.length} akordů s interaktivním hmatníkem, přechody mezi dvěma akordy, P-I-M-A vybrnkávání a opakování 48 lekcí.
          </p>
        </div>

        <div class="practice-tabs" role="tablist" aria-label="Režimy tréninku">
          <button type="button" class="practice-tab-btn ${_currentSubTab === 'atlas' ? 'active' : ''}" onclick="Practice.switchSubTab('atlas')">Atlas akordů</button>
          <button type="button" class="practice-tab-btn ${_currentSubTab === 'transitions' ? 'active' : ''}" onclick="Practice.switchSubTab('transitions')">Střídání 2 akordů</button>
          <button type="button" class="practice-tab-btn ${_currentSubTab === 'strumming' ? 'active' : ''}" onclick="Practice.switchSubTab('strumming')">Rytmy a P-I-M-A</button>
          <button type="button" class="practice-tab-btn ${_currentSubTab === 'mistakes' ? 'active' : ''}" onclick="Practice.switchSubTab('mistakes')">
            Slabá místa${totalMistakesCount > 0 ? ` (${totalMistakesCount})` : ''}
          </button>
          <button type="button" class="practice-tab-btn ${_currentSubTab === 'review' ? 'active' : ''}" onclick="Practice.switchSubTab('review')">Opakování lekcí</button>
          <button type="button" class="practice-tab-btn ${_currentSubTab === 'quiz' ? 'active' : ''}" onclick="Practice.switchSubTab('quiz')">Kvíz</button>
        </div>

        <div id="practice-tab-content"></div>
      </div>
    `;

    renderCurrentSubTab();
  }

  function switchSubTab(tab) {
    _currentSubTab = tab;
    const view = document.getElementById('view-practice');
    if (view) renderPracticeView(view);
  }

  function renderCurrentSubTab() {
    const content = document.getElementById('practice-tab-content');
    if (!content) return;

    if (_currentSubTab === 'atlas') {
      renderAtlasTab(content);
    } else if (_currentSubTab === 'transitions') {
      renderTransitionsTab(content);
    } else if (_currentSubTab === 'strumming') {
      renderStrummingTab(content);
    } else if (_currentSubTab === 'mistakes') {
      renderMistakesTab(content);
    } else if (_currentSubTab === 'review') {
      renderReviewTab(content);
    } else if (_currentSubTab === 'quiz') {
      if (typeof App !== 'undefined' && typeof App.renderGodPractice === 'function') {
        App.renderGodPractice(content);
      }
    }
  }

  // ── Filtered Chords Helper ───────────────────────────────────────────
  function getFilteredChords() {
    return CHORD_LIBRARY.filter(c => {
      if (_selectedCategory !== 'all' && c.catKey !== _selectedCategory) {
        return false;
      }
      if (_chordSearchQuery.trim()) {
        const q = _chordSearchQuery.trim().toLowerCase();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesFull = (c.fullName || '').toLowerCase().includes(q);
        const matchesAlias = (c.aliases || []).some(a => a.toLowerCase().includes(q));
        if (!matchesName && !matchesFull && !matchesAlias) return false;
      }
      return true;
    });
  }

  function setCategoryFilter(cat) {
    _selectedCategory = cat;
    const listEl = document.getElementById('practice-chord-list');
    const savedTop = listEl ? listEl.scrollTop : 0;
    const content = document.getElementById('practice-tab-content');
    if (content) renderAtlasTab(content);
    const newListEl = document.getElementById('practice-chord-list');
    if (newListEl) newListEl.scrollTop = savedTop;
  }

  function searchChords(query) {
    _chordSearchQuery = query;
    const listEl = document.getElementById('practice-chord-list');
    if (listEl) {
      listEl.innerHTML = renderChordListItems();
    }
  }

  function renderChordListItems() {
    const filtered = getFilteredChords();
    if (filtered.length === 0) {
      return `
        <div style="grid-column: 1 / -1; padding: 18px; text-align: center; color: var(--ink-muted); font-size: 0.85rem;">
          Žádný akord neodpovídá filtru.
        </div>
      `;
    }

    return filtered.map(c => {
      const isSelected = c.name === _selectedChord.name;
      return `
        <button
          type="button"
          class="chord-list-btn ${isSelected ? 'active' : ''}"
          data-chord-name="${c.name}"
          onclick="Practice.selectChord('${c.name}')"
          title="${c.fullName || c.category} (${c.difficulty})"
        >
          ${c.name}
        </button>
      `;
    }).join('');
  }

  function renderAtlasTab(container) {
    const chord = _selectedChord;
    const categories = [
      { key: 'all', label: `Vše (${CHORD_LIBRARY.length})` },
      { key: 'durove', label: 'Durové' },
      { key: 'mollove', label: 'Mollové' },
      { key: 'septakordy', label: 'Dominantní 7' },
      { key: 'rozsirene', label: 'Rozšířené' },
      { key: 'slash', label: 'Slash & Speciální' },
      { key: 'barre', label: 'Barré' }
    ];

    container.innerHTML = `
      <div class="practice-atlas-grid">
        <div class="practice-chord-sidebar">
          <div class="panel-head" style="margin-bottom: 10px; padding-bottom: 8px;">
            <strong style="font-size: 0.88rem;">Knihovna akordů</strong>
            <span class="mono" style="font-size: 0.72rem; color: var(--ink-muted);">${CHORD_LIBRARY.length} hmatů</span>
          </div>

          <input
            type="text"
            id="practice-chord-search"
            class="songs-search-input"
            style="width: 100%; min-width: 0; max-width: none; margin-bottom: 10px;"
            placeholder="Hledat akord (C, Hm, E7)…"
            value="${_chordSearchQuery}"
            oninput="Practice.searchChords(this.value)"
          />

          <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 10px;">
            ${categories.map(cat => `
              <button
                type="button"
                class="lessons-filter-btn ${_selectedCategory === cat.key ? 'active' : ''}"
                style="padding: 4px 8px; font-size: 0.72rem;"
                onclick="Practice.setCategoryFilter('${cat.key}')"
              >
                ${cat.label}
              </button>
            `).join('')}
          </div>

          <div id="practice-chord-list" class="practice-chord-list">
            ${renderChordListItems()}
          </div>
        </div>

        <div id="practice-chord-showcase-container" class="practice-chord-showcase">
          <div id="practice-chord-showcase">
            ${renderChordShowcase(chord)}
          </div>
        </div>
      </div>
    `;
  }

  function renderChordShowcase(chord) {
    const chordNotes = (typeof AudioSynth !== 'undefined' && AudioSynth.getChordNoteNames)
      ? AudioSynth.getChordNoteNames(chord.name)
      : [];

    return `
      <div style="display: flex; flex-direction: column; gap: 20px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 14px; padding-bottom: 14px; border-bottom: var(--hairline);">
          <div>
            <div style="display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap;">
              <h2 style="font-size: 2rem; font-weight: 600;">${chord.name}</h2>
              <span style="font-size: 0.95rem; color: var(--ink-secondary);">${chord.fullName || chord.name}</span>
              <span class="tag-stamp">${chord.category}</span>
              <span class="tag-stamp">${chord.difficulty}</span>
            </div>
            <p style="font-size: 0.88rem; margin-top: 6px; max-width: 60ch;">${chord.tip}</p>
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
            <button type="button" class="btn btn-accent btn-sm" onclick="Practice.playChordSound('${chord.name}')">
              ${window.Icons ? window.Icons.svg('volume', 14) : ''}
              <span>Zahrát akord</span>
            </button>
            <select
              id="arp-pattern-select"
              onchange="Practice.setArpPattern(this.value)"
              style="padding: 6px 8px; border: 1px solid var(--border-strong); background: var(--bg-canvas); font-size: 0.78rem; color: var(--ink-primary);"
            >
              <option value="full" ${_currentArpPattern === 'full' ? 'selected' : ''}>Plné arpeggio</option>
              <option value="pima" ${_currentArpPattern === 'pima' ? 'selected' : ''}>P-I-M-A</option>
              <option value="camp" ${_currentArpPattern === 'camp' ? 'selected' : ''}>Valčík (6/8)</option>
              <option value="ballad" ${_currentArpPattern === 'ballad' ? 'selected' : ''}>Balada</option>
              <option value="pinch" ${_currentArpPattern === 'pinch' ? 'selected' : ''}>Travis Pinch</option>
            </select>
            <button type="button" class="btn btn-secondary btn-sm" onclick="Practice.playArpeggio('${chord.name}')">Vybrnkat</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="Practice.checkCleanliness('${chord.name}')">Test čistoty</button>
          </div>
        </div>

        <div class="fretboard-plate">
          ${renderFretboardSvg(chord)}
        </div>

        <div style="display: flex; gap: 16px; flex-wrap: wrap; font-size: 0.78rem; color: var(--ink-secondary); align-items: center;">
          <span><strong style="color: var(--accent-bright);">●</strong> Stisknutý pražec (prst 1–4)</span>
          <span><strong style="color: var(--semantic-ok-text);">○</strong> Otevřená struna</span>
          <span><strong style="color: var(--semantic-err-text);">×</strong> Tlumená struna</span>
          <span>Kliknutím na strunu v diagramu ji samostatně vybrnkneš.</span>
        </div>

        <div style="padding-top: 14px; border-top: var(--hairline);">
          <div style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
            <h3>Jednotlivé struny</h3>
            <span class="mono" style="font-size: 0.74rem; color: var(--ink-muted);">E · A · D · G · H · e</span>
          </div>
          <div class="string-plucking-deck" id="string-plucking-deck">
            ${chordNotes.map(n => {
              const isBass = n.stringNum === chord.rootString;
              return `
                <button
                  type="button"
                  id="str-pluck-btn-${n.stringNum}"
                  class="string-pluck-btn ${n.isMuted ? 'is-muted' : ''}"
                  onclick="Practice.pluckSingleString('${chord.name}', ${n.stringNum})"
                  style="${isBass ? 'border-color: var(--accent);' : ''}"
                >
                  <span style="font-size: 0.68rem; color: var(--ink-muted);">${n.stringNum}. (${n.stringName})</span>
                  <strong style="font-size: 0.95rem;">${n.noteName}</strong>
                  <span style="font-size: 0.7rem; color: var(--ink-secondary);">${n.fretLabel}</span>
                  ${isBass ? '<span style="font-size: 0.65rem; color: var(--accent);">Bas (P)</span>' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="lesson-song-reward-box" style="margin-top: 0;">
          <div>
            <strong style="display: block; color: var(--ink-primary);">Procvičit akord ${chord.name} na herní dráze</strong>
            <span style="font-size: 0.82rem; color: var(--ink-secondary);">Spustí cvičnou smyčku pro čisté nasazení prstů v tempu.</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="Practice.startChordWorkout('${chord.name}')">
            Spustit cvičení →
          </button>
        </div>
      </div>
    `;
  }

  function selectChord(chordName) {
    const found = CHORD_LIBRARY.find(c => c.name === chordName || (c.aliases && c.aliases.includes(chordName)));
    if (!found) return;

    _selectedChord = found;

    const showcase = document.getElementById('practice-chord-showcase');
    const listEl = document.getElementById('practice-chord-list');

    if (showcase && listEl) {
      showcase.innerHTML = renderChordShowcase(found);
      const btns = listEl.querySelectorAll('[data-chord-name]');
      btns.forEach(b => {
        const isSel = b.getAttribute('data-chord-name') === found.name;
        b.classList.toggle('active', isSel);
      });
    } else {
      const content = document.getElementById('practice-tab-content');
      if (content) renderAtlasTab(content);
    }

    playChordSound(found.name);
  }

  function playChordSound(chordName) {
    if (typeof AudioSynth !== 'undefined') {
      AudioSynth.playChord(chordName, { duration: 1.6, velocity: 0.58 });
    }
  }

  function setArpPattern(pat) {
    _currentArpPattern = pat;
  }

  function playArpeggio(chordName) {
    if (typeof AudioSynth === 'undefined') return;
    const pat = _currentArpPattern || 'full';
    AudioSynth.arpeggiateChord(chordName, {
      pattern: pat,
      onPluck: (strNum, finger) => {
        flashPluckingString(strNum);
      }
    });
    // Silent execution: NO notification sound / chime interfering with strings!
  }

  function checkCleanliness(chordName) {
    if (typeof AudioSynth === 'undefined') return;
    AudioSynth.arpeggiateChord(chordName, {
      pattern: 'check_clean',
      tempo: 0.85,
      onPluck: (strNum, finger) => {
        flashPluckingString(strNum);
      }
    });
    // Silent execution: pure acoustic guitar tones only!
  }

  function getChordData(chordName, shapeOverride = null) {
    const base = CHORD_LIBRARY.find(c =>
      c.name === chordName ||
      (c.aliases && c.aliases.some(a => a.toLowerCase() === String(chordName || '').toLowerCase()))
    );
    if (!Array.isArray(shapeOverride)) {
      if (base) return base;
      const synthShape = (typeof AudioSynth !== 'undefined')
        ? (typeof AudioSynth.resolveChordShape === 'function'
          ? AudioSynth.resolveChordShape(chordName)
          : (AudioSynth.CHORD_SHAPES ? AudioSynth.CHORD_SHAPES[chordName] : null))
        : null;
      if (!synthShape) return null;
      shapeOverride = synthShape;
    }

    // Build chord descriptor from custom voicing shapeOverride [E2, A2, D3, G3, B3, E4]
    const fingers = [];
    const openStrings = [];
    const mutedStrings = [];
    let rootString = 6;
    for (let i = 0; i < 6; i++) {
      const strNum = 6 - i;
      const fret = shapeOverride[i];
      if (fret < 0) mutedStrings.push(strNum);
      else if (fret === 0) openStrings.push(strNum);
      else fingers.push({ string: strNum, fret, finger: '●', label: `${fret}. pražec` });
    }
    for (let i = 0; i < 6; i++) {
      if (shapeOverride[i] >= 0) { rootString = 6 - i; break; }
    }
    return {
      name: chordName,
      fullName: base ? `${base.fullName} (alternativní poloha)` : chordName,
      category: base ? base.category : 'Akustický hmat',
      difficulty: base ? base.difficulty : 'Střední',
      rootString,
      fingers,
      openStrings,
      mutedStrings,
      shape: shapeOverride,
      tip: base ? base.tip : 'Klikni na libovolnou strunu v diagramu pro kontrolu čistoty tónu.'
    };
  }

  function pluckSingleString(chordName, stringNum, capo = 0, shapeOverride = null) {
    if (typeof AudioSynth === 'undefined') return;
    AudioSynth.pluckChordString(chordName, stringNum, capo, shapeOverride);
    flashPluckingString(stringNum);
  }

  function flashPluckingString(stringNum) {
    const btn = document.getElementById(`str-pluck-btn-${stringNum}`);
    if (btn) {
      btn.classList.add('is-plucked');
      setTimeout(() => btn.classList.remove('is-plucked'), 320);
    }

    const svgLine = document.getElementById(`fret-str-line-${stringNum}`);
    if (svgLine) {
      svgLine.setAttribute('stroke', '#E5A932');
      svgLine.setAttribute('stroke-width', '3.6');
      svgLine.setAttribute('opacity', '1');
      setTimeout(() => {
        svgLine.setAttribute('stroke', '#E5D3B3');
        svgLine.setAttribute('stroke-width', svgLine.getAttribute('data-original-width') || '1.6');
        svgLine.setAttribute('opacity', '0.9');
      }, 320);
    }
  }

  /**
   * Render Warm Rosewood Acoustic Fretboard SVG (on sunlit parchment plate).
   * Supports higher fret positions (startFret > 1) and optional capo/voicing callbacks.
   */
  function renderFretboardSvg(chord, opts = {}) {
    const width = opts.width || 460;
    const height = opts.height || 240;
    const frettedVals = chord.fingers.map(f => f.fret).filter(f => f > 0);
    const minFret = frettedVals.length > 0 ? Math.min(...frettedVals) : 1;
    const maxFret = frettedVals.length > 0 ? Math.max(...frettedVals) : 4;
    const startFret = maxFret > 5 ? Math.max(1, minFret - 1) : 1;
    const frets = Math.max(4, Math.min(6, maxFret - startFret + 1));
    const leftMargin = 58;
    const rightMargin = 24;
    const topMargin = 38;
    const bottomMargin = 34;

    const fretWidth = (width - leftMargin - rightMargin) / frets;
    const stringHeight = (height - topMargin - bottomMargin) / 5;
    const stringNames = ['E', 'A', 'D', 'G', 'H', 'e'];
    const capoShift = Math.max(0, parseInt(opts.capo, 10) || 0);
    const shapeArg = Array.isArray(opts.shapeOverride) ? `, [${opts.shapeOverride.join(',')}]` : '';
    const safeName = String(chord.name || '').replace(/'/g, "\\'");
    const pluckCall = (strNum) => `Practice.pluckSingleString('${safeName}', ${strNum}, ${capoShift}${shapeArg})`;

    let svg = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width: 100%; height: auto; font-family: 'JetBrains Mono', monospace; user-select: none;">`;

    // Warm rosewood fingerboard
    svg += `<rect x="${leftMargin}" y="${topMargin - 8}" width="${width - leftMargin - rightMargin}" height="${height - topMargin - bottomMargin + 16}" fill="#4B2E1E" rx="4" stroke="#241A14" stroke-width="2" />`;

    // Pearloid fret inlays (frets 3, 5, 7, 9)
    for (let i = 0; i < frets; i++) {
      const actualFret = startFret + i;
      if (actualFret === 3 || actualFret === 5 || actualFret === 7 || actualFret === 9) {
        const ix = leftMargin + (i + 0.5) * fretWidth;
        const iy = topMargin + 2.5 * stringHeight;
        svg += `<circle cx="${ix}" cy="${iy}" r="5.5" fill="#F6ECD8" opacity="0.55" />`;
      }
    }

    // Bone nut (only when viewing from 1st fret; otherwise subtle fret bar)
    if (startFret === 1) {
      svg += `<rect x="${leftMargin - 6}" y="${topMargin - 8}" width="7" height="${height - topMargin - bottomMargin + 16}" fill="#241A14" rx="1" />`;
    } else {
      svg += `<line x1="${leftMargin}" y1="${topMargin - 7}" x2="${leftMargin}" y2="${topMargin + 5 * stringHeight + 7}" stroke="#C9A25B" stroke-width="2.6" />`;
    }

    // Brass fret wires
    for (let i = 0; i < frets; i++) {
      const actualFret = startFret + i;
      const x = leftMargin + (i + 1) * fretWidth;
      svg += `<line x1="${x}" y1="${topMargin - 7}" x2="${x}" y2="${topMargin + 5 * stringHeight + 7}" stroke="#C9A25B" stroke-width="2.2" />`;
      svg += `<text x="${x - fretWidth / 2}" y="${height - 9}" fill="#4A3A2E" font-size="11" font-weight="700" text-anchor="middle">${actualFret}. pražec</text>`;
    }

    // Bronze strings (6 to 1)
    for (let s = 0; s < 6; s++) {
      const y = topMargin + s * stringHeight;
      const thickness = 1.1 + (5 - s) * 0.34;
      const stringNum = 6 - s;

      svg += `<rect x="${leftMargin}" y="${y - 12}" width="${width - leftMargin - rightMargin}" height="24" fill="transparent" style="cursor: pointer;" onclick="${pluckCall(stringNum)}" />`;
      svg += `<line id="fret-str-line-${stringNum}" data-original-width="${thickness}" x1="${leftMargin}" y1="${y}" x2="${width - rightMargin}" y2="${y}" stroke="#E5D3B3" stroke-width="${thickness}" opacity="0.9" style="pointer-events: none;" />`;
      svg += `<text x="${leftMargin - 20}" y="${y + 4}" fill="#241A14" font-size="12" font-weight="700" text-anchor="middle" style="cursor: pointer;" onclick="${pluckCall(stringNum)}">${stringNames[s]}</text>`;

      if (chord.mutedStrings.includes(stringNum)) {
        svg += `<text x="${leftMargin - 40}" y="${y + 5}" fill="#C83C34" font-size="14" font-weight="700" text-anchor="middle">×</text>`;
      } else if (chord.openStrings.includes(stringNum)) {
        svg += `<circle cx="${leftMargin - 40}" cy="${y}" r="5.5" fill="none" stroke="#2E8B57" stroke-width="2.2" style="cursor: pointer;" onclick="${pluckCall(stringNum)}" />`;
      }
    }

    // Tactile terracotta finger dots
    for (const f of chord.fingers) {
      const sIdx = 6 - f.string;
      const y = topMargin + sIdx * stringHeight;
      const relFret = f.fret - startFret + 1;
      const x = leftMargin + (relFret - 0.5) * fretWidth;

      svg += `<circle cx="${x}" cy="${y}" r="13" fill="#C94722" stroke="#F6ECD8" stroke-width="2" style="cursor: pointer;" onclick="${pluckCall(f.string)}" />`;
      svg += `<text x="${x}" y="${y + 4.5}" fill="#FFFBF4" font-size="12" font-weight="700" text-anchor="middle" style="cursor: pointer;" onclick="${pluckCall(f.string)}">${f.finger}</text>`;
    }

    svg += `</svg>`;
    return svg;
  }

  // ── 2. Trenažér střídání 2 akordů (Chord Switch Trainer) ──────────────
  let _transChordA = 'Em';
  let _transChordB = 'C';
  let _transPattern = 'camp';
  let _transBars = 1;
  let _transTempo = 0.75;

  function renderTransitionsTab(container) {
    const chordAObj = CHORD_LIBRARY.find(c => c.name === _transChordA) || CHORD_LIBRARY[0];
    const chordBObj = CHORD_LIBRARY.find(c => c.name === _transChordB) || CHORD_LIBRARY[2];

    const presets = [
      { a: 'Em', b: 'C', name: 'Em ⇄ C', desc: 'Pop & Balady' },
      { a: 'D', b: 'G', name: 'D ⇄ G', desc: 'Táborákový základ' },
      { a: 'Am', b: 'C', name: 'Am ⇄ C', desc: 'Změna 1 prstu' },
      { a: 'G', b: 'Em', name: 'G ⇄ Em', desc: 'Záchytné prsty' },
      { a: 'C', b: 'G', name: 'C ⇄ G', desc: 'Královský přehmat' },
      { a: 'D', b: 'A', name: 'D ⇄ A', desc: 'Rychlý obrat' },
      { a: 'Am', b: 'E', name: 'Am ⇄ E', desc: 'Stejný tvar výš' },
      { a: 'Em', b: 'B7', name: 'Em ⇄ H7', desc: 'Klasický mollový obrat' }
    ];

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 20px;">
        <div class="practice-panel" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px;">
          <div>
            <h2 style="font-size: 1.5rem; margin-bottom: 4px;">Střídání dvou akordů</h2>
            <p style="font-size: 0.88rem; max-width: 58ch; margin: 0;">Zvol dva libovolné akordy a procvič plynulý přehmat v tempu na herní dráze.</p>
          </div>
          <button type="button" class="btn btn-primary" onclick="Practice.startTransitionWorkout()">Spustit trénink střídání →</button>
        </div>

        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          ${presets.map(p => `
            <button
              type="button"
              class="lessons-filter-btn ${(_transChordA === p.a && _transChordB === p.b) ? 'active' : ''}"
              onclick="Practice.selectTransitionPair('${p.a}', '${p.b}')"
            >
              ${p.name} · ${p.desc}
            </button>
          `).join('')}
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; align-items: stretch;">
          <div class="practice-panel">
            <div class="panel-head">
              <strong>1. Výchozí akord</strong>
              <button type="button" class="btn btn-ghost btn-sm" onclick="Practice.playChordSound('${_transChordA}')">Přehrát</button>
            </div>
            <select
              id="trans-chord-a"
              onchange="Practice.setTransChordA(this.value)"
              style="width: 100%; padding: 8px 10px; border: 1px solid var(--border-strong); border-radius: var(--radius-xs); background: var(--bg-inset); color: var(--ink-primary); margin-bottom: 12px; font-weight: 600;"
            >
              ${CHORD_LIBRARY.map(c => `<option value="${c.name}" ${c.name === _transChordA ? 'selected' : ''}>${c.name} (${c.fullName || c.category})</option>`).join('')}
            </select>
            <div class="fretboard-plate" style="padding: 10px;">
              ${renderFretboardSvg(chordAObj)}
            </div>
            <p style="margin-top: 8px; font-size: 0.8rem;">${chordAObj.tip || ''}</p>
          </div>

          <div class="practice-panel">
            <div class="panel-head">
              <strong>2. Cílový akord</strong>
              <div style="display: flex; gap: 6px;">
                <button type="button" class="btn btn-ghost btn-sm" onclick="Practice.swapTransChords()" title="Prohodit akordy">Prohodit ⇄</button>
                <button type="button" class="btn btn-ghost btn-sm" onclick="Practice.playChordSound('${_transChordB}')">Přehrát</button>
              </div>
            </div>
            <select
              id="trans-chord-b"
              onchange="Practice.setTransChordB(this.value)"
              style="width: 100%; padding: 8px 10px; border: 1px solid var(--border-strong); border-radius: var(--radius-xs); background: var(--bg-inset); color: var(--ink-primary); margin-bottom: 12px; font-weight: 600;"
            >
              ${CHORD_LIBRARY.map(c => `<option value="${c.name}" ${c.name === _transChordB ? 'selected' : ''}>${c.name} (${c.fullName || c.category})</option>`).join('')}
            </select>
            <div class="fretboard-plate" style="padding: 10px;">
              ${renderFretboardSvg(chordBObj)}
            </div>
            <p style="margin-top: 8px; font-size: 0.8rem;">${chordBObj.tip || ''}</p>
          </div>
        </div>

        <div class="practice-panel" style="display: flex; flex-wrap: wrap; gap: 18px; justify-content: space-between; align-items: center;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <label for="trans-pattern" class="mono" style="font-size: 0.78rem; color: var(--ink-muted);">Rytmus:</label>
            <select id="trans-pattern" onchange="Practice.setTransPattern(this.value)" style="padding: 6px 10px; border: 1px solid var(--border-strong); border-radius: var(--radius-xs); background: var(--bg-inset); color: var(--ink-primary); font-size: 0.82rem;">
              <option value="camp" ${_transPattern === 'camp' ? 'selected' : ''}>Táborákový (↓ · ↓ ↑ · ↑ ↓ ↑)</option>
              <option value="basic4" ${_transPattern === 'basic4' ? 'selected' : ''}>Základní 4/4 (↓ · ↓ · ↓ · ↓ ·)</option>
              <option value="folk" ${_transPattern === 'folk' ? 'selected' : ''}>Country &amp; Folk (↓ · ↓ · ↓ ↑ ↓ ↑)</option>
              <option value="rock" ${_transPattern === 'rock' ? 'selected' : ''}>Rockový tah (↓ ↑ ↓ ↑ ↓ ↑ ↓ ↑)</option>
              <option value="ballad" ${_transPattern === 'ballad' ? 'selected' : ''}>Akustická balada (↓ · · · ↓ ↑ · ↑)</option>
            </select>
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="mono" style="font-size: 0.78rem; color: var(--ink-muted);">Interval:</span>
            <button type="button" class="btn btn-sm ${_transBars === 1 ? 'btn-primary' : 'btn-secondary'}" onclick="Practice.setTransBars(1)">1 takt</button>
            <button type="button" class="btn btn-sm ${_transBars === 2 ? 'btn-primary' : 'btn-secondary'}" onclick="Practice.setTransBars(2)">2 takty</button>
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="mono" style="font-size: 0.78rem; color: var(--ink-muted);">Tempo:</span>
            <button type="button" class="btn btn-sm ${_transTempo === 0.5 ? 'btn-primary' : 'btn-secondary'}" onclick="Practice.setTransTempo(0.5)">0.5×</button>
            <button type="button" class="btn btn-sm ${_transTempo === 0.75 ? 'btn-primary' : 'btn-secondary'}" onclick="Practice.setTransTempo(0.75)">0.75×</button>
            <button type="button" class="btn btn-sm ${_transTempo === 1.0 ? 'btn-primary' : 'btn-secondary'}" onclick="Practice.setTransTempo(1.0)">1.0×</button>
          </div>
        </div>
      </div>
    `;
  }

  function selectTransitionPair(chordA, chordB) {
    _transChordA = chordA;
    _transChordB = chordB;
    const content = document.getElementById('practice-tab-content');
    if (content) renderTransitionsTab(content);
    playChordSound(chordA);
  }

  function setTransChordA(chordA) {
    _transChordA = chordA;
    const content = document.getElementById('practice-tab-content');
    if (content) renderTransitionsTab(content);
  }

  function setTransChordB(chordB) {
    _transChordB = chordB;
    const content = document.getElementById('practice-tab-content');
    if (content) renderTransitionsTab(content);
  }

  function swapTransChords() {
    const tmp = _transChordA;
    _transChordA = _transChordB;
    _transChordB = tmp;
    const content = document.getElementById('practice-tab-content');
    if (content) renderTransitionsTab(content);
  }

  function setTransPattern(pattern) {
    _transPattern = pattern;
  }

  function setTransBars(bars) {
    _transBars = parseInt(bars, 10);
    const content = document.getElementById('practice-tab-content');
    if (content) renderTransitionsTab(content);
  }

  function setTransTempo(tempo) {
    _transTempo = parseFloat(tempo);
    const content = document.getElementById('practice-tab-content');
    if (content) renderTransitionsTab(content);
  }

  function startTransitionWorkout() {
    const chordA = _transChordA;
    const chordB = _transChordB;
    const pattern = _transPattern || 'camp';
    const bars = _transBars || 1;
    const tempo = _transTempo || 0.75;

    const alternatingChords = [];
    for (let i = 0; i < 24; i++) {
      const useA = Math.floor(i / bars) % 2 === 0;
      alternatingChords.push(useA ? chordA : chordB);
    }

    const workoutSong = {
      id: 99100 + Math.floor(Math.random() * 800),
      title: `Střídání: ${chordA} ⇄ ${chordB}`,
      artist: `Trenažér přechodů (${bars === 1 ? '1 takt' : '2 takty'} na akord)`,
      bpm: 90,
      chords: alternatingChords,
      strummingPattern: pattern,
      isTransitionWorkout: true,
      chordA,
      chordB,
      initialTempo: tempo
    };

    if (typeof App !== 'undefined' && typeof App.launchSongPlayer === 'function') {
      App.launchSongPlayer(workoutSong);
    }
  }

  // ── 3. Strumming Patterns & Fingerpicking Academy ─────────────────────
  function setStrummingMode(mode) {
    _strummingMode = mode;
    const content = document.getElementById('practice-tab-content');
    if (content) renderStrummingTab(content);
  }

  function renderStrummingTab(container) {
    const patterns = (typeof SongPlayer !== 'undefined' && SongPlayer.getStrummingPatterns)
      ? SongPlayer.getStrummingPatterns()
      : {};
    const patternList = Object.values(patterns);

    const fingerpickingPatterns = (typeof AudioSynth !== 'undefined' && AudioSynth.FINGERPICKING_PATTERNS)
      ? Object.values(AudioSynth.FINGERPICKING_PATTERNS)
      : [];

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 20px;">
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button type="button" class="lessons-filter-btn ${_strummingMode === 'strumming' ? 'active' : ''}" onclick="Practice.setStrummingMode('strumming')">
            Rytmické údery (Strumming)
          </button>
          <button type="button" class="lessons-filter-btn ${_strummingMode === 'fingerpicking' ? 'active' : ''}" onclick="Practice.setStrummingMode('fingerpicking')">
            Vybrnkávání prsty (P-I-M-A)
          </button>
        </div>

        ${_strummingMode === 'strumming' ? renderStrummingPatternsView(patternList) : renderFingerpickingAcademyView(fingerpickingPatterns)}
      </div>
    `;
  }

  function renderStrummingPatternsView(patternList) {
    return `
      <div class="practice-panel">
        <h2 style="font-size: 1.45rem; margin-bottom: 6px;">Kytarové rytmy a údery trsátkem</h2>
        <p style="font-size: 0.9rem; max-width: 68ch; margin: 0;">
          Klíčem k přesnému rytmu je uvolněné zápěstí a pravidelný kyvadlový pohyb. Na prázdných dobách (·) ruka mine struny naprázdno.
        </p>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px;">
        ${patternList.map(p => `
          <div class="practice-panel" style="display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
            <div>
              <div class="panel-head">
                <strong style="font-family: var(--font-display); font-size: 1.2rem;">${p.shortName}</strong>
                <span class="tag-stamp">${p.beatsPerMeasure}/4 takt</span>
              </div>
              <p style="font-size: 0.84rem; margin-bottom: 12px;">${p.description}</p>
              <div style="display: flex; gap: 4px; border: var(--hairline); background: var(--bg-canvas); padding: 10px 6px;">
                ${p.slots.map(s => `
                  <div style="flex: 1; text-align: center; display: flex; flex-direction: column; align-items: center;">
                    <span class="mono" style="font-size: 0.68rem; color: var(--ink-muted);">${s.label}</span>
                    <strong class="mono" style="font-size: 1.05rem; color: ${s.dir === 'down' ? 'var(--accent)' : (s.dir === 'up' ? 'var(--ink-primary)' : 'var(--border-strong)')};">${s.arrow}</strong>
                  </div>
                `).join('')}
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn btn-secondary btn-sm" style="flex: 1;" onclick="Practice.playPatternPreview('${p.id}')">Poslechnout</button>
              <button type="button" class="btn btn-primary btn-sm" style="flex: 1;" onclick="Practice.startPatternWorkout('${p.id}')">Cvičit na dráze →</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderFingerpickingAcademyView(patterns) {
    return `
      <div class="practice-panel">
        <h2 style="font-size: 1.45rem; margin-bottom: 6px;">Vybrnkávání prsty (P-I-M-A)</h2>
        <p style="font-size: 0.9rem; max-width: 68ch; margin-bottom: 14px;">
          Každý prst pravé ruky hlídá své domovské struny podle klasické kytarové notace:
        </p>
        <div class="dashboard-stats" style="margin-bottom: 0; border-top: var(--hairline);">
          <div class="telemetry-cell"><span class="telemetry-label">P · Pulgar</span><strong style="font-size: 0.92rem;">Palec</strong><span class="telemetry-sub">Basové struny 6 (E), 5 (A), 4 (D)</span></div>
          <div class="telemetry-cell"><span class="telemetry-label">i · Índice</span><strong style="font-size: 0.92rem;">Ukazovák</strong><span class="telemetry-sub">3. struna (G) směrem nahoru</span></div>
          <div class="telemetry-cell"><span class="telemetry-label">m · Medio</span><strong style="font-size: 0.92rem;">Prostředník</strong><span class="telemetry-sub">2. struna (H)</span></div>
          <div class="telemetry-cell"><span class="telemetry-label">a · Anular</span><strong style="font-size: 0.92rem;">Prsteník</strong><span class="telemetry-sub">1. struna (tenké e)</span></div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px;">
        ${patterns.map(p => `
          <div class="practice-panel" style="display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
            <div>
              <div class="panel-head">
                <strong style="font-family: var(--font-display); font-size: 1.2rem;">${p.name}</strong>
                <span class="tag-stamp">${p.timeSig} takt</span>
              </div>
              <p style="font-size: 0.84rem; margin-bottom: 10px;">${p.desc}</p>
              <div class="fingerpicking-step-row">
                ${p.steps.map(st => `
                  <div class="finger-step-chip">
                    <strong>${st.finger}</strong> · ${st.stringType === 'bass' ? 'Bas' : (st.stringNum ? `${st.stringNum}. str` : st.label)}
                  </div>
                `).join('')}
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn btn-secondary btn-sm" style="flex: 1;" onclick="Practice.playFingerpickingPreview('${p.id}')">Poslechnout</button>
              <button type="button" class="btn btn-primary btn-sm" style="flex: 1;" onclick="Practice.startFingerpickingWorkout('${p.id}')">Cvičit na dráze →</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function playFingerpickingPreview(patternId) {
    if (typeof AudioSynth === 'undefined') return;
    const chords = ['Em', 'C', 'G', 'D'];
    let delay = 0;

    chords.forEach((chord, i) => {
      setTimeout(() => {
        AudioSynth.arpeggiateChord(chord, { pattern: patternId, tempo: 1.0 });
      }, delay * 1000);
      delay += (patternId === 'camp' ? 1.4 : 1.15);
    });
    // Silent execution: pure guitar tones only!
  }

  function startFingerpickingWorkout(patternId) {
    const p = (AudioSynth && AudioSynth.FINGERPICKING_PATTERNS) ? AudioSynth.FINGERPICKING_PATTERNS[patternId] : null;
    const patternName = p ? p.name : 'Vybrnkávání';

    const workoutSong = {
      id: 997,
      title: `Trénink vybrnkávání: ${patternName}`,
      artist: 'Melodrio Kytarová arpeggio akademie',
      strummingPattern: patternId,
      chords: ['Em', 'C', 'G', 'D', 'Em', 'Am', 'C', 'D'],
      bpm: 80,
      difficulty: 'Trénink vybrnkávání',
      unlockLesson: 1,
      lyrics: `Nácvik prstového vybrnkávání: ${patternName}`
    };

    if (typeof App !== 'undefined' && typeof App.launchSongPlayer === 'function') {
      App.launchSongPlayer(workoutSong);
    }
  }

  function playPatternPreview(patternId) {
    if (typeof AudioSynth === 'undefined') return;
    const synth = AudioSynth;
    synth.ensureContext();

    const patterns = (typeof SongPlayer !== 'undefined' && SongPlayer.getStrummingPatterns)
      ? SongPlayer.getStrummingPatterns()
      : null;
    const pattern = patterns ? patterns[patternId] : null;
    if (!pattern) return;

    const bpm = 100;
    const beatDuration = 60 / bpm;
    const chords = ['Em', 'C'];

    for (let m = 0; m < 2; m++) {
      const chord = chords[m];
      pattern.slots.forEach(slot => {
        if (!slot.dir) return;
        const delayMs = (m * pattern.beatsPerMeasure * beatDuration + slot.beat * beatDuration) * 1000;
        setTimeout(() => {
          synth.playChord(chord, {
            duration: 0.85,
            velocity: slot.accent ? 0.65 : 0.45,
            direction: slot.dir
          });
        }, delayMs);
      });
    }
  }

  function startPatternWorkout(patternId) {
    const patterns = (typeof SongPlayer !== 'undefined' && SongPlayer.getStrummingPatterns)
      ? SongPlayer.getStrummingPatterns()
      : null;
    const pattern = patterns ? patterns[patternId] : null;
    const patternName = pattern ? pattern.shortName : 'Rytmický trénink';

    const workoutSong = {
      id: 996,
      title: `Trénink rytmu: ${patternName}`,
      artist: 'Melodrio Kytarový trenažér',
      strummingPattern: patternId,
      chords: ['Em', 'C', 'G', 'D'],
      bpm: 88,
      difficulty: 'Trénink',
      unlockLesson: 1,
      lyrics: `Rytmické cvičení pro zvládnutí vzoru: ${patternName}`
    };

    if (typeof App !== 'undefined' && typeof App.launchSongPlayer === 'function') {
      App.launchSongPlayer(workoutSong);
    }
  }

  // ── 4. Sekce chyb (Mistake Tracker) ──────────────────────────────────
  function renderMistakesTab(container) {
    const mistakes = (typeof SongPlayer !== 'undefined' && SongPlayer.getMistakes) ? SongPlayer.getMistakes() : [];

    if (mistakes.length === 0) {
      container.innerHTML = `
        <div class="practice-panel" style="padding: 36px 24px;">
          <h2 style="margin-bottom: 8px;">Žádné zaznamenané chyby</h2>
          <p style="max-width: 56ch; margin-bottom: 18px;">
            Jakmile zahraješ skladbu na herní dráze, zde se automaticky shromáždí akordy, které dělaly potíže, s rychlým tréninkem na míru.
          </p>
          <button type="button" class="btn btn-primary" onclick="App.navigate('#/songs')">Vybrat skladbu →</button>
        </div>
      `;
      return;
    }

    const sorted = [...mistakes].sort((a, b) => (b.count || 1) - (a.count || 1));
    const topMistake = sorted[0];

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 18px;">
        <div class="practice-panel" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; border-color: var(--accent);">
          <div>
            <div class="mono" style="font-size: 0.74rem; color: var(--accent);">NEJČASTĚJŠÍ CHYBA</div>
            <h2 style="margin-top: 4px;">Akord ${topMistake.chord} (${topMistake.count}× zmeškáno)</h2>
            <p style="font-size: 0.86rem; margin-top: 4px;">Cílené cvičení zaměřené výhradně na tvé slabší akordy.</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn btn-accent" onclick="Practice.startMistakesWorkout()">Procvičit chyby →</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="Practice.clearAllMistakes()">Vymazat historii</button>
          </div>
        </div>

        <div class="songs-catalog-list">
          ${sorted.map(m => `
            <div class="song-card" style="grid-template-columns: 70px minmax(0, 1fr) auto;">
              <strong style="font-family: var(--font-display); font-size: 1.3rem;">${m.chord}</strong>
              <div>
                <span class="tag-stamp is-accent">${m.count}× chyb</span>
                <span style="font-size: 0.8rem; color: var(--ink-secondary); margin-left: 8px;">${m.lastSong ? `Naposledy: ${m.lastSong}` : 'Herní dráha'}</span>
              </div>
              <div style="display: flex; gap: 6px;">
                <button type="button" class="btn btn-sm btn-secondary" onclick="Practice.selectChord('${m.chord}'); Practice.switchSubTab('atlas');">Hmatník</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="Practice.startChordWorkout('${m.chord}')">Cvičit →</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function clearAllMistakes() {
    if (confirm('Opravdu chceš vymazat historii chyb a začít s čistým štítem?')) {
      if (typeof SongPlayer !== 'undefined' && typeof SongPlayer.clearMistakes === 'function') {
        SongPlayer.clearMistakes();
      }
      const content = document.getElementById('practice-tab-content');
      if (content) renderMistakesTab(content);
    }
  }

  function startChordWorkout(chordName) {
    const workoutSong = {
      id: 999,
      title: `Trénink akordu ${chordName}`,
      artist: 'Melodrio Cvičební režim',
      chords: [chordName, chordName, chordName, chordName],
      bpm: 80,
      difficulty: 'Trénink',
      unlockLesson: 1,
      lyrics: `Tréninková smyčka pro zažití akordu ${chordName}`
    };

    if (typeof App !== 'undefined' && typeof App.launchSongPlayer === 'function') {
      App.launchSongPlayer(workoutSong);
    }
  }

  function startMistakesWorkout() {
    const mistakes = (typeof SongPlayer !== 'undefined' && SongPlayer.getMistakes) ? SongPlayer.getMistakes() : [];
    if (mistakes.length === 0) return;

    const chordsToPractice = mistakes.map(m => m.chord).filter(Boolean);
    if (chordsToPractice.length === 0) chordsToPractice.push('Em', 'C');

    const workoutSong = {
      id: 998,
      title: 'Trénink mých chyb (Slabá místa)',
      artist: 'Melodrio Mistake Workout',
      chords: chordsToPractice,
      bpm: 85,
      difficulty: 'Trénink',
      unlockLesson: 1,
      lyrics: 'Cílené procvičování problémových akordů na herní dráze'
    };

    if (typeof App !== 'undefined' && typeof App.launchSongPlayer === 'function') {
      App.launchSongPlayer(workoutSong);
    }
  }

  // ── 5. Opakování lekcí (1–48) — Spacious & Beautiful Redesign ────────
  let _reviewStage = 1;
  let _reviewLessonId = 1;

  function setReviewStage(stageId) {
    _reviewStage = Number(stageId);
    const stageLessons = window.Lessons ? window.Lessons.getLessonsByStage(_reviewStage) : [];
    if (stageLessons.length > 0) {
      _reviewLessonId = stageLessons[0].id;
    }
    const content = document.getElementById('practice-tab-content');
    if (content) renderReviewTab(content);
  }

  function setReviewLesson(lessonId) {
    _reviewLessonId = Number(lessonId);
    const content = document.getElementById('practice-tab-content');
    if (content) renderReviewTab(content);
  }

  function renderReviewTab(container) {
    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const allStages = [
      { id: 1, name: 'Garáž', range: 'Lekce 1–8', desc: 'Základy kytary, držení trsátka, akordy Em, Am, C a první písně' },
      { id: 2, name: 'Otevřená scéna', range: 'Lekce 9–16', desc: 'Akordy G, D, táborákový rytmus a první vystoupení' },
      { id: 3, name: 'Hospoda', range: 'Lekce 17–24', desc: 'Folk, blues, akordy E, A, vybrnkávání a kapodastr' },
      { id: 4, name: 'Klub', range: 'Lekce 25–32', desc: 'Rockový tah, septakordy A7, D7, E7 a pentatonika' },
      { id: 5, name: 'Koncertní sál', range: 'Lekce 33–40', desc: 'Barré akordy, Travis picking a kvintový kruh' },
      { id: 6, name: 'Stadion', range: 'Lekce 41–48', desc: 'Sólové techniky, bendingy, slide a finále' }
    ];

    const currentStage = allStages.find(s => s.id === _reviewStage) || allStages[0];
    const lessonsInStage = window.Lessons ? window.Lessons.getLessonsByStage(_reviewStage) : [];
    const activeLesson = window.Lessons ? (window.Lessons.getLesson(_reviewLessonId) || lessonsInStage[0]) : null;

    let lessonSong = null;
    if (activeLesson && activeLesson.unlockedSongId && window.App && Array.isArray(window.App.SONGS_25)) {
      lessonSong = window.App.SONGS_25.find(s => s.id === activeLesson.unlockedSongId);
    }
    const isTheory = activeLesson ? activeLesson.type === 'theory' : false;

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 18px;">
        <div class="review-stage-bar">
          ${allStages.map(st => `
            <button type="button" class="review-stage-btn ${st.id === _reviewStage ? 'active' : ''}" onclick="Practice.setReviewStage(${st.id})">
              ${romans[st.id - 1]}. ${st.name} (${st.range})
            </button>
          `).join('')}
        </div>

        <div class="itinerary-stage">
          <div class="itinerary-stage-head">
            <div class="itinerary-stage-id">
              <span class="stage-roman">${romans[currentStage.id - 1]}.</span>
              <div>
                <div class="stage-title-text">${currentStage.name}</div>
                <div class="stage-desc-text">${currentStage.desc}</div>
              </div>
            </div>
            <span class="stage-progress-pill">${currentStage.range}</span>
          </div>
          <div class="itinerary-track">
            ${lessonsInStage.map(les => {
              const isSelected = activeLesson && les.id === activeLesson.id;
              return `
                <button type="button" class="journey-milestone-pin ${isSelected ? 'current' : ''}" onclick="Practice.setReviewLesson(${les.id})">
                  <div class="pin-top-row">
                    <span class="pin-num">${String(les.id).padStart(2, '0')}</span>
                    <span class="pin-status">${les.type === 'theory' ? 'Teorie' : 'Praxe'}</span>
                  </div>
                  <div class="pin-title">${les.title}</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${activeLesson ? `
          <div class="practice-panel">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 14px; padding-bottom: 14px; margin-bottom: 14px; border-bottom: var(--hairline);">
              <div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px;">
                  <span class="tag-stamp">Lekce ${String(activeLesson.id).padStart(2, '0')}</span>
                  <span class="tag-stamp">${isTheory ? 'Teorie' : 'Praxe'}</span>
                  <span class="tag-stamp is-accent">+${activeLesson.xpReward} XP</span>
                </div>
                <h2 style="font-size: 1.55rem;">${activeLesson.title}</h2>
                <p style="margin-top: 4px; max-width: 64ch;">${activeLesson.description}</p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" onclick="window.location.hash = '#/lesson/${activeLesson.id}'">
                Otevřít lekci →
              </button>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px;">
              ${activeLesson.practiceWorkout ? `
                <div style="border: var(--hairline); background: var(--bg-canvas); padding: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px;">
                  <div>
                    <strong>Herní cvičení (${activeLesson.practiceWorkout.bpm || 80} BPM)</strong>
                    <p style="font-size: 0.82rem; margin-top: 4px;">${activeLesson.practiceWorkout.title || 'Procvičení akordů lekce'}</p>
                    <div style="display: flex; gap: 5px; flex-wrap: wrap; margin-top: 8px;">
                      ${(activeLesson.practiceWorkout.chords || []).map(ch => `<span class="tag-stamp">${ch}</span>`).join('')}
                    </div>
                  </div>
                  <button type="button" class="btn btn-accent btn-sm" onclick="Lessons.startLessonWorkout(Lessons.getLesson(${activeLesson.id}))">Spustit na dráze →</button>
                </div>
              ` : `
                <div style="border: var(--hairline); background: var(--bg-canvas); padding: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px;">
                  <div>
                    <strong>Teorie a ověření znalostí</strong>
                    <p style="font-size: 0.82rem; margin-top: 4px;">${(activeLesson.steps || []).length} kroků a ${(activeLesson.quiz || []).length} kvízových otázek.</p>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="window.location.hash = '#/lesson/${activeLesson.id}'">Otevřít teorii →</button>
                </div>
              `}

              ${lessonSong ? `
                <div style="border: 1px solid var(--accent); background: var(--accent-tint); padding: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px;">
                  <div>
                    <div class="mono" style="font-size: 0.72rem; color: var(--accent);">PÍSEŇ K LEKCI</div>
                    <strong style="font-family: var(--font-display); font-size: 1.2rem; display: block; margin-top: 2px;">${lessonSong.title}</strong>
                    <span style="font-size: 0.8rem; color: var(--ink-secondary);">${lessonSong.artist} · ${(lessonSong.chords || []).join(' – ')}</span>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" onclick="App.launchSongPlayer(App.SONGS_25.find(s => s.id === ${lessonSong.id}))">Zahrát píseň →</button>
                </div>
              ` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  // ── Public API ───────────────────────────────────────────────────────
  return {
    renderPracticeView,
    switchSubTab,
    selectChord,
    playChordSound,
    playArpeggio,
    checkCleanliness,
    pluckSingleString,
    flashPluckingString,
    setArpPattern,
    setCategoryFilter,
    searchChords,
    startChordWorkout,
    startMistakesWorkout,
    clearAllMistakes,
    setStrummingMode,
    playPatternPreview,
    startPatternWorkout,
    playFingerpickingPreview,
    startFingerpickingWorkout,
    renderStrummingTab,
    renderTransitionsTab,
    setReviewStage,
    setReviewLesson,
    renderReviewTab,
    selectTransitionPair,
    setTransChordA,
    setTransChordB,
    swapTransChords,
    setTransPattern,
    setTransBars,
    setTransTempo,
    startTransitionWorkout,
    getChordData,
    renderFretboardSvg,
    CHORD_LIBRARY
  };
})();
