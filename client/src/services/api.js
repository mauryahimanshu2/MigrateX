import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

// Keep access token in memory only (not localStorage) to protect against XSS;
// page reloads automatically rehydrate via the httpOnly refresh token cookie.
let inMemoryAccessToken = null;

export function getStoredAccessToken() {
  return inMemoryAccessToken;
}

export function setStoredAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];

function processQueue(error, token = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  failedQueue = [];
}

const AUTH_SKIP_REFRESH_PATHS = [
  "/auth/login",
  "/auth/signup",
  "/auth/verify-email",
  "/auth/resend-otp",
  "/auth/login-otp/request",
  "/auth/login-otp/verify",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/refresh-token",
];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || "";

    const shouldSkip = AUTH_SKIP_REFRESH_PATHS.some((path) =>
      requestUrl.includes(path)
    );

    if (status === 401 && !originalRequest?._retry && !shouldSkip) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          if (newToken) {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
          }
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${API_BASE_URL}/auth/refresh-token`,
          {},
          { withCredentials: true }
        );
        const newAccessToken = data?.accessToken || null;
        setStoredAccessToken(newAccessToken);
        processQueue(null, newAccessToken);
        if (newAccessToken) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        setStoredAccessToken(null);
        processQueue(refreshError, null);
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiError(error) {
  const responseData = error?.response?.data;
  const fieldErrors = {};

  if (Array.isArray(responseData?.errors)) {
    responseData.errors.forEach((item) => {
      if (item.field) {
        fieldErrors[item.field] = item.message;
      }
    });
  }

  return {
    status: error?.response?.status || 0,
    message:
      responseData?.message ||
      error?.message ||
      "Something went wrong. Please try again.",
    fieldErrors,
    requiresVerification: Boolean(responseData?.requiresVerification),
  };
}
