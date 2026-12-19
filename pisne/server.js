/**
 * Melodrio Písně — malý lokální server bez závislostí.
 *
 * Účel:
 *  - servíruje statickou aplikaci,
 *  - drží OpenRouter API klíč mimo prohlížeč,
 *  - proxuje požadavky na https://openrouter.ai/api/v1/chat/completions.
 *
 * Spuštění v PowerShellu:
 *   $env:OPENROUTER_API_KEY = "sk-or-v1-..."
 *   node server.js
 *
 * Nebo bez nastavování proměnných: klíč může být v souboru .env vedle
 * server.js ve tvaru OPENROUTER_API_KEY=sk-or-v1-... (soubor je v .gitignore).
 * Klíč z proměnné prostředí má přednost před .env.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

/**
 * Načte lokální .env, aby se server dal spustit i dvojklikem na start.cmd.
 * Podporuje komentáře (#), prázdné řádky, volitelné uvozovky a hodnoty s "=".
 * Existující proměnná prostředí má vždy přednost.
 */
function loadEnvFile() {
  let text = '';
  try {
    text = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  } catch (error) {
    return;
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eq + 1).trim();
    if (value.length >= 2) {
      const first = value[0];
      const last = value[value.length - 1];
      if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
        value = value.slice(1, -1);
      }
    }
    if (!process.env[key]) process.env[key] = value;
  }
}
loadEnvFile();

const ROOT = __dirname;
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Bezplatné multimodální modely, které umí číst obrázky i text.
 * Pořadí je záměrně pevné: při 429, 503 nebo 404 (model nepodporuje
 * obrázky) se okamžitě zkouší další model v seznamu.
 */
const MODELS = [
  'openrouter/free',
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'qwen/qwen2.5-vl-72b-instruct:free',
  'meta-llama/llama-3.2-11b-vision-instruct:free'
];
const MODEL = MODELS[0];
const API_KEY = String(process.env.OPENROUTER_API_KEY || '').trim();
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 8765;
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = Number(process.env.OPENROUTER_TIMEOUT_MS) || 45000;
const TOTAL_TIMEOUT_MS = Number(process.env.OPENROUTER_TOTAL_TIMEOUT_MS) || 110000;
const FALLBACK_STATUSES = new Set([429, 503, 404, 500, 502, 504]);
const JSON_ONLY_INSTRUCTION = 'DŮLEŽITÉ: Odpověz POUZE jedním čistým validním JSON objektem. Nepoužívej markdown, code fence ani ```json. Před JSON ani po něm nesmí být žádný text, komentář ani vysvětlení.';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

function sendJson(response, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  response.end(body);
}

function sendPlain(response, status, message) {
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(message);
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', chunk => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        const error = new Error('Požadavek je příliš velký.');
        error.statusCode = 413;
        reject(error);
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (!tooLarge) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    request.on('error', reject);
  });
}

function stripCodeFence(text) {
  return String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
}

/**
 * Z textu vytáhne první validní JSON objekt. Poradí si s markdown
 * code fence (```json … ```) i s krátkým textem okolo JSONu.
 */
function extractJsonObject(text) {
  const cleaned = stripCodeFence(text);
  if (!cleaned) return null;
  const candidates = [cleaned];
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) candidates.push(cleaned.slice(start, end + 1));
  for (const candidate of candidates) {
    try {
      const value = JSON.parse(candidate);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch (error) {
      /* zkusíme další variantu */
    }
  }
  return null;
}

/** Přidá do systémové zprávy instrukci, že odpověď musí být jen čistý JSON. */
function ensureJsonInstruction(messages) {
  const list = Array.isArray(messages) ? messages.map(message => ({ ...message })) : [];
  const index = list.findIndex(message => message && message.role === 'system');
  if (index >= 0) {
    const message = list[index];
    const content = message.content;
    const text = typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map(part => (part && part.text) || '').join('\n')
        : String(content || '');
    message.content = `${text}\n\n${JSON_ONLY_INSTRUCTION}`.trim();
  } else {
    list.unshift({ role: 'system', content: JSON_ONLY_INSTRUCTION });
  }
  return list;
}

/** Sestaví tělo požadavku pro konkrétní model bez přísného response_format. */
function buildUpstreamPayload(payload, model) {
  const body = {
    ...payload,
    model,
    stream: false,
    messages: ensureJsonInstruction(payload.messages)
  };
  // Některé free modely json_schema nepodporují a vracely by chybu.
  delete body.response_format;
  return body;
}

/** Z odpovědi OpenRouteru vytáhne obsah zprávy a bezpečně ho rozparsuje. */
function parseCompletionBody(rawText) {
  let completion;
  try {
    completion = JSON.parse(rawText);
  } catch (error) {
    return null;
  }
  const choice = completion && completion.choices && completion.choices[0];
  const message = choice && choice.message;
  if (!message) return null;
  const rawContent = message.content;
  const contentText = Array.isArray(rawContent)
    ? rawContent.map(part => (part && part.text) || '').join('')
    : String(rawContent || '');
  const json = extractJsonObject(contentText);
  if (!json) return null;
  // Klient dostane už jen čistý JSON bez code fence.
  message.content = JSON.stringify(json);
  return completion;
}

function sendUpstreamBody(response, status, body, contentType = 'application/json; charset=utf-8') {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': contentType || 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(text);
}

function isDailyLimitBody(body) {
  return /free[- ]?models?|daily|per[- ]?day|denní|requests? per day/i.test(String(body || ''));
}

async function proxyOpenRouter(request, response) {
  if (!API_KEY) {
    sendJson(response, 503, {
      error: {
        code: 'server_key_missing',
        message: 'Server nemá nastavený OPENROUTER_API_KEY. Nastav proměnnou prostředí a restartuj server.js.'
      }
    });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(await readRequestBody(request));
  } catch (error) {
    sendJson(response, error.statusCode || 400, {
      error: {
        code: 'invalid_request',
        message: error.statusCode === 413
          ? 'Obrázek nebo požadavek je příliš velký (limit 20 MB).'
          : 'Tělo požadavku musí být platný JSON.'
      }
    });
    return;
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    sendJson(response, 400, {
      error: { code: 'invalid_request', message: 'Tělo požadavku musí být objekt.' }
    });
    return;
  }

  const referer = `http://${request.headers.host || `${HOST}:${PORT}`}`;
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  let overloadFailure = null;
  let lastFailure = null;

  for (let index = 0; index < MODELS.length; index++) {
    const model = MODELS[index];
    const remaining = deadline - Date.now();
    if (remaining < 3000) {
      console.warn('OpenRouter: časový rozpočet vyčerpán, další modely už nezkouším.');
      break;
    }

    console.log(`OpenRouter: zkouším model ${model} (${index + 1}/${MODELS.length})`);
    const controller = new AbortController();
    const attemptTimeout = Math.min(UPSTREAM_TIMEOUT_MS, remaining);
    const timeout = setTimeout(() => controller.abort(), attemptTimeout);

    try {
      const body = buildUpstreamPayload(payload, model);
      const upstream = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': referer,
          'X-Title': 'Melodrio Pisne'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const rawText = await upstream.text();
      clearTimeout(timeout);

      if (!upstream.ok) {
        const snippet = String(rawText || '').replace(/\s+/g, ' ').slice(0, 300);
        console.warn(`OpenRouter model ${model} → ${upstream.status}${snippet ? `: ${snippet}` : ''}`);
        const failure = {
          status: upstream.status,
          body: rawText,
          contentType: upstream.headers.get('content-type') || 'application/json; charset=utf-8'
        };
        lastFailure = failure;
        if (upstream.status === 429 || upstream.status === 503) {
          if (!overloadFailure) overloadFailure = failure;
        }
        if (FALLBACK_STATUSES.has(upstream.status)) continue;

        // Chyba, u které nemá smysl zkoušet jiný model (401, 402, 403, 400…).
        sendUpstreamBody(response, failure.status, failure.body, failure.contentType);
        return;
      }

      const completion = parseCompletionBody(rawText);
      if (!completion) {
        console.warn(`OpenRouter model ${model} nevrátil validní JSON objekt, zkouším další model.`);
        lastFailure = {
          status: 502,
          body: JSON.stringify({
            error: {
              code: 'invalid_json',
              message: `Model ${model} nevrátil validní JSON. Zkus to znovu.`
            }
          }),
          contentType: 'application/json; charset=utf-8'
        };
        continue;
      }

      console.log(`OpenRouter model ${model} odpověděl validním JSON.`);
      if (!completion.model) completion.model = model;
      sendJson(response, 200, completion);
      return;
    } catch (error) {
      clearTimeout(timeout);
      if (error && error.name === 'AbortError') {
        console.warn(`OpenRouter model ${model} → timeout, zkouším další model.`);
        lastFailure = {
          status: 504,
          body: JSON.stringify({
            error: {
              code: 'upstream_timeout',
              message: `Model ${model} neodpověděl včas. Zkus to znovu s menším vstupem.`
            }
          }),
          contentType: 'application/json; charset=utf-8'
        };
        continue;
      }
      console.error(`OpenRouter model ${model} → chyba spojení: ${error && error.message ? error.message : error}`);
      lastFailure = {
        status: 502,
        body: JSON.stringify({
          error: {
            code: 'upstream_unreachable',
            message: 'Nepodařilo se spojit s OpenRouterem. Zkontroluj internet a zkus to znovu.'
          }
        }),
        contentType: 'application/json; charset=utf-8'
      };
      continue;
    }
  }

  // Všechny modely selhaly. Přednost dostane 429/503 (přetížení), aby klient
  // mohl zobrazit smysluplnou zprávu; u denního limitu vrátíme přesně tu chybu.
  const failure = overloadFailure && isDailyLimitBody(overloadFailure.body)
    ? overloadFailure
    : overloadFailure || lastFailure;

  if (failure && failure.body) {
    console.warn(`OpenRouter: všechny modely selhaly, vracím chybu ${failure.status}.`);
    sendUpstreamBody(response, failure.status, failure.body, failure.contentType);
    return;
  }

  sendJson(response, 502, {
    error: {
      code: 'all_models_failed',
      message: 'Žádný z bezplatných multimodálních modelů neodpověděl. Zkus to znovu později.'
    }
  });
}

function serveStatic(request, response, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (error) {
    sendPlain(response, 400, 'Neplatná cesta.');
    return;
  }
  if (decoded.includes('\0')) {
    sendPlain(response, 400, 'Neplatná cesta.');
    return;
  }
  // Skryté soubory (.env, .git…) se nikdy nesmí vydat přes HTTP.
  if (decoded.split('/').some(segment => segment.startsWith('.'))) {
    sendPlain(response, 404, 'Soubor nebyl nalezen.');
    return;
  }
  if (decoded.endsWith('/')) decoded += 'index.html';
  if (decoded === '/') decoded = '/index.html';

  const filePath = path.resolve(ROOT, `.${decoded}`);
  const rootPrefix = ROOT.toLowerCase() + path.sep;
  if (!filePath.toLowerCase().startsWith(rootPrefix)) {
    sendPlain(response, 403, 'Přístup mimo složku aplikace není povolený.');
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      sendPlain(response, 404, 'Soubor nebyl nalezen.');
      return;
    }
    const headers = {
      'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    if (request.method === 'HEAD') {
      response.writeHead(200, headers);
      response.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!response.headersSent) sendPlain(response, 500, 'Soubor se nepodařilo přečíst.');
      else response.destroy();
    });
    response.writeHead(200, headers);
    stream.pipe(response);
  });
}

const server = http.createServer((request, response) => {
  let url;
  try {
    url = new URL(request.url, `http://${request.headers.host || `${HOST}:${PORT}`}`);
  } catch (error) {
    sendPlain(response, 400, 'Neplatná adresa.');
    return;
  }

  if (url.pathname === '/api/openrouter/status') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'Použij GET.' } });
      return;
    }
    const payload = {
      provider: 'openrouter',
      model: MODEL,
      models: MODELS,
      configured: Boolean(API_KEY),
      message: API_KEY
        ? 'Server má klíč z OPENROUTER_API_KEY.'
        : 'Server nemá nastavený OPENROUTER_API_KEY.'
    };
    if (request.method === 'HEAD') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end();
      return;
    }
    sendJson(response, 200, payload);
    return;
  }

  if (url.pathname === '/api/openrouter/chat/completions') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'Použij POST.' } });
      return;
    }
    proxyOpenRouter(request, response);
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: { code: 'not_found', message: 'API cesta neexistuje.' } });
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendPlain(response, 405, 'Povolené jsou jen GET a HEAD.');
    return;
  }
  serveStatic(request, response, url.pathname);
});

server.on('error', error => {
  if (error && error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} už je obsazený. Nastav jiný port: $env:PORT = "8766"; node server.js`);
  } else {
    console.error('Server se nepodařilo spustit:', error);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`Melodrio Písně běží na http://${HOST}:${PORT}`);
  console.log(API_KEY
    ? 'OPENROUTER_API_KEY je nastavený. Hodnota klíče se nikdy neloguje.'
    : 'Upozornění: OPENROUTER_API_KEY není nastavený. AI přepis nepůjde odeslat přes server.');
});
