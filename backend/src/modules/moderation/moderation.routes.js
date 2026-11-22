const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./moderation.schema');
const service = require('./moderation.service');

const admin = [requireAuth, requireVerifiedEmail, requireRole('admin')];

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

router.post('/reports/:id/action', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.reportAction), asyncHandler(async (req, res) => {
  res.json({ data: await service.applyReportAction(req.params.id, req.actor, req.body, req) });
}));

router.post('/reports/:id/evidence', ...admin, rate.strict, validate(schema.evidenceCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.preserveEvidence(req.params.id, req.actor, req.body, req) });
}));

router.get('/violations', requireAuth, requireVerifiedEmail, validate(schema.violationList), pagination({ sortable: ['confirmedAt', 'createdAt'] }), asyncHandler(async (req, res) => {
  const result = await service.listViolations(req.validated.query, req.page, req.actor);
  res.json({ data: result.rows, meta: result.meta, summary: result.summary });
}));

router.get('/violations/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ data: await service.myViolations(req.user.id) });
}));

router.patch('/posts/:id', requireAuth, requireVerifiedEmail, validate(schema.postModerate), asyncHandler(async (req, res) => {
  res.json({ data: await service.moderateFeedPost(req.params.id, req.actor, req.body, req) });
}));

router.get('/moderators', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  res.json({ data: await service.listModerators(req.actor) });
}));

router.get('/legal-cases', ...admin, validate(schema.legalCaseList), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.listLegalCases(req.validated.query, req.page, req.actor);
  res.json({ data: rows, meta });
}));

router.post('/legal-cases', ...admin, rate.strict, validate(schema.legalCaseCreate), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createLegalCase(req.actor, req.body, req) });
}));

router.get('/legal-cases/:id/export', ...admin, validate(schema.legalCaseExport), asyncHandler(async (req, res) => {
  const result = await service.exportLegalCase(req.params.id, req.actor, req.validated.query.format, req);
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.send(result.body);
}));

const reg = (method, path, summary, request, auth = true) =>
  openapi.register({ method, path, tag: 'moderation', summary, auth, request });
reg('post', '/moderation/reports', 'Report content', schema.reportCreate);
reg('get', '/moderation/reports', 'List reports (moderator)', schema.reportList);
reg('patch', '/moderation/reports/:id', 'Resolve or dismiss a report', schema.reportResolve);
reg('post', '/moderation/reports/:id/action', 'Apply a moderation decision', schema.reportAction);
reg('post', '/moderation/reports/:id/evidence', 'Preserve report evidence (admin)', schema.evidenceCreate);
reg('get', '/moderation/violations', 'List confirmed violations', schema.violationList);
reg('get', '/moderation/violations/me', 'Current user violation summary', schema.moderatorList);
reg('patch', '/moderation/posts/:id', 'Moderate a feed post', schema.postModerate);
reg('get', '/moderation/moderators', 'List moderators', schema.moderatorList);
reg('get', '/moderation/legal-cases', 'List legal case packets', schema.legalCaseList);
reg('post', '/moderation/legal-cases', 'Prepare a legal case packet', schema.legalCaseCreate);
reg('get', '/moderation/legal-cases/:id/export', 'Export a legal case packet', schema.legalCaseExport);

module.exports = router;
