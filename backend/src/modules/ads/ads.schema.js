const { z } = require('zod');

const list = z.object({ query: z.object({}).partial() });
const event = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0) }),
  body: z.object({ eventType: z.enum(['impression', 'click']) }),
});

module.exports = { list, event };
