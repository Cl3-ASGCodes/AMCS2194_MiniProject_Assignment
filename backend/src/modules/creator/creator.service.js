const { QueryTypes } = require('sequelize');
const {
  sequelize, SubscriptionTier, MarketplaceItem, Follow,
} = require('../../db/models');
const env = require('../../config/env');
const { resolveRange } = require('../admin/dashboard.service');
const { authorMap } = require('../users/users.serializer');

const FEE_RATE = (Number(env.PLATFORM_FEE_PERCENT) || 0) / 100;
const money = (value) => Math.round(Number(value || 0) * 100) / 100;
const day = (value) => new Date(value).toISOString().slice(0, 10);

const subscriptionRows = async (creatorId, replacements, conditions = []) => sequelize.query(`SELECT
    s.user_id AS userId, s.tier_id AS tierId, t.tier_name AS tierName, t.price AS price,
    s.status AS status, s.start_date AS startDate, s.end_date AS endDate
  FROM user_subscriptions s
  JOIN subscription_tiers t ON t.tier_id = s.tier_id
  WHERE t.creator_id = :creatorId ${conditions.join(' ')}`, { replacements, type: QueryTypes.SELECT });

const overview = async (creatorId, input = {}) => {
  const range = resolveRange(input);
  const replacements = { creatorId, from: range.from, to: range.to, now: new Date(), endFrom: range.from, endTo: range.to };
  const [subs, tipRows, purchaseRows, tiers, items, followers] = await Promise.all([
    subscriptionRows(creatorId, replacements),
    sequelize.query(`SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM tips
      WHERE to_creator_id = :creatorId AND payment_status = 'paid'`, { replacements: { creatorId }, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT COALESCE(SUM(p.amount), 0) AS total, COUNT(*) AS count
      FROM purchases p JOIN marketplace_items i ON i.item_id = p.item_id
      WHERE i.creator_id = :creatorId AND p.payment_status = 'paid'`, { replacements: { creatorId }, type: QueryTypes.SELECT }),
    SubscriptionTier.count({ where: { creatorId } }),
    MarketplaceItem.count({ where: { creatorId } }),
    Follow.count({ where: { followingId: creatorId } }),
  ]);

  const now = Date.now();
  const active = new Set();
  const fresh = new Set();
  const cancelled = new Set();
  for (const sub of subs) {
    const userId = String(sub.userId);
    if (sub.status === 'active' || (sub.status === 'cancelled' && sub.endDate && new Date(sub.endDate).getTime() > now)) active.add(userId);
    const started = new Date(sub.startDate).getTime();
    if (started >= range.from.getTime() && started <= range.to.getTime()) fresh.add(userId);
    if (sub.status === 'cancelled' && sub.endDate) {
      const ended = new Date(sub.endDate).getTime();
      if (ended >= range.from.getTime() && ended <= range.to.getTime()) cancelled.add(userId);
    }
  }
  const subscriptionRevenue = subs
    .filter((sub) => ['active', 'cancelled'].includes(sub.status))
    .reduce((sum, sub) => sum + money(sub.price), 0);

  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString() },
    activeSupporters: active.size,
    newSupporters: fresh.size,
    cancelledSupporters: cancelled.size,
    tierCount: tiers,
    itemCount: items,
    totalTips: money(tipRows[0]?.total),
    totalItemSales: money(purchaseRows[0]?.total),
    totalSubscriptionRevenue: money(subscriptionRevenue),
    followerCount: followers,
    currency: 'BASE',
  };
};

const supporters = async (creatorId, input, page) => {
  const range = resolveRange(input);
  const conditions = [];
  const replacements = { creatorId, from: range.from, to: range.to };
  if (input.tierId) { conditions.push('AND s.tier_id = :tierId'); replacements.tierId = Number(input.tierId); }
  if (input.status) { conditions.push('AND s.status = :status'); replacements.status = input.status; }
  const rows = await subscriptionRows(creatorId, replacements, conditions);
  const authors = await authorMap(rows.map((row) => ({ userId: row.userId })));
  const total = rows.length;
  const data = rows
    .slice(page.offset, page.offset + page.limit)
    .map((row) => ({
      userId: row.userId,
      author: authors.get(String(row.userId)) || null,
      tierId: row.tierId,
      tierName: row.tierName,
      price: money(row.price),
      status: row.status,
      startDate: row.startDate,
      endDate: row.endDate,
    }));
  return { data, meta: { page: page.page, limit: page.limit, total, hasMore: page.offset + data.length < total } };
};

const income = async (creatorId, input = {}) => {
  const range = resolveRange(input);
  const replacements = { creatorId, from: range.from, to: range.to };
  const [subscriptionRowsFound, purchaseRows, tipRows] = await Promise.all([
    sequelize.query(`SELECT t.price AS price, t.currency AS currency, s.start_date AS createdAt FROM user_subscriptions s
      JOIN subscription_tiers t ON t.tier_id = s.tier_id
      WHERE t.creator_id = :creatorId AND s.start_date BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT p.amount AS amount, p.platform_fee AS platformFee, p.currency AS currency, p.purchased_at AS createdAt
      FROM purchases p JOIN marketplace_items i ON i.item_id = p.item_id
      WHERE i.creator_id = :creatorId AND p.payment_status = 'paid' AND p.purchased_at BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT amount, platform_fee AS platformFee, currency, created_at AS createdAt FROM tips
      WHERE to_creator_id = :creatorId AND payment_status = 'paid' AND created_at BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
  ]);

  const buckets = new Map();
  const add = (entry) => {
    const key = `${day(entry.createdAt)}|${entry.currency || 'BASE'}`;
    if (!buckets.has(key)) {
      const [date, currency] = key.split('|');
      buckets.set(key, { date, currency, grossBaseCurrency: 0, platformFeeBaseCurrency: 0, netBaseCurrency: 0 });
    }
    const bucket = buckets.get(key);
    bucket.grossBaseCurrency = money(bucket.grossBaseCurrency + entry.gross);
    bucket.platformFeeBaseCurrency = money(bucket.platformFeeBaseCurrency + entry.fee);
    bucket.netBaseCurrency = money(bucket.netBaseCurrency + entry.net);
  };
  for (const row of subscriptionRowsFound) {
    const gross = money(row.price);
    const fee = money(gross * FEE_RATE);
    add({ createdAt: row.createdAt, currency: row.currency || 'BASE', gross, fee, net: money(gross - fee) });
  }
  for (const row of [...purchaseRows, ...tipRows]) {
    const gross = money(row.amount);
    const fee = money(row.platformFee);
    add({ createdAt: row.createdAt, currency: row.currency || 'BASE', gross, fee, net: money(gross - fee) });
  }
  const timeSeries = [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date) || a.currency.localeCompare(b.currency));
  const byCurrency = new Map();
  for (const row of timeSeries) {
    if (!byCurrency.has(row.currency)) {
      byCurrency.set(row.currency, { currency: row.currency, grossBaseCurrency: 0, platformFeeBaseCurrency: 0, netBaseCurrency: 0 });
    }
    const entry = byCurrency.get(row.currency);
    entry.grossBaseCurrency = money(entry.grossBaseCurrency + row.grossBaseCurrency);
    entry.platformFeeBaseCurrency = money(entry.platformFeeBaseCurrency + row.platformFeeBaseCurrency);
    entry.netBaseCurrency = money(entry.netBaseCurrency + row.netBaseCurrency);
  }
  const sum = (key) => money([...byCurrency.values()].reduce((total, row) => total + row[key], 0));
  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString() },
    currency: 'BASE',
    totals: {
      grossBaseCurrency: sum('grossBaseCurrency'),
      platformFeeBaseCurrency: sum('platformFeeBaseCurrency'),
      netBaseCurrency: sum('netBaseCurrency'),
      byCurrency: [...byCurrency.values()],
    },
    timeSeries,
    sources: {
      subscriptions: subscriptionRowsFound.length,
      purchases: purchaseRows.length,
      tips: tipRows.length,
    },
  };
};

const activity = async (creatorId, input, page) => {
  const range = resolveRange(input);
  const replacements = { creatorId, from: range.from, to: range.to };
  const [tips, purchases, subscriptions, follows, posts] = await Promise.all([
    sequelize.query(`SELECT tip_id AS id, from_user_id AS actorId, amount, currency, created_at AS createdAt FROM tips
      WHERE to_creator_id = :creatorId AND created_at BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT p.purchase_id AS id, p.user_id AS actorId, p.amount, p.currency, p.purchased_at AS createdAt
      FROM purchases p JOIN marketplace_items i ON i.item_id = p.item_id
      WHERE i.creator_id = :creatorId AND p.purchased_at BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT s.subscription_id AS id, s.user_id AS actorId, t.tier_name AS tierName, s.start_date AS createdAt
      FROM user_subscriptions s JOIN subscription_tiers t ON t.tier_id = s.tier_id
      WHERE t.creator_id = :creatorId AND s.start_date BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT follow_id AS id, follower_id AS actorId, created_at AS createdAt FROM follows
      WHERE following_id = :creatorId AND created_at BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT post_id AS id, post_content AS postContent, created_at AS createdAt FROM feed_posts
      WHERE author_id = :creatorId AND created_at BETWEEN :from AND :to`, { replacements, type: QueryTypes.SELECT }),
  ]);

  const entries = [
    ...tips.map((row) => ({ ...row, type: 'tip' })),
    ...purchases.map((row) => ({ ...row, type: 'purchase' })),
    ...subscriptions.map((row) => ({ ...row, type: 'subscription' })),
    ...follows.map((row) => ({ ...row, type: 'follow' })),
    ...posts.map((row) => ({ ...row, type: 'post' })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const authors = await authorMap(entries.map((row) => ({ userId: row.actorId })));
  const total = entries.length;
  const data = entries.slice(page.offset, page.offset + page.limit).map((row) => ({
    type: row.type,
    id: row.id,
    actor: row.actorId ? authors.get(String(row.actorId)) || null : null,
    amount: row.amount == null ? null : money(row.amount),
    currency: row.currency || null,
    tierName: row.tierName || null,
    postContent: row.postContent == null ? null : String(row.postContent).slice(0, 120),
    createdAt: row.createdAt,
  }));
  return { data, meta: { page: page.page, limit: page.limit, total, hasMore: page.offset + data.length < total } };
};

module.exports = {
  overview,
  supporters,
  income,
  activity,
};
