const { z } = require('zod');

const connectOnboard = z.object({
  body: z.object({
    country: z.string().length(2).optional(),
    refreshUrl: z.string().url(),
    returnUrl: z.string().url(),
  }),
});

const tipCheckout = z.object({
  body: z.object({
    amountMinor: z.coerce.number().int().positive(),
    currency: z.string().length(3).default('myr'),
    destination: z.string().min(1),
    creatorName: z.string().min(1).max(120),
    successUrl: z.string().url(),
    cancelUrl: z.string().url(),
  }),
});

module.exports = { connectOnboard, tipCheckout };
