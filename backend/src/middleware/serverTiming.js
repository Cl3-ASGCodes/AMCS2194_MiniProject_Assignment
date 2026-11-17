// Adds `Server-Timing: app;dur=<ms>` so the response-time target can be measured per request.
module.exports = (req, res, next) => {
  const start = process.hrtime.bigint();
  const writeHead = res.writeHead;
  res.writeHead = function patched(...args) {
    if (!res.headersSent) res.setHeader('Server-Timing', `app;dur=${(Number(process.hrtime.bigint() - start) / 1e6).toFixed(2)}`);
    return writeHead.apply(this, args);
  };
  next();
};
