import { api } from "./api.js";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

export const migrationService = {
  async getStatus() {
    const { data } = await api.get("/migrations/status");
    return data;
  },

  async start(type, filters = null) {
    const payload = filters ? { type, filters } : { type };
    const { data } = await api.post("/migrations/start", payload);
    return data;
  },

  async stop(jobId) {
    const { data } = await api.post(`/migrations/${jobId}/stop`);
    return data;
  },

  async retryFailed(type) {
    const { data } = await api.post("/migrations/retry-failed", { type });
    return data;
  },

  createProgressStream() {
    return new EventSource(`${API_BASE_URL}/migrations/stream`, {
      withCredentials: true,
    });
  },
};
