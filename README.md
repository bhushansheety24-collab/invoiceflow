# InvoiceFlow

**Your invoices. Your approvals. One simple workspace.**

InvoiceFlow is an invoice and approval management MVP built for the Volopay Product & Tech assignment: **“Build a business that runs on Claude, with no AI inside it.”**

Claude does all reasoning and content generation. InvoiceFlow contains **no OpenAI, Anthropic or other AI API integration**, no AI SDKs and no AI keys. Claude interacts with the application only through a remote **Model Context Protocol (MCP)** server. Every tool call writes to or reads from a real NestJS API backed by PostgreSQL, and the dashboard displays the same persistent records.

---

## 1. Problem and solution

Small businesses, freelancers, agencies and finance teams still manage vendor invoices and approvals with spreadsheets and email threads. Deadlines are missed, approvals are undocumented and totals are unreliable.

InvoiceFlow provides:

- A REST API for invoice CRUD and approval decisions.
- A remote Streamable HTTP MCP server exposing seven tools to Claude.
- A responsive Next.js dashboard showing the same real data.
- Exact decimal currency handling, audit history and guarded status transitions.

### End-to-end example

> “Create an invoice for ABC Technologies for ₹45,000. The invoice is for software development services, due on December 15, 2026.”

Claude calls `create_invoice` → MCP validates → NestJS validates → PostgreSQL stores the invoice → Claude receives the saved record. Opening the InvoiceFlow dashboard shows ABC Technologies, ₹45,000.00, the description, 15 Dec 2026 and **PENDING**. The user can edit, approve or reject it; changes persist in PostgreSQL.

---

## 2. Architecture

```text
Claude (reasoning only)
   │  Streamable HTTP + Bearer token
   ▼
mcp-server (official TypeScript MCP SDK, stateless)
   │  x-api-key + HTTPS fetch
   ▼
backend (NestJS REST API, DTO validation, guards)
   │  Prisma ORM
   ▼
PostgreSQL (Neon in production)
   ▲
   │  /api/* route (reuses backend services, Prisma)
frontend (Next.js App Router dashboard)
```

> ⚠️ **Temporary public demo mode:** dashboard password authentication has been removed. Use **dummy invoice data only** until authentication is restored. Do not enter real or customer invoices.

Security model:

- The dashboard is public: no login page, no session cookie, no auth redirects.
- The dashboard's `/api/*` route runs the backend service code (`backend/src`) inside Next.js and connects to PostgreSQL directly. The browser never sees `DATABASE_URL`. The REST backend serves the MCP server.
- MCP clients authenticate with `MCP_API_KEY` via `Authorization: Bearer …`.
- MCP server authenticates to the backend with the shared backend `API_KEY` (rotate MCP and backend together if it is changed).
- `.env` files are gitignored and secrets are never committed.
- CORS origins are explicit; Helmet is enabled on the backend and MCP server.
- Never copy real secrets into `.env.example`, scripts or documentation.
- Restore dashboard authentication before using this application with real invoice data.

---

## 3. Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS 3, shadcn-style Radix components, Lucide, Recharts, TanStack Query, Sonner |
| Backend | NestJS 11, TypeScript, class-validator, Prisma 6, PostgreSQL |
| MCP | Official `@modelcontextprotocol/sdk` 1.32.2, Streamable HTTP transport, Zod validation |
| Infrastructure | Neon PostgreSQL, Vercel, Render |

Application dependency versions are pinned; the root `concurrently` dev dependency uses a compatible caret range. Node.js 20+ is required; Render services are configured for Node 22.

---

## 4. Project structure

```text
invoiceflow/
├── frontend/
│   ├── app/                 # dashboard, invoices, approvals, settings, API route
│   ├── components/          # UI primitives, layout, invoice dialogs
│   ├── hooks/
│   ├── lib/                 # API client, types, formatting utilities
│   └── types/
├── backend/
│   ├── prisma/              # schema, migrations, demo seed
│   └── src/
│       ├── approvals/
│       ├── auth/
│       ├── common/
│       ├── config/
│       ├── dashboard/
│       ├── invoices/
│       ├── prisma/
│       ├── settings/
│       ├── app.module.ts
│       └── main.ts
├── mcp-server/
│   └── src/
│       ├── backend/         # real HTTP client to the NestJS API
│       ├── config/
│       ├── tools/           # seven MCP tools
│       └── index.ts         # Express + Streamable HTTP transport
├── scripts/mcp-smoke.mjs
├── render.yaml
└── README.md
```

---

## 5. Local installation

### 5.1 Start PostgreSQL

```bash
docker run -d --name invoiceflow-postgres \
  -e POSTGRES_PASSWORD=invoiceflow \
  -e POSTGRES_USER=invoiceflow \
  -e POSTGRES_DB=invoiceflow \
  -p 5432:5432 postgres:16-alpine
```

If port 5432 is already used, map `5433:5432` and change the port in `DATABASE_URL`.

### 5.2 Install dependencies

From the repository root:

```bash
npm install
npm run prisma:generate
```

The root `allowScripts` manifest pins the required Prisma/esbuild install scripts, so no npm 11-only approval command is needed.

### 5.3 Configure environment variables

```bash
cp backend/.env.example backend/.env
cp mcp-server/.env.example mcp-server/.env
cp frontend/.env.example frontend/.env.local
```

Generate two independent secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | backend, frontend | PostgreSQL connection string |
| `API_KEY` | backend, mcp-server | Shared backend secret (`x-api-key`) |
| `MCP_API_KEY` | mcp-server | Bearer token Claude must present |
| `BACKEND_API_URL` | mcp-server | Backend base URL, no trailing slash |
| `CORS_ORIGIN` | backend | Comma-separated allowed browser origins |
| `MCP_CORS_ORIGIN` | mcp-server | Optional comma-separated MCP browser origins |
| `PORT` | backend / mcp-server | `4000` / `3001` locally |

Dashboard auth secrets are intentionally unused in public demo mode. Do not configure `SESSION_SECRET`, `DASHBOARD_PASSWORD_HASH`, `DASHBOARD_PASSWORD` or `COOKIE_SECURE` in the frontend.

### 5.4 Migrate and seed

```bash
npm run prisma:migrate --workspace backend -- --name init
npm run prisma:seed --workspace backend
```

The seed creates five invoices marked `isDemo: true` and labelled **Demo** in the UI. They are clearly fictional demo records, not real transactions.

### 5.5 Run the services

In three terminals:

```bash
npm run dev:backend
npm run dev:mcp
npm run dev:frontend
```

URLs:

- Dashboard: `http://localhost:3000`
- Backend health: `http://localhost:4000/health`
- MCP health: `http://localhost:3001/health`
- MCP endpoint: `http://localhost:3001/mcp`

Visit the dashboard directly at `http://localhost:3000` — there is no login step in public demo mode. `/api/*` requests fail closed with `CONFIG_ERROR` if `DATABASE_URL` is missing. Use dummy invoice data only.

---

## 6. REST API

All protected endpoints require `x-api-key: <API_KEY>`.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/invoices` | Create invoice |
| `GET` | `/invoices` | Paginated list with `page`, `limit`, `status`, `vendorName`, `sortBy`, `sortOrder` |
| `GET` | `/invoices/:id` | Invoice detail with approval history |
| `PATCH` | `/invoices/:id` | Edit invoice (paid invoices are immutable) |
| `DELETE` | `/invoices/:id` | Delete only pending invoices |
| `POST` | `/invoices/:id/approve` | Approve a pending invoice |
| `POST` | `/invoices/:id/reject` | Reject a pending invoice |
| `GET` | `/approvals` | Approval history |
| `GET` | `/dashboard/stats` | Real dashboard statistics |
| `GET` | `/settings` | Workspace settings |
| `PATCH` | `/settings` | Update workspace settings |
| `GET` | `/health` | Public health check |

Success responses are `{ "success": true, "data": … }`; failures are `{ "success": false, "error": { "code", "message", "details?" } }`.

Amounts are decimal strings such as `"45000.00"` and stored as PostgreSQL `DECIMAL(14,2)`. No floating-point arithmetic is used for financial calculations. Outstanding totals are grouped by currency; no FX conversion is invented.

---

## 7. Claude MCP connection

### Claude Desktop

Use **Settings → Connectors → Add custom connector**:

- URL: `https://<your-mcp-service>.onrender.com/mcp`
- Authentication: Bearer token
- Token: `<MCP_API_KEY>`

### Claude Code CLI

```bash
claude mcp add --transport http invoiceflow \
  https://<your-mcp-service>.onrender.com/mcp \
  --header "Authorization: Bearer <MCP_API_KEY>"
```

### Raw JSON-RPC example

```bash
curl -X POST https://<your-mcp-service>.onrender.com/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <MCP_API_KEY>" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_invoice","arguments":{"vendorName":"ABC Technologies","description":"Software development services","amount":"45000.00","currency":"INR","dueDate":"2026-12-15"}}}'
```

### Available tools

| Tool | Parameters | Behaviour |
|---|---|---|
| `create_invoice` | `vendorName`, `description`, `amount`, `currency` (optional, default INR), `dueDate` | Saves a real PENDING invoice |
| `get_invoices` | `status?`, `vendorName?`, `limit?` | Lists real invoices with pagination |
| `get_invoice_by_id` | `invoiceId` | Reads one invoice + approvals |
| `update_invoice` | `invoiceId`, plus at least one of `vendorName`, `description`, `amount`, `dueDate` | Updates a real invoice |
| `approve_invoice` | `invoiceId`, `comments?` | Approves a PENDING invoice |
| `reject_invoice` | `invoiceId`, `comments?` | Rejects a PENDING invoice |
| `get_dashboard_stats` | none | Reads real dashboard aggregates |

Every tool validates inputs, calls the backend, returns structured content and reports real backend errors with `isError: true`. No tool fabricates success.

---

## 8. Testing

With backend and MCP running:

```bash
MCP_API_KEY=<your MCP_API_KEY> node scripts/mcp-smoke.mjs
```

The smoke test requires `MCP_API_KEY` and verifies initialize, all seven tools, real invoice creation via MCP, real detail read, approval, rejection of an invalid second approval, and dashboard statistics. It creates real records in the configured PostgreSQL database; do not point it at production unless that is intended.

Recommended manual checks:

1. Ask Claude to create the ABC Technologies invoice above.
2. Confirm the record with `GET /invoices?limit=10` or the Invoices page.
3. Edit it in the dashboard and refresh to confirm persistence.
4. Ask Claude to approve it, then check the Approvals page.
5. Reject a different pending invoice and confirm the audit trail.
6. Send invalid inputs (`amount: "12.345"`, `dueDate: "2026-02-30"`, missing bearer token) and confirm errors.
7. Stop the backend and confirm MCP returns a real `BACKEND_UNAVAILABLE` error rather than fake success.

---

## 9. Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the complete environment-variable checklist, exact dashboard settings, build/start commands, health checks and Claude connection steps.

Summary:

- `render.yaml` deploys backend and MCP independently; both use Node 22 and the Starter plan.
- Neon is the database; Render must supply `DATABASE_URL` and `CORS_ORIGIN` (backend) and `BACKEND_API_URL` (MCP) because they are set to `sync: false`.
- Backend start command applies Prisma migrations with `prisma migrate deploy`; never seed production.
- Vercel uses Root Directory `frontend`, with install/build/output pinned in `frontend/vercel.json`.
- Frontend `/api/*` is public in demo mode and reads the database server-side; Vercel must supply `DATABASE_URL`.
- Demo mode must contain dummy invoice data only; restore authentication before using real data.

> Deployment status: prepared, **not deployed**. No public URL is claimed.

---

## 10. Screenshots

Add screenshots here after deployment:

- `docs/screenshots/dashboard.png`
- `docs/screenshots/invoices.png`
- `docs/screenshots/approvals.png`
- `docs/screenshots/claude-mcp-create.png`

---

## 11. Assignment compliance

- ✅ Claude interacts through MCP only.
- ✅ All AI reasoning/content generation happens in Claude.
- ✅ No AI API integrations or AI keys in the application.
- ✅ Real persistent PostgreSQL data.
- ✅ Users view and edit Claude-created records in the dashboard.
- ✅ Remote Streamable HTTP MCP endpoint with bearer authentication.
- ✅ Production build configuration for Vercel, Render and Neon.
- ⏳ Public deployment and Claude connection must be completed with your own accounts; this README does not claim they are live.
