const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireNotBanned, requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./reports.schema');
const service = require('./reports.service');
const ser = require('./reports.serializer');

const signedIn = [requireAuth, requireNotBanned];
const moderators = [...signedIn, requireVerifiedEmail];
const page = pagination({ sortable: ['createdAt', 'updatedAt', 'status'] });

router.post('/', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.create), asyncHandler(async (req, res) => {
  const report = await service.create(req, req.user.id, req.body);
  res.status(201).json({ data: ser.one(report) });
}));

// A reporter can view their own submissions; the moderation queue is restricted to staff.
router.get('/mine', signedIn, validate(schema.list), page, asyncHandler(async (req, res) => {
  const result = await service.listMine(req.user.id, req.page, req.validated.query);
  res.json({ data: ser.list(result.rows), meta: result.meta });
}));

router.get('/', moderators, validate(schema.list), page, asyncHandler(async (req, res) => {
  const result = await service.listQueue(req.page, req.validated.query, req.actor);
  res.json({ data: ser.list(result.rows), meta: result.meta });
}));

router.get('/:id', moderators, validate(schema.id), asyncHandler(async (req, res) => {
  res.json({ data: ser.one(await service.getById(req.validated.params.id, req.actor)) });
}));

router.patch('/:id', moderators, rate.strict, validate(schema.update), asyncHandler(async (req, res) => {
  const report = await service.updateStatus(req, req.validated.params.id, req.body);
  res.json({ data: ser.one(report) });
}));

router.post('/:id/action', moderators, rate.strict, validate(schema.action), asyncHandler(async (req, res) => {
  const result = await service.runAction(req, req.validated.params.id, req.body);
  res.json({ data: result?.report ? { ...result, report: ser.one(result.report) } : ser.one(result) });
}));

router.delete('/:id', signedIn, rate.auth, validate(schema.id), asyncHandler(async (req, res) => {
  res.json({ data: await service.delete(req, req.validated.params.id) });
}));

const reg = (method, path, summary, request, auth = true) =>
  openapi.register({ method, path: `/reports${path}`, tag: 'reports', summary, auth, request });
reg('post', '', 'Submit a report', schema.create);
reg('get', '/mine', 'List my submitted reports', schema.list);
reg('get', '', 'List moderation queue (moderator/admin only)', schema.list);
reg('get', '/:id', 'Get report detail (moderator/admin only)', schema.id);
reg('patch', '/:id', 'Update report moderation status (moderator/admin only)', schema.update);
reg('post', '/:id/action', 'Apply a moderation action (moderator/admin only)', schema.action);
reg('delete', '/:id', 'Delete an open report that I submitted, or a report as moderator/admin', schema.id);

module.exports = router;
