const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./uploads.schema');
const c = require('./uploads.controller');

router.post('/presign', requireAuth, rate.strict, validate(schema.presign), asyncHandler(c.presign));
openapi.register({ method: 'post', path: '/uploads/presign', tag: 'uploads', summary: 'Get a presigned URL to upload an image directly to storage', auth: true, request: schema.presign, responses: { 201: { description: 'Created' } } });

module.exports = router;
