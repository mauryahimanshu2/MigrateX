import Redis from "ioredis";
import { env } from "./env.js";

/**
 * Parses REDIS_URL into ioredis/BullMQ-compatible connection options.
 * Automatically enables TLS for `rediss://` URLs (e.g., Upstash, Redis Cloud).
 */
export function createRedisClient(label = "default") {
  const isTls = env.REDIS_URL.startsWith("rediss://");

  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    retryStrategy(times) {
      return Math.min(times * 500, 10000);
    },
    ...(isTls ? { tls: {} } : {}),
  });

  let lastLoggedErrorAt = 0;
  client.on("error", (err) => {
    const now = Date.now();
    if (now - lastLoggedErrorAt > 10000) {
      lastLoggedErrorAt = now;
      console.error(`[Redis:${label}] Connection error:`, err.message);
    }
  });

  client.on("ready", () => {
    console.log(`[Redis:${label}] Connected`);
  });

  return client;
}

let sharedClient = null;
let sharedSubscriber = null;

export function getRedisClient() {
  if (!sharedClient) {
    sharedClient = createRedisClient("client");
  }
  return sharedClient;
}

export function getRedisSubscriber() {
  if (!sharedSubscriber) {
    sharedSubscriber = createRedisClient("subscriber");
  }
  return sharedSubscriber;
}

export async function closeRedisConnections() {
  const tasks = [];
  if (sharedClient) {
    tasks.push(sharedClient.quit().catch(() => sharedClient.disconnect()));
    sharedClient = null;
  }
  if (sharedSubscriber) {
    tasks.push(sharedSubscriber.quit().catch(() => sharedSubscriber.disconnect()));
    sharedSubscriber = null;
  }
  await Promise.all(tasks);
}
