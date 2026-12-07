const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireNotBanned } = require('../../middleware/guards');
const pagination = require('../../middleware/pagination');
const openapi = require('../../utils/openapi');
const schema = require('./messages.schema');
const c = require('./messages.controller');

// All messaging routes require authentication and a non-banned account
router.use(requireAuth, requireNotBanned);

// Get conversation history with a specific user
router.get(
  '/:userId', 
  validate(schema.listConversation), 
  pagination({ defaultLimit: 50, sortable: ['sentAt'] }), 
  asyncHandler(c.list)
);
openapi.register({ 
  method: 'get', 
  path: '/messages/{userId}', 
  tag: 'messages', 
  summary: 'Get conversation history with a user', 
  auth: true, 
  request: schema.listConversation 
});

// Send a message to a specific user
router.post(
  '/:receiverId', 
  validate(schema.send), 
  asyncHandler(c.send)
);
openapi.register({ 
  method: 'post', 
  path: '/messages/{receiverId}', 
  tag: 'messages', 
  summary: 'Send a personal message', 
  auth: true, 
  request: schema.send 
});

module.exports = router;