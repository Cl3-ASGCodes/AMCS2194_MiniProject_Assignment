const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const cacheResponse = require('../../middleware/cache');
const openapi = require('../../utils/openapi');
const schema = require('./feed.schema');
const service = require('./feed.service');

router.get('/', validate(schema.list), pagination({ sortable: ['createdAt'] }), cacheResponse(30), asyncHandler(async (req, res) => {
  const result = await service.build(req.user?.id, req.page, req.validated.query.sort, req.actor, req.validated.query.following);
  res.json({ data: result.items, meta: result.meta });
}));

openapi.register({ method: 'get', path: '/feed', tag: 'feed', summary: 'Social feed (?sort=relevance, ?following=1 for signed-in users)', request: schema.list });

module.exports = router;
