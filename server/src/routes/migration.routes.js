import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  getMigrationStatus,
  retryFailedMigration,
  startMigration,
  stopMigration,
  streamMigrationProgress,
} from "../controllers/migration.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/status", getMigrationStatus);
router.get("/stream", streamMigrationProgress);
router.post("/start", startMigration);
router.post("/retry-failed", retryFailedMigration);
router.post("/:jobId/stop", stopMigration);

export default router;
