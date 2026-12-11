const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireNotBanned } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const schema = require('./content.schema');
const c = require('./content.controller');

const auth = [requireAuth, requireNotBanned];

// Create
router.post('/', auth, rate.general, validate(schema.createContent), asyncHandler(c.create));
router.post('/:contentId/chapters', auth, validate(schema.createChapter), asyncHandler(c.addChapter));

// Read
router.get('/', optionalAuth, validate(schema.listContent), asyncHandler(c.list));
// Must stay above /:contentId so "library" is not parsed as an id.
router.get('/library', auth, validate(schema.listContent), asyncHandler(c.library));
router.get('/facets', optionalAuth, asyncHandler(c.facets));
router.get('/:contentId', optionalAuth, validate(schema.idParam), asyncHandler(c.metadata));
router.get('/:contentId/read', optionalAuth, validate(schema.idParam), asyncHandler(c.toc));
router.get('/:contentId/chapters/:chapterNumber', optionalAuth, validate(schema.chapterParam), asyncHandler(c.chapter));

// Update
router.patch('/:contentId', auth, validate(schema.updateContent), asyncHandler(c.update));
router.patch('/:contentId/chapters/:chapterNumber', auth, validate(schema.updateChapter), asyncHandler(c.updateChapter));

// Delete
router.delete('/:contentId', auth, validate(schema.idParam), asyncHandler(c.remove));
router.delete('/:contentId/chapters/:chapterNumber', auth, validate(schema.chapterParam), asyncHandler(c.removeChapter));

const reg = (method, path, summary, request, needsAuth = false) =>
  openapi.register({ method, path, tag: 'content', summary, auth: needsAuth, request });

reg('post',   '/contents',                                    'Create comic/novel',        schema.createContent, true);
reg('post',   '/contents/:contentId/chapters',                'Add chapter',               schema.createChapter, true);
reg('get',    '/contents',                                    'List comics/novels',        schema.listContent);
reg('get',    '/contents/library',                            'Content from creators you subscribe to or follow', schema.listContent, true);
reg('get',    '/contents/facets',                             'Library genre/tag filter facets with counts',       null);
reg('get',    '/contents/:contentId',                         'Content metadata',          schema.idParam);
reg('get',    '/contents/:contentId/read',                    'Reader TOC + content meta', schema.idParam);
reg('get',    '/contents/:contentId/chapters/:chapterNumber', 'Chapter content (reader)',  schema.chapterParam);
reg('patch',  '/contents/:contentId',                         'Update content',            schema.updateContent, true);
reg('patch',  '/contents/:contentId/chapters/:chapterNumber', 'Update chapter',            schema.updateChapter, true);
reg('delete', '/contents/:contentId',                         'Delete content',            schema.idParam, true);
reg('delete', '/contents/:contentId/chapters/:chapterNumber', 'Delete chapter',            schema.chapterParam, true);

module.exports = router;