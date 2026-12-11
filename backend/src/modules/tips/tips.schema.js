const { z } = require('zod');

const send = z.object({
  body: z.object({
    creatorId: z.union([z.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    creatorTag: z.string().trim().min(1).max(51).optional(),
    userTag: z.string().trim().min(1).max(51).optional(),
    amount: z.number().positive(),
    currency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']),
    country: z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase()).optional(),
    message: z.string().max(255).optional(),
  }).refine((b) => b.creatorId !== undefined || b.creatorTag !== undefined || b.userTag !== undefined, 'creatorId or creatorTag is required'),
});

module.exports = { send };
