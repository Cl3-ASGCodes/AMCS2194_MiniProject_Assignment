const { z } = require('zod');
const { rangeShape, pageShape, validRange } = require('../admin/dashboard.schema');

const overview = z.object({ query: z.object(rangeShape).refine(validRange, 'Invalid range') });

const supporters = z.object({
  query: z.object({
    ...rangeShape,
    ...pageShape,
    tierId: z.coerce.number().int().positive().optional(),
    status: z.enum(['active', 'cancelled', 'expired', 'past_due']).optional(),
  }).refine(validRange, 'Invalid range'),
});

const income = z.object({ query: z.object(rangeShape).refine(validRange, 'Invalid range') });

const activity = z.object({
  query: z.object({
    ...rangeShape,
    ...pageShape,
  }).refine(validRange, 'Invalid range'),
});

module.exports = { overview, supporters, income, activity };
