const { z } = require('zod');

const followingFlag = z.preprocess(
  (value) => (value === undefined ? '0' : String(value).toLowerCase()),
  z.enum(['1', 'true', '0', 'false']).transform((value) => value === '1' || value === 'true'),
);

const list = z.object({
  query: z.object({
    sort: z.enum(['relevance']).optional(),
    following: followingFlag,
  }),
});

module.exports = { list };
