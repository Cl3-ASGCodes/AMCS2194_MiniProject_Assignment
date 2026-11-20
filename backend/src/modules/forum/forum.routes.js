const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const audit = require('../../services/audit');
const schema = require('./forum.schema');
const service = require('./forum.service');

router.get('/categories', validate(schema.categoryList), pagination({ sortable: ['createdAt'] }), cacheResponse(60), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listCategories(req.page);
  res.json({ data: rows, meta });
}));

router.post('/categories', requireAuth, requireVerifiedEmail, requireRole('admin'), rate.strict, validate(schema.categoryCreate), asyncHandler(async (req, res) => {
  const category = await service.createCategory(req.body);
  audit.record(req, 'forum.category.create', 'forum_category', category.id, { name: category.categoryName });
  res.status(201).json({ data: category });
}));

router.get('/threads', validate(schema.threadList), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listThreads(req.validated.query, req.page);
  res.json({ data: rows, meta });
}));

router.post('/threads', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.threadCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createThread(req.user.id, req.body) });
}));

router.get('/threads/:id', validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.findThread(req.params.id) });
}));

router.put('/threads/:id', requireAuth, requireVerifiedEmail, validate(schema.threadUpdate), asyncHandler(async (req, res) => {
  res.json({ data: await service.updateThread(req.params.id, req.user, req.body) });
}));

router.delete('/threads/:id', requireAuth, requireVerifiedEmail, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.removeThread(req.params.id, req.user, req) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'forum', summary, auth, request });
reg('get', '/forum/categories', 'List forum categories');
reg('post', '/forum/categories', 'Create a category (admin)', schema.categoryCreate, true);
reg('get', '/forum/threads', 'List/search threads', schema.threadList);
reg('post', '/forum/threads', 'Create a thread', schema.threadCreate, true);
reg('get', '/forum/threads/:id', 'Get one thread', schema.idParam);
reg('put', '/forum/threads/:id', 'Edit my thread', schema.threadUpdate, true);
reg('delete', '/forum/threads/:id', 'Delete thread (owner/admin)', schema.idParam, true);

module.exports = router;
