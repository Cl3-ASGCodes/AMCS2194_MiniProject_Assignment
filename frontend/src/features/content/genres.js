// Canonical library genres. Stored server-side as Tag rows with type='genre'
// (backend/src/modules/content/genres.js is the source of truth — keep in sync).
// The facets endpoint returns usage counts for these; this list is the fallback
// when facets cannot be loaded.
export const GENRES = [
  { slug: 'action', name: 'Action' },
  { slug: 'adventure', name: 'Adventure' },
  { slug: 'comedy', name: 'Comedy' },
  { slug: 'drama', name: 'Drama' },
  { slug: 'fantasy', name: 'Fantasy' },
  { slug: 'historical', name: 'Historical' },
  { slug: 'horror', name: 'Horror' },
  { slug: 'mystery', name: 'Mystery' },
  { slug: 'romance', name: 'Romance' },
  { slug: 'sci-fi', name: 'Sci-Fi' },
  { slug: 'slice-of-life', name: 'Slice of Life' },
  { slug: 'thriller', name: 'Thriller' },
];

export const genreLabel = (t, genre) => {
  const slug = typeof genre === 'string' ? genre : genre?.slug;
  const name = typeof genre === 'string' ? genre : genre?.name;
  if (!slug) return '';
  return t(`content.genres.${slug}`, name || slug);
};
