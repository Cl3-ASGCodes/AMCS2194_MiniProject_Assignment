const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { RefreshToken } = require('../db/models');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const REFRESH_COOKIE = 'acg_rt';

// ---- refresh tokens: opaque, stored hashed, rotated on every use, reuse revokes the whole family ----
const issueRefresh = async (userId, { familyId, ip, userAgent } = {}) => {
  const token = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + env.REFRESH_TTL_DAYS * 86400_000);
  await RefreshToken.create({
    userId, tokenHash: sha256(token), familyId: familyId || crypto.randomUUID(), expiresAt,
    ip: ip && ip.slice(0, 64), userAgent: userAgent && userAgent.slice(0, 255),
  });
  return { token, expiresAt };
};

const rotateRefresh = async (rawToken, meta = {}) => {
  if (!rawToken) throw AppError.unauthorized('Missing refresh token');
  const row = await RefreshToken.findOne({ where: { tokenHash: sha256(rawToken) } });
  if (!row) throw AppError.unauthorized('Invalid refresh token');
  if (row.revokedAt) { // a used token came back: assume theft, kill the family
    await RefreshToken.update({ revokedAt: new Date() }, { where: { familyId: row.familyId, revokedAt: null } });
    throw AppError.unauthorized('Refresh token reuse detected');
  }
  if (row.expiresAt < new Date()) throw AppError.unauthorized('Refresh token expired');
  await row.update({ revokedAt: new Date() });
  const next = await issueRefresh(row.userId, { familyId: row.familyId, ...meta });
  return { userId: row.userId, ...next };
};

const revokeRefresh = async (rawToken) => {
  if (!rawToken) return;
  await RefreshToken.update({ revokedAt: new Date() }, { where: { tokenHash: sha256(rawToken), revokedAt: null } });
};
const revokeAllForUser = (userId) =>
  RefreshToken.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null } });

// Follow the actual request protocol (behind Caddy/nginx with trust proxy) so the
// same-origin HTTP EC2 deployment can keep its refresh cookie across reloads.
// HTTPS deployments still get Secure automatically.
const setRefreshCookie = (req, res, token, expiresAt) =>
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: Boolean(req && req.secure), expires: expiresAt, path: '/api/v1/auth',
  });
const clearRefreshCookie = (req, res) =>
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth', sameSite: 'lax', secure: Boolean(req && req.secure) });

// ---- single-purpose signed tokens: email verification, password reset ----
const signPurposeToken = (userId, purpose, expiresIn = '1d') =>
  jwt.sign({ purpose }, env.JWT_ACCESS_SECRET, { subject: String(userId), expiresIn });
const verifyPurposeToken = (token, purpose) => {
  try {
    const p = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (p.purpose !== purpose) throw new Error('wrong purpose');
    return p.sub;
  } catch (_) {
    throw AppError.badRequest('Invalid or expired token');
  }
};

module.exports = {
  REFRESH_COOKIE, issueRefresh, rotateRefresh, revokeRefresh, revokeAllForUser,
  setRefreshCookie, clearRefreshCookie, signPurposeToken, verifyPurposeToken,
};
