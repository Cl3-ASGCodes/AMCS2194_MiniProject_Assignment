const { z } = require('zod');

const userParams = {
  params: z.object({
    userId: z.string().regex(/^\d+$/, 'Invalid user ID'),
  }),
};

const send = z.object({
  body: z.object({
    messageBody: z.string().min(1).max(5000), // Prevent empty messages and massive payloads
  }),
  params: z.object({
    receiverId: z.string().regex(/^\d+$/, 'Invalid user ID'),
  }),
});

const listConversation = z.object({
  ...userParams,
  query: z.object({
    limit: z.string().regex(/^\d+$/).optional(),
    page: z.string().regex(/^\d+$/).optional(),
  }),
});

const listConversations = z.object({
  query: z.object({
    limit: z.string().regex(/^\d+$/).optional(),
    page: z.string().regex(/^\d+$/).optional(),
  }),
});

const state = z.object(userParams);

const block = z.object(userParams);

const unblock = z.object(userParams);

const request = z.object({
  ...userParams,
  body: z.object({
    action: z.enum(['accept', 'reject']),
  }),
});

module.exports = { send, listConversation, listConversations, state, block, unblock, request };
