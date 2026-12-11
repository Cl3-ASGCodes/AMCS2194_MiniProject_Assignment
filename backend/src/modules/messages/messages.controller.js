const service = require('./messages.service');
const { resolveUserId } = require('../users/userTag');

const otherId = async (req, key) => resolveUserId(req.validated.params[key], req.user.id);

exports.send = async (req, res) => {
  const { messageBody } = req.body;
  const receiverId = await otherId(req, 'receiverId');
  const message = await service.sendMessage(req.user.id, receiverId, messageBody);
  res.status(201).json({ data: message });
};

exports.list = async (req, res) => {
  const userId = await otherId(req, 'userId');
  const result = await service.getConversation(req.user.id, userId, req.page);
  res.json(result);
};

exports.listConversations = async (req, res) => {
  const result = await service.listConversations(req.user.id, req.page);
  res.json(result);
};

exports.state = async (req, res) => {
  const userId = await otherId(req, 'userId');
  const state = await service.getConversationState(req.user.id, userId);
  res.json({ data: state });
};

exports.block = async (req, res) => {
  const userId = await otherId(req, 'userId');
  const state = await service.blockUser(req.user.id, userId);
  res.json({ data: state });
};

exports.unblock = async (req, res) => {
  const userId = await otherId(req, 'userId');
  const state = await service.unblockUser(req.user.id, userId);
  res.json({ data: state });
};

exports.respond = async (req, res) => {
  const userId = await otherId(req, 'userId');
  const { action } = req.body;
  const state = await service.respondToRequest(req.user.id, userId, action);
  res.json({ data: state });
};
