const { z } = require('zod');

const KINDS = { avatar: 5, artwork: 25, page: 25, cover: 10, item: 25, ad: 10, post: 25 }; // max MB per kind
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const presign = z.object({
  body: z.object({
    kind: z.enum(Object.keys(KINDS)),
    contentType: z.enum(TYPES),
    size: z.number().int().positive(),
  }).superRefine((b, ctx) => {
    if (b.size > KINDS[b.kind] * 1024 * 1024)
      ctx.addIssue({ code: 'custom', path: ['size'], message: `Max ${KINDS[b.kind]} MB for ${b.kind}` });
  }),
});

module.exports = { presign };
