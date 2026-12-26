/* ============================================================
   Comut — core.js
   État de la démo, i18n, stockage local, thèmes, utilitaires
   ============================================================ */
(function () {
  const LANGS = ['fr', 'en', 'es', 'de'];
  const STORE_KEY = 'comut-demo-v1';
  const DARK_THEMES = ['dark', 'midnight', 'ocean', 'sunset', 'neon', 'forest'];
  const LIGHT_THEMES = ['light', 'candy', 'paper'];
  const EMOJIS = ['🏕️', '🌃', '🎉', '🌈', '⚽', '🎸', '🍕', '🚀', '🌊', '🦊', '🍀', '🎮'];
  const AVATARS = [
    ['😎', 'g4'], ['🦊', 'g6'], ['🐼', 'g10'], ['🐸', 'g3'], ['🦋', 'g5'], ['🌙', 'g12'],
    ['🔥', 'g9'], ['🎧', 'g1'], ['🎨', 'g5'], ['🪩', 'g12'], ['🐙', 'g2'], ['🌸', 'g5'],
    ['👾', 'g3'], ['🤖', 'g10'], ['🐯', 'g6'], ['⭐', 'g1']
  ];
  const THEME_PREVIEW = {
    light:    { bg: '#f4f5fb', card: '#ffffff', dot: 'linear-gradient(135deg,#6c5cf7,#ff5fa2)', l1: '#cfd2e6', l2: '#e2e4f0', pill: '#eceef7', pill2: '#e4e6f2', bar: '#6c5cf7' },
    dark:     { bg: '#0b0c14', card: '#141624', dot: 'linear-gradient(135deg,#8b7bff,#ff6cab)', l1: '#3a3f5e', l2: '#262a42', pill: '#1b1e30', pill2: '#262a42', bar: '#8b7bff' },
    midnight: { bg: '#070d1f', card: '#0e1733', dot: 'linear-gradient(135deg,#4f8cff,#6ee7ff)', l1: '#2a3a6e', l2: '#1c2b5c', pill: '#142046', pill2: '#1c2b5c', bar: '#4f8cff' },
    ocean:    { bg: '#06151f', card: '#0c2130', dot: 'linear-gradient(135deg,#22d3ee,#7c8cff)', l1: '#1c4a64', l2: '#18405d', pill: '#113047', pill2: '#18405d', bar: '#22d3ee' },
    sunset:   { bg: '#1a0e14', card: '#25141d', dot: 'linear-gradient(135deg,#ff7a45,#ffc857)', l1: '#5a2f36', l2: '#402434', pill: '#331b28', pill2: '#402434', bar: '#ff7a45' },
    neon:     { bg: '#06060c', card: '#10101d', dot: 'linear-gradient(135deg,#00e5a0,#ff2d95)', l1: '#2c3d4f', l2: '#22223c', pill: '#18182b', pill2: '#22223c', bar: '#00e5a0' },
    forest:   { bg: '#0a1410', card: '#11201a', dot: 'linear-gradient(135deg,#4ade80,#fbbf24)', l1: '#2c5240', l2: '#1f3b2e', pill: '#172d23', pill2: '#1f3b2e', bar: '#4ade80' },
    candy:    { bg: '#fff4f9', card: '#ffffff', dot: 'linear-gradient(135deg,#ec4899,#8b5cf6)', l1: '#f3bfd8', l2: '#ffd8e9', pill: '#ffe9f3', pill2: '#ffd8e9', bar: '#ec4899' },
    paper:    { bg: '#f4eee2', card: '#fbf7ee', dot: 'linear-gradient(135deg,#c2410c,#0d9488)', l1: '#d3c3a8', l2: '#e4d8c2', pill: '#efe7d6', pill2: '#e4d8c2', bar: '#c2410c' }
  };

  /* ---------- Utilitaires ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = (p) => (p || 'id') + Math.random().toString(36).slice(2, 8);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const stripCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fmtCode = (c) => { const s = stripCode(c); return s.length > 4 ? s.slice(0, 4) + '-' + s.slice(4) : s; };
  const genCode = () => {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 9; i++) out += pick(abc);
    return out.slice(0, 4) + '-' + out.slice(4);
  };
  const isDarkTheme = (id) => DARK_THEMES.includes(id);
  const langName = (code) => (window.COMUT_I18N[code] && window.COMUT_I18N[code].lang[code]) || code;

  /* ---------- Dictionnaire ---------- */
  function lookup(dict, path) {
    return path.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), dict);
  }
  function t(key, vars) {
    const lang = (state && state.lang) || 'fr';
    const dict = window.COMUT_I18N[lang] || window.COMUT_I18N.fr;
    let s = lookup(dict, key);
    if (s === undefined) s = lookup(window.COMUT_I18N.fr, key);
    if (s === undefined) return key;
    if (vars) s = String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return s;
  }

  /* ---------- Données de démo ---------- */
  function cm(name, emoji, color, text, time) { return { id: uid('c'), name, emoji, color, text, time: time || 'now' }; }
  function seedGroups() {
    const me = { name: 'Chevalier577', emoji: '😎', color: 'g4' };
    return [
      {
        id: 'g1', name: 'Les Copains', emoji: '🏕️', color: 'g2', code: 'AT5D-T75H0', owner: 'Chevalier577',
        shareEnabled: true, commentsEnabled: true, approval: true, downloadEnabled: true,
        pinnedText: '', pinnedTextBy: '',
        members: [
          { name: 'Chevalier577', emoji: '😎', color: 'g4', role: 'owner', muted: false, perms: {}, joined: 'd4' },
          { name: 'Léa', emoji: '🦋', color: 'g5', role: 'admin', muted: false, perms: { members: true, media: true, group: true }, joined: 'd4' },
          { name: 'Maxime', emoji: '🐙', color: 'g2', role: 'admin', muted: false, perms: { members: true, media: true, group: false }, joined: 'd4' },
          { name: 'Sofia', emoji: '🎧', color: 'g1', role: 'member', muted: false, perms: {}, joined: 'd4' },
          { name: 'Yuki', emoji: '🌙', color: 'g12', role: 'member', muted: false, perms: {}, joined: 'd2' },
          { name: 'Tom', emoji: '🎮', color: 'g8', role: 'member', muted: true, perms: {}, joined: 'd2' }
        ],
        requests: [
          { name: 'Hugo', emoji: '🔥', color: 'g6', time: 'h2', mine: false },
          { name: 'Inès', emoji: '🌸', color: 'g5', time: 'h5', mine: false }
        ],
        media: [
          { id: 'm1', kind: 'photo', emoji: '🏔️', color: 'g2', title: 'Coucher de soleil sur les montagnes', desc: "Randonnée du week-end avec toute l'équipe. On a même vu des chamois !", likes: 24, liked: false, shares: 3, time: 'h5', author: 'Sofia', aEmoji: '🎧', aColor: 'g1', tall: false,
            comments: [cm('Léa', '🦋', 'g5', 'Trop belle cette lumière ! 😍', 'h2'), cm('Maxime', '🐙', 'g2', 'On y retourne quand ?', 'h5'), cm('Sofia', '🎧', 'g1', 'La prochaine fois je viens !', 'now')] },
          { id: 'm2', kind: 'video', emoji: '🎸', color: 'g1', title: 'Soirée guitare au feu de camp', desc: 'Maxime a sorti sa guitare, évidemment.', likes: 31, liked: false, shares: 6, time: 'h2', author: 'Maxime', aEmoji: '🐙', aColor: 'g2', tall: true,
            comments: [cm('Yuki', '🌙', 'g12', 'Ce solo 🔥', 'h2'), cm('Léa', '🦋', 'g5', 'À refaire absolument', 'h2')] },
          { id: 'm3', kind: 'music', emoji: '🎧', color: 'g4', title: 'Basses nocturnes', desc: 'Le nouveau son de Léa, à écouter au casque.', likes: 18, liked: false, shares: 2, time: 'h2', author: 'Léa', aEmoji: '🦋', aColor: 'g5', tall: false,
            comments: [cm('Sofia', '🎧', 'g1', 'Le beat est incroyable', 'h2')] },
          { id: 'm4', kind: 'photo', emoji: '🏖️', color: 'g8', title: 'Plage de sable fin', desc: 'Vue depuis la colline, ambiance garantie.', likes: 17, liked: false, shares: 1, time: 'd1', author: 'Chevalier577', aEmoji: '😎', aColor: 'g4', tall: true,
            comments: [cm('Tom', '🎮', 'g8', 'J’aurais dû venir…', 'd1')] },
          { id: 'm5', kind: 'photo', emoji: '🍕', color: 'g6', title: 'Pizza party du vendredi', desc: 'La commande de 12 pizzas a été un succès.', likes: 21, liked: true, shares: 2, time: 'd1', author: 'Léa', aEmoji: '🦋', aColor: 'g5', tall: false,
            comments: [cm('Maxime', '🐙', 'g2', 'La quatre fromages 👌', 'd1'), cm('Chevalier577', '😎', 'g4', 'Je confirme.', 'h5')] },
          { id: 'm6', kind: 'video', emoji: '🚴', color: 'g11', title: 'Descente en VTT', desc: 'Yuki a failli tomber trois fois.', likes: 27, liked: false, shares: 4, time: 'd1', author: 'Yuki', aEmoji: '🌙', aColor: 'g12', tall: true,
            comments: [cm('Maxime', '🐙', 'g2', 'Deux fois seulement 😌', 'd1')] },
          { id: 'm7', kind: 'photo', emoji: '🐶', color: 'g3', title: 'Le chien de Tom', desc: "Il s'appelle Pixel et il adore la neige.", likes: 35, liked: false, shares: 5, time: 'd2', author: 'Tom', aEmoji: '🎮', aColor: 'g8', tall: false,
            comments: [cm('Sofia', '🎧', 'g1', 'Trop mignon !', 'd1'), cm('Léa', '🦋', 'g5', 'Pixel mérite son propre groupe', 'd1')] },
          { id: 'm8', kind: 'music', emoji: '🎹', color: 'g12', title: 'Mélodie du dimanche', desc: 'Au piano, sans retouche.', likes: 14, liked: false, shares: 1, time: 'd2', author: 'Sofia', aEmoji: '🎧', aColor: 'g1', tall: false,
            comments: [] },
          { id: 'm9', kind: 'photo', emoji: '🌌', color: 'g7', title: 'Nuit étoilée', desc: 'Zéro pollution lumineuse, magique.', likes: 44, liked: false, shares: 9, time: 'd2', author: 'Chevalier577', aEmoji: '😎', aColor: 'g4', tall: true,
            comments: [cm('Yuki', '🌙', 'g12', 'On dirait une peinture', 'd2')] },
          { id: 'm10', kind: 'video', emoji: '🎬', color: 'g10', title: "Trailer du voyage en Italie", desc: 'Montage maison, musique comprise.', likes: 22, liked: false, shares: 8, time: 'd4', author: 'Maxime', aEmoji: '🐙', aColor: 'g2', tall: false,
            comments: [cm('Léa', '🦋', 'g5', 'Vivement cet été !', 'd4')] },
          { id: 'm11', kind: 'photo', emoji: '⛰️', color: 'g3', title: 'Sommet enneigé', desc: '6 h de marche, mais quelle vue.', likes: 19, liked: false, shares: 1, time: 'd4', author: 'Léa', aEmoji: '🦋', aColor: 'g5', tall: true,
            comments: [] },
          { id: 'm12', kind: 'music', emoji: '🎤', color: 'g9', title: 'Karaoké endiablé', desc: 'Interdit de diffuser la vidéo 😅', likes: 12, liked: false, shares: 2, time: 'd4', author: 'Yuki', aEmoji: '🌙', aColor: 'g12', tall: false,
            comments: [cm('Tom', '🎮', 'g8', 'Je réclame la vidéo !', 'd4')] }
        ]
      },
      {
        id: 'g2', name: 'Night Session', emoji: '🌃', color: 'g7', code: 'M9K2-XQ4PA', owner: 'Yuki', shareEnabled: true, commentsEnabled: true, approval: true, downloadEnabled: true,
        pinnedText: '', pinnedTextBy: '',
        members: [
          { name: 'Yuki', emoji: '🌙', color: 'g12', role: 'owner', muted: false, perms: {}, joined: 'd4' },
          { name: 'Chevalier577', emoji: '😎', color: 'g4', role: 'member', muted: false, perms: {}, joined: 'd2' },
          { name: 'Sofia', emoji: '🎧', color: 'g1', role: 'member', muted: false, perms: {}, joined: 'd2' },
          { name: 'Noé', emoji: '🎨', color: 'g3', role: 'member', muted: false, perms: {}, joined: 'd2' },
          { name: 'Jade', emoji: '🪩', color: 'g9', role: 'member', muted: false, perms: {}, joined: 'd1' }
        ],
        requests: [],
        media: [
          { id: 'n1', kind: 'music', emoji: '🌃', color: 'g7', title: 'Minuit sur la ville', desc: 'Synthwave maison, fait à 3 h du matin.', likes: 9, liked: false, shares: 1, time: 'h2', author: 'Yuki', aEmoji: '🌙', aColor: 'g12', tall: false,
            comments: [cm('Noé', '🎨', 'g3', 'Parfait pour coder la nuit', 'h2')] },
          { id: 'n2', kind: 'photo', emoji: '🌉', color: 'g7', title: 'Pont illuminé', desc: 'Balade nocturne après le studio.', likes: 12, liked: false, shares: 0, time: 'd1', author: 'Noé', aEmoji: '🎨', aColor: 'g3', tall: true,
            comments: [] },
          { id: 'n3', kind: 'video', emoji: '🎹', color: 'g12', title: 'Live au clavier', desc: 'Extrait du dernier jam.', likes: 7, liked: false, shares: 2, time: 'd2', author: 'Jade', aEmoji: '🪩', aColor: 'g9', tall: false,
            comments: [] }
        ]
      }
    ];
  }

  function defaultState() {
    return {
      lang: 'fr',
      onboarded: false,
      user: {
        name: 'Chevalier577', emoji: '😎', color: 'g4', photo: '',
        bio: "Créateur de Comut ✨ J'aime les montagnes, les pizzas et le code propre.",
        status: 'En train de construire Comut 🚀'
      },
      theme: 'light', autoDark: true, manualDark: false, demoEco: false,
      notify: true, dataSaver: false, offlineCache: true, reduceMotion: false,
      activeGroupId: 'g1',
      groups: seedGroups()
    };
  }

  /* ---------- Persistance ---------- */
  let state = defaultState();
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && Array.isArray(saved.groups)) {
        state = Object.assign(defaultState(), saved);
        state.groups.forEach((g) => {
          if (g.shareEnabled === undefined) g.shareEnabled = true;
          if (g.commentsEnabled === undefined) g.commentsEnabled = true;
          if (g.approval === undefined) g.approval = true;
          if (g.downloadEnabled === undefined) g.downloadEnabled = true;
          if (typeof g.pinnedText !== 'string') g.pinnedText = '';
          if (typeof g.pinnedTextBy !== 'string') g.pinnedTextBy = '';
          if (!Array.isArray(g.requests)) g.requests = [];
          if (!Array.isArray(g.media)) g.media = [];
          g.media.forEach((m) => {
            if (m.pinned === undefined) m.pinned = false;
            if (typeof m.favorite !== 'boolean') m.favorite = false;
            if (!Array.isArray(m.comments)) m.comments = [];
            m.comments.forEach((c) => { if (c.pinned === undefined) c.pinned = false; });
          });
        });
        if (typeof state.user.photo !== 'string') state.user.photo = '';
      }
    } catch (e) { /* stockage indisponible : on reste en mémoire */ }
  }
  function save() {
    // Mode cloud : les groupes et médias vivent sur le serveur ; seules les
    // préférences locales et le profil (pseudo, bio, photo) sont synchronisés.
    if (window.CLOUD && window.CLOUD.enabled) { window.CLOUD.save(); return; }
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function reset() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    state = defaultState();
  }

  /* ---------- Batterie ---------- */
  let battery = null; // { level, charging }
  let batterySupported = false;
  function initBattery(onChange) {
    if (!navigator.getBattery) return Promise.resolve(false);
    return navigator.getBattery().then((b) => {
      batterySupported = true;
      const update = () => { battery = { level: b.level, charging: b.charging }; onChange(); };
      b.addEventListener('levelchange', update);
      b.addEventListener('chargingchange', update);
      update();
      return true;
    }).catch(() => false);
  }
  const batteryEco = () => !!(battery && !battery.charging && battery.level <= 0.2);

  /* ---------- Thème effectif ---------- */
  function usesAutoDark() {
    return (state.autoDark && batteryEco()) || state.demoEco;
  }
  function effectiveTheme() {
    if (usesAutoDark()) return isDarkTheme(state.theme) ? state.theme : 'dark';
    if (state.manualDark) return isDarkTheme(state.theme) ? state.theme : 'dark';
    return state.theme;
  }
  function applyTheme() {
    const screen = document.getElementById('app');
    if (!screen) return;
    screen.dataset.theme = effectiveTheme();
    document.body.classList.toggle('reduce-motion', !!state.reduceMotion);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDarkTheme(effectiveTheme()) ? '#0b0c14' : '#f4f5fb');
  }

  /* ---------- Groupes / rôles ---------- */
  function activeGroup() {
    return state.groups.find((g) => g.id === state.activeGroupId) || state.groups.find((g) => g.members.some((m) => m.name === state.user.name)) || state.groups[0] || null;
  }
  function myMember(group) {
    if (!group) return null;
    return group.members.find((m) => m.name === state.user.name) || null;
  }
  function myGroups() {
    return state.groups.filter((g) => g.members.some((m) => m.name === state.user.name));
  }
  function isOwner(group) {
    return !!(group && group.owner === state.user.name);
  }
  function can(perm, group) {
    const m = myMember(group || activeGroup());
    if (!m) return false;
    if (m.role === 'owner') return true;
    if (m.role === 'admin') return !!(m.perms && m.perms[perm]);
    return false;
  }

  /* ---------- Toasts & presse-papiers ---------- */
  function toast(msg, ms) {
    const wrap = document.getElementById('toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms || 2400);
  }
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(() => {}); return true; }
    } catch (e) { /* ignore */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      return true;
    } catch (e) { return false; }
  }

  /* ---------- Divers ---------- */
  const TUTORIAL_STEPS = [
    { t: 'tut.s1t', d: 'tut.s1d' },
    { t: 'tut.s2t', d: 'tut.s2d' },
    { t: 'tut.s3t', d: 'tut.s3d' },
    { t: 'tut.s4t', d: 'tut.s4d' }
  ];

  window.C = {
    LANGS, DARK_THEMES, LIGHT_THEMES, EMOJIS, AVATARS, THEME_PREVIEW, TUTORIAL_STEPS,
    get state() { return state; },
    load, save, reset, t, lookup, langName, esc, uid, pick,
    stripCode, fmtCode, genCode, isDarkTheme,
    initBattery, batteryEco, batterySupported: () => batterySupported, get battery() { return battery; },
    usesAutoDark, effectiveTheme, applyTheme,
    activeGroup, myMember, myGroups, isOwner, can,
    toast, copyText, seedGroups, defaultState
  };
})();
