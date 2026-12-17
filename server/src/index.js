import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { closeRedisConnections } from "./config/redis.js";
import { createApp } from "./app.js";
import {
  closeMigrationQueue,
  startMigrationWorker,
} from "./queues/migrationQueue.js";
import { processQueuedMigrationJob } from "./services/migrationEngine.js";

async function startServer() {
  await connectDB();

  if (env.RUN_EMBEDDED_WORKER) {
    startMigrationWorker(processQueuedMigrationJob);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`Server running on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) {
      process.exit(1);
    }
    shuttingDown = true;
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);

    const forceExitTimer = setTimeout(() => process.exit(1), 5000);
    forceExitTimer.unref();

    server.close(async () => {
      await closeMigrationQueue();
      await closeRedisConnections();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer();
