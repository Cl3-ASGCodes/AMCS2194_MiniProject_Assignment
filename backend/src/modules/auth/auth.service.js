const { Op } = require('sequelize');
const env = require('../../config/env');
const { User, EmailVerification, PasswordReset } = require('../../db/models');
const password = require('../../utils/password');
const tokens = require('../../utils/tokens');
const oneTime = require('../../utils/oneTimeToken');
const sanitize = require('../../utils/sanitize');
const AppError = require('../../utils/AppError');
const logger = require('../../utils/logger');
const events = require('../../services/events');
const mail = require('../../services/mail');
const audit = require('../../services/audit');
const ageGate = require('../../services/ageGate');
const { signAccessToken } = require('../../middleware/auth');
const { invalidateAccount } = require('../../middleware/guards');

const LOGIN_OK = ['active', 'pending'];
let dummy;
// Verifying against a throwaway hash when the account does not exist keeps response time the same either way.
const dummyHash = async () => { dummy ||= await password.hash('timing-equaliser-password'); return dummy; };

const startSession = async (user, meta) => {
  const refresh = await tokens.issueRefresh(user.id, meta);
  return { user, accessToken: signAccessToken({ id: user.id, role: user.role }), refresh };
};

const queueMail = async (template, user, path, token) => {
  try { await mail.queueTemplate(template, user.email, { url: `${env.FRONTEND_URL}${path}?token=${token}` }, user.language); }
  catch (e) { logger.error('auth mail not queued', { template, err: e.message }); } // never fail the request over email
};
const sendVerification = async (user) => queueMail('verifyEmail', user, '/verify-email', await oneTime.create(EmailVerification, user.id, 24));

exports.register = async (input, meta) => {
  ageGate.assertOldEnough({ birthDate: input.birthDate, country: input.country });
  const taken = await User.findOne({ where: { [Op.or]: [{ username: input.username }, { email: input.email }] }, attributes: ['id', 'email'] });
  if (taken) throw AppError.conflict(taken.email === input.email ? 'Email already registered' : 'Username already taken');
  const passwordHash = await password.hash(input.password);
  let user;
  try {
    user = await User.create({
      username: input.username, email: input.email, passwordHash,
      displayName: input.displayName ? sanitize.plain(input.displayName, 100) : input.username,
      language: input.language || 'en',
      ...(input.birthDate ? { birthDate: input.birthDate } : {}),
      ...(input.country ? { country: input.country } : {}),
    });
  } catch (e) {
    if (e.name === 'SequelizeUniqueConstraintError') throw AppError.conflict('Username or email already in use');
    throw e;
  }
  await sendVerification(user);
  events.emit(events.EVENTS.USER_CREATED, { userId: user.id });
  return startSession(user, meta);
};

exports.login = async ({ identifier, password: pw }, meta, req) => {
  const where = identifier.includes('@') ? { email: identifier.toLowerCase() } : { username: identifier };
  const user = await User.unscoped().findOne({ where });
  const ok = await password.verify(pw, user ? user.passwordHash : await dummyHash());
  if (!user || !ok || user.accountStatus === 'deleted') throw AppError.unauthorized('Invalid credentials');
  if (!LOGIN_OK.includes(user.accountStatus)) throw new AppError(403, 'ACCOUNT_BLOCKED', 'This account is suspended');
  await audit.log({ actorId: user.id, action: 'auth.login', targetType: 'user', targetId: user.id, ip: req.ip, requestId: req.id });
  return startSession(user, meta);
};

exports.refresh = async (rawToken, meta) => {
  const rotated = await tokens.rotateRefresh(rawToken, meta);
  const user = await User.findByPk(rotated.userId);
  if (!user || !LOGIN_OK.includes(user.accountStatus)) {
    await tokens.revokeAllForUser(rotated.userId);
    throw AppError.unauthorized('Account not available');
  }
  return { user, accessToken: signAccessToken({ id: user.id, role: user.role }), refresh: { token: rotated.token, expiresAt: rotated.expiresAt } };
};

exports.verifyEmail = async (rawToken) => {
  const userId = await oneTime.consume(EmailVerification, rawToken);
  await User.update({ accountStatus: 'active' }, { where: { id: userId, accountStatus: 'pending' } });
  await invalidateAccount(userId);
};

exports.resendVerification = async (userId) => {
  const user = await User.findByPk(userId);
  if (!user || user.accountStatus !== 'pending') return { alreadyVerified: true };
  await sendVerification(user);
  return { sent: true };
};

// Always succeeds from the caller's point of view, so the endpoint cannot be used to discover which emails exist.
exports.forgotPassword = async (email) => {
  const user = await User.findOne({ where: { email } });
  if (user && LOGIN_OK.includes(user.accountStatus)) {
    await queueMail('resetPassword', user, '/reset-password', await oneTime.create(PasswordReset, user.id, 1));
  }
};

exports.resetPassword = async (rawToken, newPassword) => {
  const userId = await oneTime.consume(PasswordReset, rawToken);
  await User.update({ passwordHash: await password.hash(newPassword) }, { where: { id: userId } });
  await tokens.revokeAllForUser(userId); // everyone signed in with the old password is signed out
};

exports.changePassword = async (userId, { currentPassword, newPassword }, meta) => {
  const user = await User.unscoped().findByPk(userId);
  if (!user || !(await password.verify(currentPassword, user.passwordHash))) throw new AppError(400, 'WRONG_PASSWORD', 'Current password is incorrect');
  await user.update({ passwordHash: await password.hash(newPassword) });
  await tokens.revokeAllForUser(userId);
  return startSession(user, meta); // keep this device signed in with a fresh session
};
