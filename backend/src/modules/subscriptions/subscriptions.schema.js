const { z } = require('zod');

const idParam = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
});

const subscribe = z.object({
  body: z.object({
    tierId: z.number().int().positive(),
    currency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']).optional(),
  }),
});

const list = z.object({
  query: z.object({
    status: z.enum(['active', 'cancelled', 'expired', 'past_due']).optional(),
  }).partial(),
});

module.exports = { subscribe, list, idParam };
