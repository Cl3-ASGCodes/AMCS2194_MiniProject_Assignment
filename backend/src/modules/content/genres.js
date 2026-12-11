const { slugify } = require('../../utils/slug');

// Canonical library genres. Stored as Tag rows with type='genre' and attached
// to content through the polymorphic taggings table (same mechanism as tags),
// so no schema change is needed. Keep the frontend mirror in
// frontend/src/features/content/genres.js in sync.
const GENRES = [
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

const bySlug = new Map(GENRES.map((genre) => [genre.slug, genre]));

// Resolve user input (slug or display name, any case) to canonical { slug, name }.
const resolveGenre = (input) => bySlug.get(slugify(String(input || ''), 60)) || null;

const resolveGenres = (inputs = []) => {
  const seen = new Map();
  for (const input of inputs || []) {
    const genre = resolveGenre(input);
    if (genre && !seen.has(genre.slug)) seen.set(genre.slug, genre.name);
  }
  return [...seen.values()];
};

module.exports = { GENRES, resolveGenre, resolveGenres };
