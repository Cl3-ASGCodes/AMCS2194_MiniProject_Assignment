const { z } = require('zod');

const KINDS = { avatar: 5, artwork: 25, page: 25, cover: 10, item: 25, ad: 10, post: 25, pdf: 100 }; // max MB per kind
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];

const presign = z.object({
  body: z.object({
    kind: z.enum(Object.keys(KINDS)),
    contentType: z.enum(TYPES),
    size: z.number().int().positive(),
  }).superRefine((b, ctx) => {
    if (b.size > KINDS[b.kind] * 1024 * 1024)
      ctx.addIssue({ code: 'custom', path: ['size'], message: `Max ${KINDS[b.kind]} MB for ${b.kind}` });
    if ((b.kind === 'pdf') !== (b.contentType === 'application/pdf'))
      ctx.addIssue({ code: 'custom', path: ['contentType'], message: 'PDF uploads must use kind "pdf" with contentType "application/pdf"' });
  }),
});

module.exports = { presign };
