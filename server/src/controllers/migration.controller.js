import { ConnectedAccount } from "../models/connectedAccount.model.js";
import { MigrationJob } from "../models/migrationJob.model.js";
import { MigrationItem } from "../models/migrationItem.model.js";
import {
  formatMigrationJob,
  reconcileStaleJobs,
  startMigrationJob,
  startRetryFailedJob,
  stopMigrationJob,
} from "../services/migrationEngine.js";
import { subscribeToMigrationEvents } from "../queues/migrationQueue.js";

const VALID_TYPES = ["emails", "contacts", "events"];
const formatJob = formatMigrationJob;

/**
 * GET /api/migrations/status
 * Returns active job (if any) and per-workload summaries (completed/failed/recent errors)
 * for the currently connected Microsoft -> Google account pair.
 */
export async function getMigrationStatus(req, res, next) {
  try {
    const userId = req.user._id;
    await reconcileStaleJobs(userId);

    const [activeJob, msAccount, googleAccount] = await Promise.all([
      MigrationJob.findOne({
        userId,
        status: { $in: ["running", "stopping"] },
      }).sort({ createdAt: -1 }),
      ConnectedAccount.findOne({ userId, provider: "microsoft" }),
      ConnectedAccount.findOne({ userId, provider: "google" }),
    ]);

    const summary = {
      emails: { completedCount: 0, failedCount: 0, latestJob: null, recentErrors: [] },
      contacts: { completedCount: 0, failedCount: 0, latestJob: null, recentErrors: [] },
      events: { completedCount: 0, failedCount: 0, latestJob: null, recentErrors: [] },
    };

    if (msAccount && googleAccount) {
      const pairFilter = {
        userId,
        sourceAccountId: msAccount.providerAccountId,
        destinationAccountId: googleAccount.providerAccountId,
      };

      const [itemAgg, latestJobs, recentFailedDocs] = await Promise.all([
        MigrationItem.aggregate([
          { $match: pairFilter },
          {
            $group: {
              _id: { type: "$type", status: "$status" },
              count: { $sum: 1 },
            },
          },
        ]),
        Promise.all(
          VALID_TYPES.map((type) =>
            MigrationJob.findOne({ ...pairFilter, type }).sort({ createdAt: -1 })
          )
        ),
        Promise.all(
          VALID_TYPES.map((type) =>
            MigrationItem.find(
              { ...pairFilter, type, status: "failed" },
              { sourceId: 1, errorCode: 1, errorMessage: 1, retryCount: 1, updatedAt: 1, _id: 0 }
            )
              .sort({ updatedAt: -1 })
              .limit(50)
              .lean()
          )
        ),
      ]);

      for (const row of itemAgg) {
        const t = row._id?.type;
        const s = row._id?.status;
        if (!summary[t]) continue;
        if (s === "completed") summary[t].completedCount = row.count;
        if (s === "failed") summary[t].failedCount = row.count;
      }

      VALID_TYPES.forEach((type, idx) => {
        summary[type].latestJob = formatJob(latestJobs[idx]);
        summary[type].recentErrors = recentFailedDocs[idx] || [];
      });
    }

    return res.status(200).json({
      success: true,
      activeJob: formatJob(activeJob),
      summary,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/migrations/start
 * Body: { type: "emails" | "contacts" | "events", filters?: { fromDate, toDate, folderIds } }
 */
export async function startMigration(req, res, next) {
  try {
    const { type, filters } = req.body || {};
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid migration type. Expected emails, contacts, or events.",
      });
    }

    const job = await startMigrationJob(req.user._id, type, filters);

    return res.status(202).json({
      success: true,
      message: `Started ${type} migration.`,
      job: formatJob(job),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/migrations/:jobId/stop
 * Requests graceful stop for an active migration job.
 */
export async function stopMigration(req, res, next) {
  try {
    const { jobId } = req.params;
    const job = await stopMigrationJob(req.user._id, jobId);

    return res.status(200).json({
      success: true,
      message: "Stop requested. Finishing in-flight item cleanly.",
      job: formatJob(job),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/migrations/retry-failed
 * Body: { type: "emails" | "contacts" | "events" }
 */
export async function retryFailedMigration(req, res, next) {
  try {
    const { type } = req.body || {};
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid migration type. Expected emails, contacts, or events.",
      });
    }

    const job = await startRetryFailedJob(req.user._id, type);

    return res.status(202).json({
      success: true,
      message: `Started retrying failed ${type}.`,
      job: formatJob(job),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/migrations/stream
 * Server-Sent Events (SSE) endpoint that pushes real-time migration progress
 * from Redis Pub/Sub to the authenticated user's dashboard.
 */
export async function streamMigrationProgress(req, res, next) {
  try {
    const userId = req.user._id;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no"); // Disable nginx proxy buffering
    res.flushHeaders?.();

    const writeEvent = (eventName, payload) => {
      if (res.writableEnded) return;
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    // Initial connected handshake
    writeEvent("connected", { ok: true, timestamp: Date.now() });

    const unsubscribe = await subscribeToMigrationEvents(userId, (payload) => {
      writeEvent(payload?.event || "progress", payload);
    });

    // Keep-alive heartbeat every 25s so proxies/load balancers don't close idle SSE streams
    const heartbeatId = setInterval(() => {
      if (!res.writableEnded) {
        res.write(`: heartbeat ${Date.now()}\n\n`);
      }
    }, 25000);

    let cleanedUp = false;
    const cleanup = async () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearInterval(heartbeatId);
      await unsubscribe().catch(() => {});
    };

    req.on("close", cleanup);
    req.on("error", cleanup);
  } catch (error) {
    return next(error);
  }
}
