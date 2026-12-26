/* ============================================================
   Comut — server/store.js
   Persistance JSON atomique + fichiers médias / avatars
   ============================================================ */
'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

function emptyDb() {
  return { version: 1, users: {}, sessions: {}, groups: {} };
}

function normalizeGroup(g) {
  if (!g) return g;
  g.members = g.members || {};
  g.requests = Array.isArray(g.requests) ? g.requests : [];
  g.media = g.media || {};
  if (typeof g.shareEnabled !== 'boolean') g.shareEnabled = true;
  if (typeof g.commentsEnabled !== 'boolean') g.commentsEnabled = true;
  if (typeof g.approval !== 'boolean') g.approval = true;
  if (typeof g.downloadEnabled !== 'boolean') g.downloadEnabled = true;
  if (typeof g.pinnedText !== 'string') g.pinnedText = '';
  if (typeof g.pinnedTextBy !== 'string') g.pinnedTextBy = '';
  return g;
}

function normalizeDb(db) {
  db.version = 1;
  db.users = db.users || {};
  db.sessions = db.sessions || {};
  db.groups = db.groups || {};
  Object.values(db.groups).forEach(normalizeGroup);
  Object.values(db.users).forEach((u) => {
    if (!u.avatar) u.avatar = { emoji: '😎', color: 'g4' };
    if (typeof u.bio !== 'string') u.bio = '';
    if (typeof u.status !== 'string') u.status = '';
    if (typeof u.photoFile !== 'string') u.photoFile = '';
    if (typeof u.photoVer !== 'number') u.photoVer = 0;
    if (typeof u.createdAt !== 'number') u.createdAt = Date.now();
  });
  return db;
}

class Store {
  constructor(dataDir, opts) {
    opts = opts || {};
    this.dataDir = path.resolve(dataDir);
    this.dbFile = path.join(this.dataDir, 'db.json');
    this.mediaDir = path.join(this.dataDir, 'media');
    this.avatarDir = path.join(this.dataDir, 'avatars');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    fs.mkdirSync(this.avatarDir, { recursive: true });
    this.db = emptyDb();
    this._lock = Promise.resolve();
    this.load();
    this.secret = opts.secret || this.loadSecret();
  }

  load() {
    if (!fs.existsSync(this.dbFile)) { this.db = emptyDb(); return; }
    try {
      const raw = fs.readFileSync(this.dbFile, 'utf8');
      const parsed = raw.trim() ? JSON.parse(raw) : emptyDb();
      this.db = normalizeDb(Object.assign(emptyDb(), parsed));
    } catch (e) {
      // Fichier corrompu : on garde une copie et on repart sur une base vide.
      try { fs.copyFileSync(this.dbFile, this.dbFile + '.corrupt-' + Date.now()); } catch (e2) { /* ignore */ }
      this.db = emptyDb();
    }
  }

  loadSecret() {
    const f = path.join(this.dataDir, 'secret.txt');
    try {
      if (fs.existsSync(f)) {
        const s = fs.readFileSync(f, 'utf8').trim();
        if (s.length >= 32) return s;
      }
    } catch (e) { /* ignore */ }
    const s = crypto.randomBytes(32).toString('hex');
    try { fs.writeFileSync(f, s, { mode: 0o600 }); } catch (e) { /* ignore */ }
    return s;
  }

  _saveSync() {
    const tmp = this.dbFile + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(this.db));
    fs.renameSync(tmp, this.dbFile);
  }

  /** Lecture cohérente (l'event loop Node est mono-thread : pas de mutation pendant un handler synchrone). */
  read(fn) {
    return fn(this.db);
  }

  /** Mutation sérialisée + écriture atomique sur disque. */
  mutate(fn) {
    const run = async () => {
      const result = await fn(this.db);
      await fsp.writeFile(this.dbFile + '.tmp-' + process.pid, JSON.stringify(this.db));
      await fsp.rename(this.dbFile + '.tmp-' + process.pid, this.dbFile);
      return result;
    };
    const p = this._lock.then(run, run);
    this._lock = p.catch(() => {});
    return p;
  }

  flush() { try { this._saveSync(); } catch (e) { /* ignore */ } }

  /* ---------- Fichiers ---------- */
  groupDir(gid) { return path.join(this.mediaDir, String(gid).replace(/[^a-z0-9_]/gi, '')); }

  mediaPath(gid, filename) {
    const safe = path.basename(String(filename || ''));
    return path.join(this.groupDir(gid), safe);
  }

  async deleteGroupFiles(gid) {
    try { await fsp.rm(this.groupDir(gid), { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }

  async deleteMediaFile(gid, filename) {
    if (!filename) return;
    try { await fsp.unlink(this.mediaPath(gid, filename)); } catch (e) { /* ignore */ }
  }

  avatarPath(filename) {
    return path.join(this.avatarDir, path.basename(String(filename || '')));
  }

  findAvatarFile(userId) {
    for (const ext of ['jpg', 'png', 'webp']) {
      const f = userId + '.' + ext;
      if (fs.existsSync(this.avatarPath(f))) return f;
    }
    return '';
  }
}

module.exports = { Store, emptyDb, normalizeDb, normalizeGroup };
