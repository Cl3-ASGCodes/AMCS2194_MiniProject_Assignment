const { z } = require('zod');

const creatorId = z.object({
  params: z.object({ creatorId: z.coerce.number().int().positive() }),
});

module.exports = { creatorId };
