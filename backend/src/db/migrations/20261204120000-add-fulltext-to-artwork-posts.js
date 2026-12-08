'use strict';
const { addFulltext } = require('../search');

const INDEX_NAME = 'ft_artwork_posts_title_description';

const indexExists = async (qi) => {
  const indexes = await qi.showIndex('artwork_posts');
  return indexes.some((index) => index.name === INDEX_NAME);
};

module.exports = {
  async up({ context: qi }) {
    // Adds a FULLTEXT index on title and description with the ngram parser.
    // The base schema additions may have created it already, so make this idempotent.
    if (await indexExists(qi)) return;
    await addFulltext(qi, 'artwork_posts', ['title', 'description'], { ngram: true });
  },

  async down({ context: qi }) {
    // Removes the index if we ever need to rollback
    if (!(await indexExists(qi))) return;
    await qi.sequelize.query(`ALTER TABLE artwork_posts DROP INDEX ${INDEX_NAME}`);
  },
};
