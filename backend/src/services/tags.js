const { Op, fn, col, literal } = require('sequelize');
const { Tag, Tagging } = require('../db/models');
const { slugify } = require('../utils/slug');

const MAX_TAGS = 20;
const MAX_LEN = 40;

const normalize = (names) => {
  const seen = new Map();
  for (const raw of names || []) {
    const name = String(raw).trim().slice(0, MAX_LEN);
    const slug = slugify(name, 60);
    if (name && !seen.has(slug)) seen.set(slug, name);
  }
  return [...seen].slice(0, MAX_TAGS).map(([slug, name]) => ({ slug, name }));
};

// Replace the tag set of one item. taggableType: 'artwork' | 'series' | 'thread' | ...
const setTags = async (taggableType, taggableId, names, { type = 'tag', transaction } = {}) => {
  const wanted = normalize(names);
  const tags = [];
  for (const { slug, name } of wanted) {
    // eslint-disable-next-line no-await-in-loop
    const [tag] = await Tag.findOrCreate({ where: { type, slug }, defaults: { name }, transaction });
    tags.push(tag);
  }
  const ids = tags.map((t) => t.id);
  const current = await Tagging.findAll({ where: { taggableType, taggableId }, include: [{ model: Tag, where: { type } }], transaction });
  const stale = current.filter((c) => !ids.includes(c.tagId)).map((c) => c.id);
  if (stale.length) await Tagging.destroy({ where: { id: stale }, transaction });
  const have = new Set(current.map((c) => c.tagId));
  const fresh = ids.filter((id) => !have.has(id)).map((tagId) => ({ tagId, taggableType, taggableId }));
  if (fresh.length) await Tagging.bulkCreate(fresh, { transaction });
  return tags;
};

// Map<taggableId, [{id,name,slug,type}]> for a page of items (one query, no N+1)
const getTags = async (taggableType, taggableIds) => {
  const out = new Map(taggableIds.map((id) => [id, []]));
  if (!taggableIds.length) return out;
  const rows = await Tagging.findAll({ where: { taggableType, taggableId: { [Op.in]: taggableIds } }, include: [Tag] });
  rows.forEach((r) => out.get(r.taggableId)?.push({ id: r.Tag.id, name: r.Tag.name, slug: r.Tag.slug, type: r.Tag.type }));
  return out;
};

// ids of items matching tag slugs. match: 'any' | 'all'. Feed the result into search/list queries.
const idsByTags = async (taggableType, slugs, { match = 'any', type } = {}) => {
  const clean = [...new Set((slugs || []).map((s) => slugify(s, 60)))];
  if (!clean.length) return null; // null = no tag filter requested
  const tags = await Tag.findAll({ where: { slug: { [Op.in]: clean }, ...(type && { type }) }, attributes: ['id'] });
  if (match === 'all' && tags.length < clean.length) return [];
  if (!tags.length) return [];
  const rows = await Tagging.findAll({
    attributes: ['taggableId'],
    where: { taggableType, tagId: { [Op.in]: tags.map((t) => t.id) } },
    group: ['taggable_id'],
    ...(match === 'all' && { having: literal(`COUNT(tag_id) = ${tags.length}`) }),
    raw: true,
  });
  return rows.map((r) => r.taggableId);
};

const popular = (taggableType, { type = 'tag', limit = 20 } = {}) =>
  Tagging.findAll({
    attributes: ['tagId', [fn('COUNT', col('Tagging.tagging_id')), 'uses']],
    where: { taggableType },
    include: [{ model: Tag, where: { type }, attributes: ['name', 'slug'] }],
    group: ['Tagging.tag_id', 'Tag.tag_id'], order: [[literal('uses'), 'DESC']], limit,
  });

const detach = (taggableType, taggableId, transaction) => Tagging.destroy({ where: { taggableType, taggableId }, transaction });

module.exports = { setTags, getTags, idsByTags, popular, detach, normalize };
