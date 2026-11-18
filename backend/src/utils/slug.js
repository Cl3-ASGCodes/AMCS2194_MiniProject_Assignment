const crypto = require('crypto');

// Keeps letters/numbers from any script (CJK, kana, ...), so Japanese/Chinese titles still get a slug.
const slugify = (text, max = 80) =>
  String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '') || 'item';

// uniqueSlug(Series, title, { where: { userId } }) -> 'my-title', 'my-title-2', ...
// Soft-deleted rows count as taken (paranoid: false) so old URLs are never reused.
const uniqueSlug = async (Model, text, { field = 'slug', where = {}, transaction } = {}) => {
  const base = slugify(text, 70);
  let candidate = base;
  for (let i = 2; i < 25; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const taken = await Model.count({ where: { ...where, [field]: candidate }, paranoid: false, transaction });
    if (!taken) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
};

module.exports = { slugify, uniqueSlug };
