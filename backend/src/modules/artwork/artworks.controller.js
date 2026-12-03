const service = require('./artworks.service');

exports.create = async (req, res) => {
  const artwork = await service.create(req.user, req.body);
  res.status(201).json({ data: artwork });
};

exports.list = async (req, res) => {
  const result = await service.list(req.query, req.page);
  res.json(result);
};

exports.get = async (req, res) => {
  const artwork = await service.getById(req.params.id);
  res.json({ data: artwork });
};

exports.update = async (req, res) => {
  const artwork = await service.update(req.params.id, req.user.id, req.body);
  res.json({ data: artwork });
};

exports.remove = async (req, res) => {
  await service.remove(req.params.id, req.user.id, req.user.role);
  res.status(204).send();
};