const router = require('express').Router();
const openapi = require('./utils/openapi');
const env = require('./config/env');

// One line per module. Each module exports an Express Router.
router.use('/uploads', require('./modules/uploads/uploads.routes'));
router.use('/notifications', require('./modules/notifications/notifications.routes'));
router.use('/auth', require('./modules/auth/auth.routes'));
router.use('/skins', require('./modules/skins/skins.routes'));
router.use('/users/me/skin', require('./modules/skins/skins.routes'));
router.use('/users', require('./modules/users/users.routes'));
router.use('/tiers', require('./modules/tiers/tiers.routes'));
router.use('/subscriptions', require('./modules/subscriptions/subscriptions.routes'));
router.use('/items', require('./modules/items/items.routes'));
router.use('/purchases', require('./modules/purchases/purchases.routes'));
router.use('/tips', require('./modules/tips/tips.routes'));
router.use('/creators', require('./modules/access/access.routes'));
router.use('/creator/dashboard', require('./modules/creator/creator.routes'));
router.use('/', require('./modules/engagement/engagement.routes'));
router.use('/posts', require('./modules/posts/posts.routes'));
router.use('/feed', require('./modules/feed/feed.routes'));
router.use('/forum', require('./modules/forum/forum.routes'));
router.use('/reports', require('./modules/reports/reports.routes'));
router.use('/moderation', require('./modules/moderation/moderation.routes'));
router.use('/admin', require('./modules/admin/admin.routes'));
router.use('/ads', require('./modules/ads/ads.routes'));
router.use('/payments', require('./modules/payments/payments.routes'));
router.use('/contents', require('./modules/content/content.routes'));
router.use('/artworks', require('./modules/artworks/artworks.routes'));
router.use('/messages', require('./modules/messages/messages.routes'));

if (env.NODE_ENV !== 'production') router.use('/dev', require('./modules/devtools/devtools.routes')); // tester API

router.get('/docs.json', (req, res) => res.json(openapi.build()));

module.exports = router;
