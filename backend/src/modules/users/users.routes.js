const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireNotBanned } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const tokens = require('../../utils/tokens');
const schema = require('./users.schema');
const service = require('./users.service');
const ser = require('./users.serializer');
const ageGate = require('../../middleware/ageGate');

const me = [requireAuth, requireNotBanned];

router.get('/me', me, asyncHandler(async (req, res) => {
  res.json({ data: await ser.own(await service.getMe(req.user.id)) });
}));
router.get('/me/age-access', me, asyncHandler(async (req, res) => {
  const account = await service.getMe(req.user.id);
  const minimumAge = ageGate.MIN_AGE[account.country] || ageGate.MIN_AGE.default;
  const age = account.birthDate ? ageGate.ageOf(account.birthDate) : null;
  res.json({ data: {
    birthDateRequired: age === null,
    age,
    minimumAge,
    eligible: age !== null && age >= minimumAge,
  } });
}));
router.patch('/me', me, validate(schema.updateProfile), asyncHandler(async (req, res) => {
  res.json({ data: await ser.own(await service.updateProfile(req.user.id, req.body)) });
}));
router.patch('/me/settings', me, validate(schema.updateSettings), asyncHandler(async (req, res) => {
  res.json({ data: await ser.own(await service.updateSettings(req.user.id, req.body)) });
}));
router.put('/me/avatar', me, rate.strict, validate(schema.avatar), asyncHandler(async (req, res) => {
  res.json({ data: await ser.own(await service.setAvatar(req.user, req.body.key)) });
}));
router.delete('/me', me, rate.auth, validate(schema.deleteAccount), asyncHandler(async (req, res) => {
  await service.deleteAccount(req, req.user.id, req.body.password);
  tokens.clearRefreshCookie(res);
  res.json({ data: { deleted: true } });
}));

// keep last: /:username would otherwise swallow /me
router.get('/:username', validate(schema.byUsername), asyncHandler(async (req, res) => {
  res.json({ data: await ser.pub(await service.getPublic(req.params.username)) });
}));

const reg = (method, path, summary, request, auth = true) => openapi.register({ method, path, tag: 'users', summary, auth, request });
reg('get', '/users/me', 'My profile');
reg('get', '/users/me/age-access', 'Check mature-content age eligibility');
reg('patch', '/users/me', 'Update profile (display name, bio, skin, landing page)', schema.updateProfile);
reg('patch', '/users/me/settings', 'Update language, country, birth date, tutorial flag and default landing page', schema.updateSettings);
reg('put', '/users/me/avatar', 'Set avatar from an uploaded key', schema.avatar);
reg('delete', '/users/me', 'Delete my account (password required)', schema.deleteAccount);
reg('get', '/users/:username', 'Public profile', schema.byUsername, false);

module.exports = router;
