# PaySplit

<p align="center">
  <img src="docs/assets/homepage.png" alt="PaySplit homepage" width="100%" />
</p>

**Pay yourself and your people first, automatically, with a record you can trust.**

PaySplit is a Nigerian fintech product (NGN, integer kobo). A user gets a dedicated
salary account; when salary lands there, their split rules run in priority order:
fixed amounts or percentages (of the original salary) move into savings wallets or
out to beneficiary bank accounts, and whatever is left stays in the salary account.
Every movement is recorded in a double-entry ledger.

## Approach

- **Dedicated salary collection account.** Salary is paid into a virtual account
  provisioned per user, rather than debiting the user's own bank account.
- **Wallets and beneficiaries.** Destinations are internal wallets (with an
  optional savings target) or external bank recipients. One split rule per
  destination, priority 1–10.
- **Percentage of the original salary.** Rules are fixed amounts or basis points
  of the confirmed salary, so earlier payouts never shrink later ones.
- **Skip, never partial.** A rule whose full amount is not available is skipped,
  and the requested/available amounts are recorded on the execution line.
- **Remainder stays put.** Unallocated money stays in the salary account and can
  be run manually with **Run Now** (idempotent, keyed per request).
- **Integer kobo and basis points only.** No floating-point money, ever.
- **Double-entry ledger.** Every movement posts balanced entries enforced by a
  PostgreSQL deferred constraint trigger; balances are derived, never edited.
- **Idempotency and crash safety.** Provider references are persisted before
  external calls and reused on retry; webhooks deduplicate by event id; salary
  pay-ins and split executions are unique per source.
- **Adapter-first integrations.** Payments, KYC, SMS, email and bank data sit
  behind interfaces in `packages/providers`. `apps/fake-provider` implements them
  deterministically for local/CI (failure injection, signed and duplicated
  webhooks); real vendors swap in via environment variables.
- **Strict TDD.** Every feature follows Red → Green → Refactor, with 100% branch
  coverage gates on `packages/shared` and `packages/ledger`.

## Monorepo layout

```text
apps/
  web/            Next.js (App Router), Tailwind v4, TanStack Query, react-hook-form + Zod
  api/            NestJS (Fastify), REST + OpenAPI, Zod validation, Prisma, PostgreSQL
  worker/         BullMQ processors: scheduler, split executor, pay-ins, retries, reconciliation
  fake-provider/  Fastify test double for Paystack, KYC, SMS, email and bank feeds
packages/
  shared/         Pure domain: kobo/bps math, allocate()/allocateSplit(), state machines, Zod schemas
  ledger/         Double-entry posting helpers and balance assertions
  providers/      Adapter interfaces + HTTP/SMTP/Dojah implementations
  config/         Shared TypeScript, ESLint and Prettier config
infra/            docker-compose (PostgreSQL 16, Redis 7)
docs/             PRDs, AGENTS.md, TOOL_CHOICES.md, TECHNICAL_QA.md, HANDOFF.md, runbooks, OpenAPI
```

## Prerequisites

- **Node.js** 20+ (developed on 24)
- **pnpm** 12 (`corepack enable`)
- **Docker** (PostgreSQL + Redis locally)

## Setup

```bash
git clone https://github.com/IamAdedo/PaySplit.git
cd PaySplit
pnpm install

# PostgreSQL 16 + Redis 7
docker compose -f infra/docker-compose.yml up -d postgres redis

# Environment: create .env at the repo root (or apps/api/.env). See apps/api/.env.example.
# Minimum for local development:
#   DATABASE_URL="postgresql://paysplit:paysplit@localhost:5432/paysplit_dev"
#   REDIS_URL="redis://localhost:6379"
#   FIELD_ENCRYPTION_KEY="a-32-plus-character-random-string"
#   JWT_ACCESS_SECRET="a-32-plus-character-random-string"
#   ADMIN_JWT_SECRET="a-32-plus-character-random-string"
#   APP_ORIGIN="http://localhost:3000"
#   PROVIDER_MODE="fake"
#   FAKE_PROVIDER_URL="http://localhost:4010"
#
# The Vercel Neon/Redis integration names also work directly:
#   PAYSPLIT_DB_DATABASE_URL_UNPOOLED / PAYSPLIT_REDIS_URL

# Database
pnpm --filter @paysplit/api db:deploy      # apply migrations (db:migrate for dev)
pnpm --filter @paysplit/api db:seed        # optional demo user/plan/admin
```

## Run

```bash
pnpm build

# in separate terminals
node apps/fake-provider/dist/server.js   # fake providers :4010
node apps/api/dist/main.js              # API :4000 (routes under /v1)
node apps/worker/dist/main.js           # BullMQ worker (needs Redis)
pnpm --filter @paysplit/web dev         # web app :3000
```

- Web and admin console: <http://localhost:3000>
- API: <http://localhost:4000/v1> (health: `/v1/health`, readiness: `/v1/health/ready`)
- Fake provider admin/scenarios: <http://localhost:4010>
- OpenAPI: `docs/openapi.json` (`pnpm --filter @paysplit/api openapi:generate`)

### Admin access

Admins are separate from customers (own table, own JWT, mandatory TOTP):

```bash
# Create/update an admin and print its TOTP secret:
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-strong-password' \
  pnpm --filter @paysplit/api db:create-admin

# or the seeded demo admin (admin@paysplit.test / Admin-password-123)
pnpm --filter @paysplit/api db:seed
```

Sign in at `/admin/login` with email + password + the 6-digit authenticator code.

## Tests

```bash
pnpm test                                # unit & property tests (Vitest)
pnpm test:cov                            # coverage (100% branch gate on shared/ledger)
pnpm --filter @paysplit/api test:int      # API integration (needs Postgres)
pnpm --filter @paysplit/worker test:int   # worker integration
pnpm --filter @paysplit/web test          # web component tests (jsdom)
pnpm --filter @paysplit/web test:e2e      # Playwright journeys (needs a built app)
pnpm lint && pnpm typecheck               # static checks
pnpm load:smoke                          # read-endpoint load smoke
```

## Deployment

- **Web + API:** Vercel services in one project (`web` at `/`, `api` under `/api`).
- **Worker:** Render blueprint (`render.yaml`) - a BullMQ worker is a long-lived
  process and cannot run on Vercel.
- **Data:** managed PostgreSQL (Neon) and Redis (Vercel Marketplace / Upstash).
- The fake provider is a test double and is never deployed.

Environment variables are listed in the deployment section of `docs/HANDOFF.md`.

## Documentation

- `docs/HANDOFF.md` - current state and what remains.
- `docs/PaySplit-PRD-v2.md` - current product model (v1.2 + delivery requirements).
- `docs/prd-v1.2-delta.md` - what changed from the earlier direct-debit model.
- `docs/AGENTS.md` - engineering invariants and the TDD protocol.
- `docs/TOOL_CHOICES.md` - every tool/framework/platform choice and why.
- `docs/TECHNICAL_QA.md` - interview-style Q&A on the product and architecture.
- `docs/web-ui-port-plan.md` - the Figma-reference UI port status.
- `docs/openapi.json`, `docs/runbooks/`, `docs/demo-script.md`.
