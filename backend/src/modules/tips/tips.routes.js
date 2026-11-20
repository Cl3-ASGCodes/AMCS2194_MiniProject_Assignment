const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./tips.schema');
const service = require('./tips.service');

router.post('/', requireAuth, requireVerifiedEmail, rate.strict, validate(schema.send), asyncHandler(async (req, res) => {
  const result = await service.send(req.user.id, req.body, {
    fail: req.get('x-mock-payment') === 'fail',
  });
  res.status(201).json({ data: result });
}));

openapi.register({
  method: 'post', path: '/tips', tag: 'tips', summary: 'Tip a creator', auth: true, request: schema.send,
});

module.exports = router;
