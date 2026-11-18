// DEV ONLY: serves the tester page at /dev. Same origin as the API, so no CORS and no extra server.
const path = require('path');
const express = require('express');

const router = express.Router();
// helmet's default CSP would block the direct-to-storage upload (different origin) and websockets in dev.
router.use((req, res, next) => {
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: http: https:; connect-src 'self' http: https: ws: wss:");
  next();
});
router.use(express.static(path.join(__dirname, 'public')));

module.exports = router;
