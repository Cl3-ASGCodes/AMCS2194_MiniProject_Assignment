const BASE = `${process.env.PUBLIC_URL || ''}/artwork-placeholders`;

const PLACEHOLDERS = Array.from({ length: 6 }, (_, i) => `${BASE}/art-0${i + 1}.svg`);

const hash = (value) => {
  let out = 0;
  for (let i = 0; i < value.length; i += 1) {
    out = (out * 31 + value.charCodeAt(i)) >>> 0;
  }
  return out;
};

// Pick a stable placeholder per artwork so cards do not reshuffle between renders.
export const artworkPlaceholder = (artwork = {}) => {
  const seed = String(artwork.id ?? artwork.title ?? '');
  return PLACEHOLDERS[hash(seed) % PLACEHOLDERS.length];
};

export const artworkImageSrc = (artwork = {}) => artwork.mediaUrl || artworkPlaceholder(artwork);

// Swap a broken external/expired image for a local placeholder without looping.
export const onArtworkImageError = (event, artwork) => {
  const image = event.currentTarget;
  if (image.dataset.placeholderApplied === 'true') return;
  image.dataset.placeholderApplied = 'true';
  image.src = artworkPlaceholder(artwork);
};
