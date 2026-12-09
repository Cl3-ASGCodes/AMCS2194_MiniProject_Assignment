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

// Inbox: conversations involving the current user, newest activity first.
router.get(
  '/',
  validate(schema.listConversations),
  pagination({ defaultLimit: 50, sortable: ['sentAt'] }),
  asyncHandler(c.listConversations),
);
openapi.register({
  method: 'get',
  path: '/messages',
  tag: 'messages',
  summary: 'List conversations involving the current user',
  auth: true,
  request: schema.listConversations,
});

// Persisted relationship state for a conversation (block, request, reported).
router.get(
  '/:userId/state',
  validate(schema.state),
  asyncHandler(c.state),
);
openapi.register({
  method: 'get',
  path: '/messages/{userId}/state',
  tag: 'messages',
  summary: 'Get persisted message request and block state',
  auth: true,
  request: schema.state,
});

// Block / unblock the other participant. State is persisted in user_blocks.
router.post(
  '/:userId/block',
  validate(schema.block),
  asyncHandler(c.block),
);
openapi.register({
  method: 'post',
  path: '/messages/{userId}/block',
  tag: 'messages',
  summary: 'Block a user from messaging',
  auth: true,
  request: schema.block,
});

router.delete(
  '/:userId/block',
  validate(schema.unblock),
  asyncHandler(c.unblock),
);
openapi.register({
  method: 'delete',
  path: '/messages/{userId}/block',
  tag: 'messages',
  summary: 'Unblock a user',
  auth: true,
  request: schema.unblock,
});

// Accept or reject an incoming message request.
router.post(
  '/:userId/request',
  validate(schema.request),
  asyncHandler(c.respond),
);
openapi.register({
  method: 'post',
  path: '/messages/{userId}/request',
  tag: 'messages',
  summary: 'Accept or reject an incoming message request',
  auth: true,
  request: schema.request,
});

// Get conversation history with a specific user
router.get(
  '/:userId',
  validate(schema.listConversation),
  pagination({ defaultLimit: 50, sortable: ['sentAt'] }),
  asyncHandler(c.list),
);
openapi.register({
  method: 'get',
  path: '/messages/{userId}',
  tag: 'messages',
  summary: 'Get conversation history with a user',
  auth: true,
  request: schema.listConversation,
});

// Send a message to a specific user
router.post(
  '/:receiverId',
  validate(schema.send),
  asyncHandler(c.send),
);
openapi.register({
  method: 'post',
  path: '/messages/{receiverId}',
  tag: 'messages',
  summary: 'Send a personal message',
  auth: true,
  request: schema.send,
});

module.exports = router;
