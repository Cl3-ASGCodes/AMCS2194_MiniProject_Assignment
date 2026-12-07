(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k === 'onclick') node.onclick = v;
      else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    for (const kid of kids) node.append(kid);
    return node;
  };
  const A = (p) => `/api/v1${p}`;
  const ROLES = ['user', 'creator', 'moderator', 'admin'];
  const GRANTABLE_ROLES = ['creator', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner', 'admin'];
  const TOKEN_KEY = 'acg_dev_token';
  const state = { token: localStorage.getItem(TOKEN_KEY) || '', uid: null, ids: {} };

  const decode = (t) => {
    try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
  };
  const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null));

  async function api(method, path, body, opts = {}) {
    const headers = { 'X-Dev-Bypass': '1', ...(opts.headers || {}) };
    const token = opts.token !== undefined ? opts.token : state.token;
    if (opts.auth !== false && token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const t0 = performance.now();
    const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
    return { status: res.status, ok: res.ok, ms: Math.round(performance.now() - t0), body: parsed, headers: res.headers };
  }

  function setToken(t) {
    state.token = t || '';
    state.uid = null;
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  }

  async function mint(role) {
    const r = await api('POST', A('/dev/token'), { role }, { auth: false });
    if (!r.ok) throw new Error(`Mint failed: ${r.status} ${JSON.stringify(r.body)}`);
    setToken(r.body.data.token);
    return r.body.data;
  }

  async function mintAs(role) {
    const r = await api('POST', A('/dev/token'), { role }, { auth: false });
    if (!r.ok) throw new Error(`Mint ${role} failed: ${r.status}`);
    const token = r.body.data.token;
    const claims = decode(token) || {};
    return { token, uid: Number(claims.sub || claims.uid || claims.id) };
  }

  const txt = (n, l, v = '') => ({ n, l, t: 'text', v });
  const num = (n, l, v = '') => ({ n, l, t: 'number', v });
  const area = (n, l, v = '') => ({ n, l, t: 'area', v });
  const sel = (n, l, o, v = '') => ({ n, l, t: 'select', o, v });
  const roleField = (v = 'user') => sel('role', 'token role', ROLES, v);
  const grantRoleField = (v = 'moderator') => sel('roleName', 'role name', GRANTABLE_ROLES, v);
  const boolField = (n, l, v = 'false') => sel(n, l, ['false', 'true'], v);
  const bool = (v) => v === true || v === 'true';
  const nullable = (v) => (v === '' || v === undefined ? null : v);
  const idList = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean).map(Number).filter(Number.isInteger);
  const jsonValue = (v, fallback) => (v === '' || v === undefined || v === null ? fallback : JSON.parse(v));
  const roleBody = (v, includeConfirm = false) => compact({
    roleName: v.roleName,
    scopeType: nullable(v.scopeType),
    scopeId: v.scopeId === '' ? null : v.scopeId,
    eligibility: jsonValue(v.eligibility),
    ...(includeConfirm && { confirm: bool(v.confirm) }),
  });
  const moderationBody = (v) => compact({
    moderationStatus: v.moderationStatus,
    isPinned: v.isPinned === '' ? undefined : bool(v.isPinned),
    isLocked: v.isLocked === '' ? undefined : bool(v.isLocked),
    moderationReason: v.moderationReason,
  });
  const id = (v) => encodeURIComponent(String(v));
  const save = (key) => (r) => {
    const value = r.body?.data?.id ?? r.body?.data?.itemId
      ?? r.body?.data?.purchase?.id ?? r.body?.data?.subscription?.id ?? r.body?.data?.tip?.id;
    if (!r.ok || value === undefined || value === null) return '';
    state.ids[key] = value;
    renderIds();
    return `Saved ${key}=${value}`;
  };

  function renderIds() {
    const box = $('#ids');
    if (box) box.replaceChildren(...Object.entries(state.ids).map(([k, v]) => el('span', { class: 'meta' }, `${k}: ${v}`)));
    document.querySelectorAll('[data-state-id]').forEach((input) => {
      const key = input.getAttribute('data-state-id');
      if (!input.value && state.ids[key] !== undefined) input.value = state.ids[key];
    });
  }

  function showResult(out, r) {
    const badge = el('strong', { class: r.ok ? 'pass' : 'fail' }, `${r.status} ${r.ok ? 'OK' : 'ERROR'}`);
    const ms = el('span', { class: 'meta' }, `${r.ms} ms`);
    const cache = r.headers.get('x-cache') ? el('span', { class: 'meta' }, `cache: ${r.headers.get('x-cache')}`) : '';
    const body = el('pre', {}, typeof r.body === 'string' ? r.body : JSON.stringify(r.body, null, 2));
    out.replaceChildren(el('div', { class: 'row' }, badge, ms, cache), body);
  }

  function renderCard(c) {
    const inputs = {};
    const out = el('div');
    const note = el('div', { class: 'meta' });
    const row = el('div', { class: 'row' });

    for (const f of c.fields || []) {
      const initial = typeof f.v === 'function' ? f.v() : f.v;
      let input;
      if (f.t === 'select') {
        input = el('select', {}, ...(f.o || []).map((o) => el('option', { value: o, ...(String(initial) === String(o) ? { selected: 'selected' } : {}) }, o || '(none)')));
      } else if (f.t === 'area') {
        input = el('textarea', { rows: 3 }, initial ?? '');
      } else {
        input = el('input', { type: f.t === 'number' ? 'number' : 'text', value: initial ?? '' });
      }
      if (f.n in state.ids) input.setAttribute('data-state-id', f.n);
      inputs[f.n] = input;
      row.append(el('label', {}, f.l, input));
    }

    row.append(el('button', {
      onclick: async () => {
        const v = {};
        for (const [k, input] of Object.entries(inputs)) v[k] = input.type === 'number' ? (input.value === '' ? '' : Number(input.value)) : input.value;
        note.textContent = 'Running...';
        try {
          const r = await c.run(v);
          showResult(out, r);
          note.textContent = c.after ? (c.after(r, v) || '') : '';
        } catch (e) {
          showResult(out, { status: 0, ok: false, ms: 0, body: { error: String(e && e.message ? e.message : e) }, headers: new Headers() });
          note.textContent = 'Request failed';
        }
      },
    }, 'Run'));

    return el('section', { class: 'card' }, el('h3', {}, c.title), c.desc ? el('p', {}, c.desc) : '', row, note, out);
  }

  const expect = (cond, msg) => { if (!cond) throw new Error(msg || 'expectation failed'); };
  const inWindow = (r, min, max) => r.ms >= min && r.ms <= max;

  const suite = [
    ['M4 tiers: create, access, duplicate subscribe, delete conflict', async () => {
      const creator = await mintAs('creator');
      const viewer = await mintAs('user');
      const tier = await api('POST', A('/tiers'), { tierName: `smoke-tier-${Date.now()}`, price: 10, billingCycle: 'monthly', currency: 'MYR' }, { token: creator.token });
      expect(tier.ok, `create tier ${tier.status}`);
      const tierId = tier.body.data.id;
      const listed = await api('GET', A(`/tiers?creator_id=${creator.uid}`), undefined, { auth: false });
      expect(listed.ok && listed.body.data.some((t) => String(t.id) === String(tierId)), 'tier not listed');
      const before = await api('GET', A(`/tiers/${id(tierId)}/access`), undefined, { token: viewer.token });
      expect(before.ok && before.body.data.hasAccess === false, 'viewer should not have pre-subscription access');
      const owner = await api('GET', A(`/tiers/${id(tierId)}/access`), undefined, { token: creator.token });
      expect(owner.ok && owner.body.data.hasAccess === true, 'creator should have access');
      const sub = await api('POST', A('/subscriptions'), { tierId }, { token: viewer.token });
      expect(sub.ok, `subscribe ${sub.status}`);
      const dup = await api('POST', A('/subscriptions'), { tierId }, { token: viewer.token });
      expect(dup.status === 409, `duplicate subscribe should be 409, got ${dup.status}`);
      const after = await api('GET', A(`/tiers/${id(tierId)}/access`), undefined, { token: viewer.token });
      expect(after.ok && after.body.data.hasAccess === true, 'subscriber should have access');
      const conflict = await api('DELETE', A(`/tiers/${id(tierId)}`), undefined, { token: creator.token });
      expect(conflict.status === 409, `tier delete should be 409, got ${conflict.status}`);
      const bad = await api('POST', A('/tiers'), { tierName: 'x', price: -1 }, { token: creator.token });
      expect(bad.status === 400, `invalid tier should be 400, got ${bad.status}`);
    }],

    ['M4 commerce: purchase paid/failed, tip, failed subscription', async () => {
      const creator = await mintAs('creator');
      const buyer = await mintAs('user');
      const item = await api('POST', A('/items'), { itemName: `smoke-item-${Date.now()}`, price: 5, itemType: 'other' }, { token: creator.token });
      expect(item.ok, `create item ${item.status}`);
      const paid = await api('POST', A('/purchases'), { itemId: item.body.data.id, currency: 'MYR', country: 'MY' }, { token: buyer.token });
      expect(paid.ok && paid.body.data.purchase.paymentStatus === 'paid', `paid purchase ${paid.status}`);
      const failItem = await api('POST', A('/items'), { itemName: `smoke-fail-${Date.now()}`, price: 1.13, itemType: 'other' }, { token: creator.token });
      expect(failItem.ok, `create fail item ${failItem.status}`);
      const failed = await api('POST', A('/purchases'), { itemId: failItem.body.data.id, currency: 'MYR', country: 'MY' }, { token: buyer.token });
      expect(failed.ok && failed.body.data.purchase.paymentStatus === 'failed', `failed purchase ${failed.status}`);
      const badTier = await api('POST', A('/tiers'), { tierName: `smoke-fail-tier-${Date.now()}`, price: 1.13, billingCycle: 'monthly', currency: 'MYR' }, { token: creator.token });
      expect(badTier.ok, `create fail tier ${badTier.status}`);
      const badSub = await api('POST', A('/subscriptions'), { tierId: badTier.body.data.id }, { token: buyer.token });
      expect(badSub.status === 422 && badSub.body.error.code === 'PAYMENT_FAILED', `failed subscribe ${badSub.status}`);
      const mine = await api('GET', A('/subscriptions/me'), undefined, { token: buyer.token });
      expect(mine.ok && !mine.body.data.some((s) => String(s.tierId) === String(badTier.body.data.id)), 'failed subscription persisted');
      const tip = await api('POST', A('/tips'), { creatorId: creator.uid, amount: 2, currency: 'MYR' }, { token: buyer.token });
      expect(tip.ok && tip.body.data.tip.paymentStatus === 'paid', `tip ${tip.status}`);
      const selfTip = await api('POST', A('/tips'), { creatorId: buyer.uid, amount: 2, currency: 'MYR' }, { token: buyer.token });
      expect(selfTip.status === 422 && selfTip.body.error.code === 'SELF_TIP', `self tip should be 422 SELF_TIP, got ${selfTip.status}`);
    }],

    ['M5 posts: FK validation, CRUD, feed pagination', async () => {
      const user = await mintAs('user');
      const other = await mintAs('creator');
      const bad = await api('POST', A('/posts'), { postContent: 'x', artworkId: 999999999 }, { token: user.token });
      expect([400, 404].includes(bad.status), `bad artwork should be rejected, got ${bad.status}`);
      const post = await api('POST', A('/posts'), { postContent: `smoke-post-${Date.now()}` }, { token: user.token });
      expect(post.ok, `create post ${post.status}`);
      const postId = post.body.data.id;
      const read = await api('GET', A(`/posts/${id(postId)}`), undefined, { auth: false });
      expect(read.ok, `read post ${read.status}`);
      const edit = await api('PUT', A(`/posts/${id(postId)}`), { postContent: 'smoke edited' }, { token: user.token });
      expect(edit.ok, `edit post ${edit.status}`);
      const foreign = await api('PUT', A(`/posts/${id(postId)}`), { postContent: 'hijack' }, { token: other.token });
      expect(foreign.status === 403, `foreign edit should be 403, got ${foreign.status}`);
      const feed = await api('GET', A('/feed?page=0&limit=1000'), undefined, { auth: false });
      expect(feed.ok && feed.body.meta.limit === 100, `feed pagination clamp ${feed.status}`);
      const del = await api('DELETE', A(`/posts/${id(postId)}`), undefined, { token: user.token });
      expect(del.ok, `delete post ${del.status}`);
      const gone = await api('GET', A(`/posts/${id(postId)}`));
      expect(gone.status === 404, `deleted post: ${gone.status}`);
    }],

    ['M6 forum + roles: verified owner, scoped moderator, reports, notifications', async () => {
      const admin = await mintAs('admin');
      const owner = await mintAs('user');
      const moderator = await mintAs('creator');
      const reporter = await mintAs('moderator');
      const category = await api('POST', A('/forum/categories'), { categoryName: `smoke-cat-${Date.now()}` }, { token: owner.token });
      expect(category.status === 201, `create category: ${category.status}`);
      const categoryId = category.body.data.id;
      const ownerGrants = await api('GET', A(`/admin/users/${id(owner.uid)}/roles`), undefined, { token: admin.token });
      expect(ownerGrants.ok && ownerGrants.body.data.some((g) => g.roleName === 'forum_owner' && String(g.scopeId) === String(categoryId)), 'owner should have scoped forum_owner grant');
      const assign = await api('POST', A(`/forum/categories/${id(categoryId)}/moderators`), { userId: moderator.uid }, { token: owner.token });
      expect(assign.status === 201, `assign moderator: ${assign.status}`);
      const moderatorGrants = await api('GET', A(`/admin/users/${id(moderator.uid)}/roles`), undefined, { token: admin.token });
      expect(moderatorGrants.ok && moderatorGrants.body.data.some((g) => g.roleName === 'forum_moderator' && String(g.scopeId) === String(categoryId)), 'scoped moderator grant should be listed');
      const moderatorNotifications = await api('GET', A('/notifications'), undefined, { token: moderator.token });
      expect(moderatorNotifications.ok && moderatorNotifications.body.data.some((n) => n.type === 'forum.moderator.granted'), 'moderator assignment should notify target');
      const thread = await api('POST', A('/forum/threads'), { categoryId, title: 'smoke thread', threadBody: 'body' }, { token: owner.token });
      expect(thread.status === 201, `create thread: ${thread.status}`);
      const threadId = thread.body.data.id;
      const list = await api('GET', A(`/forum/threads?category_id=${categoryId}`));
      expect(list.ok && list.body.data.some((t) => t.id === threadId), 'thread should appear in list');
      const report = await api('POST', A('/moderation/reports'), { targetType: 'forum_thread', targetId: threadId, category: 'inappropriate', reason: 'smoke report reason' }, { token: reporter.token });
      expect(report.status === 201, `create report: ${report.status}`);
      const reportId = report.body.data.id;
      const reports = await api('GET', A('/moderation/reports'), undefined, { token: moderator.token });
      expect(reports.ok && reports.body.data.some((r) => r.id === reportId), 'scoped moderator should see forum report');
      const resolved = await api('PATCH', A(`/moderation/reports/${id(reportId)}`), { status: 'resolved', resolutionNote: 'reviewed' }, { token: owner.token });
      expect(resolved.ok, `resolve report: ${resolved.status}`);
      const reporterNotifications = await api('GET', A('/notifications'), undefined, { token: reporter.token });
      expect(reporterNotifications.ok && reporterNotifications.body.data.some((n) => n.type === 'report.resolved'), 'report resolution should notify reporter');
      const hidden = await api('PATCH', A(`/forum/threads/${id(threadId)}/moderate`), { moderationStatus: 'hidden', moderationReason: 'smoke moderation' }, { token: owner.token });
      expect(hidden.ok, `hide thread: ${hidden.status}`);
      const hiddenRead = await api('GET', A(`/forum/threads/${id(threadId)}`), undefined, { token: moderator.token });
      expect(hiddenRead.ok, 'scoped moderator should see hidden thread');
      const exit = await api('POST', A(`/forum/categories/${id(categoryId)}/leave`), {}, { token: owner.token });
      expect(exit.ok && String(exit.body.data.promoted?.id) === String(moderator.uid), 'owner exit should promote scoped moderator');
      const del = await api('DELETE', A(`/forum/threads/${id(threadId)}`), undefined, { token: moderator.token });
      expect(del.ok, `delete thread: ${del.status}`);
      const gone = await api('GET', A(`/forum/threads/${id(threadId)}`));
      expect(gone.status === 404, `deleted thread: ${gone.status}`);
    }],

    ['M8 ads: validation, active window, self-status block', async () => {
      const admin = await mintAs('admin');
      const bad = await api('POST', A('/admin/ads'), {
        adTitle: 'bad', status: 'active',
        startDate: new Date(Date.now() + 2 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 86400000).toISOString(),
      }, { token: admin.token });
      expect(bad.status === 400, `bad ad dates should be 400, got ${bad.status}`);
      const ad = await api('POST', A('/admin/ads'), {
        adTitle: `smoke-ad-${Date.now()}`, status: 'active', frequency: 1,
        startDate: new Date().toISOString(), endDate: new Date(Date.now() + 3600000).toISOString(),
      }, { token: admin.token });
      expect(ad.ok, `create ad ${ad.status}`);
      expect(inWindow(ad, 0, 10000), `ad latency ${ad.ms}ms`);
      const adId = ad.body.data.id;
      const active = await api('GET', A('/ads/active'), undefined, { auth: false });
      expect(active.ok && active.body.data.some((a) => String(a.id) === String(adId)), 'active ad not shown');
      const self = await api('PATCH', A(`/admin/users/${id(admin.uid)}/status`), { accountStatus: 'banned' }, { token: admin.token });
      expect(self.status === 400, `self status change should be 400, got ${self.status}`);
      const nonAdmin = await api('GET', A('/admin/ads'), undefined, { token: (await mintAs('user')).token });
      expect(nonAdmin.status === 403, `non-admin ads should be 403, got ${nonAdmin.status}`);
      const ended = await api('PUT', A(`/admin/ads/${id(adId)}`), { status: 'ended' }, { token: admin.token });
      expect(ended.ok, `end ad ${ended.status}`);
      const inactive = await api('GET', A('/ads/active'), undefined, { auth: false });
      expect(inactive.ok && !inactive.body.data.some((a) => String(a.id) === String(adId)), 'ended ad still shown');
      const del = await api('DELETE', A(`/admin/ads/${id(adId)}`), undefined, { token: admin.token });
      expect(del.ok, `delete ad ${del.status}`);
    }],

    ['Skins: ownership, apply, reset', async () => {
      const creator = await mintAs('creator');
      const user = await mintAs('user');
      const skin = await api('POST', A('/items'), { itemName: `smoke-skin-${Date.now()}`, price: 4, itemType: 'skin' }, { token: creator.token });
      expect(skin.status === 201, `create skin: ${skin.status}`);
      const skinId = skin.body.data.id;
      const unowned = await api('PUT', A('/users/me/skin'), { itemId: skinId }, { token: user.token });
      expect(unowned.status === 403, `unowned skin: ${unowned.status}`);
      const purchase = await api('POST', A('/purchases'), { itemId: skinId, currency: 'MYR' }, { token: user.token });
      expect(purchase.status === 201, `purchase skin: ${purchase.status}`);
      const applied = await api('PUT', A('/users/me/skin'), { itemId: skinId }, { token: user.token });
      expect(applied.ok && applied.body.data.profileSkin === String(skinId), `apply skin: ${applied.status}`);
      const list = await api('GET', A('/skins'));
      expect(list.ok && list.body.data.some((s) => s.id === skinId), 'skin should appear in list');
      const reset = await api('DELETE', A('/users/me/skin'), undefined, { token: user.token });
      expect(reset.ok && reset.body.data.profileSkin === null, `reset skin: ${reset.status}`);
    }],

    ['Docs: all deliverable paths registered', async () => {
      const r = await api('GET', A('/docs.json'), undefined, { auth: false });
      expect(r.ok, `docs: ${r.status}`);
      const paths = Object.keys(r.body.paths || {});
      const required = [
        '/tiers', '/tiers/{id}/access', '/subscriptions', '/subscriptions/{id}/cancel',
        '/items', '/items/{id}', '/purchases', '/purchases/me', '/tips',
        '/posts', '/posts/{id}', '/feed',
        '/forum/categories', '/forum/categories/{id}', '/forum/categories/{id}/moderators',
        '/forum/categories/{id}/moderators/{userId}', '/forum/threads', '/forum/threads/{id}',
        '/forum/threads/{id}/moderate',
        '/admin/ads', '/admin/ads/{id}', '/admin/users/{id}/status', '/admin/users/{id}/roles', '/ads/active',
        '/moderation/reports', '/moderation/reports/{id}', '/moderation/posts/{id}', '/moderation/moderators',
        '/notifications', '/notifications/unread-count', '/notifications/read',
        '/skins', '/users/me/skin',
      ];
      const missing = required.filter((p) => !paths.includes(p));
      expect(missing.length === 0, `missing: ${missing.join(', ')}`);
    }],
  ];

  function renderSmoke() {
    const out = el('div');
    const list = el('div');
    const evidence = el('pre', { id: 'smoke-evidence' }, 'No run yet');
    const copy = el('button', { onclick: async () => {
      try { await navigator.clipboard.writeText(evidence.textContent); copy.textContent = 'Copied'; }
      catch { const r = document.createRange(); r.selectNodeContents(evidence); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('copy'); copy.textContent = 'Copied'; }
    } }, 'Copy evidence');

    const run = el('button', { onclick: async () => {
      run.disabled = true;
      out.textContent = 'Running...';
      list.replaceChildren();
      const rows = [];
      let pass = 0;
      let fail = 0;
      for (const [name, fn] of suite) {
        const line = el('div', { class: 'row' });
        try {
          await fn();
          pass += 1;
          line.append(el('strong', { class: 'pass' }, 'PASS'), el('span', {}, name));
          rows.push(`PASS ${name}`);
        } catch (e) {
          fail += 1;
          const msg = e && e.message ? e.message : String(e);
          line.append(el('strong', { class: 'fail' }, 'FAIL'), el('span', {}, `${name} — ${msg}`));
          rows.push(`FAIL ${name} — ${msg}`);
        }
        list.append(line);
      }
      const summary = `${pass} passed, ${fail} failed, ${suite.length - pass - fail} skipped`;
      out.textContent = summary;
      evidence.textContent = [summary, '', ...rows].join('\n');
      copy.disabled = false;
      run.disabled = false;
    } }, 'Run deliverables checks');

    copy.disabled = true;
    return el('section', { class: 'card' }, el('h3', {}, 'Deliverables checks'), el('p', {}, 'Browser-side checks against the delivered endpoints; no fixtures are required.'), el('div', { class: 'row' }, run, copy), out, list, el('p', {}, 'Evidence'), evidence);
  }

  function renderAuth() {
    const box = $('#auth');
    const role = el('select', {}, ...ROLES.map((r) => el('option', { value: r }, r)));
    const who = el('span', { class: 'meta' });
    const showWho = () => {
      const claims = decode(state.token);
      who.textContent = claims ? `${claims.role || 'dev'} #${claims.sub || claims.uid || claims.id}` : 'no token';
    };
    box.replaceChildren(
      el('a', { href: '/dev' }, 'Back to /dev'),
      'dev account', role,
      el('button', { onclick: async () => { await mint(role.value); showWho(); } }, 'Mint token'),
      el('button', { class: 'ghost', onclick: () => { setToken(''); showWho(); } }, 'Sign out'), who,
    );
    showWho();
  }

  const groups = [
    { id: 'tiers', title: 'M4 — tiers & subscriptions', cards: [
      { title: 'List tiers', desc: 'GET /api/v1/tiers', fields: [num('creator_id', 'creator id')], run: (v) => api('GET', A(`/tiers?${new URLSearchParams(compact(v))}`), undefined, { auth: false }) },
      { title: 'Create tier', desc: 'POST /api/v1/tiers (creator)', fields: [roleField('creator'), txt('tierName', 'tier name', `tester-tier-${Date.now()}`), num('price', 'price', 9.9), sel('billingCycle', 'billing cycle', ['monthly', 'yearly'], 'monthly'), txt('benefits', 'benefits', 'perk')], run: async (v) => api('POST', A('/tiers'), compact({ tierName: v.tierName, price: v.price, billingCycle: v.billingCycle, benefits: v.benefits }), { token: (await mintAs(v.role)).token }), after: save('tierId') },
      { title: 'Tier access', desc: 'GET /api/v1/tiers/:id/access', fields: [num('id', 'tier id'), roleField()], run: async (v) => api('GET', A(`/tiers/${id(v.id)}/access`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Update tier', desc: 'PUT /api/v1/tiers/:id', fields: [num('id', 'tier id'), roleField('creator'), txt('tierName', 'new name'), num('price', 'new price'), sel('billingCycle', 'billing cycle', ['', 'monthly', 'yearly']), sel('currency', 'currency', ['', 'MYR', 'USD', 'SGD', 'JPY', 'EUR'])], run: async (v) => api('PUT', A(`/tiers/${id(v.id)}`), compact({ tierName: v.tierName, price: v.price, billingCycle: v.billingCycle, currency: v.currency }), { token: (await mintAs(v.role)).token }) },
      { title: 'Delete tier', desc: 'DELETE /api/v1/tiers/:id', fields: [num('id', 'tier id'), roleField('creator')], run: async (v) => api('DELETE', A(`/tiers/${id(v.id)}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Subscribe', desc: 'POST /api/v1/subscriptions', fields: [num('tierId', 'tier id'), roleField(), sel('currency', 'currency', ['', 'MYR', 'USD', 'SGD', 'JPY', 'EUR'])], run: async (v) => api('POST', A('/subscriptions'), compact({ tierId: v.tierId, currency: v.currency }), { token: (await mintAs(v.role)).token }), after: save('subscriptionId') },
      { title: 'My subscriptions', desc: 'GET /api/v1/subscriptions/me', fields: [roleField(), sel('status', 'status', ['', 'active', 'cancelled', 'expired', 'past_due'])], run: async (v) => api('GET', A(`/subscriptions/me?${new URLSearchParams(compact({ status: v.status }))}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Cancel subscription', desc: 'PATCH /api/v1/subscriptions/:id/cancel', fields: [num('id', 'subscription id'), roleField()], run: async (v) => api('PATCH', A(`/subscriptions/${id(v.id)}/cancel`), undefined, { token: (await mintAs(v.role)).token }) },
    ] },

    { id: 'commerce', title: 'M4 — items, purchases & tips', cards: [
      { title: 'List items', desc: 'GET /api/v1/items', fields: [num('creator_id', 'creator id'), sel('item_type', 'item type', ['', 'commission', 'skin', 'tip', 'other'])], run: (v) => api('GET', A(`/items?${new URLSearchParams(compact(v))}`), undefined, { auth: false }) },
      { title: 'Create item', desc: 'POST /api/v1/items (creator)', fields: [roleField('creator'), txt('itemName', 'item name', `tester-item-${Date.now()}`), num('price', 'price', 12), sel('itemType', 'item type', ['commission', 'skin', 'tip', 'other'], 'other'), area('description', 'description')], run: async (v) => api('POST', A('/items'), compact({ itemName: v.itemName, price: v.price, itemType: v.itemType, description: v.description }), { token: (await mintAs(v.role)).token }), after: save('itemId') },
      { title: 'Update item', desc: 'PUT /api/v1/items/:id', fields: [num('id', 'item id'), roleField('creator'), txt('itemName', 'new name'), num('price', 'new price'), sel('itemType', 'item type', ['', 'commission', 'skin', 'tip', 'other'])], run: async (v) => api('PUT', A(`/items/${id(v.id)}`), compact({ itemName: v.itemName, price: v.price, itemType: v.itemType }), { token: (await mintAs(v.role)).token }) },
      { title: 'Delete item', desc: 'DELETE /api/v1/items/:id', fields: [num('id', 'item id'), roleField('creator')], run: async (v) => api('DELETE', A(`/items/${id(v.id)}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Purchase item', desc: 'POST /api/v1/purchases', fields: [num('itemId', 'item id'), roleField(), sel('currency', 'currency', ['MYR', 'USD', 'SGD', 'JPY', 'EUR'], 'MYR'), txt('country', 'country', 'MY')], run: async (v) => api('POST', A('/purchases'), compact({ itemId: v.itemId, currency: v.currency, country: v.country }), { token: (await mintAs(v.role)).token }), after: save('purchaseId') },
      { title: 'My purchases', desc: 'GET /api/v1/purchases/me', fields: [roleField()], run: async (v) => api('GET', A('/purchases/me'), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Send tip', desc: 'POST /api/v1/tips', fields: [num('creatorId', 'creator user id'), num('amount', 'amount', 5), sel('currency', 'currency', ['MYR', 'USD', 'SGD', 'JPY', 'EUR'], 'MYR'), txt('country', 'country', 'MY'), txt('message', 'message', 'thanks')], run: async (v) => api('POST', A('/tips'), compact({ creatorId: v.creatorId, amount: v.amount, currency: v.currency, country: v.country, message: v.message }), { token: (await mintAs(v.role)).token }), after: save('tipId') },
    ] },

    { id: 'posts', title: 'M5 — posts & feed', cards: [
      { title: 'List posts', desc: 'GET /api/v1/posts', fields: [num('authorId', 'author id'), sel('sort', 'sort', ['', 'relevance'])], run: (v) => api('GET', A(`/posts?${new URLSearchParams(compact(v))}`), undefined, { auth: false }) },
      { title: 'Create post', desc: 'POST /api/v1/posts', fields: [roleField(), area('postContent', 'content', 'tester post'), txt('mediaUrl', 'media url'), num('artworkId', 'artwork id')], run: async (v) => api('POST', A('/posts'), compact({ postContent: v.postContent, mediaUrl: v.mediaUrl, artworkId: v.artworkId }), { token: (await mintAs(v.role)).token }), after: save('postId') },
      { title: 'Get post', desc: 'GET /api/v1/posts/:id', fields: [num('id', 'post id')], run: (v) => api('GET', A(`/posts/${id(v.id)}`), undefined, { auth: false }) },
      { title: 'Update post', desc: 'PUT /api/v1/posts/:id', fields: [num('id', 'post id'), roleField(), area('postContent', 'new content', 'updated tester post')], run: async (v) => api('PUT', A(`/posts/${id(v.id)}`), compact({ postContent: v.postContent }), { token: (await mintAs(v.role)).token }) },
      { title: 'Delete post', desc: 'DELETE /api/v1/posts/:id', fields: [num('id', 'post id'), roleField()], run: async (v) => api('DELETE', A(`/posts/${id(v.id)}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Feed', desc: 'GET /api/v1/feed', fields: [sel('sort', 'sort', ['', 'relevance']), num('page', 'page', 1), num('limit', 'limit', 20)], run: (v) => api('GET', A(`/feed?${new URLSearchParams(compact(v))}`)) },
    ] },

    { id: 'forum', title: 'M6 — forum', cards: [
      { title: 'List categories', desc: 'GET /api/v1/forum/categories', fields: [], run: () => api('GET', A('/forum/categories'), undefined, { auth: false }) },
      { title: 'Create category', desc: 'POST /api/v1/forum/categories (verified user; creator becomes scoped owner)', fields: [roleField('user'), txt('categoryName', 'name', `tester-cat-${Date.now()}`), area('description', 'description')], run: async (v) => api('POST', A('/forum/categories'), compact({ categoryName: v.categoryName, description: v.description }), { token: (await mintAs(v.role)).token }), after: save('categoryId') },
      { title: 'List threads', desc: 'GET /api/v1/forum/threads', fields: [num('category_id', 'category id'), txt('q', 'search')], run: (v) => api('GET', A(`/forum/threads?${new URLSearchParams(compact(v))}`), undefined, { auth: false }) },
      { title: 'Create thread', desc: 'POST /api/v1/forum/threads', fields: [roleField(), num('categoryId', 'category id'), txt('title', 'title', 'tester thread'), area('threadBody', 'body', 'body')], run: async (v) => api('POST', A('/forum/threads'), compact({ categoryId: v.categoryId, title: v.title, threadBody: v.threadBody }), { token: (await mintAs(v.role)).token }), after: save('threadId') },
      { title: 'Get thread', desc: 'GET /api/v1/forum/threads/:id', fields: [num('id', 'thread id')], run: (v) => api('GET', A(`/forum/threads/${id(v.id)}`), undefined, { auth: false }) },
      { title: 'Update thread', desc: 'PUT /api/v1/forum/threads/:id', fields: [num('id', 'thread id'), roleField(), txt('title', 'new title')], run: async (v) => api('PUT', A(`/forum/threads/${id(v.id)}`), compact({ title: v.title }), { token: (await mintAs(v.role)).token }) },
      { title: 'Delete thread', desc: 'DELETE /api/v1/forum/threads/:id', fields: [num('id', 'thread id'), roleField()], run: async (v) => api('DELETE', A(`/forum/threads/${id(v.id)}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Moderate thread', desc: 'PATCH /api/v1/forum/threads/:id/moderate', fields: [num('id', 'thread id'), roleField('moderator'), sel('moderationStatus', 'status', ['', 'visible', 'hidden', 'removed'], 'hidden'), boolField('isPinned', 'pinned'), boolField('isLocked', 'locked'), txt('moderationReason', 'reason')], run: async (v) => api('PATCH', A(`/forum/threads/${id(v.id)}/moderate`), moderationBody(v), { token: (await mintAs(v.role)).token }) },
      { title: 'Assign forum moderator', desc: 'POST /api/v1/forum/categories/:id/moderators', fields: [num('id', 'category id'), num('userId', 'target user id'), roleField('moderator')], run: async (v) => api('POST', A(`/forum/categories/${id(v.id)}/moderators`), { userId: v.userId }, { token: (await mintAs(v.role)).token }) },
      { title: 'Revoke forum moderator', desc: 'DELETE /api/v1/forum/categories/:id/moderators/:userId', fields: [num('id', 'category id'), num('userId', 'target user id'), roleField('moderator')], run: async (v) => api('DELETE', A(`/forum/categories/${id(v.id)}/moderators/${id(v.userId)}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Leave forum', desc: 'POST /api/v1/forum/categories/:id/leave (promotes a moderator or confirms deletion)', fields: [num('id', 'category id'), roleField('user'), boolField('confirm', 'confirm deletion')], run: async (v) => api('POST', A(`/forum/categories/${id(v.id)}/leave`), { confirm: bool(v.confirm) }, { token: (await mintAs(v.role)).token }) },
    ] },

    { id: 'roles', title: 'Roles — grants & effective access', cards: [
      { title: 'List role grants', desc: 'GET /api/v1/admin/users/:id/roles', fields: [num('id', 'user id'), roleField('admin')], run: async (v) => api('GET', A(`/admin/users/${id(v.id)}/roles`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Grant role', desc: 'POST /api/v1/admin/users/:id/roles (scoped forum roles need scopeId; post_moderator floors are 30 days / 50 posts)', fields: [num('id', 'user id'), grantRoleField('moderator'), sel('scopeType', 'scope type', ['', 'forum_category'], ''), num('scopeId', 'forum category id'), area('eligibility', 'eligibility JSON', '')], run: async (v) => api('POST', A(`/admin/users/${id(v.id)}/roles`), roleBody(v), { token: (await mintAs('admin')).token }) },
      { title: 'Revoke role', desc: 'DELETE /api/v1/admin/users/:id/roles (last admin and owner-exit rules apply)', fields: [num('id', 'user id'), grantRoleField('moderator'), sel('scopeType', 'scope type', ['', 'forum_category'], ''), num('scopeId', 'forum category id'), boolField('confirm', 'confirm ownerless forum deletion')], run: async (v) => api('DELETE', A(`/admin/users/${id(v.id)}/roles`), roleBody(v, true), { token: (await mintAs('admin')).token }) },
    ] },

    { id: 'moderation', title: 'Moderation — reports & actions', cards: [
      { title: 'Create report', desc: 'POST /api/v1/moderation/reports', fields: [roleField('user'), sel('targetType', 'target type', ['feed_post', 'forum_thread', 'content', 'artwork', 'user'], 'feed_post'), num('targetId', 'target id'), sel('category', 'category', ['inappropriate', 'cyberbullying', 'copyright', 'other'], 'inappropriate'), area('reason', 'reason (5-2000 chars)', 'smoke report reason')], run: async (v) => api('POST', A('/moderation/reports'), compact({ targetType: v.targetType, targetId: v.targetId, category: v.category, reason: v.reason }), { token: (await mintAs(v.role)).token }), after: save('reportId') },
      { title: 'List reports', desc: 'GET /api/v1/moderation/reports (moderator scope enforced)', fields: [roleField('moderator'), sel('status', 'status', ['', 'open', 'reviewing', 'resolved', 'dismissed'], ''), num('page', 'page', 1), num('limit', 'limit', 20)], run: async (v) => api('GET', A(`/moderation/reports?${new URLSearchParams(compact(v))}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Resolve report', desc: 'PATCH /api/v1/moderation/reports/:id (notifies reporter)', fields: [num('id', 'report id'), roleField('moderator'), sel('status', 'status', ['reviewing', 'resolved', 'dismissed'], 'resolved'), area('resolutionNote', 'resolution note', 'reviewed')], run: async (v) => api('PATCH', A(`/moderation/reports/${id(v.id)}`), compact({ status: v.status, resolutionNote: v.resolutionNote }), { token: (await mintAs(v.role)).token }) },
      { title: 'Moderate feed post', desc: 'PATCH /api/v1/moderation/posts/:id (syncs linked thread)', fields: [num('id', 'post id'), roleField('moderator'), sel('moderationStatus', 'status', ['', 'visible', 'hidden', 'removed'], 'hidden'), boolField('isPinned', 'pinned'), boolField('isLocked', 'locked'), txt('moderationReason', 'reason')], run: async (v) => api('PATCH', A(`/moderation/posts/${id(v.id)}`), moderationBody(v), { token: (await mintAs(v.role)).token }) },
      { title: 'List moderators', desc: 'GET /api/v1/moderation/moderators', fields: [roleField('moderator')], run: async (v) => api('GET', A('/moderation/moderators'), undefined, { token: (await mintAs(v.role)).token }) },
    ] },

    { id: 'notifications', title: 'Notifications', cards: [
      { title: 'List notifications', desc: 'GET /api/v1/notifications', fields: [roleField('user'), sel('unread', 'unread only', ['', '1'], ''), num('page', 'page', 1), num('limit', 'limit', 20)], run: async (v) => api('GET', A(`/notifications?${new URLSearchParams(compact(v))}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Unread count', desc: 'GET /api/v1/notifications/unread-count', fields: [roleField('user')], run: async (v) => api('GET', A('/notifications/unread-count'), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Mark read', desc: 'POST /api/v1/notifications/read (empty ids marks all)', fields: [roleField('user'), txt('ids', 'comma-separated ids', '')], run: async (v) => api('POST', A('/notifications/read'), v.ids ? { ids: idList(v.ids) } : {}, { token: (await mintAs(v.role)).token }) },
    ] },

    { id: 'ads', title: 'M8 — admin ads & user status', cards: [
      { title: 'List ads', desc: 'GET /api/v1/admin/ads (admin)', fields: [roleField('admin'), sel('status', 'status', ['', 'draft', 'active', 'paused', 'ended'])], run: async (v) => api('GET', A(`/admin/ads?${new URLSearchParams(compact({ status: v.status }))}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Create ad', desc: 'POST /api/v1/admin/ads', fields: [roleField('admin'), txt('adTitle', 'title', `tester-ad-${Date.now()}`), sel('status', 'status', ['draft', 'active', 'paused', 'ended'], 'active'), num('frequency', 'frequency', 1), txt('startDate', 'start ISO'), txt('endDate', 'end ISO'), txt('targetAudience', 'audience')], run: async (v) => api('POST', A('/admin/ads'), compact({ adTitle: v.adTitle, status: v.status, frequency: v.frequency, startDate: v.startDate, endDate: v.endDate, targetAudience: v.targetAudience }), { token: (await mintAs(v.role)).token }), after: save('adId') },
      { title: 'Update ad', desc: 'PUT /api/v1/admin/ads/:id', fields: [num('id', 'ad id'), roleField('admin'), sel('status', 'status', ['', 'draft', 'active', 'paused', 'ended']), txt('adTitle', 'new title')], run: async (v) => api('PUT', A(`/admin/ads/${id(v.id)}`), compact({ status: v.status, adTitle: v.adTitle }), { token: (await mintAs(v.role)).token }) },
      { title: 'Delete ad', desc: 'DELETE /api/v1/admin/ads/:id', fields: [num('id', 'ad id'), roleField('admin')], run: async (v) => api('DELETE', A(`/admin/ads/${id(v.id)}`), undefined, { token: (await mintAs(v.role)).token }) },
      { title: 'Active ads', desc: 'GET /api/v1/ads/active', fields: [], run: () => api('GET', A('/ads/active'), undefined, { auth: false }) },
      { title: 'Set user status', desc: 'PATCH /api/v1/admin/users/:id/status', fields: [num('id', 'user id'), roleField('admin'), sel('accountStatus', 'status', ['active', 'suspended', 'banned'], 'active')], run: async (v) => api('PATCH', A(`/admin/users/${id(v.id)}/status`), { accountStatus: v.accountStatus }, { token: (await mintAs(v.role)).token }) },
    ] },

    { id: 'skins', title: 'Profile skins', cards: [
      { title: 'Create skin item', desc: 'POST /api/v1/items with itemType=skin', fields: [roleField('creator'), txt('itemName', 'name', `tester-skin-${Date.now()}`), num('price', 'price', 4)], run: async (v) => api('POST', A('/items'), { itemName: v.itemName, price: v.price, itemType: 'skin' }, { token: (await mintAs(v.role)).token }), after: save('skinId') },
      { title: 'List skins', desc: 'GET /api/v1/skins', fields: [], run: () => api('GET', A('/skins'), undefined, { auth: false }) },
      { title: 'Apply skin', desc: 'PUT /api/v1/users/me/skin', fields: [num('itemId', 'skin item id'), roleField()], run: async (v) => api('PUT', A('/users/me/skin'), { itemId: v.itemId }, { token: (await mintAs(v.role)).token }) },
      { title: 'Reset skin', desc: 'DELETE /api/v1/users/me/skin', fields: [roleField()], run: async (v) => api('DELETE', A('/users/me/skin'), undefined, { token: (await mintAs(v.role)).token }) },
    ] },

    { id: 'database', title: 'Database reset', cards: [
      { title: 'Wipe and reseed database', desc: 'POST /api/v1/dev/db/reset (admin; dev/test only; ALLOW_DB_WIPE=true)', fields: [boolField('confirm', 'confirm reset', 'false'), txt('confirmDbName', 'database name to confirm')], run: async (v) => {
        const r = await api('POST', A('/dev/db/reset'), { confirm: bool(v.confirm), confirmDbName: v.confirmDbName }, { token: (await mintAs('admin')).token });
        if (r.ok) {
          setToken('');
          Object.keys(state.ids).forEach((key) => delete state.ids[key]);
          renderIds();
        }
        return r;
      }, after: (r) => (r.ok ? 'Reset complete. Mint a new dev token.' : '') },
    ] },

    { id: 'docs', title: 'Documentation', cards: [
      { title: 'OpenAPI document', desc: 'GET /api/v1/docs.json', fields: [], run: () => api('GET', A('/docs.json'), undefined, { auth: false }) },
    ] },
  ];

  function boot() {
    renderAuth();
    const nav = $('#nav');
    const main = $('#main');
    const link = (target, label) => nav.append(el('a', { href: `#${target}` }, label));

    link('checks', 'Checks');
    main.append(el('h2', { id: 'checks' }, 'Deliverables checks'), renderSmoke());

    main.append(el('section', { class: 'card' }, el('h3', {}, 'Last created IDs'), el('p', {}, 'Successful create cards are saved here and used as defaults on other cards.'), el('div', { id: 'ids' })));

    for (const g of groups) {
      link(g.id, g.title);
      main.append(el('h2', { id: g.id }, g.title), ...g.cards.map(renderCard));
    }
    renderIds();
  }

  boot();
})();
