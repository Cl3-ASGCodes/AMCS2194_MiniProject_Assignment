// Lightweight route registry -> OpenAPI 3 JSON, built from the zod schemas the routes already use.
const { zodToJsonSchema } = require('zod-to-json-schema');

const routes = [];

// register({ method:'post', path:'/uploads/presign', tag:'uploads', summary:'...', auth:true, request: schema.presign })
const register = (r) => { routes.push(r); };

const js = (schema) => zodToJsonSchema(schema, { target: 'openApi3', effectStrategy: 'input', $refStrategy: 'none' });

const paramsFrom = (obj, where) => {
  const shape = obj?.shape || obj?._def?.shape?.();
  if (!shape) return [];
  return Object.entries(shape).map(([name, field]) => ({
    name, in: where, required: where === 'path' || !field.isOptional(), schema: js(field),
  }));
};

const build = () => {
  const paths = {};
  for (const r of routes) {
    const shape = r.request?.shape || {};
    const item = {
      tags: [r.tag || 'misc'], summary: r.summary,
      ...(r.auth && { security: [{ bearerAuth: [] }] }),
      parameters: [...paramsFrom(shape.params, 'path'), ...paramsFrom(shape.query, 'query')],
      ...(shape.body && { requestBody: { required: true, content: { 'application/json': { schema: js(shape.body) } } } }),
      responses: r.responses || { 200: { description: 'OK' } },
    };
    const p = r.path.replace(/:(\w+)/g, '{$1}');
    (paths[p] ||= {})[r.method.toLowerCase()] = item;
  }
  return {
    openapi: '3.0.3',
    info: { title: 'ACG Platform API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    paths,
  };
};

module.exports = { register, build };
