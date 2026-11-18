const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const ROLES = ['user', 'creator', 'moderator', 'admin'];

const readToken = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
};

// Sets req.user if a valid token is present; never fails.
const optionalAuth = (req, res, next) => {
  const t = readToken(req);
  if (t) {
    try {
      const p = jwt.verify(t, env.JWT_ACCESS_SECRET);
      req.user = { id: p.sub, role: p.role };
    } catch (_) { /* ignore */ }
  }
  next();
};

const requireAuth = (req, res, next) => {
  const t = readToken(req);
  if (!t) return next(AppError.unauthorized());
  try {
    const p = jwt.verify(t, env.JWT_ACCESS_SECRET);
    req.user = { id: p.sub, role: p.role };
    next();
  } catch (_) {
    next(AppError.unauthorized('Invalid or expired token'));
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(AppError.unauthorized());
  if (!roles.includes(req.user.role)) return next(AppError.forbidden());
  next();
};

const signAccessToken = (user) =>
  jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, { subject: String(user.id), expiresIn: env.JWT_ACCESS_TTL });

module.exports = { ROLES, optionalAuth, requireAuth, requireRole, signAccessToken };
