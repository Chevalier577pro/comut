/* ============================================================
   Comut — server/index.js
   Serveur HTTP : API /api/*, CORS, fichiers du client (statique)
   Démarrage : node server/index.js   (variables d'env. voir .env.example)
   ============================================================ */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const U = require('./util');
const { Store } = require('./store');
const { createApi } = require('./api');
const { TelegramStorage } = require('./telegram');

const ROOT = path.resolve(__dirname, '..');
const MIME_STATIC = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8'
};
const BLOCKED = new Set(['server', 'node_modules', '.git', '.github', '.opencode', 'tests', 'scripts', 'package.json', 'package-lock.json', 'dockerfile', 'docker-compose.yml', 'compose.yml', '.env.example', '.gitignore', '.dockerignore']);

function parseOrigins(v) {
  if (!v) return ['*'];
  return String(v).split(',').map((s) => s.trim()).filter(Boolean);
}

function loadConfig(env) {
  env = env || process.env;
  const num = (k, def) => { const n = Number(env[k]); return Number.isFinite(n) && n > 0 ? n : def; };
  // Stockage des médias : 'disk' (défaut, DATA_DIR/media) ou 'telegram' (canal privé via Bot API).
  const storage = String(env.STORAGE || 'disk').trim().toLowerCase();
  // Avec Telegram, le fichier est mis en mémoire le temps de l'envoi : 200 Mo par défaut au lieu de 2 Go.
  const defaultMaxMb = storage === 'telegram' ? 200 : 2048;
  return {
    port: num('PORT', 8787),
    host: env.HOST || '0.0.0.0',
    dataDir: env.DATA_DIR || path.join(__dirname, 'data'),
    maxUploadBytes: Math.floor(num('MAX_UPLOAD_MB', defaultMaxMb) * 1048576),
    maxAvatarBytes: Math.floor(num('MAX_AVATAR_MB', 1.5) * 1048576),
    sessionDays: num('SESSION_DAYS', 30),
    maxGroups: num('MAX_GROUPS', 100000),
    trustProxy: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true',
    allowOrigins: parseOrigins(env.ALLOW_ORIGINS),
    log: env.LOG !== '0',
    serveClient: env.SERVE_CLIENT !== '0',
    publicUrl: env.PUBLIC_URL || '',
    storage,
    telegramToken: env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: env.TELEGRAM_CHAT_ID || '',
    telegramApiRoot: env.TELEGRAM_API_ROOT || '',
    telegramPartMb: num('TELEGRAM_PART_MB', 15)
  };
}

/** Charge un fichier .env (clé=valeur) sans écraser les variables déjà définies. */
function loadDotEnv(file) {
  let txt = '';
  try { txt = fs.readFileSync(file, 'utf8'); } catch (e) { return false; }
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
  return true;
}

/** Retourne l'adaptateur de stockage distant (Telegram) ou null pour le stockage disque local. */
function buildStorage(config, overrides) {
  if (overrides && overrides.storage) return overrides.storage;
  const mode = String(config.storage || 'disk').toLowerCase();
  if (mode === 'disk' || mode === 'local') return null;
  if (mode === 'telegram') {
    return new TelegramStorage({
      token: config.telegramToken,
      chatId: config.telegramChatId,
      apiRoot: config.telegramApiRoot || undefined,
      partBytes: Math.floor(Number(config.telegramPartMb) * 1048576)
    });
  }
  throw new Error('STORAGE inconnu : « ' + mode +' » (valeurs possibles : disk, telegram).');
}

function createComutServer(overrides) {
  const config = Object.assign(loadConfig(process.env), overrides || {});
  const store = new Store(config.dataDir, { secret: config.secret });
  const limiter = new U.RateLimiter();
  const storage = buildStorage(config, overrides);
  const api = createApi({ store, config, limiter, storage });

  function corsHeaders(req, res) {
    const origin = req.headers.origin;
    if (!origin) return false;
    const allowed = config.allowOrigins.includes('*') || config.allowOrigins.includes(origin);
    if (!allowed) return false;
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Lang, X-Demo-File');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Disposition, ETag');
    res.setHeader('Access-Control-Max-Age', '600');
    return true;
  }

  async function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { U.sendText(res, 405, 'Method Not Allowed'); return; }
    let rel;
    try { rel = decodeURIComponent(pathname); } catch (e) { U.sendText(res, 400, 'Bad Request'); return; }
    if (rel === '/' || rel === '') rel = '/index.html';
    const parts = rel.split('/').filter(Boolean);
    if (parts.some((p) => p.startsWith('.') || BLOCKED.has(p.toLowerCase()))) { U.sendText(res, 404, 'Not Found'); return; }
    let file = path.resolve(ROOT, parts.join(path.sep));
    if (!file.startsWith(ROOT + path.sep)) { U.sendText(res, 404, 'Not Found'); return; }
    let st = null;
    try { st = await fsp.stat(file); } catch (e) { st = null; }
    if (!st || st.isDirectory()) {
      // Repli SPA pour les chemins sans extension (ex. /media) — le client utilise surtout des ancres #.
      if (!path.extname(file)) {
        file = path.join(ROOT, 'index.html');
        try { st = await fsp.stat(file); } catch (e) { st = null; }
      }
      if (!st || st.isDirectory()) { U.sendText(res, 404, 'Not Found'); return; }
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME_STATIC[ext] || 'application/octet-stream';
    const isHtml = ext === '.html';
    const headers = U.baseHeaders({
      'Content-Type': type,
      'Content-Length': st.size,
      'Cache-Control': isHtml ? 'no-cache' : (ext === '.css' || ext === '.js' ? 'public, max-age=600' : 'public, max-age=86400'),
      'X-Frame-Options': 'SAMEORIGIN'
    });
    if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return; }
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    let status = 0;
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    try {
      const isApi = pathname === '/api' || pathname.startsWith('/api/');
      if (isApi) {
        const originOk = corsHeaders(req, res);
        if (req.method === 'OPTIONS') {
          res.writeHead(204, U.baseHeaders({ 'Content-Length': '0' })); res.end(); status = 204; return;
        }
        const ip = U.clientIp(req, config.trustProxy);
        const lang = U.langOf(req);
        const ctx = { req, res, url, store, config, limiter, lang, ip };
        if (pathname === '/api/health' && req.method === 'GET') {
          U.sendJson(res, 200, {
            ok: true, service: 'comut', time: Date.now(),
            storage: storage ? storage.kind : 'disk',
            groups: Object.keys(store.db.groups).length, users: Object.keys(store.db.users).length
          });
          status = 200; return;
        }
        try {
          await api.handle(ctx);
          status = res.statusCode;
        } catch (err) {
          const out = U.errorBody(err, lang);
          status = out.status;
          if (out.status >= 500) console.error('[api]', req.method, pathname, err && err.stack ? err.stack : err);
          if (!res.headersSent) U.sendJson(res, out.status, out.body);
          else { try { res.destroy(); } catch (e) { /* ignore */ } }
        }
        return;
      }
      if (config.serveClient) {
        await serveStatic(req, res, pathname);
        status = res.statusCode;
        return;
      }
      U.sendText(res, 404, 'Not Found'); status = 404;
    } catch (err) {
      console.error('[http]', req.method, req.url, err && err.stack ? err.stack : err);
      if (!res.headersSent) U.sendJson(res, 500, { error: 'INTERNAL', message: U.messageFor('INTERNAL', 'fr') });
    } finally {
      if (config.log && pathname.startsWith('/api/')) {
        // Journal minimal (jamais de jeton ni de mot de passe).
        console.log(new Date().toISOString(), req.method, pathname.replace(/\/api\/(media|avatars)\/[^/]+.*/, (m) => m.split('?')[0]), status || res.statusCode, (Date.now() - started) + 'ms');
      }
    }
  });
  server.requestTimeout = 0; // téléversements longs (jusqu'à 2 Go)
  server.headersTimeout = 40000;
  server.keepAliveTimeout = 65000;

  return {
    server, store, config, storage,
    listen(port, host) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port == null ? config.port : port, host || config.host, () => resolve(server.address()));
      });
    },
    async close() {
      try { store.flush(); } catch (e) { /* ignore */ }
      await new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

if (require.main === module) {
  loadDotEnv(path.join(__dirname, '.env'));
  let inst;
  try { inst = createComutServer(); }
  catch (e) { console.error('Configuration invalide :', e.message); process.exit(1); }
  inst.listen().then((addr) => {
    console.log('Comut server listening on http://' + (addr.address === '0.0.0.0' ? 'localhost' : addr.address) + ':' + addr.port);
    console.log('Data dir:', inst.config.dataDir, '| storage:', inst.storage ? ('telegram (canal ' + inst.config.telegramChatId + ', parties de ' + inst.config.telegramPartMb + ' Mo)') : 'disque local', '| max upload:', Math.round(inst.config.maxUploadBytes / 1048576) + ' MB | CORS:', inst.config.allowOrigins.join(', '));
  }).catch((e) => { console.error('Startup error:', e); process.exit(1); });
  const stop = () => { inst.close().then(() => process.exit(0)).catch(() => process.exit(0)); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

module.exports = { createComutServer, loadConfig, loadDotEnv };
