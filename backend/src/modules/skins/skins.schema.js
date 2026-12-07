const { z } = require('zod');

const apply = z.object({
  body: z.object({ itemId: z.number().int().positive() }),
});

const list = z.object({
  query: z.object({}).partial(),
});

module.exports = { apply, list };
