# MigrateX

**MigrateX** is a full-stack cloud migration platform for transferring **Emails**, **Contacts**, and **Calendar Events** from **Microsoft Outlook / Microsoft 365** to **Google Workspace / Gmail** with real-time progress tracking, selective filtering, and resumable/retryable background jobs.

---

## Repository Structure

```text
MigrateX/
├── client/          # React 19 + Vite + Tailwind CSS + MUI frontend
├── server/          # Node.js + Express + MongoDB + Redis/BullMQ backend
├── .gitignore       # Root Git ignore rules
└── README.md        # Project overview
```

- **Frontend Documentation:** [client/README.md](./client/README.md)
- **Backend Documentation:** [server/README.md](./server/README.md)

---

## Quick Start

### Prerequisites
- Node.js `v18+`
- MongoDB (local or Atlas)
- Redis `v6+`
- Brevo API key (for OTP emails)
- Microsoft Entra ID & Google Cloud OAuth 2.0 credentials

### 1. Start the Backend
```bash
cd server
npm install
cp .env.example .env
# Fill in your credentials in server/.env
npm run dev
```
Backend runs at **`http://localhost:5000`**.

### 2. Start the Frontend
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Frontend runs at **`http://localhost:3000`** and proxies `/api` requests to the backend.
