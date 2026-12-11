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
    creator: z.string().trim().min(1).max(51).optional(),
    creatorId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    authorId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    q: z.string().max(200).optional(),
    sort: z.enum(['new', 'hot', 'top']).optional(),
  }).partial(),
});

const categoryList = z.object({
  query: z.object({
    mine: z.enum(['1', 'true']).optional(),
  }).partial(),
});

const categoryUpdate = z.object({
  params: idParam.shape.params,
  body: z.object({
    categoryName: z.string().trim().min(1).max(100).optional(),
    description: z.string().max(2000).nullable().optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const moderatorGrant = z.object({
  params: idParam.shape.params,
  body: z.object({
    userId: z.union([z.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    userTag: z.string().trim().min(1).max(51).optional(),
  }).refine((b) => b.userId !== undefined || b.userTag !== undefined, 'userId or userTag is required'),
});

const moderatorRevoke = z.object({
  params: z.object({
    id: z.coerce.number().int().positive(),
    userId: z.string().trim().min(1).max(51),
  }),
});

const leaveCategory = z.object({
  params: idParam.shape.params,
  body: z.object({ confirm: z.boolean().optional() }),
});

const threadModerate = z.object({
  params: idParam.shape.params,
  body: z.object({
    moderationStatus: z.enum(['visible', 'hidden', 'removed']).optional(),
    isPinned: z.boolean().optional(),
    isLocked: z.boolean().optional(),
    moderationReason: z.string().max(500).nullable().optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

module.exports = {
  idParam, categoryCreate, categoryList, categoryUpdate, moderatorGrant, moderatorRevoke,
  leaveCategory, threadCreate, threadUpdate, threadList, threadModerate,
};
