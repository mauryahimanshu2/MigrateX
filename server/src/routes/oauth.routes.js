import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  disconnectGoogle,
  disconnectMicrosoft,
  getGoogleAuthUrl,
  getMicrosoftAuthUrl,
  getMicrosoftCounts,
  getMicrosoftFolders,
  getOAuthStatus,
  googleOAuthCallback,
  microsoftOAuthCallback,
  previewMicrosoftFilteredCount,
} from "../controllers/oauth.controller.js";

const router = Router();

// Connection status for all providers (Outlook + Google)
router.get("/status", requireAuth, getOAuthStatus);

// Microsoft Outlook OAuth 2.0
router.get("/microsoft/url", requireAuth, getMicrosoftAuthUrl);
router.get("/microsoft/callback", microsoftOAuthCallback);
router.get("/microsoft/counts", requireAuth, getMicrosoftCounts);
router.get("/microsoft/folders", requireAuth, getMicrosoftFolders);
router.post("/microsoft/preview-count", requireAuth, previewMicrosoftFilteredCount);
router.delete("/microsoft/disconnect", requireAuth, disconnectMicrosoft);

// Google Workspace OAuth 2.0
router.get("/google/url", requireAuth, getGoogleAuthUrl);
router.get("/google/callback", googleOAuthCallback);
router.delete("/google/disconnect", requireAuth, disconnectGoogle);

export default router;
