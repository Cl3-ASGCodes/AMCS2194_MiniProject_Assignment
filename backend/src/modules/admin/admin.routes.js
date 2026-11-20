const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth, requireRole } = require('../../middleware/auth');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const audit = require('../../services/audit');
const schema = require('./admin.schema');
const service = require('./admin.service');
const users = require('./users.service');

const admin = [requireAuth, requireRole('admin')];

router.get('/ads', admin, validate(schema.adList), pagination({ sortable: ['startDate'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.validated.query, req.page);
  res.json({ data: rows, meta });
}));

router.post('/ads', admin, rate.strict, validate(schema.adCreate), asyncHandler(async (req, res) => {
  const ad = await service.create(req.user.id, req.body);
  audit.record(req, 'admin.ad.create', 'ad', ad.id, { status: ad.status });
  res.status(201).json({ data: ad });
}));

router.put('/ads/:id', admin, validate(schema.adUpdate), asyncHandler(async (req, res) => {
  const ad = await service.update(req.params.id, req.body);
  audit.record(req, 'admin.ad.update', 'ad', ad.id, { status: ad.status });
  res.json({ data: ad });
}));

router.delete('/ads/:id', admin, validate(schema.idParam), asyncHandler(async (req, res) => {
  const id = req.params.id;
  const result = await service.remove(id);
  audit.record(req, 'admin.ad.delete', 'ad', id);
  res.json({ data: result });
}));

router.patch('/users/:id/status', admin, validate(schema.userStatus), asyncHandler(async (req, res) => {
  res.json({ data: await users.setStatus(req.params.id, req.user.id, req.body.accountStatus, req) });
}));

const reg = (method, path, summary, request) =>
  openapi.register({ method, path, tag: 'admin', summary, auth: true, request });
reg('get', '/admin/ads', 'List ads (?status=)', schema.adList);
reg('post', '/admin/ads', 'Create an ad', schema.adCreate);
reg('put', '/admin/ads/:id', 'Update an ad', schema.adUpdate);
reg('delete', '/admin/ads/:id', 'Delete an ad', schema.idParam);
reg('patch', '/admin/users/:id/status', 'Set user account status', schema.userStatus);

module.exports = router;
