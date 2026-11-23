// DEV ONLY. Mounted by routes.js when NODE_ENV !== 'production'.
// Exposes the shared services over HTTP so the tester page (public/) can exercise them.
// /token mints a login for ANY user id and role, which is exactly why this must never run in production.
const router = require('express').Router();
const { z } = require('zod');
const env = require('../../config/env');
const asyncHandler = require('../../utils/asyncHandler');
const { requireAuth, requireRole, signAccessToken } = require('../../middleware/auth');
const roleService = require('../roles/roles.service');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const { slugify } = require('../../utils/slug');
const sanitize = require('../../utils/sanitize');
const { t, supported } = require('../../utils/i18n');
const password = require('../../utils/password');
const { toBooleanQuery } = require('../../db/search');
const { ageOf, matureAllowed } = require('../../middleware/ageGate');
const { assertOwnerOrRole } = require('../../utils/ownership');
const fx = require('../../services/fx');
const translate = require('../../services/translate');
const moderation = require('../../services/moderation');
const tags = require('../../services/tags');
const audit = require('../../services/audit');
const mail = require('../../services/mail');
const { notify } = require('../../services/notify');
const uploads = require('../uploads/uploads.service');
const { sequelize, User } = require('../../db/models');
const { redis } = require('../../services/cache');
const { getQueue } = require('../../queues');
const dbReset = require('../../db/reset');
const logger = require('../../utils/logger');

if (env.NODE_ENV === 'production') throw new Error('devtools must not be loaded in production');

const h = (fn) => asyncHandler(async (req, res) => res.json({ data: await fn(req) }));
const csv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
const probe = async (fn) => {
  const t0 = Date.now();
  try { const detail = await fn(); return { ok: true, ms: Date.now() - t0, ...(detail && { detail }) }; }
  catch (e) { return { ok: false, ms: Date.now() - t0, error: e.message }; }
};
const installed = (m) => { try { require.resolve(m); return true; } catch (_) { return false; } };

const DEV_ROLES = ['user', 'creator', 'moderator', 'admin'];

router.post('/token', h(async (req) => {
  const { role } = z.object({ role: z.enum(DEV_ROLES) }).parse(req.body);
  const jwtRole = role === 'admin' ? 'admin' : 'user';
  const [user] = await User.findOrCreate({
    where: { username: `dev_${role}` },
    defaults: { email: `dev_${role}@example.test`, passwordHash: 'dev-no-login', role: jwtRole, accountStatus: 'active', displayName: `Dev ${role}` },
  });
  if (user.role !== jwtRole || user.accountStatus !== 'active') await user.update({ role: jwtRole, accountStatus: 'active' });
  for (const name of DEV_ROLES) {
    if (name !== role) await roleService.revokeRole({ userId: user.id, roleName: name });
  }
  for (const name of role === 'user' ? ['user'] : [role, 'user']) {
    await roleService.grantRole({ userId: user.id, roleName: name, assignedBy: user.id });
  }
  return {
    token: signAccessToken({ id: user.id, role: jwtRole }),
    user: { id: user.id, role: jwtRole, devRole: role, username: user.username },
  };
}));

router.get('/info', h((req) => ({
  env: env.NODE_ENV, uptimeSeconds: Math.round(process.uptime()), ip: req.ip,
  locale: req.locale, country: req.country, user: req.user || null, supportedLocales: supported(),
})));

router.get('/deps', h(async () => ({
  database: await probe(() => sequelize.authenticate()),
  redis: await probe(async () => (await redis.ping())),
  queue: await probe(async () => getQueue('mail').getJobCounts()),
  configured: {
    stripe: !!env.STRIPE_SECRET_KEY, stripeWebhook: !!env.STRIPE_WEBHOOK_SECRET, deepl: !!env.DEEPL_API_KEY,
    firebase: !!env.FIREBASE_SERVICE_ACCOUNT_JSON, geoipPackage: installed('geoip-lite'),
    moderationBlocklistTerms: csv(env.MODERATION_BLOCKLIST).length,
  },
})));

router.get('/cache-demo', cacheResponse(30), h(() => ({ generatedAt: new Date().toISOString() })));

// ---- access control ----
router.get('/admin-only', requireAuth, requireRole('admin'), h((req) => ({ ok: true, user: req.user })));
router.post('/db/reset', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const b = z.object({ confirm: z.literal(true), confirmDbName: z.string().min(1) }).parse(req.body);
  logger.warn('dev database reset requested', { actorId: req.user.id, database: env.DB_NAME });
  const data = await dbReset.resetDatabase({ confirmDbName: b.confirmDbName, logger });
  res.json({ data });
}));
router.get('/owned/:ownerId', requireAuth, h((req) => {
  assertOwnerOrRole({ userId: req.params.ownerId }, req.user);
  return { allowed: true, you: req.user, ownerId: req.params.ownerId };
}));
router.post('/password', h(async (req) => {
  const b = z.object({ password: z.string(), hash: z.string().optional() }).parse(req.body);
  return b.hash ? { valid: await password.verify(b.password, b.hash) } : { hash: await password.hash(b.password) };
}));
router.post('/agegate', h((req) => {
  const b = z.object({ birthDate: z.string(), country: z.string().length(2).optional() }).parse(req.body);
  return { age: ageOf(b.birthDate), mature: matureAllowed({ birthDate: b.birthDate }, b.country?.toUpperCase()) };
}));

// ---- uploads / notifications / audit (need a logged-in user) ----
router.post('/uploads/verify', requireAuth, h(async (req) => {
  const b = z.object({ key: z.string(), kind: z.enum(['avatar', 'artwork', 'page']) }).parse(req.body);
  return { ok: true, key: await uploads.assertOwnedKey(req.user, b.key, b.kind) };
}));
router.post('/notify', requireAuth, h(async (req) => {
  const b = z.object({ type: z.string().max(48).default('dev.test'), text: z.string().max(200).default('Hello from the tester') }).parse(req.body);
  return notify(req.user.id, b.type, { text: b.text });
}));
router.post('/audit', requireAuth, h(async (req) => {
  const b = z.object({ action: z.string().max(64).default('dev.test') }).parse(req.body);
  return audit.record(req, b.action, 'dev', 1, { from: 'tester' });
}));
router.get('/audit', requireAuth, pagination(), h(async (req) => audit.list({ actorId: req.user.id }, req.page).then((r) => r)));

// ---- text utilities ----
router.post('/slug', h((req) => ({ slug: slugify(z.object({ text: z.string() }).parse(req.body).text) })));
router.post('/sanitize', h((req) => {
  const { html } = z.object({ html: z.string() }).parse(req.body);
  return { rich: sanitize.rich(html), plain: sanitize.plain(html) };
}));
router.get('/i18n', h((req) => {
  const lang = String(req.query.lang || 'en'); const key = String(req.query.key || 'mail.verify.subject');
  return { lang, key, value: t(lang, key), locales: supported() };
}));
router.post('/search-query', h((req) => ({ boolean: toBooleanQuery(z.object({ q: z.string() }).parse(req.body).q) })));

// ---- tags (DB) ----
router.post('/tags/set', h(async (req) => {
  const b = z.object({ type: z.string().max(32), id: z.coerce.number().int().positive(), names: z.array(z.string()) }).parse(req.body);
  return (await tags.setTags(b.type, b.id, b.names)).map((x) => ({ id: x.id, name: x.name, slug: x.slug }));
}));
router.get('/tags', h(async (req) => {
  const ids = csv(req.query.ids).map(Number);
  return Object.fromEntries(await tags.getTags(String(req.query.type), ids));
}));
router.get('/tags/search', h(async (req) => ({
  ids: await tags.idsByTags(String(req.query.type), csv(req.query.slugs), { match: req.query.match === 'all' ? 'all' : 'any' }),
})));

// ---- external services (503 when not configured) ----
router.post('/moderation', h((req) => moderation.checkText(z.object({ text: z.string() }).parse(req.body).text)));
router.post('/fx', h(async (req) => {
  const b = z.object({ amount: z.coerce.number(), from: z.string().length(3), to: z.string().length(3) }).parse(req.body);
  return { converted: await fx.convert(b.amount, b.from.toUpperCase(), b.to.toUpperCase()), ...b };
}));
router.post('/translate', h((req) => {
  const b = z.object({ text: z.string(), target: z.string() }).parse(req.body);
  return translate.translate(b.text, b.target);
}));
router.post('/mail', h(async (req) => {
  const b = z.object({ to: z.string().email(), template: z.enum(['verifyEmail', 'resetPassword', 'notification']), lang: z.string().default('en') }).parse(req.body);
  const job = await mail.queueTemplate(b.template, b.to, { url: `${env.FRONTEND_URL}/dev-test`, text: 'Test mail from the tester' }, b.lang);
  return { queued: true, jobId: job.id, hint: 'Open Mailpit (port 8025 by default) to see it. The worker process must be running.' };
}));

module.exports = router;
