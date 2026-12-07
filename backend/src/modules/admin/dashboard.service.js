const { Op, QueryTypes } = require('sequelize');
const { RequestErrorLog, sequelize } = require('../../db/models');

const DAY = 86_400_000;
const SUSPICIOUS_CATEGORIES = ['inappropriate', 'cyberbullying', 'copyright', 'scam'];

const toDay = (value) => new Date(value).toISOString().slice(0, 10);

const resolveRange = (input = {}) => {
  const to = input.to ? new Date(input.to) : new Date();
  const from = input.from ? new Date(input.from) : new Date(to.getTime() - 6 * DAY);
  return {
    from,
    to,
    fromDay: toDay(from),
    toDay: toDay(to),
  };
};

const rate = (part, total) => (total > 0 ? Math.round((part / total) * 10_000) / 100 : 0);

const overview = async (input) => {
  const range = resolveRange(input);
  const replacements = { fromDay: range.fromDay, toDay: range.toDay, from: range.from, to: range.to };

  const adRows = await sequelize.query(`SELECT
      COALESCE(SUM(impressions), 0) AS impressions,
      COALESCE(SUM(clicks), 0) AS clicks
    FROM ad_event_daily
    WHERE event_day BETWEEN :fromDay AND :toDay`, { replacements, type: QueryTypes.SELECT });
  const reportRows = await sequelize.query(`SELECT
      COUNT(*) AS total,
      COALESCE(SUM(status = 'open'), 0) AS open,
      COALESCE(SUM(status = 'reviewing'), 0) AS reviewing,
      COALESCE(SUM(category IN ('inappropriate', 'cyberbullying', 'copyright', 'scam') AND status IN ('open', 'reviewing')), 0) AS suspicious
    FROM reports
    WHERE DATE(created_at) BETWEEN :fromDay AND :toDay`, { replacements, type: QueryTypes.SELECT });
  const requestRows = await sequelize.query(`SELECT
      COALESCE(SUM(requests), 0) AS requests,
      COALESCE(SUM(errors), 0) AS errors,
      COALESCE(SUM(duration_sum_ms), 0) AS durationSum
    FROM request_metrics_minute
    WHERE bucket_start BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT });

  const ads = adRows[0] || {};
  const reports = reportRows[0] || {};
  const requests = requestRows[0] || {};
  const impressions = Number(ads.impressions || 0);
  const clicks = Number(ads.clicks || 0);
  const requestTotal = Number(requests.requests || 0);
  const requestErrors = Number(requests.errors || 0);

  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString() },
    ads: { impressions, clicks, ctr: rate(clicks, impressions) },
    reports: {
      total: Number(reports.total || 0),
      open: Number(reports.open || 0),
      reviewing: Number(reports.reviewing || 0),
      suspicious: Number(reports.suspicious || 0),
    },
    requests: {
      total: requestTotal,
      errors: requestErrors,
      errorRate: rate(requestErrors, requestTotal),
      avgResponseMs: requestTotal > 0 ? Math.round(Number(requests.durationSum || 0) / requestTotal) : 0,
    },
  };
};

const adPerformance = async (input, page) => {
  const range = resolveRange(input);
  const replacements = { fromDay: range.fromDay, toDay: range.toDay };
  let where = 'WHERE e.event_day BETWEEN :fromDay AND :toDay';
  if (input.adId) {
    where += ' AND e.ad_id = :adId';
    replacements.adId = Number(input.adId);
  }

  const rows = await sequelize.query(`SELECT
      e.ad_id AS id,
      a.ad_title AS adTitle,
      a.status AS status,
      COALESCE(SUM(e.impressions), 0) AS impressions,
      COALESCE(SUM(e.clicks), 0) AS clicks
    FROM ad_event_daily e
    JOIN ad_posts a ON a.ad_id = e.ad_id
    ${where}
    GROUP BY e.ad_id, a.ad_title, a.status
    ORDER BY clicks DESC, impressions DESC, e.ad_id ASC
    LIMIT :limit OFFSET :offset`, {
    replacements: { ...replacements, limit: page.limit, offset: page.offset },
    type: QueryTypes.SELECT,
  });
  const countRows = await sequelize.query(`SELECT COUNT(*) AS total FROM (
      SELECT e.ad_id FROM ad_event_daily e ${where} GROUP BY e.ad_id
    ) totals`, { replacements, type: QueryTypes.SELECT });

  const data = rows.map((row) => {
    const impressions = Number(row.impressions || 0);
    const clicks = Number(row.clicks || 0);
    return {
      id: String(row.id),
      adTitle: row.adTitle,
      status: row.status,
      impressions,
      clicks,
      ctr: rate(clicks, impressions),
    };
  });
  const total = Number(countRows[0]?.total || 0);
  return { data, meta: { page: page.page, limit: page.limit, total, hasMore: page.offset + data.length < total } };
};

const reportGroups = {
  day: "DATE_FORMAT(r.created_at, '%Y-%m-%d')",
  category: 'r.category',
  status: 'r.status',
  targetType: 'r.target_type',
};

const reports = async (input) => {
  const range = resolveRange(input);
  const groupBy = reportGroups[input.groupBy] ? input.groupBy : 'day';
  const replacements = { fromDay: range.fromDay, toDay: range.toDay };
  const conditions = ['DATE(r.created_at) BETWEEN :fromDay AND :toDay'];
  if (input.status) { conditions.push('r.status = :status'); replacements.status = input.status; }
  if (input.category) { conditions.push('r.category = :category'); replacements.category = input.category; }
  if (input.targetType) { conditions.push('r.target_type = :targetType'); replacements.targetType = input.targetType; }

  const rows = await sequelize.query(`SELECT
      ${reportGroups[groupBy]} AS label,
      COUNT(*) AS total,
      COALESCE(SUM(r.category IN ('inappropriate', 'cyberbullying', 'copyright') AND r.status IN ('open', 'reviewing')), 0) AS suspicious
    FROM reports r
    WHERE ${conditions.join(' AND ')}
    GROUP BY label
    ORDER BY total DESC, label ASC
    LIMIT 100`, { replacements, type: QueryTypes.SELECT });

  return {
    data: rows.map((row) => ({
      label: row.label,
      total: Number(row.total || 0),
      suspicious: Number(row.suspicious || 0),
    })),
    range: { from: range.from.toISOString(), to: range.to.toISOString() },
    groupBy,
  };
};

const errors = async (input, page) => {
  const range = resolveRange(input);
  const { rows, count } = await RequestErrorLog.findAndCountAll({
    where: {
      createdAt: { [Op.between]: [range.from, range.to] },
      status: { [Op.gte]: Number(input.statusMin || 400) },
    },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: page.limit,
    offset: page.offset,
  });
  return {
    data: rows.map((row) => row.toJSON()),
    meta: { page: page.page, limit: page.limit, total: count, hasMore: page.offset + rows.length < count },
  };
};

module.exports = { overview, adPerformance, reports, errors, resolveRange, SUSPICIOUS_CATEGORIES };
