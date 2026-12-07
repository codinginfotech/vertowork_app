import axios from 'axios';
import { API_BASE_URL } from '../config/env';
import { useAuthStore } from '../store/authStore';
import { isTokenExpired, notifySessionExpired } from '../utils/session';

export { isTokenExpired };

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// ──────────────────────────────────────────────
// REQUEST INTERCEPTOR — attach JWT token
// ──────────────────────────────────────────────
axiosInstance.interceptors.request.use(
  async config => {
    try {
      const token = useAuthStore.getState().token;
      if (token) {
        config.headers = config.headers || {};
        // set header in a safe, cross-platform way
        // axios headers can be a plain object in RN environment
        (config.headers as any)['Authorization'] = `Bearer ${token}`;
      }
    } catch (err) {
      if (__DEV__) console.warn('[axiosInstance] Failed to read token from store:', err);
    }

    // Force the website backend host so the app does not use stale local overrides.
    config.baseURL = config.baseURL || API_BASE_URL;
    if (__DEV__) console.log('[axiosInstance] baseURL:', config.baseURL);

    return config;
  },
  error => {
    return Promise.reject(error);
  },
);

// ──────────────────────────────────────────────
// RESPONSE INTERCEPTOR — handle errors globally
// ──────────────────────────────────────────────
axiosInstance.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config;
    const requestUrl = originalRequest?.url || originalRequest?.baseURL || '<unknown>';

    // Log errors in dev builds only, and never the response body (it can
    // carry personal data).
    if (__DEV__) {
      if (!error.response) {
        console.warn('[axiosInstance] Network or no-response error:', error.message, {
          code: error.code,
          request: requestUrl,
        });
      } else {
        console.warn('[axiosInstance] HTTP error:', {
          url: requestUrl,
          method: originalRequest?.method,
          status: error.response.status,
        });
      }
    }

    // A 401 from ONE endpoint does not mean the session is dead. Some routes
    // reject for their own reasons (role checks, or routes that only accept a
    // NextAuth cookie), and blowing away a valid login over that logged users
    // out mid-session. Only sign out when the stored token has actually expired.
    if (error.response?.status === 401) {
      if (__DEV__) console.warn('[axiosInstance] Received 401 for:', requestUrl);

      const isAuthFlow = /^\/api\/auth\//i.test(requestUrl);
      if (!isAuthFlow && !originalRequest?._retry) {
        if (originalRequest) originalRequest._retry = true;
        const token = useAuthStore.getState().token;
        if (isTokenExpired(token)) {
          if (__DEV__) console.warn('[axiosInstance] Token is expired — clearing session.');
          try {
            await useAuthStore.getState().clearAuth();
            notifySessionExpired();
          } catch (storageErr) {
            if (__DEV__) console.warn('[axiosInstance] Failed to clear auth state:', storageErr);
          }
        } else if (__DEV__) {
          console.warn(
            '[axiosInstance] Token still valid — keeping session despite 401 from',
            requestUrl,
          );
        }
      }
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'An unexpected error occurred';

    return Promise.reject({
      status: error.response?.status,
      message,
      data: error.response?.data,
    });
  },
);

export default axiosInstance;
