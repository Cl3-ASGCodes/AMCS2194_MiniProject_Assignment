const { z } = require('zod');
const markRead = z.object({ body: z.object({ ids: z.array(z.coerce.number().int().positive()).max(100).optional() }) });
module.exports = { markRead };
