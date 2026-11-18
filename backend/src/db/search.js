const { Op, literal } = require('sequelize');
const sequelize = require('./index');

const IDENT = /^[A-Za-z0-9_]+$/;
const checkIdent = (s) => { if (!IDENT.test(s)) throw new Error(`Unsafe identifier: ${s}`); return s; };

// 'naruto uzu' -> '+naruto* +uzu*'  (user input never reaches MySQL operators)
const toBooleanQuery = (q) =>
  String(q || '').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 8)
    .map((t) => `+${t}*`).join(' ');

const matchLiteral = (columns, q) => {
  const bq = toBooleanQuery(q);
  if (!bq) return null;
  return literal(`MATCH(${columns.map(checkIdent).join(',')}) AGAINST(${sequelize.escape(bq)} IN BOOLEAN MODE)`);
};

// Use in migrations. The ngram parser makes FULLTEXT work for Chinese/Japanese text.
const addFulltext = (qi, table, columns, { ngram = true } = {}) =>
  qi.sequelize.query(
    `ALTER TABLE ${checkIdent(table)} ADD FULLTEXT INDEX ft_${table}_${columns.join('_')} (${columns.map(checkIdent).join(',')})${ngram ? ' WITH PARSER ngram' : ''}`,
  );

// searchModel(Artwork, { q, columns:['title','description'], where:{status:'published'}, tagIds }, req.page)
// tagIds: result of tags.idsByTags (null = no tag filter, [] = nothing matches).
const searchModel = async (Model, { q, columns, where = {}, tagIds = null, include, attributes = {} }, page) => {
  if (Array.isArray(tagIds) && tagIds.length === 0) {
    return { rows: [], meta: { page: page.page, limit: page.limit, total: 0, hasMore: false } };
  }
  const w = { ...where };
  if (Array.isArray(tagIds)) w.id = { [Op.in]: tagIds };
  const rank = q ? matchLiteral(columns, q) : null;
  if (rank) w[Op.and] = [...(w[Op.and] || []), rank];

  const { rows, count } = await Model.findAndCountAll({
    where: w, include, distinct: true, limit: page.limit, offset: page.offset,
    attributes: rank ? { ...attributes, include: [...(attributes.include || []), [rank, 'rank']] } : attributes,
    order: rank ? [[literal('`rank`'), 'DESC'], ...page.order] : page.order,
  });
  return { rows, meta: { page: page.page, limit: page.limit, total: count, hasMore: page.offset + rows.length < count } };
};

module.exports = { toBooleanQuery, matchLiteral, addFulltext, searchModel };
