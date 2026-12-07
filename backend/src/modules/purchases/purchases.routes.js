const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./purchases.schema');
const service = require('./purchases.service');

const write = [requireAuth, requireVerifiedEmail, rate.strict];

router.post('/', write, validate(schema.purchase), asyncHandler(async (req, res) => {
  const result = await service.buy(req.user.id, req.body, {
    fail: req.get('x-mock-payment') === 'fail',
  });
  res.status(201).json({ data: result });
}));

router.get('/quote', rate.quote, validate(schema.quote), asyncHandler(async (req, res) => {
  res.json({ data: await service.quote(req.validated.query) });
}));

router.get('/me', requireAuth, pagination({ sortable: ['purchasedAt'] }), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.user.id, req.page);
  res.json({ data: rows, meta });
}));

const reg = (method, path, summary, request) =>
  openapi.register({ method, path, tag: 'purchases', summary, auth: true, request });
reg('post', '/purchases', 'Buy a marketplace item', schema.purchase);
openapi.register({ method: 'get', path: '/purchases/quote', tag: 'purchases', summary: 'Preview purchase conversion and fees', auth: false, request: schema.quote });
reg('get', '/purchases/me', 'My purchases');

module.exports = router;
