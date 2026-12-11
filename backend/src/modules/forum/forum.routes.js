const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const AppError = require('../../utils/AppError');
const schema = require('./forum.schema');
const engagementSchema = require('../engagement/engagement.schema');
const service = require('./forum.service');

router.get('/categories', validate(schema.categoryList), pagination({ sortable: ['createdAt'] }), cacheResponse(60), asyncHandler(async (req, res) => {
  const mine = ['1', 'true'].includes(req.validated.query.mine);
  if (mine && !req.user) throw AppError.unauthorized();
  const { rows, meta } = await service.listCategories(req.page, req.actor || req.user, mine);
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
  const { resolveUserId } = require('../users/userTag');
  const targetId = await resolveUserId(req.body.userTag ?? req.body.userId, req.user.id);
  res.status(201).json({ data: await service.assignModerator(req.params.id, targetId, req.user.id, req) });
}));

router.delete('/categories/:id/moderators/:userId', requireAuth, requireVerifiedEmail, validate(schema.moderatorRevoke), asyncHandler(async (req, res) => {
  const { resolveUserId } = require('../users/userTag');
  const targetId = await resolveUserId(req.params.userId, req.user.id);
  res.json({ data: await service.revokeModerator(req.params.id, targetId, req.user.id, req) });
}));

router.get('/threads', validate(schema.threadList), pagination({ sortable: ['new', 'hot', 'top'], sortMap: { new: 'createdAt', hot: 'createdAt', top: 'createdAt' } }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listThreads(req.validated.query, req.page, req.actor, req.user?.id);
  res.json({ data: rows, meta });
}));

router.post('/threads', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.threadCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createThread(req.user.id, req.body) });
}));

router.patch('/threads/:id/moderate', requireAuth, requireVerifiedEmail, validate(schema.threadModerate), asyncHandler(async (req, res) => {
  res.json({ data: await service.moderateThread(req.params.id, req.actor, req.body, req) });
}));

router.get('/threads/:id/replies', validate(engagementSchema.replyList), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  res.json(await service.listReplies(req.params.id, req.page, req.actor, req.user?.id));
}));

router.post('/threads/:id/replies', requireAuth, requireVerifiedEmail, rate.strict, validate(engagementSchema.replyCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createReply(req.params.id, req.user.id, req.body, req, req.actor) });
}));

router.delete('/threads/:id/replies/:replyId', requireAuth, requireVerifiedEmail, validate(engagementSchema.replyDelete), asyncHandler(async (req, res) => {
  res.json({ data: await service.removeReply(req.params.id, req.params.replyId, req.actor, req) });
}));

router.get('/threads/:id', validate(schema.idParam), asyncHandler(async (req, res) => {
  res.set('Vary', 'Authorization');
  if (req.user) res.set('Cache-Control', 'private, no-store');
  res.json({ data: await service.findThread(req.params.id, req.actor, req.user?.id) });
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
reg('get', '/forum/threads/:id/replies', 'List thread replies', engagementSchema.replyList);
reg('post', '/forum/threads/:id/replies', 'Create a thread reply', engagementSchema.replyCreate, true);
reg('delete', '/forum/threads/:id/replies/:replyId', 'Delete a thread reply', engagementSchema.replyDelete, true);
reg('get', '/forum/threads/:id', 'Get one thread', schema.idParam);
reg('put', '/forum/threads/:id', 'Edit thread (owner/forum moderator/admin)', schema.threadUpdate, true);
reg('delete', '/forum/threads/:id', 'Delete thread (owner/forum moderator/admin)', schema.idParam, true);

module.exports = router;
