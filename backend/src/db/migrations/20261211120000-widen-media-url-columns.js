'use strict';

const { DataTypes } = require('sequelize');

// Media columns held S3 keys (<=300 chars) at VARCHAR(500), but edit forms
// resubmit serializer signed URLs (often >500 chars) and free-form media
// URLs (ad creatives, marketplace/post images) can legitimately exceed 500.
// Widen every media/key column to 2048 so neither shape truncates or errors.
const COLUMNS = [
  { table: 'users', column: 'avatar_url', allowNull: true },
  { table: 'artwork_posts', column: 'media_url', allowNull: false },
  { table: 'contents', column: 'cover_image', allowNull: true },
  { table: 'chapters', column: 'media_url', allowNull: true },
  { table: 'chapter_pages', column: 'media_url', allowNull: false },
  { table: 'feed_posts', column: 'media_url', allowNull: true },
  { table: 'marketplace_items', column: 'media_url', allowNull: true },
  { table: 'ad_posts', column: 'media_url', allowNull: true },
  { table: 'moderation_evidence', column: 'storage_key', allowNull: true },
];

async function resize(qi, length) {
  const tables = await qi.showAllTables();
  for (const { table, column, allowNull } of COLUMNS) {
    if (!tables.includes(table)) continue; // keep idempotent on partial schemas
    const described = await qi.describeTable(table);
    if (!described[column]) continue;
    await qi.changeColumn(table, column, {
      type: DataTypes.STRING(length),
      allowNull,
    });
  }
}

module.exports = {
  async up({ context: qi }) {
    await resize(qi, 2048);
  },
  async down({ context: qi }) {
    await resize(qi, 500);
  },
};
