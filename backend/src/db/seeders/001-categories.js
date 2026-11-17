const { slugify } = require('../../utils/slug');
const CATEGORIES = ['Illustration', 'Fan art', 'Manga', 'Anime', 'Game', 'Cosplay', 'Novel', 'Original character'];

module.exports = async ({ Tag }) => {
  for (const name of CATEGORIES) {
    // eslint-disable-next-line no-await-in-loop
    await Tag.findOrCreate({ where: { type: 'category', slug: slugify(name) }, defaults: { name } });
  }
};
