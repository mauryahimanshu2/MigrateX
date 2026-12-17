import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import authRoutes from "./routes/auth.routes.js";
import oauthRoutes from "./routes/oauth.routes.js";
import migrationRoutes from "./routes/migration.routes.js";
import { notFoundHandler, errorHandler } from "./middlewares/error.middleware.js";

export function createApp() {
  const app = express();

  // Trust first proxy so rate-limiters & req.ip see real client IPs behind Nginx/Render/etc.
  app.set("trust proxy", 1);

  // Security & parsing middlewares
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // Health check route
  app.get("/health", (_req, res) => {
    res.status(200).json({ success: true, status: "ok" });
  });

  // Auth, OAuth & Migration routes
  app.use("/api/auth", authRoutes);
  app.use("/api/oauth", oauthRoutes);
  app.use("/api/migrations", migrationRoutes);

  // 404 & central error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
