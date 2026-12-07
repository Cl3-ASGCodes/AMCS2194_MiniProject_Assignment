const { z } = require('zod');

const datetime = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid datetime');
const DAY = 86_400_000;

const rangeShape = {
  from: datetime.optional(),
  to: datetime.optional(),
};

const validRange = (value) => {
  const from = value.from ? Date.parse(value.from) : null;
  const to = value.to ? Date.parse(value.to) : null;
  if (from !== null && to !== null && from > to) return false;
  const start = from ?? (to ?? Date.now()) - 6 * DAY;
  const end = to ?? Date.now();
  return end - start <= 366 * DAY;
};

const pageShape = {
  page: z.string().regex(/^\d+$/).optional(),
  limit: z.string().regex(/^\d+$/).optional(),
};

const overview = z.object({ query: z.object(rangeShape).refine(validRange, 'Invalid range') });

const performance = z.object({
  query: z.object({
    ...rangeShape,
    ...pageShape,
    adId: z.string().regex(/^\d+$/, 'adId must be a positive integer').optional(),
  }).refine(validRange, 'Invalid range'),
});

const reports = z.object({
  query: z.object({
    ...rangeShape,
    status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']).optional(),
    category: z.enum(['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other']).optional(),
    targetType: z.enum(['content', 'artwork', 'feed_post', 'forum_thread', 'user']).optional(),
    groupBy: z.enum(['day', 'category', 'status', 'targetType']).default('day'),
  }).refine(validRange, 'Invalid range'),
});

const errors = z.object({
  query: z.object({
    ...rangeShape,
    ...pageShape,
    statusMin: z.string().regex(/^\d+$/).transform(Number).refine((n) => n >= 400 && n <= 599).default('400'),
  }).refine(validRange, 'Invalid range'),
});

module.exports = { overview, performance, reports, errors, rangeShape, pageShape, validRange };
