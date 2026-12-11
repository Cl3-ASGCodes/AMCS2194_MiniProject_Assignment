const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/).transform(Number).refine((n) => n > 0) }),
});

const positiveId = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/).transform(Number).refine((n) => n > 0),
]);

const reportCreate = z.object({
  body: z.object({
    targetType: z.enum(['content', 'artwork', 'feed_post', 'forum_thread', 'user']),
    targetId: z.union([z.number().int().positive(), z.string().trim().min(1).max(51)]),
    category: z.enum(['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other']),
    reason: z.string().trim().min(5).max(2000),
    reportedUserId: z.union([positiveId, z.string().trim().min(1).max(51)]).optional(),
    reportedUser: z.string().trim().min(1).max(51).optional(),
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

const reportAction = z.object({
  params: idParam.shape.params,
  body: z.object({
    decision: z.enum(['confirm_violation', 'dismiss']),
    action: z.enum(['none', 'warning', 'remove_content', 'suspend', 'ban']).default('none'),
    violationType: z.enum(['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other']).optional(),
    severity: z.enum(['low', 'medium', 'high']).optional(),
    resolutionNote: z.string().max(2000).nullable().optional(),
  }),
});

const evidenceCreate = z.object({
  params: idParam.shape.params,
  body: z.object({
    kind: z.enum(['text_snapshot', 'media_reference', 'url', 'document_reference']).optional(),
    title: z.string().trim().max(255).optional(),
    storageKey: z.string().trim().max(2048).optional(),
    note: z.string().trim().max(2000).optional(),
  }).partial(),
});

const violationList = z.object({
  query: z.object({
    userId: positiveId.optional(),
    category: z.enum(['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other']).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
  }).partial(),
});

const legalCaseCreate = z.object({
  body: z.object({
    reportIds: z.array(positiveId).min(1).max(100).refine((ids) => new Set(ids).size === ids.length, 'Duplicate report IDs'),
    title: z.string().trim().max(255).optional(),
  }),
});

const legalCaseList = z.object({
  query: z.object({ status: z.enum(['draft', 'prepared', 'closed']).optional() }).partial(),
});

const legalCaseExport = z.object({
  params: idParam.shape.params,
  query: z.object({ format: z.enum(['json', 'csv']).default('json') }),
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

module.exports = {
  idParam,
  reportCreate,
  reportList,
  reportResolve,
  reportAction,
  evidenceCreate,
  violationList,
  legalCaseCreate,
  legalCaseList,
  legalCaseExport,
  postModerate,
  moderatorList,
};
