import { api, setStoredAccessToken } from "./api.js";

export const authService = {
  async signup({ name, email, password }) {
    const { data } = await api.post("/auth/signup", { name, email, password });
    return data;
  },

  async verifyEmail({ email, otp }) {
    const { data } = await api.post("/auth/verify-email", { email, otp });
    return data;
  },

  async resendOtp({ email }) {
    const { data } = await api.post("/auth/resend-otp", { email });
    return data;
  },

  async loginWithPassword({ email, password }) {
    const { data } = await api.post("/auth/login", { email, password });
    if (data?.accessToken) {
      setStoredAccessToken(data.accessToken);
    }
    return data;
  },

  async requestLoginOtp({ email }) {
    const { data } = await api.post("/auth/login-otp/request", { email });
    return data;
  },

  async verifyLoginOtp({ email, otp }) {
    const { data } = await api.post("/auth/login-otp/verify", { email, otp });
    if (data?.accessToken) {
      setStoredAccessToken(data.accessToken);
    }
    return data;
  },

  async forgotPassword({ email }) {
    const { data } = await api.post("/auth/forgot-password", { email });
    return data;
  },

  async resetPassword({ email, otp, newPassword }) {
    const { data } = await api.post("/auth/reset-password", {
      email,
      otp,
      newPassword,
    });
    return data;
  },

  async getMe() {
    const { data } = await api.get("/auth/me");
    return data;
  },

  async logout() {
    try {
      const { data } = await api.post("/auth/logout");
      return data;
    } finally {
      setStoredAccessToken(null);
    }
  },
};
