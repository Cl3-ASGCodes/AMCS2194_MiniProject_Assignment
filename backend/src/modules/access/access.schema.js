const { z } = require('zod');

const creatorId = z.object({
  params: z.object({ creatorId: z.string().trim().min(1).max(51) }),
});

module.exports = { creatorId };
