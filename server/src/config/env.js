import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

// Validate required environment variables at startup so misconfigurations fail early.
const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  CLIENT_URL: z.string().default("http://localhost:3000"),

  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

  JWT_ACCESS_SECRET: z.string().min(16, "JWT_ACCESS_SECRET must be at least 16 characters"),
  JWT_REFRESH_SECRET: z.string().min(16, "JWT_REFRESH_SECRET must be at least 16 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  OTP_EXPIRES_MINUTES: z.coerce.number().int().positive().default(10),

  BREVO_API_KEY: z.string().min(1, "BREVO_API_KEY is required"),
  BREVO_SENDER_EMAIL: z.string().email("BREVO_SENDER_EMAIL must be a valid email"),
  BREVO_SENDER_NAME: z.string().default("MigrateX Auth"),

  // Optional encryption key for stored OAuth tokens (falls back to JWT_ACCESS_SECRET hash)
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(""),

  // Microsoft Outlook OAuth 2.0 (Microsoft Entra ID / Graph API)
  MICROSOFT_TENANT_ID: z.string().default("common"),
  MICROSOFT_CLIENT_ID: z.string().optional().default(""),
  MICROSOFT_CLIENT_SECRET: z.string().optional().default(""),
  MICROSOFT_REDIRECT_URI: z
    .string()
    .default("http://localhost:5000/api/oauth/microsoft/callback"),

  // Google Workspace OAuth 2.0 (Gmail, People/Contacts, Calendar APIs)
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REDIRECT_URI: z
    .string()
    .default("http://localhost:5000/api/oauth/google/callback"),

  // Redis & BullMQ worker settings
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  RUN_EMBEDDED_WORKER: z
    .string()
    .default("true")
    .transform((v) => v.toLowerCase() !== "false"),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(3),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === "production" && data.TOKEN_ENCRYPTION_KEY.length < 32) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["TOKEN_ENCRYPTION_KEY"],
      message: "TOKEN_ENCRYPTION_KEY must be at least 32 characters in production",
    });
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
