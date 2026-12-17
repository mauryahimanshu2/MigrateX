import { api } from "./api.js";

export const oauthService = {
  async getStatus() {
    const { data } = await api.get("/oauth/status");
    return data;
  },

  async getMicrosoftAuthUrl() {
    const { data } = await api.get("/oauth/microsoft/url");
    return data;
  },

  async getMicrosoftCounts() {
    const { data } = await api.get("/oauth/microsoft/counts");
    return data;
  },

  async getMicrosoftFolders() {
    const { data } = await api.get("/oauth/microsoft/folders");
    return data;
  },

  async previewMicrosoftCount(type, filters) {
    const { data } = await api.post("/oauth/microsoft/preview-count", {
      type,
      filters,
    });
    return data;
  },

  async disconnectMicrosoft() {
    const { data } = await api.delete("/oauth/microsoft/disconnect");
    return data;
  },

  async getGoogleAuthUrl() {
    const { data } = await api.get("/oauth/google/url");
    return data;
  },

  async disconnectGoogle() {
    const { data } = await api.delete("/oauth/google/disconnect");
    return data;
  },
};
