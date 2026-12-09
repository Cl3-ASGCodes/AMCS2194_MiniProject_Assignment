const service = require('./messages.service');

exports.send = async (req, res) => {
  const { receiverId } = req.validated.params;
  const { messageBody } = req.body;

  const message = await service.sendMessage(req.user.id, Number(receiverId), messageBody);
  res.status(201).json({ data: message });
};

exports.list = async (req, res) => {
  const { userId } = req.validated.params;

  const result = await service.getConversation(req.user.id, Number(userId), req.page);
  res.json(result);
};

exports.listConversations = async (req, res) => {
  const result = await service.listConversations(req.user.id, req.page);
  res.json(result);
};

exports.state = async (req, res) => {
  const { userId } = req.validated.params;
  const state = await service.getConversationState(req.user.id, Number(userId));
  res.json({ data: state });
};

exports.block = async (req, res) => {
  const { userId } = req.validated.params;
  const state = await service.blockUser(req.user.id, Number(userId));
  res.json({ data: state });
};

exports.unblock = async (req, res) => {
  const { userId } = req.validated.params;
  const state = await service.unblockUser(req.user.id, Number(userId));
  res.json({ data: state });
};

exports.respond = async (req, res) => {
  const { userId } = req.validated.params;
  const { action } = req.body;
  const state = await service.respondToRequest(req.user.id, Number(userId), action);
  res.json({ data: state });
};
