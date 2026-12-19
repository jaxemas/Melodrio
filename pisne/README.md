# Melodrio Písně

Samostatná webová aplikace pro vybrnkávání písní podle **not** nebo **tabulatury**. Umí přehrávat melodii, poslouchat mikrofon, kontrolovat správnost tónů, ladit kytaru, upravovat noty i slova a přepsat hudební podklady z **obrázku nebo textu** pomocí **AI**. Je to čisté HTML/CSS/JavaScript bez knihoven a bez build kroku. AI přepis používá OpenRouter; klíč může držet malý lokální Node server v proměnné prostředí `OPENROUTER_API_KEY` nebo v negitovaném souboru `.env`.

Aplikace je připravená i jako modul, který lze otevřít z levého menu Melodria. Návod najdeš v [integration/README.md](integration/README.md).

## Rychlé spuštění

Doporučený režim používá přiložený server bez závislostí (Node.js 20+). Server servíruje aplikaci a drží OpenRouter klíč mimo prohlížeč. Klíč a port se načítají z lokálního souboru `.env` (vzor v `.env.example`), takže server stačí spustit:

```powershell
.\start.cmd        # Windows: dvojklik nebo tento příkaz
.\start.ps1        # PowerShell varianta
node server.js     # nebo přímo
```

Obsah `.env`:

```ini
OPENROUTER_API_KEY=sk-or-v1-...
PORT=3000
```

Potom otevři <http://127.0.0.1:3000>. Bez `PORT` v `.env` se použije 8765. Klíč se načte jen při startu; po jeho změně server restartuj. Hodnota se nikdy neloguje a `.env` je v `.gitignore`.

Alternativně lze klíč nebo port předat i proměnnou prostředí – ta má přednost před `.env`:

```powershell
$env:OPENROUTER_API_KEY = "sk-or-v1-..."
$env:PORT = "3000"
node server.js
```

Prohlížeč může aplikaci otevřít i přímo z `index.html`, ale mikrofon a spolehlivé ukládání fungují nejlépe na localhostu. Čistě statická varianta bez AI proxy:

```powershell
python -m http.server 8765
```

Potom otevři <http://localhost:8765> a OpenRouter klíč vlož v panelu AI přepisu, nebo ho nastav v negitovaném `js/ai-config.js`. Mikrofon vyžaduje **localhost** nebo **HTTPS** – na běžném `http://` webu ho prohlížeč zablokuje.

## Co aplikace umí

- **Knihovna písní** – hledání, řazení, ukázkové písně, duplikování, mazání, import a export JSON.
- **Noty i tabulatura** – přepínatelný zápis, zoom, zvýraznění aktivní noty a plynulé posouvání při přehrávání.
- **Poslech** – syntetizované vybrnkávání, metronom, ovládání hlasitosti a smyčka.
- **Vybrnkávání s ladičkou** – aplikace čeká na tón z mikrofonu nebo z kliknutí na hmatník, ukazuje odchylku v centech a postupuje po správných tónech.
- **Hra v rytmu** – u písní se strukturovanými notami běží nepřetržité vyhodnocování podle metronomu. Zelená znamená správný tón i čas, oranžová tón ano, ale čas nebo intonace ne, červená špatný tón nebo vynechanou notu.
- **Ladička** – detekce výšky tónu (NSDF), zobrazení tónu, frekvence a centů, historie a indikace správného naladění.
- **Editor** – úprava názvu, interpreta, tempa, taktu, tóniny, předznamenání (křížky/bé), textu, akordů (paleta i vlastní vstup), tabulatury a textového přepisu not; přidávání not z hmatníku, pomlky se správnými notovými znaky, změny délek, rozdělení slov do not a živý náhled s volbou **Akordy + noty**, **Jen noty** nebo **Jen akordy** a přepínačem textu.
- **Rekordy** – nejlepší přesnost pro každou píseň zůstává uložená v prohlížeči.
- **AI přepis hudby** – obrázek not, tabulatury nebo text s akordy se přes OpenRouter přepíše do strukturovaných polí Název, Tónina, Akordy, Tabulatura, Noty a Text. Výsledek se předvyplní a jedním kliknutím z něj vytvoříš píseň.
- **Responzivní rozhraní** – mobilní menu, přizpůsobené karty a tabulka hmatníku.
- **Vestavěný režim** – `?embed=1` skryje samostatné menu a horní lištu, takže aplikace jde vložit do iframe Melodria.

## Ovládání

| Akce | Význam |
| --- | --- |
| Klik na notu | Přesun na notu; v režimu vybrnkávání se stane novým cílem |
| Mezerník | Spustí/zastaví přehrávání; v režimu vybrnkávání přehraje referenční tón |
| Tabulatura / Noty | Přepne zobrazení zápisu |
| Poslech / Vybrnkávání | Přepne mezi přehráváním a čekáním na tvůj tón |
| Mikrofon | Zapne/vypne ladičku v panelu nástroje |
| Hmatník | Zahraje tón a v režimu vybrnkávání ho může uznat jako správný |
| ⏱ Hra v rytmu | U písně s notami spustí odpočet metronomu a průběžné hodnocení tónu i rytmu |
| `+` / `−` | Zoom zápisu |
| `Ctrl+S` / `Cmd+S` | Uloží rozpracovanou píseň v editoru |
| `Ctrl+Enter` / `Cmd+Enter` | Odešle obrázek nebo text v AI přepisu |

## Hra v rytmu

V režimu **Vybrnkávání** se u písně, která obsahuje strukturované noty, zobrazí přepínač **⏱ Hra v rytmu**. Po zapnutí appka spustí mikrofon (pokud ještě neběží), odehraje jeden takt odpočtu s metronomem a pak průběžně vyhodnocuje každou notu. Na rozdíl od běžného vybrnkávání se nečeká na potvrzení jedné noty – časová osa jde dál.

- **Zelená – Správně**: správný tón, naladěný v toleranci ±25 centů a zahraný včas (do ±0,45 doby).
- **Oranžová – Tón ano, čas ne / Dolaď tón**: tón sedí, ale přišel mimo rytmus, nebo je rozladěný.
- **Červená – Špatně**: jiný tón, nebo nota na svou dobu vůbec nepřišla.

Noty jde hrát i klikáním na hmatník; mikrofon se po kliknutí krátce potlačí, aby neslyšel reprodukovaný tón. Hra v rytmu funguje jen u písní s notami, pomlky se jen přehrávají jako pauzy. Když mikrofon vypneš nebo se odpojí, hra se zastaví a přepínač se odškrtne. Po skončení se zobrazí přesnost, počet zelených not, oranžových not, chyb a nejlepší série. Přesnost počítají jen zelené noty, oranžové se evidují zvlášť; rekord se ukládá stejně jako u běžného vybrnkávání.

## AI přepis hudby

AI přepis je dostupný na `#/ai`. Přijímá obrázek převedený na base64 data URL, vložený text, nebo obojí současně. Obrázek se v prohlížeči zmenší na maximálně 1800 px a zkomprimuje.

Požadavek míří na OpenRouter. Server neposílá přísný `response_format` typu `json_schema` (některé free modely ho nepodporují a vracely by chybu); místo toho systémový prompt vyžádá **pouze čistý validní JSON** bez markdownu a bez ```` ```json ```` bloků. Server odpověď bezpečně rozparsuje – případné code fence nebo text okolo JSONu odstraní. Očekávané klíče:

- `nazev_pisne` – název skladby,
- `tonina` – uvedená nebo odhadnutá tónina,
- `akordy` – unikátní akordy v pořadí prvního výskytu,
- `tabulatura` – tabulatura se zachovaným zarovnáním,
- `noty` – textový přepis not nebo ABC notace,
- `text_pisne` – text včetně akordů.

Výsledek se automaticky předvyplní do editoru výsledku. Tlačítkem **Vytvořit píseň a otevřít editor** se uloží do knihovny a otevře v běžném editoru; píseň může existovat i bez strukturovaných not, pokud má textové podklady.

### Záložní modely

Server zkouší bezplatné multimodální modely (text i obrázek) v tomto pevném pořadí:

1. `openrouter/free` – automatický router OpenRouteru pro volné modely,
2. `nvidia/nemotron-3.5-super-vl:free`,
3. `google/gemma-4-26b-a4b-it:free`,
4. `google/gemma-4-31b-it:free`,
5. `qwen/qwen2.5-vl-72b-instruct:free`,
6. `meta-llama/llama-3.2-11b-vision-instruct:free`.

Při chybě **429**, **503** nebo **404** (model nepodporuje obrázky) se okamžitě přejde na další model. Stejně se postupuje u 500/502/504, časového limitu a odpovědi, která není validní JSON. Do konzole serveru se vždy vypíše, který model se právě zkouší. Pokud selžou všechny modely, vrátí se chyba 429/503, případně detail posledního modelu. Klíč se bere z `OPENROUTER_API_KEY`, případně z `.env`.

### Serverový režim (doporučeno)

`server.js` čte klíč z `OPENROUTER_API_KEY`; pokud proměnná není nastavená, načte ji z lokálního `.env` vedle serveru. Klíč se tak nedostane do prohlížeče. Prohlížeč posílá požadavek na same-origin cestu `/api/openrouter/chat/completions`; server ho předá OpenRouteru a vrátí odpověď.

```powershell
.\start.cmd
```

Nebo ručně:

```powershell
$env:OPENROUTER_API_KEY = "sk-or-v1-..."
node server.js
```

Port se nastavuje v `.env` (`PORT=3000`), případně proměnnou `$env:PORT = "8766"; node server.js`. Server poslouchá na `127.0.0.1`, takže není ve výchozím stavu dostupný z jiného počítače; pro přístup ze sítě nastav `HOST=0.0.0.0`.

### Statický režim

Bez Node serveru může prohlížeč volat OpenRouter přímo. Klíč pak nastav jedním z těchto způsobů:

1. **Negitovaný soubor** – zkopíruj `js/ai-config.example.js` jako `js/ai-config.js` a doplň `OPENROUTER_API_KEY`. Skutečný soubor je v `.gitignore`.
2. **Přímo v UI** – vlož klíč do panelu na stránce AI. Uloží se do `localStorage` pod klíčem `melodrio-pisne:openrouter-api-key`.

Klíč zadaný v prohlížeči je viditelný v DevTools. Nikdy ho necommituj do gitu. Serverový režim je bezpečnější.

### Chyby a limity

- **401** – neplatný nebo chybějící OpenRouter klíč. OpenRouter klíče začínají `sk-or-v1-`; Groq klíč `gsk_…` OpenRouter nepřijme.
- **402 / 403** – problém s kreditem nebo oprávněním účtu.
- **429 / 503** – free endpoint OpenRouteru je zahlcený nebo omezil požadavky. V serverovém režimu se automaticky zkouší další model ze seznamu výše; v přímém režimu bez serveru aplikace požadavek zopakuje (až 3×, s ohledem na `Retry-After`). Denní limit free modelu se pozná podle textu `free-models-per-day` a neopakuje se.
- **404** – model není na OpenRouteru dostupný (např. nepodporuje obrázky). Server ho přeskočí a zkusí další model.
- **504** – server nebo OpenRouter nestihl odpovědět v časovém limitu.

Pokud se po aktualizaci zobrazuje stará stránka s nadpisem **Groq API klíč**, obnov ji tvrdým reloadem (`Ctrl+F5`) nebo zavři a znovu otevři <http://127.0.0.1:8765/#/ai>. Klíč uložený starou verzí aplikace se při načtení automaticky převede, pokud jde o OpenRouter klíč. Starý Groq klíč aplikace nabídne smazat.

Aplikace zobrazuje spinner a stavový text během zpracování. AI může udělat chybu; výsledek před uložením zkontroluj.

## Data a zálohy

Vše se ukládá do `localStorage` prohlížeče:

- `melodrio-pisne:v1` – písně,
- `melodrio-pisne:best:v1` – nejlepší výsledky,
- `melodrio-pisne:openrouter-api-key` – volitelně uložený OpenRouter klíč pro statický režim.

Písně se nikam neposílají. Jediná výjimka je AI přepis: obrázek nebo text zadaný do formuláře se odešle OpenRouteru (přes lokální server, nebo přímo v statickém režimu). V serverovém režimu klíč zůstává v proměnné prostředí; ve statickém je uložený v `localStorage`. Knihovnu můžeš kdykoliv zálohovat tlačítkem **Export** do souboru `melodrio-pisne.json` a vrátit ji přes **Import**. Import přijímá i soubor s jedinou písní nebo pole písní a starší data bez nových textových polí načte zpětně kompatibilně.

Pozor: data jsou vázaná na konkrétní prohlížeč a adresu (origin). Samostatná aplikace na `localhost:8765` a modul v Melodriu na jiném portu mají oddělené úložiště – použij export/import.

## Struktura projektu

```
melodrio písně/
├─ index.html
├─ server.js       – lokální server a OpenRouter proxy bez závislostí
├─ css/app.css
├─ js/
│  ├─ core.js      – datový model, ukázky, localStorage, import/export
│  ├─ score.js     – SVG noty a tabulatura
│  ├─ audio.js     – Karplus–Strong vybrnkávání a referenční tóny
│  ├─ tuner.js     – mikrofon, NSDF detekce výšky, centy
│  ├─ player.js    – přehrávač, vybrnkávání, hra v rytmu, hmatník, rekordy
│  ├─ editor.js    – editor not, akordů, tabulatury, textu a živý náhled
│  ├─ aiService.js – OpenRouter, structured outputs, obrázek i text
│  ├─ ai.js        – UI AI přepisu a vytvoření písně
│  ├─ ai-config.js – lokální klíč pro statický režim (negitováno)
│  ├─ ai-config.example.js – vzor konfigurace klíče
│  └─ app.js       – router, knihovna, nápověda, iframe bridge
├─ integration/
│  ├─ melodrio-pisne-integration.js
│  └─ README.md
└─ README.md
```

## Připojení k Melodriu

Integrace je hotová a otestovaná proti dočasné kopii Melodria. Do projektu Melodrio se přidávají jen dva soubory a jeden `<script>` do `index.html`; zdrojový kód Melodria se nepřepisuje. Podrobný postup, konfigurace a API jsou v [integration/README.md](integration/README.md).

Základní varianta:

1. Zkopíruj složku `melodrio písně` do Melodria jako `pisne/`.
2. Zkopíruj `integration/melodrio-pisne-integration.js` do `Melodrio/js/`.
3. Před `</body>` v `Melodrio/index.html` přidej:

```html
<script src="js/melodrio-pisne-integration.js"></script>
```

4. Otevři Melodrio přes localhost nebo HTTPS. V levém menu se objeví **Písně** a modul se načte jako běžná sekce.

## Podporované prohlížeče

Aplikace cílí na aktuální Chrome, Edge, Firefox a Safari. Potřebuje Web Audio API a doporučeně mikrofonní vstup. Editor, přehrávání i klikání na hmatník fungují i bez mikrofonu. AI přepis navíc vyžaduje připojení k internetu a platný OpenRouter klíč. Serverový režim vyžaduje Node.js 20 a novější; statický režim funguje i bez Node.js.

## Vývoj

- Žádné npm závislosti, žádný build.
- Po úpravách JavaScriptu stačí obnovit stránku.
- Rychlá kontrola syntaxe:

```powershell
Get-ChildItem js,integration -Filter *.js -Recurse | ForEach-Object { node --check $_.FullName }
```
