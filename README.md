# DevGuard AI

**Autonomous Site Reliability Engineering (SRE) platform** for monitoring applications, detecting incidents, investigating root causes with AI, proposing safe remediation plans, and verifying service recovery under mandatory human-in-the-loop approval.

---

## Key Features

- **Project & Service Registry**: Full CRUD management for projects and monitored HTTP/API endpoints with configurable check intervals (`10`–`3600` seconds) and SSRF metadata protection.
- **Periodic Monitoring Engine**: Node.js background probe engine tracking HTTP status, latency, uptime percentages, and consecutive failures in PostgreSQL, with automatic incident creation and recovery resolution.
- **AI Root Cause Investigations**: Configurable OpenRouter or NVIDIA NIM integration analyzing incident context and recent monitoring checks to produce severity, impact, root cause, and troubleshooting steps.
- **Approval-Gated Remediation & Verification**: AI-generated recovery plans restricted to an explicit allowlist of safe actions (`http_health_probe`, `reset_failure_counter`, `pause_monitoring`, `resume_monitoring`, `manual_runbook`). Execution is blocked until explicitly approved by an operator (`409 SafeguardBlocked`), logged in `remediation_audit_logs`, and followed by an automatic post-execution health check (`remediation_verifications`).
- **Multi-Step Agent Activity**: Supervised 5-step workflow (`gather_evidence` → `investigate_incident` → `generate_remediation` → `await_human_approval` → `execute_and_verify`) with retry caps, duplicate-run prevention, and step-by-step auditability.
- **Security Controls**: Timing-safe API key authentication (`x-api-key` or `Authorization: Bearer`), sliding-window rate limiting, Helmet security headers, parameterized SQL queries, and `trust proxy` support.

---

## Architecture

```text
┌──────────────────────┐       /api/*        ┌──────────────────────────┐
│   React + Tailwind   │ ──────────────────► │  Node.js + Express API   │
│   (Vite / Nginx)     │                     │  • Auth & Rate Limiter   │
└──────────────────────┘                     │  • Monitoring Engine     │
                                             │  • AI Investigation Svc  │
                                             │  • Remediation & Agent   │
                                             └────────────┬─────────────┘
                                                          │
                         ┌────────────────────────────────┴────────────────┐
                         ▼                                                 ▼
             ┌───────────────────────┐                         ┌───────────────────────┐
             │     PostgreSQL 16     │                         │  OpenRouter / NVIDIA  │
             │  10 relational tables │                         │  Chat Completions API │
             └───────────────────────┘                         └───────────────────────┘
```

### Repository Layout

```text
Dev Guard/
├── backend/
│   ├── db/
│   │   ├── schema.sql               # Idempotent PostgreSQL schema (10 tables)
│   │   └── init.js                  # Schema initialization script
│   ├── src/
│   │   ├── config/                  # env.js, database.js
│   │   ├── middleware/              # auth.js, rateLimiter.js, requestLogger.js, errorHandler.js
│   │   ├── models/                  # project, service, monitoring, incident, investigation, remediation, agent
│   │   ├── routes/                  # REST API routers under /api/*
│   │   ├── services/                # monitoringEngine, aiInvestigationService, remediationService, agentOrchestrator
│   │   ├── utils/                   # validators.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/                       # node:test suites (CRUD, monitoring, AI, remediation, verification, agent, security)
│   ├── .env.example
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── api/client.ts            # Typed API client
│   │   ├── components/              # AppShell, modals, UI primitives
│   │   ├── pages/                   # Overview, Projects, Monitoring, Investigations, Remediation, AgentActivity
│   │   └── types/project.ts
│   ├── .env.example
│   ├── nginx.conf                   # SPA fallback + dynamic Docker DNS /api proxy
│   └── Dockerfile
├── docs/screenshots/                # UI verification screenshots
├── docker-compose.yml               # PostgreSQL + Backend + Frontend stack
└── .gitignore
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, React Router, Phosphor Icons, Geist / Geist Mono
- **Backend**: Node.js 24 (ESM JavaScript), Express.js, `pg`, `helmet`, `cors`, `dotenv`
- **Database**: PostgreSQL 16
- **AI Providers**: OpenRouter (`https://openrouter.ai/api/v1`) or NVIDIA NIM (`https://integrate.api.nvidia.com/v1`)
- **Containers**: Docker & Docker Compose, Nginx 1.27

---

## Screenshots

| Monitoring | AI Investigations |
|---|---|
| ![Monitoring](docs/screenshots/monitoring.png) | ![AI Investigations](docs/screenshots/investigations.png) |

| Agent Activity | Remediation & Verification History |
|---|---|
| ![Agent Activity](docs/screenshots/agent-activity.png) | ![Remediation](docs/screenshots/remediation.png) |

---

## Setup Instructions

### Option 1: Docker Compose (Recommended for Local Stack)

1. Copy `backend/.env.example` to `backend/.env` and fill in your `OPENROUTER_API_KEY` (or `NVIDIA_API_KEY`) and `DEVGUARD_API_KEY`.
2. Start PostgreSQL, backend, and frontend:
   ```bash
   docker-compose up --build -d
   ```
   *(PostgreSQL automatically initializes `backend/db/schema.sql` into the persistent `devguard_pgdata` volume and maps host port `5433:5432` to avoid conflicting with any local PostgreSQL on `5432`.)*
3. Open `http://localhost:8080`.

### Option 2: Local Node.js Development

1. Configure `backend/.env` from `backend/.env.example` with your PostgreSQL credentials and AI key.
2. Initialize the database and start the backend:
   ```bash
   cd backend
   npm install
   npm run db:init
   npm run dev
   ```
3. Start the frontend in a second terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`.

### Option 3: Production Split Deployment (Vercel + Render)

- **Backend & PostgreSQL (`render.yaml`)**: Deploy via Render Blueprint (`devguard-db` + `devguard-backend`). Render runs `npm run db:init` automatically on deploy and exposes `/api/health`.
- **Frontend (`frontend/vercel.json`)**: Import `frontend` as the Root Directory in Vercel (Vite preset), set `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com`, and set `CORS_ORIGIN=https://<your-vercel-app>.vercel.app` on Render.

### Running Tests & Production Build

```bash
npm --prefix backend test
npm --prefix frontend run build
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Default / Example |
|---|---|---|
| `PORT` | Backend HTTP port | `4000` |
| `NODE_ENV` | Runtime environment (`development` \| `production`) | `development` |
| `CORS_ORIGIN` | Comma-separated allowed frontend origins | `http://localhost:5173` |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGSSL` | PostgreSQL connection settings (`PGSSL=true` for managed cloud DBs) | `localhost`, `5432`, `devguard` |
| `DATABASE_URL` | Optional connection string (overrides individual `PG*` fields when set) | — |
| `AUTH_REQUIRED` | Require API key auth on `/api/*` (except `/api/health*`) | `false` (local), `true` (Docker/prod) |
| `DEVGUARD_API_KEY` | Shared secret for `x-api-key` / `Authorization: Bearer` | — |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AI_RATE_LIMIT_MAX` | Sliding-window rate limiting settings | `60000`, `120`, `20` |
| `AI_PROVIDER` | AI provider (`openrouter` or `nvidia`) | `openrouter` |
| `OPENROUTER_API_KEY` / `NVIDIA_API_KEY` | Provider API key (never commit or expose) | — |
| `AI_API_BASE_URL` | OpenAI-compatible base URL | `https://openrouter.ai/api/v1` |
| `AI_MODEL` | Model identifier | `nvidia/nemotron-3.5-super-vl:free` |
| `AI_TIMEOUT_MS` | AI request timeout in milliseconds | `20000` |
| `MONITORING_ENABLED`, `MONITORING_TICK_MS`, `MONITORING_TIMEOUT_MS`, `MONITORING_FAILURE_THRESHOLD` | Background monitoring engine settings | `true`, `10000`, `5000`, `3` |
| `REMEDIATION_TIMEOUT_MS`, `AGENT_MAX_RETRIES` | Remediation timeout & agent retry cap (max `5`) | `10000`, `2` |

### Frontend (`frontend/.env`)

| Variable | Description | Default |
|---|---|---|
| `VITE_API_BASE_URL` | Backend base URL when hosted on a separate domain (leave empty when using Nginx/Vite proxy) | `""` |
| `VITE_DEVGUARD_API_KEY` | API key sent in `x-api-key` header when `AUTH_REQUIRED=true` | `""` |

---

## API Documentation

All endpoints under `/api/*` (except `/api/health` and `/api/health/db`) require `x-api-key` or `Authorization: Bearer <DEVGUARD_API_KEY>` when `AUTH_REQUIRED=true`.

| Group | Endpoints |
|---|---|
| **Health** | `GET /api/health`, `GET /api/health/db` |
| **Projects** | `GET /api/projects`, `GET /api/projects/:id`, `POST /api/projects`, `PUT/PATCH /api/projects/:id`, `DELETE /api/projects/:id` |
| **Services** | `GET /api/projects/:projectId/services`, `POST /api/projects/:projectId/services`, `GET /api/services`, `POST /api/services`, `PUT/PATCH /api/services/:id`, `DELETE /api/services/:id` |
| **Monitoring** | `GET /api/monitoring/overview`, `GET /api/monitoring/checks`, `POST /api/monitoring/check/:serviceId` |
| **Incidents** | `GET /api/incidents`, `PATCH /api/incidents/:id/resolve` |
| **AI Investigations** | `GET /api/investigations/config/status`, `GET /api/investigations`, `GET /api/investigations/:id`, `POST /api/investigations/analyze/:incidentId` |
| **Remediation** | `GET /api/remediations`, `GET /api/remediations/verifications`, `GET /api/remediations/:id`, `POST /api/remediations/generate/:investigationId`, `POST /api/remediations/:id/approve`, `POST /api/remediations/:id/reject`, `POST /api/remediations/:id/execute` |
| **Agent Activity** | `GET /api/agent/runs`, `GET /api/agent/runs/:id`, `POST /api/agent/runs/start/:incidentId`, `POST /api/agent/runs/:id/resume`, `POST /api/agent/runs/:id/approve-and-execute` |
