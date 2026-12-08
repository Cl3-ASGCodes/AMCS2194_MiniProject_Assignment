const BASE = `${process.env.PUBLIC_URL || ''}/cover-placeholders`;

const PLACEHOLDERS = Array.from({ length: 3 }, (_, i) => `${BASE}/cover-0${i + 1}.svg`);

const hash = (value) => {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) >>> 0;
  }
  return out;
};

// Stable cover per title so the same comic keeps the same fallback between renders.
export const contentPlaceholder = (content = {}) => {
  const seed = String(content.id ?? content.title ?? '');
  return PLACEHOLDERS[hash(seed) % PLACEHOLDERS.length];
};
