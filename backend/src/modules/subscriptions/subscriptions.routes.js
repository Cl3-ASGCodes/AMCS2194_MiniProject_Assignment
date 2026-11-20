const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./subscriptions.schema');
const service = require('./subscriptions.service');

const write = [requireAuth, requireVerifiedEmail, rate.strict];

router.post('/', write, validate(schema.subscribe), asyncHandler(async (req, res) => {
  const result = await service.subscribe(req.user.id, req.body, {
    fail: req.get('x-mock-payment') === 'fail',
  });
  res.status(201).json({ data: result });
}));

router.get('/me', requireAuth, validate(schema.list), pagination({ sortable: ['startDate'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.user.id, req.page, req.validated.query);
  res.json({ data: rows, meta });
}));

router.patch('/:id/cancel', write, validate(schema.idParam), asyncHandler(async (req, res) => {
  res.json({ data: await service.cancel(req.params.id, req.user) });
}));

const reg = (method, path, summary, request, auth = false) =>
  openapi.register({ method, path, tag: 'subscriptions', summary, auth, request });
reg('post', '/subscriptions', 'Subscribe to a tier', schema.subscribe, true);
reg('get', '/subscriptions/me', 'My subscriptions', schema.list, true);
reg('patch', '/subscriptions/:id/cancel', 'Cancel a subscription (access until end_date)', schema.idParam, true);

module.exports = router;
