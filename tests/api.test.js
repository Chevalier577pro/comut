/* ============================================================
   Comut — tests/api.test.js
   Suite d'intégration du backend (node tests/api.test.js).
   Aucune dépendance : http natif + fetch natif (Node ≥ 18).
   ============================================================ */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert');
const { createComutServer } = require('../server/index.js');
const { TelegramStorage } = require('../server/telegram.js');

const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/* ---------- Faux serveur Telegram Bot API (pour les tests du stockage distant) ---------- */
function parseMultipartRaw(raw, boundary) {
  const out = [];
  const marker = Buffer.from('--' + boundary);
  let pos = raw.indexOf(marker);
  while (pos >= 0) {
    const start = pos + marker.length;
    if (raw.subarray(start, start + 2).toString('latin1') === '--') break;
    const next = raw.indexOf(marker, start);
    if (next < 0) break;
    const part = raw.subarray(start + 2, next - 2);
    const sep = part.indexOf('\r\n\r\n');
    if (sep >= 0) out.push({ head: part.subarray(0, sep).toString('utf8'), body: Buffer.from(part.subarray(sep + 4)) });
    pos = next;
  }
  return out;
}

function startFakeTelegram() {
  const files = new Map();     // file_id -> Buffer
  const messages = new Map();  // message_id -> { fileId, chatId }
  const stats = { sent: [], deleted: [], getFileCalls: 0, fileDownloads: 0, modes: [] };
  let mode = 'ok';
  let seq = 0;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const p = req.url.split('?')[0];
    const send = (obj, code, extra) => { res.writeHead(code || 200, Object.assign({ 'Content-Type': 'application/json' }, extra || {})); res.end(JSON.stringify(obj)); };
    if (p.startsWith('/file/bot')) {
      const m = /^\/file\/botTESTTOKEN\/documents\/(file_\d+)\.bin$/.exec(p);
      if (!m || !files.has(m[1])) return send({ ok: false, error_code: 404, description: 'Not Found' }, 404);
      stats.fileDownloads++;
      const buf = files.get(m[1]);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': buf.length });
      res.end(buf);
      return;
    }
    if (!p.startsWith('/botTESTTOKEN/')) return send({ ok: false, error_code: 401, description: 'Unauthorized' }, 401);
    const method = p.replace('/botTESTTOKEN/', '');
    if (method === 'sendDocument') {
      if (mode === 'fail') return send({ ok: false, error_code: 403, description: 'Forbidden: bot is not a member of the channel chat' }, 403);
      const ct = req.headers['content-type'] || '';
      const bm = /boundary=(.+)$/.exec(ct);
      if (!bm) return send({ ok: false, error_code: 400, description: 'Bad Request: no multipart boundary' }, 400);
      const parts = parseMultipartRaw(raw, bm[1]);
      let chatId = '', caption = '', doc = null, fileName = '', mime = '';
      for (const part of parts) {
        const nm = /name="([^"]+)"/.exec(part.head);
        if (!nm) continue;
        if (nm[1] === 'chat_id') chatId = part.body.toString('utf8');
        else if (nm[1] === 'caption') caption = part.body.toString('utf8');
        else if (nm[1] === 'document') {
          const fm = /filename="([^"]*)"/.exec(part.head);
          fileName = fm ? fm[1] : '';
          const mm = /Content-Type:\s*([^\r\n]+)/i.exec(part.head);
          mime = mm ? mm[1].trim() : '';
          doc = part.body;
        }
      }
      if (!chatId || !doc) return send({ ok: false, error_code: 400, description: 'Bad Request: chat_id/document missing' }, 400);
      const n = ++seq;
      const messageId = 5000 + n;
      const fileId = 'file_' + n;
      files.set(fileId, doc);
      messages.set(messageId, { fileId, chatId });
      const msg = { message_id: messageId, chat: { id: Number(chatId) || 0, type: 'channel' }, caption, document: { file_id: fileId, file_name: fileName, mime_type: mime, file_size: doc.length } };
      stats.sent.push({ messageId, chatId, caption, fileName, mime, len: doc.length, fileId });
      return send({ ok: true, result: msg });
    }
    if (method === 'getMe') return send({ ok: true, result: { id: 42, is_bot: true, username: 'comut_test_bot', first_name: 'Comut' } });
    if (method === 'getChat') return send({ ok: true, result: { id: -100123, title: 'Comut Test', type: 'channel' } });
    if (method === 'getFile') {
      stats.getFileCalls++;
      let b = {};
      try { b = JSON.parse(raw.toString('utf8') || '{}'); } catch (e) { b = {}; }
      if (!files.has(b.file_id)) return send({ ok: false, error_code: 400, description: 'Bad Request: invalid file_id' }, 400);
      return send({ ok: true, result: { file_id: b.file_id, file_size: files.get(b.file_id).length, file_path: 'documents/' + b.file_id + '.bin' } });
    }
    if (method === 'deleteMessage') {
      let b = {};
      try { b = JSON.parse(raw.toString('utf8') || '{}'); } catch (e) { b = {}; }
      const msg = messages.get(b.message_id);
      if (!msg) return send({ ok: false, error_code: 400, description: 'Bad Request: message to delete not found' }, 400);
      messages.delete(b.message_id);
      files.delete(msg.fileId);
      stats.deleted.push(b.message_id);
      return send({ ok: true, result: true });
    }
    return send({ ok: false, error_code: 404, description: 'Not Found: ' + method }, 404);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        base: 'http://127.0.0.1:' + addr.port,
        files, messages, stats,
        setMode(m) { mode = m; },
        close() { return new Promise((r) => server.close(() => r())); }
      });
    });
  });
}

let passed = 0;
let failed = 0;
const failures = [];
function test(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') return r.then(() => { passed++; console.log('PASS ' + name); }, (e) => { failed++; failures.push(name + ' :: ' + (e && e.stack || e)); console.log('FAIL ' + name + ' :: ' + (e && e.message || e)); });
    passed++; console.log('PASS ' + name);
  } catch (e) {
    failed++; failures.push(name + ' :: ' + (e && e.stack || e));
    console.log('FAIL ' + name + ' :: ' + (e && e.message || e));
  }
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'comut-api-test-'));
  const inst = createComutServer({ dataDir, log: false, allowOrigins: ['*'], trustProxy: false });
  const addr = await inst.listen(0, '127.0.0.1');
  const base = 'http://127.0.0.1:' + addr.port;

  const req = async (method, p, opts) => {
    opts = opts || {};
    const headers = Object.assign({}, opts.headers || {});
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
    let body;
    if (opts.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.json); }
    else if (opts.raw !== undefined) body = opts.raw;
    if (opts.lang) headers['X-Lang'] = opts.lang;
    const res = await fetch(base + p, { method, headers, body, redirect: 'manual' });
    const ct = res.headers.get('content-type') || '';
    let data = null;
    if (ct.includes('application/json')) { try { data = await res.json(); } catch (e) { data = null; } }
    else if (!opts.binary) data = Buffer.from(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, data, res };
  };

  try {
    /* ---------- Santé & statique ---------- */
    await test('health endpoint', async () => {
      const r = await req('GET', '/api/health');
      assert.equal(r.status, 200); assert.equal(r.data.ok, true);
    });
    await test('static: index served, server files blocked', async () => {
      const a = await req('GET', '/');
      assert.equal(a.status, 200); assert.match(a.data.toString(), /Comut/);
      const b = await req('GET', '/server/index.js'); assert.equal(b.status, 404);
      const c = await req('GET', '/.git/config'); assert.equal(c.status, 404);
      const d = await req('GET', '/js/core.js'); assert.equal(d.status, 200);
      assert.match(d.headers.get('content-type'), /javascript/);
    });
    await test('CORS preflight + headers', async () => {
      const r = await fetch(base + '/api/health', { method: 'OPTIONS', headers: { Origin: 'https://example.org', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
      assert.equal(r.status, 204);
      assert.equal(r.headers.get('access-control-allow-origin'), 'https://example.org');
      assert.match(r.headers.get('access-control-allow-headers'), /Authorization/);
    });

    /* ---------- Inscription / connexion ---------- */
    let alice, bob, carol;
    await test('signup validation (pseudo, reserved, password)', async () => {
      assert.equal((await req('POST', '/api/auth/signup', { json: { pseudo: 'ab', password: 'longenough1' } })).status, 400);
      assert.equal((await req('POST', '/api/auth/signup', { json: { pseudo: 'admin', password: 'longenough1' } })).data.error, 'PSEUDO_RESERVED');
      const r = await req('POST', '/api/auth/signup', { json: { pseudo: 'Alice', password: 'short' } });
      assert.equal(r.status, 400); assert.equal(r.data.error, 'PASS_SHORT');
    });
    await test('signup Alice → token + empty snapshot', async () => {
      const r = await req('POST', '/api/auth/signup', { json: { pseudo: 'Alice', password: 'alicepass1', lang: 'fr' } });
      assert.equal(r.status, 201);
      assert.match(r.data.token, /^[a-f0-9]{64}$/);
      assert.equal(r.data.snapshot.user.name, 'Alice');
      assert.deepEqual(r.data.snapshot.groups, []);
      alice = r.data.token;
    });
    await test('signup duplicate (case-insensitive) → 409 PSEUDO_TAKEN', async () => {
      const r = await req('POST', '/api/auth/signup', { json: { pseudo: 'alice', password: 'whatever123' } });
      assert.equal(r.status, 409); assert.equal(r.data.error, 'PSEUDO_TAKEN');
    });
    await test('login: wrong password 401 localized, good → token', async () => {
      const bad = await req('POST', '/api/auth/login', { json: { pseudo: 'Alice', password: 'nope-nope' }, lang: 'de' });
      assert.equal(bad.status, 401); assert.equal(bad.data.error, 'BAD_CREDENTIALS'); assert.match(bad.data.message, /falsch/);
      const ok = await req('POST', '/api/auth/login', { json: { pseudo: 'alice', password: 'alicepass1' } });
      assert.equal(ok.status, 200); assert.match(ok.data.token, /^[a-f0-9]{64}$/);
    });
    await test('me without token → 401', async () => {
      assert.equal((await req('GET', '/api/me')).status, 401);
      assert.equal((await req('GET', '/api/me', { token: 'a'.repeat(64) })).status, 401);
    });
    await test('signup Bob & Carol', async () => {
      const b = await req('POST', '/api/auth/signup', { json: { pseudo: 'Bob', password: 'bobpass123' } });
      const c = await req('POST', '/api/auth/signup', { json: { pseudo: 'Carol', password: 'carolpass1' } });
      assert.equal(b.status, 201); assert.equal(c.status, 201);
      bob = b.data.token; carol = c.data.token;
    });

    /* ---------- Groupes ---------- */
    let gid, code;
    await test('create group: owner, valid 9-char code', async () => {
      const r = await req('POST', '/api/groups', { token: alice, json: { name: 'Les Copains', emoji: '🏕️' } });
      assert.equal(r.status, 201);
      const g = r.data.snapshot.groups[0];
      assert.equal(g.name, 'Les Copains'); assert.equal(g.myRole, 'owner'); assert.equal(g.owner, 'Alice');
      assert.match(g.code, /^[A-Z0-9]{4}-[A-Z0-9]{5}$/);
      assert.equal(g.members.length, 1); assert.equal(g.downloadEnabled, true); assert.equal(g.approval, true);
      gid = g.id; code = g.code;
    });
    await test('join: invalid code 400, unknown 404, valid Bob → pending', async () => {
      assert.equal((await req('POST', '/api/groups/join', { token: bob, json: { code: 'ABC' } })).data.error, 'CODE_INVALID');
      assert.equal((await req('POST', '/api/groups/join', { token: bob, json: { code: 'ZZZZ-ZZZZZ' } })).data.error, 'CODE_NOT_FOUND');
      const r = await req('POST', '/api/groups/join', { token: bob, json: { code: code.toLowerCase() } });
      assert.equal(r.status, 200); assert.equal(r.data.pending, true);
      const g = r.data.snapshot.groups[0];
      assert.equal(g.isMember, false); assert.equal(g.pendingMine, true); assert.equal(g.code, '');
      assert.equal(g.media.length, 0); assert.equal(g.requests.length, 1); assert.equal(g.requests[0].name, 'Bob'); assert.equal(g.requests[0].mine, true);
    });
    await test('pending user cannot read group media/members or upload', async () => {
      const r = await req('GET', '/api/groups/' + gid, { token: bob });
      assert.equal(r.status, 200); assert.equal(r.data.group.isMember, false); assert.equal(r.data.group.media.length, 0);
      assert.equal((await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=x', { token: bob, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } })).status, 403);
      assert.equal((await req('POST', '/api/groups/' + gid + '/leave', { token: bob })).status, 403);
    });
    await test('owner sees request; Bob cannot accept; owner accepts → Bob member', async () => {
      const a = await req('GET', '/api/me', { token: alice });
      assert.equal(a.data.snapshot.groups[0].requests.length, 1);
      assert.equal((await req('POST', '/api/groups/' + gid + '/requests/Bob/accept', { token: bob })).status, 403);
      const acc = await req('POST', '/api/groups/' + gid + '/requests/Bob/accept', { token: alice });
      assert.equal(acc.status, 200); assert.equal(acc.data.snapshot.groups[0].requests.length, 0); assert.equal(acc.data.snapshot.groups[0].members.length, 2);
      const b = await req('GET', '/api/me', { token: bob });
      const g = b.data.snapshot.groups[0];
      assert.equal(g.isMember, true); assert.equal(g.myRole, 'member'); assert.equal(g.code, code); assert.equal(g.members.length, 2);
    });
    await test('reject request removes pending list', async () => {
      await req('POST', '/api/groups/join', { token: carol, json: { code } });
      const a = await req('GET', '/api/me', { token: alice });
      assert.equal(a.data.snapshot.groups[0].requests.length, 1);
      const rej = await req('POST', '/api/groups/' + gid + '/requests/Carol/reject', { token: alice });
      assert.equal(rej.status, 200); assert.equal(rej.data.snapshot.groups[0].requests.length, 0);
      const c = await req('GET', '/api/me', { token: carol });
      assert.equal(c.data.snapshot.groups.length, 0);
    });
    await test('requester can cancel their own pending request; other user cannot', async () => {
      await req('POST', '/api/groups/join', { token: carol, json: { code } });
      await req('POST', '/api/groups/' + gid + '/requests/cancel', { token: bob });
      const mid = await req('GET', '/api/groups/' + gid, { token: alice });
      assert.equal(mid.data.group.requests.length, 1);
      const r = await req('POST', '/api/groups/' + gid + '/requests/cancel', { token: carol });
      assert.equal(r.status, 200); assert.equal(r.data.snapshot.groups.length, 0);
      const a = await req('GET', '/api/me', { token: alice });
      assert.equal(a.data.snapshot.groups[0].requests.length, 0);
    });

    /* ---------- Upload & fichiers ---------- */
    let photoId, musicId;
    await test('member can upload (201); muted member cannot upload (403 MUTED)', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=Test', { token: bob, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } });
      assert.equal(r.status, 201); assert.ok(r.data.mediaId);
      const mute = await req('POST', '/api/groups/' + gid + '/members/Bob/mute', { token: alice });
      assert.equal(mute.status, 200);
      r = await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=Test', { token: bob, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } });
      assert.equal(r.status, 403); assert.equal(r.data.error, 'MUTED');
      const unmute = await req('POST', '/api/groups/' + gid + '/members/Bob/mute', { token: alice });
      assert.equal(unmute.status, 200);
    });
    await test('upload validation: bad kind, empty title, wrong type, fake png, empty body', async () => {
      assert.equal((await req('POST', '/api/groups/' + gid + '/media?kind=zip&title=x', { token: alice, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } })).status, 400);
      assert.equal((await req('POST', '/api/groups/' + gid + '/media?kind=photo', { token: alice, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } })).data.error, 'TITLE_REQUIRED');
      assert.equal((await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=x', { token: alice, raw: PNG_1x1, headers: { 'Content-Type': 'application/pdf' } })).status, 415);
      const fake = await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=x', { token: alice, raw: Buffer.from('not a real image at all'), headers: { 'Content-Type': 'image/png' } });
      assert.equal(fake.status, 415); assert.equal(fake.data.error, 'FILE_TYPE');
      const empty = await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=x', { token: alice, raw: Buffer.alloc(0), headers: { 'Content-Type': 'image/png' } });
      assert.equal(empty.status, 400); assert.equal(empty.data.error, 'FILE_EMPTY');
    });
    await test('owner uploads real PNG → media with file url/size', async () => {
      const r = await req('POST', '/api/groups/' + gid + '/media?kind=photo&title=' + encodeURIComponent('Coucher de soleil') + '&desc=Montagne&name=soleil.png', { token: alice, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } });
      assert.equal(r.status, 201);
      const g = r.data.snapshot.groups[0];
      const m = g.media[0];
      assert.equal(m.title, 'Coucher de soleil'); assert.equal(m.kind, 'photo'); assert.equal(m.author, 'Alice');
      assert.equal(m.file.name, 'soleil.png'); assert.equal(m.file.mime, 'image/png'); assert.equal(m.file.size, PNG_1x1.length);
      assert.match(m.file.url, /^\/api\/media\/g_[a-f0-9]+\/m_[a-f0-9]+\/file\?k=[a-f0-9]{32}$/);
      photoId = m.id;
    });
    await test('demo upload (music, no body) works', async () => {
      const r = await req('POST', '/api/groups/' + gid + '/media?kind=music&title=Basses%20nocturnes&demo=1', { token: alice });
      assert.equal(r.status, 201);
      const m = r.data.snapshot.groups[0].media.find((x) => x.id === r.data.mediaId);
      assert.equal(m.kind, 'music'); assert.equal(m.file, null);
      musicId = m.id;
    });
    await test('media file: auth required, key checked, bytes + Range + HEAD', async () => {
      const b = await req('GET', '/api/me', { token: bob });
      const m = b.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      const url = m.file.url;
      assert.equal((await req('GET', url)).status, 401);
      assert.equal((await req('GET', url.replace(/k=[a-f0-9]+/, 'k=' + '0'.repeat(32)), { token: bob })).status, 404);
      const full = await req('GET', url, { token: bob, binary: true });
      assert.equal(full.status, 200); assert.equal(full.headers.get('content-type'), 'image/png');
      assert.equal(full.headers.get('accept-ranges'), 'bytes');
      const buf = Buffer.from(await full.res.arrayBuffer());
      assert.ok(buf.equals(PNG_1x1));
      const part = await req('GET', url, { token: bob, headers: { Range: 'bytes=0-9' }, binary: true });
      assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 0-9/' + PNG_1x1.length);
      assert.ok(Buffer.from(await part.res.arrayBuffer()).equals(PNG_1x1.subarray(0, 10)));
      const tail = await req('GET', url, { token: bob, headers: { Range: 'bytes=-5' }, binary: true });
      assert.equal(tail.status, 206); assert.ok(Buffer.from(await tail.res.arrayBuffer()).equals(PNG_1x1.subarray(-5)));
      const bad = await req('GET', url, { token: bob, headers: { Range: 'bytes=9999-' }, binary: true });
      assert.equal(bad.status, 416);
      const head = await req('HEAD', url, { token: bob, binary: true });
      assert.equal(head.status, 200); assert.equal(Number(head.headers.get('content-length')), PNG_1x1.length);
    });
    await test('download enabled by default (?dl=1 + token query → attachment); disabling blocks download but not streaming', async () => {
      const b = await req('GET', '/api/me', { token: bob });
      const m = b.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      const url = m.file.url;
      const dl = await req('GET', url + '&dl=1&t=' + bob, { binary: true });
      assert.equal(dl.status, 200); assert.match(dl.headers.get('content-disposition'), /^attachment; filename="soleil.png"/);
      const own = await req('GET', '/' + url.replace(/^\//, '') + '&dl=1', { token: alice });
      assert.equal(own.status, 200);
      async function off() {
        const r = await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { downloadEnabled: false } });
        assert.equal(r.data.snapshot.groups[0].downloadEnabled, false);
      }
      await off();
      const blocked = await req('GET', url + '&dl=1&t=' + bob, { lang: 'en' });
      assert.equal(blocked.status, 403); assert.equal(blocked.data.error, 'DOWNLOAD_OFF'); assert.match(blocked.data.message, /disabled by the owner/);
      const stream = await req('GET', url, { token: bob, binary: true });
      assert.equal(stream.status, 200);
      const on = await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { downloadEnabled: true } });
      assert.equal(on.data.snapshot.groups[0].downloadEnabled, true);
    });
    await test('non-owner cannot change settings', async () => {
      const r = await req('POST', '/api/groups/' + gid + '/settings', { token: bob, json: { downloadEnabled: false } });
      assert.equal(r.status, 403);
    });

    /* ---------- Likes, favoris, épingles, commentaires ---------- */
    await test('likes toggle with count', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/like', { token: bob });
      let m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.likes, 1); assert.equal(m.liked, true);
      r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/like', { token: bob });
      m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.likes, 0); assert.equal(m.liked, false);
    });
    await test('favorites are per user', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/favorite', { token: alice });
      let m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.favorite, true); assert.ok(m.favAt > 0);
      r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/favorite', { token: bob });
      m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.favorite, true);
      r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/favorite', { token: alice });
      m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.favorite, false);
      const b = await req('GET', '/api/me', { token: bob });
      assert.equal(b.data.snapshot.groups[0].media.find((x) => x.id === photoId).favorite, true);
    });
    await test('comments: add, pin (owner), member cannot pin, pin media reserved', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments', { token: bob, json: { text: 'Trop belle cette lumière !' } });
      assert.equal(r.status, 201);
      let m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.comments.length, 1); assert.equal(m.comments[0].name, 'Bob'); assert.equal(m.comments[0].pinned, false);
      const cid = m.comments[0].id;
      assert.equal((await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments/' + cid + '/pin', { token: bob })).status, 403);
      assert.equal((await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/pin', { token: bob })).status, 403);
      assert.equal((await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments', { token: bob, json: { text: '   ' } })).data.error, 'TEXT_EMPTY');
      assert.equal((await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments', { token: bob, json: { text: 'x'.repeat(501) } })).data.error, 'TEXT_TOO_LONG');
      r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments/' + cid + '/pin', { token: alice });
      m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.comments[0].pinned, true);
      r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/pin', { token: alice });
      m = r.data.snapshot.groups[0].media.find((x) => x.id === photoId);
      assert.equal(m.pinned, true); assert.ok(m.pinnedAt > 0);
    });

    /* ---------- Admin : permissions ---------- */
    await test('owner promotes Bob → admin with default perms', async () => {
      const r = await req('POST', '/api/groups/' + gid + '/members/Bob/role', { token: alice, json: { role: 'admin' } });
      assert.equal(r.status, 200);
      const mem = r.data.snapshot.groups[0].members.find((m) => m.name === 'Bob');
      assert.equal(mem.role, 'admin'); assert.equal(mem.perms.media, true); assert.equal(mem.perms.members, true); assert.equal(mem.perms.group, false);
    });
    await test('admin with media perm can pin; perm removed → 403; admin can accept requests with members perm', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/media/' + musicId + '/pin', { token: bob });
      assert.equal(r.status, 200);
      assert.equal(r.data.snapshot.groups[0].media.find((x) => x.id === musicId).pinned, true);
      r = await req('POST', '/api/groups/' + gid + '/admins/Bob/perms/media', { token: bob });
      assert.equal(r.status, 403);
      r = await req('POST', '/api/groups/' + gid + '/admins/Bob/perms/media', { token: alice });
      const mem = r.data.snapshot.groups[0].members.find((m) => m.name === 'Bob');
      assert.equal(mem.perms.media, false);
      assert.equal((await req('POST', '/api/groups/' + gid + '/media/' + musicId + '/pin', { token: bob })).status, 403);
      // members perm toujours actif → Bob accepte Carol
      await req('POST', '/api/groups/join', { token: carol, json: { code } });
      const acc = await req('POST', '/api/groups/' + gid + '/requests/Carol/accept', { token: bob });
      assert.equal(acc.status, 200); assert.equal(acc.data.snapshot.groups[0].members.length, 3);
      // remettre media à Bob pour la suite
      await req('POST', '/api/groups/' + gid + '/admins/Bob/perms/media', { token: alice });
    });
    await test('mute → comments blocked with MUTED, unmute works; member cannot comment when disabled', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/members/Bob/mute', { token: alice });
      assert.equal(r.data.snapshot.groups[0].members.find((m) => m.name === 'Bob').muted, true);
      const blocked = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments', { token: bob, json: { text: 'Coucou' }, lang: 'fr' });
      assert.equal(blocked.status, 403); assert.equal(blocked.data.error, 'MUTED');
      r = await req('POST', '/api/groups/' + gid + '/members/Bob/mute', { token: alice });
      assert.equal(r.data.snapshot.groups[0].members.find((m) => m.name === 'Bob').muted, false);
      r = await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { commentsEnabled: false } });
      assert.equal(r.data.snapshot.groups[0].commentsEnabled, false);
      const off = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/comments', { token: carol, json: { text: 'Coucou' } });
      assert.equal(off.status, 403); assert.equal(off.data.error, 'COMMENTS_OFF');
      await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { commentsEnabled: true } });
    });
    await test('share toggle: enabled increments shares, disabled → 403 SHARE_OFF', async () => {
      let r = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/share', { token: carol });
      assert.equal(r.status, 200); assert.equal(r.data.snapshot.groups[0].media.find((x) => x.id === photoId).shares, 1);
      await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { shareEnabled: false } });
      const off = await req('POST', '/api/groups/' + gid + '/media/' + photoId + '/share', { token: carol });
      assert.equal(off.status, 403); assert.equal(off.data.error, 'SHARE_OFF');
      await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { shareEnabled: true } });
    });
    await test('pinned text: admin with media perm sets (author tracked); plain member refused; clear works', async () => {
      assert.equal((await req('PUT', '/api/groups/' + gid + '/pinned-text', { token: carol, json: { text: 'Salut' } })).status, 403);
      let r = await req('PUT', '/api/groups/' + gid + '/pinned-text', { token: bob, json: { text: 'Bienvenue dans le groupe !' } });
      let g = r.data.snapshot.groups[0];
      assert.equal(g.pinnedText, 'Bienvenue dans le groupe !'); assert.equal(g.pinnedTextBy, 'Bob');
      r = await req('PUT', '/api/groups/' + gid + '/pinned-text', { token: alice, json: { text: '' } });
      g = r.data.snapshot.groups[0];
      assert.equal(g.pinnedText, ''); assert.equal(g.pinnedTextBy, '');
    });

    /* ---------- Owner : approbation, exclusion, code, départ, suppression ---------- */
    await test('approval off → direct join; kick removes member and access', async () => {
      const r = await req('POST', '/api/groups/' + gid + '/settings', { token: alice, json: { approval: false } });
      assert.equal(r.data.snapshot.groups[0].approval, false);
      // Carol est membre : on la retire puis elle rejoint directement
      const kicked = await req('DELETE', '/api/groups/' + gid + '/members/Carol', { token: alice });
      assert.equal(kicked.status, 200); assert.equal(kicked.data.snapshot.groups[0].members.some((m) => m.name === 'Carol'), false);
      const c = await req('GET', '/api/me', { token: carol });
      assert.equal(c.data.snapshot.groups.length, 0);
      assert.equal((await req('GET', '/api/groups/' + gid, { token: carol })).status, 404);
      const rejoin = await req('POST', '/api/groups/join', { token: carol, json: { code } });
      assert.equal(rejoin.status, 200); assert.equal(rejoin.data.pending, false);
      const cg = rejoin.data.snapshot.groups[0];
      assert.equal(cg.isMember, true); assert.equal(cg.myRole, 'member');
      // owner ne peut pas être exclu / rétrogradé
      assert.equal((await req('DELETE', '/api/groups/' + gid + '/members/Alice', { token: alice })).status, 403);
      assert.equal((await req('POST', '/api/groups/' + gid + '/members/Alice/role', { token: alice, json: { role: 'member' } })).status, 403);
    });
    await test('leave: Bob leaves; regen code invalidates old one; owner leaves → ownership transferred to admin', async () => {
      const lv = await req('POST', '/api/groups/' + gid + '/leave', { token: bob });
      assert.equal(lv.status, 200); assert.equal(lv.data.snapshot.groups.length, 0);
      const rg = await req('POST', '/api/groups/' + gid + '/code', { token: alice, json: {} });
      assert.equal(rg.status, 200); assert.notEqual(rg.data.code, code); assert.match(rg.data.code, /^[A-Z0-9]{4}-[A-Z0-9]{5}$/);
      const old = await req('POST', '/api/groups/join', { token: bob, json: { code } });
      assert.equal(old.status, 404);
      const neu = await req('POST', '/api/groups/join', { token: bob, json: { code: rg.data.code } });
      assert.equal(neu.status, 200); assert.equal(neu.data.pending, false);
      code = rg.data.code;
      // Bob redevient admin, puis l'owner Alice s'en va : Bob devient owner.
      const up = await req('POST', '/api/groups/' + gid + '/members/Bob/role', { token: alice, json: { role: 'admin' } });
      assert.equal(up.status, 200);
      const bye = await req('POST', '/api/groups/' + gid + '/leave', { token: alice });
      assert.equal(bye.status, 200); assert.equal(bye.data.deleted, false); assert.equal(bye.data.snapshot.groups.length, 0);
      const b = await req('GET', '/api/me', { token: bob });
      const g = b.data.snapshot.groups[0];
      assert.equal(g.owner, 'Bob'); assert.equal(g.myRole, 'owner'); assert.equal(g.members.some((m) => m.name === 'Alice'), false);
      assert.equal((await req('POST', '/api/groups/' + gid + '/code', { token: bob, json: {} })).status, 200);
    });
    await test('last owner leaves solo group → group + files deleted', async () => {
      const cg = await req('POST', '/api/groups', { token: carol, json: { name: 'Solo' } });
      assert.equal(cg.status, 201);
      const soloId = cg.data.snapshot.groups.find((g) => g.name === 'Solo').id;
      const up = await req('POST', '/api/groups/' + soloId + '/media?kind=photo&title=Seul', { token: carol, raw: PNG_1x1, headers: { 'Content-Type': 'image/png' } });
      assert.equal(up.status, 201);
      assert.ok(fs.existsSync(path.join(dataDir, 'media', soloId)));
      const bye = await req('POST', '/api/groups/' + soloId + '/leave', { token: carol });
      assert.equal(bye.status, 200); assert.equal(bye.data.deleted, true);
      assert.equal(bye.data.snapshot.groups.some((g) => g.name === 'Solo'), false);
      assert.ok(!fs.existsSync(path.join(dataDir, 'media', soloId)));
    });

    /* ---------- Profil ---------- */
    let avatarUrl;
    await test('profile: update pseudo/bio/status + photo data URL → avatar file served publicly', async () => {
      const dataUrl = 'data:image/png;base64,' + PNG_1x1.toString('base64');
      const r = await req('PUT', '/api/me', { token: bob, json: { pseudo: 'Bob2', emoji: '🦊', color: 'g6', bio: 'Salut moi', status: 'En ligne', photo: dataUrl, lang: 'en' } });
      assert.equal(r.status, 200);
      const u = r.data.snapshot.user;
      assert.equal(u.name, 'Bob2'); assert.equal(u.emoji, '🦊'); assert.equal(u.color, 'g6'); assert.equal(u.bio, 'Salut moi');
      assert.match(u.photo, /^\/api\/avatars\/u_[a-f0-9]+\.png\?v=\d+$/);
      avatarUrl = u.photo;
      const av = await req('GET', avatarUrl, { binary: true });
      assert.equal(av.status, 200); assert.equal(av.headers.get('content-type'), 'image/png');
      assert.ok(Buffer.from(await av.res.arrayBuffer()).equals(PNG_1x1));
      // login avec le nouveau pseudo, ancien pseudo libéré
      assert.equal((await req('POST', '/api/auth/login', { json: { pseudo: 'Bob2', password: 'bobpass123' } })).status, 200);
      assert.equal((await req('POST', '/api/auth/login', { json: { pseudo: 'Bob', password: 'bobpass123' } })).status, 401);
    });
    await test('profile: photo validation (bad mime, fake bytes, too big) & removal', async () => {
      const badMime = await req('PUT', '/api/me', { token: bob, json: { pseudo: 'Bob2', emoji: '🦊', color: 'g6', bio: '', status: '', photo: 'data:image/svg+xml;base64,PHN2Zz4=' } });
      assert.equal(badMime.status, 400);
      const fake = await req('PUT', '/api/me', { token: bob, json: { pseudo: 'Bob2', emoji: '🦊', color: 'g6', bio: '', status: '', photo: 'data:image/png;base64,' + Buffer.from('nope-nope-nope').toString('base64') } });
      assert.equal(fake.status, 415);
      const huge = await req('PUT', '/api/me', { token: bob, json: { pseudo: 'Bob2', emoji: '🦊', color: 'g6', bio: '', status: '', photo: 'data:image/png;base64,' + Buffer.concat([PNG_1x1, Buffer.alloc(1600000)]).toString('base64') } });
      assert.equal(huge.status, 413);
      const rm = await req('PUT', '/api/me', { token: bob, json: { pseudo: 'Bob2', emoji: '🦊', color: 'g6', bio: 'Salut moi', status: 'En ligne', photo: '' } });
      assert.equal(rm.status, 200); assert.equal(rm.data.snapshot.user.photo, '');
      assert.equal((await req('GET', avatarUrl, { binary: true })).status, 404);
      const taken = await req('PUT', '/api/me', { token: bob, json: { pseudo: 'Alice', emoji: '🦊', color: 'g6', bio: '', status: '', photo: '' } });
      assert.equal(taken.status, 409);
    });

    /* ---------- Suppression, logout, limites ---------- */
    await test('delete group: non-owner 403; owner deletes → group + media files gone', async () => {
      assert.equal((await req('DELETE', '/api/groups/' + gid, { token: alice })).status, 403);
      const r = await req('DELETE', '/api/groups/' + gid, { token: bob });
      assert.equal(r.status, 200); assert.equal(r.data.snapshot.groups.length, 0);
      const a = await req('GET', '/api/me', { token: alice });
      assert.equal(a.data.snapshot.groups.length, 0);
      const files = fs.existsSync(path.join(dataDir, 'media')) ? fs.readdirSync(path.join(dataDir, 'media')) : [];
      assert.ok(!files.includes(gid));
    });
    await test('logout invalidates token; old session gone after reload of store', async () => {
      const lo = await req('POST', '/api/auth/logout', { token: carol });
      assert.equal(lo.status, 200);
      assert.equal((await req('GET', '/api/me', { token: carol })).status, 401);
      // persistance : db.json contient les comptes
      const db = JSON.parse(fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8'));
      assert.equal(Object.keys(db.users).length, 3);
      assert.ok(Object.keys(db.groups).length === 0);
    });
    await test('rate limit on login attempts → 429 RATE_LIMITED', async () => {
      let last = null;
      for (let i = 0; i < 13; i++) last = await req('POST', '/api/auth/login', { json: { pseudo: 'Alice', password: 'wrongwrong' } });
      assert.equal(last.status, 429); assert.equal(last.data.error, 'RATE_LIMITED');
    });

    /* ---------- Limite de taille (serveur séparé, 300 octets) ---------- */
    await test('max upload size enforced (413 FILE_TOO_LARGE) + no temp leftover', async () => {
      const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'comut-api-small-'));
      const small = createComutServer({ dataDir: dir2, log: false, maxUploadBytes: 300, allowOrigins: ['*'] });
      const a2 = await small.listen(0, '127.0.0.1');
      const base2 = 'http://127.0.0.1:' + a2.port;
      try {
        const post = (p, body, token, headers) => fetch(base2 + p, { method: 'POST', headers: Object.assign({ Authorization: 'Bearer ' + token }, headers || {}), body });
        const su = await (await post('/api/auth/signup', JSON.stringify({ pseudo: 'Petit', password: 'petitpass1' }), '', { 'Content-Type': 'application/json' })).json();
        const gr = await (await post('/api/groups', JSON.stringify({ name: 'Mini' }), su.token, { 'Content-Type': 'application/json' })).json();
        const gid2 = gr.snapshot.groups[0].id;
        const r = await post('/api/groups/' + gid2 + '/media?kind=photo&title=Gros', Buffer.concat([PNG_1x1, Buffer.alloc(400)]), su.token, { 'Content-Type': 'image/png' });
        assert.equal(r.status, 413);
        const j = await r.json(); assert.equal(j.error, 'FILE_TOO_LARGE'); assert.match(j.message, /0 Mo|max/);
        const files = fs.existsSync(path.join(dir2, 'media', gid2)) ? fs.readdirSync(path.join(dir2, 'media', gid2)) : [];
        assert.deepEqual(files, []);
        const okSmall = await post('/api/groups/' + gid2 + '/media?kind=photo&title=Petit', PNG_1x1, su.token, { 'Content-Type': 'image/png' });
        assert.equal(okSmall.status, 201);
      } finally { await small.close(); }
    });

    /* ---------- Stockage distant : Telegram (faux serveur Bot API local) ---------- */
    await test('Telegram storage unit: découpage en parties, cache, intégrité SHA-256, jeton jamais exposé', async () => {
      const fake = await startFakeTelegram();
      try {
        const tgs = new TelegramStorage({ token: 'TESTTOKEN', chatId: '-100777', apiRoot: fake.base, partBytes: 64 });
        const info = await tgs.check();
        assert.equal(info.bot, '@comut_test_bot'); assert.equal(info.chat, 'Comut Test'); assert.equal(info.type, 'channel');
        const data = Buffer.alloc(200);
        for (let i = 0; i < 200; i++) data[i] = (i * 37) & 255;
        const entry = await tgs.put(data, { kind: 'video', title: 'Essai', name: 'essai.mp4', ext: 'mp4' });
        assert.equal(entry.driver, 'telegram'); assert.equal(entry.total, 200); assert.equal(entry.parts.length, 4);
        assert.equal(entry.parts.reduce((n, p) => n + p.s, 0), 200);
        assert.equal(fake.stats.sent.length, 4);
        assert.equal(fake.stats.sent[0].chatId, '-100777'); assert.equal(fake.stats.sent[0].fileName, 'essai.mp4');
        assert.match(fake.stats.sent[0].caption, /Comut · video · Essai · partie 1\/4/);
        assert.match(fake.stats.sent[3].caption, /partie 4\/4/);
        const back = await tgs.getBuffer(entry);
        assert.ok(back.equals(data));
        // 2e lecture : servie par le cache mémoire (aucun téléchargement supplémentaire)
        const dl = fake.stats.fileDownloads;
        const again = await tgs.getBuffer(entry);
        assert.ok(again.equals(data)); assert.equal(fake.stats.fileDownloads, dl);
        // Intégrité : une partie altérée est refusée
        const firstId = entry.parts[0].f;
        const orig = Buffer.from(fake.files.get(firstId));
        const bad = Buffer.from(orig); bad[0] ^= 0xff; fake.files.set(firstId, bad);
        const tgs2 = new TelegramStorage({ token: 'TESTTOKEN', chatId: '-100777', apiRoot: fake.base, partBytes: 64 });
        await assert.rejects(() => tgs2.getBuffer(entry), /Intégrité du fichier Telegram invalide/);
        fake.files.set(firstId, orig);
        // Suppression des messages
        await tgs.remove(entry);
        assert.equal(fake.stats.deleted.length, 4); assert.equal(fake.files.size, 0);
        // Erreur Telegram : message clair, jeton jamais exposé
        fake.setMode('fail');
        await assert.rejects(() => tgs.put(Buffer.from('x'), { kind: 'test', title: 'x', name: 'x.txt' }), (e) => /Forbidden/.test(e.message) && !/TESTTOKEN/.test(e.message));
        fake.setMode('ok');
        // Configuration incomplète + plafond de taille des parties (limite getFile 20 Mo de l'API Bot)
        assert.throws(() => new TelegramStorage({ token: '', chatId: 'x' }), /TELEGRAM_BOT_TOKEN/);
        assert.throws(() => new TelegramStorage({ token: 'x', chatId: '' }), /TELEGRAM_CHAT_ID/);
        const big = new TelegramStorage({ token: 'x', chatId: 'y', partBytes: 100 * 1048576 });
        assert.equal(big.partBytes, 19 * 1024 * 1024);
      } finally { await fake.close(); }
    });

    await test('Telegram storage + API: health/snapshot, upload multipart, lecture Range/HEAD/304/cache, dl, suppression, panne 502', async () => {
      const fake = await startFakeTelegram();
      const tgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'comut-api-tg-'));
      const tg = new TelegramStorage({ token: 'TESTTOKEN', chatId: '-100123', apiRoot: fake.base, partBytes: 128 });
      const srv = createComutServer({ dataDir: tgDir, log: false, storage: tg, allowOrigins: ['*'] });
      const a = await srv.listen(0, '127.0.0.1');
      const b = 'http://127.0.0.1:' + a.port;
      try {
        const h = await (await fetch(b + '/api/health')).json();
        assert.equal(h.ok, true); assert.equal(h.storage, 'telegram');
        const su = await (await fetch(b + '/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pseudo: 'Tel', password: 'telpass123' }) })).json();
        assert.equal(su.snapshot.storage, 'telegram');
        const t = su.token;
        const auth = { Authorization: 'Bearer ' + t };
        const gr = await (await fetch(b + '/api/groups', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth), body: JSON.stringify({ name: 'Telegram' }) })).json();
        const g2 = gr.snapshot.groups[0].id; assert.equal(gr.snapshot.storage, 'telegram');

        // 1) photo (68 octets → 1 message Telegram), rien sur le disque
        const up1 = await fetch(b + '/api/groups/' + g2 + '/media?kind=photo&title=PhotoTel&name=photo.png', { method: 'POST', headers: Object.assign({ 'Content-Type': 'image/png' }, auth), body: PNG_1x1 });
        assert.equal(up1.status, 201);
        const j1 = await up1.json(); const photoM = j1.mediaId;
        assert.equal(fake.stats.sent.length, 1);
        assert.equal(fake.stats.sent[0].chatId, '-100123'); assert.equal(fake.stats.sent[0].fileName, 'photo.png');
        assert.deepEqual(fs.existsSync(path.join(tgDir, 'media')) ? fs.readdirSync(path.join(tgDir, 'media')) : [], []);
        const rec = srv.store.db.groups[g2].media[photoM];
        assert.equal(rec.remote.driver, 'telegram'); assert.equal(rec.remote.parts.length, 1);
        const snapM = j1.snapshot.groups[0].media.find((x) => x.id === photoM);
        assert.equal(snapM.file.size, PNG_1x1.length);

        // 2) musique 300 octets → 3 parties (parties numérotées dans la légende)
        const long = Buffer.alloc(300);
        for (let i = 0; i < 300; i++) long[i] = (i * 53 + 7) & 255;
        const up2 = await fetch(b + '/api/groups/' + g2 + '/media?kind=music&title=SonTel&name=son.wav', { method: 'POST', headers: Object.assign({ 'Content-Type': 'audio/wav' }, auth), body: long });
        assert.equal(up2.status, 201);
        const j2 = await up2.json(); const musicM = j2.mediaId;
        assert.equal(fake.stats.sent.length, 4);
        assert.match(fake.stats.sent[1].caption, /partie 1\/3/); assert.match(fake.stats.sent[2].caption, /partie 2\/3/); assert.match(fake.stats.sent[3].caption, /partie 3\/3/);
        assert.equal(srv.store.db.groups[g2].media[musicM].remote.parts.length, 3);

        // 3) lecture du fichier (jeton en query, comme les balises <audio>/<video> du front)
        const fm = j2.snapshot.groups[0].media.find((x) => x.id === musicM);
        assert.ok(fm.file.size === 300 && /\/api\/media\//.test(fm.file.url));
        const url = b + fm.file.url + '&t=' + t;
        let r = await fetch(url);
        assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/wav'); assert.equal(r.headers.get('accept-ranges'), 'bytes');
        const etag = r.headers.get('etag'); assert.ok(etag);
        let body = Buffer.from(await r.arrayBuffer()); assert.ok(body.equals(long));

        // 4) Range : 206 + cache (aucun nouveau téléchargement Telegram)
        const dlBefore = fake.stats.fileDownloads;
        r = await fetch(url, { headers: { Range: 'bytes=100-199' } });
        assert.equal(r.status, 206); assert.equal(r.headers.get('content-range'), 'bytes 100-199/300'); assert.equal(r.headers.get('content-length'), '100');
        body = Buffer.from(await r.arrayBuffer()); assert.ok(body.equals(long.subarray(100, 200)));
        assert.equal(fake.stats.fileDownloads, dlBefore);
        r = await fetch(url, { headers: { Range: 'bytes=-50' } });
        assert.equal(r.status, 206); body = Buffer.from(await r.arrayBuffer()); assert.ok(body.equals(long.subarray(250)));
        r = await fetch(url, { headers: { Range: 'bytes=999-1200' } }); assert.equal(r.status, 416);
        // 304 puis HEAD
        r = await fetch(url, { headers: { 'If-None-Match': etag } }); assert.equal(r.status, 304);
        r = await fetch(url, { method: 'HEAD' }); assert.equal(r.status, 200); assert.equal(r.headers.get('content-length'), '300');
        // Téléchargement (?dl=1) avec Content-Disposition
        r = await fetch(url + '&dl=1'); assert.equal(r.status, 200);
        assert.match(r.headers.get('content-disposition') || '', /attachment/); assert.match(r.headers.get('content-disposition') || '', /son\.wav/);
        // Sécurité : sans jeton → 401 ; mauvaise clé → 404
        r = await fetch(b + fm.file.url); assert.equal(r.status, 401);
        r = await fetch(b + fm.file.url.replace(/k=[a-f0-9]+/, 'k=deadbeef') + '&t=' + t); assert.equal(r.status, 404);

        // 5) Suppression d'un média → messages Telegram supprimés
        r = await fetch(b + '/api/groups/' + g2 + '/media/' + musicM, { method: 'DELETE', headers: auth });
        assert.equal(r.status, 200);
        assert.equal(fake.stats.deleted.length, 3);
        r = await fetch(url); assert.equal(r.status, 404);

        // 6) Panne Telegram → 502 STORAGE_ERROR, aucun média ajouté, jeton non exposé
        fake.setMode('fail');
        const mediaBefore = Object.keys(srv.store.db.groups[g2].media).length;
        r = await fetch(b + '/api/groups/' + g2 + '/media?kind=photo&title=Panne&name=p.png', { method: 'POST', headers: Object.assign({ 'Content-Type': 'image/png' }, auth), body: PNG_1x1 });
        assert.equal(r.status, 502);
        const jf = await r.json(); assert.equal(jf.error, 'STORAGE_ERROR'); assert.ok(!/TESTTOKEN/.test(JSON.stringify(jf)));
        assert.equal(Object.keys(srv.store.db.groups[g2].media).length, mediaBefore);
        fake.setMode('ok');

        // 7) Suppression du groupe → le média restant est supprimé de Telegram
        r = await fetch(b + '/api/groups/' + g2, { method: 'DELETE', headers: auth });
        assert.equal(r.status, 200);
        assert.equal(fake.stats.deleted.length, 4);
        assert.equal(fake.files.size, 0);
      } finally {
        await srv.close();
        try { fs.rmSync(tgDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
        await fake.close();
      }
    });

  } catch (e) {
    failed++; failures.push('FATAL ' + (e && e.stack || e));
    console.error('FATAL', e);
  } finally {
    await inst.close();
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }

  console.log('\nRESULT: ' + passed + ' passed, ' + failed + ' failed');
  if (failed) { failures.forEach((f) => console.log('  - ' + f)); process.exit(1); }
})();
