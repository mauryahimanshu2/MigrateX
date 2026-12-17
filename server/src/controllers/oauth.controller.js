import { env } from "../config/env.js";
import { ConnectedAccount } from "../models/connectedAccount.model.js";
import { MigrationJob } from "../models/migrationJob.model.js";
import {
  decryptSecret,
  encryptSecret,
  signOAuthState,
  verifyOAuthState,
} from "../utils/crypto.js";
import {
  buildMicrosoftAuthUrl,
  exchangeMicrosoftCodeForTokens,
  fetchFilteredMicrosoftCount,
  fetchMicrosoftCounts,
  fetchMicrosoftMailFolders,
  fetchMicrosoftProfile,
  isMicrosoftOAuthConfigured,
  MICROSOFT_SCOPES,
} from "../utils/microsoftOAuth.js";
import {
  buildGoogleAuthUrl,
  exchangeGoogleCodeForTokens,
  fetchGoogleProfile,
  GOOGLE_SCOPES,
  isGoogleOAuthConfigured,
} from "../utils/googleOAuth.js";

function formatConnection(account) {
  if (!account) return null;
  return {
    connected: true,
    provider: account.provider,
    email: account.email,
    displayName: account.displayName,
    scopes: account.scopes,
    connectedAt: account.connectedAt,
  };
}

function buildDashboardRedirect(params) {
  const base = `${env.CLIENT_URL.replace(/\/$/, "")}/dashboard`;
  const query = new URLSearchParams(params).toString();
  return `${base}?${query}`;
}

/**
 * GET /api/oauth/status
 * Returns connected Outlook & Google Workspace account metadata for the logged-in user.
 */
export async function getOAuthStatus(req, res, next) {
  try {
    const accounts = await ConnectedAccount.find({ userId: req.user._id });
    const microsoft = accounts.find((a) => a.provider === "microsoft") || null;
    const google = accounts.find((a) => a.provider === "google") || null;

    return res.status(200).json({
      success: true,
      configured: {
        microsoft: isMicrosoftOAuthConfigured(),
        google: isGoogleOAuthConfigured(),
      },
      connections: {
        microsoft: formatConnection(microsoft),
        google: formatConnection(google),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/oauth/microsoft/url
 * Generates the Microsoft OAuth 2.0 consent URL for the logged-in user.
 */
export async function getMicrosoftAuthUrl(req, res, next) {
  try {
    if (!isMicrosoftOAuthConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          "Microsoft OAuth is not configured on the server yet. Please add MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET to server/.env.",
      });
    }

    const state = signOAuthState({
      userId: req.user._id,
      provider: "microsoft",
    });

    const url = buildMicrosoftAuthUrl(state);

    return res.status(200).json({
      success: true,
      url,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/oauth/microsoft/callback
 * Handles Microsoft OAuth 2.0 redirect, exchanges code for tokens, stores encrypted tokens,
 * and redirects back to the frontend Dashboard.
 */
export async function microsoftOAuthCallback(req, res) {
  const { code, state, error, error_description: errorDescription } = req.query;

  if (error) {
    return res.redirect(
      buildDashboardRedirect({
        provider: "microsoft",
        status: "error",
        reason: errorDescription || error,
      })
    );
  }

  if (!code || !state) {
    return res.redirect(
      buildDashboardRedirect({
        provider: "microsoft",
        status: "error",
        reason: "Missing authorization code or state parameter.",
      })
    );
  }

  try {
    const decodedState = verifyOAuthState(String(state), "microsoft");
    const userId = decodedState.sub;

    const tokenData = await exchangeMicrosoftCodeForTokens(String(code));
    const profile = await fetchMicrosoftProfile(tokenData.access_token);

    if (!profile.email) {
      throw new Error("Could not determine email address from Microsoft account.");
    }

    const expiresAt = new Date(
      Date.now() + (Number(tokenData.expires_in) || 3600) * 1000
    );

    const grantedScopes =
      typeof tokenData.scope === "string"
        ? tokenData.scope.split(" ").filter(Boolean)
        : MICROSOFT_SCOPES;

    const updateDoc = {
      providerAccountId: profile.providerAccountId,
      email: profile.email,
      displayName: profile.displayName,
      accessTokenEncrypted: encryptSecret(tokenData.access_token),
      tokenExpiresAt: expiresAt,
      scopes: grantedScopes,
      connectedAt: new Date(),
    };

    if (tokenData.refresh_token) {
      updateDoc.refreshTokenEncrypted = encryptSecret(tokenData.refresh_token);
    }

    await ConnectedAccount.findOneAndUpdate(
      { userId, provider: "microsoft" },
      { $set: updateDoc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.redirect(
      buildDashboardRedirect({
        provider: "microsoft",
        status: "connected",
      })
    );
  } catch (err) {
    return res.redirect(
      buildDashboardRedirect({
        provider: "microsoft",
        status: "error",
        reason: err?.message || "Failed to connect Microsoft Outlook account.",
      })
    );
  }
}

/**
 * DELETE /api/oauth/microsoft/disconnect
 * Removes the stored Microsoft Outlook connection & encrypted tokens for the logged-in user.
 */
export async function disconnectMicrosoft(req, res, next) {
  try {
    const activeJob = await MigrationJob.findOne({
      userId: req.user._id,
      status: { $in: ["running", "stopping"] },
    });

    if (activeJob) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot disconnect Microsoft Outlook while a migration is running. Stop the migration first.",
      });
    }

    await ConnectedAccount.findOneAndDelete({
      userId: req.user._id,
      provider: "microsoft",
    });

    return res.status(200).json({
      success: true,
      message: "Microsoft Outlook account disconnected.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/oauth/microsoft/counts
 * Returns total counts of Emails, Contacts, and Calendar Events from Microsoft Graph
 * without downloading the full items.
 */
export async function getMicrosoftCounts(req, res, next) {
  try {
    const account = await ConnectedAccount.findOne({
      userId: req.user._id,
      provider: "microsoft",
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Microsoft Outlook account is not connected.",
      });
    }

    try {
      const counts = await fetchMicrosoftCounts(req.user._id);

      return res.status(200).json({
        success: true,
        counts,
      });
    } catch (graphError) {
      console.error(
        `[Microsoft Graph] Account context -> email: ${account.email}, scopes: [${(account.scopes || []).join(", ")}]`
      );
      throw graphError;
    }
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/oauth/microsoft/folders
 * Returns Outlook mail folder metadata (id, displayName, fullPath, totalItemCount)
 * without downloading any email content.
 */
export async function getMicrosoftFolders(req, res, next) {
  try {
    const account = await ConnectedAccount.findOne({
      userId: req.user._id,
      provider: "microsoft",
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Microsoft Outlook account is not connected.",
      });
    }

    const folders = await fetchMicrosoftMailFolders(req.user._id);
    return res.status(200).json({
      success: true,
      folders,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/oauth/microsoft/preview-count
 * Returns the exact count of Outlook items matching the requested date range / folders.
 */
export async function previewMicrosoftFilteredCount(req, res, next) {
  try {
    const { type, filters } = req.body || {};
    if (!["emails", "contacts", "events"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid type. Expected emails, contacts, or events.",
      });
    }

    const account = await ConnectedAccount.findOne({
      userId: req.user._id,
      provider: "microsoft",
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Microsoft Outlook account is not connected.",
      });
    }

    const count = await fetchFilteredMicrosoftCount(req.user._id, type, filters);
    return res.status(200).json({
      success: true,
      type,
      count,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/oauth/google/url
 * Generates the Google OAuth 2.0 consent URL for the logged-in user.
 */
export async function getGoogleAuthUrl(req, res, next) {
  try {
    if (!isGoogleOAuthConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          "Google OAuth is not configured on the server yet. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to server/.env.",
      });
    }

    const state = signOAuthState({
      userId: req.user._id,
      provider: "google",
    });

    const url = buildGoogleAuthUrl(state);

    return res.status(200).json({
      success: true,
      url,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/oauth/google/callback
 * Handles Google OAuth 2.0 redirect, exchanges code for tokens, stores encrypted tokens,
 * and redirects back to the frontend Dashboard.
 */
export async function googleOAuthCallback(req, res) {
  const { code, state, error, error_description: errorDescription } = req.query;

  if (error) {
    return res.redirect(
      buildDashboardRedirect({
        provider: "google",
        status: "error",
        reason: errorDescription || error,
      })
    );
  }

  if (!code || !state) {
    return res.redirect(
      buildDashboardRedirect({
        provider: "google",
        status: "error",
        reason: "Missing authorization code or state parameter.",
      })
    );
  }

  try {
    const decodedState = verifyOAuthState(String(state), "google");
    const userId = decodedState.sub;

    const tokenData = await exchangeGoogleCodeForTokens(String(code));
    const profile = await fetchGoogleProfile(tokenData.access_token);

    if (!profile.email) {
      throw new Error("Could not determine email address from Google account.");
    }

    const expiresAt = new Date(
      Date.now() + (Number(tokenData.expires_in) || 3600) * 1000
    );

    const grantedScopes =
      typeof tokenData.scope === "string"
        ? tokenData.scope.split(" ").filter(Boolean)
        : GOOGLE_SCOPES;

    const updateDoc = {
      providerAccountId: profile.providerAccountId,
      email: profile.email,
      displayName: profile.displayName,
      accessTokenEncrypted: encryptSecret(tokenData.access_token),
      tokenExpiresAt: expiresAt,
      scopes: grantedScopes,
      connectedAt: new Date(),
    };

    if (tokenData.refresh_token) {
      updateDoc.refreshTokenEncrypted = encryptSecret(tokenData.refresh_token);
    }

    await ConnectedAccount.findOneAndUpdate(
      { userId, provider: "google" },
      { $set: updateDoc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.redirect(
      buildDashboardRedirect({
        provider: "google",
        status: "connected",
      })
    );
  } catch (err) {
    return res.redirect(
      buildDashboardRedirect({
        provider: "google",
        status: "error",
        reason: err?.message || "Failed to connect Google Workspace account.",
      })
    );
  }
}

/**
 * DELETE /api/oauth/google/disconnect
 * Revokes Google OAuth token (best-effort) and removes the stored Google Workspace connection.
 */
export async function disconnectGoogle(req, res, next) {
  try {
    const activeJob = await MigrationJob.findOne({
      userId: req.user._id,
      status: { $in: ["running", "stopping"] },
    });

    if (activeJob) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot disconnect Google Workspace while a migration is running. Stop the migration first.",
      });
    }

    const account = await ConnectedAccount.findOne({
      userId: req.user._id,
      provider: "google",
    }).select("+accessTokenEncrypted +refreshTokenEncrypted");

    if (account) {
      try {
        const tokenToRevoke = account.refreshTokenEncrypted
          ? decryptSecret(account.refreshTokenEncrypted)
          : decryptSecret(account.accessTokenEncrypted);

        if (tokenToRevoke) {
          await fetch(
            `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
            { method: "POST" }
          );
        }
      } catch {
        // Best-effort revocation; proceed with deleting local record even if already revoked
      }

      await ConnectedAccount.deleteOne({ _id: account._id });
    }

    return res.status(200).json({
      success: true,
      message: "Google Workspace account disconnected.",
    });
  } catch (error) {
    return next(error);
  }
}
