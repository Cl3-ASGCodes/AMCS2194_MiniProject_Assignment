import axios from 'axios';

// Same-origin by default: the CRA dev proxy / nginx forward /api and /socket.io to the backend.
const api = axios.create({ baseURL: process.env.REACT_APP_API_URL || '/api/v1', withCredentials: true });

// The access token lives in memory only (never localStorage). The refresh token is an httpOnly cookie the
// browser sends by itself, so a page reload restores the session through POST /auth/refresh.
let accessToken = null;
let onAuthLost = () => {};
let refreshing = null;
let devBypass = false;

export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const setAuthLostHandler = (fn) => { onAuthLost = fn; };
export const setDevBypass = (enabled) => {
  devBypass = Boolean(enabled) && process.env.NODE_ENV !== 'production';
};

api.interceptors.request.use((cfg) => {
  // Absolute URLs point at storage (presigned S3/RustFS uploads), not our API.
  // Never leak the app token or dev header to a third-party origin.
  const external = /^https?:\/\//i.test(cfg.url || '');
  if (!external) {
    if (accessToken) cfg.headers.Authorization = `Bearer ${accessToken}`;
    if (devBypass) cfg.headers['X-Dev-Bypass'] = '1';
  }
  return cfg;
});

// One refresh at a time: React StrictMode runs effects twice in development, and two parallel refreshes
// would trip the backend's token-reuse detection and sign the user out.
export const refreshSession = () => {
  if (!refreshing) {
    refreshing = axios
      .post(`${api.defaults.baseURL}/auth/refresh`, null, { withCredentials: true })
      .then((r) => { accessToken = r.data.data.accessToken; return r.data.data; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
};

const NO_RETRY = /^\/auth\/(login|register|refresh|forgot-password|reset-password|verify-email)/;

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const { config, response } = err;
    if (response?.status === 401 && config && !config._retried && !NO_RETRY.test(config.url || '')) {
      config._retried = true;
      try {
        await refreshSession();
        return api(config); // replay the request with the new token
      } catch (_) {
        accessToken = null;
        onAuthLost();
      }
    }
    return Promise.reject(err);
  },
);

// Backend errors look like { error: { code, message, details? } }
export const errorMessage = (err) => err?.response?.data?.error?.message || err?.message || 'Something went wrong';
export const errorCode = (err) => err?.response?.data?.error?.code;
export const fieldErrors = (err) => {
  const out = {};
  (err?.response?.data?.error?.details || []).forEach((d) => {
    const key = d.path[d.path.length - 1];
    if (key !== undefined && !out[key]) out[key] = d.message;
  });
  return out;
};

export default api;
