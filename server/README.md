# MigrateX Backend (Server)

The Node.js + Express backend for **MigrateX** — providing secure authentication, **Microsoft Outlook / Microsoft 365** and **Google Workspace** OAuth 2.0 integrations, and a Redis/BullMQ-backed migration engine for transferring **Emails**, **Contacts**, and **Calendar Events** with real-time Server-Sent Events (SSE) progress updates.

---

## Features

### 1. Authentication & Security
- **User Signup** with `name`, `email`, and `password` (`isActive: false` until verified)
- **Email Verification via Brevo OTP** — 6-digit SHA-256-hashed OTP with configurable expiry
- **Missed OTP Recovery** — if an unverified user tries to sign up or log in again, a fresh verification OTP is sent automatically
- **Two Login Methods**:
  1. Email + Password (`POST /api/auth/login`)
  2. Passwordless Email + OTP (`POST /api/auth/login-otp/request` + `POST /api/auth/login-otp/verify`)
- **Forgot & Reset Password** via Email OTP (automatically invalidates existing refresh tokens)
- **JWT Access & Refresh Tokens** — token rotation, `httpOnly` cookies, and JSON responses
- **Security Hardening** — `helmet`, strict CORS with credentials, Zod request & environment validation, and route-level rate limiting (`authLimiter`, `otpLimiter`)

### 2. OAuth 2.0 Cloud Integrations
- **Microsoft Outlook (Source)** via Microsoft Entra ID & Microsoft Graph API
  - Connect/disconnect account with encrypted OAuth tokens at rest (`AES-256-GCM`)
  - Fetch total item counts (emails, contacts, events), list mail folders, and preview filtered counts
- **Google Workspace (Destination)** via Gmail, People (Contacts), and Calendar APIs
  - Connect/disconnect account with encrypted OAuth tokens at rest and automatic token refresh

### 3. Background Migration Engine & Live Streaming
- **Supported Workloads**: `emails`, `contacts`, and `events` (with Windows-to-IANA timezone mapping)
- **Selective Filtering**: Filter migrations by `fromDate`, `toDate`, and Outlook `folderIds`
- **Item-Level Tracking & Deduplication**: Each migrated/failed item is tracked in MongoDB (`MigrationItem`) per source/destination account pair
- **Job Controls**: Start, gracefully stop (`stopping` -> `stopped`), and retry only failed items (`retry-failed`)
- **Redis + BullMQ Architecture**: Runs with an embedded worker by default (`RUN_EMBEDDED_WORKER=true`) or scales horizontally via a standalone worker process (`npm run worker`)
- **Real-Time Progress**: Pub/Sub-backed **Server-Sent Events (SSE)** stream at `GET /api/migrations/stream`

---

## Tech Stack

| Category | Technology |
| --- | --- |
| Runtime | Node.js (ES Modules) |
| Framework | Express 4 |
| Database | MongoDB + Mongoose 8 |
| Queue & Pub/Sub | Redis (`ioredis`) + BullMQ 6 |
| Validation | Zod 3 |
| Auth & Crypto | `jsonwebtoken`, `bcryptjs`, Node `crypto` (AES encryption & SHA-256 OTP hashing) |
| Email Service | Brevo Transactional Email API |
| Security | `helmet`, `cors`, `cookie-parser`, `express-rate-limit` |

---

## Project Structure

```text
server/
├── .env.example                       # Environment variable template
├── .gitignore
├── package.json
├── README.md
└── src/
    ├── index.js                       # HTTP server entry point (+ optional embedded worker)
    ├── worker.js                      # Standalone BullMQ migration worker entry point
    ├── app.js                         # Express app, middlewares & route mounting
    ├── config/
    │   ├── env.js                     # Zod-validated environment configuration
    │   ├── db.js                      # MongoDB connection helper
    │   └── redis.js                   # Redis connection manager & graceful shutdown
    ├── models/
    │   ├── user.model.js              # User schema, password hashing & OTP fields
    │   ├── connectedAccount.model.js  # Encrypted Microsoft & Google OAuth tokens
    │   ├── migrationJob.model.js      # Job metadata, filters, counts & status
    │   └── migrationItem.model.js     # Per-item migration status, errors & retries
    ├── validations/
    │   └── auth.validation.js         # Zod schemas for all auth endpoints
    ├── middlewares/
    │   ├── auth.middleware.js         # JWT access token verification guard
    │   ├── validate.middleware.js     # Reusable Zod request body validator
    │   ├── rateLimit.middleware.js    # Auth & OTP rate limiters
    │   └── error.middleware.js        # 404 & centralized error handler
    ├── queues/
    │   └── migrationQueue.js          # BullMQ queue, worker bootstrap & Redis event pub/sub
    ├── services/
    │   └── migrationEngine.js         # Core Outlook -> Google migration logic & job lifecycle
    ├── controllers/
    │   ├── auth.controller.js         # Auth route handlers
    │   ├── oauth.controller.js        # Microsoft & Google OAuth handlers + previews
    │   └── migration.controller.js    # Migration start/stop/retry/status & SSE stream
    ├── routes/
    │   ├── auth.routes.js             # /api/auth/*
    │   ├── oauth.routes.js            # /api/oauth/*
    │   └── migration.routes.js        # /api/migrations/*
    └── utils/
        ├── crypto.js                  # AES encryption/decryption for OAuth tokens
        ├── email.js                   # Brevo transactional email sender
        ├── googleOAuth.js             # Google OAuth URL, token exchange & refresh helpers
        ├── microsoftOAuth.js          # Microsoft OAuth URL, token exchange & Graph helpers
        ├── otp.js                     # 6-digit OTP generator & SHA-256 hashing
        ├── timezoneMap.js             # Windows timezone to IANA timezone mapping
        └── token.js                   # JWT signing/verification & cookie helpers
```

---

## Prerequisites

- **Node.js** `v18+` (recommended `v20+`)
- **MongoDB** (local instance or MongoDB Atlas)
- **Redis** `v6+` (required by BullMQ for job queues and SSE pub/sub)
- **Brevo Account** (API key + verified sender email for OTP delivery)
- **Microsoft Entra ID App Registration** (for Outlook OAuth 2.0)
- **Google Cloud Console OAuth 2.0 Credentials** (with Gmail, People, and Calendar APIs enabled)

---

## Environment Variables

Create a `.env` file in `server/` from `.env.example`:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Port for the Express HTTP server |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `CLIENT_URL` | No | `http://localhost:3000` | Allowed frontend origin for CORS & OAuth redirects |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string |
| `JWT_ACCESS_SECRET` | **Yes** | — | Secret for signing access tokens (min 16 chars) |
| `JWT_REFRESH_SECRET` | **Yes** | — | Secret for signing refresh tokens (min 16 chars) |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Refresh token lifetime |
| `OTP_EXPIRES_MINUTES` | No | `10` | OTP validity duration in minutes |
| `BREVO_API_KEY` | **Yes** | — | Brevo transactional email API key |
| `BREVO_SENDER_EMAIL` | **Yes** | — | Verified sender email address in Brevo |
| `BREVO_SENDER_NAME` | No | `MigrateX Auth` | Display name for outgoing emails |
| `TOKEN_ENCRYPTION_KEY` | Prod **Yes** | `""` | Secret used to encrypt OAuth tokens (min 32 chars in `production`) |
| `MICROSOFT_TENANT_ID` | No | `common` | Azure AD / Entra ID tenant ID |
| `MICROSOFT_CLIENT_ID` | For OAuth | `""` | Microsoft Entra application client ID |
| `MICROSOFT_CLIENT_SECRET` | For OAuth | `""` | Microsoft Entra client secret |
| `MICROSOFT_REDIRECT_URI` | No | `http://localhost:5000/api/oauth/microsoft/callback` | Microsoft OAuth callback URL |
| `GOOGLE_CLIENT_ID` | For OAuth | `""` | Google Cloud OAuth 2.0 client ID |
| `GOOGLE_CLIENT_SECRET` | For OAuth | `""` | Google Cloud OAuth 2.0 client secret |
| `GOOGLE_REDIRECT_URI` | No | `http://localhost:5000/api/oauth/google/callback` | Google OAuth callback URL |
| `REDIS_URL` | No | `redis://127.0.0.1:6379` | Redis connection URL for BullMQ & SSE events |
| `RUN_EMBEDDED_WORKER` | No | `true` | Run the BullMQ worker inside the API process (`false` to run separately) |
| `WORKER_CONCURRENCY` | No | `3` | Number of concurrent migration jobs per worker (`1`–`20`) |

---

## Getting Started

1. **Install dependencies**
   ```bash
   cd server
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Fill in your MongoDB URI, Redis URL, JWT secrets, Brevo credentials, and Microsoft/Google OAuth credentials.

3. **Start MongoDB and Redis**
   Ensure both services are running locally or reachable via `MONGODB_URI` and `REDIS_URL`.

4. **Start the server**
   ```bash
   npm run dev
   ```
   The API server will start on **`http://localhost:5000`** (with the embedded migration worker enabled by default).

5. **Optional: Run the migration worker as a standalone process**
   Set `RUN_EMBEDDED_WORKER=false` in `.env`, then run:
   ```bash
   npm run start   # Terminal 1: API server
   npm run worker  # Terminal 2: Standalone BullMQ worker
   ```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start server with Node's native file watcher (`node --watch src/index.js`) |
| `npm start` | Start server in standard mode (`node src/index.js`) |
| `npm run worker` | Start the standalone BullMQ migration worker (`node src/worker.js`) |

---

## API Endpoints

### Health Check

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Server liveness check (`{ success: true, status: "ok" }`) |

### Authentication (`/api/auth`)

| Method | Endpoint | Auth | Body | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/signup` | Public | `{ name, email, password }` | Register user (`isActive: false`) and send verification OTP via Brevo |
| `POST` | `/verify-email` | Public | `{ email, otp }` | Verify 6-digit OTP and activate account (`isActive: true`) |
| `POST` | `/resend-otp` | Public | `{ email }` | Resend email verification OTP |
| `POST` | `/login` | Public | `{ email, password }` | Login with email & password (triggers verification OTP if unverified) |
| `POST` | `/login-otp/request` | Public | `{ email }` | Request a 6-digit login OTP |
| `POST` | `/login-otp/verify` | Public | `{ email, otp }` | Verify login OTP and issue access/refresh tokens |
| `POST` | `/forgot-password` | Public | `{ email }` | Send password reset OTP |
| `POST` | `/reset-password` | Public | `{ email, otp, newPassword }` | Reset password and invalidate old refresh tokens |
| `POST` | `/refresh-token` | Public | `{ refreshToken? }` or Cookie | Rotate and issue new `accessToken` and `refreshToken` |
| `POST` | `/logout` | Protected | — | Invalidate refresh token in DB and clear auth cookies |
| `GET` | `/me` | Protected | — | Return the authenticated user's profile |

### OAuth Integrations (`/api/oauth`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/status` | Protected | Connection status for Microsoft Outlook & Google Workspace |
| `GET` | `/microsoft/url` | Protected | Generate Microsoft Entra ID OAuth 2.0 authorization URL |
| `GET` | `/microsoft/callback` | Callback | Handle Microsoft OAuth callback and store encrypted tokens |
| `GET` | `/microsoft/counts` | Protected | Fetch total Outlook email, contact, and calendar event counts |
| `GET` | `/microsoft/folders` | Protected | List Outlook mail folders |
| `POST` | `/microsoft/preview-count` | Protected | Preview filtered item count (`{ type, filters }`) |
| `DELETE` | `/microsoft/disconnect` | Protected | Disconnect Microsoft Outlook account |
| `GET` | `/google/url` | Protected | Generate Google Workspace OAuth 2.0 authorization URL |
| `GET` | `/google/callback` | Callback | Handle Google OAuth callback and store encrypted tokens |
| `DELETE` | `/google/disconnect` | Protected | Disconnect Google Workspace account |

### Migrations (`/api/migrations`)

| Method | Endpoint | Auth | Body | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/status` | Protected | — | Get active job and per-workload summaries (completed, failed, recent errors) |
| `GET` | `/stream` | Protected | — | Subscribe to real-time migration progress via Server-Sent Events (SSE) |
| `POST` | `/start` | Protected | `{ type, filters? }` | Start a migration (`emails`, `contacts`, or `events`) with optional `{ fromDate, toDate, folderIds }` |
| `POST` | `/retry-failed` | Protected | `{ type }` | Retry failed items for a given workload |
| `POST` | `/:jobId/stop` | Protected | — | Request graceful stop for a running migration job |
