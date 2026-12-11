const { z } = require('zod');

const create = z.object({
  body: z.object({
    title: z.string().min(1).max(255),
    description: z.string().optional(),
    mediaUrl: z.string().min(1).max(2048),
    tags: z.string().max(500).optional(),
    visibility: z.enum(['public', 'followers', 'subscribers', 'private']).optional(),
    frameSize: z.string().optional(),
    frameWidth: z.number().optional(),
    frameHeight: z.number().optional(),
    frameAspectRatio: z.number().optional(),
    dateTaken: z.string().optional(),
  }),
});

const update = z.object({
  body: z.object({
    title: z.string().min(1).max(255).optional(),
    description: z.string().optional(),
    mediaUrl: z.string().min(1).max(2048).optional(),
    tags: z.string().max(500).optional(),
    visibility: z.enum(['public', 'followers', 'subscribers', 'private']).optional(),
    frameSize: z.string().optional(),
    frameWidth: z.number().optional(),
    frameHeight: z.number().optional(),
    frameAspectRatio: z.number().optional(),
    dateTaken: z.string().optional(),
  }),
});

const query = z.object({
  query: z.object({
    q: z.string().optional(), // Search query
    tags: z.string().optional(), // Filter by tags
    creator: z.string().trim().min(1).max(51).optional(),
    creatorId: z.string().trim().min(1).max(51).optional(),
  }),
});

module.exports = { create, update, query };
