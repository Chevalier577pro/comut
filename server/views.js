/* ============================================================
   Comut — server/views.js
   Sérialisation des utilisateurs, groupes et médias pour le client
   + règles de permissions (owner / admin / membre)
   ============================================================ */
'use strict';

const AVATAR_COUNT = 12;
const GROUP_COLORS = ['g2', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g11', 'g12'];

const PERM_KEYS = ['members', 'media', 'group'];

/** Permission façon client : owner = tout ; admin = perms[perm] ; membre = rien. */
function can(db, g, uid, perm) {
  const me = g.members[uid];
  if (!me) return false;
  if (me.role === 'owner') return true;
  if (me.role === 'admin') return !!(me.perms && me.perms[perm]);
  return false;
}

function isOwner(g, uid) { return !!(g && g.members[uid] && g.members[uid].role === 'owner'); }

function timeKey(ts, now) {
  const diff = Math.max(0, (now || Date.now()) - ts);
  const h = diff / 3600000;
  if (h < 1) return 'now';
  if (h < 3.2) return 'h2';
  if (h < 8) return 'h5';
  if (h < 36) return 'd1';
  if (h < 72) return 'd2';
  return 'd4';
}

function avatarUrl(u) {
  return u && u.photoFile ? '/api/avatars/' + u.photoFile + '?v=' + (u.photoVer || 0) : '';
}

function userPublic(u) {
  return {
    id: u.id,
    name: u.pseudo,
    emoji: u.avatar.emoji,
    color: u.avatar.color,
    photo: avatarUrl(u),
    bio: u.bio || '',
    status: u.status || '',
    createdAt: u.createdAt
  };
}

function memberView(u, m, myId) {
  return {
    id: u.id,
    name: u.pseudo,
    emoji: u.avatar.emoji,
    color: u.avatar.color,
    photo: avatarUrl(u),
    role: m.role,
    muted: !!m.muted,
    perms: m.role === 'admin' ? Object.assign({}, m.perms) : {},
    joined: 'now',
    isMe: u.id === myId
  };
}

function commentView(db, c, myId, now) {
  const u = db.users[c.userId];
  return {
    id: c.id,
    name: u ? u.pseudo : '?',
    emoji: u ? u.avatar.emoji : '🙂',
    color: u ? u.avatar.color : 'g4',
    photo: u ? avatarUrl(u) : '',
    text: c.text,
    time: timeKey(c.createdAt, now),
    pinned: !!c.pinned,
    createdAt: c.createdAt,
    mine: c.userId === myId
  };
}

function mediaView(db, g, m, myId, now) {
  const author = db.users[m.authorId];
  const liked = Array.isArray(m.likes) && m.likes.includes(myId);
  const favAt = (m.favs && m.favs[myId]) || 0;
  const comments = (m.comments || []).map((c) => commentView(db, c, myId, now));
  const f = m.file || null;
  return {
    id: m.id,
    kind: m.kind,
    emoji: m.emoji || '🖼️',
    color: m.color || 'g4',
    title: m.title,
    desc: m.desc || '',
    author: author ? author.pseudo : '?',
    aEmoji: author ? author.avatar.emoji : '🙂',
    aColor: author ? author.avatar.color : 'g4',
    aPhoto: author ? avatarUrl(author) : '',
    authorId: m.authorId,
    likes: Array.isArray(m.likes) ? m.likes.length : 0,
    liked,
    favorite: !!favAt,
    favAt: favAt || 0,
    shares: m.shares || 0,
    time: timeKey(m.createdAt, now),
    tall: !!m.tall,
    pinned: !!m.pinned,
    pinnedAt: m.pinnedAt || 0,
    createdAt: m.createdAt,
    comments,
    file: f ? {
      name: f.name, mime: f.mime, size: f.size,
      url: '/api/media/' + encodeURIComponent(g.id) + '/' + encodeURIComponent(m.id) + '/file?k=' + (m.fileKey || '')
    } : null
  };
}

function requestView(db, r, myId, mine) {
  const u = db.users[r.userId];
  return {
    id: r.userId,
    name: u ? u.pseudo : '?',
    emoji: u ? u.avatar.emoji : '🙂',
    color: u ? u.avatar.color : 'g4',
    photo: u ? avatarUrl(u) : '',
    time: timeKey(r.createdAt),
    mine: !!mine
  };
}

/**
 * Vue d'un groupe pour un utilisateur donné.
 * - Membre : tous les médias, membres, demandes (owner / admin membres), texte épinglé.
 * - Non-membre avec demande en attente : vue minimale (demande « mine », aucun média).
 */
function groupView(db, g, uid) {
  const now = Date.now();
  const me = g.members[uid] || null;
  const owner = db.users[g.ownerId];
  const ownerName = owner ? owner.pseudo : '?';
  let members = [];
  let media = [];
  let requests = [];
  let pendingMine = false;
  if (me) {
    members = Object.entries(g.members).map(([id, m]) => {
      const u = db.users[id];
      return u ? memberView(u, m, uid) : null;
    }).filter(Boolean);
    // owner en tête, puis admins, puis membres (ordre d'arrivée)
    const rank = { owner: 0, admin: 1, member: 2 };
    members.sort((a, b) => (rank[a.role] - rank[b.role]) || (a.joinedAt || 0) - (b.joinedAt || 0));
    media = Object.values(g.media)
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((m) => mediaView(db, g, m, uid, now));
    if (me.role === 'owner' || can(db, g, uid, 'members')) {
      requests = g.requests.map((r) => requestView(db, r, uid, false));
    }
  } else if (g.requests.some((r) => r.userId === uid)) {
    pendingMine = true;
    const mine = g.requests.find((r) => r.userId === uid);
    requests = [requestView(db, mine, uid, true)];
  }
  return {
    id: g.id,
    name: g.name,
    emoji: g.emoji,
    color: g.color,
    code: me ? g.code : '',
    owner: ownerName,
    ownerId: g.ownerId,
    approval: g.approval !== false,
    shareEnabled: g.shareEnabled !== false,
    commentsEnabled: g.commentsEnabled !== false,
    downloadEnabled: g.downloadEnabled !== false,
    pinnedText: g.pinnedText || '',
    pinnedTextBy: g.pinnedTextBy && db.users[g.pinnedTextBy] ? db.users[g.pinnedTextBy].pseudo : '',
    members,
    requests,
    pendingMine,
    media,
    isMember: !!me,
    myRole: me ? me.role : '',
    joinedAt: g.createdAt || 0
  };
}

function groupsView(db, uid) {
  return Object.values(db.groups)
    .filter((g) => g.members[uid] || g.requests.some((r) => r.userId === uid))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map((g) => groupView(db, g, uid));
}

function snapshot(db, uid, extra) {
  const u = db.users[uid];
  if (!u) return null;
  return Object.assign({ user: userPublic(u), groups: groupsView(db, uid) }, extra || {});
}

module.exports = {
  AVATAR_COUNT, GROUP_COLORS, PERM_KEYS,
  can, isOwner, timeKey, avatarUrl, userPublic, memberView, commentView, mediaView,
  requestView, groupView, groupsView, snapshot
};
