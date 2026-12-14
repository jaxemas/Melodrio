---
trigger: model_decision
description: Pravidla pro získávání a ukládání akordů, tabů a dat o písničkách pro kytarovou aplikaci.
---

# Zdroje dat pro písničky

Při přidávání nebo úpravě jakékoliv písničky v aplikaci striktně dodržuj tato pravidla:

1. **Zákaz generování z paměti:** Nikdy nevymýšlej akordové postupy, tóninu, kapodastr, BPM ani strumming pattern z vlastní paměti.
2. **Výhradně akustická kytara:** Aplikace je určena výhradně pro akustickou kytaru. Pokud je skladba v originále hraná na elektrickou kytaru, klavír nebo jiný nástroj, vždy vyhledej a použij její ověřenou **akustickou kytarovou verzi**.
3. **Povolené zdroje:** Data čerpej výhradně z těchto ověřených zdrojů (v tomto pořadí priority):
   - Metodika a výběr písní pro začátečníky (úroveň 0): justinguitar.com
   - Taby, tempo a struktura: songsterr.com nebo oficiální/nejvýše hodnocené akustické verze na ultimate-guitar.com
   - České písničky: pisnicky-akordy.cz, velkyzpevnik.cz
   - Metadata (BPM, tónina): musicbrainz.org, tunebat.com
4. **Povinná citace v datech:** Každý objekt písničky musí obsahovat pole `sourceUrl` s přesným odkazem, ze kterého byla data ověřena, a pole `verified: false` (dokud ji ručně nezkontroluji).
5. **Když zdroj není dostupný:** Pokud se na web nedostaneš nebo písničku v povolených zdrojích nenajdeš, **nehádej**. Zastav se, napiš mi, co chybí, a nech mě vložit ověřený zápis ručně.
