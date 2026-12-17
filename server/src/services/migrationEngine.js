import crypto from "node:crypto";
import mongoose from "mongoose";
import { ConnectedAccount } from "../models/connectedAccount.model.js";
import { MigrationJob } from "../models/migrationJob.model.js";
import { MigrationItem } from "../models/migrationItem.model.js";
import {
  buildGraphDateFilter,
  fetchFilteredMicrosoftCount,
  getValidMicrosoftAccessToken,
  normalizeMigrationFilters,
} from "../utils/microsoftOAuth.js";
import { getValidGoogleAccessToken } from "../utils/googleOAuth.js";
import { toIanaTimeZone } from "../utils/timezoneMap.js";
import {
  acquireUserLock,
  clearJobStop,
  enqueueMigrationJob,
  getMigrationQueue,
  isJobStopRequested,
  publishMigrationEvent,
  releaseUserLock,
  requestJobStop,
  subscribeToStopSignal,
  updateUserLockValue,
} from "../queues/migrationQueue.js";

const MAX_GMAIL_MESSAGE_BYTES = 35 * 1024 * 1024; // 35 MB Gmail API hard limit
const EMAIL_CONCURRENCY = 2;
const CONTACT_CONCURRENCY = 4;
const EVENT_CONCURRENCY = 4;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function formatMigrationJob(job) {
  if (!job) return null;
  const processed =
    (job.migratedCount || 0) + (job.skippedCount || 0) + (job.failedCount || 0);
  const remainingCount = Math.max(0, (job.totalCount || 0) - processed);

  return {
    id: String(job._id),
    type: job.type,
    mode: job.mode,
    status: job.status,
    totalCount: job.totalCount || 0,
    migratedCount: job.migratedCount || 0,
    skippedCount: job.skippedCount || 0,
    failedCount: job.failedCount || 0,
    remainingCount,
    errorMessage: job.errorMessage || null,
    filters: job.filters
      ? {
          fromDate: job.filters.fromDate || null,
          toDate: job.filters.toDate || null,
          folderIds: Array.isArray(job.filters.folderIds) ? job.filters.folderIds : [],
        }
      : { fromDate: null, toDate: null, folderIds: [] },
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  };
}

async function emitJobProgress(job, event = "progress") {
  if (!job) return;
  await publishMigrationEvent(job.userId, {
    event,
    job: formatMigrationJob(job),
    timestamp: Date.now(),
  });
}

async function incrementJobCounter(jobId, incFields) {
  const updated = await MigrationJob.findByIdAndUpdate(
    jobId,
    { $inc: incFields },
    { new: true }
  );
  if (updated) {
    await emitJobProgress(updated, "progress");
  }
  return updated;
}

/**
 * Reconciles any jobs left in "running" or "stopping" state that are no longer
 * active or queued in BullMQ (e.g., if Redis was flushed or a job expired).
 */
export async function reconcileStaleJobs(userId) {
  const staleJobs = await MigrationJob.find({
    userId,
    status: { $in: ["running", "stopping"] },
  });

  if (!staleJobs.length) return;

  const queue = getMigrationQueue();
  let stillHasLiveJob = false;

  for (const job of staleJobs) {
    const bullJob = await queue.getJob(String(job._id)).catch(() => null);
    const state = bullJob ? await bullJob.getState().catch(() => null) : null;

    if (state === "active" || state === "waiting" || state === "delayed") {
      stillHasLiveJob = true;
      continue;
    }

    job.status = "stopped";
    job.finishedAt = new Date();
    await job.save();
    await clearJobStop(job._id).catch(() => {});
  }

  if (!stillHasLiveJob) {
    await releaseUserLock(userId).catch(() => {});
  }
}

/**
 * HTTP fetch with automatic retry/backoff on transient network errors, 429, and 5xx responses.
 */
async function fetchWithRetry(url, options = {}, maxRetries = 3) {
  let lastResponse = null;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, options);
      lastResponse = res;

      if (res.status !== 429 && res.status < 500) {
        return res;
      }

      if (attempt < maxRetries) {
        const retryAfter = Number.parseInt(res.headers.get("retry-after") || "", 10);
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 15000)
          : Math.min(1000 * 2 ** attempt, 10000);
        await sleep(delayMs);
      }
    } catch (networkErr) {
      lastError = networkErr;
      if (attempt < maxRetries) {
        const delayMs = Math.min(1000 * 2 ** attempt, 10000);
        await sleep(delayMs);
      } else {
        throw lastError;
      }
    }
  }

  return lastResponse;
}

/**
 * Bounded concurrency runner that respects the stop flag before starting each item.
 * Any item already in flight finishes cleanly so Google writes are never half-orphaned.
 */
async function runWithConcurrency(items, concurrency, shouldStop, workerFn) {
  let index = 0;
  const workerCount = Math.min(concurrency, items.length);

  const workers = Array.from({ length: workerCount }, async () => {
    while (index < items.length) {
      if (shouldStop()) return;
      const current = items[index++];
      await workerFn(current);
    }
  });

  await Promise.all(workers);
}

/**
 * Upserts a zero-content MigrationItem tracking record.
 */
async function recordItemResult({
  userId,
  jobId,
  sourceAccountId,
  destinationAccountId,
  type,
  sourceId,
  destinationId = null,
  status,
  errorCode = null,
  errorMessage = null,
  incrementRetry = false,
}) {
  const update = {
    $set: {
      jobId,
      destinationId,
      status,
      errorCode,
      errorMessage: errorMessage ? String(errorMessage).slice(0, 300) : null,
    },
  };

  if (incrementRetry) {
    update.$inc = { retryCount: 1 };
  }

  await MigrationItem.findOneAndUpdate(
    {
      userId,
      sourceAccountId,
      destinationAccountId,
      type,
      sourceId,
    },
    update,
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

/**
 * Returns a Set of sourceIds already marked "completed" for this user/account pair/type.
 */
async function findCompletedSourceIds({
  userId,
  sourceAccountId,
  destinationAccountId,
  type,
  sourceIds,
}) {
  if (!sourceIds.length) return new Set();

  const docs = await MigrationItem.find(
    {
      userId,
      sourceAccountId,
      destinationAccountId,
      type,
      status: "completed",
      sourceId: { $in: sourceIds },
    },
    { sourceId: 1, _id: 0 }
  ).lean();

  return new Set(docs.map((d) => d.sourceId));
}

/* ============================================================================
 * 1. EMAIL MIGRATION (Microsoft Graph -> Gmail API)
 * ========================================================================== */

const OUTLOOK_SYSTEM_FOLDER_MAP = {
  inbox: "INBOX",
  "sent items": "SENT",
  sent: "SENT",
  drafts: "DRAFT",
  "deleted items": "TRASH",
  trash: "TRASH",
  "junk email": "SPAM",
  spam: "SPAM",
};

async function fetchOutlookFoldersRecursive(accessToken, url, parentPath = "") {
  const folders = [];
  let nextUrl = url;

  while (nextUrl) {
    const res = await fetchWithRetry(nextUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) break;

    const data = await res.json().catch(() => ({}));
    const list = Array.isArray(data.value) ? data.value : [];

    for (const folder of list) {
      const name = String(folder.displayName || "").trim();
      if (!name) continue;

      const fullPath = parentPath ? `${parentPath}/${name}` : name;
      folders.push({
        id: folder.id,
        displayName: name,
        fullPath,
        childFolderCount: folder.childFolderCount || 0,
      });

      if (folder.childFolderCount > 0) {
        const childUrl = `https://graph.microsoft.com/v1.0/me/mailFolders/${encodeURIComponent(
          folder.id
        )}/childFolders?$top=100&$select=id,displayName,childFolderCount`;
        const children = await fetchOutlookFoldersRecursive(
          accessToken,
          childUrl,
          fullPath
        );
        folders.push(...children);
      }
    }

    nextUrl = data["@odata.nextLink"] || null;
  }

  return folders;
}

async function fetchExistingGmailLabels(googleToken) {
  const res = await fetchWithRetry(
    "https://gmail.googleapis.com/gmail/v1/users/me/labels",
    {
      headers: { Authorization: `Bearer ${googleToken}` },
    }
  );
  if (!res.ok) return new Map();

  const data = await res.json().catch(() => ({}));
  const map = new Map();
  for (const label of data.labels || []) {
    if (label.name && label.id) {
      map.set(label.name.toLowerCase(), label.id);
    }
  }
  return map;
}

async function createGmailLabel(googleToken, name) {
  const res = await fetchWithRetry(
    "https://gmail.googleapis.com/gmail/v1/users/me/labels",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${googleToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        labelListVisibility: "labelShow",
        messageListVisibility: "show",
      }),
    }
  );

  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data.id || null;
}

/**
 * Builds an in-memory map of outlookFolderId -> gmailLabelId, creating missing
 * Gmail labels to preserve folder hierarchy.
 */
async function buildFolderToLabelMap(userId) {
  const msToken = await getValidMicrosoftAccessToken(userId);
  const googleToken = await getValidGoogleAccessToken(userId);

  const rootUrl =
    "https://graph.microsoft.com/v1.0/me/mailFolders?$top=100&$select=id,displayName,childFolderCount";
  const outlookFolders = await fetchOutlookFoldersRecursive(msToken, rootUrl);
  const gmailLabels = await fetchExistingGmailLabels(googleToken);

  const folderToLabel = new Map();

  for (const folder of outlookFolders) {
    const normalizedPath = folder.fullPath.toLowerCase();
    if (OUTLOOK_SYSTEM_FOLDER_MAP[normalizedPath]) {
      folderToLabel.set(folder.id, OUTLOOK_SYSTEM_FOLDER_MAP[normalizedPath]);
      continue;
    }

    // Sanitize label name for Gmail
    const labelName = folder.fullPath.replace(/\s+/g, " ").trim().slice(0, 225);
    const existingId = gmailLabels.get(labelName.toLowerCase());
    if (existingId) {
      folderToLabel.set(folder.id, existingId);
      continue;
    }

    const createdId = await createGmailLabel(googleToken, labelName);
    if (createdId) {
      gmailLabels.set(labelName.toLowerCase(), createdId);
      folderToLabel.set(folder.id, createdId);
    }
  }

  return folderToLabel;
}

/**
 * Uploads a raw RFC 2822 MIME email buffer to Gmail via multipart upload,
 * preserving headers, body, attachments, date, labels, read status, and importance.
 */
async function uploadRawEmailToGmail(googleToken, mimeBuffer, labelIds) {
  const boundary = `migratex_${crypto.randomBytes(12).toString("hex")}`;
  const metadataJson = JSON.stringify({
    labelIds: labelIds.length ? labelIds : ["INBOX"],
  });

  const preamble = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadataJson}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: message/rfc822\r\n\r\n`,
    "utf8"
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  const multipartBody = Buffer.concat([preamble, mimeBuffer, epilogue]);

  const uploadUrl =
    "https://www.googleapis.com/upload/gmail/v1/users/me/messages/import?uploadType=multipart&internalDateSource=dateHeader";

  const res = await fetchWithRetry(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${googleToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.id) {
    const code =
      res.status === 413
        ? "MESSAGE_TOO_LARGE"
        : data?.error?.status || `HTTP_${res.status}`;
    const msg =
      res.status === 413
        ? "Email exceeds Gmail's 35 MB size limit"
        : data?.error?.message || `Gmail import failed (HTTP ${res.status})`;
    const err = new Error(msg);
    err.code = code;
    throw err;
  }

  return data.id;
}

async function migrateSingleEmail({
  userId,
  sourceId,
  parentFolderId,
  isRead,
  importance,
  folderToLabel,
  shouldStop,
}) {
  const msToken = await getValidMicrosoftAccessToken(userId);

  // If metadata wasn't supplied (e.g., during Retry Failed), fetch lightweight metadata first
  let resolvedFolderId = parentFolderId;
  let resolvedIsRead = isRead;
  let resolvedImportance = importance;

  if (resolvedFolderId === undefined) {
    const metaRes = await fetchWithRetry(
      `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(
        sourceId
      )}?$select=parentFolderId,isRead,importance`,
      { headers: { Authorization: `Bearer ${msToken}` } }
    );
    if (metaRes.status === 404) {
      const err = new Error("Email no longer exists in Outlook");
      err.code = "SOURCE_NOT_FOUND";
      throw err;
    }
    if (metaRes.ok) {
      const meta = await metaRes.json().catch(() => ({}));
      resolvedFolderId = meta.parentFolderId;
      resolvedIsRead = meta.isRead;
      resolvedImportance = meta.importance;
    }
  }

  if (shouldStop()) return { abortedBeforeUpload: true };

  // Fetch raw RFC 2822 MIME (includes subject, sender, To/CC/BCC, date, HTML/text body & all attachments)
  const mimeRes = await fetchWithRetry(
    `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(
      sourceId
    )}/$value`,
    { headers: { Authorization: `Bearer ${msToken}` } }
  );

  if (mimeRes.status === 404) {
    const err = new Error("Email no longer exists in Outlook");
    err.code = "SOURCE_NOT_FOUND";
    throw err;
  }

  if (!mimeRes.ok) {
    const err = new Error(
      `Failed to download email MIME from Outlook (HTTP ${mimeRes.status})`
    );
    err.code = `MS_HTTP_${mimeRes.status}`;
    throw err;
  }

  const contentLength = Number.parseInt(
    mimeRes.headers.get("content-length") || "",
    10
  );
  if (Number.isFinite(contentLength) && contentLength > MAX_GMAIL_MESSAGE_BYTES) {
    const sizeMb = (contentLength / (1024 * 1024)).toFixed(1);
    const err = new Error(
      `Email exceeds Gmail's 35 MB size limit (${sizeMb} MB)`
    );
    err.code = "MESSAGE_TOO_LARGE";
    throw err;
  }

  const arrayBuf = await mimeRes.arrayBuffer();
  const mimeBuffer = Buffer.from(arrayBuf);

  if (mimeBuffer.byteLength > MAX_GMAIL_MESSAGE_BYTES) {
    const sizeMb = (mimeBuffer.byteLength / (1024 * 1024)).toFixed(1);
    const err = new Error(
      `Email exceeds Gmail's 35 MB size limit (${sizeMb} MB)`
    );
    err.code = "MESSAGE_TOO_LARGE";
    throw err;
  }

  // Final stop check right BEFORE uploading to Google so we never start a write after Stop
  if (shouldStop()) return { abortedBeforeUpload: true };

  const labelIds = [];
  const mappedLabel = folderToLabel.get(resolvedFolderId);
  if (mappedLabel) labelIds.push(mappedLabel);
  if (resolvedIsRead === false) labelIds.push("UNREAD");
  if (resolvedImportance === "high") labelIds.push("IMPORTANT");

  const googleToken = await getValidGoogleAccessToken(userId);
  const destinationId = await uploadRawEmailToGmail(
    googleToken,
    mimeBuffer,
    labelIds
  );

  return { destinationId };
}

/* ============================================================================
 * 2. CONTACT MIGRATION (Microsoft Graph -> Google People API)
 * ========================================================================== */

function mapOutlookContactToGooglePerson(contact) {
  const person = {};

  if (contact.givenName || contact.surname || contact.middleName || contact.displayName) {
    person.names = [
      {
        givenName: contact.givenName || contact.displayName || "",
        familyName: contact.surname || "",
        middleName: contact.middleName || "",
      },
    ];
  }

  if (contact.nickName) {
    person.nicknames = [{ value: contact.nickName }];
  }

  if (Array.isArray(contact.emailAddresses) && contact.emailAddresses.length) {
    person.emailAddresses = contact.emailAddresses
      .filter((e) => e?.address)
      .map((e) => ({
        value: e.address,
        type: "other",
      }));
  }

  const phoneNumbers = [];
  if (contact.mobilePhone) {
    phoneNumbers.push({ value: contact.mobilePhone, type: "mobile" });
  }
  for (const num of contact.businessPhones || []) {
    if (num) phoneNumbers.push({ value: num, type: "work" });
  }
  for (const num of contact.homePhones || []) {
    if (num) phoneNumbers.push({ value: num, type: "home" });
  }
  if (phoneNumbers.length) {
    person.phoneNumbers = phoneNumbers;
  }

  if (contact.companyName || contact.jobTitle || contact.department) {
    person.organizations = [
      {
        name: contact.companyName || "",
        title: contact.jobTitle || "",
        department: contact.department || "",
      },
    ];
  }

  const addresses = [];
  const pushAddress = (addr, type) => {
    if (!addr) return;
    if (
      addr.street ||
      addr.city ||
      addr.state ||
      addr.postalCode ||
      addr.countryOrRegion
    ) {
      addresses.push({
        type,
        streetAddress: addr.street || "",
        city: addr.city || "",
        region: addr.state || "",
        postalCode: addr.postalCode || "",
        country: addr.countryOrRegion || "",
      });
    }
  };
  pushAddress(contact.homeAddress, "home");
  pushAddress(contact.businessAddress, "work");
  pushAddress(contact.otherAddress, "other");
  if (addresses.length) {
    person.addresses = addresses;
  }

  if (contact.personalNotes) {
    person.biographies = [
      { value: contact.personalNotes, contentType: "TEXT_PLAIN" },
    ];
  }

  if (contact.businessHomePage) {
    person.urls = [{ value: contact.businessHomePage, type: "work" }];
  }

  if (contact.birthday) {
    const dt = new Date(contact.birthday);
    if (!Number.isNaN(dt.getTime())) {
      person.birthdays = [
        {
          date: {
            year: dt.getUTCFullYear(),
            month: dt.getUTCMonth() + 1,
            day: dt.getUTCDate(),
          },
        },
      ];
    }
  }

  return person;
}

async function migrateSingleContact({ userId, contact, sourceId, shouldStop }) {
  let payload = contact;

  if (!payload) {
    const msToken = await getValidMicrosoftAccessToken(userId);
    const res = await fetchWithRetry(
      `https://graph.microsoft.com/v1.0/me/contacts/${encodeURIComponent(
        sourceId
      )}`,
      { headers: { Authorization: `Bearer ${msToken}` } }
    );
    if (res.status === 404) {
      const err = new Error("Contact no longer exists in Outlook");
      err.code = "SOURCE_NOT_FOUND";
      throw err;
    }
    if (!res.ok) {
      const err = new Error(
        `Failed to fetch contact from Outlook (HTTP ${res.status})`
      );
      err.code = `MS_HTTP_${res.status}`;
      throw err;
    }
    payload = await res.json();
  }

  if (shouldStop()) return { abortedBeforeUpload: true };

  const googlePerson = mapOutlookContactToGooglePerson(payload);
  const googleToken = await getValidGoogleAccessToken(userId);

  const res = await fetchWithRetry(
    "https://people.googleapis.com/v1/people:createContact",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${googleToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(googlePerson),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.resourceName) {
    const err = new Error(
      data?.error?.message || `Google Contacts create failed (HTTP ${res.status})`
    );
    err.code = data?.error?.status || `HTTP_${res.status}`;
    throw err;
  }

  return { destinationId: data.resourceName };
}

/* ============================================================================
 * 3. CALENDAR EVENT MIGRATION (Microsoft Graph -> Google Calendar API)
 * ========================================================================== */

const DAY_OF_WEEK_MAP = {
  sunday: "SU",
  monday: "MO",
  tuesday: "TU",
  wednesday: "WE",
  thursday: "TH",
  friday: "FR",
  saturday: "SA",
};

const WEEK_INDEX_MAP = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  last: -1,
};

function buildRRuleFromOutlookRecurrence(recurrence, isAllDay = false) {
  if (!recurrence?.pattern) return null;

  const { pattern, range } = recurrence;
  const parts = [];

  switch (pattern.type) {
    case "daily":
      parts.push("FREQ=DAILY");
      break;
    case "weekly":
      parts.push("FREQ=WEEKLY");
      break;
    case "absoluteMonthly":
    case "relativeMonthly":
      parts.push("FREQ=MONTHLY");
      break;
    case "absoluteYearly":
    case "relativeYearly":
      parts.push("FREQ=YEARLY");
      break;
    default:
      return null;
  }

  if (pattern.interval && pattern.interval > 1) {
    parts.push(`INTERVAL=${pattern.interval}`);
  }

  if (Array.isArray(pattern.daysOfWeek) && pattern.daysOfWeek.length) {
    const mappedDays = pattern.daysOfWeek
      .map((d) => DAY_OF_WEEK_MAP[String(d).toLowerCase()])
      .filter(Boolean);
    if (mappedDays.length) {
      if (
        (pattern.type === "relativeMonthly" ||
          pattern.type === "relativeYearly") &&
        pattern.index &&
        WEEK_INDEX_MAP[pattern.index]
      ) {
        const pos = WEEK_INDEX_MAP[pattern.index];
        parts.push(`BYDAY=${mappedDays.map((d) => `${pos}${d}`).join(",")}`);
      } else {
        parts.push(`BYDAY=${mappedDays.join(",")}`);
      }
    }
  }

  if (pattern.dayOfMonth) {
    parts.push(`BYMONTHDAY=${pattern.dayOfMonth}`);
  }

  if (pattern.month) {
    parts.push(`BYMONTH=${pattern.month}`);
  }

  if (range?.type === "numbered" && range.numberOfOccurrences > 0) {
    parts.push(`COUNT=${range.numberOfOccurrences}`);
  } else if (range?.type === "endDate" && range.endDate) {
    const until = String(range.endDate).replace(/-/g, "");
    if (/^\d{8}$/.test(until)) {
      parts.push(isAllDay ? `UNTIL=${until}` : `UNTIL=${until}T235959Z`);
    }
  }

  return `RRULE:${parts.join(";")}`;
}

function normalizeGraphDateTime(dateTimeStr) {
  if (!dateTimeStr) return null;
  // Microsoft Graph often returns "2026-12-16T10:00:00.0000000" (7 fractional digits)
  return String(dateTimeStr).replace(/\.\d+$/, "");
}

function mapOutlookEventToGoogleEvent(ev) {
  const googleEvent = {
    summary: ev.subject || "(No Title)",
  };

  if (ev.body?.content) {
    googleEvent.description = ev.body.content;
  }

  if (ev.location?.displayName) {
    googleEvent.location = ev.location.displayName;
  }

  if (ev.isAllDay) {
    const startDate = String(ev.start?.dateTime || "").slice(0, 10);
    const endDate = String(ev.end?.dateTime || "").slice(0, 10);
    googleEvent.start = { date: startDate };
    googleEvent.end = { date: endDate || startDate };
  } else {
    const startTz = toIanaTimeZone(ev.start?.timeZone);
    const endTz = toIanaTimeZone(ev.end?.timeZone || ev.start?.timeZone);
    googleEvent.start = {
      dateTime: normalizeGraphDateTime(ev.start?.dateTime),
      timeZone: startTz,
    };
    googleEvent.end = {
      dateTime: normalizeGraphDateTime(ev.end?.dateTime),
      timeZone: endTz,
    };
  }

  if (Array.isArray(ev.attendees) && ev.attendees.length) {
    const attendees = ev.attendees
      .filter((a) => a?.emailAddress?.address)
      .map((a) => ({
        email: a.emailAddress.address,
        displayName: a.emailAddress.name || undefined,
        optional: a.type === "optional" || undefined,
      }));
    if (attendees.length) {
      googleEvent.attendees = attendees;
    }
  }

  const rrule = buildRRuleFromOutlookRecurrence(ev.recurrence, Boolean(ev.isAllDay));
  if (rrule) {
    googleEvent.recurrence = [rrule];
  }

  return googleEvent;
}

async function migrateSingleEvent({ userId, event, sourceId, shouldStop }) {
  let payload = event;

  if (!payload) {
    const msToken = await getValidMicrosoftAccessToken(userId);
    const res = await fetchWithRetry(
      `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(
        sourceId
      )}`,
      { headers: { Authorization: `Bearer ${msToken}` } }
    );
    if (res.status === 404) {
      const err = new Error("Calendar event no longer exists in Outlook");
      err.code = "SOURCE_NOT_FOUND";
      throw err;
    }
    if (!res.ok) {
      const err = new Error(
        `Failed to fetch calendar event from Outlook (HTTP ${res.status})`
      );
      err.code = `MS_HTTP_${res.status}`;
      throw err;
    }
    payload = await res.json();
  }

  if (shouldStop()) return { abortedBeforeUpload: true };

  const googleEvent = mapOutlookEventToGoogleEvent(payload);
  const googleToken = await getValidGoogleAccessToken(userId);

  const res = await fetchWithRetry(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${googleToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(googleEvent),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    const err = new Error(
      data?.error?.message || `Google Calendar create failed (HTTP ${res.status})`
    );
    err.code = data?.error?.status || `HTTP_${res.status}`;
    throw err;
  }

  return { destinationId: data.id };
}

/* ============================================================================
 * 4. JOB ORCHESTRATION (Start / Stop / Retry Failed / Status)
 * ========================================================================== */

async function executeFullMigration(job, runnerState) {
  const { userId, sourceAccountId, destinationAccountId, type } = job;
  const shouldStop = () => runnerState.stopRequested;

  let folderToLabel = null;
  if (type === "emails") {
    folderToLabel = await buildFolderToLabelMap(userId);
  }

  const filters = normalizeMigrationFilters(type, job.filters || {});
  const dateFilter = buildGraphDateFilter(type, filters);
  const filterParam = dateFilter ? `&$filter=${encodeURIComponent(dateFilter)}` : "";

  const startUrls =
    type === "emails" && filters.folderIds.length > 0
      ? filters.folderIds.map(
          (folderId) =>
            `https://graph.microsoft.com/v1.0/me/mailFolders/${encodeURIComponent(
              folderId
            )}/messages?$select=id,parentFolderId,isRead,importance&$top=20${filterParam}`
        )
      : type === "emails"
        ? [
            `https://graph.microsoft.com/v1.0/me/messages?$select=id,parentFolderId,isRead,importance&$top=20${filterParam}`,
          ]
        : type === "contacts"
          ? ["https://graph.microsoft.com/v1.0/me/contacts?$top=40"]
          : [`https://graph.microsoft.com/v1.0/me/events?$top=40${filterParam}`];

  const concurrency =
    type === "emails"
      ? EMAIL_CONCURRENCY
      : type === "contacts"
        ? CONTACT_CONCURRENCY
        : EVENT_CONCURRENCY;

  for (const initialUrl of startUrls) {
    if (shouldStop()) break;
    let nextUrl = initialUrl;

    while (nextUrl && !shouldStop()) {
      const msToken = await getValidMicrosoftAccessToken(userId);
      const headers = { Authorization: `Bearer ${msToken}` };
      if (dateFilter) {
        headers.ConsistencyLevel = "eventual";
      }
      const pageRes = await fetchWithRetry(nextUrl, { headers });

      if (!pageRes.ok) {
        const errData = await pageRes.json().catch(() => ({}));
        throw new Error(
          errData?.error?.message ||
            `Microsoft Graph pagination failed for ${type} (HTTP ${pageRes.status})`
        );
      }

      const pageData = await pageRes.json().catch(() => ({}));
      let chunk = Array.isArray(pageData.value) ? pageData.value : [];
      nextUrl = pageData["@odata.nextLink"] || null;

      // If initial count failed (totalCount === 0), grow totalCount dynamically as pages arrive
      if (job.totalCount === 0 && chunk.length > 0) {
        await MigrationJob.findByIdAndUpdate(job._id, {
          $inc: { totalCount: chunk.length },
        });
      }

      // For calendar events, skip expanded occurrences because the seriesMaster creates the whole recurrence
      if (type === "events") {
        const occurrencesCount = chunk.filter((e) => e.type === "occurrence").length;
        if (occurrencesCount > 0) {
          chunk = chunk.filter((e) => e.type !== "occurrence");
          await incrementJobCounter(job._id, { skippedCount: occurrencesCount });
        }
      }

      if (!chunk.length) continue;

      // Batch-skip items already migrated successfully for this (sourceAccount -> destinationAccount) pair
      const sourceIds = chunk.map((item) => item.id).filter(Boolean);
      const completedSet = await findCompletedSourceIds({
        userId,
        sourceAccountId,
        destinationAccountId,
        type,
        sourceIds,
      });

      const toProcess = [];
      let skippedInChunk = 0;

      for (const item of chunk) {
        if (!item?.id) continue;
        if (completedSet.has(item.id)) {
          skippedInChunk++;
        } else {
          toProcess.push(item);
        }
      }

      if (skippedInChunk > 0) {
        await incrementJobCounter(job._id, { skippedCount: skippedInChunk });
      }

      if (!toProcess.length) continue;

      await runWithConcurrency(toProcess, concurrency, shouldStop, async (item) => {
        try {
          let result;
          if (type === "emails") {
            result = await migrateSingleEmail({
              userId,
              sourceId: item.id,
              parentFolderId: item.parentFolderId,
              isRead: item.isRead,
              importance: item.importance,
              folderToLabel,
              shouldStop,
            });
          } else if (type === "contacts") {
            result = await migrateSingleContact({
              userId,
              contact: item,
              sourceId: item.id,
              shouldStop,
            });
          } else {
            result = await migrateSingleEvent({
              userId,
              event: item,
              sourceId: item.id,
              shouldStop,
            });
          }

          if (result?.abortedBeforeUpload) {
            return;
          }

          await recordItemResult({
            userId,
            jobId: job._id,
            sourceAccountId,
            destinationAccountId,
            type,
            sourceId: item.id,
            destinationId: result.destinationId,
            status: "completed",
          });

          await incrementJobCounter(job._id, { migratedCount: 1 });
        } catch (itemErr) {
          await recordItemResult({
            userId,
            jobId: job._id,
            sourceAccountId,
            destinationAccountId,
            type,
            sourceId: item.id,
            destinationId: null,
            status: "failed",
            errorCode: itemErr.code || "MIGRATION_ERROR",
            errorMessage: itemErr.message || "Failed to migrate item",
          });

          await incrementJobCounter(job._id, { failedCount: 1 });
        }
      });
    }
  }
}

async function executeRetryFailedMigration(job, failedSourceIds, runnerState) {
  const { userId, sourceAccountId, destinationAccountId, type } = job;
  const shouldStop = () => runnerState.stopRequested;

  let folderToLabel = null;
  if (type === "emails") {
    folderToLabel = await buildFolderToLabelMap(userId);
  }

  const concurrency =
    type === "emails"
      ? EMAIL_CONCURRENCY
      : type === "contacts"
        ? CONTACT_CONCURRENCY
        : EVENT_CONCURRENCY;

  await runWithConcurrency(
    failedSourceIds,
    concurrency,
    shouldStop,
    async (sourceId) => {
      try {
        let result;
        if (type === "emails") {
          result = await migrateSingleEmail({
            userId,
            sourceId,
            folderToLabel,
            shouldStop,
          });
        } else if (type === "contacts") {
          result = await migrateSingleContact({
            userId,
            sourceId,
            shouldStop,
          });
        } else {
          result = await migrateSingleEvent({
            userId,
            sourceId,
            shouldStop,
          });
        }

        if (result?.abortedBeforeUpload) {
          return;
        }

        await recordItemResult({
          userId,
          jobId: job._id,
          sourceAccountId,
          destinationAccountId,
          type,
          sourceId,
          destinationId: result.destinationId,
          status: "completed",
          incrementRetry: true,
        });

        await incrementJobCounter(job._id, { migratedCount: 1 });
      } catch (itemErr) {
        await recordItemResult({
          userId,
          jobId: job._id,
          sourceAccountId,
          destinationAccountId,
          type,
          sourceId,
          destinationId: null,
          status: "failed",
          errorCode: itemErr.code || "RETRY_ERROR",
          errorMessage: itemErr.message || "Retry failed",
          incrementRetry: true,
        });

        await incrementJobCounter(job._id, { failedCount: 1 });
      }
    }
  );
}

/**
 * BullMQ Worker processor: executes a queued full or retry migration job.
 * Runs cleanly inside either the embedded worker or a standalone worker process.
 */
export async function processQueuedMigrationJob(bullJob) {
  const { migrationJobId, userId, mode, failedSourceIds = [] } = bullJob.data;
  const job = await MigrationJob.findById(migrationJobId);

  if (!job) {
    await releaseUserLock(userId).catch(() => {});
    return;
  }

  if (["completed", "stopped", "failed"].includes(job.status)) {
    await releaseUserLock(userId).catch(() => {});
    await clearJobStop(job._id).catch(() => {});
    return;
  }

  const runnerState = {
    userId: String(userId),
    stopRequested: await isJobStopRequested(job._id),
  };

  const unsubscribeStop = await subscribeToStopSignal(job._id, () => {
    runnerState.stopRequested = true;
  });

  try {
    if (mode === "retry") {
      await executeRetryFailedMigration(job, failedSourceIds, runnerState);
    } else {
      await executeFullMigration(job, runnerState);
    }

    const finalStatus = runnerState.stopRequested ? "stopped" : "completed";
    const finishedJob = await MigrationJob.findByIdAndUpdate(
      job._id,
      { $set: { status: finalStatus, finishedAt: new Date() } },
      { new: true }
    );

    await emitJobProgress(finishedJob, "finished");
    await clearJobStop(job._id).catch(() => {});
    await releaseUserLock(userId).catch(() => {});
  } catch (fatalErr) {
    const maxAttempts = bullJob.opts?.attempts || 1;
    const isFinalAttempt = bullJob.attemptsMade + 1 >= maxAttempts;

    console.error(
      `[Migration ${migrationJobId}] Attempt ${bullJob.attemptsMade + 1}/${maxAttempts} failed:`,
      fatalErr
    );

    if (isFinalAttempt) {
      const failedJob = await MigrationJob.findByIdAndUpdate(
        job._id,
        {
          $set: {
            status: "failed",
            errorMessage: fatalErr?.message || "Migration failed unexpectedly",
            finishedAt: new Date(),
          },
        },
        { new: true }
      );
      await emitJobProgress(failedJob, "finished");
      await clearJobStop(job._id).catch(() => {});
      await releaseUserLock(userId).catch(() => {});
    }

    throw fatalErr;
  } finally {
    await unsubscribeStop().catch(() => {});
  }
}

/**
 * Starts a full (incremental) migration job for a single workload type.
 * Enforces one active migration at a time per user via Redis distributed lock.
 */
export async function startMigrationJob(userId, type, rawFilters = {}) {
  const filters = normalizeMigrationFilters(type, rawFilters);
  await reconcileStaleJobs(userId);

  const [msAccount, googleAccount] = await Promise.all([
    ConnectedAccount.findOne({ userId, provider: "microsoft" }),
    ConnectedAccount.findOne({ userId, provider: "google" }),
  ]);

  if (!msAccount) {
    const err = new Error("Please connect your Microsoft Outlook account first.");
    err.statusCode = 400;
    throw err;
  }
  if (!googleAccount) {
    const err = new Error("Please connect your Google Workspace account first.");
    err.statusCode = 400;
    throw err;
  }

  const lockAcquired = await acquireUserLock(userId, "pending");
  if (!lockAcquired) {
    const err = new Error(
      "Another migration is already running. Please wait for it to finish or stop it first."
    );
    err.statusCode = 409;
    throw err;
  }

  try {
    let totalCount = 0;
    try {
      totalCount = await fetchFilteredMicrosoftCount(userId, type, filters);
    } catch {
      totalCount = 0;
    }

    const job = await MigrationJob.create({
      userId,
      sourceAccountId: msAccount.providerAccountId,
      destinationAccountId: googleAccount.providerAccountId,
      type,
      mode: "full",
      status: "running",
      totalCount,
      migratedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      filters,
      startedAt: new Date(),
    });

    await updateUserLockValue(userId, job._id);
    await clearJobStop(job._id);

    await enqueueMigrationJob(job._id, {
      migrationJobId: String(job._id),
      userId: String(userId),
      type,
      mode: "full",
      filters,
    });

    await emitJobProgress(job, "started");
    return job;
  } catch (err) {
    await releaseUserLock(userId).catch(() => {});
    throw err;
  }
}

/**
 * Retries ONLY previously failed items for a given workload type.
 */
export async function startRetryFailedJob(userId, type) {
  await reconcileStaleJobs(userId);

  const [msAccount, googleAccount] = await Promise.all([
    ConnectedAccount.findOne({ userId, provider: "microsoft" }),
    ConnectedAccount.findOne({ userId, provider: "google" }),
  ]);

  if (!msAccount || !googleAccount) {
    const err = new Error(
      "Both Microsoft Outlook and Google Workspace must be connected to retry failed items."
    );
    err.statusCode = 400;
    throw err;
  }

  const failedDocs = await MigrationItem.find(
    {
      userId,
      sourceAccountId: msAccount.providerAccountId,
      destinationAccountId: googleAccount.providerAccountId,
      type,
      status: "failed",
    },
    { sourceId: 1, _id: 0 }
  ).lean();

  if (!failedDocs.length) {
    const err = new Error(`No failed ${type} found to retry.`);
    err.statusCode = 400;
    throw err;
  }

  const lockAcquired = await acquireUserLock(userId, "pending");
  if (!lockAcquired) {
    const err = new Error(
      "Another migration is already running. Please wait for it to finish or stop it first."
    );
    err.statusCode = 409;
    throw err;
  }

  try {
    const failedSourceIds = failedDocs.map((d) => d.sourceId);

    const job = await MigrationJob.create({
      userId,
      sourceAccountId: msAccount.providerAccountId,
      destinationAccountId: googleAccount.providerAccountId,
      type,
      mode: "retry",
      status: "running",
      totalCount: failedSourceIds.length,
      migratedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      startedAt: new Date(),
    });

    await updateUserLockValue(userId, job._id);
    await clearJobStop(job._id);

    await enqueueMigrationJob(job._id, {
      migrationJobId: String(job._id),
      userId: String(userId),
      type,
      mode: "retry",
      failedSourceIds,
    });

    await emitJobProgress(job, "started");
    return job;
  } catch (err) {
    await releaseUserLock(userId).catch(() => {});
    throw err;
  }
}

/**
 * Requests a graceful stop for an active or queued migration job across any worker instance.
 */
export async function stopMigrationJob(userId, jobId) {
  if (!mongoose.Types.ObjectId.isValid(jobId)) {
    const err = new Error("Invalid migration job ID.");
    err.statusCode = 400;
    throw err;
  }

  const job = await MigrationJob.findOne({ _id: jobId, userId });
  if (!job) {
    const err = new Error("Migration job not found.");
    err.statusCode = 404;
    throw err;
  }

  if (["completed", "stopped", "failed"].includes(job.status)) {
    return job;
  }

  await requestJobStop(job._id);

  const queue = getMigrationQueue();
  const bullJob = await queue.getJob(String(job._id)).catch(() => null);
  const state = bullJob ? await bullJob.getState().catch(() => null) : null;

  // If still waiting in queue (not picked up by a worker yet), cancel immediately
  if (state === "waiting" || state === "delayed") {
    await bullJob.remove().catch(() => {});
    job.status = "stopped";
    job.finishedAt = new Date();
    await job.save();
    await clearJobStop(job._id).catch(() => {});
    await releaseUserLock(userId).catch(() => {});
    await emitJobProgress(job, "finished");
    return job;
  }

  // If no longer in BullMQ at all, reconcile to stopped
  if (state !== "active") {
    job.status = "stopped";
    job.finishedAt = new Date();
    await job.save();
    await clearJobStop(job._id).catch(() => {});
    await releaseUserLock(userId).catch(() => {});
    await emitJobProgress(job, "finished");
    return job;
  }

  // Active in a worker: flag stopping and let in-flight item finish cleanly
  job.status = "stopping";
  await job.save();
  await emitJobProgress(job, "stopping");
  return job;
}
