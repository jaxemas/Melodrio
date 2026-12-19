# Připojení Písní k Melodriu

`melodrio-pisne-integration.js` přidá do Melodria položku **Písně** do levého menu a otevře samostatnou aplikaci v iframe jako běžnou sekci. Integrace je navržená tak, aby se nemusel upravovat JavaScript Melodria – stačí zkopírovat soubory a přidat jeden `<script>`.

## Co integrace dělá

- Přidá položku do sidebaru hned za „Písničky“.
- Vytvoří pohled `#view-pisne` v hlavní obsahové části.
- Načte `pisne/index.html?embed=1` v iframe se stejnou origin.
- Rozšíří `App.navigate` o routu `#/pisne` (původní chování zůstává).
- Povolí mikrofon v iframe a předává události mezi Melodriem a modulem.
- AI přepis je dostupný tlačítkem **✨ AI přepis** v knihovně i v embed režimu.
- Volitelně přidá XP za dokončenou píseň.
- Při chybě načtení nabídne po 12 sekundách otevření modulu v nové kartě.
- Opraví výšku pohledu: Melodrio nastavuje v `showView()` inline `display:block`, integrace proto používá `display:flex !important`, aby iframe vyplnil celou dostupnou výšku.

## Instalace

Předpoklad: Melodrio i modul běží na stejném originu, ideálně přes localhost nebo HTTPS.

1. Zkopíruj celou složku `melodrio písně` do kořene projektu Melodrio a přejmenuj ji na `pisne`:

```powershell
Copy-Item "C:\cesta\k\melodrio písně" "C:\cesta\k\Melodrio\pisne" -Recurse
```

2. Zkopíruj integrační skript do `Melodrio/js/`:

```powershell
Copy-Item "C:\cesta\k\melodrio písně\integration\melodrio-pisne-integration.js" "C:\cesta\k\Melodrio\js\melodrio-pisne-integration.js"
```

3. V `Melodrio/index.html` přidej před `</body>` (za `js/app.js`):

```html
<script src="js/melodrio-pisne-integration.js"></script>
```

4. Spusť Melodrio přes localhost nebo HTTPS a obnov stránku. V levém menu se objeví **🎼 Písně**; otevře se na adrese `#/pisne`.

### Volitelná konfigurace

Vše se nastavuje datovými atributy na `<script>`:

```html
<script
  src="js/melodrio-pisne-integration.js"
  data-pisne-path="pisne/index.html"
  data-label="Písně"
  data-icon="🎼"
  data-award-xp="true"
  data-xp-per-song="20"></script>
```

| Atribut | Výchozí hodnota | Význam |
| --- | --- | --- |
| `data-pisne-path` | `pisne/index.html` | Cesta k modulu; `?embed=1` se doplní automaticky |
| `data-label` | `Písně` | Text položky v menu |
| `data-icon` | `🎼` | Ikona položky v menu |
| `data-award-xp` | `false` | Udělovat XP za dokončenou píseň |
| `data-xp-per-song` | `20` | Základ XP; k němu se přičte `round(přesnost / 10)` |

XP se uděluje pouze při `data-award-xp="true"`, přes `Progress.addXP` a `Progress.recordPracticeActivity`. Maximální bonus za přesnost je +10 XP.

## Jak to funguje

### Routing

Integrační skript obalí `App.navigate`. Když zachytí `#/pisne`, zavolá vlastní `openModule()`; ostatní routy předá původnímu `App.navigate`. Tím zůstává dashboard, lekce, profil i další sekce beze změny.

`openModule()` zajistí:

1. vytvoření pohledu a iframe (jen jednou),
2. aktivní položku sidebaru,
3. `App.showView('view-pisne')`,
4. vrácení `display:flex` po `showView()`.

### Iframe a mikrofon

Iframe má:

```html
allow="microphone; autoplay; clipboard-write; fullscreen"
```

Mikrofon tak funguje za předpokladu, že Melodrio běží na `localhost` nebo HTTPS. Prohlížeč může při prvním použití zobrazit standardní žádost o přístup.

### Komunikace

Modul posílá do rodiče zprávy typu:

- `melodrio:pisne:ready` – modul je načtený,
- `melodrio:pisne:score` – dokončená píseň (přesnost, počet zásahů, rekord…),
- `melodrio:pisne:toast` – oznámení k zobrazení v Melodriu.

Rodič posílá do modulu:

- `melodrio:pisne:open` se `songId`,
- `melodrio:pisne:library`,
- `melodrio:pisne:create`.

Integrace ověřuje `event.source === iframe.contentWindow` a same-origin (případně `file://`).

## Veřejné API

V Melodriu je po načtení k dispozici:

```js
MelodrioPisneHost.open();
MelodrioPisneHost.openSong('demo-skakal-pes');
MelodrioPisneHost.openLibrary();
MelodrioPisneHost.createSong();
MelodrioPisneHost.getFrame();
MelodrioPisneHost.isReady();
MelodrioPisneHost.config; // zkopírovaná konfigurace
```

Při dokončení písně se v dokumentu Melodria vyšle událost:

```js
document.addEventListener('melodrio:pisne:score', event => {
  console.log(event.detail); // songId, title, accuracy, hits, misses, total, record…
});
```

Uvnitř iframe je také `window.MelodrioPisne` s metodami `getSongs()`, `getSong(id)`, `openSong(id)`, `createSong()`, `openLibrary()`, `toast()` a `isEmbedded()`.

## Data

Písně se ukládají do `localStorage` **originu Melodria** pod klíči:

- `melodrio-pisne:v1`,
- `melodrio-pisne:best:v1`,
- `melodrio-pisne:openrouter-api-key` (volitelně, pokud klíč vložíš v UI AI přepisu ve statickém režimu).

Jsou tedy oddělené od samostatné aplikace na jiném portu. Pro přenos použij **Export** a **Import** v knihovně. OpenRouter klíč se do exportu knihovny neukládá. V embed režimu se klíč ukládá do `localStorage` originu Melodria.

### AI přepis v integraci

Modul v iframe obvykle obsluhuje statický server Melodria, ne přiložený `pisne/server.js`. AI přepis proto v integraci použije klíč z `localStorage` (nebo z `pisne/js/ai-config.js`). Pro serverový režim s `OPENROUTER_API_KEY` by musel hostitelský server Melodria poskytovat stejnou proxy cestu `/api/openrouter/*`; samostatné spuštění `node pisne/server.js` obslouží jen samostatnou aplikaci na jeho portu a iframe v Melodriu na něj automaticky nepřepne.

## Otestováno

Integrace byla ověřená v dočasné kopii Melodria:

- položka sidebaru a routa `#/pisne`,
- načtení iframe v režimu `embed=1`,
- skrytí samostatného sidebaru a topbaru,
- výška iframe po `App.showView()` (606 px při okně 670 px),
- přepnutí na píseň, knihovnu i novou píseň přes veřejné API,
- otevření AI přepisu z knihovny i v režimu `embed=1`,
- událost dokončení, toast v Melodriu a volitelné XP,
- bez chyb v konzoli.

## Řešení problémů

**Položka Písně se nezobrazí** – ověř, že je skript vložený až za `js/app.js` a že cesta v `src` je správná. Když je Melodrio otevřené z `file://`, může prohlížeč blokovat iframe; použij localhost.

**Iframe je prázdný** – zkontroluj, že složka `pisne/` je opravdu v kořeni Melodria a že server ji vydává. Otevři `http://localhost:PORT/pisne/index.html?embed=1` přímo.

**Mikrofon nejde zapnout** – použij `localhost` nebo HTTPS a povol mikrofon. V iframe musí být atribut `allow="microphone"`; integrace ho nastavuje automaticky.

**Iframe je nízký nebo přetéká** – ujisti se, že používáš aktuální verzi integračního skriptu. Obsahuje `display:flex !important` a po `App.showView()` vrací `view.style.display = 'flex'`.

**AI přepis neodpovídá** – zkontroluj připojení k internetu a OpenRouter klíč. V embed režimu vlož klíč přímo v panelu AI přepisu; uloží se do `localStorage` originu Melodria. Chyba 401 znamená neplatný klíč, 429 zahlcený free endpoint nebo vyčerpaný denní limit, 404 nedostupný model. V serverovém režimu server při 429/503/404 (i při timeoutu či nevalidním JSON) sám zkouší záložní free multimodální modely; v přímém režimu aplikace 429 zkouší automaticky znovu. Serverový režim s `OPENROUTER_API_KEY` vyžaduje, aby proxy běžela na stejném originu jako iframe.

**Chci XP vypnout** – odstraň `data-award-xp="true"` nebo nastav `false`. Výchozí stav je vypnuto.

## Odinstalace

1. Odeber `<script>` z `Melodrio/index.html`.
2. Smaž `Melodrio/js/melodrio-pisne-integration.js`.
3. Volitelně smaž složku `Melodrio/pisne/`.
4. Pokud chceš odstranit i data, vymaž v prohlížeči klíče `melodrio-pisne:v1` a `melodrio-pisne:best:v1`.

Zdrojový kód Melodria se kromě vloženého `<script>` a nových souborů nemění.
