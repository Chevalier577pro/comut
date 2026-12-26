/* ============================================================
   Comut — server/telegram.js
   Stockage des médias dans un canal Telegram privé via l'API Bot.

   Fonctionnement :
   - chaque fichier est envoyé au canal avec sendDocument (multipart) ;
   - au-delà de TELEGRAM_PART_MB (15 Mo par défaut, 19 Mo max), le fichier est
     découpé en plusieurs messages numérotés (« partie 1/3 »…) afin de
     rester sous la limite de téléchargement de l'API Bot (20 Mo) ;
   - la lecture (getBuffer) retélécharge chaque partie via getFile puis
     /file/bot<token>/<file_path> et vérifie l'empreinte SHA-256 ;
   - un petit cache mémoire (LRU, 64 Mo par défaut) évite de
     retélécharger les mêmes parties à chaque requête (vidéos, Shorts) ;
   - remove() supprime les messages du canal (deleteMessage).

   Le jeton du bot n'apparaît jamais dans les erreurs ni dans les logs.
   ============================================================ */
'use strict';

const crypto = require('node:crypto');

const DEFAULT_API_ROOT = 'https://api.telegram.org';
const DEFAULT_PART_BYTES = 15 * 1024 * 1024;
const MAX_PART_BYTES = 19 * 1024 * 1024; // marge sous la limite getFile de l'API Bot (20 Mo)
const MAX_PARTS = 1000;
const DEFAULT_TIMEOUT_MS = 30000;
const UPLOAD_TIMEOUT_MS = 120000;
const FILE_PATH_TTL_MS = 45 * 60 * 1000;

function sha256hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function cleanCaption(s) {
  return String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000);
}

function safeDocName(name, fallback) {
  const base = String(name || '').normalize('NFKD').replace(/[^\x20-\x7E]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^[._]+/, '');
  const out = base.slice(-80);
  return out && out !== '.' && out !== '..' ? out : fallback;
}

class TelegramStorage {
  constructor(opts) {
    opts = opts || {};
    this.kind = 'telegram';
    this.token = String(opts.token || '').trim();
    this.chatId = String(opts.chatId || '').trim();
    if (!this.token) throw new Error('Stockage Telegram : TELEGRAM_BOT_TOKEN manquant.');
    if (!this.chatId) throw new Error('Stockage Telegram : TELEGRAM_CHAT_ID manquant.');
    this.apiRoot = String(opts.apiRoot || DEFAULT_API_ROOT).replace(/\/+$/, '');
    const pb = Number(opts.partBytes);
    this.partBytes = Number.isFinite(pb) && pb >= 1 ? Math.min(Math.floor(pb), MAX_PART_BYTES) : DEFAULT_PART_BYTES;
    this.fetch = opts.fetchImpl || ((url, init) => globalThis.fetch(url, init));
    const cm = Number(opts.cacheMaxBytes);
    this.cacheMaxBytes = Number.isFinite(cm) && cm >= 0 ? Math.floor(cm) : 64 * 1024 * 1024;
    this.cache = new Map();
    this.cacheBytes = 0;
    this.filePaths = new Map();
  }

  /* ---------- Appels API Bot (le jeton reste dans l'URL, jamais dans les erreurs) ---------- */
  async request(method, init, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, timeoutMs || DEFAULT_TIMEOUT_MS);
    let res;
    try {
      res = await this.fetch(this.apiRoot + '/bot' + this.token + '/' + method, Object.assign({}, init, { signal: ctrl.signal }));
    } catch (e) {
      const why = e && e.name === 'AbortError' ? 'délai dépassé' : 'réseau indisponible';
      throw new Error('Telegram injoignable (' + method + ' : ' + why + ').');
    } finally {
      clearTimeout(timer);
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!data || data.ok !== true) {
      const desc = data && data.description ? String(data.description).slice(0, 180) : ('HTTP ' + (res && res.status));
      throw new Error('Telegram ' + method + ' : ' + desc);
    }
    return data.result;
  }

  call(method, params, timeoutMs) {
    return this.request(method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {})
    }, timeoutMs);
  }

  async sendDocument(chunk, filename, caption) {
    const fd = new FormData();
    fd.append('chat_id', this.chatId);
    fd.append('caption', cleanCaption(caption));
    fd.append('document', new Blob([chunk], { type: 'application/octet-stream' }), filename);
    return this.request('sendDocument', { method: 'POST', body: fd }, UPLOAD_TIMEOUT_MS);
  }

  /* ---------- Écriture ---------- */
  async put(buffer, meta) {
    meta = meta || {};
    if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
    const total = buffer.length;
    if (!total) throw new Error('Fichier vide.');
    const partCount = Math.ceil(total / this.partBytes);
    if (partCount > MAX_PARTS) throw new Error('Fichier trop volumineux pour le stockage Telegram.');
    const kind = String(meta.kind || 'fichier');
    const title = cleanCaption(meta.title || meta.name || 'media');
    const docName = safeDocName(meta.name, 'comut-' + kind + '.' + (meta.ext || 'bin'));
    const parts = [];
    for (let i = 0; i < partCount; i++) {
      const chunk = buffer.subarray(i * this.partBytes, Math.min(total, (i + 1) * this.partBytes));
      const caption = 'Comut · ' + kind + ' · ' + title + (partCount > 1 ? ' · partie ' + (i + 1) + '/' + partCount : '');
      const msg = await this.sendDocument(chunk, docName, caption);
      const doc = (msg && msg.document) || {};
      if (!msg || !msg.message_id || !doc.file_id) throw new Error('Telegram sendDocument : réponse inattendue.');
      parts.push({ m: msg.message_id, f: doc.file_id, s: chunk.length });
    }
    return {
      driver: 'telegram',
      chat: this.chatId,
      total,
      sha: sha256hex(buffer).slice(0, 32),
      parts
    };
  }

  /* ---------- Lecture ---------- */
  cacheGet(fileId) {
    const c = this.cache.get(fileId);
    if (!c) return null;
    this.cache.delete(fileId);
    this.cache.set(fileId, c);
    return c;
  }

  cachePut(fileId, buf) {
    if (this.cacheMaxBytes <= 0 || buf.length > this.cacheMaxBytes) return;
    if (this.cache.has(fileId)) this.cacheDrop(fileId);
    this.cache.set(fileId, buf);
    this.cacheBytes += buf.length;
    while (this.cacheBytes > this.cacheMaxBytes && this.cache.size) {
      const oldest = this.cache.keys().next().value;
      this.cacheDrop(oldest);
    }
  }

  cacheDrop(fileId) {
    const c = this.cache.get(fileId);
    if (!c) return;
    this.cache.delete(fileId);
    this.cacheBytes = Math.max(0, this.cacheBytes - c.length);
  }

  async filePathOf(fileId) {
    const now = Date.now();
    const hit = this.filePaths.get(fileId);
    if (hit && hit.exp > now) return hit.path;
    const res = await this.call('getFile', { file_id: fileId });
    if (!res || !res.file_path) throw new Error('Telegram getFile : fichier introuvable.');
    this.filePaths.set(fileId, { path: String(res.file_path), exp: now + FILE_PATH_TTL_MS });
    return String(res.file_path);
  }

  async downloadPart(fileId) {
    const filePath = await this.filePathOf(fileId);
    const url = this.apiRoot + '/file/bot' + this.token + '/' + filePath.split('/').map(encodeURIComponent).join('/');
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, UPLOAD_TIMEOUT_MS);
    let res;
    try {
      res = await this.fetch(url, { method: 'GET', signal: ctrl.signal });
    } catch (e) {
      const why = e && e.name === 'AbortError' ? 'délai dépassé' : 'réseau indisponible';
      throw new Error('Téléchargement Telegram impossible (' + why + ').');
    } finally {
      clearTimeout(timer);
    }
    if (!res || !res.ok) throw new Error('Téléchargement Telegram impossible (HTTP ' + (res && res.status) + ').');
    return Buffer.from(await res.arrayBuffer());
  }

  async getBuffer(entry) {
    if (!entry || !Array.isArray(entry.parts) || !entry.parts.length) throw new Error('Entrée de stockage Telegram invalide.');
    const chunks = [];
    for (const p of entry.parts) {
      if (!p || !p.f) throw new Error('Entrée de stockage Telegram incomplète.');
      let buf = this.cacheGet(p.f);
      if (!buf) {
        buf = await this.downloadPart(p.f);
        this.cachePut(p.f, buf);
      }
      chunks.push(buf);
    }
    const out = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
    if (entry.total && out.length !== entry.total) throw new Error('Téléchargement Telegram incomplet.');
    if (entry.sha && sha256hex(out).slice(0, 32) !== entry.sha) throw new Error('Intégrité du fichier Telegram invalide.');
    return out;
  }

  /* ---------- Suppression ---------- */
  async remove(entry) {
    if (!entry || !Array.isArray(entry.parts)) return;
    const chat = entry.chat || this.chatId;
    for (const p of entry.parts) {
      if (!p) continue;
      this.cacheDrop(p.f);
      this.filePaths.delete(p.f);
      try {
        await this.call('deleteMessage', { chat_id: chat, message_id: p.m }, 15000);
      } catch (e) { /* message déjà supprimé ou trop ancien : on ignore */ }
    }
  }

  /* ---------- Diagnostic (script telegram-check) ---------- */
  async check() {
    const me = await this.call('getMe', {});
    const chat = await this.call('getChat', { chat_id: this.chatId });
    return {
      bot: me && me.username ? '@' + me.username : ('#' + (me && me.id)),
      chat: chat && chat.title ? chat.title : (chat && chat.type) || String(this.chatId),
      type: chat && chat.type
    };
  }
}

module.exports = { TelegramStorage, DEFAULT_API_ROOT, DEFAULT_PART_BYTES, MAX_PART_BYTES };
