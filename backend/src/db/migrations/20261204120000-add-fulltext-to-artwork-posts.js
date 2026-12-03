'use strict';
const { addFulltext } = require('../search');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    // Adds a FULLTEXT index on title and description with the ngram parser
    await addFulltext(queryInterface, 'artwork_posts', ['title', 'description'], { ngram: true });
  },

  async down(queryInterface) {
    // Removes the index if we ever need to rollback
    await queryInterface.sequelize.query(
      `ALTER TABLE artwork_posts DROP INDEX ft_artwork_posts_title_description`
    );
  }
};