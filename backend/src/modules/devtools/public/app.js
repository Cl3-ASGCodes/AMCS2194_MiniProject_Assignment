(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null) n.setAttribute(k, v);
    }
    kids.flat().forEach((c) => n.append(c instanceof Node ? c : document.createTextNode(String(c))));
    return n;
  };
  const A = (p) => `/api/v1${p}`;
  const state = { token: localStorage.getItem('acg_dev_token') || '', socket: null, socketLog: [] };

  // ---------- http ----------
  async function api(method, path, body, opts = {}) {
    const headers = { 'X-Dev-Bypass': '1' };
    const token = opts.token !== undefined ? opts.token : state.token;
    if (opts.auth !== false && token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const t0 = performance.now();
    try {
      const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text();
      let data; try { data = JSON.parse(text); } catch (_) { data = text; }
      return {
        status: res.status, ok: res.ok, ms: Math.round(performance.now() - t0), body: data,
        headers: { timing: res.headers.get('server-timing'), cache: res.headers.get('x-cache'), requestId: res.headers.get('x-request-id') },
      };
    } catch (e) {
      return { status: 0, ok: false, ms: Math.round(performance.now() - t0), body: { networkError: e.message }, headers: {} };
    }
  }
  const decode = (jwt) => { try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (_) { return null; } };

  // ---------- auth bar ----------
  function renderAuth() {
    const box = $('#auth'); box.replaceChildren();
    const role = el('select', { title: 'role' }, ['user', 'creator', 'moderator', 'admin'].map((r) => el('option', { value: r, ...(r === (localStorage.getItem('acg_dev_role') || 'user') && { selected: 'selected' }) }, r)));
    const who = el('span', { id: 'who' });
    const showWho = () => { const p = decode(state.token); who.textContent = p ? `signed in: user #${p.sub || p.uid || p.id} (${p.role})` : 'not signed in'; };
    box.append(
      el('a', { href: '/dev/deliverables.html' }, 'Endpoint deliverables tester'),
      'dev account', role,
      el('button', { onclick: async () => { await mint(role.value); showWho(); } }, 'Mint token'),
      el('button', { class: 'ghost', onclick: () => { setToken(''); showWho(); } }, 'Sign out'), who,
    );
    showWho();
  }
  function setToken(t) { state.token = t; t ? localStorage.setItem('acg_dev_token', t) : localStorage.removeItem('acg_dev_token'); }
  async function mint(role) {
    const r = await api('POST', A('/dev/token'), { role }, { auth: false });
    if (r.ok) { setToken(r.body.data.token); state.uid = r.body.data.user.id; localStorage.setItem('acg_dev_role', role); }
    return r;
  }

  // ---------- socket ----------
  function logSocket(line) {
    state.socketLog.unshift(`${new Date().toLocaleTimeString()}  ${line}`); state.socketLog.length = Math.min(state.socketLog.length, 60);
    const box = $('#socket-log'); if (box) box.textContent = state.socketLog.join('\n');
  }
  function connectSocket() {
    return new Promise((resolve) => {
      if (typeof io === 'undefined') { logSocket('socket.io client script missing'); return resolve(false); }
      if (state.socket) state.socket.disconnect();
      const s = io({ auth: { token: state.token }, reconnection: false });
      state.socket = s;
      s.on('connect', () => { logSocket(`connected (${s.id})`); resolve(true); });
      s.on('connect_error', (e) => { logSocket(`connect_error: ${e.message}`); resolve(false); });
      s.on('disconnect', (why) => logSocket(`disconnected: ${why}`));
      s.on('notification', (n) => logSocket(`notification ${JSON.stringify(n)}`));
      setTimeout(() => resolve(s.connected), 2500);
    });
  }

  // ---------- card definitions ----------
  const sel = (n, l, o, v) => ({ n, l, t: 'select', o, v });
  const txt = (n, l, v = '') => ({ n, l, t: 'text', v });
  const area = (n, l, v = '') => ({ n, l, t: 'textarea', v });
  const num = (n, l, v) => ({ n, l, t: 'number', v });
  const ROLES = ['user', 'creator', 'moderator', 'admin'];

  const groups = [
    { name: 'System', cards: [
      { title: 'Health', desc: 'GET /health. Also check the Server-Timing value below.', run: () => api('GET', '/health', undefined, { auth: false }) },
      { title: 'Dependencies', desc: 'Database, Redis and BullMQ reachability, plus which optional integrations are configured.', run: () => api('GET', A('/dev/deps')) },
      { title: 'Request info + locale', desc: 'Shows req.locale, req.country and req.user as the server sees them. ?lang= overrides Accept-Language.',
        fields: [sel('lang', 'lang', ['', 'en', 'ms', 'zh', 'ja'], '')], run: (v) => api('GET', A(`/dev/info${v.lang ? `?lang=${v.lang}` : ''}`)) },
      { title: 'Cache middleware', desc: 'Run twice. First call X-Cache: MISS, second HIT (30 s). Sent without a token because logged-in requests are never cached.',
        run: () => api('GET', A('/dev/cache-demo'), undefined, { auth: false }) },
      { title: 'Error format (404)', desc: 'Unknown route must return the standard JSON error with a requestId.', run: () => api('GET', A('/does-not-exist'), undefined, { auth: false }) },
      { title: 'OpenAPI document', desc: 'GET /api/v1/docs.json', run: () => api('GET', A('/docs.json'), undefined, { auth: false }) },
    ] },
    { name: 'Access control', cards: [
      { title: 'Role guard (admin only)', desc: 'requireRole("admin"). Mint a non-admin token to see 403, an admin token to see 200.', run: () => api('GET', A('/dev/admin-only')) },
      { title: 'Ownership check', desc: 'assertOwnerOrRole on a row owned by the given user id. Owner and admin pass, others get 403.',
        fields: [num('owner', 'row owner id', 1)], run: (v) => api('GET', A(`/dev/owned/${encodeURIComponent(v.owner)}`)) },
      { title: 'Password hash / verify', desc: 'Leave hash empty to create one. Paste a hash to verify the password against it.',
        fields: [txt('password', 'password', 'correct horse'), txt('hash', 'hash (optional)')], run: (v) => api('POST', A('/dev/password'), { password: v.password, ...(v.hash && { hash: v.hash }) }) },
      { title: 'Age gate', desc: 'Pure age calculation + mature-content rule (18+, 19+ for KR).',
        fields: [txt('birthDate', 'birth date', '2000-01-01'), txt('country', 'country', 'MY')], run: (v) => api('POST', A('/dev/agegate'), { birthDate: v.birthDate, ...(v.country && { country: v.country }) }) },
    ] },
    { name: 'Uploads', cards: [
      { title: 'Presign (JSON only)', desc: 'POST /uploads/presign. Needs a token.',
        fields: [sel('kind', 'kind', ['artwork', 'page', 'avatar'], 'artwork'), sel('contentType', 'type', ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'], 'image/png'), num('size', 'size (bytes)', 1000)],
        run: (v) => api('POST', A('/uploads/presign'), { kind: v.kind, contentType: v.contentType, size: +v.size }) },
      { title: 'Full upload flow', desc: 'Presign, PUT the file straight to storage from this browser, then verify the object exists and belongs to you. A failed PUT usually means the bucket needs a CORS rule for this origin.',
        fields: [sel('kind', 'kind', ['artwork', 'page', 'avatar'], 'artwork'), { n: 'file', l: 'image', t: 'file' }], run: uploadFlow },
    ] },
    { name: 'Notifications', cards: [
      { title: 'Create test notification', desc: 'Stores a row for you and pushes it over the socket if connected.', fields: [txt('type', 'type', 'dev.test'), txt('text', 'text', 'Hello from the tester')], run: (v) => api('POST', A('/dev/notify'), v) },
      { title: 'List notifications', desc: 'GET /notifications', fields: [sel('unread', 'unread only', ['', '1'], '')], run: (v) => api('GET', A(`/notifications${v.unread ? '?unread=1' : ''}`)) },
      { title: 'Unread count', desc: '', run: () => api('GET', A('/notifications/unread-count')) },
      { title: 'Mark all read', desc: '', run: () => api('POST', A('/notifications/read'), {}) },
    ] },
    { name: 'Text and search helpers', cards: [
      { title: 'Slug', desc: 'Keeps CJK, strips symbols.', fields: [txt('text', 'text', '進撃の巨人 Final Season!')], run: (v) => api('POST', A('/dev/slug'), v) },
      { title: 'Sanitize', desc: 'rich() keeps safe formatting, plain() removes all markup.', fields: [area('html', 'html', '<p onclick="x()">Hi <b>there</b></p><script>alert(1)</script><a href="javascript:alert(1)">bad</a>')], run: (v) => api('POST', A('/dev/sanitize'), v) },
      { title: 'i18n lookup', desc: 'Falls back to English, then to the key.', fields: [sel('lang', 'lang', ['en', 'ms', 'zh', 'ja', 'xx'], 'ms'), txt('key', 'key', 'mail.verify.subject')], run: (v) => api('GET', A(`/dev/i18n?lang=${v.lang}&key=${encodeURIComponent(v.key)}`)) },
      { title: 'Fulltext query builder', desc: 'User input to MySQL BOOLEAN MODE with operators stripped.', fields: [txt('q', 'search', 'naruto -uzumaki "x"')], run: (v) => api('POST', A('/dev/search-query'), v) },
    ] },
    { name: 'Tags (database)', cards: [
      { title: 'Set tags', desc: 'Replaces the tag set of one item (type + id).', fields: [txt('type', 'type', 'tester'), num('id', 'item id', 1), txt('names', 'names (comma)', 'Naruto, One Piece')],
        run: (v) => api('POST', A('/dev/tags/set'), { type: v.type, id: +v.id, names: v.names.split(',') }) },
      { title: 'Get tags', desc: '', fields: [txt('type', 'type', 'tester'), txt('ids', 'ids (comma)', '1')], run: (v) => api('GET', A(`/dev/tags?type=${encodeURIComponent(v.type)}&ids=${encodeURIComponent(v.ids)}`)) },
      { title: 'Find items by tag', desc: 'idsByTags', fields: [txt('type', 'type', 'tester'), txt('slugs', 'slugs (comma)', 'naruto'), sel('match', 'match', ['any', 'all'], 'any')], run: (v) => api('GET', A(`/dev/tags/search?type=${encodeURIComponent(v.type)}&slugs=${encodeURIComponent(v.slugs)}&match=${v.match}`)) },
    ] },
    { name: 'Services', cards: [
      { title: 'Moderation (text)', desc: 'Local blocklist from MODERATION_BLOCKLIST. Image moderation is a stub.', fields: [txt('text', 'text', 'hello world')], run: (v) => api('POST', A('/dev/moderation'), v) },
      { title: 'FX convert', desc: 'Needs outbound internet or a cached rate. 503 means unavailable.', fields: [num('amount', 'amount', 10), txt('from', 'from', 'USD'), txt('to', 'to', 'MYR')], run: (v) => api('POST', A('/dev/fx'), v) },
      { title: 'Translate', desc: 'Needs DEEPL_API_KEY. Malay is reported as unsupported.', fields: [area('text', 'text', 'Hello, nice to meet you.'), sel('target', 'target', ['ja', 'zh', 'en', 'id', 'ms'], 'ja')], run: (v) => api('POST', A('/dev/translate'), v) },
      { title: 'Queue an email', desc: 'Enqueues on BullMQ. The worker must be running; check Mailpit.', fields: [txt('to', 'to', 'tester@example.com'), sel('template', 'template', ['verifyEmail', 'resetPassword', 'notification'], 'verifyEmail'), sel('lang', 'lang', ['en', 'ms', 'zh', 'ja'], 'en')], run: (v) => api('POST', A('/dev/mail'), v) },
    ] },
    { name: 'Audit log', cards: [
      { title: 'Write audit entry', desc: '', fields: [txt('action', 'action', 'dev.test')], run: (v) => api('POST', A('/dev/audit'), v) },
      { title: 'List my audit entries', desc: '', run: () => api('GET', A('/dev/audit')) },
    ] },
  ];

  async function uploadFlow(v) {
    const f = v.file; const steps = {};
    if (!f) return { custom: { error: 'Choose an image first' } };
    const p = await api('POST', A('/uploads/presign'), { kind: v.kind, contentType: f.type, size: f.size });
    steps.presign = { status: p.status, body: p.body };
    if (!p.ok) return { custom: steps };
    const d = p.body.data;
    try {
      const r = await fetch(d.uploadUrl, { method: d.method, headers: d.headers, body: f });
      steps.put = { status: r.status, ok: r.ok };
      if (!r.ok) return { custom: steps };
    } catch (e) {
      steps.put = { error: e.message, hint: 'Browser could not reach storage. Check S3_PUBLIC_ENDPOINT is reachable from this browser and the bucket allows PUT from this origin (CORS).' };
      return { custom: steps };
    }
    const vr = await api('POST', A('/dev/uploads/verify'), { key: d.key, kind: v.kind });
    steps.verify = { status: vr.status, body: vr.body };
    return { custom: steps };
  }

  // ---------- rendering ----------
  function showResult(out, r) {
    out.replaceChildren();
    if (r.custom) { out.append(el('pre', {}, JSON.stringify(r.custom, null, 2))); return; }
    const cls = r.ok ? 'ok' : 'bad';
    const bits = [`${r.status || 'network error'}`, `${r.ms} ms`];
    if (r.headers.timing) bits.push(`Server-Timing ${r.headers.timing}`);
    if (r.headers.cache) bits.push(`X-Cache ${r.headers.cache}`);
    out.append(el('div', { class: `meta ${cls}` }, bits.join('  ·  ')), el('pre', {}, typeof r.body === 'string' ? r.body : JSON.stringify(r.body, null, 2)));
  }

  function renderCard(c) {
    const inputs = {};
    const out = el('div');
    const row = el('div', { class: 'row' });
    (c.fields || []).forEach((f) => {
      let input;
      if (f.t === 'select') input = el('select', {}, f.o.map((o) => el('option', { value: o, ...(o === f.v && { selected: 'selected' }) }, o || '(none)')));
      else if (f.t === 'textarea') input = el('textarea', {}, f.v);
      else if (f.t === 'file') input = el('input', { type: 'file', accept: 'image/*' });
      else input = el('input', { type: f.t, value: f.v });
      inputs[f.n] = input; row.append(el('label', {}, f.l, input));
    });
    const btn = el('button', {
      onclick: async () => {
        btn.disabled = true;
        const v = {}; for (const [k, i] of Object.entries(inputs)) v[k] = i.type === 'file' ? i.files[0] : i.value;
        try { showResult(out, await c.run(v)); } catch (e) { showResult(out, { custom: { error: e.message } }); }
        btn.disabled = false;
      },
    }, 'Run');
    row.append(btn);
    return el('section', { class: 'card' }, el('h3', {}, c.title), c.desc ? el('p', {}, c.desc) : '', row, out);
  }

  function renderSocketCard() {
    return el('section', { class: 'card', id: 'socket' },
      el('h3', {}, 'Socket.io'), el('p', {}, 'Connects with your token. Use "Create test notification" and watch it arrive in real time.'),
      el('div', { class: 'row' },
        el('button', { onclick: connectSocket }, 'Connect'),
        el('button', { class: 'ghost', onclick: () => state.socket && state.socket.disconnect() }, 'Disconnect'),
        el('button', { class: 'ghost', onclick: () => { state.socketLog = []; $('#socket-log').textContent = ''; } }, 'Clear')),
      el('pre', { id: 'socket-log' }));
  }

  // ---------- smoke suite ----------
  const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
  const skip = (reason) => ({ skip: reason });
  const optional = (r, ok) => (r.status === 503 ? skip(`not configured (${r.body?.error?.code})`) : (expect(r.ok, `status ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`), ok && ok(r.body.data)));
  const mintAs = async (role) => {
    const r = await api('POST', A('/dev/token'), { role }, { auth: false });
    expect(r.ok, `mint ${role}: ${r.status}`);
    return r.body.data;
  };
  const inWindow = () => ({
    startDate: new Date(Date.now() - 86400000).toISOString(),
    endDate: new Date(Date.now() + 86400000).toISOString(),
  });

  const suite = [
    ['Health + Server-Timing', async () => { const r = await api('GET', '/health', undefined, { auth: false }); expect(r.ok && r.body.ok, `status ${r.status}`); expect(/app;dur=/.test(r.headers.timing || ''), 'Server-Timing header missing'); }],
    ['Database reachable', async () => { const r = await api('GET', A('/dev/deps')); expect(r.ok, `status ${r.status}`); expect(r.body.data.database.ok, r.body.data.database.error); }],
    ['Redis reachable', async () => { const r = await api('GET', A('/dev/deps')); expect(r.body.data.redis.ok, r.body.data.redis.error); }],
    ['BullMQ reachable', async () => { const r = await api('GET', A('/dev/deps')); expect(r.body.data.queue.ok, r.body.data.queue.error); }],
    ['Standard 404 JSON', async () => { const r = await api('GET', A('/nope'), undefined, { auth: false }); expect(r.status === 404 && r.body.error.code === 'NOT_FOUND', `got ${r.status}`); }],
    ['Locale from ?lang', async () => { const r = await api('GET', A('/dev/info?lang=ja'), undefined, { auth: false }); expect(r.body.data.locale === 'ja', `locale ${r.body.data.locale}`); }],
    ['Mint token (user)', async () => { const r = await mint('user'); expect(r.ok, `status ${r.status}`); renderAuth(); }],
    ['Presign rejects missing token', async () => { const r = await api('POST', A('/uploads/presign'), {}, { auth: false }); expect(r.status === 401, `status ${r.status}`); }],
    ['Presign rejects bad file type', async () => { const r = await api('POST', A('/uploads/presign'), { kind: 'artwork', contentType: 'application/pdf', size: 10 }); expect(r.status === 400 && r.body.error.code === 'VALIDATION', `status ${r.status}`); }],
    ['Presign rejects oversize avatar', async () => { const r = await api('POST', A('/uploads/presign'), { kind: 'avatar', contentType: 'image/png', size: 6 * 1024 * 1024 }); expect(r.status === 400, `status ${r.status}`); }],
    ['Presign returns key in own folder', async () => { const r = await api('POST', A('/uploads/presign'), { kind: 'artwork', contentType: 'image/png', size: 1000 }); expect(r.status === 201, `status ${r.status}`); expect(r.body.data.key.startsWith(`artwork/${state.uid}/`), r.body.data.key); expect(/^https?:\/\//.test(r.body.data.uploadUrl), 'bad uploadUrl'); }],
    ['Foreign upload key rejected', async () => { const r = await api('POST', A('/dev/uploads/verify'), { key: 'artwork/1/x.png', kind: 'artwork' }); expect(r.status === 400, `status ${r.status}`); }],
    ['Role guard: user gets 403', async () => { const r = await api('GET', A('/dev/admin-only')); expect(r.status === 403, `status ${r.status}`); }],
    ['Role guard: admin gets 200', async () => { const m = await api('POST', A('/dev/token'), { role: 'admin' }, { auth: false }); const r = await api('GET', A('/dev/admin-only'), undefined, { token: m.body.data.token }); expect(r.status === 200, `status ${r.status}`); }],
    ['Ownership: owner allowed', async () => { const r = await api('GET', A(`/dev/owned/${state.uid}`)); expect(r.status === 200, `status ${r.status}`); }],
    ['Ownership: stranger blocked', async () => { const r = await api('GET', A(`/dev/owned/${state.uid + 1}`)); expect(r.status === 403, `status ${r.status}`); }],
    ['Ownership: admin override', async () => { const m = await api('POST', A('/dev/token'), { role: 'admin' }, { auth: false }); const r = await api('GET', A('/dev/owned/999'), undefined, { token: m.body.data.token }); expect(r.status === 200, `status ${r.status}`); }],
    ['Password hash/verify', async () => { const h = await api('POST', A('/dev/password'), { password: 'correct horse' }); const ok = await api('POST', A('/dev/password'), { password: 'correct horse', hash: h.body.data.hash }); const bad = await api('POST', A('/dev/password'), { password: 'wrong horse!', hash: h.body.data.hash }); expect(ok.body.data.valid === true && bad.body.data.valid === false, 'verify mismatch'); }],
    ['Age gate', async () => { const a = await api('POST', A('/dev/agegate'), { birthDate: '2000-01-01', country: 'MY' }); const b = await api('POST', A('/dev/agegate'), { birthDate: new Date().toISOString().slice(0, 10), country: 'MY' }); expect(a.body.data.mature === true && b.body.data.mature === false, 'age rule wrong'); }],
    ['Slug keeps CJK', async () => { const r = await api('POST', A('/dev/slug'), { text: '進撃の巨人 Final!' }); expect(r.body.data.slug === '進撃の巨人-final', r.body.data.slug); }],
    ['Sanitize strips scripts', async () => { const r = await api('POST', A('/dev/sanitize'), { html: '<p>hi</p><script>alert(1)</script><a href="javascript:x()">a</a>' }); const x = r.body.data.rich; expect(!/script|javascript:/i.test(x) && x.includes('<p>hi</p>'), x); }],
    ['i18n Malay + fallback', async () => { const a = await api('GET', A('/dev/i18n?lang=ms&key=mail.verify.subject')); const b = await api('GET', A('/dev/i18n?lang=xx&key=mail.verify.subject')); expect(a.body.data.value !== b.body.data.value && b.body.data.value === 'Verify your email', `${a.body.data.value} / ${b.body.data.value}`); }],
    ['Fulltext query sanitised', async () => { const r = await api('POST', A('/dev/search-query'), { q: 'naruto -uzumaki "x"' }); expect(r.body.data.boolean === '+naruto* +uzumaki* +x*', r.body.data.boolean); }],
    ['Moderation clean text passes', async () => { const r = await api('POST', A('/dev/moderation'), { text: 'hello world' }); expect(r.ok && r.body.data.flagged === false, 'flagged'); }],
    ['Cache: MISS then HIT', async () => { const url = A(`/dev/cache-demo?t=${Date.now()}`); const m = await api('GET', url, undefined, { auth: false }); const h = await api('GET', url, undefined, { auth: false }); expect(m.headers.cache === 'MISS' && h.headers.cache === 'HIT', `${m.headers.cache}/${h.headers.cache}`); }],
    ['Tags set/get/search', async () => { const id = 9000 + Math.floor(Math.random() * 999); const s = await api('POST', A('/dev/tags/set'), { type: 'tester', id, names: ['Naruto', 'One Piece', 'naruto'] }); expect(s.ok && s.body.data.length === 2, `set: ${s.status} ${JSON.stringify(s.body).slice(0, 100)}`); const g = await api('GET', A(`/dev/tags?type=tester&ids=${id}`)); expect(g.body.data[id].length === 2, 'get'); const q = await api('GET', A(`/dev/tags/search?type=tester&slugs=naruto,one-piece&match=all`)); expect(q.body.data.ids.includes(id), 'search all'); }],
    ['Audit write + list', async () => { const act = `dev.smoke.${Date.now()}`; const w = await api('POST', A('/dev/audit'), { action: act }); expect(w.ok, `write ${w.status}`); const l = await api('GET', A('/dev/audit')); expect(l.body.data.rows.some((x) => x.action === act), 'entry not listed'); }],
    ['Notification create/list/count/read', async () => {
      await api('POST', A('/notifications/read'), {});
      const n = await api('POST', A('/dev/notify'), { type: 'dev.smoke', text: 'smoke' }); expect(n.ok, `notify ${n.status}`);
      const l = await api('GET', A('/notifications?unread=1')); expect(l.body.data.some((x) => x.type === 'dev.smoke'), 'not listed');
      const c = await api('GET', A('/notifications/unread-count')); expect(c.body.data.count >= 1, 'count');
      await api('POST', A('/notifications/read'), {}); const c2 = await api('GET', A('/notifications/unread-count')); expect(c2.body.data.count === 0, `after read: ${c2.body.data.count}`);
    }],
    ['Socket: real-time notification', async () => {
      if (!(await connectSocket())) return skip('socket did not connect');
      const got = new Promise((res) => { state.socket.once('notification', res); setTimeout(() => res(null), 3000); });
      await api('POST', A('/dev/notify'), { type: 'dev.socket', text: 'live' });
      expect(await got, 'no event within 3 s');
    }],
    ['FX convert', async () => optional(await api('POST', A('/dev/fx'), { amount: 10, from: 'USD', to: 'MYR' }), (d) => expect(d.converted > 0, 'bad value'))],
    ['Translate (DeepL)', async () => optional(await api('POST', A('/dev/translate'), { text: 'Hello', target: 'ja' }), (d) => expect(d.text, 'empty'))],
    ['Translate: Malay reported unsupported', async () => { const r = await api('POST', A('/dev/translate'), { text: 'Hello', target: 'ms' }); if (r.status === 503) return skip('DeepL not configured'); expect(r.status === 422, `status ${r.status}`); }],
    ['Queue email', async () => optional(await api('POST', A('/dev/mail'), { to: 'tester@example.com', template: 'verifyEmail', lang: 'ms' }), (d) => expect(d.queued, 'not queued'))],

    ['M4: tier CRUD, access, duplicate subscribe, delete conflict', async () => {
      const creator = await mintAs('creator');
      const viewer = await mintAs('user');
      const t = await api('POST', A('/tiers'), {
        tierName: `smoke-tier-${Date.now()}`, price: 10, billingCycle: 'monthly', currency: 'MYR',
      }, { token: creator.token });
      expect(t.ok, `create tier ${t.status}`);
      const id = t.body.data.id;
      const listed = await api('GET', A(`/tiers?creator_id=${creator.user.id}`), undefined, { auth: false });
      expect(listed.ok && listed.body.data.some((x) => String(x.id) === String(id)), 'tier not listed');
      const before = await api('GET', A(`/tiers/${id}/access`), undefined, { token: viewer.token });
      expect(before.ok && before.body.data.hasAccess === false, 'viewer should not have pre-subscription access');
      const owner = await api('GET', A(`/tiers/${id}/access`), undefined, { token: creator.token });
      expect(owner.ok && owner.body.data.hasAccess === true, 'creator should have access');
      const sub = await api('POST', A('/subscriptions'), { tierId: id }, { token: viewer.token });
      expect(sub.ok, `subscribe ${sub.status}`);
      const dup = await api('POST', A('/subscriptions'), { tierId: id }, { token: viewer.token });
      expect(dup.status === 409, `duplicate subscribe should be 409, got ${dup.status}`);
      const after = await api('GET', A(`/tiers/${id}/access`), undefined, { token: viewer.token });
      expect(after.ok && after.body.data.hasAccess === true, 'subscriber should have access');
      const conflict = await api('DELETE', A(`/tiers/${id}`), undefined, { token: creator.token });
      expect(conflict.status === 409, `tier delete should be 409, got ${conflict.status}`);
      const bad = await api('POST', A('/tiers'), { tierName: 'x', price: -1 }, { token: creator.token });
      expect(bad.status === 400, `invalid tier should be 400, got ${bad.status}`);
    }],

    ['M4: purchase paid/failed, tip, failed subscription has no access', async () => {
      const creator = await mintAs('creator');
      const buyer = await mintAs('user');
      const item = await api('POST', A('/items'), {
        itemName: `smoke-item-${Date.now()}`, price: 5, itemType: 'other',
      }, { token: creator.token });
      expect(item.ok, `create item ${item.status}`);
      const paid = await api('POST', A('/purchases'), {
        itemId: item.body.data.id, currency: 'MYR', country: 'MY',
      }, { token: buyer.token });
      expect(paid.ok && paid.body.data.purchase.paymentStatus === 'paid', `paid purchase ${paid.status}`);
      const failItem = await api('POST', A('/items'), {
        itemName: `smoke-fail-${Date.now()}`, price: 1.13, itemType: 'other',
      }, { token: creator.token });
      expect(failItem.ok, `create fail item ${failItem.status}`);
      const failed = await api('POST', A('/purchases'), {
        itemId: failItem.body.data.id, currency: 'MYR', country: 'MY',
      }, { token: buyer.token });
      expect(failed.ok && failed.body.data.purchase.paymentStatus === 'failed', `failed purchase ${failed.status}`);
      const badTier = await api('POST', A('/tiers'), {
        tierName: `smoke-fail-tier-${Date.now()}`, price: 1.13, billingCycle: 'monthly', currency: 'MYR',
      }, { token: creator.token });
      expect(badTier.ok, `create fail tier ${badTier.status}`);
      const badSub = await api('POST', A('/subscriptions'), { tierId: badTier.body.data.id }, { token: buyer.token });
      expect(badSub.status === 422, `failed subscribe should be 422, got ${badSub.status}`);
      const mine = await api('GET', A('/subscriptions/me'), undefined, { token: buyer.token });
      expect(mine.ok && !mine.body.data.some((s) => String(s.tierId) === String(badTier.body.data.id)), 'failed subscription persisted');
      const tip = await api('POST', A('/tips'), {
        creatorId: creator.user.id, amount: 2, currency: 'MYR',
      }, { token: buyer.token });
      expect(tip.ok && tip.body.data.tip.paymentStatus === 'paid', `tip ${tip.status}`);
      const selfTip = await api('POST', A('/tips'), {
        creatorId: buyer.user.id, amount: 2, currency: 'MYR',
      }, { token: buyer.token });
      expect(selfTip.status === 422 && selfTip.body.error.code === 'SELF_TIP', `self tip should be 422 SELF_TIP, got ${selfTip.status}`);
    }],

    ['M5: post CRUD, FK validation, feed pagination', async () => {
      const user = await mintAs('user');
      const other = await mintAs('creator');
      const bad = await api('POST', A('/posts'), {
        postContent: 'x', artworkId: 999999999,
      }, { token: user.token });
      expect([400, 404].includes(bad.status), `bad artwork should be rejected, got ${bad.status}`);
      const post = await api('POST', A('/posts'), {
        postContent: `smoke-post-${Date.now()}`,
      }, { token: user.token });
      expect(post.ok, `create post ${post.status}`);
      const id = post.body.data.id;
      const read = await api('GET', A(`/posts/${id}`), undefined, { auth: false });
      expect(read.ok, `read post ${read.status}`);
      const edit = await api('PUT', A(`/posts/${id}`), { postContent: 'smoke edited' }, { token: user.token });
      expect(edit.ok, `edit post ${edit.status}`);
      const foreign = await api('PUT', A(`/posts/${id}`), { postContent: 'hijack' }, { token: other.token });
      expect(foreign.status === 403, `foreign edit should be 403, got ${foreign.status}`);
      const feed = await api('GET', A('/feed?page=0&limit=1000'), undefined, { auth: false });
      expect(feed.ok && feed.body.meta.limit === 100, `feed pagination clamp ${feed.status}`);
      const del = await api('DELETE', A(`/posts/${id}`), undefined, { token: user.token });
      expect(del.ok, `delete post ${del.status}`);
    }],

    ['M6: forum categories, threads, owner/admin delete', async () => {
      const admin = await mintAs('admin');
      const owner = await mintAs('user');
      const other = await mintAs('creator');
      const cat = await api('POST', A('/forum/categories'), {
        categoryName: `smoke-cat-${Date.now()}`,
      }, { token: admin.token });
      expect(cat.ok, `create category ${cat.status}`);
      const bad = await api('POST', A('/forum/threads'), {
        categoryId: 999999999, title: 'x', threadBody: 'y',
      }, { token: owner.token });
      expect([400, 404].includes(bad.status), `bad category should be rejected, got ${bad.status}`);
      const thread = await api('POST', A('/forum/threads'), {
        categoryId: cat.body.data.id,
        title: `Smoke ${Date.now()}`,
        threadBody: '<p>hello</p><script>alert(1)</script>',
      }, { token: owner.token });
      expect(thread.ok && !/script/i.test(thread.body.data.threadBody), `thread sanitization ${thread.status}`);
      const foreign = await api('DELETE', A(`/forum/threads/${thread.body.data.id}`), undefined, { token: other.token });
      expect(foreign.status === 403, `foreign delete should be 403, got ${foreign.status}`);
      const adminDel = await api('DELETE', A(`/forum/threads/${thread.body.data.id}`), undefined, { token: admin.token });
      expect(adminDel.ok, `admin delete ${adminDel.status}`);
    }],

    ['M8: ad validation, public date window, self-status block', async () => {
      const admin = await mintAs('admin');
      const bad = await api('POST', A('/admin/ads'), {
        adTitle: 'bad', status: 'active',
        startDate: new Date(Date.now() + 2 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 86400000).toISOString(),
      }, { token: admin.token });
      expect(bad.status === 400, `bad ad dates should be 400, got ${bad.status}`);
      const ad = await api('POST', A('/admin/ads'), {
        adTitle: `smoke-ad-${Date.now()}`, status: 'active', frequency: 1, ...inWindow(),
      }, { token: admin.token });
      expect(ad.ok, `create ad ${ad.status}`);
      const active = await api('GET', A('/ads/active'), undefined, { auth: false });
      expect(active.ok && active.body.data.some((a) => String(a.id) === String(ad.body.data.id)), 'active ad not shown');
      const self = await api('PATCH', A(`/admin/users/${admin.user.id}/status`), {
        accountStatus: 'banned',
      }, { token: admin.token });
      expect(self.status === 400, `self status change should be 400, got ${self.status}`);
      const del = await api('DELETE', A(`/admin/ads/${ad.body.data.id}`), undefined, { token: admin.token });
      expect(del.ok, `delete ad ${del.status}`);
    }],

    ['Skins: ownership check, apply and reset', async () => {
      const admin = await mintAs('admin');
      const user = await mintAs('user');
      const skin = await api('POST', A('/items'), {
        itemName: `smoke-skin-${Date.now()}`, price: 2, itemType: 'skin',
      }, { token: admin.token });
      expect(skin.ok, `create skin ${skin.status}`);
      const denied = await api('PUT', A('/users/me/skin'), {
        itemId: skin.body.data.id,
      }, { token: user.token });
      expect(denied.status === 403, `unowned skin should be 403, got ${denied.status}`);
      const buy = await api('POST', A('/purchases'), {
        itemId: skin.body.data.id, currency: 'MYR',
      }, { token: user.token });
      expect(buy.ok, `buy skin ${buy.status}`);
      const apply = await api('PUT', A('/users/me/skin'), {
        itemId: skin.body.data.id,
      }, { token: user.token });
      expect(apply.ok, `apply skin ${apply.status}`);
      const reset = await api('DELETE', A('/users/me/skin'), undefined, { token: user.token });
      expect(reset.ok, `reset skin ${reset.status}`);
    }],
  ];

  function renderSmoke() {
    const table = el('table'); const sum = el('div', { class: 'meta' });
    const btn = el('button', {
      onclick: async () => {
        btn.disabled = true; table.replaceChildren(); let pass = 0; let fail = 0; let skipped = 0;
        for (const [name, fn] of suite) {
          const status = el('td', {}, '…'); const note = el('td', {}, name); table.append(el('tr', {}, status, note));
          try {
            const r = await fn();
            if (r && r.skip) { skipped += 1; status.className = 'warn'; status.textContent = 'SKIP'; note.textContent = `${name} — ${r.skip}`; }
            else { pass += 1; status.className = 'ok'; status.textContent = 'PASS'; }
          } catch (e) { fail += 1; status.className = 'bad'; status.textContent = 'FAIL'; note.textContent = `${name} — ${e.message}`; }
        }
        sum.className = `meta ${fail ? 'bad' : 'ok'}`; sum.textContent = `${pass} passed, ${fail} failed, ${skipped} skipped`;
        btn.disabled = false;
      },
    }, 'Run all checks');
    return el('section', { class: 'card', id: 'smoke' }, el('h3', {}, 'Smoke suite'),
      el('p', {}, `${suite.length} checks across every shared module. Signs in as the dev_user and dev_admin accounts (created on first use). Skipped means an optional integration is not configured.`), btn, sum, table);
  }

  // ---------- boot ----------
  function boot() {
    renderAuth();
    const nav = $('#nav'); const main = $('#main');
    const link = (id, label) => nav.append(el('a', { href: `#${id}` }, label));
    main.append(el('h2', { id: 'g-smoke' }, 'Smoke suite'), renderSmoke()); link('g-smoke', 'Smoke suite');
    groups.forEach((g, i) => {
      main.append(el('h2', { id: `g-${i}` }, g.name)); link(`g-${i}`, g.name);
      g.cards.forEach((c) => main.append(renderCard(c)));
      if (g.name === 'Notifications') main.append(renderSocketCard());
    });
  }
  boot();
})();
