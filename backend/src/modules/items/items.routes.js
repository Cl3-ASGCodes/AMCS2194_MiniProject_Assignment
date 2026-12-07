const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./items.schema');
const service = require('./items.service');

router.get('/', validate(schema.list), pagination({ sortable: ['createdAt', 'itemName', 'price'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.validated.query, req.page);
  res.json({ data: rows, meta });
}));

router.get('/:id', validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.get(req.params.id) });
}));

router.post('/', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.create), asyncHandler(async (req, res) => {
  const roles = req.actor?.roles || [];
  if (req.body.itemType === 'skin' && !['admin', 'creator'].some((r) => roles.includes(r))) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Only creators and admins may create skins', requestId: req.id } });
  }
  if (!['creator', 'admin'].some((r) => roles.includes(r))) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Only creators may create items', requestId: req.id } });
  }
  res.status(201).json({ data: await service.create(req.user.id, req.body) });
}));

router.put('/:id', requireAuth, requireVerifiedEmail, validate(schema.update), asyncHandler(async (req, res) => {
  res.json({ data: await service.update(req.params.id, req.user, req.body) });
}));

router.delete('/:id', requireAuth, requireVerifiedEmail, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(req.params.id, req.user) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'items', summary, auth, request });
reg('get', '/items', 'List marketplace items (?creator_id=, ?item_type=, ?q=)', schema.list);
reg('get', '/items/:id', 'Get a marketplace item', schema.idParam);
reg('post', '/items', 'Create a marketplace item (creator/admin)', schema.create, true);
reg('put', '/items/:id', 'Update an item (owner/admin)', schema.update, true);
reg('delete', '/items/:id', 'Delete an item (owner/admin)', schema.idParam, true);

module.exports = router;
