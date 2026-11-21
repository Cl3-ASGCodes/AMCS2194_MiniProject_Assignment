const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./moderation.schema');
const service = require('./moderation.service');

router.post('/reports', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.reportCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createReport(req.user.id, req.body, req) });
}));

router.get('/reports', requireAuth, requireVerifiedEmail, validate(schema.reportList), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listReports(req.validated.query, req.page, req.actor);
  res.json({ data: rows, meta });
}));

router.patch('/reports/:id', requireAuth, requireVerifiedEmail, validate(schema.reportResolve), asyncHandler(async (req, res) => {
  res.json({ data: await service.resolveReport(req.params.id, req.actor, req.body, req) });
}));

router.patch('/posts/:id', requireAuth, requireVerifiedEmail, validate(schema.postModerate), asyncHandler(async (req, res) => {
  res.json({ data: await service.moderateFeedPost(req.params.id, req.actor, req.body, req) });
}));

router.get('/moderators', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  res.json({ data: await service.listModerators(req.actor) });
}));

const reg = (method, path, summary, request, auth = true) =>
  openapi.register({ method, path, tag: 'moderation', summary, auth, request });
reg('post', '/moderation/reports', 'Report content', schema.reportCreate);
reg('get', '/moderation/reports', 'List reports (moderator)', schema.reportList);
reg('patch', '/moderation/reports/:id', 'Resolve or dismiss a report', schema.reportResolve);
reg('patch', '/moderation/posts/:id', 'Moderate a feed post', schema.postModerate);
reg('get', '/moderation/moderators', 'List moderators', schema.moderatorList);

module.exports = router;
