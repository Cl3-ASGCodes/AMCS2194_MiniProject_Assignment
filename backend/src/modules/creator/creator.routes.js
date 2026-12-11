const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const openapi = require('../../utils/openapi');
const schema = require('./creator.schema');
const service = require('./creator.service');

// Creator Hub is self-service: any verified signed-in user may use it
// (publishing already only needs auth). Passing the old 'creator' role
// requirement would lock normal users out of their own empty dashboard.
const creator = [requireAuth, requireVerifiedEmail];

router.get('/overview', creator, validate(schema.overview), asyncHandler(async (req, res) => {
  res.json({ data: await service.overview(req.user.id, req.validated.query) });
}));

router.get('/supporters', creator, validate(schema.supporters), pagination({ sortable: ['startDate'] }), asyncHandler(async (req, res) => {
  res.json(await service.supporters(req.user.id, req.validated.query, req.page));
}));

router.get('/income', creator, validate(schema.income), asyncHandler(async (req, res) => {
  res.json({ data: await service.income(req.user.id, req.validated.query) });
}));

router.get('/activity', creator, validate(schema.activity), pagination({ sortable: ['createdAt'] }), asyncHandler(async (req, res) => {
  res.json(await service.activity(req.user.id, req.validated.query, req.page));
}));

const reg = (method, path, summary, request) =>
  openapi.register({ method, path, tag: 'creator', summary, auth: true, request });
reg('get', '/creator/dashboard/overview', 'Creator dashboard overview', schema.overview);
reg('get', '/creator/dashboard/supporters', 'Creator supporters', schema.supporters);
reg('get', '/creator/dashboard/income', 'Creator income', schema.income);
reg('get', '/creator/dashboard/activity', 'Creator recent activity', schema.activity);

module.exports = router;
