/* ============================================================
   Comut — cloud.js
   Mode « cloud » : connexion au backend Comut (dossier server/).
   Sans backend (ex. GitHub Pages seul), l'app reste en mode démo
   local (localStorage). Un backend est détecté automatiquement
   quand la page est servie par le serveur Comut, ou via ?api=URL.
   ============================================================ */
(function () {
  const C = window.C;
  const qs = new URLSearchParams(location.search);
  const TOKEN_KEY = 'comut-cloud-token';
  const ACTIVE_KEY = 'comut-cloud-active';
  const PREFS_KEY = 'comut-prefs';
  const SEEN_KEY = 'comut-cloud-seen';
  // Préférences locales (jamais envoyées au serveur, sauf pseudo/bio/photo/lang).
  const PREFS_KEYS = ['lang', 'theme', 'autoDark', 'manualDark', 'demoEco', 'notify', 'dataSaver', 'offlineCache', 'reduceMotion'];
  const MAX_AVATAR_DATAURL = 2.4 * 1024 * 1024;

  let base = '';
  let on = false;
  let token = '';
  let holder = null;
  let onSnap = null;
  let pollTimer = null;
  let pollBusy = false;
  let lastSync = 0;
  let reachable = true;
  let lastProfileKey = '';
  let lastPhotoSent = '';
  let lastServerPhoto = '';
  let serverSnap = null;
  let serverStorage = '';
  let expired = false;

  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function absUrl(u) {
    if (!u) return '';
    if (/^(https?:|data:|blob:)/.test(u)) return u;
    return (base || '') + u;
  }
  function httpErr(status, code, message) {
    const e = new Error(code || ('HTTP_' + status));
    e.status = status; e.code = code; e.serverMessage = message || '';
    return e;
  }

  /* ---------- Transformation du snapshot serveur ---------- */
  function renderSnap(snap) {
    if (!snap || !snap.user) return null;
    const user = Object.assign({}, snap.user);
    if (user.photo) user.photo = absUrl(user.photo);
    const groups = (snap.groups || []).map((g) => Object.assign({}, g, {
      members: (g.members || []).map((m) => Object.assign({}, m, { photo: m.photo ? absUrl(m.photo) : '' })),
      requests: (g.requests || []).map((r) => Object.assign({}, r, { photo: r.photo ? absUrl(r.photo) : '' })),
      media: (g.media || []).map((m) => {
        const mm = Object.assign({}, m, { aPhoto: m.aPhoto ? absUrl(m.aPhoto) : '' });
        if (m.comments) mm.comments = m.comments.map((c) => (c.photo ? Object.assign({}, c, { photo: absUrl(c.photo) }) : c));
        if (m.file) mm.file = Object.assign({}, m.file, { absUrl: absUrl(m.file.url) });
        return mm;
      })
    }));
    return { user, groups };
  }
  function profileKeyOf() {
    const s = holder.state, u = s.user;
    return JSON.stringify([u.name, u.emoji, u.color, u.bio || '', u.status || '']);
  }
  function apply(snap) {
    if (!snap || !snap.user) return;
    if (!holder) return;
    serverSnap = snap;
    serverStorage = snap.storage === 'telegram' ? 'telegram' : 'disk';
    const r = renderSnap(snap);
    const cur = holder.state;
    cur.onboarded = true;
    // Photo : on garde un éventuel data URL local en cours d'envoi, sinon celle du serveur.
    const prevPhoto = cur.user.photo || '';
    const pendingLocalPhoto = /^data:image\//.test(prevPhoto) && !!lastPhotoSent && prevPhoto === lastPhotoSent;
    cur.user = Object.assign({}, cur.user, r.user);
    if (r.user.photo) cur.user.photo = r.user.photo;
    else if (pendingLocalPhoto) cur.user.photo = prevPhoto;
    lastServerPhoto = r.user.photo || '';
    cur.groups = r.groups;
    const mine = r.groups.filter((g) => g.isMember);
    if (!mine.some((g) => g.id === cur.activeGroupId)) {
      let saved = '';
      try { saved = sessionStorage.getItem(ACTIVE_KEY) || ''; } catch (e) { /* ignore */ }
      if (saved && mine.some((g) => g.id === saved)) cur.activeGroupId = saved;
      else cur.activeGroupId = mine.length ? mine[0].id : (r.groups[0] ? r.groups[0].id : null);
    }
    if (!pendingLocalPhoto) lastPhotoSent = '';
    lastProfileKey = profileKeyOf();
    lsSet(SEEN_KEY, '1');
  }

  /* ---------- Préférences locales ---------- */
  function savePrefs() {
    if (!holder) return;
    const s = holder.state, p = {};
    for (const k of PREFS_KEYS) p[k] = s[k];
    lsSet(PREFS_KEY, JSON.stringify(p));
    try { sessionStorage.setItem(ACTIVE_KEY, String(s.activeGroupId || '')); } catch (e) { /* ignore */ }
  }
  function applyPrefs() {
    let p = null;
    try { p = JSON.parse(lsGet(PREFS_KEY) || 'null'); } catch (e) { p = null; }
    const s = holder.state;
    if (p && typeof p === 'object') {
      for (const k of PREFS_KEYS) if (p[k] !== undefined) s[k] = p[k];
    }
    let saved = '';
    try { saved = sessionStorage.getItem(ACTIVE_KEY) || ''; } catch (e) { /* ignore */ }
    if (saved) s.activeGroupId = saved;
  }

  /* ---------- Requêtes HTTP ---------- */
  async function request(method, path, opts) {
    opts = opts || {};
    const headers = Object.assign({ 'X-Lang': holder.state.lang || 'fr' }, opts.headers || {});
    if (token && !opts.noAuth) headers.Authorization = 'Bearer ' + token;
    const init = { method, headers, cache: 'no-store' };
    if (opts.body !== undefined) {
      if (typeof opts.body === 'string' || typeof FormData !== 'undefined' && opts.body instanceof FormData || (typeof Blob !== 'undefined' && opts.body instanceof Blob)) {
        init.body = opts.body;
        if (typeof Blob !== 'undefined' && opts.body instanceof Blob && opts.body.type) headers['Content-Type'] = opts.body.type;
      } else {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(opts.body);
      }
    }
    let res;
    try { res = await fetch(base + path, init); }
    catch (e) { reachable = false; throw httpErr(0, 'OFFLINE'); }
    reachable = true;
    let data = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) { try { data = await res.json(); } catch (e) { data = null; } }
    if (!res.ok) throw httpErr(res.status, (data && data.error) || ('HTTP_' + res.status), data && data.message);
    return data;
  }

  /** Applique un snapshot reçu du serveur puis prévient l'UI. */
  function take(res, opts) {
    opts = opts || {};
    if (res && res.snapshot) {
      apply(res.snapshot);
      lastSync = Date.now();
      savePrefs();
      if (typeof onSnap === 'function') {
        try { onSnap(res.snapshot, opts); } catch (e) { /* ignore */ }
      }
    }
    return res;
  }
  function fail(e) {
    if (!e) return null;
    if (e.code === 'OFFLINE') { toast(C.t('cloud.offline')); return null; }
    if (e.status === 401) { handle401(); return null; }
    if (e.status === 429) { toast(C.t('cloud.rate')); return null; }
    toast(e.serverMessage || C.t('cloud.error'));
    return null;
  }
  function toast(msg, ms) { if (window.R && window.R.toast) window.R.toast(msg, ms || 2000); }
  function handle401() {
    const had = !!token;
    token = ''; lsSet(TOKEN_KEY, null); lastPhotoSent = ''; lastProfileKey = ''; lastServerPhoto = ''; serverStorage = '';
    if (had) toast(C.t('cloud.expired'), 2400);
    if (typeof CLOUD.onUnauthorized === 'function') {
      try { CLOUD.onUnauthorized(); } catch (e) { /* ignore */ }
    }
  }

  const CLOUD = window.CLOUD = {
    get enabled() { return on; },
    get token() { return token; },
    get reachable() { return reachable; },
    get expired() { return expired; },
    get returning() { return lsGet(SEEN_KEY) === '1'; },
    get lastSync() { return lastSync; },
    get storage() { return serverStorage; },
    get snapshot() { return serverSnap; },
    setSnapshot(raw) { serverSnap = raw; },
    absUrl,
    fail,

    /**
     * Détecte le backend et restaure la session.
     * @param {object} holderState objet C (window.C)
     * @returns {Promise<boolean>} true si le mode cloud est actif
     */
    async init(holderState) {
      holder = holderState;
      const mode = (qs.get('api') || '').toLowerCase();
      if (mode === 'demo' || mode === 'local' || mode === 'off') return false;
      let candidate = '';
      if (mode && mode !== 'auto' && mode !== '1' && mode !== 'on') {
        candidate = qs.get('api');
        if (!/^https?:\/\//.test(candidate)) candidate = 'https://' + candidate;
      } else if (mode || window.COMUT_API) {
        candidate = window.COMUT_API || location.origin;
      } else {
        if (!/^https?:$/.test(location.protocol)) return false;
        candidate = location.origin;
      }
      candidate = String(candidate).replace(/\/+$/, '');
      if (!candidate) return false;
      try {
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), mode === 'auto' || !mode ? 2500 : 8000);
        const res = await fetch(candidate + '/api/health', { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(tm);
        if (!res.ok) return false;
        const j = await res.json();
        if (!j || j.ok !== true || j.service !== 'comut') return false;
      } catch (e) { return false; }

      base = candidate;
      on = true;
      token = lsGet(TOKEN_KEY);
      applyPrefs();
      if (token) {
        try { const r = await request('GET', '/api/me'); apply(r.snapshot); savePrefs(); }
        catch (e) {
          if (e.status === 401) { token = ''; lsSet(TOKEN_KEY, null); expired = true; }
          else if (e.code === 'OFFLINE') reachable = false;
        }
      }
      return true;
    },

    onSnapshot(fn) { onSnap = fn; },
    onUnauthorized: null,

    /* ---------- Auth ---------- */
    async signup(pseudo, password) {
      const r = await request('POST', '/api/auth/signup', { body: { pseudo, password, lang: holder.state.lang || 'fr' }, noAuth: true });
      token = r.token; lsSet(TOKEN_KEY, token); lastProfileKey = ''; lastPhotoSent = ''; expired = false;
      take(r);
      return r;
    },
    async login(pseudo, password) {
      const r = await request('POST', '/api/auth/login', { body: { pseudo, password }, noAuth: true });
      token = r.token; lsSet(TOKEN_KEY, token); lastProfileKey = ''; lastPhotoSent = ''; expired = false;
      take(r);
      return r;
    },
    async logout() {
      try { await request('POST', '/api/auth/logout', { body: {} }); } catch (e) { /* ignore */ }
      token = ''; lsSet(TOKEN_KEY, null); serverSnap = null; serverStorage = ''; lastProfileKey = ''; lastPhotoSent = ''; lastServerPhoto = '';
      try { sessionStorage.removeItem(ACTIVE_KEY); } catch (e) { /* ignore */ }
    },

    /* ---------- Sauvegarde locale + profil serveur ---------- */
    save() {
      if (!on || !holder) return;
      savePrefs();
      if (!token) return;
      const u = holder.state.user || {};
      const key = profileKeyOf();
      const keyChanged = key !== lastProfileKey;
      const uphoto = typeof u.photo === 'string' ? u.photo : '';
      const isDataPhoto = /^data:image\//.test(uphoto);
      let photoField; // undefined = ne pas toucher, '' = retirer, dataURL = envoyer
      if (isDataPhoto) {
        if (uphoto !== lastPhotoSent) {
          if (uphoto.length <= MAX_AVATAR_DATAURL) photoField = uphoto;
          else { toast(C.t('cloud.photoBig'), 2200); holder.state.user.photo = lastServerPhoto || ''; }
        }
      } else if (!uphoto) {
        if (lastServerPhoto) photoField = '';
      } else if (!lastPhotoSent) {
        // URL d'avatar déjà hébergée par le serveur : rien à envoyer.
        lastServerPhoto = uphoto;
      }
      if (!keyChanged && photoField === undefined) return;
      lastProfileKey = key;
      const body = { pseudo: u.name, emoji: u.emoji, color: u.color, bio: u.bio || '', status: u.status || '', lang: holder.state.lang || 'fr' };
      if (photoField !== undefined) {
        body.photo = photoField;
        lastPhotoSent = photoField || '';
      }
      request('PUT', '/api/me', { body }).then((r) => {
        if (r && r.snapshot) {
          const su = r.snapshot.user;
          if (su && su.photo) {
            holder.state.user.photo = absUrl(su.photo);
            lastServerPhoto = absUrl(su.photo);
          } else if (body.photo === '') {
            holder.state.user.photo = '';
            lastServerPhoto = '';
          }
          lastPhotoSent = '';
          take(r, { quiet: true });
        }
        return r;
      }).catch((e) => {
        lastProfileKey = ''; lastPhotoSent = '';
        fail(e);
        if (e && e.status && e.status !== 401) CLOUD.refresh({ quiet: true });
      });
    },
    setActiveGroup(id) {
      if (!holder) return;
      holder.state.activeGroupId = id;
      try { sessionStorage.setItem(ACTIVE_KEY, String(id || '')); } catch (e) { /* ignore */ }
    },

    /* ---------- Groupes ---------- */
    async createGroup(name, emoji) { return take(await request('POST', '/api/groups', { body: { name, emoji } })); },
    async joinGroup(code) { return take(await request('POST', '/api/groups/join', { body: { code } })); },
    async cancelRequest(gid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/requests/cancel', { body: {} })); },
    async leaveGroup(gid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/leave', { body: {} })); },
    async deleteGroup(gid) { return take(await request('DELETE', '/api/groups/' + encodeURIComponent(gid))); },
    async regenCode(gid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/code', { body: {} })); },
    async updateSettings(gid, patch) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/settings', { body: patch })); },
    async setPinnedText(gid, text) { return take(await request('PUT', '/api/groups/' + encodeURIComponent(gid) + '/pinned-text', { body: { text } })); },
    async acceptRequest(gid, uid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/requests/' + encodeURIComponent(uid) + '/accept', { body: {} })); },
    async rejectRequest(gid, uid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/requests/' + encodeURIComponent(uid) + '/reject', { body: {} })); },
    async setRole(gid, uid, role) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/members/' + encodeURIComponent(uid) + '/role', { body: { role } })); },
    async toggleMute(gid, uid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/members/' + encodeURIComponent(uid) + '/mute', { body: {} })); },
    async kickMember(gid, uid) { return take(await request('DELETE', '/api/groups/' + encodeURIComponent(gid) + '/members/' + encodeURIComponent(uid))); },
    async togglePerm(gid, uid, perm) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/admins/' + encodeURIComponent(uid) + '/perms/' + encodeURIComponent(perm), { body: {} })); },

    /* ---------- Médias ---------- */
    async uploadMedia(gid, kind, title, desc, blob, filename, demo) {
      const q = '?kind=' + encodeURIComponent(kind) + '&title=' + encodeURIComponent(title) + '&desc=' + encodeURIComponent(desc || '') +
        '&name=' + encodeURIComponent(filename || 'fichier') + (demo ? '&demo=1' : '');
      const p = '/api/groups/' + encodeURIComponent(gid) + '/media' + q;
      const r = demo
        ? await request('POST', p, { body: {} })
        : await request('POST', p, { body: blob, headers: { 'Content-Type': (blob && blob.type) || 'application/octet-stream' } });
      return take(r);
    },
    async deleteMedia(gid, mid) { return take(await request('DELETE', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid))); },
    async toggleLike(gid, mid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/like', { body: {} })); },
    async toggleFavorite(gid, mid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/favorite', { body: {} })); },
    async togglePinMedia(gid, mid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/pin', { body: {} })); },
    async shareMedia(gid, mid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/share', { body: {} })); },
    async addComment(gid, mid, text) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/comments', { body: { text } })); },
    async togglePinComment(gid, mid, cid) { return take(await request('POST', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/comments/' + encodeURIComponent(cid) + '/pin', { body: {} })); },
    async deleteComment(gid, mid, cid) { return take(await request('DELETE', '/api/groups/' + encodeURIComponent(gid) + '/media/' + encodeURIComponent(mid) + '/comments/' + encodeURIComponent(cid))); },

    /** URL de lecture d'un fichier (jeton en query pour <img>/<video>/<audio> et téléchargements). */
    fileUrl(gid, m, download) {
      if (!m || !m.file || !m.file.absUrl) return '';
      try {
        const u = new URL(m.file.absUrl);
        if (token) u.searchParams.set('t', token);
        if (download) u.searchParams.set('dl', '1');
        return u.toString();
      } catch (e) { return m.file.absUrl; }
    },
    async fetchBlob(m) {
      const url = CLOUD.fileUrl('', m, false);
      if (!url) return null;
      try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) return null; return await r.blob(); }
      catch (e) { return null; }
    },

    /* ---------- Synchronisation ---------- */
    async refresh(opts) {
      if (!on || !token || pollBusy) return false;
      pollBusy = true;
      try {
        const r = await request('GET', '/api/me');
        take(r, opts || { quiet: true });
        return true;
      } catch (e) {
        if (e.status === 401) handle401();
        else if (e.code === 'OFFLINE') reachable = false;
        return false;
      } finally { pollBusy = false; }
    },
    startPolling(ms) {
      CLOUD.stopPolling();
      pollTimer = setInterval(() => {
        if (!on || !token || document.hidden) return;
        CLOUD.refresh({ quiet: true });
      }, ms || 15000);
    },
    stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  };
})();
