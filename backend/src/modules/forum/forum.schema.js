const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
});

const categoryCreate = z.object({
  body: z.object({
    categoryName: z.string().trim().min(1).max(100),
    description: z.string().max(2000).optional(),
  }),
});

const threadCreate = z.object({
  body: z.object({
    categoryId: z.number().int().positive(),
    title: z.string().trim().min(1).max(255),
    threadBody: z.string().min(1).max(20000),
  }),
});

const threadUpdate = z.object({
  params: idParam.shape.params,
  body: z.object({
    categoryId: z.number().int().positive().optional(),
    title: z.string().trim().min(1).max(255).optional(),
    threadBody: z.string().min(1).max(20000).optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const threadList = z.object({
  query: z.object({
    category_id: z.coerce.number().int().positive().optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    q: z.string().max(200).optional(),
  }).partial(),
});

const categoryList = z.object({ query: z.object({}).partial() });

module.exports = { idParam, categoryCreate, categoryList, threadCreate, threadUpdate, threadList };
