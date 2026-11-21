import api from './client';

const unwrap = (promise) => promise.then((response) => response.data);

const paymentHeaders = (options = {}) => {
  const headers = {};
  if (process.env.NODE_ENV !== 'production' && options.failPayment) headers['X-Mock-Payment'] = 'fail';
  return headers;
};

const withPaymentHeaders = (options = {}) => (Object.keys(paymentHeaders(options)).length ? { headers: paymentHeaders(options) } : {});

export const dev = {
  token: (role) => unwrap(api.post('/dev/token', { role })),
};

export const users = {
  getByUsername: (username) => unwrap(api.get(`/users/${encodeURIComponent(username)}`)),
};

export const tiers = {
  list: (params = {}) => unwrap(api.get('/tiers', { params })),
  access: (id) => unwrap(api.get(`/tiers/${id}/access`)),
  create: (body) => unwrap(api.post('/tiers', body)),
  update: (id, body) => unwrap(api.put(`/tiers/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/tiers/${id}`)),
};

export const subscriptions = {
  create: (body, options = {}) => unwrap(api.post('/subscriptions', body, withPaymentHeaders(options))),
  mine: (params = {}) => unwrap(api.get('/subscriptions/me', { params })),
  cancel: (id) => unwrap(api.patch(`/subscriptions/${id}/cancel`)),
};

export const items = {
  list: (params = {}) => unwrap(api.get('/items', { params })),
  create: (body) => unwrap(api.post('/items', body)),
  update: (id, body) => unwrap(api.put(`/items/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/items/${id}`)),
};

export const purchases = {
  create: (body, options = {}) => unwrap(api.post('/purchases', body, withPaymentHeaders(options))),
  quote: (params) => unwrap(api.get('/purchases/quote', { params })),
  mine: (params = {}) => unwrap(api.get('/purchases/me', { params })),
};

export const tips = {
  create: (body, options = {}) => unwrap(api.post('/tips', body, withPaymentHeaders(options))),
};

export const posts = {
  list: (params = {}) => unwrap(api.get('/posts', { params })),
  get: (id) => unwrap(api.get(`/posts/${id}`)),
  create: (body) => unwrap(api.post('/posts', body)),
  update: (id, body) => unwrap(api.put(`/posts/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/posts/${id}`)),
};

export const feed = {
  list: (params = {}) => unwrap(api.get('/feed', { params })),
};

export const forum = {
  listCategories: (params = {}) => unwrap(api.get('/forum/categories', { params })),
  createCategory: (body) => unwrap(api.post('/forum/categories', body)),
  updateCategory: (id, body) => unwrap(api.put(`/forum/categories/${id}`, body)),
  leaveCategory: (id, confirm = false) => unwrap(api.post(`/forum/categories/${id}/leave`, { confirm })),
  deleteCategory: (id, confirm = true) => unwrap(api.delete(`/forum/categories/${id}`, { data: { confirm } })),
  assignModerator: (id, userId) => unwrap(api.post(`/forum/categories/${id}/moderators`, { userId })),
  revokeModerator: (id, userId) => unwrap(api.delete(`/forum/categories/${id}/moderators/${userId}`)),
  listThreads: (params = {}) => unwrap(api.get('/forum/threads', { params })),
  createThread: (body) => unwrap(api.post('/forum/threads', body)),
  getThread: (id) => unwrap(api.get(`/forum/threads/${id}`)),
  updateThread: (id, body) => unwrap(api.put(`/forum/threads/${id}`, body)),
  moderateThread: (id, body) => unwrap(api.patch(`/forum/threads/${id}/moderate`, body)),
  removeThread: (id) => unwrap(api.delete(`/forum/threads/${id}`)),
};

export const admin = {
  dashboardOverview: (params = {}, options = {}) => unwrap(api.get('/admin/dashboard/overview', { ...options, params })),
  dashboardAds: (params = {}, options = {}) => unwrap(api.get('/admin/dashboard/ads/performance', { ...options, params })),
  dashboardReports: (params = {}, options = {}) => unwrap(api.get('/admin/dashboard/reports', { ...options, params })),
  dashboardErrors: (params = {}, options = {}) => unwrap(api.get('/admin/dashboard/errors', { ...options, params })),
  listAds: (params = {}) => unwrap(api.get('/admin/ads', { params })),
  getAd: (id) => unwrap(api.get(`/admin/ads/${id}`)),
  createAd: (body) => unwrap(api.post('/admin/ads', body)),
  updateAd: (id, body) => unwrap(api.put(`/admin/ads/${id}`, body)),
  removeAd: (id) => unwrap(api.delete(`/admin/ads/${id}`)),
  setUserStatus: (id, accountStatus) => unwrap(api.patch(`/admin/users/${id}/status`, { accountStatus })),
  listUserRoles: (id) => unwrap(api.get(`/admin/users/${id}/roles`)),
  grantUserRole: (id, body) => unwrap(api.post(`/admin/users/${id}/roles`, body)),
  revokeUserRole: (id, body) => unwrap(api.delete(`/admin/users/${id}/roles`, { data: body })),
};

export const moderation = {
  createReport: (body) => unwrap(api.post('/moderation/reports', body)),
  listReports: (params = {}) => unwrap(api.get('/moderation/reports', { params })),
  updateReport: (id, body) => unwrap(api.patch(`/moderation/reports/${id}`, body)),
  moderatePost: (id, body) => unwrap(api.patch(`/moderation/posts/${id}`, body)),
  listModerators: () => unwrap(api.get('/moderation/moderators')),
};

export const ads = {
  listActive: (params = {}) => unwrap(api.get('/ads/active', { params })),
  recordEvent: (id, eventType, options = {}) => unwrap(api.post(`/ads/${id}/events`, { eventType }, options)),
};

export const skins = {
  list: (params = {}) => unwrap(api.get('/skins', { params })),
  apply: (itemId) => unwrap(api.put('/users/me/skin', { itemId })),
  reset: () => unwrap(api.delete('/users/me/skin')),
};
