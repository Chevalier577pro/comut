/* ============================================================
   Comut — main.js
   Navigation, événements, logique de la démo
   ============================================================ */
(function () {
  const $ = (id) => document.getElementById(id);
  const C = window.C, R = window.R, t = C.t;
  const CL = window.CLOUD;
  const app = $('app');
  const cloudOn = () => !!(CL && CL.enabled);
  function cloudDone(r, opts) {
    if (!r) return;
    R.applyI18n();
    R.renderNames();
    if (C.myGroups().length) enterApp((opts && opts.tab) || 'media');
    else { showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); }
  }
  function cloudRefreshUI() {
    if (!cloudOn() || !CL.token) return;
    CL.refresh({ quiet: true }).then((ok) => {
      if (!ok) return;
      R.applyI18n(); R.renderNames();
      if ($('view-main').classList.contains('active')) {
        R.renderTopbar(); R.renderPinnedBar(C.activeGroup());
        if (currentTab === 'media') R.renderMedia();
        else if (currentTab === 'shorts') R.renderShorts();
        else if (currentTab === 'music') R.renderMusic();
        else if (currentTab === 'account') R.renderAccount();
        if ($('ov-viewer').classList.contains('open') && R.viewerId) R.renderViewer();
        if ($('ov-owner').classList.contains('open')) R.renderOwner();
      }
      R.renderGroupSheet();
    });
  }

  const DEFAULT_BIO = "Créateur de Comut ✨ J'aime les montagnes, les pizzas et le code propre.";
  const DEFAULT_STATUS = 'En train de construire Comut 🚀';

  let currentTab = 'media';
  let authMode = 'login';
  let captchaOK = false;
  let captchaTimer = null;
  let pendingGroupId = null;
  let onbLang = 'fr';
  let groupDraftEmoji = C.EMOJIS[0];
  let installPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; R.toast(t('labs.installed')); });

  /* ============================================================
     Navigation
     ============================================================ */
  function showView(id) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  }
  function showOnbStep(step) {
    let dir = 1;
    const order = ['lang', 'tuto', 'auth'];
    const cur = document.querySelector('#view-onboarding .onb-step.active');
    const prev = cur ? order.indexOf(cur.dataset.step) : -1;
    if (prev >= 0 && order.indexOf(step) < prev) dir = -1;
    document.querySelectorAll('#view-onboarding .onb-step').forEach((s) => {
      const on = s.dataset.step === step;
      s.classList.toggle('active', on);
      s.classList.toggle('step-back', on && dir < 0);
      if (on) { s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; }
    });
    if (step === 'tuto') { R.tutoIdx = 0; R.tutoDir = 1; renderOnbTuto(); }
    if (step === 'auth') renderAuth();
  }
  function resetPendingBtn() {
    const b = $('demoApproveBtn');
    if (!b) return;
    if (cloudOn()) { b.dataset.action = 'cloud-check-pending'; b.dataset.i18n = 'cloud.checkNow'; b.textContent = t('cloud.checkNow'); }
    else { b.dataset.action = 'demo-approve'; b.dataset.i18n = 'group.demoApprove'; b.textContent = t('group.demoApprove'); }
  }
  function showGroupStep(step) {
    if (step === 'pending') resetPendingBtn();
    document.querySelectorAll('#view-group .group-step').forEach((s) => {
      const on = s.dataset.gstep === step;
      s.classList.toggle('active', on);
      if (on) { s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; }
    });
    if (step === 'pending' && pendingGroupId) {
      const g = C.state.groups.find((x) => x.id === pendingGroupId);
      if (g) $('pendingText').textContent = t('group.pendingText', { name: g.name });
    }
  }
  function ensureActiveGroup() {
    const s = C.state;
    const ok = s.groups.some((g) => g.id === s.activeGroupId && C.myMember(g));
    if (!ok) {
      const mine = C.myGroups();
      s.activeGroupId = mine.length ? mine[0].id : null;
    }
    return C.activeGroup();
  }
  function switchTab(tab) {
    if (tab !== 'music' && R.player.playing) R.player.playing = false;
    if (tab !== 'music' && R.musicAudio) { try { R.musicAudio.pause(); } catch (e) { /* ignore */ } }
    if (tab !== 'shorts') document.querySelectorAll('#shortsFeed video.short-media').forEach((v) => { try { v.pause(); } catch (e) { /* ignore */ } });
    const order = ['media', 'shorts', 'music', 'account'];
    const prevIdx = order.indexOf(currentTab), nextIdx = order.indexOf(tab);
    const dir = (prevIdx >= 0 && nextIdx >= 0 && nextIdx < prevIdx) ? -1 : 1;
    const same = tab === currentTab;
    currentTab = tab;
    app.dataset.tabdir = dir < 0 ? 'back' : 'fwd';
    app.classList.remove('tab-media', 'tab-shorts', 'tab-music', 'tab-account');
    app.classList.add('tab-' + tab);
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.page').forEach((p) => {
      const on = p.id === 'page-' + tab;
      if (on) {
        p.dataset.dir = dir < 0 ? 'back' : 'fwd';
        p.classList.add('active');
        if (same) { p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; }
      } else {
        p.classList.remove('active');
      }
    });
    if (tab === 'media') R.renderMedia();
    else if (tab === 'shorts') { R.shortUI = { id: null, paused: false, speed2x: false }; R.renderShorts(); if (cloudOn()) setTimeout(paintShortState, 60); }
    else if (tab === 'music') R.renderMusic();
    else if (tab === 'account') R.renderAccount();
    const pages = document.querySelector('.pages');
    if (pages) pages.scrollTop = 0;
    if (tab === 'shorts') { const sf = document.querySelector('.shorts-feed'); if (sf && sf.scrollTop) sf.scrollTop = 0; }
  }
  function enterApp(tab) {
    const s = C.state;
    s.onboarded = true;
    const g = ensureActiveGroup();
    if (!g) { showView('view-group'); showGroupStep('choose'); return; }
    C.save();
    showView('view-main');
    R.renderTopbar();
    R.renderNames();
    switchTab(tab || currentTab || 'media');
  }

  /* ============================================================
     Onboarding : langue, tutoriel, auth
     ============================================================ */
  function markLangCard(code) {
    document.querySelectorAll('#langList .lang-card[data-lang]').forEach((c) => c.classList.toggle('selected', c.dataset.lang === code));
  }
  function renderOnbTuto() {
    const i = R.tutoIdx || 0;
    const st = C.TUTORIAL_STEPS[i];
    $('tutoArt').innerHTML = R.tutoArtHtml(i);
    $('tutoDots').innerHTML = C.TUTORIAL_STEPS.map((_, k) => '<i class="' + (k === i ? 'on' : '') + '"></i>').join('');
    $('tutoTitle').textContent = t(st.t);
    $('tutoText').textContent = t(st.d);
    $('tutoNextLabel').textContent = i === C.TUTORIAL_STEPS.length - 1 ? t('tut.start') : t('tut.next');
    const art = $('tutoArt');
    if (art) { art.classList.remove('tuto-pop'); void art.offsetWidth; art.classList.add('tuto-pop'); }
    const head = $('tutoTitle') && $('tutoTitle').parentElement;
    if (head) { head.classList.remove('tuto-text-pop'); void head.offsetWidth; head.classList.add('tuto-text-pop'); }
  }
  function setLang(code, silent) {
    if (!window.COMUT_I18N[code]) return;
    C.state.lang = code;
    C.save();
    onbLang = code;
    markLangCard(code);
    R.applyI18n();
    R.renderNames();
    R.renderTopbar();
    renderAuth();
    // Re-rend les parties dynamiques visibles
    if ($('view-main').classList.contains('active')) switchTab(currentTab);
    if ($('ov-themes').classList.contains('open')) R.renderThemes();
    if ($('ov-owner').classList.contains('open')) R.renderOwner();
    if ($('sheet-lang').classList.contains('open')) R.renderLangSheet();
    if ($('sheet-labs').classList.contains('open')) R.renderLabsSheet();
    if ($('sheet-about').classList.contains('open')) R.renderAboutSheet();
    if ($('sheet-group').classList.contains('open')) R.renderGroupSheet();
    if ($('sheet-comments').classList.contains('open') && R.sheetMediaId) R.renderCommentsSheet(R.sheetMediaId);
    if ($('sheet-upload').classList.contains('open')) R.renderUploadSheet();
    if ($('sheet-profile').classList.contains('open')) R.renderProfileSheet();
    if ($('sheet-pintext').classList.contains('open')) R.renderPinTextSheet();
    if ($('ov-tuto').classList.contains('open')) R.renderTutoOverlay();
    if (document.querySelector('#view-onboarding .onb-step[data-step="tuto"].active')) renderOnbTuto();
    R.renderGroupSheet();
    if (!silent) R.toast(t('lang.changed', { name: C.langName(code) }));
  }

  function resetCaptcha() {
    captchaOK = false;
    clearTimeout(captchaTimer);
    const btn = $('captchaBtn');
    btn.classList.remove('holding', 'verified');
    $('captchaLabel').textContent = t('auth.hold');
    $('captchaIco').textContent = '👆';
  }
  function renderAuth() {
    document.querySelectorAll('#authSeg button').forEach((b) => b.classList.toggle('active', b.dataset.auth === authMode));
    const signup = authMode === 'signup';
    $('authTitle').textContent = t(signup ? 'auth.titleSignup' : 'auth.titleLogin');
    $('authSub').textContent = t(signup ? 'auth.subSignup' : 'auth.subLogin');
    $('authConfirmField').hidden = !signup;
    $('authSubmitLabel').textContent = t(signup ? 'auth.submitSignup' : 'auth.submitLogin');
    $('forgotBtn').style.display = signup ? 'none' : '';
    $('captchaLabel').textContent = captchaOK ? t('auth.verified') : t('auth.hold');
  }
  function captchaStart(e) {
    if (e) e.preventDefault();
    if (captchaOK) return;
    const btn = $('captchaBtn');
    btn.classList.add('holding');
    $('captchaLabel').textContent = t('auth.checking');
    clearTimeout(captchaTimer);
    captchaTimer = setTimeout(() => {
      captchaOK = true;
      btn.classList.remove('holding');
      btn.classList.add('verified');
      $('captchaLabel').textContent = t('auth.verified');
      $('captchaIco').textContent = '✅';
    }, 1100);
  }
  function captchaCancel() {
    if (captchaOK) return;
    clearTimeout(captchaTimer);
    const btn = $('captchaBtn');
    if (btn.classList.contains('holding')) {
      btn.classList.remove('holding');
      $('captchaLabel').textContent = t('auth.release');
      setTimeout(() => { if (!captchaOK && !btn.classList.contains('holding')) $('captchaLabel').textContent = t('auth.hold'); }, 900);
    }
  }
  function submitAuth() {
    const pseudo = $('authPseudo').value.trim();
    const pass = $('authPass').value;
    const pass2 = $('authPass2').value;
    if (pseudo.length < 3) return R.toast(t('auth.errPseudo'));
    if (pass.length < 6) return R.toast(t('auth.errPass'));
    if (authMode === 'signup' && pass !== pass2) return R.toast(t('auth.errMatch'));
    if (!captchaOK) return R.toast(t('auth.errCaptcha'));
    if (cloudOn()) {
      const btn = $('authSubmit');
      if (btn && btn.dataset.busy) return;
      if (btn) { btn.dataset.busy = '1'; btn.disabled = true; }
      const done = () => { if (btn) { delete btn.dataset.busy; btn.disabled = false; } };
      const p = authMode === 'signup' ? CL.signup(pseudo, pass) : CL.login(pseudo, pass);
      p.then(() => {
        done();
        resetCaptcha();
        pendingGroupId = null;
        R.applyI18n(); R.renderNames();
        R.toast(t('auth.welcome', { name: pseudo }));
        if (C.myGroups().length) { ensureActiveGroup(); enterApp('media'); }
        else { showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); }
        CL.startPolling(15000);
      }).catch((e) => {
        done();
        resetCaptcha();
        if (e && e.status === 429) return R.toast(t('cloud.rate'));
        if (e && e.code === 'OFFLINE') return R.toast(t('cloud.offline'));
        R.toast((e && e.serverMessage) || t('cloud.error'));
      });
      return;
    }
    const s = C.state;
    const prevName = s.user.name;
    s.user.name = pseudo;
    if (pseudo === 'Chevalier577') {
      if (!s.user.bio) s.user.bio = DEFAULT_BIO;
      if (!s.user.status) s.user.status = DEFAULT_STATUS;
    } else if (pseudo !== prevName) {
      s.user.bio = ''; s.user.status = '';
    }
    s.onboarded = true;
    pendingGroupId = null;
    C.save();
    resetCaptcha();
    R.toast(t('auth.welcome', { name: pseudo }));
    if (C.myGroups().length) { ensureActiveGroup(); enterApp('media'); }
    else { showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); }
  }
  function doLogout() {
    if (cloudOn()) {
      CL.stopPolling();
      const finish = () => {
        closeAllOverlays(); closeSheet();
        if (R.stopMusicAudio) R.stopMusicAudio();
        R.stopShortVideos && R.stopShortVideos();
        const s = C.state;
        s.groups = []; s.activeGroupId = null;
        authMode = 'login';
        $('authPseudo').value = ''; $('authPass').value = ''; $('authPass2').value = '';
        resetCaptcha();
        showView('view-onboarding');
        showOnbStep('auth');
        R.toast(t('auth.loggedOut'));
      };
      CL.logout().then(finish).catch(finish);
      return;
    }
    C.state.onboarded = false;
    C.save();
    authMode = 'login';
    $('authPseudo').value = ''; $('authPass').value = ''; $('authPass2').value = '';
    resetCaptcha();
    showView('view-onboarding');
    showOnbStep('auth');
    R.toast(t('auth.loggedOut'));
  }

  /* ============================================================
     Groupes
     ============================================================ */
  function syncGroupAccount() {
    R.renderNames();
  }
  function createGroup() {
    const name = $('groupNameInput').value.trim();
    if (name.length < 2) return R.toast(t('group.errName'));
    if (cloudOn()) {
      const btn = $('createGroupBtn');
      if (btn && btn.dataset.busy) return;
      if (btn) { btn.dataset.busy = '1'; btn.disabled = true; }
      CL.createGroup(name, groupDraftEmoji).then((r) => {
        if (btn) { delete btn.dataset.busy; btn.disabled = false; }
        if (r && r.groupId) CL.setActiveGroup(r.groupId);
        const g = C.activeGroup();
        $('groupNameInput').value = '';
        groupDraftEmoji = C.EMOJIS[0];
        buildEmojiPick();
        if (g) R.toast(t('group.created', { name: g.name, code: g.code }));
        pendingGroupId = null;
        enterApp('media');
      }).catch((e) => {
        if (btn) { delete btn.dataset.busy; btn.disabled = false; }
        CL.fail(e);
      });
      return;
    }
    const s = C.state, u = s.user;
    let code = C.genCode();
    while (s.groups.some((g) => C.stripCode(g.code) === C.stripCode(code))) code = C.genCode();
    const g = {
      id: C.uid('g'), name, emoji: groupDraftEmoji,
      color: C.pick(['g2', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g11', 'g12']),
      code, owner: u.name, approval: true, shareEnabled: true, commentsEnabled: true, downloadEnabled: true,
      pinnedText: '', pinnedTextBy: '',
      members: [{ name: u.name, emoji: u.emoji, color: u.color, photo: R.userPhoto ? R.userPhoto() : '', role: 'owner', muted: false, perms: {}, joined: 'now' }],
      requests: [], media: []
    };
    s.groups.push(g);
    s.activeGroupId = g.id;
    C.save();
    $('groupNameInput').value = '';
    groupDraftEmoji = C.EMOJIS[0];
    buildEmojiPick();
    R.toast(t('group.created', { name, code }));
    pendingGroupId = null;
    enterApp('media');
  }
  function joinGroup() {
    const s = C.state, u = s.user;
    const code = C.stripCode($('groupCodeInput').value);
    if (code.length !== 9) return R.toast(t('group.errCode'));
    if (cloudOn()) {
      const btn = $('joinGroupBtn');
      if (btn && btn.dataset.busy) return;
      if (btn) { btn.dataset.busy = '1'; btn.disabled = true; }
      CL.joinGroup(code).then((r) => {
        if (btn) { delete btn.dataset.busy; btn.disabled = false; }
        $('groupCodeInput').value = '';
        const joined = r && r.snapshot ? r.snapshot.groups.find((x) => x.id === r.groupId) : null;
        const gname = joined ? joined.name : '';
        if (r && r.pending) {
          pendingGroupId = r.groupId;
          showGroupStep('pending');
          R.toast(t('group.pendingSent', { name: gname }));
        } else {
          if (r && r.groupId) CL.setActiveGroup(r.groupId);
          pendingGroupId = null;
          resetPendingBtn();
          R.toast(t('group.joined', { name: gname }));
          enterApp('media');
        }
        R.renderGroupSheet();
      }).catch((e) => {
        if (btn) { delete btn.dataset.busy; btn.disabled = false; }
        CL.fail(e);
      });
      return;
    }
    const g = s.groups.find((x) => C.stripCode(x.code) === code);
    if (!g) return R.toast(t('group.errNotFound'));
    if (C.myMember(g)) return R.toast(t('group.errAlready'));
    if (g.approval === false) {
      addMember(g, { name: u.name, emoji: u.emoji, color: u.color, photo: u.photo || '' });
      s.activeGroupId = g.id;
      C.save();
      R.toast(t('group.joined', { name: g.name }));
      $('groupCodeInput').value = '';
      enterApp('media');
      return;
    }
    g.requests.push({ name: u.name, emoji: u.emoji, color: u.color, photo: R.userPhoto(), time: 'now', mine: true });
    pendingGroupId = g.id;
    C.save();
    $('groupCodeInput').value = '';
    showGroupStep('pending');
    R.toast(t('group.pendingSent', { name: g.name }));
    R.renderGroupSheet();
  }
  function addMember(g, r) {
    if (g.members.some((m) => m.name === r.name)) return;
    g.members.push({ name: r.name, emoji: r.emoji, color: r.color, photo: R.isPhoto(r.photo) ? r.photo : '', role: 'member', muted: false, perms: {}, joined: 'now' });
  }

  /* ============================================================
     Épinglage (médias, commentaires, message du groupe)
     ============================================================ */
  function pinDenied() { R.toast(t('pin.denied')); }
  function togglePinMedia(id) {
    const g = C.activeGroup();
    const m = g && g.media.find((x) => x.id === id);
    if (!m) return;
    if (!R.canPin(g)) return pinDenied();
    if (cloudOn()) {
      CL.togglePinMedia(g.id, id).then(() => {
        const m2 = findMedia(id);
        if (!m2) return;
        R.toast(t(m2.pinned ? 'pin.mediaOn' : 'pin.mediaOffToast'), 1400);
        R.renderMedia();
        if ($('ov-viewer').classList.contains('open') && R.viewerId === id) R.renderViewer();
        if (currentTab === 'shorts') R.renderShorts();
      }).catch((e) => CL.fail(e));
      return;
    }
    m.pinned = !m.pinned;
    if (m.pinned) m.pinnedAt = Date.now(); else delete m.pinnedAt;
    C.save();
    R.toast(t(m.pinned ? 'pin.mediaOn' : 'pin.mediaOffToast'), 1400);
    R.renderMedia();
    if ($('ov-viewer').classList.contains('open') && R.viewerId === id) R.renderViewer();
  }
  function togglePinComment(mediaId, idx) {
    const m = findMedia(mediaId);
    const g = C.activeGroup();
    if (!m) return;
    if (!R.canPin(g)) return pinDenied();
    const c = m.comments[idx];
    if (!c) return;
    if (cloudOn()) {
      CL.togglePinComment(g.id, mediaId, c.id).then(() => {
        const m2 = findMedia(mediaId);
        const c2 = m2 && m2.comments.find((x) => x.id === c.id);
        if (c2) R.toast(t(c2.pinned ? 'pin.commentOn' : 'pin.commentOffToast'), 1400);
        R.renderCommentsSheet(mediaId, true);
        if ($('ov-viewer').classList.contains('open') && R.viewerId === mediaId) R.renderViewer();
      }).catch((e) => CL.fail(e));
      return;
    }
    c.pinned = !c.pinned;
    C.save();
    R.toast(t(c.pinned ? 'pin.commentOn' : 'pin.commentOffToast'), 1400);
    R.renderCommentsSheet(mediaId, true);
    if ($('ov-viewer').classList.contains('open') && R.viewerId === mediaId) R.renderViewer();
  }
  function favoriteUI(m, id) {
    R.toast(t(m.favorite ? 'fav.on' : 'fav.off'), 1400);
    document.querySelectorAll('[data-action="fav-media:' + id + '"]').forEach((b) => {
      const on = !!m.favorite;
      if (b.classList.contains('rail-btn')) b.classList.toggle('faved', on); else b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const label = t(on ? 'fav.remove' : 'fav.add');
      b.setAttribute('aria-label', label);
      if (b.hasAttribute('title')) b.title = label;
    });
    // La grille Médias doit re-trier / filtrer (filtre Favoris, état vide) ; les autres écrans se mettent à jour en place.
    if (currentTab === 'media') {
      const chip = document.querySelector('#mediaChips .chip.active');
      if (chip && chip.dataset.filter === 'fav') R.renderMedia();
    }
    return m;
  }
  function toggleFavorite(id) {
    const m = findMedia(id);
    if (!m) return null;
    const g = C.activeGroup();
    if (cloudOn()) {
      if (!g) return null;
      CL.toggleFavorite(g.id, id).then(() => {
        const m2 = findMedia(id);
        if (m2) favoriteUI(m2, id);
      }).catch((e) => CL.fail(e));
      return m;
    }
    m.favorite = !m.favorite;
    if (m.favorite) m.favAt = Date.now(); else delete m.favAt;
    C.save();
    return favoriteUI(m, id);
  }
  function openPinText() {
    const g = C.activeGroup();
    if (!g) return;
    if (!R.canPin(g)) return pinDenied();
    R.pinTextDraft = g.pinnedText || '';
    R.renderPinTextSheet();
    openSheet('sheet-pintext');
  }
  function savePinText() {
    const g = C.activeGroup();
    const ta = $('pinTextInput');
    if (!g) return;
    if (!R.canPin(g)) return pinDenied();
    const val = (ta ? ta.value : R.pinTextDraft || '').trim();
    if (!val) return R.toast(t('pin.textErr'));
    if (cloudOn()) {
      CL.setPinnedText(g.id, val.slice(0, 180)).then(() => {
        R.pinTextDraft = null;
        closeSheet();
        R.renderMedia();
        R.renderTopbar();
        R.toast(t('pin.textOn'), 1500);
      }).catch((e) => CL.fail(e));
      return;
    }
    g.pinnedText = val.slice(0, 180);
    g.pinnedTextBy = C.state.user.name;
    R.pinTextDraft = null;
    C.save();
    closeSheet();
    R.renderMedia();
    R.toast(t('pin.textOn'), 1500);
  }
  function clearPinText() {
    const g = C.activeGroup();
    if (!g) return;
    if (!R.canPin(g)) return pinDenied();
    if (cloudOn()) {
      CL.setPinnedText(g.id, '').then(() => {
        R.pinTextDraft = null;
        if ($('sheet-pintext').classList.contains('open')) closeSheet();
        R.renderMedia();
        R.renderTopbar();
        R.toast(t('pin.textOff'), 1400);
      }).catch((e) => CL.fail(e));
      return;
    }
    g.pinnedText = ''; g.pinnedTextBy = '';
    R.pinTextDraft = null;
    C.save();
    if ($('sheet-pintext').classList.contains('open')) closeSheet();
    R.renderMedia();
    R.toast(t('pin.textOff'), 1400);
  }
  function approveMine(groupId) {
    if (cloudOn()) {
      const id = groupId || pendingGroupId;
      if (!CL.token) return R.toast(t('cloud.offline'));
      CL.refresh({ quiet: false }).then((ok) => {
        if (!ok) return R.toast(t(CL.reachable ? 'cloud.error' : 'cloud.offline'));
        const g = C.state.groups.find((x) => x.id === id);
        if (!g || !C.myMember(g)) return R.toast(t('cloud.pendingStill'));
        const s = C.state;
        s.activeGroupId = g.id; pendingGroupId = null;
        R.toast(t('group.approved', { name: g.name }));
        enterApp('media');
      });
      return;
    }
    const s = C.state, u = s.user;
    const g = s.groups.find((x) => x.id === groupId) || s.groups.find((x) => x.id === pendingGroupId);
    if (!g) return;
    const i = g.requests.findIndex((r) => r.mine && r.name === u.name);
    if (i < 0) return;
    const req = g.requests.splice(i, 1)[0];
    addMember(g, { name: u.name, emoji: u.emoji, color: u.color, photo: (req && req.photo) || R.userPhoto() });
    s.activeGroupId = g.id;
    pendingGroupId = null;
    C.save();
    R.toast(t('group.approved', { name: g.name }));
    enterApp('media');
  }
  function cancelPending() {
    if (cloudOn()) {
      const id = pendingGroupId || ((C.state.groups.find((x) => x.pendingMine) || {}).id);
      const done = () => {
        pendingGroupId = null;
        showGroupStep('choose');
        R.toast(t('group.cancelled'));
        R.renderGroupSheet();
      };
      if (!id || !CL.token) { done(); return; }
      CL.cancelRequest(id).then(done).catch((e) => CL.fail(e));
      return;
    }
    const s = C.state, u = s.user;
    const g = s.groups.find((x) => x.id === pendingGroupId);
    if (g) { g.requests = g.requests.filter((r) => !(r.mine && r.name === u.name)); }
    pendingGroupId = null;
    C.save();
    showGroupStep('choose');
    R.toast(t('group.cancelled'));
  }
  function switchGroup(id) {
    const s = C.state;
    if (!s.groups.some((g) => g.id === id && C.myMember(g))) return;
    s.activeGroupId = id;
    if (cloudOn()) CL.setActiveGroup(id);
    C.save();
    R.player.playing = false; R.player.currentId = null; R.player.elapsed = 0;
    if (R.stopMusicAudio) R.stopMusicAudio();
    closeSheet();
    R.renderTopbar();
    if ($('view-main').classList.contains('active')) switchTab(currentTab); else enterApp(currentTab);
    const g = C.activeGroup();
    R.toast(t('group.switched', { name: g.name }));
  }
  function buildEmojiPick() {
    const el = $('groupEmojiPick');
    if (!el) return;
    el.innerHTML = C.EMOJIS.map((e) => '<button type="button" class="emoji-opt' + (e === groupDraftEmoji ? ' sel' : '') + '" data-emoji="' + e + '">' + e + '</button>').join('');
  }

  /* ============================================================
     Overlays & sheets
     ============================================================ */
  function showBackdrop() { $('backdrop').classList.add('show'); }
  function maybeHideBackdrop() {
    if (!document.querySelector('.sheet.open')) $('backdrop').classList.remove('show');
  }
  function openOverlay(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add('open');
  }
  function closeOverlay(el) {
    if (typeof el === 'string') el = $(el);
    if (el) el.classList.remove('open');
  }
  function closeAllOverlays() {
    document.querySelectorAll('.overlay.open').forEach((o) => o.classList.remove('open'));
  }
  function openSheet(id) {
    document.querySelectorAll('.sheet.open').forEach((s) => { if (s.id !== id) s.classList.remove('open'); });
    const el = $(id);
    if (!el) return;
    showBackdrop();
    el.classList.add('open');
    const body = el.querySelector('.sheet-body');
    if (body) body.scrollTop = 0;
  }
  function closeSheet() {
    document.querySelectorAll('.sheet.open').forEach((s) => s.classList.remove('open'));
    maybeHideBackdrop();
  }
  function openOwnerPanel(tab) {
    const s = C.state;
    let g = C.activeGroup();
    if (!g || !C.isOwner(g)) {
      const own = s.groups.find((x) => x.owner === s.user.name);
      if (!own) { R.toast(t('owner.onlyOwnerNote')); return; }
      s.activeGroupId = own.id; C.save(); R.renderTopbar(); g = own;
    }
    if (tab) R.ownerTab = tab;
    R.ownerDangerConfirm = null;
    R.renderOwner();
    openOverlay('ov-owner');
  }
  function openMembersForActive() {
    const g = C.activeGroup();
    if (!g) return;
    if (C.isOwner(g)) openOwnerPanel('members');
    else { R.renderMembersSheet(g.id); openSheet('sheet-admin'); }
  }
  function emptyUpload(kind) {
    return { kind: kind || 'photo', file: '', blob: null, title: '', desc: '', zip: null, zipName: '', zipBusy: false, zipBuffer: null, zipDemo: false };
  }
  function openUpload() {
    const g = C.activeGroup();
    if (!g) return;
    const m = C.myMember(g);
    if (m && m.muted && m.role !== 'owner') return R.toast(t('upload.mutedNote'));
    R.upload = emptyUpload('photo');
    R.renderUploadSheet();
    openSheet('sheet-upload');
  }
  function openComments(mediaId) {
    R.sheetMediaId = mediaId;
    R.renderCommentsSheet(mediaId);
    $('sheet-comments').classList.add('on-dark');
    openSheet('sheet-comments');
  }
  function openProfile() {
    R.profileDraft = null;
    R.renderProfileSheet();
    openSheet('sheet-profile');
  }
  function openViewer(mediaId) {
    R.viewerId = mediaId;
    R.renderViewer();
    openOverlay('ov-viewer');
  }

  /* ============================================================
     Médias : likes, partage, commentaires
     ============================================================ */
  function findMedia(id) {
    const g = C.activeGroup();
    return g ? g.media.find((x) => x.id === id) : null;
  }
  function likeUI(m, id) {
    const shortEl = document.querySelector('.short[data-short="' + id + '"] .rail-btn.like');
    if (shortEl) { shortEl.classList.toggle('liked', !!m.liked); const sp = shortEl.querySelector('span'); if (sp) sp.textContent = m.likes; }
    if ($('ov-viewer').classList.contains('open') && R.viewerId === id) R.renderViewer();
    if (currentTab === 'music' && m.kind === 'music') R.renderMusic();
    if (currentTab === 'media') R.renderMedia();
  }
  function toggleLike(id) {
    const m = findMedia(id);
    if (!m) return null;
    const g = C.activeGroup();
    if (cloudOn()) {
      if (!g) return null;
      CL.toggleLike(g.id, id).then(() => {
        const m2 = findMedia(id);
        if (m2) likeUI(m2, id);
      }).catch((e) => CL.fail(e));
      return m;
    }
    m.liked = !m.liked;
    m.likes = Math.max(0, m.likes + (m.liked ? 1 : -1));
    C.save();
    return m;
  }
  function shareMedia(id) {
    const g = C.activeGroup();
    const m = g && g.media.find((x) => x.id === id);
    if (!m) return;
    if (g.shareEnabled === false) return R.toast(t('viewer.sharedOff'));
    if (cloudOn()) {
      CL.shareMedia(g.id, id).then(() => R.toast(t('viewer.sharedOn'))).catch((e) => CL.fail(e));
      return;
    }
    m.shares = (m.shares || 0) + 1;
    C.save();
    R.toast(t('viewer.sharedOn'));
  }
  function submitComment(e) {
    e.preventDefault();
    const inp = $('commentInput');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    const g = C.activeGroup();
    const m = g && g.media.find((x) => x.id === R.sheetMediaId);
    if (!m) return;
    if (g.commentsEnabled === false) return R.toast(t('viewer.commentsDisabled'));
    if (cloudOn()) {
      if (inp.dataset.busy) return;
      inp.dataset.busy = '1';
      CL.addComment(g.id, m.id, text).then(() => {
        delete inp.dataset.busy;
        const m2 = findMedia(m.id);
        if (!m2) return;
        R.renderCommentsSheet(m2.id);
        R.toast(t('viewer.posted'));
        const ni = $('commentInput');
        if (ni) ni.focus();
        if ($('ov-viewer').classList.contains('open') && R.viewerId === m2.id) R.renderViewer();
        if (currentTab === 'shorts') R.renderShorts();
      }).catch((err) => { delete inp.dataset.busy; CL.fail(err); });
      return;
    }
    const u = C.state.user;
    m.comments.push({ id: C.uid('c'), name: u.name, emoji: u.emoji, color: u.color, text, time: 'now', pinned: false });
    C.save();
    R.renderCommentsSheet(m.id);
    R.toast(t('viewer.posted'));
    const ni = $('commentInput');
    if (ni) ni.focus();
    if ($('ov-viewer').classList.contains('open') && R.viewerId === m.id) R.renderViewer();
    const shortBtn = document.querySelector('.short[data-short="' + m.id + '"] .rail-btn[data-action="open-comments:' + m.id + '"] span');
    if (shortBtn) shortBtn.textContent = m.comments.length;
  }

  /* ============================================================
     Publication (upload)
     ============================================================ */
  function syncUpload() {
    const ti = $('uploadTitle'); if (ti) R.upload.title = ti.value;
    const de = $('uploadDesc'); if (de) R.upload.desc = de.value;
  }
  function publishUpload(e) {
    if (e) e.preventDefault();
    syncUpload();
    const g = C.activeGroup();
    const u = R.upload;
    if (!u.file) return R.toast(t('upload.errFile'));
    if (!u.title.trim()) return R.toast(t('upload.errTitle'));
    const btn = document.querySelector('#sheet-upload .upload-btn');
    if (!btn || btn.dataset.busy) return;
    btn.dataset.busy = '1';
    btn.disabled = true;
    btn.querySelector('.btn-label').textContent = t('upload.uploading');
    btn.querySelector('.progress-fill').style.width = '100%';
    const kind = u.kind;
    const snapshot = { title: u.title.trim(), desc: u.desc.trim(), file: u.file };
    if (cloudOn()) {
      const blob = (u.blob && u.file === u.blob.name) ? u.blob : null;
      const realName = blob ? blob.name : u.file;
      const finish = () => {
        closeSheet();
        R.upload = emptyUpload('photo');
        R.toast(t('upload.uploadDone'));
        switchTab('media');
      };
      CL.uploadMedia(g.id, kind, snapshot.title, snapshot.desc, blob, realName, !blob).then(finish).catch((e) => {
        delete btn.dataset.busy; btn.disabled = false;
        btn.querySelector('.btn-label').textContent = t('upload.publish');
        btn.querySelector('.progress-fill').style.width = '0%';
        CL.fail(e);
      });
      return;
    }
    setTimeout(() => {
      if (!g) return;
      const user = C.state.user;
      const emojis = { photo: ['🖼️', '🌅', '📸', '🏞️', '🎇'], video: ['🎬', '🎥', '📹', '🎞️'], music: ['🎵', '🎶', '🎧', '🎼', '🎷'] };
      const colors = ['g2', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g11', 'g12', 'g1', 'g3'];
      g.media.unshift({
        id: C.uid('m'), kind, emoji: C.pick(emojis[kind]), color: C.pick(colors),
        title: snapshot.title, desc: snapshot.desc, likes: 0, liked: false, shares: 0, time: 'now',
        author: user.name, aEmoji: user.emoji, aColor: user.color,
        tall: kind !== 'music' && Math.random() < 0.4, comments: [], pinned: false
      });
      C.save();
      closeSheet();
      R.upload = emptyUpload('photo');
      R.toast(t('upload.uploadDone'));
      switchTab('media');
    }, 1250);
  }
  function demoZipArchive() {
    if (!window.ComutZip) return R.toast(t('upload.zipError'));
    const buffer = window.ComutZip.demoZip();
    applyZipBuffer(buffer, t('upload.zipDemoFile'), true);
  }
  function applyZipBuffer(buffer, name, isDemo) {
    const u = R.upload;
    try {
      const res = window.ComutZip.parse(buffer);
      u.zip = res;
      u.zipName = name;
      u.file = name;
      u.zipBusy = false;
      u.zipDemo = !!isDemo;
      u.zipBuffer = isDemo ? null : buffer;
      R.renderUploadSheet();
      if (!res.items.length) R.toast(t('upload.zipEmpty'));
      else R.toast(t('upload.zipAnalyzed'), 2000);
    } catch (err) {
      u.zip = null; u.file = ''; u.zipName = ''; u.zipBusy = false;
      R.renderUploadSheet();
      R.toast(t('upload.zipError'));
    }
  }
  function readZipFile(file) {
    const u = R.upload;
    if (!file) return;
    if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip' && file.type !== 'application/x-zip-compressed') {
      return R.toast(t('upload.zipError'));
    }
    u.zipName = file.name;
    u.file = file.name;
    u.zip = null;
    u.zipBuffer = null;
    u.zipDemo = false;
    u.zipBusy = true;
    R.renderUploadSheet();
    const finish = (buf) => { setTimeout(() => { if (R.upload === u) applyZipBuffer(buf, file.name, false); }, 320); };
    if (file.arrayBuffer) file.arrayBuffer().then(finish).catch(() => { u.zipBusy = false; R.renderUploadSheet(); R.toast(t('upload.zipError')); });
    else {
      const fr = new FileReader();
      fr.onload = () => finish(fr.result);
      fr.onerror = () => { u.zipBusy = false; R.renderUploadSheet(); R.toast(t('upload.zipError')); };
      fr.readAsArrayBuffer(file);
    }
  }
  function publishZip(e) {
    if (e) e.preventDefault();
    const g = C.activeGroup();
    const u = R.upload;
    if (!g) return;
    if (!u.zip || !u.zip.items.length) return R.toast(t('upload.zipNeedFile'));
    const btn = document.querySelector('#sheet-upload .zip-go');
    if (!btn || btn.dataset.busy) return;
    btn.dataset.busy = '1';
    btn.disabled = true;
    btn.textContent = t('upload.zipPublishing');
    const snapshot = u.zip.items.slice();
    if (cloudOn()) {
      const zipDemo = !!u.zipDemo;
      const zipBuf = u.zipBuffer || null;
      const zipName = u.zipName;
      const resetBtn = () => { delete btn.dataset.busy; btn.disabled = false; btn.textContent = t('upload.zipConfirm'); };
      (async () => {
        let ok = 0;
        for (const it of snapshot) {
          btn.textContent = t('upload.zipPublishing') + ' ' + (ok + 1) + '/' + snapshot.length;
          let blob = null;
          if (!zipDemo && zipBuf) {
            try { blob = await window.ComutZip.extract(zipBuf, it.path); } catch (e) { blob = null; }
          }
          await CL.uploadMedia(g.id, it.kind, it.title, '', blob, (blob && it.name) || it.name, !blob);
          ok++;
        }
        closeSheet();
        R.upload = emptyUpload('photo');
        R.toast(t('upload.zipPublished', { n: ok }), 2400);
        switchTab('media');
      })().catch((e) => {
        resetBtn();
        CL.fail(e);
      });
      void zipName;
      return;
    }
    setTimeout(() => {
      const user = C.state.user;
      const emojis = { photo: ['🖼️', '🌅', '📸', '🏞️', '🎇'], video: ['🎬', '🎥', '📹', '🎞️'], music: ['🎵', '🎶', '🎧', '🎼', '🎷'] };
      const colors = ['g2', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g11', 'g12', 'g1', 'g3'];
      // On insère dans l'ordre de l'archive pour conserver un rendu naturel.
      snapshot.slice().reverse().forEach((it) => {
        g.media.unshift({
          id: C.uid('m'), kind: it.kind, emoji: C.pick(emojis[it.kind]), color: C.pick(colors),
          title: it.title, desc: '', likes: 0, liked: false, shares: 0, time: 'now',
          author: user.name, aEmoji: user.emoji, aColor: user.color,
          tall: it.kind !== 'music' && Math.random() < 0.4, comments: [], pinned: false
        });
      });
      C.save();
      closeSheet();
      R.upload = emptyUpload('photo');
      R.toast(t('upload.zipPublished', { n: snapshot.length }), 2400);
      switchTab('media');
    }, 1100);
  }

  /* ============================================================
     Profil
     ============================================================ */
  function syncProfile() {
    if (!R.profileDraft) return;
    const n = $('profName'); if (n) R.profileDraft.name = n.value;
    const b = $('profBio'); if (b) R.profileDraft.bio = b.value;
    const st = $('profStatus'); if (st) R.profileDraft.status = st.value;
  }
  function saveProfile() {
    syncProfile();
    const d = R.profileDraft;
    if (!d) return;
    const name = d.name.trim();
    if (name.length < 2) return R.toast(t('auth.errPseudo'));
    const s = C.state, old = s.user.name;
    const photo = R.isPhoto(d.photo) ? d.photo : '';
    s.user.emoji = d.emoji; s.user.color = d.color; s.user.name = name; s.user.photo = photo;
    s.user.bio = d.bio.trim(); s.user.status = d.status.trim();
    if (cloudOn()) {
      C.save();
      R.profileDraft = null;
      closeSheet();
      R.renderNames();
      R.renderTopbar();
      if ($('view-main').classList.contains('active')) switchTab(currentTab);
      R.toast(t('prof.saved'));
      return;
    }
    if (name !== old) {
      s.groups.forEach((g) => {
        if (g.owner === old) g.owner = name;
        g.members.forEach((m) => { if (m.name === old) { m.name = name; m.photo = photo; } });
        g.requests.forEach((r) => { if (r.name === old) r.name = name; });
        g.media.forEach((m) => {
          if (m.author === old) { m.author = name; m.aEmoji = d.emoji; m.aColor = d.color; }
          m.comments.forEach((c) => { if (c.name === old) { c.name = name; c.emoji = d.emoji; c.color = d.color; } });
        });
      });
    } else {
      s.groups.forEach((g) => {
        g.members.forEach((m) => { if (m.name === name) { m.emoji = d.emoji; m.color = d.color; m.photo = photo; } });
        g.media.forEach((m) => {
          if (m.author === name) { m.aEmoji = d.emoji; m.aColor = d.color; }
          m.comments.forEach((c) => { if (c.name === name) { c.emoji = d.emoji; c.color = d.color; } });
        });
      });
    }
    C.save();
    R.profileDraft = null;
    closeSheet();
    R.renderNames();
    R.renderTopbar();
    if ($('view-main').classList.contains('active')) switchTab(currentTab);
    R.toast(t('prof.saved'));
  }

  /* ============================================================
     Musique
     ============================================================ */
  function musicTracks() {
    const g = C.activeGroup();
    return g ? R.musicTracks(g) : [];
  }
  function playTrack(id) {
    const tracks = musicTracks();
    if (!tracks.length) return R.toast(t('music.noTracks'));
    if (R.player.currentId === id) {
      R.player.playing = !R.player.playing;
    } else {
      R.player.currentId = id; R.player.elapsed = 0; R.player.playing = true;
    }
    R.renderMusic();
    const cur = tracks.find((x) => x.id === R.player.currentId);
    if (cur && R.player.playing) R.toast(t('music.playing', { title: cur.title }), 1600);
  }
  function playerToggle() {
    const tracks = musicTracks();
    if (!tracks.length) return R.toast(t('music.noTracks'));
    if (!R.player.currentId) {
      R.player.currentId = tracks[0].id; R.player.elapsed = 0; R.player.playing = true;
    } else {
      R.player.playing = !R.player.playing;
      if (!R.player.playing) R.toast(t('music.paused'), 1200);
    }
    R.renderMusic();
  }
  function nextTrack() {
    const tracks = musicTracks();
    if (!tracks.length) return;
    const i = tracks.findIndex((x) => x.id === R.player.currentId);
    const n = tracks[(i + 1) % tracks.length];
    R.player.currentId = n.id; R.player.elapsed = 0; R.player.playing = true;
    R.renderMusic();
  }
  /* ---------- Lecture réelle (mode cloud) : audio du mini-lecteur ---------- */
  R.musicAudio = null;
  R.stopMusicAudio = function () {
    const a = document.getElementById('comutMusicAudio');
    if (a) { try { a.pause(); } catch (e) { /* ignore */ } a.remove(); }
    R.musicAudio = null;
  };
  R.afterRenderMusic = function (cur) {
    const src = (cloudOn() && cur) ? R.mediaUrl(cur, false) : '';
    if (!src) { R.stopMusicAudio(); return; }
    let audio = document.getElementById('comutMusicAudio');
    if (!audio) {
      audio = document.createElement('audio');
      audio.id = 'comutMusicAudio';
      audio.preload = 'metadata';
      audio.hidden = true;
      document.body.appendChild(audio);
    }
    R.musicAudio = audio;
    if (audio.dataset.mid !== cur.id) {
      audio.dataset.mid = cur.id;
      audio.src = src;
      audio.playbackRate = 1;
    }
    audio.onended = () => { if (R.player.currentId === cur.id) nextTrack(); };
    audio.ontimeupdate = () => { if (currentTab === 'music') R.updateMusicProgress(); };
    if (R.player.playing) {
      audio.playbackRate = 1;
      const p = audio.play();
      if (p && p.catch) p.catch(() => { /* autoplay bloqué ou flux indisponible */ });
    } else {
      try { audio.pause(); } catch (e) { /* ignore */ }
    }
  };
  function tick() {
    if (!R.player.playing || !R.player.currentId) return;
    const tracks = musicTracks();
    const cur = tracks.find((x) => x.id === R.player.currentId);
    if (!cur) { R.player.playing = false; return; }
    // Fichier réel : c'est l'élément <audio> qui pilote la progression et la fin de piste.
    const audio = R.musicAudio;
    if (cloudOn() && audio && audio.dataset.mid === cur.id && R.mediaUrl(cur, false)) {
      if (currentTab === 'music') R.updateMusicProgress();
      return;
    }
    R.player.elapsed++;
    if (R.player.elapsed >= R.trackDur(cur.id)) { nextTrack(); return; }
    if (currentTab === 'music') R.updateMusicProgress();
  }

  /* ============================================================
     Owner
     ============================================================ */
  function ownerAccept(nameOrId, accept) {
    const g = C.activeGroup();
    if (!g) return;
    if (cloudOn()) {
      const r0 = g.requests.find((r) => r.name === nameOrId || r.id === nameOrId);
      if (!r0) return;
      const label = r0.name;
      const p = accept ? CL.acceptRequest(g.id, r0.id) : CL.rejectRequest(g.id, r0.id);
      p.then(() => {
        R.toast(t(accept ? 'owner.approved' : 'owner.rejected', { name: label }));
        R.renderOwner(); R.renderTopbar();
      }).catch((e) => CL.fail(e));
      return;
    }
    const i = g.requests.findIndex((r) => r.name === nameOrId);
    if (i < 0) return;
    const name = nameOrId;
    const r = g.requests.splice(i, 1)[0];
    if (accept) {
      g.members.push({ name: r.name, emoji: r.emoji, color: r.color, photo: R.isPhoto(r.photo) ? r.photo : '', role: 'member', muted: false, perms: {}, joined: 'now' });
      R.toast(t('owner.approved', { name }));
    } else {
      R.toast(t('owner.rejected', { name }));
    }
    C.save();
    R.renderOwner();
    R.renderTopbar();
  }
  function toggleAdmin(name) {
    const g = C.activeGroup();
    const m = g.members.find((x) => x.name === name);
    if (!m || m.role === 'owner') return;
    if (cloudOn()) {
      const makeAdmin = m.role !== 'admin';
      CL.setRole(g.id, m.id, makeAdmin ? 'admin' : 'member').then(() => {
        R.toast(t(makeAdmin ? 'owner.adminGiven' : 'owner.adminRemoved', { name }));
        R.renderOwner();
      }).catch((e) => CL.fail(e));
      return;
    }
    if (m.role === 'admin') { m.role = 'member'; m.perms = {}; R.toast(t('owner.adminRemoved', { name })); }
    else { m.role = 'admin'; m.perms = { members: true, media: true, group: false }; R.toast(t('owner.adminGiven', { name })); }
    C.save();
    R.renderOwner();
  }
  function toggleMute(name) {
    const g = C.activeGroup();
    const m = g.members.find((x) => x.name === name);
    if (!m || m.role === 'owner') return;
    if (cloudOn()) {
      CL.toggleMute(g.id, m.id).then(() => {
        const m2 = (C.activeGroup() || { members: [] }).members.find((x) => x.name === name);
        R.toast(t(m2 && m2.muted ? 'owner.muted' : 'owner.unmuted', { name }));
        R.renderOwner();
      }).catch((e) => CL.fail(e));
      return;
    }
    m.muted = !m.muted;
    C.save();
    R.toast(t(m.muted ? 'owner.muted' : 'owner.unmuted', { name }));
    R.renderOwner();
  }
  function kickMember(name) {
    const g = C.activeGroup();
    const m = g.members.find((x) => x.name === name);
    if (!m || m.role === 'owner' || m.name === C.state.user.name) return;
    if (cloudOn()) {
      CL.kickMember(g.id, m.id).then(() => {
        R.toast(t('owner.kicked', { name }));
        R.renderOwner();
      }).catch((e) => CL.fail(e));
      return;
    }
    g.members = g.members.filter((x) => x.name !== name);
    C.save();
    R.toast(t('owner.kicked', { name }));
    R.renderOwner();
  }
  function togglePerm(name, perm) {
    const g = C.activeGroup();
    const m = g.members.find((x) => x.name === name && x.role === 'admin');
    if (!m) return;
    if (cloudOn()) {
      CL.togglePerm(g.id, m.id, perm).then(() => {
        R.toast(t('owner.permUpdated'), 1200);
        R.renderOwner();
      }).catch((e) => CL.fail(e));
      return;
    }
    m.perms = m.perms || {};
    m.perms[perm] = !m.perms[perm];
    C.save();
    R.toast(t('owner.permUpdated'), 1200);
    R.renderOwner();
  }
  function confirmDanger(kind) {
    const s = C.state, g = C.activeGroup(), u = s.user;
    if (!g) return;
    if (cloudOn()) {
      const done = (deleted) => {
        R.ownerDangerConfirm = null;
        closeOverlay('ov-owner');
        const left = deleted ? C.myGroups().length : false;
        R.toast(t(deleted ? (C.myGroups().length ? 'owner.deleted' : 'owner.lastGroupDeleted') : (C.myGroups().length ? 'owner.left' : 'owner.lastGroupLeft')));
        if (C.myGroups().length) { ensureActiveGroup(); enterApp('account'); }
        else { s.activeGroupId = null; CL.setActiveGroup(''); showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); }
      };
      if (kind === 'delete') {
        CL.deleteGroup(g.id).then(() => done(true)).catch((e) => CL.fail(e));
      } else if (kind === 'leave') {
        CL.leaveGroup(g.id).then(() => done(false)).catch((e) => CL.fail(e));
      }
      return;
    }
    if (kind === 'delete') {
      s.groups = s.groups.filter((x) => x.id !== g.id);
      R.ownerDangerConfirm = null;
      C.save();
      closeOverlay('ov-owner');
      if (C.myGroups().length) { R.toast(t('owner.deleted')); ensureActiveGroup(); enterApp('account'); }
      else { R.toast(t('owner.lastGroupDeleted')); s.activeGroupId = null; C.save(); showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); }
      return;
    }
    if (kind === 'leave') {
      const me = C.myMember(g);
      g.members = g.members.filter((x) => x.name !== u.name);
      if (!g.members.length) {
        s.groups = s.groups.filter((x) => x.id !== g.id);
      } else if (me && me.role === 'owner' && g.owner === u.name) {
        const next = g.members.find((x) => x.role === 'admin') || g.members[0];
        next.role = 'owner'; next.perms = {}; next.muted = false;
        g.owner = next.name;
      }
      g.requests = g.requests.filter((r) => !(r.mine && r.name === u.name));
      R.ownerDangerConfirm = null;
      C.save();
      closeOverlay('ov-owner');
      if (C.myGroups().length) { R.toast(t('owner.left')); ensureActiveGroup(); enterApp('account'); }
      else { R.toast(t('owner.lastGroupLeft')); s.activeGroupId = null; C.save(); showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); }
    }
  }

  /* ============================================================
     Réglages divers
     ============================================================ */
  function afterThemeChange() {
    C.applyTheme();
    if ($('ov-themes').classList.contains('open')) R.renderThemes();
    if ($('view-main').classList.contains('active') && currentTab === 'account') R.renderAccount();
  }
  function handleToggle(key) {
    const s = C.state, g = C.activeGroup();
    switch (key) {
      case 'notify':
        s.notify = !s.notify; C.save();
        R.toast(t(s.notify ? 'account.notifOn' : 'account.notifOff'));
        break;
      case 'autoDark':
        s.autoDark = !s.autoDark; C.save(); afterThemeChange();
        R.toast(t(s.autoDark ? 'themes.autoOn' : 'themes.autoOff'));
        break;
      case 'manualDark':
        s.manualDark = !s.manualDark; C.save(); afterThemeChange();
        R.toast(t(s.manualDark ? 'themes.darkManualOn' : 'themes.darkManualOff'));
        break;
      case 'demoEco':
        s.demoEco = !s.demoEco; C.save(); afterThemeChange();
        R.toast(t(s.demoEco ? 'themes.autoOn' : 'themes.autoOff'));
        break;
      case 'shareEnabled':
      case 'downloadEnabled':
      case 'commentsEnabled':
      case 'approvalEnabled': {
        if (!g) return;
        const field = key === 'approvalEnabled' ? 'approval' : key;
        const next = g[field] === false;
        const applyLocal = () => {
          const g2 = C.activeGroup();
          if (!g2) return;
          R.renderOwner();
          if (field === 'downloadEnabled' && $('ov-viewer').classList.contains('open') && R.viewerId) R.renderViewer();
          if (field === 'downloadEnabled' && currentTab === 'shorts') R.renderShorts();
        };
        const msgKey = field === 'shareEnabled' ? (next ? 'owner.shareOnToast' : 'owner.shareOffToast')
          : field === 'downloadEnabled' ? (next ? 'owner.downloadOnToast' : 'owner.downloadOffToast')
          : field === 'commentsEnabled' ? (next ? 'owner.commentsOnToast' : 'owner.commentsOffToast')
          : (next ? 'owner.approvalOnToast' : 'owner.approvalOffToast');
        if (cloudOn()) {
          CL.updateSettings(g.id, { [field]: next }).then(() => { R.toast(t(msgKey)); applyLocal(); }).catch((e) => CL.fail(e));
          return;
        }
        g[field] = next;
        C.save(); R.toast(t(msgKey)); applyLocal();
        break;
      }
      case 'dataSaver':
        s.dataSaver = !s.dataSaver; C.save();
        R.toast(t(s.dataSaver ? 'labs.dataSaverOn' : 'labs.dataSaverOff')); R.renderLabsSheet();
        break;
      case 'offlineCache':
        s.offlineCache = !s.offlineCache; C.save();
        R.toast(t(s.offlineCache ? 'labs.offlineOn' : 'labs.offlineOff')); R.renderLabsSheet();
        R.renderAccount();
        break;
      case 'reduceMotion':
        s.reduceMotion = !s.reduceMotion; C.save(); C.applyTheme();
        R.toast(t(s.reduceMotion ? 'labs.reduceOn' : 'labs.reduceOff')); R.renderLabsSheet();
        break;
      default: break;
    }
    if (s && $('view-main').classList.contains('active') && currentTab === 'account') R.renderAccount();
  }

  /* ============================================================
     Actions génériques (data-action)
     ============================================================ */
  function handleAction(raw, e, el) {
    const parts = raw.split(':');
    const act = parts[0];
    const arg = parts[1];
    const arg2 = parts[2];
    switch (act) {
      case 'open-media': openViewer(arg); break;
      case 'open-themes': R.renderThemes(); openOverlay('ov-themes'); break;
      case 'open-lang': R.renderLangSheet(); openSheet('sheet-lang'); break;
      case 'open-members': openMembersForActive(); break;
      case 'open-upload': openUpload(); break;
      case 'open-tutorial': R.tutoIdx = 0; R.renderTutoOverlay(); openOverlay('ov-tuto'); break;
      case 'open-labs': R.renderLabsSheet(); openSheet('sheet-labs'); break;
      case 'open-about': R.renderAboutSheet(); openSheet('sheet-about'); break;
      case 'logout': doLogout(); break;
      case 'switch-group': switchGroup(arg); break;
      case 'demo-approve': approveMine(arg); break;
      case 'cloud-check-pending': approveMine(arg || pendingGroupId); break;
      case 'open-owner': closeSheet(); openOwnerPanel(); break;
      case 'group-new': closeSheet(); showView('view-group'); showGroupStep('create'); break;
      case 'group-join-open': closeSheet(); showView('view-group'); showGroupStep('join'); break;
      case 'group-manage': {
        const s = C.state;
        const g = s.groups.find((x) => x.id === arg);
        if (!g) break;
        if (g.owner === s.user.name) { s.activeGroupId = g.id; C.save(); R.renderTopbar(); if (currentTab === 'account') R.renderAccount(); openOwnerPanel('members'); }
        else { R.renderMembersSheet(g.id); openSheet('sheet-admin'); }
        break;
      }
      case 'edit-profile': openProfile(); break;
      case 'set-theme':
        if (!C.isDarkTheme(arg) && !C.LIGHT_THEMES.includes(arg)) break;
        C.state.theme = arg; C.save(); afterThemeChange();
        R.toast(t('themes.set', { name: t('themes.names.' + arg) }));
        break;
      case 'set-lang': setLang(arg); R.renderLangSheet(); break;
      case 'upload-kind': {
        syncUpload();
        const keep = R.upload;
        R.upload = emptyUpload(arg);
        R.upload.title = keep.title || ''; R.upload.desc = keep.desc || '';
        R.renderUploadSheet();
        break;
      }
      case 'upload-pick': {
        const fi = $('uploadFile');
        if (fi) fi.click();
        break;
      }
      case 'upload-demo':
        syncUpload();
        if (R.upload.kind === 'zip') { R.upload.zipBusy = true; R.upload.zip = null; R.upload.file = ''; R.renderUploadSheet(); setTimeout(demoZipArchive, 280); }
        else { R.upload.file = R.demoFileName(R.upload.kind); R.renderUploadSheet(); }
        break;
      case 'upload-publish': publishUpload(e); break;
      case 'upload-zip-confirm': publishZip(e); break;
      case 'upload-zip-cancel': {
        const keep = R.upload;
        R.upload = emptyUpload('zip');
        R.upload.title = keep.title || ''; R.upload.desc = keep.desc || '';
        R.renderUploadSheet();
        break;
      }
      case 'profile-avatar': {
        syncProfile();
        const a = C.AVATARS[parseInt(arg, 10)];
        if (a && R.profileDraft) { R.profileDraft.emoji = a[0]; R.profileDraft.color = a[1]; R.profileDraft.photo = ''; R.renderProfileSheet(); }
        break;
      }
      case 'profile-photo-pick': { const fi = $('profilePhotoFile'); if (fi) fi.click(); break; }
      case 'profile-photo-remove': {
        syncProfile();
        if (R.profileDraft) { R.profileDraft.photo = ''; R.renderProfileSheet(); }
        break;
      }
      case 'profile-save': saveProfile(); break;
      case 'pin-media': togglePinMedia(arg); break;
      case 'fav-media': toggleFavorite(arg); break;
      case 'pin-comment': togglePinComment(R.sheetMediaId, parseInt(arg, 10)); break;
      case 'pin-text-open': openPinText(); break;
      case 'pin-text-save': savePinText(); break;
      case 'pin-text-clear': clearPinText(); break;
      case 'viewer-like': {
        const m = toggleLike(R.viewerId);
        if (m) R.renderViewer();
        break;
      }
      case 'viewer-comment': openComments(R.viewerId); break;
      case 'viewer-share': shareMedia(R.viewerId); break;
      case 'short-like': {
        const m = toggleLike(arg);
        const shortEl = document.querySelector('.short[data-short="' + arg + '"]');
        if (m && shortEl) {
          const b = shortEl.querySelector('.rail-btn.like');
          if (b) { b.classList.toggle('liked', m.liked); const sp = b.querySelector('span'); if (sp) sp.textContent = m.likes; }
        }
        break;
      }
      case 'short-share': shareMedia(arg); break;
      case 'play-track': e.stopPropagation(); playTrack(arg); break;
      case 'like-track': {
        e.stopPropagation();
        toggleLike(arg);
        R.renderMusic();
        break;
      }
      case 'player-toggle': playerToggle(); break;
      case 'player-next': nextTrack(); break;
      case 'owner-tab': R.ownerTab = arg; R.ownerDangerConfirm = null; R.renderOwner(); break;
      case 'req-accept': ownerAccept(arg, true); break;
      case 'req-reject': ownerAccept(arg, false); break;
      case 'member-admin': toggleAdmin(arg); break;
      case 'member-mute': toggleMute(arg); break;
      case 'member-kick': kickMember(arg); break;
      case 'perm': togglePerm(arg, arg2); break;
      case 'code-copy': {
        const g = (arg && C.state.groups.find((x) => x.id === arg)) || C.activeGroup();
        if (g) { C.copyText(g.code); R.toast(t('group.codeCopied')); }
        break;
      }
      case 'code-regen': {
        const g = C.activeGroup();
        if (!g) break;
        if (cloudOn()) {
          CL.regenCode(g.id).then((r) => {
            R.renderOwner();
            R.toast(t('owner.newCodeToast', { code: r && r.code ? r.code : '' }));
          }).catch((err) => CL.fail(err));
          break;
        }
        const old = C.stripCode(g.code);
        let nc = C.genCode();
        while (C.stripCode(nc) === old || C.state.groups.some((x) => C.stripCode(x.code) === C.stripCode(nc))) nc = C.genCode();
        g.code = nc; C.save(); R.renderOwner();
        R.toast(t('owner.newCodeToast', { code: nc }));
        break;
      }
      case 'owner-danger': R.ownerDangerConfirm = arg; R.renderOwner(); break;
      case 'owner-danger-cancel': R.ownerDangerConfirm = null; R.renderOwner(); break;
      case 'owner-danger-confirm': confirmDanger(arg); break;
      case 'install-app':
      case 'labs-pwa': {
        const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
        if (standalone) { R.toast(t('labs.installed')); break; }
        if (installPrompt) {
          installPrompt.prompt();
          if (installPrompt.userChoice) installPrompt.userChoice.then(() => { installPrompt = null; }).catch(() => {});
          R.toast(t('labs.pwaToast'));
        } else if (location.protocol === 'file:') R.toast(t('labs.pwaFile'));
        else R.toast(t('labs.pwaUnsupported'));
        break;
      }
      case 'labs-clear-cache': R.toast(t('labs.cacheCleared')); break;
      default: break;
    }
  }

  /* ============================================================
     Démo (panneau bureau)
     ============================================================ */
  function demoEnsureOwner() {
    const s = C.state;
    if (!C.myGroups().length) {
      const g1 = s.groups.find((g) => g.id === 'g1');
      if (g1) {
        s.user.name = 'Chevalier577'; s.user.emoji = '😎'; s.user.color = 'g4';
        if (!s.user.bio) s.user.bio = DEFAULT_BIO;
        if (!s.user.status) s.user.status = DEFAULT_STATUS;
        s.activeGroupId = g1.id;
      }
    }
  }
  function demoJump(target, btn) {
    document.querySelectorAll('.demo-panel [data-jump]').forEach((b) => b.classList.toggle('current', b === btn));
    closeAllOverlays(); closeSheet();
    app.classList.remove('tab-media', 'tab-shorts', 'tab-music', 'tab-account');
    if (target === 'onb-lang') { showView('view-onboarding'); showOnbStep('lang'); return; }
    if (target === 'tuto') { showView('view-onboarding'); showOnbStep('tuto'); return; }
    if (target === 'auth') { showView('view-onboarding'); showOnbStep('auth'); return; }
    if (target === 'group') { syncGroupAccount(); showView('view-group'); showGroupStep('choose'); R.renderGroupSheet(); return; }
    demoEnsureOwner();
    const g = ensureActiveGroup();
    if (!g) { showView('view-group'); showGroupStep('choose'); return; }
    if (target === 'media' || target === 'shorts' || target === 'music' || target === 'account') { enterApp(target); return; }
    if (target === 'themes') { enterApp('account'); R.renderThemes(); openOverlay('ov-themes'); return; }
    if (target === 'owner') {
      const own = C.state.groups.find((x) => x.owner === C.state.user.name && C.myMember(x));
      if (!own) { enterApp('account'); R.toast(t('owner.onlyOwnerNote')); return; }
      C.state.activeGroupId = own.id; C.save(); enterApp('account'); openOwnerPanel(); return;
    }
    if (target === 'upload') { enterApp('media'); openUpload(); return; }
    if (target === 'viewer') {
      enterApp('media');
      const gm = C.activeGroup();
      if (gm.media.length) openViewer(gm.media[0].id);
      return;
    }
    if (target === 'comments') {
      enterApp('media');
      const gm = C.activeGroup();
      const withC = gm.media.find((m) => m.comments.length) || gm.media[0];
      if (withC) openComments(withC.id);
      return;
    }
    if (target === 'profile') { enterApp('account'); openProfile(); return; }
  }

  /* ============================================================
     Photo de profil (redimensionnée pour rester légère)
     ============================================================ */
  function readProfilePhoto(file) {
    if (!file || !/^image\//.test(file.type || '')) return R.toast(t('prof.photoError'));
    if (file.size > 5 * 1024 * 1024) return R.toast(t('prof.photoError'));
    if (!R.profileDraft) R.profileDraft = { emoji: C.state.user.emoji, color: C.state.user.color, photo: R.userPhoto(), name: C.state.user.name, bio: C.state.user.bio || '', status: C.state.user.status || '' };
    const finish = (dataUrl) => {
      if (!R.profileDraft) return;
      R.profileDraft.photo = dataUrl;
      R.renderProfileSheet();
    };
    const fallback = () => {
      const fr = new FileReader();
      fr.onload = () => finish(String(fr.result || ''));
      fr.onerror = () => R.toast(t('prof.photoError'));
      fr.readAsDataURL(file);
    };
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 288;
          const cv = document.createElement('canvas');
          cv.width = size; cv.height = size;
          const ctx = cv.getContext('2d');
          const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          const sx = ((img.naturalWidth || img.width) - side) / 2;
          const sy = ((img.naturalHeight || img.height) - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          finish(cv.toDataURL('image/jpeg', 0.86));
        } catch (err) { finish(String(fr.result || '')); }
      };
      img.onerror = () => R.toast(t('prof.photoError'));
      img.src = String(fr.result || '');
    };
    fr.onerror = fallback;
    fr.readAsDataURL(file);
  }

  /* ============================================================
     Shorts : gestes tactiles / souris
     ============================================================ */
  let shortGesture = null;
  let shortPressTimer = null;
  let shortTapTimer = null;
  let shortLastTap = null;
  let shortPausedByTap = null;

  R.stopShortVideos = function () {
    document.querySelectorAll('#shortsFeed video.short-media').forEach((v) => { try { v.pause(); } catch (e) { /* ignore */ } v.dataset.want = '0'; });
  };
  function paintShortState() {
    const ui = R.shortUI || {};
    const nodes = Array.prototype.slice.call(document.querySelectorAll('#shortsFeed .short'));
    const feed = $('shortsFeed');
    const fr = feed ? feed.getBoundingClientRect() : null;
    let bestId = null, bestRatio = 0;
    if (currentTab === 'shorts' && fr && fr.height > 0) {
      nodes.forEach((s) => {
        const r = s.getBoundingClientRect();
        const vis = Math.min(r.bottom, fr.bottom) - Math.max(r.top, fr.top);
        const ratio = Math.max(0, vis) / Math.max(1, Math.min(r.height, fr.height));
        if (ratio > bestRatio) { bestRatio = ratio; bestId = s.dataset.short; }
      });
      if (bestRatio < 0.5) bestId = null;
    }
    nodes.forEach((s) => {
      const cur = ui.id && ui.id === s.dataset.short;
      const speed = !!(cur && ui.speed2x);
      s.classList.toggle('paused', !!(cur && ui.paused));
      s.classList.toggle('speed2x', speed);
      if (currentTab !== 'shorts') return;
      const vid = s.querySelector('video.short-media');
      if (vid) {
        const want = s.dataset.short === bestId && !(cur && ui.paused);
        const rate = speed ? 2 : 1;
        try {
          if (vid.playbackRate !== rate) vid.playbackRate = rate;
          if (want) {
            if (vid.paused || vid.dataset.want !== '1') { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
          } else if (!vid.paused || vid.dataset.want !== '0') vid.pause();
          vid.dataset.want = want ? '1' : '0';
        } catch (e) { /* ignore */ }
      }
      let badge = s.querySelector('.speed-badge');
      if (speed) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'speed-badge';
          badge.setAttribute('aria-live', 'polite');
          badge.textContent = '×2';
          s.insertBefore(badge, s.querySelector('.short-paused'));
        }
      } else if (badge) badge.remove();
    });
  }
  function setShortUI(id, patch) {
    const base = (R.shortUI && R.shortUI.id === id) ? R.shortUI : { id, paused: false, speed2x: false };
    R.shortUI = Object.assign({}, base, patch, { id });
    paintShortState();
  }
  function toggleShortPause(id) {
    const cur = R.shortUI && R.shortUI.id === id;
    setShortUI(id, { paused: cur ? !R.shortUI.paused : true, speed2x: false });
  }
  function likeShortFromGesture(shortEl, x, y) {
    const id = shortEl.dataset.short;
    const m = findMedia(id);
    if (!m) return;
    if (!m.liked) toggleLike(id);
    const b = shortEl.querySelector('.rail-btn.like');
    if (b) { b.classList.toggle('liked', m.liked); const sp = b.querySelector('span'); if (sp) sp.textContent = m.likes; }
    R.burstHeart(shortEl, x, y);
  }
  function shortGestureDown(e) {
    if (e.isPrimary === false) return;
    const shortEl = e.target.closest('.short');
    if (!shortEl || e.target.closest('button, .short-rail')) return;
    shortGesture = { pointerId: e.pointerId, id: shortEl.dataset.short, el: shortEl, x: e.clientX, y: e.clientY, moved: false, long: false };
    clearTimeout(shortPressTimer);
    shortPressTimer = setTimeout(() => {
      const g = shortGesture;
      if (!g || g.moved) return;
      g.long = true;
      clearTimeout(shortTapTimer); shortTapTimer = null; shortLastTap = null;
      setShortUI(g.id, { paused: false, speed2x: true });
    }, 380);
  }
  function shortGestureMove(e) {
    const g = shortGesture;
    if (!g) return;
    if (Math.abs(e.clientX - g.x) > 10 || Math.abs(e.clientY - g.y) > 10) {
      g.moved = true;
      clearTimeout(shortPressTimer);
      if (g.long) { g.long = false; setShortUI(g.id, { speed2x: false }); }
    }
  }
  function shortGestureEnd(e) {
    const g = shortGesture;
    if (!g) return;
    if (e && e.pointerId != null && g.pointerId != null && e.pointerId !== g.pointerId) return;
    clearTimeout(shortPressTimer);
    shortGesture = null;
    if (g.long) { setShortUI(g.id, { speed2x: false }); return; }
    if (g.moved || (e && e.type === 'pointercancel')) return;
    const now = Date.now();
    if (shortLastTap && shortLastTap.id === g.id && now - shortLastTap.time < 320) {
      clearTimeout(shortTapTimer); shortTapTimer = null; shortLastTap = null;
      if (shortPausedByTap === g.id) { setShortUI(g.id, { paused: false }); shortPausedByTap = null; }
      likeShortFromGesture(g.el, e.clientX != null ? e.clientX : g.x, e.clientY != null ? e.clientY : g.y);
      return;
    }
    shortLastTap = { id: g.id, time: now };
    clearTimeout(shortTapTimer);
    shortTapTimer = setTimeout(() => {
      shortTapTimer = null; shortLastTap = null;
      toggleShortPause(g.id);
      shortPausedByTap = R.shortUI.paused ? g.id : null;
    }, 260);
  }
  function bindShortGestures() {
    const feed = $('shortsFeed');
    if (!feed) return;
    let raf = 0;
    feed.addEventListener('scroll', () => {
      if (!cloudOn()) return;
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; paintShortState(); });
    }, { passive: true });
    feed.addEventListener('pointerdown', shortGestureDown);
    feed.addEventListener('pointermove', shortGestureMove);
    feed.addEventListener('pointerup', shortGestureEnd);
    feed.addEventListener('pointercancel', shortGestureEnd);
    feed.addEventListener('contextmenu', (e) => { if (e.target.closest('.short') && !e.target.closest('button')) e.preventDefault(); });
  }

  /* ============================================================
     Écouteurs d'événements
     ============================================================ */
  function bindStatic() {
    // Langue (onboarding)
    document.querySelectorAll('#langList .lang-card[data-lang]').forEach((c) => {
      c.addEventListener('click', () => { onbLang = c.dataset.lang; markLangCard(onbLang); });
    });
    $('langContinue').addEventListener('click', () => {
      setLang(onbLang, true);
      showOnbStep('tuto');
    });
    $('skipToDemo').addEventListener('click', () => { demoLogin(); });
    // Tutoriel
    $('tutoSkip').addEventListener('click', () => showOnbStep('auth'));
    $('tutoNext').addEventListener('click', () => {
      const max = C.TUTORIAL_STEPS.length - 1;
      if ((R.tutoIdx || 0) < max) { R.tutoIdx = (R.tutoIdx || 0) + 1; renderOnbTuto(); }
      else showOnbStep('auth');
    });
    // Auth
    document.querySelectorAll('#authSeg button').forEach((b) => {
      b.addEventListener('click', () => { authMode = b.dataset.auth; renderAuth(); });
    });
    $('eyePass').addEventListener('click', () => {
      const p = $('authPass');
      p.type = p.type === 'password' ? 'text' : 'password';
    });
    const cb = $('captchaBtn');
    cb.addEventListener('pointerdown', captchaStart);
    cb.addEventListener('pointerup', captchaCancel);
    cb.addEventListener('pointerleave', captchaCancel);
    cb.addEventListener('pointercancel', captchaCancel);
    cb.addEventListener('contextmenu', (e) => e.preventDefault());
    $('authSubmit').addEventListener('click', submitAuth);
    $('forgotBtn').addEventListener('click', () => R.toast(t('auth.forgotToast')));
    // Groupes
    document.querySelectorAll('#view-group [data-goto]').forEach((b) => b.addEventListener('click', () => showGroupStep(b.dataset.goto)));
    document.querySelectorAll('#view-group [data-gback]').forEach((b) => b.addEventListener('click', () => showGroupStep('choose')));
    $('groupEmojiPick').addEventListener('click', (e) => {
      const b = e.target.closest('.emoji-opt');
      if (!b) return;
      groupDraftEmoji = b.dataset.emoji;
      buildEmojiPick();
    });
    $('createGroupBtn').addEventListener('click', createGroup);
    $('joinGroupBtn').addEventListener('click', joinGroup);
    $('groupCodeInput').addEventListener('input', (e) => {
      const el = e.target;
      const pos = el.selectionStart;
      const raw = el.value;
      const hadDash = raw.includes('-');
      let s = C.stripCode(raw).slice(0, 9);
      let out = s.length > 4 ? s.slice(0, 4) + '-' + s.slice(4) : s;
      if (!hadDash && s.length > 4) out = s;
      el.value = out;
      try { el.setSelectionRange(pos === raw.length ? out.length : Math.min(pos, out.length), pos === raw.length ? out.length : Math.min(pos, out.length)); } catch (err) { /* ignore */ }
    });
    $('demoApproveBtn').addEventListener('click', () => { if (pendingGroupId) approveMine(pendingGroupId); });
    $('cancelPendingBtn').addEventListener('click', cancelPending);
    $('switchAccountBtn').addEventListener('click', doLogout);
    // Topbar
    $('groupChip').addEventListener('click', () => { R.renderGroupSheet(); openSheet('sheet-group'); });
    $('topAvatarBtn').addEventListener('click', () => switchTab('account'));
    $('topBell').addEventListener('click', () => {
      const g = C.activeGroup();
      if (!g) return;
      if (C.isOwner(g)) {
        if (g.requests.length) { openOwnerPanel('requests'); }
        else R.toast(t('notif.none'));
      } else R.toast(t('notif.none'));
    });
    // Onglets
    document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    // Recherche & filtres médias
    $('mediaSearch').addEventListener('input', () => R.renderMedia());
    $('mediaChips').addEventListener('click', (e) => {
      const c = e.target.closest('.chip[data-filter]');
      if (!c) return;
      document.querySelectorAll('#mediaChips .chip').forEach((x) => x.classList.toggle('active', x === c));
      R.renderMedia();
    });
    // FAB
    $('fabUpload').addEventListener('click', openUpload);
    // Musique
    $('playAllBtn').addEventListener('click', () => {
      const tr = musicTracks();
      if (!tr.length) return R.toast(t('music.noTracks'));
      R.player.currentId = tr[0].id; R.player.elapsed = 0; R.player.playing = true;
      R.renderMusic();
    });
    const randBtn = $('musicRandomBtn');
    if (randBtn) randBtn.addEventListener('click', () => R.playRandomTrack());
    // Shorts : gestes (tap = pause, double-tap = j'aime, maintenir = ×2)
    bindShortGestures();
    // Backdrop
    $('backdrop').addEventListener('click', () => { closeAllOverlays(); closeSheet(); });
    // Overlays : fermer
    document.querySelectorAll('.overlay [data-close-overlay]').forEach((b) => {
      b.addEventListener('click', () => closeOverlay(b.closest('.overlay')));
    });
    // Viewer : téléchargement
    $('viewerDownload').addEventListener('click', () => {
      const g = C.activeGroup();
      if (g && g.downloadEnabled === false) { R.toast(t('viewer.downloadOff')); return; }
      if (cloudOn()) {
        const m = g && g.media.find((x) => x.id === R.viewerId);
        const url = m ? CL.fileUrl(g.id, m, true) : '';
        if (url) {
          const a = document.createElement('a');
          a.href = url; a.download = (m.file && m.file.name) || 'fichier';
          a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
          R.toast(t('viewer.downloaded'));
        } else {
          R.toast(t('viewer.downloaded'));
        }
        return;
      }
      R.toast(t('viewer.downloaded'));
    });
    // Démo
    document.querySelectorAll('.demo-panel [data-jump]').forEach((b) => {
      b.addEventListener('click', () => demoJump(b.dataset.jump, b));
    });
    $('demoReset').addEventListener('click', () => {
      if (cloudOn()) {
        CL.stopPolling();
        CL.logout().catch(() => {}).then(() => { C.reset(); location.hash = ''; location.reload(); });
        return;
      }
      C.reset();
      try { window.location.reload(); } catch (err) { location.href = location.pathname; }
    });
    // Clavier
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeSheet(); const o = document.querySelectorAll('.overlay.open'); if (o.length) closeOverlay(o[o.length - 1]); }
    });
  }

  function bindDelegated() {
    app.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) { handleAction(actionEl.dataset.action, e, actionEl); return; }
      const toggleEl = e.target.closest('[data-toggle]');
      if (toggleEl) { handleToggle(toggleEl.dataset.toggle); return; }
      const closeSheetEl = e.target.closest('[data-close-sheet]');
      if (closeSheetEl) { closeSheet(); return; }
    });
    app.addEventListener('input', (e) => {
      const id = e.target.id;
      if (id === 'uploadTitle') R.upload.title = e.target.value;
      else if (id === 'uploadDesc') R.upload.desc = e.target.value;
      else if (id === 'pinTextInput') R.pinTextDraft = e.target.value;
      else if (id === 'profName') { if (R.profileDraft) R.profileDraft.name = e.target.value; }
      else if (id === 'profBio') { if (R.profileDraft) R.profileDraft.bio = e.target.value; }
      else if (id === 'profStatus') { if (R.profileDraft) R.profileDraft.status = e.target.value; }
    });
    app.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (e.target.id === 'uploadFile' && file) {
        if (R.upload.kind === 'zip') readZipFile(file);
        else { R.upload.file = file.name; R.upload.blob = file; R.renderUploadSheet(); }
      } else if (e.target.id === 'profilePhotoFile' && file) {
        readProfilePhoto(file);
      }
    });
    app.addEventListener('submit', (e) => {
      if (e.target.id === 'commentForm') submitComment(e);
    });
  }

  /* ============================================================
     Connexion démo (Chevalier577)
     ============================================================ */
  function demoLogin() {
    if (window.CLOUD && window.CLOUD.enabled) { showOnbStep('auth'); return; }
    const s = C.state;
    s.user.name = 'Chevalier577'; s.user.emoji = '😎'; s.user.color = 'g4';
    if (!s.user.bio) s.user.bio = DEFAULT_BIO;
    if (!s.user.status) s.user.status = DEFAULT_STATUS;
    s.lang = s.lang || 'fr';
    const g = s.groups.find((x) => x.members.some((m) => m.name === 'Chevalier577')) || s.groups[0];
    s.activeGroupId = g ? g.id : null;
    s.onboarded = true;
    C.save();
    R.applyI18n();
    R.renderNames();
    resetCaptcha();
    enterApp('media');
  }

  /* ============================================================
     Initialisation
     ============================================================ */
  async function init() {
    let cloud = false;
    if (window.CLOUD) {
      try { cloud = await window.CLOUD.init(C); } catch (e) { cloud = false; }
    }
    if (cloud) {
      document.documentElement.classList.add('mode-cloud');
      document.body.classList.add('mode-cloud');
      CL.onSnapshot(function (raw, opts) {
        R.applyI18n(); R.renderNames();
        if (!C.state.onboarded) return;
        R.renderGroupSheet();
        if ($('view-main').classList.contains('active')) {
          R.renderTopbar(); R.renderPinnedBar(C.activeGroup());
          if (currentTab === 'media') R.renderMedia();
          else if (currentTab === 'shorts') R.renderShorts();
          else if (currentTab === 'music') R.renderMusic();
          else if (currentTab === 'account') R.renderAccount();
          if ($('ov-viewer').classList.contains('open') && R.viewerId) R.renderViewer();
          if ($('ov-owner').classList.contains('open')) R.renderOwner();
          if ($('sheet-comments').classList.contains('open') && R.sheetMediaId) R.renderCommentsSheet(R.sheetMediaId, true);
          if ($('sheet-admin').classList.contains('open')) { const ga = C.activeGroup(); if (ga) R.renderMembersSheet(ga.id); }
        }
        if ($('view-group').classList.contains('active')) {
          const pg = pendingGroupId && C.state.groups.find((x) => x.id === pendingGroupId);
          if (pg && C.myMember(pg)) {
            const id = pg.id; pendingGroupId = null;
            R.toast(t('group.approved', { name: pg.name }));
            C.state.activeGroupId = id; CL.setActiveGroup(id);
            enterApp('media');
          }
        }
      });
      CL.onUnauthorized = function () {
        CL.stopPolling();
        closeAllOverlays(); closeSheet();
        if (R.stopMusicAudio) R.stopMusicAudio();
        if (R.stopShortVideos) R.stopShortVideos();
        const s = C.state;
        s.groups = []; s.activeGroupId = null; s.onboarded = false;
        authMode = 'login';
        showView('view-onboarding');
        showOnbStep('auth');
      };
    }
    if (!cloud) C.load();
    onbLang = C.state.lang || 'fr';
    C.applyTheme();
    R.applyI18n();
    buildEmojiPick();
    markLangCard(onbLang);
    R.renderNames();
    R.renderGroupSheet();
    resetPendingBtn();
    bindStatic();
    bindDelegated();
    C.initBattery(() => {
      C.applyTheme();
      if ($('ov-themes').classList.contains('open')) R.renderThemes();
    });

    if (!C.state.onboarded) {
      showView('view-onboarding');
      // Mode cloud : un visiteur déjà connu (session expirée ou déconnecté) arrive
      // directement sur la connexion ; un tout nouvel arrivant voit d'abord la langue.
      if (cloud && window.CLOUD && (window.CLOUD.expired || window.CLOUD.returning)) {
        authMode = 'login';
        showOnbStep('auth');
        if (window.CLOUD.expired) R.toast(t('cloud.expired'), 2600);
      } else {
        showOnbStep('lang');
      }
    } else if (C.myGroups().length) {
      ensureActiveGroup();
      showView('view-main');
      R.renderTopbar();
      switchTab('media');
    } else {
      showView('view-group');
      showGroupStep('choose');
    }
    if (cloud && CL.token) CL.startPolling(15000);
    setInterval(tick, 1000);
    document.addEventListener('visibilitychange', () => {
      if (cloud && !document.hidden && CL.token) { cloudRefreshUI(); }
    });

    // PWA : service worker (utile une fois le site hébergé en HTTPS / GitHub Pages)
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* ignoré en local */ });
    }

    // Accès direct à un écran via l'ancre (ex. index.html#themes)
    const hash = (location.hash || '').replace(/^#/, '');
    const jumps = ['onb-lang', 'tuto', 'auth', 'group', 'media', 'shorts', 'music', 'account', 'themes', 'owner', 'upload', 'viewer', 'comments', 'profile'];
    if (!cloud && hash && jumps.includes(hash)) {
      const btn = document.querySelector('.demo-panel [data-jump="' + hash + '"]');
      demoJump(hash, btn);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { init(); });
  else init();
})();
