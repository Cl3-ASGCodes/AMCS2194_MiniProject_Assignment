'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('contents', 'is_mature', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await queryInterface.createTable('chapter_pages', {
      page_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
      },
      chapter_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: 'chapters', key: 'chapter_id' },
        onDelete: 'CASCADE',
      },
      page_number: { type: Sequelize.INTEGER, allowNull: false },
      media_url:   { type: Sequelize.STRING(500), allowNull: false },
      width:       { type: Sequelize.INTEGER, allowNull: true },
      height:      { type: Sequelize.INTEGER, allowNull: true },
    });

    await queryInterface.addIndex('chapter_pages', ['chapter_id', 'page_number'], {
      unique: true,
      name: 'uq_chapter_page_number',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('chapter_pages');
    await queryInterface.removeColumn('contents', 'is_mature');
  },
};