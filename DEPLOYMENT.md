# InvoiceFlow production deployment guide

> Status: **prepared, not deployed**. This document contains no real credentials. Replace every `<...>` placeholder with a locally generated value. Never commit filled-in values.

> ⚠️ **Temporary public demo mode:** dashboard password authentication has been removed. This deployment must contain **dummy invoice data only**. Do not enter real or customer invoices, and restore authentication before using it with real data.

## 1. Deployment units

InvoiceFlow has three independently deployable units. They communicate only over HTTPS.

| Unit | Platform | Public entry point | Build command | Start command | Health |
|---|---|---|---|---|---|
| Backend | Render | `https://<backend-render-domain>` | `npm ci && npm run prisma:generate --workspace backend && npm run build --workspace backend` | `npm run prisma:deploy --workspace backend && npm run start --workspace backend` | `GET /health` |
| MCP server | Render | `https://<mcp-render-domain>/mcp` | `npm ci && npm run build --workspace mcp-server` | `npm run start --workspace mcp-server` | `GET /health` |
| Frontend | Vercel | `https://<vercel-domain>` | `npm run prisma:generate --prefix .. && npm run build` (install: `npm ci --prefix ..`) | Managed by Vercel | `GET /` (public dashboard) |

Render services use the repository root as `rootDir`. Vercel uses `frontend` as the root directory; `frontend/vercel.json` pins the install command to the monorepo root lockfile.

Do **not** run `prisma:seed` in production. The seed records are fictional, labelled `Demo`, and are intended only for local development.

---

## 2. Secret generation (local only)

Generate (or securely supply) two independent values locally and store them in a password manager:

```bash
# Backend / MCP shared API_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# MCP_API_KEY for Claude
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Dashboard auth secrets (`SESSION_SECRET`, `DASHBOARD_PASSWORD_HASH`, `DASHBOARD_PASSWORD`, `COOKIE_SECURE`) are intentionally unused in public demo mode and must not be configured.


Rules:

1. Never reuse local development credentials.
2. Never paste real secrets into tickets, chats, screenshots, or this repository.
3. Never set `NEXT_PUBLIC_*` variables for secrets; the browser must never receive `API_KEY` or `MCP_API_KEY`.
4. Authentication is intentionally disabled for this temporary public demo. Never enter real or customer invoice data; restore authentication before using the dashboard with real data.
5. The `API_KEY` must be byte-for-byte identical across the backend and Render MCP. If a strong key was supplied externally, use that same value in both places rather than generating another.
6. Rotate all three copies of `API_KEY` together if it is ever exposed.
7. In Vercel and Render dashboards, paste values **without** surrounding quotes. Quotes are only syntax inside `.env` files; pasted quotes become literal characters and break the shared `API_KEY` match.

`.gitignore` excludes `.env` and `.env.*` except `.env.example` files. Confirm no filled-in env file is staged before deployment.

---

## 3. Environment-variable checklist

### 3.1 Neon PostgreSQL

Neon is an external database, not a Render-managed database. The connection string is already configured locally in `backend/.env` (a gitignored file) and must be pasted into the Render backend dashboard at deploy time. It is never stored in `render.yaml`, the frontend, the MCP service, or any tracked file.

| Name | Where to set | Value | Notes |
|---|---|---|---|
| `DATABASE_URL` | Render backend dashboard (`sync: false`), Vercel and local `backend/.env` | Neon pooled connection string | Query string must include `schema=public` (appended to `sslmode=require&channel_binding=require`). Also set it on Vercel (server-side only). Never put it in Render MCP or browser JavaScript. |

Neon setup:

1. Create a PostgreSQL database and role in Neon.
2. Copy the **pooled** connection string.
3. Append `&schema=public` if it is not already present.
4. Paste it into the Render backend `DATABASE_URL` field. `render.yaml` declares this variable as `sync: false` so the dashboard value is authoritative.
5. Do not run `prisma migrate dev` or `prisma:seed` against this database locally. Render applies committed migrations with `prisma migrate deploy` at backend startup.

### 3.2 Render backend service

| Variable | Source | Value | Exposed to browser? |
|---|---|---|---|
| `DATABASE_URL` | `sync: false`; paste Neon pooled URL in dashboard | Neon pooled connection string with `schema=public` | No |
| `API_KEY` | `sync: false`; paste chosen key in dashboard | `<chosen-api-key>` — same value on Render MCP | No |
| `CORS_ORIGIN` | `sync: false`; set in dashboard | Exact Vercel origin(s), comma-separated, e.g. `https://<project>.vercel.app` | Not a secret, but must be exact |
| `NODE_ENV` | Blueprint | `production` | No |
| `NODE_VERSION` | Blueprint | `22` | No |
| `PORT` | Do not set | Render injects the runtime port | No |

`render.yaml` intentionally uses `sync: false` for `DATABASE_URL` and `CORS_ORIGIN` so no placeholder value is deployed accidentally. The Render blueprint no longer provisions a Render-managed Postgres database; Neon is the sole database.

### 3.3 Render MCP service

| Variable | Source | Value | Exposed to browser? |
|---|---|---|---|
| `BACKEND_API_URL` | `sync: false`; set in dashboard | `https://<backend-render-domain>` with **no trailing slash** | No |
| `API_KEY` | `sync: false`; paste backend value | Same value as backend `API_KEY` | No |
| `MCP_API_KEY` | `generateValue: true` in blueprint | `<generated-mcp-bearer-token>` | Only Claude receives it |
| `MCP_CORS_ORIGIN` | Optional, dashboard only | Leave empty for Claude Desktop/CLI; add exact browser origins only if needed | Not a secret |
| `NODE_ENV` | Blueprint | `production` | No |
| `NODE_VERSION` | Blueprint | `22` | No |
| `PORT` | Do not set | Render injects the runtime port | No |

`POST /mcp` requires `Authorization: Bearer <MCP_API_KEY>`. `GET /health` is public and contains no secrets.

### 3.4 Vercel frontend

Project settings:

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Framework Preset | Next.js |
| Node.js Version | `22.x` |
| Install Command | `npm ci --prefix ..` |
| Build Command | `npm run prisma:generate --prefix .. && npm run build` |
| Output Directory | `.next` |

These are also pinned in `frontend/vercel.json`.

| Variable | Value | Exposed to browser? |
|---|---|---|
| `DATABASE_URL` | Same Neon pooled connection string as the Render backend | **No — server-side only** |

`BACKEND_API_URL` and `API_KEY` are no longer used by the frontend.

Public demo behavior:

- The dashboard at `GET /` is public; there is no login page, login form or session cookie.
- `/api/*` runs the backend's service code inside the Next.js server and connects to Neon directly; it does not call Render.
- `DATABASE_URL` is never sent to browser JavaScript or included in a response.
- If `DATABASE_URL` is missing, API requests return `CONFIG_ERROR` (HTTP 500) and fail closed.
- Because the dashboard is public, only dummy invoice data may be present. Restore authentication before any real data is used.

---

## 4. Step-by-step deployment

### Step 1 — Configure the database

1. Create/identify the Neon PostgreSQL database.
2. Copy the pooled connection string and ensure `schema=public` is in the query string.
3. It is already set in the local, gitignored `backend/.env` for local tooling.
4. At deployment, paste the same value into the Render backend `DATABASE_URL` field. Set it on Vercel too. Do not put it in the MCP service or any tracked file.
5. Do not run local seeds or `prisma migrate dev` against this database.

### Step 2 — Deploy the backend on Render

Use `render.yaml` or create a manual web service with:

- Root Directory: repository root
- Build command:

  ```bash
  npm ci && npm run prisma:generate --workspace backend && npm run build --workspace backend
  ```

- Start command:

  ```bash
  npm run prisma:deploy --workspace backend && npm run start --workspace backend
  ```

- Health check path: `/health`
- Variables: backend checklist from section 3.2.

The start command runs `prisma migrate deploy`, which applies committed migrations without resetting data. Do not use `prisma migrate dev` in production.

Verify:

```bash
curl https://<backend-render-domain>/health
# Expect: {"success":true,"data":{"status":"ok","service":"invoiceflow-backend",...}}
```

### Step 3 — Deploy the MCP server on Render

Use `render.yaml` or create a manual web service with:

- Root Directory: repository root
- Build command:

  ```bash
  npm ci && npm run build --workspace mcp-server
  ```

- Start command:

  ```bash
  npm run start --workspace mcp-server
  ```

- Health check path: `/health`
- Variables: MCP checklist from section 3.3.

Verify health:

```bash
curl https://<mcp-render-domain>/health
```

Verify authentication fails closed:

```bash
curl -i -X POST https://<mcp-render-domain>/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
# Expect HTTP 401
```

Verify all seven tools with the bearer token:

```bash
curl -X POST https://<mcp-render-domain>/mcp \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <MCP_API_KEY>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
# Expect: create_invoice, get_invoices, get_invoice_by_id, update_invoice,
# approve_invoice, reject_invoice, get_dashboard_stats
```

### Step 4 — Deploy the frontend on Vercel

Import the repository with the settings in section 3.4. Add `DATABASE_URL` from section 3.4 before the first production build. Do not configure dashboard auth secrets — they are unused in demo mode.

Verify the dashboard opens directly with no login redirect:

```bash
curl -i https://<vercel-domain>/
# Expect HTTP 200 with dashboard HTML (no 307 to /login)
```

Open the dashboard in a browser and confirm invoices, approvals, statistics and settings load through same-origin `/api/*`. Ensure the deployment contains **dummy invoice data only**.

### Step 5 — Connect Claude

Use the MCP server URL and bearer token:

- Claude Desktop custom connector URL: `https://<mcp-render-domain>/mcp`
- Authentication: Bearer token
- Token: `<MCP_API_KEY>`

Claude Code CLI:

```bash
claude mcp add --transport http invoiceflow \
  https://<mcp-render-domain>/mcp \
  --header "Authorization: Bearer <MCP_API_KEY>"
```

### Step 6 — Optional production smoke test

Only run this if creating a real invoice in production is acceptable:

```bash
MCP_URL=https://<mcp-render-domain>/mcp \
MCP_API_KEY=<MCP_API_KEY> \
node scripts/mcp-smoke.mjs
```

This creates and approves a real invoice and verifies the invalid second approval error. It is not a fake-data test.

---

## 5. Pre-deployment verification already completed locally

| Check | Result |
|---|---|
| `npm ci --dry-run` at repository root | Passed |
| `npm ci --prefix .. --dry-run` from `frontend` | Passed |
| `npm run build` | Passed for backend, MCP server, and frontend |
| `npm run typecheck` | Passed for all three workspaces |
| `npm run test` | Passed, 11 backend Jest tests |
| `npx prisma validate` in `backend` | Passed |
| Backend `GET /health` | Passed locally |
| MCP `GET /health` | Passed locally, reports all 7 tools |
| MCP bearer-auth rejection and success | Passed locally |
| Frontend public dashboard proxy (no auth) | Passed locally against real backend |
| Prisma production migration command | Present and verified as `prisma migrate deploy` |

No deployment has been performed.
