const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./engagement.schema');
const service = require('./engagement.service');

router.get('/comments', validate(schema.commentList), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  res.json(await service.listComments(req.validated.query.targetType, req.validated.query.targetId, req.page, req.user?.id));
}));

router.post('/comments', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.commentCreate), asyncHandler(async (req, res) => {
  const comment = await service.createComment(req.user.id, req.body, req);
  res.status(201).json({ data: await service.serializeComment(comment, req.user.id) });
}));

router.delete('/comments/:id', requireAuth, validate(schema.commentId), asyncHandler(async (req, res) => {
  res.json({ data: await service.deleteComment(req.params.id, req.user.id, req.actor, req) });
}));

router.put('/likes', requireAuth, validate(schema.like), asyncHandler(async (req, res) => {
  res.json({ data: await service.like(req.user.id, req.body) });
}));

router.delete('/likes', requireAuth, validate(schema.like), asyncHandler(async (req, res) => {
  res.json({ data: await service.unlike(req.user.id, req.body) });
}));

router.put('/follows/:id', requireAuth, validate(schema.follow), asyncHandler(async (req, res) => {
  const { resolveUserId } = require('../users/userTag');
  const targetId = await resolveUserId(req.params.id, req.user.id);
  res.json({ data: await service.follow(req.user.id, targetId) });
}));

router.delete('/follows/:id', requireAuth, validate(schema.follow), asyncHandler(async (req, res) => {
  const { resolveUserId } = require('../users/userTag');
  const targetId = await resolveUserId(req.params.id, req.user.id);
  res.json({ data: await service.unfollow(req.user.id, targetId) });
}));

router.post('/posts/:id/share', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.share), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.share(req.user.id, req.params.id, req.body, req) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'engagement', summary, auth, request });
reg('get', '/comments', 'List comments for a target', schema.commentList);
reg('post', '/comments', 'Create a comment or one-level reply', schema.commentCreate, true);
reg('delete', '/comments/:id', 'Delete my comment', schema.commentId, true);
reg('put', '/likes', 'Like a target (idempotent)', schema.like, true);
reg('delete', '/likes', 'Remove a like', schema.like, true);
reg('put', '/follows/:userId', 'Follow a user (idempotent)', schema.follow, true);
reg('delete', '/follows/:userId', 'Unfollow a user', schema.follow, true);
reg('post', '/posts/:id/share', 'Share a post', schema.share, true);

module.exports = router;
