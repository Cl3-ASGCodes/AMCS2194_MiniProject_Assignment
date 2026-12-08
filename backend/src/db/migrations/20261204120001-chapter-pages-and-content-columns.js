'use strict';

const { DataTypes } = require('sequelize');

const INDEX_NAME = 'uq_chapter_page_number';

module.exports = {
  async up({ context: qi }) {
    // The base schema additions may have created these already, so keep this idempotent.
    const contents = await qi.describeTable('contents');
    if (!contents.is_mature) {
      await qi.addColumn('contents', 'is_mature', {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }

    const tables = await qi.showAllTables();
    if (!tables.includes('chapter_pages')) {
      await qi.createTable('chapter_pages', {
        page_id: {
          type: DataTypes.BIGINT.UNSIGNED,
          primaryKey: true,
          autoIncrement: true,
        },
        chapter_id: {
          type: DataTypes.BIGINT.UNSIGNED,
          allowNull: false,
          references: { model: 'chapters', key: 'chapter_id' },
          onDelete: 'CASCADE',
        },
        page_number: { type: DataTypes.INTEGER, allowNull: false },
        media_url:   { type: DataTypes.STRING(500), allowNull: false },
        width:       { type: DataTypes.INTEGER, allowNull: true },
        height:      { type: DataTypes.INTEGER, allowNull: true },
      });

      await qi.addIndex('chapter_pages', ['chapter_id', 'page_number'], {
        unique: true,
        name: INDEX_NAME,
      });
    }
  },

  async down({ context: qi }) {
    const tables = await qi.showAllTables();
    if (tables.includes('chapter_pages')) await qi.dropTable('chapter_pages');

    const contents = await qi.describeTable('contents');
    if (contents.is_mature) await qi.removeColumn('contents', 'is_mature');
  },
};
