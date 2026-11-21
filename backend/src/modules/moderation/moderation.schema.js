const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/).transform(Number).refine((n) => n > 0) }),
});

const reportCreate = z.object({
  body: z.object({
    targetType: z.enum(['content', 'artwork', 'feed_post', 'forum_thread', 'user']),
    targetId: z.number().int().positive(),
    category: z.enum(['inappropriate', 'cyberbullying', 'copyright', 'other']),
    reason: z.string().trim().min(5).max(2000),
  }),
});

const reportList = z.object({
  query: z.object({ status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']).optional() }).partial(),
});

const reportResolve = z.object({
  params: idParam.shape.params,
  body: z.object({
    status: z.enum(['reviewing', 'resolved', 'dismissed']),
    resolutionNote: z.string().max(2000).nullable().optional(),
  }),
});

const postModerate = z.object({
  params: idParam.shape.params,
  body: z.object({
    moderationStatus: z.enum(['visible', 'hidden', 'removed']).optional(),
    isPinned: z.boolean().optional(),
    isLocked: z.boolean().optional(),
    moderationReason: z.string().max(500).nullable().optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const moderatorList = z.object({}).partial();

module.exports = { idParam, reportCreate, reportList, reportResolve, postModerate, moderatorList };
