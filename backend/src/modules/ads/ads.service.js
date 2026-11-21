const { randomBytes } = require('crypto');
const { QueryTypes } = require('sequelize');
const { AdEvent, AdPost, sequelize } = require('../../db/models');
const AppError = require('../../utils/AppError');
const env = require('../../config/env');

const VISITOR_COOKIE = 'acg_vid';
const VISITOR_TTL = 90 * 24 * 60 * 60 * 1000;

const visitorKey = (req, res) => {
  const existing = req.cookies?.[VISITOR_COOKIE];
  if (typeof existing === 'string' && /^[a-f0-9]{32}$/i.test(existing)) return existing;
  const next = randomBytes(16).toString('hex');
  res.cookie(VISITOR_COOKIE, next, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: VISITOR_TTL,
    path: '/',
  });
  return next;
};

const trackable = (ad) => {
  if (!ad || ad.status !== 'active') return false;
  const now = new Date();
  if (ad.startDate && new Date(ad.startDate) > now) return false;
  if (ad.endDate && new Date(ad.endDate) < now) return false;
  return true;
};

const recordEvent = async (id, eventType, req, res) => {
  const ad = await AdPost.findByPk(id);
  if (!ad) throw AppError.notFound('Ad not found');
  if (!trackable(ad)) throw AppError.badRequest('Ad is not currently active');

  const eventDay = new Date().toISOString().slice(0, 10);
  try {
    await AdEvent.create({
      adId: ad.id,
      eventType,
      visitorKey: visitorKey(req, res),
      eventDay,
      userId: req.user?.id || null,
      requestId: req.id || null,
    });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') return { recorded: false };
    throw err;
  }

  await sequelize.query(`INSERT INTO ad_event_daily (ad_id, event_day, impressions, clicks)
    VALUES (:adId, :eventDay, :impressions, :clicks)
    ON DUPLICATE KEY UPDATE
      impressions = impressions + VALUES(impressions),
      clicks = clicks + VALUES(clicks)`, {
    replacements: {
      adId: ad.id,
      eventDay,
      impressions: eventType === 'impression' ? 1 : 0,
      clicks: eventType === 'click' ? 1 : 0,
    },
    type: QueryTypes.INSERT,
  });

  return { recorded: true };
};

module.exports = { recordEvent, VISITOR_COOKIE };
