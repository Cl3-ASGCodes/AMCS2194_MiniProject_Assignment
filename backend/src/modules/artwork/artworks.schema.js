const { z } = require('zod');

const create = z.object({
  body: z.object({
    title: z.string().min(1).max(255),
    description: z.string().optional(),
    mediaUrl: z.string().min(1).max(500),
    tags: z.string().max(500).optional(),
    visibility: z.enum(['public', 'followers', 'subscribers', 'private']).optional(),
  }),
});

const update = z.object({
  body: z.object({
    title: z.string().min(1).max(255).optional(),
    description: z.string().optional(),
    mediaUrl: z.string().min(1).max(500).optional(),
    tags: z.string().max(500).optional(),
    visibility: z.enum(['public', 'followers', 'subscribers', 'private']).optional(),
  }),
});

const query = z.object({
  query: z.object({
    q: z.string().optional(), // Search query
    tags: z.string().optional(), // Filter by tags
    creatorId: z.string().regex(/^\d+$/).optional(),
  }),
});

module.exports = { create, update, query };