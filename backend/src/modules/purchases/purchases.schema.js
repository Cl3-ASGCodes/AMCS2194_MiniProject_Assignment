const { z } = require('zod');

const purchase = z.object({
  body: z.object({
    itemId: z.number().int().positive(),
    currency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']).default('MYR'),
    country: z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase()).optional(),
  }),
});

const tip = z.object({
  body: z.object({
    creatorId: z.number().int().positive(),
    amount: z.number().positive(),
    currency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']),
    country: z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase()).optional(),
    message: z.string().max(255).optional(),
  }),
});

const quote = z.object({
  query: z.object({
    amount: z.coerce.number().positive(),
    sourceCurrency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']).default('MYR'),
    currency: z.enum(['MYR', 'USD', 'SGD', 'JPY', 'EUR']).default('MYR'),
    country: z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase()).optional(),
  }),
});

module.exports = { purchase, tip, quote };
