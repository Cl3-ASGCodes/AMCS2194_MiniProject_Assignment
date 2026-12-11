const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
});

const itemType = z.enum(['commission', 'skin', 'tip', 'other']);

const create = z.object({
  body: z.object({
    itemName: z.string().trim().min(1).max(255),
    description: z.string().max(5000).optional(),
    price: z.number().nonnegative(),
    itemType,
    mediaUrl: z.string().max(2048).optional(),
  }),
});

const list = z.object({
  query: z.object({
    creator: z.string().trim().min(1).max(51).optional(),
    creatorId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    creator_id: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    item_type: itemType.optional(),
    q: z.string().trim().min(1).max(200).optional(),
  }).partial(),
});

const update = z.object({
  params: idParam.shape.params,
  body: z.object({
    itemName: z.string().trim().min(1).max(255).optional(),
    description: z.string().max(5000).nullable().optional(),
    price: z.number().nonnegative().optional(),
    itemType: itemType.optional(),
    mediaUrl: z.string().max(2048).nullable().optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

module.exports = { create, list, update, idParam };
