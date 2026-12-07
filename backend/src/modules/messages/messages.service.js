const { PersonalMessage, User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const { Op } = require('sequelize');
const AppError = require('../../utils/AppError');

exports.sendMessage = async (senderId, receiverId, messageBody) => {
  if (senderId === receiverId) {
    throw AppError.badRequest('You cannot send a message to yourself');
  }

  // Ensure the receiver exists and is active
  const receiver = await User.findOne({ 
    where: { id: receiverId, accountStatus: 'active' } 
  });
  if (!receiver) throw AppError.notFound('Receiver not found or inactive');

  return PersonalMessage.create({
    senderId,
    receiverId,
    messageBody,
  });
};

exports.getConversation = async (currentUserId, otherUserId, page) => {
  // Ensure the other user exists
  const otherUser = await User.findByPk(otherUserId, { attributes: ['id'] });
  if (!otherUser) throw AppError.notFound('User not found');

  // Fetch messages where (A sent to B) OR (B sent to A)
  const where = {
    [Op.or]: [
      { senderId: currentUserId, receiverId: otherUserId },
      { senderId: otherUserId, receiverId: currentUserId },
    ],
  };

  return paginate(PersonalMessage, { 
    where,
    attributes: ['id', 'senderId', 'receiverId', 'messageBody', 'sentAt']
  }, page);
};