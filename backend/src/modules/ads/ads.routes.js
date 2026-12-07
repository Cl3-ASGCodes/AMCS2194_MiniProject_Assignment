const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const cacheResponse = require('../../middleware/cache');
const pagination = require('../../middleware/pagination');
const openapi = require('../../utils/openapi');
const service = require('../admin/admin.service');
const events = require('./ads.service');
const schema = require('./ads.schema');

router.get('/active', validate(schema.list), pagination({ sortable: ['startDate'] }), cacheResponse(30), asyncHandler(async (req, res) => {
  const ads = await service.active();
  const start = req.page.offset;
  res.json({ data: ads.slice(start, start + req.page.limit), meta: {
    page: req.page.page, limit: req.page.limit, total: ads.length,
    hasMore: start + req.page.limit < ads.length,
  } });
}));

router.post('/:id/events', validate(schema.event), asyncHandler(async (req, res) => {
  const result = await events.recordEvent(req.params.id, req.body.eventType, req, res);
  res.status(result.recorded ? 201 : 200).json({ data: result });
}));

openapi.register({ method: 'get', path: '/ads/active', tag: 'ads', summary: 'Active ads inside their date window', request: schema.list });
openapi.register({ method: 'post', path: '/ads/:id/events', tag: 'ads', summary: 'Record an ad impression or click', request: schema.event });

module.exports = router;
