const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
});

const mediaKey = z.string().max(300).optional();

const create = z.object({
  body: z.object({
    postContent: z.string().trim().min(1).max(500),
    mediaUrl: z.string().max(2048).optional(),
    mediaKey,
    contentId: z.number().int().positive().optional(),
    artworkId: z.number().int().positive().optional(),
    requiredTierId: z.number().int().positive().optional(),
    content_id: z.number().int().positive().optional(),
    artwork_id: z.number().int().positive().optional(),
  }),
});

const update = z.object({
  params: idParam.shape.params,
  body: z.object({
    postContent: z.string().trim().min(1).max(500).optional(),
    mediaUrl: z.string().max(2048).nullable().optional(),
    mediaKey,
    requiredTierId: z.number().int().positive().nullable().optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const list = z.object({
  query: z.object({
    author: z.string().trim().min(1).max(51).optional(),
    authorId: z.union([z.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    sort: z.enum(['relevance']).optional(),
    q: z.string().trim().min(1).max(100).optional(),
  }).partial(),
});

const translate = z.object({
  params: idParam.shape.params,
  body: z.object({ target: z.enum(['en', 'zh', 'ja', 'id']) }),
});

module.exports = { create, update, list, translate, idParam };
