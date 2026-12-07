const { z } = require('zod');

const idParam = z.object({
  params: z.object({ contentId: z.coerce.number().int().positive() }),
});

const chapterParam = z.object({
  params: z.object({
    contentId:     z.coerce.number().int().positive(),
    chapterNumber: z.coerce.number().int().positive(),
  }),
});

const page = z.object({
  key:    z.string().min(1).max(300),
  width:  z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

const createContent = z.object({
  body: z.object({
    title:       z.string().trim().min(1).max(255),
    description: z.string().max(5000).nullable().optional(),
    contentType: z.enum(['comic', 'manga', 'novel', 'other']),
    coverKey:    z.string().max(300).nullable().optional(),
    status:      z.enum(['draft', 'published', 'hidden', 'removed']).optional(),
    isMature:    z.boolean().optional(),
  }),
});

const updateContent = z.object({
  params: idParam.shape.params,
  body: z.object({
    title:       z.string().trim().min(1).max(255),
    description: z.string().max(5000).nullable(),
    contentType: z.enum(['comic', 'manga', 'novel', 'other']),
    coverKey:    z.string().max(300).nullable(),
    status:      z.enum(['draft', 'published', 'hidden', 'removed']),
    isMature:    z.boolean(),
  }).partial().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const createChapter = z.object({
  params: idParam.shape.params,
  body: z.object({
    chapterNumber: z.number().int().positive(),
    title:         z.string().trim().max(255).nullable().optional(),
    contentBody:   z.string().max(500_000).nullable().optional(),
    mediaKey:      z.string().max(300).nullable().optional(),
    pages:         z.array(page).max(500).optional(),
    publishedAt:   z.string().datetime().nullable().optional(),
  }).refine((b) => !(b.contentBody && b.pages && b.pages.length),
    'Provide either contentBody (novel) or pages (comic), not both'),
});

const updateChapter = z.object({
  params: chapterParam.shape.params,
  body: z.object({
    title:       z.string().trim().max(255).nullable(),
    contentBody: z.string().max(500_000).nullable(),
    mediaKey:    z.string().max(300).nullable(),
    pages:       z.array(page).max(500),
    publishedAt: z.string().datetime().nullable(),
  }).partial().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const listContent = z.object({
  query: z.object({
    type:   z.enum(['comic', 'manga', 'novel', 'other']).optional(),
    status: z.enum(['draft', 'published', 'hidden', 'removed']).optional(),
    q:      z.string().max(255).optional(),
    page:   z.coerce.number().int().min(1).default(1),
    limit:  z.coerce.number().int().min(1).max(50).default(20),
  }).partial(),
});

module.exports = {
  idParam,
  chapterParam,
  createContent,
  updateContent,
  createChapter,
  updateChapter,
  listContent,
};