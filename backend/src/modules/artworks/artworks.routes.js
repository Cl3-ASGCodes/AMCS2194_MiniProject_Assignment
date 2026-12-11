const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const pagination = require('../../middleware/pagination'); // Assuming you have this based on paginate helper
const openapi = require('../../utils/openapi');
const schema = require('./artworks.schema');
const c = require('./artworks.controller');

// Public routes
router.get('/', optionalAuth, validate(schema.query), pagination(), asyncHandler(c.list));
openapi.register({ method: 'get', path: '/artworks', tag: 'artworks', summary: 'List and search artworks', request: schema.query, responses: { 200: { description: 'OK' } } });

router.get('/:id', asyncHandler(c.get));
openapi.register({ method: 'get', path: '/artworks/{id}', tag: 'artworks', summary: 'Get artwork by ID', responses: { 200: { description: 'OK' } } });

// Protected routes
router.use(requireAuth);

router.post('/', validate(schema.create), asyncHandler(c.create));
openapi.register({ method: 'post', path: '/artworks', tag: 'artworks', summary: 'Create a new artwork', auth: true, request: schema.create, responses: { 201: { description: 'Created' } } });

router.patch('/:id', validate(schema.update), asyncHandler(c.update));
openapi.register({ method: 'patch', path: '/artworks/{id}', tag: 'artworks', summary: 'Update an artwork', auth: true, request: schema.update, responses: { 200: { description: 'OK' } } });

router.delete('/:id', asyncHandler(c.remove));
openapi.register({ method: 'delete', path: '/artworks/{id}', tag: 'artworks', summary: 'Delete an artwork', auth: true, responses: { 204: { description: 'No Content' } } });

module.exports = router;