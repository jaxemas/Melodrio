/**
 * Melodrio Písně — AI přepis hudebních podkladů přes OpenRouter.
 *
 * Preferovaný režim je lokální server `server.js`, který čte klíč
 * z proměnné prostředí OPENROUTER_API_KEY a volá OpenRouter za prohlížeč.
 * Při otevření jako čistě statické stránky lze použít klíč z negitovaného
 * `js/ai-config.js` nebo z localStorage (volitelný fallback).
 */
(function () {
  'use strict';

  const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
  const PROXY_ENDPOINT = '/api/openrouter/chat/completions';
  const STATUS_ENDPOINT = '/api/openrouter/status';
  const MODEL = 'google/gemma-4-31b-it:free';
  const STORAGE_KEY = 'melodrio-pisne:openrouter-api-key';
  const LEGACY_STORAGE_KEY = 'melodrio-pisne:groq-api-key';
  const MAX_INPUT_CHARS = 24000;
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const TIMEOUT_MS = 120000;
  const SERVER_PROBE_TIMEOUT_MS = 3500;
  const MAX_ATTEMPTS = 3;
  const RETRY_DELAYS_MS = [1500, 4000];
  const RETRY_MAX_DELAY_MS = 15000;
  const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);

  const RESPONSE_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    properties: {
      nazev_pisne: {
        type: 'string',
        description: 'Název skladby, pokud je v podkladu uvedený, jinak prázdný řetězec.'
      },
      tonina: {
        type: 'string',
        description: 'Uvedená nebo odhadnutá tónina, například Am nebo C dur. Jinak prázdný řetězec.'
      },
      akordy: {
        type: 'array',
        description: 'Unikátní akordy v pořadí prvního výskytu.',
        items: { type: 'string' }
      },
      tabulatura: {
        type: 'string',
        description: 'Kytarová nebo basová tabulatura se zachovaným zarovnáním a zalomením řádků.'
      },
      noty: {
        type: 'string',
        description: 'Textový přepis melodií nebo not, případně ABC notace.'
      },
      text_pisne: {
        type: 'string',
        description: 'Text písně včetně akordů nad slovy nebo v hranatých závorkách přímo v textu.'
      }
    },
    required: ['nazev_pisne', 'tonina', 'akordy', 'tabulatura', 'noty', 'text_pisne']
  };

  const SYSTEM_PROMPT = [
    'Jsi přesný hudební přepisovač a odborník na akordy, kytarovou tabulaturu a notaci.',
    'Dostaneš obrázek hudebního podkladu, text, nebo obojí současně. Přesně z něj extrahuj hudební data a roztřiď je do požadovaných polí.',
    '',
    'Pravidla:',
    '- Nic si nevymýšlej. Co v podkladu není, nech jako prázdný řetězec nebo prázdné pole.',
    '- Zachovej původní jazyk, diakritiku, názvy akordů, čísla pražců, pomlčky i značky sekcí.',
    '- "nazev_pisne" vyplň pouze tehdy, je-li název v podkladu skutečně uvedený.',
    '- "tonina" urči z předznamenání, akordů nebo průběhu skladby. pokud to nejde spolehlivě, nech prázdný řetězec.',
    '- "akordy" vrať jako unikátní seznam v pořadí prvního výskytu. Akordy neopakuj a nepřidávej takové, které v podkladu nejsou.',
    '- "tabulatura" přepiš jako prostý text pro monospace písmo. Zachovej všech šest řad strun, šířku řádků, mezery, pomlčky a zarovnání čísel pražců. Nepoužívej tabulátory ani markdown.',
    '- "noty" přepiš jako čitelný textový zápis tónů nebo ABC notaci. Zachovej rytmus, pomlky a pořadí tónů. Pokud podklad noty neobsahuje, nech prázdný řetězec.',
    '- "text_pisne" vrať celý text včetně akordů. Akordy umisťuj nad slabiky, ke kterým patří, nebo je zapiš přímo do textu v hranatých závorkách, například [Am]. Zachovej zalomení řádků a pořadí slok.',
    '- Odstraň markdown code fences (```), komentáře a vysvětlující poznámky. Nevracej nic než data odpovídající schématu.',
    '- Odpověz POUZE jedním čistým validním JSON objektem s klíči nazev_pisne, tonina, akordy, tabulatura, noty a text_pisne. Nepoužívej markdown, code fence ani ```json. Před JSON ani po něm nesmí být žádný text.',
    '- Pokud vstup neobsahuje rozpoznatelný hudební obsah, vrať všechna pole prázdná.'
  ].join('\n');

  let _activeController = null;
  let _timedOut = false;
  let _serverState = {
    checked: false,
    available: false,
    configured: false,
    model: MODEL,
    message: ''
  };
  let _serverPromise = null;

  function readConfigKey() {
    const config = window.PISNE_AI_CONFIG;
    if (!config || typeof config !== 'object') return '';
    const raw = config.OPENROUTER_API_KEY ?? config.openrouterApiKey ?? config.apiKey;
    return typeof raw === 'string' ? raw.trim() : '';
  }

  function getStoredKey() {
    try {
      return String(window.localStorage.getItem(STORAGE_KEY) || '').trim();
    } catch (error) {
      return '';
    }
  }

  /**
   * Stará verze ukládala klíč pod jiným názvem. Pokud tam zůstal klíč
   * z OpenRouteru, přesuneme ho do nového úložiště, aby se nemusel zadávat znovu.
   */
  function getLegacyStoredKey() {
    try {
      return String(window.localStorage.getItem(LEGACY_STORAGE_KEY) || '').trim();
    } catch (error) {
      return '';
    }
  }

  function isGroqKey(value) {
    return /^gsk_/i.test(String(value || '').trim());
  }

  function looksLikeOpenRouterKey(value) {
    return /^sk-or-/i.test(String(value || '').trim());
  }

  function migrateLegacyKey() {
    try {
      if (getStoredKey()) return;
      const legacy = getLegacyStoredKey();
      if (!legacy || isGroqKey(legacy)) return;
      window.localStorage.setItem(STORAGE_KEY, legacy);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      /* localStorage nemusí být dostupné */
    }
  }

  function getLegacyGroqKey() {
    const legacy = getLegacyStoredKey();
    return isGroqKey(legacy) ? legacy : '';
  }

  function clearLegacyGroqKey() {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      /* ignore */
    }
  }

  function getLocalApiKey() {
    return readConfigKey() || getStoredKey();
  }

  function getKeySource() {
    if (_serverState.available && _serverState.configured) return 'server';
    if (readConfigKey()) return 'config';
    if (getStoredKey()) return 'local';
    return 'none';
  }

  function setLocalApiKey(key) {
    const value = String(key || '').trim();
    if (!value) throw new Error('API klíč nesmí být prázdný.');
    if (isGroqKey(value)) {
      throw new Error('Tohle je Groq klíč (gsk_…). OpenRouter vyžaduje vlastní klíč začínající sk-or-v1-. Vytvoř ho na openrouter.ai/keys.');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      throw new Error('Prohlížeč nepovolil uložit API klíč do localStorage.');
    }
    return value;
  }

  function clearLocalApiKey() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      /* localStorage nemusí být dostupné */
    }
  }

  function getServerState() {
    return { ..._serverState };
  }

  /**
   * Zjistí, jestli aplikaci obsluhuje lokální server s proxy a klíčem z env.
   * Výsledek se cachuje, dokud stránku neobnovíš.
   */
  async function detectServer(force = false) {
    if (!force && _serverState.checked) return getServerState();
    if (!force && _serverPromise) return _serverPromise;

    _serverPromise = (async () => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), SERVER_PROBE_TIMEOUT_MS);
      try {
        const response = await fetch(STATUS_ENDPOINT, {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        _serverState = {
          checked: true,
          available: true,
          configured: Boolean(data && data.configured),
          model: data && data.model ? String(data.model) : MODEL,
          message: data && data.message ? String(data.message) : ''
        };
      } catch (error) {
        _serverState = {
          checked: true,
          available: false,
          configured: false,
          model: MODEL,
          message: ''
        };
      } finally {
        window.clearTimeout(timeout);
        _serverPromise = null;
      }
      return getServerState();
    })();

    return _serverPromise;
  }

  function abortActiveRequest() {
    if (!_activeController) return;
    _activeController.abort();
    _activeController = null;
  }

  function cleanJsonText(value) {
    let text = String(value || '').trim();
    text = text.replace(/^```(?:json)?\s*/i, '');
    text = text.replace(/\s*```\s*$/i, '');
    text = text.trim();
    if (text.startsWith('{') && text.endsWith('}')) return text;
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) return text.slice(start, end + 1);
    return text;
  }

  function normalizeSheetText(value) {
    let text = String(value ?? '').replace(/\r\n?/g, '\n');
    text = text.replace(/^```[^\n]*\n?/i, '').replace(/\n?```\s*$/i, '');
    return text.replace(/^\n+/, '').replace(/\s+$/, '');
  }

  function parseChords(value) {
    const items = Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]+/);
    const seen = new Set();
    const chords = [];
    for (const item of items) {
      String(item ?? '').split(/[,;\n]+/).forEach(part => {
        const chord = part.replace(/\s+/g, ' ').trim().slice(0, 32);
        if (!chord || seen.has(chord) || chords.length >= 100) return;
        seen.add(chord);
        chords.push(chord);
      });
    }
    return chords;
  }

  function normalizeResult(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('AI vrátila neplatný formát dat. Zkus to znovu.');
    }
    const result = {
      nazev_pisne: String(raw.nazev_pisne ?? '').trim().slice(0, 120),
      tonina: String(raw.tonina ?? '').trim().slice(0, 40),
      akordy: parseChords(raw.akordy),
      tabulatura: normalizeSheetText(raw.tabulatura),
      noty: normalizeSheetText(raw.noty),
      text_pisne: normalizeSheetText(raw.text_pisne)
    };
    const hasMusic = Boolean(
      result.tonina
      || result.akordy.length
      || result.tabulatura
      || result.noty
      || result.text_pisne
    );
    if (!hasMusic) {
      throw new Error('AI v podkladu nenašla hudební obsah. Zkus ostřejší obrázek nebo vlož text s akordy či tabulaturou.');
    }
    return result;
  }

  function plainErrorDetail(rawText) {
    const text = String(rawText || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return text.slice(0, 300);
  }

  function apiErrorDetail(payload, rawText) {
    if (!payload) return plainErrorDetail(rawText);
    const raw = payload.error && typeof payload.error === 'object'
      ? payload.error.message || payload.error.code
      : payload.error || payload.message || '';
    const detail = String(raw || '').trim();
    return detail ? detail.slice(0, 400) : plainErrorDetail(rawText);
  }

  function isDailyLimitDetail(detail) {
    return /free[- ]?models?|daily|per[- ]?day|denní|requests? per day/i.test(String(detail || ''));
  }

  function mapHttpError(status, payload, rawText) {
    const detail = apiErrorDetail(payload, rawText);
    if (status === 401) {
      return new Error('OpenRouter odmítl API klíč (401). Zkontroluj, že používáš OpenRouter klíč začínající sk-or-v1- (ne Groq gsk_…), případně klíč vložený v tomto prohlížeči.');
    }
    if (status === 402) {
      return new Error('OpenRouter odmítl požadavek kvůli kreditu (402). Free model by měl být zdarma; zkontroluj nastavení účtu.');
    }
    if (status === 403) {
      return new Error(`OpenRouter přístup zamítl (403)${detail ? `: ${detail}` : '.'}`);
    }
    if (status === 404) {
      return new Error(`Model ${MODEL} není na OpenRouteru dostupný (404). Zkontroluj jeho název nebo zkus později.`);
    }
    if (status === 408) {
      return new Error('OpenRouter nebo poskytovatel modelu vypršel časový limit. Zkus to znovu.');
    }
    if (status === 429) {
      if (isDailyLimitDetail(detail)) {
        return new Error('Denní limit free modelu OpenRouter byl vyčerpán (429). Zkus to znovu později nebo použij jiný model či účet.');
      }
      const cleanDetail = String(detail || '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
      return new Error(`OpenRouter dočasně omezil počet požadavků (429)${cleanDetail ? ` – ${cleanDetail}` : ''}. Zkus to za chvíli.`);
    }
    if (status === 502 || status === 503) {
      return new Error(`Služba OpenRouter je dočasně nedostupná (${status})${detail ? `: ${detail}` : '.'}`);
    }
    if (status === 504) {
      return new Error('Server neobdržel odpověď od OpenRouteru včas (504). Zkus to znovu s menším vstupem.');
    }
    return new Error(`OpenRouter vrátil chybu ${status}${detail ? `: ${detail}` : '.'}`);
  }

  function readResponsePayload(response) {
    return response.text().then(text => {
      let json = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch (error) {
          json = null;
        }
      }
      return { json, text };
    }).catch(() => ({ json: null, text: '' }));
  }

  function retryDelayMs(response, attemptIndex) {
    const header = response.headers ? response.headers.get('retry-after') : '';
    if (header) {
      const seconds = Number(header);
      if (Number.isFinite(seconds) && seconds >= 0) {
        return Math.min(RETRY_MAX_DELAY_MS, Math.max(1000, Math.round(seconds * 1000)));
      }
      const date = Date.parse(header);
      if (Number.isFinite(date)) {
        return Math.min(RETRY_MAX_DELAY_MS, Math.max(1000, date - Date.now()));
      }
    }
    const index = Math.min(Math.max(0, attemptIndex), RETRY_DELAYS_MS.length - 1);
    return RETRY_DELAYS_MS[index];
  }

  function waitForRetry(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        const error = new Error('Požadavek byl zrušen.');
        error.name = 'AbortError';
        reject(error);
        return;
      }
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const error = new Error('Požadavek byl zrušen.');
        error.name = 'AbortError';
        reject(error);
      };
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  function validateImageDataUrl(value) {
    const image = String(value || '').trim();
    if (!image) return '';
    const match = image.match(/^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=\s]+)$/i);
    if (!match) {
      throw new Error('Obrázek musí být ve formátu base64 data URL (PNG, JPG, WebP nebo GIF).');
    }
    const bytes = Math.ceil(match[2].replace(/\s+/g, '').length * 3 / 4);
    if (bytes > MAX_IMAGE_BYTES) {
      throw new Error(`Obrázek je po zpracování příliš velký (${Math.round(bytes / 1024 / 1024)} MB). Limit je ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB.`);
    }
    return image;
  }

  function buildUserPrompt(text, hasImage) {
    const parts = [
      'Přepiš následující hudební podklad. Dodrž přesně systémová pravidla a vrať pouze data podle schématu.'
    ];
    if (hasImage) {
      parts.push('V přiloženém obrázku jsou hudební podklady. Přečti z něj akordy, tabulaturu, noty i text.');
    }
    if (text) {
      parts.push('', '<text_podkladu>', text, '</text_podkladu>');
    }
    return parts.join('\n');
  }

  function missingKeyError() {
    if (getLegacyGroqKey()) {
      return new Error('V prohlížeči zůstal starý Groq klíč (gsk_…), který OpenRouter nepřijme. Vlož OpenRouter klíč začínající sk-or-v1- a ulož ho v panelu AI přepisu.');
    }
    if (_serverState.available && !_serverState.configured) {
      return new Error('Server běží, ale nemá nastavený OPENROUTER_API_KEY. Nastav proměnnou prostředí, restartuj server.js, nebo použij klíč uložený jen v tomto prohlížeči.');
    }
    return new Error('Chybí OpenRouter API klíč. Spusť aplikaci přes node server.js s proměnnou OPENROUTER_API_KEY, nebo vlož klíč v panelu AI přepisu.');
  }

  /**
   * Přepíše obrázek, text nebo obojí do strukturovaného hudebního výsledku.
   * @param {{text?: string, imageDataUrl?: string}} input
   * @returns {Promise<{nazev_pisne: string, tonina: string, akordy: string[], tabulatura: string, noty: string, text_pisne: string}>}
   */
  async function transcribe(input = {}) {
    const text = String(input.text ?? '').trim();
    const imageDataUrl = validateImageDataUrl(input.imageDataUrl);
    if (!text && !imageDataUrl) {
      throw new Error('Nahraj obrázek nebo vlož text s hudebním podkladem.');
    }
    if (text.length > MAX_INPUT_CHARS) {
      throw new Error(`Text je příliš dlouhý (${text.length} znaků). Limit je ${MAX_INPUT_CHARS}.`);
    }

    const server = await detectServer();
    const useProxy = Boolean(server.available && server.configured);
    // V proxy režimu dělá záložní modely server; klientské opakování by je jen násobilo.
    const maxAttempts = useProxy ? 1 : MAX_ATTEMPTS;
    const localKey = getLocalApiKey();
    if (!useProxy && isGroqKey(localKey)) {
      throw new Error('Uložený klíč je Groq klíč (gsk_…). OpenRouter vyžaduje klíč začínající sk-or-v1-. Vytvoř ho na openrouter.ai/keys a ulož v panelu AI přepisu.');
    }
    if (!useProxy && !localKey) throw missingKeyError();

    abortActiveRequest();
    const controller = new AbortController();
    _activeController = controller;
    _timedOut = false;
    const timeout = window.setTimeout(() => {
      _timedOut = true;
      controller.abort();
    }, TIMEOUT_MS);

    const target = useProxy ? PROXY_ENDPOINT : ENDPOINT;
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    };
    if (useProxy) {
      // Klíč zůstává na serveru; prohlížeč ho vůbec nezná.
    } else {
      headers.Authorization = `Bearer ${localKey}`;
      if (window.location && /^https?:$/.test(window.location.protocol)) {
        headers['HTTP-Referer'] = window.location.origin;
      }
      headers['X-Title'] = 'Melodrio Pisne';
    }

    const userContent = [
      { type: 'text', text: buildUserPrompt(text, Boolean(imageDataUrl)) }
    ];
    if (imageDataUrl) {
      userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });
    }

    const requestBody = {
      model: MODEL,
      temperature: 0.1,
      top_p: 0.9,
      max_tokens: 8192,
      stream: false,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userContent }
      ]
    };

    try {
      let attempt = 0;
      let payload = null;
      let response = null;
      let rawText = '';
      let lastError = null;

      while (true) {
        attempt += 1;
        response = await fetch(target, {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody),
          signal: controller.signal
        });

        const parsedResponse = await readResponsePayload(response);
        payload = parsedResponse.json;
        rawText = parsedResponse.text;

        if (response.ok) break;

        const detail = apiErrorDetail(payload, rawText);
        const dailyLimit = response.status === 429 && isDailyLimitDetail(detail);
        const retryable = RETRY_STATUSES.has(response.status);
        if (!retryable || dailyLimit || attempt >= maxAttempts) {
          lastError = mapHttpError(response.status, payload, rawText);
          break;
        }
        if (typeof input.onRetry === 'function') {
          try {
            input.onRetry({ attempt, status: response.status, maxAttempts });
          } catch (error) {
            /* callback nesmí přerušit přepis */
          }
        }
        await waitForRetry(retryDelayMs(response, attempt - 1), controller.signal);
      }

      if (lastError) throw lastError;

      if (!payload) {
        throw new Error(`OpenRouter nevrátil platný JSON${rawText ? `: ${plainErrorDetail(rawText)}` : '.'} Zkus to znovu.`);
      }

      const rawContent = payload.choices && payload.choices[0]
        && payload.choices[0].message
        ? payload.choices[0].message.content
        : '';
      const content = Array.isArray(rawContent)
        ? rawContent.map(part => (part && part.text) || '').join('')
        : rawContent;
      let parsed = null;
      if (content && typeof content === 'object') {
        parsed = content;
      } else {
        if (!String(content || '').trim()) {
          throw new Error('AI vrátila prázdnou odpověď. Zkus to znovu nebo zkrať vstup.');
        }
        try {
          parsed = JSON.parse(cleanJsonText(content));
        } catch (error) {
          throw new Error('AI nevrátila platný JSON. Zkus to znovu; pokud problém přetrvává, použij kratší a čitelnější podklad.');
        }
      }
      return normalizeResult(parsed);
    } catch (error) {
      if (error && error.name === 'AbortError') {
        if (_timedOut) {
          throw new Error('AI odpovídá příliš dlouho. Zkus to znovu, případně zmenši obrázek nebo zkrať text.');
        }
        throw new Error('Požadavek byl zrušen.');
      }
      if (error instanceof TypeError) {
        throw new Error('Nepodařilo se spojit s OpenRouterem. Zkontroluj internet, běh serveru a zkus to znovu.');
      }
      throw error;
    } finally {
      window.clearTimeout(timeout);
      if (_activeController === controller) _activeController = null;
    }
  }

  // Při načtení zkus přesunout OpenRouter klíč ze starší Groq verze aplikace.
  migrateLegacyKey();

  window.PisneAIService = {
    ENDPOINT,
    PROXY_ENDPOINT,
    STATUS_ENDPOINT,
    MODEL,
    STORAGE_KEY,
    LEGACY_STORAGE_KEY,
    MAX_INPUT_CHARS,
    MAX_IMAGE_BYTES,
    MAX_ATTEMPTS,
    SYSTEM_PROMPT,
    RESPONSE_SCHEMA,
    transcribe,
    detectServer,
    getServerState,
    getLocalApiKey,
    getKeySource,
    getLegacyGroqKey,
    clearLegacyGroqKey,
    isGroqKey,
    setLocalApiKey,
    clearLocalApiKey,
    cancel: abortActiveRequest,
    // Zpětně kompatibilní názvy pro starší volání.
    getApiKey: getLocalApiKey,
    setApiKey: setLocalApiKey,
    clearApiKey: clearLocalApiKey
  };
})();
