import { env } from "../config/env.js";
import { ConnectedAccount } from "../models/connectedAccount.model.js";
import { decryptSecret, encryptSecret } from "./crypto.js";

// Scopes required for writing migrated Emails (with labels), Contacts, and Calendar Events
export const GOOGLE_SCOPES = [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/gmail.insert",
  "https://www.googleapis.com/auth/gmail.labels",
  "https://www.googleapis.com/auth/contacts",
  "https://www.googleapis.com/auth/calendar.events",
];

const GOOGLE_AUTH_BASE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

export function isGoogleOAuthConfigured() {
  return Boolean(
    env.GOOGLE_CLIENT_ID &&
      env.GOOGLE_CLIENT_SECRET &&
      env.GOOGLE_REDIRECT_URI
  );
}

/**
 * Builds the Google OAuth 2.0 Authorization URL.
 */
export function buildGoogleAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent select_account",
    state,
  });

  return `${GOOGLE_AUTH_BASE_URL}?${params.toString()}`;
}

/**
 * Exchanges an authorization code for Google access & refresh tokens.
 */
export async function exchangeGoogleCodeForTokens(code) {
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    code,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    grant_type: "authorization_code",
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.access_token) {
    const errMsg =
      data.error_description ||
      data.error ||
      "Failed to exchange Google OAuth code";
    throw new Error(errMsg);
  }

  return data;
}

/**
 * Refreshes an expired Google access token using a refresh token.
 */
export async function refreshGoogleTokens(refreshToken) {
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.access_token) {
    const errMsg =
      data.error_description ||
      data.error ||
      "Failed to refresh Google access token";
    throw new Error(errMsg);
  }

  return data;
}

/**
 * Fetches the connected Google user's profile.
 */
export async function fetchGoogleProfile(accessToken) {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.email) {
    const errMsg =
      data?.error?.message || "Failed to fetch Google user profile";
    throw new Error(errMsg);
  }

  return {
    providerAccountId: String(data.id || data.email).toLowerCase(),
    email: String(data.email).toLowerCase(),
    displayName: data.name || "",
  };
}

// Deduplicate concurrent token refreshes per user to prevent refresh races
const inFlightGoogleRefreshes = new Map();

/**
 * Returns a valid (auto-refreshed if needed) Google OAuth access token
 * for the given MigrateX user ID.
 */
export async function getValidGoogleAccessToken(userId) {
  const key = String(userId);
  if (inFlightGoogleRefreshes.has(key)) {
    return inFlightGoogleRefreshes.get(key);
  }

  const account = await ConnectedAccount.findOne({
    userId,
    provider: "google",
  }).select("+accessTokenEncrypted +refreshTokenEncrypted");

  if (!account) {
    throw new Error("Google Workspace account is not connected.");
  }

  const fiveMinutesMs = 5 * 60 * 1000;
  const needsRefresh =
    !account.tokenExpiresAt ||
    account.tokenExpiresAt.getTime() - Date.now() < fiveMinutesMs;

  if (!needsRefresh) {
    return decryptSecret(account.accessTokenEncrypted);
  }

  if (!account.refreshTokenEncrypted) {
    throw new Error(
      "Google session expired and no refresh token is available. Please reconnect Google Workspace."
    );
  }

  const refreshPromise = (async () => {
    const decryptedRefreshToken = decryptSecret(account.refreshTokenEncrypted);
    const refreshed = await refreshGoogleTokens(decryptedRefreshToken);

    account.accessTokenEncrypted = encryptSecret(refreshed.access_token);
    if (refreshed.refresh_token) {
      account.refreshTokenEncrypted = encryptSecret(refreshed.refresh_token);
    }
    account.tokenExpiresAt = new Date(
      Date.now() + (Number(refreshed.expires_in) || 3600) * 1000
    );
    await account.save();

    return refreshed.access_token;
  })();

  inFlightGoogleRefreshes.set(key, refreshPromise);
  try {
    return await refreshPromise;
  } finally {
    inFlightGoogleRefreshes.delete(key);
  }
}
