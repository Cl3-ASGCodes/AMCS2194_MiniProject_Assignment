import api from './client';

const unwrap = (promise) => promise.then((response) => response.data);

const paymentHeaders = (options = {}) => {
  const headers = {};
  if (process.env.NODE_ENV !== 'production' && options.failPayment) headers['X-Mock-Payment'] = 'fail';
  return headers;
};

const withPaymentHeaders = (options = {}) => (Object.keys(paymentHeaders(options)).length ? { headers: paymentHeaders(options) } : {});

const get = (path, params = {}, options = {}) => unwrap(api.get(path, { ...options, params }));

const getOptional = (path, options = {}) => (
  Object.keys(options).length ? unwrap(api.get(path, options)) : unwrap(api.get(path))
);

export const dev = {
  token: (role) => unwrap(api.post('/dev/token', { role })),
};

export const auth = {
  login: (body) => unwrap(api.post('/auth/login', body)),
  register: (body) => unwrap(api.post('/auth/register', body)),
  forgotPassword: (body) => unwrap(api.post('/auth/forgot-password', body)),
  resetPassword: (body) => unwrap(api.post('/auth/reset-password', body)),
  verifyEmail: (body) => unwrap(api.post('/auth/verify-email', body)),
  resendVerification: () => unwrap(api.post('/auth/resend-verification', {})),
  changePassword: (body) => unwrap(api.post('/auth/change-password', body)),
  logoutAll: () => unwrap(api.post('/auth/logout-all')),
};

export const users = {
  getByUsername: (username, options = {}) => getOptional(`/users/${encodeURIComponent(username)}`, options),
  updateMe: (body) => unwrap(api.patch('/users/me', body)),
  updateAvatar: (body) => unwrap(api.put('/users/me/avatar', body)),
  updateSettings: (body) => unwrap(api.patch('/users/me/settings', body)),
  changePassword: (body) => auth.changePassword(body),
  deleteAccount: (body) => unwrap(api.delete('/users/me', { data: body })),
  becomeCreator: (options = {}) => unwrap(api.post('/users/me/creator', {}, options)),
};

export const uploads = {
  presign: (body) => unwrap(api.post('/uploads/presign', body)),
  // Presigned storage URLs are cross-origin and authenticate via the signature
  // in the URL, so send no cookies and no Authorization header.
  upload: ({ uploadUrl, headers = {}, file }) => api.put(uploadUrl, file, { headers, withCredentials: false }),
};

export const notifications = {
  unreadCount: (options = {}) => getOptional('/notifications/unread-count', options),
  list: (params = {}, options = {}) => get('/notifications', params, options),
  markRead: (body = {}) => unwrap(api.post('/notifications/read', body)),
  registerDeviceToken: (body) => unwrap(api.post('/notifications/device-tokens', body)),
  unregisterDeviceToken: (body) => unwrap(api.delete('/notifications/device-tokens', { data: body })),
};

export const tiers = {
  list: (params = {}, options = {}) => get('/tiers', params, options),
  access: (id, options = {}) => getOptional(`/tiers/${id}/access`, options),
  create: (body) => unwrap(api.post('/tiers', body)),
  update: (id, body) => unwrap(api.put(`/tiers/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/tiers/${id}`)),
};

export const subscriptions = {
  create: (body, options = {}) => unwrap(api.post('/subscriptions', body, withPaymentHeaders(options))),
  mine: (params = {}, options = {}) => get('/subscriptions/me', params, options),
  cancel: (id) => unwrap(api.patch(`/subscriptions/${id}/cancel`)),
};

export const items = {
  list: (params = {}, options = {}) => get('/items', params, options),
  get: (id, options = {}) => getOptional(`/items/${encodeURIComponent(id)}`, options),
  create: (body) => unwrap(api.post('/items', body)),
  update: (id, body) => unwrap(api.put(`/items/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/items/${id}`)),
};

export const purchases = {
  create: (body, options = {}) => unwrap(api.post('/purchases', body, withPaymentHeaders(options))),
  quote: (params = {}, options = {}) => get('/purchases/quote', params, options),
  mine: (params = {}, options = {}) => get('/purchases/me', params, options),
};

export const payments = {
  stripeConfig: (options = {}) => getOptional('/payments/stripe/config', options),
  createStripeConnectOnboard: (body) => unwrap(api.post('/payments/stripe/connect/onboard', body)),
  createStripeTipCheckout: (body) => unwrap(api.post('/payments/stripe/checkout/tip', body)),
};

export const tips = {
  create: (body, options = {}) => unwrap(api.post('/tips', body, withPaymentHeaders(options))),
};

export const posts = {
  list: (params = {}, options = {}) => get('/posts', params, options),
  get: (id, options = {}) => getOptional(`/posts/${id}`, options),
  create: (body) => unwrap(api.post('/posts', body)),
  translate: (id, body) => unwrap(api.post(`/posts/${id}/translate`, body)),
  update: (id, body) => unwrap(api.put(`/posts/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/posts/${id}`)),
};

export const feed = {
  list: (params = {}, options = {}) => get('/feed', params, options),
};

export const forum = {
  listCategories: (params = {}, options = {}) => get('/forum/categories', params, options),
  createCategory: (body) => unwrap(api.post('/forum/categories', body)),
  updateCategory: (id, body) => unwrap(api.put(`/forum/categories/${id}`, body)),
  leaveCategory: (id, confirm = false) => unwrap(api.post(`/forum/categories/${id}/leave`, { confirm })),
  deleteCategory: (id, confirm = true) => unwrap(api.delete(`/forum/categories/${id}`, { data: { confirm } })),
  assignModerator: (id, userId) => unwrap(api.post(`/forum/categories/${id}/moderators`, { userId })),
  revokeModerator: (id, userId) => unwrap(api.delete(`/forum/categories/${id}/moderators/${userId}`)),
  listThreads: (params = {}, options = {}) => get('/forum/threads', params, options),
  createThread: (body) => unwrap(api.post('/forum/threads', body)),
  getThread: (id, options = {}) => getOptional(`/forum/threads/${id}`, options),
  updateThread: (id, body) => unwrap(api.put(`/forum/threads/${id}`, body)),
  moderateThread: (id, body) => unwrap(api.patch(`/forum/threads/${id}/moderate`, body)),
  removeThread: (id) => unwrap(api.delete(`/forum/threads/${id}`)),
  listReplies: (threadId, params = {}, options = {}) => get(`/forum/threads/${threadId}/replies`, params, options),
  createReply: (threadId, body) => unwrap(api.post(`/forum/threads/${threadId}/replies`, body)),
  removeReply: (threadId, replyId) => unwrap(api.delete(`/forum/threads/${threadId}/replies/${replyId}`)),
};

export const creators = {
  access: (creatorId, options = {}) => get(`/creators/${creatorId}/access`, {}, options),
  posts: (creatorId, params = {}, options = {}) => get(`/creators/${creatorId}/posts`, params, options),
};

export const engagement = {
  comments: (params = {}, options = {}) => get('/comments', params, options),
  createComment: (body) => unwrap(api.post('/comments', body)),
  removeComment: (id) => unwrap(api.delete(`/comments/${id}`)),
  like: (body) => unwrap(api.put('/likes', body)),
  unlike: (body) => unwrap(api.delete('/likes', { data: body })),
  follow: (userId) => unwrap(api.put(`/follows/${userId}`)),
  unfollow: (userId) => unwrap(api.delete(`/follows/${userId}`)),
  share: (postId, body = {}) => unwrap(api.post(`/posts/${postId}/share`, body)),
};

export const creatorDashboard = {
  overview: (params = {}, options = {}) => get('/creator/dashboard/overview', params, options),
  supporters: (params = {}, options = {}) => get('/creator/dashboard/supporters', params, options),
  income: (params = {}, options = {}) => get('/creator/dashboard/income', params, options),
  activity: (params = {}, options = {}) => get('/creator/dashboard/activity', params, options),
};

export const admin = {
  dashboardOverview: (params = {}, options = {}) => get('/admin/dashboard/overview', params, options),
  dashboardAds: (params = {}, options = {}) => get('/admin/dashboard/ads/performance', params, options),
  dashboardReports: (params = {}, options = {}) => get('/admin/dashboard/reports', params, options),
  dashboardErrors: (params = {}, options = {}) => get('/admin/dashboard/errors', params, options),
  listAds: (params = {}, options = {}) => get('/admin/ads', params, options),
  getAd: (id, options = {}) => getOptional(`/admin/ads/${id}`, options),
  createAd: (body) => unwrap(api.post('/admin/ads', body)),
  updateAd: (id, body) => unwrap(api.put(`/admin/ads/${id}`, body)),
  removeAd: (id) => unwrap(api.delete(`/admin/ads/${id}`)),
  listUsers: (params = {}, options = {}) => get('/admin/users', params, options),
  setUserStatus: (id, accountStatus) => unwrap(api.patch(`/admin/users/${id}/status`, { accountStatus })),
  listUserRoles: (id, options = {}) => getOptional(`/admin/users/${id}/roles`, options),
  grantUserRole: (id, body) => unwrap(api.post(`/admin/users/${id}/roles`, body)),
  revokeUserRole: (id, body) => unwrap(api.delete(`/admin/users/${id}/roles`, { data: body })),
};

export const reports = {
  create: (body) => unwrap(api.post('/reports', body)),
  list: (params = {}, options = {}) => get('/reports', params, options),
  listMine: (params = {}, options = {}) => get('/reports/mine', params, options),
  get: (id, options = {}) => getOptional(`/reports/${id}`, options),
  update: (id, body) => unwrap(api.patch(`/reports/${id}`, body)),
  action: (id, body) => unwrap(api.post(`/reports/${id}/action`, body)),
  remove: (id) => unwrap(api.delete(`/reports/${id}`)),
};

export const moderation = {
  preserveEvidence: (id, body = {}) => unwrap(api.post(`/moderation/reports/${id}/evidence`, body)),
  listViolations: (params = {}, options = {}) => get('/moderation/violations', params, options),
  myViolations: (options = {}) => getOptional('/moderation/violations/me', options),
  listLegalCases: (params = {}, options = {}) => get('/moderation/legal-cases', params, options),
  createLegalCase: (body) => unwrap(api.post('/moderation/legal-cases', body)),
  exportLegalCase: (id, format = 'json') => api.get(`/moderation/legal-cases/${id}/export`, {
    params: { format },
    responseType: 'blob',
  }).then((response) => response.data),
  moderatePost: (id, body) => unwrap(api.patch(`/moderation/posts/${id}`, body)),
  listModerators: (options = {}) => getOptional('/moderation/moderators', options),
};

export const ads = {
  listActive: (params = {}, options = {}) => get('/ads/active', params, options),
  recordEvent: (id, eventType, options = {}) => unwrap(api.post(`/ads/${id}/events`, { eventType }, options)),
};

export const skins = {
  list: (params = {}, options = {}) => get('/skins', params, options),
  apply: (itemId) => unwrap(api.put('/users/me/skin', { itemId })),
  reset: () => unwrap(api.delete('/users/me/skin')),
};

export const messages = {
  conversations: (params = {}) => get('/messages', params),
  list: (userId, params = {}) => get(`/messages/${userId}`, params),
  send: (userId, messageBody) => unwrap(api.post(`/messages/${userId}`, { messageBody })),
  state: (userId) => unwrap(api.get(`/messages/${userId}/state`)),
  block: (userId) => unwrap(api.post(`/messages/${userId}/block`)),
  unblock: (userId) => unwrap(api.delete(`/messages/${userId}/block`)),
  respond: (userId, action) => unwrap(api.post(`/messages/${userId}/request`, { action })),
};
