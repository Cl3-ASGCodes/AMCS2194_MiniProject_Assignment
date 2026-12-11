const { z } = require('zod');
const { ROLE_NAMES } = require('../roles/roles.service');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
});

const datetime = z.string().refine((d) => !Number.isNaN(Date.parse(d)), 'Invalid datetime');
const status = z.enum(['draft', 'active', 'paused', 'ended']);
const accountStatus = z.enum(['pending', 'active', 'suspended', 'banned', 'deleted']);

const datesValid = (b) => !(b.startDate && b.endDate) || new Date(b.endDate) > new Date(b.startDate);

const adCreate = z.object({
  body: z.object({
    adTitle: z.string().trim().min(1).max(255),
    adContent: z.string().max(5000).optional(),
    mediaUrl: z.string().max(2048).optional(),
    targetAudience: z.string().max(255).optional(),
    frequency: z.number().int().min(1).max(100).default(1),
    status: status.default('draft'),
    startDate: datetime.optional(),
    endDate: datetime.optional(),
  }).refine(datesValid, 'end_date must be after start_date'),
});

const adUpdate = z.object({
  params: idParam.shape.params,
  body: z.object({
    adTitle: z.string().trim().min(1).max(255).optional(),
    adContent: z.string().max(5000).nullable().optional(),
    mediaUrl: z.string().max(2048).nullable().optional(),
    targetAudience: z.string().max(255).nullable().optional(),
    frequency: z.number().int().min(1).max(100).optional(),
    status: status.optional(),
    startDate: datetime.nullable().optional(),
    endDate: datetime.nullable().optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const adList = z.object({
  query: z.object({
    status: status.optional(),
    q: z.string().max(200).optional(),
    targetAudience: z.string().max(255).optional(),
    from: datetime.optional(),
    to: datetime.optional(),
    sort: z.enum(['startDate', 'endDate', 'adTitle', 'status']).optional(),
  }).partial().refine((q) => !(q.from && q.to && new Date(q.to) < new Date(q.from)), 'to must be after from'),
});

const userList = z.object({
  query: z.object({
    q: z.string().max(200).optional(),
    accountStatus: accountStatus.optional(),
    role: z.enum(['user', 'admin']).optional(),
  }).partial(),
});

const userStatus = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
  body: z.object({ accountStatus: z.enum(['active', 'suspended', 'banned']) }),
});

const roleName = z.enum(ROLE_NAMES);
const roleScope = {
  scopeType: z.enum(['forum_category']).nullable().optional(),
  scopeId: z.number().int().positive().nullable().optional(),
};

const roleGrant = z.object({
  params: idParam.shape.params,
  body: z.object({
    roleName: roleName.refine((r) => r !== 'user', 'Use the default user role'),
    ...roleScope,
    eligibility: z.object({
      minAgeDays: z.number().int().min(30).optional(),
      minApprovedPosts: z.number().int().min(50).optional(),
    }).optional(),
  }),
});

const roleRevoke = z.object({
  params: idParam.shape.params,
  body: z.object({
    roleName,
    ...roleScope,
    confirm: z.boolean().optional(),
  }),
});

module.exports = { idParam, adCreate, adUpdate, adList, userList, userStatus, roleGrant, roleRevoke };
