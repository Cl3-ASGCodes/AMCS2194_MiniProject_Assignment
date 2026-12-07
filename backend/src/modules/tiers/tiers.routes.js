const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./tiers.schema');
const service = require('./tiers.service');

router.get('/', validate(schema.list), pagination({ sortable: ['createdAt', 'tierName', 'price'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.validated.query, req.page);
  res.json({ data: rows, meta });
}));

router.get('/:id/access', requireAuth, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: { hasAccess: await service.hasAccess(req.user.id, req.params.id) } });
}));

router.post('/', requireAuth, requireVerifiedEmail, requireRole('creator'), rate.strict, validate(schema.create), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.body) });
}));

router.put('/:id', requireAuth, requireVerifiedEmail, validate(schema.update), asyncHandler(async (req, res) => {
  res.json({ data: await service.update(req.params.id, req.user, req.body) });
}));

router.delete('/:id', requireAuth, requireVerifiedEmail, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(req.params.id, req.user, req) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'tiers', summary, auth, request });
reg('get', '/tiers', 'List tiers (?creator_id=, ?q=)', schema.list);
reg('get', '/tiers/:id/access', 'Does the caller have access to this tier?', schema.idParam, true);
reg('post', '/tiers', 'Create a tier (creator)', schema.create, true);
reg('put', '/tiers/:id', 'Update a tier (owner/admin)', schema.update, true);
reg('delete', '/tiers/:id', 'Delete a tier (owner/admin)', schema.idParam, true);

module.exports = router;
