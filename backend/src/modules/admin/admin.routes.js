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
const dashboardSchema = require('./dashboard.schema');
const dashboard = require('./dashboard.service');
const users = require('./users.service');
const roleAdmin = require('./roles.service');

const admin = [requireAuth, requireRole('admin')];

router.get('/dashboard/overview', admin, validate(dashboardSchema.overview), asyncHandler(async (req, res) => {
  res.json({ data: await dashboard.overview(req.validated.query) });
}));

router.get('/dashboard/ads/performance', admin, validate(dashboardSchema.performance), pagination({ sortable: ['clicks', 'impressions'] }), asyncHandler(async (req, res) => {
  res.json(await dashboard.adPerformance(req.validated.query, req.page));
}));

router.get('/dashboard/reports', admin, validate(dashboardSchema.reports), asyncHandler(async (req, res) => {
  res.json(await dashboard.reports(req.validated.query));
}));

router.get('/dashboard/errors', admin, validate(dashboardSchema.errors), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  res.json(await dashboard.errors(req.validated.query, req.page));
}));

router.get('/ads', admin, validate(schema.adList), pagination({ sortable: ['startDate', 'endDate', 'adTitle', 'status'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.validated.query, req.page);
  res.json({ data: rows, meta });
}));

router.get('/ads/:id', admin, validate(schema.idParam), asyncHandler(async (req, res) => {
  const ad = await service.get(req.params.id);
  res.json({ data: ad });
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

router.get('/users', admin, validate(schema.userList), pagination({ sortable: ['createdAt', 'username', 'accountStatus', 'role'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await users.listUsers(req.validated.query, req.page);
  res.json({ data: rows, meta });
}));

router.patch('/users/:id/status', admin, validate(schema.userStatus), asyncHandler(async (req, res) => {
  res.json({ data: await users.setStatus(req.params.id, req.user.id, req.body.accountStatus, req) });
}));

router.get('/users/:id/roles', admin, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await roleAdmin.list(req.params.id) });
}));

router.post('/users/:id/roles', admin, validate(schema.roleGrant), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await roleAdmin.grant(req.params.id, req.user.id, req.body, req) });
}));

router.delete('/users/:id/roles', admin, validate(schema.roleRevoke), asyncHandler(async (req, res) => {
  res.json({ data: await roleAdmin.revoke(req.params.id, req.user.id, req.body, req) });
}));

const reg = (method, path, summary, request) =>
  openapi.register({ method, path, tag: 'admin', summary, auth: true, request });
reg('get', '/admin/dashboard/overview', 'Admin dashboard overview', dashboardSchema.overview);
reg('get', '/admin/dashboard/ads/performance', 'Admin dashboard ad performance', dashboardSchema.performance);
reg('get', '/admin/dashboard/reports', 'Admin dashboard report groups', dashboardSchema.reports);
reg('get', '/admin/dashboard/errors', 'Admin dashboard error log', dashboardSchema.errors);
reg('get', '/admin/ads', 'List ads with filters', schema.adList);
reg('get', '/admin/ads/:id', 'Get one ad', schema.idParam);
reg('post', '/admin/ads', 'Create an ad', schema.adCreate);
reg('put', '/admin/ads/:id', 'Update an ad', schema.adUpdate);
reg('delete', '/admin/ads/:id', 'Delete an ad', schema.idParam);
reg('get', '/admin/users', 'List users with status filters', schema.userList);
reg('patch', '/admin/users/:id/status', 'Set user account status', schema.userStatus);
reg('get', '/admin/users/:id/roles', 'List user role grants', schema.idParam);
reg('post', '/admin/users/:id/roles', 'Grant a role', schema.roleGrant);
reg('delete', '/admin/users/:id/roles', 'Revoke a role', schema.roleRevoke);

module.exports = router;
