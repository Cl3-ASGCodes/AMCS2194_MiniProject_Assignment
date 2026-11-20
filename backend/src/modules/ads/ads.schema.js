const { z } = require('zod');

const list = z.object({ query: z.object({}).partial() });

module.exports = { list };
