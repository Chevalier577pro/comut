/* ============================================================
   Comut — render.js
   Rendu des écrans : i18n, médias, shorts, musique, compte,
   thèmes, lecteur, feuilles (sheets)
   ============================================================ */
(function () {
  const R = window.R = {};
  const C = window.C;
  const t = C.t;
  const esc = C.esc;
  R.toast = C.toast;

  /* ---------- Icônes SVG ---------- */
  const IC = R.IC = {
    heart: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    comment: '<svg viewBox="0 0 24 24" class="ic"><path d="M20 12a8 8 0 0 1-8 8H5l-2 1.5V12a8 8 0 1 1 17 0z"/></svg>',
    share: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 15V4m0 0L8 8m4-4 4 4"/></svg>',
    play: '<svg viewBox="0 0 24 24" class="ic fill"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" class="ic fill"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>',
    next: '<svg viewBox="0 0 24 24" class="ic fill"><path d="M6 5.5v13l9-6.5z"/><rect x="16" y="5" width="3" height="14" rx="1"/></svg>',
    photo: '<svg viewBox="0 0 24 24" class="ic"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/></svg>',
    video: '<svg viewBox="0 0 24 24" class="ic"><rect x="3" y="6" width="12.5" height="12" rx="3"/><path d="m15.5 10.5 5-3v9l-5-3z"/></svg>',
    music: '<svg viewBox="0 0 24 24" class="ic"><path d="M9 18V5.5l10.5-2V16"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="17" cy="16" r="2.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" class="ic"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" class="ic"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 5v14M5 12h14"/></svg>',
    star: '<svg viewBox="0 0 24 24" class="ic"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1L3.2 9.4l6.1-.8z"/></svg>',
    mute: '<svg viewBox="0 0 24 24" class="ic"><path d="M11 5 6.5 9H3v6h3.5L11 19z"/><path d="m16 9.5 5 5m0-5-5 5"/></svg>',
    sound: '<svg viewBox="0 0 24 24" class="ic"><path d="M11 5 6.5 9H3v6h3.5L11 19z"/><path d="M15.5 9.5a3.6 3.6 0 0 1 0 5"/></svg>',
    swap: '<svg viewBox="0 0 24 24" class="ic"><path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/></svg>',
    copy: '<svg viewBox="0 0 24 24" class="ic"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M5.5 15.5h-1a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5H14A1.5 1.5 0 0 1 15.5 5v1"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" class="ic"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/></svg>',
    download: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 19.5h14"/></svg>',
    pin: '<svg viewBox="0 0 24 24" class="ic"><path d="M9.2 4h5.6l-.8 5 3.2 3.2v1.6H6.8v-1.6L10 9z"/><path d="M12 13.8V20"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" class="ic"><path d="M3 7h3.3c4.8 0 5.6 10 10.2 10H21"/><path d="m18 14 3 3-3 3"/><path d="M3 17h3.3c1.5 0 2.5-.9 3.4-2.1"/><path d="M14 7c.9 0 1.8.1 2.5.2H21"/><path d="m18 4 3 3-3 3"/></svg>',
    archive: '<svg viewBox="0 0 24 24" class="ic"><rect x="4" y="3.5" width="16" height="5" rx="1.4"/><path d="M5.5 8.5v10a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-10"/><path d="M10 12.5h4"/><path d="M10.5 3.5v2m3-2v2m-3 2v2"/></svg>'
  };
  R.kindIcon = (k) => (k === 'photo' ? IC.photo : k === 'video' ? IC.video : k === 'zip' ? IC.archive : IC.music);
  R.kindLabel = (k) => t('kind.' + k);
  R.timeLabel = (k) => t('time.' + k);
  R.isPhoto = (p) => typeof p === 'string' && /^(data:image\/|https?:|blob:)/.test(p);
  R.avatar = function (emoji, color, size, photo) {
    const photoHtml = (R.isPhoto(photo) && photo !== '') ? '<img class="av-img" src="' + esc(photo) + '" alt="">' : '';
    return '<span class="avatar ' + (size || 'sm') + ' ' + color + (photoHtml ? ' has-photo' : '') + '">' + (photoHtml || emoji) + '</span>';
  };
  R.userPhoto = () => R.isPhoto(C.state.user.photo) ? C.state.user.photo : '';
  R.memberPhoto = (m) => (m && R.isPhoto(m.photo)) ? m.photo : '';
  R.authorPhoto = (name) => (name && name === C.state.user.name) ? R.userPhoto() : '';
  R.roleBadge = (role) => '<span class="role-badge ' + role + '">' + esc(t('group.role' + role.charAt(0).toUpperCase() + role.slice(1))) + '</span>';
  R.canPin = (g) => !!(g && C.can('media', g));

  /* ---------- Mode cloud : fichiers réels servis par le backend ---------- */
  R.isCloud = () => !!(window.CLOUD && window.CLOUD.enabled);
  R.isTelegram = () => R.isCloud() && window.CLOUD.storage === 'telegram';
  R.mediaUrl = (m, dl) => (R.isCloud() && m && m.file && m.file.absUrl) ? window.CLOUD.fileUrl('', m, !!dl) : '';
  R.cloudCover = function (m) {
    const src = R.mediaUrl(m);
    if (!src) return '';
    if (m.kind === 'photo') return '<img class="cover-img" src="' + esc(src) + '" alt="" loading="lazy" decoding="async">';
    if (m.kind === 'video') return '<video class="cover-vid" src="' + esc(src) + '" muted playsinline preload="metadata"></video><span class="cover-play">' + IC.play + '</span>';
    return '';
  };

  /* ---------- État runtime ---------- */
  R.player = { currentId: null, playing: false, elapsed: 0 };
  R.ownerTab = 'requests';
  R.viewerId = null;
  R.sheetMediaId = null;
  R.upload = { kind: 'photo', file: '', title: '', desc: '', zip: null, zipName: '', zipBusy: false };
  R.profileDraft = null;
  R.pinTextDraft = '';
  R.shortUI = { id: null, paused: false, speed2x: false };
  R.ownerDangerConfirm = null;
  R.tutoDir = 1;

  /* ---------- i18n ---------- */
  R.applyI18n = function (root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    scope.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.setAttribute('placeholder', t(el.dataset.i18nPh)); });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => { el.setAttribute('title', t(el.dataset.i18nTitle)); });
    scope.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    document.documentElement.lang = C.state.lang;
  };

  /* ---------- Durée déterministe des pistes ---------- */
  R.trackDur = function (id) {
    let h = 0;
    for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 997;
    return 150 + (h % 80);
  };
  const fmtSec = R.fmtSec = (sec) => { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };

  /* ============================================================
     Groupes & topbar
     ============================================================ */
  R.renderNames = function () {
    const u = C.state.user;
    const a = document.getElementById('groupAccountName');
    if (a) a.textContent = u.name;
    const b = document.getElementById('groupConnectedName');
    if (b) b.textContent = u.name;
    const av = document.getElementById('topAvatar');
    if (av) {
      const ph = R.userPhoto();
      av.className = 'avatar sm ' + u.color + (ph ? ' has-photo' : '');
      av.innerHTML = ph ? '<img class="av-img" src="' + esc(ph) + '" alt="">' : esc(u.emoji);
    }
  };

  R.renderTopbar = function () {
    const g = C.activeGroup();
    const emoji = document.getElementById('topGroupEmoji');
    const name = document.getElementById('topGroupName');
    const badge = document.getElementById('topRoleBadge');
    if (!g) return;
    emoji.textContent = g.emoji; emoji.className = 'avatar md ' + g.color;
    name.textContent = g.name;
    const m = C.myMember(g);
    const role = m ? m.role : 'member';
    badge.textContent = t('group.role' + role.charAt(0).toUpperCase() + role.slice(1));
    badge.className = 'role-badge ' + role;
    const bell = document.getElementById('topBell');
    const dot = bell && bell.querySelector('.dot');
    if (dot) dot.style.display = (C.isOwner(g) && g.requests.length) ? '' : 'none';
  };

  R.renderPinnedBar = function (g) {
    const bar = document.getElementById('pinnedBar');
    if (!bar) return;
    if (!g) { bar.innerHTML = ''; return; }
    const canPin = R.canPin(g);
    const txt = (g.pinnedText || '').trim();
    if (!txt) {
      bar.innerHTML = canPin
        ? '<button class="pin-text-add" data-action="pin-text-open">' + IC.pin + ' ' + esc(t('pin.textAction')) + '</button>'
        : '';
      return;
    }
    bar.innerHTML = '<div class="pinned-banner">' +
        '<span class="pinned-ico">' + IC.pin + '</span>' +
        '<div class="pinned-txt"><small>' + esc(t('pin.textLabel')) + '</small><p>' + esc(txt) + '</p>' +
          (g.pinnedTextBy ? '<em>' + esc(t('pin.textBy', { name: g.pinnedTextBy })) + '</em>' : '') +
        '</div>' +
        (canPin
          ? '<div class="pinned-actions">' +
              '<button class="pin-mini" data-action="pin-text-open" aria-label="' + esc(t('pin.textEdit')) + '">✎</button>' +
              '<button class="pin-mini danger" data-action="pin-text-clear" aria-label="' + esc(t('pin.textRemove')) + '">✕</button>' +
            '</div>'
          : '') +
      '</div>';
  };

  R.renderMedia = function () {
    const g = C.activeGroup();
    const grid = document.getElementById('mediaGrid');
    if (!g || !grid) return;
    const activeChip = document.querySelector('#mediaChips .chip.active');
    const filter = activeChip ? activeChip.dataset.filter : 'all';
    const q = (document.getElementById('mediaSearch').value || '').trim().toLowerCase();
    let list = (g.media || []).slice();
    if (filter === 'photo' || filter === 'video') list = list.filter((m) => m.kind === filter);
    if (filter === 'fav') list = list.filter((m) => m.favorite === true);
    if (q) list = list.filter((m) => (m.title + ' ' + (m.desc || '') + ' ' + m.author).toLowerCase().includes(q));
    list.sort((a, b) => {
      const pa = a.pinned ? 1 : 0, pb = b.pinned ? 1 : 0;
      if (pa !== pb) return pb - pa;
      if (filter === 'popular') return b.likes - a.likes;
      if (filter === 'fav') return (b.favAt || 0) - (a.favAt || 0);
      return 0;
    });
    R.renderPinnedBar(g);
    const count = document.getElementById('mediaCount');
    if (count) count.textContent = (g.media || []).length;
    if (!list.length) {
      if (filter === 'fav' && !q && !(g.media || []).some((m) => m.favorite === true)) {
        grid.innerHTML = '<div class="empty-state fav-empty"><span class="fav-empty-ico">' + IC.star + '</span><b>' + esc(t('fav.noneTitle')) + '</b><small>' + esc(t('fav.noneSub')) + '</small></div>';
      } else {
        grid.innerHTML = '<div class="empty-state">' + esc(t(g.media.length ? 'media.noResults' : 'media.empty')) + '</div>';
      }
      return;
    }
    const canPin = R.canPin(g);
    const heights = [176, 214, 240, 190];
    grid.innerHTML = list.map((m, i) => {
      const h = m.tall ? 244 : heights[(i + m.id.length) % heights.length];
      const disc = m.kind === 'music' ? '<span class="disc"></span>' : '';
      const cloudMedia = R.cloudCover(m);
      return '<article class="media-card' + (m.pinned ? ' is-pinned' : '') + '">' +
        '<div class="cover ' + m.color + (m.tall ? ' tall' : '') + (cloudMedia ? ' has-media' : '') + '" style="--h:' + h + 'px" data-action="open-media:' + m.id + '">' +
          cloudMedia +
          '<span class="glass-pill tl">' + R.kindIcon(m.kind) + ' ' + esc(R.kindLabel(m.kind)) + '</span>' +
          '<span class="glass-pill tr">' + IC.heart + ' ' + m.likes + '</span>' +
          '<button class="glass-pill fav-btn' + (m.favorite ? ' on' : '') + '" data-action="fav-media:' + m.id + '" aria-pressed="' + (m.favorite ? 'true' : 'false') + '" aria-label="' + esc(t(m.favorite ? 'fav.remove' : 'fav.add')) + '" title="' + esc(t(m.favorite ? 'fav.remove' : 'fav.add')) + '">' + IC.star + '</button>' +
          (m.pinned ? '<span class="glass-pill pin-pill">' + IC.pin + ' ' + esc(t('pin.pinned')) + '</span>' : '') +
          (canPin ? '<button class="glass-pill pin-btn' + (m.pinned ? ' on' : '') + '" data-action="pin-media:' + m.id + '" aria-label="' + esc(t(m.pinned ? 'pin.mediaOff' : 'pin.media')) + '" title="' + esc(t(m.pinned ? 'pin.mediaOff' : 'pin.media')) + '">' + IC.pin + '</button>' : '') +
          disc + '<span class="cover-emoji">' + m.emoji + '</span>' +
          '<div class="cover-info"><h3>' + esc(m.title) + '</h3>' +
            '<div class="cover-meta">' + R.avatar(m.aEmoji, m.aColor, 'xs', R.isCloud() ? (m.aPhoto || '') : R.authorPhoto(m.author)) + ' ' + esc(m.author) + ' · ' + esc(t('timeShort.' + m.time)) + '</div>' +
          '</div>' +
        '</div></article>';
    }).join('');
  };

  /* ============================================================
     Shorts
     ============================================================ */
  R.shortsList = function (g) {
    return (g.media || []).filter((m) => m.kind !== 'music');
  };

  R.renderShorts = function () {
    const g = C.activeGroup();
    const feed = document.getElementById('shortsFeed');
    if (!g || !feed) return;
    const list = R.shortsList(g);
    const music = (g.media || []).filter((m) => m.kind === 'music');
    if (!list.length) {
      feed.innerHTML = '<div class="short g7" style="display:grid;place-items:center"><div class="empty-state" style="color:#fff">' + esc(t('media.empty')) + '</div></div>';
      return;
    }
    feed.innerHTML = list.map((m, i) => {
      const tr = music.length ? music[i % music.length] : null;
      const liked = m.liked ? ' liked' : '';
      const shareCls = g.shareEnabled ? '' : ' dim';
      const ui = R.shortUI || {};
      const cur = ui.id === m.id;
      const paused = cur && ui.paused;
      const speed = cur && ui.speed2x;
      const src = R.mediaUrl(m);
      const shortMedia = !src ? '' : (m.kind === 'photo'
        ? '<img class="short-media short-photo" src="' + esc(src) + '" alt="" loading="lazy" decoding="async">'
        : '<video class="short-media short-vid" data-short-vid="' + esc(m.id) + '" src="' + esc(src) + '" muted playsinline loop preload="metadata"></video>');
      return '<article class="short ' + m.color + (shortMedia ? ' has-media' : '') + (paused ? ' paused' : '') + (speed ? ' speed2x' : '') + '" data-short="' + m.id + '">' +
        '<span class="short-progress"><span style="--dur:' + (m.kind === 'video' ? 11 : 15) + 's"></span></span>' +
        (speed ? '<span class="speed-badge" aria-live="polite">×2</span>' : '') +
        '<div class="short-paused" aria-hidden="true">' +
          '<span class="sp-ico">' + IC.play + '</span>' +
          '<b>' + esc(t('shorts.paused')) + '</b>' +
          '<small>' + esc(t('shorts.resumeHint')) + '</small>' +
        '</div>' +
        shortMedia +
        '<span class="short-disc"></span>' +
        '<span class="short-emoji">' + m.emoji + '</span>' +
        '<div class="short-rail">' +
          '<button class="rail-btn like' + liked + '" data-action="short-like:' + m.id + '" aria-label="' + esc(t('viewer.like')) + '">' + IC.heart + '<span>' + m.likes + '</span></button>' +
          '<button class="rail-btn fav' + (m.favorite ? ' faved' : '') + '" data-action="fav-media:' + m.id + '" aria-pressed="' + (m.favorite ? 'true' : 'false') + '" aria-label="' + esc(t(m.favorite ? 'fav.remove' : 'fav.add')) + '">' + IC.star + '<span>' + esc(t('fav.btn')) + '</span></button>' +
          '<button class="rail-btn" data-action="open-comments:' + m.id + '" aria-label="' + esc(t('viewer.comment')) + '">' + IC.comment + '<span>' + m.comments.length + '</span></button>' +
          '<button class="rail-btn' + shareCls + '" data-action="short-share:' + m.id + '" aria-label="' + esc(t('viewer.share')) + '">' + IC.share + '<span>' + esc(t('viewer.share')) + '</span></button>' +
          (tr ? '<span class="rail-disc ' + tr.color + '">' + tr.emoji + '</span>' : '') +
        '</div>' +
        '<div class="short-info">' +
          '<span class="short-user">' + R.avatar(m.aEmoji, m.aColor, 'xs', R.isCloud() ? (m.aPhoto || '') : R.authorPhoto(m.author)) + ' ' + esc(m.author) + ' <span class="badge-soft">' + esc(R.kindLabel(m.kind)) + '</span></span>' +
          '<h3>' + esc(m.title) + '</h3>' +
          (m.desc ? '<p class="short-desc">' + esc(m.desc) + '</p>' : '') +
          (tr ? '<span class="short-track">' + IC.music + ' ' + esc(tr.title) + ' · ' + esc(tr.author) + '</span>' : '') +
        '</div>' +
      '</article>';
    }).join('');
  };

  R.burstHeart = function (shortEl, clientX, clientY) {
    const rect = shortEl.getBoundingClientRect();
    const b = document.createElement('span');
    b.className = 'heart-burst';
    b.textContent = '❤';
    b.style.left = (clientX - rect.left) + 'px';
    b.style.top = (clientY - rect.top) + 'px';
    shortEl.appendChild(b);
    setTimeout(() => b.remove(), 850);
  };

  /* ============================================================
     Musique
     ============================================================ */
  R.musicTracks = function (g) { return (g.media || []).filter((m) => m.kind === 'music'); };

  R.playRandomTrack = function () {
    const g = C.activeGroup();
    const tracks = g ? R.musicTracks(g) : [];
    if (!tracks.length) return R.toast(t('music.noTracks'));
    let pool = tracks.filter((x) => x.id !== R.player.currentId);
    if (!pool.length) pool = tracks;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    R.player.currentId = pick.id; R.player.elapsed = 0; R.player.playing = true;
    R.renderMusic();
    R.toast(t('music.randomToast', { title: pick.title }), 1800);
  };

  R.renderMusic = function () {
    const g = C.activeGroup();
    if (!g) return;
    const tracks = R.musicTracks(g);
    const featEl = document.getElementById('musicFeatured');
    const listEl = document.getElementById('trackList');
    const mpEl = document.getElementById('miniplayer');
    const cnt = document.getElementById('tracksCount');
    if (cnt) cnt.textContent = String(tracks.length);
    if (!tracks.length) {
      featEl.innerHTML = '';
      listEl.innerHTML = '<div class="empty-state">' + esc(t('music.noTracks')) + '</div>';
      mpEl.innerHTML = '';
      if (R.afterRenderMusic) R.afterRenderMusic(null);
      return;
    }
    if (R.player.currentId && !tracks.some((m) => m.id === R.player.currentId)) { R.player.currentId = null; R.player.playing = false; R.player.elapsed = 0; }
    const best = tracks.slice().sort((a, b) => b.likes - a.likes)[0];
    const bestPlaying = R.player.playing && R.player.currentId === best.id;
    featEl.innerHTML = '<div class="featured-card cover ' + best.color + '" data-action="play-track:' + best.id + '" style="height:168px">' +
      '<span class="feat-label">' + esc(t('music.featured')) + '</span>' +
      '<span class="feat-emoji">' + best.emoji + '</span>' +
      '<h3>' + esc(best.title) + '</h3>' +
      '<p>' + esc(t('music.by', { name: best.author })) + ' · ' + IC.heart + ' ' + best.likes + '</p>' +
      '<button class="feat-play" data-action="play-track:' + best.id + '" aria-label="' + esc(t('music.playAll')) + '">' + (bestPlaying ? IC.pause : IC.play) + '</button>' +
      '</div>';
    listEl.innerHTML = tracks.map((m) => {
      const playing = R.player.currentId === m.id && R.player.playing;
      const dur = R.trackDur(m.id);
      return '<div class="track' + (playing ? ' playing' : '') + '" data-action="play-track:' + m.id + '">' +
        '<span class="track-cover ' + m.color + '"><span>' + m.emoji + '</span></span>' +
        '<div class="track-meta"><b>' + esc(m.title) + '</b><span>' + esc(m.author) + ' · ' + fmtSec(dur) + '</span></div>' +
        '<button class="track-fav' + (m.favorite ? ' on' : '') + '" data-action="fav-media:' + m.id + '" aria-pressed="' + (m.favorite ? 'true' : 'false') + '" aria-label="' + esc(t(m.favorite ? 'fav.remove' : 'fav.add')) + '">' + IC.star + '</button>' +
        '<button class="track-like' + (m.liked ? ' liked' : '') + '" data-action="like-track:' + m.id + '" aria-label="' + esc(t('viewer.like')) + '">' + IC.heart + '</button>' +
        '<button class="track-play" data-action="play-track:' + m.id + '" aria-label="' + esc(t('music.playAll')) + '">' +
          (playing ? '<span class="eq"><i></i><i></i><i></i></span>' : IC.play) +
        '</button>' +
      '</div>';
    }).join('');
    const cur = tracks.find((m) => m.id === R.player.currentId) || tracks[0];
    const dur = R.trackDur(cur.id);
    const el = cur.id === R.player.currentId ? Math.min(R.player.elapsed, dur) : 0;
    const isCur = cur.id === R.player.currentId && R.player.playing;
    mpEl.innerHTML = '<div class="mp-main">' +
      '<span class="mp-cover ' + cur.color + '">' + cur.emoji + '</span>' +
      '<div class="mp-meta"><b>' + esc(cur.title) + '</b><span>' + esc(t('music.by', { name: cur.author })) + '</span></div>' +
      '<button class="mp-btn play" data-action="player-toggle" aria-label="' + esc(t('music.playAll')) + '">' + (isCur ? IC.pause : IC.play) + '</button>' +
      '<button class="mp-btn next" data-action="player-next" aria-label="' + esc(t('music.allTracks')) + '">' + IC.next + '</button>' +
      '</div>' +
      '<div class="mp-progress"><span class="mp-time" id="mpTimeCur">' + fmtSec(el) + '</span>' +
      '<div class="mp-bar"><span id="mpBarFill" style="width:' + Math.round(el / dur * 100) + '%"></span></div>' +
      '<span class="mp-time total">' + fmtSec(dur) + '</span></div>';
    if (R.afterRenderMusic) R.afterRenderMusic(cur);
  };

  R.updateMusicProgress = function () {
    const g = C.activeGroup();
    if (!g) return;
    const cur = R.musicTracks(g).find((m) => m.id === R.player.currentId);
    const bar = document.getElementById('mpBarFill');
    const time = document.getElementById('mpTimeCur');
    if (!cur || !bar) return;
    const audio = R.musicAudio;
    const real = !!(audio && audio.dataset.mid === cur.id && isFinite(audio.duration) && audio.duration > 0);
    const dur = real ? audio.duration : R.trackDur(cur.id);
    const el = real ? audio.currentTime : Math.min(R.player.elapsed, dur);
    bar.style.width = Math.round(el / dur * 100) + '%';
    if (time) time.textContent = fmtSec(el);
  };

  /* ============================================================
     Compte
     ============================================================ */
  R.renderAccount = function () {
    const s = C.state, u = s.user;
    const el = document.getElementById('accountContent');
    if (!el) return;
    let posts = 0, likes = 0;
    s.groups.forEach((g) => g.media.forEach((m) => { if (m.author === u.name) { posts++; likes += m.likes; } }));
    const groups = C.myGroups();
    const groupCards = groups.map((g) => {
      const m = C.myMember(g);
      const isOwner = m && m.role === 'owner';
      const sub = isOwner ? t('account.groupOwnerSub', { n: g.members.length }) : t('account.groupMemberSub', { n: g.members.length });
      const active = g.id === s.activeGroupId;
      return '<article class="group-card' + (active ? ' active' : '') + '">' +
        '<div class="gc-main">' +
          '<button class="gc-avatar" data-action="switch-group:' + g.id + '" aria-label="' + esc(t('group.switched', { name: g.name })) + '">' + R.avatar(g.emoji, g.color, 'md') + '</button>' +
          '<button class="group-card-info card-info-btn" data-action="switch-group:' + g.id + '">' +
            '<span class="gc-head">' +
              '<span class="gc-title"><b>' + esc(g.name) + '</b>' + (active ? '<span class="gc-current">' + IC.check + '</span>' : '') + '</span>' +
              (m ? R.roleBadge(m.role) : '') +
            '</span>' +
            '<small>' + esc(sub) + ' · ' + esc(t('group.gsheetCode', { code: g.code })) + '</small>' +
          '</button>' +
        '</div>' +
        '<div class="gc-actions">' +
          '<button class="btn btn-sm gc-manage" data-action="group-manage:' + g.id + '">' + esc(t('account.manage')) + '</button>' +
          '<button class="btn btn-sm gc-copy" data-action="code-copy:' + g.id + '" aria-label="' + esc(t('group.copyCodeAria', { code: g.code })) + '" title="' + esc(t('group.copyCode')) + '">' + IC.copy + '<span>' + esc(t('group.copyCode')) + '</span></button>' +
          (active ? '' : '<button class="btn btn-sm btn-primary gc-switch" data-action="switch-group:' + g.id + '">' + esc(t('group.openGroup')) + '</button>') +
        '</div>' +
        '</article>';
    }).join('');

    const row = (icon, title, sub, right, attrs) =>
      '<button class="list-row" ' + attrs + '><span class="list-ico">' + icon + '</span><span class="list-txt"><b>' + esc(title) + '</b>' +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (right || '') + '</button>';

    const sw = (key, on) => '<button class="switch' + (on ? ' on' : '') + '" data-toggle="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span></span></button>';
    const chev = '<svg viewBox="0 0 24 24" class="ic"><path d="m9 5 7 7-7 7"/></svg>';

    el.innerHTML =
      '<section class="profile-card">' +
        '<div class="profile-banner cover ' + u.color + '"></div>' +
        '<div class="profile-body">' +
          '<div class="profile-row">' +
            R.avatar(u.emoji, u.color, 'xl', R.userPhoto()) +
            '<button class="btn btn-sm btn-ghost" data-action="edit-profile">' + esc(t('account.edit')) + '</button>' +
          '</div>' +
          '<h2 class="profile-name">' + esc(u.name) + '</h2>' +
          '<div class="profile-sub"><span>' + esc(t('account.joined')) + '</span></div>' +
          (u.bio ? '<p class="profile-bio">' + esc(u.bio) + '</p>' : '') +
          '<div class="status-pill"><i></i><span>' + esc(u.status || t('account.defaultStatus')) + '</span></div>' +
          '<div class="stats">' +
            '<div><b>' + posts + '</b><span>' + esc(t('account.statPosts')) + '</span></div>' +
            '<div><b>' + groups.length + '</b><span>' + esc(t('account.statGroups')) + '</span></div>' +
            '<div><b>' + likes + '</b><span>' + esc(t('account.statLikes')) + '</span></div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<div class="list-label">' + esc(t('account.group')) + '</div>' +
      groupCards +
      '<p class="member-note">' + esc(t('account.memberNote')) + '</p>' +

      '<div class="list-label">' + esc(t('account.setLabel')) + '</div>' +
      '<div class="card-list">' +
        row('🎨', t('account.setAppearance'), t('themes.names.' + s.theme), chev, 'data-action="open-themes"') +
        row('🌐', t('account.setLanguage'), C.langName(s.lang), chev, 'data-action="open-lang"') +
        '<div class="list-row" style="cursor:default"><span class="list-ico">🔔</span><span class="list-txt"><b>' + esc(t('account.setNotif')) + '</b><small>' + esc(t('account.setNotifSub')) + '</small></span>' + sw('notify', s.notify) + '</div>' +
        row('👥', t('account.setMembers'), t('account.setMembersSub'), chev, 'data-action="open-members"') +
        row('⬆️', t('account.setUpload'), t('account.setUploadSub'), chev, 'data-action="open-upload"') +
      '</div>' +

      '<div class="list-label">' + esc(t('account.installLabel')) + '</div>' +
      '<div class="card-list">' +
        row('📲', t('account.install'), t('account.installSub'), chev, 'data-action="install-app"') +
      '</div>' +

      '<div class="list-label">' + esc(t('account.tutorial')) + '</div>' +
      '<div class="card-list">' +
        row('🎓', t('account.setTutorial'), t('account.setTutorialSub'), chev, 'data-action="open-tutorial"') +
        row('🧪', t('account.setLabs'), t('account.setLabsSub'), chev, 'data-action="open-labs"') +
        row('ℹ️', t('account.setAbout'), t('account.setAboutSub'), chev, 'data-action="open-about"') +
      '</div>' +

      '<div class="card-list">' +
        row('🚪', t('account.setLogout'), t('account.setLogoutSub'), '', 'data-action="logout"') +
      '</div>' +

      '<div class="offline-note"><span>📡 ' + esc(t('account.offlineNote')) + '</span></div>' +
      '<p class="account-foot">' + esc(t('account.foot')) + '</p>';
  };

  /* ============================================================
     Thèmes
     ============================================================ */
  function themeCard(id) {
    const p = C.THEME_PREVIEW[id];
    const active = C.state.theme === id;
    return '<button class="theme-card' + (active ? ' active' : '') + '" data-action="set-theme:' + id + '">' +
      '<span class="theme-prev" style="background:' + p.bg + '">' +
        '<span class="tp-card" style="background:' + p.card + '"></span>' +
        '<span class="tp-dot1" style="background:' + p.dot + '"></span>' +
        '<span class="tp-line1" style="background:' + p.l1 + '"></span>' +
        '<span class="tp-line2" style="background:' + p.l2 + '"></span>' +
        '<span class="tp-pill" style="background:' + p.pill + '"></span>' +
        '<span class="tp-pill2" style="background:' + p.pill2 + '"></span>' +
        '<span class="tp-bar" style="background:' + p.bar + '"></span>' +
        '<span class="tp-bar b2" style="background:' + p.pill2 + '"></span>' +
      '</span>' +
      '<span class="theme-name">' + esc(t('themes.names.' + id)) + '<span class="theme-check">✓</span></span>' +
    '</button>';
  }

  R.renderThemes = function () {
    const s = C.state;
    const body = document.getElementById('themesBody');
    if (!body) return;
    const autoActive = C.usesAutoDark();
    let hint = '';
    if (autoActive) hint = '<p class="hint">🌙 ' + esc(t('themes.autoOn')) + '</p>';
    else if (s.autoDark && !C.batterySupported()) hint = '<p class="hint">' + esc(t('themes.autoUnsupported')) + '</p>';
    body.innerHTML =
      '<div class="auto-card">' +
        '<div class="sw-row"><div class="sw-txt"><b>' + esc(t('themes.auto')) + '</b><small>' + esc(t('themes.autoSub')) + '</small></div>' +
          '<button class="switch' + (s.autoDark ? ' on' : '') + '" data-toggle="autoDark" aria-pressed="' + (s.autoDark ? 'true' : 'false') + '"><span></span></button></div>' +
        '<div class="sw-row' + (autoActive ? ' disabled' : '') + '"><div class="sw-txt"><b>' + esc(t('themes.darkManual')) + '</b><small>' + esc(t('themes.darkManualSub')) + '</small></div>' +
          '<button class="switch' + (s.manualDark ? ' on' : '') + '" data-toggle="manualDark" aria-pressed="' + (s.manualDark ? 'true' : 'false') + '"><span></span></button></div>' +
      '</div>' + hint +
      '<div class="demo-flag"><span>🔋 ' + esc(t('themes.demoFlag')) + '</span>' +
        '<button class="switch' + (s.demoEco ? ' on' : '') + '" data-toggle="demoEco" aria-pressed="' + (s.demoEco ? 'true' : 'false') + '"><span></span></button></div>' +
      '<div class="list-label">' + esc(t('themes.darkSection')) + '</div>' +
      '<div class="theme-grid">' + C.DARK_THEMES.map(themeCard).join('') + '</div>' +
      '<div class="list-label" style="margin-top:18px">' + esc(t('themes.lightSection')) + '</div>' +
      '<div class="theme-grid">' + C.LIGHT_THEMES.map(themeCard).join('') + '</div>';
  };

  /* ============================================================
     Autres feuilles
     ============================================================ */
  R.renderGroupSheet = function () {
    const s = C.state;
    const el = document.getElementById('sheet-group');
    if (!el) return;
    const mine = C.myGroups();
    const pend = [];
    s.groups.forEach((g) => g.requests.forEach((r) => { if (r.mine && r.name === s.user.name) pend.push(g); }));
    const items = mine.map((g) => {
      const m = C.myMember(g);
      const active = g.id === s.activeGroupId;
      return '<button class="gs-item' + (active ? ' active' : '') + '" data-action="switch-group:' + g.id + '">' +
        R.avatar(g.emoji, g.color, 'md') +
        '<span class="gs-info"><b>' + esc(g.name) + '</b><small>' + esc(t('group.membersN', { n: g.members.length })) + ' · ' + esc(t('group.gsheetCode', { code: g.code })) + '</small></span>' +
        (m ? R.roleBadge(m.role) : '') +
        (active ? '<span class="gs-check">' + IC.check + '</span>' : '') +
        '</button>';
    }).join('');
    const pendHtml = pend.length ? '<div class="list-label" style="margin-top:14px">' + esc(t('group.gsheetPending')) + '</div>' +
      pend.map((g) => '<div class="gs-item" style="cursor:default">' + R.avatar(g.emoji, g.color, 'md') +
        '<span class="gs-info"><b>' + esc(g.name) + '</b><small>' + esc(t('group.pendingStatus')) + '</small></span>' +
        '<button class="btn btn-sm btn-ghost" data-action="demo-approve:' + g.id + '">' + esc(t('group.demoApprove')) + '</button></div>').join('') : '';
    const ag = C.activeGroup();
    const ownerBtn = (ag && C.isOwner(ag))
      ? '<button class="btn btn-primary" data-action="open-owner"><span style="font-size:15px;line-height:1">⚙️</span> ' + esc(t('group.gsheetOwner')) + ' · ' + esc(ag.name) + '</button>'
      : '';
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('group.gsheetTitle')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' + (items || '<div class="empty-panel">' + esc(t('group.sub')) + '</div>') + pendHtml +
        '<div class="gs-actions">' + ownerBtn +
          '<button class="btn" data-action="group-new">' + IC.plus + ' ' + esc(t('group.gsheetCreate')) + '</button>' +
          '<button class="btn" data-action="group-join-open">' + IC.share + ' ' + esc(t('group.gsheetJoin')) + '</button>' +
        '</div>' +
      '</div>';
  };

  R.demoFileName = function (kind) {
    return t('upload.demo' + kind.charAt(0).toUpperCase() + kind.slice(1));
  };
  const UP_COLORS = { photo: 'g6', video: 'g10', music: 'g8', zip: 'g1' };
  const KIND_EMOJI = { photo: '🖼️', video: '🎬', music: '🎵', zip: '🗜️' };
  const KIND_ACCEPT = {
    photo: 'image/jpeg,image/png,image/gif,image/webp',
    video: 'video/mp4,video/webm,video/quicktime',
    music: 'audio/mpeg,audio/wav,audio/ogg',
    zip: '.zip,application/zip,application/x-zip-compressed'
  };
  const KIND_FMT = { photo: 'upload.fmtPhoto', video: 'upload.fmtVideo', music: 'upload.fmtMusic', zip: 'upload.fmtZip' };

  R.renderUploadSheet = function () {
    const el = document.getElementById('sheet-upload');
    if (!el) return;
    const u = R.upload;
    const kinds = ['photo', 'video', 'music', 'zip'];
    const selKind = u.kind;
    const isZip = selKind === 'zip';
    const chosen = u.file;

    const fileBlock =
      '<div class="field"><span>' + esc(t('upload.fileLabel')) + '</span>' +
        '<div class="dropzone' + (isZip ? ' dz-zip' : '') + '">' +
          (chosen
            ? '<div class="dz-file"><span class="dz-thumb cover ' + UP_COLORS[selKind] + '">' + KIND_EMOJI[selKind] + '</span><div class="dz-file-txt"><b>' + esc(chosen) + '</b><small>' + esc(t(isZip ? 'upload.zipFileSelected' : 'upload.selected')) + '</small></div>' +
                '<button class="btn btn-sm btn-ghost" data-action="upload-pick">' + esc(t('upload.change')) + '</button></div>'
            : '<div class="dz-ico">' + (isZip ? '🗜️' : '📤') + '</div><b>' + esc(t('upload.dropTitle')) + '</b>' +
                '<button class="btn btn-sm btn-ghost" data-action="upload-pick">' + esc(t('upload.pick')) + '</button>' +
                '<div style="margin-top:8px"><button class="link-btn" data-action="upload-demo">' + esc(t(isZip ? 'upload.zipDemo' : 'upload.demoFile')) + '</button></div>') +
          (isZip ? '' : '<p class="dz-fmt">' + esc(t(KIND_FMT[selKind])) + '</p>') +
          '<input type="file" id="uploadFile" hidden accept="' + KIND_ACCEPT[selKind] + '">' +
        '</div>' +
      '</div>';

    let content = '';
    if (isZip) {
      if (u.zipBusy) {
        content = '<div class="zip-busy"><span class="spin"></span><span>' + esc(t('upload.zipAnalyzing')) + '</span></div>';
      } else if (u.zip) {
        const z = u.zip;
        const total = z.items.length;
        const itemsHtml = z.items.map((it) =>
          '<li class="zip-item"><span class="zi-ico">' + KIND_EMOJI[it.kind] + '</span><span class="zi-name">' + esc(it.title) + '</span><span class="zi-kind k-' + it.kind + '">' + esc(t('kind.' + it.kind)) + '</span></li>').join('');
        const ignoredHtml = z.ignored.length
          ? '<div class="zip-ignored"><b>' + esc(t('upload.zipIgnored', { n: z.ignored.length })) + '</b><small>' + esc(t('upload.zipIgnoredWhy')) + '</small>' +
              '<div class="zip-ignored-list">' + z.ignored.map((x) => '<span>' + esc(x.path) + '</span>').join('') + '</div></div>'
          : '';
        content =
          '<div class="zip-report">' +
            '<div class="zip-report-head"><b>' + esc(t('upload.zipSummary')) + '</b><span class="zip-total">' + total + '</span></div>' +
            '<div class="zip-counts">' +
              '<span class="zc photo">' + KIND_EMOJI.photo + ' ' + esc(t('upload.zipPhotos', { n: z.counts.photo })) + '</span>' +
              '<span class="zc video">' + KIND_EMOJI.video + ' ' + esc(t('upload.zipVideos', { n: z.counts.video })) + '</span>' +
              '<span class="zc music">' + KIND_EMOJI.music + ' ' + esc(t('upload.zipMusics', { n: z.counts.music })) + '</span>' +
            '</div>' +
            (total
              ? '<ul class="zip-list">' + itemsHtml + '</ul>'
              : '<div class="zip-empty">' + esc(t('upload.zipEmpty')) + '</div>') +
            ignoredHtml +
          '</div>';
      } else {
        content = '<div class="zip-hint">' + IC.archive + ' <span>' + esc(t('upload.fmtZip')) + '</span></div>';
      }
    } else {
      content =
        '<label class="field"><span>' + esc(t('upload.titleLabel')) + '</span><input id="uploadTitle" maxlength="60" placeholder="' + esc(t('upload.titlePh')) + '" value="' + esc(u.title) + '"></label>' +
        '<label class="field"><span>' + esc(t('upload.descLabel')) + '</span><textarea id="uploadDesc" maxlength="240" placeholder="' + esc(t('upload.descPh')) + '">' + esc(u.desc) + '</textarea></label>';
    }

    let footer;
    if (isZip) {
      const totalZip = u.zip ? u.zip.items.length : 0;
      const ready = !!(totalZip && !u.zipBusy);
      const zipNote = u.zip ? (totalZip ? t('upload.zipConfirmNote', { n: totalZip }) : '') : t('upload.zipNeedFile');
      footer =
        '<div class="zip-confirm-wrap">' +
          (zipNote ? '<p class="zip-confirm-note">' + esc(zipNote) + '</p>' : '') +
          '<div class="zip-confirm-row">' +
            '<button class="btn zip-cancel" data-action="upload-zip-cancel">' + esc(t('upload.zipCancel')) + '</button>' +
            '<button class="btn btn-primary zip-go" data-action="upload-zip-confirm"' + (ready ? '' : ' disabled') + '>' + esc(t('upload.zipConfirm')) + '</button>' +
          '</div>' +
        '</div>';
    } else {
      footer = '<button class="btn btn-primary btn-block upload-btn" data-action="upload-publish"><span class="progress-fill"></span><span class="btn-label">' + esc(t('upload.publish')) + '</span></button>' +
        '<p class="upload-note">☁️ ' + esc(t(R.isCloud() ? (R.isTelegram() ? 'cloud.uploadNoteTg' : 'cloud.uploadNote') : 'upload.note')) + '</p>';
    }

    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('upload.sheetTitle')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' +
        '<div class="utypes utypes-4">' + kinds.map((k) =>
          '<button class="utype' + (k === selKind ? ' sel' : '') + '" data-action="upload-kind:' + k + '"><span class="u-emoji">' + KIND_EMOJI[k] + '</span>' + esc(t('upload.' + k)) + '</button>').join('') +
        '</div>' +
        fileBlock + content +
      '</div>' +
      footer;
  };

  R.renderCommentsSheet = function (mediaId, keepScroll) {
    const el = document.getElementById('sheet-comments');
    const g = C.activeGroup();
    if (!el || !g) return;
    const m = g.media.find((x) => x.id === mediaId);
    if (!m) return;
    R.sheetMediaId = mediaId;
    const prevBody = el.querySelector('.sheet-body');
    const prevScroll = prevBody ? prevBody.scrollTop : null;
    const canPin = R.canPin(g);
    const u = C.state.user;
    const ordered = m.comments
      .map((c, idx) => ({ c, idx }))
      .sort((a, b) => ((b.c.pinned ? 1 : 0) - (a.c.pinned ? 1 : 0)) || (a.idx - b.idx));
    const listHtml = m.comments.length
      ? ordered.map(({ c, idx }) => '<div class="comment-item' + (c.pinned ? ' pinned' : '') + '">' +
          R.avatar(c.emoji, c.color, 'sm', c.name === u.name ? R.userPhoto() : (R.isCloud() ? (c.photo || '') : '')) +
          '<div class="c-body"><div class="c-head"><b>' + esc(c.name) + '</b>' +
            (c.pinned ? '<span class="pin-tag">' + IC.pin + ' ' + esc(t('pin.pinned')) + '</span>' : '') +
            '<small>' + esc(t('time.' + c.time)) + '</small>' +
          '</div><p>' + esc(c.text) + '</p></div>' +
          (canPin
            ? '<button class="c-pin' + (c.pinned ? ' on' : '') + '" data-action="pin-comment:' + idx + '" aria-label="' + esc(t(c.pinned ? 'pin.commentOff' : 'pin.comment')) + '" title="' + esc(t(c.pinned ? 'pin.commentOff' : 'pin.comment')) + '">' + IC.pin + '</button>'
            : '') +
          '</div>').join('')
      : '';
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('viewer.commentsTitle')) + ' · ' + m.comments.length + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' +
        (g.commentsEnabled === false
          ? '<div class="comments-off">' + esc(t('viewer.commentsDisabled')) + '</div>'
          : '<div class="comments-list">' + (listHtml || '<div class="comments-off">' + esc(t('viewer.noComments')) + '</div>') + '</div>') +
      '</div>' +
      (g.commentsEnabled === false ? '' :
        '<form class="comment-form" id="commentForm" autocomplete="off"><input id="commentInput" maxlength="200" placeholder="' + esc(t('viewer.writeComment')) + '"><button type="submit" aria-label="' + esc(t('viewer.send')) + '">' + IC.share + '</button></form>');
    const body = el.querySelector('.sheet-body');
    if (body) body.scrollTop = (keepScroll && prevScroll != null) ? prevScroll : body.scrollHeight;
  };

  R.renderPinTextSheet = function () {
    const el = document.getElementById('sheet-pintext');
    if (!el) return;
    const g = C.activeGroup();
    if (!g) return;
    const current = (g.pinnedText || '').trim();
    const draft = R.pinTextDraft != null ? R.pinTextDraft : current;
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t(current ? 'pin.textEdit' : 'pin.textAction')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' +
        '<div class="pin-text-intro"><span class="pin-intro-ico">' + IC.pin + '</span><div><b>' + esc(t('pin.textLabel')) + '</b><small>' + esc(t('pin.textSub')) + '</small></div></div>' +
        '<label class="field"><span>' + esc(t('pin.textLabel')) + '</span><textarea id="pinTextInput" maxlength="180" placeholder="' + esc(t('pin.textPh')) + '">' + esc(draft) + '</textarea></label>' +
      '</div>' +
      '<div class="pin-text-actions">' +
        (current ? '<button class="btn btn-ghost" data-action="pin-text-clear">' + esc(t('pin.textRemove')) + '</button>' : '<button class="btn btn-ghost" data-close-sheet>' + esc(t('owner.cancel')) + '</button>') +
        '<button class="btn btn-primary" data-action="pin-text-save">' + esc(t(current ? 'pin.textUpdate' : 'pin.textSave')) + '</button>' +
      '</div>';
  };

  R.renderProfileSheet = function () {
    const el = document.getElementById('sheet-profile');
    if (!el) return;
    if (!R.profileDraft) {
      const u = C.state.user;
      R.profileDraft = { emoji: u.emoji, color: u.color, photo: R.userPhoto(), name: u.name, bio: u.bio || '', status: u.status || '' };
    }
    const d = R.profileDraft;
    if (typeof d.photo !== 'string') d.photo = '';
    const hasPhoto = R.isPhoto(d.photo);
    const picks = C.AVATARS.map((a, i) =>
      '<button class="av-opt ' + a[1] + (!hasPhoto && a[0] === d.emoji ? ' sel' : '') + '" data-action="profile-avatar:' + i + '" aria-pressed="' + (!hasPhoto && a[0] === d.emoji ? 'true' : 'false') + '">' + a[0] + '</button>').join('');
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('prof.title')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' +
        '<div class="prof-head"><span class="prof-preview" id="profPreview">' + R.avatar(d.emoji, d.color, 'xl', hasPhoto ? d.photo : '') + '</span>' +
          '<div class="prof-head-txt"><b>' + esc(t('prof.avatar')) + '</b><small class="muted">' + esc(t(hasPhoto ? 'prof.photo' : 'prof.emoji')) + '</small></div>' +
        '</div>' +
        '<div class="prof-photo">' +
          '<div class="prof-photo-btns">' +
            '<button class="btn btn-sm" data-action="profile-photo-pick">📷 ' + esc(t(hasPhoto ? 'prof.changePhoto' : 'prof.pickPhoto')) + '</button>' +
            (hasPhoto ? '<button class="btn btn-sm btn-ghost prof-photo-rm" data-action="profile-photo-remove">' + esc(t('prof.removePhoto')) + '</button>' : '') +
          '</div>' +
          '<small class="prof-photo-hint">' + esc(t('prof.photoHint')) + '</small>' +
          '<input type="file" id="profilePhotoFile" hidden accept="image/png,image/jpeg,image/gif,image/webp">' +
        '</div>' +
        '<div class="av-pick-title">' + esc(t('prof.emoji')) + '</div>' +
        '<div class="av-pick' + (hasPhoto ? ' dim' : '') + '">' + picks + '</div>' +
        '<div style="height:14px"></div>' +
        '<label class="field"><span>' + esc(t('prof.name')) + '</span><input id="profName" maxlength="24" placeholder="' + esc(t('prof.namePh')) + '" value="' + esc(d.name) + '"></label>' +
        '<label class="field"><span>' + esc(t('prof.bio')) + '</span><textarea id="profBio" maxlength="160" placeholder="' + esc(t('prof.bioPh')) + '">' + esc(d.bio) + '</textarea></label>' +
        '<label class="field"><span>' + esc(t('prof.status')) + '</span><input id="profStatus" maxlength="48" placeholder="' + esc(t('prof.statusPh')) + '" value="' + esc(d.status) + '"></label>' +
      '</div>' +
      '<button class="btn btn-primary btn-block" data-action="profile-save">' + esc(t('prof.save')) + '</button>';
  };

  R.renderLangSheet = function () {
    const el = document.getElementById('sheet-lang');
    if (!el) return;
    const s = C.state;
    const rows = ['fr', 'en', 'es', 'de'].map((code) => {
      return '<button class="lang-row' + (s.lang === code ? ' sel' : '') + '" data-action="set-lang:' + code + '"><span class="flag f-' + code + '"></span><span class="lang-name">' + esc(C.langName(code)) + '</span>' +
        (code === 'fr' ? '<span class="lang-tag">' + esc(t('lang.default')) + '</span>' : '') +
        (s.lang === code ? '<span class="gs-check">' + IC.check + '</span>' : '') + '</button>';
    }).join('');
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('lang.title')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' + rows +
        '<div class="lang-row disabled"><span class="flag globe">🌍</span><span class="lang-name">' + esc(t('lang.more')) + '</span><span class="lang-tag">' + esc(t('lang.soon')) + '</span></div>' +
      '</div>';
  };

  R.renderMembersSheet = function (groupId) {
    const el = document.getElementById('sheet-admin');
    const g = C.state.groups.find((x) => x.id === groupId) || C.activeGroup();
    if (!el || !g) return;
    const list = g.members.slice().sort((a, b) => ({ owner: 0, admin: 1, member: 2 }[a.role] - { owner: 0, admin: 1, member: 2 }[b.role]));
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('account.setMembers')) + ' · ' + g.members.length + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body"><div class="panel-list">' +
        list.map((m) => '<div class="panel-item">' + R.avatar(m.emoji, m.color, 'sm', R.memberPhoto(m)) +
          '<div class="pi-info"><b>' + esc(m.name) + (m.name === C.state.user.name ? ' <span class="you-tag">' + esc(t('owner.you')) + '</span>' : '') + '</b>' +
          '<small>' + esc(t('owner.joined', { time: t('timeShort.' + m.joined).toLowerCase() })) + (m.muted ? ' · 🔇 ' + esc(t('owner.mutedShort')) : '') + '</small></div>' +
          R.roleBadge(m.role) +
          '</div>').join('') +
      '</div>' +
      (C.isOwner(g) ? '<p class="owner-note">' + esc(t('owner.adminHint')) + '</p>' : '<p class="owner-note">' + esc(t('owner.onlyOwnerNote')) + '</p>') +
      '</div>';
  };

  R.renderLabsSheet = function () {
    const el = document.getElementById('sheet-labs');
    if (!el) return;
    const s = C.state;
    const sw = (key, on) => '<button class="switch' + (on ? ' on' : '') + '" data-toggle="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(key) + '"><span></span></button>';
    const swRow = (title, sub, key, on) => '<div class="lab-row"><div class="lab-txt"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></div>' + sw(key, on) + '</div>';
    const actRow = (icon, title, sub, action) => '<button class="lab-row lab-btn" data-action="' + action + '"><span class="lab-ico">' + icon + '</span><span class="lab-txt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>';
    const infoRow = (icon, title, sub) => '<div class="lab-row"><span class="lab-ico">' + icon + '</span><div class="lab-txt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div></div>';
    const kv = (k, v) => '<div class="lab-kv"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>';
    const cl0 = R.isCloud();
    const tg = R.isTelegram();
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('labs.title')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body labs-body">' +
        '<div class="list-label">' + esc(t('labs.expLabel')) + '</div>' +
        '<div class="labs-card">' +
          swRow(t('labs.dataSaver'), t('labs.dataSaverSub'), 'dataSaver', s.dataSaver) +
          swRow(t('labs.offline'), t('labs.offlineSub'), 'offlineCache', s.offlineCache) +
          swRow(t('labs.reduce'), t('labs.reduceSub'), 'reduceMotion', s.reduceMotion) +
          actRow('🧹', t('labs.clearCache'), t('labs.clearCacheSub'), 'labs-clear-cache') +
        '</div>' +
        '<div class="list-label">' + esc(t('labs.advLabel')) + '</div>' +
        '<div class="labs-card">' +
          infoRow('☁️', t(cl0 ? (tg ? 'cloud.storageTgTitle' : 'cloud.storageTitle') : 'labs.telegram'), t(cl0 ? (tg ? 'cloud.storageTgSub' : 'cloud.storageSub') : 'labs.telegramSub')) +
          '<div class="labs-sep"></div>' +
          infoRow('🛠️', t('labs.diag'), t('labs.diagSub')) +
          '<div class="labs-diag">' +
            kv(t('labs.diagBackend'), t(cl0 ? 'cloud.diagBackendVal' : 'labs.diagBackendVal')) +
            kv(t('labs.diagStorage'), t(cl0 ? (tg ? 'cloud.diagStorageTgVal' : 'cloud.diagStorageVal') : 'labs.diagStorageVal')) +
            kv(t('labs.diagVersion'), t('labs.diagVersionVal')) +
          '</div>' +
        '</div>' +
      '</div>';
  };

  R.renderAboutSheet = function () {
    const el = document.getElementById('sheet-about');
    if (!el) return;
    const cl = R.isCloud();
    const rows = [
      ['version', cl ? 'cloud.versionVal' : 'about.versionVal'], ['owner', 'owner'],
      ['storage', cl ? (R.isTelegram() ? 'cloud.storageTgVal' : 'cloud.storageVal') : 'about.storageVal'], ['host', 'hostVal'],
      ['backend', cl ? 'cloud.backendVal' : 'about.backendVal']
    ].map((p) => '<div class="about-row"><span>' + esc(t('about.' + p[0])) + '</span><b>' + esc(t(p[1].indexOf('.') >= 0 ? p[1] : 'about.' + p[1])) + '</b></div>').join('');
    el.innerHTML =
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><h3>' + esc(t('about.title')) + '</h3><button class="sheet-close" data-close-sheet>✕</button></div>' +
      '<div class="sheet-body">' +
        '<div class="lockup mini" style="margin:2px 0 12px"><span class="logo md"><svg viewBox="0 0 24 24"><path d="M8.6 5.6v12.8a1.2 1.2 0 0 0 1.84 1.02l10.2-6.4a1.2 1.2 0 0 0 0-2.04L10.44 4.58A1.2 1.2 0 0 0 8.6 5.6z"/></svg></span></div>' +
        '<p class="sheet-lead" style="text-align:center">' + esc(t('about.lead')) + '</p>' +
        '<div class="card-list" style="padding:2px 14px">' + rows + '</div>' +
        '<p class="hint" style="text-align:center">' + esc(t(cl ? 'cloud.aboutNote' : 'about.note')) + '</p>' +
      '</div>';
  };

  /* ---------- Tutoriel (partagé onboarding + overlay) ---------- */
  R.tutoArtHtml = function (i) {
    if (i === 0) {
      return '<div class="scene scene-1">' +
        '<div class="fcard fc-a"><span class="big-emoji">🏕️</span><div><b>Les Copains</b><small>' + esc(t('group.roleOwner')) + ' · 6</small></div></div>' +
        '<div class="fcard dark mono fc-b"><span class="code-ico">#</span>AT5D-T75H0</div>' +
        '<div class="fcard fc-c"><span class="big-emoji">🔒</span><div><b>' + esc(t('tut.s1chip')) + '</b><small>' + esc(t('nav.shorts')) + '</small></div></div>' +
      '</div>';
    }
    if (i === 1) {
      return '<div class="scene scene-2">' +
        '<div class="fcard icon-card fc-a"><span class="big-emoji">🖼️</span><b>' + esc(t('upload.photo')) + '</b></div>' +
        '<div class="fcard icon-card dark fc-b"><span class="big-emoji">🎬</span><b>' + esc(t('upload.video')) + '</b></div>' +
        '<div class="fcard icon-card fc-c"><span class="big-emoji">🎵</span><b>' + esc(t('upload.music')) + '</b></div>' +
      '</div>';
    }
    if (i === 2) {
      return '<div class="scene scene-3">' +
        '<div class="fcard fc-a"><span class="big-emoji">❤️</span><div><b>+1</b><small>' + esc(t('viewer.like')) + '</small></div></div>' +
        '<div class="fcard fc-b"><span class="big-emoji">💬</span><div><b>' + esc(t('viewer.commentsTitle')) + '</b><small>“Trop belle !”</small></div></div>' +
        '<div class="fcard dark fc-c"><span class="big-emoji">⚡</span><div><b>' + esc(t('nav.shorts')) + '</b><small>' + esc(t('shorts.gestureShort')) + '</small></div></div>' +
      '</div>';
    }
    return '<div class="scene scene-4">' +
      '<div class="fcard fc-a"><span class="big-emoji">☁️</span><div><b>Telegram</b><small>' + esc(t('labs.diagStorageVal')) + '</small></div></div>' +
      '<div class="fcard dark fc-b"><span class="big-emoji">📡</span><div><b>✈️</b><small>' + esc(t('tut.s4chip')) + '</small></div></div>' +
      '<div class="fcard fc-c"><span class="big-emoji">📲</span><div><b>' + esc(t('account.installLabel')) + '</b><small>' + esc(t('tut.s4install')) + '</small></div></div>' +
    '</div>';
  };

  R.renderTutoOverlay = function () {
    const el = document.getElementById('tutoOvBody');
    if (!el) return;
    el.innerHTML = '<div class="tuto-ov" id="tutoOvRoot">' + R.tutoInnerHtml() + '</div>';
    R.bindTuto('tutoOvRoot', 'ov');
  };

  R.tutoInnerHtml = function () {
    const step = R.tutoIdx || 0;
    const st = C.TUTORIAL_STEPS[step];
    const dots = C.TUTORIAL_STEPS.map((_, i) => '<i class="' + (i === step ? 'on' : '') + '"></i>').join('');
    const nextLabel = step === C.TUTORIAL_STEPS.length - 1 ? t('tut.start') : t('tut.next');
    return '<div class="tuto-inner dir-' + (R.tutoDir === -1 ? 'back' : 'fwd') + '" data-step="' + step + '">' +
      '<div class="tuto-art">' + R.tutoArtHtml(step) + '</div>' +
      '<div class="tuto-dots">' + dots + '</div>' +
      '<div class="onb-head center"><h2>' + esc(t(st.t)) + '</h2><p class="muted">' + esc(t(st.d)) + '</p></div>' +
      '<div class="spacer"></div>' +
      '<button class="btn btn-primary btn-block" data-tuto-next><span>' + esc(nextLabel) + '</span><svg viewBox="0 0 24 24" class="ic"><path d="m9 5 7 7-7 7"/></svg></button>' +
      '</div>';
  };

  R.bindTuto = function (rootId, mode) {
    const root = document.getElementById(rootId);
    if (!root) return;
    const btn = root.querySelector('[data-tuto-next]');
    if (!btn) return;
    btn.onclick = function () {
      const max = C.TUTORIAL_STEPS.length - 1;
      if ((R.tutoIdx || 0) < max) {
        R.tutoIdx = (R.tutoIdx || 0) + 1;
        R.tutoDir = 1;
        root.innerHTML = R.tutoInnerHtml();
        R.bindTuto(rootId, mode);
      } else if (mode === 'onb') {
        R.showOnbStep('auth');
      } else {
        document.getElementById('ov-tuto').classList.remove('open');
        const bd = document.getElementById('backdrop');
        if (bd) bd.classList.remove('show');
        R.tutoIdx = 0;
        R.tutoDir = 1;
      }
    };
  };

  /* ============================================================
     Lecteur (viewer)
     ============================================================ */
  R.renderViewer = function () {
    const g = C.activeGroup();
    const body = document.getElementById('viewerBody');
    if (!g || !body) return;
    const m = g.media.find((x) => x.id === R.viewerId);
    if (!m) return;
    document.getElementById('viewerKind').textContent = R.kindLabel(m.kind) + ' · ' + g.name;
    const dlBtn = document.getElementById('viewerDownload');
    if (dlBtn) {
      const off = g.downloadEnabled === false;
      dlBtn.classList.toggle('is-off', off);
      dlBtn.disabled = false;
      dlBtn.setAttribute('aria-disabled', off ? 'true' : 'false');
      dlBtn.title = t(off ? 'viewer.downloadOff' : 'viewer.download');
      dlBtn.setAttribute('aria-label', t(off ? 'viewer.downloadOff' : 'viewer.download'));
    }
    const u = C.state.user;
    const commentsOff = g.commentsEnabled === false;
    const list = m.comments.slice().sort((a, b) => ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))).slice(0, 3);
    const cHtml = commentsOff
      ? '<div class="v-empty">' + esc(t('viewer.commentsDisabled')) + '</div>'
      : (m.comments.length
        ? list.map((c) => '<div class="v-comment' + (c.pinned ? ' pinned' : '') + '">' + R.avatar(c.emoji, c.color, 'sm', c.name === u.name ? R.userPhoto() : (R.isCloud() ? (c.photo || '') : '')) +
          '<div class="v-comment-txt"><b>' + esc(c.name) + (c.pinned ? ' <span class="pin-tag">' + IC.pin + ' ' + esc(t('pin.pinned')) + '</span>' : '') + '</b><span>' + esc(c.text) + '</span><small>' + esc(t('time.' + c.time)) + '</small></div></div>').join('')
      : '<div class="v-empty">' + esc(t('viewer.noComments')) + '</div>');
    const canPin = R.canPin(g);
    const vSrc = R.mediaUrl(m, false);
    const vMedia = !vSrc ? '' : (m.kind === 'photo'
      ? '<img class="viewer-img" src="' + esc(vSrc) + '" alt="' + esc(m.title) + '" decoding="async">'
      : m.kind === 'video'
        ? '<video class="viewer-vid" src="' + esc(vSrc) + '" controls playsinline preload="metadata"></video>'
        : '<audio class="viewer-audio" id="viewerAudio" src="' + esc(vSrc) + '" controls preload="metadata"></audio>');
    body.innerHTML =
      '<div class="viewer-cover cover ' + m.color + (vMedia ? ' has-media' : '') + '">' +
        vMedia +
        (m.kind === 'music' && !vMedia ? '<span class="disc"></span>' : '') +
        (m.pinned ? '<span class="glass-pill pin-pill viewer-pin-pill">' + IC.pin + ' ' + esc(t('pin.pinned')) + '</span>' : '') +
        (vMedia ? '' : '<span class="cover-emoji">' + m.emoji + '</span>') +
      '</div>' +
      '<div class="viewer-title-row"><h2 class="viewer-title">' + esc(m.title) + '</h2></div>' +
      '<div class="viewer-meta">' + R.avatar(m.aEmoji, m.aColor, 'xs', m.author === u.name ? R.userPhoto() : (R.isCloud() ? (m.aPhoto || '') : '')) + ' ' + esc(m.author) + ' · ' + esc(t('time.' + m.time)) + ' · ' + IC.heart + ' ' + m.likes + '</div>' +
      (m.desc ? '<p class="viewer-desc">' + esc(m.desc) + '</p>' : '') +
      '<div class="viewer-tools">' +
        '<button class="v-pin-toggle v-fav-toggle' + (m.favorite ? ' on' : '') + '" data-action="fav-media:' + m.id + '" aria-pressed="' + (m.favorite ? 'true' : 'false') + '" aria-label="' + esc(t(m.favorite ? 'fav.remove' : 'fav.add')) + '" title="' + esc(t(m.favorite ? 'fav.remove' : 'fav.add')) + '">' + IC.star + '<span>' + esc(t('fav.btn')) + '</span></button>' +
        (canPin
          ? '<button class="v-pin-toggle v-pin-media' + (m.pinned ? ' on' : '') + '" data-action="pin-media:' + m.id + '" aria-label="' + esc(t(m.pinned ? 'pin.mediaOff' : 'pin.media')) + '" title="' + esc(t(m.pinned ? 'pin.mediaOff' : 'pin.media')) + '">' + IC.pin + '<span>' + esc(t(m.pinned ? 'pin.pinned' : 'pin.media')) + '</span></button>'
          : '') +
      '</div>' +
      '<div class="viewer-actions">' +
        '<button class="v-btn' + (m.liked ? ' liked' : '') + '" data-action="viewer-like">' + IC.heart + ' ' + esc(t('viewer.like')) + '</button>' +
        '<button class="v-btn" data-action="viewer-comment">' + IC.comment + ' ' + esc(t('viewer.comment')) + '</button>' +
        '<button class="v-btn' + (g.shareEnabled === false ? ' is-off' : '') + '" data-action="viewer-share">' + IC.share + ' ' + esc(t('viewer.share')) + '</button>' +
      '</div>' +
      '<div class="v-comments">' + cHtml +
        (m.comments.length > 3 ? '<button class="v-all" data-action="viewer-comment">' + esc(t('viewer.allComments', { n: m.comments.length })) + '</button>' : '') +
      '</div>';
  };
})();
