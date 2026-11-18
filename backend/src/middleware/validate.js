// Usage: validate(z.object({ body: z.object({...}), query: ..., params: ... }))
module.exports = (schema) => (req, res, next) => {
  const r = schema.safeParse({ body: req.body, query: req.query, params: req.params });
  if (!r.success) {
    return res.status(400).json({
      error: { code: 'VALIDATION', message: 'Invalid request', details: r.error.issues, requestId: req.id },
    });
  }
  if (r.data.body !== undefined) req.body = r.data.body;
  req.validated = { query: r.data.query, params: r.data.params };
  next();
};
