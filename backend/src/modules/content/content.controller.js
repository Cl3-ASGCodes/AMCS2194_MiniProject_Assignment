const service = require('./content.service');
const ser = require('./content.serializer');

exports.create = async (req, res) => {
  const content = await service.createContent(req, req.user, req.body);
  res.status(201).json({ data: await ser.summary(content) });
};

exports.addChapter = async (req, res) => {
  const ch = await service.addChapter(req, req.user, Number(req.params.contentId), req.body);
  res.status(201).json({ data: { id: ch.id, chapterNumber: ch.chapterNumber } });
};

exports.list = async (req, res) => {
  const { rows, count, page, limit } = await service.listContent(req.query, req.user);
  res.json({
    data: await Promise.all(rows.map(ser.summary)),
    meta: { page, limit, total: count },
  });
};

exports.library = async (req, res) => {
  const { rows, count, page, limit } = await service.listLibrary(req.query, req.user);
  res.json({
    data: await Promise.all(rows.map(ser.summary)),
    meta: { page, limit, total: count },
  });
};

exports.facets = async (req, res) => {
  res.json({ data: await service.getFacets() });
};

exports.metadata = async (req, res) => {
  const content = await service.getMetadata(Number(req.params.contentId), req.user);
  res.json({ data: await ser.summary(content) });
};

exports.toc = async (req, res) => {
  const { content, chapters } = await service.getTOC(Number(req.params.contentId), req.user);
  res.json({ data: await ser.toc(content, chapters) });
};

exports.chapter = async (req, res) => {
  const { chapter, prev, next } = await service.getChapter(
    Number(req.params.contentId), Number(req.params.chapterNumber), req.user
  );
  res.json({ data: await ser.chapter(chapter, prev, next) });
};

exports.update = async (req, res) => {
  const content = await service.updateContent(req, req.user, Number(req.params.contentId), req.body);
  res.json({ data: await ser.summary(content) });
};

exports.updateChapter = async (req, res) => {
  const ch = await service.updateChapter(
    req, req.user, Number(req.params.contentId), Number(req.params.chapterNumber), req.body
  );
  res.json({ data: { id: ch.id, chapterNumber: ch.chapterNumber } });
};

exports.remove = async (req, res) => {
  await service.deleteContent(req, req.user, Number(req.params.contentId));
  res.status(204).end();
};

exports.removeChapter = async (req, res) => {
  await service.deleteChapter(req, req.user, Number(req.params.contentId), Number(req.params.chapterNumber));
  res.status(204).end();
};