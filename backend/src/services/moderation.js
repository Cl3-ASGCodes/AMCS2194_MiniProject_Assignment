const env = require('../config/env');
const AppError = require('../utils/AppError');

// Provider-neutral interface. Today: a local blocklist for text, and NO image analysis.
// To add a real provider, keep the return shape { flagged, reasons, provider } and swap the body.
const blocklist = (env.MODERATION_BLOCKLIST || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

const checkText = async (text) => {
  const lower = String(text || '').toLowerCase();
  const reasons = blocklist.filter((w) => lower.includes(w)).map((w) => `blocked_term:${w}`);
  return { flagged: reasons.length > 0, reasons, provider: 'local' };
};

const checkImage = async () => ({ flagged: false, reasons: [], provider: 'none', skipped: true });

const assertCleanText = async (text) => {
  const r = await checkText(text);
  if (r.flagged) throw new AppError(422, 'CONTENT_REJECTED', 'Content violates community guidelines');
};

module.exports = { checkText, checkImage, assertCleanText };
