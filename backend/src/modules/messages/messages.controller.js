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