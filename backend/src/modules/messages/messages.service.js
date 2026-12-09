const { PersonalMessage, MessageRequest, Report, User, UserBlock, sequelize } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const { Op, QueryTypes } = require('sequelize');
const AppError = require('../../utils/AppError');

const sameUser = (a, b) => String(a) === String(b);

const blockPairWhere = (a, b) => ({
  [Op.or]: [
    { blockerId: a, blockedUserId: b },
    { blockerId: b, blockedUserId: a },
  ],
});

const requestPairWhere = (a, b) => ({
  [Op.or]: [
    { requesterId: a, recipientId: b },
    { requesterId: b, recipientId: a },
  ],
});

const messagePairWhere = (a, b) => ({
  [Op.or]: [
    { senderId: a, receiverId: b },
    { senderId: b, receiverId: a },
  ],
});

const assertUserExists = async (userId) => {
  const user = await User.findByPk(userId, { attributes: ['id', 'accountStatus'] });
  if (!user) throw AppError.notFound('User not found');
  return user;
};

const findRequests = (a, b) => MessageRequest.findAll({ where: requestPairWhere(a, b) });

// Enforce block state and message-request acceptance before a write.
const assertCanSend = async (senderId, receiverId) => {
  const block = await UserBlock.findOne({ where: blockPairWhere(senderId, receiverId) });
  if (block) throw AppError.forbidden('You cannot message this user');

  const requests = await findRequests(senderId, receiverId);
  const incoming = requests.find((r) => sameUser(r.requesterId, receiverId) && sameUser(r.recipientId, senderId));
  const outgoing = requests.find((r) => sameUser(r.requesterId, senderId) && sameUser(r.recipientId, receiverId));

  if (incoming?.status === 'pending') throw AppError.forbidden('Accept the message request before replying');
  if (incoming?.status === 'rejected' || outgoing?.status === 'rejected') {
    throw AppError.forbidden('This message request was rejected');
  }
  return requests;
};

// The first message in a brand-new conversation opens a pending request for the recipient.
// Existing conversations (with history) stay accepted so seeded/legacy chats keep working.
const openRequestIfNew = async (senderId, receiverId, existingRequests) => {
  if (existingRequests.length) return;
  const prior = await PersonalMessage.findOne({
    where: messagePairWhere(senderId, receiverId),
    attributes: ['id'],
  });
  if (prior) return;
  await MessageRequest.create({ requesterId: senderId, recipientId: receiverId, status: 'pending' });
};

exports.sendMessage = async (senderId, receiverId, messageBody) => {
  if (sameUser(senderId, receiverId)) {
    throw AppError.badRequest('You cannot send a message to yourself');
  }

  const receiver = await User.findOne({
    where: { id: receiverId, accountStatus: 'active' },
  });
  if (!receiver) throw AppError.notFound('Receiver not found or inactive');

  const requests = await assertCanSend(senderId, receiverId);
  await openRequestIfNew(senderId, receiverId, requests);

  return PersonalMessage.create({
    senderId,
    receiverId,
    messageBody,
  });
};

exports.getConversation = async (currentUserId, otherUserId, page) => {
  await assertUserExists(otherUserId);

  return paginate(PersonalMessage, {
    where: messagePairWhere(currentUserId, otherUserId),
    attributes: ['id', 'senderId', 'receiverId', 'messageBody', 'sentAt'],
  }, page);
};

// Inbox: one row per conversation partner that has at least one message.
exports.listConversations = async (currentUserId, page) => {
  const replacements = { userId: currentUserId, limit: page.limit, offset: page.offset };

  const [{ total }] = await sequelize.query(
    `SELECT COUNT(DISTINCT CASE WHEN sender_id = :userId THEN receiver_id ELSE sender_id END) AS total
       FROM personal_messages
      WHERE sender_id = :userId OR receiver_id = :userId`,
    { replacements, type: QueryTypes.SELECT },
  );

  const rows = await sequelize.query(
    `SELECT t.other_user_id AS partner_id,
            u.username,
            u.display_name,
            u.avatar_url,
            m.message_id,
            m.sender_id,
            m.receiver_id,
            m.message_body,
            m.sent_at
       FROM (
         SELECT CASE WHEN sender_id = :userId THEN receiver_id ELSE sender_id END AS other_user_id,
                MAX(message_id) AS last_message_id
           FROM personal_messages
          WHERE sender_id = :userId OR receiver_id = :userId
          GROUP BY other_user_id
       ) t
       JOIN personal_messages m ON m.message_id = t.last_message_id
       JOIN users u ON u.user_id = t.other_user_id
      ORDER BY m.sent_at DESC, m.message_id DESC
      LIMIT :limit OFFSET :offset`,
    { replacements, type: QueryTypes.SELECT },
  );

  const conversations = rows.map((row) => ({
    partner: {
      id: Number(row.partner_id),
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
    },
    lastMessage: {
      id: Number(row.message_id),
      senderId: Number(row.sender_id),
      receiverId: Number(row.receiver_id),
      messageBody: row.message_body,
      sentAt: row.sent_at,
    },
  }));

  const count = Number(total || 0);
  return {
    rows: conversations,
    meta: {
      page: page.page,
      limit: page.limit,
      total: count,
      hasMore: page.offset + conversations.length < count,
    },
  };
};

// Returns the persisted relationship state for the chat header/banners.
exports.getConversationState = async (currentUserId, otherUserId) => {
  await assertUserExists(otherUserId);

  const [blocks, requests, openReport] = await Promise.all([
    UserBlock.findAll({ where: blockPairWhere(currentUserId, otherUserId) }),
    findRequests(currentUserId, otherUserId),
    Report.findOne({
      where: {
        reporterId: currentUserId,
        targetType: 'user',
        targetId: otherUserId,
        status: { [Op.in]: ['open', 'reviewing'] },
      },
      attributes: ['id'],
    }),
  ]);

  const blockedByMe = blocks.some((b) => sameUser(b.blockerId, currentUserId));
  const blockedByThem = blocks.some((b) => sameUser(b.blockerId, otherUserId));
  const accepted = requests.some((r) => r.status === 'accepted');
  const incoming = requests.find((r) => sameUser(r.requesterId, otherUserId) && sameUser(r.recipientId, currentUserId));
  const outgoing = requests.find((r) => sameUser(r.requesterId, currentUserId) && sameUser(r.recipientId, otherUserId));

  let status = 'accepted';
  if (blockedByMe || blockedByThem) status = 'blocked';
  else if (accepted) status = 'accepted';
  else if (incoming?.status === 'pending') status = 'pending';
  else if (outgoing?.status === 'pending') status = 'accepted';
  else if (incoming?.status === 'rejected' || outgoing?.status === 'rejected') status = 'rejected';

  return {
    status,
    blockedByMe,
    blockedByThem,
    incomingRequest: incoming?.status === 'pending',
    outgoingRequest: outgoing?.status === 'pending',
    reportedByMe: Boolean(openReport),
    canSend: status === 'accepted',
  };
};

exports.blockUser = async (currentUserId, otherUserId) => {
  if (sameUser(currentUserId, otherUserId)) throw AppError.badRequest('You cannot block yourself');
  await assertUserExists(otherUserId);
  await UserBlock.findOrCreate({
    where: { blockerId: currentUserId, blockedUserId: otherUserId },
  });
  return exports.getConversationState(currentUserId, otherUserId);
};

exports.unblockUser = async (currentUserId, otherUserId) => {
  await UserBlock.destroy({
    where: { blockerId: currentUserId, blockedUserId: otherUserId },
  });
  return exports.getConversationState(currentUserId, otherUserId);
};

exports.respondToRequest = async (currentUserId, otherUserId, action) => {
  await assertUserExists(otherUserId);

  // Only the recipient can accept/reject an incoming request. Accepting also
  // revives a previously rejected request when the recipient changes their mind.
  const incoming = await MessageRequest.findAll({
    where: {
      requesterId: otherUserId,
      recipientId: currentUserId,
      status: { [Op.in]: ['pending', 'rejected'] },
    },
  });
  if (incoming.length) {
    await MessageRequest.update(
      { status: action === 'accept' ? 'accepted' : 'rejected' },
      { where: { id: incoming.map((r) => r.id) } },
    );
  }

  return exports.getConversationState(currentUserId, otherUserId);
};
