const service = require('./uploads.service');

exports.presign = async (req, res) => {
  const data = await service.createPresign(req.user, req.body, req.get('origin'));
  res.status(201).json({ data });
};
