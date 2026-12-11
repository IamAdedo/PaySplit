# PaySplit

<p align="center">
  <img src="docs/assets/banner.svg" alt="PaySplit - pay yourself and your people first, automatically" width="100%" />
</p>

**Pay yourself and your people first, automatically, with a record you can trust.**

PaySplit is a Nigerian fintech web application that automatically splits a user's incoming salary every pay cycle across savings accounts and transfers to other people—based on rules defined once—while recording every movement in an immutable, double-entry ledger.

> **Implementation status (Dec 2026):** backend milestones M0–M2 are implemented and tested (domain packages, ledger, provider adapters, fake provider, auth, KYC, banking/mandates, destinations/plans, cycles, worker engine and reconciliation). Milestone M3 is complete too: the Next.js web app covers auth, onboarding, destinations, the drag-and-drop rules builder with live preview, cycle history with receipt detail, CSV export and run-now/skip/cancel, with Playwright E2E for onboarding, the rules builder and a full simulated cycle. M5 detection is implemented as layered scorers: payday-window (Layer 1), rules scoring with confirm-first-salary, and an LLM scorer with PII redaction, schema validation, 3-second fallback and a 300-item evaluation gate (the LLM tier gate runs when a live provider key is configured). Next up: M4/M6 wrap-up (admin web console, deployment and demo). The commands below reflect what exists today.
>
> **Design reference for the web experience:** [PaySplit on Figma](https://www.figma.com/design/W1YsCEjymERKmMH3hb5rHA/PaySplit--Copy-?node-id=1-8) — the web app should match the intended product experience exactly; the [mobile frames](https://www.figma.com/design/W1YsCEjymERKmMH3hb5rHA/PaySplit--Copy-?node-id=1-9) guide responsive layouts for smaller screens.

---

## 1. Overview & Architectural Approach

### How PaySplit Works (The Reference Example)

Suppose a user earns **NGN 600,000** per month and configures four rules:

1. `10%` to Destination A (`NGN 60,000`)
2. `NGN 100,000` to Mother
3. `NGN 50,000` to Brother
4. `NGN 200,000` to Savings

On payday, PaySplit:

1. Computes the split deterministically in **integer kobo** (`NGN 410,000` total allocation + provider fees).
2. Pulls **only the allocated total** (`NGN 410,000` + fees) from the user's linked salary account via a Paystack **Direct Debit mandate**, leaving the remaining `NGN 190,000` untouched in the user's own bank account.
3. Disburses each payout to its destination and posts balanced entries to a double-entry PostgreSQL ledger.

### Core Design Principles

- **Minimal-Custody Direct Debit Flow:** Rather than holding customer balances or running wallets in v1, PaySplit debits only the allocated total on payday and routes funds immediately to user-named external destinations.
- **Integer Kobo & Basis Points Only:** All money values are stored and calculated as integer kobo (`1 NGN = 100 kobo`, PostgreSQL `bigint`) and percentages as integer basis points (`10.00% = 1000` bps). Floating-point arithmetic is prohibited.
- **Double-Entry Ledger with Database Invariants:** Every financial movement posts balanced debit and credit entries (`SUM(amount_kobo) = 0`) enforced by a PostgreSQL deferred constraint trigger.
- **Idempotency & Crash Safety:** Cycles are unique per `(user_id, period)`. Provider references are persisted before external API calls and reused across retries—never regenerated.
- **Adapter-First Integrations & Fake Provider:** Paystack, KYC (Dojah/Smile ID), SMS (Termii), Email (Gmail SMTP in production, fake provider in tests), and Mono sit behind TypeScript interfaces (`packages/providers`). Because Paystack's test mode always returns success for transfers, `apps/fake-provider` simulates failed debits, pending/reversed transfers, and duplicate webhooks.
- **Layered Salary Detection:**
  - **Layer 1 (v1):** User-declared payday window + real-time balance check.
  - **Layer 1.5 (v1.5):** Pure rule-based scoring + redacted LLM narration scoring + confirm-first-salary UX.
  - **Layer 2 (v2):** Open-banking transaction feed via Mono Connect.
- **Strict Test-Driven Development (`RULE-001`):** Every feature, sprint, and epic follows **Red $\rightarrow$ Green $\rightarrow$ Refactor**—failing unit, property, integration, or E2E tests are written before production code.

---

## 2. Monorepo Structure

```text
PaySplit/
├── apps/
│   ├── web/              # Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query
│   ├── api/              # NestJS (Fastify adapter), REST API + OpenAPI, Zod validation, Prisma
│   ├── worker/           # BullMQ processors (scheduler, cycle executor, retries, reconciliation)
│   └── fake-provider/    # Simulated Paystack, KYC & bank-feed server with failure injection
├── packages/
│   ├── shared/           # Pure domain logic: kobo/bps math, allocate() engine, state machines, Zod schemas
│   ├── ledger/           # Double-entry ledger posting helpers & balance assertions
│   ├── providers/        # Adapter interfaces + real & fake implementations
│   └── config/           # Shared ESLint, TypeScript, and Prettier configs
├── infra/                # Dockerfiles, docker-compose.yml, deployment manifests
├── docs/                 # PaySplit_PRD.md, ADRs, operational runbooks
├── AGENTS.md             # AI coding agent rules & TDD execution playbook
└── PaySplit_PRD.md       # Canonical Product Requirements Document
```

---

## 3. Prerequisites

Ensure the following tools are installed locally:

- **Node.js:** `v20.x` or `v22.x` LTS
- **pnpm:** `v9.x` (`corepack enable && corepack prepare pnpm@latest --activate`)
- **Docker & Docker Compose:** For local PostgreSQL 16, Redis 7, and containerized services

---

## 4. Local Setup

### Step 1: Clone and Install Dependencies

```bash
git clone github.com/IamAdedo/PaySplit
cd PaySplit
pnpm install
```

### Step 2: Configure Environment Variables

Copy the example environment file and populate local development values:

```bash
cp .env.example .env
```

Key environment variables in `.env`:

```env
# Database & Queue
DATABASE_URL="postgresql://paysplit:paysplit@localhost:5432/paysplit_dev"
REDIS_URL="redis://localhost:6379"

# Auth & Encryption (generate random 32+ byte hex strings for local dev)
JWT_ACCESS_SECRET="replace-with-local-access-secret"
JWT_REFRESH_SECRET="replace-with-local-refresh-secret"
FIELD_ENCRYPTION_KEY="replace-with-32-byte-base64-or-hex-key"

# Provider Mode ("fake" for local/CI failure simulation, "real" for Paystack sandbox/live)
PROVIDER_MODE="fake"
FAKE_PROVIDER_URL="http://localhost:4010"

# External Provider Keys (required when PROVIDER_MODE="real" or testing integrations)
PAYSTACK_SECRET_KEY=""
PAYSTACK_WEBHOOK_SIGNING_SECRET=""
KYC_PROVIDER="dojah"
KYC_API_KEY=""
TERMII_API_KEY=""
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="465"
SMTP_SECURE="true"
SMTP_USER=""
SMTP_PASS=""
EMAIL_FROM=""
MONO_SECRET_KEY=""
MONO_WEBHOOK_SECRET=""
ANTHROPIC_API_KEY=""

# App & Feature Flags
APP_ORIGIN="http://localhost:3000"
FEATURE_AI_DETECTION="false"
FEATURE_BANK_FEED_DETECTION="false"
FEATURE_AUTO_START="false"
```

### Step 3: Start Infrastructure (PostgreSQL & Redis)

```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
```

### Step 4: Run Database Migrations

```bash
# Applies all Prisma migrations (schema, ledger zero-sum trigger, auth tables) to local Postgres
pnpm --filter @paysplit/api db:migrate

# Optional: seed demo data (user, admin, plan, destinations) - see docs/demo-script.md
pnpm --filter @paysplit/api db:seed
```

---

## 5. How to Run the Application

### Option A: Run Services Locally (Recommended for Development)

Build the workspace once, then run each service in its own terminal:

```bash
pnpm build

node apps/fake-provider/dist/server.js   # Simulated Paystack/KYC/Bank feed on :4010
node apps/api/dist/main.js              # NestJS REST API on :4000
node apps/worker/dist/main.js           # BullMQ cycle scheduler & payout worker (needs Redis)
```

Hot-reload dev servers (`pnpm dev`) and the Next.js web app arrive with M3.

### Option B: Run the Stack via Docker Compose

```bash
docker compose -f infra/docker-compose.yml up --build
```

### Local Service URLs

- **Web App & Admin Console:** `http://localhost:3000`
- **API Base URL:** `http://localhost:4000/v1`
- **OpenAPI:** `docs/openapi.json` (generated with `pnpm --filter @paysplit/api openapi:generate`)
- **Fake Provider Admin & Scenario UI:** `http://localhost:4010`

---

## 6. Running Tests (TDD Workflow)

PaySplit enforces **Test-Driven Development (Red $\rightarrow$ Green $\rightarrow$ Refactor)** across all packages and apps:

```bash
# Run all unit & property tests across the workspace
pnpm test

# Run unit & property tests with coverage for core domain packages (100% branch gate)
pnpm --filter @paysplit/shared test:cov
pnpm --filter @paysplit/ledger test:cov

# Run API & worker integration tests against real PostgreSQL (migrated paysplit_test DB;
# TEST_DATABASE_URL can point at Testcontainers or a CI service container)
pnpm --filter @paysplit/api test:int
pnpm --filter @paysplit/worker test:int

# Run Playwright end-to-end tests (onboarding, ₦600k split cycle, failure recovery)
pnpm --filter @paysplit/web test:e2e

# Run static checks (lint + typecheck)
pnpm lint && pnpm typecheck

# Load smoke test for read endpoints (starts API + fake provider; p95 budget 400 ms)
pnpm load:smoke
```

---

## 7. Simulating a Pay Cycle in Demo Mode

1. Open `http://localhost:3000` and log in with a seeded demo user (or complete onboarding using test BVN/NIN values accepted by `apps/fake-provider`).
2. Confirm your linked bank mandate is `active` and review your split rules (`10%` Destination A, `NGN 100,000` Mother, `NGN 50,000` Brother, `NGN 200,000` Savings).
3. Use **Preview Plan** on `NGN 600,000` to verify the exact kobo breakdown (`NGN 410,000` allocated, `NGN 190,000` remaining).
4. Trigger a cycle via **Run Now** (or inject a salary credit via `http://localhost:4010`), observe the debit and payouts execute in real time, and inspect the balanced double-entry entries in **Cycle History** or export the CSV ledger.

---

## 8. Key Documentation

- **`PaySplit-PRD-v2.md`:** Current consolidated PRD (v1.2 product model + delivery/grading requirements).
- **`docs/prd-v1.2-delta.md`:** What changed from the earlier direct-debit model and the migration plan.
- **`PaySplit-PRD-v1.md` / `PaySplit-PRD-v0.md`:** Earlier canonical specifications (historical reference).
- **`AGENTS.md`:** Engineering invariants and step-by-step TDD rules for human developers and AI coding agents.
- **`docs/demo-script.md`:** Step-by-step demo runbook (services, seeded accounts, cycle, failure recovery, admin).
- **`docs/openapi.json`:** Generated OpenAPI document for every API route (`pnpm --filter @paysplit/api openapi:generate`).
- **`docs/runbooks/`:** Deployment, rollback and key-rotation procedures.
- **`TECHNICAL_QA.md`:** Interview-style Q&A covering the product, architecture and every tool choice.
- **`TOOL_CHOICES.md`:** Tool-choice rationale and resolved versions.
