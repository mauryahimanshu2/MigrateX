import { connectDB } from "./config/db.js";
import { closeRedisConnections } from "./config/redis.js";
import {
  closeMigrationQueue,
  startMigrationWorker,
} from "./queues/migrationQueue.js";
import { processQueuedMigrationJob } from "./services/migrationEngine.js";

async function startStandaloneWorker() {
  await connectDB();
  startMigrationWorker(processQueuedMigrationJob);

  const shutdown = async (signal) => {
    console.log(`[Worker] Received ${signal}. Shutting down gracefully...`);
    await closeMigrationQueue();
    await closeRedisConnections();
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startStandaloneWorker().catch((err) => {
  console.error("[Worker] Failed to start:", err);
  process.exit(1);
});
