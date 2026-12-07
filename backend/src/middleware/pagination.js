// req.page = { limit, offset, page, order }
module.exports = ({ defaultLimit = 20, maxLimit = 100, sortable = ['createdAt'], sortMap = {} } = {}) =>
  (req, res, next) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || defaultLimit, 1), maxLimit);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const sort = sortable.includes(req.query.sort) ? req.query.sort : sortable[0];
    const dir = String(req.query.dir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const sortBy = sortMap[sort] || sort;
    req.page = { limit, page, offset: (page - 1) * limit, sort, dir, order: [[sortBy, dir]] };
    next();
  };
