const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const cacheResponse = require('../../middleware/cache');
const pagination = require('../../middleware/pagination');
const openapi = require('../../utils/openapi');
const service = require('../admin/admin.service');
const schema = require('./ads.schema');

router.get('/active', validate(schema.list), pagination({ sortable: ['startDate'] }), cacheResponse(30), asyncHandler(async (req, res) => {
  const ads = await service.active();
  const start = req.page.offset;
  res.json({ data: ads.slice(start, start + req.page.limit), meta: {
    page: req.page.page, limit: req.page.limit, total: ads.length,
    hasMore: start + req.page.limit < ads.length,
  } });
}));

openapi.register({ method: 'get', path: '/ads/active', tag: 'ads', summary: 'Active ads inside their date window', request: schema.list });

module.exports = router;
