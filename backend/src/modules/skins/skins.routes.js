const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const openapi = require('../../utils/openapi');
const schema = require('./skins.schema');
const service = require('./skins.service');

router.get('/', validate(schema.list), pagination({ sortable: ['createdAt'] }), cacheResponse(30), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.page);
  res.json({ data: rows, meta });
}));

router.put('/', requireAuth, requireVerifiedEmail, validate(schema.apply), asyncHandler(async (req, res) => {
  res.json({ data: await service.apply(req.user.id, req.body.itemId) });
}));

router.delete('/', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  res.json({ data: await service.reset(req.user.id) });
}));

const reg = (method, summary, request, auth = false) =>
  openapi.register({ method, path: method === 'get' ? '/skins' : '/users/me/skin', tag: 'skins', summary, auth, request });
reg('get', 'List profile skins');
reg('put', 'Apply an owned profile skin', schema.apply, true);
reg('delete', 'Reset the profile skin to default', undefined, true);

module.exports = router;
