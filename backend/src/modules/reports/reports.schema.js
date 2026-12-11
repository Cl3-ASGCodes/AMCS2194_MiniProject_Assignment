const { z } = require('zod');

const targetTypes = ['content', 'artwork', 'feed_post', 'forum_thread', 'user'];
const categories = ['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other'];
const statuses = ['open', 'reviewing', 'resolved', 'dismissed'];

const id = z.object({ params: z.object({ id: z.coerce.number().int().positive() }) });

const create = z.object({
  body: z.object({
    targetType: z.enum(targetTypes),
    targetId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]),
    category: z.enum(categories).default('inappropriate'),
    reason: z.string().trim().min(5).max(2000),
    reportedUserId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    reportedUser: z.string().trim().min(1).max(51).optional(),
  }),
});

const list = z.object({
  query: z.object({
    status: z.enum(statuses).optional(),
    category: z.enum(categories).optional(),
    targetType: z.enum(targetTypes).optional(),
  }),
});

const update = z.object({
  params: z.object({ id: z.coerce.number().int().positive() }),
  body: z.object({
    status: z.enum(['reviewing', 'resolved', 'dismissed']),
    resolutionNote: z.string().trim().max(2000).nullable().optional(),
  }).refine((body) => Object.keys(body).length > 0, 'Nothing to update'),
});

const action = z.object({
  params: z.object({ id: z.coerce.number().int().positive() }),
  body: z.union([
    z.object({
      decision: z.enum(['confirm_violation', 'dismiss']),
      action: z.enum(['none', 'warning', 'remove_content', 'suspend', 'ban']).default('none'),
      violationType: z.enum(categories).optional(),
      severity: z.enum(['low', 'medium', 'high']).optional(),
      resolutionNote: z.string().trim().max(2000).nullable().optional(),
    }),
    z.object({
      action: z.enum(['takedown', 'warning', 'suspend']),
      resolutionNote: z.string().trim().max(2000).nullable().optional(),
    }),
  ]),
});

module.exports = { targetTypes, categories, statuses, id, create, list, update, action };
