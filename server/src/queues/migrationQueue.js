import { EventEmitter } from "node:events";
import { Queue, Worker } from "bullmq";
import { env } from "../config/env.js";
import {
  createRedisClient,
  getRedisClient,
  getRedisSubscriber,
} from "../config/redis.js";

export const MIGRATION_QUEUE_NAME = "migratex-migrations";

const USER_LOCK_TTL_SECONDS = 60 * 60 * 2; // 2 hours safety TTL
const STOP_FLAG_TTL_SECONDS = 60 * 60 * 2; // 2 hours safety TTL
const STOP_CONTROL_CHANNEL = "migratex:control:stop";

const userLockKey = (userId) => `migratex:lock:user:${String(userId)}`;
const stopFlagKey = (jobId) => `migratex:stop:job:${String(jobId)}`;
const progressChannel = (userId) => `migratex:progress:${String(userId)}`;

let migrationQueue = null;
let migrationWorker = null;
let queueConnection = null;
let workerConnection = null;

// Single shared pub/sub fan-out per process for SSE & stop signals
const pubSubEmitter = new EventEmitter();
pubSubEmitter.setMaxListeners(0);
const subscribedChannelRefCounts = new Map();
let subscriberInitialized = false;

function ensureSubscriberInitialized() {
  if (subscriberInitialized) return;
  subscriberInitialized = true;

  const sub = getRedisSubscriber();
  sub.on("message", (channel, message) => {
    pubSubEmitter.emit(channel, message);
  });
}

async function subscribeChannel(channel, listener) {
  ensureSubscriberInitialized();
  const prevCount = subscribedChannelRefCounts.get(channel) || 0;
  subscribedChannelRefCounts.set(channel, prevCount + 1);
  pubSubEmitter.on(channel, listener);

  if (prevCount === 0) {
    await getRedisSubscriber().subscribe(channel);
  }

  return async () => {
    pubSubEmitter.off(channel, listener);
    const nextCount = (subscribedChannelRefCounts.get(channel) || 1) - 1;
    if (nextCount <= 0) {
      subscribedChannelRefCounts.delete(channel);
      await getRedisSubscriber()
        .unsubscribe(channel)
        .catch(() => {});
    } else {
      subscribedChannelRefCounts.set(channel, nextCount);
    }
  };
}

export function getMigrationQueue() {
  if (!migrationQueue) {
    queueConnection = createRedisClient("bullmq-queue");
    migrationQueue = new Queue(MIGRATION_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: { age: 3600, count: 500 },
        removeOnFail: { age: 86400, count: 500 },
      },
    });
  }
  return migrationQueue;
}

export async function enqueueMigrationJob(jobId, payload) {
  const queue = getMigrationQueue();
  return queue.add(`migration:${payload.type}:${payload.mode}`, payload, {
    jobId: String(jobId),
  });
}

/**
 * Distributed per-user lock in Redis so a user can only run one migration at a time
 * even across multiple server instances.
 */
export async function acquireUserLock(userId, jobId) {
  const redis = getRedisClient();
  const result = await redis.set(
    userLockKey(userId),
    String(jobId || "pending"),
    "EX",
    USER_LOCK_TTL_SECONDS,
    "NX"
  );
  return result === "OK";
}

export async function updateUserLockValue(userId, jobId) {
  const redis = getRedisClient();
  await redis.set(userLockKey(userId), String(jobId), "EX", USER_LOCK_TTL_SECONDS);
}

export async function releaseUserLock(userId) {
  const redis = getRedisClient();
  await redis.del(userLockKey(userId));
}

export async function hasUserLock(userId) {
  const redis = getRedisClient();
  const exists = await redis.exists(userLockKey(userId));
  return exists === 1;
}

/**
 * Distributed graceful stop flag + instant Pub/Sub notification to active workers.
 */
export async function requestJobStop(jobId) {
  const redis = getRedisClient();
  const key = String(jobId);
  await redis.set(stopFlagKey(key), "1", "EX", STOP_FLAG_TTL_SECONDS);
  await redis.publish(STOP_CONTROL_CHANNEL, key);
}

export async function isJobStopRequested(jobId) {
  const redis = getRedisClient();
  const val = await redis.get(stopFlagKey(jobId));
  return val === "1";
}

export async function clearJobStop(jobId) {
  const redis = getRedisClient();
  await redis.del(stopFlagKey(jobId));
}

export async function subscribeToStopSignal(jobId, onStop) {
  const targetId = String(jobId);
  const listener = (message) => {
    if (message === targetId) {
      onStop();
    }
  };
  return subscribeChannel(STOP_CONTROL_CHANNEL, listener);
}

/**
 * Publishes real-time migration progress events for a user over Redis Pub/Sub.
 */
export async function publishMigrationEvent(userId, payload) {
  try {
    const redis = getRedisClient();
    await redis.publish(progressChannel(userId), JSON.stringify(payload));
  } catch (err) {
    console.error("[MigrationPubSub] Failed to publish progress:", err.message);
  }
}

/**
 * Subscribes an SSE client to real-time migration events for a specific user.
 * Returns an async unsubscribe function.
 */
export async function subscribeToMigrationEvents(userId, onEvent) {
  const listener = (rawMessage) => {
    try {
      const parsed = JSON.parse(rawMessage);
      onEvent(parsed);
    } catch {
      // Ignore malformed pub/sub payloads
    }
  };
  return subscribeChannel(progressChannel(userId), listener);
}

/**
 * Starts the BullMQ Worker that executes queued migration jobs.
 */
export function startMigrationWorker(processor) {
  if (migrationWorker) return migrationWorker;

  workerConnection = createRedisClient("bullmq-worker");
  migrationWorker = new Worker(MIGRATION_QUEUE_NAME, processor, {
    connection: workerConnection,
    concurrency: env.WORKER_CONCURRENCY,
    lockDuration: 120000, // 2 minutes (auto-renewed while job runs)
  });

  migrationWorker.on("completed", (job) => {
    console.log(`[BullMQ Worker] Completed job ${job.id}`);
  });

  migrationWorker.on("failed", (job, err) => {
    console.error(
      `[BullMQ Worker] Failed job ${job?.id || "unknown"}:`,
      err?.message || err
    );
  });

  let lastWorkerErrorAt = 0;
  migrationWorker.on("error", (err) => {
    const now = Date.now();
    if (now - lastWorkerErrorAt > 10000) {
      lastWorkerErrorAt = now;
      console.error("[BullMQ Worker] Worker error:", err.message);
    }
  });

  console.log(
    `[BullMQ Worker] Listening on "${MIGRATION_QUEUE_NAME}" (concurrency=${env.WORKER_CONCURRENCY})`
  );

  return migrationWorker;
}

export async function closeMigrationQueue() {
  if (migrationWorker) {
    // Pass force=true so shutdown doesn't hang if Redis is unreachable
    await migrationWorker.close(true).catch(() => {});
    migrationWorker = null;
  }
  if (migrationQueue) {
    await migrationQueue.close().catch(() => {});
    migrationQueue = null;
  }
  if (workerConnection) {
    workerConnection.disconnect();
    workerConnection = null;
  }
  if (queueConnection) {
    queueConnection.disconnect();
    queueConnection = null;
  }
}
