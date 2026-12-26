/* ============================================================
   Comut — server/api.js
   API REST « cloud » : comptes, groupes, médias, likes, favoris,
   commentaires, épingles, panneau owner, fichiers.
   ============================================================ */
'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const U = require('./util');
const V = require('./views');

const JSON_LIMIT = 512 * 1024;
const MAX_JSON_LIMIT = 2 * 1024 * 1024;

const GROUP_EMOJIS = ['🏕️', '🌃', '🎉', '🌈', '⚽', '🎸', '🍕', '🚀', '🌊', '🦊', '🍀', '🎮'];
const RESERVED_PSEUDOS = new Set(['admin', 'administrator', 'root', 'owner', 'system', 'comut', 'support', 'moderator', 'modo', 'null', 'undefined', 'api', 'bot', 'console']);
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PSEUDO_RE = /^[A-Za-z0-9._-]{3,24}$/;
const AVATARS = [
  ['😎', 'g4'], ['🦊', 'g6'], ['🐼', 'g10'], ['🐸', 'g3'], ['🦋', 'g5'], ['🌙', 'g12'],
  ['🔥', 'g9'], ['🎧', 'g1'], ['🎨', 'g5'], ['🪩', 'g12'], ['🐙', 'g2'], ['🌸', 'g5'],
  ['👾', 'g3'], ['🤖', 'g10'], ['🐯', 'g6'], ['⭐', 'g1']
];

const MIME_BY_KIND = {
  photo: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' },
  video: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' },
  music: { 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }
};
const EXT_MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4'
};
const MEDIA_EMOJI = {
  photo: ['🖼️', '🌄', '🏞️', '🌅', '📸'], video: ['🎬', '🎥', '📹', '🎞️'], music: ['🎵', '🎶', '🎧', '💿', '🎼']
};
const MEDIA_COLORS = ['g4', 'g5', 'g6', 'g8', 'g9', 'g10', 'g12'];

function formatCode(raw) { return raw.slice(0, 4) + '-' + raw.slice(4); }
function newCode(db) {
  for (let tries = 0; tries < 500; tries++) {
    let raw = '';
    for (let i = 0; i < 9; i++) raw += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    const exists = Object.values(db.groups).some((g) => U.stripCode(g.code) === raw);
    if (!exists) return formatCode(raw);
  }
  throw new Error('code-generation-failed');
}

function cleanMime(v) {
  return String(v || '').split(';')[0].trim().toLowerCase();
}

function extOf(name) {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

function safeFileName(name) {
  let base = String(name || '').replace(/\\/g, '/').split('/').pop() || '';
  base = base.replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '').trim().slice(0, 120);
  return base || 'fichier';
}

function imageMagicOk(head, mime) {
  if (!head || head.length < 12) return false;
  if (mime === 'image/jpeg') return head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF;
  if (mime === 'image/png') return head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47;
  if (mime === 'image/gif') return head.slice(0, 4).toString('latin1') === 'GIF8';
  if (mime === 'image/webp') return head.slice(0, 4).toString('latin1') === 'RIFF' && head.slice(8, 12).toString('latin1') === 'WEBP';
  return false;
}

function bearer(req) {
  const h = String(req.headers.authorization || '');
  const m = /^Bearer\s+([a-f0-9]{64})$/i.exec(h);
  return m ? m[1].toLowerCase() : '';
}

function createApi(opts) {
  const store = opts.store;
  const config = opts.config;
  const limiter = opts.limiter;
  const storage = opts.storage || null; // adaptateur de stockage distant (Telegram) ou null = disque local

  /* ---------- Helpers contexte ---------- */
  function auth(ctx) {
    const token = bearer(ctx.req);
    const tokenHash = token ? U.hashToken(token) : '';
    const s = tokenHash && store.db.sessions[tokenHash];
    if (!s || s.expiresAt < Date.now()) throw new U.HttpError(401, 'UNAUTHENTICATED', null, ctx.lang);
    const u = store.db.users[s.userId];
    if (!u) throw new U.HttpError(401, 'UNAUTHENTICATED', null, ctx.lang);
    return { u, s, tokenHash };
  }

  function meOnly(ctx) { return auth(ctx).u; }

  function getGroup(ctx, gid) {
    const g = store.db.groups[gid];
    if (!g) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    return g;
  }

  function memberGroup(ctx, gid) {
    const { u } = auth(ctx);
    const g = getGroup(ctx, gid);
    const m = g.members[u.id];
    if (!m) throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
    return { u, g, m };
  }

  function canGroup(ctx, gid, perm) {
    const r = memberGroup(ctx, gid);
    if (!V.can(store.db, r.g, r.u.id, perm)) throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
    return r;
  }

  function ownerOnly(ctx, gid) {
    const r = memberGroup(ctx, gid);
    if (!V.isOwner(r.g, r.u.id)) throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
    return r;
  }

  function getMedia(ctx, g, mid) {
    const m = g.media[mid];
    if (!m) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    return m;
  }

  function findTarget(g, pseudoOrId) {
    const key = String(pseudoOrId || '').trim();
    const lower = key.toLowerCase();
    for (const [uid, m] of Object.entries(g.members)) {
      const u = store.db.users[uid];
      if (uid === key || (u && u.pseudoLower === lower)) return { uid, m, u };
    }
    return null;
  }

  function findRequest(g, pseudoOrId) {
    const key = String(pseudoOrId || '').trim();
    const lower = key.toLowerCase();
    for (let i = 0; i < g.requests.length; i++) {
      const r = g.requests[i];
      const u = store.db.users[r.userId];
      if (r.userId === key || (u && u.pseudoLower === lower)) return { index: i, r, u };
    }
    return null;
  }

  function snapOf(uid) { return V.snapshot(store.db, uid, { storage: storage ? storage.kind : 'disk' }); }

  function checkRate(ctx, key, max, windowMs) {
    const r = limiter.hit(key, max, windowMs);
    if (!r.ok) throw new U.HttpError(429, 'RATE_LIMITED', null, ctx.lang);
  }

  /* ---------- Helpers stockage distant (Telegram) ---------- */

/** Sert un média stocké à distance (Telegram) : original téléchargé (cache LRU) puis réponse 200/206/304. */
async function serveRemoteMedia(ctx, mid, m, headers) {
  let buf;
  try { buf = await storage.getBuffer(m.remote); }
  catch (e) { throw new U.HttpError(502, 'STORAGE_ERROR', null, ctx.lang); }
  const total = buf.length;
  const etag = '"' + mid + '-' + total + '"';
  headers['ETag'] = etag;
  if (ctx.req.headers['if-none-match'] === etag && !ctx.req.headers.range) {
    ctx.res.writeHead(304, headers); ctx.res.end(); return;
  }
  const range = ctx.req.headers.range;
  if (range) {
    const rm = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (rm) {
      let start, end;
      if (rm[1] === '' && rm[2] !== '') { start = Math.max(0, total - Number(rm[2])); end = total - 1; }
      else { start = Number(rm[1]); end = rm[2] === '' ? total - 1 : Math.min(total - 1, Number(rm[2])); }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
        ctx.res.writeHead(416, U.baseHeaders({ 'Content-Range': 'bytes */' + total })); ctx.res.end(); return;
      }
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + total;
      headers['Content-Length'] = end - start + 1;
      ctx.res.writeHead(206, headers);
      if (ctx.req.method === 'HEAD') { ctx.res.end(); return; }
      ctx.res.end(buf.subarray(start, end + 1));
      return;
    }
  }
  headers['Content-Length'] = total;
  ctx.res.writeHead(200, headers);
  if (ctx.req.method === 'HEAD') { ctx.res.end(); return; }
  ctx.res.end(buf);
}

/* ---------- Sessions ---------- */
  function createSession(db, uid) {
    const token = U.randomToken();
    const now = Date.now();
    const s = { userId: uid, createdAt: now, expiresAt: now + config.sessionDays * 86400000, seenAt: now };
    db.sessions[U.hashToken(token)] = s;
    return token;
  }

  function pruneSessions(db) {
    const now = Date.now();
    for (const [k, s] of Object.entries(db.sessions)) if (s.expiresAt < now) delete db.sessions[k];
  }

  /* ---------- Auth ---------- */
  async function signup(ctx) {
    checkRate(ctx, 'signup:' + ctx.ip, 30, 3600000);
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const pseudo = U.cleanStr(b.pseudo, 64);
    const password = String(b.password || '');
    if (!PSEUDO_RE.test(pseudo)) throw new U.HttpError(400, 'PSEUDO_INVALID', null, ctx.lang);
    if (RESERVED_PSEUDOS.has(pseudo.toLowerCase())) throw new U.HttpError(400, 'PSEUDO_RESERVED', null, ctx.lang);
    if (password.length < 8) throw new U.HttpError(400, 'PASS_SHORT', null, ctx.lang);
    if (password.length > 200) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
    const salt = crypto.randomBytes(16).toString('hex');
    const passHash = U.scryptHash(password, salt);
    const lang = U.normalizeLang(b.lang || ctx.lang);
    try {
      return await store.mutate((db) => {
        const lower = pseudo.toLowerCase();
        if (Object.values(db.users).some((u) => u.pseudoLower === lower)) throw new U.HttpError(409, 'PSEUDO_TAKEN', null, ctx.lang);
        pruneSessions(db);
        const now = Date.now();
        const id = U.randomId('u_');
        const av = AVATARS[crypto.randomInt(0, AVATARS.length)];
        db.users[id] = {
          id, pseudo, pseudoLower: lower, passHash, salt, lang,
          avatar: { emoji: av[0], color: av[1] },
          bio: '', status: '', photoFile: '', photoVer: 0, createdAt: now
        };
        const token = createSession(db, id);
        return { status: 201, token, snapshot: snapOf(id) };
      });
    } catch (e) {
      if (e instanceof U.HttpError) throw e;
      throw e;
    }
  }

  async function login(ctx) {
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const pseudo = U.cleanStr(b.pseudo, 64);
    const password = String(b.password || '');
    checkRate(ctx, 'login-ip:' + ctx.ip, 60, 600000);
    checkRate(ctx, 'login:' + ctx.ip + ':' + pseudo.toLowerCase(), 10, 600000);
    const found = Object.values(store.db.users).find((u) => u.pseudoLower === pseudo.toLowerCase());
    if (!found) throw new U.HttpError(401, 'BAD_CREDENTIALS', null, ctx.lang);
    const attempt = U.scryptHash(password, found.salt);
    if (!U.safeEqualHex(attempt, found.passHash)) throw new U.HttpError(401, 'BAD_CREDENTIALS', null, ctx.lang);
    const result = await store.mutate((db) => {
      pruneSessions(db);
      const token = createSession(db, found.id);
      return { token, snapshot: snapOf(found.id) };
    });
    return { status: 200, token: result.token, snapshot: result.snapshot };
  }

  async function logout(ctx) {
    const token = bearer(ctx.req);
    const h = token ? U.hashToken(token) : '';
    if (h && store.db.sessions[h]) {
      await store.mutate((db) => { delete db.sessions[h]; });
    }
    return { status: 200, ok: true };
  }

  /* ---------- Profil ---------- */
  async function saveMe(ctx) {
    const { u } = auth(ctx);
    const b = await U.readJson(ctx.req, MAX_JSON_LIMIT, ctx.lang);
    const db = store.db;
    let newPseudo = u.pseudo;
    if (b.pseudo !== undefined || b.name !== undefined) {
      const p = U.cleanStr(b.pseudo !== undefined ? b.pseudo : b.name, 64);
      if (!PSEUDO_RE.test(p)) throw new U.HttpError(400, 'PSEUDO_INVALID', null, ctx.lang);
      if (RESERVED_PSEUDOS.has(p.toLowerCase())) throw new U.HttpError(400, 'PSEUDO_RESERVED', null, ctx.lang);
      if (Object.values(db.users).some((x) => x.id !== u.id && x.pseudoLower === p.toLowerCase())) throw new U.HttpError(409, 'PSEUDO_TAKEN', null, ctx.lang);
      newPseudo = p;
    }
    const emoji = U.cleanStr(b.emoji, 16);
    const color = String(b.color || '');
    const bio = U.cleanStr(b.bio, 300);
    const status = U.cleanStr(b.status, 120);
    if (bio.length > 180) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
    if (status.length > 80) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);

    // Photo : data URL image (jpeg/png/webp), ≤ 1,5 Mo décodé. Chaîne vide = suppression.
    let photoOp = null;
    if (b.photo !== undefined) {
      if (b.photo === '' || b.photo === null) photoOp = { remove: true };
      else {
        const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo));
        if (!m) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
        const buf = Buffer.from(m[2], 'base64');
        const mime = ext === 'jpg' ? 'image/jpeg' : 'image/' + ext;
        if (!buf.length) throw new U.HttpError(400, 'FILE_EMPTY', null, ctx.lang);
        if (buf.length > config.maxAvatarBytes) throw new U.HttpError(413, 'FILE_TOO_LARGE', { max: Math.round(config.maxAvatarBytes / 1048576) }, ctx.lang);
        if (!imageMagicOk(buf.subarray(0, 16), mime)) throw new U.HttpError(415, 'FILE_TYPE', null, ctx.lang);
        photoOp = { ext, buf };
      }
    }
    await store.mutate(async (db2) => {
      const u2 = db2.users[u.id];
      if (!u2) throw new U.HttpError(401, 'UNAUTHENTICATED', null, ctx.lang);
      u2.pseudo = newPseudo; u2.pseudoLower = newPseudo.toLowerCase();
      if (/^#[0-9a-fA-F]{6}$/.test(color) || /^g\d{1,2}$/.test(color)) u2.avatar.color = color;
      if (emoji) u2.avatar.emoji = emoji;
      u2.bio = bio; u2.status = status;
      u2.lang = U.normalizeLang(b.lang || u2.lang);
      if (photoOp) {
        for (const e of ['jpg', 'png', 'webp']) { try { await fsp.unlink(store.avatarPath(u2.id + '.' + e)); } catch (err) { /* ignore */ } }
        if (photoOp.remove) { u2.photoFile = ''; u2.photoVer = 0; }
        else {
          const file = u2.id + '.' + photoOp.ext;
          await fsp.writeFile(store.avatarPath(file), photoOp.buf);
          u2.photoFile = file; u2.photoVer = Date.now();
        }
      }
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  /* ---------- Groupes ---------- */
  async function createGroup(ctx) {
    const { u } = auth(ctx);
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const name = U.cleanStr(b.name, 60);
    if (name.length < 2 || name.length > 40) throw new U.HttpError(400, 'NAME_INVALID', null, ctx.lang);
    const emoji = GROUP_EMOJIS.includes(b.emoji) ? b.emoji : GROUP_EMOJIS[0];
    const color = U.pick(V.GROUP_COLORS);
    checkRate(ctx, 'group-create:' + u.id, 20, 86400000);
    const gid = await store.mutate((db) => {
      if (Object.keys(db.groups).length >= config.maxGroups) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
      const id = U.randomId('g_', 6);
      const now = Date.now();
      db.groups[id] = {
        id, name, emoji, color, code: newCode(db), ownerId: u.id,
        approval: true, shareEnabled: true, commentsEnabled: true, downloadEnabled: true,
        pinnedText: '', pinnedTextBy: '',
        members: { [u.id]: { role: 'owner', perms: {}, muted: false, joinedAt: now } },
        requests: [], media: {}, createdAt: now
      };
      return id;
    });
    return { status: 201, groupId: gid, snapshot: snapOf(u.id) };
  }

  async function joinGroup(ctx) {
    const { u } = auth(ctx);
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const raw = U.stripCode(b.code);
    if (!/^[A-Z0-9]{9}$/.test(raw)) throw new U.HttpError(400, 'CODE_INVALID', null, ctx.lang);
    checkRate(ctx, 'group-join:' + u.id, 30, 3600000);
    const result = await store.mutate((db) => {
      const g = Object.values(db.groups).find((x) => U.stripCode(x.code) === raw);
      if (!g) throw new U.HttpError(404, 'CODE_NOT_FOUND', null, ctx.lang);
      if (g.members[u.id]) throw new U.HttpError(409, 'ALREADY_MEMBER', null, ctx.lang);
      const pending = g.approval !== false;
      if (pending) {
        if (!g.requests.some((r) => r.userId === u.id)) g.requests.push({ userId: u.id, createdAt: Date.now() });
      } else {
        g.members[u.id] = { role: 'member', perms: {}, muted: false, joinedAt: Date.now() };
      }
      return { pending, groupId: g.id };
    });
    return { status: 200, pending: result.pending, groupId: result.groupId, snapshot: snapOf(u.id) };
  }

  async function leaveGroup(ctx, gid) {
    const { u, m } = memberGroup(ctx, gid);
    const wasOwner = m.role === 'owner';
    let deleted = false;
    await store.mutate((db) => {
      const g2 = db.groups[gid];
      if (!g2 || !g2.members[u.id]) return;
      delete g2.members[u.id];
      const rest = Object.keys(g2.members);
      if (!rest.length) { delete db.groups[gid]; deleted = true; return; }
      if (wasOwner) {
        // L'owner s'en va : la propriété passe au premier admin, sinon au plus ancien membre.
        const rankOf = (id) => (g2.members[id].role === 'admin' ? 0 : 1);
        rest.sort((a, b) => (rankOf(a) - rankOf(b)) || ((g2.members[a].joinedAt || 0) - (g2.members[b].joinedAt || 0)));
        const nextId = rest[0];
        g2.members[nextId].role = 'owner';
        g2.members[nextId].perms = {};
        g2.members[nextId].muted = false;
        g2.ownerId = nextId;
      }
    });
    if (deleted) { try { await store.deleteGroupFiles(gid); } catch (e) { /* ignore */ } }
    return { status: 200, deleted, snapshot: snapOf(u.id) };
  }

  async function cancelRequest(ctx, gid) {
    const { u } = auth(ctx);
    const g = getGroup(ctx, gid);
    if (!g.members[u.id]) {
      await store.mutate((db) => {
        const g2 = db.groups[gid];
        if (g2) g2.requests = g2.requests.filter((r) => r.userId !== u.id);
      });
    }
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function deleteGroup(ctx, gid) {
    const { u } = ownerOnly(ctx, gid);
    const remotes = [];
    await store.mutate((db) => {
      const g = db.groups[gid];
      if (storage && g) {
        for (const m of Object.values(g.media || {})) if (m && m.remote) remotes.push(m.remote);
      }
      delete db.groups[gid];
    });
    try { await store.deleteGroupFiles(gid); } catch (e) { /* ignore */ }
    for (const r of remotes) { try { await storage.remove(r); } catch (e) { /* ignore */ } }
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function regenCode(ctx, gid) {
    const { u } = ownerOnly(ctx, gid);
    const code = await store.mutate((db) => {
      const g = db.groups[gid];
      g.code = newCode(db);
      return g.code;
    });
    return { status: 200, code, snapshot: snapOf(u.id) };
  }

  async function updateSettings(ctx, gid) {
    const { u } = ownerOnly(ctx, gid);
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    await store.mutate((db) => {
      const g = db.groups[gid];
      for (const k of ['shareEnabled', 'commentsEnabled', 'downloadEnabled', 'approval']) {
        if (typeof b[k] === 'boolean') g[k] = b[k];
      }
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function pinnedText(ctx, gid) {
    const { u } = canGroup(ctx, gid, 'media');
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const text = U.cleanStr(b.text, 240);
    if (text.length > 200) throw new U.HttpError(400, 'TEXT_TOO_LONG', { max: 200 }, ctx.lang);
    await store.mutate((db) => {
      const g = db.groups[gid];
      if (text) { g.pinnedText = text; g.pinnedTextBy = u.id; }
      else { g.pinnedText = ''; g.pinnedTextBy = ''; }
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  /* ---------- Demandes & membres ---------- */
  async function acceptRequest(ctx, gid, rid) {
    const { u } = canGroup(ctx, gid, 'members');
    await store.mutate((db) => {
      const g = db.groups[gid];
      const target = findRequest(g, rid);
      if (!target) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
      g.requests.splice(target.index, 1);
      if (!g.members[target.r.userId]) {
        g.members[target.r.userId] = { role: 'member', perms: {}, muted: false, joinedAt: Date.now() };
      }
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function rejectRequest(ctx, gid, rid) {
    const { u } = canGroup(ctx, gid, 'members');
    await store.mutate((db) => {
      const g = db.groups[gid];
      const target = findRequest(g, rid);
      if (target) g.requests.splice(target.index, 1);
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function setRole(ctx, gid, pid) {
    const { u } = ownerOnly(ctx, gid);
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const role = b.role === 'admin' ? 'admin' : 'member';
    await store.mutate((db) => {
      const g = db.groups[gid];
      const t = findTarget(g, pid);
      if (!t) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
      if (t.m.role === 'owner') throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
      t.m.role = role;
      t.m.perms = role === 'admin' ? { members: true, media: true, group: false } : {};
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function toggleMute(ctx, gid, pid) {
    const { u } = ownerOnly(ctx, gid);
    await store.mutate((db) => {
      const g = db.groups[gid];
      const t = findTarget(g, pid);
      if (!t) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
      if (t.m.role === 'owner') throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
      t.m.muted = !t.m.muted;
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function kickMember(ctx, gid, pid) {
    const { u } = ownerOnly(ctx, gid);
    await store.mutate((db) => {
      const g = db.groups[gid];
      const t = findTarget(g, pid);
      if (!t) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
      if (t.m.role === 'owner') throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
      delete g.members[t.uid];
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function togglePerm(ctx, gid, pid, perm) {
    const { u } = ownerOnly(ctx, gid);
    if (!V.PERM_KEYS.includes(perm)) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
    await store.mutate((db) => {
      const g = db.groups[gid];
      const t = findTarget(g, pid);
      if (!t) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
      if (t.m.role !== 'admin') throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
      t.m.perms = Object.assign({ members: false, media: false, group: false }, t.m.perms);
      t.m.perms[perm] = !t.m.perms[perm];
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  /* ---------- Médias ---------- */
  async function uploadMedia(ctx, gid) {
    const { u, g, m: member } = memberGroup(ctx, gid);
    // Tout membre peut publier, sauf s'il est en sourdine (les admins ont en plus la permission de modération « media »).
    if (member.muted) throw new U.HttpError(403, 'MUTED', null, ctx.lang);
    checkRate(ctx, 'upload:' + u.id, 500, 3600000);
    const q = ctx.url.searchParams;
    const kind = String(q.get('kind') || '');
    if (!MIME_BY_KIND[kind]) throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
    const title = U.cleanStr(q.get('title'), 140);
    if (!title || title.length > 120) throw new U.HttpError(400, 'TITLE_REQUIRED', null, ctx.lang);
    const desc = U.cleanStr(q.get('desc'), 620).slice(0, 600);
    const demo = q.get('demo') === '1' || ctx.req.headers['x-demo-file'] === '1';
    const maxBytes = config.maxUploadBytes;
    const maxMb = Math.round(maxBytes / 1048576);

    const mid = U.randomId('m_');
    const now = Date.now();
    const record = {
      id: mid, kind, title, desc, authorId: u.id, emoji: U.pick(MEDIA_EMOJI[kind]), color: U.pick(MEDIA_COLORS),
      likes: [], favs: {}, shares: 0, comments: [], pinned: false, pinnedAt: 0, createdAt: now,
      file: null, fileKey: '', demo: !!demo
    };

    if (!demo) {
      let declared = cleanMime(ctx.req.headers['content-type']);
      const origName = safeFileName(q.get('name') || 'fichier');
      let ext = MIME_BY_KIND[kind][declared];
      // Type générique (application/octet-stream, vide) → on se fie à l'extension du fichier.
      if (!ext) {
        const e = extOf(origName);
        const inferred = EXT_MIME[e];
        if (inferred && MIME_BY_KIND[kind][inferred]) { declared = inferred; ext = MIME_BY_KIND[kind][inferred]; }
      }
      if (!ext) throw new U.HttpError(415, 'FILE_TYPE', null, ctx.lang);
      const clen = Number(ctx.req.headers['content-length'] || 0);
      if (clen && clen > maxBytes) throw new U.HttpError(413, 'FILE_TOO_LARGE', { max: maxMb }, ctx.lang);

      let size = 0;
      let head = Buffer.alloc(0);
      let tmp = '';
      let buffer = null; // rempli uniquement pour le stockage distant (Telegram)
      if (storage) {
        try {
          const chunks = [];
          for await (const chunk of ctx.req) {
            size += chunk.length;
            if (size > maxBytes) throw new U.HttpError(413, 'FILE_TOO_LARGE', { max: maxMb }, ctx.lang);
            if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16 - head.length)]);
            chunks.push(chunk);
          }
          buffer = Buffer.concat(chunks, size);
        } catch (e) {
          if (e instanceof U.HttpError) throw e;
          throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
        }
      } else {
        await fsp.mkdir(store.groupDir(gid), { recursive: true });
        tmp = store.mediaPath(gid, '.' + mid + '.part');
        const ws = fs.createWriteStream(tmp);
        let wsError = null;
        ws.on('error', (e) => { wsError = e; });
        try {
          for await (const chunk of ctx.req) {
            size += chunk.length;
            if (size > maxBytes) throw new U.HttpError(413, 'FILE_TOO_LARGE', { max: maxMb }, ctx.lang);
            if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16 - head.length)]);
            if (wsError) throw wsError;
            if (!ws.write(chunk)) await new Promise((res, rej) => { ws.once('drain', res); ws.once('error', rej); });
          }
        } catch (e) {
          try { ws.destroy(); } catch (e2) { /* ignore */ }
          try { await fsp.unlink(tmp); } catch (e2) { /* ignore */ }
          if (e instanceof U.HttpError) throw e;
          throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang);
        }
        await new Promise((res, rej) => { ws.once('error', rej); ws.end(res); });
        if (wsError) { try { await fsp.unlink(tmp); } catch (e) { /* ignore */ } throw wsError; }
      }
      const dropTmp = async () => { if (tmp) { try { await fsp.unlink(tmp); } catch (e) { /* ignore */ } } };
      if (!size) { await dropTmp(); throw new U.HttpError(400, 'FILE_EMPTY', null, ctx.lang); }
      if (kind === 'photo' && !imageMagicOk(head, declared)) { await dropTmp(); throw new U.HttpError(415, 'FILE_TYPE', null, ctx.lang); }
      if (storage) {
        // Envoi vers le stockage distant (Telegram) : chaque partie devient un message du canal.
        let remote;
        try { remote = await storage.put(buffer, { kind, title, name: origName, ext }); }
        catch (e) { throw new U.HttpError(502, 'STORAGE_ERROR', null, ctx.lang); }
        record.remote = remote;
      } else {
        try { await fsp.rename(tmp, store.mediaPath(gid, mid + '.' + ext)); }
        catch (e) { await dropTmp(); throw e; }
      }
      record.file = { name: origName, mime: declared, size, ext };
    }

    record.fileKey = U.hmacHex(store.secret, gid + ':' + mid, 32);
    await store.mutate((db) => {
      const g2 = db.groups[gid];
      if (!g2 || !g2.members[u.id]) throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
      g2.media[mid] = record;
    });
    void member;
    return { status: 201, mediaId: mid, snapshot: snapOf(u.id) };
  }

  async function deleteMedia(ctx, gid, mid) {
    const { u } = canGroup(ctx, gid, 'media');
    const g = getGroup(ctx, gid);
    const m = getMedia(ctx, g, mid);
    const file = m.file && m.file.ext ? mid + '.' + m.file.ext : '';
    const remote = m.remote || null;
    await store.mutate((db) => { delete db.groups[gid].media[mid]; });
    if (file) await store.deleteMediaFile(gid, file);
    if (storage && remote) { try { await storage.remove(remote); } catch (e) { /* ignore */ } }
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function toggleLike(ctx, gid, mid) {
    const { u, g } = memberGroup(ctx, gid);
    getMedia(ctx, g, mid);
    await store.mutate((db) => {
      const m = db.groups[gid].media[mid];
      const i = m.likes.indexOf(u.id);
      if (i >= 0) m.likes.splice(i, 1); else m.likes.push(u.id);
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function toggleFavorite(ctx, gid, mid) {
    const { u, g } = memberGroup(ctx, gid);
    getMedia(ctx, g, mid);
    await store.mutate((db) => {
      const m = db.groups[gid].media[mid];
      if (m.favs[u.id]) delete m.favs[u.id]; else m.favs[u.id] = Date.now();
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function togglePinMedia(ctx, gid, mid) {
    const { u, g } = canGroup(ctx, gid, 'media');
    getMedia(ctx, g, mid);
    await store.mutate((db) => {
      const m = db.groups[gid].media[mid];
      m.pinned = !m.pinned;
      m.pinnedAt = m.pinned ? Date.now() : 0;
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function shareMedia(ctx, gid, mid) {
    const { u, g } = memberGroup(ctx, gid);
    getMedia(ctx, g, mid);
    if (g.shareEnabled === false) throw new U.HttpError(403, 'SHARE_OFF', null, ctx.lang);
    await store.mutate((db) => {
      const m = db.groups[gid].media[mid];
      m.shares = Math.min(99999, (m.shares || 0) + 1);
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function addComment(ctx, gid, mid) {
    const { u, g, m: member } = memberGroup(ctx, gid);
    getMedia(ctx, g, mid);
    if (g.commentsEnabled === false) throw new U.HttpError(403, 'COMMENTS_OFF', null, ctx.lang);
    if (member.muted) throw new U.HttpError(403, 'MUTED', null, ctx.lang);
    checkRate(ctx, 'comment:' + u.id, 60, 60000);
    const b = await U.readJson(ctx.req, JSON_LIMIT, ctx.lang);
    const text = U.cleanStr(b.text, 600);
    if (!text) throw new U.HttpError(400, 'TEXT_EMPTY', null, ctx.lang);
    if (text.length > 500) throw new U.HttpError(400, 'TEXT_TOO_LONG', { max: 500 }, ctx.lang);
    await store.mutate((db) => {
      const mm = db.groups[gid].media[mid];
      mm.comments.unshift({ id: U.randomId('c_', 6), userId: u.id, text, createdAt: Date.now(), pinned: false });
      if (mm.comments.length > 500) mm.comments.length = 500;
    });
    return { status: 201, snapshot: snapOf(u.id) };
  }

  async function togglePinComment(ctx, gid, mid, cid) {
    const { u, g } = canGroup(ctx, gid, 'media');
    const m = getMedia(ctx, g, mid);
    if (!m.comments.some((c) => c.id === cid)) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    await store.mutate((db) => {
      const c = db.groups[gid].media[mid].comments.find((x) => x.id === cid);
      c.pinned = !c.pinned;
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  async function deleteComment(ctx, gid, mid, cid) {
    const { u, g } = memberGroup(ctx, gid);
    getMedia(ctx, g, mid);
    const c = g.media[mid].comments.find((x) => x.id === cid);
    if (!c) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    const allowed = c.userId === u.id || V.can(store.db, g, u.id, 'media');
    if (!allowed) throw new U.HttpError(403, 'FORBIDDEN', null, ctx.lang);
    await store.mutate((db) => {
      const mm = db.groups[gid].media[mid];
      mm.comments = mm.comments.filter((x) => x.id !== cid);
    });
    return { status: 200, snapshot: snapOf(u.id) };
  }

  /* ---------- Fichiers ---------- */
  async function serveMediaFile(ctx, gid, mid) {
    const q = ctx.url.searchParams;
    // Auth : en-tête Authorization, ou jeton en query (balise <audio>/<video>/téléchargement).
    if (!bearer(ctx.req) && q.get('t')) ctx.req.headers.authorization = 'Bearer ' + q.get('t');
    const { u, g } = memberGroup(ctx, gid);
    const m = getMedia(ctx, g, mid);
    if (q.get('k') !== m.fileKey) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    if (q.get('dl') === '1') {
      if (g.downloadEnabled === false) throw new U.HttpError(403, 'DOWNLOAD_OFF', null, ctx.lang);
      checkRate(ctx, 'download:' + u.id, 300, 3600000);
    }
    if (!m.file || !m.file.ext) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    const mime = m.file.mime || EXT_MIME[m.file.ext] || 'application/octet-stream';
    const headers = U.baseHeaders({
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=3600',
      'Cross-Origin-Resource-Policy': 'cross-origin'
    });
    if (q.get('dl') === '1') {
      const ascii = String(m.file.name || 'fichier').replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + encodeURIComponent(m.file.name || 'fichier');
    }
    // Média stocké à distance (Telegram) : téléchargement de l'original puis réponse HTTP.
    if (m.remote) { await serveRemoteMedia(ctx, mid, m, headers); return; }
    const filePath = store.mediaPath(gid, mid + '.' + m.file.ext);
    if (!fs.existsSync(filePath)) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    const stat = await fsp.stat(filePath);
    const total = stat.size;
    const etag = '"' + mid + '-' + total + '"';
    headers['ETag'] = etag;
    if (ctx.req.headers['if-none-match'] === etag && !ctx.req.headers.range) {
      ctx.res.writeHead(304, headers); ctx.res.end(); return;
    }
    const range = ctx.req.headers.range;
    if (range) {
      const rm = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (rm) {
        let start, end;
        if (rm[1] === '' && rm[2] !== '') { start = Math.max(0, total - Number(rm[2])); end = total - 1; }
        else { start = Number(rm[1]); end = rm[2] === '' ? total - 1 : Math.min(total - 1, Number(rm[2])); }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
          ctx.res.writeHead(416, U.baseHeaders({ 'Content-Range': 'bytes */' + total })); ctx.res.end(); return;
        }
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + total;
        headers['Content-Length'] = end - start + 1;
        ctx.res.writeHead(206, headers);
        if (ctx.req.method === 'HEAD') { ctx.res.end(); return; }
        fs.createReadStream(filePath, { start, end }).pipe(ctx.res);
        return;
      }
    }
    headers['Content-Length'] = total;
    ctx.res.writeHead(200, headers);
    if (ctx.req.method === 'HEAD') { ctx.res.end(); return; }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => { try { ctx.res.destroy(); } catch (e) { /* ignore */ } });
    stream.pipe(ctx.res);
  }

  async function serveAvatar(ctx, file) {
    const safe = path.basename(String(file || ''));
    if (!/^u_[a-f0-9]+\.(jpg|png|webp)$/i.test(safe)) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    const p = store.avatarPath(safe);
    if (!fs.existsSync(p)) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
    const ext = extOf(safe);
    const stat = await fsp.stat(p);
    const headers = U.baseHeaders({
      'Content-Type': EXT_MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'public, max-age=86400',
      'Cross-Origin-Resource-Policy': 'cross-origin'
    });
    ctx.res.writeHead(200, headers);
    if (ctx.req.method === 'HEAD') { ctx.res.end(); return; }
    fs.createReadStream(p).pipe(ctx.res);
  }

  /* ---------- Routeur ---------- */
  async function handle(ctx) {
    const { req, res, url } = ctx;
    const method = req.method;
    let segs;
    try { segs = url.pathname.split('/').filter(Boolean).slice(1).map(decodeURIComponent); }
    catch (e) { throw new U.HttpError(400, 'BAD_REQUEST', null, ctx.lang); }
    const n = segs.length;
    const s0 = segs[0] || '';
    const json = (status, obj) => U.sendJson(res, status, obj);

    // Fichiers publics / streaming (hors logique JSON)
    if (s0 === 'avatars' && n === 2 && (method === 'GET' || method === 'HEAD')) { await serveAvatar(ctx, segs[1]); return; }
    if (s0 === 'media' && n === 4 && segs[3] === 'file' && (method === 'GET' || method === 'HEAD')) {
      await serveMediaFile(ctx, segs[1], segs[2]); return;
    }

    // Limite globale par IP (large) pour les routes JSON
    checkRate(ctx, 'api:' + ctx.ip, 6000, 60000);

    let r;
    if (method === 'POST' && s0 === 'auth' && n === 2) {
      if (segs[1] === 'signup') r = await signup(ctx);
      else if (segs[1] === 'login') r = await login(ctx);
      else if (segs[1] === 'logout') r = await logout(ctx);
      else throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
      json(r.status, r); return;
    }
    if (s0 === 'me' && n === 1) {
      if (method === 'GET') { const { u } = auth(ctx); json(200, { snapshot: snapOf(u.id) }); return; }
      if (method === 'PUT' || method === 'PATCH') { json(200, await saveMe(ctx)); return; }
    }
    if (s0 === 'sync' && n === 1 && method === 'POST') {
      await U.readJson(req, 4096, ctx.lang);
      const { u } = auth(ctx);
      json(200, { snapshot: snapOf(u.id) }); return;
    }
    if (s0 === 'groups') {
      if (n === 1 && method === 'POST') { json(201, await createGroup(ctx)); return; }
      if (n === 2 && segs[1] === 'join' && method === 'POST') { json(200, await joinGroup(ctx)); return; }
      const gid = segs[1];
      if (n === 2 && method === 'GET') {
        const { u } = auth(ctx);
        const g = getGroup(ctx, gid);
        if (!g.members[u.id] && !g.requests.some((x) => x.userId === u.id)) throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
        json(200, { snapshot: snapOf(u.id), group: V.groupView(store.db, g, u.id) }); return;
      }
      if (n === 2 && method === 'DELETE') { json(200, await deleteGroup(ctx, gid)); return; }
      if (n === 3 && segs[2] === 'leave' && method === 'POST') { json(200, await leaveGroup(ctx, gid)); return; }
      if (n === 3 && segs[2] === 'code' && method === 'POST') { await U.readJson(req, 4096, ctx.lang); json(200, await regenCode(ctx, gid)); return; }
      if (n === 3 && segs[2] === 'settings' && (method === 'POST' || method === 'PATCH' || method === 'PUT')) { json(200, await updateSettings(ctx, gid)); return; }
      if (n === 3 && segs[2] === 'pinned-text' && (method === 'PUT' || method === 'POST')) { json(200, await pinnedText(ctx, gid)); return; }
      if (n === 3 && segs[2] === 'media' && method === 'POST') { json(201, await uploadMedia(ctx, gid)); return; }
      if (n === 4 && segs[2] === 'requests' && segs[3] === 'cancel' && method === 'POST') { json(200, await cancelRequest(ctx, gid)); return; }
      if (n === 5 && segs[2] === 'requests' && method === 'POST') {
        if (segs[4] === 'accept') { json(200, await acceptRequest(ctx, gid, segs[3])); return; }
        if (segs[4] === 'reject') { json(200, await rejectRequest(ctx, gid, segs[3])); return; }
      }
      if (n === 5 && segs[2] === 'members' && method === 'POST') {
        if (segs[4] === 'role') { json(200, await setRole(ctx, gid, segs[3])); return; }
        if (segs[4] === 'mute') { json(200, await toggleMute(ctx, gid, segs[3])); return; }
      }
      if (n === 4 && segs[2] === 'members' && method === 'DELETE') { json(200, await kickMember(ctx, gid, segs[3])); return; }
      if (n === 6 && segs[2] === 'admins' && segs[4] === 'perms' && method === 'POST') { json(200, await togglePerm(ctx, gid, segs[3], segs[5])); return; }
      if (n >= 4 && segs[2] === 'media') {
        const mid = segs[3];
        if (n === 4 && method === 'DELETE') { json(200, await deleteMedia(ctx, gid, mid)); return; }
        if (n === 5 && method === 'POST') {
          if (segs[4] === 'like') { json(200, await toggleLike(ctx, gid, mid)); return; }
          if (segs[4] === 'favorite') { json(200, await toggleFavorite(ctx, gid, mid)); return; }
          if (segs[4] === 'pin') { json(200, await togglePinMedia(ctx, gid, mid)); return; }
          if (segs[4] === 'share') { json(200, await shareMedia(ctx, gid, mid)); return; }
          if (segs[4] === 'comments') { json(201, await addComment(ctx, gid, mid)); return; }
        }
        if (n === 6 && segs[4] === 'comments' && method === 'POST' && segs[5] !== '') { /* fallthrough below */ }
        if (n === 7 && segs[4] === 'comments' && segs[6] === 'pin' && method === 'POST') { json(200, await togglePinComment(ctx, gid, mid, segs[5])); return; }
        if (n === 6 && segs[4] === 'comments' && method === 'DELETE') { json(200, await deleteComment(ctx, gid, mid, segs[5])); return; }
      }
    }
    throw new U.HttpError(404, 'NOT_FOUND', null, ctx.lang);
  }

  return { handle, auth };
}

module.exports = { createApi, MIME_BY_KIND, EXT_MIME, CODE_ALPHABET, PSEUDO_RE };
