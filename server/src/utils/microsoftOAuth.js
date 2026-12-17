import { env } from "../config/env.js";
import { ConnectedAccount } from "../models/connectedAccount.model.js";
import { decryptSecret, encryptSecret } from "./crypto.js";

// Strictly read-only scopes for Outlook Emails, Contacts, and Calendar Events
export const MICROSOFT_SCOPES = [
  "offline_access",
  "User.Read",
  "Mail.Read",
  "Contacts.Read",
  "Calendars.Read",
];

export function isMicrosoftOAuthConfigured() {
  return Boolean(
    env.MICROSOFT_CLIENT_ID &&
      env.MICROSOFT_CLIENT_SECRET &&
      env.MICROSOFT_REDIRECT_URI
  );
}

function getAuthorizeBaseUrl() {
  return `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize`;
}

function getTokenUrl() {
  return `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/token`;
}

/**
 * Builds the Microsoft OAuth 2.0 Authorization URL.
 */
export function buildMicrosoftAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    response_type: "code",
    redirect_uri: env.MICROSOFT_REDIRECT_URI,
    response_mode: "query",
    scope: MICROSOFT_SCOPES.join(" "),
    state,
    prompt: "select_account",
  });

  return `${getAuthorizeBaseUrl()}?${params.toString()}`;
}

/**
 * Exchanges an authorization code for Microsoft access & refresh tokens.
 */
export async function exchangeMicrosoftCodeForTokens(code) {
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    client_secret: env.MICROSOFT_CLIENT_SECRET,
    code,
    redirect_uri: env.MICROSOFT_REDIRECT_URI,
    grant_type: "authorization_code",
    scope: MICROSOFT_SCOPES.join(" "),
  });

  const response = await fetch(getTokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.access_token) {
    const errMsg =
      data.error_description || data.error || "Failed to exchange Microsoft OAuth code";
    throw new Error(errMsg);
  }

  return data;
}

/**
 * Refreshes an expired Microsoft access token using a refresh token.
 */
export async function refreshMicrosoftTokens(refreshToken) {
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    client_secret: env.MICROSOFT_CLIENT_SECRET,
    refresh_token: refreshToken,
    redirect_uri: env.MICROSOFT_REDIRECT_URI,
    grant_type: "refresh_token",
    scope: MICROSOFT_SCOPES.join(" "),
  });

  const response = await fetch(getTokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.access_token) {
    const errMsg =
      data.error_description || data.error || "Failed to refresh Microsoft access token";
    throw new Error(errMsg);
  }

  return data;
}

/**
 * Fetches the connected Microsoft user's profile from Microsoft Graph.
 */
export async function fetchMicrosoftProfile(accessToken) {
  const response = await fetch("https://graph.microsoft.com/v1.0/me", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errMsg = data?.error?.message || "Failed to fetch Microsoft user profile";
    throw new Error(errMsg);
  }

  return {
    providerAccountId: data.id,
    email: (data.mail || data.userPrincipalName || "").toLowerCase(),
    displayName: data.displayName || "",
  };
}

// Deduplicate concurrent token refreshes per user to prevent invalid_grant races
const inFlightMicrosoftRefreshes = new Map();

/**
 * Returns a valid (auto-refreshed if needed) Microsoft Graph access token
 * for the given MigrateX user ID. Ready for migration jobs.
 */
export async function getValidMicrosoftAccessToken(userId) {
  const key = String(userId);
  if (inFlightMicrosoftRefreshes.has(key)) {
    return inFlightMicrosoftRefreshes.get(key);
  }

  const account = await ConnectedAccount.findOne({
    userId,
    provider: "microsoft",
  }).select("+accessTokenEncrypted +refreshTokenEncrypted");

  if (!account) {
    throw new Error("Microsoft Outlook account is not connected.");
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
      "Microsoft session expired and no refresh token is available. Please reconnect Outlook."
    );
  }

  const refreshPromise = (async () => {
    const decryptedRefreshToken = decryptSecret(account.refreshTokenEncrypted);
    const refreshed = await refreshMicrosoftTokens(decryptedRefreshToken);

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

  inFlightMicrosoftRefreshes.set(key, refreshPromise);
  try {
    return await refreshPromise;
  } finally {
    inFlightMicrosoftRefreshes.delete(key);
  }
}

/**
 * Fetches only the total item count for a Microsoft Graph resource (messages, contacts, events)
 * without downloading the actual records.
 */
async function fetchGraphResourceCount(accessToken, resource) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  // Primary: lightweight $count segment (returns only a plain-text integer)
  const countUrl = `https://graph.microsoft.com/v1.0/me/${resource}/$count`;
  const countRes = await fetch(countUrl, { headers });

  if (countRes.ok) {
    const raw = (await countRes.text()).replace(/^\uFEFF/, "").trim();
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  // Fallback: request @odata.count with $top=1&$select=id so we still avoid fetching full data
  const fallbackUrl = `https://graph.microsoft.com/v1.0/me/${resource}?$count=true&$top=1&$select=id`;
  const fallbackRes = await fetch(fallbackUrl, { headers });
  const rawBody = await fallbackRes.text().catch(() => "");

  let fallbackData = {};
  try {
    fallbackData = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    fallbackData = {};
  }

  if (!fallbackRes.ok) {
    const graphCode = fallbackData?.error?.code || "";
    const graphMessage = fallbackData?.error?.message || "";
    const wwwAuth = fallbackRes.headers.get("www-authenticate") || "";
    const msDiagnostics = fallbackRes.headers.get("x-ms-diagnostics") || "";

    console.error(
      `[Microsoft Graph] Failed to count ${resource}:`,
      `HTTP ${fallbackRes.status}`,
      graphCode || "(no code)",
      graphMessage || rawBody || msDiagnostics || wwwAuth || "(empty body)"
    );

    if (msDiagnostics) {
      console.error(`[Microsoft Graph] x-ms-diagnostics:`, msDiagnostics);
    }

    if (fallbackRes.status === 401 || fallbackRes.status === 403) {
      const detail = msDiagnostics || graphCode || `HTTP ${fallbackRes.status}`;
      const err = new Error(
        `Microsoft Graph permission/mailbox error (${detail}). Make sure you connected an active Outlook.com or Microsoft 365 mailbox and granted Mail.Read, Contacts.Read, and Calendars.Read permissions.`
      );
      // Use 403 (never 401) so the frontend doesn't treat an upstream Graph error as a MigrateX session expiry
      err.statusCode = 403;
      throw err;
    }

    if (
      graphCode === "MailboxNotEnabledForRESTAPI" ||
      graphCode === "ResourceNotFound"
    ) {
      const err = new Error(
        `No active Outlook mailbox found for this Microsoft account (${graphCode}). Please connect an Outlook.com or Microsoft 365 mailbox.`
      );
      err.statusCode = 400;
      throw err;
    }

    const err = new Error(
      graphMessage ||
        `Failed to fetch Microsoft ${resource} count (HTTP ${fallbackRes.status})`
    );
    err.statusCode = fallbackRes.status >= 400 && fallbackRes.status < 500 ? fallbackRes.status : 502;
    throw err;
  }

  if (typeof fallbackData["@odata.count"] === "number") {
    return fallbackData["@odata.count"];
  }

  return Array.isArray(fallbackData.value) ? fallbackData.value.length : 0;
}

/**
 * Fetches total Emails, Contacts, and Calendar Events counts from Microsoft Graph
 * for the connected Outlook account without fetching full item payloads.
 */
export async function fetchMicrosoftCounts(userId) {
  const accessToken = await getValidMicrosoftAccessToken(userId);

  const [emails, contacts, events] = await Promise.all([
    fetchGraphResourceCount(accessToken, "messages"),
    fetchGraphResourceCount(accessToken, "contacts"),
    fetchGraphResourceCount(accessToken, "events"),
  ]);

  return { emails, contacts, events };
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Sanitizes and validates optional migration filter parameters.
 */
export function normalizeMigrationFilters(type, rawFilters = {}) {
  const filters = rawFilters && typeof rawFilters === "object" ? rawFilters : {};
  const fromDate =
    typeof filters.fromDate === "string" && DATE_ONLY_REGEX.test(filters.fromDate.trim())
      ? filters.fromDate.trim()
      : null;
  const toDate =
    typeof filters.toDate === "string" && DATE_ONLY_REGEX.test(filters.toDate.trim())
      ? filters.toDate.trim()
      : null;

  if (fromDate && toDate && fromDate > toDate) {
    const err = new Error("Start date cannot be after end date.");
    err.statusCode = 400;
    throw err;
  }

  const folderIds =
    type === "emails" && Array.isArray(filters.folderIds)
      ? [...new Set(filters.folderIds.map((id) => String(id).trim()).filter(Boolean))]
      : [];

  return {
    fromDate: type === "contacts" ? null : fromDate,
    toDate: type === "contacts" ? null : toDate,
    folderIds,
  };
}

/**
 * Builds an OData $filter expression for Microsoft Graph date range queries.
 */
export function buildGraphDateFilter(type, filters = {}) {
  const clauses = [];
  if (type === "emails") {
    if (filters.fromDate) {
      clauses.push(`receivedDateTime ge ${filters.fromDate}T00:00:00Z`);
    }
    if (filters.toDate) {
      clauses.push(`receivedDateTime le ${filters.toDate}T23:59:59Z`);
    }
  } else if (type === "events") {
    if (filters.fromDate) {
      clauses.push(`start/dateTime ge '${filters.fromDate}T00:00:00'`);
    }
    if (filters.toDate) {
      clauses.push(`start/dateTime le '${filters.toDate}T23:59:59'`);
    }
  }
  return clauses.length ? clauses.join(" and ") : null;
}

async function fetchMailFoldersRecursive(accessToken, url, parentPath = "") {
  const folders = [];
  let nextUrl = url;

  while (nextUrl) {
    const res = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) break;

    const data = await res.json().catch(() => ({}));
    const list = Array.isArray(data.value) ? data.value : [];

    for (const folder of list) {
      const name = String(folder.displayName || "").trim();
      if (!name || !folder.id) continue;

      const fullPath = parentPath ? `${parentPath}/${name}` : name;
      folders.push({
        id: folder.id,
        displayName: name,
        fullPath,
        totalItemCount: Number(folder.totalItemCount) || 0,
        childFolderCount: Number(folder.childFolderCount) || 0,
      });

      if (folder.childFolderCount > 0) {
        const childUrl = `https://graph.microsoft.com/v1.0/me/mailFolders/${encodeURIComponent(
          folder.id
        )}/childFolders?$top=100&$select=id,displayName,totalItemCount,childFolderCount`;
        const children = await fetchMailFoldersRecursive(accessToken, childUrl, fullPath);
        folders.push(...children);
      }
    }

    nextUrl = data["@odata.nextLink"] || null;
  }

  return folders;
}

/**
 * Fetches lightweight Outlook mail folder metadata (names & per-folder item counts)
 * without downloading any email content.
 */
export async function fetchMicrosoftMailFolders(userId) {
  const accessToken = await getValidMicrosoftAccessToken(userId);
  const rootUrl =
    "https://graph.microsoft.com/v1.0/me/mailFolders?$top=100&$select=id,displayName,totalItemCount,childFolderCount";
  return fetchMailFoldersRecursive(accessToken, rootUrl);
}

async function fetchCountWithOptionalFilter(accessToken, baseUrl, dateFilter) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  if (!dateFilter) {
    const countRes = await fetch(`${baseUrl}/$count`, { headers });
    if (countRes.ok) {
      const raw = (await countRes.text()).replace(/^\uFEFF/, "").trim();
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed)) return parsed;
    }
  }

  const params = new URLSearchParams({
    $count: "true",
    $top: "1",
    $select: "id",
  });
  if (dateFilter) {
    params.set("$filter", dateFilter);
    headers.ConsistencyLevel = "eventual";
  }

  const res = await fetch(`${baseUrl}?${params.toString()}`, { headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(
      data?.error?.message || `Failed to compute filtered count (HTTP ${res.status})`
    );
    err.statusCode = res.status === 401 || res.status === 403 ? 403 : 502;
    throw err;
  }

  if (typeof data["@odata.count"] === "number") {
    return data["@odata.count"];
  }
  return Array.isArray(data.value) ? data.value.length : 0;
}

/**
 * Returns the exact count of Outlook items matching the user's selected
 * date range and/or mail folders — without downloading actual item payloads.
 */
export async function fetchFilteredMicrosoftCount(userId, type, rawFilters = {}) {
  const filters = normalizeMigrationFilters(type, rawFilters);
  const accessToken = await getValidMicrosoftAccessToken(userId);
  const dateFilter = buildGraphDateFilter(type, filters);

  if (type === "emails" && filters.folderIds.length > 0) {
    // Sum filtered counts across selected folders in bounded parallel calls
    const counts = await Promise.all(
      filters.folderIds.map((folderId) =>
        fetchCountWithOptionalFilter(
          accessToken,
          `https://graph.microsoft.com/v1.0/me/mailFolders/${encodeURIComponent(
            folderId
          )}/messages`,
          dateFilter
        )
      )
    );
    return counts.reduce((sum, n) => sum + n, 0);
  }

  const resource =
    type === "emails" ? "messages" : type === "contacts" ? "contacts" : "events";
  return fetchCountWithOptionalFilter(
    accessToken,
    `https://graph.microsoft.com/v1.0/me/${resource}`,
    dateFilter
  );
}
