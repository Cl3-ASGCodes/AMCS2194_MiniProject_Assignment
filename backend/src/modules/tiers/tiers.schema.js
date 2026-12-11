const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0, 'id must be a positive integer') }),
});

const currency = z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']);

const create = z.object({
  body: z.object({
    tierName: z.string().trim().min(1).max(100),
    price: z.number().nonnegative(),
    benefits: z.string().max(5000).optional(),
    billingCycle: z.enum(['monthly', 'yearly']).default('monthly'),
    currency: currency.default('MYR'),
  }),
});

const list = z.object({
  query: z.object({
    creator: z.string().trim().min(1).max(51).optional(),
    creator_id: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    creatorId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    q: z.string().trim().min(1).max(200).optional(),
  }).partial(),
});

const update = z.object({
  params: idParam.shape.params,
  body: z.object({
    tierName: z.string().trim().min(1).max(100).optional(),
    price: z.number().nonnegative().optional(),
    benefits: z.string().max(5000).nullable().optional(),
    billingCycle: z.enum(['monthly', 'yearly']).optional(),
    currency: currency.optional(),
  }).refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

module.exports = { create, list, update, idParam };
