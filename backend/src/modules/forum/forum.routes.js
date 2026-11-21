const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./forum.schema');
const service = require('./forum.service');

router.get('/categories', validate(schema.categoryList), pagination({ sortable: ['createdAt'] }), cacheResponse(60), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listCategories(req.page);
  res.json({ data: rows, meta });
}));

router.post('/categories', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.categoryCreate), asyncHandler(async (req, res) => {
  const category = await service.createCategory(req.user.id, req.body, req);
  res.status(201).json({ data: category });
}));

router.put('/categories/:id', requireAuth, requireVerifiedEmail, validate(schema.categoryUpdate), asyncHandler(async (req, res) => {
  res.json({ data: await service.updateCategory(req.params.id, req.actor, req.body, req) });
}));

router.delete('/categories/:id', requireAuth, requireVerifiedEmail, validate(schema.leaveCategory), asyncHandler(async (req, res) => {
  res.json({ data: await service.leaveCategory(req.params.id, req.user.id, req.body.confirm === true, req) });
}));

router.post('/categories/:id/leave', requireAuth, requireVerifiedEmail, validate(schema.leaveCategory), asyncHandler(async (req, res) => {
  res.json({ data: await service.leaveCategory(req.params.id, req.user.id, req.body.confirm === true, req) });
}));

router.post('/categories/:id/moderators', requireAuth, requireVerifiedEmail, validate(schema.moderatorGrant), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.assignModerator(req.params.id, req.body.userId, req.user.id, req) });
}));

router.delete('/categories/:id/moderators/:userId', requireAuth, requireVerifiedEmail, validate(schema.moderatorRevoke), asyncHandler(async (req, res) => {
  res.json({ data: await service.revokeModerator(req.params.id, req.params.userId, req.user.id, req) });
}));

router.get('/threads', validate(schema.threadList), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listThreads(req.validated.query, req.page, req.actor);
  res.json({ data: rows, meta });
}));

router.post('/threads', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.threadCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createThread(req.user.id, req.body) });
}));

router.patch('/threads/:id/moderate', requireAuth, requireVerifiedEmail, validate(schema.threadModerate), asyncHandler(async (req, res) => {
  res.json({ data: await service.moderateThread(req.params.id, req.actor, req.body, req) });
}));

router.get('/threads/:id', validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.findThread(req.params.id, req.actor) });
}));

router.put('/threads/:id', requireAuth, requireVerifiedEmail, validate(schema.threadUpdate), asyncHandler(async (req, res) => {
  res.json({ data: await service.updateThread(req.params.id, req.actor, req.body) });
}));

router.delete('/threads/:id', requireAuth, requireVerifiedEmail, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.removeThread(req.params.id, req.actor, req) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'forum', summary, auth, request });
reg('get', '/forum/categories', 'List forum categories');
reg('post', '/forum/categories', 'Create a category', schema.categoryCreate, true);
reg('put', '/forum/categories/:id', 'Update a category (owner/forum moderator/admin)', schema.categoryUpdate, true);
reg('delete', '/forum/categories/:id', 'Leave/remove a forum (owner/admin)', schema.leaveCategory, true);
reg('post', '/forum/categories/:id/moderators', 'Assign a forum moderator', schema.moderatorGrant, true);
reg('delete', '/forum/categories/:id/moderators/:userId', 'Revoke a forum moderator', schema.moderatorRevoke, true);
reg('get', '/forum/threads', 'List/search threads', schema.threadList);
reg('post', '/forum/threads', 'Create a thread', schema.threadCreate, true);
reg('patch', '/forum/threads/:id/moderate', 'Moderate a thread', schema.threadModerate, true);
reg('get', '/forum/threads/:id', 'Get one thread', schema.idParam);
reg('put', '/forum/threads/:id', 'Edit thread (owner/forum moderator/admin)', schema.threadUpdate, true);
reg('delete', '/forum/threads/:id', 'Delete thread (owner/forum moderator/admin)', schema.idParam, true);

module.exports = router;
