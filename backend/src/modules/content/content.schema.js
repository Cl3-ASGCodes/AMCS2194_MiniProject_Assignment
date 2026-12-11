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

// Update forms may resubmit a serializer signed URL instead of the stored
// page key, so the update schema accepts up to 2048 chars (the service maps
// a signed URL wrapping a known page key back to that key).
const pageUpdate = z.object({
  key:    z.string().min(1).max(2048),
  width:  z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

// Genres are canonical (see genres.js) but accepted by slug or display name;
// unknown values are dropped by the service. Tags are free-form.
const genreInput = z.array(z.string().trim().min(1).max(60)).max(5);
const tagInput = z.array(z.string().trim().min(1).max(60)).max(20);

const createContent = z.object({
  body: z.object({
    title:       z.string().trim().min(1).max(255),
    description: z.string().max(5000).nullable().optional(),
    contentType: z.enum(['comic', 'manga', 'novel', 'other']),
    coverKey:    z.string().max(300).nullable().optional(),
    status:      z.enum(['draft', 'published', 'hidden', 'removed']).optional(),
    isMature:    z.boolean().optional(),
    genres:      genreInput.optional(),
    tags:        tagInput.optional(),
  }),
});

const updateContent = z.object({
  params: idParam.shape.params,
  body: z.object({
    title:       z.string().trim().min(1).max(255),
    description: z.string().max(5000).nullable(),
    contentType: z.enum(['comic', 'manga', 'novel', 'other']),
    coverKey:    z.string().max(2048).nullable(),
    status:      z.enum(['draft', 'published', 'hidden', 'removed']),
    isMature:    z.boolean(),
    genres:      genreInput,
    tags:        tagInput,
  }).partial().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const chapterSources = (b) => [
  Boolean(b.contentBody),
  Boolean(b.pages?.length),
  Boolean(b.pdfKey),
].filter(Boolean).length;

const createChapter = z.object({
  params: idParam.shape.params,
  body: z.object({
    chapterNumber: z.number().int().positive(),
    title:         z.string().trim().max(255).nullable().optional(),
    contentBody:   z.string().max(500_000).nullable().optional(),
    mediaKey:      z.string().max(300).nullable().optional(),
    // A full chapter PDF (kind "pdf"). Converted server-side to page images;
    // the source PDF is deleted after a successful conversion.
    pdfKey:        z.string().max(300).nullable().optional(),
    pages:         z.array(page).max(500).optional(),
    publishedAt:   z.string().datetime().nullable().optional(),
  }).refine((b) => chapterSources(b) <= 1,
    'Provide only one chapter source: contentBody (novel text), pages (images), or pdfKey (PDF)'),
});

const updateChapter = z.object({
  params: chapterParam.shape.params,
  body: z.object({
    title:       z.string().trim().max(255).nullable(),
    contentBody: z.string().max(500_000).nullable(),
    mediaKey:    z.string().max(2048).nullable(),
    pdfKey:      z.string().max(2048).nullable(),
    pages:       z.array(pageUpdate).max(500),
    publishedAt: z.string().datetime().nullable(),
  }).partial()
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update')
    .refine((b) => chapterSources(b) <= 1,
      'Provide only one chapter source: contentBody (novel text), pages (images), or pdfKey (PDF)'),
});

const listContent = z.object({
  query: z.object({
    type:   z.enum(['comic', 'manga', 'novel', 'other']).optional(),
    creator: z.string().trim().min(1).max(51).optional(),
    creatorId: z.union([z.coerce.number().int().positive(), z.string().trim().min(1).max(51)]).optional(),
    status: z.enum(['draft', 'published', 'hidden', 'removed']).optional(),
    q:      z.string().max(255).optional(),
    // Comma-separated genre/tag slugs (e.g. genre=fantasy,adventure&tag=isekai).
    genre:  z.string().max(300).optional(),
    tag:    z.string().max(500).optional(),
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