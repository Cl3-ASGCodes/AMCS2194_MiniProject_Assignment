const { z } = require('zod');

const send = z.object({
  body: z.object({
    creatorId: z.number().int().positive(),
    amount: z.number().positive(),
    currency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']),
    country: z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase()).optional(),
    message: z.string().max(255).optional(),
  }),
});

module.exports = { send };
