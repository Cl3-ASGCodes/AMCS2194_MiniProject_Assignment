const router = require('express').Router();
const openapi = require('./utils/openapi');
const env = require('./config/env');

// One line per module. Each module exports an Express Router.
router.use('/uploads', require('./modules/uploads/uploads.routes'));
router.use('/notifications', require('./modules/notifications/notifications.routes'));
router.use('/auth', require('./modules/auth/auth.routes'));
router.use('/users', require('./modules/users/users.routes'));
router.use('/reports', require('./modules/reports/reports.routes'));

if (env.NODE_ENV !== 'production') router.use('/dev', require('./modules/devtools/devtools.routes')); // tester API

router.get('/docs.json', (req, res) => res.json(openapi.build()));

module.exports = router;
