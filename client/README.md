# MigrateX Frontend (Client)

The React + Vite frontend for **MigrateX** — a cloud-to-cloud migration platform for transferring **Emails**, **Contacts**, and **Calendar Events** from **Microsoft Outlook / Microsoft 365** to **Google Workspace / Gmail**.

---

## Features

- **Landing Page & Auth Modal**
  - Clean marketing landing page with an interactive migration preview card (`HeroMigrationCard`)
  - Unified modal-driven authentication flows accessible via dedicated routes (`/login`, `/signup`, `/verify-email`, `/forgot-password`)
- **Complete Authentication Experience**
  - Sign up with email verification via 6-digit OTP
  - Dual login modes: **Email + Password** or **Passwordless Email + OTP**
  - Forgot & Reset Password via OTP
  - Automatic recovery flow if an unverified user attempts to sign up or log in again
- **Secure Token Management**
  - JWT access token stored **in memory only** (never in `localStorage`) to protect against XSS
  - Automatic session rehydration on page reload via `httpOnly` refresh token cookies
  - Axios response interceptor with request queuing for seamless, race-free token refresh on `401` responses
- **OAuth Account Connections**
  - Connect and disconnect **Microsoft Outlook** (Microsoft Entra ID / Graph API) as the source account
  - Connect and disconnect **Google Workspace** (Gmail, People, Calendar APIs) as the destination account
  - Inspect source item counts, list Outlook mail folders, and preview filtered item counts before migrating
- **Migration Dashboard & Real-Time Progress**
  - Migrate **Emails**, **Contacts**, and **Calendar Events** individually
  - Optional filtering by date range (`fromDate`, `toDate`) and Outlook mail folders (`folderIds`)
  - Real-time migration progress updates via **Server-Sent Events (SSE)** (`EventSource`)
  - Stop an in-progress migration job and retry failed items with detailed recent error visibility
- **Optimized Production Build**
  - Route-level code splitting with `React.lazy` & `Suspense`
  - Manual Rollup vendor chunking for MUI, MUI Icons, Axios, and core vendor libraries

---

## Tech Stack

| Category | Technology |
| --- | --- |
| Framework | React 19 |
| Build Tool | Vite 6 |
| Routing | React Router v7 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) + Material UI (MUI v6) & Emotion |
| HTTP Client | Axios (with credentials & token refresh interceptors) |
| Live Updates | Server-Sent Events (`EventSource`) |

---

## Project Structure

```text
client/
├── .env.example                 # Frontend environment variable template
├── .gitignore
├── index.html                   # HTML entry point
├── package.json
├── vite.config.js               # Vite config, dev proxy (/api -> :5000), manual chunks
├── public/
│   └── favicon.svg
└── src/
    ├── main.jsx                 # React root, BrowserRouter, MUI ThemeProvider, AuthProvider
    ├── App.jsx                  # Route definitions with lazy-loaded pages
    ├── index.css                # Tailwind CSS & global styles
    ├── theme/
    │   └── muiTheme.js          # Custom MUI theme configuration
    ├── context/
    │   └── AuthContext.jsx      # Global auth state, session rehydration & actions
    ├── components/
    │   ├── AuthLayout.jsx       # Shared auth layout wrapper
    │   ├── AuthModal.jsx        # Modal container for login/signup/verify/reset flows
    │   ├── HeroMigrationCard.jsx# Hero visual migration status card
    │   ├── Logo.jsx             # MigrateX brand logo component
    │   ├── Navbar.jsx           # Top navigation bar
    │   └── ProtectedRoute.jsx   # Route guard redirecting unauthenticated users
    ├── pages/
    │   ├── LandingPage.jsx      # Public landing page hosting auth modals
    │   ├── DashboardPage.jsx    # Main OAuth connection & migration control dashboard
    │   ├── LoginPage.jsx        # Password & OTP login view
    │   ├── SignUpPage.jsx       # Account registration view
    │   ├── VerifyEmailPage.jsx  # 6-digit OTP email verification view
    │   └── ForgotPasswordPage.jsx # Password reset request & OTP reset view
    └── services/
        ├── api.js               # Axios instance, in-memory token store & 401 refresh queue
        ├── authService.js       # Auth API calls (/api/auth/*)
        ├── oauthService.js      # Microsoft & Google OAuth API calls (/api/oauth/*)
        └── migrationService.js  # Migration control & SSE stream (/api/migrations/*)
```

---

## Prerequisites

- **Node.js** `v18+` (recommended `v20+`)
- **npm** `v9+`
- Running **MigrateX Backend** server (default: `http://localhost:5000`)

---

## Environment Variables

Create a `.env` file in `client/` from `.env.example`:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No | `/api` | Base URL for backend API requests (e.g., `http://localhost:5000/api`). In development, leaving it as `/api` uses the Vite proxy configured in `vite.config.js`. |

> **Note:** When running against a backend on a different origin, ensure `CLIENT_URL` in `server/.env` matches your frontend URL (e.g., `http://localhost:3000`) so CORS with credentials (`withCredentials: true`) works properly.

---

## Getting Started

1. **Install dependencies**
   ```bash
   cd client
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```
   The app will be available at **`http://localhost:3000`**. Requests to `/api/*` are automatically proxied to `http://localhost:5000`.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server on port `3000` with HMR |
| `npm run build` | Build optimized production bundle into `dist/` |
| `npm run preview` | Locally preview the production build from `dist/` |

---

## Routes

| Path | Access | Description |
| --- | --- | --- |
| `/` | Public | Landing page |
| `/login` | Public | Landing page with Login modal open |
| `/signup` | Public | Landing page with Sign Up modal open |
| `/verify-email` | Public | Landing page with Email Verification modal open |
| `/forgot-password` | Public | Landing page with Forgot Password modal open |
| `/dashboard` | Protected | Migration dashboard (requires authenticated session) |
| `*` | Public | Redirects to `/` |
