const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./posts.schema');
const service = require('./posts.service');
const { resolveTagParam } = require('../users/userTag');

router.get('/', validate(schema.list), pagination({ sortable: ['createdAt'] }), cacheResponse(30), asyncHandler(async (req, res) => {
  await resolveTagParam(req.validated.query, ['author', 'authorId'], req.user?.id, 'authorId');
  const { rows, meta } = await service.list(req.validated.query, req.page, req.actor, req.user?.id);
  res.json({ data: rows, meta });
}));

router.post('/', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.create), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.body, req.actor) });
}));

router.post('/:id/translate', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.translate), asyncHandler(async (req, res) => {
  const result = await service.translatePost(req.params.id, req.body.target, req.actor, req.user.id);
  res.json({ data: result });
}));

router.get('/:id', validate(schema.idParam), asyncHandler(async (req, res) => {
  res.set('Vary', 'Authorization');
  if (req.user) res.set('Cache-Control', 'private, no-store');
  res.json({ data: await service.findVisible(req.params.id, req.actor, req.user?.id) });
}));

router.put('/:id', requireAuth, requireVerifiedEmail, validate(schema.update), asyncHandler(async (req, res) => {
  res.json({ data: await service.update(req.params.id, req.user, req.body, req.actor) });
}));

router.delete('/:id', requireAuth, requireVerifiedEmail, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(req.params.id, req.user) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'posts', summary, auth, request });
reg('get', '/posts', 'List feed posts', schema.list);
reg('post', '/posts', 'Create a feed post', schema.create, true);
reg('post', '/posts/:id/translate', 'Translate a visible feed post', schema.translate, true);
reg('get', '/posts/:id', 'Get one feed post', schema.idParam);
reg('put', '/posts/:id', 'Edit my feed post', schema.update, true);
reg('delete', '/posts/:id', 'Delete my feed post', schema.idParam, true);

module.exports = router;
