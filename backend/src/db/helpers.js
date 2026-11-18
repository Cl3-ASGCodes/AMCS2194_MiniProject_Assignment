const sequelize = require('./index');

// Run fn(t) inside a transaction. Pass { transaction: t } to every query inside.
const withTransaction = (fn) => sequelize.transaction(fn);

// Offset pagination. page = req.page from the pagination middleware.
const paginate = async (Model, { where, include, attributes }, page) => {
  const { rows, count } = await Model.findAndCountAll({
    where, include, attributes, order: page.order, limit: page.limit, offset: page.offset, distinct: true,
  });
  return {
    rows,
    meta: { page: page.page, limit: page.limit, total: count, hasMore: page.offset + rows.length < count },
  };
};

module.exports = { withTransaction, paginate };
