const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const pagination = require('../../middleware/pagination');
const { requireAuth } = require('../../middleware/auth');
const openapi = require('../../utils/openapi');
const schema = require('./notifications.schema');
const service = require('./notifications.service');

router.use(requireAuth);

router.get('/', pagination(), asyncHandler(async (req, res) => {
  const { rows, meta } = await service.list(req.user.id, req.page, { unreadOnly: req.query.unread === '1' });
  res.json({ data: rows, meta });
}));
router.get('/unread-count', asyncHandler(async (req, res) => {
  res.json({ data: { count: await service.unreadCount(req.user.id) } });
}));
router.post('/read', validate(schema.markRead), asyncHandler(async (req, res) => {
  res.json({ data: { updated: await service.markRead(req.user.id, req.body.ids) } });
}));

openapi.register({ method: 'get', path: '/notifications', tag: 'notifications', summary: 'List my notifications (?unread=1, ?page, ?limit)', auth: true });
openapi.register({ method: 'get', path: '/notifications/unread-count', tag: 'notifications', summary: 'Unread notification count', auth: true });
openapi.register({ method: 'post', path: '/notifications/read', tag: 'notifications', summary: 'Mark notifications read (no ids = all)', auth: true, request: schema.markRead });

module.exports = router;
