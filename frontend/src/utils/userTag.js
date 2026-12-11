// Helpers for public user tags (@username). Internal ids stay numeric in the
// API/database; only entry surfaces (URLs, query params, form fields) use tags.
export const cleanTag = (value) => (
  typeof value === 'string' ? value.trim().replace(/^@+/, '').trim() : ''
);

export const tagFrom = (...candidates) => {
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const tag = cleanTag(candidate);
      if (tag) return tag;
    } else if (candidate && typeof candidate === 'object' && candidate.username) {
      const tag = cleanTag(String(candidate.username));
      if (tag) return tag;
    }
  }
  return '';
};

export const isNumericTag = (value) => /^\d+$/.test(cleanTag(String(value ?? '')));
