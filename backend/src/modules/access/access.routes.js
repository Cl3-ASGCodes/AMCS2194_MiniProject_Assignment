const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { optionalAuth } = require('../../middleware/auth');
const openapi = require('../../utils/openapi');
const schema = require('./access.schema');
const service = require('./access.service');
const posts = require('../posts/posts.service');

router.get('/:creatorId/access', optionalAuth, validate(schema.creatorId), asyncHandler(async (req, res) => {
  res.set('Vary', 'Authorization');
  if (req.user) res.set('Cache-Control', 'private, no-store');
  const { resolveUserId } = require('../users/userTag');
  const creatorId = await resolveUserId(req.params.creatorId, req.user?.id);
  res.json({ data: await service.creatorAccess(creatorId, req.user?.id, req.actor) });
}));

router.get('/:creatorId/posts', optionalAuth, validate(schema.creatorId), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  res.set('Vary', 'Authorization');
  if (req.user) res.set('Cache-Control', 'private, no-store');
  const { resolveUserId } = require('../users/userTag');
  const creatorId = await resolveUserId(req.params.creatorId, req.user?.id);
  await service.creatorAccess(creatorId, req.user?.id, req.actor);
  const { rows, meta } = await posts.list({ authorId: creatorId }, req.page, req.actor, req.user?.id);
  if (rows.some((row) => row.locked)) res.set('Cache-Control', 'private, no-store');
  res.json({ data: rows, meta });
}));

const reg = (method, path, summary, request) =>
  openapi.register({ method, path, tag: 'creators', summary, request });
reg('get', '/creators/:creatorId/access', 'Creator subscription and follow access');
reg('get', '/creators/:creatorId/posts', 'List posts by a creator', schema.creatorId);

module.exports = router;
