const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const tokens = require('../../utils/tokens');
const schema = require('./auth.schema');
const service = require('./auth.service');
const ser = require('../users/users.serializer');

const meta = (req) => ({ ip: req.ip, userAgent: req.headers['user-agent'] });

// Sets the refresh cookie and returns { accessToken, user }. The refresh token itself never appears in the body.
const session = (req, res, status) => async ({ user, accessToken, refresh }) => {
  tokens.setRefreshCookie(req, res, refresh.token, refresh.expiresAt);
  res.status(status).json({ data: { accessToken, user: await ser.own(user) } });
};

router.post('/register', rate.auth, validate(schema.register), asyncHandler(async (req, res) =>
  session(req, res, 201)(await service.register(req.body, meta(req)))));

router.post('/login', rate.auth, validate(schema.login), asyncHandler(async (req, res) =>
  session(req, res, 200)(await service.login(req.body, meta(req), req))));

router.post('/refresh', rate.auth, asyncHandler(async (req, res) => {
  try { await session(req, res, 200)(await service.refresh(req.cookies[tokens.REFRESH_COOKIE], meta(req))); }
  catch (e) { tokens.clearRefreshCookie(req, res); throw e; }
}));

router.post('/logout', asyncHandler(async (req, res) => {
  await tokens.revokeRefresh(req.cookies[tokens.REFRESH_COOKIE]);
  tokens.clearRefreshCookie(req, res);
  res.json({ data: { loggedOut: true } });
}));

router.post('/logout-all', requireAuth, asyncHandler(async (req, res) => {
  await tokens.revokeAllForUser(req.user.id);
  tokens.clearRefreshCookie(req, res);
  res.json({ data: { loggedOut: true } });
}));

router.post('/verify-email', rate.auth, validate(schema.token), asyncHandler(async (req, res) => {
  await service.verifyEmail(req.body.token);
  res.json({ data: { verified: true } });
}));

router.post('/resend-verification', requireAuth, rate.strict, asyncHandler(async (req, res) => {
  res.json({ data: await service.resendVerification(req.user.id) });
}));

router.post('/forgot-password', rate.auth, validate(schema.forgot), asyncHandler(async (req, res) => {
  await service.forgotPassword(req.body.email);
  res.json({ data: { sent: true } }); // same answer whether or not the email exists
}));

router.post('/reset-password', rate.auth, validate(schema.reset), asyncHandler(async (req, res) => {
  await service.resetPassword(req.body.token, req.body.password);
  tokens.clearRefreshCookie(req, res);
  res.json({ data: { reset: true } });
}));

router.post('/change-password', requireAuth, rate.auth, validate(schema.changePassword), asyncHandler(async (req, res) =>
  session(req, res, 200)(await service.changePassword(req.user.id, req.body, meta(req)))));

const reg = (path, summary, request, auth = false) => openapi.register({ method: 'post', path: `/auth${path}`, tag: 'auth', summary, auth, request });
reg('/register', 'Create an account (sends a verification email, signs in)', schema.register);
reg('/login', 'Sign in with email or username', schema.login);
reg('/refresh', 'Rotate the refresh cookie and get a new access token');
reg('/logout', 'Sign out this device');
reg('/logout-all', 'Sign out every device', undefined, true);
reg('/verify-email', 'Confirm email with the emailed token', schema.token);
reg('/resend-verification', 'Send the verification email again', undefined, true);
reg('/forgot-password', 'Email a password reset link', schema.forgot);
reg('/reset-password', 'Set a new password with the emailed token', schema.reset);
reg('/change-password', 'Change password (signs out other devices)', schema.changePassword, true);

module.exports = router;
