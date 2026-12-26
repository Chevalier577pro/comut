/* ============================================================
   Comut — owner.js
   Panneau owner : demandes, membres, admins, réglages
   ============================================================ */
(function () {
  const R = window.R, C = window.C, t = C.t, esc = C.esc, IC = R.IC;

  R.renderOwner = function () {
    const g = C.activeGroup();
    const body = document.getElementById('ownerBody');
    const sub = document.getElementById('ownerSub');
    if (!body || !g) return;
    if (!C.isOwner(g)) return;
    if (sub) sub.textContent = t('owner.sub', { name: g.name, code: g.code });
    const me = C.state.user.name;
    const admins = g.members.filter((m) => m.role === 'admin');

    const stat = (n, label) => '<div class="ostat"><b>' + n + '</b><span>' + esc(label) + '</span></div>';
    const stats = '<div class="owner-stats">' + stat(g.members.length, t('owner.statMembers')) + stat(admins.length, t('owner.statAdmins')) +
      stat(g.requests.length, t('owner.statRequests')) + stat(g.media.length, t('owner.statMedia')) + '</div>';

    const tabs = [
      ['requests', t('owner.tabRequests'), g.requests.length],
      ['members', t('owner.tabMembers'), 0],
      ['admins', t('owner.tabAdmins'), 0],
      ['settings', t('owner.tabSettings'), 0]
    ];
    const seg = '<div class="seg owner-seg">' + tabs.map((tb) =>
      '<button class="' + (R.ownerTab === tb[0] ? 'active' : '') + '" data-action="owner-tab:' + tb[0] + '">' + esc(tb[1]) +
      (tb[2] ? '<i class="seg-count">' + tb[2] + '</i>' : '') + '</button>').join('') + '</div>';

    let content = '';
    if (R.ownerTab === 'requests') {
      content = g.requests.length
        ? '<div class="panel-list">' + g.requests.map((r) =>
            '<div class="panel-item">' + R.avatar(r.emoji, r.color, 'sm', R.isPhoto(r.photo) ? r.photo : '') +
            '<div class="pi-info"><b>' + esc(r.name) + '</b><small>' + esc(t('time.' + r.time)) + ' · ' + esc(t('owner.pendingTag')) + '</small></div>' +
            '<div class="req-actions">' +
              '<button class="pi-btn ok" data-action="req-accept:' + esc(r.name) + '" aria-label="' + esc(t('owner.accept')) + '">' + IC.check + '</button>' +
              '<button class="pi-btn danger" data-action="req-reject:' + esc(r.name) + '" aria-label="' + esc(t('owner.reject')) + '">' + IC.x + '</button>' +
            '</div></div>').join('') + '</div>'
        : '<div class="empty-panel">' + esc(t('owner.noRequests')) + '</div>';
    } else if (R.ownerTab === 'members') {
      const order = { owner: 0, admin: 1, member: 2 };
      const list = g.members.slice().sort((a, b) => order[a.role] - order[b.role]);
      content = '<div class="panel-list">' + list.map((m) => {
        const isMe = m.name === me;
        let actions = '';
        if (m.role !== 'owner') {
          if (m.role === 'admin') actions += '<button class="pi-btn" data-action="member-admin:' + esc(m.name) + '" aria-label="' + esc(t('owner.makeMember')) + '" title="' + esc(t('owner.makeMember')) + '">' + IC.swap + '</button>';
          else actions += '<button class="pi-btn" data-action="member-admin:' + esc(m.name) + '" aria-label="' + esc(t('owner.makeAdmin')) + '" title="' + esc(t('owner.makeAdmin')) + '">' + IC.star + '</button>';
          actions += '<button class="pi-btn ' + (m.muted ? 'on' : '') + '" data-action="member-mute:' + esc(m.name) + '" aria-label="' + esc(t(m.muted ? 'owner.unmute' : 'owner.mute')) + '" title="' + esc(t(m.muted ? 'owner.unmute' : 'owner.mute')) + '">' + (m.muted ? IC.mute : IC.sound) + '</button>';
          if (!isMe) actions += '<button class="pi-btn danger" data-action="member-kick:' + esc(m.name) + '" aria-label="' + esc(t('owner.kick')) + '" title="' + esc(t('owner.kick')) + '">' + IC.x + '</button>';
        }
        return '<div class="panel-item">' + R.avatar(m.emoji, m.color, 'sm', R.memberPhoto(m)) +
          '<div class="pi-info"><b>' + esc(m.name) + (isMe ? ' <span class="you-tag">' + esc(t('owner.you')) + '</span>' : '') + '</b>' +
          '<small>' + esc(t('owner.joined', { time: t('timeShort.' + m.joined).toLowerCase() })) + (m.muted ? ' · 🔇 ' + esc(t('owner.mutedShort')) : '') + '</small></div>' +
          '<div class="pi-actions">' + R.roleBadge(m.role) + actions + '</div></div>';
      }).join('') + '</div>' +
      '<p class="owner-note">' + esc(t('owner.rolesNote')) + '</p>';
    } else if (R.ownerTab === 'admins') {
      const perms = ['members', 'media', 'group'];
      const permLabel = (p) => t('owner.perm' + p.charAt(0).toUpperCase() + p.slice(1));
      content = admins.length
        ? '<div class="panel-list">' + admins.map((a) =>
            '<div class="admin-card"><div class="admin-head">' + R.avatar(a.emoji, a.color, 'sm', R.memberPhoto(a)) +
              '<div class="pi-info"><b>' + esc(a.name) + '</b><small>' + esc(t('group.roleAdmin')) + '</small></div></div>' +
              '<div class="perm-chips">' + perms.map((p) =>
                '<button class="perm-chip' + (a.perms && a.perms[p] ? ' on' : '') + '" data-action="perm:' + esc(a.name) + ':' + p + '">' +
                (a.perms && a.perms[p] ? '✓' : '＋') + ' ' + esc(permLabel(p)) + '</button>').join('') + '</div></div>').join('') +
          '</div><p class="owner-note">' + esc(t('owner.adminHint')) + '</p>'
        : '<div class="empty-panel">' + esc(t('owner.noAdmins')) + '</div>';
    } else {
      const sw = (key, on) => '<button class="switch' + (on ? ' on' : '') + '" data-toggle="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span></span></button>';
      const swRow = (title, subtitle, key, on) => '<div class="sw-row"><div class="sw-txt"><b>' + esc(title) + '</b><small>' + esc(subtitle) + '</small></div>' + sw(key, on) + '</div>';
      const danger = R.ownerDangerConfirm
        ? '<div class="danger-zone"><b>' + esc(t(R.ownerDangerConfirm === 'delete' ? 'owner.confirmDelete' : 'owner.confirmLeave', { name: g.name })) + '</b>' +
          '<small>' + esc(t('owner.dangerSub')) + '</small>' +
          '<div class="req-actions" style="flex-wrap:wrap">' +
            '<button class="btn btn-sm btn-danger" data-action="owner-danger-confirm:' + R.ownerDangerConfirm + '">' + esc(t('owner.confirm')) + '</button>' +
            '<button class="btn btn-sm btn-ghost" data-action="owner-danger-cancel">' + esc(t('owner.cancel')) + '</button>' +
          '</div></div>'
        : '<div class="danger-zone"><b>' + esc(t('owner.danger')) + '</b><small>' + esc(t('owner.dangerSub')) + '</small>' +
          '<div class="req-actions" style="flex-wrap:wrap">' +
            '<button class="btn btn-sm btn-danger" data-action="owner-danger:delete">' + esc(t('owner.deleteGroup')) + '</button>' +
            '<button class="btn btn-sm btn-ghost" data-action="owner-danger:leave">' + esc(t('owner.leaveGroup')) + '</button>' +
          '</div></div>';
      content =
        '<div class="code-card">' +
          '<div class="cc-info"><small>' + esc(t('owner.codeLabel')) + '</small><b>' + esc(g.code) + '</b></div>' +
          '<button class="pi-btn" data-action="code-copy" aria-label="' + esc(t('owner.copied')) + '" title="' + esc(t('owner.copied')) + '">' + IC.copy + '</button>' +
          '<button class="pi-btn" data-action="code-regen" aria-label="' + esc(t('owner.newCode')) + '" title="' + esc(t('owner.newCode')) + '">' + IC.refresh + '</button>' +
        '</div>' +
        '<div class="list-label" style="margin-top:14px">' + esc(t('owner.general')) + '</div>' +
        '<div class="auto-card flush">' +
          swRow(t('owner.shareTitle'), t('owner.shareSub'), 'shareEnabled', g.shareEnabled !== false) +
          swRow(t('owner.downloadTitle'), t('owner.downloadSub'), 'downloadEnabled', g.downloadEnabled !== false) +
          swRow(t('owner.commentsTitle'), t('owner.commentsSub'), 'commentsEnabled', g.commentsEnabled !== false) +
          swRow(t('owner.approvalTitle'), t('owner.approvalSub'), 'approvalEnabled', g.approval !== false) +
        '</div>' + danger;
    }

    body.innerHTML = stats + seg + content;
  };
})();
