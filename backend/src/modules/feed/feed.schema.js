const { z } = require('zod');

const list = z.object({
  query: z.object({ sort: z.enum(['relevance']).optional() }).partial(),
});

module.exports = { list };
